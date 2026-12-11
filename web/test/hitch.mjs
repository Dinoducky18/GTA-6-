// Where the long frames come from: drives through the city for a while and prints the
// game's own performance report (core/perf.js): script time per part of the frame and
// the longest frames with what they were made of.
//
//   node web/test/hitch.mjs [quality=medium] [frames=500] [soft=1]
//   NH_HTML=web/dist/NeonHarbor-lite.html node web/test/hitch.mjs
//
// The picture is drawn very small so that this machine's software renderer keeps up;
// what is measured is the script time of each part, which does not depend on it.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }
const quality = process.argv[2] || 'medium', frames = +process.argv[3] || 3000, soft = process.argv[4] !== '0', draw = process.argv[5] === 'draw';

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[hitch] page error', e.message); code = 1; });
    // (settings seeded at start-up: fine here because this test never reloads the page)
    await page.addInitScript(([quality, soft]) => {
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: 0.4, autoRes: false, softBody: soft, traffic: 1, people: 1, tuned: 1, manual: { quality: true, resScale: true }, weather: 'clear' })); } catch (e) { /* the game copes */ }
    }, [quality, soft]);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    const titlePrograms = await page.evaluate(() => { const P = window.__NH.renderer.info.programs; window.__keys = new Set(P.map((p) => p.cacheKey)); return P.length; });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1200000 }); };
    await page.evaluate((d) => { window.__draw = d; }, draw);
    await waitFrames(20);
    // the game drives itself: full throttle along the road, steering at the next road node
    await page.evaluate(() => {
        const g = window.__NH;
        g.noDraw = !window.__draw;
        g.perf.reset();
        g.__programs0 = g.renderer.info.programs.length;
        // (after the game has read the keyboard each frame, the test's own steering is put in its place)
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => {
            poll();
            const v = g.vehicle; if (!v || g.state !== 'playing' || !v.pos) return;
            const st = g.input.state;
            const f = v.forward ? v.forward(new v.pos.constructor()) : null;
            // steer back towards the nearest road's direction, alternating turns at junctions by time
            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
            let steer = 0;
            if (near && f) {
                const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                // a point 25 m ahead on the road's line
                const t = ((v.pos.x - A.x) * (B.x - A.x) + (v.pos.z - A.z) * (B.z - A.z)) / (l * l);
                const px = A.x + (B.x - A.x) * t + dx * 25, pz = A.z + (B.z - A.z) * t + dz * 25;
                const tx = px - v.pos.x, tz = pz - v.pos.z;
                const cross = f.x * tz - f.z * tx;
                steer = Math.max(-1, Math.min(1, -cross * 0.08));
            }
            st.throttle = v.speed < 24 ? 1 : 0.3; st.brake = 0; st.steer = steer; st.handbrake = 0;
        };
    });
    const t0 = Date.now();
    await waitFrames(frames);
    const out = await page.evaluate(() => {
        const g = window.__NH;
        const info = g.renderer.info;
        return { fresh: info.programs.filter((p) => !window.__keys.has(p.cacheKey)).map((p) => {
            // (a program has no name of its own: its own uniforms and attributes say whose it is)
            const gl = g.renderer.getContext();
            const src = (gl.getShaderSource(p.vertexShader) || '') + (gl.getShaderSource(p.fragmentShader) || '');
            const own = Array.from(new Set((src.match(/(?:uniform|attribute|in)\s+\w+\s+([ua][A-Z]\w*)/g) || []).map((m) => m.split(/\s+/).pop()))).slice(0, 7).join(' ');
            const kind = /USE_INSTANCING/.test(src) ? 'instanced ' : '';
            const base = /MeshStandard|PHYSICAL|STANDARD/.test(src) ? 'standard' : /LAMBERT/.test(src) ? 'lambert' : /DEPTH_PACKING|vHighPrecisionZW/.test(src) ? 'depth' : /PHONG/.test(src) ? 'phong' : 'own shader';
            return `${kind}${base} [${own}] used ${p.usedTimes}x`;
        }), programs0: g.__programs0, report: g.perf.report(), summary: g.perf.summary(), speed: g.vehicle ? g.vehicle.speed : 0, draws: info.render.calls, tris: info.render.triangles, programs: info.programs.length, textures: info.memory.textures, geometries: info.memory.geometries, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, vehicles: g.vehicles.length, softCars: g.soft ? g.soft.cars.length : 0, up: g.gpuMem && g.gpuMem.up ? { ...g.gpuMem.up } : null };
    });
    console.log(`[hitch] ${path.basename(html)}, quality ${quality}, soft body ${soft ? 'on' : 'off'}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${out.draws} draws, ${(out.tris / 1000).toFixed(0)}k triangles, ${out.programs} programs, ${out.textures} textures, ${out.geometries} geometries, heap ${out.heap} MB, ${out.vehicles} vehicles (${out.softCars} soft), speed ${(out.speed * 3.6).toFixed(0)} km/h`);
    console.log(`[hitch] shader programs: ${titlePrograms} at the title screen, ${out.programs0} after the first frames of play, ${out.programs} at the end (${out.programs - out.programs0} compiled during play)`);
    if (out.fresh.length) console.log('[hitch] compiled after the title screen: ' + out.fresh.join('; '));
    if (out.up && out.up.frames) console.log(`[hitch] uploads to the graphics card: ${(out.up.sum / out.up.frames / 1024).toFixed(1)} KB a frame on average, at most ${(out.up.max / 1048576).toFixed(2)} MB in one frame, ${out.up.big} frame(s) over 1 MB, of ${out.up.frames} drawn`);
    console.log(out.report);
    console.log('[hitch] the heaviest frames by script time:');
    for (const h of out.summary.heavy.slice(0, 14)) console.log(`  ${h.script.toFixed(1)} ms at ${(h.at / 1000).toFixed(1)} s: ${h.parts.map((p) => `${p[0]} ${p[1].toFixed(1)}`).join(', ')}${h.note ? ' | ' + h.note : ''}`);
    const script = out.summary.parts.filter((p) => p.name !== 'draw').reduce((a, p) => a + p.avg, 0);
    console.log(`[hitch] script time per frame without drawing: ${script.toFixed(2)} ms on average`);
} catch (e) {
    console.error('[hitch] failed:', e.message.split('\n')[0]); code = 1;
} finally {
    await browser.close();
}
process.exit(code);
