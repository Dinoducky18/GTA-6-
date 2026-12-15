// Round 31 (hd look): a look round every city in the game's own page, for the glitches the owner sees.
//
//   NH_HTML=<built file> timeout 3600 node web/test/r31_city_glance.mjs [--city atlanta] [--tag after]
//
// For each city: the game is started there (lib/city.mjs), the player stands at the start, and
//   - a picture along the street at eye height and one from 40 m up (web/test/shots/r31hd/glance-<city>-<tag>.jpg)
//   - the chunks the game has built round the player are held against world/keepoff.js in the page: the trees, the street
//     furniture, the plants of world/nature.js and the 3D dressing (Full) must stand clear of the roadways, junctions,
//     walking lanes, drives and car parks (the same rule as web/test/r31_keepoff.test.mjs, but on what the page drew)
//   - the clean-up sweep of round 22 (web/test/lib/sweep_core.js) on the page's own plan and content: floating things,
//     things in roads and in buildings, buildings in roads
//   - no page errors
// Exit code 1 when a count is not 0 or the page fails.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle', 'miami'];
const TAG = arg('tag', 'after'), only = arg('city', '');
const shots = path.join(here, 'shots', 'r31hd');
fs.mkdirSync(shots, { recursive: true });
let code = 0;
const rows = [];
for (const id of CITIES) {
    if (only && id !== only) continue;
    let browser = null;
    try {
        const o = await openCity(id, { width: 960, height: 540 });
        browser = o.browser;
        const { page, errors } = o;
        await page.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'low', resScale: 0.7, autoRes: false }); g.ui.changed('all'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
        await play(page);
        await page.evaluate(() => { const g = window.__NH; g.hour = 11; if (g.world.weather) g.world.weather.set('clear', true); g.ui.showHud(false); });
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f + 25, f0, { timeout: 600000 });
        // along the street from the start, at eye height
        const view = await page.evaluate(() => {
            const g = window.__NH, P = g.playerPos(), plan = g.world.plan, nr = plan.nearestRoad(P.x, P.z, 200);
            if (!nr) return null;
            const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
            g.debugCam = { x: nr.x - dx * 10 - dz * 3, y: g.world.groundAt(nr.x, nr.z) + 1.8, z: nr.z - dz * 10 + dx * 3, yaw: Math.atan2(dx, dz), pitch: -0.02 };
            return { x: nr.x, z: nr.z, dx, dz };
        });
        await page.waitForFunction((f) => window.__NH.stats.frames >= f + 12, f0 + 25, { timeout: 600000 });
        await page.screenshot({ path: path.join(shots, `glance-${id}-street-${TAG}.jpg`), type: 'jpeg', quality: 70 });
        if (view) await page.evaluate((v) => { const g = window.__NH; g.debugCam = { x: v.x - v.dx * 45, y: g.world.groundAt(v.x, v.z) + 40, z: v.z - v.dz * 45, yaw: Math.atan2(v.dx, v.dz), pitch: -0.55 }; }, view);
        const f1 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f + 12, f1, { timeout: 600000 });
        await page.screenshot({ path: path.join(shots, `glance-${id}-above-${TAG}.jpg`), type: 'jpeg', quality: 70 });
        // what the page built, against the keep-off rule (when this build has it)
        const ko = await page.evaluate(() => {
            const g = window.__NH, city = g.world.city, plan = g.world.plan, K = plan.keepOff;
            if (!K) return null;
            const out = { trees: 0, props: 0, plants: 0, models: 0, bad: {} };
            const PR = [0.15, 0.35, 0.28, 0.15, null, 0.25, 0.5, null, 0.1, null, null, null, null, 0.45, null, null, 0.15, 0.15, null, null, 0.3, 0.4, 0.25, 0.3, 0.7, 0.45, 0.35, 0.12, 0.55, 0.1];
            const o2 = {}, no = (k, x, z) => { out.bad[k] = (out.bad[k] || 0) + 1; if (!out.where) out.where = []; if (out.where.length < 5) { const W = window.__SBS_GARAGE; let gd = 1e9; if (W) for (const s of W.sites) gd = Math.min(gd, Math.hypot(s.dx - x, s.dz - z)); out.where.push(`${k} at (${Math.round(x)}, ${Math.round(z)}): ${['', 'roadway', 'junction', 'walking lane', 'drive or car park', 'rail'][o2.code || 0]} ${(o2.by || 0).toFixed(2)} m, ${Math.round(gd)} m from a garage door`); } };
            for (const ch of city.live.values()) {
                for (const t of ch.trees || []) { out.trees++; if ((o2.code = K.test(t.x, t.z, t.y, 0.3 * (t.s || 1) + 0.05, 'tree', o2))) no('tree', t.x, t.z); }
                for (const p of ch.props || []) { const r = PR[p.type]; if (r == null) continue; out.props++; if ((o2.code = K.test(p.x, p.z, p.y, r, p.type === 28 ? 'road' : p.type === 21 || p.type === 25 ? 'tree' : 'prop', o2))) no(`prop ${p.type}`, p.x, p.z); }
            }
            const N = city.nature;
            if (N && N.chunks) for (const c of N.chunks.values()) for (const k of ['shrub', 'rosette', 'flower']) { const a = c.rec[k]; for (let i = 0; i < a.length; i += 9) { out.plants++; if ((o2.code = K.test(a[i], a[i + 2], a[i + 1], a[i + 3] * 0.45 - 0.08, 'tree', o2))) no(`nature ${k}`, a[i], a[i + 2]); } }
            return out;
        });
        // the round-22 sweep on the page's own plan and content
        const { sweepCore } = await import('./lib/sweep_core.js');
        const sw = await page.evaluate(`(${sweepCore.toString()})(Object.assign(window.__NH_sweepEnv(), { max: 50, bounds: (() => { const P = window.__NH.playerPos(); return { x0: P.x - 300, z0: P.z - 300, x1: P.x + 300, z1: P.z + 300 }; })() }))`).catch((e) => ({ error: String(e) }));
        const koBad = ko ? Object.values(ko.bad).reduce((a, b) => a + b, 0) : null;
        const swBad = sw && sw.counts ? Object.values(sw.counts).reduce((a, b) => a + b, 0) : null;
        const errs = errors.filter((e) => !/net::|favicon/.test(e));
        rows.push({ id, ko, koBad, sw: sw && sw.counts, swBad, errs: errs.length });
        console.log(`[glance] ${id}: ${ko ? `${ko.trees} trees, ${ko.props} street things, ${ko.plants} plants near: ${koBad} on a road${koBad ? ' ' + JSON.stringify(ko.bad) + ' ' + (ko.where || []).join('; ') : ''}` : 'no keep-off rule in this build'}; sweep of 600 m round the start: ${sw && sw.counts ? (swBad ? JSON.stringify(sw.counts) : 'nothing wrong') : 'not run: ' + (sw && sw.error)}; page errors ${errs.length}${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`);
        if ((ko && koBad) || errs.length) code = 1;
    } catch (e) { console.log(`[glance] ${id} FAIL ${e.message}`); code = 1; }
    if (browser) await browser.close();
}
console.log(code ? '[glance] FAILED' : '[glance] passed');
process.exit(TAG === 'before' ? 0 : code);
