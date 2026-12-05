// Round 23 (polish): homes to buy in a city that is not Miami (game/propsites.js, by rule on the city's own districts), in the
// running game.
//
//   NH_HTML=<built file> NH_CITY=newyork|atlanta|losangeles|lasvegas node web/test/r23homes.mjs
//
// Checked: the property list has homes (5 to 9) as well as the businesses; each home's sign is on the map and on land; a
// home is bought (with the money for it), the bed works (six hours on, health back, the game saved) and after a reload the
// home is still owned; the saved game is the city's own (its own key). Exit code 1 on a failure.
import { CITY, openCity, play, waitTitle } from './lib/city.mjs';

let fails = 0, o = null;
const check = (ok, msg) => { console.log(`[r23homes] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    const r = await page.evaluate(() => {
        const g = window.__NH, P = g.property, w = g.world;
        const homes = P.sites.filter((s) => s.type === 'home'), biz = P.sites.filter((s) => s.type === 'biz');
        const blips = []; P.blips(blips);
        return { homes: homes.map((h) => ({ id: h.id, name: h.name, price: h.price, land: w.groundAt(h.x, h.z) > (w.waterLevelAt ? w.waterLevelAt(h.x, h.z) : -1e9), blip: blips.some((b) => Math.abs(b.x - h.x) < 1 && Math.abs(b.z - h.z) < 1) })), biz: biz.length };
    });
    for (const h of r.homes) console.log(`[r23homes]   ${h.id.padEnd(28)} ${String(h.price).padStart(7)}  ${h.name}${h.land ? '' : ' (IN WATER)'}${h.blip ? '' : ' (no map mark)'}`);
    check(r.homes.length >= 5 && r.homes.length <= 9, `${CITY}: ${r.homes.length} homes for sale beside ${r.biz} businesses`);
    check(r.homes.every((h) => h.land && h.blip), 'every home stands on land and is marked on the map');
    const cheap = r.homes.slice().sort((a, b) => a.price - b.price)[0];
    const buy = await page.evaluate(async (id) => {
        const g = window.__NH, P = g.property, s = P.byId.get(id);
        g.money = s.price + 1000;
        const ok = P.buy(id);
        const owned = !!P.own[id];
        const h0 = g.hour; g.loadouts[g.who].health = 40;
        const slept = P.sleep(id);
        await new Promise((res) => setTimeout(res, 2500));
        return { ok, owned, slept, hours: +(((g.hour - h0) % 24 + 24) % 24).toFixed(1), health: g.loadouts[g.who].health, money: g.money, key: Object.keys(localStorage).filter((k) => /^sbs\.save/.test(k)) };
    }, cheap.id);
    check(buy.owned, `bought ${cheap.name} for ${cheap.price} (left with ${buy.money})`);
    check(buy.slept === true && Math.abs(buy.hours - 6) < 0.6 && buy.health === 100, `slept there: ${buy.hours} hours on, health ${buy.health}`);
    check(buy.key.some((k) => k.endsWith(`.${CITY}`)), `the game was saved under the city's own key (${buy.key.join(', ')})`);
    // a reload: the home is still the player's
    await page.reload();
    await waitTitle(page);
    await play(page, true);
    const after = await page.evaluate((id) => !!window.__NH.property.own[id], cheap.id);
    check(after, 'after a reload and Continue, the home is still owned');
    if (o.errors.length) check(false, `page errors: ${o.errors.slice(0, 3).join(' | ')}`);
} catch (e) { console.log('[r23homes] failed:', e.message); fails++; } finally { if (o) await o.browser.close(); }
console.log(fails ? `[r23homes] FAILED (${fails})` : '[r23homes] passed');
process.exit(fails ? 1 : 0);
