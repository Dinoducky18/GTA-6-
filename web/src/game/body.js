// The body of each of the four who can be played, changing with how they live (round 30).
//
// Over game time a beard grows unless it is shaved, hair grows out of a short cut, the body
// gets dirty and sweaty and is washed clean, muscle comes with the gym and goes with doing
// nothing, fitness comes with running and swimming, fat follows what is eaten against what is
// burnt, the sun tans, being awake tires, bruises and cuts heal. What it shows:
//
//   the figure   stubble that thickens, a beard that grows (short, then full), a short cut that
//                grows out, grime on the skin and the clothes, sweat and wet clothes, a tan, and
//                the body's shape: muscle and fat as a smooth change of girth (the skinned people:
//                bones scaled across, not along, so the clothes follow; the blocks: their sizes)
//   the game     sprinting lasts longer the fitter and leaner you are (empty: a jog until you get
//                your breath back), swimming is quicker when fit, a jump a little higher with muscle
//                and lower with fat, blows land harder with muscle, aim wanders when tired, people
//                step aside from somebody who smells and say so
//   the phone    the Health app: everything above in plain words, and a home workout
//   places       the home bathroom (world/interiors: the bath is a shower, the basin a sink with a
//                mirror to shave at), the barber (a cut and a trim), the gyms (their sets), food
//                and drink everywhere it is sold, a bed (sleep)
//
//   game.body.get(i)            character i's state (numbers, see FRESH)
//   game.body.eat(name, o)      something eaten or drunk, by its name (kcal and kind guessed from it)
//   game.body.workout(kind, k)  a gym set ('weights', 'bag', 'treadmill', 'home'), k 0..1 how well
//   game.body.shower()          washed (the bath at home, a hotel room's)
//   game.body.shave(how)        'tidy' back to the kept beard, 'off' clean shaven, 'keep' keep what has grown
//   game.body.barber()          a haircut and a trim (style.js's barber, when paid)
//   game.body.slept(hours)      a night's sleep
//   game.body.advance(hours)    time passes (the tests use it to jump ahead days)
//   game.body.serialize() / load(d)   the save's `body` key (a save without it: everyone as they began)
//
// Every rate is in RATES below (per game hour unless it says otherwise; a game day is
// settings.dayMinutes real minutes, 12 by default, so a game hour is 30 real seconds).
//
// Cost: update() adds dt and returns, except twice a second: then a few dozen numbers for the
// four, and the player's figure is touched only when a value moved enough to be seen. The
// figure is made again only when a beard or a haircut passes a stage (a few times a game week).
// The Mini edition keeps the same rules; its figure (blocks without the style system) shows the
// shape, the grime and a block of stubble.

import { MINI } from '../core/edition.js';

// ---------------------------------------------------------------------- the rates (tune here)
export const RATES = {
    // beard (days since the last shave): stubble shows from STUB0 days and is full at STUB1;
    // a short beard from SHORT days, a full beard from FULL days
    beard: { STUB0: 0.25, STUB1: 3, SHORT: 6, FULL: 14 },
    // hair (days since the last cut): a short cut grows one step longer at each of these
    // (bald -> buzz -> cropped -> short): days after the cut
    hair: { steps: [5, 12, 25] },
    // dirt 0..1
    dirt: { perHour: 0.008, sweatPerHour: 0.03, crash: 0.15, knocked: 0.08, swimTo: 0.12, swimPerHour: 0.6, rainPerHour: 0.02 },
    // sweat 0..1: up while sprinting or working out, down at rest
    sweat: { sprintPerHour: 0.9, workout: 0.35, restPerHour: 0.5, heatPerHour: 0.08 },
    // wet clothes 0..1
    wet: { rainPerHour: 3, dryPerHour: 0.6, drySunPerHour: 1.2, shower: 0.5 },
    // muscle 0..1: a full gym set, the protein bonus, how long before it starts to go, how fast it goes
    muscle: { set: 0.012, home: 0.006, protein: 1.25, idleHours: 48, lossPerDay: 0.006, sprintPerHour: 0.001, floor: 0.08, starveLossPerDay: 0.01 },
    // fitness 0..1: sprinting, swimming, a treadmill set; idle loss
    fitness: { sprintPerHour: 0.02, swimPerHour: 0.03, treadmill: 0.012, home: 0.006, idleHours: 24, lossPerDay: 0.008, floor: 0.08 },
    // energy: what the body burns (kcal per game day at rest, more with muscle), what moving burns
    // (kcal per game hour of it), how fast a meal is digested, how much fat a kcal makes, and the
    // part of the day's need eaten "off screen" (meals at home that are not played)
    kcal: { restPerDay: 2000, musclePerDay: 400, sprintPerHour: 700, swimPerHour: 550, walkPerHour: 120, set: 150, digestPerHour: 500, fatPer: 1 / 60000, offScreen: 0.7, junkFat: 1.15, healthyFat: 0.85, fatFloor: 0.03 },
    // the sun 0..1 (on foot, outdoors, by the afternoon's heat), fading
    tan: { perHour: 0.012, lossPerDay: 0.02 },
    // tiredness 0..1: hours awake to be exhausted, sprinting adds, coffee takes off
    tired: { awakeHours: 20, sprintPerHour: 0.05, coffee: 0.12 },
    // injuries 0..1: a bruise for damage taken (per point of health), a cut sometimes; healing per day
    hurt: { bruisePer: 1 / 80, cutChance: 0.35, cutPer: 1 / 50, bruiseHealPerDay: 0.3, cutHealPerDay: 0.15, bandageMul: 3 },
    // what it does in play
    play: { sprintSecs: 10, sprintFit: 30, sprintFat: 12, jogMul: 0.72, regenSecs: 8, swimFit: 0.25, jumpMuscle: 0.08, jumpFat: 0.1, melee: 0.15, aimTired: 0.5 },
    // people near somebody unwashed
    smell: { below: 0.35, near: 2.6, cooldown: 25 },
};

// each of the four as they begin (Mara, Dez, Lena, Tomas): muscle, fat, fitness
const START = { muscle: [0.4, 0.65, 0.35, 0.35], fat: [0.22, 0.42, 0.18, 0.38], fitness: [0.5, 0.4, 0.8, 0.35] };
const FRESH = (i) => ({ beard: 0.5, hair: 3, dirt: 0.05, sweat: 0, wet: 0, muscle: START.muscle[i], fat: START.fat[i], fitness: START.fitness[i], tan: 0.1, awake: 2, tired: 0.1, bruise: 0, cut: 0, bandage: false, stomach: 400, eatenToday: 0, burntToday: 0, junkToday: 0, sinceGym: 0, sinceCardio: 0, protein: 0, day: 0, stamina: 1 });
const NUMS = ['beard', 'hair', 'dirt', 'sweat', 'wet', 'muscle', 'fat', 'fitness', 'tan', 'awake', 'tired', 'bruise', 'cut', 'stomach', 'eatenToday', 'burntToday', 'junkToday', 'sinceGym', 'sinceCardio', 'protein', 'day'];
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixHex = (a, b, t) => {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
};
const mulHex = (a, r, g, b) => (Math.min(255, Math.round(((a >> 16) & 255) * r)) << 16) | (Math.min(255, Math.round(((a >> 8) & 255) * g)) << 8) | Math.min(255, Math.round((a & 255) * b));

// ---------------------------------------------------------------------- food: kcal and kind by name
// [words, kcal, kind] in order: the first that matches. kind: 'junk', 'ok', 'healthy', 'drink', 'coffee', 'med'
const FOODS = [
    [/first aid|bandage|antiseptic/, 0, 'med'], [/painkiller/, 0, 'med'], [/sunscreen/, 0, 'none'], [/vitamin/, 50, 'healthy'],
    [/water/, 0, 'drink'], [/energy|red bull/, 110, 'coffee'], [/latte|frapp|mocha/, 220, 'coffee'], [/coffee|cold brew|espresso/, 5, 'coffee'],
    [/cola|soda|slurpee|baja|lemonade/, 220, 'junk'], [/juice|\boj\b/, 160, 'healthy'],
    [/salad|soup|fruit|apple\b|veg/, 320, 'healthy'], [/rotisserie|grilled|turkey|steak|fish|egg/, 650, 'healthy'],
    [/big mac|burger|bar meal|meal/, 1000, 'junk'], [/fried chicken|nugget|tender|fries|hot dog|big bite|taquito|crunchwrap|taco|burrito|pizza|mac and cheese|hoagie|sub\b|cubano|chicken sandwich/, 650, 'junk'],
    [/chocolate|candy|snickers|crisps|chips|peanut|mcflurry|pie|croissant|waffle|donut|cake/, 280, 'junk'],
    [/sandwich|pasta|chicken|wrap/, 550, 'ok'],
];
export function foodOf(name, heal = 10) {
    const n = String(name || '').toLowerCase();
    for (const [re, kcal, kind] of FOODS) if (re.test(n)) return { kcal, kind, protein: /chicken|turkey|steak|fish|egg|nugget|tender|rotisserie|burger|big mac/.test(n) };
    return { kcal: Math.max(80, Math.min(1000, heal * 20)), kind: 'ok', protein: false };
}

// ---------------------------------------------------------------------- words for the Health app
const pick = (v, list) => { for (const [lim, w] of list) if (v < lim) return w; return list[list.length - 1][1]; };
export const WORDS = {
    dirt: (v) => pick(v, [[0.12, 'Clean'], [0.3, 'Fresh enough'], [0.5, 'A bit grubby'], [0.75, 'Dirty'], [2, 'Filthy']]),
    sweat: (v) => pick(v, [[0.1, 'Dry'], [0.4, 'A little sweaty'], [0.7, 'Sweaty'], [2, 'Dripping']]),
    wet: (v) => pick(v, [[0.08, 'Dry'], [0.4, 'Damp'], [0.8, 'Wet'], [2, 'Soaked']]),
    muscle: (v) => pick(v, [[0.2, 'Slight'], [0.4, 'Average'], [0.6, 'Toned'], [0.8, 'Muscular'], [2, 'Very muscular']]),
    fat: (v) => pick(v, [[0.12, 'Very lean'], [0.25, 'Lean'], [0.4, 'Average'], [0.6, 'Carrying a little extra'], [0.8, 'Heavy'], [2, 'Very heavy']]),
    fitness: (v) => pick(v, [[0.25, 'Out of shape'], [0.45, 'Average'], [0.65, 'Fit'], [0.85, 'Very fit'], [2, 'Athlete']]),
    tan: (v) => pick(v, [[0.15, 'Pale'], [0.4, 'Light tan'], [0.7, 'Tanned'], [2, 'Deep tan']]),
    tired: (v) => pick(v, [[0.3, 'Rested'], [0.55, 'A bit tired'], [0.8, 'Tired'], [2, 'Exhausted']]),
    hunger: (s) => (s.stomach > 700 ? 'Full' : s.stomach > 250 ? 'Satisfied' : s.stomach > 60 ? 'Peckish' : 'Hungry'),
};

export class Body {
    constructor(game) {
        this.game = game;
        this.perfName = 'body';
        this.c = [0, 1, 2, 3].map((i) => FRESH(i));
        this.t = 0; this.lastPT = null; this.smellT = 0;
        this.fig = null;            // the player's figure as last touched (what it was made with: fig._bodyBase)
        this.shown = null;          // what was last put on it
        this.stage = [null, null, null, null];      // the beard and hair stage each figure was made with
        this.exhausted = false;
        this.hook();
    }
    get who() { return this.game.who | 0; }
    get(i = this.who) { return this.c[i] || this.c[0]; }
    female(i) { const R = this.game.roster, c = R && R.chars[i]; return !!(c && c.def.look.female); }
    base(i) { return { muscle: START.muscle[i] ?? 0.4, fat: START.fat[i] ?? 0.3 }; }

    // ------------------------------------------------------------------ what grows: stages
    // the beard that has grown (days since a shave): none, stubble (0..1), short, full
    beardOf(i) {
        const s = this.get(i), B = RATES.beard;
        if (this.female(i)) return { stage: 'none', stub: 0 };
        const d = s.beard;
        const stub = ss(B.STUB0, B.STUB1, d) * 0.85;
        return { stage: d >= B.FULL ? 'fullbeard' : d >= B.SHORT ? 'shortbeard' : stub > 0.05 ? 'stubble' : 'none', stub };
    }
    // the haircut grown out: how many steps longer than it was cut
    hairSteps(i) { const d = this.get(i).hair; let n = 0; for (const k of RATES.hair.steps) if (d >= k) n++; return n; }
    grownHair(style, i) {
        const chain = ['bald', 'buzz', 'cropped', 'short'], at = chain.indexOf(style);
        return at < 0 ? style : chain[Math.min(chain.length - 1, at + this.hairSteps(i))];
    }

    // ------------------------------------------------------------------ hooks
    hook() {
        const g = this.game, R = g.roster, self = this;
        // the look a figure is made from: the beard and hair as grown, and the body's shape
        if (R && !R._bodyWrap) {
            R._bodyWrap = true;
            const look = R.lookOf.bind(R);
            R.lookOf = (c) => self.dressLook(c.i, look(c));
            // a new figure for the player: the body on it at once (no frame of the plain sizes)
            const al = R.applyLook.bind(R);
            R.applyLook = (...a) => { const r = al(...a); try { self.shown = null; self.show(); } catch (e) { /* no figure yet */ } return r; };
        }
        // sprint stamina, swimming, jumps
        const P = g.player;
        if (P && !P._bodyWrap) {
            P._bodyWrap = true;
            const up = P.update.bind(P);
            P.update = (dt, input, ...rest) => {
                const keep = P.speedMul, wasGround = P.onGround;
                const mul = self.moveMul(dt, input);
                if (mul !== 1) P.speedMul = (keep || 1) * mul;
                up(dt, input, ...rest);
                P.speedMul = keep;
                // a jump just begun: higher with muscle, lower with weight
                if (wasGround && !P.onGround && P.vel.y > 4.5) P.vel.y *= self.jumpMul();
            };
        }
        // muscle: harder blows (crime/tools.js reads roster.skill('strength'))
        if (R && R.skill && !R._bodySkill) {
            R._bodySkill = true;
            const sk = R.skill.bind(R);
            R.skill = (name) => { const v = sk(name); return name === 'strength' ? c01(v + RATES.play.melee * (self.get().muscle - self.base(self.who).muscle)) : v; };
        }
        // tiredness: the aim wanders more
        const W = g.weapons;
        if (W && W.spreadNow && !W._bodyWrap) {
            W._bodyWrap = true;
            const sp = W.spreadNow.bind(W);
            W.spreadNow = () => sp() * (1 + RATES.play.aimTired * ss(0.5, 1, self.get().tired));
            // damage taken: bruises, sometimes a cut; a crash also dirties
            if (W.damagePlayer) {
                const dmg = W.damagePlayer.bind(W);
                W.damagePlayer = (n, ...from) => { const r = dmg(n, ...from); try { self.hurt(n, from[2]); } catch (e) { /* never in the way of damage */ } return r; };
            }
        }
        // sweat and wet clothes show on the player's figure (people.js works out the figure's sheen every frame)
        const pe = g.people;
        if (pe && pe.sweat && !pe._bodyWrap) {
            pe._bodyWrap = true;
            const sw = pe.sweat.bind(pe);
            pe.sweat = (fig, dt, effort) => { sw(fig, dt, effort); if (fig === pe.playerFig && self.wetK > fig.wet) fig.wet = self.wetK; };
        }
        this.wetK = 0;
        // a night's sleep (world/interiors/interact.js: the screen goes dark, morning comes)
        const I = g.interiors, X = I && I.interact;
        if (X && X.sleep && !X._bodyWrap) {
            X._bodyWrap = true;
            const sl = X.sleep.bind(X);
            X.sleep = (it, o) => { const pt = g.playTime; sl(it, o); if (X.sleeping) self.asleep = { pt }; };
        }
        // the bathroom: the bath is a shower, the basin a sink with a mirror
        if (I && I.handlers) {
            const mine = (o) => !!o && (g.progress.home === o.id || (g.property && g.property.homeBuilding && g.property.homeBuilding(o.id)) || (X && X.rented && X.rented(o)));
            I.handlers.bath = {
                label: (it, o) => (mine(o) ? 'E: take a shower (wash off the dirt and sweat)' : 'E: shower (not your bathroom)'),
                use: (it, o) => { if (!mine(o)) { g.ui.message('This is somebody else\'s bathroom. Shower at home or in a hotel room you have paid for.', 3); return; } self.showerFade(); },
            };
            I.handlers.basin = {
                label: (it, o) => (!mine(o) ? null : self.female(self.who) ? 'E: wash your face at the sink' : 'E: the sink and mirror (shave, wash your face)'),
                use: (it, o) => { if (mine(o)) self.openSink(); },
            };
        }
        // the barber's chair: a cut and a trim when paid (style.js)
        const S = g.style;
        if (S && S.commit && !S._bodyWrap) {
            S._bodyWrap = true;
            const cm = S.commit.bind(S);
            S.commit = (...a) => { const barber = S.mode === 'barber'; const r = cm(...a); if (barber) self.barber(); return r; };
        }
        // the phone's Health app
        if (g.phone && g.phone.addApp) g.phone.addApp(healthApp(g, this));
    }

    // ------------------------------------------------------------------ the look
    // Writes the beard and hair as grown into a look (roster.js lookOf), and the body's shape.
    // (the style's own objects are shared with its cache: copies are written)
    dressLook(i, l) {
        const g = this.game, S = g.style;
        const st = l.style;
        const bd = this.beardOf(i);
        const barberChair = S && S.mode === 'barber' && S.draftWho === i;      // (the mirror shows what the barber is doing)
        if (st && !barberChair) {
            const RANK = { none: 0, stubble: 1, moustache: 1.5, goatee: 1.5, shortbeard: 2, fullbeard: 3 };
            const kept = st.beard || 'none', grown = bd.stage;
            const beard = (RANK[grown] || 0) > (RANK[kept] || 0) && grown !== 'stubble' ? grown : kept;
            const hairStyle = this.grownHair(st.hairStyle, i);
            const stub = Math.max(st.stubble || 0, bd.stub);
            l.style = { ...st, beard, hairStyle, stubble: stub, blk: st.blk ? { ...st.blk, beard: st.covered ? 'none' : beard, hair: st.covered === 2 ? 'bald' : this.grownHair(st.blk.hair, i), stubble: stub } : st.blk };
            if (l.style.blk) l.style.blk.stubbleC = mixHex(l.skin ?? 0xc68c64, l.hair ?? 0x1f1610, 0.16 + 0.3 * stub);
            if (l.hairStyle === 2 && hairStyle !== 'bald') l.hairStyle = 0;
            this.stage[i] = `${beard}|${hairStyle}`;
        } else if (!st) {
            // (no style system: the Mini edition) a block of stubble, hair that grows back on a shaved head
            l.stubble = bd.stage === 'none' ? 0 : Math.min(1, bd.stub + (bd.stage === 'stubble' ? 0 : 0.3));
            l.stubbleC = mixHex(l.skin ?? 0xc68c64, l.hair ?? 0x1f1610, 0.3 + 0.4 * l.stubble);
            if (l.hairStyle === 2 && this.hairSteps(i) > 0) l.hairStyle = 0;
            this.stage[i] = `${bd.stage}|${l.hairStyle}`;
        } else this.stage[i] = null;
        // the shape: muscle and fat against how they began (a save from before this plays as it did). The player's own
        // figure gets it from show() straight after it is made (applyLook below), so its look keeps the plain sizes
        if (i !== this.who) { const k = this.shapeK(i); l.build = (l.build || 1) * k.build; l.width = (l.width || 1) * k.width; l.belly = (l.belly || 1) * k.belly; }
        return l;
    }
    shapeK(i) {
        const s = this.get(i), b = this.base(i), dm = s.muscle - b.muscle, df = s.fat - b.fat;
        return { build: Math.max(0.78, 1 + 0.35 * dm + 0.3 * df), width: Math.max(0.85, 1 + 0.16 * dm + 0.16 * df), belly: Math.max(0.8, 1 + 0.05 * dm + 1.0 * df), dm, df };
    }
    // the stage each figure shows: the figure is made again when it changes
    stageKey(i) {
        const g = this.game, l = { style: null };
        const bd = this.beardOf(i);
        if (g.style) {
            const S = g.style.view ? g.style.view(i) : null, H = S && S.hair;
            if (!H) return null;
            const RANK = { none: 0, stubble: 1, moustache: 1.5, goatee: 1.5, shortbeard: 2, fullbeard: 3 };
            const beard = (RANK[bd.stage] || 0) > (RANK[H.beard] || 0) && bd.stage !== 'stubble' ? bd.stage : (H.beard === 'stubble1' ? 'stubble' : H.beard);
            return `${this.female(i) ? 'none' : beard}|${this.grownHair(H.style, i)}`;
        }
        void l;
        const R = g.roster, c = R && R.chars[i], hs = c ? c.def.look.hairStyle : 0;
        return `${bd.stage}|${hs === 2 && this.hairSteps(i) > 0 ? 0 : hs}`;
    }

    // ------------------------------------------------------------------ what the player does
    moveMul(dt, input) {
        const g = this.game, P = g.player, s = this.get(), Rp = RATES.play;
        if (!P || g.mode !== 'foot') return 1;
        if (P.swimming) return 0.9 + Rp.swimFit * s.fitness - 0.1 * Math.max(0, s.fat - 0.4);
        const run = input && input.state && input.state.run > 0.5 && !P.slow;
        const secs = Math.max(5, Rp.sprintSecs + Rp.sprintFit * s.fitness - Rp.sprintFat * Math.max(0, s.fat - 0.35));
        const sp = Math.hypot(P.vel.x, P.vel.z);
        if (run && sp > 4.5) s.stamina = Math.max(0, s.stamina - dt / secs);
        else s.stamina = Math.min(1, s.stamina + dt / (Rp.regenSecs * (1 + s.tired)));
        if (s.stamina <= 0) this.exhausted = true;
        else if (s.stamina > 0.3) this.exhausted = false;
        if (this.exhausted && run) { if (g.ui && g.ui.hint) g.ui.hint('Out of breath: you jog until you get it back (fitness helps)'); return Rp.jogMul; }
        return 1;
    }
    jumpMul() { const s = this.get(), b = this.base(this.who), Rp = RATES.play; return Math.max(0.85, Math.min(1.12, 1 + Rp.jumpMuscle * (s.muscle - b.muscle) * 2 - Rp.jumpFat * Math.max(0, s.fat - 0.45) * 2)); }
    hurt(n, why) {
        if (!(n > 0)) return;
        const s = this.get(), H = RATES.hurt;
        s.bruise = c01(s.bruise + n * H.bruisePer);
        if (why === 'crash') s.dirt = c01(s.dirt + RATES.dirt.crash * Math.min(1, n / 20));
        else if (n >= 5 && Math.random() < H.cutChance) { s.cut = c01(s.cut + n * H.cutPer); s.bandage = false; }
    }

    eat(name, o = {}) {
        const s = this.get(), f = foodOf(name, o.heal);
        if (f.kind === 'med') { if (/bandage|first aid|antiseptic/i.test(name) && s.cut > 0) s.bandage = true; return f; }
        s.stomach = Math.min(2500, s.stomach + f.kcal);
        s.eatenToday += f.kcal;
        if (f.kind === 'junk') s.junkToday += f.kcal;
        if (f.protein) s.protein = 24;
        if (f.kind === 'coffee') s.tired = c01(s.tired - RATES.tired.coffee);
        this.ate = (this.ate || 0) + 1;
        this.lastFood = { name, ...f };
        return f;
    }
    hungry() { return this.get().stomach < 250; }
    workout(kind, k = 1) {
        const s = this.get(), M = RATES.muscle, F = RATES.fitness;
        k = c01(k);
        if (!(k > 0)) return;
        if (kind === 'treadmill') { s.fitness = c01(s.fitness + F.treadmill * k * (1.1 - s.fitness)); s.sinceCardio = 0; }
        else if (kind === 'home') { s.muscle = c01(s.muscle + M.home * k * (1.1 - s.muscle) * (s.protein > 0 ? M.protein : 1)); s.fitness = c01(s.fitness + F.home * k * (1.1 - s.fitness)); s.sinceGym = 0; s.sinceCardio = 0; }
        else { s.muscle = c01(s.muscle + M.set * k * (1.1 - s.muscle) * (s.protein > 0 ? M.protein : 1)); s.sinceGym = 0; }
        s.sweat = c01(s.sweat + RATES.sweat.workout * k);
        s.burntToday += RATES.kcal.set * k; s.stomach = Math.max(0, s.stomach - RATES.kcal.set * k * 0.3);
        s.tired = c01(s.tired + 0.02 * k);
        this.touch(true);
    }
    shower() { const s = this.get(); s.dirt = 0; s.sweat = 0; s.wet = Math.max(s.wet, RATES.wet.shower); this.touch(true); }
    shave(how = 'tidy') {
        const g = this.game, i = this.who, s = this.get(i), S = g.style;
        if (how === 'keep' && S && S.chars && S.chars[i]) { const st = this.beardOf(i).stage; if (st !== 'none') S.chars[i].hair.beard = st === 'stubble' ? (s.beard > 1.5 ? 'stubble' : 'stubble1') : st; if (S.changed) S.changed(); }
        if (how === 'off' && S && S.chars && S.chars[i]) { S.chars[i].hair.beard = 'none'; if (S.changed) S.changed(); }
        s.beard = 0;
        this.touch(true);
    }
    barber() { const s = this.get(); s.hair = 0; s.beard = 0; this.touch(true); }
    slept(hours) {
        const s = this.get();
        s.tired = 0; s.awake = 0;
        // (sweat dries, the night's own few hours of time pass in advance())
        s.sweat = 0;
        void hours;
    }

    showerFade() {
        const g = this.game;
        if (g.police && g.police.wanted > 0) { g.ui.message('No time for a shower with the police after you', 2.5); return; }
        g.ui.fade(true);
        setTimeout(() => {
            g.playTime += g.settings.dayMinutes * 60 / 24 * 0.25;      // (a quarter of an hour)
            g.hour = (g.hour + 0.25) % 24;
            this.shower();
            g.ui.fade(false);
            g.ui.message('Showered: clean again', 3);
        }, 700);
    }
    openSink() {
        const g = this.game, s = this.get(), fem = this.female(this.who), bd = this.beardOf(this.who);
        if (!g.panel) { this.shave('tidy'); return; }
        const kept = g.style && g.style.view ? (g.style.view(this.who).hair.beard || 'none') : 'none';
        const NAMES = { none: 'clean shaven', stubble: 'stubble', stubble1: 'light stubble', moustache: 'a moustache', goatee: 'a goatee', shortbeard: 'a short beard', fullbeard: 'a full beard' };
        const opts = fem ? [['wash', 'Wash your face']] : [
            ['tidy', `Shave back to ${NAMES[kept] || 'your usual look'}`],
            ...(kept !== 'none' ? [['off', 'Shave it all off']] : []),
            ...(bd.stage !== 'none' && bd.stage !== kept ? [['keep', `Keep ${NAMES[bd.stage]} as your look`]] : []),
            ['wash', 'Just wash your face'],
        ];
        g.panel.open({
            title: 'The mirror',
            render: () => `<p>${fem ? '' : `Beard: <b>${beardWords(this, this.who)}</b><br>`}Clean: <b>${WORDS.dirt(s.dirt)}</b></p><div class="opts">${opts.map(([v, t]) => `<button data-a="sink" data-v="${v}">${t}</button>`).join('')}</div>`,
            act: (d) => {
                if (d.v === 'wash') { s.dirt = Math.max(0, s.dirt - 0.1); s.sweat = Math.max(0, s.sweat - 0.3); g.ui.message('A splash of cold water', 2); }
                else { this.shave(d.v); g.ui.message(d.v === 'keep' ? 'You tidy it up and keep it' : 'Shaved', 2); }
                if (g.panel.close) g.panel.close();
            },
        });
    }

    // ------------------------------------------------------------------ time
    // n game hours pass for all four (the player's activity is counted in update())
    advance(hours, act = null) {
        if (!(hours > 0)) return;
        const K = RATES.kcal;
        for (let i = 0; i < 4; i++) {
            const s = this.c[i], me = i === this.who, a = me && act ? act : NOACT, h = hours;
            s.beard = Math.min(90, s.beard + h / 24);
            s.hair = Math.min(400, s.hair + h / 24);
            // dirt, sweat, wet
            s.sweat = c01(s.sweat + a.sprint * RATES.sweat.sprintPerHour + a.heat * RATES.sweat.heatPerHour * h - (a.sprint > 0 ? 0 : RATES.sweat.restPerHour * h));
            s.dirt = c01(s.dirt + RATES.dirt.perHour * h + RATES.dirt.sweatPerHour * s.sweat * h + RATES.dirt.rainPerHour * a.rain);
            if (a.swim > 0) { s.dirt = Math.max(Math.min(s.dirt, RATES.dirt.swimTo), s.dirt - RATES.dirt.swimPerHour * a.swim); s.sweat = 0; s.wet = 1; }
            if (a.rain > 0) s.wet = c01(s.wet + RATES.wet.rainPerHour * a.rain);
            if (!(a.swim > 0)) s.wet = c01(s.wet - (a.sun > 0.3 ? RATES.wet.drySunPerHour : RATES.wet.dryPerHour) * h * (a.rain > 0 ? 0 : 1));
            // energy: burnt at rest and by moving; a part eaten off screen; what is digested
            const rest = (K.restPerDay + K.musclePerDay * s.muscle) / 24 * h;
            const moving = a.sprint * K.sprintPerHour + a.swim * K.swimPerHour + a.walk * K.walkPerHour;
            const burnt = rest + moving, off = K.offScreen * rest;
            const dig = Math.min(s.stomach, K.digestPerHour * h);
            s.stomach -= dig;
            const junkK = s.eatenToday > 0 ? s.junkToday / Math.max(1, s.eatenToday) : 0;
            const bal = off + dig * (1 + (K.junkFat - 1) * junkK - (1 - K.healthyFat) * (1 - junkK) * 0.5) - burnt;
            s.fat = Math.max(K.fatFloor, Math.min(1, s.fat + bal * K.fatPer));
            s.burntToday += burnt;
            // muscle and fitness: earned by moving, lost by not
            s.fitness = c01(s.fitness + (a.sprint * RATES.fitness.sprintPerHour + a.swim * RATES.fitness.swimPerHour) * (1.1 - s.fitness));
            s.muscle = c01(s.muscle + a.sprint * RATES.muscle.sprintPerHour);
            if (a.sprint + a.swim > 0.02 * h) s.sinceCardio = 0; else s.sinceCardio += h;
            s.sinceGym += h;
            if (s.sinceGym > RATES.muscle.idleHours) s.muscle = Math.max(RATES.muscle.floor, s.muscle - RATES.muscle.lossPerDay * h / 24);
            if (s.sinceCardio > RATES.fitness.idleHours) s.fitness = Math.max(RATES.fitness.floor, s.fitness - RATES.fitness.lossPerDay * h / 24);
            if (s.fat <= K.fatFloor + 0.001 && bal < 0) s.muscle = Math.max(RATES.muscle.floor, s.muscle - RATES.muscle.starveLossPerDay * h / 24);
            s.protein = Math.max(0, s.protein - h);
            // sun, sleep, healing
            s.tan = c01(s.tan + RATES.tan.perHour * a.sun - RATES.tan.lossPerDay * h / 24);
            s.awake += h;
            s.tired = c01(s.tired + h / RATES.tired.awakeHours + a.sprint * RATES.tired.sprintPerHour);
            const H = RATES.hurt;
            s.bruise = Math.max(0, s.bruise - H.bruiseHealPerDay * h / 24);
            s.cut = Math.max(0, s.cut - H.cutHealPerDay * (s.bandage ? H.bandageMul : 1) * h / 24);
            if (s.cut <= 0) s.bandage = false;
            // a new day: the day's counts start again
            s.day += h / 24;
            if (s.day >= 1) { s.day -= Math.floor(s.day); s.eatenToday = 0; s.burntToday = 0; s.junkToday = 0; }
        }
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game;
        // the player's activity, gathered every frame as game hours of it (no objects made)
        if (g.state === 'playing') {
            const P = g.player, A = this.act || (this.act = { sprint: 0, swim: 0, walk: 0, rain: 0, sun: 0, heat: 0 });
            const gh = dt * 24 / ((g.settings.dayMinutes || 12) * 60);
            if (g.mode === 'foot' && P) {
                const sp = Math.hypot(P.vel.x, P.vel.z);
                if (P.swimming) A.swim += gh;
                else if (sp > 5.2) A.sprint += gh;
                else if (sp > 0.6) A.walk += gh;
                const inside = g.interiors && g.interiors.inside;
                const w = g.world && g.world.weather;
                if (!inside && w && w.rain > 0.05 && !P.swimming) A.rain += gh * w.rain;
                const heat = g.people ? g.people.heat || 0 : 0;
                if (!inside) { A.sun += gh * heat; A.heat += gh * heat; }
            } else if (g.mode === 'drive' && g.vehicle && g.vehicle.type === 'bike') {
                const w = g.world && g.world.weather;
                if (w && w.rain > 0.05) A.rain += gh * w.rain;
            }
            // a fall to the ground (knocked down): dirt, once
            if (P && P.knock > 0 && !this.knockSeen) { this.knockSeen = true; const s = this.get(); s.dirt = c01(s.dirt + RATES.dirt.knocked); }
            else if (P && !(P.knock > 0)) this.knockSeen = false;
        }
        this.t += dt;
        if (this.t < 0.5) return;
        this.t = 0;
        // sleep: once the screen is light again
        const X = g.interiors && g.interiors.interact;
        if (this.asleep && !(X && X.sleeping)) { const hrs = (g.playTime - this.asleep.pt) * 24 / ((g.settings.dayMinutes || 12) * 60); this.asleep = null; this.tick(); this.slept(hrs); this.touch(true); }
        this.tick();
        if (g.state === 'playing') { this.smell(); this.show(); }
    }
    // time since the last tick (the game's play time: sleeping and showers move it on), with what the player did
    tick() {
        const g = this.game, pt = g.playTime || 0;
        if (this.lastPT === null || pt < this.lastPT) { this.lastPT = pt; return; }
        const hours = (pt - this.lastPT) * 24 / ((g.settings.dayMinutes || 12) * 60);
        this.lastPT = pt;
        const A = this.act;
        this.advance(hours, A);
        if (A) { A.sprint = A.swim = A.walk = A.rain = A.sun = A.heat = 0; }
        const s = this.get();
        this.wetK = Math.min(1, Math.max(s.wet * 0.95, s.sweat * 0.8));
    }
    hygiene(i = this.who) { const s = this.get(i); return c01(1 - s.dirt * 0.8 - s.sweat * 0.4); }
    // people near somebody unwashed step aside, and now and then one says so
    smell() {
        const g = this.game, P = g.player, peds = g.peds;
        if (g.mode !== 'foot' || !P || !peds || !peds.list) return;
        if (this.hygiene() >= RATES.smell.below) return;
        const r = RATES.smell.near, now = g.realTime || 0;
        let said = false;
        for (const p of peds.list) {
            if (p.mode !== 'walk' && p.mode !== 'idle') continue;
            const dx = p.x - P.pos.x, dz = p.z - P.pos.z;
            if (dx * dx + dz * dz > r * r) continue;
            p.offTo = (p.slot | 0) % 2 ? 0.9 : -0.9; p.avT = 1.5;       // (a step aside on the pavement, held a moment: peds.js avoid() waits for avT)
            this.sidesteps = (this.sidesteps || 0) + 1;
            if (!said && now - this.smellT > RATES.smell.cooldown) {
                said = true; this.smellT = now;
                const L = SMELL_LINES[Math.floor(Math.random() * SMELL_LINES.length)];
                const V = g.voiceLines, sp = V && V.speech;
                let ok = false;
                try { if (sp) { sp.say(L, { kind: 'ped', who: `ped${p.slot}`, female: !!(p.look && p.look.female), at: { x: p.x, y: p.y || 0, z: p.z }, actor: p, emo: 'annoyed', sub: true }); ok = true; } } catch (e) { ok = false; }
                if (!ok && g.ui && g.ui.message) g.ui.message(`Passer-by: "${L}"`, 2.5);
                this.remarks = (this.remarks || 0) + 1;
            }
        }
    }

    // ------------------------------------------------------------------ the player's figure
    // Put what is continuous on the figure (shape, grime, tan, stubble); a stage passed makes it again.
    touch(force) { if (force) this.shown = null; }
    show() {
        const g = this.game, pe = g.people, fig = pe && pe.playerFig, i = this.who, s = this.get(i);
        if (!fig) return;
        // a beard or a haircut past a stage: the figure is made again (not in a car sequence or a cut scene)
        const key = this.stageKey(i);
        if (key && this.stage[i] !== null && key !== this.stage[i] && g.roster && g.roster.applyLook && !(pe.seq && pe.seq.active) && (g.realTime || 0) - (this.madeAt || -99) > 5) {
            this.madeAt = g.realTime || 0;
            try { g.roster.applyLook(); } catch (e) { /* no figure yet */ }
            this.rebuilt = (this.rebuilt || 0) + 1;
            this.shown = null;
            return;
        }
        if (fig !== this.fig) { this.fig = fig; this.shown = null; }
        const k = this.shapeK(i), bd = this.beardOf(i);
        const dirt = c01(s.dirt * 1.1), tan = s.tan;
        const sh = this.shown;
        if (sh && Math.abs(sh.dm - k.dm) < 0.004 && Math.abs(sh.df - k.df) < 0.004 && Math.abs(sh.dirt - dirt) < 0.02 && Math.abs(sh.tan - tan) < 0.02 && Math.abs(sh.stub - bd.stub) < 0.02) return;
        this.shown = { dm: k.dm, df: k.df, dirt, tan, stub: bd.stub };
        const L = fig.look;
        // what the figure was made with, kept on the figure itself (its look has the plain sizes: dressLook)
        const B = fig._bodyBase || (fig._bodyBase = { build: L ? L.build : 1, width: L ? L.width : 1, belly: L ? L.belly : 1, skin: L ? L.skin : 0, shirt: L ? L.shirt : 0, pants: L ? L.pants : 0,
            stub: L && L.style && L.style.blk ? L.style.blk.stubble || 0 : 0, hstub: fig.h ? fig.h.stubble || 0 : 0, tint: fig.h && fig.h.skinTint ? [...fig.h.skinTint] : null });
        if (L) {
            // the blocks: their sizes, the colour of skin and clothes, a block of stubble
            L.build = (B.build || 1) * k.build; L.width = (B.width || 1) * k.width; L.belly = (B.belly || 1) * k.belly;
            const tanK = tan * 0.35, dk = dirt * 0.8;
            if (typeof B.skin === 'number') L.skin = mixHex(mulHex(B.skin, 1 - 0.18 * tanK, 1 - 0.26 * tanK, 1 - 0.34 * tanK), 0x4a3a28, dk * 0.45);
            if (typeof B.shirt === 'number') L.shirt = mixHex(B.shirt, 0x5a4a34, dk * 0.6);
            if (typeof B.pants === 'number') L.pants = mixHex(B.pants, 0x4a3c2a, dk * 0.75);
            const K = L.style && L.style.blk;
            if (K) { K.stubble = Math.max(B.stub, bd.stub); K.stubbleC = mixHex(L.skin, L.hair ?? 0x1f1610, 0.16 + 0.3 * K.stubble); }
            else if (!this.female(i)) { L.stubble = bd.stage === 'none' ? 0 : Math.min(1, bd.stub + (bd.stage === 'stubble' ? 0 : 0.3)); L.stubbleC = mixHex(L.skin, L.hair ?? 0x1f1610, 0.3 + 0.4 * L.stubble); }
            fig._bkL = null;      // (the blocks' plan of the Mini edition is made again, once)
        }
        // the skinned people: the stubble, the skin's tint, grime on the clothes, the girth of the bones
        if (fig.h) {
            fig.h.stubble = Math.max(B.hstub, bd.stub);
            if (B.tint) {
                if (!fig._bodyTint) { fig._bodyTint = new Float32Array(3); fig.h.skinTint = fig._bodyTint; }
                const t = fig._bodyTint, tanK = tan * 0.3;
                t[0] = B.tint[0] * (1 - 0.15 * tanK) * (1 - 0.3 * dirt); t[1] = B.tint[1] * (1 - 0.22 * tanK) * (1 - 0.36 * dirt); t[2] = B.tint[2] * (1 - 0.3 * tanK) * (1 - 0.45 * dirt);
            }
            fig.bodyDirt = dirt;
            this.scaleBones(fig, k);
        }
    }
    // Girth across each bone (not along it), worked out here when the shape moves; humans.js applies it to the
    // player's bone matrices (writeBones). The skeleton's rest pose gives each limb's direction.
    scaleBones(fig, k) {
        const H = this.game.people && this.game.people.pool && this.game.people.pool.humans, sh = fig.h && fig.h.shape;
        if (!H || !H.bone || !sh || !sh.rest) return;
        const dm = k.dm * 1.6, df = k.df * 1.7;      // (the skinned bodies need more than the blocks to show the same change)
        if (Math.abs(dm) < 0.002 && Math.abs(df) < 0.002) { fig.bodyScale = null; return; }
        const nb = H.pack.bones.length + 2, S = fig.bodyScale && fig.bodyScale.length === nb * 9 ? fig.bodyScale : new Float32Array(nb * 9);
        for (let b = 0; b < nb; b++) { const o = b * 9; S[o] = 1; S[o + 1] = 0; S[o + 2] = 0; S[o + 3] = 0; S[o + 4] = 1; S[o + 5] = 0; S[o + 6] = 0; S[o + 7] = 0; S[o + 8] = 1; }
        const rest = sh.rest;
        // across x (side to side) and z (front to back) for the trunk
        const trunk = (name, sx, sz) => { const b = H.bone[name]; if (b === undefined) return; const o = b * 9; S[o] = Math.max(0.8, sx); S[o + 8] = Math.max(0.8, sz); };
        // across a limb: scaled by s in every direction square to it (from this joint to the next)
        const limb = (name, next, s) => {
            const b = H.bone[name], n = H.bone[next];
            if (b === undefined || n === undefined) return;
            let x = rest[n * 7] - rest[b * 7], y = rest[n * 7 + 1] - rest[b * 7 + 1], z = rest[n * 7 + 2] - rest[b * 7 + 2];
            const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
            const o = b * 9, d = [x, y, z]; s = Math.max(0.8, s);
            for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[o + r * 3 + c] = (r === c ? s : 0) + (1 - s) * d[r] * d[c];
        };
        trunk('pelvis', 1 + 0.05 * dm + 0.16 * df, 1 + 0.04 * dm + 0.22 * df);
        trunk('spine_01', 1 + 0.08 * dm + 0.24 * df, 1 + 0.06 * dm + 0.42 * df);
        trunk('spine_02', 1 + 0.12 * dm + 0.2 * df, 1 + 0.1 * dm + 0.32 * df);
        trunk('spine_03', 1 + 0.18 * dm + 0.12 * df, 1 + 0.15 * dm + 0.14 * df);
        trunk('neck_01', 1 + 0.12 * dm + 0.12 * df, 1 + 0.1 * dm + 0.12 * df);
        for (const sd of ['l', 'r']) {
            limb(`upperarm_${sd}`, `lowerarm_${sd}`, 1 + 0.28 * dm + 0.16 * df);
            limb(`lowerarm_${sd}`, `hand_${sd}`, 1 + 0.16 * dm + 0.08 * df);
            limb(`thigh_${sd}`, `calf_${sd}`, 1 + 0.16 * dm + 0.2 * df);
            limb(`calf_${sd}`, `foot_${sd}`, 1 + 0.1 * dm + 0.08 * df);
            limb(`clavicle_${sd}`, `upperarm_${sd}`, 1 + 0.2 * dm + 0.08 * df);
        }
        fig.bodyScale = S;
    }

    // ------------------------------------------------------------------ the save
    serialize() {
        const r4 = (v) => Math.round(v * 10000) / 10000;
        return { v: 1, c: this.c.map((s) => { const o = { bandage: !!s.bandage }; for (const k of NUMS) o[k] = r4(s[k]); return o; }) };
    }
    load(d) {
        this.c = [0, 1, 2, 3].map((i) => FRESH(i));
        if (d && Array.isArray(d.c)) d.c.slice(0, 4).forEach((o, i) => {
            if (!o || typeof o !== 'object') return;
            const s = this.c[i];
            for (const k of NUMS) if (Number.isFinite(o[k])) s[k] = k === 'muscle' || k === 'fat' || k === 'fitness' || k === 'dirt' || k === 'sweat' || k === 'wet' || k === 'tan' || k === 'tired' || k === 'bruise' || k === 'cut' ? c01(o[k]) : Math.max(0, Math.min(k === 'stomach' ? 2500 : 100000, o[k]));
            s.bandage = !!o.bandage;
        });
        this.lastPT = null; this.shown = null; this.asleep = null; this.exhausted = false;
        this.stage = [null, null, null, null];
        if (this.act) this.act.sprint = this.act.swim = this.act.walk = this.act.rain = this.act.sun = this.act.heat = 0;
    }
}
const NOACT = { sprint: 0, swim: 0, walk: 0, rain: 0, sun: 0, heat: 0 };
const SMELL_LINES = ['Whoa. Have you heard of soap?', 'Ugh, somebody needs a shower.', 'Phew! Stand downwind, would you?', 'Smells like somebody slept in a dumpster.', 'Excuse me... oh. Oh no.', 'Is that you? Seriously?'];

export function beardWords(B, i) {
    if (B.female(i)) return 'none';
    const s = B.get(i), bd = B.beardOf(i), d = s.beard;
    const days = d < 1 ? 'shaved today' : `${Math.floor(d)} day${Math.floor(d) === 1 ? '' : 's'} since a shave`;
    const w = bd.stage === 'fullbeard' ? 'Full beard' : bd.stage === 'shortbeard' ? 'Short beard' : bd.stub > 0.5 ? 'Heavy stubble' : bd.stub > 0.1 ? 'Light stubble' : 'Clean shaven';
    return `${w} (${days})`;
}

// ---------------------------------------------------------------------- the phone's Health app
function healthApp(game, B) {
    const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M8 12h2l1-2 2 4 1-2h2"/></svg>';
    const open = (s) => {
        const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== null && text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; };
        const pair = (parent, k, v) => { const r = el('div', 'ph-kv', null, parent); el('span', null, k, r); el('b', null, String(v), r); return r; };
        const block = (title) => { const b = el('div', 'ph-item ph-block', null, s); el('div', 'ph-head', title, b); return b; };
        const i = B.who, st = B.get(i), R = game.roster, name = R && R.chars[i] ? R.chars[i].def.short || R.chars[i].name : 'You';
        s.dataset.app = 'health';
        const hairD = Math.floor(st.hair);
        const a = block(`${name}: how you look`);
        if (!B.female(i)) pair(a, 'Beard', beardWords(B, i));
        pair(a, 'Hair', hairD < 7 ? 'A fresh cut' : hairD < 21 ? `Growing out (${hairD} days since a cut)` : `Needs a cut (${hairD} days)`);
        pair(a, 'Clean', WORDS.dirt(st.dirt));
        pair(a, 'Sweat', WORDS.sweat(st.sweat));
        pair(a, 'Clothes', WORDS.wet(st.wet));
        pair(a, 'Sun', WORDS.tan(st.tan));
        const b = block('Body');
        pair(b, 'Muscle', `${WORDS.muscle(st.muscle)} (${Math.round(st.muscle * 100)})`);
        pair(b, 'Body fat', `${WORDS.fat(st.fat)} (${Math.round(st.fat * 100)})`);
        pair(b, 'Fitness', `${WORDS.fitness(st.fitness)} (${Math.round(st.fitness * 100)})`);
        const P = RATES.play, secs = Math.round(Math.max(5, P.sprintSecs + P.sprintFit * st.fitness - P.sprintFat * Math.max(0, st.fat - 0.35)));
        pair(b, 'Sprint', `about ${secs} seconds before you are out of breath`);
        const c = block('Today');
        pair(c, 'Hunger', WORDS.hunger(st));
        pair(c, 'Eaten', `${Math.round(st.eatenToday)} kcal${st.junkToday > st.eatenToday * 0.5 && st.eatenToday > 0 ? ' (mostly junk)' : ''}`);
        pair(c, 'Burnt', `${Math.round(st.burntToday)} kcal`);
        pair(c, 'Tiredness', `${WORDS.tired(st.tired)} (awake ${Math.floor(st.awake)} hours)`);
        const hurt = st.bruise > 0.05 || st.cut > 0.05 ? [st.bruise > 0.05 ? (st.bruise > 0.5 ? 'badly bruised' : 'bruised') : null, st.cut > 0.05 ? (st.bandage ? 'a cut, bandaged' : 'a cut (a bandage from a pharmacy heals it faster)') : null].filter(Boolean).join(', ') : 'None';
        pair(c, 'Injuries', hurt);
        // a tip: the most useful thing to do next
        const tips = [];
        if (st.dirt > 0.45 || st.sweat > 0.6) tips.push('A shower at home (the bathroom) would help: people are noticing.');
        if (!B.female(i) && st.beard > RATES.beard.STUB1) tips.push('Shave at the sink at home, or let it grow and keep it.');
        if (st.hair > 21) tips.push('A barber can tidy your hair.');
        if (st.tired > 0.7) tips.push('Sleep in your bed: tired hands shake when you aim.');
        if (st.stomach < 60) tips.push('Eat something: restaurants, stores, the fridge at home.');
        if (st.sinceGym > RATES.muscle.idleHours) tips.push('Muscle fades without the gym (or a workout at home).');
        if (tips.length) { const t = block('Tips'); for (const x of tips.slice(0, 3)) el('p', 'small', x, t); }
        // a workout at home (push-ups, sit-ups, squats): only in your own home
        const ins = game.interiors && game.interiors.inside, home = ins && ins.o && (game.progress.home === ins.o.id || (game.property && game.property.homeBuilding && game.property.homeBuilding(ins.o.id)));
        const w = el('div', 'ph-item', null, s);
        w.dataset.act = 'workout';
        el('b', null, 'Work out at home', w);
        el('div', 'small', home ? 'Push-ups, sit-ups and squats: half an hour' : 'At home only (or a gym on the map)', w);
        w.tabIndex = 0;
        w.onclick = () => {
            if (!home) return;
            game.playTime += game.settings.dayMinutes * 60 / 24 * 0.5;
            game.hour = (game.hour + 0.5) % 24;
            B.workout('home', 1);
            if (game.ui) game.ui.message('Half an hour of push-ups, sit-ups and squats', 3);
            if (game.phone && game.phone.render) game.phone.render();
        };
        return null;
    };
    return { id: 'health', name: 'Health', icon: ICON, open };
}

export function installBody(game) {
    if (game.body) return game.body;
    const B = game.body = new Body(game);
    game.systems.push(B);
    void MINI;
    return B;
}
