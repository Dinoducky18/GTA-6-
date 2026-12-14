// (round 30, details) Before/after pictures of the small things (store shelves, drinks fridges, the counter, a car's
// cabin, a street, a petrol station, a fast-food place) and the frame time at those views. No pass or fail; exit 1 on
// a page error.
//   NH_HTML=<file> timeout 3000 node web/test/r30details.mjs --tag before|after [--out web/test/shots/r30details]
//        [--w 1280 --h 720] [--shots 0|1] [--perf 0|1] [--pw 640 --ph 360] [--frames 40] [--views a,b,c]
// Views (found by rule round the player's start, so every edition has them):
//   street    the pavement of the road by the store, looking along it
//   front     the store's front from 9 m across the pavement
//   inside    the store from just inside its door
//   shelf     1.5 m from a shelf aisle, close up
//   fridge    1.6 m from the drinks fridges
//   counter   the till from 3.5 m
//   car       a parked car's cabin from the driver's head, looking at the passenger seat and footwell
//   gas       the nearest petrol station from 22 m
//   food      the nearest fast-food place from 14 m
//   wide      the block from 40 m up
// Perf: the same views (not the ones inside) in a small window, the frame-to-frame time over --frames frames.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const ed = /Mini/.test(html) ? 'mini' : /Light/.test(html) ? 'light' : 'full';
const out = path.resolve(arg('out', path.join(here, 'shots', 'r30details')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), W = +arg('w', 1280), H = +arg('h', 720);
const doShots = arg('shots', '1') !== '0', doPerf = arg('perf', '1') !== '0';
const PW = +arg('pw', 640), PH = +arg('ph', 360), NF = +arg('frames', 40);
const HOUR = { day: 13, night: 22.5 };
const only = arg('views', 'street,front,inside,shelf,fridge,counter,car,gas,food,wide,furn').split(',');
const NIGHT = ['street', 'front', 'gas', 'food'];
const INDOOR = ['inside', 'shelf', 'fridge', 'counter', 'furn'];
const errors = [];
const log = (m) => console.log(`[r30details] ${m}`);

async function open(w, h) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(SEED, {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) g.miniGuard.hold(0); g.settings.dayMinutes = 100000; if (g.police) g.police.wanted = 0; });
    await page.waitForTimeout(3000);
    // the stores: a convenience-type store (the shelves), a petrol station and a fast-food place, nearest first
    const site = await page.evaluate(() => {
        const g = window.__NH, P = g.playerPos(), sites = (g.stores && g.stores.sites) || [];
        const near = (ok) => { let best = null; for (const s of sites) { if (!ok(s)) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < (ok.far || 1500) && (!best || d < best.d)) best = { s, d }; } return best; };
        const kindOf = (s) => (s.chainDef && s.chainDef.kind) || s.kind || '';
        const shop = near((s) => /seveneleven|wawa|cvs|walgreens|publix/.test(s.chain || '')) || near((s) => !/fuel|food|coffee/.test(kindOf(s)));
        const gasOk = (s) => /shell|chevron|exxon|bp|marathon|texaco/.test(s.chain || ''); gasOk.far = 6000; const gas = near(gasOk);
        const food = near((s) => /mcdonalds|tacobell|chickfila|burgerking|wendys|subway|kfc/.test(s.chain || ''));
        window.__sites = { shop: shop && shop.s, gas: gas && gas.s, food: food && food.s };
        if (!shop) return null;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
        const s = shop.s;
        window.__site = s;
        g.player.place(s.x + 4, g.world.groundAt(s.x + 4, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0);
        return { name: s.name, chain: s.chain, d: Math.round(shop.d), gas: gas && gas.s.name, food: food && food.s.name };
    });
    if (site) {
        await page.waitForFunction(() => { const s = window.__site; return !!s.place || !!s.noPlace || (s.tries || 0) >= 4; }, null, { polling: 300, timeout: 300000 }).catch(() => {});
        await page.evaluate(() => { const g = window.__NH, s = window.__site; g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); });
        await page.waitForTimeout(4000);
        await page.evaluate(() => { const g = window.__NH, s = window.__site, d = s.place && s.place.door; if (!d) return; const x = d.x - d.nx * 2.2, z = d.z - d.nz * 2.2; g.player.place(x, (s.y != null ? s.y - 0.1 : g.world.groundAt(x, z)) + 0.1, z, 0); g.player.vel.set(0, 0, 0); });
        await page.waitForFunction(() => { const g = window.__NH, s = window.__site, o = s.place && g.interiors.open.get(s.place.id); return !s.place || (o && o.floors && o.floors.get(0) && !o.job); }, null, { polling: 500, timeout: 120000 }).catch(() => {});
        await page.waitForTimeout(2000);
    }
    log(`${ed}: ${site ? `store ${site.name} (${site.chain}) ${site.d} m from the start; petrol ${site.gas}; food ${site.food}` : 'no store'}`);
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, s = window.__site, V = [];
        const gy = (x, z) => (plan.heightAt ? plan.heightAt(x, z) : w.groundAt(x, z));
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const P = s ? { x: s.x, z: s.z } : g.playerPos();
        const nr = plan.nearestRoad(P.x, P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
        const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
        const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
        look('street', x - dx * 6 - dz * 5, gy(x, z) + 1.8, z - dz * 6 + dx * 5, x + dx * 120, gy(x, z) + 8, z + dz * 120);
        if (s) {
            const p = s.place, d = p && p.door;
            const nx = d ? d.nx : Math.sin(s.yaw || 0), nz = d ? d.nz : Math.cos(s.yaw || 0), bx = d ? d.x : s.x, bz = d ? d.z : s.z;
            const sy = s.y != null ? s.y - 0.1 : gy(bx, bz);
            look('front', bx + nx * 9 + nz * 3, sy + 1.7, bz + nz * 9 - nx * 3, bx, sy + 1.8, bz);
            const iy = s.y != null ? s.y - 0.1 : g.player.pos.y;
            look('inside', bx - nx * 0.7 + nz * 0.8, iy + 1.65, bz - nz * 0.7 - nx * 0.8, bx - nx * 10 - nz * 2.5, iy + 0.9, bz - nz * 10 + nx * 2.5);
            const o = p && g.interiors.open.get(p.id), F = o && o.floors && o.floors.get(0), items = (F && F.items) || [];
            const nearest = (re) => items.filter((it) => re.test(it.t)).sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
            const front = (it, dist, h, th) => { const fx = Math.sin(it.rot || 0), fz = Math.cos(it.rot || 0); look(it.__v, it.x + fx * dist + fz * 0.4, (it.y ?? iy) + h, it.z + fz * dist - fx * 0.4, it.x, (it.y ?? iy) + th, it.z); };
            const gd = nearest(/^gondola/); if (gd) { gd.__v = 'shelf'; front(gd, 1.5, 1.45, 0.75); delete gd.__v; }
            const co = nearest(/^cooler/); if (co) { co.__v = 'fridge'; front(co, 1.7, 1.6, 1.05); delete co.__v; }
            const tl = g.interiors && g.interiors.tillsNear ? g.interiors.tillsNear(bx, bz, 30) : [];
            if (tl.length) {
                const t0 = tl.sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
                let ux = bx - t0.x, uz = bz - t0.z; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q;
                look('counter', t0.x + ux * 3.5, iy + 1.65, t0.z + uz * 3.5, t0.x, iy + 1.1, t0.z);
            }
        }
        // (no petrol chain among the stores near: the nearest petrol station the land has built, world/lots_county.js)
        if (!window.__sites.gas) {
            let best = null;
            for (const ch of (g.world.city && g.world.city.live ? g.world.city.live.values() : [])) for (const b of (ch.landmarks && ch.landmarks.petrol) || []) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (!best || d < best.d) best = { d, b }; }
            if (best) window.__sites.gas = { x: best.b.x, z: best.b.z, yaw: 0.6, name: 'petrol station' };
        }
        for (const [name, k, dist, hh] of [['gas', 'gas', 15, 1.8], ['food', 'food', 14, 2.2]]) {
            const t = window.__sites[k]; if (!t) continue;
            const d = t.place && t.place.door, nx = d ? d.nx : Math.sin(t.yaw || 0), nz = d ? d.nz : Math.cos(t.yaw || 0), bx = d ? d.x : t.x, bz = d ? d.z : t.z;
            const ty = gy(bx + nx * dist, bz + nz * dist);
            look(name, bx + nx * dist + nz * 4, ty + hh, bz + nz * dist - nx * 4, bx, ty + 2.4, bz);
        }
        // furniture close up: the nearest chair, table, desk, sofa, bed or television in any open building (round 30, real parts)
        {
            let best = null;
            for (const o of (g.interiors && g.interiors.open ? g.interiors.open.values() : [])) for (const F of (o.floors ? o.floors.values() : [])) for (const it of F.items || []) {
                if (!/^(officechair|desk|sofa|bed|chair|table|tv|stool|armchair|counter|fridge)$/.test(it.t)) continue;
                const d = Math.hypot(it.x - P.x, it.z - P.z) + (it.t === 'officechair' || it.t === 'desk' ? 0 : 40);
                if (!best || d < best.d) best = { d, it };
            }
            if (best) { const it = best.it, fx = Math.sin(it.rot || 0), fz = Math.cos(it.rot || 0), y = it.y ?? 0; look('furn', it.x + fx * 1.6 + fz * 0.7, y + 1.35, it.z + fz * 1.6 - fx * 0.7, it.x, y + 0.5, it.z); }
        }
        look('wide', x - dx * 50 - dz * 30, gy(x, z) + 40, z - dz * 50 + dx * 30, x + dx * 60, gy(x, z), z + dz * 60);
        // the car: a saloon parked on the road by the store; its things are one of its variations (Math.random held)
        if (g.spawnCar) {
            const cx = x + dz * 3, cz = z - dx * 3, yaw = Math.atan2(dx, dz);
            const keep = Math.random; let k = 7; Math.random = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
            let car = null;
            try { car = g.spawnCar('saloon', cx, cz, yaw, { paint: 0x2a4a7a }); } catch (err) { car = null; }
            Math.random = keep;
            if (car && car.body && car.model && car.model.points && car.model.points.seats) {
                window.__car = car;
                const s0 = car.model.points.seats[0], s1 = car.model.points.seats[1] || s0;
                car.body.updateMatrixWorld(true);
                const eye = car.body.position.clone().set(s0.x, s0.y + 0.62, s0.z - 0.12); car.body.localToWorld(eye);
                const at = car.body.position.clone().set(s1.x, s1.y - 0.15, s1.z + 0.25); car.body.localToWorld(at);
                V.push({ name: 'car', x: eye.x, y: eye.y, z: eye.z, yaw: Math.atan2(at.x - eye.x, at.z - eye.z), pitch: Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z)), px: at.x, pz: at.z, car: true });
            }
        }
        return V;
    });
    return { browser, page, V: V.filter((v) => only.includes(v.name)), site };
}
const setView = (page, v, h) => page.evaluate(([v, h]) => {
    const g = window.__NH; g.hour = h;
    const car = v.car && window.__car;
    if (car) {
        // (the car's place now, after it has settled: the driver's head, looking at the passenger seat and footwell)
        g.scene.updateMatrixWorld(true);
        const s0 = car.model.points.seats[0], s1 = car.model.points.seats[1] || s0;
        const eye = car.body.position.clone().set(s0.x * 0.6, s0.y + 0.75, s0.z - 0.05); car.body.localToWorld(eye);
        const at = car.body.position.clone().set(s1.x, s1.y - 0.2, s1.z + 0.35); car.body.localToWorld(at);
        Object.assign(v, { x: eye.x, y: eye.y, z: eye.z, yaw: Math.atan2(at.x - eye.x, at.z - eye.z), pitch: Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z)), px: at.x, pz: at.z });
    }
    g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch };
    if (g.world.focus) g.world.focus(v.px, v.pz);
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
}, [v, h]);
const frameTimes = (page, n) => page.evaluate((n) => new Promise((res) => {
    const L = []; let last = 0;
    const f = (t) => { if (last) L.push(t - last); last = t; if (L.length < n) requestAnimationFrame(f); else res(L); };
    requestAnimationFrame(f);
}), n);
const info = (page) => page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length }; });

const result = { html: path.basename(html), edition: ed, tag, perf: {}, views: {} };
let code = 0;
try {
    if (doShots) {
        const { browser, page, V } = await open(W, H);
        for (const c of ['day', 'night']) for (const v of V) {
            if (c === 'night' && !NIGHT.includes(v.name)) continue;
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(INDOOR.includes(v.name) ? 9000 : 7000);
            await page.evaluate((h) => { window.__NH.hour = h; }, HOUR[c]);
            await page.waitForTimeout(1500);
            const f = `${ed}_${v.name}_${c}_${tag}.jpg`;
            await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 86 });
            log(f);
        }
        await browser.close();
    }
    if (doPerf) {
        const { browser, page, V } = await open(PW, PH);
        const all = [];
        for (const c of ['day', 'night']) for (const v of V) {
            if (c === 'night' && !NIGHT.includes(v.name)) continue;
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(4000);
            await frameTimes(page, 6);
            const L = await frameTimes(page, NF);
            const S = [...L].sort((a, b) => a - b);
            const r = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), ...(await info(page)) };
            result.perf[`${v.name}_${c}`] = r; all.push(...L);
            log(`perf ${v.name} ${c}: median ${r.median} ms, 90% ${r.p90} ms, worst ${r.worst} ms, ${r.calls} draws, ${r.tris} triangles`);
        }
        const S = all.sort((a, b) => a - b);
        result.perf.all = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), frames: S.length };
        result.info = await info(page);
        result.heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
        log(`perf all: ${JSON.stringify(result.perf.all)} ${JSON.stringify(result.info)} heap ${result.heap} MB`);
        await browser.close();
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); code = 1; }
if (errors.length) { log(`page errors (${errors.length}): ${errors.slice(0, 6).join(' | ')}`); code = 1; }
const jf = arg('json', path.join(out, `perf_${ed}_${tag}.json`));
fs.writeFileSync(jf, JSON.stringify(result, null, 1));
process.exit(code);
