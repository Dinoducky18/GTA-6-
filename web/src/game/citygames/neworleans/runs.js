// New Orleans' activities (round 30). Every place is found by rule: a landmark by its id, the road graph, the line of an
// avenue of the map by its name (world/cities/neworleans/sites.js chainOf), the river's edge; nothing is a coordinate.
//
// "Second Line" (nola_secondline), on foot: a brass-band parade's route through the old quarter, from Congo Square
// round the streets of the French Quarter to the cathedral and the river, gate to gate along the streets (the
// quickest-road search Atlanta's series uses, ../atlanta/roads.js, through three junctions found by rule round the
// Quarter). Gold at a quick runner's pace.
// "Streetcar Chase" (nola_streetcar), driven: down Saint Charles Avenue under the oaks along the streetcar's own line,
// gate to gate every 140 m for about four kilometres, beating the car you are chasing (the par is a quick driver's).
// "Levee Run" (nola_levee), on foot: along the levee walk between the avenue and the river, gates every 45 m on the
// grass a set way back from the water's edge.
// All three: gold at the par, silver that and 15 %, bronze that and 35 %; over three times it the run is lost. Pay by
// the medal. Nothing is made in a frame: the routes are laid once, when first asked for.

import { gatesThrough, junctionAway } from '../atlanta/roads.js';
import { chainOf, measure, along, NOLA_SITES } from '../../../world/cities/neworleans/sites.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purses are rewards

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const wheels = (g) => { const v = g.mode === 'drive' ? g.vehicle : null; return v && (v.type === 'car' || v.type === 'bike') ? v : null; };

// ---------------------------------------------------------------- a run on foot through a list of gates
function footRun(CG, game, def, lay, purse, r = 6) {
    let gates;
    const route = () => (gates === undefined ? (gates = lay() || null) : gates);
    return {
        ...def, kind: 'foot', unit: 's',
        at: () => { const G = route(); return G ? { x: G[0].x, z: G[0].z } : null; },
        start(run) {
            const G = route();
            if (!G) { game.ui.message(`${def.name} is called off today`, 3); return false; }
            run.s = { i: 1, t: 0, note: '' };
            game.ui.message(`${def.name}: ${(G.len / 1000).toFixed(1)} km, ${G.length - 1} gates. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, G = route();
            if (g.mode !== 'foot') return 'fail:On foot for this one';
            s.t += dt;
            if (s.t > G.par * 3) return 'fail:Out of time';
            if (CG.near(G[s.i], r)) {
                s.i++; s.note = '';
                if (g.audio) g.audio.beep(2);
                if (s.i >= G.length) {
                    const medal = CG.medal(s.t, [G.par, G.par * 1.15, G.par * 1.35], true);
                    run.result = { score: Math.round(s.t * 100) / 100, unit: 's', low: true, pay: usd('reward', purse[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km in ${fmt(s.t)}` };
                    return 'done';
                }
            }
            if (!s.note) s.note = `gate ${s.i}/${G.length - 1} &middot; gold ${fmt(G.par)}`;
            run.timer = s.t; run.up = true; run.note = s.note;
            CG.route(G[s.i], s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(G[s.i], G[s.i + 1] || null, G[s.i - 1]);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { CG.tp(route()[run.s.i]); },
    };
}

// ---------------------------------------------------------------- a driven run through a list of gates
function driveRun(CG, game, def, lay, purse) {
    let gates;
    const route = () => (gates === undefined ? (gates = lay() || null) : gates);
    return {
        ...def, kind: 'drive', unit: 's',
        at: () => { const G = route(); return G ? { x: G.start.x, z: G.start.z } : null; },
        start(run) {
            const g = game, v = wheels(g), G = route();
            if (!v) { g.ui.message(`${def.name} is for cars and motorbikes`, 3); return false; }
            if (!G) { g.ui.message('The avenue is closed for a parade today', 3); return false; }
            v.place(G.start.x, g.world.groundAt(G.start.x, G.start.z), G.start.z, G.start.yaw);
            v.vel.set(0, 0, 0);
            run.s = { i: 0, t: -3, count: 4, note: '' };
            g.ui.message(`${def.name}: ${(G.len / 1000).toFixed(1)} km, ${G.length} gates. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, v = g.vehicle, G = route();
            if (g.mode !== 'drive' || !v) return 'fail:You left the vehicle';
            s.t += dt;
            if (s.t < 0) {
                if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
                const n = Math.ceil(-s.t);
                if (n !== s.count) { s.count = n; g.ui.big(String(n), 0.9); if (g.audio) g.audio.beep(0); }
            } else {
                if (s.count) { s.count = 0; g.ui.big('GO!', 1); if (g.audio) g.audio.beep(1); }
                if (s.t > G.par * 3) return 'fail:Out of time';
                if (CG.near(G[s.i], 12)) {
                    s.i++;
                    if (g.audio) g.audio.beep(2);
                    if (s.i >= G.length) {
                        const t = s.t, medal = CG.medal(t, [G.par, G.par * 1.15, G.par * 1.35], true);
                        run.result = { score: Math.round(t * 100) / 100, unit: 's', low: true, pay: usd('reward', purse[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km in ${fmt(t)}` };
                        return 'done';
                    }
                    s.note = '';
                }
            }
            if (!s.note) s.note = `gate ${Math.min(s.i + 1, G.length)}/${G.length} &middot; gold ${fmt(G.par)}`;
            run.timer = Math.max(0, s.t); run.note = s.note; run.up = true;
            const p = G[s.i];
            CG.route(p, s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(p, G[s.i + 1] || null, s.i > 0 ? G[s.i - 1] : G.start);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { const s = run.s; if (s.t >= 0) CG.tp(route()[s.i]); },
    };
}

// the line of an avenue of the map: the one the static builders found (the same rule), or found again here
function avenueLine(game, key, name) {
    const l = NOLA_SITES.lines[key] || chainOf(game.world.plan, name);
    return l ? measure(l) : null;
}

// "Second Line": from Congo Square through three junctions round the Quarter to the cathedral square, on the streets
export function secondLine(CG, game) {
    return footRun(CG, game, {
        id: 'nola_secondline', name: 'Second Line', blurb: 'on foot behind the brass band: Congo Square, round the old quarter\'s streets, to the cathedral', color: 0xd4a62a, r: 3,
    }, () => {
        const net = game.net, a = CG.place({ landmark: 'city_nola_congo' }, 'nola_sl:a'), b = CG.place({ landmark: 'city_nola_square' }, 'nola_sl:b');
        if (!net || !a || !b) return null;
        const home = net.nearestNode(a.x, a.z), end = net.nearestNode(b.x, b.z), N = net.nodes, h = N[home], e = N[end];
        // three turns of the route: junctions 250 to 600 m from the start, on the Quarter's side, each further round
        const stops = [home];
        for (let k = 0; k < 3; k++) {
            const id = junctionAway(net, home, 250 + k * 120, 600 + k * 120, (k + 0.5) / 3, (n) => Math.hypot(n.x - e.x, n.z - e.z) < Math.hypot(h.x - e.x, h.z - e.z) + 150 && Math.hypot(n.x - e.x, n.z - e.z) > 120);
            if (id >= 0 && id !== stops[stops.length - 1]) stops.push(id);
        }
        stops.push(end);
        const G = gatesThrough(net, stops, 45);
        if (!G || G.length < 6) return null;
        // (on foot: the par is a quick runner's, 4.6 m/s, not a driver's)
        G.par = G.len / 4.6;
        G.unshift({ x: h.x, z: h.z });
        return G;
    }, { GOLD: 1100, SILVER: 700, BRONZE: 400, none: 100 }, 6);
}

// "Streetcar Chase": down Saint Charles Avenue along the streetcar's line, about four kilometres from the car barn's end
export function streetcarChase(CG, game) {
    return driveRun(CG, game, {
        id: 'nola_streetcar', name: 'Streetcar Chase', blurb: 'a drive down Saint Charles Avenue under the oaks, along the streetcar\'s line, gate to gate', color: 0x3aa85a, r: 4,
    }, () => {
        const line = avenueLine(game, 'stcharles', 'Saint Charles Avenue');
        if (!line || line.len < 1500) return null;
        const pt = { x: 0, z: 0, y: 0, dx: 0, dz: 1 }, L = Math.min(line.len - 60, 4200), G = [];
        // (the start: in the lane on the right of the avenue, 3.4 m from its middle, facing along it)
        const p0 = along(line, 40, pt);
        const start = { x: p0.x - p0.dz * 5.1, z: p0.z + p0.dx * 5.1, yaw: Math.atan2(p0.dx, p0.dz) };
        for (let s = 180; s <= L; s += 140) { const p = along(line, s, pt); G.push({ x: p.x - p.dz * 5.1, z: p.z + p.dx * 5.1 }); }
        G.start = start; G.len = L - 40; G.par = G.len / 15.5;
        return G.length > 8 ? G : null;
    }, { GOLD: 1800, SILVER: 1100, BRONZE: 600, none: 180 });
}

// "Levee Run": along the levee's grass between the avenue on the levee and the river, gates every 45 m a set way back
// from the water's edge, upriver from the Quarter
export function leveeRun(CG, game) {
    return footRun(CG, game, {
        id: 'nola_levee', name: 'Levee Run', blurb: 'on foot along the levee by the river, gate to gate, from the Quarter upriver', color: 0x7dff9a, r: 3,
    }, () => {
        const line = avenueLine(game, 'riverfront', 'Levee Road'), plan = game.world.plan;
        if (!line || line.len < 800) return null;
        const pt = { x: 0, z: 0, y: 0, dx: 0, dz: 1 }, out = [];
        let len = 0, last = null;
        for (let s = 30; s < line.len - 30; s += 45) {
            const p = along(line, s, pt), nx = -p.dz, nz = p.dx;
            // the river's side of the avenue: the side where water lies within 120 m
            let side = 0;
            for (let d = 20; d <= 120 && !side; d += 10) { if (plan.heightAt(p.x + nx * d, p.z + nz * d) < -0.3) side = 1; else if (plan.heightAt(p.x - nx * d, p.z - nz * d) < -0.3) side = -1; }
            if (!side) continue;
            // the water's edge on that side, and the gate 14 m back from it on the grass
            let edge = 0; for (let d = 12; d <= 130; d += 2) if (plan.heightAt(p.x + side * nx * d, p.z + side * nz * d) < -0.3) { edge = d; break; }
            if (edge < 26) continue;
            const d = edge - 14, x = p.x + side * nx * d, z = p.z + side * nz * d;
            if (plan.heightAt(x, z) < 0.3) continue;
            if (last) len += Math.hypot(x - last.x, z - last.z);
            last = { x, z }; out.push(last);
        }
        if (out.length < 10) return null;
        out.len = len; out.par = len / 5.2;
        return out;
    }, { GOLD: 1200, SILVER: 800, BRONZE: 450, none: 120 }, 6);
}
