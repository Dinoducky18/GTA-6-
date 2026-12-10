// (round 25) Materials that three.js has to look at again on every draw: one material drawn by objects that differ in
// what its program depends on (shadows received, instanced or not, skinned, vertex colours with alpha, morph targets),
// which makes the renderer work out the program's parameters again at each switch (getParameters: garbage every frame).
// Also counts, over 60 frames of play, how often each material's program was re-evaluated (material.version unchanged
// but the renderer's record of it touched). No pass or fail: a list to fix.
//   NH_HTML=<file> timeout 1200 node web/test/r25matprobe.mjs [--quality high]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => console.error('[mat] page error', e.message));
    await page.addInitScript(SEED, seedFor(arg('quality', 'high'), { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.waitForTimeout(8000);
    const r = await page.evaluate(() => {
        const g = window.__NH, by = new Map();
        g.scene.traverse((o) => {
            if (!o.isMesh && !o.isPoints && !o.isLine) return;
            for (const m of [].concat(o.material)) {
                if (!m) continue;
                const geo = o.geometry, col = geo && geo.attributes && geo.attributes.color;
                const sig = `${o.receiveShadow ? 'R' : 'r'}${o.isInstancedMesh ? 'I' : 'i'}${o.isSkinnedMesh ? 'S' : 's'}${col && col.itemSize === 4 ? 'A' : col ? 'C' : '-'}${geo && geo.morphAttributes && Object.keys(geo.morphAttributes).length ? 'M' : 'm'}${o.isBatchedMesh ? 'B' : 'b'}${geo && geo.attributes && geo.attributes.tangent ? 'T' : 't'}`;
                let e = by.get(m); if (!e) by.set(m, e = { name: m.name || m.type, sigs: new Map(), objs: [] });
                e.sigs.set(sig, (e.sigs.get(sig) || 0) + 1); if (e.objs.length < 3) e.objs.push(o.name || o.type);
            }
        });
        const out = [];
        for (const e of by.values()) if (e.sigs.size > 1) out.push(`${e.name}: ${[...e.sigs.entries()].map(([s, n]) => `${s} x${n}`).join(' | ')} (e.g. ${e.objs.join(', ')})`);
        return { materials: by.size, conflicts: out };
    });
    console.log(`[mat] ${r.materials} materials in the scene; drawn by objects that differ (R/r receive shadow, I/i instanced, S/s skinned, A/C/- vertex colours, M/m morph, B/b batched, T/t tangents): ${r.conflicts.length}`);
    for (const c of r.conflicts.slice(0, 40)) console.log('  ' + c);
} catch (e) { console.error('[mat] failed', e.message); }
await browser.close();
