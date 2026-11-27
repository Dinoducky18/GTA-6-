// Skills that grow with use, for each of the four characters.
//
// The four had fixed numbers from the start (roster.js CAST: driving, shooting, stealth,
// strength, 0 to 1). Those stay where they were and are now the floor of a skill that
// grows: what is done raises it, up to GROW (0.3) above where that character began, and
// never past 1. Three more skills join them, with a starting number for each character:
// stamina, flying and lung capacity.
//
//   stamina   sprinting, swimming, the treadmill      a little more speed on a sprint and in the water
//   strength  the gym's weights and punch bag, blows  harder blows (roster.js), carries loot faster (carryMul)
//   shooting  hits                                    steadier aim, less kick (weapons.js), a quicker reload
//   driving   clean fast driving, stunts, medals      better grip and brakes (roster.js tuneFor)
//   flying    time in the air, landings               the aircraft answer the stick a little quicker (up to 12 %)
//   stealth   walking quietly near people unseen      a crime noticed from nearer (crimes.js), pockets, locks
//   lung      time under water (Ctrl dives while swimming)  breath under water: 12 s plus 40 s at the top
//
// Effects are small and are measured from where the character started, so a save from
// before this piece plays exactly as it did: nothing has been earned yet (GROW x 0).
//
//   game.skills.value(name, who)     0..1, the number the game uses
//   game.skills.grown(name, who)     0..GROW: how much has been earned
//   game.skills.add(name, amount)    earn (amount in the units of `xp`: 1 is all of GROW)
//   game.skills.carryMul()           1 .. 1.3: how much quicker loot is carried (heists may use it)
//   game.skills.reloadMul()          0.85 .. 1: reload time
//   game.skills.serialize() / load(d)       the save's `skills` key
//
// Cost: the update samples what the player is doing four times a second (a few numbers,
// no objects made); the pause menu and the phone's Stats app draw their bars when opened.

export const SKILLS = ['stamina', 'strength', 'shooting', 'driving', 'flying', 'stealth', 'lung'];
export const SKILL_NAMES = { stamina: 'Stamina', strength: 'Strength', shooting: 'Shooting', driving: 'Driving', flying: 'Flying', stealth: 'Stealth', lung: 'Lung capacity' };
// what each character starts with beyond roster.js's four (Mara, Dez, Lena, Tomas)
const START = { stamina: [0.5, 0.4, 0.85, 0.35], flying: [0.3, 0.15, 0.35, 0.25], lung: [0.4, 0.3, 0.6, 0.35] };
export const GROW = 0.3;
// earned per second of doing it (xp: 0..1 is the whole of GROW)
const RATE = { sprint: 1 / 2400, swim: 1 / 1800, sneak: 1 / 3000, air: 1 / 3600, under: 1 / 600, drive: 1 / 5000 };

export class Skills {
    constructor(game) {
        this.game = game;
        this.perfName = 'skills';
        this.xp = [{}, {}, {}, {}];
        this.t = 0; this.cleanT = 0; this.lastHits = null; this.wasAir = false; this.airT = 0;
        this.breath = 1; this.diving = false; this.shapeStep = [0, 0, 0, 0];
        this.note = null;
        this.hook();
    }
    get who() { return this.game.who | 0; }
    base(name, who = this.who) {
        const R = this.game.roster;
        if (START[name]) return START[name][who] ?? 0.3;
        const def = R && R.chars[who] ? R.chars[who].def.skills : null;
        return def && def[name] !== undefined ? def[name] : 0.3;
    }
    xpOf(name, who = this.who) { const x = this.xp[who] && this.xp[who][name]; return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0; }
    value(name, who = this.who) { const b = this.base(name, who); return Math.min(1, b + GROW * this.xpOf(name, who)); }
    grown(name, who = this.who) { return this.value(name, who) - this.base(name, who); }
    // 0..1: how far along what can be earned (for small effects that start at nothing)
    k(name, who = this.who) { return this.grown(name, who) / GROW; }
    add(name, amount, who = this.who) {
        if (!SKILLS.includes(name) || !(amount > 0)) return 0;
        const x = this.xp[who] || (this.xp[who] = {});
        const before = this.value(name, who);
        x[name] = Math.min(1, this.xpOf(name, who) + amount);
        const after = this.value(name, who);
        // a whole point (of 100) gained: a note on screen, at most every few seconds
        if (Math.floor(after * 100) > Math.floor(before * 100)) this.gainedPoint(name, after);
        if (name === 'strength') this.reshape(who);
        return after - before;
    }
    gainedPoint(name, v) {
        const g = this.game;
        if (this.note && g.realTime - this.note < 6) return;
        this.note = g.realTime;
        if (g.ui && g.ui.toast) g.ui.toast(`${SKILL_NAMES[name]} up: ${Math.round(v * 100)}`, { kind: 'info', icon: 'check', secs: 2.5 });
    }
    carryMul() { return 1 + this.k('strength'); }
    reloadMul() { return 1 - 0.15 * this.k('shooting'); }
    breathSecs(who = this.who) { return 12 + 40 * this.value('lung', who); }

    // The muscle that comes with strength: the figure's build grows a little (look.build, width).
    shape(who, look) {
        const k = this.k('strength', who);
        if (!(k > 0)) return look;
        look.build = (look.build || 1) * (1 + 0.12 * k);
        look.width = (look.width || 1) * (1 + 0.05 * k);
        return look;
    }
    // (the figure is made again only when a fifth of what can be earned is crossed)
    reshape(who) {
        const step = Math.floor(this.k('strength', who) * 5);
        if (step === this.shapeStep[who]) return;
        this.shapeStep[who] = step;
        if (who === this.who && this.game.roster && this.game.roster.applyLook) { try { this.game.roster.applyLook(); } catch (e) { /* no figure yet */ } }
    }

    // ------------------------------------------------------------------ hooks into the game
    hook() {
        const g = this.game, R = g.roster, self = this;
        // the four old skills read through here: their floor plus what has been earned
        if (R) {
            R.skill = function (name) { return self.value(name, g.who | 0); };
            const look = R.lookOf.bind(R);
            R.lookOf = (c) => self.shape(c.i, look(c));
        }
        // stamina on a sprint and in the water; diving under (lung capacity)
        const P = g.player;
        if (P && !P._skillWrap) {
            P._skillWrap = true;
            const up = P.update.bind(P);
            P.update = (dt, input, ...rest) => {
                if (self.hold && self.hold(dt)) return;          // (an activity holds the player: the surf board, the parasail)
                const k = self.k('stamina'), keep = P.speedMul;
                const run = input && input.state && input.state.run > 0.5;
                if (k > 0 && (run || P.swimming)) P.speedMul = (keep || 1) * (P.swimming ? 1 + 0.15 * k : 1 + 0.06 * k);
                up(dt, input, ...rest);
                P.speedMul = keep;
                self.dive(dt, input);
            };
        }
        // flying: an aircraft answers the stick a little quicker (its own copy of its type's rates while flown)
        const enter = g.onEnterVehicle, exit = g.onExitVehicle;
        g.onEnterVehicle = (v) => { if (enter) enter(v); self.tunePlane(v, true); };
        g.onExitVehicle = (v) => { if (exit) exit(v); self.tunePlane(v, false); };
        // a quicker reload with practice
        const W = g.weapons;
        if (W && W.startReload && !W._skillWrap) {
            W._skillWrap = true;
            const rl = W.startReload.bind(W);
            W.startReload = (...a) => { const before = W.reloadT; const r = rl(...a); if (before <= 0 && W.reloadT > 0 && W.reloadLen > 0) { const m = self.reloadMul(); W.reloadT *= m; W.reloadLen *= m; } return r; };
        }
        // blows that land with a bat, a knife, a crowbar
        const T = g.crimes && g.crimes.tools;
        if (T && T.land && !T._skillWrap) {
            T._skillWrap = true;
            const land = T.land.bind(T);
            T.land = (blow) => { const r = land(blow); self.add('strength', 0.003); return r; };
        }
    }
    tunePlane(v, on) {
        if (!v || v.type !== 'plane' || !v.T || !Array.isArray(v.T.maxRate)) return;
        if (v.skillT) { v.T = v.skillT; v.skillT = null; }
        const k = this.k('flying');
        if (on && k > 0) { v.skillT = v.T; v.T = { ...v.T, maxRate: v.T.maxRate.map((r) => r * (1 + 0.12 * k)) }; }
    }
    // Ctrl while swimming dives under; up again when Ctrl is let go, or by itself when the breath runs out
    dive(dt, input) {
        const g = this.game, P = g.player;
        const want = P.swimming && input && input.down && (input.down('ControlLeft') || input.down('ControlRight'));
        if (want && this.breath > 0.02) {
            this.diving = true;
            const wl = g.world.waterLevelAt(P.pos.x, P.pos.z), floor = g.world.groundAt(P.pos.x, P.pos.z, P.pos.y);
            P.pos.y = Math.max(floor + 0.3, wl - 3.2);
            this.breath = Math.max(0, this.breath - dt / this.breathSecs());
            this.add('lung', RATE.under * dt);
        } else {
            this.diving = false;
            this.breath = Math.min(1, this.breath + dt / 4);
        }
        if (this.diving && this.breath <= 0.02) { const L = g.loadouts && g.loadouts[g.who]; if (L) L.health = Math.max(1, L.health - 8 * dt); }
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game;
        // (shown every frame: game.js writes the hint after the player's update)
        if (this.diving && g.ui && g.ui.hint) g.ui.hint(`Under water: breath ${Math.round(this.breath * 100)} % (let go of Ctrl to come up)`);
        this.t += dt;
        if (this.t < 0.25) return;
        const t = this.t; this.t = 0;
        if (g.state !== 'playing') return;
        const P = g.player, v = g.vehicle;
        // shooting: hits since the last look
        const W = g.weapons;
        if (W) { if (this.lastHits !== null && W.hits > this.lastHits) this.add('shooting', 0.002 * Math.min(10, W.hits - this.lastHits)); this.lastHits = W.hits; }
        if (g.mode === 'foot' && P) {
            const sp = P.speed || 0;
            if (P.swimming && sp > 0.6) this.add('stamina', RATE.swim * t);
            else if (sp > 5.2) this.add('stamina', RATE.sprint * t);
            // sneaking: walking slowly near people with no one looking for you
            else if (sp > 0.4 && sp < 2.2 && !(g.police && g.police.wanted > 0) && g.peds) {
                let near = 0;
                const L = g.peds.list;
                for (let i = 0; i < L.length && near < 1; i++) { const q = L[i]; if (Math.abs(q.x - P.pos.x) < 10 && Math.abs(q.z - P.pos.z) < 10 && q.mode !== 'dead' && q.mode !== 'flee') near++; }
                if (near) this.add('stealth', RATE.sneak * t);
            }
            this.cleanT = 0;
        } else if (g.mode === 'drive' && v) {
            if (v.type === 'plane' || v.type === 'heli') {
                const air = !v.onGround;
                if (air) { this.add('flying', RATE.air * t); this.airT += t; }
                else if (this.wasAir && this.airT > 8 && v.speed < 40 && !v.crashed) { this.add('flying', 0.01); this.airT = 0; }
                if (!air && v.speed < 2) this.airT = 0;
                this.wasAir = air;
            } else if (v.type === 'car' || v.type === 'bike') {
                // clean driving: fast, and no new damage, for ten seconds at a time
                const dmg = v.damage || 0;
                if (v.speed > 15 && dmg <= (this.lastDmg ?? dmg) + 0.001) { this.cleanT += t; if (this.cleanT >= 10) { this.cleanT = 0; this.add('driving', 0.002); } }
                else this.cleanT = 0;
                this.lastDmg = dmg;
                // stunts: a jump (a second or more in the air) landed
                const air = v.groundedCount === 0 && (v.airTime || 0) > 0.15;
                if (air) this.airT += t;
                else { if (this.wasAir && this.airT >= 1) this.add('driving', 0.008); this.airT = 0; }
                this.wasAir = air;
            }
        }
    }

    // The gym's sets (venue_games.js): weights and the punch bag build strength, the treadmill stamina.
    gym(kind, frac, clean) {
        const k = Math.max(0, Math.min(1, frac)) * (clean ? 1 : 0.5);
        if (kind === 'treadmill') this.add('stamina', 0.04 * k);
        else this.add('strength', 0.05 * k);
    }

    // ------------------------------------------------------------------ shown
    rows(who = this.who) { return SKILLS.map((n) => ({ id: n, name: SKILL_NAMES[n], v: this.value(n, who), base: this.base(n, who) })); }
    bar(v) { const n = Math.round(v * 10); return '■'.repeat(n) + '□'.repeat(10 - n); }
    // the pause menu's panel (game.js calls it when the pause screen is drawn)
    pauseShow() {
        if (typeof document === 'undefined') return;
        let el = document.getElementById('pauseskills');
        if (!el) {
            const menu = document.getElementById('pausemenu');
            if (!menu) return;
            el = document.createElement('div');
            el.id = 'pauseskills'; el.className = 'small skillbox';
            el.setAttribute('aria-label', 'Skills');
            const note = document.getElementById('pausenote');
            menu.insertBefore(el, note || null);
        }
        const R = this.game.roster, name = R ? R.cur.def.short : 'You';
        el.innerHTML = `<b>${name}'s skills</b>` + this.rows().map((r) => `<div class="skillrow" data-skill="${r.id}"><span>${r.name}</span><i style="--v:${(r.v * 100).toFixed(0)}%"></i><b>${Math.round(r.v * 100)}</b></div>`).join('');
    }
    // the phone's Stats app (phone/stats.js): a line a skill under each character
    phoneRows(pair, who) { for (const r of this.rows(who)) pair(r.name, `${Math.round(r.v * 100)}${r.v > r.base + 0.005 ? ` (+${Math.round((r.v - r.base) * 100)})` : ''}`); }

    serialize() { return { v: 1, xp: this.xp.map((o) => { const c = {}; for (const n of SKILLS) if (o && o[n] > 0) c[n] = Math.round(o[n] * 10000) / 10000; return c; }) }; }
    load(d) {
        this.xp = [{}, {}, {}, {}];
        this.breath = 1; this.diving = false;
        if (d && Array.isArray(d.xp)) d.xp.slice(0, 4).forEach((o, i) => { if (o && typeof o === 'object') for (const n of SKILLS) if (Number.isFinite(o[n])) this.xp[i][n] = Math.max(0, Math.min(1, o[n])); });
        this.shapeStep = [0, 1, 2, 3].map((i) => Math.floor(this.k('strength', i) * 5));
    }
}

export function installSkills(game) {
    if (game.skills) return game.skills;
    const S = game.skills = new Skills(game);
    game.systems.push(S);
    return S;
}
