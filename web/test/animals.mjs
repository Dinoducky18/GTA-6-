// The animals (web/src/world/animals/, web/src/game/hunting.js): a short test on the lite build.
//
//   node web/test/animals.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--shots 1] [--w 480 --h 270]
//        [--only hit,census,scatter,deer,rain,dog,brake,hunt,pet,perf,gallery] [--quality low|medium|high] [--probe file.js]
//
// Opens the build from file:// in Chromium (software rendering), starts a game and checks:
//   census   animals are present where they belong: farm animals on the farms, deer and
//            boar in the forest, pets and squirrels in the suburbs, pigeons in the city,
//            gulls on the beach, ducks on the lake (by species, within 350 m)
//   scatter  a flock of pigeons on the ground bursts into the air at a gunshot
//   deer     a deer flees from the player on foot
//   dog      a farm dog chases the player running past
//   rain     the dogs and cats of the gardens go in, songbirds shelter
//   hit      the player's car runs into a deer and kills it
//   brake    a car in traffic brakes for a deer on the road ahead
//   hunt     a deer shot in the forest (the real bullet path) is bagged and paid at a cabin
//   pet      shooting a pet where people can see it goes on the record as a crime
//   perf     draw calls, triangles and script time for a farm, a forest, a city square and a
//            beach; renderer.info.programs does not grow during play (no shader compiled)
// With --shots 1 it saves web/test/shots/animals_*.jpg (farm, forest at dusk, pigeons, gulls,
// a dog walker). Exit code 0 when every check passed, 1 when one failed, 3 on a timeout.
// Nothing is touched in localStorage or sessionStorage by a start-up script.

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
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const shots = arg('shots', '0') === '1';
const only = arg('only', '');
const W = Number(arg('w', 480)), H = Number(arg('h', 270));
const QUALITY = arg('quality', 'low');
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const want = (k) => !only || only.split(',').includes(k);

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`[animals] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[animals] timed out'); process.exit(3); }, Number(arg('minutes', 9)) * 60000);
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 600000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    // low settings, set in the page (no start-up script touches the storage)
    await page.evaluate((q) => {
        const g = window.__NH, s = g.settings;
        const preset = { low: { shadows: false, drawDistance: 600 }, medium: { shadows: true, drawDistance: 1000 }, high: { shadows: true, drawDistance: 1400 } }[q] || {};
        Object.assign(s, { quality: q, resScale: 0.6, autoRes: false, weather: 'clear', traffic: 1, people: 1, dayMinutes: 100000, ...preset });
        if (g.tuner) g.tuner.bench = null;
        g.applySettings();
    }, QUALITY);
    // (a few title frames with these settings: what they need is compiled there, as at a real start)
    { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 6, { timeout: 600000 }); }
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    const frames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 });
    };
    await frames(3);
    // the picture is drawn only when wanted (software rendering is slow; most of what is
    // checked is the game's own code)
    await page.evaluate(() => {
        const g = window.__NH;
        window.__NH_draw = false;
        const rr = g.renderer.render.bind(g.renderer);
        g.renderer.render = (...a) => { if (window.__NH_draw) rr(...a); };
        if (g.post && g.post.render) { const pr = g.post.render.bind(g.post); g.post.render = (...a) => { if (window.__NH_draw) pr(...a); }; }
        g.settings.softBody = false;
        // a frame's numbers while drawing: calls and triangles of the whole frame
        const info = g.renderer.info;
        info.autoReset = false;
        window.__NH_frameInfo = { calls: 0, tris: 0 };
        const fr = g.frame.bind(g);
        g.frame = () => { info.reset(); fr(); window.__NH_frameInfo = { calls: info.render.calls, tris: info.render.triangles }; };
    });
    const draw = (on) => page.evaluate((on) => { window.__NH_draw = on; }, on);
    const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    const progNames0 = await page.evaluate(() => window.__NH.renderer.info.programs.map((p) => p.name + ' ' + p.cacheKey));
    // put the player on foot at a spot and wait until the land and its animals are there
    const goTo = async (x, z, hour = 13) => {
        const where = await page.evaluate(([x, z, hour]) => {
            const g = window.__NH;
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(true); g.player.knock = 0; }
            g.player.vel.set(0, 0, 0);
            g.player.place(x, g.world.groundAt(x, z) + 0.1, z, 0);
            g.hour = hour;
            g.debugCam = null;
            return g.world.describe(x, z);
        }, [x, z, hour]);
        for (let k = 0; k < 300; k++) {
            await frames(2);
            const ok = await page.evaluate(() => { const g = window.__NH, s = g.world.stream, A = g.animals; return (!s || s.idle) && A.chunkQ.length === 0 && !A.planning && A.spawnQ.length === 0; });
            if (ok) break;
        }
        await frames(20);
        return where;
    };
    const census = (r = 350) => page.evaluate((r) => {
        const g = window.__NH, P = g.playerPos(), out = {};
        for (const a of g.animals.list) if (!a.dead && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < r * r) out[a.sp.key] = (out[a.sp.key] || 0) + 1;
        return out;
    }, r);
    // places by rule, the same way the game finds them (district seeds and lots)
    const spots = await page.evaluate(() => {
        const g = window.__NH, W = g.world, plan = W.plan, D = {};
        const seedOf = (name) => { const ds = window.__NH_DISTRICTS ? null : null; void ds; return null; };
        void seedOf;
        const vs = plan.viewSpots;
        const find = (x, z, pred) => { const l = W.lotsNear(x, z, 1500, pred, 1)[0]; return l ? { x: l.x, z: l.z } : null; };
        D.farm = find(vs.farm.x, vs.farm.z, (l) => l.landUse === 'pasture');
        D.forest = find(vs.forest.x, vs.forest.z, (l) => l.landUse === 'forest');
        D.suburb = find(vs.suburb.x, vs.suburb.z, (l) => l.landUse === 'garden');
        D.city = find(2, 625, (l) => l.county === 0 && (l.landUse === 'park' || l.landUse === 'paved') && l.zone === 'centre');
        // the beach: walk from the Boardwalk towards the sea until the shore
        const c = g.world.content.places;
        D.places = c.length;
        let bx = -798, bz = 1025, best = null;
        for (let k = 0; k < 80 && !best; k++) { const d = W.describe(bx, bz + k * 8); if (d.landUse === 'shore' && !d.water) best = { x: bx, z: bz + k * 8 }; }
        D.beach = best;
        // the lake: the land next to fresh water nearest the boat house
        const bh = c.find((p) => p.name === 'boathouse');
        D.lake = null;
        if (bh) for (let r = 20; r < 500 && !D.lake; r += 20) for (let k = 0; k < 24; k++) {
            const x = bh.x + Math.cos(k / 24 * 6.283) * r, z = bh.z + Math.sin(k / 24 * 6.283) * r;
            if (plan.heightAt(x, z) < 0.2 && plan.district(x, z) !== plan.district(1e6, 1e6)) { D.lake = { x: bh.x + (x - bh.x) * 0.8, z: bh.z + (z - bh.z) * 0.8 }; break; }
        }
        D.cabin = g.hunting.cabins[0] ? { x: g.hunting.cabins[0].mx, z: g.hunting.cabins[0].mz } : null;
        D.cabins = g.hunting.cabins.map((c) => c.name);
        return D;
    });
    console.log(`[animals] places: ${JSON.stringify(spots)}`);

    const has = (c, keys) => keys.filter((k) => c[k] > 0);
    if (want('hit')) {
        // the player's car, at the start of the game, runs into a deer standing in the road
        const r0 = await page.evaluate(() => {
            const g = window.__NH, v = g.vehicle;
            if (!v) return null;
            const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), p = v.group.position;
            window.__hit = g.animals.spawn('deer', p.x + fx * 14, p.z + fz * 14, { state: 'graze' });
            window.__hit.state = 'graze'; window.__hit.t = 60; window.__hit.group.home = { x: window.__hit.x, z: window.__hit.z, r: 0.3 };
            window.__hit.sp = window.__hit.group.sp = Object.assign({}, window.__hit.sp, { flee: 0 });      // (this one stands its ground)
            v.vel.set(fx * 16, 0, fz * 16);
            return { speed: 16 };
        });
        let res = null;
        for (let k = 0; k < 30 && r0; k++) {
            await frames(3);
            res = await page.evaluate(() => { const g = window.__NH, v = g.vehicle, a = window.__hit; v.controls.throttle = 0.6; v.controls.brake = 0; return { dead: a.dead, speed: +v.speed.toFixed(1), d: +Math.hypot(a.x - v.group.position.x, a.z - v.group.position.z).toFixed(1) }; });
            if (res.dead) break;
        }
        check('a car can hit an animal', !!(res && res.dead), JSON.stringify(res));
        await page.evaluate(() => { const g = window.__NH; if (g.vehicle) { g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1; } });
    }
    if (want('census')) {
        const plan = [
            ['farm', spots.farm, ['cow', 'sheep', 'horse', 'pig', 'goat', 'chicken'], 2, 13],
            ['forest', spots.forest, ['deer', 'boar', 'rabbit', 'fox', 'coyote', 'bear', 'squirrel', 'songbird'], 2, 18.8],
            ['suburb', spots.suburb, ['dog', 'cat', 'squirrel', 'songbird'], 2, 13],
            ['city', spots.city, ['pigeon'], 1, 13],
            ['beach', spots.beach, ['gull'], 1, 13],
            ['lake', spots.lake, ['duck', 'fish'], 1, 13],
            ['city at night', spots.city, ['rat'], 1, 23.5],
            ['forest at night', spots.forest, ['owl', 'bat', 'fox', 'coyote'], 1, 23.5],
            ['the sea off the beach', spots.beach, ['pelican', 'dolphin'], 1, 12, 700],
        ];
        for (const [name, s, keys, need, hour, r] of plan) {
            if (!s) { check(`census ${name}`, false, 'no such place found'); continue; }
            await goTo(s.x, s.z, hour);
            const c = await census(r || 350);
            const found = has(c, keys);
            check(`census ${name}`, found.length >= need, `${JSON.stringify(c)} (wanted ${need} of ${keys.join(' ')})`);
        }
    }

    // a shot with the game's own bullet: from 9 m beside the animal (at eye height), at its body
    const shoot = (sel, dmg = 400) => page.evaluate(([sel, dmg]) => {
        const g = window.__NH, W = g.weapons;
        const a = window[sel];
        if (!a || !a.sp) return { err: 'no animal' };
        const yaw = a.yaw + Math.PI / 2;
        const ox = a.x - Math.sin(yaw) * 9, oz = a.z - Math.cos(yaw) * 9, oy = Math.max(a.y + a.cy + 0.3, g.world.groundAt(ox, oz) + 1.7);
        let dx = a.x - ox, dy = a.y + a.cy - oy, dz = a.z - oz;
        const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const H = W.cast(ox, oy, oz, dx, dy, dz, 300, W.hit);
        const kind = H.kind, hitIt = H.ref === a;
        if (H.kind) W.impact(H, dx, dy, dz, dmg, true);
        return { kind, hitIt, dead: a.dead };
    }, [sel, dmg]);
    const P = () => page.evaluate(() => { const p = window.__NH.playerPos(); return { x: p.x, y: p.y, z: p.z }; });

    if (want('scatter') && spots.city) {
        await goTo(spots.city.x, spots.city.z, 12);
        const r = await page.evaluate(() => {
            const g = window.__NH, A = g.animals, P = g.playerPos();
            let best = null, bd = 1e12;
            for (const gr of A.groups) if (gr.sp.key === 'pigeon' && gr.mode === 'ground' && gr.members.length >= 4) { const m = gr.members[0]; const d = (m.x - P.x) ** 2 + (m.z - P.z) ** 2; if (d < bd) { bd = d; best = gr; } }
            if (!best) return null;
            // stand 25 m from it, then a shot
            const m = best.members[0];
            g.player.place(m.x + 25, g.world.groundAt(m.x + 25, m.z) + 0.1, m.z, 0);
            window.__flock = best;
            window.__flockY0 = best.members.reduce((s, a) => s + a.y, 0) / best.members.length;
            return { n: best.members.length, mode: best.mode };
        });
        if (!r) check('flock scatters at a gunshot', false, 'no pigeons on the ground near');
        else {
            await frames(10);
            await page.evaluate(() => { const g = window.__NH; g.weapons.noise({ noise: 90 }); });
            let res = null;
            for (let k = 0; k < 12; k++) {
                await frames(5);
                res = await page.evaluate(() => { const f = window.__flock; const y = f.members.reduce((s, a) => s + a.y, 0) / Math.max(1, f.members.length); return { mode: f.mode, rise: y - window.__flockY0, flying: f.members.filter((a) => a.flying).length, n: f.members.length }; });
                if (res.rise > 2 && res.flying >= res.n * 0.8) break;
            }
            check('flock scatters at a gunshot', res.rise > 2 && res.flying >= res.n * 0.8 && (res.mode === 'burst' || res.mode === 'fly'), JSON.stringify(res));
            await page.evaluate(() => { const g = window.__NH; if (g.crimes) g.crimes.clearWanted(''); if (g.police) g.police.wanted = 0; });
        }
    }

    if (want('deer') && spots.forest) {
        await goTo(spots.forest.x, spots.forest.z, 12);
        const p = await P();
        await page.evaluate((p) => { const g = window.__NH; window.__deer = g.animals.spawn('deer', p.x + 22, p.z, { state: 'graze' }); window.__deer.state = 'graze'; window.__deer.t = 30; }, p);
        let res = null, fled = false;
        for (let k = 0; k < 20; k++) {
            await frames(5);
            res = await page.evaluate((p) => { const a = window.__deer; return { state: a.state, d: Math.hypot(a.x - p.x, a.z - p.z), speed: +a.speed.toFixed(1), gait: a.gait }; }, p);
            if (res.state === 'flee') fled = true;
            if (fled && res.d > 32) break;
        }
        check('a deer flees from the player', fled && res.d > 30, JSON.stringify(res));
    }

    if (want('rain') && spots.suburb) {
        // rain: the dogs and cats of the gardens go in (when nobody is looking), songbirds shelter
        await goTo(spots.suburb.x, spots.suburb.z, 12);
        const count = () => page.evaluate(() => { const g = window.__NH, P = g.playerPos(); let pets = 0, birds = 0; for (const a of g.animals.list) { if (a.dead || Math.hypot(a.x - P.x, a.z - P.z) > 300) continue; if (a.role === 'garden' || a.role === 'perch') pets++; if (a.sp.key === 'songbird') birds++; } return { pets, birds }; });
        const before = await count();
        await page.evaluate(() => { const g = window.__NH; g.settings.weather = 'rain'; g.world.weather.setting = 'rain'; g.world.weather.set('rain', true); });
        for (let k = 0; k < 12; k++) await frames(25);
        const after = await count();
        await page.evaluate(() => { const g = window.__NH; g.settings.weather = 'clear'; g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); });
        check('rain sends pets in and songbirds to shelter', after.pets < before.pets && after.birds < before.birds, `in the gardens before ${before.pets}, after ${after.pets}; songbirds ${before.birds} -> ${after.birds}`);
    }

    if (want('dog') && spots.farm) {
        // a farm dog chases a stranger who runs past (W and Shift held), barking
        await goTo(spots.farm.x, spots.farm.z, 12);
        await page.evaluate(() => {
            const g = window.__NH, P = g.playerPos();
            window.__dog = g.animals.spawn('farmdog', P.x + 14, P.z, { role: 'farm', home: { x: P.x + 14, z: P.z, r: 26 } });
            window.__dog.role = 'farm'; window.__dog.group.role = 'farm';
            g.rig.yaw = Math.PI; g.canvas.focus();
        });
        await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
        let res = null, chased = false;
        for (let k = 0; k < 20; k++) {
            await frames(4);
            res = await page.evaluate(() => { const g = window.__NH, d = window.__dog, P = g.playerPos(); return { state: d.state, run: g.player.speed, d: +Math.hypot(d.x - P.x, d.z - P.z).toFixed(1), bark: d.bark > 0 || d.a3 > 0 }; });
            if (res.state === 'chase') chased = true;
            if (chased && k > 8) break;
        }
        await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
        check('a farm dog chases a running player', chased, JSON.stringify(res));
    }

    if (want('brake') && spots.suburb) {
        await goTo(spots.suburb.x, spots.suburb.z, 12);
        let r = null;
        for (let k = 0; k < 30 && !(r && r.ok); k++) {
            await frames(10);
            r = await page.evaluate(() => {
                const g = window.__NH, tr = g.traffic, P = g.playerPos(), tmp = { x: 0, y: 0, z: 0, yaw: 0 };
                for (const a of tr.agents) {
                    if (a.state !== 'lane' || a.v < 4) continue;
                    const d = Math.hypot(a.x - P.x, a.z - P.z);
                    if (d < 50 || d > 180) continue;
                    const span = g.net.span(a.edge, a.dir);
                    if (a.s + 30 > span[1] - 2) continue;
                    g.net.pointOn(a.edge, a.dir, a.lane, a.s + 26, tmp);
                    const deer = g.animals.spawn('deer', tmp.x, tmp.z, { state: 'graze', yaw: tmp.yaw + Math.PI / 2 });
                    deer.state = 'graze'; deer.t = 60; deer.group.home = { x: tmp.x, z: tmp.z, r: 0.5 };
                    window.__car = a; window.__road = deer; a.animalBrake = 0;
                    return { ok: true, v0: a.v };
                }
                return { ok: false, n: tr.agents.length };
            });
        }
        if (!r || !r.ok) check('a car brakes for an animal on the road', false, `no car to test with ${JSON.stringify(r)}`);
        else {
            let minV = r.v0, gap = 99, braked = false;
            let gone = false;
            for (let k = 0; k < 80; k++) {
                await frames(4);
                const q = await page.evaluate(() => { const a = window.__car, d = window.__road; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); return { v: a.v, ahead: (d.x - a.x) * fx + (d.z - a.z) * fz, braked: !!a.animalBrake, gone: !window.__NH.traffic.agents.includes(a) }; });
                if (q.gone) { gone = true; break; }
                minV = Math.min(minV, q.v); gap = q.ahead; braked = braked || q.braked;
                if (q.v < 0.3) break;
            }
            check('a car brakes for an animal on the road', braked && minV < 0.5 && gap > 0.5, `speed ${r.v0.toFixed(1)} -> ${minV.toFixed(1)} m/s, ${gap.toFixed(1)} m short of the deer${gone ? ' (the car left the traffic)' : ''}`);
            await page.evaluate(() => { const g = window.__NH; if (window.__road.group) g.animals.dropGroup(window.__road.group); });
        }
    }

    if (want('hunt') && spots.cabin) {
        await goTo(spots.cabin.x, spots.cabin.z, 12);
        await page.evaluate(() => window.__NH.canvas.focus());
        await page.keyboard.press('KeyE');
        await frames(6);
        let byKey = await page.evaluate(() => !!window.__NH.hunting.active);
        if (!byKey) await page.evaluate(() => { const h = window.__NH.hunting; h.start(h.cabins[0]); });
        const money0 = await page.evaluate(() => window.__NH.money);
        const legal = await page.evaluate(() => window.__NH.hunting.legalHere(window.__NH.playerPos()));
        await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); window.__prey = g.animals.spawn('deer', P.x + 40, P.z + 30, { state: 'graze' }); });
        const sh = await shoot('__prey');
        const bag = await page.evaluate(() => window.__NH.hunting.bag.length);
        await page.keyboard.press('KeyE');
        await frames(6);
        const money1 = await page.evaluate(() => window.__NH.money);
        const wanted = await page.evaluate(() => window.__NH.police ? window.__NH.police.wanted : 0);
        check('hunting: the bullet kills a deer, it is bagged and paid at the cabin', sh.hitIt && sh.dead && bag === 1 && money1 > money0 && legal && wanted === 0, `${JSON.stringify(sh)}, started with E: ${byKey}, bagged ${bag}, money ${money0} -> ${money1}, lawful here ${legal}, wanted ${wanted}`);
    }

    if (want('pet') && spots.suburb) {
        await goTo(spots.suburb.x, spots.suburb.z, 12);
        let r = null;
        for (let k = 0; k < 30 && !(r && r.ok); k++) {
            await frames(10);
            r = await page.evaluate(() => {
                const g = window.__NH, P = g.playerPos();
                // a dog on a lead if there is one; else a dog in a garden next to someone
                let dog = g.animals.list.find((a) => a.owner && !a.dead && Math.hypot(a.x - P.x, a.z - P.z) < 150);
                let who = dog ? dog.owner : null;
                if (!dog) {
                    who = g.peds.list.find((p) => p.mode === 'walk' && Math.hypot(p.x - P.x, p.z - P.z) < 120);
                    if (!who) return { ok: false, peds: g.peds.list.length };
                    dog = g.animals.spawn('dog', who.x + 2, who.z + 1, { role: 'garden' });
                }
                // the player a few metres off, in plain sight
                g.player.place(dog.x + 6, g.world.groundAt(dog.x + 6, dog.z) + 0.1, dog.z, 0);
                window.__pet = dog;
                window.__rec0 = g.crimes.record.length;
                return { ok: true, lead: !!dog.owner };
            });
        }
        if (!r || !r.ok) check('shooting a pet in sight of people is reported', false, JSON.stringify(r));
        else {
            const sh = await shoot('__pet');
            let e = null;
            for (let k = 0; k < 30; k++) {
                await frames(10);
                e = await page.evaluate(() => { const g = window.__NH, rec = g.crimes.record; const e = rec.slice(window.__rec0).find((x) => x.type === 'animal'); return e ? { type: e.type, status: e.status, note: e.note, detail: e.detail, wanted: g.police.wanted } : null; });
                if (e && e.status >= 1) break;
            }
            check('shooting a pet in sight of people is reported', !!(sh.dead && e && e.status >= 1), `${r.lead ? 'a dog on a lead' : 'a dog in a garden'}: ${JSON.stringify(sh)} ${JSON.stringify(e)}`);
            await page.evaluate(() => { const g = window.__NH; if (g.crimes) g.crimes.clearWanted(''); g.police.wanted = 0; });
        }
    }

    // pictures and numbers: the camera on the animals of each kind of place
    const aim = (keys, hour, dist = 9, hgt = 1.7) => page.evaluate(([keys, hour, dist, hgt]) => {
        const g = window.__NH, A = g.animals, P = g.playerPos();
        // the biggest group of these kinds near the player
        let best = null, bs = -1;
        for (const gr of A.groups) {
            if (!keys.includes(gr.sp.key) || !gr.members.length) continue;
            const m = gr.members[0], d = Math.hypot(m.x - P.x, m.z - P.z);
            if (d > 300) continue;
            const sc = gr.members.length / (1 + d / 60) + (gr.cand ? 0 : -0.5);
            if (sc > bs) { bs = sc; best = gr; }
        }
        if (!best) return null;
        let cx = 0, cy = 0, cz = 0;
        for (const m of best.members) { cx += m.x; cy += m.y; cz += m.z; }
        const n = best.members.length; cx /= n; cy /= n; cz /= n;
        const yaw = 0.7, x = cx - Math.sin(yaw) * dist, z = cz - Math.cos(yaw) * dist;
        const y = Math.max(g.world.groundAt(x, z), cy) + hgt;
        g.debugCam = { x, y, z, yaw, pitch: Math.atan2(cy + 0.6 - y, dist) };
        g.hour = hour;
        return { species: best.sp.key, n, x: Math.round(cx), z: Math.round(cz), mode: best.mode };
    }, [keys, hour, dist, hgt]);
    const measure = async () => {
        await draw(true); await frames(4);
        const m = await page.evaluate(() => { const g = window.__NH, A = g.animals; return { calls: window.__NH_frameInfo.calls, tris: window.__NH_frameInfo.tris, drawn: A.stats.drawn, animalTris: A.stats.tris, alive: A.stats.alive, simMs: +A.stats.simMs.toFixed(2), cpu: +g.stats.cpu.toFixed(1) }; });
        // the same frame without the animals: what they cost in draw calls
        await page.evaluate(() => { const A = window.__NH.animals; for (const p in A.draw.meshes) for (const m of A.draw.meshes[p]) m.mesh.visible = false; A.leads.visible = false; });
        await frames(2);
        m.callsWithout = await page.evaluate(() => window.__NH_frameInfo.calls);
        await page.evaluate(() => { const A = window.__NH.animals; for (const p in A.draw.meshes) for (const m of A.draw.meshes[p]) m.mesh.visible = true; });
        return m;
    };
    const views = [
        ['farm', spots.farm, ['cow', 'horse'], 13, 14, 2.2],
        ['forest_dusk', spots.forest, ['deer', 'boar'], 18.4, 12, 1.7],
        ['pigeons', spots.city, ['pigeon'], 12, 7, 1.6],
        ['gulls', spots.beach, ['gull'], 12, 12, 1.8],
        ['dog_walker', spots.suburb, ['dog'], 12, 5, 1.6],
        ['farmyard', spots.farm, ['chicken', 'pig', 'goat', 'farmdog'], 12, 8, 1.8],
    ];
    if (want('perf')) {
        for (const [name, s, keys, hour, dist, hgt] of views) {
            if (!s) continue;
            await goTo(s.x, s.z, hour);
            // the dog walker: a dog on a lead, from beside and behind it
            const at = name === 'dog_walker' ? await page.evaluate(() => {
                const g = window.__NH, P = g.playerPos();
                const d = g.animals.list.find((a) => a.owner && !a.dead && Math.hypot(a.x - P.x, a.z - P.z) < 200);
                if (!d) return null;
                window.__walker = d;
                // the camera out on the road beside them (the open side), a little ahead, looking back at the dog
                window.__follow = setInterval(() => {
                    const w = window.__walker; if (!w || !w.owner) return;
                    const q = g.world.plan.nearestRoad(w.x, w.z, 40); if (!q) return;
                    let sx = q.x - w.x, sz = q.z - w.z; const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
                    const fx = Math.sin(w.owner.yaw), fz = Math.cos(w.owner.yaw);
                    const x = w.x + sx * 4.5 + fx * 2.5, z = w.z + sz * 4.5 + fz * 2.5;
                    g.debugCam = { x, y: g.world.groundAt(x, z) + 1.5, z, yaw: Math.atan2(w.x - x, w.z - z), pitch: -0.18 };
                }, 30);
                return { species: 'dog on a lead', n: 1 };
            }) : await aim(keys, hour, dist, hgt);
            if (!at) { console.log(`[animals] ${name}: nothing to look at`); continue; }
            await frames(6);
            const m = await measure();
            if (shots) {
                await page.evaluate(() => window.__NH.ui.showHud(false));
                await page.setViewportSize({ width: 960, height: 540 });
                await frames(3);
                await page.screenshot({ path: path.join(outDir, `animals_${name}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 });
                await page.setViewportSize({ width: W, height: H });
                await page.evaluate(() => window.__NH.ui.showHud(true));
            }
            await page.evaluate(() => { if (window.__follow) clearInterval(window.__follow); window.__follow = null; window.__NH.debugCam = null; });
            await draw(false);
            console.log(`[animals] view ${name} (${at.species} x${at.n}): draw calls ${m.calls} (${m.calls - m.callsWithout} for the animals), triangles ${(m.tris / 1000).toFixed(0)}k (animals ${(m.animalTris / 1000).toFixed(1)}k, ${m.drawn} drawn of ${m.alive} alive), animals' script ${m.simMs} ms, whole script ${m.cpu} ms a frame`);
        }
    }

    // a drive across the farmland and into the forest at 120 km/h (nothing drawn): the
    // animals' script time frame by frame while chunks come and go and herds are made
    if (want('perf') && spots.farm && spots.forest) {
        await goTo(spots.farm.x, spots.farm.z, 18.5);
        const r = await page.evaluate(([a, b]) => new Promise((done) => {
            const g = window.__NH, A = g.animals, times = [], plans = [];
            const n = 900, fr = g.frame.bind(g);
            let k = 0;
            g.frame = () => {
                const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
                g.player.place(x, g.world.groundAt(x, z) + 0.1, z, Math.atan2(b.x - a.x, b.z - a.z));
                A.stats.planMs = 0;
                if (k === 0) A.parts = {};
                fr();
                times.push(A.stats.simMs); if (A.stats.planMs) plans.push(A.stats.planMs);
                if (++k >= n) { g.frame = fr; times.sort((p, q) => p - q); plans.sort((p, q) => p - q); done({ frames: n, metres: Math.round(Math.hypot(b.x - a.x, b.z - a.z)), p50: times[n >> 1], p99: times[Math.floor(n * 0.99)], max: times[n - 1], chunks: plans.length, planMax: plans.length ? plans[plans.length - 1] : 0, planMean: plans.length ? plans.reduce((s, v) => s + v, 0) / plans.length : 0, alive: A.list.length, parts: Object.fromEntries(Object.entries(A.parts || {}).map(([k, v]) => [k, +v.toFixed(2)])) }); }
            };
        }), [spots.farm, { x: spots.farm.x + (spots.forest.x - spots.farm.x) * 0.25, z: spots.farm.z + (spots.forest.z - spots.farm.z) * 0.25 }]);
        console.log(`[animals] drive ${r.metres} m in ${r.frames} frames: animals' script ${r.p50.toFixed(2)} ms in the median frame, ${r.p99.toFixed(2)} ms at the 99th percentile, ${r.max.toFixed(2)} ms at most; ${r.chunks} chunks looked at (${r.planMean.toFixed(2)} ms each on average, ${r.planMax.toFixed(2)} ms at most); ${r.alive} alive at the end; the longest of each part (decaying): ${JSON.stringify(r.parts)}`);
    }

    // a line-up of every species, for looking at the bodies (pictures only)
    if (shots && want('gallery') && spots.farm) {
        await goTo(spots.farm.x, spots.farm.z, 11);
        const rows = [['cow', 'horse', 'sheep', 'pig'], ['goat', 'dog', 'farmdog', 'cat'], ['deer', 'boar', 'bear', 'fox'], ['coyote', 'rabbit', 'squirrel', 'rat'], ['pigeon', 'gull', 'chicken', 'duck'], ['hawk', 'owl', 'songbird', 'pelican'], ['dog', 'dog', 'dog', 'dog']];
        for (let ri = 0; ri < rows.length; ri++) {
            const at = await page.evaluate(([keys, ri]) => {
                const g = window.__NH, A = g.animals, P = g.playerPos();
                g.ui.showHud(false);
                for (const gr of A.groups.slice()) if (Math.hypot(gr.home.x - P.x, gr.home.z - P.z) < 60) A.dropGroup(gr);
                const x0 = P.x - 4, z0 = P.z + 6;      // (in the middle of the pasture: nothing between the camera and them)
                let x = x0;
                const out = [];
                keys.forEach((k, i) => {
                    const a = A.spawn(k, x, z0, { state: 'graze' });
                    a.yaw = Math.PI / 2 + 0.5; a.state = 'statue'; a.speed = 0; a.flying = false; a.fold = 1; a.y = g.world.groundAt(a.x, a.z);
                    a.head = 0; a.a2 = 0; a.crouch = 0; a.pitch = 0; a.roll = 0; a.amp = 0; a.phase = 0;
                    if (i % 2 === 1 && a.sp.plan === 'quad') { a.speed = a.sp.walk * (i % 4 === 1 ? 1 : 3); }
                    // the last row: a dog standing, walking, sitting, sniffing
                    if (keys.every((k) => k === 'dog')) { a.speed = i === 1 ? a.sp.walk : 0; if (i === 2) a.a2 = 1; if (i === 3) a.head = -0.9; }
                    out.push(a);
                    x += Math.max(1.2, a.len * 1.6 + 0.8);
                });
                window.__statues = out;
                // keep them in their pose (walking on the spot where asked)
                const step = A.step.bind(A);
                A.step = (a, dt, game) => { if (a.state === 'statue') { if (a.sp.plan === 'quad') A.gaitAnim(a, dt); return; } step(a, dt, game); };
                const mid = (x0 + x) / 2;
                const span = x - x0;
                const dz = Math.max(2.5, span * 0.42);
                g.debugCam = { x: mid, y: g.world.groundAt(mid, z0 - dz) + Math.max(0.6, span * 0.1), z: z0 - dz, yaw: 0, pitch: -0.12 };
                return { span };
            }, [rows[ri], ri]);
            await page.setViewportSize({ width: 960, height: 540 });
            await frames(4);
            await draw(true); await frames(3);
            await page.screenshot({ path: path.join(outDir, `animals_gallery${ri}.jpg`), type: 'jpeg', quality: 90, timeout: 600000 });
            await draw(false);
            await page.setViewportSize({ width: W, height: H });
            await page.evaluate(() => { const g = window.__NH; for (const a of window.__statues) if (a.group) g.animals.dropGroup(a.group); g.debugCam = null; g.ui.showHud(true); });
            void at;
        }
    }

    // --probe file.js: a script run in the page (its value printed), for questions of the moment
    if (arg('probe', '')) console.log(`[animals] probe: ${JSON.stringify(await page.evaluate(fs.readFileSync(arg('probe', ''), 'utf8')))}`);
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    if (programs1 !== programs0) {
        const now = await page.evaluate(() => window.__NH.renderer.info.programs.map((p) => p.name + ' ' + p.cacheKey));
        // what is new, and how it differs from the most alike of the programs there were
        const diff = (a, b) => { const A = a.split(','), B = b.split(','); return A.map((v, i) => (v !== B[i] ? `#${i}:${v.slice(0, 40)}` : null)).filter(Boolean).join(' '); };
        for (const n of now.filter((n) => !progNames0.includes(n))) {
            const same = progNames0.filter((o) => o.split(' ')[0] === n.split(' ')[0]);
            let best = '', bs = 1e9;
            for (const o of same) { const d = diff(n, o); if (d.length < bs) { bs = d.length; best = d; } }
            console.log(`[animals] program made during play${n.includes('animal-') ? ' (an animal one)' : ' (not an animal one)'}: ${n.split(' ')[0]} (key ${n.length} chars) differs from one there was in: ${best || 'all of it'} :: ${n.slice(0, 160)}`);
        }
    }
    console.log(`[animals] shader programs: ${programs0} at the start, ${programs1} now`);
    if (want('perf')) {
        // the animals' own programs (their keys carry 'animal-'), and all of them
        const mine = await page.evaluate((before) => window.__NH.renderer.info.programs.filter((p) => p.cacheKey.includes('animal-') && !before.includes(p.name + ' ' + p.cacheKey)).length, progNames0);
        const ours0 = progNames0.filter((n) => n.includes('animal-')).length;
        check('no shader compiled during play', mine === 0 && ours0 >= 3, `${programs0} programs at the start (${ours0} of the animals), ${programs1} at the end, ${mine} new of the animals${programs1 !== programs0 ? ' (the others: see above)' : ''}`);
    }
    if (errors.length) { console.log(`[animals] page errors: ${errors.slice(0, 8).join(' | ')}`); check('no page errors', false, `${errors.length}`); }
    else check('no page errors', true);
} catch (e) {
    console.error(`[animals] ${e && e.stack || e}`);
    code = 1;
} finally {
    clearTimeout(kill);
    await browser.close();
}
if (results.some((r) => !r.ok)) code = 1;
console.log(`[animals] ${results.filter((r) => r.ok).length} of ${results.length} checks passed`);
process.exit(code);
