// Round 22 (graphics): the seasons of a city.
//   node web/test/r22seasons.mjs --node                     the calendar's arithmetic only (no browser, a second)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/r22seasons.mjs [--cities newyork,losangeles,miami]
// In the browser, for each city: the game's `game.season` on each season of the Season setting, the leaves' uniforms
// (autumn colour, bare trees, blossom), the snow that lies in winter and is gone in summer, the temperature, the sun's
// height at noon; and that changing the season in play compiles no shader. Exit code 1 on a failure.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seasonAt, seasonName, realDayOfYear, SEASON_DAY } from '../src/world/season.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[r22seasons] FAIL ${msg}`); } };
const log = (s) => console.log(`[r22seasons] ${s}`);

// ---------------------------------------------------------------- the arithmetic
{
    const NY = { climate: 'temperate', tmeanYear: 13, tswing: 12 }, ATL = { climate: 'humid', tmeanYear: 17, tswing: 10 }, LA = { climate: 'dry', tmeanYear: 19, tswing: 5 }, LV = { climate: 'desert', tmeanYear: 23, tswing: 11 };
    check(seasonName(20) === 'winter' && seasonName(105) === 'spring' && seasonName(200) === 'summer' && seasonName(290) === 'autumn' && seasonName(350) === 'winter', 'the names of the seasons by the day of the year');
    const w = seasonAt(SEASON_DAY.winter, NY), sp = seasonAt(SEASON_DAY.spring, NY, {}), su = seasonAt(SEASON_DAY.summer, NY, {}), au = seasonAt(SEASON_DAY.autumn, NY, {});
    check(w.bare > 0.95 && w.snowCover > 5 && w.autumn === 0 && w.blossom === 0 && w.clothes === 'winter', `New York in winter: ${JSON.stringify(w)}`);
    check(sp.blossom > 0.9 && sp.bare < 0.3 && sp.snowCover === 0, `New York in spring: ${JSON.stringify(sp)}`);
    check(su.blossom === 0 && su.bare === 0 && su.autumn === 0 && su.snowCover === 0 && su.clothes === 'summer', `New York in summer: ${JSON.stringify(su)}`);
    check(au.autumn > 0.9 && au.bare < 0.2 && au.snowCover === 0, `New York in autumn: ${JSON.stringify(au)}`);
    const aw = seasonAt(SEASON_DAY.winter, ATL, {}), lw = seasonAt(SEASON_DAY.winter, LA, {}), vw = seasonAt(SEASON_DAY.winter, LV, {}), mw = seasonAt(SEASON_DAY.winter, null, {});
    check(aw.bare > 0.95 && aw.snowCover > 1 && aw.snowCover < w.snowCover, `Atlanta in winter: bare trees and a thinner cover than New York (${JSON.stringify(aw)})`);
    check(lw.bare === 0 && lw.autumn === 0 && lw.snowCover === 0 && lw.light && lw.dec < -0.3, `Los Angeles in winter: only the light and the temperature (${JSON.stringify(lw)})`);
    check(vw.bare === 0 && vw.snowCover === 0 && vw.light, `Las Vegas in winter: only the light and the temperature (${JSON.stringify(vw)})`);
    check(mw.bare === 0 && mw.autumn === 0 && mw.blossom === 0 && mw.snowCover === 0 && !mw.light && !mw.city, `Miami: nothing follows the season (${JSON.stringify(mw)})`);
    // the year has no seam: the day before and after new year are alike, and every value stays within 0..1
    const a = seasonAt(364, NY, {}), b = seasonAt(0, NY, {});
    check(Math.abs(a.bare - b.bare) < 0.02 && Math.abs(a.winter - b.winter) < 0.02 && Math.abs(a.snowCover - b.snowCover) < 0.3, 'a jump at new year');
    let ok = true;
    for (let d = 0; d < 365; d++) { const s = seasonAt(d, NY, {}); for (const k of ['autumn', 'bare', 'blossom', 'winter']) if (!(s[k] >= 0 && s[k] <= 1)) ok = false; if (s.autumn > 0.3 && s.blossom > 0.3) ok = false; }
    check(ok, 'a value outside 0..1, or autumn colour and blossom at once');
    const r = realDayOfYear(new Date(2026, 11, 4));
    check(r === 337, `4 December is day 337, not ${r}`);
    log(`arithmetic: New York winter ${JSON.stringify({ bare: +w.bare.toFixed(2), snow: +w.snowCover.toFixed(1) })}, spring blossom ${sp.blossom.toFixed(2)}, autumn ${au.autumn.toFixed(2)}; Atlanta winter snow ${aw.snowCover.toFixed(1)} cm; today is day ${realDayOfYear()} (${seasonName(realDayOfYear())})`);
}
if (process.argv.includes('--node')) { console.log(fails ? `[r22seasons] FAILED (${fails})` : '[r22seasons] passed (arithmetic)'); process.exit(fails ? 1 : 0); }

// ---------------------------------------------------------------- in the game
process.env.NH_CITY = process.env.NH_CITY || 'newyork';
const { openAt } = await import('./lib/r22.mjs');
const cities = arg('cities', 'newyork,losangeles,miami').split(',');
for (const city of cities) {
    let o = null;
    try {
        o = await openAt(city, { quality: 'high' });
        const page = o.page;
        await page.waitForTimeout(3000);
        const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        const out = {};
        for (const season of ['winter', 'spring', 'summer', 'autumn']) {
            await page.evaluate((season) => {
                const g = window.__NH, w = g.world.weather;
                g.settings.season = season; g.settings.weather = 'clear'; g.wx.applySettings(); w.setting = 'clear'; w.set('clear', true); g.hour = 12;
                // the calendar's day at once, and the ground brought up to it (a few game hours of the ground's own step)
                w.sim.season = season; w.sim.updateSyn();
            }, season);
            // the ground grid is brought up to date a row or two a frame: give it its turn, at noon
            for (let i = 0; i < 14; i++) { await page.evaluate(() => { const g = window.__NH; g.hour = 12; const s = g.world.weather.sim; if (s.advance) s.advance(0.2, 12); }); await page.waitForTimeout(700); }
            out[season] = await page.evaluate(() => {
                const g = window.__NH, w = g.world.weather, c = g.world.city, s = g.season;
                const P = g.playerPos(), gr = w.sim.groundAt(P.x, P.z, {});
                const m = c.decidCrown && c.decidCrown.material, pr = m && g.renderer.properties.get(m), u = pr && pr.uniforms;
                let mx = 0; for (let i = 0; i < w.sim.snowD.length; i++) mx = Math.max(mx, w.sim.snowD[i]);
                return { name: s.name, doy: Math.round(s.doy), city: s.city, autumn: +s.autumn.toFixed(2), bare: +s.bare.toFixed(2), blossom: +s.blossom.toFixed(2), snowCover: +s.snowCover.toFixed(1), clothes: s.clothes,
                    u1: u && u.uLeafSeason ? Array.from(u.uLeafSeason.value.toArray()).map((v) => +v.toFixed(2)) : null, u2: u && u.uLeafSeason2 ? Array.from(u.uLeafSeason2.value.toArray()).map((v) => +v.toFixed(2)) : null,
                    snowHere: +gr.snow.toFixed(1), snowMax: +mx.toFixed(1), temp: +w.temp.toFixed(1), tmean: +w.sim.syn.tmean.toFixed(1), sunY: +g.world.sky.sunDir.y.toFixed(3), shadow: c.decidCrown ? c.decidCrown.castShadow : null, grip: +w.gripK.toFixed(2) };
            });
            log(`${city} ${season}: ${JSON.stringify(out[season])}`);
            if (arg('shots', '')) await page.screenshot({ path: path.join(here, 'shots', 'r22', 'gfx', `season_${city}_${season}.jpg`), type: 'jpeg', quality: 82 });
        }
        const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
        check(programs1 === programs0, `${city}: changing the season compiled ${programs1 - programs0} shader program(s)`);
        const W = out.winter, S = out.spring, U = out.summer, A = out.autumn;
        check(W.name === 'winter' && S.name === 'spring' && U.name === 'summer' && A.name === 'autumn', `${city}: game.season does not follow the setting`);
        if (city === 'newyork' || city === 'atlanta') {
            check(W.bare > 0.9 && W.u2 && W.u2[0] > 0.9 && W.u2[2] === 1, `${city} winter: the trees are not bare (${JSON.stringify(W)})`);
            check(W.snowMax > 2 && U.snowMax < 0.2, `${city}: snow should lie in winter (${W.snowMax} cm) and not in summer (${U.snowMax} cm)`);
            check(S.blossom > 0.8 && S.u2[1] > 0.8, `${city} spring: no blossom (${JSON.stringify(S)})`);
            check(A.autumn > 0.8 && A.u1[1] > 0.8, `${city} autumn: no autumn colour (${JSON.stringify(A)})`);
            check(U.u2[0] === 0 && U.u2[1] === 0 && U.u1[1] === 0, `${city} summer: the trees are not plain green (${JSON.stringify(U)})`);
            check(W.shadow === false && U.shadow === true, `${city}: a bare crown should throw no shadow, a full one should`);
            check(W.grip > 0.6, `${city} winter: the lying snow makes the roads too slippery (grip ${W.grip})`);
        } else if (city !== 'miami') {
            check(W.bare === 0 && A.autumn === 0 && S.blossom === 0 && W.snowMax < 0.2, `${city}: the trees or the ground follow the season, only the light and the temperature should (${JSON.stringify(W)})`);
        }
        if (city !== 'miami') {
            check(W.city && W.tmean < U.tmean - 4, `${city}: winter (${W.tmean} C) is not colder than summer (${U.tmean} C)`);
            check(W.sunY < U.sunY - 0.2, `${city}: the noon sun is not lower in winter (${W.sunY}) than in summer (${U.sunY})`);
        } else {
            check(!W.city && W.u2 && W.u2.every((v) => v === 0), `miami: the city-season uniform is not zero (${JSON.stringify(W.u2)})`);
            check(Math.abs(W.sunY - U.sunY) < 0.001 && W.snowMax < 0.2, `miami: the sun or the ground follows the season (${W.sunY} / ${U.sunY}, snow ${W.snowMax})`);
        }
    } catch (e) { fails++; log(`${city}: ${String(e.stack || e.message).split('\n').slice(0, 3).join(' ')}`); }
    if (o) { if (o.errors.length) { fails++; log(`${city}: page errors (${o.errors.length}): ${o.errors.slice(0, 5).join(' | ')}`); } await o.browser.close(); }
}
console.log(fails ? `[r22seasons] FAILED (${fails})` : '[r22seasons] passed');
process.exit(fails ? 1 : 0);
