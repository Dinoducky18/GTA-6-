// Starts the game in Chromium (software rendering) for the scripted tests of the
// buildings work and hands back the page with a few helpers.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));

export async function startGame(opts = {}) {
    const html = opts.html || (process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
    if (!fs.existsSync(html)) throw new Error(`missing ${html}: run node web/build.mjs --lite first`);
    const shots = opts.shots || path.join(here, '..', 'shots', 'buildings');
    fs.mkdirSync(shots, { recursive: true });
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: opts.width || 960, height: opts.height || 540 } });
    const problems = [];
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}\n${e.stack || ''}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) { await browser.close(); throw new Error(`start-up error screen: ${fatal}`); }
    const quality = opts.quality || 'low';
    await page.evaluate(({ quality, resScale, keepTuner }) => {
        const g = window.__NH;
        Object.assign(g.settings, { quality, resScale, shadows: quality !== 'low', autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'full' });
        g.ui.changed('all');
        // (the tuner is stopped so that it does not change the quality being measured; NH_TUNER=1 or opts.tuner leave it on: the 30 fps floor then works)
        if (g.tuner && !keepTuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
    }, { quality, resScale: opts.resScale || 0.6, keepTuner: !!(opts.tuner || process.env.NH_TUNER) });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 400000 }); await page.evaluate(() => document.getElementById('btn-play').click());     // (round 23: the title screen can be taller than a small test window)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const wait = async (n = 1) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 300000 }); };
    const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.png`), timeout: 180000 }); };
    return { browser, page, problems, wait, shot, shots, quality };
}

// Helpers that run in the page (installed once): window.T
export async function installHelpers(page) {
    await page.evaluate(() => {
        const g = window.__NH;
        const T = window.T = {};
        // on foot at a place, facing a way
        T.foot = (x, z, yaw = 0, y) => {
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(); }
            if (g.people && g.people.seq && g.people.seq.active && g.people.seq.cancel) g.people.seq.cancel();
            g.player.place(x, y ?? g.world.groundAt(x, z, 1e9), z, yaw);
            g.player.setVisible(true);
            g.rig.yaw = yaw; g.rig.pitch = -0.1;
        };
        T.cam = (x, y, z, yaw, pitch = 0) => { g.debugCam = { x, y, z, yaw, pitch }; };
        // a building by a rule: (info) => bool, nearest to the player first
        T.find = (pred, max = 6000) => {
            const I = g.interiors, P = g.playerPos();
            let best = null, bd = 1e9;
            for (const [id, e] of I.reg.byId) {
                const b = e.b;
                const d = Math.hypot(b.x - P.x, b.z - P.z);
                if (d >= bd || d > max) continue;
                const inf = I.info(id);
                if (inf && pred(inf)) { bd = d; best = inf; }
            }
            return best;
        };
        // stand outside (or inside) the first door of a building
        T.atDoor = (id, out = 2.5, k = 0) => {
            const inf = g.interiors.info(id), d = inf.doors[k];
            const x = d.x + d.nx * out, z = d.z + d.nz * out;
            T.foot(x, z, Math.atan2(-d.nx, -d.nz), out < 0 ? inf.ground + 0.05 : undefined);
            return { x, z };
        };
        T.stats = () => { const i = g.renderer.info; if (window.gc) window.gc(); return { draws: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null }; };
    });
}
