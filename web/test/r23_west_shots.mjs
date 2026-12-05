// Pictures of round 23b, the west (no pass or fail; look at them): the Hollywood Sign lit at night, near and from
// the city; the Los Angeles beach and its pier; Fremont Street in Las Vegas by day and at night.
//   NH_HTML=<built file> NH_CITY=losangeles|lasvegas node web/test/r23_west_shots.mjs [name ...]
// Pictures go to web/test/shots/r23/west/<city>_<name>.jpg. NH_QUALITY (default high).
// A shot: name, hour, what is looked at, where the camera stands. Places are given as real positions (latitude,
// longitude) or as a function of the game (for the places the game lays by rule: the beach, Fremont Street).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play, CITY } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'shots', 'r23', 'west'); fs.mkdirSync(OUT, { recursive: true });
// [name, hour, subject, camera]: subject/camera are [lat, lon, metres above the ground] or a string the page works out
const SHOTS = {
    losangeles: [
        ['sign_day', 14, [34.13410, -118.32165, 8], [34.1325, -118.3215, 14]],
        ['sign_night', 22, [34.13410, -118.32165, 8], [34.1325, -118.3215, 14]],
        ['sign_night_mid', 21.5, [34.13410, -118.32165, 8], [34.1180, -118.3215, 40]],
        ['sign_night_city', 21.5, [34.13410, -118.32165, 8], [34.1017, -118.3390, 45]],
        ['sign_dusk_city', 18.6, [34.13410, -118.32165, 8], [34.1017, -118.3390, 45]],
        ['beach_air', 14, 'beach:centre:0', 'beach:air'],
        ['beach_pier', 15.5, 'beach:pierEnd:6', 'beach:pierView'],
        ['beach_sand', 13, 'beach:sea:1', 'beach:sand'],
        ['beach_boardwalk', 16.5, 'beach:walkFar:2', 'beach:walk'],
        ['beach_night', 21, 'beach:wheel:20', 'beach:pierView'],
        ['beach_far', 16, 'beach:wheel:20', 'beach:far'],
    ],
    lasvegas: [
        ['fremont_air', 14, 'fremont:centre:0', 'fremont:air'],
        ['fremont_day', 14, 'fremont:far:4', 'fremont:street'],
        ['fremont_night', 22, 'fremont:far:6', 'fremont:street'],
        ['fremont_night_up', 22.5, 'fremont:canopyAhead:12', 'fremont:street'],
        ['fremont_zip', 21, 'fremont:zipMid:10', 'fremont:zipView'],
        ['fremont_casino', 20, 'fremont:casino:3', 'fremont:casinoView'],
    ],
};
// real positions to the game's metres (as the converter: the area's middle is the origin, x east, z south)
const def = (await import(`../src/data/cities/${CITY}.js`)).default;
const A = def.area, pm = (A.s + A.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(pm) - 93.5 * Math.cos(3 * pm), KZ = 111132.92 - 559.82 * Math.cos(2 * pm) + 1.175 * Math.cos(4 * pm);
const toG = (p) => (typeof p === 'string' ? p : [(p[1] - (A.w + A.e) / 2) * KX, ((A.s + A.n) / 2 - p[0]) * KZ, p[2]]);
const only = process.argv.slice(2);
const list = (SHOTS[CITY] || []).filter((s) => !only.length || only.includes(s[0]));
let code = 0, o = null, first = true;
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    await page.evaluate((q) => { const g = window.__NH; g.settings.weather = 'clear'; g.ui.changed('weather'); g.ui.showHud(false); Object.assign(g.settings, { quality: q, resScale: 1, autoRes: false }); try { if (g.applySettings) g.applySettings('quality'); g.ui.changed('resScale'); } catch (e) { /* as it is */ } if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } }, process.env.NH_QUALITY || 'high');
    for (const [name, hour, sub, cam] of list) {
        const r = await page.evaluate(([sub, cam, hour]) => {
            const g = window.__NH, w = g.world;
            // a place: [lat, lon, up] or 'beach:<spot>:<up>' / 'fremont:<spot>:<up>' from the city's own layout
            const where = (p) => {
                if (typeof p === 'string') {
                    const [k, s, up] = p.split(':'), L = k === 'beach' ? (g.losangeles && g.losangeles.beach && g.losangeles.beach.layout) : (g.lasvegas && g.lasvegas.fremont && g.lasvegas.fremont.layout);
                    const v = L && L.views && L.views[s]; if (!v) return null;
                    return { x: v.x, z: v.z, y: (v.y ?? w.groundAt(v.x, v.z, 1e9)) + (+up || 0) };
                }
                return { x: p[0], z: p[1], y: w.groundAt(p[0], p[1], 1e9) + p[2] };
            };
            const S = where(sub), C = where(cam);
            if (!S || !C) return { err: `no place for ${JSON.stringify(sub)} / ${JSON.stringify(cam)}` };
            g.hour = hour;
            if (g.mode === 'drive') g.exitVehicle();
            // (a place of the beach or of Fremont Street: the player stands there, so that its people are out; else at the street)
            const nr = typeof cam === 'string' ? null : w.plan.nearestRoad(C.x, C.z, 900), px = nr ? nr.x : C.x, pz = nr ? nr.z : C.z;
            g.player.place(px, w.groundAt(px, pz, 1e9), pz, 0);
            g.player.health = 100;
            const cy = Math.max(w.groundAt(C.x, C.z, 1e9) + 1.6, C.y);
            g.debugCam = { x: C.x, y: cy, z: C.z, yaw: Math.atan2(S.x - C.x, S.z - C.z), pitch: Math.atan2(S.y - cy, Math.hypot(S.x - C.x, S.z - C.z)) };
            return { d: Math.round(Math.hypot(S.x - C.x, S.z - C.z)), district: w.districtName(S.x, S.z) };
        }, [toG(sub), toG(cam), hour]);
        if (r.err) { console.log(`[r23w_shots] ${name}: ${r.err}`); code = 1; continue; }
        await page.waitForTimeout(12000 + (first ? 15000 : 0) + (+process.env.NH_WAIT || 0)); first = false;
        await page.evaluate((h) => { window.__NH.hour = h; }, hour);
        await page.waitForTimeout(1500);
        const file = path.join(OUT, `${CITY}_${name}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 84 });
        console.log(`[r23w_shots] ${name}: ${r.district}, ${r.d} m from the camera -> ${path.relative(process.cwd(), file)}`);
    }
} catch (e) { console.log(`[r23w_shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r23w_shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[r23w_shots] FAILED' : '[r23w_shots] done');
process.exit(code);
