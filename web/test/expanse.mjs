// The world expanse (round 26, web/src/world/expanse/) in the browser: a city opened with the HD texture pack's map data
// (given to the page the way the node tests give it, globalThis.__NH_FORCE_EXPANSE, before the game's code runs), a new
// game started, and each new district visited: its name where the player stands, chunks with buildings round it, the
// player on the ground; then pictures of the new land at street level and from the air, by day.
//
//   node web/build.mjs --lite
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=houston timeout 1800 node web/test/expanse.mjs
//
// Pictures: web/test/shots/r26hdpack/expanse_<city>_<n>_<street|aerial>.jpg. Exit 1 on a failure or a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const HTML = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const CITY = process.env.NH_CITY || 'houston';
const SHOTS = path.join(here, 'shots', 'r26hdpack');
fs.mkdirSync(SHOTS, { recursive: true });
const { EXPANSE } = await import(pathToFileURL(path.join(here, '..', 'tools', 'expanse.config.mjs')).href);
const want = EXPANSE.cities[CITY];
if (!want) { console.error(`[expanse] ${CITY} has no description in web/tools/expanse.config.mjs`); process.exit(2); }

let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log(`[expanse] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
    await page.addInitScript((cities) => { globalThis.__NH_FORCE_EXPANSE = cities; }, EXPANSE.cities);
    await page.goto(pathToFileURL(HTML).href + `?city=${CITY}`, { timeout: 600000 });
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 500 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const st = await page.evaluate(() => { const X = window.__NH_EXPANSE || {}, p = window.__NH.world.plan; return { on: !!X.on, km2: X.km2, sides: X.sides, land: p.countyAreas.reduce((a, b) => a + b, 0) }; });
    check(st.on && st.sides.includes('s') && st.km2 > 5, `the new land is laid out: +${st.km2} km2 to the south (land ${st.land.toFixed(1)} km2 in all)`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; });
    const list = await page.evaluate(() => (window.__NH_EXPANSE.districts || []).map((d) => ({ name: d.name, kind: d.kind, x: d.seed[0], z: d.seed[1] })));
    const seeds = list.length ? list : [];
    check(seeds.length === want.s.parts.length, `${seeds.length} new districts listed (${want.s.parts.length} in the description)`);
    let n = 0;
    for (const d of seeds) {
        const at = await page.evaluate(async ([x, z]) => {
            const g = window.__NH, w = g.world, plan = w.plan;
            const frames = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(20); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); }
            const nr = plan.nearestRoad(x, z, 900);
            if (!nr) return { road: false };
            const px = nr.x + 5, pz = nr.z + 5;
            g.player.place(px, w.groundAt(px, pz, 1e9), pz, 0);
            for (let k = 0; k < 500; k++) { await frames(2); if (!w.stream || w.stream.idle) break; }
            await frames(20);
            const P = g.playerPos(), st = w.stream;
            const chunks = st ? [...st.chunks.values()].filter((r) => r.ch && r.state >= 2 && Math.hypot(r.cx - P.x, r.cz - P.z) < 500) : [];
            let boxes = 0; for (const r of chunks) boxes += (r.ch.boxes || []).length;
            return { road: true, x: Math.round(P.x), z: Math.round(P.z), name: w.districtName(P.x, P.z), chunks: chunks.length, boxes, onGround: Math.abs(P.y - w.groundAt(P.x, P.z, 1e9)) < 2.5, ground: +w.groundAt(P.x, P.z, 1e9).toFixed(1) };
        }, [d.x, d.z]);
        check(at.road && at.chunks > 0 && at.onGround && at.name === d.name, `${d.name} (${d.kind}): a street near its centre; at (${at.x}, ${at.z}) the map says "${at.name}"; ${at.chunks} chunks near, ${at.boxes} buildings; on the ground (${at.ground} m)`);
        if (n < 3) {
            for (const kind of ['street', 'aerial']) {
                await page.evaluate(([x, z, kind]) => {
                    const g = window.__NH, plan = g.world.plan, nr = plan.nearestRoad(x, z, 900);
                    let cx = x, cz = z, yaw = 0, h = 1.9, pitch = -0.04;
                    if (nr && nr.edge) { const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b]; cx = A.x + (B.x - A.x) * 0.22; cz = A.z + (B.z - A.z) * 0.22; yaw = Math.atan2(B.x - A.x, B.z - A.z); const len = Math.hypot(B.x - A.x, B.z - A.z); cx += -(B.z - A.z) / len * 2.2; cz += (B.x - A.x) / len * 2.2; }
                    if (kind === 'aerial') { h = 220; pitch = -0.62; cx -= Math.sin(yaw) * 220; cz -= Math.cos(yaw) * 220; }
                    g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + h, z: cz, yaw, pitch };
                    g.hour = 13; g.settings.dayMinutes = 100000; g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
                }, [at.x, at.z, kind]);
                await page.evaluate(async () => { const g = window.__NH, w = g.world; const frames = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); }); for (let k = 0; k < 400; k++) { await frames(2); if (!w.stream || w.stream.idle) break; } await frames(12); });
                await page.screenshot({ path: path.join(SHOTS, `expanse_${CITY}_${n + 1}_${kind}.jpg`), type: 'jpeg', quality: 82 });
            }
            await page.evaluate(() => { window.__NH.debugCam = null; });
        }
        n++;
    }
} catch (e) { check(false, String(e.message).split('\n').slice(0, 3).join(' ')); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 4).join(' | ')}` : ''}`);
await browser.close();
console.log(fails ? `[expanse] ${CITY}: ${fails} failure(s)` : `[expanse] ${CITY}: passed`);
process.exit(fails ? 1 : 0);
