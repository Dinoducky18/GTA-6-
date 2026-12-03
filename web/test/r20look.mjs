// Round 20 (the look): golden-hour pictures of the roadside, and a check of what the round added.
//   NH_HTML=<file> node web/test/r20look.mjs [--quality high] [--hour 17.25] [--out web/test/shots/r20] [--tag after]
//                                            [--views suburb,highway,dirt,dust,city] [--w 960 --h 540] [--wait 14000]
// For each view: finds a fitting street on the plan (a suburban street, a highway through the country, a dirt track),
// puts the player and a fixed camera there looking west into the low sun, waits for the land to stream in, counts the
// round's new things that are drawn (poles, wire spans, highway signs) and takes a picture. 'dust' drives a stand-in
// car along a dirt track through the dust trails' own code. Prints draw calls and programs before and after (no new
// program may be compiled in play). Exit 1 on a page error, a shader error or a new program.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), hour = Number(arg('hour', 17.25)), tag = arg('tag', 'after');
const out = path.resolve(arg('out', path.join(here, 'shots', 'r20')));
const views = arg('views', 'suburb,highway,dirt,dust').split(',');
fs.mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: Number(arg('w', 960)), height: Number(arg('h', 540)) }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => { console.error('[r20look] page error', e.message); code = 1; });
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) { console.error('[r20look] console', t.slice(0, 1500)); code = 1; } });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 1 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.addStyleTag({ content: '#app > :not(#view) { display: none !important; }' });
    const start = await page.evaluate(() => ({ hour: window.__NH.hour, programs: window.__NH.renderer.info.programs.length }));
    console.log(`[r20look] ${path.basename(html)} ${quality}: a new game starts at ${start.hour.toFixed(2)} h, ${start.programs} programs`);
    for (const view of views) {
        const spot = await page.evaluate(([view, hour, edges]) => {
            const view0 = view; window.__r20edges = edges;
            const g = window.__NH, plan = g.world.plan;
            // (night: the lamps and headlights in the volumetric fog; dawn: height fog in the low ground at sunrise)
            const H = { night: 21.5, dawn: 6.1 }[view] ?? hour, WX = { dawn: 'mist', night: 'mist' }[view] || 'clear';
            g.timeScale = 0.0001; g.hour = H;
            g.world.weather.setting = WX; if (g.world.weather.set) g.world.weather.set(WX, true); g.world.weather.wet = 0;
            if (view === 'night' || view === 'dawn') view = 'suburb';
            const kinds = { rural: ['farm', 'ridge', 'forest', 'woods'], night: ['suburb'], dawn: ['suburb'], suburb: ['suburb'], highway: ['farm', 'suburb', 'ridge'], dirt: ['farm'], dust: ['farm'], city: ['downtown'] }[view] || ['suburb'];
            const clsOk = { rural: [4, 3], suburb: [6, 1, 2], highway: [4], dirt: [5], dust: [5], city: [0] }[view] || [1];
            const D = window.__NH_DISTRICTS || null;
            let best = null;
            // (an older build has no district list: the street is given by its id, --edges view=id,...)
            const fixed = window.__r20edges && window.__r20edges[view0];
            if (fixed !== undefined) { const e = plan.edges[fixed]; best = { e, A: plan.nodes[e.a], B: plan.nodes[e.b], score: 0 }; }
            if (!best) for (const e of plan.edges) {
                if (!e.ew || !clsOk.includes(e.cls) || e.bridge) continue;
                const A = plan.nodes[e.a], B = plan.nodes[e.b];
                if (A.gi === undefined || A.gi >= 900) continue;
                const kind = D && D[e.district] ? D[e.district].kind : null;
                if (!kinds.includes(kind)) continue;
                // straight run: the next three edges west of A exist too
                let ok = true, n = A;
                for (let k = 0; k < 3 && ok; k++) { const w = plan.edgeAt(n.gi - 1, n.gj, true); if (!w || !clsOk.includes(w.cls)) ok = false; else n = plan.nodes[w.a]; }
                if (!ok) continue;
                const score = Math.hypot(A.x - g.player.pos.x, A.z - g.player.pos.z);
                if (!best || score < best.score) best = { e, A, B, score };
            }
            if (!best) return null;
            const { A, B, e } = best;
            const off = view === 'highway' || view === 'rural' ? 4.5 : view === 'city' ? 2 : 1.6;
            const x = B.x - 4, z = B.z + off, y = g.world.groundAt(x, z) + (view === 'dust' ? 2.6 : 1.9);
            g.player.pos.set(x - 2, g.world.groundAt(x - 2, z + 2) + 1, z + 2);
            g.debugCam = { x, y, z, yaw: -Math.PI / 2 + 0.06, pitch: -0.035 };
            return { x, y, z, edge: e.id, cls: e.cls, ax: A.x, az: A.z, bx: B.x, bz: B.z };
        }, [view, hour, Object.fromEntries((arg('edges', '') || '').split(',').filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)]; }))]);
        if (!spot) { console.log(`[r20look] ${view}: no fitting street found`); continue; }
        await page.waitForTimeout(Number(arg('wait', 14000)));
        if (view === 'dust') {
            // a stand-in car driving west along the track, through the dust trails' own code
            await page.evaluate(async (s) => {
                const g = window.__NH, d = g.wx && g.wx.dust;
                if (!d) return;
                const car = { type: 'car', pos: { x: s.bx - 6, y: 0, z: s.bz }, quat: { x: 0, y: -0.7071, z: 0, w: 0.7071 }, speed: 16, groundedCount: 4, vel: { x: -16, y: 0, z: 0 }, wheels: null, cg: 0.5 };
                const real = d.game;
                const stub = { world: g.world, camera: g.camera, vehicles: [car], traffic: null, vehicle: car };
                for (let i = 0; i < 90; i++) {
                    car.pos.x -= 16 / 30; car.pos.y = g.world.groundAt(car.pos.x, car.pos.z) + 0.5;
                    d.game = stub; d.update(1 / 30, g.wx.fx, 1); d.game = real;
                    if (i % 3 === 0) await new Promise((r) => requestAnimationFrame(r));
                }
                // (the test holds the clock almost still: age the puffs by hand, as play would over a second)
                for (let i = 0; i < 6; i++) g.wx.fx.update(0.15, 1.5, 0.5, 1, null);
            }, spot);
            await page.waitForTimeout(1500);
        }
        const st = await page.evaluate(() => {
            const g = window.__NH, c = g.world.city, i = g.renderer.info;
            const count = (t) => { const f = c.propFields && c.propFields.get(t * 2); return f ? f.mesh.count : -1; };
            return { calls: i.render.calls, tris: i.render.triangles, programs: i.programs.length, poles: count(17), wires: count(18), hsigns: count(19), dust: g.wx && g.wx.dust ? g.wx.dust.emitted : -1, particles: g.wx ? g.wx.fx.alive : -1, golden: g.world.sky.golden, elev: g.world.sky.elevation };
        });
        const file = path.join(out, `${tag}_${quality}_${view}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
        console.log(`[r20look] ${view} on street ${spot.edge}, at ${spot.x.toFixed(0)},${spot.y.toFixed(1)},${spot.z.toFixed(0)}: ${st.calls} draw calls, ${Math.round(st.tris / 1000)}k triangles, ${st.programs} programs, poles ${st.poles}, wire spans ${st.wires}, highway signs ${st.hsigns}, dust puffs ${st.dust} (alive particles ${st.particles}), sun ${st.elev.toFixed(1)} deg, golden ${(st.golden ?? 0).toFixed(2)} -> ${path.relative(process.cwd(), file)}`);
        if (st.programs > start.programs) { console.error(`[r20look] ${st.programs - start.programs} program(s) compiled in play`); code = 1; }
    }
    // a utility pole knocked down takes its wire spans with it, and stood up again brings them back
    const kn = await page.evaluate(() => {
        const g = window.__NH, c = g.world.city;
        for (const ch of c.live.values()) for (const p of ch.props || []) {
            if (p.type !== 17 || !p.wires || !p.wires.length || !p.field) continue;
            p.field.hide(p);
            const down = p.wires.every((w) => w._hid === 1);
            p.field.show(p);
            const up = p.wires.every((w) => !w._hid);
            return { found: true, wires: p.wires.length, down, up };
        }
        return { found: false };
    });
    console.log(`[r20look] knocked-down pole: ${kn.found ? `${kn.wires} wire span(s) hidden ${kn.down}, back ${kn.up}` : 'no pole with wires in range'}`);
    if (kn.found && !(kn.down && kn.up)) { console.error('[r20look] wires did not follow the pole'); code = 1; }
} catch (e) { console.error('[r20look] failed', e); code = 1; }
await browser.close();
console.log(code ? '[r20look] FAILED' : '[r20look] passed');
process.exit(code);
