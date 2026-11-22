// Glass that cracks and breaks (game/glass.js), checked in the game:
//
//   node web/build.mjs --lite && node web/test/glass.mjs [shots]
//
// A car's side window takes a bullet (a star, the pane holds), a second (it breaks out in
// cubes, some onto the seat, some onto the road, a few left in the frame) and then a bullet
// fired through the opening flies on; the windscreen takes six (crazed, then sagging, still
// there); a repair clears it all. A shop window takes two bullets (plate shards, a hole, pieces
// left in the frame); a blow on another and a car driven into a third break them too; a bus
// shelter's glass goes on the second bullet and the shelter is drawn without it. Nothing new
// is compiled while this happens (the renderer's program count does not grow). With `shots`,
// pictures go to web/test/shots/glass_*.png.
// Exit code 1 if a check fails, on a page error or console error, or a network request.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shots = process.argv.includes('shots');
const problems = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 30 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const expect = (ok, text) => { if (!ok) problems.push(text); console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); return ok; };
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(() => { try { localStorage.setItem('neonharbor.settings.v1', JSON.stringify({ softBody: false, weather: 'clear', blood: true })); } catch (e) { /* the game copes */ } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
    await page.click('#btn-play', { force: true, timeout: 600000 });
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.glass, null, { timeout: 600000 });
    // (frames pass on the game's own clock)
    const step = (s) => page.evaluate((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const id = setInterval(() => { if (g.realTime >= t0 + s) { clearInterval(id); res(); } }, 30); }), s);
    await page.evaluate(() => { const g = window.__NH; g.settings.traffic = 0; g.settings.people = 0; if (g.traffic) g.traffic.agents.length = 0; g.exitVehicle(true); });
    await step(0.5);
    // (drawn for a moment: the programs the game has compiled by now, then nothing is drawn until the end)
    const progs0 = await page.evaluate(() => { const g = window.__NH; g.noDraw = true; window.__progs = new Set(g.renderer.info.programs.map((p) => p.cacheKey)); return g.renderer.info.programs.length; });
    // ---- a car
    console.log('a car window');
    const car = await page.evaluate(() => {
        const g = window.__NH, P = g.player.pos;
        const c = g.spawnCar('saloon', P.x + 4, P.z, 0, { physical: g.quality.name !== 'low', wear: g.quality.name !== 'low' });      // (as the game makes its cars)
        window.__car = c;
        c.controls.handbrake = 1;
        const p = c.model.panes;
        return { panes: Object.keys(p), door: p.doorFL ? p.doorFL.c : null };
    });
    expect(car.panes.includes('ws') && car.panes.includes('doorFL'), `the saloon has a windscreen and side windows (${car.panes.join(' ')})`);
    await step(0.3);
    const r1 = await page.evaluate(() => {
        const g = window.__NH, c = window.__car, G = g.glass, d = c.model.panes.doorFL.c, V = c.pos.constructor;
        const lp = new V(d[0] + 0.02, d[1] - c.cg, d[2]), ld = new V(-1, 0, 0);
        G.carBullet(c, lp, ld);
        const one = { state: c.paneState.doorFL || 0, stars: G.stars.count };
        G.carBullet(c, lp, ld);
        return { one, state: c.paneState.doorFL || 0, cubes: G.cubes.live };
    });
    expect(r1.one.state === 0 && r1.one.stars >= 1, `one bullet: a star (${r1.one.stars}) and the pane holds (state ${r1.one.state})`);
    expect(r1.state === 2 && r1.cubes > 30, `a second bullet: the pane breaks out (state ${r1.state}), ${r1.cubes} cubes`);
    await step(2);
    const r2 = await page.evaluate(() => {
        const g = window.__NH, c = window.__car, G = g.glass;
        let seat = 0, road = 0, frame = 0;
        for (let i = 0; i < G.cubes.top; i++) { const s = G.cubes.state[i]; if (!s) continue; if (s === 3) frame++; else if (G.cubes.car[i]) seat++; else road++; }
        // a bullet aimed through the opening from the car's left: it carries on past the car
        c.group.updateMatrixWorld();
        const d = c.model.panes.doorFL.c, V = c.pos.constructor;
        const at = new V(d[0], d[1] - c.cg, d[2]).applyMatrix4(c.group.matrixWorld);
        const left = new V(1, 0, 0).applyQuaternion(c.group.quaternion);
        const o = at.clone().addScaledVector(left, 3);
        const H = {};
        g.weapons.cast(o.x, o.y, o.z, -left.x, -left.y, -left.z, 12, H);
        // the same shot at the rear door's window, which is whole: it stops there
        const d2 = c.model.panes.doorRL ? c.model.panes.doorRL.c : c.model.panes.qL.c;
        const at2 = new V(d2[0], d2[1] - c.cg, d2[2]).applyMatrix4(c.group.matrixWorld), o2 = at2.clone().addScaledVector(left, 3);
        const H2 = {};
        g.weapons.cast(o2.x, o2.y, o2.z, -left.x, -left.y, -left.z, 12, H2);
        return { seat, road, frame, through: H.kind !== 'vehicle' || H.ref !== c, t: H.t, kind: H.kind, stop: H2.kind === 'vehicle' && H2.ref === c };
    });
    expect(r2.seat > 5 && r2.road > 5 && r2.frame >= 4, `cubes on the seat ${r2.seat}, on the road ${r2.road}, left in the frame ${r2.frame}`);
    expect(r2.through, `a bullet through the broken window flies on (hit: ${r2.kind} at ${r2.t && r2.t.toFixed(1)} m)`);
    expect(r2.stop, 'a bullet at a whole window stops at the car');
    const r3 = await page.evaluate(() => {
        const g = window.__NH, c = window.__car, G = g.glass, d = c.model.panes.ws.c, V = c.pos.constructor;
        const out = [];
        for (let k = 0; k < 6; k++) { G.carBullet(c, new V(d[0] + (k - 3) * 0.12, d[1] - c.cg + 0.05, d[2]), new V(0, -0.2, -1)); out.push(c.paneState.ws || 0); }
        // every quad of the windscreen is still a quad (none collapsed to a point)
        let quads = 0, whole = 0;
        for (const r of c.model.panes.ws.ranges) {
            const m = c.paneMesh[r.panel]; if (!m) continue;
            const pos = m.geometry.attributes.position.array;
            let spread = 0; for (let v = r.at; v < r.at + r.n; v++) spread = Math.max(spread, Math.abs(pos[v * 3] - pos[r.at * 3]) + Math.abs(pos[v * 3 + 1] - pos[r.at * 3 + 1]));
            quads++; if (spread > 1e-4) whole++;
        }
        return { states: out, open: G.carOpen(c, 'ws'), quads, whole };
    });
    expect(r3.states[1] === 0 && r3.states[2] === 1 && r3.states[5] === 2, `the windscreen: crazed at three hits, sagging at six (${r3.states.join(' ')})`);
    expect(!r3.open && r3.quads > 0 && r3.whole === r3.quads, `the sagging windscreen is still in its frame, not a hole (${r3.whole} of ${r3.quads} pieces whole)`);
    const r4 = await page.evaluate(() => {
        const g = window.__NH, c = window.__car, G = g.glass;
        c.repair();
        return { ps: Object.values(c.paneState).filter((s) => s).length };
    });
    await step(0.3);
    const r5 = await page.evaluate(() => { const G = window.__NH.glass, c = window.__car; let n = 0; for (let i = 0; i < G.cubes.top; i++) if (G.cubes.state[i] && G.cubes.car[i] === c) n++; return { n, stars: G.star.filter((s) => s.on && s.car === c).length }; });
    expect(r4.ps === 0 && r5.n === 0 && r5.stars === 0, `a repair: whole windows (${r4.ps} broken), no cubes on the seat (${r5.n}) and no stars (${r5.stars})`);
    // ---- a shop front
    console.log('shop windows and a shelter');
    let shop = null;
    shop = await page.evaluate(() => {
        const g = window.__NH, C = g.crimes, P = g.player.pos;
        const boxes = C.places.boxes.filter((b) => b.flags & 1).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
        for (const b of boxes.slice(0, 20)) {
            // the face that looks at the road, from in front of it
            const door = C.places.door(b);
            if (!door) continue;
            const nx = door.out.x, nz = door.out.z, alongX = nz !== 0;
            const wx = alongX ? b.x : b.x + nx * b.w / 2, wz = alongX ? b.z + nz * b.d / 2 : b.z;
            const y0 = b.y0 + b.bury;
            const pts = [-0.3, 0, 0.3].map((f) => ({ x: wx + (alongX ? f * b.w : 0), z: wz + (alongX ? 0 : f * b.d) }));
            return { id: b.id, nx, nz, y0, pts };
        }
        return null;
    });
    if (expect(!!shop, 'a shop with a front to the road')) {
        const s1 = await page.evaluate((s) => {
            const g = window.__NH, G = g.glass, V = g.player.pos.constructor, p = s.pts[0];
            g.player.pos.set(p.x + s.nx * 4, s.y0, p.z + s.nz * 4);
            const pane = G.paneAt(p.x + s.nx * 0.01, s.y0 + 1.6, p.z + s.nz * 0.01, s.nx, s.nz);
            if (!pane) return null;
            const d = new V(-s.nx, 0, -s.nz);
            G.hit(pane, new V(p.x, s.y0 + 1.6, p.z), d);
            const one = pane.state;
            G.hit(pane, new V(p.x + 0.3, s.y0 + 1.4, p.z), d);
            let stuck = 0, flying = 0; for (let i = 0; i < G.shards.top; i++) { if (G.shards.state[i] === 3) stuck++; else if (G.shards.state[i]) flying++; }
            return { one, state: pane.state, w: pane.w, h: pane.h, kind: pane.kind, stuck, flying, hole: pane.hole };
        }, shop);
        if (expect(!!s1, 'the shop front has a pane where a bullet hits it')) {
            expect(s1.one === 1 && s1.state === 2, `two bullets: a star, then the ${s1.w.toFixed(1)} by ${s1.h.toFixed(1)} m ${s1.kind} pane breaks (state ${s1.one} then ${s1.state})`);
            expect(s1.flying >= 10 && s1.stuck >= 4 && s1.hole >= 0, `${s1.flying} shards fall, ${s1.stuck} stay in the frame, a hole where it was`);
        }
        await step(3);
        const lay = await page.evaluate(() => { const G = window.__NH.glass; let lying = 0, fly = 0; for (let i = 0; i < G.shards.top; i++) { if (G.shards.state[i] === 2) lying++; if (G.shards.state[i] === 1) fly++; } return { lying, fly }; });
        expect(lay.lying >= 8 && lay.fly <= 2, `three seconds later the shards lie on the ground (${lay.lying} lying, ${lay.fly} still moving)`);
        const s2 = await page.evaluate((s) => {
            const g = window.__NH, G = g.glass, T = g.crimes.tools, p = s.pts[1];
            // the blow: what crime/tools.js does when a bat meets a shop window
            const w = { box: g.crimes.places.boxes.find((b) => b.id === s.id), nx: s.nx, nz: s.nz };
            const n0 = G.panes.size, live0 = G.shards.live, D = g.destruction;
            const bid = D ? D.reg.at(p.x - s.nx * 0.5, p.z - s.nz * 0.5, 0.5) : -1, p0 = bid >= 0 ? D.state(bid).broken : 0;
            T.smashWindow(w, p.x + s.nx * 0.02, s.y0 + 1.5, p.z + s.nz * 0.02, 'smashed');
            // (where destruction.js runs, the building's pane is its own: it breaks it, glass.js throws the pieces)
            if (D) return { viaD: true, broken: bid >= 0 ? D.state(bid).broken - p0 : -1, more: G.shards.live - live0 };
            const pane = G.paneAt(p.x + s.nx * 0.01, s.y0 + 1.5, p.z + s.nz * 0.01, s.nx, s.nz);
            return { state: pane && pane.state, added: G.panes.size - n0 };
        }, shop);
        if (s2.viaD) expect(s2.broken >= 1 && s2.more >= 8, `a blow breaks a pane of the front in destruction.js (${s2.broken}), into glass.js's shards (${s2.more})`);
        else expect(s2.state === 2, `a blow breaks another pane of the front (state ${s2.state})`);
        if (shots) await page.evaluate((s) => { const g = window.__NH, p = s.pts[0]; g.camera.position.set(p.x + s.nx * 5 + s.nz * 2, s.y0 + 1.7, p.z + s.nz * 5 + s.nx * 2); g.camera.lookAt(p.x, s.y0 + 1.2, p.z); }, shop);
    }
    // a bus shelter
    const st = await page.evaluate(() => {
        const g = window.__NH, P = g.player.pos;
        let best = null, bd = 1e9;
        for (const c of g.world.colliders.query(P.x, P.z, 2500)) { if (c.prop && c.prop.type === 4 && !c.prop.broken) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } } }
        if (!best) return null;
        const G = g.glass, p = best.prop, V = P.constructor;
        const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), y = p.y !== undefined ? p.y : g.world.groundAt(p.x, p.z);
        const at = new V(p.x - 0.65 * s + 0.3 * c, y + 1.4, p.z - 0.65 * c - 0.3 * s);
        const pane = G.shelterPane(best, at.x, at.y, at.z);
        if (!pane) return { found: true, pane: false };
        G.hit(pane, at, new V(-s, 0, -c));
        G.hit(pane, at, new V(-s, 0, -c));
        return { found: true, pane: true, state: pane.state, gone: !!p.glassGone, standIn: G.shelter.count, d: bd };
    });
    if (st && st.found) expect(st.pane && st.state === 2 && st.gone && st.standIn >= 1, `a bus shelter's glass goes on the second bullet, the shelter is drawn without it (${JSON.stringify(st)})`);
    else console.log('  (no bus shelter near enough to check)');
    await step(1);
    // drawn again: everything above on screen, with nothing new to compile
    await page.evaluate(() => { window.__NH.noDraw = false; });
    await step(0.8);
    if (shots) {
        const dir = path.resolve(here, 'shots');
        fs.mkdirSync(dir, { recursive: true });
        // a car with a side window shot out and the windscreen sagging, seen from the front left
        await page.evaluate(() => {
            const g = window.__NH, G = g.glass, P = g.player.pos, V = P.constructor;
            const c = g.spawnCar('saloon', P.x - 5, P.z + 3, 0.4, { physical: g.quality.name !== 'low', wear: g.quality.name !== 'low', paint: 0x2050a0 });
            c.controls.handbrake = 1;
            const d = c.model.panes.doorFL.c, w = c.model.panes.ws.c;
            G.carBullet(c, new V(d[0], d[1] - c.cg, d[2]), new V(-1, 0, 0)); G.carBullet(c, new V(d[0], d[1] - c.cg, d[2]), new V(-1, 0, 0));
            for (let k = 0; k < 6; k++) G.carBullet(c, new V(w[0] + (k - 3) * 0.13, w[1] - c.cg + 0.04 * (k % 2), w[2]), new V(0, -0.2, -1));
            window.__car2 = c;
        });
        await step(1.2);
        await page.evaluate(() => { const g = window.__NH, c = window.__car2, p = c.group.position, yaw = c.yaw, lx = Math.cos(yaw), lz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw); const x = p.x + lx * 3.2 + fx * 3.0, z = p.z + lz * 3.2 + fz * 3.0, y = p.y + 1.4; g.debugCam = { x, y, z, yaw: Math.atan2(p.x - x, p.z - z), pitch: -0.25 }; g.ui.message('', 0.01); });
        await step(0.4);
        await page.screenshot({ path: path.join(dir, 'glass_car.png') });
        if (shop) {
            await page.evaluate((s) => { const g = window.__NH, p = s.pts[0], x = p.x + s.nx * 5.5 + s.nz * 2.5, z = p.z + s.nz * 5.5 + s.nx * 2.5; g.debugCam = { x, y: s.y0 + 1.7, z, yaw: Math.atan2(p.x - x, p.z - z), pitch: -0.12 }; }, shop);
            await step(0.4);
            await page.screenshot({ path: path.join(dir, 'glass_shop.png') });
        }
        await page.evaluate(() => { window.__NH.debugCam = null; });
    }
    const progs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    const added = await page.evaluate(() => {
        const g = window.__NH, R = g.renderer, owners = new Map();
        // whose program each is (the materials of the scene's meshes)
        g.scene.traverse((o) => { if (!o.material) return; for (const m of [].concat(o.material)) { const pr = R.properties.get(m).currentProgram; if (pr) owners.set(pr.cacheKey, (owners.get(pr.cacheKey) || '') + ' ' + (o.name || o.type) + ':' + m.type + ':' + (m.name || '') + ':' + (o.geometry ? o.geometry.type : '') + ':' + (o.parent ? o.parent.name || o.parent.type : '')); } });
        return R.info.programs.filter((p) => !window.__progs.has(p.cacheKey)).map((p) => p.name + ' used by:' + (owners.get(p.cacheKey) || ' (none in the scene)').slice(0, 200));
    });
    if (added.length) console.log('  programs new since the start (any part of the game):\n    ' + added.join('\n    '));
    // the glass's own materials: their programs were all made in the first frames, before any pane broke
    const mine = await page.evaluate(() => {
        const g = window.__NH, R = g.renderer, G = g.glass, out = [];
        for (const o of [G.shards.mesh, G.cubes.mesh, G.stars, G.holes, G.shelter]) {
            if (!o) continue;
            const pr = R.properties.get(o.material).currentProgram;
            out.push({ name: o.name || o.material.type, drawn: !!pr, old: !!pr && window.__progs.has(pr.cacheKey) });
        }
        return out;
    });
    expect(mine.every((q) => q.drawn && q.old), `no program compiled in play for the glass (${mine.map((q) => `${q.name}: ${q.old ? 'from the start' : q.drawn ? 'NEW' : 'never drawn'}`).join(', ')}; the whole game ${progs0} -> ${progs1})`);
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('glass ok');
