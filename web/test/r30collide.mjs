// (round 30, nature) The street detail's posts and cones are solid: the player's car is set 10 m before the nearest
// sign post and the nearest traffic cone, rolling at them (9 m/s at the post along the road; 6 m/s at the cone, across from the middle of the road), and after 2.5 s it must not have gone through.
//   NH_HTML=<file> timeout 1500 node web/test/r30collide.mjs
// Prints, for each, the collider found there and how far past the target the car's centre got (negative: before it).
// Exit 1 on a failure or a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const log = (m) => console.log(`[r30collide] ${m}`);
const errors = [];
let code = 0;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.setDefaultNavigationTimeout(900000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(SEED, {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });
    await page.waitForTimeout(3000);
    const targets = await page.evaluate(() => {
        const g = window.__NH, s = g.world.city.street, P = g.playerPos(), out = {};
        if (!s) return null;
        for (const [kind, key] of [['post', 'post'], ['cone', 'cone']]) {
            let best = null;
            for (const c of s.chunks.values()) for (const it of c.rec[key]) { const d = Math.hypot(it[0] - P.x, it[2] - P.z); if (!best || d < best.d) best = { kind, x: it[0], y: it[1], z: it[2], d }; }
            out[kind] = best;
        }
        return out;
    });
    if (!targets) throw new Error('no street detail in this build');
    for (const kind of ['post', 'cone']) {
        const t = targets[kind];
        if (!t) { log(`${kind}: none placed in the live chunks: not tested`); continue; }
        const r = await page.evaluate(async (t) => {
            const g = window.__NH, w = g.world, plan = w.plan;
            if (g.mode !== 'drive' || !g.vehicle) return { err: 'not in a car' };
            const found = w.colliders.query(t.x, t.z, 0.5).filter((c) => c.alive !== false && Math.hypot(c.x - t.x, c.z - t.z) < 0.05).map((c) => ({ r: c.r, h: +(c.y1 - c.y0).toFixed(2), breakable: !!c.breakable }));
            // approach along the nearest road's direction, from whichever side is on the road
            const nr = plan.nearestRoad(t.x, t.z, 60), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z);
            let dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
            // (a cone stands at the kerb: drive at it from the middle of the road, across the lane, so the car does not
            // start against the kerb or a parked car)
            if (t.kind === 'cone') { const q = Math.hypot(nr.x - t.x, nr.z - t.z) || 1; dx = (t.x - nr.x) / q; dz = (t.z - nr.z) / q; }
            const back = t.kind === 'cone' ? Math.max(4.5, Math.hypot(nr.x - t.x, nr.z - t.z)) : 10, v = g.vehicle, x0 = t.x - dx * back, z0 = t.z - dz * back;
            v.place(x0, w.groundAt(x0, z0), z0, Math.atan2(dx, dz));
            v.vel.set(dx * (t.kind === 'cone' ? 6 : 9), 0, dz * (t.kind === 'cone' ? 6 : 9));
            const t0 = performance.now(); let min = 1e9;
            await new Promise((res) => { const f = () => { const s = (v.pos.x - t.x) * dx + (v.pos.z - t.z) * dz; min = Math.min(min, Math.hypot(v.pos.x - t.x, v.pos.z - t.z)); if (performance.now() - t0 > 6000) return res(); requestAnimationFrame(f); }; f(); });
            const past = (v.pos.x - t.x) * dx + (v.pos.z - t.z) * dz, side = Math.abs(-(v.pos.x - t.x) * dz + (v.pos.z - t.z) * dx);
            return { found, past: +past.toFixed(2), side: +side.toFixed(2), speed: +v.speed.toFixed(2), closest: +min.toFixed(2) };
        }, t);
        if (r.err) { log(`${kind}: ${r.err}`); code = 1; continue; }
        // went through: the car's centre more than a metre past the target while it stayed within 1.2 m of the line
        const through = r.past > 1 && r.side < 1.2;
        log(`${kind} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}: colliders ${JSON.stringify(r.found)}; car centre ${r.past} m past it, ${r.side} m to the side, speed now ${r.speed} m/s -> ${!r.found.length ? 'FAILED (no collider)' : through ? 'FAILED (drove through)' : 'stopped / deflected: passed'}`);
        if (!r.found.length || through) code = 1;
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 3).join(' ')); code = 1; }
if (errors.length) { log(`page errors: ${errors.slice(0, 4).join(' | ')}`); code = 1; }
log(code ? 'FAILED' : 'passed');
await browser.close();
process.exit(code);
