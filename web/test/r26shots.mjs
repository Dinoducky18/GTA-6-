// (round 26, Mini) Before/after pictures of the Mini edition: a street view and a wide view, by day, at dusk, at night and
// in rain. The automatic frame-rate guard (core/miniguard.js) is held at its top step while the pictures are taken, so they
// show what a machine that holds the frame rate sees (the software drawing of this test machine would otherwise lower the
// picture). No pass or fail.
//   NH_HTML=<file> node web/test/r26shots.mjs --tag before|after [--out web/test/shots/r26mini] [--w 1280 --h 720]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const out = path.resolve(arg('out', path.join(here, 'shots', 'r26mini')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), wait = Number(arg('wait', '8')) * 1000, W = +arg('w', 1280), H = +arg('h', 720);
const CONDS = arg('conds', 'day,dusk,night,rain').split(',');
const HOUR = { day: 13, dusk: 18.4, night: 23, rain: 13 };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => errors.push(e.message));
    const q = arg('quality', '');
    await page.addInitScript(SEED, q ? { quality: q, shadows: true, resScale: 0.75, manual: { quality: true, shadows: true, resScale: true } } : {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) g.miniGuard.hold(0); });
    await page.waitForTimeout(3000);
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, P = g.playerPos(), V = [];
        const gy = (x, z) => w.groundAt(x, z);
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const nr = plan.nearestRoad(P.x, P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
        const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
        const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
        look('street', x - dx * 6 - dz * 3, gy(x, z) + 1.9, z - dz * 6 + dx * 3, x + dx * 120, gy(x, z) + 9, z + dz * 120);
        look('wide', x - dx * 230 - dz * 90, gy(x, z) + 150, z - dz * 230 + dx * 90, x + dx * 150, gy(x, z), z + dz * 150);
        return V;
    });
    for (const c of CONDS) {
        await page.evaluate((c) => { const g = window.__NH, k = c === 'rain' ? 'rain' : 'clear'; g.settings.weather = k; g.world.weather.setting = k; g.world.weather.set(k, true); }, c);
        for (const v of V) {
            await page.evaluate(([v, h]) => { const g = window.__NH; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, [v, HOUR[c]]);
            await page.waitForTimeout(wait);
            await page.evaluate((h) => { window.__NH.hour = h; }, HOUR[c]);
            await page.waitForTimeout(1500);
            const f = `mini_${v.name}_${c}_${tag}.jpg`;
            await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 86 });
            console.log(`[r26shots] ${f}`);
        }
    }
} catch (e) { console.log(`[r26shots] ${String(e.stack || e.message).split('\n').slice(0, 4).join(' ')}`); code = 1; }
if (errors.length) { console.log(`[r26shots] page errors (${errors.length}): ${errors.slice(0, 6).join(' | ')}`); code = 1; }
await browser.close();
process.exit(code);
