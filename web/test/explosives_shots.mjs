// Pictures of the explosives (game/ordnance.js): each blast and cloud a moment after it goes off, near (8 m) and
// far (45 m), by day and by night, at the quality the game picked or NH_QUALITY. The clock is stopped a few frames
// after the blast so the picture is of the fireball, not of what is left.
//
//   node web/build.mjs --lite && NH_SHOTS=dir node web/test/explosives_shots.mjs   (NH_QUALITY=low|high, NH_ONLY=c4,smoke)

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const shots = path.resolve(process.env.NH_SHOTS || path.join(here, 'shots'));
fs.mkdirSync(shots, { recursive: true });
const quality = process.env.NH_QUALITY || '';
const only = process.env.NH_ONLY ? process.env.NH_ONLY.split(',') : null;
const log = (...a) => console.log('[exshots]', ...a);
const deadline = setTimeout(() => { console.error('[exshots] timed out'); process.exit(3); }, 50 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    if (quality) await page.evaluate((q) => { const g = window.__NH; Object.assign(g.settings, { quality: q, shadows: q !== 'low', autoRes: false, weather: 'clear' }); g.ui.changed('all'); }, quality);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = (n) => ev((n) => new Promise((r) => { const g = window.__NH, f0 = g.stats.frames, w = () => (g.stats.frames >= f0 + n ? r(true) : setTimeout(w, 30)); w(); setTimeout(() => r(false), 180000); }), n);
    await page.waitForFunction(() => window.__NH.weapons.armed(), null, { timeout: 180000 }).catch(() => {});
    log('quality', await ev(() => window.__NH.quality && window.__NH.quality.name));
    await ev(() => { const g = window.__NH; if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true); g.ordnance.copOdds = 0; g.police.wanted = 0; window.__P0 = { x: g.player.pos.x, z: g.player.pos.z }; });
    // the open street in front of the start: a point ahead on the road, the player looking at it from `dist`
    const setup = (dist) => ev((dist) => {
        const g = window.__NH, P0 = window.__P0;
        const nr = g.world.plan.nearestRoad(P0.x, P0.z, 200), e = nr.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, t = Math.min(e.len - 5, Math.max(5, nr.t * e.len));
        const x = A.x + dx * t, z = A.z + dz * t;
        g.player.place(x - dx * dist, g.world.groundAt(x - dx * dist, z - dz * dist, 1e9), z - dz * dist, Math.atan2(dx, dz));
        g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = dist > 20 ? 0.02 : -0.08;
        g.weapons.health = 100; g.weapons.L.armour = 100; g.police.wanted = 0;
        if (g.weapons.down) g.weapons.wake();
        window.__T = { x, z, y: g.weapons.surfaceY(x, z, g.world.groundAt(x, z, 1e9) + 1) };
        return window.__T;
    }, dist);
    const hour = (h) => ev((h) => { const g = window.__NH; g.hour = h; }, h);
    const shoot = async (name, fire, wait) => {
        // (slow time: the picture is a few hundredths of a second after the blast, whatever the frame rate)
        await ev((w) => { window.__NH.timeScale = w > 2 ? 1 : 0.03; }, wait);
        await ev(fire);
        await frames(wait);
        await ev(() => { window.__NH.timeScale = 0; });
        await frames(2);
        await page.screenshot({ path: path.join(shots, `${name}.png`) });
        await ev(() => { window.__NH.timeScale = 1; });
        log('picture', name);
    };
    const kinds = {
        c4: () => { const g = window.__NH, T = window.__T; g.ordnance.boom(T.x, T.y + 0.2, T.z, 'c4', { byPlayer: false }); },
        satchel: () => { const g = window.__NH, T = window.__T; g.ordnance.boom(T.x, T.y + 0.2, T.z, 'satchel', { byPlayer: false }); },
        frag: () => { const g = window.__NH, T = window.__T; g.ordnance.boom(T.x, T.y + 0.2, T.z, 'frag', { byPlayer: false }); },
        pipe: () => { const g = window.__NH, T = window.__T; g.ordnance.boom(T.x, T.y + 0.2, T.z, 'pipe', { byPlayer: false }); },
        rocket: () => { const g = window.__NH, T = window.__T; g.ordnance.boom(T.x, T.y + 0.4, T.z, 'rocket', { byPlayer: false }); },
        flash: () => { const g = window.__NH, T = window.__T; g.ordnance.stun(T.x, T.y + 0.2, T.z, false); },
        smoke: () => { const g = window.__NH, T = window.__T; const c = g.ordnance.addCloud('smoke', T.x, T.y, T.z, false); c.t = 5; },
        gas: () => { const g = window.__NH, T = window.__T; const c = g.ordnance.addCloud('gas', T.x, T.y, T.z, false); c.t = 5; },
    };
    for (const [h, tag] of [[13, 'day'], [23, 'night']]) {
        await hour(h);
        for (const [k, fn] of Object.entries(kinds)) {
            if (only && !only.includes(k)) continue;
            for (const [dist, dt] of [[9, 'near'], [45, 'far']]) {
                await setup(dist);
                await ev(() => { const O = window.__NH.ordnance; O.clouds.length = 0; });
                await frames(6);
                await shoot(`ex_${k}_${dt}_${tag}`, fn, k === 'smoke' || k === 'gas' ? 4 : 2);
            }
        }
    }
    // a rocket in flight and a cooked grenade's arc
    if (!only || only.includes('flight')) {
        await hour(13); await setup(30);
        await ev(() => { const g = window.__NH; g.weapons.equip('rpg7', true); const it = g.weapons.item(); it.mag = 1; });
        await frames(10);
        await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); await frames(8);
        await ev(() => { const g = window.__NH, W = g.weapons; W.fire(); });
        await frames(2);
        await ev(() => { window.__NH.timeScale = 0; }); await frames(2);
        await page.screenshot({ path: path.join(shots, 'ex_rocket_flight.png') });
        await page.mouse.up({ button: 'right' });
        await ev(() => { window.__NH.timeScale = 1; });
    }
    const st = await ev(() => ({ errs: window.__NH.errorLog.length, stats: window.__NH.ordnance.stats }));
    log(JSON.stringify(st), errs.length ? errs.slice(0, 3) : '');
    if (st.errs || errs.length) code = 1;
} catch (e) { console.error('[exshots] failed:', e.message); code = 1; }
finally { clearTimeout(deadline); await browser.close(); }
process.exit(code);
