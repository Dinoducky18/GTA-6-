// Round 19 (render): one in-game check of the new passes. Boots, plays, sets a view and an hour, prints which passes ran,
// what the frame's look numbers are, and takes a picture.
//   NH_HTML=<file> node web/test/r19probe.mjs [--quality ultra] [--hour 17] [--view x,y,z,yaw,pitch] [--shot out.png] [--set k=v,k=v] [--weather rain]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'ultra');
const extra = Object.fromEntries((arg('set', '') || '').split(',').filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k, isNaN(Number(v)) ? v : Number(v)]; }));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: Number(arg('w', 640)), height: Number(arg('h', 360)) } });
    page.on('pageerror', (e) => { console.error('[r19probe] page error', e.message); code = 1; });
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) { console.error('[r19probe] console', t.slice(0, 1500)); code = 1; } });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 1, ...extra }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    const p0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    await page.evaluate(([v, h, wx]) => {
        const g = window.__NH, p = g.player.pos;
        const a = v ? v.split(',').map(Number) : [p.x, p.y + 6, p.z, 0.6, -0.12];
        g.debugCam = { x: a[0], y: a[1], z: a[2], yaw: a[3], pitch: a[4] };
        g.timeScale = 0.0001; g.hour = h;
        if (wx) { g.world.weather.setting = wx; g.world.weather.set(wx, true); g.world.weather.wet = wx === 'rain' ? 1 : 0; }
    }, [arg('view', ''), Number(arg('hour', 17)), arg('weather', '')]);
    await page.waitForTimeout(Number(arg('wait', 12000)));
    const r = await page.evaluate(() => {
        const g = window.__NH, P = g.post, pl = P.pipeline, f = P.frame;
        return { ran: pl.report().passes.filter((p) => p.ran).map((p) => `${p.name}:${p.cpuMs}`).join(' '), fx: { shafts: P.fx.shafts, ssr: P.fx.ssr, probes: P.fx.probes, xLights: P.fx.xLights, aniso: P.fx.aniso, softShadow: P.fx.softShadow, sunContact: P.fx.sunContact, taaHQ: P.fx.taaHQ, supersample: P.fx.supersample },
            shaftK: f.shaft.k, shaftReady: pl.shafts.ready, onVol: pl.on.volumetric, contact: f.contact, heat: f.heat.k, lights: P.xl ? P.xl.n : -1, probeCycles: P.probe ? P.probe.cycles : -1, lut: pl.lut.look, aniso: P.aniso.level, anisoN: P.aniso.count, canvas: `${g.renderer.domElement.width}x${g.renderer.domElement.height}`, programs: g.renderer.info.programs.length };
    });
    console.log('[r19probe]', JSON.stringify(r));
    if (r.programs !== p0) console.log(`[r19probe] programs grew in play: ${p0} -> ${r.programs}`);
    if (arg('shot')) await page.screenshot({ path: arg('shot') });
} catch (e) { console.error('[r19probe] failed', e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
