// (round 28, world) Before/after pictures of the same streets, shop fronts and stores, by day and at night, and the
// frame time at those views. No pass or fail; exit 1 on a page error.
//   NH_HTML=<file> timeout 3000 node web/test/r28world.mjs --tag before|after [--out web/test/shots/r28world]
//        [--w 1280 --h 720] [--shots 0|1] [--perf 0|1] [--pw 640 --ph 360] [--frames 40] [--json file]
// Views (found by rule round the player's start, so every edition has them):
//   street  the pavement of the nearest road, looking along it
//   shops   the nearest building with a shop on its ground floor, from 10 m across the pavement
//   store   the nearest real store (game/stores.js) from 13 m, the camera on its door
//   inside  the same store from just inside its door, looking in
//   wide    the block from 40 m up
// Perf: the same views in a small window, the frame-to-frame time over --frames frames: median and worst.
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
const out = path.resolve(arg('out', path.join(here, 'shots', 'r28world')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), W = +arg('w', 1280), H = +arg('h', 720);
const doShots = arg('shots', '1') !== '0', doPerf = arg('perf', '1') !== '0';
const PW = +arg('pw', 640), PH = +arg('ph', 360), NF = +arg('frames', 40);
const HOUR = { day: 13, night: 22.5 };
const only = arg('views', 'street,shops,shopnear,store,inside,counter,wide').split(',');
const errors = [];
const log = (m) => console.log(`[r28world] ${m}`);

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
    // the store: the nearest real store to the start; the player walks to its door so that its building takes it and opens
    const site = await page.evaluate(() => {
        const g = window.__NH, P = g.playerPos();
        let best = null;
        for (const s of (g.stores && g.stores.sites) || []) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < 900 && (!best || d < best.d)) best = { s, d }; }
        if (!best) return null;
        window.__site = best.s;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
        g.player.place(best.s.x + 4, g.world.groundAt(best.s.x + 4, best.s.z, 500) + 0.05, best.s.z, 0); g.player.vel.set(0, 0, 0);
        return { name: best.s.name, chain: best.s.chain, d: Math.round(best.d) };
    });
    if (site) {
        await page.waitForFunction(() => { const s = window.__site; return !!s.place || !!s.noPlace || (s.tries || 0) >= 4; }, null, { polling: 300, timeout: 300000 }).catch(() => {});
        await page.evaluate(() => { const g = window.__NH, s = window.__site; g.player.place(s.x, g.world.groundAt(s.x, s.z, 500) + 0.05, s.z, 0); g.player.vel.set(0, 0, 0); });
        await page.waitForTimeout(4000);
        // the player steps in through the door, so that the store is opened and furnished round them
        await page.evaluate(() => { const g = window.__NH, s = window.__site, d = s.place && s.place.door; if (!d) return; const x = d.x - d.nx * 2.2, z = d.z - d.nz * 2.2; g.player.place(x, (s.y != null ? s.y - 0.1 : g.world.groundAt(x, z)) + 0.1, z, 0); g.player.vel.set(0, 0, 0); });
        await page.waitForFunction(() => { const g = window.__NH, s = window.__site, o = s.place && g.interiors.open.get(s.place.id); return !s.place || (o && o.floors && o.floors.get(0) && !o.job); }, null, { polling: 500, timeout: 120000 }).catch(() => log('the store was not furnished in time'));
        await page.waitForTimeout(2000);
    }
    log(`${ed}: store ${site ? `${site.name} (${site.chain}) ${site.d} m from the start` : 'none'}`);
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, s = window.__site, V = [];
        const gy = (x, z) => (plan.heightAt ? plan.heightAt(x, z) : w.groundAt(x, z));      // (the land, not a roof)
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const P = s ? { x: s.x, z: s.z } : g.playerPos();
        const nr = plan.nearestRoad(P.x, P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
        const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
        const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
        look('street', x - dx * 6 - dz * 5, gy(x, z) + 1.8, z - dz * 6 + dx * 5, x + dx * 120, gy(x, z) + 8, z + dz * 120);
        // the nearest building with shops on its ground floor
        let sb = null;
        for (const b of w.content.boxes) if ((b.flags & 1) && b.w > 7 && b.d > 7) { const d = Math.hypot(b.x - P.x, b.z - P.z) + (b.h > 40 ? 60 : 0); if (d > 25 && (!sb || d < sb.d)) sb = { b, d }; }
        if (sb) {
            const b = sb.b, r = plan.nearestRoad(b.x, b.z, 300);
            let ux = 0, uz = 1; if (r) { ux = r.x - b.x; uz = r.z - b.z; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q; }
            if (Math.abs(ux) > Math.abs(uz)) { ux = Math.sign(ux); uz = 0; } else { uz = Math.sign(uz); ux = 0; }
            const half = ux ? b.w / 2 : b.d / 2, cx = b.x + ux * (half + 10) + uz * 3, cz = b.z + uz * (half + 10) - ux * 3;
            look('shops', cx, gy(cx, cz) + 1.7, cz, b.x + ux * half, b.y0 + b.bury + 2.6, b.z + uz * half);
            const nx2 = b.x + ux * (half + 4.5) + uz * 1.5, nz2 = b.z + uz * (half + 4.5) - ux * 1.5;
            look('shopnear', nx2, gy(nx2, nz2) + 1.7, nz2, b.x + ux * half - uz * 1.5, b.y0 + b.bury + 1.6, b.z + uz * half + ux * 1.5);
        }
        if (s) {
            const p = s.place, d = p && p.door;
            const nx = d ? d.nx : Math.sin(s.yaw || 0), nz = d ? d.nz : Math.cos(s.yaw || 0), bx = d ? d.x : s.x, bz = d ? d.z : s.z;
            const sy = s.y != null ? s.y - 0.1 : gy(bx, bz);
            look('store', bx + nx * 13 + nz * 2, sy + 2.0, bz + nz * 13 - nx * 2, bx, sy + 2.4, bz);
            const iy = s.y != null ? s.y - 0.1 : g.player.pos.y;
            // the counter: the camera 4 m from the till, towards the door, looking at it
            const tl = g.interiors && g.interiors.tillsNear ? g.interiors.tillsNear(bx, bz, 30) : [];
            if (tl.length) {
                const t0 = tl.sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
                let ux = bx - t0.x, uz = bz - t0.z; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q;
                look('counter', t0.x + ux * 4, iy + 1.7, t0.z + uz * 4, t0.x, iy + 1.3, t0.z);
            }
            look('inside', bx - nx * 0.7 + nz * 0.8, iy + 1.65, bz - nz * 0.7 - nx * 0.8, bx - nx * 10 - nz * 2.5, iy + 0.9, bz - nz * 10 + nx * 2.5);
        }
        look('wide', x - dx * 50 - dz * 30, gy(x, z) + 40, z - dz * 50 + dx * 30, x + dx * 60, gy(x, z), z + dz * 60);
        return V;
    });
    return { browser, page, V: V.filter((v) => only.includes(v.name)), site };
}
const setView = (page, v, h) => page.evaluate(([v, h]) => {
    const g = window.__NH; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch };
    if (g.world.focus) g.world.focus(v.px, v.pz);
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
}, [v, h]);
const frameTimes = (page, n) => page.evaluate((n) => new Promise((res) => {
    const L = []; let last = 0;
    const f = (t) => { if (last) L.push(t - last); last = t; if (L.length < n) requestAnimationFrame(f); else res(L); };
    requestAnimationFrame(f);
}), n);

const result = { html: path.basename(html), edition: ed, tag, perf: {} };
let code = 0;
try {
    if (doShots) {
        const { browser, page, V } = await open(W, H);
        for (const c of ['day', 'night']) for (const v of V) {
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(v.name === 'inside' || v.name === 'counter' ? 9000 : 7000);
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
            if (v.name === 'inside' || v.name === 'counter') continue;
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(4000);
            await frameTimes(page, 6);
            const L = await frameTimes(page, NF);
            const S = [...L].sort((a, b) => a - b);
            const r = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1) };
            result.perf[`${v.name}_${c}`] = r; all.push(...L);
            log(`perf ${v.name} ${c}: median ${r.median} ms, 90% ${r.p90} ms, worst ${r.worst} ms`);
        }
        const S = all.sort((a, b) => a - b);
        result.perf.all = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), frames: S.length };
        result.info = await page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, programs: i.programs.length, textures: i.memory.textures, geometries: i.memory.geometries }; });
        log(`perf all: ${JSON.stringify(result.perf.all)} ${JSON.stringify(result.info)}`);
        await browser.close();
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); code = 1; }
if (errors.length) { log(`page errors (${errors.length}): ${errors.slice(0, 6).join(' | ')}`); code = 1; }
const jf = arg('json', path.join(out, `perf_${ed}_${tag}.json`));
fs.writeFileSync(jf, JSON.stringify(result, null, 1));
process.exit(code);
