// Things to do in the Everglades, placed by rule from the swamp's places and its water:
//
//   airboat tour       from the dock: a slow loop of markers past a hammock, a cypress dome
//                      and the gators, the guide's lines at each; paid at the end
//   airboat races      three loops through the sloughs and channels (from the dock, the gator
//                      park and the fish camp): gates, a countdown, medals, best times
//   time trial         one long loop from the second fish camp against the clock
//   swamp buggy race   from the visitor centre over the mud and the shallows (a buggy is
//                      brought round if the player is not in one)
//   fishing            on foot at the dock's end and the fish camps: cast, wait for a bite,
//                      strike, reel; largemouth bass and gar inland, snook and tarpon at the coast
//   python hunt        the state's removal programme pays hunters per Burmese python taken
//                      out of the swamp (an invasive species): from the visitor centre, pythons
//                      are reported on the hammocks round it; each one shot or caught (E, close)
//                      pays by its length
//   hidden packages    twelve, in stilt shacks, at the drug lab, in the theme park, out on keys
// Best times: game.progress.races['ev-...']; the rest game.progress.everglades.

import * as THREE from 'three';
import { fbm2, hash2 } from '../../core/rng.js';
import { domeAt, sloughAt } from '../../world/everglades/swamp.js';
import { fmt } from '../activities.js';
import { usd, rate, money } from '../prices.js';      // (round 31: 2026 dollars: the tour and the python bounty are honest job pay, races, catches and finds rewards)

const TOUR_LINES = [
    'Welcome aboard. This is the river of grass: a sheet of water a hand deep, moving south a few hundred metres a day.',
    'That is sawgrass. The edges of its blades are toothed like a saw: keep your hands in the boat.',
    'A hammock: a few centimetres higher than the marsh, and that is enough for oaks, palms and everything that lives in them.',
    'The cypress grow in the deeper water: tallest in the middle of a dome, smaller towards the edge. The knobs round them are knees.',
    'Watch the water by the bank. Two bumps and a snout: an alligator. They are more interested in fish than in us. Mostly.',
    'Wading birds: spoonbills, egrets, ibis. The pink ones get their colour from what they eat.',
    'And back to the dock. Thank you for riding with us; tips are welcome, alligators are not.',
];

export function installSwampActivities(game, EV) {
    const act = game.activities, W = game.world, plan = W.plan, P0 = EV.places;
    if (!act || !P0 || !P0.dock) return { list: [] };
    const S = { list: [], courses: {}, perfName: 'everglades activities' };
    const prog = () => { const p = game.progress; return p.everglades || (p.everglades = { packages: [], pythons: 0, fish: 0, tours: 0 }); };
    const KI = {
        tour: { cat: 'race', icon: 'flag', color: '#a8d86a', name: 'Airboat tour', kind: 'activity: airboat tour (take an airboat from the dock)' },
        race: { cat: 'race', icon: 'flag', color: '#7ad8a0', name: 'Airboat race', kind: 'activity: airboat race through the channels' },
        trial: { cat: 'race', icon: 'flag', color: '#7ad8a0', name: 'Airboat time trial', kind: 'activity: airboat time trial' },
        buggy: { cat: 'race', icon: 'flag', color: '#d8b86a', name: 'Swamp buggy race', kind: 'activity: swamp buggy race' },
        fish: { cat: 'other', icon: 'dot', color: '#6fd3ff', name: 'Fishing', kind: 'outdoors: fishing in the swamp (on foot)' },
        python: { cat: 'other', icon: 'target', color: '#c8a050', name: 'Python hunt', kind: 'job: the python removal programme pays per python' },
    };

    // ------------------------------------------------------------------ courses by rule
    // A spot an airboat can race over: open water or sawgrass, not a hammock, a dome, the
    // mangroves or a road; a buggy: shallows and mud.
    const okBoat = (x, z) => { const h = plan.heightAt(x, z); return plan.swampAt(x, z) > 0.85 && h < 0.04 && h > -2.8 && !domeAt(x, z, 0.5) && plan.inland(x, z) > 260; };
    const okBuggy = (x, z) => { const h = plan.heightAt(x, z); return plan.swampAt(x, z) > 0.7 && h < 0.5 && h > -0.38 && !domeAt(x, z, 0.5) && plan.inland(x, z) > 260; };
    const clearPath = (a, b, ok) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6); for (let k = 1; k < n; k++) if (!ok(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)) return false; return true; };
    // A loop round an ellipse from a start on the water, each gate moved to a spot that will
    // do; channels (sloughs) preferred for races.
    function loop(id, start, n, ax, bz, ok, channels, seed) {
        const pts = [];
        const cx = start.x + ax * 0.9, cz = start.z;
        let prev = start;
        for (let k = 1; k <= n; k++) {
            const a = Math.PI + k / (n + 1) * Math.PI * 2;
            const tx = cx + Math.cos(a) * ax, tz = cz + Math.sin(a) * bz;
            let best = null, bs = -1e9;
            for (let t = 0; t < 40; t++) {
                const r = t * 4, q = t * 2.399 + seed;
                const x = tx + Math.cos(q) * r, z = tz + Math.sin(q) * r;
                if (!ok(x, z)) continue;
                const s = (channels ? sloughAt(x, z) * 60 : 0) - r * 0.6 + (clearPath(prev, { x, z }, ok) ? 80 : 0);
                if (s > bs) { bs = s; best = { x, z }; }
            }
            if (best) { pts.push({ x: best.x, y: Math.max(0, plan.heightAt(best.x, best.z)) + 0.2, z: best.z }); prev = best; }
        }
        pts.push({ x: start.x, y: start.y, z: start.z });
        let len = 0; let q = start; for (const p of pts) { len += Math.hypot(p.x - q.x, p.z - q.z); q = p; }
        return { id, checkpoints: pts, length: len };
    }
    // a start on the water near a spot
    const waterStart = (x, z, ok = okBoat) => {
        for (let r = 0; r < 300; r += 6) for (let k = 0; k < 12; k++) { const px = x + Math.cos(k * 0.52 + r) * r, pz = z + Math.sin(k * 0.52 + r) * r; if (ok(px, pz) && ok(px + 6, pz) && ok(px - 6, pz)) return { x: px, z: pz, y: Math.max(0, plan.heightAt(px, pz)) + 0.2 }; }
        return null;
    };
    const dock = P0.dock;
    const defs = [];
    {
        const s = waterStart(dock.end.x + 6, dock.end.z);
        if (s) defs.push({ kind: 'tour', id: 'ev-tour', name: 'Airboat Tour', start: s, course: loop('ev-tour', s, 6, 160, 260, okBoat, false, 1), par: 0, speed: 0 });
        const s2 = waterStart(dock.end.x + 40, dock.end.z - 60);
        if (s2) defs.push({ kind: 'race', id: 'ev-race1', name: 'Shark Slough Run', start: s2, course: loop('ev-race1', s2, 9, 230, 520, okBoat, true, 2), speedPar: 15 });
    }
    if (P0.gatorpark && P0.gatorpark.pen) { const s = waterStart(P0.gatorpark.pen.x + 40, P0.gatorpark.pen.z); if (s) defs.push({ kind: 'race', id: 'ev-race2', name: 'Cypress Channels', start: s, course: loop('ev-race2', s, 8, 200, 380, okBoat, true, 3), speedPar: 14 }); }
    { const fc = P0.fishcamp2 || P0.fishcamp; if (fc && fc.water) { const s = waterStart(fc.water.x, fc.water.z); if (s) defs.push({ kind: 'race', id: 'ev-race3', name: 'Glades Dash', start: s, course: loop('ev-race3', s, 8, 220, 420, okBoat, true, 4), speedPar: 15 }); } }
    {
        // (from the second fish camp's water, else out past the dock or the visitor centre)
        const tries = [];
        if (P0.fishcamp2 && P0.fishcamp2.water) tries.push([P0.fishcamp2.water.x - 120, P0.fishcamp2.water.z + 150]);
        tries.push([dock.end.x + 150, dock.end.z + 250]);
        if (P0.visitor) tries.push([P0.visitor.x + 200, P0.visitor.z + 100]);
        for (const [x, z] of tries) { const s = waterStart(x, z); if (s) { defs.push({ kind: 'trial', id: 'ev-trial', name: 'Airboat Time Trial', start: s, course: loop('ev-trial', s, 12, 240, 600, okBoat, false, 5), speedPar: 16 }); break; } }
    }
    if (P0.visitor) { const s = waterStart(P0.visitor.x + 70, P0.visitor.z + 40, okBuggy); if (s) defs.push({ kind: 'buggy', id: 'ev-buggy', name: 'Swamp Buggy Race', start: s, course: loop('ev-buggy', s, 8, 140, 260, okBuggy, false, 6), speedPar: 6.5, foot: { x: P0.visitor.x + 22, z: P0.visitor.z + 20 } }); }
    for (const d of defs) {
        d.par = d.speedPar ? Math.round(d.course.length / d.speedPar) : 0;
        S.courses[d.id] = d;
        const at = d.foot || d.start;
        const m = act.addMarker('race', at.x, at.z, d.kind === 'buggy' ? 4 : 6, { color: d.kind === 'tour' ? 0xa8d86a : d.kind === 'buggy' ? 0xd8b86a : 0x7ad8a0, onWater: !d.foot, kindInfo: KI[d.kind], name: d.name, hintDrive: d.kind === 'buggy' ? `E: ${d.name}` : `E: ${d.name}`, onStart: () => start(d) });
        if (d.kind === 'buggy') { m.use = () => { start(d); }; m.hint = `E: ${d.name} (a buggy will be brought round)`; }
        d.marker = m;
        S.list.push(d);
    }

    // ------------------------------------------------------------------ a run of gates
    function start(d) {
        let v = game.vehicle;
        if (d.kind === 'buggy') {
            if (!v || !(v.profile && v.profile.swamp)) {
                // bring a buggy round
                if (game.mode === 'drive') game.exitVehicle();
                const s = d.start;
                v = game.spawnCar('swampbuggy', s.x, s.z, 0);
                v.rental = true;
                game.enterVehicle(v, true);
            }
        } else if (!v || !v.airboat) { game.ui.message('This needs an airboat: take one from the dock', 3); return; }
        const s = d.start, f = d.course.checkpoints[0];
        v.place(s.x, W.groundAt(s.x, s.z), s.z, Math.atan2(f.x - s.x, f.z - s.z));
        if (v.vel) v.vel.set(0, 0, 0);
        act.current = { kind: 'swamp', def: d, idx: 0, time: d.kind === 'tour' ? 0 : -3, started: d.kind === 'tour', line: 0, update: (dt) => run(dt), blips: (out) => runBlips(out), onEnd: () => {} };
        act.setMarkersVisible(false);
        if (d.kind === 'tour') { game.ui.message(TOUR_LINES[0], 6); prog().tours = (prog().tours || 0); }
        else { game.ui.big('3', 0.9); if (game.audio) game.audio.beep(0); }
    }
    function run(dt) {
        const c = act.current, d = c.def, v = game.vehicle;
        const need = d.kind === 'buggy' ? (v && v.profile && v.profile.swamp) : (v && v.airboat);
        if (!need) { act.endActivity(`${d.name} abandoned`); return; }
        const prev = c.time;
        c.time += dt;
        if (c.time < 0) {
            v.controls.throttle = 0; v.controls.brake = 1;
            if (Math.ceil(prev) !== Math.ceil(c.time)) { game.ui.big(String(Math.ceil(-c.time) || 'GO!'), 0.9); if (game.audio) game.audio.beep(Math.ceil(-c.time) ? 0 : 1); }
        } else if (!c.started) { c.started = true; game.ui.big('GO!', 1); if (game.audio) game.audio.beep(1); }
        const cps = d.course.checkpoints, cp = cps[c.idx], nx = cps[c.idx + 1];
        const g1 = act.checkpointMesh, g2 = act.nextGate;
        g1.visible = true; g1.position.set(cp.x, cp.y - 3.2, cp.z);
        const pr = c.idx > 0 ? cps[c.idx - 1] : d.start;
        g1.rotation.y = Math.atan2(cp.x - pr.x, cp.z - pr.z);
        g1.userData.mat.color.setHex(c.idx === cps.length - 1 ? 0x7dff9a : d.kind === 'tour' ? 0xa8d86a : 0xff8a1a);
        g2.visible = !!nx;
        if (nx) { g2.position.set(nx.x, nx.y - 3.2, nx.z); g2.rotation.y = Math.atan2(nx.x - cp.x, nx.z - cp.z); }
        const p = v.group.position;
        if (c.time > 0 && Math.hypot(p.x - cp.x, p.z - cp.z) < 10) {
            c.idx++;
            if (game.audio) game.audio.beep(2);
            if (d.kind === 'tour' && TOUR_LINES[c.idx]) game.ui.message(TOUR_LINES[Math.min(TOUR_LINES.length - 1, c.idx)], 7);
            if (c.idx >= cps.length) { finish(c); return; }
        }
        const best = game.progress.races[d.id];
        const t = Math.max(0, c.time);
        if (d.kind === 'tour') game.ui.mission(`${d.name}<br><span style="font-size:14px">marker ${c.idx + 1} of ${cps.length} &middot; take it gently: the passengers are watching</span>`);
        else game.ui.mission(`${d.name}<br><span style="font-size:28px">${fmt(t)}</span><br><span style="font-size:14px">gate ${c.idx + 1}/${cps.length} &middot; gold ${fmt(d.par)}${best ? ` &middot; best ${fmt(best)}` : ''}</span>`);
        act.gpsTarget = cp; act.gpsLabel = `${d.name}: ${c.idx === cps.length - 1 ? 'finish' : 'gate ' + (c.idx + 1)}`;
    }
    function finish(c) {
        const d = c.def, t = c.time;
        if (d.kind === 'tour') {
            const pay = Math.round(rate('job', 450 + Math.max(0, 300 - t * 0.6)));
            game.money += pay; prog().tours = (prog().tours || 0) + 1;
            game.ui.big('TOUR DONE', 3); game.ui.message(`${d.name}: the passengers paid $${pay} (tips included)`, 5);
        } else {
            const medal = t <= d.par ? 'GOLD' : t <= d.par * 1.15 ? 'SILVER' : t <= d.par * 1.3 ? 'BRONZE' : null;
            const pay = usd('reward', medal === 'GOLD' ? 1500 : medal === 'SILVER' ? 900 : medal === 'BRONZE' ? 500 : 150);
            game.money += pay;
            const best = game.progress.races[d.id], record = !best || t < best;
            if (record) game.progress.races[d.id] = Math.round(t * 100) / 100;
            game.ui.big(medal ? `${medal}!` : 'FINISHED', 3);
            game.ui.message(`${d.name}: ${fmt(t)}${record ? ' (new best)' : ''}  +$${pay}`, 5);
        }
        if (game.audio) game.audio.fanfare();
        S.finished = (S.finished || 0) + 1;
        act.endActivity();
        if (game.autosaveSoon) game.autosaveSoon('race');
    }
    function runBlips(out) {
        const c = act.current, cp = c.def.course.checkpoints[c.idx];
        if (cp) out.push({ x: cp.x, z: cp.z, color: '#7ad8a0', size: 6, edge: true, cat: 'objective', label: `${c.def.name}: gate ${c.idx + 1}`, kind: 'gate' });
    }

    // ------------------------------------------------------------------ fishing
    const fishSpots = [];
    for (const k of ['dock', 'fishcamp', 'fishcamp2']) {
        const p = P0[k]; if (!p) continue;
        const at = k === 'dock' ? p.end : p.water && { x: (p.water.x + p.x) / 2, z: (p.water.z + p.z) / 2 };
        if (!at) continue;
        const coast = plan.inland(at.x, at.z) < 600;
        const m = act.addMarker('fish', at.x, at.z, 2.5, { color: 0x6fd3ff, kindInfo: KI.fish, name: k === 'dock' ? 'Fishing off the airboat dock' : 'Fish camp fishing', foot: true, hint: 'E: fish', use: () => fish(m, coast) });
        m.coast = coast;
        fishSpots.push(m);
    }
    const FISH = { fresh: [['a largemouth bass', 0.6, 4.5, 40], ['a Florida gar', 1, 6, 22], ['a bluegill', 0.1, 0.5, 30]], coast: [['a snook', 1, 9, 60], ['a tarpon', 8, 45, 30], ['a Florida gar', 1, 6, 22], ['a largemouth bass', 0.6, 4.5, 40]] };
    function fish(m, coast) {
        if (act.current) return false;
        const c = { kind: 'swampfish', stage: 'wait', t: 2 + Math.random() * 6, reel: 0, coast };
        c.update = (dt) => {
            c.t -= dt;
            const P = game.player.pos;
            if (game.mode !== 'foot' || Math.hypot(P.x - m.x, P.z - m.z) > 6) { act.endActivity('You reel in and pack up'); return; }
            const e = game.input.consume('start');
            if (c.stage === 'wait') {
                game.ui.mission('Fishing<br><span style="font-size:14px">waiting for a bite...</span>');
                if (e) { act.endActivity('You reel in and pack up'); return; }
                if (c.t <= 0) { c.stage = 'bite'; c.t = 1.4; game.ui.big('BITE!', 0.8); if (game.audio) game.audio.beep(2); if (EV.splash) EV.splash(m.x + Math.sin(game.player.yaw || 0) * 6, 0, m.z + Math.cos(game.player.yaw || 0) * 6, 8, 0.6); }
            } else if (c.stage === 'bite') {
                game.ui.mission('Fishing<br><span style="font-size:22px">E: strike!</span>');
                if (e) { c.stage = 'reel'; c.t = 7; c.reel = 0; }
                else if (c.t <= 0) { c.stage = 'wait'; c.t = 3 + Math.random() * 6; game.ui.message('It took the bait and went', 2); }
            } else if (c.stage === 'reel') {
                if (e) c.reel++;
                game.ui.mission(`Fishing<br><span style="font-size:14px">E, again and again: reel it in (${c.reel}/8)</span>`);
                if (c.reel >= 8) {
                    const list = FISH[c.coast ? 'coast' : 'fresh'], f = list[Math.floor(Math.random() * list.length)];
                    const kg = Math.round((f[1] + Math.random() * (f[2] - f[1])) * 10) / 10, pay = Math.round(rate('reward', kg * f[3]));
                    game.money += pay; prog().fish = (prog().fish || 0) + 1;
                    act.endActivity(`You caught ${f[0]}, ${kg} kg: +$${pay}`);
                    S.caught = (S.caught || 0) + 1;
                } else if (c.t <= 0) act.endActivity('The line went slack: it got away');
            }
        };
        c.blips = () => {};
        act.current = c;
        game.ui.message('You cast out into the swamp', 2);
        return true;
    }

    // ------------------------------------------------------------------ the python hunt
    if (P0.visitor) {
        const vc = P0.visitor;
        const m = act.addMarker('python', vc.x + 6, vc.z + 18, 2.5, { color: 0xc8a050, kindInfo: KI.python, name: 'Python removal programme', foot: true, hint: 'E: python hunt (paid per python removed)', use: () => pythonHunt(vc) });
        S.pythonMarker = m;
    }
    function pythonHunt(vc) {
        if (act.current || !game.animals) return false;
        const A = game.animals, list = [];
        // pythons on the hammocks and the banks round the visitor centre
        for (let k = 0; k < 60 && list.length < 6; k++) {
            const a = k * 2.399, r = 120 + (k % 7) * 45;
            const x = vc.x + 60 + Math.cos(a) * r, z = vc.z + Math.sin(a) * r, h = plan.heightAt(x, z);
            if (plan.swampAt(x, z) < 0.8 || h < -0.15 || h > 1.5 || plan.inland(x, z) < 260) continue;
            if (list.some((q) => Math.hypot(q.x - x, q.z - z) < 50)) continue;
            const p = A.spawn('python', x, z, { role: 'python', r: 20 });
            if (p) { p.hunt = true; list.push(p); }
        }
        const c = { kind: 'python', list, taken: 0, pay: 0, t: 600 };
        const take = (p, how) => { const len = Math.round(p.scale * 3.2 * 10) / 10, pay = Math.round(rate('job', 150 + len * 60)); c.pay += pay; c.taken++; prog().pythons = (prog().pythons || 0) + 1; game.money += pay; game.ui.message(`Python ${how}: ${len} m, +$${pay}`, 3); if (game.audio) game.audio.cash(); };
        c.update = (dt) => {
            c.t -= dt;
            const P = game.playerPos();
            for (let i = c.list.length - 1; i >= 0; i--) {
                const p = c.list[i];
                if (!p.sp || p.sp.key !== 'python') { c.list.splice(i, 1); continue; }
                if (p.dead) { take(p, 'shot'); c.list.splice(i, 1); continue; }
                if (game.mode === 'foot' && Math.hypot(P.x - p.x, P.z - p.z) < 2.2) {
                    game.ui.hint('E: catch the python');
                    if (game.input.consume('start')) { take(p, 'caught'); A.remove(p); c.list.splice(i, 1); }
                }
            }
            game.ui.mission(`Python hunt<br><span style="font-size:14px">${c.taken} removed, ${c.list.length} reported &middot; $${c.pay} &middot; ${Math.ceil(c.t / 60)} min left</span>`);
            let near = null, bd = 1e12;
            for (const p of c.list) { const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2; if (d < bd) { bd = d; near = p; } }
            act.gpsTarget = near ? { x: near.x, z: near.z } : null; act.gpsLabel = 'Python reported';
            if (!c.list.length || c.t <= 0 || Math.hypot(P.x - vc.x, P.z - vc.z) > 1200) act.endActivity(`Python hunt over: ${c.taken} removed, $${c.pay}`);
        };
        c.blips = (out) => { for (const p of c.list) out.push({ x: p.x, z: p.z, color: '#c8a050', size: 5, edge: true, cat: 'objective', label: 'Python reported', kind: 'python hunt: shoot it, or catch it (E, close)' }); };
        c.onEnd = () => { for (const p of c.list) if (p.sp) A.remove(p); c.list.length = 0; };
        act.current = c;
        S.hunt = c;
        game.ui.message(`The rangers have ${list.length} pythons reported near the visitor centre. Shoot them or catch them.`, 5);
        return true;
    }

    // ------------------------------------------------------------------ hidden packages
    const pk = S.packages = [];
    {
        const add = (x, z, y) => { if (Number.isFinite(x)) pk.push({ id: pk.length, x, z, y }); };
        const E = EV.content;
        for (const s of (E.shacks || []).slice(0, 6)) add(s.x + 1.5, s.z + 1.5, 1.75);
        if (P0.druglab) add(P0.druglab.x - 4, P0.druglab.z + 3.2, P0.druglab.y + 0.05);
        if (P0.themepark) add(P0.themepark.x + 3, P0.themepark.z + 8, P0.themepark.y + 0.05);
        if (P0.boardwalk && P0.boardwalk.end) add(P0.boardwalk.end.x + 1.5, P0.boardwalk.end.z, P0.boardwalk.end.y);
        if (P0.smugstrip) add(P0.smugstrip.x0 + 32, P0.smugstrip.z + 22, P0.smugstrip.y + 0.05);
        if (P0.tradingpost) add(P0.tradingpost.x + 7, P0.tradingpost.z, P0.tradingpost.y + 0.05);
        // out on the mangrove keys
        for (let k = 0; k < 80 && pk.length < 12; k++) {
            const x = 6000 + 400 * fbm2(k, 0.3, 1, 91), z = -5800 + k * 70;
            const h = plan.heightAt(x, z);
            if (h > 0.05 && h < 0.6 && plan.swampAt(x, z) > 0.6) add(x, z, h + 0.05);
        }
        const geo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
        S.pkMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a6a3a, emissive: 0x3a2a10, roughness: 0.7 }), Math.max(1, pk.length));
        S.pkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        S.pkMesh.frustumCulled = false; S.pkMesh.count = 0; S.pkMesh.name = 'swamp packages';
        game.scene.add(S.pkMesh);
    }
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
    S.update = (dt) => {
        const P = game.playerPos(), got = prog().packages;
        let n = 0;
        for (const q of pk) {
            if (got.includes(q.id)) continue;
            const d2 = (q.x - P.x) ** 2 + (q.z - P.z) ** 2;
            if (d2 > 160 * 160) continue;
            if (d2 < 3.2 * 3.2 && Math.abs(P.y - q.y) < 3) {
                got.push(q.id);
                game.money += usd('reward', 500);
                game.ui.message(`Hidden package ${got.length} of ${pk.length} found in the Everglades: +${money(usd('reward', 500))}`, 4);
                if (game.audio) game.audio.cash();
                continue;
            }
            _m.compose(_p.set(q.x, q.y + 0.25 + 0.08 * Math.sin(game.realTime * 2 + q.id), q.z), _q.setFromEuler(_e.set(0, game.realTime + q.id, 0)), _s);
            S.pkMesh.setMatrixAt(n++, _m);
        }
        S.pkMesh.count = n; S.pkMesh.visible = n > 0;
        if (n) S.pkMesh.instanceMatrix.needsUpdate = true;
    };
    game.systems.push({ update: (dt) => S.update(dt), perfName: 'everglades packages' });
    void hash2;
    return S;
}
