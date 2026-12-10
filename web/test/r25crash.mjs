// (round 25) The first crash of a game: how long game.onCrash takes the first time and the second, and which of its
// parts (crash effects, glass, soft body, dents) take the time. A hitch probe for the stutter work; no pass or fail.
//   NH_HTML=<file> timeout 1200 node web/test/r25crash.mjs [--quality high]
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
    page.on('pageerror', (e) => console.error('[crash] page error', e.message));
    await page.addInitScript(SEED, seedFor(arg('quality', 'high'), { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.mode === 'drive', null, { timeout: 300000 });
    await page.waitForTimeout(4000);
    const r = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, out = [];
        const T = {};
        const wrap = (obj, name, label) => { if (!obj || typeof obj[name] !== 'function') return; const f = obj[name].bind(obj); obj[name] = (...a) => { const t = performance.now(); try { return f(...a); } finally { T[label] = (T[label] || 0) + performance.now() - t; } }; };
        wrap(g.crashFx, 'onCrash', 'crash effects');
        wrap(g.glass, 'onCrash', 'glass');
        wrap(g.carDamage, 'hit', 'damage');
        if (g.soft) { wrap(g.soft, 'onCrash', 'soft body'); wrap(g.soft, 'impact', 'soft impact'); }
        for (let k = 0; k < 3; k++) {
            for (const key of Object.keys(T)) T[key] = 0;
            const p = v.group.position, t = performance.now();
            g.onCrash(v, 10 + k, p.x + 1.5, p.y + 0.6, p.z + 1);
            out.push({ ms: +(performance.now() - t).toFixed(1), parts: Object.entries(T).map(([a, b]) => `${a} ${b.toFixed(1)}`).join(', ') });
        }
        return { out, keys: Object.keys(g).filter((k) => /crash|glass|dent|damage|soft/i.test(k)) };
    });
    console.log(`[crash] game objects: ${r.keys.join(', ')}`);
    r.out.forEach((x, i) => console.log(`[crash] crash ${i + 1}: ${x.ms} ms (${x.parts})`));
} catch (e) { console.error('[crash] failed', e.message); }
await browser.close();
