// (round 25) The cost of a frame at a quality level, in one fixed view (Miami's starting street, noon, clear), drawn in
// software here: each frame waited for until drawing has finished (a pixel read back), the median and the slowest 5 % of
// 60 frames after a settle, and the graphics memory the game counts (render/gpumem.js). Several runs are compared in turn
// by the caller (the same build options, one browser at a time).
//   NH_HTML=<file> timeout 1200 node web/test/r25cost.mjs --quality high [--set '{"preset":"laptop1440"}'] [--hour 13] [--tag x]
// Prints one line: [cost] <tag> <quality> median <ms> p95 <ms> gpu <MB> draws <n>
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), extra = JSON.parse(arg('set', '{}')), hour = +arg('hour', '13'), tag = arg('tag', path.basename(html));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[cost] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 1, weather: 'clear', traffic: 0, people: 0, ...extra }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const r = await page.evaluate(async (hour) => {
        const g = window.__NH, P = g.playerPos(), w = g.world, plan = w.plan;
        const nr = plan.nearestRoad(P.x, P.z, 200), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / l, dz = (B.z - A.z) / l;
        const y = w.groundAt(nr.x, nr.z);
        g.debugCam = { x: nr.x - dx * 6, y: y + 1.9, z: nr.z - dz * 6, yaw: Math.atan2(dx, dz), pitch: 0.03 };
        g.hour = hour; if (g.dynRes) { g.dynRes.configure('off', g.settings.quality, 60); }
        const gl = g.renderer.getContext(), px = new Uint8Array(4), list = [];
        await new Promise((res) => setTimeout(res, 9000));
        const frame = g.frame.bind(g);
        await new Promise((res) => {
            g.frame = (st) => { const t = performance.now(); frame(); g.hour = hour; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); list.push(performance.now() - t); if (list.length >= 70) { g.frame = frame; res(); } };
        });
        const a = list.slice(10).sort((x, y) => x - y);
        const mem = g.gpuMem ? g.gpuMem.total() : 0;
        return { med: a[a.length >> 1], p95: a[Math.floor(a.length * 0.95)], mem, draws: g.renderer.info.render.calls, fx: { taa: g.post.fx.taa, sh: g.post.fx.shadowSize, ssao: g.post.fx.ssao }, scale: g.post.pipeline.scale, W: g.post.pipeline.W, H: g.post.pipeline.H };
    }, hour);
    console.log(`[cost] ${tag} ${quality} median ${r.med.toFixed(1)} p95 ${r.p95.toFixed(1)} gpu ${(r.mem / 1048576).toFixed(0)} MB draws ${r.draws} drawn ${Math.round(r.W * r.scale)}x${Math.round(r.H * r.scale)} ${JSON.stringify(r.fx)}`);
} catch (e) { console.error('[cost] failed', e.message); code = 1; }
await browser.close();
process.exit(code);
