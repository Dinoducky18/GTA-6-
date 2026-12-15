// Pictures of a Content pack region (round 31) for the round's report (a copy of r30_cities_shots.mjs, smaller files):
//   NH_HTML=web/dist/SBS-content-lite.html NH_CITY=pinecrest [NH_LM=pc_lift,pc_dam] timeout 1200 node web/test/r31content_shots.mjs
// into web/test/shots/r31content/<region>_<view>.jpg (960 x 540 JPEG): the town from the street and from the air, a
// residential street, two landmarks (NH_LM, else the first two of the region's list), the town at night. Found by rule
// from the region's module, never by a coordinate written here. No pass or fail: look at them.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'shots', 'r31content');
fs.mkdirSync(out, { recursive: true });
const def = (await import(pathToFileURL(path.join(here, '..', 'src', 'data', 'cities', `${CITY}.js`)).href)).default;
const A = def.area, p = (A.s + A.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p), KZ = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
const Wm = (A.e - A.w) * KX, Hm = (A.n - A.s) * KZ;
const game = (lat, lon) => [(lon - A.w) * KX - Wm / 2, (A.n - lat) * KZ - Hm / 2];
const first = (kinds) => { for (const k of kinds) { const d = def.districts.find((q) => q.kind === k); if (d) return d; } return def.districts[0]; };
const down = first(['old', 'towers', 'midtown']), res = first(['villas', 'blocks', 'marina']);
const ids = (process.env.NH_LM || '').split(',').filter(Boolean);
const lms = (ids.length ? ids.map((id) => (def.landmarks || []).find((l) => l.id === id)) : (def.landmarks || []).slice(0, 2)).filter(Boolean);
const pts = { down: game(down.lat, down.lon), res: game(res.lat, res.lon), lms: lms.map((l) => ({ at: game(l.lat, l.lon), name: l.name })) };

let code = 0, o = null;
try {
    o = await openCity(CITY, { width: 960, height: 540 });
    const page = o.page;
    await play(page);
    // (as atlanta_shots.mjs: the High preset and a long view, so that the haze tied to the draw distance is that of a
    // real computer's clear day and not the very-low preset this machine without a graphics card picks by itself)
    // (set again before every picture: the device check of a first start finishes a little later and puts back the
    // settings it picks for this machine)
    const high = () => page.evaluate(() => { const g = window.__NH, s = g.settings; s.quality = 'high'; s.drawDistance = 2600; s.resScale = 1; s.autoRes = false; s.dynRes = 'off'; s.frameFloor = 'off'; s.effects = 'full'; s.weather = 'clear'; s.dayMinutes = 100000; s.manual = { ...(s.manual || {}), quality: true, drawDistance: true, resScale: true, shadows: true, autoRes: true, effects: true }; g.applySettings(); });
    await high();
    const views = await page.evaluate(({ pts }) => {
        const g = window.__NH, w = g.world, plan = w.plan, V = [];
        const look = (name, x, y, z, tx, ty, tz, hour = 13) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz, hour });
        const street = (name, [x, z], up = 2.2) => {
            const nr = plan.nearestRoad(x + 60, z + 60, 500); if (!nr) return;
            const e = nr.edge && typeof nr.edge === 'object' ? nr.edge : plan.edges[nr.edge] || null; let dx = 1, dz = 0;
            if (e) { const A = plan.nodes[e.a], B = plan.nodes[e.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; dx = (B.x - A.x) / l; dz = (B.z - A.z) / l; }
            const gy = w.groundAt(nr.x, nr.z);
            look(name, nr.x - dx * 30, gy + up, nr.z - dz * 30, nr.x + dx * 160, gy + up + 10, nr.z + dz * 160);
        };
        street('downtown_street', pts.down);
        { const [x, z] = pts.down; look('downtown_air', x - 300, w.groundAt(x, z) + 190, z + 360, x, 40, z); }
        street('residential', pts.res, 2.0);
        pts.lms.forEach((L, i) => { const [x, z] = L.at, gy = w.groundAt(x, z); look(`landmark${i + 1}`, x - 110, gy + 40, z + 120, x, gy + 12, z); V[V.length - 1].label = L.name; });
        street('night', pts.down, 2.4); V[V.length - 1].hour = 22.2;
        return V;
    }, { pts });
    for (const v of views) {
        await high();
        await page.evaluate((v) => { const g = window.__NH; g.hour = v.hour; if (g.world.weather) { g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0; } g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, v);
        await page.waitForTimeout(v.name.endsWith('air') ? 20000 : 14000);
        await page.screenshot({ path: path.join(out, `${CITY}_${v.name}.jpg`), type: 'jpeg', quality: 72 });
        const fog = await page.evaluate(() => { const g = window.__NH, w = g.world, sk = w.sky, wx = w.weather || {}; return `fog ${sk && sk.fog ? sk.fog.density.toExponential(2) : '?'} (${sk && sk.fog ? sk.fog.constructor.name : ''}), draw ${w.quality ? w.quality.drawDistance : "?"} ${w.quality ? w.quality.name : ""} (settings ${g.settings.quality} ${g.settings.drawDistance}), weather ${wx.kind || wx.setting || ''} fog ${(+wx.fog || 0).toFixed(2)} rain ${(+wx.rain || 0).toFixed(2)} cloud ${(+wx.overcast || +wx.cloud || 0).toFixed(2)}`; });
        console.log(`[r31shots] ${CITY}_${v.name}${v.label ? ` (${v.label})` : ''}: ${fog}`);
    }
} catch (e) { console.log(`[r31shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r31shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[r31shots] FAILED' : '[r31shots] done');
process.exit(code);
