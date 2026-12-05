// What the close-up detail of people costs to draw (round 22), measured on the studio's bare stage.
//
//   node web/test/people_close.mjs [html] [base html]
//
// Three pictures, each drawn 40 times, the middle time kept (milliseconds a frame; software drawing here, so the
// figures are for comparing two builds, not for a real graphics card):
//   close    one person filling the picture from 0.9 m (the detail of faces, cloth, shoes and hands is worked out)
//   near     five people 3 to 5 m away
//   fifteen  twenty people 15 to 40 m away (none of the close-up detail is worked out: this must not get slower)
//   sixty    sixty people along a street, 15 to 90 m away
// With a base html (the build of the round before) the same is measured there and the difference printed; the test
// fails if `fifteen` or `sixty` is more than 8 % slower than the base (the two runs differ by a few per cent anyway).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.argv[2] || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const base = process.argv[3] ? path.resolve(process.argv[3]) : null;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const measure = async (file) => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => { bad++; console.log(`[page error] ${e.message}`); });
    await page.goto(pathToFileURL(file).href + '#studio-manual', { timeout: 180000 });
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    const res = await page.evaluate(async () => {
        const s = window.__NH_STUDIO; s.paused = true; s.quality = 'high';
        const gl = s.renderer.getContext(), px = new Uint8Array(4);
        const rnd = (i) => { const x = Math.sin(i * 127.1 + 1.3) * 43758.5453; return x - Math.floor(x); };
        const ids = s.roster().filter((e) => !['mara', 'dez', 'lena', 'tomas'].includes(e.id)).map((e) => e.id);
        const put = (list) => { s.clear(); list.forEach(([x, z, yaw], i) => s.person(x, z, yaw, 'stand', {}, null, { id: ids[(i * 7 + 3) % ids.length], fseed: rnd(i + 3) })); for (let k = 0; k < 6; k++) s.step(1 / 30); };
        const time = () => {
            const t = [];
            for (let k = 0; k < 40; k++) { s.step(1 / 60); const t0 = performance.now(); s.renderer.render(s.scene, s.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); }
            t.sort((a, b) => a - b);
            return +t[20].toFixed(2);
        };
        const out = {};
        put([[0, 0, 0]]); s.view(0.15, 1.35, 0.9, 0, 1.3, 0, 60); out.close = time();
        put([[-1.6, -3, 0.3], [-0.8, -3.6, 0], [0, -4.2, -0.2], [0.8, -3.4, 0.4], [1.6, -5, 0]]); s.view(0, 1.6, 0, 0, 1.2, -4, 50); out.near = time();
        put(Array.from({ length: 20 }, (_, i) => [(rnd(i) - 0.5) * 16, -15 - rnd(i + 50) * 25, rnd(i + 9) * 6.28])); s.view(0, 1.7, 0, 0, 1.2, -25, 50); out.fifteen = time();
        put(Array.from({ length: 60 }, (_, i) => [(i % 2 ? 4 : -4) + (rnd(i) - 0.5) * 1.5, -15 - rnd(i + 20) * 75, i % 3 ? 0 : Math.PI])); s.view(0, 1.7, 0, 0, 1.3, -45, 55); out.sixty = time();
        const H = s.pool.humans;
        out.levels = H ? [H.stats.l0, H.stats.l1, H.stats.l2] : null;
        return out;
    });
    await page.close();
    return res;
};
try {
    const a = await measure(html), b = base ? await measure(base) : null, a2 = base ? await measure(html) : null;
    for (const k of ['close', 'near', 'fifteen', 'sixty']) {
        const now = a2 ? Math.min(a[k], a2[k]) : a[k];
        console.log(`${k.padEnd(8)} ${String(now).padStart(7)} ms a frame${b ? `   base ${String(b[k]).padStart(7)} ms   ${(100 * (now / b[k] - 1) >= 0 ? '+' : '') + (100 * (now / b[k] - 1)).toFixed(1)} %` : ''}`);
        if (b && (k === 'fifteen' || k === 'sixty') && now > b[k] * 1.08) { bad++; console.log(`  FAILED: ${k} is more than 8 % slower than the base`); }
    }
    if (!a.levels) console.log('(this build has no people pack: the figures are of the block figures)');
} catch (e) { console.log('failed:', e.message); bad++; } finally { await browser.close(); }
process.exit(bad ? 1 : 0);
