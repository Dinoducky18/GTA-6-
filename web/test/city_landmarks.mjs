// Pictures of every landmark of a city (round 22), for looking at: no pass or fail but the page's own errors.
//   NH_HTML=web/dist/SBS-SandboxSimulator.html NH_CITY=newyork node web/test/city_landmarks.mjs [--quality high] [--views near_day,far_night] [--only <id part>] [--out <folder>] [--tag before]
// The Full build at High quality by default. For each landmark of the city (content.cityLandmarks): from near (the whole
// of it from the street side) and from far (across the roofs), at one in the afternoon and at ten at night. Pictures
// go to web/test/shots/r22/qa/<city>/<id>_<view>[_<tag>].jpg, 1280 x 720.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const quality = arg('quality', 'high'), only = arg('only', ''), tag = arg('tag', ''), wantViews = arg('views', 'near_day,far_day,near_night,far_night').split(',');
const out = path.resolve(arg('out', path.join(here, 'shots', 'r22', 'qa', CITY)));
fs.mkdirSync(out, { recursive: true });
let code = 0, o = null;
try {
    o = await openCity(CITY, { width: 1280, height: 720 });
    const page = o.page;
    await page.evaluate((q) => { const g = window.__NH; g.settings.quality = q; g.settings.weather = 'clear'; g.settings.autoRes = false; g.settings.resScale = 1; if (g.applySettings) g.applySettings('quality'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.dynRes && g.dynRes.set) g.dynRes.set(1); }, quality);
    await play(page);
    const L = await page.evaluate(() => {
        const g = window.__NH, w = g.world, C = w.content, plan = w.plan, out = [];
        for (const [id, lm] of Object.entries(C.cityLandmarks || {})) {
            // how big it is: what the static content has standing within 90 m of it
            let top = lm.y + 8, R = 12;
            const see = (x, z, r, t) => { const d = Math.hypot(x - lm.x, z - lm.z); if (d > 90) return; R = Math.max(R, Math.min(90, d + r)); top = Math.max(top, t); };
            for (const b of C.boxes) see(b.x, b.z, Math.max(b.w, b.d) / 2, b.y0 + b.h);
            for (const p of C.plain) see(p.x, p.z, Math.max(p.w, p.d) / 2, p.y + p.h);
            for (const c of C.cyl) see(c.x, c.z, c.r, c.y + c.h);
            const H = top - lm.y;
            // the street side: towards the nearest street; the far view from the south-west
            const nr = plan.nearestRoad(lm.x, lm.z, 400);
            let dx = -0.6, dz = 0.8; if (nr && nr.dist > 3) { dx = (nr.x - lm.x) / nr.dist; dz = (nr.z - lm.z) / nr.dist; }
            const dn = Math.max(70, 1.3 * Math.max(R, H * 0.5)), df = dn * 1.6 + 60;
            const cam = (name, ax, az, dist, up, aim) => { const x = lm.x + ax * dist, z = lm.z + az * dist, y = Math.max(w.groundAt(x, z, 1e9), lm.y) + up, ty = lm.y + aim; return { name, x, y, z, yaw: Math.atan2(lm.x - x, lm.z - z), pitch: Math.atan2(ty - y, Math.hypot(lm.x - x, lm.z - z)), px: lm.x, pz: lm.z }; };
            out.push({ id, name: lm.name, H: Math.round(H), R: Math.round(R), near: cam('near', dx, dz, dn, Math.max(22, H * 0.3), H * 0.4), far: cam('far', -0.62, 0.78, df, 50 + H * 0.3, H * 0.4) });      // (from above the roofs round it: from the pavement a neighbour hides it)
        }
        return out;
    });
    console.log(`[city_landmarks] ${CITY}: ${L.length} landmarks, quality ${quality}, to ${out}`);
    for (const lm of L) {
        if (only && !lm.id.includes(only)) continue;
        for (const view of wantViews) {
            const [d, t] = view.split('_'), v = lm[d];
            await page.evaluate(({ v, hour }) => { const g = window.__NH; g.hour = hour; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, { v, hour: t === 'night' ? 22 : 13 });
            await page.waitForTimeout(d === 'far' ? 13000 : 10000);
            await page.evaluate(({ hour }) => { window.__NH.hour = hour; }, { hour: t === 'night' ? 22 : 13 });
            await page.waitForTimeout(1500);
            await page.screenshot({ path: path.join(out, `${lm.id}_${view}${tag ? '_' + tag : ''}.jpg`), type: 'jpeg', quality: 78 });
        }
        console.log(`[city_landmarks] ${lm.id} (${lm.name}): ${lm.H} m high, ${lm.R * 2} m across`);
    }
} catch (e) { console.log(`[city_landmarks] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_landmarks] page errors (${o.errors.length}): ${[...new Set(o.errors)].slice(0, 6).join(' | ').slice(0, 1200)}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_landmarks] FAILED' : '[city_landmarks] done');
process.exit(code);
