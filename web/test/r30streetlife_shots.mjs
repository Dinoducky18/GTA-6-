// Round 30 (street life): before / after pictures of a busy street in each city, by day and by night.
//
//   NH_HTML=<file> NH_TAG=before|after timeout 1500 node web/test/r30streetlife_shots.mjs [city ...]
//
// For each city (all six when none is named) and each hour (13 h, 22 h): the player on foot on the longest avenue
// pavement near the start, the game run 25 s (1/20 s a frame) while the camera looks the other way (street life only
// starts what is out of sight), then the camera turns down the street and the picture is taken:
// web/test/shots/r30streetlife/<city>_<day|night>_<tag>.jpg (1280x720). Counts of what is there are printed.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const tag = process.env.NH_TAG || 'after';
const cities = process.argv.slice(2).length ? process.argv.slice(2) : ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston'];
const dir = path.join(here, 'shots', 'r30streetlife');
fs.mkdirSync(dir, { recursive: true });
let bad = 0;

for (const city of cities) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => { bad++; console.log(`  page error (${city}): ${e.message}`); });
    const ev = (fn, a) => page.evaluate(fn, a);
    const frames = async (n) => { const f0 = await ev(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000, polling: 100 }); };
    try {
        await page.goto(pathToFileURL(html).href + (city === 'miami' ? '' : `?city=${city}`));
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
        await ev(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'medium', autoRes: false, weather: 'clear', traffic: 1, people: 1, showFps: false }); g.ui.changed('all'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
        await page.click('#btn-play', { force: true, timeout: 120000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
        for (const [hour, when] of [[13, 'day'], [22, 'night']]) {
            const at = await ev((hour) => {
                const g = window.__NH, peds = g.peds, plan = g.world.plan, P = window.__home || (window.__home = { ...g.playerPos() });
                if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
                if (g.street) g.street.gapUntil = g.realTime + 1e9;
                const w = g.world.weather; if (w) w.rain = 0;
                let best = null, bl = 0;
                for (const e of peds.walkEdges) {
                    if (e.cls !== 0) continue;
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                    if ((mx - P.x) ** 2 + (mz - P.z) ** 2 > 500 * 500) continue;
                    const L = peds.inset1(e) - peds.inset0(e);
                    if (L > bl) { bl = L; best = e; }
                }
                if (!best) return null;
                const A = plan.nodes[best.a], B = plan.nodes[best.b], ux = (B.x - A.x) / best.len, uz = (B.z - A.z) / best.len;
                const pt = {}; peds.pave(best, 1, peds.inset0(best) + 4, pt);
                g.player.place(pt.x, g.world.groundAt(pt.x, pt.z, 1e9), pt.z, 0); g.player.setVisible(true);
                const yaw = Math.atan2(ux, uz);
                // (looking back the way while the street fills; the hour held)
                g.debugCam = { x: pt.x, y: g.world.groundAt(pt.x, pt.z, 1e9) + 2.6, z: pt.z, yaw: yaw + Math.PI, pitch: -0.06 };
                window.__hold = hour; window.__look = { ...g.debugCam, yaw };
                if (!window.__wrapped) { window.__wrapped = 1; const f = g.frame.bind(g), gd = g.clock.getDelta.bind(g.clock); g.clock.getDelta = () => { gd(); return 1 / 20; }; g.frame = (s) => { g.hour = window.__hold; return f(s); }; }
                g.hour = hour; g.noDraw = true;
                return { x: Math.round(pt.x), z: Math.round(pt.z), len: Math.round(bl) };
            }, hour);
            if (!at) { console.log(`[r30shots] ${city}: no avenue near the start`); continue; }
            await frames(500);
            await ev(() => { const g = window.__NH; g.debugCam = window.__look; g.noDraw = false; });
            await frames(30);
            const file = path.join(dir, `${city}_${when}_${tag}.jpg`);
            await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 600000 });
            const n = await ev(() => { const g = window.__NH, S = g.streetlife; let parked = 0; if (g.parked) g.parked.near(g.playerPos().x, g.playerPos().z, 120, () => parked++); return { peds: g.peds.list.length, traffic: g.traffic.agents.length, parked, scenes: S ? S.active.map((s) => s.kind).join(',') : '' }; });
            console.log(`[r30shots] ${city} ${when} ${tag}: ${JSON.stringify(n)} at ${at.x},${at.z} -> ${path.basename(file)}`);
            await ev(() => { window.__NH.noDraw = true; });
        }
    } catch (e) {
        bad++; console.log(`[r30shots] ${city}: ${e.message}`);
    } finally {
        await browser.close();
    }
}
process.exit(bad ? 1 : 0);
