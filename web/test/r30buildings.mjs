// (round 30, buildings) Before/after pictures of building fronts, side walls and roofs in a city, by day and at night,
// and the frame time, draw calls, triangles and graphics memory at those views. No pass or fail; exit 1 on a page error.
//   NH_HTML=<file> [NH_CITY=miami|newyork|atlanta|losangeles|lasvegas|houston] timeout 3000 node web/test/r30buildings.mjs
//        --tag before|after [--out web/test/shots/r30buildings] [--quality high] [--w 1280 --h 720] [--shots 0|1]
//        [--perf 0|1] [--pw 640 --ph 360] [--frames 40] [--views facade,oblique,side,roof,street]
// Views (found by rule round the player's start, so every edition and city has them):
//   facade   the nearest building of four storeys or more with windows in its walls, from 14 m across the street
//   oblique  the same front from 3 m out, looking along it (the depth of sills, frames, ledges)
//   side     the nearest brick or render building's side wall from 12 m (fire escapes, downpipes, AC units)
//   roof     a block from 30 m above the roofs, looking down (water tanks, HVAC, stair houses, parapets)
//   street   the pavement of the nearest road, looking along it
// Perf: the same views in a small window, the frame-to-frame time over --frames frames: median, 90 % and worst; the draw
// calls and triangles of the last frame at each view; the graphics memory ledger (render/gpumem.js) at the end.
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
const out = path.resolve(arg('out', path.join(here, 'shots', 'r30buildings')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), W = +arg('w', 1280), H = +arg('h', 720), Q = arg('quality', 'high');
const doShots = arg('shots', '1') !== '0', doPerf = arg('perf', '1') !== '0';
const doCount = arg('count', '1') !== '0';
const PW = +arg('pw', 640), PH = +arg('ph', 360), NF = +arg('frames', 40);
const HOUR = { day: 15.5, night: 22.5 };
const only = arg('views', 'facade,oblique,side,roof,street').split(',');
const errors = [];
const log = (m) => console.log(`[r30buildings] ${m}`);
const PRESET = {
    low: { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 700 },
    medium: { quality: 'medium', resScale: 0.8, shadows: true, drawDistance: 1000 },
    high: { quality: 'high', resScale: 1, shadows: true, drawDistance: 1400 },
};

async function open(w, h) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.setDefaultNavigationTimeout(600000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(SEED, {});
    if (ed !== 'mini') {
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) { name = String(gl.getParameter(gl.RENDERER) || ''); const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
                s.device = { v: s.dv, raw: name, name, kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
                s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
                for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
                for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
            } catch (e) { /* no storage */ }
        }, { ...PRESET[Q], dv: 1, fpsCap: 0, autoRes: false, dynRes: 'off', weather: 'clear', traffic: 0.3, people: 0.3 });
    }
    await page.goto(pathToFileURL(html).href + (city !== 'miami' ? `?city=${city}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; g.tuner.cap = () => 0; } g.settings.fpsCap = 0; });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; if (g.miniGuard) g.miniGuard.hold(0); g.settings.dayMinutes = 100000; if (g.settings) g.settings.weather = 'clear'; if (g.police) g.police.wanted = 0; });
    await page.waitForTimeout(3000);
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, V = [];
        const gy = (x, z) => (plan.heightAt ? plan.heightAt(x, z) : w.groundAt(x, z));
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const P = g.playerPos();
        const boxes = w.content.boxes;
        // the face of a building towards its nearest road (axis-aligned buildings only: the views are simple to aim)
        // (a building turned on the map, b.rot: kit/rules.js put() turns local (x, z) to (x c + z s, -x s + z c))
        const rotL = (b, x, z) => { const c = Math.cos(b.rot || 0), q = Math.sin(b.rot || 0); return [x * c - z * q, x * q + z * c]; };
        const rotW = (b, x, z) => { const c = Math.cos(b.rot || 0), q = Math.sin(b.rot || 0); return [x * c + z * q, -x * q + z * c]; };
        const towards = (b) => {
            const r = plan.nearestRoad(b.x, b.z, 300);
            let ux = 0, uz = 1; if (r) { ux = r.x - b.x; uz = r.z - b.z; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q; }
            [ux, uz] = rotL(b, ux, uz);
            if (Math.abs(ux) > Math.abs(uz)) { ux = Math.sign(ux); uz = 0; } else { uz = Math.sign(uz); ux = 0; }
            return [ux, uz];
        };
        // a point given in the building's own frame (metres from its middle), in the world
        const at = (b, lx, lz) => { const [wx, wz] = rotW(b, lx, lz); return [b.x + wx, b.z + wz]; };
        const WIN = new Set([2, 4, 5, 6, 7, 10, 11, 18, 27]);
        // (square to the grid first, as the first runs had it; a turned building only where there is none: New York's grid)
        const near = (ok) => { for (const turned of [false, true]) { let best = null; for (const b of boxes) { if (!!b.rot !== turned || !ok(b)) continue; const d = Math.hypot(b.x - P.x, b.z - P.z); if (d > 30 && d < 700 && (!best || d < best.d)) best = { b, d }; } if (best) return best.b; } return null; };
        const fb = near((b) => WIN.has(b.style) && b.h - b.bury >= 12 && b.h - b.bury < 45 && b.w > 10 && b.d > 10);
        if (fb) {
            const b = fb, [ux, uz] = towards(b), half = ux ? b.w / 2 : b.d / 2, along = ux ? b.d : b.w;
            const y0 = b.y0 + b.bury, [fx, fz] = at(b, ux * half, uz * half);
            const [cx, cz] = at(b, ux * (half + 14) + uz * 2, uz * (half + 14) - ux * 2);
            look('facade', cx, gy(cx, cz) + 1.7, cz, fx, y0 + 6.5, fz);
            const [ox, oz] = at(b, ux * (half + 3) - uz * (along / 2 + 1), uz * (half + 3) + ux * (along / 2 + 1));
            const [tx, tz] = at(b, ux * half + uz * along * 0.4, uz * half - ux * along * 0.4);
            look('oblique', ox, gy(ox, oz) + 1.7, oz, tx, y0 + 6, tz);
        }
        const sb = near((b) => (b.style === 4 || b.style === 5 || b.style === 6 || b.style === 27 || b.style === 18) && b.h - b.bury >= 9 && b.w > 9 && b.d > 9 && b !== fb);
        if (sb) {
            const b = sb, [ux, uz] = towards(b);
            // a side wall: the face turned a quarter from the front
            const sx = -uz, sz = ux, half = sx ? b.w / 2 : b.d / 2;
            const y0 = b.y0 + b.bury, [fx, fz] = at(b, sx * half, sz * half);
            const [cx, cz] = at(b, sx * (half + 12) + ux * 3, sz * (half + 12) + uz * 3);
            look('side', cx, gy(cx, cz) + 1.7, cz, fx, y0 + 7, fz);
        }
        const rb = fb || sb;
        if (rb) {
            const top = rb.y0 + rb.h;
            look('roof', rb.x - 34, top + 30, rb.z + 34, rb.x, top, rb.z);
        }
        const nr = plan.nearestRoad(rb ? rb.x : P.x, rb ? rb.z : P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
        const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
        const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
        look('street', x - dx * 6 - dz * 5, gy(x, z) + 1.8, z - dz * 6 + dx * 5, x + dx * 120, gy(x, z) + 10, z + dz * 120);
        return V;
    });
    return { browser, page, V: V.filter((v) => only.includes(v.name)) };
}
const setView = (page, v, h) => page.evaluate(([v, h]) => {
    const g = window.__NH; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch };
    if (g.world.focus) g.world.focus(v.px, v.pz);
    g.player.place(v.px, g.world.groundAt(v.px, v.pz, 500) + 0.05, v.pz, 0); g.player.vel.set(0, 0, 0);
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
}, [v, h]);
const frameTimes = (page, n) => page.evaluate((n) => new Promise((res) => {
    const L = []; let last = 0;
    const f = (t) => { if (last) L.push(t - last); last = t; if (L.length < n) requestAnimationFrame(f); else res(L); };
    requestAnimationFrame(f);
}), n);
const stats = (page) => page.evaluate(() => { const i = window.__NH.renderer.info; return { calls: i.render.calls, tris: i.render.triangles }; });

const result = { html: path.basename(html), edition: ed, city, quality: ed === 'mini' ? 'mini' : Q, tag, views: {}, perf: {} };
const stem = `${ed}_${city}${ed === 'mini' ? '' : `_${Q}`}`;
let code = 0;
// what stands on the streets of the chunks built round the start: props by kind (lots.js PROP numbers) and trees
const countStreet = (page) => page.evaluate(() => {
    const g = window.__NH, live = g.world.city.live, props = {}; let trees = 0, chunks = 0, parked = 0;
    for (const ch of live.values()) { const C = ch.C || ch; if (!C.props) continue; chunks++; for (const p of C.props) props[p.type] = (props[p.type] || 0) + 1; trees += (C.trees || []).length; parked += (C.parked || []).length; }
    return { chunks, trees, parked, props, total: Object.values(props).reduce((a, b) => a + b, 0) };
});
try {
    if (doCount && !doShots && !doPerf) { const { browser, page } = await open(PW, PH); result.street = await countStreet(page); log(`street: ${JSON.stringify(result.street)}`); await browser.close(); }
    if (doShots) {
        const { browser, page, V } = await open(W, H);
        result.views = Object.fromEntries(V.map((v) => [v.name, { x: Math.round(v.x), z: Math.round(v.z) }]));
        for (const c of ['day', 'night']) for (const v of V) {
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(8000);
            await page.evaluate((h) => { window.__NH.hour = h; }, HOUR[c]);
            await page.waitForTimeout(1500);
            const f = `${stem}_${v.name}_${c}_${tag}.jpg`;
            await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 86, timeout: 600000 });
            log(f);
        }
        await browser.close();
    }
    if (doPerf) {
        const { browser, page, V } = await open(PW, PH);
        const all = [];
        for (const c of ['day', 'night']) for (const v of V) {
            await setView(page, v, HOUR[c]);
            await page.waitForTimeout(5000);
            await frameTimes(page, 6);
            const L = await frameTimes(page, NF);
            const S = [...L].sort((a, b) => a - b);
            const r = { median: +S[S.length >> 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), worst: +S[S.length - 1].toFixed(1), ...(await stats(page)) };
            result.perf[`${v.name}_${c}`] = r; all.push(...L);
            log(`perf ${v.name} ${c}: median ${r.median} ms, 90% ${r.p90} ms, worst ${r.worst} ms, ${r.calls} calls, ${r.tris} triangles`);
        }
        const S = all.sort((a, b) => a - b);
        const rows = Object.values(result.perf);
        result.perf.all = { mean: +(S.reduce((x, y) => x + y, 0) / S.length).toFixed(1), median: +S[S.length >> 1].toFixed(1), p90: +S[Math.floor(S.length * 0.9)].toFixed(1), worst: +S[S.length - 1].toFixed(1), frames: S.length,
            calls: Math.round(rows.reduce((a, r) => a + r.calls, 0) / rows.length), tris: Math.round(rows.reduce((a, r) => a + r.tris, 0) / rows.length) };
        result.info = await page.evaluate(() => {
            const g = window.__NH, i = g.renderer.info, m = g.gpuMem && g.gpuMem.report ? g.gpuMem.report() : null;
            const k = g.world.city && g.world.city.kit;
            return { quality: g.settings.quality, fpsCap: g.settings.fpsCap, programs: i.programs.length, textures: i.memory.textures, geometries: i.memory.geometries, gpuMB: m ? +(m.total / 1048576).toFixed(1) : null,
                kit: k && k.stats ? k.stats() : null };
        });
        log(`perf all: ${JSON.stringify(result.perf.all)} ${JSON.stringify(result.info)}`);
        if (doCount) { result.street = await countStreet(page); log(`street: ${JSON.stringify(result.street)}`); }
        await browser.close();
    }
} catch (e) { log(String(e.stack || e.message).split('\n').slice(0, 4).join(' ')); code = 1; }
if (errors.length) { log(`page errors (${errors.length}): ${errors.slice(0, 6).join(' | ')}`); code = 1; }
result.errors = errors.slice(0, 10);
fs.writeFileSync(path.join(out, `${doShots || doPerf ? 'perf' : 'count'}_${stem}_${tag}${arg('json-suffix', '') ? '_' + arg('json-suffix', '') : ''}.json`), JSON.stringify(result, null, 1));
process.exit(code);
