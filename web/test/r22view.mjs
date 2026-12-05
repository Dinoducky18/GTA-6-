// Pictures for round 22 (graphics): one city, chosen views, hours, days of the year and weather, by rule.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/r22view.mjs --name ny --hours 13,19.5,23 --doy 20 --views street,air
// Options: --quality high   --weather clear|rain|...   --views street,air,park,lm_<id>,<name>@x,y,z,tx,ty,tz
//          --doy <day of the year: the season>   --wait <seconds a view settles>   --js <code run in the page before the pictures>
//          --out <folder, default web/test/shots/r22/gfx>   --tag <put in the file name>
// Prints what the game says about the season and the weather. No pass or fail: look at the pictures.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const out = path.resolve(arg('out', path.join(here, 'shots', 'r22', 'gfx')));
fs.mkdirSync(out, { recursive: true });
const hours = arg('hours', '13').split(',').map(Number), doy = arg('doy', ''), tag = arg('tag', ''), name = arg('name', CITY);
const wait = Number(arg('wait', '12')) * 1000;
let code = 0, o = null;
try {
    o = await openAt(CITY, { width: 1600, height: 900, quality: arg('quality', 'high'), doy: doy, resScale: Number(arg('res', '0.8')) });
    const page = o.page;
    if (arg('weather', '')) await page.evaluate((k) => { const g = window.__NH; g.settings.weather = k; g.world.weather.setting = k; g.world.weather.set(k, true); }, arg('weather', ''));
    if (arg('js', '')) console.log('[r22view] js:', JSON.stringify(await page.evaluate(arg('js', ''))));
    const V = await page.evaluate((want) => {
        const g = window.__NH, w = g.world, plan = w.plan, P = g.playerPos(), V = [];
        const look = (name, x, y, z, tx, ty, tz) => V.push({ name, x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const gy = (x, z) => w.groundAt(x, z);
        for (const v of want) {
            if (v.includes('@')) { const [n, c] = v.split('@'), q = c.split(',').map(Number); look(n, ...q); continue; }
            if (v === 'street') {
                // along the street the game starts on, at head height
                const nr = plan.nearestRoad(P.x, P.z, 200); const e = nr && nr.edge, A = e && plan.nodes[e.a], B = e && plan.nodes[e.b];
                const l = e ? Math.hypot(B.x - A.x, B.z - A.z) || 1 : 1, dx = e ? (B.x - A.x) / l : 0, dz = e ? (B.z - A.z) / l : 1;
                const x = nr ? nr.x : P.x, z = nr ? nr.z : P.z;
                look('street', x - dx * 6 - dz * 3, gy(x, z) + 1.9, z - dz * 6 + dx * 3, x + dx * 120, gy(x, z) + 9, z + dz * 120);
            } else if (v === 'air') look('air', P.x - 380, gy(P.x, P.z) + 300, P.z + 520, P.x, 40, P.z);
            else if (v === 'low') look('low', P.x - 120, gy(P.x, P.z) + 55, P.z + 150, P.x, 20, P.z);
            else if (v === 'park') {
                // the nearest place with many trees
                const T = w.content.trees || []; let best = null, bn = 0;
                for (let i = 0; i < T.length; i += 37) { const t = T[i]; if (Math.hypot(t.x - P.x, t.z - P.z) > 2500) continue; let n = 0; for (let k = Math.max(0, i - 60); k < Math.min(T.length, i + 60); k++) if (Math.hypot(T[k].x - t.x, T[k].z - t.z) < 60) n++; if (n > bn) { bn = n; best = t; } }
                if (best) look('park', best.x - 26, gy(best.x, best.z) + 5, best.z + 30, best.x, gy(best.x, best.z) + 6, best.z);
            } else if (v === 'under' || v === 'deck') {
                // the longest bridge: from under its deck at its landward end looking along it (light leaks, shadow), and from its deck
                const by = new Map();
                for (const e of plan.bridgeEdges || []) { const k = e.name || '?'; (by.get(k) || by.set(k, []).get(k)).push(e); }
                let best = null; for (const [k, l] of by) { const len = l.reduce((a, e) => a + e.len, 0); if (!best || len > best.len) best = { k, l, len }; }
                if (best) {
                    // the edge of it whose middle stands lowest over land or shallow water (the approach), else the middle one
                    let e = best.l[Math.floor(best.l.length / 2)];
                    for (const q of best.l) { const A = plan.nodes[q.a], B = plan.nodes[q.b]; if (plan.heightAt((A.x + B.x) / 2, (A.z + B.z) / 2) > 0.5 && plan.edgeHeight(q, 0.5) - plan.heightAt((A.x + B.x) / 2, (A.z + B.z) / 2) > 4) { e = q; break; } }
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, dy = plan.edgeHeight(e, 0.5);
                    const base = Math.max(plan.heightAt(mx, mz), 0) + 1.8;
                    if (v === 'under') look('under', mx - dx * 30 - dz * 3, base, mz - dz * 30 + dx * 3, mx + dx * 60, base + 2.5, mz + dz * 60);
                    else look('deck', mx - dx * 40, dy + 3.2, mz - dz * 40, mx + dx * 200, dy + 6, mz + dz * 200);
                }
            } else if (v.startsWith('at_')) {
                // from the street beside a landmark, at head height, looking at it
                const L = (w.content.cityLandmarks || {})[v.slice(3)];
                if (L) { const nr = plan.nearestRoad(L.x + 40, L.z + 40, 300) || { x: L.x + 50, z: L.z + 50 }; look(v, nr.x, gy(nr.x, nr.z) + 1.9, nr.z, L.x, L.y + 14, L.z); }
            } else if (v.startsWith('lm_')) {
                const L = (w.content.cityLandmarks || {})[v.slice(3)];
                if (L) look(v, L.x - 190, Math.max(30, L.y + 70), L.z + 180, L.x, L.y + 90, L.z);
            }
        }
        return V;
    }, arg('views', 'street,air').split(','));
    for (const h of hours) for (const v of V) {
        await page.evaluate(([v, h]) => { const g = window.__NH; g.hour = h; g.debugCam = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch }; if (g.world.focus) g.world.focus(v.px, v.pz); const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden'; }, [v, h]);
        await page.waitForTimeout(wait);
        await page.evaluate((h) => { window.__NH.hour = h; }, h);
        await page.waitForTimeout(1500);
        const f = `${name}_${v.name}_${String(h).replace('.', '_')}h${tag ? '_' + tag : ''}.jpg`;
        await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 84 });
        const st = await page.evaluate(() => { const g = window.__NH, w = g.world.weather; return { season: g.season && { name: g.season.name, doy: Math.round(g.season.doy), autumn: +g.season.autumn.toFixed(2), bare: +g.season.bare.toFixed(2), blossom: +g.season.blossom.toFixed(2), snowCover: +g.season.snowCover.toFixed(1), clothes: g.season.clothes }, temp: +w.temp.toFixed(1), kind: w.kind, snowDepth: +w.snowDepth.toFixed(1), night: +g.world.sky.night.toFixed(2) }; });
        console.log(`[r22view] ${f} ${JSON.stringify(st)}`);
    }
} catch (e) { console.log(`[r22view] ${String(e.stack || e.message).split('\n').slice(0, 4).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r22view] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
process.exit(code);
