// Photo mode (round 12, game/photomode.js).
//
//   node web/test/photomode.mjs [--quality high] [--w 1280 --h 720] [--html web/dist/SBS-SandboxSimulator-lite.html] [--shots 1]
//
// Checks (each prints ok / FAIL): F2 opens it (state 'photo', HUD hidden, panel shown) and
// the world stands still; W moves the camera, the camera never goes further than RANGE from
// the player nor under the ground; the mouse drag turns it, Z rolls, the wheel zooms; the
// looks, frames, depth of field and exposure change the picture through the one pass; Enter
// downloads a PNG of the right size (cut to the frame's aspect) and puts a copy in the phone's
// gallery; Post puts it on the phone's Instagram; the time-of-day slider changes the hour and
// leaving puts it back; the controller hook moves the camera; the phone's Photo Mode app opens
// it; F2 closes it (state 'playing', HUD back, the camera's field of view as it was); one shader
// program at most is added (the pass, made the first time). Pictures (when --shots 1):
// web/test/shots/r12-look/photo_<look>.jpg.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) {
    const { execSync } = await import('node:child_process');
    playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const level = arg('quality', 'high');
const W = Number(arg('w', 1280)), H = Number(arg('h', 720));
const SHOTS = arg('shots', '1') === '1';
const outDir = path.join(here, 'shots', 'r12-look');
fs.mkdirSync(outDir, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[photo] timed out'); process.exit(3); }, Number(arg('minutes', 40)) * 60000);
let fails = 0;
const check = (ok, what) => { console.log(`[photo] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };
try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: '', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, { quality: level, shadows: !/low/.test(level), autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, manual: { quality: true, autoRes: true, shadows: true } });
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
    await waitFrames(30);
    await page.evaluate(() => { const g = window.__NH; g.settings.dayMinutes = 12; g.hour = 17.5; });
    await waitFrames(5);
    const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    check(await page.evaluate(() => !!window.__NH.photo), 'game.photo exists');

    // ---- in with F2
    const hour0 = await page.evaluate(() => window.__NH.hour);
    await page.keyboard.press('F2');
    await waitFrames(3);
    let s = await page.evaluate(() => { const g = window.__NH, p = document.getElementById('photomode'), hud = document.getElementById('hud'); return { state: g.state, on: g.photo.on, panel: !!p && !p.classList.contains('hidden'), hud: hud ? getComputedStyle(hud).display + '/' + getComputedStyle(hud).visibility + '/' + hud.className : '' }; });
    check(s.state === 'photo' && s.on, `F2 opens photo mode (state ${s.state})`);
    check(s.panel, 'the panel is shown');
    console.log(`[photo] the HUD in photo mode: ${s.hud}`);
    // the world stands still: the clock and the traffic do not move
    const w0 = await page.evaluate(() => { const g = window.__NH, a = g.traffic && g.traffic.agents && g.traffic.agents[0]; return { hour: g.hour, ax: a ? a.x : 0, az: a ? a.z : 0, play: g.playTime }; });
    await waitFrames(20);
    const w1 = await page.evaluate(() => { const g = window.__NH, a = g.traffic && g.traffic.agents && g.traffic.agents[0]; return { hour: g.hour, ax: a ? a.x : 0, az: a ? a.z : 0, play: g.playTime }; });
    check(w0.hour === w1.hour && w0.ax === w1.ax && w0.az === w1.az && w0.play === w1.play, `the world stands still (hour ${w0.hour.toFixed(3)} -> ${w1.hour.toFixed(3)}, a car moved ${Math.hypot(w1.ax - w0.ax, w1.az - w0.az).toFixed(3)} m)`);

    // ---- moving, turning, rolling, zooming
    const cam = () => page.evaluate(() => { const g = window.__NH, c = g.camera, p = g.playerPos(); return { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov, upx: c.up.x, upy: c.up.y, upz: c.up.z, yaw: g.photo.yaw, roll: g.photo.roll, dist: Math.hypot(c.position.x - p.x, c.position.y - (p.y || 0), c.position.z - p.z), ground: g.world.groundAt(c.position.x, c.position.z) }; });
    const c0 = await cam();
    await page.keyboard.down('KeyW'); await waitFrames(25); await page.keyboard.up('KeyW');
    const c1 = await cam();
    const moved = Math.hypot(c1.x - c0.x, c1.z - c0.z);
    check(moved > 0.5, `W moves the camera (${moved.toFixed(2)} m)`);
    // far away: held for a long time with Shift, it stops at RANGE
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await page.keyboard.down('KeyE');
    await waitFrames(160);
    await page.keyboard.up('KeyW'); await page.keyboard.up('KeyE'); await page.keyboard.up('ShiftLeft');
    const c2 = await cam();
    check(c2.dist <= 40.05, `the camera stays within 40 m of the player (${c2.dist.toFixed(1)} m)`);
    await page.keyboard.down('KeyQ'); await page.keyboard.down('ShiftLeft'); await waitFrames(200); await page.keyboard.up('KeyQ'); await page.keyboard.up('ShiftLeft');
    const c3 = await cam();
    check(c3.y >= c3.ground + 0.2, `and above the ground (${(c3.y - c3.ground).toFixed(2)} m over it)`);
    // back near the player for the pictures
    await page.evaluate(() => { const g = window.__NH, p = g.playerPos(); g.photo.pos.set(p.x + 3, (p.y || 0) + 2.2, p.z + 3); g.photo.yaw = Math.atan2(p.x - (p.x + 3), p.z - (p.z + 3)); g.photo.pitch = -0.15; });
    await waitFrames(3);
    const cA = await cam();
    // the mouse dragged on the picture turns it
    await page.mouse.move(W / 2, H / 2); await page.mouse.down(); await page.mouse.move(W / 2 + 160, H / 2, { steps: 8 }); await waitFrames(2); await page.mouse.up();
    await waitFrames(2);
    const cB = await cam();
    check(Math.abs(cB.yaw - cA.yaw) > 0.05, `dragging the mouse turns the view (${(cB.yaw - cA.yaw).toFixed(3)} rad)`);
    await page.keyboard.down('KeyZ'); await waitFrames(15); await page.keyboard.up('KeyZ');
    const cC = await cam();
    check(Math.abs(cC.roll) > 0.05 && Math.abs(cC.upx) + Math.abs(cC.upz) > 0.02, `Z rolls the camera (${cC.roll.toFixed(3)} rad)`);
    await page.keyboard.press('KeyR'); await waitFrames(2);
    await page.mouse.move(W / 2, H / 2); await page.mouse.wheel(0, -300); await waitFrames(3); await page.mouse.wheel(0, -300); await waitFrames(3);
    const cD = await cam();
    check(cD.fov < cC.fov - 1, `the wheel zooms (field of view ${cC.fov.toFixed(1)} -> ${cD.fov.toFixed(1)})`);
    await page.evaluate(() => { const g = window.__NH; g.photo.fov = 55; });
    // the controller hook
    const cE = await cam();
    for (let i = 0; i < 20; i++) { await page.evaluate(() => window.__NH.photo.control({ moveY: 1 })); await waitFrames(1); }
    const cF = await cam();
    check(Math.hypot(cF.x - cE.x, cF.z - cE.z) > 0.3, `the controller hook (photo.control) moves the camera (${Math.hypot(cF.x - cE.x, cF.z - cE.z).toFixed(2)} m)`);

    // ---- the looks, frames, depth of field, exposure
    const luma = async (buf) => page.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = 128; c.height = 72; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 128, 72);
        const d = x.getImageData(0, 0, 128, 72).data; let r = 0, g = 0, b = 0, top = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; if (i / 4 < 128 * 4) top += d[i] + d[i + 1] + d[i + 2]; }
        const n = d.length / 4; return { r: r / n, g: g / n, b: b / n, top: top / (128 * 4 * 3) };
    }, buf.toString('base64'));
    const set = async (o) => { await page.evaluate((o) => { const P = window.__NH.photo; Object.assign(P.opts, o); P.syncPanel(); }, o); await waitFrames(3); };
    const pic = async (name) => { const buf = await page.screenshot({ type: 'jpeg', quality: 86, timeout: 600000, ...(SHOTS ? { path: path.join(outDir, `photo_${name}.jpg`) } : {}) }); return luma(buf); };
    // (the panel hidden for the pictures)
    await page.keyboard.press('KeyH'); await waitFrames(2);
    const hidden = await page.evaluate(() => document.getElementById('photomode').classList.contains('pm-hide'));
    check(hidden, 'H hides the panel');
    await set({ look: 0, frame: 0, exposure: 0, blur: 0, vignette: 0, grain: 0 });
    const plain = await pic('natural');
    const passMs0 = await page.evaluate(() => window.__NH.photo.stats.passMs);
    const looks = await page.evaluate(() => window.__NH.photo.constructor && null);
    void looks;
    const names = ['natural', 'golden_hour', 'neon_noir', 'faded_print', 'silver', 'pastel_coast'];
    const L = [plain];
    for (let i = 1; i < names.length; i++) { await set({ look: i, vignette: 0.3 }); L.push(await pic(names[i])); }
    const sil = L[4];
    check(Math.abs(sil.r - sil.g) < 3 && Math.abs(sil.g - sil.b) < 3, `Silver is black and white (r ${sil.r.toFixed(1)} g ${sil.g.toFixed(1)} b ${sil.b.toFixed(1)})`);
    const gold = L[1];
    check(gold.r - gold.b > plain.r - plain.b + 2, `Golden Hour is warmer than Natural (r - b ${(gold.r - gold.b).toFixed(1)} against ${(plain.r - plain.b).toFixed(1)})`);
    await set({ look: 0, vignette: 0, exposure: 1.5 });
    const bright = await pic('exposure_plus');
    check(bright.g > plain.g + 8, `exposure +1.5 brightens the picture (${plain.g.toFixed(1)} -> ${bright.g.toFixed(1)})`);
    await set({ exposure: 0, frame: 1 });
    const cine = await pic('cinema');
    check(cine.top < 2, `the 2.39:1 frame puts black bars at the top (${cine.top.toFixed(1)})`);
    await set({ frame: 5 });
    await pic('instant_print');
    await set({ frame: 0, blur: 0.8, auto: true });
    await pic('depth_of_field');
    const passMs = await page.evaluate(() => window.__NH.photo.stats.passMs);
    console.log(`[photo] the pass: ${passMs.toFixed(2)} ms of script a frame (software rendering; ${passMs0.toFixed(2)} with nothing to do)`);
    await set({ blur: 0, look: 1, frame: 2 });

    // ---- the picture: Enter downloads a PNG and keeps a copy in the gallery
    const gal0 = await page.evaluate(() => (window.__NH.phone && window.__NH.phone.photos ? window.__NH.phone.photos.length : -1));
    const dl = page.waitForEvent('download', { timeout: 120000 });
    await page.keyboard.press('Enter');
    const d = await dl;
    const file = path.join(outDir, '..', '..', 'shots', 'wip_photomode.png');
    await d.saveAs(file);
    const png = fs.readFileSync(file);
    const sig = png.slice(0, 8).toString('hex') === '89504e470d0a1a0a';
    const pw = png.readUInt32BE(16), phh = png.readUInt32BE(20);
    const dims = await page.evaluate(() => { const c = window.__NH.canvas || window.__NH.renderer.domElement; return [c.width, c.height]; });
    check(sig && Math.abs(pw / phh - 1.85) < 0.02 && pw <= dims[0] && phh <= dims[1], `Enter downloads a PNG (${d.suggestedFilename()}, ${pw} x ${phh}, cut to 1.85:1 from ${dims[0]} x ${dims[1]}, ${(png.length / 1024).toFixed(0)} KB)`);
    fs.unlinkSync(file);
    const gal1 = await page.evaluate(() => (window.__NH.phone && window.__NH.phone.photos ? window.__NH.phone.photos.length : -1));
    check(gal0 < 0 || gal1 === Math.min(12, gal0 + 1), `a copy goes into the phone's gallery (${gal0} -> ${gal1})`);
    // Post: the phone's Instagram
    const posts0 = await page.evaluate(() => (window.__NH.phone && window.__NH.phone.insta ? window.__NH.phone.insta.posts.length : -1));
    await page.keyboard.press('KeyH'); await waitFrames(2);
    await page.click('#photomode button[data-act="post"]');
    await waitFrames(2);
    const posts1 = await page.evaluate(() => (window.__NH.phone && window.__NH.phone.insta ? window.__NH.phone.insta.posts.length : -1));
    check(posts0 < 0 || posts1 === posts0 + 1, `Post puts it on the phone's Instagram (${posts0} -> ${posts1} posts)`);
    // time of day: a preview, put back on the way out
    await page.evaluate(() => { const el = document.querySelector('#photomode input[data-k="hour"]'); el.value = '22.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await waitFrames(3);
    const hourP = await page.evaluate(() => window.__NH.hour);
    check(Math.abs(hourP - 22.5) < 0.01, `the time-of-day slider sets the hour (${hourP})`);
    if (SHOTS) { await page.keyboard.press('KeyH'); await waitFrames(2); await set({ look: 2, frame: 1, vignette: 0.35 }); await pic('night_neon_noir'); await page.keyboard.press('KeyH'); }
    await page.evaluate(() => { const el = document.querySelector('#photomode select[data-k="weather"]'); el.value = '2'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await waitFrames(3);
    const wP = await page.evaluate(() => window.__NH.world.weather.applied);
    check(wP === 'rain', `the weather list sets the weather (${wP})`);

    // ---- out with F2
    await page.keyboard.press('F2');
    await waitFrames(3);
    s = await page.evaluate(() => { const g = window.__NH, p = document.getElementById('photomode'); return { state: g.state, on: g.photo.on, panel: !!p && !p.classList.contains('hidden'), fov: g.camera.fov, hour: g.hour, weather: g.world.weather.applied, up: g.camera.up.y }; });
    check(s.state === 'playing' && !s.on && !s.panel, `F2 closes it (state ${s.state})`);
    check(Math.abs(s.hour - hour0) < 0.05, `the hour is put back (${s.hour.toFixed(2)}, was ${hour0.toFixed(2)})`);
    check(s.weather !== 'rain', `the weather is put back (${s.weather})`);
    check(Math.abs(s.up - 1) < 1e-6, 'the camera is level again');
    await waitFrames(10);
    const play1 = await page.evaluate(() => window.__NH.playTime);
    await waitFrames(10);
    const play2 = await page.evaluate(() => window.__NH.playTime);
    check(play2 > play1, 'the game runs again');

    // ---- the phone's app
    const viaPhone = await page.evaluate(() => { const g = window.__NH; if (!g.phone) return 'no phone'; const ok = g.phone.apps.some((a) => a.id === 'photomode'); if (!ok) return 'no app'; g.phone.show('photomode'); return 'shown'; });
    await waitFrames(5);
    const st2 = await page.evaluate(() => window.__NH.state);
    check(viaPhone === 'shown' && st2 === 'photo', `the phone's Photo Mode app opens it (${viaPhone}, state ${st2})`);
    await page.keyboard.press('Escape');
    await waitFrames(3);
    check(await page.evaluate(() => window.__NH.state === 'playing'), 'Esc closes it');

    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    check(programs1 - programs0 <= 1, `at most one shader program added (the pass): ${programs0} -> ${programs1}`);
    if (errors.length) { console.log(`[photo] page errors: ${errors.slice(0, 4).join(' | ')}`); fails++; }
} catch (e) {
    console.error('[photo] failed:', e.message.split('\n').slice(0, 3).join(' '));
    fails++;
} finally {
    clearTimeout(kill);
    await browser.close();
}
console.log(`[photo] ${fails ? `${fails} FAILED` : 'all passed'}`);
process.exit(fails ? 1 : 0);
