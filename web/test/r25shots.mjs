// (round 25, render) Before/after pictures: downtown, freeway and beach, by day, at dusk, at night and in rain.
//   NH_HTML=<file> [NH_CITY=miami] node web/test/r25shots.mjs --tag before [--quality high] [--out web/test/shots/r25render]
// The views are found by rule (any city): downtown is the street the game starts on, the freeway the raised carriageway
// nearest the start, the beach the nearest shore (land just above the water beside open water). No pass or fail.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const out = path.resolve(arg('out', path.join(here, 'shots', 'r25render')));
fs.mkdirSync(out, { recursive: true });
const tag = arg('tag', 'now'), wait = Number(arg('wait', '10')) * 1000;
const CONDS = (arg('conds', 'day,dusk,night,rain')).split(',');
const HOUR = { day: 13, dusk: 19.4, night: 23, rain: 13 };
let code = 0, o = null;
try {
    o = await openAt(CITY, { width: 1280, height: 720, quality: arg('quality', 'high'), resScale: Number(arg('res', '0.75')), doy: 160 });
    const page = o.page;
    const V = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, P = g.playerPos(), V = [];
        const gy = (x, z) => w.groundAt(x, z);
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        // downtown: along the starting street at head height
        { const nr = plan.nearestRoad(P.x, P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
            const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
            const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
            look('downtown', x - dx * 6 - dz * 3, gy(x, z) + 1.9, z - dz * 6 + dx * 3, x + dx * 120, gy(x, z) + 9, z + dz * 120); }
        // freeway: the nearest freeway edge, from beside and above its carriageway, looking along it
        { let best = null, bd = 1e18;
            for (const e of plan.edges) { if (!(e.fw || e.cls >= 4) || e.overWater) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2; const d = (mx - P.x) ** 2 + (mz - P.z) ** 2; if (d < bd && Math.hypot(B.x - A.x, B.z - A.z) > 60) { bd = d; best = e; } }
            if (best) { const A = plan.nodes[best.a], B = plan.nodes[best.b], l = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / l, dz = (B.z - A.z) / l, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
                const y = plan.edgeHeight ? plan.edgeHeight(best, 0.5) : gy(mx, mz);
                look('freeway', mx - dx * 30 - dz * 9, y + 6, mz - dz * 30 + dx * 9, mx + dx * 160, y + 2, mz + dz * 160); } }
        // beach: the nearest shore, from the sand looking out over the water
        { let best = null, bd = 1e18;
            for (let r = 100; r < 6000 && !best; r += 150) for (let a = 0; a < 6.283; a += 0.12) {
                const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, h = plan.heightAt(x, z);
                if (h > 0.3 && h < 2.5) { const ox = Math.cos(a) * 40, oz = Math.sin(a) * 40; if (plan.heightAt(x + ox, z + oz) < -1 && plan.heightAt(x + ox * 3, z + oz * 3) < -1) { const d = r; if (d < bd) { bd = d; best = { x, z, ox, oz }; } } }
            }
            if (best) look('beach', best.x - best.ox * 0.4 + best.oz * 0.3, gy(best.x, best.z) + 1.8, best.z - best.oz * 0.4 - best.ox * 0.3, best.x + best.ox * 5, 1.5, best.z + best.oz * 5); }
        return V;
    });
    console.log(`[r25shots] views: ${V.map((v) => v.name).join(', ')}`);
    // dusk: the hour of this day when the sun stands just above the horizon (golden hour's end), found from the game's sky
    HOUR.dusk = await page.evaluate(async () => {
        const g = window.__NH, sky = g.world.sky, f2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        let best = 19.4, bv = -1;
        for (let h = 17; h <= 21.01; h += 0.2) { g.hour = h; await f2(); const n = sky.night || 0, gd = sky.golden || 0; const v = gd * (1 - n); if (v > bv && n < 0.25) { bv = v; best = h; } }
        return +best.toFixed(1);
    });
    console.log(`[r25shots] dusk at ${HOUR.dusk} h`);
    for (const c of CONDS) {
        await page.evaluate((c) => { const g = window.__NH, k = c === 'rain' ? 'rain' : 'clear'; g.settings.weather = k; g.world.weather.setting = k; g.world.weather.set(k, true); }, c);
        for (const v of V) {
            await page.evaluate(([v, h]) => { const g = window.__NH; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, [v, HOUR[c]]);
            await page.waitForTimeout(wait);
            await page.evaluate((h) => { window.__NH.hour = h; }, HOUR[c]);
            await page.waitForTimeout(1500);
            const f = `${CITY}_${v.name}_${c}_${tag}.jpg`;
            await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 86 });
            console.log(`[r25shots] ${f}`);
        }
    }
} catch (e) { console.log(`[r25shots] ${String(e.stack || e.message).split('\n').slice(0, 4).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r25shots] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
process.exit(code);
