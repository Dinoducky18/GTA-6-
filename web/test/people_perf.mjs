// What people cost to draw and to animate, measured on the studio's bare stage: draw calls
// and triangles of a frame (the stage's own are subtracted; the shadow pass is counted)
// and script time per frame (animation, skeletons, hair, instance buffers), for
//   one person close up, 20 people 10 to 40 m away, 60 people along a street
// as figures of blocks (how the game drew people before) and as the human figures, at
// low and high quality.
//
//   node web/test/people_perf.mjs [html]
//
// The times are this machine's (a software renderer does not matter for script time; draw
// calls and triangles do not depend on the machine at all).

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.argv[2] || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rows = [];
let bad = 0;
try {
    const only = process.argv[3] || '';      // e.g. "humans-high" to measure one case
    for (const blocks of [true, false]) for (const quality of ['low', 'high']) {
        if (only && only !== `${blocks ? 'blocks' : 'humans'}-${quality}`) continue;
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
        page.on('pageerror', (e) => { bad++; console.log(`[page error] ${e.message}`); });
        await page.goto(pathToFileURL(html).href + '#studio-manual', { timeout: 180000 });
        await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
        const res = await page.evaluate(({ blocks, quality }) => {
            const s = window.__NH_STUDIO; s.paused = true; s.blocks = blocks; s.quality = quality;
            const base = s.tris();
            const out = {};
            const walkers = (list) => { s.clear(); for (const [x, z, yaw, sp] of list) { const p = s.person(x, z, yaw, 'stand'); if (sp) { p.walk = sp; p.before = (q, dt) => { q.fig.pos.x += Math.sin(q.fig.yaw) * sp * dt * 0.02; }; } } };
            const rnd = (i) => { const x = Math.sin(i * 127.1 + 1.3) * 43758.5453; return x - Math.floor(x); };
            // one close up (the camera 1.6 m away), standing
            walkers([[0, 0, 0.2, 0]]); s.view(0.3, 1.5, 1.6, 0, 1.4, 0, 40);
            out.hero = s.measure(40);
            // twenty, 10 to 40 m from the camera, most of them walking
            walkers(Array.from({ length: 20 }, (_, i) => [(rnd(i) - 0.5) * 16, -10 - rnd(i + 50) * 30, rnd(i + 9) * 6.28, i % 4 ? 1.2 + rnd(i) : 0])); s.view(0, 1.7, 0, 0, 1.2, -20, 50);
            out.twenty = s.measure(40);
            // sixty along a street: two pavements, 4 to 90 m from the camera
            walkers(Array.from({ length: 60 }, (_, i) => [(i % 2 ? 4 : -4) + (rnd(i) - 0.5) * 1.5, -4 - rnd(i + 20) * 86, i % 3 ? 0 : Math.PI, i % 5 ? 1.1 + rnd(i) * 0.8 : 0])); s.view(0, 1.7, 0, 0, 1.3, -40, 55);
            out.sixty = s.measure(40);
            for (const k of Object.keys(out)) { out[k].calls -= base.calls; out[k].tris -= base.tris; }
            return out;
        }, { blocks, quality });
        for (const [k, r] of Object.entries(res)) { rows.push({ figures: blocks ? 'blocks' : 'humans', quality, scene: k, ...r }); console.log(`${blocks ? 'blocks' : 'humans'} ${quality.padEnd(5)} ${k.padEnd(7)} draw calls ${String(r.calls).padStart(4)}  triangles ${String(r.tris).padStart(8)}  script ${r.ms.toFixed(2)} ms  levels ${JSON.stringify(r.levels)}  hair ${r.hair ? `${r.hair.strands}/${r.hair.cards}/${r.hair.shell} ${r.hair.tris} tris` : '-'}`); }
        await page.close();
    }
} catch (e) { console.log('failed:', e.message); bad++; } finally { await browser.close(); }
console.log(JSON.stringify(rows));
process.exit(bad ? 1 : 0);
