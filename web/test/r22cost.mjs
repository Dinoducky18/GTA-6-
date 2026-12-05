// Round 22 (graphics): what the round's features cost in a frame, from fixed views with the world's time held still,
// each feature switched off and on again in turn (so the numbers compared share one view and one run).
//   NH_HTML=<file> NH_CITY=newyork node web/test/r22cost.mjs [--quality high] [--secs 6] [--rounds 3]
// Features:
//   night    the city's night (render/citynight.js): glows, screens among the extra lights, the windows' rule;
//            measured at night beside the city's first screen
//   seasons  the season's leaves (colour, bare trees: the leaves' own shader lines); measured by day in a park, on
//            the day of the year given (--doy 20: winter, the dearest case: most leaf pixels take the discard)
// Prints the frame time with everything on and how much shorter the frame is with each feature off (software
// drawing: the absolute times are those of this machine, the share of a frame is what carries over). A negative
// number: the frame got longer with the feature off, the noise of the machine. At Low and Medium the night is off by
// rule, so its row there shows only that noise. Exit code 1 if a feature costs more than --limit percent (default 5).
import path from 'node:path';
import { CITY } from './lib/city.mjs';
import { openAt } from './lib/r22.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const quality = arg("quality", "high"), secs = Number(arg("secs", 8)), rounds = Number(arg("rounds", 6)), limit = Number(arg('limit', 5));
let code = 0, o = null;
try {
    o = await openAt(CITY, { quality, width: 640, height: 360, resScale: 0.5, doy: arg('doy', '20') });
    const page = o.page;
    const measure = () => page.evaluate((ms) => new Promise((res) => { const g = window.__NH, f0 = g.stats.frames, t0 = performance.now(); setTimeout(() => res((performance.now() - t0) / Math.max(1, g.stats.frames - f0)), ms); }), secs * 1000);
    const views = await page.evaluate(() => {
        const g = window.__NH, w = g.world, cn = g.cityNight, P = g.playerPos(), gy = (x, z) => w.groundAt(x, z), V = {};
        const look = (x, y, z, tx, ty, tz) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), px: tx, pz: tz });
        const e = cn && cn.emitters[0];
        if (e) { const nr = w.plan.nearestRoad(e.x, e.z, 120); let ax = 0, az = 1, rx = e.x, rz = e.z; if (nr) { const A = w.plan.nodes[nr.edge.a], B = w.plan.nodes[nr.edge.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; ax = (B.x - A.x) / l; az = (B.z - A.z) / l; rx = nr.x; rz = nr.z; } V.night = look(rx - ax * 34 + az * 2.5, gy(rx - ax * 34, rz - az * 34) + 1.9, rz - az * 34 - ax * 2.5, rx + ax * 30, gy(rx, rz) + 9, rz + az * 30); }
        else V.night = look(P.x, gy(P.x, P.z) + 2.2, P.z, P.x + 30, gy(P.x, P.z) + 8, P.z + 30);
        const T = w.content.trees || []; let best = null, bn = 0;
        for (let i = 0; i < T.length; i += 37) { const t = T[i]; if (Math.hypot(t.x - P.x, t.z - P.z) > 2500) continue; let n = 0; for (let k = Math.max(0, i - 60); k < Math.min(T.length, i + 60); k++) if (Math.hypot(T[k].x - t.x, T[k].z - t.z) < 60) n++; if (n > bn) { bn = n; best = t; } }
        V.seasons = best ? look(best.x - 26, gy(best.x, best.z) + 5, best.z + 30, best.x, gy(best.x, best.z) + 6, best.z) : V.night;
        // the switches
        const c = w.city, wx = w.weather;
        const m = c.decidCrown && c.decidCrown.material, pr = m && g.renderer.properties.get(m), u2 = pr && pr.uniforms && pr.uniforms.uLeafSeason2, u1 = pr && pr.uniforms && pr.uniforms.uLeafSeason;
        let keepWx = wx.cityWx;
        window.__F = {
            night: { off: () => { if (cn) cn.disabled = true; }, on: () => { if (cn) cn.disabled = false; } },
            seasons: { off: () => { keepWx = wx.cityWx; wx.cityWx = null; if (u2) u2.value.set(0, 0, 0, 0); if (u1) u1.value.set(0, 0); }, on: () => { wx.cityWx = keepWx; } },
        };
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        return V;
    });
    const out = {};
    for (const [f, hour] of [['night', 22], ['seasons', 13]]) {
        const v = views[f];
        await page.evaluate(([v, hour]) => { const g = window.__NH; g.hour = hour; g.debugCam = v; if (g.world.focus) g.world.focus(v.px, v.pz); }, [v, hour]);
        await page.waitForTimeout(12000);
        await page.evaluate((hour) => { const g = window.__NH; g.hour = hour; g.timeScale = 0.0001; }, hour);
        await page.waitForTimeout(4000);
        await measure();
        const base = [], gain = [];
        for (let r = 0; r < rounds; r++) {
            const b0 = await measure();
            await page.evaluate((f) => window.__F[f].off(), f);
            await page.waitForTimeout(800);
            const t = await measure();
            await page.evaluate((f) => window.__F[f].on(), f);
            await page.waitForTimeout(800);
            const b1 = await measure();
            base.push((b0 + b1) / 2); gain.push((b0 + b1) / 2 - t);
        }
        await page.evaluate(() => { window.__NH.timeScale = 1; });
        const mb = base.reduce((a, b) => a + b, 0) / base.length, mg = gain.reduce((a, b) => a + b, 0) / gain.length;
        // the median is steadier than the mean on a shared machine
        const sorted = gain.slice().sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
        out[f] = { frame: mb, gain: mg, median: med, pct: med / mb * 100 };
        const st = await page.evaluate(() => { const g = window.__NH, cn = g.cityNight, s = g.season; return { cnOn: cn && cn.on, glows: cn && cn.mesh.visible ? cn.n : 0, season: s && s.name, bare: s && +s.bare.toFixed(2), programs: g.renderer.info.programs.length }; });
        console.log(`[r22cost] ${CITY} ${quality} ${f}: ${mb.toFixed(1)} ms a frame; with it off the frame is shorter by ${gain.map((x) => x.toFixed(1)).join(' / ')} ms (median ${med.toFixed(1)} ms, ${(med / mb * 100).toFixed(1)} % of a frame); ${JSON.stringify(st)}`);
    }
    const total = Math.max(0, out.night.pct) + Math.max(0, out.seasons.pct);
    console.log(`[r22cost] ${CITY} ${quality}: night ${out.night.pct.toFixed(1)} % + seasons ${out.seasons.pct.toFixed(1)} % of a frame (limit ${limit} % together)`);
    if (total > limit) { console.log(`[r22cost] FAIL over the limit`); code = 1; }
} catch (e) { console.log(`[r22cost] ${String(e.stack || e.message).split('\n').slice(0, 4).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[r22cost] page errors: ${o.errors.slice(0, 4).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[r22cost] FAILED' : '[r22cost] passed');
process.exit(code);
