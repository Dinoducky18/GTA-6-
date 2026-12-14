// (round 30, nature) The street detail's posts and cones are breakable props: the nearest placed ones must have a
// breakable collider with a prop record; then the player's car is rolled at a post and a cone made the same way in a
// clear lane. At 4 m/s the post must stop the car and stay up;
// at 14 m/s it must give way (fall, the car goes on); a cone at 9 m/s must be knocked away with the car keeping at
// least three quarters of its speed.
//   NH_HTML=<file> timeout 1500 node web/test/r30collide.mjs
// Prints, for each run, the collider found there, whether the prop broke, and how far past it the car's centre got.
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
    const targets = await page.evaluate(() => {      // (the nearest placed post and cone: reported, with their colliders)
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
    for (const k of ['post', 'cone']) if (targets[k]) {
        const c = await page.evaluate((t) => window.__NH.world.colliders.query(t.x, t.z, 0.5).filter((c) => c.alive !== false && Math.hypot(c.x - t.x, c.z - t.z) < 0.05).map((c) => ({ r: c.r, h: +(c.y1 - c.y0).toFixed(2), breakable: !!c.breakable, prop: !!c.prop })), targets[k]);
        log(`placed ${k} nearest the start: colliders ${JSON.stringify(c)}`);
        if (!c.length || !c[0].breakable || !c[0].prop) code = 1;
    }
    // (kind, speed m/s, what must happen) - the post twice: slowly (it stops the car and stands), then fast (it falls).
    // Each run gets a fresh post or cone made the way world/streetdetail.js makes them (its prop record and the same
    // breakable collider), set in the middle of the right-hand lane of the nearest road, 30 m along, so nothing else
    // on the street is in the way.
    const RUNS = [['post', 4, 'stops'], ['post', 14, 'breaks'], ['cone', 9, 'flies']];
    for (const [kind, speed, want] of RUNS) {
        const r = await page.evaluate(async ([kind, speed]) => {
            const g = window.__NH, w = g.world, plan = w.plan, S = w.city.street, P = g.playerPos();
            if (g.mode !== 'drive' || !g.vehicle) return { err: 'not in a car' };
            if (g.traffic && g.traffic.agents) for (const a of g.traffic.agents) if (a.pos && Math.hypot(a.pos.x - P.x, a.pos.z - P.z) < 120) { if (a.vel) a.vel.set(0, 0, 0); }
            const nr = plan.nearestRoad(P.x, P.z, 200), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z);
            const dx = (B.x - A.x) / L, dz = (B.z - A.z) / L, rx = -dz, rz = dx;
            const sAt = Math.min(L - 8, Math.max(14, 30)), o = 1.7;
            const tx = A.x + dx * sAt + rx * o, tz = A.z + dz * sAt + rz * o, ty = plan.edgeHeight(e, sAt / L) + 0.03;
            const p = S.prop(kind, tx, ty, tz, 0);
            p.col = w.colliders.addCircle(p.x, p.z, p.phys.r, p.y, p.y + p.phys.h, { breakable: true, prop: p, phys: p.phys });
            const ch = S.chunks.values().next().value; ch.rec[kind].push(p); ch.cols.push(p.col); S.dirty = true;
            const v = g.vehicle, back = 11, x0 = tx - dx * back, z0 = tz - dz * back;
            v.place(x0, w.groundAt(x0, z0), z0, Math.atan2(dx, dz));
            v.vel.set(dx * speed, 0, dz * speed);
            const debris0 = g.debris ? g.debris.items.length : -1;
            const t0 = performance.now(); let before = null, after = null;
            await new Promise((res) => { const f = () => { const s = (v.pos.x - tx) * dx + (v.pos.z - tz) * dz, sp = Math.hypot(v.vel.x, v.vel.z); if (before === null && s > -4.5) before = sp; if (after === null && s > 1.5) after = sp; if (performance.now() - t0 > 5000) return res(); requestAnimationFrame(f); }; f(); });
            const past = (v.pos.x - tx) * dx + (v.pos.z - tz) * dz;
            // (the run's post or cone taken away again, so the next run has the lane to itself)
            if (!p.broken) { p.broken = true; w.colliders.removeList([p.col]); S.dirty = true; }
            else p.gone = true;
            return { past: +past.toFixed(2), before: before === null ? null : +before.toFixed(2), after: after === null ? null : +after.toFixed(2), broken: !!(p.gone), debris: g.debris ? g.debris.items.length - debris0 : -1 };
        }, [kind, speed]);
        if (r.err) { log(`${kind}: ${r.err}`); code = 1; continue; }
        let ok;
        if (want === 'stops') ok = !r.broken && r.past < 1;
        else if (want === 'breaks') ok = r.broken && r.past > 1 && r.debris >= 1;
        else ok = r.broken && r.debris >= 1 && r.after !== null && r.before !== null && r.after >= r.before * 0.85;
        log(`${kind} at ${speed} m/s (should ${want}): broken ${r.broken}, loose pieces ${r.debris}, car centre ${r.past} m past it, speed 4.5 m before it ${r.before ?? '-'} m/s, 1.5 m past it ${r.after ?? '-'} m/s -> ${ok ? 'passed' : 'FAILED'}`);
        if (!ok) code = 1;
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 3).join(' ')); code = 1; }
if (errors.length) { log(`page errors: ${errors.slice(0, 4).join(' | ')}`); code = 1; }
log(code ? 'FAILED' : 'passed');
await browser.close();
process.exit(code);
