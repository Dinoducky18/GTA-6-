// Pictures of a round 30 city (Chicago, San Francisco, New Orleans, Seattle) for the round's report:
//   NH_HTML=<built file> NH_CITY=chicago [NH_LM=chi_spire] timeout 1200 node web/test/r30_cities_shots.mjs
// into web/test/shots/r30cities/<city>_<view>.jpg: downtown from the street and from the air, a residential street,
// a landmark (NH_LM, else the first of the city's own list below), and downtown at night. Found by rule from the city's
// module (its first district of the kind), never by a coordinate written here. No pass or fail: look at them.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'shots', 'r30cities');
fs.mkdirSync(out, { recursive: true });
const def = (await import(pathToFileURL(path.join(here, '..', 'src', 'data', 'cities', `${CITY}.js`)).href)).default;
const A = def.area, p = (A.s + A.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p), KZ = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
const Wm = (A.e - A.w) * KX, Hm = (A.n - A.s) * KZ;
const game = (lat, lon) => [(lon - A.w) * KX - Wm / 2, (A.n - lat) * KZ - Hm / 2];
const first = (kinds) => { for (const k of kinds) { const d = def.districts.find((q) => q.kind === k); if (d) return d; } return def.districts[0]; };
const down = first(['towers', 'midtown']), res = first(['villas', 'blocks']);
const LM = { chicago: 'chi_bean', sanfrancisco: 'sf_redbridge', neworleans: 'nola_cathedral', seattle: 'sea_needle' };
const lmId = process.env.NH_LM || LM[CITY];
const lmDef = (def.landmarks || []).find((l) => l.id === lmId) || (def.landmarks || [])[0];
const pts = { down: game(down.lat, down.lon), res: game(res.lat, res.lon), lm: lmDef ? game(lmDef.lat, lmDef.lon) : null };

let code = 0, o = null;
try {
    o = await openCity(CITY, { width: 1280, height: 720 });
    const page = o.page;
    await play(page);
    // (as atlanta_shots.mjs: the High preset and a long view, so that the haze tied to the draw distance is that of a
    // real computer's clear day and not the very-low preset this machine without a graphics card picks by itself)
    // (set again before every picture: the device check of a first start finishes a little later and puts back the
    // settings it picks for this machine)
    const high = () => page.evaluate(() => { const g = window.__NH, s = g.settings; s.quality = 'high'; s.drawDistance = 2600; s.resScale = 1; s.autoRes = false; s.dynRes = 'off'; s.frameFloor = 'off'; s.effects = 'full'; s.weather = 'clear'; s.dayMinutes = 100000; s.manual = { ...(s.manual || {}), quality: true, drawDistance: true, resScale: true, shadows: true, autoRes: true, effects: true }; g.applySettings(); });
    await high();
    const views = await page.evaluate(({ pts, lmName }) => {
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
        // (a bridge: from the side of its middle, far enough to see both towers)
        const deck = (plan.bridgeEdges || []).filter((e) => e.name === 'Red Bridge');
        if (deck.length && /Red Bridge/.test(lmName)) {
            const N = plan.nodes, xs = deck.flatMap((e) => [N[e.a].x, N[e.b].x]), zs = deck.flatMap((e) => [N[e.a].z, N[e.b].z]);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, along = Math.max(...xs) - Math.min(...xs) > Math.max(...zs) - Math.min(...zs);
            const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
            look('landmark', cx + (along ? -0.1 * span : 0.5 * span), 45, cz + (along ? 0.5 * span : -0.1 * span), cx, 70, cz);
            V[V.length - 1].label = lmName;
        } else if (pts.lm) { const [x, z] = pts.lm, gy = w.groundAt(x, z); look('landmark', x - 140, gy + 45, z + 150, x, gy + 30, z); V[V.length - 1].label = lmName; }
        street('night', pts.down, 2.4); V[V.length - 1].hour = 22.2;
        return V;
    }, { pts, lmName: lmDef ? lmDef.name : '' });
    for (const v of views) {
        await high();
        await page.evaluate((v) => { const g = window.__NH; g.hour = v.hour; if (g.world.weather) { g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0; } g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, v);
        await page.waitForTimeout(v.name.endsWith('air') ? 20000 : 14000);
        await page.screenshot({ path: path.join(out, `${CITY}_${v.name}.jpg`), type: 'jpeg', quality: 82 });
        const fog = await page.evaluate(() => { const g = window.__NH, w = g.world, sk = w.sky, wx = w.weather || {}; return `fog ${sk && sk.fog ? sk.fog.density.toExponential(2) : '?'} (${sk && sk.fog ? sk.fog.constructor.name : ''}), draw ${w.quality ? w.quality.drawDistance : "?"} ${w.quality ? w.quality.name : ""} (settings ${g.settings.quality} ${g.settings.drawDistance}), weather ${wx.kind || wx.setting || ''} fog ${(+wx.fog || 0).toFixed(2)} rain ${(+wx.rain || 0).toFixed(2)} cloud ${(+wx.overcast || +wx.cloud || 0).toFixed(2)}`; });
        console.log(`[r30shots] ${CITY}_${v.name}${v.label ? ` (${v.label})` : ''}: ${fog}`);
    }
} catch (e) { console.log(`[r30shots] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r30shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[r30shots] FAILED' : '[r30shots] done');
process.exit(code);
