// sbs-hd-activities: the street-racing ladder.
//
// Eight rivals, each faster than the last (RIVALS). At any street-racing meet (sites.js),
// in a car, E races the next rival on the ladder (once all eight are beaten: a rematch with
// the champion for a smaller purse). The course runs along the roads from the meet
// (activities.js raceRoute: always the same for that meet and rung), its gates are the
// races' own. The rival's car is driven along the course by script (kinematic: placed on
// the line each frame, slowing for corners, a little faster when behind and a little slower
// when far ahead), so a race is a race whatever the traffic does.
//
// Beat a rival: the purse and a car part (a free level of that upgrade, fitted at any body
// shop's Performance tab, the parts are kept until fitted). Lose: nothing but the race.
//
// Nothing is made in a frame: the course and the rival's car are made at the start.

import { usd } from '../prices.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };

// [name, car, top speed m/s, purse, part] (purse: round 31: 2026 dollars, prices.js, a reward)
export const RIVALS = [
    { name: 'Kip Marlowe', car: 'hatch', vmax: 19, purse: usd('reward', 1200), part: 'tyres' },
    { name: 'Rosa "Ripcord" Vance', car: 'saloon', vmax: 21, purse: usd('reward', 1800), part: 'brakes' },
    { name: 'Tobias Quell', car: 'wrx', vmax: 23, purse: usd('reward', 2600), part: 'engine' },
    { name: 'Juno Hartigan', car: 'evo', vmax: 25, purse: usd('reward', 3600), part: 'suspension' },
    { name: 'Marcus "Two-Step" Bell', car: 'mustang', vmax: 27, purse: usd('reward', 5000), part: 'turbo' },
    { name: 'Ines Calloway', car: 'm3', vmax: 29, purse: usd('reward', 7000), part: 'nitrous' },
    { name: 'Viktor Sable', car: 'supra', vmax: 31, purse: usd('reward', 9500), part: 'engine' },
    { name: 'Augustin "The Regent" Pryce', car: 'super', vmax: 34, purse: usd('reward', 15000), part: 'turbo' },
];
export const REMATCH = 0.4;          // a rematch with the champion pays this share of the purse
const SIDE = 2.6;                    // metres the rival's line is off the middle of the road

export class Ladder {
    constructor(hub) { this.hub = hub; this.game = hub.game; this.act = hub.act; }
    get st() { return this.hub.st.race; }
    next() { return Math.min(this.st.rung, RIVALS.length - 1); }
    hintFor(site) {
        const r = this.st.rung;
        if (r >= RIVALS.length) return `E: ${site.name}: rematch the champion, ${RIVALS[RIVALS.length - 1].name}`;
        return `E: ${site.name}: race ${RIVALS[r].name} (rival ${r + 1} of ${RIVALS.length}, ${money(RIVALS[r].purse)})`;
    }
    start(site) {
        const g = this.game, v = g.vehicle, A = this.act;
        if (!this.hub.canStart()) return false;
        if (!v || v.type !== 'car') { g.ui.message('Street races need a car', 2.5); return false; }
        const rematch = this.st.rung >= RIVALS.length, ri = this.next(), R = RIVALS[ri];
        const route = A.raceRoute(site, 500 + ri * 13 + site.id * 7);
        if (!route || route.length < 4) { g.ui.message('No course from here tonight', 2.5); return false; }
        // the grid: the player in the lane, the rival beside
        const s = g.laneSpot(site.edge, site.t);
        const W = g.world;
        v.place(s.x, W.groundAt(s.x, s.z), s.z, s.yaw); v.vel.set(0, 0, 0);
        // the rival's line: the grid, then the gates
        const pts = [{ x: s.x + Math.cos(s.yaw) * SIDE, z: s.z - Math.sin(s.yaw) * SIDE }];
        for (const p of route) pts.push({ x: p.x, z: p.z });
        const cum = new Float64Array(pts.length);
        for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        // the slowest the rival takes the bend at each point (1: flat out)
        const corner = new Float32Array(pts.length).fill(1);
        for (let i = 1; i < pts.length - 1; i++) {
            const ax = pts[i].x - pts[i - 1].x, az = pts[i].z - pts[i - 1].z, bx = pts[i + 1].x - pts[i].x, bz = pts[i + 1].z - pts[i].z;
            const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
            const cos = (ax * bx + az * bz) / (la * lb), ang = Math.acos(Math.max(-1, Math.min(1, cos)));
            corner[i] = Math.max(0.35, 1 - 0.7 * ang / Math.PI * 1.6);
        }
        const rival = g.spawnCar(R.car, pts[0].x, pts[0].z, s.yaw, { paint: [0xffc837, 0x00abeb, 0xc8102e, 0x111111, 0xf4f4f4, 0x6a1b9a, 0xff6a13, 0x051a53][ri], finish: ri >= 6 ? 'pearl' : 'metallic' });
        rival.mission = true; rival.awake = false;
        rival.place(pts[0].x, W.groundAt(pts[0].x, pts[0].z), pts[0].z, s.yaw);
        const self = this;
        const c = {
            kind: 'ladder', job: 'ladder', site, rung: ri, rival, R, rematch, route, pts, cum, corner, total: cum[pts.length - 1],
            idx: 0, d: 0, sp: 0, seg: 0, time: -3, car: v, startedAt: g.realTime, hudT: 0, target: route[0], blip: null, rblip: null, won: false, done: false,
            update(dt) { self.update(this, dt); },
            blips(out) { self.blips(this, out); },
            onEnd() { self.ended(this); },
        };
        A.current = c;
        A.setMarkersVisible(false);
        g.ui.big('3', 0.9);
        if (g.audio && g.audio.beep) g.audio.beep(0);
        g.ui.message(`${R.name} in the ${rival.name}: ${(c.total / 1000).toFixed(1)} km, first to the last gate${rematch ? ' (rematch)' : ''}`, 4);
        return true;
    }
    // where the rival is at distance d along its line (placed on the road)
    placeRival(c) {
        const P = c.pts, cum = c.cum, W = this.game.world;
        while (c.seg < P.length - 2 && cum[c.seg + 1] < c.d) c.seg++;
        const i = c.seg, a = P[i], b = P[i + 1], l = cum[i + 1] - cum[i] || 1;
        const t = Math.max(0, Math.min(1, (c.d - cum[i]) / l));
        const ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
        // (off to the right of the line, as a car keeps to its side of the road)
        const x = a.x + (b.x - a.x) * t - uz * SIDE, z = a.z + (b.z - a.z) * t + ux * SIDE;
        c.rival.place(x, W.groundAt(x, z), z, Math.atan2(ux, uz));
    }
    // how far the player is along the course (gates passed, less the way to the next)
    progress(c) {
        const g = this.game, p = g.playerPos(), cp = c.route[c.idx];
        if (!cp) return c.total;
        return Math.max(0, c.cum[c.idx + 1] - Math.hypot(p.x - cp.x, p.z - cp.z));
    }
    update(c, dt) {
        const g = this.game, A = this.act, v = g.vehicle;
        if (!v || v !== c.car) { this.finish(c, false, 'Race abandoned'); return; }
        if (!g.vehicles.includes(c.rival)) { this.finish(c, false, 'Race called off'); return; }
        const prev = c.time;
        c.time += dt;
        if (c.time < 0) {
            v.controls.throttle = 0; v.controls.brake = 1;
            if (Math.ceil(prev) !== Math.ceil(c.time)) { g.ui.big(String(Math.ceil(-c.time) || 'GO!'), 0.9); if (g.audio && g.audio.beep) g.audio.beep(Math.ceil(-c.time) ? 0 : 1); }
        } else {
            if (prev < 0) { g.ui.big('GO!', 1); if (g.audio && g.audio.beep) g.audio.beep(1); }
            // the rival: towards the corner ahead's speed, a little help when behind
            const R = c.R, next = Math.min(c.pts.length - 1, c.seg + 1);
            const toCorner = c.cum[next] - c.d;
            let want = R.vmax * (toCorner < 45 ? c.corner[next] + (1 - c.corner[next]) * (toCorner / 45) : 1);
            const gap = c.d - this.progress(c);
            if (gap > 120) want *= 0.9; else if (gap < -120) want *= 1.08;
            c.sp += Math.max(-9 * dt, Math.min(6.5 * dt * (1 - c.sp / (R.vmax * 1.15)), want - c.sp));
            c.d = Math.min(c.total, c.d + c.sp * dt);
        }
        this.placeRival(c);
        // the gates (the races' own two)
        const cp = c.route[c.idx], nx = c.route[c.idx + 1];
        const gate = A.checkpointMesh, last = c.idx === c.route.length - 1;
        gate.visible = true; gate.position.set(cp.x, cp.y, cp.z);
        const pc = c.idx > 0 ? c.route[c.idx - 1] : c.pts[0];
        gate.rotation.y = Math.atan2(cp.x - pc.x, cp.z - pc.z);
        gate.userData.mat.color.setHex(last ? 0x7dff9a : 0xff3d9a);
        A.nextGate.visible = !!nx;
        if (nx) { A.nextGate.position.set(nx.x, nx.y, nx.z); A.nextGate.rotation.y = Math.atan2(nx.x - cp.x, nx.z - cp.z); }
        c.target = cp;
        A.gpsTarget = cp; A.gpsLabel = last ? 'Street race: finish' : `Street race: gate ${c.idx + 1}`;
        const p = v.group.position;
        if (c.time > 0 && Math.hypot(p.x - cp.x, p.z - cp.z) < 10) {
            c.idx++;
            if (g.audio && g.audio.beep) g.audio.beep(2);
            if (c.idx >= c.route.length) { this.finish(c, c.d < c.total, null); return; }
        }
        if (c.d >= c.total && c.time > 0) { this.finish(c, false, null); return; }
        c.hudT -= dt;
        if (c.hudT <= 0) {
            c.hudT = 0.2;
            const ahead = this.progress(c) >= c.d;
            g.ui.mission(`STREET RACE &middot; ${c.R.name}${c.rematch ? ' (rematch)' : ` &middot; rival ${c.rung + 1} of ${RIVALS.length}`}<br><span style="font-size:28px">${fmt(Math.max(0, c.time))}</span> &middot; <span style="color:${ahead ? '#7dff9a' : '#ff5a5a'}">${ahead ? '1st' : '2nd'}</span><br><span style="font-size:14px">gate ${c.idx + 1}/${c.route.length} &middot; ${money(c.rematch ? c.R.purse * REMATCH : c.R.purse)} &middot; X gives up</span>`);
        }
        if (g.input.consume('cancel')) this.finish(c, false, 'You gave up the race');
    }
    finish(c, won, msg) {
        const g = this.game, st = this.st;
        if (c.done) return;
        c.done = true; c.won = won; c.secs = Math.max(0, c.time);
        let text = msg;
        if (won) {
            const purse = this.act.map.pay(c.rematch ? c.R.purse * REMATCH : c.R.purse, 'street race');
            c.purse = purse;
            st.wins++; st.earned += purse;
            if (!c.rematch) {
                st.rung = Math.max(st.rung, c.rung + 1);
                const parts = this.hub.st.parts;
                parts[c.R.part] = (parts[c.R.part] || 0) + 1;
                c.part = c.R.part;
            }
            if (!st.best[c.rung] || c.secs < st.best[c.rung]) st.best[c.rung] = Math.round(c.secs * 100) / 100;
            g.ui.big('YOU WIN', 3);
            if (g.audio && g.audio.fanfare) g.audio.fanfare();
            text = `You beat ${c.R.name} in ${fmt(c.secs)}: +${money(purse)}${c.part ? `, and a ${this.hub.partName(c.part)} part` : ''}`;
        } else if (!msg) {
            st.losses++;
            g.ui.big('BEATEN', 2.5);
            text = `${c.R.name} got there first`;
        } else st.losses++;
        this.act.endActivity(text);
        if (g.autosaveSoon) g.autosaveSoon('street race');
    }
    blips(c, out) {
        if (c.target) { const b = c.blip || (c.blip = { size: 6, edge: true, cat: 'objective', color: '#ff3d9a', kind: 'street race: the next gate' }); b.x = c.target.x; b.z = c.target.z; b.label = 'Street race: next gate'; out.push(b); }
        const rp = c.rival.group.position, r = c.rblip || (c.rblip = { size: 4, edge: false, cat: 'objective', color: '#ff5a5a', kind: 'your rival' });
        r.x = rp.x; r.z = rp.z; r.label = c.R.name; out.push(r);
    }
    ended(c) {
        const g = this.game;
        if (!c.done) { c.done = true; this.st.losses++; }
        if (g.vehicles.includes(c.rival)) g.removeVehicle(c.rival);
        this.hub.summary({
            title: c.won ? 'Street race won' : 'Street race lost', job: 'ladder', earned: c.purse || 0, secs: g.realTime - c.startedAt,
            rows: [['Rival', `${c.R.name} (${c.rival.name})`], ['Your time', c.won ? fmt(c.secs || 0) : 'did not finish first'], ['Course', `${(c.total / 1000).toFixed(1)} km, ${c.route.length} gates`], ['Part won', c.part ? this.hub.partName(c.part) : 'none'], ['Ladder', `${Math.min(this.st.rung, RIVALS.length)} of ${RIVALS.length} beaten`]],
        });
    }
}
