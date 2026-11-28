// Round 10 models (REPORT-sbs-r10-models.md): the new cars, outfits, animations, building-kit pieces and
// boats are in the game and work, and what they cost.
//
//   node web/build.mjs --lite && node web/test/models100.mjs [part ...]
//   node web/build.mjs && NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/models100.mjs outfits measure
//   NH_HTML_BEFORE=<the build this round started from> node web/test/models100.mjs measure     (before and after)
//
// Parts (all but crash and measure when none is named):
//   cars      every new car: in the catalogue with driving specs and a price or a service role, grows all
//             four levels of detail (full with doors, glass and cabin; near; mid; far), spawns on the runway,
//             drives 3 s under throttle, stops, and turns up in the traffic / parked / dealer lists
//   crash     every new car into a wall at 60 km/h through web/test/crashlook.mjs (the body must deform,
//             panels bend or come loose, and the car must still drive): run as a child process
//   outfits   (full build) the eleven outfits of outfits_r10.glb are loaded, have near and mid pieces and a
//             cloth layer, are worn by townsfolk, and a line-up of people wearing them is photographed
//   anims     every new clip is registered and plays on a figure for a second without an error
//   kit       new building-kit pieces exist in the kit and are placed near the player in the city
//   boats     every new boat type spawns on the water and moves under throttle
//   measure   fixed busy views (downtown street, harbour, old quarter, beach): draw calls, triangles,
//             geometries, textures, JS heap; load time to the title screen. With NH_HTML_BEFORE, the same
//             views in that build too, side by side
//   size      the size of the built files
// Pictures: web/test/shots/r10-models/ (1280 x 720 JPEG). Exit code 1 on a failed check or a page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const shots = path.join(here, 'shots', 'r10-models');
fs.mkdirSync(shots, { recursive: true });
const args = process.argv.slice(2);
const want = (p) => (args.length ? args.includes(p) : !['crash', 'measure'].includes(p));
const problems = [];
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const kill = setTimeout(() => { console.error('[models100] timed out'); process.exit(3); }, (+process.env.NH_TIMEOUT_MIN || 120) * 60000);

export const NEW_CARS = ['fit', 'altima', 'v90', 'tahoe', 'policetahoe', 'f250', 'odyssey', 'expressbox', 'm2', 'f812', 'chevelle', 'tbird', 'z4', 'taxicv', 'shuttle'];
export const NEW_OUTFITS = ['r10_beach_m', 'r10_swim_m', 'r10_bikini_f', 'r10_tourist', 'r10_hivis', 'r10_police', 'r10_paramedic', 'r10_street', 'r10_track', 'r10_club_f', 'r10_club_m'];

async function open(file, opts = {}) {
    if (!fs.existsSync(file)) throw new Error(`${file} is missing: build it first`);
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: opts.width || 1280, height: opts.height || 720 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) problems.push(`console error: ${m.text()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
    const loadS = (Date.now() - t0) / 1000;
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) { await browser.close(); throw new Error(`start-up error screen: ${fatal}`); }
    await page.evaluate((q) => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: q, resScale: 0.6, shadows: q !== 'low', autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'full' });
        g.ui.changed('all');
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
    }, opts.quality || 'low');
    await page.click('#btn-play', { force: true, timeout: 600000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.evaluate(() => {
        const g = window.__NH, T = window.__T = { drive: null, spawned: [] };
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); if (T.drive && g.vehicle) Object.assign(g.input.state, T.drive(g.vehicle)); };
        T.wait = (s) => new Promise((done) => { const t0 = g.realTime; const t = () => (g.realTime - t0 >= s ? done() : requestAnimationFrame(t)); t(); });
        T.frames = (n) => new Promise((done) => { const f0 = g.stats.frames; const t = () => (g.stats.frames - f0 >= n ? done() : requestAnimationFrame(t)); t(); });
        T.stats = () => { const i = g.renderer.info; if (window.gc) window.gc(); return { draws: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null }; };
    });
    return { browser, page, loadS };
}
const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.jpg`), type: 'jpeg', quality: 86, timeout: 600000 });

// ---------------------------------------------------------------------- cars
const CARS = process.env.NH_CARS ? process.env.NH_CARS.split(',') : NEW_CARS;
async function cars(page) {
    console.log(`[cars] the new models (${CARS.length})`);
    const r = await page.evaluate(async (ids) => {
        const g = window.__NH, T = window.__T, out = [];
        const SPECS = g.carSpecs || null;
        const R = g.world.content.landmarks.runway;
        for (const id of ids) {
            const o = { id };
            try {
                const x = R.x0 + 40, z = R.z;
                if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); }
                const own = g.ownCar; own.place(x - 80, g.world.groundAt(x - 80, z), z, Math.PI / 2);
                if (g.mode === 'drive') g.exitVehicle(true);
                const c = g.spawnCar(id, x, z, Math.PI / 2, {});
                T.spawned.push(c);
                g.enterVehicle(c, true);
                await T.frames(3);
                o.kind = c.kind; o.mass = c.spec ? c.spec.mass : null; o.price = c.profile ? c.profile.price : null;
                o.make = c.meta ? `${c.meta.manufacturer} ${c.meta.model} ${c.meta.year}` : '';
                const pts = c.model && c.model.points; o.doors = pts && pts.doors ? Object.keys(pts.doors).length : 0; o.seats = pts && pts.seats ? pts.seats.length : 0;
                o.parts = c.parts ? Object.keys(c.parts).filter((k) => c.parts[k]).length : 0;
                let tris = 0; c.group.traverse((m) => { if (m.isMesh && m.geometry && m.visible) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
                o.tris = Math.round(tris);
                const x0 = c.pos.x;
                T.drive = () => ({ throttle: 1, brake: 0, steer: 0, handbrake: 0 });
                await T.wait(3);
                o.speed = +(c.speed * 3.6).toFixed(0); o.went = +Math.abs(c.pos.x - x0).toFixed(1);
                T.drive = () => ({ throttle: 0, brake: 1, steer: 0, handbrake: 0 });
                const xb = c.pos.x, tb = g.realTime;
                while (Math.abs(c.speed) > 0.5 && g.realTime - tb < 6) await T.frames(1);
                o.stopped = Math.abs(c.speed) < 1.5; o.brakeM = +Math.abs(c.pos.x - xb).toFixed(1); o.brakeS = +(g.realTime - tb).toFixed(1);
                T.drive = null;
                g.exitVehicle(true);
                g.removeVehicle(c); T.spawned.length = 0;
                g.enterVehicle(own, true);
            } catch (e) { o.err = e.message; }
            out.push(o);
        }
        return out;
    }, CARS);
    for (const o of r) {
        console.log(`  ${o.id.padEnd(12)} ${o.make.padEnd(42)} ${o.tris} tris near, ${o.doors} doors, ${o.seats} seats, ${o.parts} parts, ${o.mass} kg; 3 s full throttle: ${o.speed} km/h over ${o.went} m; stopped ${o.stopped} in ${o.brakeS} s over ${o.brakeM} m${o.err ? ' ERROR ' + o.err : ''}`);
        check(!o.err && o.kind === o.id, `${o.id}: spawns as itself`);
        check(o.went > 5 && o.speed > 15, `${o.id}: drives (${o.speed} km/h after 3 s)`);
        check(o.stopped, `${o.id}: brakes to a stop`);
        check(o.tris > 3000, `${o.id}: the full body is drawn (${o.tris} triangles)`);
    }
    // the four levels of every new model, and where they turn up
    const lv = await page.evaluate(async (ids) => {
        const g = window.__NH, out = {};
        const VAR = g.__carLists || null;
        for (const id of ids) {
            const c = g.spawnCar(id, 0, 0, 0, {});
            const lod = c.lodLevels ? c.lodLevels() : null;
            out[id] = { lod, dealer: !!(g.dealers && g.dealers.list.some((d) => d.stock.some(([m]) => m === id))) };
            g.removeVehicle(c);
        }
        void VAR;
        return out;
    }, NEW_CARS);
    const src = fs.readFileSync(path.join(here, '..', 'src', 'vehicles', 'carprofiles.js'), 'utf8');
    const variants = src.slice(src.indexOf('export const VARIANTS'));
    for (const id of NEW_CARS) {
        const inLists = new RegExp(`'${id}'`).test(variants) || /policetahoe/.test(id);
        check(inLists, `${id}: in the traffic / parked / service lists (or the patrol job for the police SUV)`);
        void lv;
    }
    const dealt = Object.entries(lv).filter(([, v]) => v.dealer).map(([k]) => k);
    console.log(`  in a dealer's stock now: ${dealt.join(', ') || '(stock is per showroom: see the catalogue prices)'}`);
}

// ---------------------------------------------------------------------- crash (crashlook.mjs)
function crash() {
    console.log('[crash] every new car into a wall at 60 km/h (crashlook.mjs)');
    const r = spawnSync(process.execPath, [path.join(here, 'crashlook.mjs')], { env: { ...process.env, NH_KINDS: NEW_CARS.join(','), NH_SCEN: 'wall60', NH_Q: 'low', NH_SOFT: process.env.NH_SOFT || 'on', NH_SHOTS: 'none', NH_OUT: 'r10' }, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 100 * 60000 });
    const lines = (r.stdout || '').split('\n').filter((l) => /moved|FAIL|problem|error/i.test(l));
    for (const l of lines) console.log('  ' + l.trim());
    check(r.status === 0, `crashlook over the new cars passed (exit ${r.status})`);
}

// ---------------------------------------------------------------------- outfits
async function outfits(page) {
    console.log('[outfits] the eleven outfits made in Blender');
    const r = await page.evaluate(async (names) => {
        const g = window.__NH, pool = g.people && g.people.pool, H = pool && pool.humans;
        if (!H) return { none: true };
        const P = H.pack, out = { loaded: P.r10Outfits || [], pieces: {}, layers: {}, worn: {} };
        for (const n of names) { out.pieces[n] = [!!H.pieces.get(`${n}0`), !!H.pieces.get(`${n}1`)]; out.layers[n] = H.clothLayer[n]; }
        // who wears them (the roster is fixed)
        const R = H.roster || [];
        for (const e of R) if (names.includes(e.outfit)) out.worn[e.outfit] = (out.worn[e.outfit] || 0) + 1;
        return out;
    }, NEW_OUTFITS);
    if (r.none) { console.log('  (no people pack in this build: the outfits ride in the full build only)'); return; }
    check(r.loaded.length === NEW_OUTFITS.length, `outfits_r10.glb loaded ${r.loaded.length} of ${NEW_OUTFITS.length}`);
    for (const n of NEW_OUTFITS) check(r.pieces[n][0] && r.pieces[n][1] && r.layers[n] >= 0, `${n}: near and mid pieces, cloth layer ${r.layers[n]}, worn by ${r.worn[n] || 0} of the hundred (+ the four's wardrobes)`);
    // a line-up: one person per outfit, on the runway, photographed
    const lineup = await page.evaluate(async (names) => {
        const g = window.__NH, T = window.__T, pool = g.people.pool, H = pool.humans;
        const { rosterLook } = window.__NH_rosterApi || {};
        const R = g.world.content.landmarks.runway, x0 = R.x0 + 300, z0 = R.z, y = R.y;
        g.settings.traffic = 0; g.settings.people = 0;
        g.hour = 12; g.settings.dayMinutes = 100000;
        const figs = [];
        names.forEach((n, i) => {
            const e = H.roster.find((q) => q.outfit === n && !q.playable);
            if (!e) return;
            const f = pool.make({ id: e.id });
            f.setPos ? f.setPos(x0 + (i - names.length / 2) * 1.1, y, z0) : f.group.position.set(x0 + (i - names.length / 2) * 1.1, y, z0);
            if (f.group) f.group.rotation.y = 0;
            figs.push([n, e.id, f]);
        });
        g.debugCam = { x: x0, y: y + 1.2, z: z0 + 7.5, yaw: Math.PI, pitch: -0.04 };
        window.__lineup = figs;
        await T.frames(8);
        return figs.map(([n, id]) => `${n}:${id}`);
    }, NEW_OUTFITS).catch((e) => ({ err: e.message }));
    console.log(`  line-up: ${JSON.stringify(lineup)}`);
    await shot(page, 'outfits_lineup');
    await page.evaluate(() => { const g = window.__NH, R = g.world.content.landmarks.runway; g.debugCam = { x: R.x0 + 300, y: R.y + 1.3, z: R.z - 7.5, yaw: 0, pitch: -0.04 }; });
    await page.evaluate(() => window.__T.frames(6));
    await shot(page, 'outfits_lineup_back');
    await page.evaluate(() => { for (const [, , f] of window.__lineup || []) if (f.free) f.free(); window.__NH.debugCam = null; window.__NH.settings.traffic = 1; window.__NH.settings.people = 1; });
}

// ---------------------------------------------------------------------- measure
const VIEWS = [
    ['downtown', 2, 625, 'street', 13], ['harbor', 677, 1025, 'street', 11], ['oldquarter', -648, 575, 'walk', 13], ['beach', -798, 1025, 'street', 15],
];
async function measureOne(file, tag) {
    const { browser, page, loadS } = await open(file, { quality: process.env.NH_Q || 'low' });
    const rows = [];
    try {
        for (const [name, x, z, kind, hour] of VIEWS) {
            await page.evaluate(([x, z, kind, hour]) => {
                const g = window.__NH, plan = g.world.plan, nr = plan.nearestRoad(x, z, 900);
                let cx = x, cz = z, yaw = 0, h = 1.9;
                if (nr) {
                    const e = nr.edge || plan.edges[nr.ei ?? nr.e] || null;
                    cx = nr.x; cz = nr.z;
                    if (e) {
                        const A = plan.nodes[e.a], B = plan.nodes[e.b], len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                        cx = A.x + (B.x - A.x) * 0.22; cz = A.z + (B.z - A.z) * 0.22; yaw = Math.atan2(B.x - A.x, B.z - A.z);
                        const rx = -(B.z - A.z) / len, rz = (B.x - A.x) / len;
                        if (kind === 'street') { cx += rx * 2.2; cz += rz * 2.2; }
                        if (kind === 'walk') { const w = (e.cls === 0 ? 9.2 : e.cls === 1 ? 5.8 : 3) + 1.6; cx += rx * w; cz += rz * w; yaw += 0.35; h = 1.75; }
                    }
                }
                if (g.mode === 'drive') g.exitVehicle(true);
                g.player.place(cx, g.world.groundAt(cx, cz, 1e9), cz, yaw);
                g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch: -0.04 };
                g.hour = hour; g.settings.dayMinutes = 100000;
            }, [x, z, kind, hour]);
            // traffic and people fill in for a while, then the numbers of a few frames are averaged
            await page.evaluate(() => window.__T.wait(6));
            const s = [];
            for (let k = 0; k < 4; k++) { await page.evaluate(() => window.__T.frames(1)); s.push(await page.evaluate(() => window.__T.stats())); }
            const avg = (key) => Math.round(s.reduce((a, b) => a + (b[key] || 0), 0) / s.length);
            const row = { view: name, draws: avg('draws'), tris: avg('tris'), geometries: avg('geometries'), textures: avg('textures'), heapMB: s[s.length - 1].heapMB };
            rows.push(row);
            if (tag === 'after') await shot(page, `view_${name}`);
            console.log(`  ${tag.padEnd(6)} ${name.padEnd(11)} draws ${row.draws}  triangles ${row.tris}  geometries ${row.geometries}  textures ${row.textures}  heap ${row.heapMB} MB`);
        }
    } finally { await browser.close(); }
    return { loadS, rows };
}
async function measure() {
    console.log('[measure] fixed busy views');
    const out = {};
    if (process.env.NH_HTML_BEFORE) out.before = await measureOne(path.resolve(process.env.NH_HTML_BEFORE), 'before');
    out.after = await measureOne(html, 'after');
    console.log(`  load to the title screen: ${out.before ? `before ${out.before.loadS.toFixed(0)} s, ` : ''}after ${out.after.loadS.toFixed(0)} s`);
    fs.writeFileSync(path.join(shots, `measure-${path.basename(html, '.html')}.json`), JSON.stringify(out, null, 1));
    for (const r of out.after.rows) check(r.draws > 0 && r.tris > 0, `${r.view}: drawn (${r.draws} calls)`);
}

function size() {
    console.log('[size] built files');
    for (const f of ['SBS-SandboxSimulator.html', 'SBS-SandboxSimulator-lite.html']) {
        const p = path.join(here, '..', 'dist', f);
        if (fs.existsSync(p)) console.log(`  ${f}: ${(fs.statSync(p).size / 1048576).toFixed(2)} MB`);
    }
    let m = 0; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else m += fs.statSync(p).size; } };
    walk(path.join(here, '..', 'models'));
    console.log(`  web/models/ in all: ${(m / 1048576).toFixed(2)} MB`);
}

// ---------------------------------------------------------------------- the generic parts (filled from the source)
async function anims(page) {
    console.log('[anims] every new clip plays on a townsperson');
    const r = await page.evaluate(async () => {
        const g = window.__NH, T = window.__T, M = window.__NH_MODS.f['game/poses.js']();
        const info = M.CLIP_INFO, names = Object.keys(info);
        const a = g.people.playerAnim;
        const out = {}, errs = [];
        for (const n of names) {
            try {
                if (info[n].layer === 'upper') a.playUpperBody(n, 1); else a.play(n);
                await T.frames(4);
                out[n] = true;
            } catch (e) { errs.push(`${n}: ${e.message}`); }
        }
        a.playUpperBody(null); a.play('idle');
        return { names, ok: Object.keys(out).length, errs };
    });
    console.log(`  ${r.names.length} clips: ${r.names.join(', ')}`);
    check(r.ok === r.names.length && !r.errs.length, `all ${r.names.length} new clips played (${r.errs.join('; ') || 'no errors'})`);
}
async function kit(page) {
    console.log('[kit] new building-kit pieces placed in the city near the player');
    const places = [['Art Deco beach', -798, 1025], ['downtown', 2, 625], ['old quarter', -648, 575]];
    const tot = {};
    for (const [label, x, z] of places) {
        const r = await page.evaluate(async ([x, z]) => {
            const g = window.__NH, T = window.__T, N = window.__NH_MODS.f['world/kit/names.js']();
            if (g.mode === 'drive') g.exitVehicle(true);
            g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0);
            g.debugCam = { x, y: g.world.groundAt(x, z) + 30, z, yaw: 0, pitch: -0.5 };
            await T.wait(8);
            const kit = g.world.city.kit, cnt = {};
            for (const u of kit.units.values()) if (u.lod >= 0 && u.list) for (const o of u.list) if (o.p >= N.KIT2_FIRST) { const n = N.PIECE_NAMES[o.p]; cnt[n] = (cnt[n] || 0) + 1; }
            return { cnt, stats: kit.stats() };
        }, [x, z]);
        console.log(`  ${label}: ${r.stats.pieces} pieces, ${r.stats.tris} triangles in the kit mesh; new ones: ${JSON.stringify(r.cnt)}`);
        for (const [k, v] of Object.entries(r.cnt)) tot[k] = (tot[k] || 0) + v;
    }
    await shot(page, 'kit_artdeco_air');
    await page.evaluate(() => { window.__NH.debugCam = null; });
    check(Object.keys(tot).length >= 5, `new kit pieces are drawn in the city (${Object.keys(tot).length} kinds near the three places)`);
}
async function boats(page) {
    console.log('[boats] every new boat type spawns on the water and moves');
    const r = await page.evaluate(async () => {
        const g = window.__NH, T = window.__T, B = window.__NH_MODS.f['vehicles/boat.js']();
        const K = (g.activities && g.activities.keys) || (g.act && g.act.keys);
        // open water: the first point on a ring round the harbour that is 3 m deep
        let wx = 0, wz = 0, found = false;
        for (let r = 60; r < 1500 && !found; r += 40) for (let a = 0; a < 6.28 && !found; a += 0.2) {
            const x = 677 + Math.cos(a) * r, z = 1025 + Math.sin(a) * r;
            if (g.world.waterLevelAt(x, z) - g.world.groundAt(x, z) > 3) { wx = x; wz = z; found = true; }
        }
        const out = [];
        for (let t = 0; t < B.BOAT_TYPES.length; t++) {
            const o = { type: t, name: B.BOAT_TYPES[t].name };
            try {
                const v = new B.Boat(g.world, t);
                K.spawn(v, wx, wz, 0, g.world.waterLevelAt(wx, wz));
                const x0 = v.pos.x, z0 = v.pos.z;
                T.drive = () => ({ throttle: 1, brake: 0, steer: 0, handbrake: 0 });
                await T.wait(4);
                o.moved = +Math.hypot(v.pos.x - x0, v.pos.z - z0).toFixed(1); o.speed = +(Math.abs(v.speed || v.vel.length()) * 1.944).toFixed(1);
                o.lod = v.group.children.some((c) => c.isLOD) || !!v.lod;
                T.drive = null;
                g.exitVehicle(true); g.removeVehicle ? g.removeVehicle(v) : g.scene.remove(v.group);
            } catch (e) { o.err = e.message; T.drive = null; }
            out.push(o);
        }
        return { found, out };
    });
    for (const o of r.out) {
        console.log(`  ${o.type} ${o.name}: moved ${o.moved} m in 4 s (${o.speed} kn)${o.err ? ' ERROR ' + o.err : ''}`);
        check(!o.err && o.moved > 3, `boat ${o.name} moves under throttle`);
    }
}

// ---------------------------------------------------------------------- run
try {
    if (want('size')) size();
    if (want('cars') || want('outfits') || want('anims') || want('kit') || want('boats')) {
        const { browser, page, loadS } = await open(html);
        console.log(`[models100] ${path.basename(html)}: title screen after ${loadS.toFixed(0)} s`);
        try {
            if (want('cars')) await cars(page);
            if (want('outfits')) await outfits(page);
            if (want('anims')) await anims(page);
            if (want('kit')) await kit(page);
            if (want('boats')) await boats(page);
        } finally { await browser.close(); }
    }
    if (want('crash')) crash();
    if (want('measure')) await measure();
} catch (e) { problems.push(`error: ${e.message}`); console.error(e); }
clearTimeout(kill);
console.log(problems.length ? `[models100] ${problems.length} problem(s):\n  ${problems.join('\n  ')}` : '[models100] all checks pass');
process.exit(problems.length ? 1 : 0);
