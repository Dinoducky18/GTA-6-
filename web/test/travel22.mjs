// Round 22: the wallet, the traveller record and the flight scenes (game/travel/).
//   node web/build.mjs --lite && [NH_CITY=newyork] node web/test/travel22.mjs
// Miami -> the city -> Miami, as a player does it: the phone's Flights app books a ticket, the desk at the flight
// point takes the wallet, the departure scene runs to its end (first flight) or is skipped (second), the loading
// card of the destination is shown, the arrival scene runs or is skipped, the character stands at the
// destination's flight point, the money arrives with the destination's first character, and the record (its own
// key) counts cities, flights and money. Saved games made before this round (no record, or a damaged one) load.
import { CITY, openCity, play, waitTitle } from './lib/city.mjs';

let code = 0, o = null;
const log = (...a) => console.log('[travel22]', ...a);
const fail = (m) => { console.log(`[travel22] FAIL ${m}`); code = 1; };
const KEY = 'sbs.traveller.v1';
const playing = (page) => page.waitForFunction(() => window.__NH_started && window.__NH && (window.__NH.state === 'playing' || (window.__NH.state === 'modal' && window.__NH.travel && window.__NH.travel.scene.on)), null, { timeout: 600000 });
const rec = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
// at the nearest flight point, on foot, with the cities' own check run
const toPoint = (page) => page.evaluate(() => {
    const g = window.__NH, T = g.travel, p = T.nearestPoint();
    if (g.mode === 'drive') g.exitVehicle();
    g.player.place(p.x + 2, g.world.groundAt(p.x + 2, p.z, 300), p.z, 0);
    g.cities.t = 0; g.cities.update(0.3); T.update(0.016);
    return { name: p.name, near: !!g.cities.near, offer: T.offer.text, at: !!T.atPoint(), craft: T.craftAt(p) };
});
// the scene from its start to its end: sampled until the page goes (depart) or the game is playing (arrive)
async function watchScene(page, how) {
    let last = { t: 0 }, seen = false;
    for (let i = 0; i < 400; i++) {
        let s = null;
        try { s = await page.evaluate(() => { const T = window.__NH && window.__NH.travel; if (!T) return null; const S = T.scene; return { on: S.on, t: S.t, kind: S.kind, craft: S.craftKind, vis: !!(S.craft && S.craft.visible), y: S.craft ? S.craft.position.y - S.p.y : 0, last: S.last, state: window.__NH.state, bar: !!document.getElementById('flightbar') && document.getElementById('flightbar').style.display !== 'none', card: document.getElementById('flightcard') ? document.getElementById('flightcard').dataset.city : null }; }); } catch (e) { break; }
        if (!s) break;
        if (s.on) { seen = true; last = s; if (how === 'key' && s.t > 0.5) { await page.keyboard.press('Enter'); how = 'done'; } else if (how === 'click' && s.t > 0.6) { await page.click('#flightbar'); how = 'done'; } }
        else if (seen) { last = { ...last, ended: s.last, card: s.card }; break; }
        await page.waitForTimeout(100);
    }
    return { seen, ...last };
}
try {
    o = await openCity('miami', { width: 480, height: 270 });
    const page = o.page;
    // (NH_URL=http://localhost:8123/SBS-SandboxSimulator-lite.html: the same over http, from a server of your own)
    if (process.env.NH_URL) { await page.goto(process.env.NH_URL); await waitTitle(page); log(`over http: ${process.env.NH_URL}`); }
    await page.evaluate((k) => { localStorage.removeItem(k); }, KEY);
    const note0 = await page.evaluate(() => (document.getElementById('travelnote') || {}).textContent || null);
    log(`title screen: ${note0}`);
    if (!note0 || !/Traveller/.test(note0)) fail('no traveller line on the title screen');
    await play(page);
    // ---- the rules of the wallet
    const rules = await page.evaluate(() => {
        const g = window.__NH, T = g.travel;
        g.money = 1e6; const cap = T.clampAmount(1e6);
        g.money = 100; const poor = T.clampAmount(5000);
        g.money = 6000;
        // storage refused: nothing taken, nothing carried
        const set = Storage.prototype.setItem, fly = g.cities.fly;
        Storage.prototype.setItem = function (k, v) { if (k === 'sbs.traveller.v1') throw new Error('full'); return set.call(this, k, v); };
        g.cities.fly = () => false;
        const went = T.depart('newyork', 1000, { scene: false });
        Storage.prototype.setItem = set; g.cities.fly = fly;
        const kept = g.money; T.busy = false;
        T.rec.flights = 0; T.store();
        try { sessionStorage.removeItem('sbs.flight'); localStorage.removeItem('sbs.flight'); } catch (e) { /* none */ }
        const card = document.getElementById('flightcard'); if (card) card.remove();
        g.save('auto', true);
        return { cap, poor, went, kept, pending: T.rec.pending.length, saved: g.saveOk };
    });
    log(`wallet rules: ${JSON.stringify(rules)}`);
    if (rules.cap !== 200000) fail(`the cap is ${rules.cap}, not 200000`);      // (round 31: 2026 dollars, $25,000 x 8)
    if (rules.poor + Math.max(26, Math.round(rules.poor * 0.04)) > 100) fail(`a character with $100 could carry $${rules.poor}`);
    if (rules.kept !== 6000 || rules.pending) fail(`with the record's storage refused, money was taken: ${JSON.stringify(rules)}`);
    // ---- the phone: the Flights app, a ticket, the way to the flight point
    const ph = await page.evaluate((city) => {
        const g = window.__NH, T = g.travel, el = document.createElement('div');
        g.cities.flightScreen(el);
        const cities = [...el.querySelectorAll('[data-city]')].map((x) => x.dataset.city), amounts = [...el.querySelectorAll('[data-amount]')].map((x) => +x.dataset.amount), trav = [...el.querySelectorAll('[data-trav]')].map((x) => x.textContent);
        const ok = T.book(city, 2000);
        return { cities, amounts, trav, ok, ticket: T.ticket, way: !!(g.nav.waypoint || g.nav.target || g.nav.dest), app: g.phone.apps.some((a) => a.id === 'flights') };
    }, CITY);
    log(`phone: ${JSON.stringify(ph)}`);
    if (!ph.app || !ph.cities.includes(CITY) || !ph.amounts.includes(4000) || ph.trav.length < 3) fail('the Flights app does not show the cities, the wallet and the record');
    if (!ph.ok || !ph.ticket || ph.ticket.amount !== 2000) fail('no ticket was booked');
    // ---- the flight point: the desk, the departure scene to its end
    const pt = await toPoint(page);
    log(`flight point: ${JSON.stringify(pt)}`);
    if (!pt.near || !pt.at || !/board the flight/.test(pt.offer)) fail('the flight point does not offer the booked flight');
    const desk = await page.evaluate(() => { const g = window.__NH, T = g.travel; const ok = T.desk(); const html = T.deskHtml(); return { ok: !!ok, open: g.panel.isOpen, to: T.to, amount: T.amount, has: /Board the flight/.test(html) && /arrives with/.test(html) }; });
    log(`desk: ${JSON.stringify(desk)}`);
    if (!desk.open || desk.to !== CITY || desk.amount !== 2000 || !desk.has) fail('the flight desk did not open with the ticket');
    let nav = page.waitForNavigation({ timeout: 120000 });
    await page.evaluate(() => { window.__NH.travel.deskAct({ do: 'go' }); });
    let sc = await watchScene(page, 'none');
    log(`departure (not skipped): ${JSON.stringify({ seen: sc.seen, t: +(sc.t || 0).toFixed(2), kind: sc.kind, craft: sc.craft, up: +(sc.y || 0).toFixed(1), bar: sc.bar })}`);
    if (!sc.seen || sc.kind !== 'depart') fail('no departure scene');
    if (sc.t > 8) fail(`the departure scene ran ${sc.t.toFixed(1)} s`);
    if (sc.t < 5) fail(`the departure scene ended early (${(sc.t || 0).toFixed(1)} s) without a skip`);
    if (!(sc.y > 5)) fail('the aircraft did not leave the ground');
    if (!sc.bar) fail('the scene did not say how to skip it');
    await nav;
    await playing(page);
    const card = await page.evaluate(() => ({ shown: window.__NH_flightcard || null, state: window.__NH.state, scene: window.__NH.travel.scene.on ? window.__NH.travel.scene.kind : null }));
    log(`after the reload: ${JSON.stringify(card)}`);
    if (card.shown !== CITY) fail('the loading card of the destination was not shown');
    if (card.scene !== 'arrive') fail('no arrival scene');
    sc = await watchScene(page, 'none');
    log(`arrival (not skipped): ${JSON.stringify({ seen: sc.seen, t: +(sc.t || 0).toFixed(2), craft: sc.craft, ended: sc.ended })}`);
    if (sc.t > 8) fail(`the arrival scene ran ${sc.t.toFixed(1)} s`);
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    await page.waitForTimeout(900);
    let a = await page.evaluate(() => { const g = window.__NH, T = g.travel, P = g.playerPos(), p = T.points()[0]; return { city: g.cities.here.id, d: Math.round(Math.hypot(P.x - p.x, P.z - p.z)), mode: g.mode, y: +(P.y - g.world.groundAt(P.x, P.z, 300)).toFixed(1), who: g.who, money: g.money, start: g.roster.chars[0].def.money, first: g.roster.chars[0].name, delivered: T.lastDelivery, card: !!document.getElementById('flightcard'), note: (document.getElementById('travelnote') || {}).textContent }; });
    let r = await rec(page);
    log(`arrived: ${JSON.stringify(a)}`); log(`record: ${JSON.stringify(r)}`);
    if (a.city !== CITY) fail(`arrived in ${a.city}`);
    if (a.d > 15 || a.mode !== 'foot' || Math.abs(a.y) > 2) fail('the character is not standing at the destination\'s flight point');
    if (a.money !== a.start + 2000) fail(`the first character has $${a.money}, not their starting cash $${a.start} + $2,000`);      // (round 31: starting cash from prices.js)
    if (a.card) fail('the loading card is still up');
    if (!r || r.flights !== 1 || r.moved !== 2000 || r.fees !== 80 || r.pending.length || !r.visited.miami || !r.visited[CITY]) fail('the record is wrong after the first flight');
    // ---- back, both scenes skipped (a key, then a click), from a character who is not the first
    const back = await page.evaluate(() => { const g = window.__NH; g.noSwitch = null; g.switchCharacter(1); g.money = 3000; g.save('auto', true); return { who: g.who, name: g.roster.chars[1].name }; });
    await toPoint(page);
    nav = page.waitForNavigation({ timeout: 120000 });
    await page.evaluate(() => { window.__NH.travel.depart('miami', 1000); });
    sc = await watchScene(page, 'key');
    log(`departure (skipped with Enter, by ${back.name}): ${JSON.stringify({ seen: sc.seen, t: +(sc.t || 0).toFixed(2), craft: sc.craft })}`);
    if (!sc.seen || sc.t > 3) fail('the departure scene was not skipped');
    await nav;
    await playing(page);
    sc = await watchScene(page, 'click');
    log(`arrival (skipped with a click): ${JSON.stringify({ seen: sc.seen, t: +(sc.t || 0).toFixed(2), ended: sc.ended })}`);
    if (!sc.seen || !sc.ended || !sc.ended.skipped) fail('the arrival scene was not skipped');
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
    await page.waitForTimeout(600);
    a = await page.evaluate(() => { const g = window.__NH, T = g.travel, P = g.playerPos(), p = T.points()[0]; return { city: g.cities.here.id, d: Math.round(Math.hypot(P.x - p.x, P.z - p.z)), mode: g.mode, who: g.who, money: g.money }; });
    r = await rec(page);
    log(`back in Miami: ${JSON.stringify(a)}`); log(`record: ${JSON.stringify(r)}`);
    if (a.city !== 'miami' || a.d > 15) fail('not at Miami\'s flight point');
    if (a.money !== 6000 - 2080 + 1000) fail(`Miami's game has $${a.money}, not $4,920 (6,000 less 2,000 and its fee of 80, plus 1,000 carried back)`);
    if (r.flights !== 2 || r.moved !== 3000 || r.fees !== 120 || r.pending.length) fail('the record is wrong after the second flight');
    // the city's own save: the second character paid, the first kept what arrived
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^sbs\.(save|traveller)/.test(k)).sort());
    log(`stored: ${keys.join(', ')}`);
    if (!keys.includes('sbs.save.v1') || !keys.includes(`sbs.save.v1.${CITY}`) || !keys.includes(KEY)) fail('the saved games and the record are not under their own keys');
    // ---- saves from before this round: no record, then a damaged one; the game loads and the record is made whole
    for (const bad of [null, '{"visited":"x","pending":[{"to":7}],"flights":"many"', '{"v":0,"visited":{"miami":"3"},"pending":[{"to":"miami","amount":250}]}']) {
        await page.evaluate(({ k, bad }) => { if (bad === null) localStorage.removeItem(k); else localStorage.setItem(k, bad); }, { k: KEY, bad });
        await page.reload();
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
        const before = await page.evaluate(() => (document.getElementById('travelnote') || {}).textContent);
        await page.evaluate(() => window.__NH.startGame(true));
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
        const x = await page.evaluate(() => ({ money: window.__NH.money, rec: window.__NH.travel.rec }));
        const want = bad && bad.includes('250') ? 4920 + 250 : 4920;
        log(`old save, record ${bad === null ? 'missing' : bad.includes('250') ? 'from an older build, $250 in the air' : 'damaged'}: money ${x.money}, record ${JSON.stringify(x.rec)}; title: ${before}`);
        if (x.money !== want) fail(`the saved game came back with $${x.money}, not $${want}`);
        if (!x.rec || x.rec.v !== 1 || !Array.isArray(x.rec.pending) || x.rec.pending.length || !x.rec.visited.miami) fail('the record was not made whole');
        if (bad && bad.includes('250')) await page.evaluate(() => { const g = window.__NH; g.money = 4920; g.save('auto', true); });
    }
} catch (e) { console.log(`[travel22] ${String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[travel22] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[travel22] FAILED' : '[travel22] passed');
process.exit(code);
