// Pictures of Los Angeles (round 21) into web/test/shots/r21/losangeles/: the skyline by day, at dusk and at
// night, each landmark, street scenes, the map screen. The player is put on the street nearest each subject
// (so that its chunks are built) and the game's debug camera looks at it from a chosen place.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/losangeles_shots.mjs [name ...]
// Positions are real ones (latitude, longitude); heights are metres above the ground at that spot.
import path from 'node:path';
import fs from 'node:fs';
import { openCity, play, shotDir } from './lib/city.mjs';

const def = (await import('../src/data/cities/losangeles.js')).default;
const A = def.area, pm = (A.s + A.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(pm) - 93.5 * Math.cos(3 * pm), KZ = 111132.92 - 559.82 * Math.cos(2 * pm) + 1.175 * Math.cos(4 * pm);
const G = (lat, lon) => [(lon - (A.w + A.e) / 2) * KX, ((A.s + A.n) / 2 - lat) * KZ];
const L = Object.fromEntries(def.landmarks.map((l) => [l.id, l]));
// a shot: name, hour, the subject (lat, lon, height), the camera as an offset from it in metres (east, up, south)
const at = (id) => [L[id].lat, L[id].lon];
const SHOTS = [
    ['sign', 15, at('la_sign'), 8, [10, 4, 95]],
    ['sign_far', 16.5, at('la_sign'), 8, [-100, -200, 1900], [34.1180, -118.3215]],
    ['observatory', 15, at('la_observatory'), 12, [-110, 45, -150]],
    ['observatory_south', 17.6, at('la_observatory'), 12, [90, 30, 150]],
    ['tower', 15, at('la_tower'), 160, [-150, 120, 330]],
    ['sail', 15, at('la_sail'), 170, [-160, 110, 340]],
    ['cityhall', 15, at('la_cityhall'), 60, [-60, 60, 230]],
    ['concert', 15, at('la_concert'), 16, [-70, 150, 120]],
    ['capitol', 15, at('la_capitol'), 28, [70, 10, 90]],
    ['boulevard', 16, [34.10165, -118.3325], 1, [-60, 14, 6]],
    ['stars', 16, [34.10165, -118.3340], 0, [-9, 3.2, 9]],
    ['chinese', 15, at('la_chinese'), 8, [10, 6, 60]],
    ['egyptian', 15, at('la_egyptian'), 6, [30, 60, -90]],
    ['pantages', 20.5, at('la_pantages'), 8, [-25, 2, 45]],
    ['stadium', 15, at('la_stadium'), 10, [-90, 150, 200]],
    ['union', 15, at('la_union'), 12, [-150, 40, 40]],
    ['stack', 15, at('la_stack'), 8, [150, 90, 170]],
    ['river', 15, at('la_river'), 0, [-60, 110, 240]],
    ['helipad', 15, at('la_helipad'), 2, [30, 25, 40]],
    ['skyline_day', 13, at('la_tower'), 150, [-950, -20, -850], [34.0585, -118.2640]],
    ['skyline_dusk', 18.35, at('la_tower'), 150, [-950, -20, -850], [34.0585, -118.2640]],
    ['skyline_night', 22.5, at('la_tower'), 150, [-950, -20, -850], [34.0585, -118.2640]],
    ['basin_from_observatory', 18.2, [34.0900, -118.3000], 0, [0, 190, -3100], at('la_observatory')],
    ['street_koreatown', 21, [34.0637, -118.3005], 4, [0, 3.2, 0]],
    ['street_silverlake', 15, [34.0905, -118.2765], 4, [0, 3.2, 0]],
    ['street_downtown', 12, [34.0480, -118.2520], 12, [0, 3.2, 0]],
    ['street_hills', 16, [34.1160, -118.3350], 6, [0, 3.2, 0]],
    ['hills_scrub', 16, [34.1160, -118.3350], 6, [-50, 10, 40]],
    ['street_arts', 14, [34.0440, -118.2350], 5, [0, 3.2, 0]],
    ['street_hollywood', 20.2, [34.1016, -118.3290], 4, [0, 3.2, 0]],
    ['street_echopark', 10.5, [34.0778, -118.2606], 4, [0, 3.2, 0]],
];
const only = process.argv.slice(2);
let first = true;      // (the first picture waits longer: the city round the start is still being built)
let code = 0, o = null;
try {
    o = await openCity('losangeles');
    const page = o.page;
    await play(page);
    await page.evaluate((process_quality) => { const g = window.__NH; g.settings.weather = 'clear'; g.ui.changed('weather'); g.ui.showHud(false); Object.assign(g.settings, { quality: process_quality, resScale: 1, autoRes: false }); try { if (g.applySettings) g.applySettings('quality'); g.ui.changed('resScale'); } catch (e) { /* as it is */ } if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } }, process.env.NH_QUALITY || 'high');
    for (const [name, hour, sub, sh, off, stand] of SHOTS) {
        if (only.length && !only.includes(name)) continue;
        const [sx, sz] = G(sub[0], sub[1]), [px, pz] = stand ? G(stand[0], stand[1]) : [sx, sz];
        const r = await page.evaluate(([sx, sz, sh, off, px, pz, hour, street]) => {
            const g = window.__NH, w = g.world;
            g.hour = hour;
            if (g.mode === 'drive') g.exitVehicle();
            const nr = w.plan.nearestRoad(px, pz, 900), x = nr ? nr.x : px, z = nr ? nr.z : pz;
            g.player.place(x, w.groundAt(x, z, 1e9), z, 0);
            g.player.health = 100; if (g.crimes && g.crimes.law) { try { g.crimes.law.clear && g.crimes.law.clear(); } catch (e) { /* no matter */ } }
            if (street) {
                // a street scene: the camera stands in the street itself, a little above a car's roof, and looks along it
                const e = nr.edge, A = w.plan.nodes[e.a], B = w.plan.nodes[e.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / l, dz = (B.z - A.z) / l;
                const cx = nr.x - dx * 12 + dz * 2.5, cz = nr.z - dz * 12 - dx * 2.5, cy = w.groundAt(cx, cz, 1e9) + off[1];
                g.player.place(nr.x + dx * 30 - dz * 9, w.groundAt(nr.x + dx * 30 - dz * 9, nr.z + dz * 30 + dx * 9, 1e9), nr.z + dz * 30 + dx * 9, 0);
                g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(dx, dz), pitch: 0.06 };
                return { stand: [Math.round(x), Math.round(z)], district: w.districtName(sx, sz), ground: +w.groundAt(sx, sz, 1e9).toFixed(1) };
            }
            const sy = w.groundAt(sx, sz, 1e9) + sh, cx = sx + off[0], cz = sz + off[2];
            const cy = Math.max(w.groundAt(cx, cz, 1e9) + 1.7, sy + off[1]);
            g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(sx - cx, sz - cz), pitch: Math.atan2(sy - cy, Math.hypot(sx - cx, sz - cz)) };
            return { stand: [Math.round(x), Math.round(z)], district: w.districtName(sx, sz), ground: +w.groundAt(sx, sz, 1e9).toFixed(1) };
        }, [sx, sz, sh, off, px, pz, hour, name.startsWith('street_')]);
        await page.waitForTimeout((stand ? 16000 : 11000) + (first ? 15000 : 0) + (+process.env.NH_WAIT || 0)); first = false;
        await page.evaluate((h) => { window.__NH.hour = h; }, hour);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: path.join(shotDir('losangeles'), `${name}.jpg`), type: 'jpeg', quality: 82 });
        console.log(`[la_shots] ${name}: ${r.district}, ground ${r.ground} m`);
    }
    // the four people of the city: each in turn, seen from the front
    if (!only.length || only.includes('cast')) {
        const n = await page.evaluate(() => window.__NH.roster.chars.length);
        for (let i = 0; i < n; i++) {
            const who = await page.evaluate((i) => {
                const g = window.__NH, w = g.world; g.hour = 16.5; g.debugCam = null;
                if (g.mode === 'drive') g.exitVehicle();
                try { g.roster.apply(i); } catch (e) { return 'switch failed: ' + e.message; }
                return g.roster.chars[i].name;
            }, i);
            await page.waitForTimeout(7000);
            await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') g.exitVehicle(); });
            await page.waitForTimeout(3500);
            await page.evaluate(() => {
                const g = window.__NH, P = g.playerPos(), y = g.player.yaw, fx = Math.sin(y), fz = Math.cos(y);
                g.hour = 16.5;
                const cx = P.x + fx * 2.6 + fz * 0.5, cz = P.z + fz * 2.6 - fx * 0.5, cy = P.y + 1.35;
                g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(P.x - cx, P.z - cz), pitch: -0.08 };
            });
            await page.waitForTimeout(2500);
            await page.screenshot({ path: path.join(shotDir('losangeles'), `cast_${i + 1}.jpg`), type: 'jpeg', quality: 85 });
            console.log(`[la_shots] cast ${i + 1}: ${who}`);
        }
    }
    if (!only.length || only.includes('map')) {
        await page.evaluate(() => { const g = window.__NH; g.debugCam = null; g.ui.showHud(true); try { g.pause(true); } catch (e) { try { g.openMap(); } catch (e2) { /* no map */ } } });
        await page.waitForTimeout(3000);
        await page.screenshot({ path: path.join(shotDir('losangeles'), 'map.jpg'), type: 'jpeg', quality: 82 });
    }
} catch (e) { console.log(`[la_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[la_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[la_shots] FAILED' : '[la_shots] done');
process.exit(code);
