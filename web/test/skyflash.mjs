// Is the sky flashing? Records, frame by frame, every colour and number that sets how the
// sky and the picture look (the sky's uniforms, the fog, the sun and ambient light, the
// reflection probe's strength, the exposure the game asks for and the one the graphics
// card adapted to, the background) and the picture itself (the mean brightness of the
// top third of the screen, the sky, and of the whole), over a stretch of play at several
// hours and weathers, and fails when any of them jumps from one frame to the next.
//
//   node web/test/skyflash.mjs                      Very low, Low and High, a minute of play per scene (nothing drawn: every number)
//   node web/test/skyflash.mjs low --secs=120       one level, longer
//   node web/test/skyflash.mjs --scenes=dusk,storm  some scenes: dawn, day, dusk, night, change, storm, settings
//   node web/test/skyflash.mjs low --draw           every frame drawn and read back: the GPU's exposure, the picture's
//                                                   brightness and flicker (8 s a scene: software rendering is slow)
//   node web/test/skyflash.mjs --json=out.json      every frame's numbers written out
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html tests the lite build
//
// The game's own loop is stopped and frames are stepped by hand at a fixed 1/24 s (the
// owner's laptop runs 17-30 a second), so the run is the same every time. A jump is a
// change in one frame larger than JUMP of the quantity's range over a day (or a picture
// brightness change of more than PIC of 255 in one frame), that the frames before and after
// do not continue (a step or a spike, not a fast but smooth fade). Lightning may flash
// (that is what it is), but only as a strike: no strike within 2 s of the last.
// Exit code 0 when no jump is found.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { analyse } from './lib/skyjumps.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const args = process.argv.slice(2);
const arg = (name, d = '') => { const a = args.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : d; };
const levels = args.filter((a) => ['verylow', 'low', 'medium', 'high', 'ultra'].includes(a));
const LEVELS = levels.length ? levels : ['verylow', 'low', 'high'];
const SECS = +arg('secs', args.includes('--draw') ? '8' : '60');
const FPS = 24;
const ALL = ['dawn', 'day', 'dusk', 'night', 'change', 'storm', 'settings'];
const SCENES = arg('scenes') ? arg('scenes').split(',') : ALL;
const JSON_OUT = arg('json');
// --draw: every frame is drawn and the picture read back (slow in software rendering: keep
// --secs short); without it the frames run the game's whole update without drawing, which
// measures every number the picture is made from, fast
const DRAW = args.includes('--draw');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs first`); process.exit(2); }
const log = (...a) => console.log('[skyflash]', ...a);
const problems = [];
const deadline = setTimeout(() => { console.error('[skyflash] timed out'); process.exit(3); }, 80 * 60 * 1000);

// scene: start hour, weather setting, what else happens
const SCENE = {
    dawn: { hour: 5.6, weather: 'clear' },
    day: { hour: 12, weather: 'partly' },
    dusk: { hour: 18.6, weather: 'auto' },
    night: { hour: 23, weather: 'clear' },
    // the weather changing by itself (dynamic), fast: clear to rain and back
    change: { hour: 15, weather: 'auto', script: 'change' },
    storm: { hour: 14, weather: 'storm' },
    // what the player and the game do: the resolution moves, a setting changes, the quality steps down
    settings: { hour: 19.2, weather: 'auto', script: 'settings' },
};

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const all = {};

// A page of the game at one level, playing, its own loop stopped (frames are stepped by hand).
async function openLevel(level) {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    await page.addInitScript(([quality]) => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: 0.6, shadows: quality === 'high', drawDistance: quality === 'verylow' ? 450 : quality === 'low' ? 700 : 1100, autoRes: false, weather: 'auto', disasters: 'off', traffic: 0.4, people: 0.4, effects: 'full', tuned: 1, softBody: false,
                manual: { quality: true, resScale: true, shadows: true, drawDistance: true, autoRes: true, traffic: true, people: true, effects: true } }));
        } catch (e) { /* the defaults */ }
    }, [level]);
    page.on('pageerror', (e) => problems.push(`${level}: page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Target crashed/.test(m.text())) problems.push(`${level}: console error: ${m.text()}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.evaluate(([FPS, DRAW]) => {
        const g = window.__NH;
        g.stopped = true;
        g.clock.getDelta = () => 1 / FPS;
        g.noDraw = !DRAW;
        if (g.disasters) g.disasters.freq = 'off';
        const gl = g.renderer.getContext();
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), one = new Uint16Array(4);
        const top0 = Math.floor(H * 0.67), prev = new Float32Array(Math.ceil(W / 2) * Math.ceil((H - top0) / 2));
        let havePrev = false;
        const half = (h) => { const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * 6.1035e-5 * (f / 1024) : e === 31 ? NaN : s * Math.pow(2, e - 15) * (1 + f / 1024); };
        const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
        const ld = { x: 0, y: 1, z: 0 };
        window.__sky = {
            rows: [], still: DRAW,
            reset() { this.rows.length = 0; havePrev = false; const L = g.world.sky.lightDir || g.world.sky.sunDir; ld.x = L.x; ld.y = L.y; ld.z = L.z; },
            sample() {
                const w = g.world, sky = w.sky, u = sky.uniforms, post = g.post, P = post.pipeline, grade = P && P.grade;
                let gpuExp = 1;
                if (DRAW && grade && grade.meter && grade.exposureOn && P.on.exposure) {
                    const t = grade.adapt[grade.flip];
                    try { g.renderer.readRenderTargetPixels(t.rt, 0, 0, 1, 1, one); gpuExp = half(one[0]); } catch (e) { gpuExp = -1; }
                }
                if (DRAW) {
                    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
                }
                // the top third (rows from the bottom in the buffer): its mean, and how much each
                // pixel changed since the last frame (a flicker of stars or clouds shows there)
                let top = 0, nt = 0, all = 0, na = 0, flick = 0, j = 0;
                for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
                    const i = (y * W + x) * 4, l = px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722;
                    all += l; na++;
                    if (y >= top0) { top += l; nt++; if (havePrev) flick += Math.abs(l - prev[j]); prev[j++] = l; }
                }
                havePrev = true;
                const bg = g.scene.background && g.scene.background.isColor ? lum(g.scene.background) : -1;
                const L = sky.lightDir || sky.sunDir, dirStep = Math.acos(Math.max(-1, Math.min(1, L.x * ld.x + L.y * ld.y + L.z * ld.z))) * 57.3;
                ld.x = L.x; ld.y = L.y; ld.z = L.z;
                this.rows.push({
                    t: w.time, hour: g.hour, flash: u.uFlash.value, kind: w.weather.mode,
                    zen: lum(u.uZenith.value), hor: lum(u.uHorizon.value), sunC: lum(u.uSunColor.value), cLit: lum(u.uCloudLit.value), cDark: lum(u.uCloudDark.value),
                    oc: u.uOvercast.value, cloud: u.uCloud.value, night: u.uNight.value,
                    fogR: sky.fog.color.r, fogG: sky.fog.color.g, fogB: sky.fog.color.b, fogD: sky.fog.density * 1000,
                    sunI: sky.sun.intensity, sunR: sky.sun.color.r, sunG: sky.sun.color.g, sunB: sky.sun.color.b, dirStep: this.rows.length ? dirStep * Math.min(1, sky.sun.intensity * 4) : 0,
                    hemiI: sky.hemi.intensity, hemiL: lum(sky.hemi.color), hemiG: lum(sky.hemi.groundColor),
                    env: g.scene.environmentIntensity ?? 1, exp: post.frame.exposure, gpuExp, bg,
                    top: DRAW && nt ? top / nt : -1, pic: DRAW && na ? all / na : -1, flick: DRAW && this.rows.length ? flick / Math.max(1, nt) : -1,
                    prog: g.renderer.info.programs.length, scale: P ? P.scale : 1, calls: g.renderer.info.render.calls,
                });
            },
        };
    }, [FPS, DRAW]);
    return page;
}

async function runScene(page, level, name) {
    const sc = SCENE[name];
    await page.evaluate(([sc]) => {
        const g = window.__NH, w = g.world.weather;
        g.hour = sc.hour; g.world.sky.setHour(sc.hour);
        w.season = 'summer'; g.settings.weather = sc.weather; w.setting = sc.weather;
        w.set(sc.weather === 'auto' ? 'clear' : sc.weather, true);
        if (sc.weather === 'auto') w.set('auto', false);
        const p = g.playerPos();
        g.debugCam = { x: p.x - 6, y: p.y + 2.4, z: p.z - 6, yaw: 0.6, pitch: 0.12 };
        window.__sky.reset();
    }, [sc]);
    // a few frames to settle (the set above is instant by design: not measured)
    await page.evaluate(async () => { const g = window.__NH; for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 0)); g.frame(); } });
    const frames = Math.round(SECS * FPS), chunk = DRAW ? 4 : 48, t0 = Date.now();
    const p0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    for (let f = 0; f < frames; f += chunk) {
        await page.evaluate(async ([f, chunk, frames, script, FPS]) => {
            const g = window.__NH, w = g.world.weather;
            for (let i = f; i < Math.min(frames, f + chunk); i++) {
                // (one frame a task: the workers' replies and the page's own events are let in
                // between frames, as in the game's loop; many frames in one task piled them up)
                await new Promise((r) => setTimeout(r, 0));
                // the camera looks round slowly, as a player does (held still when the picture is
                // read: a turning view changes every pixel and would hide a flicker)
                if (!window.__sky.still) { g.debugCam.yaw += 0.25 / FPS; g.debugCam.pitch = 0.12 + 0.1 * Math.sin(i / FPS * 0.4); }
                if (script === 'change') {
                    // the weather changing by itself, quickly: a shower comes over and goes
                    if (i === Math.round(frames * 0.15)) w.sim.hold('rain', false, 1);
                    if (i === Math.round(frames * 0.6)) w.sim.hold(null, false);
                } else if (script === 'settings') {
                    // the resolution moves (automatic resolution), a setting changes, the tuner steps a level down
                    if (i === Math.round(frames * 0.2)) { g.resScale = Math.max(0.3, g.resScale - 0.1); g.pendingResize = true; }
                    if (i === Math.round(frames * 0.35)) { g.resScale = g.resScale + 0.05; g.pendingResize = true; }
                    if (i === Math.round(frames * 0.5) && g.applySettings) { g.settings.bloom = g.settings.bloom === 'off' ? 'auto' : 'off'; g.applySettings('bloom'); }
                    if (i === Math.round(frames * 0.7) && g.applySettings) {
                        const down = { ultra: 'high', high: 'medium', medium: 'low', low: 'verylow' }[g.settings.quality];
                        if (down) { g.settings.quality = down; g.applySettings('quality'); }
                    }
                }
                g.frame();
                window.__sky.sample();
            }
        }, [f, chunk, frames, sc.script || '', FPS]);
    }
    const rows = await page.evaluate(() => window.__sky.rows);
    const p1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    all[level][name] = rows;
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(all));
    // (falling rain, snow or hail changes the sky's pixels every frame by itself: the flicker is judged without it)
    for (const r of rows) if (r.flick >= 0 && /rain|drizzle|storm|hail|snow|sleet|hurricane|blizzard/.test(r.kind)) r.flick = 0;
    const found = analyse(rows);
    const strikes = found.strikes;
    log(`${level} ${name}: ${rows.length} frames (${((Date.now() - t0) / rows.length).toFixed(0)} ms each here), ${rows[0].hour.toFixed(2)} h to ${rows[rows.length - 1].hour.toFixed(2)} h, weather ${[...new Set(rows.map((r) => r.kind))].join(' > ')}, lightning ${strikes}, programs ${p0} -> ${p1}; largest one-frame change: ${found.worst.map((x) => `${x.k} ${x.d.toFixed(3)}`).join(', ')}`);
    for (const j of found.jumps.slice(0, 12)) log(`   JUMP ${level} ${name} frame ${j.i} (${j.hour.toFixed(2)} h): ${j.k} ${j.a.toFixed(4)} -> ${j.b.toFixed(4)} (${j.why})`);
    if (found.jumps.length > 12) log(`   ... ${found.jumps.length - 12} more`);
    for (const j of found.jumps) problems.push(`${level} ${name}: frame ${j.i}: ${j.k} ${j.a.toFixed(4)} -> ${j.b.toFixed(4)} (${j.why})`);
    // (a change of quality in play may switch passes; it must not compile)
    if (p1 !== p0) problems.push(`${level} ${name}: ${p1 - p0} shader program(s) compiled during play`);
}

try {
    for (const level of LEVELS) {
        all[level] = {};
        const todo = SCENES.filter((n) => SCENE[n]);
        let page = null, tries = 0;
        while (todo.length) {
            try {
                if (!page) page = await openLevel(level);
                await runScene(page, level, todo[0]);
                todo.shift();
                // (the settings scene changes the level: a fresh page for what follows)
                if (todo.length && SCENE[todo[0]] && page && (await page.evaluate(() => window.__NH.settings.quality)) !== level) { await page.close(); page = null; }
            } catch (e) {
                // the browser's page died (on a machine short of memory the kernel may kill it): once more on a new page
                log(`${level} ${todo[0]}: ${e.message.split('\n')[0]}${tries < 2 ? ': trying again on a new page' : ''}`);
                try { if (page) await page.close(); } catch (e2) { /* gone */ }
                page = null;
                if (++tries > 2) { problems.push(`${level} ${todo[0]}: could not run (${e.message.split('\n')[0]})`); todo.shift(); tries = 0; }
            }
        }
        if (page) await page.close();
    }
} catch (e) {
    problems.push(`test failed to run: ${e.stack || e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(all));

if (problems.length) { for (const p of problems.slice(0, 60)) console.error('[skyflash] FAIL:', p); if (problems.length > 60) console.error(`[skyflash] ... ${problems.length - 60} more`); }
log(problems.length ? `${problems.length} problem(s)` : 'no jumps: the sky, the fog, the light and the picture change smoothly');
process.exit(problems.length ? 1 : 0);
