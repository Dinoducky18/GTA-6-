// Development helper: pictures from the studio by a list of steps in a JSON file.
//   node web/test/peopledev.mjs steps.json [html]
// steps.json: [{ "name": "x", "eval": "js run in the page (s is the studio)", "frames": 2, "clip": [x, y, w, h] }, ...]
// A step without a name only runs its code. Pictures go to web/test/shots/dev_<name>.png.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const html = path.resolve(process.argv[3] || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
    const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
    page.on('console', (m) => { if (m.type() === 'error' || process.env.LOG) { console.log(`[console ${m.type()}] ${m.text().slice(0, 1500)}`); if (m.type() === 'error') bad++; } });
    page.on('pageerror', (e) => { bad++; console.log(`[page error] ${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 180000 });
    for (const st of steps) {
        if (st.eval) { const r = await page.evaluate(new Function('const s = window.__NH_STUDIO;\n' + st.eval)); if (r !== undefined) console.log(`[${st.name || 'eval'}]`, typeof r === 'string' ? r : JSON.stringify(r)); }
        if (!st.name) continue;
        const n = st.frames || 2;
        await page.evaluate((k) => { window.__NH_STUDIO.need = k + 1; }, n);
        const f0 = await page.evaluate(() => window.__NH_STUDIO.frames);
        await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 240000 });
        await page.screenshot({ path: path.join(shots, `dev_${st.name}.png`), clip: st.clip ? { x: st.clip[0], y: st.clip[1], width: st.clip[2], height: st.clip[3] } : undefined, timeout: 240000 });
        console.log(`dev_${st.name}.png`);
    }
} catch (e) { console.log('failed:', e.message); bad++; } finally { await browser.close(); }
process.exit(bad ? 1 : 0);
