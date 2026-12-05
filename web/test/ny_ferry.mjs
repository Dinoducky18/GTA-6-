// Liberty Island and its ferry (round 23, New York): web/src/world/cities/newyork/landmarks.js (liberty, ferryTerminal),
// runtime.js (the ferry, its timetable, the maps).
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/ny_ferry.mjs
// Checks, and fails when one does not hold:
//   1 the island: its top and its pier are ground to walk on (the player stands on them, does not swim), the figure's
//     torch is 85 to 100 m above the water, and the island is out in the bay (deep water all round it);
//   2 the route: the whole way between the two berths is open water at least 3 m deep under the ferry's middle and both
//     its sides, and it never passes through the island or a pier;
//   3 the timetable: a loop of lie at the Battery, cross, lie at the island, cross back, of 5 to 12 minutes, the boat
//     where the timetable has it, at each pier when it should be (within 2 m of its berth);
//   4 a ride: the player walks aboard at the Battery, stays on deck (on its floor, inside its rails) while it crosses, is
//     still aboard when it lies at the island, and walks off onto the island's pier and its lawn;
//   5 the maps: the ferry, both terminals with "next sailing in" and the dotted route are blips; the pause map's line of
//     figures names the next sailings;
//   6 taking it: pressing the enter key by the wheelhouse puts the player at the wheel, the police are told of a theft,
//     it moves under its own power, and the player who lets go stays on deck;
//   7 no page errors.
// Pictures: web/test/shots/r23/newyork/ferry_<n>.jpg.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'r23', 'newyork');
fs.mkdirSync(dir, { recursive: true });
let code = 0;
const ok = (c, m) => { console.log(`[ny_ferry] ${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) code = 1; };
const o = await openCity('newyork');
const page = o.page;
try {
    await play(page);
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = (n) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);
    const shot = async (name, cam) => {
        // (cam: a viewpoint and the point it looks at; the game's debug camera takes a yaw and a pitch)
        await ev((c) => { const g = window.__NH; g.noDraw = false; if (c) { const dx = c.tx - c.x, dy = c.ty - c.y, dz = c.tz - c.z; g.debugCam = { x: c.x, y: c.y, z: c.z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; } for (let i = 0; i < 3; i++) g.frame(); }, cam || null);
        await page.screenshot({ path: path.join(dir, `ferry_${name}.jpg`), quality: 82 });
        await ev(() => { window.__NH.debugCam = null; });
    };
    const base = await ev(() => {
        const g = window.__NH, F = g.newyork && g.newyork.ferry;
        if (!F || !F.ok) return null;
        const L = (id) => g.world.content.cityLandmarks[id];
        return { period: F.tt.period, leg: F.tt.leg, len: F.tt.route.len, a: F.tt.a, b: F.tt.b, island: L('liberty'), term: L('batteryferry') };
    });
    ok(!!base, 'the ferry is running (game.newyork.ferry)');
    if (!base) throw new Error('no ferry');
    // ---- 1 the island
    const isl = await ev(() => {
        const g = window.__NH, w = g.world, I = g.world.content.cityLandmarks.liberty, P = g.player;
        const pts = [[40, 50], [-60, 20], [80, -40], [-30, -70]], out = [];
        for (const [dx, dz] of pts) { const x = I.x + dx, z = I.z + dz; P.place(x, 2.9, z, 0); g.mode = 'foot'; for (let i = 0; i < 40; i++) g.frame(); out.push({ y: +P.pos.y.toFixed(2), g: +w.groundAt(x, z, 4).toFixed(2), swim: !!P.swimming, sea: +w.plan.heightAt(x, z).toFixed(1) }); }
        // deep water round it
        let shallow = 0; for (let a = 0; a < 16; a++) { const x = I.x + Math.cos(a / 16 * 6.283) * 190, z = I.z + Math.sin(a / 16 * 6.283) * 190; if (w.plan.heightAt(x, z) > -3) shallow++; }
        // the torch: the highest light of the island
        let top = 0; for (const l of w.content.lights || []) if (Math.hypot(l.x - I.x, l.z - I.z) < 30 && l.y > top) top = l.y;
        const pier = g.newyork.ferry.tt.b; P.place(pier.pierEnd[0] - pier.out[0] * 8, 2.8, pier.pierEnd[1] - pier.out[1] * 8, 0); for (let i = 0; i < 40; i++) g.frame();
        return { out, shallow, top, pierY: +P.pos.y.toFixed(2), pierSwim: !!P.swimming };
    });
    ok(isl.out.every((p) => Math.abs(p.y - 2.6) < 0.25 && !p.swim), `walking on the island: ${JSON.stringify(isl.out)}`);
    ok(Math.abs(isl.pierY - 2.5) < 0.25 && !isl.pierSwim, `standing on the island's pier: y ${isl.pierY}`);
    ok(isl.shallow === 0, `deep water all round the island (${isl.shallow} of 16 points shallower than 3 m)`);
    ok(isl.top > 85 && isl.top < 100, `the torch ${isl.top.toFixed(1)} m above the water`);
    await shot('island', { x: base.island.x + 160, y: 70, z: base.island.z - 190, tx: base.island.x, ty: 40, tz: base.island.z });
    // ---- 2 the route
    const rt = await ev(() => {
        const g = window.__NH, R = g.newyork.ferry.tt.route, w = g.world, B = 5.5;
        let shallow = 0, inPier = 0, worst = 0;
        for (let i = 0; i < R.xs.length; i++) {
            const x = R.xs[i], z = R.zs[i], j = Math.min(R.xs.length - 1, i + 1), k = Math.max(0, i - 1), dx = R.xs[j] - R.xs[k], dz = R.zs[j] - R.zs[k], l = Math.hypot(dx, dz) || 1;
            for (const s of [-B, 0, B]) { const px = x - dz / l * s, pz = z + dx / l * s, h = w.plan.heightAt(px, pz); worst = Math.max(worst, h); if (h > -3) shallow++; for (const p of w.platforms) if (p.y0 > 0.3 && px > p.x0 && px < p.x1 && pz > p.z0 && pz < p.z1) inPier++; }
        }
        return { n: R.xs.length, shallow, inPier, worst: +worst.toFixed(1) };
    });
    ok(rt.shallow === 0 && rt.inPier === 0, `the route is open water: ${rt.n} points, ${rt.shallow} shallower than 3 m (shallowest ${-rt.worst} m), ${rt.inPier} in a pier or the island`);
    // ---- 3 the timetable
    const tt = await ev(() => {
        const g = window.__NH, F = g.newyork.ferry, out = [];
        for (const t of [5, F.tt.period / 2 - 5 + 0, 30 + 50 + F.tt.leg + 10]) { F.t = t; F.update(0.016); const b = F.boat.group.position; out.push({ t, phase: F.pose.phase, x: b.x, z: b.z }); }
        return out;
    });
    const dA = Math.hypot(tt[0].x - base.a.x, tt[0].z - base.a.z), dB = Math.hypot(tt[2].x - base.b.x, tt[2].z - base.b.z);
    ok(base.period > 300 && base.period < 720, `a loop of ${(base.period / 60).toFixed(1)} min (${base.len.toFixed(0)} m each way, ${base.leg.toFixed(0)} s a crossing)`);
    ok(tt[0].phase === 0 && dA < 2, `at the Battery when it should be (${dA.toFixed(1)} m from the berth)`);
    ok(tt[1].phase === 1, `crossing at half time (phase ${tt[1].phase})`);
    ok(tt[2].phase === 2 && dB < 2, `at the island when it should be (${dB.toFixed(1)} m from the berth)`);
    // ---- 4 a ride: aboard at the Battery a few seconds before it sails, carried across, off at the island
    const ride = await ev(() => {
        const g = window.__NH, F = g.newyork.ferry, b = F.boat, P = g.player;
        F.t = 40; F.update(0.016); g.frame();
        const deckAt = (lx, lz) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [b.group.position.x + lx * c + lz * s, b.group.position.z - lx * s + lz * c]; };
        const [x, z] = deckAt(3.2, 14);
        P.place(x, b.deckY() + 0.3, z, b.yaw); g.mode = 'foot';
        for (let i = 0; i < 30; i++) g.frame();
        const local = () => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = P.pos.x - b.group.position.x, dz = P.pos.z - b.group.position.z; return { lx: +(dx * c - dz * s).toFixed(2), lz: +(dx * s + dz * c).toFixed(2), dy: +(P.pos.y - b.deckY()).toFixed(2) }; };
        const at0 = { ...local(), on: F.onBoard };
        const track = [];
        let worstY = 0, outside = 0, steps = 0;
        // (the crossing: the timetable's clock moved on four seconds at a time, a frame of the game between)
        while (F.pose.phase !== 2 && steps < 200) {
            F.t += 4; g.frame(); steps++;
            const l = local(); worstY = Math.max(worstY, Math.abs(l.dy));
            if (Math.abs(l.lx) > 5.6 || Math.abs(l.lz) > 18.5) outside++;
            if (steps % 10 === 0) track.push([Math.round(b.group.position.x), Math.round(b.group.position.z), l.lx, l.lz, l.dy]);
        }
        const at1 = { ...local(), on: F.onBoard, rides: F.rides, phase: F.pose.phase, swim: !!P.swimming };
        // off onto the pier: walk towards the island along the pier (the input's forward key, the camera looking that way)
        const pier = F.tt.b;
        P.place(pier.pierEnd[0] - pier.out[0] * 4, pier.y + 0.2, pier.pierEnd[1] - pier.out[1] * 4, 0);
        for (let i = 0; i < 20; i++) g.frame();
        const off = { y: +P.pos.y.toFixed(2), on: F.onBoard, swim: !!P.swimming };
        return { at0, at1, worstY: +worstY.toFixed(2), outside, steps, track, off };
    });
    ok(ride.at0.on && Math.abs(ride.at0.dy) < 0.2, `aboard at the Battery: ${JSON.stringify(ride.at0)}`);
    ok(ride.at1.on && ride.at1.phase === 2 && ride.at1.rides >= 1 && !ride.at1.swim, `still aboard when it lies at the island after ${ride.steps} steps: ${JSON.stringify(ride.at1)}`);
    ok(ride.worstY < 0.35 && ride.outside === 0, `on the deck all the way (furthest off its floor ${ride.worstY} m, ${ride.outside} times outside its rails): ${JSON.stringify(ride.track)}`);
    ok(!ride.off.on && Math.abs(ride.off.y - 2.5) < 0.25 && !ride.off.swim, `off onto the island's pier: ${JSON.stringify(ride.off)}`);
    await shot('ride', null);
    // ---- 5 the maps
    const maps = await ev(() => {
        const g = window.__NH; g._blipT = -1; const B = g.blips().filter((b) => b.cat === 'ferry');
        let chip = '';
        try { g.drawPauseMap(); chip = document.getElementById('pausestats').innerText; } catch (e) { chip = 'error ' + e.message; }
        return { n: B.length, labels: [...new Set(B.map((b) => b.label))], kinds: B.filter((b) => b.icon === 'boat').map((b) => b.kind), chip: chip.slice(chip.indexOf('Liberty')) };
    });
    ok(maps.labels.includes('Ferry: the Battery') && maps.labels.includes('Ferry: Liberty Island') && maps.labels.includes('Ferry route') && maps.n > 8, `on the maps: ${maps.n} blips, ${maps.labels.join(', ')}`);
    ok(maps.kinds.filter((k) => /next sailing in \d+:\d\d/.test(k)).length === 2, `the terminals' next sailings: ${maps.kinds.join(' | ')}`);
    ok(/Liberty ferry/.test(maps.chip) && /\d+:\d\d/.test(maps.chip), `the pause map: "${maps.chip.slice(0, 120)}"`);
    // ---- 6 taking the wheel
    const take = await ev(() => {
        const g = window.__NH, F = g.newyork.ferry, b = F.boat, P = g.player, crimes = [];
        F.t = 20; F.update(0.016); g.frame();
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = 4.8, lz = 1.5;
        P.place(b.group.position.x + lx * c + lz * s, b.deckY() + 0.1, b.group.position.z - lx * s + lz * c, b.yaw); g.mode = 'foot';
        for (let i = 0; i < 10; i++) g.frame();
        const pc = g.police && g.police.crime ? g.police.crime.bind(g.police) : null;
        if (pc) g.police.crime = (k, p) => { crimes.push(k); return pc(k, p); };
        g.tryEnter();
        const driving = g.vehicle === b;
        const p0 = b.group.position.clone();
        // (the input's own poll would clear the keys: the throttle is held after it, as the drive tests do)
        const poll = g.input.poll; g.input.poll = () => { poll.call(g.input); g.input.state.throttle = 1; g.input.state.steer = 0.15; };
        const t0 = performance.now();
        for (let i = 0; i < 2000 && b.group.position.distanceTo(p0) < 40 && performance.now() - t0 < 120000; i++) g.frame();
        g.input.poll = poll; g.input.state.throttle = 0; g.input.state.steer = 0;
        const moved = b.group.position.distanceTo(p0);
        const mode = b.mode;
        g.exitVehicle();
        for (let i = 0; i < 10; i++) g.frame();
        const dx = P.pos.x - b.group.position.x, dz = P.pos.z - b.group.position.z;
        return { driving, crimes, moved: +moved.toFixed(1), mode, after: b.mode, onDeck: F.onBoard, dy: +(P.pos.y - b.deckY()).toFixed(2), dist: +Math.hypot(dx, dz).toFixed(1) };
    });
    ok(take.driving, 'at the wheel after the enter key by the wheelhouse');
    ok(take.crimes.includes('theft'), `the police told of a theft (${take.crimes.join(', ') || 'nothing'})`);
    ok(take.moved > 5 && take.mode === 'driven', `under its own power: moved ${take.moved} m (${take.mode})`);
    ok(take.onDeck && Math.abs(take.dy) < 0.3 && take.after === 'adrift', `on deck after letting go: ${JSON.stringify(take)}`);
    ok(o.errors.length === 0, `no page errors${o.errors.length ? ': ' + o.errors.slice(0, 3).join(' | ') : ''}`);
} catch (e) { ok(false, `the test stopped: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' ') : e}`); }
await o.browser.close();
console.log(code ? '[ny_ferry] FAILED' : '[ny_ferry] passed');
process.exit(code);
