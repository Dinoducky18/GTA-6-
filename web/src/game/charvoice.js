// The played character speaks for themselves: a remark when they are hurt, when they kill,
// when a car misses them by a hair, when they crash, when the police come and when they go,
// when they are arrested, shopping, tired, at night, in the rain, after a good shot, after a
// fall in the water, passing a landmark, meeting one of the others, standing about, walking
// into a bar, finishing a job. Mara, Dez, Lena and Tomas each have their own lines (the
// writing is in dialogue_chars.js) and their own voice (the same one as in the missions).
//
// A remark is a reaction (it cuts chatter) or chatter (it gives way); each situation waits
// its own time before it comes again, and a deck chooses the line so that none repeats soon
// (audio/deck.js). Watching the game is a scan four times a second over a few numbers; no
// strings are made unless something is said.

import { SITUATIONS, PLAYERS, textOf, fill } from './dialogue.js';
import { momentOf } from './dialogue_ctx.js';

const LANDMARKS = { tower: 'the tower', clock: 'the clock tower', wheel: 'the big wheel', coaster: 'the coaster', stacks: 'the container stacks', sign: 'the hillside sign', control: 'the control tower', screen: 'the big screen', lookout: 'the fire lookout' };
const FOUR = ['mara', 'dez', 'lena', 'tomas'];

export class CharVoice {
    constructor(game) {
        this.game = game;
        this.perfName = 'charvoice';
        this.t = 0;
        this.scanT = 1;
        this.last = {};                 // situation -> time it was last said
        this.seen = new Map();          // landmark -> time passed
        this.prev = { hp: 100, kills: 0, arrests: 0, wanted: 0, knock: 0, swim: false, venue: null, state: 'playing', inHurt: 0 };
        this.ambT = 50 + 40 * Math.random();
        this.chaseT = 0;
        this.shot = { t: -9, head: false, far: false };
        this.quiet = 0;
        const g = game;
        // a crash
        if (g.onCrash) {
            const crash = g.onCrash.bind(g);
            g.onCrash = (car, impact, px, py, pz) => { const r = crash(car, impact, px, py, pz); if (car === g.vehicle && impact > 7) this.say('crash'); return r; };
        }
        // a mission done
        const M = g.missions;
        if (M && M.on) M.on('done', () => { this.later = { sit: 'jobdone', at: this.t + 2.5 }; });
        // the one who is played meets one of the others
        if (g.roster && g.roster.greet) {
            const greet = g.roster.greet.bind(g.roster);
            g.roster.greet = (c) => { const r = greet(c); if (c && c.def) this.later = { sit: 'otherchar', at: this.t + 2.2, flags: [c.def.id] }; return r; };
        }
    }

    get speech() { const A = this.game.audio; return A && A.ok ? A.speech : null; }
    get name() { const g = this.game; return PLAYERS[g.who] || 'Mara'; }

    // A good shot or a kill is noted by whoever fired (voicelines.js sees the shot)
    shotKill(head, far) { this.shot.t = this.t; this.shot.head = !!head; this.shot.far = !!far; }

    // Say a remark of this situation (if its time is up). Returns true if it was said.
    say(sit, o = {}) {
        const g = this.game, S = SITUATIONS[sit], D = g.dialogue;
        if (!S || !D || g.state !== 'playing') return false;
        if (this.t - (this.last[sit] ?? -999) < S.gap && !o.force) return false;
        // not over a scene, not while someone else is already mid-line unless it matters
        const M = g.missions;
        if (M && M.cine) return false;
        const who = this.name, ctx = momentOf(g, { f: o.flags });
        const text = D.char(who, sit, ctx, o.vars);
        if (!text) return false;
        this.last[sit] = this.t;
        const sp = this.speech, c = g.roster && g.roster.chars[g.who], female = c && c.def && c.def.look ? !!c.def.look.female : who === 'Mara' || who === 'Lena';
        const secs = Math.min(6, 2 + text.length * 0.055);
        if (sp) {
            const line = sp.say(text, { kind: 'char', who, female, name: who, emo: S.emo, cls: S.cls, sub: true, delay: o.delay || 0.35 });
            if (!line) return false;
        } else if (g.ui && g.ui.subtitle) g.ui.subtitle(text, secs, who);
        // the figure of the one played talks while they do
        const pa = g.people && g.people.playerAnim;
        if (pa && g.mode === 'foot' && pa.playUpperBody) { try { pa.playUpperBody('talk', secs); } catch (e) { /* none */ } }
        return true;
    }

    // Round 22: where the neural voices run (audio/neuralvoice), the remarks of the one who is played are made ahead,
    // a piece at a time in the background, so that each is there the moment it is wanted (a remark that is not made
    // yet is said by the present voice). Asked once for each character played; lines kept from an earlier start are
    // not made again.
    warmVoice() {
        const g = this.game, sp = this.speech, D = g.dialogue;
        if (!sp || !sp.nvReady || !sp.nvReady() || !D || !D.table) return;
        const who = this.name, lines = [];
        for (const sit of Object.keys(SITUATIONS)) {
            const list = D.table[`char.${who}.${sit}`];
            if (list) for (const l of list) { const t = textOf(l); if (t && !/\{/.test(t)) lines.push(fill(t)); }
        }
        const c = g.roster && g.roster.chars[g.who], female = c && c.def && c.def.look ? !!c.def.look.female : who === 'Mara' || who === 'Lena';
        if (sp.nvWarm(lines, { who, female })) this.warmFor = g.who;
    }

    update(dt, game) {
        this.t += dt;
        if (game.state !== 'playing') return;
        if (this.later && this.t >= this.later.at) { const l = this.later; this.later = null; this.say(l.sit, { flags: l.flags, force: l.sit === 'jobdone' }); }
        this.scanT -= dt;
        if (this.scanT > 0) return;
        this.scanT = 0.25;
        const g = game, W = g.weapons, pv = this.prev;
        if (this.warmFor !== g.who) this.warmVoice();
        if (!W) return;
        // hurt, and weak
        const hp = W.health;
        if (hp < pv.hp - 4 && hp > 0) this.say('hurt');
        if (hp < 30 && hp > 0 && pv.hp >= 30) this.say('lowhp');
        if (hp > pv.hp + 30) this.quiet = 0;
        pv.hp = hp;
        // kills (a good shot when it was a head shot or from afar)
        const C = g.crimes, kills = C && C.stats ? C.stats.kills || 0 : 0;
        if (kills > pv.kills) {
            if (this.t - this.shot.t < 1.2 && (this.shot.head || this.shot.far)) this.say('goodshot', { delay: 0.6 }) || this.say('kill', { delay: 0.8 });
            else this.say('kill', { delay: 0.8 });
        }
        pv.kills = kills;
        const arrests = C && C.stats ? C.stats.arrests || 0 : 0;
        if (arrests > pv.arrests) this.say('arrested', { delay: 1 });
        pv.arrests = arrests;
        // the police
        const w = g.police ? g.police.wanted || 0 : 0;
        if (w > pv.wanted && pv.wanted === 0) this.say('wanted', { delay: 0.8 });
        if (w === 0 && pv.wanted > 0 && arrests === pv.arrests) this.say('lostcops', { delay: 1.2 });
        if (w > 0) { this.chaseT += 0.25; if (this.chaseT > 18) { this.chaseT = 0; this.say('chased'); } } else this.chaseT = 0;
        pv.wanted = w;
        // a fall into the water, a fall flat: something to laugh at
        const p = g.player;
        if (p && g.mode === 'foot') {
            const swim = !!p.swimming, knock = p.knock > 0;
            if ((swim && !pv.swim) || (knock && !pv.knock && w === 0)) this.say('funny', { delay: 0.9 });
            pv.swim = swim; pv.knock = knock;
        }
        // the shops
        const st = g.state;
        if (st !== pv.state) { if (st === 'gunshop' || st === 'bodyshop' || st === 'garage') {
                if (st === 'gunshop' && g.voiceLines) g.voiceLines.keeperSays('shop.gun', 'keeper:gun', 'Gun shop');
                else if (st === 'garage' && g.voiceLines) g.voiceLines.keeperSays('shop.dealer', 'keeper:dealer', 'Dealer');
                this.say('shop', { delay: 1.8 });
            }
            pv.state = st;
        }
        // a car that misses by a hair
        if (g.mode === 'drive' && g.vehicle && (g.vehicle.speed || 0) > 13) this.nearMiss();
        // a bar, a room: the first moment inside
        this.venue();
        // nothing going on: a remark about the night, the rain, a landmark, the others, or nothing at all
        this.ambT -= 0.25;
        if (this.ambT <= 0) { this.ambT = 55 + 55 * Math.random(); if (w === 0) this.ambient(g); }
    }

    nearMiss() {
        const g = this.game, v = g.vehicle, vp = v.group.position;
        for (let i = 0; i < g.vehicles.length; i++) {
            const o = g.vehicles[i];
            if (!o || o === v || !o.npc || !o.group) continue;
            const op = o.group.position, dx = op.x - vp.x, dz = op.z - vp.z;
            if (dx * dx + dz * dz > 11 || Math.abs(op.y - vp.y) > 3) continue;
            const rel = Math.hypot((o.vel ? o.vel.x : 0) - v.vel.x, (o.vel ? o.vel.z : 0) - v.vel.z);
            if (rel < 9) continue;
            if (this.say('nearmiss', { delay: 0.2 }) && g.voiceLines) g.voiceLines.driverSays(o, 'cutoff');
            return;
        }
    }

    venue() {
        const g = this.game, I = g.interiors, V = g.venues, pv = this.prev;
        const ins = I && I.inside ? I.inside.o : null;
        if (ins === pv.venue) return;
        pv.venue = ins;
        if (!ins || !V || !V.rooms) return;
        for (const R of V.rooms.values()) {
            if (R.o !== ins) continue;
            // the keeper, then the player's own remark in a bar
            if (g.voiceLines) g.voiceLines.keeperSays(`venue.${R.kind}`, `venue:${R.site ? R.site.id : R.kind}`, R.kind);
            if (R.kind === 'bar') this.say('bar', { delay: 2.2 });
            return;
        }
    }

    // Chatter, one at a time, the most fitting first
    ambient(g) {
        const P = g.playerPos(), w = g.world.weather;
        // a landmark in sight
        const L = g.world.content && g.world.content.landmarks;
        if (L) {
            for (const k of Object.keys(LANDMARKS)) {
                const o = L[k];
                if (!o || o.x === undefined) continue;
                const d = Math.hypot(o.x - P.x, o.z - P.z);
                if (d < 140 && this.t - (this.seen.get(k) ?? -999) > 600) {
                    if (this.say('landmark', { vars: { lm: LANDMARKS[k] } })) { this.seen.set(k, this.t); return; }
                }
            }
        }
        // one of the others near by
        const R = g.roster;
        if (R && g.mode === 'foot') {
            for (const c of R.chars) {
                if (c.i === g.who || !c.away) continue;
                if (Math.hypot(c.away.x - P.x, c.away.z - P.z) < 14 && this.say('otherchar', { flags: [FOUR[c.i]] })) return;
            }
        }
        const night = g.hour >= 22 || g.hour < 4.5;
        if (w && (w.rain || 0) > 0.25 && this.say('rain')) return;
        if (night && this.say('night')) return;
        this.say('idle');
    }
}
