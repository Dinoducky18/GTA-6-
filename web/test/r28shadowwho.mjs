// Round 28 (perf): what is drawn in each pass, by object (name, kind, triangles), on one frame while driving.
//   NH_HTML=<file> timeout 600 node web/test/r28shadowwho.mjs [--quality q] [--top 30]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const quality = arg('quality', ''), top = +arg('top', 30);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => { console.error('[who] page error', e.message); code = 1; });
    await page.addInitScript(SEED, quality ? { quality, manual: { quality: true } } : {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) { g.settings.mini26Start = 1; g.miniGuard.hold(); setInterval(() => { const F = g.tuner && g.tuner.floor; if (F && F.mode !== 'off') g.miniGuard.hold(); }, 250); } g.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(DRIVE);
    await page.evaluate(() => { const D = window.__D; D.car(); let pts = null; try { pts = D.routeFar(6000); } catch (e) { pts = null; } if (pts && pts.length > 2) D.follow(pts, 1); });
    await page.waitForTimeout(12000);
    const r = await page.evaluate(async () => {
        const g = window.__NH, R = g.renderer, pl = g.post.pipeline;
        const rows = {}; let pass = 'other';
        const orig = R.renderBufferDirect.bind(R);
        R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
            const idx = geometry.index, cnt = group ? group.count : idx ? idx.count : geometry.attributes.position ? geometry.attributes.position.count : 0;
            const inst = object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1;
            let nm = object.name || ''; let p = object.parent; let d = 0; while (!nm && p && d < 8) { nm = p.name ? p.name + '>' : ''; p = p.parent; d++; }
            if (!nm) { const u = object.userData || {}; nm = '[' + Object.keys(u).slice(0, 4).join(',') + ']' + (object.parent ? '<' + (object.parent.type) + (object.parent.parent ? '<' + (object.parent.parent.name || object.parent.parent.type) : '') : '') + ' r' + (geometry.boundingSphere ? geometry.boundingSphere.radius.toFixed(0) : '?') + ' n' + inst + ' attrs:' + Object.keys(geometry.attributes).length; }
            const key = `${pass} | ${nm || '?'} | g:${geometry.name || ''} m:${material.name || ''} ${material.type}${object.isInstancedMesh ? ' inst' : ''}`;
            const s = rows[key] || (rows[key] = [0, 0]); s[0]++; s[1] += Math.round(cnt / 3) * (inst || 0);
            return orig(camera, scene, geometry, material, object, group);
        };
        const sm = R.shadowMap, sr = sm.render.bind(sm);
        sm.render = (...a) => { const was = pass; pass = 'shadow'; sr(...a); pass = was; };
        const P = pl.pass; const b = pl._begin.bind(pl); pl._begin = (name) => { if (pass !== 'shadow') pass = name; return b(name); };
        await new Promise((res) => setTimeout(res, 120));
        for (const k in rows) delete rows[k];
        await new Promise((res) => requestAnimationFrame(() => res()));
        await new Promise((res) => requestAnimationFrame(() => res()));
        R.renderBufferDirect = orig;
        return rows;
    });
    const list = Object.entries(r).sort((a, b) => b[1][1] - a[1][1]);
    const sum = {}; for (const [k, v] of list) { const p = k.split(' | ')[0]; const s = sum[p] || (sum[p] = [0, 0]); s[0] += v[0]; s[1] += v[1]; }
    console.log('by pass (calls, triangles) over one frame:', JSON.stringify(sum));
    for (const [k, v] of list.slice(0, top)) console.log(`${String(v[0]).padStart(4)} calls ${String(v[1]).padStart(8)} tris  ${k}`);
} catch (e) { console.error('[who] failed', e && e.stack || e); code = 1; }
await browser.close();
process.exit(code);
