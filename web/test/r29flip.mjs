// Round 29 (sbs-r29-mini720): which materials have their shader program looked up again every frame (three.js setProgram:
// a material property that differs from the last draw - lights state, tone mapping, colour space, environment, fog,
// instancing ... - makes the renderer build the program's parameters and key again: time and garbage per draw).
// Snapshots renderer.properties of every material drawn, frame after frame, while the benchmark's course drives, and
// counts which property changed.
//   NH_HTML=<file> timeout 900 node web/test/r29flip.mjs [--frames 150]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const frames = +arg('frames', 150);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[r29flip] page error', e.message); code = 1; });
    await page.addInitScript(SEED, {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) g.miniGuard.hold(); g.miniBench.quiet = true; g.miniBench.start(); });
    await page.waitForFunction(() => window.__NH.miniBench.phase === 'drive' && window.__NH.miniBench.phaseT > 3, null, { timeout: 600000, polling: 200 });
    const r = await page.evaluate((frames) => new Promise((res) => {
        const g = window.__NH, R = g.renderer, keys = ['lightsStateVersion', 'toneMapping', 'outputColorSpace', 'envMap', 'fog', 'instancing', 'instancingColor', 'skinning', 'numClippingPlanes', 'vertexAlphas', 'currentProgram', '__version', 'morphTargetsCount', 'receiveShadow', 'batching'];
        // every draw: the material's properties before and after (a draw that changes one is a program lookup)
        const count = new Map(), seen = new Map(); let draws = 0, n = 0;
        const rbd = R.renderBufferDirect.bind(R);
        const snap = (p) => keys.map((k) => p[k]);
        R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
            const p = R.properties.get(material), before = snap(p);
            const out = rbd(camera, scene, geometry, material, object, group);
            const after = snap(p); draws++;
            for (let i = 0; i < keys.length; i++) if (before[i] !== after[i] && before[i] !== undefined) {
                const k = `${keys[i]} | ${material.type} ${material.name || ''} | ${object.type} ${object.name || ''}`.slice(0, 160);
                count.set(k, (count.get(k) || 0) + 1);
                if (!seen.has(k)) seen.set(k, []);
                const L = seen.get(k); if (L.length < 6) { const path = []; for (let q = object; q && path.length < 5; q = q.parent) path.push((q.name || q.type) + (q.userData && q.userData.kind ? ':' + q.userData.kind : '')); L.push(`${String(before[i]).slice(0, 12)}>${String(after[i]).slice(0, 12)} mat ${material.uuid.slice(0, 6)} obj ${object.uuid.slice(0, 6)} [${path.join(' < ')}] verts ${geometry.attributes.position ? geometry.attributes.position.count : 0} color ${material.color ? material.color.getHexString() : ''} map ${material.map ? (material.map.name || 'tex') : '-'}`); }
            }
            return out;
        };
        const f0 = g.stats.frames;
        const iv = setInterval(() => { if (g.stats.frames - f0 >= frames) { clearInterval(iv); R.renderBufferDirect = rbd; n = g.stats.frames - f0; res({ n, draws, top: [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [+(v / n).toFixed(1), k, seen.get(k)]) }); } }, 200);
    }), frames);
    console.log(`[r29flip] ${r.n} frames, ${(r.draws / r.n).toFixed(0)} draws a frame; property changes a frame (program looked up again):`);
    for (const [v, k, s] of r.top) console.log(`  ${v}  ${k}  ${JSON.stringify(s)}`);
} catch (e) { console.error('[r29flip] failed', e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
