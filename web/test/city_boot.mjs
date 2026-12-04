// A city boots (round 21): the page opens in the city, reaches the title screen and a new game starts in
// it, with no page error. Prints the time to the title screen and where the player stands; a picture of
// the first view goes to web/test/shots/r21/<city>/boot.jpg.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_boot.mjs
import path from 'node:path';
import { CITY, HTML, openCity, play, info, shotDir } from './lib/city.mjs';

let code = 0, o = null;
try {
    o = await openCity(CITY);
    const t = await o.page.evaluate(() => ({ ed: window.__NH_EDITION, cities: window.__NH_CITIES, city: window.__NH.cities.here.id, sub: document.querySelector('#title .sub').textContent, log: window.__NH.world.buildLog }));
    console.log(`[city_boot] ${path.basename(HTML)} ${CITY}: edition ${t.ed}, cities in the file ${JSON.stringify(t.cities)}, title screen in ${(o.bootMs / 1000).toFixed(1)} s ("${t.sub}")`);
    console.log(`[city_boot] world build: ${t.log.join(', ')}`);
    if (t.city !== CITY) { console.log(`[city_boot] FAIL the page plays ${t.city}, not ${CITY}`); code = 1; }
    await play(o.page);
    const i = await info(o.page);
    console.log(`[city_boot] in play: ${JSON.stringify(i)}`);
    if (Math.abs(i.y - i.ground) > 3) { console.log('[city_boot] FAIL the player is not on the ground'); code = 1; }
    await o.page.waitForTimeout(4000);
    // memory after a few seconds of play (the same numbers for Miami with NH_CITY=miami: the comparison of the report)
    const mem = await o.page.evaluate(() => { const m = performance.memory, g = window.__NH, p = g.world.plan; return { heapMB: m ? Math.round(m.usedJSHeapSize / 1048576) : -1, totalMB: m ? Math.round(m.totalJSHeapSize / 1048576) : -1, heightMapMB: Math.round(p.hm.length * 4 / 1048576), junctions: p.nodes.length, roads: p.edges.length, gpuMB: g.gpuMem && g.gpuMem.report ? Math.round(g.gpuMem.report().total / 1048576) : -1 }; });
    console.log(`[city_boot] memory: ${JSON.stringify(mem)}`);
    await o.page.screenshot({ path: path.join(shotDir(), 'boot.jpg'), type: 'jpeg', quality: 80 });
} catch (e) { console.log(`[city_boot] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o && o.warnings.length) { const u = [...new Set(o.warnings.map((w) => w.replace(/[-\d.]+/g, '#')))]; console.log(`[city_boot] warnings from the game (${o.warnings.length}, ${u.length} different): ${u.slice(0, 12).join(' | ')}`); }
if (o) { if (o.errors.length) { console.log(`[city_boot] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_boot] FAILED' : '[city_boot] passed');
process.exit(code);
