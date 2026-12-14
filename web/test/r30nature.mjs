// (round 30, nature) Before/after pictures of the ground-level outdoors (roads, pavements, trees and planting, the
// shore), by day, at night and in the rain, and the frame time at those views. No pass or fail; exit 1 on a page error.
//   NH_HTML=<file> [NH_CITY=<id>] timeout 3000 node web/test/r30nature.mjs --tag before|after [--out web/test/shots/r30nature]
//        [--w 1280 --h 720] [--shots 0|1] [--perf 0|1] [--pw 640 --ph 360] [--frames 40] [--views road,pave,...]
// Views (found by rule round the player's start, so every edition and city has them):
//   road    standing at the kerb, 1.5 m up, looking along the nearest street (lane paint, asphalt, kerb)
//   pave    the pavement at a building's foot, looking down at it (joints, stains, weeds at the wall)
//   trees   the nearest group of trees, from 14 m (species, sway, planting)
//   shore   the nearest place where land meets open water, from 4 m up on the land (foam, wet sand, depth colour)
//   wide    the block from 40 m up
// Perf: the same views in a small window, the frame-to-frame time over --frames frames: median, 90 % and worst.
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
const city = process.env.NH_CITY || 'miami';
const ed = /Mini/.test(html) ? 'mini' : /Light/.test(html) ? 'light' : 'full';
const out = path.resolve(arg('out', path.join(here, 'shots', 'r30nature')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), W = +arg('w', 1280), H = +arg('h', 720);
const doShots = arg('shots', '1') !== '0', doPerf = arg('perf', '1') !== '0';
const PW = +arg('pw', 640), PH = +arg('ph', 360), NF = +arg('frames', 40);
const COND = { day: [13, 'clear'], night: [22.5, 'clear'], rain: [15, 'rain'] };
const conds = arg('conds', 'day,night,rain').split(',');
const only = arg('views', 'road,pave,trees,shore,wide').split(',');
const errors = [];
const log = (m) => console.log(`[r30nature] ${m}`);

async function open(w, h) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.setDefaultNavigationTimeout(900000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
    await page.addInitScript(SEED, {});
    await page.goto(pathToFileURL(html).href + (city !== 'miami' ? `?city=${city}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) g.miniGuard.hold(0); g.settings.dayMinutes = 100000; if (g.police) g.police.wanted = 0; });
    await page.waitForTimeout(3000);
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, V = [];
        const gy = (x, z) => (plan.heightAt ? plan.heightAt(x, z) : w.groundAt(x, z));
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const P = g.playerPos();
        if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); }
        const nr = plan.nearestRoad(P.x, P.z, 300); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
        const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
        const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
        const hw = e && e.width ? e.width / 2 : 5;
        look('road', x - dz * (hw + 0.6), gy(x, z) + 1.5, z + dx * (hw + 0.6), x + dx * 45, gy(x, z) - 1, z + dz * 45);
        // the pavement at the foot of the nearest building that stands by a road
        let sb = null;
        for (const b of w.content.boxes || []) if (b.w > 6 && b.d > 6 && b.h < 60) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (d > 15 && (!sb || d < sb.d)) sb = { b, d }; }
        if (sb) {
            const b = sb.b, r = plan.nearestRoad(b.x, b.z, 300);
            let ux = 0, uz = 1; if (r) { ux = r.x - b.x; uz = r.z - b.z; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q; }
            if (Math.abs(ux) > Math.abs(uz)) { ux = Math.sign(ux); uz = 0; } else { uz = Math.sign(uz); ux = 0; }
            const half = ux ? b.w / 2 : b.d / 2, cx = b.x + ux * (half + 3.2) + uz * 3, cz = b.z + uz * (half + 3.2) - ux * 3;
            look('pave', cx, gy(cx, cz) + 1.7, cz, b.x + ux * (half + 0.3) - uz * 2, gy(cx, cz), b.z + uz * (half + 0.3) + ux * 2);
        }
        // the nearest clump of trees (the most trees within 20 m of one, among those within 600 m)
        const T = (w.content.trees || []).filter((t) => Math.hypot(t.x - P.x, t.z - P.z) < 600);
        let bt = null;
        for (let i = 0; i < T.length; i += Math.max(1, T.length >> 9)) { let n = 0; for (const u of T) if (Math.abs(u.x - T[i].x) < 20 && Math.abs(u.z - T[i].z) < 20) n++; if (!bt || n > bt.n) bt = { t: T[i], n }; }
        if (bt) { const t = bt.t; look('trees', t.x + 12, gy(t.x + 12, t.z + 7) + 2.2, t.z + 7, t.x, t.y + 4, t.z); }
        // the shore: the first point, outwards from the start, where land (> 0.8 m) gives way to water (< -2 m) within 30 m
        let sh = null;
        for (let r = 60; r < 7000 && !sh; r += 50) for (let a = 0; a < 36 && !sh; a++) {
            const ca = Math.cos(a * 0.1745), sa = Math.sin(a * 0.1745), x0 = P.x + ca * r, z0 = P.z + sa * r, h0 = gy(x0, z0);
            if (h0 > 0.3 && h0 < 8 && gy(x0 + ca * 40, z0 + sa * 40) < -0.8 && gy(x0 + ca * 100, z0 + sa * 100) < -1.5) sh = { x0, z0, ca, sa };
        }
        window.__shore = sh;
        if (sh) look('shore', sh.x0 - sh.ca * 6 - sh.sa * 10, gy(sh.x0, sh.z0) + 4, sh.z0 - sh.sa * 6 + sh.ca * 10, sh.x0 + sh.ca * 40 + sh.sa * 10, 0, sh.z0 + sh.sa * 40 - sh.ca * 10);
        look('wide', x - dx * 50 - dz * 30, gy(x, z) + 40, z - dz * 50 + dx * 30, x + dx * 60, gy(x, z), z + dz * 60);
        return V;
    });
    return { browser, page, V: V.filter((v) => only.includes(v.name)) };
}
const setView = (page, v, c) => page.evaluate(([v, h, wx]) => {
    const g = window.__NH, w = g.world; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch };
    if (w.focus) w.focus(v.px, v.pz);
    if (w.weather && w.weather.applied !== wx) { w.weather.setting = wx; w.weather.set(wx, true); if (wx === 'clear') w.weather.wet = 0; }
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
}, [v, COND[c][0], COND[c][1]]);
const frameTimes = (page, n) => page.evaluate((n) => new Promise((res) => {
    const L = []; let last = 0;
    const f = (t) => { if (last) L.push(t - last); last = t; if (L.length < n) requestAnimationFrame(f); else res(L); };
    requestAnimationFrame(f);
}), n);

const result = { html: path.basename(html), edition: ed, city, tag, perf: {} };
let code = 0;
try {
    if (doShots) {
        const { browser, page, V } = await open(W, H);
        log(`${ed} ${city}: views ${V.map((v) => v.name).join(', ')}`);
        log('state ' + JSON.stringify(await page.evaluate(() => { const g = window.__NH, c = g.world.city; return { quality: g.settings.quality, q: c.quality && c.quality.name, nature: c.nature ? c.nature.stats() : null, street: c.street ? c.street.stats() : null, decals: g.post && g.post.decals ? g.post.decals.stats() : null }; })));
        for (const c of conds) for (const v of V) {
            await setView(page, v, c);
            await page.waitForTimeout(7000);
            await page.evaluate((h) => { window.__NH.hour = h; }, COND[c][0]);
            await page.waitForTimeout(1500);
            const f = `${ed}_${city}_${v.name}_${c}_${tag}.jpg`;
            await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 86 });
            log(f);
        }
        await browser.close();
    }
    if (doPerf) {
        const { browser, page, V } = await open(PW, PH);
        const all = [];
        let calls = 0, tris = 0, n = 0;
        for (const c of conds) for (const v of V) {
            await setView(page, v, c);
            await page.waitForTimeout(4000);
            await frameTimes(page, 6);
            const L = await frameTimes(page, NF);
            const S = [...L].sort((a, b) => a - b);
            const i = await page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, tris: i.render.triangles }; });
            calls += i.calls; tris += i.tris; n++;
            const r = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), ...i };
            result.perf[`${v.name}_${c}`] = r; all.push(...L);
            log(`perf ${v.name} ${c}: median ${r.median} ms, 90% ${r.p90} ms, worst ${r.worst} ms, ${i.calls} calls, ${i.tris} tris`);
        }
        const S = all.sort((a, b) => a - b);
        result.perf.all = { median: +S[S.length >> 1].toFixed(1), worst: +S[S.length - 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), frames: S.length, avgCalls: Math.round(calls / n), avgTris: Math.round(tris / n) };
        result.info = await page.evaluate(() => {
            const i = window.__NH.renderer.info, m = performance.memory;
            return { programs: i.programs.length, textures: i.memory.textures, geometries: i.memory.geometries, heapMB: m ? Math.round(m.usedJSHeapSize / 1e6) : -1 };
        });
        log(`perf all: ${JSON.stringify(result.perf.all)} ${JSON.stringify(result.info)}`);
        await browser.close();
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); code = 1; }
if (errors.length) { log(`page errors (${errors.length}): ${errors.slice(0, 6).join(' | ')}`); code = 1; }
const jf = arg('json', path.join(out, `perf_${ed}_${city}_${tag}.json`));
if (doPerf) fs.writeFileSync(jf, JSON.stringify(result, null, 1));      // (a pictures-only run leaves the timings as they are)
process.exit(code);
