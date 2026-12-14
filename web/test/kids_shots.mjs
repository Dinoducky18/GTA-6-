// Children (round 29): pictures for the report. Families (an adult with one to three children) in four places by day:
// a street, a park, a school road and the beach; and a close look at one family.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html timeout 1800 node web/test/kids_shots.mjs [--out web/test/shots/r29children] [--only beach,close] [--quality high] [--tag name]
//
// The camera stands on the pavement at eye height, a few metres from the families, who walk towards it. Every frame is
// 1/30 s of game time. Pictures are written as JPEG.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const outDir = path.resolve(arg('out', path.join(here, 'shots', 'r29children'))), only = arg('only', ''), quality = arg('quality', 'high'), tag = arg('tag', '');
fs.mkdirSync(outDir, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=4096'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
await context.addInitScript(SEED, seedFor(quality, { resScale: 1 }));
if (process.env.KIDS_DEBUG) await context.addInitScript(() => { window.__KD = {}; });
await context.addInitScript(() => { let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
const page = await context.newPage();
page.setDefaultNavigationTimeout(600000);
let code = 0;
page.on('pageerror', (e) => { console.log('[shots] page error', e.message); code = 1; });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction(([f, k]) => window.__NH.stats.frames >= f + k, [f0, n], { timeout: 900000, polling: 200 }); };
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 250 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    await page.evaluate(DRIVE);
    await page.evaluate(() => { window.__D.fixedStep(30); const g = window.__NH; const w = g.world.weather; if (w.set) w.set('clear', true); w.wet = 0; });
    const scenes = [
        { id: 'street', label: 'a day street (Downtown)', hour: 10.5, find: 'district', district: 'downtown', bands: [[0, 1], [2], [1, 0]], inner: true },
        { id: 'park', label: 'a park', hour: 15.5, find: 'place', place: 'park', bands: [[0], [1, 0, 2], [0, 1]], inner: true },
        { id: 'school', label: 'a school road at home time', hour: 15.2, find: 'place', place: 'school', bands: [[0, 1], [1], [0], [2, 1]], inner: true },
        { id: 'beach', label: 'the beach', hour: 13, find: 'district', district: 'beach', bands: [[0, 2], [1], [0, 0]] },
        { id: 'close', label: 'one family close up (standing, then walking)', hour: 11, find: 'district', district: 'beach', bands: [[0, 1, 2]], close: true },
    ].filter((s) => !only || only.split(',').includes(s.id));
    for (const S of scenes) {
        const at = await page.evaluate((S) => {
            const g = window.__NH, plan = g.world.plan, P = g.peds, K = g.kids, pp = g.people;
            g.hour = S.hour;
            // where: a place of that name, or a long pavement in a district of that class (nearest the city's middle)
            let target = null;
            if (S.find === 'place') { const q = (g.world.content.places || []).find((x) => x.name === S.place); if (q) target = { x: q.x, z: q.z }; }
            let e = null, bd = 1e18;
            for (const x of P.walkEdges) {
                if (x.len < (S.minLen || 40)) continue;
                const A = plan.nodes[x.a], B = plan.nodes[x.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                if (!target && pp.where(mx, mz) !== S.district) continue;
                const d = target ? (mx - target.x) ** 2 + (mz - target.z) ** 2 : mx * mx + mz * mz;
                if (d < bd) { bd = d; e = x; }
            }
            if (!e) return null;
            const A = plan.nodes[e.a], B = plan.nodes[e.b], ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len;
            const cam = { x: 0, z: 0 };
            P.pave(e, 1, e.len * 0.5, cam);
            // the player's car out of the picture, behind the camera
            const v = g.vehicle || g.ownCar; if (v && v.place) { const bx = cam.x - ux * 25, bz = cam.z - uz * 25; P.pave(e, -1, e.len * 0.5 - 25, cam); v.place(cam.x, g.world.groundAt(cam.x, cam.z), cam.z, Math.atan2(ux, uz)); if (v.vel) v.vel.set(0, 0, 0); void bx; void bz; P.pave(e, 1, e.len * 0.5, cam); }
            g.player.pos.set(cam.x - ux * 3, g.world.groundAt(cam.x, cam.z) + 1, cam.z - uz * 3);
            // the families: walking towards the camera along this pavement (and the one across)
            if (K) K.list.slice().forEach(() => K.removeAt(0));
            if (S.close) {
                // one family on open ground off the pavement, facing the camera: the adult stands, the children beside
                // (a clear spot: nothing standing within 3 m of the family or between it and the camera)
                const nx = -uz, nz = ux, cols = g.world.colliders;
                const clear = (x, z) => { const gy = g.world.groundAt(x, z); for (const c of cols.query(x, z, 3)) if (!(c.y1 < gy + 0.2 || c.y0 > gy + 2)) return false; return true; };
                let fx = cam.x + nx * 9, fz = cam.z + nz * 9;
                found: for (const sgn of [1, -1]) for (let d = 3; d < 40; d += 1.5) { const x = cam.x + nx * d * sgn, z = cam.z + nz * d * sgn; if (clear(x, z) && clear(x - ux * 2.1, z - uz * 2.1) && clear(x - ux * 4.2, z - uz * 4.2)) { fx = x; fz = z; break found; } }
                const p = P.spawnAt(e, 1, e.len * 0.5, 1);
                p.x = fx; p.z = fz; p.y = g.world.groundAt(fx, fz); p.mode = 'idle'; p.idle = 1e6; p.speed = 0; p.yaw = Math.atan2(-ux, -uz);
                if (!p.look.id && pp.pool.humans) Object.assign(p.look, pp.lookAt(p.x, p.z));
                const gr = K ? K.spawnGroup(g, p, { n: 3, bands: [0, 1, 2] }) : { kids: [] };
                for (const k of gr.kids) { k.ox *= 1.5; K.place(k, p, 1); }
                const cx = fx - ux * 4.2, cz = fz - uz * 4.2;
                g.debugCam = { x: cx, y: p.y + 1.15, z: cz, yaw: Math.atan2(ux, uz), pitch: -0.05 };
                window.__shotFam = { p, ux, uz };
                if (window.__KD) { const k = gr.kids[0], cl = P.collide.bind(P); window.__KD.log = []; P.collide = (q) => { const x0 = q.x; cl(q); if (q === k && Math.abs(q.x - x0) > 0.01) window.__KD.log.push(['collide', x0 - p.x, q.x - p.x]); }; const sf = K.safety.bind(K); K.safety = (q, gm) => { const x0 = q.x; sf(q, gm); if (q === k && Math.abs(q.x - x0) > 0.01) window.__KD.log.push(['safety', x0 - p.x, q.x - p.x]); }; }
                return { made: [gr.kids.length], where: pp.where(fx, fz), x: Math.round(fx), z: Math.round(fz) };
            }
            const made = [];
            S.bands.forEach((bands, i) => {
                const side = S.close ? 1 : i % 2 ? -1 : 1, t = e.len * 0.5 + (S.close ? 5.5 : 7 + i * 4.5);
                const p = P.spawnAt(e, side, Math.min(e.len - 2, t), -1);
                if (!p) return;
                p.mode = 'walk'; p.speed = 1.05;
                if (!p.look.id && pp.pool.humans) Object.assign(p.look, pp.lookAt(p.x, p.z));
                const gr = K.spawnGroup(g, p, { n: bands.length, bands });
                if (gr) made.push(gr.kids.length);
            });
            // (the camera stands at the kerb, off the pavement, a little back, and looks along it at the families coming)
            // (S.inner: on the pavement's building side instead, clear of cars parked at the kerb)
            const nx = -uz, nz = ux, off = S.inner ? -1.1 : S.close ? 2.2 : 3.2, back = S.close ? 1.5 : S.inner ? 4 : 3;
            const cx = cam.x - nx * off - ux * back, cz = cam.z - nz * off - uz * back;
            const y = g.world.groundAt(cam.x, cam.z) + (S.close ? 1.3 : 1.65);
            const dx = ux * (S.close ? 6 : 12) + nx * off, dz = uz * (S.close ? 6 : 12) + nz * off;
            g.debugCam = { x: cx, y, z: cz, yaw: Math.atan2(dx, dz), pitch: S.close ? -0.1 : -0.07 };
            return { made, where: pp.where(cam.x, cam.z), x: Math.round(cam.x), z: Math.round(cam.z) };
        }, S);
        if (!at) { console.log(`[shots] ${S.id}: no place found`); continue; }
        await frames(S.close ? 75 : 60);
        if (process.env.KIDS_DEBUG) console.log(await page.evaluate(() => { const f = window.__shotFam, K = window.__NH.kids; if (!f) return ''; const p = f.p; return JSON.stringify({ p: [p.x, p.z, p.mode, p.kids ? 'kids' : 'none', p.gone], fam: K.list.filter((k) => k.g.minder === p).map((k) => [k.mode, +(k.x - p.x).toFixed(2), +(k.z - p.z).toFixed(2), k.fig && k.fig.visible, k.y - p.y]), cam: window.__NH.debugCam, veh: window.__NH.vehicles.filter((v) => Math.hypot(v.group.position.x - p.x, v.group.position.z - p.z) < 15).map((v) => [v.type, v.kind, v.hl, v.hw, +v.group.position.x.toFixed(1), +v.group.position.z.toFixed(1), v.group.visible]), counts: K.counts, log: window.__KD && window.__KD.log.slice(0, 12) }); }));
        const info = await page.evaluate(() => { const g = window.__NH, K = g.kids; return { kids: K ? K.list.length : 0, peds: g.peds.list.length, hour: +g.hour.toFixed(2), held: K ? K.groups.filter((x) => x.heldBy).length : 0 }; });
        const file = path.join(outDir, `${S.id}${tag ? '_' + tag : ''}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
        console.log(`[shots] ${S.id}: ${S.label} at ${JSON.stringify(at)}: ${JSON.stringify(info)} -> ${path.relative(process.cwd(), file)}`);
    }
} catch (e) { console.log('[shots] failed:', String(e.message).split('\n')[0]); code = 1; }
await browser.close();
process.exit(code);
