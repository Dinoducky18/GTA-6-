// Round 26: pictures of the HD edition with the old and the new HD texture pack, at the same places and moments: street
// level and wide, by day, at night and in rain. The page is served over http with its files and a pack unpacked as
// assets/hdpack/ (desktop/hdpack.js installPack); at each view the HD streamer is let bring in everything it wants there
// (window.__NH_HD_settle) before the picture. Then, with python3 and Pillow, one picture per view with the two side by
// side (old left, new right).
//
//   timeout 5400 node web/test/r26pack_shots.mjs --old web/dist/old.sbshdpack --new web/dist/SBS-HD-Texture-Pack.sbshdpack [--quality ultra]
//
// Writes web/test/shots/r26hdpack/<old|new>_<view>.jpg and compare_<view>.jpg. One browser at a time.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const core = require('../../desktop/hdpack.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-HD.html'));
const assets = path.resolve(process.env.NH_ASSETS || path.join(here, '..', 'dist', 'hd', 'assets'));
const quality = arg('quality', 'ultra'), settleMs = +arg('settle', 120000);
const SHOTS = path.join(here, 'shots', 'r26hdpack');
fs.mkdirSync(SHOTS, { recursive: true });
const packs = [['old', arg('old', '')], ['new', arg('new', path.join(here, '..', 'dist', 'SBS-HD-Texture-Pack.sbshdpack'))]].filter(([, f]) => f);
// views: [name, district kind or 'start', camera: street | wide, hour, weather]
const VIEWS = [
    ['street_day', 'start', 'street', 13, 'clear'], ['wide_day', 'start', 'wide', 13, 'clear'],
    ['street_night', 'start', 'street', 22.5, 'clear'], ['wide_night', 'start', 'wide', 22.5, 'clear'],
    ['street_rain', 'start', 'street', 15, 'rain'], ['wide_rain', 'start', 'wide', 15, 'rain'],
    ['homes_street_day', 'suburb', 'street', 16, 'clear'], ['town_street_day', 'town', 'street', 11, 'clear'],
];

let packDir = null;
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (u === '/' || u === '/index.html') file = html;
    else if (u.startsWith('/assets/hdpack/') && packDir) { file = path.normalize(path.join(packDir, u.slice(15))); if (!file.startsWith(packDir + path.sep)) file = null; }
    else if (u.startsWith('/assets/')) { file = path.normalize(path.join(assets, u.slice(8))); if (!file.startsWith(assets + path.sep)) file = null; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-length': fs.statSync(file).size, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-r26shots-'));
const notes = {};
let code = 0;
for (const [name, file] of packs) {
    packDir = path.join(T, name);
    const r = await core.installPack(path.resolve(file), packDir);
    if (!r.ok) { console.error(`[r26shots] ${name}: refused: ${r.error}`); code = 1; continue; }
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // (the settings and the device's measured tier seeded before the game runs, as the drive tests do: web/test/lib/frames.mjs)
    await page.addInitScript(() => { window.__NH_AI_TEST = { max: 0, cache: 'memory' }; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 1 }));
    await page.goto(url, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 1800000, polling: 500 });
    // (the automatic settings pick a low level on a computer without a graphics card: the asked level is set, then the page reloaded, as web/test/hdpack.mjs does)
    if (await page.evaluate((q) => window.__NH.settings.quality !== q, quality)) {
        await page.evaluate((q) => { const st = window.__NH.settings; st.quality = q; st.manual = { ...(st.manual || {}), quality: true }; st.autoRes = false; localStorage.setItem('sbs.settings.v1', JSON.stringify(st)); }, quality);
        await page.reload({ timeout: 900000 });
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 1800000, polling: 500 });
    }
    console.log(`[r26shots] ${name}: quality ${await page.evaluate(() => window.__NH.settings.quality)}`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; g.startGame(false); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1200000, polling: 500 });
    const start = await page.evaluate(() => { const P = window.__NH.playerPos(); return { x: P.x, z: P.z }; });
    for (const [view, where, cam, hour, weather] of VIEWS) {
        const at = await page.evaluate(([where, cam, hour, weather, start]) => {
            const g = window.__NH, plan = g.world.plan;
            let x = start.x, z = start.z;
            if (where !== 'start') { const v = (plan.viewSpots || {})[where]; if (v) { x = v.x; z = v.z; } }
            const nr = plan.nearestRoad(x, z, 900);
            let cx = x, cz = z, yaw = 0, h = 1.8, pitch = -0.05;
            if (nr && nr.edge) { const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b]; cx = A.x + (B.x - A.x) * 0.25; cz = A.z + (B.z - A.z) * 0.25; yaw = Math.atan2(B.x - A.x, B.z - A.z); const len = Math.hypot(B.x - A.x, B.z - A.z); cx += -(B.z - A.z) / len * 3.2; cz += (B.x - A.x) / len * 3.2; }
            if (cam === 'wide') { h = 70; pitch = -0.42; cx -= Math.sin(yaw) * 90; cz -= Math.cos(yaw) * 90; }
            g.player.place(cx, g.world.groundAt(cx, cz, 1e9), cz, 0);
            g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch };
            g.hour = hour; g.settings.dayMinutes = 100000;
            g.world.weather.setting = weather; g.world.weather.set(weather, true);
            return { x: Math.round(cx), z: Math.round(cz) };
        }, [where, cam, hour, weather, start]);
        await page.evaluate(async () => { const g = window.__NH, w = g.world; const frames = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); }); for (let k = 0; k < 500; k++) { await frames(2); if (!w.stream || w.stream.idle) break; } });
        const hd = await page.evaluate(([ms, x, z]) => (window.__NH_HD_settle ? window.__NH_HD_settle(ms, x, z) : null), [settleMs, at.x, at.z]);
        await page.evaluate(async () => { const g = window.__NH; const frames = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); }); await frames(20); });
        await page.screenshot({ path: path.join(SHOTS, `${name}_${view}.jpg`), type: 'jpeg', quality: 88 });
        notes[`${name}_${view}`] = hd ? { resident: hd.resident, need: hd.need.slice(0, 6), packEncodes: hd.packEncodes } : null;
        console.log(`[r26shots] ${name} ${view} at (${at.x}, ${at.z}): ${hd ? `${hd.resident} sets in the slots` : 'no HD streamer'}`);
    }
    if (errors.length) { console.log(`[r26shots] ${name}: page errors: ${errors.slice(0, 3).join(' | ')}`); code = 1; }
    await browser.close();
}
server.close();
fs.rmSync(T, { recursive: true, force: true });
fs.writeFileSync(path.join(SHOTS, 'notes.json'), JSON.stringify(notes, null, 1));
// side by side
if (packs.length === 2) {
    const py = `import sys\nfrom PIL import Image, ImageDraw\nd=sys.argv[1]\nfor v in sys.argv[2:]:\n    a=Image.open(f"{d}/old_{v}.jpg"); b=Image.open(f"{d}/new_{v}.jpg")\n    w,h=a.size; c=Image.new('RGB',(w*2+8,h),(5,26,83)); c.paste(a,(0,0)); c.paste(b,(w+8,0))\n    g=ImageDraw.Draw(c); g.rectangle([8,8,160,34],fill=(5,26,83)); g.text((14,14),'OLD PACK',fill=(255,200,55)); g.rectangle([w+16,8,w+168,34],fill=(5,26,83)); g.text((w+22,14),'NEW PACK',fill=(0,171,235))\n    c.save(f"{d}/compare_{v}.jpg",quality=86)\n`;
    const r = spawnSync('python3', ['-I', '-c', py, SHOTS, ...VIEWS.map((v) => v[0])], { encoding: 'utf8' });
    if (r.status !== 0) console.log(`[r26shots] side-by-side pictures failed: ${r.stderr}`);
}
console.log(code ? '[r26shots] FAILED' : '[r26shots] done');
process.exit(code);
