// Seattle: "Ferry Race" (sea_ferry), by boat. From the water off the end of the ferry terminal's pier, out across the
// bay, round Harbor Island (down its west side, round its south end, up the waterway between the island and SoDo under
// the bridge) and back to the line. The gates are laid by rule, once: the island is the district of that name (its
// seed), and round it, every 30 degrees, the first open water past its shore and 60 m more (open: water there and 35 m
// round it); the line is the water a little past the ends of the piers west of the ferry slip (world/cities/seattle/
// sites.js, left by the terminal's builder). Between them a gate every 160 m or so, wherever the water is open.
// Gold at a quick speedboat's pace (19 m/s over the way), silver and bronze 15 % and 35 % slower; over three times it
// the race is lost. Pay by the medal.

import { DISTRICTS } from '../../../world/plan.js';
import { SEA_SITES } from '../../../world/cities/seattle/sites.js';
import { Boat } from '../../../vehicles/boat.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purse is a reward

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const PURSE = { GOLD: 2400, SILVER: 1500, BRONZE: 800, none: 250 };
const PACE = 19;

export function ferryRace(CG, game) {
    let gates, line;
    const plan = () => game.world.plan;
    const wet = (x, z) => plan().heightAt(x, z) < -1.2;
    const open = (x, z, r = 35) => wet(x, z) && wet(x + r, z) && wet(x - r, z) && wet(x, z + r) && wet(x, z - r);
    // the line: west of the slip, past the ends of the piers, in open water
    const start = () => {
        if (line !== undefined) return line;
        const F = SEA_SITES.FERRY;
        line = null;
        if (!F) return null;
        for (let d = 180; d < 700; d += 20) if (open(F.x - d, F.z)) { line = { x: F.x - d, z: F.z, y: 0 }; break; }
        return line;
    };
    const lay = () => {
        if (gates !== undefined) return gates;
        gates = null;
        const L = start(), isl = DISTRICTS.find((d) => d.miami && d.kind === 'port' && /harbor island/i.test(d.name || ''));
        if (!L || !isl) return null;
        const [cx, cz] = isl.seed;
        // round the island: from the north, west, south, east and back to the north (anticlockwise seen from above)
        const ring = [];
        for (let k = 0; k < 12; k++) {
            const a = -Math.PI / 2 - k * Math.PI / 6, ux = Math.cos(a), uz = Math.sin(a);
            let shore = -1;
            for (let d = 20; d < 1800; d += 10) if (wet(cx + ux * d, cz + uz * d)) { shore = d; break; }
            if (shore < 0) continue;
            for (let d = shore + 60; d < shore + 400; d += 10) { const x = cx + ux * d, z = cz + uz * d; if (open(x, z)) { ring.push({ x, z, y: 0 }); break; } }
        }
        if (ring.length < 8) return null;
        // start at the ring's point nearest the line, round to it again, back to the line
        let bi = 0, bd = 1e18;
        for (let i = 0; i < ring.length; i++) { const d = (ring[i].x - L.x) ** 2 + (ring[i].z - L.z) ** 2; if (d < bd) { bd = d; bi = i; } }
        const loop = [];
        for (let k = 0; k < ring.length; k++) loop.push(ring[(bi + k) % ring.length]);
        loop.push(ring[bi]);
        const way = [L, ...loop, L], out = [];
        let len = 0;
        for (let k = 1; k < way.length; k++) {
            const a = way[k - 1], b = way[k], D = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(D / 160));
            len += D;
            for (let j = 1; j <= n; j++) { const x = a.x + (b.x - a.x) * j / n, z = a.z + (b.z - a.z) * j / n; if (j === n || open(x, z, 20)) out.push({ x, z, y: 0 }); }
        }
        out.len = len; out.par = len / PACE;
        gates = out;
        return gates;
    };
    const boat = () => { const v = game.mode === 'drive' ? game.vehicle : null; return v && v.type === 'boat' ? v : null; };
    return {
        id: 'sea_ferry', name: 'Ferry Race', blurb: 'by boat from the ferry terminal, round Harbor Island and back (a speedboat is lent at the line)', kind: 'any', color: 0x3ad6c0, r: 9, unit: 's',
        // (the marker stands on the dock, at the street nearest the ferry slip: the race lends a speedboat at the line)
        at: () => { const F = SEA_SITES.FERRY; if (!F) return null; const nr = plan().nearestRoad(F.x + 120, F.z, 400); return nr ? { x: nr.x, z: nr.z } : null; },
        start(run) {
            const g = game;
            const G = lay(), L = start();
            if (!G || !L) { g.ui.message('The fog is too thick for racing today', 3); return false; }
            let v = boat();
            if (!v) {
                if (g.mode === 'drive' && g.vehicle) g.exitVehicle();
                v = new Boat(g.world, 0);
                v.place(L.x, g.world.groundAt(L.x, L.z), L.z, -Math.PI / 2);
                v.rental = false;
                g.scene.add(v.group); g.vehicles.push(v); v.syncVisual(1, 0);
                g.enterVehicle(v, true);
                run.lent = v;
            }
            if (v.vel) v.vel.set(0, 0, 0);
            run.s = { i: 0, t: -3, count: 4, note: '' };
            g.ui.message(`Ferry Race: ${(G.len / 1000).toFixed(1)} km round Harbor Island, ${G.length} gates. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, G = gates, v = boat();
            if (!v) return 'fail:You left the boat';
            s.t += dt;
            if (s.t < 0) {
                if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
                const n = Math.ceil(-s.t);
                if (n !== s.count) { s.count = n; g.ui.big(String(n), 0.9); if (g.audio) g.audio.beep(0); }
            } else {
                if (s.count) { s.count = 0; g.ui.big('GO!', 1); if (g.audio) g.audio.beep(1); }
                if (s.t > G.par * 3) return 'fail:Out of time';
                if (CG.near(G[s.i], 16)) {
                    s.i++; s.note = '';
                    if (g.audio) g.audio.beep(2);
                    if (s.i >= G.length) {
                        const t = s.t, medal = CG.medal(t, [G.par, G.par * 1.15, G.par * 1.35], true);
                        run.result = { score: Math.round(t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `round Harbor Island in ${fmt(t)}` };
                        return 'done';
                    }
                }
            }
            if (!s.note) s.note = `gate ${Math.min(s.i + 1, G.length)}/${G.length} &middot; gold ${fmt(G.par)}`;
            run.timer = Math.max(0, s.t); run.note = s.note; run.up = true;
            const p = G[s.i];
            CG.route(p, s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(p, G[s.i + 1] || null, G[s.i > 0 ? s.i - 1 : G.length - 1]);
            return undefined;
        },
        // (the lent boat is handed back at the dock when the race is over, won or lost: the player stands by the marker)
        end(run) {
            CG.gate(null);
            const g = game, v = run && run.lent;
            if (!v) return;
            run.lent = null;
            if (g.vehicle === v && g.mode === 'drive') g.exitVehicle();
            if (g.vehicles.includes(v)) g.removeVehicle(v);
            const m = this.p;
            if (m && g.mode === 'foot') CG.tp(m);
        },
        // (the tests: the boat is moved to the next gate, on the water)
        auto(run) {
            const s = run.s, v = boat(); if (!v || s.t < 0) return;
            const p = gates[s.i];
            v.group.position.set(p.x, v.group.position.y, p.z);
            if (v.pos) v.pos.set(p.x, v.pos.y, p.z);
            if (v.vel) v.vel.set(0, 0, 0);
        },
    };
}
