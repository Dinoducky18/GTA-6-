// Pictures from the studio (the bare stage behind #studio): line-ups of every vehicle,
// close-ups, a damaged car, the people and their animations. Much quicker than the full
// game because no island is built.
//
//   node web/test/studio.mjs                 every set of pictures
//   node web/test/studio.mjs lineup close    only those sets
//   node web/test/studio.mjs one muscle      one model from four sides (for working on a profile)
//   node web/test/studio.mjs closeups        twelve models across the classes, eight pictures each: front and rear
//                                            three-quarter, side, the driver's view, a wheel, lamps on at night, dirty,
//                                            damaged (car_<id>_<view>.png). `closeups p911 beetle` does those models only.
//   node web/test/studio.mjs catalogue       every vehicle of the catalogue, twenty-four to a sheet (catalogue_NN.png);
//                                            NH_FROM=3 starts at the third sheet
//
// NH_HTML picks the build (the lite one is enough), NH_W and NH_H the size of the pictures.
//
// Pictures go to web/test/shots/. Exit code 1 on any console or page error or any
// request that is not file:, data: or blob:.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });
const args = process.argv.slice(2);
const sets = args.length ? args : ['lineup', 'close', 'night', 'damage', 'people', 'bikes', 'closeups', 'catalogue'];
const VW = +(process.env.NH_W || 1600), VH = +(process.env.NH_H || 900);
const problems = [];
const deadline = setTimeout(() => { console.error('[studio] timed out'); process.exit(3); }, +(process.env.NH_DEADLINE || 25) * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: VW, height: VH } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}\n${e.stack || ''}`); console.error('[studio] page error', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 120000 });
    const settle = async (n = 2) => { await page.evaluate((n) => { window.__NH_STUDIO.need = n + 1; }, n);  const f0 = await page.evaluate(() => window.__NH_STUDIO.frames); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + n, { timeout: 180000 }); };
    const shot = async (name, clip) => { await settle(); await page.screenshot({ path: path.join(shots, `${name}.png`), clip, timeout: 180000 }); console.log(`[studio] ${name}.png`); };
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const kinds = await ev(() => window.__NH_STUDIO.kinds());
    const PAINTS = [0xb0121a, 0x1c3f8f, 0xd8dade, 0x1b1d20, 0xe0b020, 0x2c6a3c, 0xe06a18, 0x7a8590, 0xf2f2ee, 0x5a1d6b, 0x0f6f8f, 0x8b1a1a];

    if (sets.includes('one')) {
        const kind = args[args.indexOf('one') + 1] || 'muscle';
        await ev((k) => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; s.add(k, 0, 0, 0, { paint: 0xb0121a }); }, kind);
        const views = { side: [9, 0.9, 0, 0, 0.7, 0, 30], front34: [5.2, 1.7, 6.2, 0, 0.6, 0, 30], rear34: [5.2, 1.9, -6.4, 0, 0.6, 0, 30], front: [0, 1.0, 9, 0, 0.7, 0, 22], rear: [0, 1.0, -9, 0, 0.7, 0, 22], top: [0.01, 11, 0, 0, 0, 0, 30] };
        for (const [n, v] of Object.entries(views)) { await ev((a) => window.__NH_STUDIO.view(...a), v); await shot(`one_${kind}_${n}`); }
    }

    if (sets.includes('lineup')) {
        // eight to a picture, front three-quarter and side on
        const per = 8, from = +(process.env.NH_FROM || 0);
        for (let r = from; r * per < kinds.length; r++) {
            const row = kinds.slice(r * per, r * per + per);
            await ev(({ row, PAINTS }) => window.__NH_STUDIO.grid(row, 0.65, PAINTS), { row, PAINTS });
            await shot(`lineup_${String(r + 1).padStart(2, '0')}_front34`);
            await ev(({ row, PAINTS }) => window.__NH_STUDIO.grid(row, Math.PI / 2, PAINTS, 4), { row, PAINTS });
            await shot(`lineup_${String(r + 1).padStart(2, '0')}_side`);
            console.log(`[studio] picture ${r + 1}: ${row.join(', ')}`);
        }
    }

    if (sets.includes('close')) {
        await ev(() => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; s.add('muscle', 0, 0, 0, { paint: 0xb0121a, rim: 'five' }); s.view(2.6, 0.75, 2.6, 0.9, 0.42, 1.35, 30); });
        await shot('close_wheel');
        await ev(() => window.__NH_STUDIO.view(1.9, 1.0, 4.3, 0.2, 0.62, 2.0, 30));
        await shot('close_headlights');
        await ev(() => window.__NH_STUDIO.view(-1.9, 1.1, -4.4, -0.2, 0.75, -2.2, 30));
        await shot('close_taillights');
        await ev(() => window.__NH_STUDIO.view(3.4, 1.5, 0.6, 0, 0.95, 0.1, 30));
        await shot('close_interior');
        // every wheel design, nine to a picture
        const rims = await ev(() => window.__NH_STUDIO.rims());
        for (let r = 0; r * 9 < rims.length; r++) {
            await ev((row) => { const s = window.__NH_STUDIO; s.clear(); row.forEach((rim, i) => s.add('m3', (i - (row.length - 1) / 2) * 2.3, 0, 0, { paint: 0x30343a, rim })); s.view(11, 0.6, 1.6, 0, 0.35, 1.45, 14); }, rims.slice(r * 9, r * 9 + 9));
            await shot(`close_rims_${r + 1}`);
        }
    }

    if (sets.includes('night')) {
        await ev(() => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; const a = s.add('saloon', -2.2, 0, 0.5, { paint: 0x1c3f8f }); const b = s.add('p911', 2.2, 0.5, Math.PI + 0.5, { paint: 0xd8dade }); s.night(true); a.controls.brake = 1; b.controls.brake = 1; b.indicator = 3; a.syncVisual(1, 0.3); b.syncVisual(1, 0.3); s.view(0, 1.5, 9, 0, 0.6, 0, 32); });
        await shot('studio_night_lamps');
        await ev(() => window.__NH_STUDIO.night(false));
    }

    if (sets.includes('damage')) {
        const info = await ev(() => {
            const s = window.__NH_STUDIO; s.clear(); s.paused = true;
            const c = s.add('saloon', 0, 0, 0.6, { paint: 0x1c3f8f });
            const hit = (x, y, z, dx, dz, a) => c.dent({ x, y, z }, { x: dx, y: 0, z: dz }, a);
            hit(0.5, 0.6, 2.4, -0.3, -1, 0.2); hit(-0.3, 0.6, 2.5, 0, -1, 0.16); hit(0.6, 0.55, 2.3, -0.4, -1, 0.12);
            hit(0.95, 0.8, 0.4, -1, 0, 0.14); hit(0.95, 0.5, 1.6, -1, 0, 0.2);
            c.damage = 1.2;
            c.syncVisual(1, 0.4); c.syncVisual(1, 0.4); c.syncVisual(1, 0.4);
            s.view(7.4, 2.3, 2.6, 0, 0.6, 0.3, 30);
            return { parts: Object.values(c.parts).map((p) => `${p.name}:${p.gone ? 'off' : p.latched ? 'ok' : 'loose'}`), panes: c.paneState, lamps: c.lampOut.size, burst: c.burst };
        });
        console.log('[studio] damage', JSON.stringify(info));
        await shot('damaged_car');
    }
    if (sets.includes('closeups')) {
        const given = args.slice(args.indexOf('closeups') + 1).filter((a) => kinds.includes(a));
        const ids = given.length ? given : ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'p911', 'beetle', 'gclass', 'bus', 'semi'];
        for (const [n, id] of ids.entries()) {
            const info = await ev(({ id, paint }) => {
                const s = window.__NH_STUDIO; s.clear(); s.night(false); s.paused = true;
                const c = s.add(id, 0, 0, 0, { paint });
                c.lightsOn = false;
                return { L: c.spec.L, H: Math.min(c.spec.H, 2.4), W: c.spec.W, eye: c.model.eyeCam, name: c.name, wheel: c.model.wheels[3] };
            }, { id, paint: PAINTS[n % PAINTS.length] });
            const { L, H: Hh, eye, wheel } = info, d = Math.max(L * 1.5, 6.2);
            const V = {
                front34: [d * 0.62, Hh * 0.95, d * 0.78, 0, Hh * 0.42, 0, 30], rear34: [d * 0.62, Hh * 1.0, -d * 0.78, 0, Hh * 0.42, 0, 30], side: [d * 1.25, Hh * 0.5, 0, 0, Hh * 0.45, 0, 26],
                // from the driver's eyes: the wheel, the dials, the bonnet through the screen
                interior: [eye.x, eye.y, eye.z - 0.1, eye.x * 0.5, eye.y - 0.22, eye.z + 1.5, 62],
                wheel: [wheel.x + 1.9, 0.55, wheel.z + 1.0, wheel.x, wheel.r, wheel.z, 26],
            };
            for (const v of ['front34', 'rear34', 'side', 'interior', 'wheel']) { await ev((a) => window.__NH_STUDIO.view(...a), V[v]); await shot(`car_${id}_${v}`); }
            // lamps: dipped beam, brake lamps, hazards, at night
            await ev(() => { const s = window.__NH_STUDIO, c = s.cars[0]; s.night(true); c.lightsOn = true; c.controls.brake = 1; c.indicator = 3; c.hasDriver = true; c.syncVisual(1, 0.3); });
            await ev((a) => window.__NH_STUDIO.view(...a), [d * 0.5, Hh * 0.8, d * 0.72, 0, Hh * 0.4, 0, 30]);
            await shot(`car_${id}_night_front`);
            await ev((a) => window.__NH_STUDIO.view(...a), [d * 0.5, Hh * 0.85, -d * 0.72, 0, Hh * 0.4, 0, 30]);
            await shot(`car_${id}_night_rear`);
            // dirty: road dirt and dust
            await ev(() => { const s = window.__NH_STUDIO, c = s.cars[0]; s.night(false); c.lightsOn = false; c.controls.brake = 0; c.indicator = 0; c.dirt = 0.85; c.dust = 0.6; c.syncVisual(1, 0); });
            await ev((a) => window.__NH_STUDIO.view(...a), V.front34);
            await shot(`car_${id}_dirty`);
            // damaged: a crash at the front corner and a blow in the side
            const dmg = await ev(() => {
                const s = window.__NH_STUDIO, c = s.cars[0], S = c.spec;
                c.dirt = 0.1; c.dust = 0;
                const hit = (x, y, z, dx, dz, a) => c.dent({ x, y, z }, { x: dx, y: 0, z: dz }, a);
                const zf = c.hl - 0.15, hw = c.hw;
                hit(hw * 0.6, 0.6, zf, -0.3, -1, 0.2); hit(-hw * 0.3, 0.6, zf, 0, -1, 0.16); hit(hw * 0.7, 0.55, zf - 0.1, -0.4, -1, 0.12);
                hit(hw, 0.8, 0.3, -1, 0, 0.14); hit(hw, 0.5, S.L * 0.3, -1, 0, 0.2);
                c.damage = 1.2;
                for (let i = 0; i < 4; i++) c.syncVisual(1, 0.4);
                return { parts: Object.entries(c.partState).filter(([k]) => /_/.test(k)).map(([k, v]) => `${k}:${v.state}`).join(' '), panes: Object.keys(c.paneState).length, lampsOut: c.lampOut.size };
            });
            await shot(`car_${id}_damaged`);
            console.log(`[studio] ${id} (${info.name}): ${dmg.parts}; panes cracked or broken ${dmg.panes}, lamps out ${dmg.lampsOut}`);
        }
    }

    if (sets.includes('catalogue')) {
        // every car, truck, bus and tractor, then the motorbikes: twenty-four to a sheet
        const per = 24, from = +(process.env.NH_FROM || 1) - 1;
        const bikes = await ev(() => window.__NH_STUDIO.bikes());
        const pages = Math.ceil(kinds.length / per);
        for (let r = from; r < pages; r++) {
            const row = kinds.slice(r * per, r * per + per);
            const names = await ev(({ row, PAINTS }) => { const s = window.__NH_STUDIO; s.night(false); s.grid(row, 0.7, PAINTS, 6); return row.map((k) => s.name(k)); }, { row, PAINTS });
            await shot(`catalogue_${String(r + 1).padStart(2, '0')}`);
            console.log(`[studio] catalogue ${r + 1}: ${names.join(', ')}`);
        }
        if (from <= pages) {
            await ev(({ bikes }) => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; bikes.forEach((n, i) => s.addBike(n, (i % 7 - 3) * 2.6, -Math.floor(i / 7) * 3.2, Math.PI / 2 - 0.5)); s.view(0, 4.5, 13, 0, 0.4, -1.4, 34); }, { bikes });
            await shot(`catalogue_${String(pages + 1).padStart(2, '0')}_bikes`);
        }
    }

    if (sets.includes('people')) {
        await ev(() => {
            const s = window.__NH_STUDIO; s.clear(); s.paused = true; s.time = 3;
            const L = (i) => ({ female: i % 2 === 1, build: [0.86, 1, 1.12, 1.3][i % 4], height: 0.92 + (i % 5) * 0.04 });
            const row = [['stand'], ['gait', { phase: 0.3, run: 0, speed: 1.4 }], ['gait', { phase: 1.9, run: 0, speed: 1.4 }], ['gait', { phase: 0.4, run: 1, speed: 6 }], ['gait', { phase: 2.0, run: 1, speed: 6, fear: 1 }, 'panic'], ['air', { vy: 2 }], ['land'], ['down', { k: 0.5 }], ['down', { k: 1 }], ['getUp', { u: 0.45 }], ['getUp', { u: 0.7 }], ['cower']];
            row.forEach((r, i) => s.person((i - 5.5) * 1.15, 0, 0.35, r[0], r[1] || {}, r[2] || null, L(i)));
            const row2 = [['stand', {}, 'talk'], ['stand', {}, 'listen'], ['stand', {}, 'phone'], ['stand', {}, 'text'], ['stand', {}, 'wave'], ['stand', {}, 'angry'], ['stand', {}, 'shrug'], ['stand', {}, 'reach'], ['stand', {}, 'aim'], ['stand', {}, 'reload'], ['sit', { recline: 0.14 }], ['swim']];
            row2.forEach((r, i) => { const p = s.person((i - 5.5) * 1.15, -2.2, 0.35, r[0], r[1] || {}, r[2] || null, L(i + 3)); if (r[0] === 'sit') p.fig.pos.y = 0.47; if (r[0] === 'swim') p.fig.pos.y = 0.9; p.anim.upperT = 0.6; });
            s.view(0, 4.2, 14.5, 0, 0.6, -1, 30);
        });
        await shot('people_poses');
        await ev(() => {
            const s = window.__NH_STUDIO; s.clear(); s.time = 2;
            s.person(-0.75, 0, 0.3, 'stand', {}, null, { skin: 0xc68c64, shirt: 0x8a8f96, sleeves: 0, female: false, build: 1 }, 0);
            s.person(0, 0, 0.3, 'stand', {}, null, { skin: 0xc68c64, shirt: 0x8a8f96, sleeves: 0, female: false, build: 1 }, 0.5);
            s.person(0.75, 0, 0.3, 'stand', {}, null, { skin: 0xc68c64, shirt: 0x8a8f96, sleeves: 0, female: false, build: 1 }, 1);
            s.view(0.5, 1.6, 3.3, 0, 1.35, 0, 30);
        });
        await shot('people_sweat');
        await ev(() => {
            const s = window.__NH_STUDIO; s.clear();
            const br = [1, -1, 0.9, 0], mo = [1, 0.4, 0, 0.1];
            ['panic', 'angry', 'talk', null].forEach((u, i) => { const p = s.person((i - 1.5) * 0.55, 0, 0, 'stand', {}, u, { female: i % 2 === 1 }); p.after = (q) => { q.fig.pose[30] = br[i]; q.fig.pose[31] = mo[i]; }; });
            s.view(0, 1.62, 2.2, 0, 1.58, 0, 26);
        });
        await shot('people_faces');
    }

    if (sets.includes('bikes')) {
        const names = await ev(() => window.__NH_STUDIO.bikes());
        for (let r = 0; r * 7 < names.length; r++) {
            await ev(({ row }) => { const s = window.__NH_STUDIO; s.clear(); s.paused = true; row.forEach((n, i) => s.addBike(n, (i % 4 - 1.5) * 2.7, i < 4 ? 0 : -2.4, Math.PI / 2 - 0.3)); s.view(0, 2.2, 10.5, 0, 0.5, -1, 30); }, { row: names.slice(r * 7, r * 7 + 7) });
            await shot(`bikes_${r + 1}`);
        }
    }

    if (process.env.NH_EVAL) { console.log(await ev(new Function(process.env.NH_EVAL))); await shot('eval'); }
} catch (e) {
    problems.push(`step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.error('[studio] FAILED'); for (const p of problems.slice(0, 12)) console.error('  - ' + p); process.exit(1); }
console.log('[studio] done');
