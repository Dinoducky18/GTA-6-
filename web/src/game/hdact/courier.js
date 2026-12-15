// sbs-hd-activities: the courier shift.
//
// At a courier depot (sites.js), in any car or van, E starts a shift. Each level is a
// round of parcels for kerbs round the town; every drop is on the maps and the nearest one
// has the route and a ring. Stop within 9 m of a drop (under 3 m/s) and the parcel is
// handed over. Fragile parcels (marked) pay more but lose value with every crash; one hit
// hard enough breaks it and it pays nothing. A round has a clock; a round finished in time
// pays a bonus for the seconds left; a round more than a minute late ends the shift.
//
// Rising difficulty, per level L (1, 2, 3 ...):
//   parcels      min(2 + L, 7)
//   fragile      share 0.15 L, at most 0.6 of them (from level 2)
//   drops        250 to 600 + 60 L metres from the last one (at most 1,200 m)
//   clock        40 s + the straight-line metres / (14 + 0.5 L) m/s
//   pay          a parcel: $60 + 0.12 a metre; fragile x 1.6 x what is left of it;
//                round bonus $4 a second left; everything x (1 + 0.1 (L - 1))
//
// Nothing is made in a frame: the parcels of a round are made when it starts (a few
// objects), the HUD's text is rebuilt five times a second.

import { clamp } from '../../core/rng.js';
import { rate } from '../prices.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
export const COURIER = { reach: 9, slow: 3, late: 60, crash: 4, fragileShare: 0.15, fragileMax: 0.6, baseClock: 40 };

export function courierRound(level) {
    const n = Math.min(2 + level, 7);
    const fragile = level < 2 ? 0 : Math.floor(n * Math.min(COURIER.fragileMax, COURIER.fragileShare * level));
    const rMax = Math.min(1200, 600 + 60 * level);
    const speed = 14 + 0.5 * level;
    return { n, fragile, rMin: 250, rMax, speed, payK: 1 + 0.1 * (level - 1) };
}
export function parcelPay(dist, fragile, hp, payK) {
    const base = rate('job', 60 + 0.12 * dist);      // (round 31: 2026 dollars, prices.js: courier pay is legal job pay)
    return Math.round(base * (fragile ? 1.6 * hp : 1) * payK);
}

export class Courier {
    constructor(hub) {
        this.hub = hub; this.game = hub.game; this.act = hub.act;
    }
    canStart() { return this.hub.canStart(); }
    start(site) {
        const g = this.game, v = g.vehicle;
        if (!this.canStart()) return false;
        if (!v || v.type !== 'car') { g.ui.message('Courier work needs a car or a van', 2.5); return false; }
        const self = this;
        const c = {
            kind: 'courier', job: 'courier', car: v, site, level: 1, earned: 0, delivered: 0, fragileOK: 0, broken: 0, rounds: 0,
            time: 0, limit: 0, parcels: [], target: null, hudT: 0, away: 0, label: '', startedAt: g.realTime, tips: 0,
            update(dt) { self.update(this, dt); },
            blips(out) { self.blips(this, out); },
            onEnd() { self.ended(this); },
            onCrashHit(impact) { self.crash(this, impact); },
        };
        this.act.current = c;
        this.act.setMarkersVisible(false);
        this.cur = c;
        g.ui.big('COURIER', 1.8);
        this.round(c);
        return this.act.current === c;
    }
    // A new round of parcels from where the car is now.
    round(c) {
        const g = this.game, map = this.act.map, R = courierRound(c.level);
        const P = g.playerPos();
        c.parcels.length = 0;
        let from = { x: P.x, z: P.z }, straight = 0;
        for (let i = 0; i < R.n; i++) {
            const sp = map ? map.callSpot(from, R.rMin, R.rMax) : null;
            if (!sp) break;
            const fragile = i >= R.n - R.fragile;
            c.parcels.push({ x: sp.x, z: sp.z, dist: sp.dist, fragile, hp: 1, done: false, where: g.world.districtName ? g.world.districtName(sp.x, sp.z) : 'a kerb', blip: null });
            straight += sp.dist;
            from = sp;
        }
        if (!c.parcels.length) { this.act.endActivity('No parcels right now'); return; }
        c.limit = Math.round(COURIER.baseClock + straight / R.speed);
        c.time = 0; c.payK = R.payK;
        const nf = c.parcels.filter((p) => p.fragile).length;
        g.ui.message(`Level ${c.level}: ${c.parcels.length} parcels${nf ? `, ${nf} fragile (drive gently)` : ''}. ${c.limit} s.`, 4);
        if (this.hub.notify) this.hub.notify('Swiftbox Dispatch', `Round ${c.level}: ${c.parcels.length} parcels${nf ? `, ${nf} of them fragile` : ''}. The drops are on your map.`);
    }
    crash(c, impact) {
        if (impact < COURIER.crash) return;
        let hit = 0;
        for (const p of c.parcels) {
            if (p.done || !p.fragile || p.hp <= 0) continue;
            // a hard knock breaks it; a light one takes a share of what it is worth
            const loss = clamp((impact - COURIER.crash) / 10 + 0.2, 0.2, 1);
            p.hp = Math.max(0, p.hp - loss);
            hit++;
        }
        if (hit) {
            const g = this.game, left = c.parcels.filter((p) => p.fragile && !p.done && p.hp > 0).length;
            g.ui.message(left < hit ? 'Crunch: a fragile parcel is broken' : 'Careful: the fragile parcels took a knock', 2.5);
            if (g.audio && g.audio.beep) g.audio.beep(3);
        }
    }
    nearest(c, P) {
        let best = null, bd = 1e18;
        for (const p of c.parcels) { if (p.done) continue; const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2; if (d < bd) { bd = d; best = p; } }
        return best;
    }
    update(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle;
        if (!g.vehicles.includes(c.car)) { this.hub.endJob(c, 'The car is gone'); return; }
        if (g.weapons && (g.weapons.down || g.weapons.health <= 0)) { this.hub.endJob(c, 'Shift over'); return; }
        c.time += dt;
        if (v !== c.car) {
            c.away += dt;
            if (c.away > 40) { this.hub.endJob(c, 'Shift over: you left the car'); return; }
            g.ui.hint(`Get back into the car with the parcels (${Math.ceil(40 - c.away)} s)`);
        } else c.away = 0;
        const P = g.playerPos(), t = this.nearest(c, P);
        c.target = t;
        if (t) {
            a.placeFare(t);
            a.gpsTarget = t; a.gpsLabel = `Parcel for ${t.where}`;
            const d = Math.hypot(P.x - t.x, P.z - t.z);
            if (v === c.car && d < COURIER.reach && v.speed < COURIER.slow) this.deliver(c, t);
        }
        if (a.current !== c) return;
        const left = c.limit - c.time;
        if (left < -COURIER.late) { this.hub.endJob(c, 'Shift over: the round was too late'); return; }
        c.hudT -= dt;
        if (c.hudT <= 0) {
            c.hudT = 0.2;
            const n = c.parcels.length;
            let done = 0;
            for (const p of c.parcels) if (p.done) done++;
            let frag = '';
            for (const p of c.parcels) if (p.fragile && !p.done) frag += `<span style="color:${p.hp > 0.6 ? '#7dff9a' : p.hp > 0 ? '#ffc23a' : '#ff5a5a'}">&#9632;</span>`;
            const dist = t ? Math.hypot(P.x - t.x, P.z - t.z) : 0;
            g.ui.mission(`COURIER &middot; level ${c.level} &middot; parcel ${Math.min(n, done + 1)} of ${n}<br><span style="font-size:26px">${(dist / 1000).toFixed(2)} km</span> &middot; ${left > 0 ? `${Math.ceil(left)} s` : `<span style="color:#ff5a5a">late ${Math.ceil(-left)} s</span>`}<br><span style="font-size:14px">${frag ? `fragile ${frag} &middot; ` : ''}${money(c.earned)} &middot; E ends the shift</span>`);
        }
        if (v === c.car && g.input.consume('start')) this.hub.endJob(c, 'Shift over');
    }
    deliver(c, p) {
        const g = this.game;
        p.done = true;
        const broken = p.fragile && p.hp <= 0;
        let pay = broken ? 0 : parcelPay(p.dist, p.fragile, p.hp, c.payK);
        if (broken) c.broken++;
        else { c.delivered++; if (p.fragile && p.hp >= 0.999) c.fragileOK++; }
        const st = this.hub.st.courier;
        if (!broken) { st.parcels++; if (p.fragile && p.hp >= 0.999) st.fragile++; }
        if (pay) { pay = this.act.map.pay(pay, 'courier'); c.earned += pay; }
        g.ui.message(broken ? `Parcel for ${p.where}: broken, nothing paid` : `Parcel for ${p.where} delivered${p.fragile ? (p.hp >= 0.999 ? ' (fragile, not a scratch)' : ` (fragile, ${Math.round(p.hp * 100)} % intact)`) : ''}: +${money(pay)}`, 3);
        if (c.parcels.every((q) => q.done)) {
            const left = Math.max(0, c.limit - c.time);
            const bonus = left > 0 ? this.act.map.pay(Math.round(rate('job', left * 4 * c.payK)), 'courier') : 0;
            c.earned += bonus; c.rounds++;
            st.lv = Math.max(st.lv, c.level); st.n++;
            this.hub.levelDone('courier', c.level);
            g.ui.message(`Round ${c.level} done${bonus ? `: +${money(bonus)} for ${Math.round(left)} s to spare` : ' (late: no bonus)'}`, 3.5);
            c.level++;
            this.round(c);
        }
    }
    blips(c, out) {
        for (const p of c.parcels) {
            if (p.done) continue;
            const b = p.blip || (p.blip = { size: 5, edge: true, cat: 'objective' });
            b.x = p.x; b.z = p.z; b.color = p.fragile ? '#ff9f43' : '#c8ff6a';
            b.label = `Parcel for ${p.where}${p.fragile ? ' (fragile)' : ''}`; b.kind = 'courier: stop here to hand the parcel over';
            out.push(b);
        }
    }
    ended(c) {
        if (this.cur === c) this.cur = null;
        this.act.fareMarker.hidden = true;
        const st = this.hub.st.courier;
        st.best = Math.max(st.best, c.earned); st.earned += c.earned; st.shifts++;
        this.hub.summary({
            title: 'Courier shift', job: 'courier', earned: c.earned, secs: this.game.realTime - c.startedAt,
            rows: [['Levels done', String(c.rounds)], ['Parcels delivered', String(c.delivered)], ['Fragile, not a scratch', String(c.fragileOK)], ['Broken on the way', String(c.broken)], ['Best level', String(st.lv)], ['Best shift', money(st.best)]],
        });
    }
}
