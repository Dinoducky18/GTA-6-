// The business empire (game/business/, round 11), played in Chromium with software
// rendering:
//
//   node web/test/business.mjs             the whole run (exit code 0 when every check passes)
//   node web/test/business.mjs --unit 1    only the tables and sums, in node.js (no browser)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html (the default)
//
//   - every kind of business is on the map (the 25 of before and the five new ones) and
//     each can be bought
//   - takings over game days: the hour of the day, the weather, the district and the
//     reputation move them; the chart of seven days fills
//   - upgrades raise the takings (staff, equipment, decor, advertising), the safe
//     (equipment) and lower (security) or raise (advertising) the raid risk; a manager
//     empties the safe into the account each game hour
//   - raids: a gang raid fought off, a robber chased down, a raid missed (money and stock
//     lost), a raid nobody answered (the guards stop it, or it is lost)
//   - the jobs: every kind's job and second job find their stops; promote and stolen-car
//     missions played through
//   - the phone app: the list, the numbers, a business's page with the chart, an upgrade
//     bought from the phone
//   - saving: everything comes back; a save from before the empire still loads
//   - cost: the hourly tick for every business, and nothing per frame
// Pictures (1280x720 JPEG) go to web/test/shots/r11-biz/.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const problems = [];
const check = (ok, msg) => { if (!ok) { problems.push(msg); console.log(`[business] FAIL ${msg}`); } else console.log(`[business] ok   ${msg}`); return ok; };
const log = (m) => console.log(`[business] ${m}`);

// ---------------------------------------------------------------- the tables, in node.js
async function unit() {
    const D = await import(pathToFileURL(path.join(here, '..', 'src', 'game', 'business', 'data.js')).href);
    const kinds = ['club', 'bar', 'carwash', 'diner', 'petrol', 'airboat', 'keysboat', 'gym', 'laundromat', 'dealership', 'foodtruck'];
    for (const k of kinds) { let m = 0; for (let h = 0; h < 24; h++) m += D.hourFactor(k, h); check(Math.abs(m / 24 - 1) < 0.02, `${k}: a day of hours averages ${(m / 24).toFixed(3)} (1 wanted)`); }
    check(D.hourFactor('club', 23) > 2 * D.hourFactor('club', 12), `a club earns more at 23:00 (${D.hourFactor('club', 23).toFixed(2)}) than at noon (${D.hourFactor('club', 12).toFixed(2)})`);
    check(D.hourFactor('carwash', 11) > 3 * D.hourFactor('carwash', 2), 'a car wash earns in working hours, not at 2 in the morning');
    const rain = { rain: 1, thunder: 0, wind: 4 };
    check(D.weatherFactor('airboat', rain) < 0.6 && D.weatherFactor('taxi', rain) > 1.2 && D.weatherFactor('cinema', rain) > 1, 'rain empties the boats, fills the taxis and the cinema');
    check(D.weatherFactor('bodyshop', rain) === 1 && D.weatherFactor('airboat', null) === 1, 'the weather leaves the others alone');
    const up0 = { staff: 0, security: 0, equipment: 0, decor: 0, advertising: 0 };
    check(D.upgradeMult('club', { ...up0, staff: 3 }) > D.upgradeMult('club', up0) && D.upgradeMult('club', { ...up0, decor: 1 }) > D.upgradeMult('bodyshop', { ...up0, decor: 1 }), 'staff raise the takings; decor counts more where customers sit');
    check(D.upgradeCap({ ...up0, equipment: 2 }) > 1, 'equipment makes the safe bigger');
    const r0 = D.raidRisk(200000, 1, up0, false), r1 = D.raidRisk(200000, 1, { ...up0, security: 3 }, false), r2 = D.raidRisk(200000, 1, { ...up0, advertising: 3 }, false);
    check(r1 < r0 * 0.5 && r2 > r0, `raid risk ${r0.toFixed(3)} a day; with full security ${r1.toFixed(3)}; with full advertising ${r2.toFixed(3)}`);
    check(D.raidRisk(200000, 1.4, up0, false) > r0, 'more crime in the district, more raids');
    check(D.guardChance({ ...up0, security: 3 }, true) > D.guardChance(up0, false), 'guards and a manager stop more raids alone');
    check(D.raidType('foodtruck', 95000, 0.1) === 'vandals' && D.raidType('club', 3800000, 0.1) === 'gang' && D.raidType('bodyshop', 750000, 0.9) === 'robber', 'the kinds of raid');      // (round 31: 2026 prices)
    check(D.upgradeCost(100000, 'staff', 1) === 8000 && D.managerCost(10000) === 35000, 'prices of an upgrade and a manager');      // (round 31: the least a manager costs, $2,500 x 14)
}

if (arg('unit')) {
    await unit();
    if (problems.length) { console.log('[business] FAILED'); process.exit(1); }
    console.log('[business] passed'); process.exit(0);
}
await unit();

// ---------------------------------------------------------------- in the game
const { startGame, installHelpers } = await import('./lib/play.mjs');
const shots = path.join(here, 'shots', 'r11-biz');
fs.mkdirSync(shots, { recursive: true });
const S = await startGame({ shots, quality: 'low', width: 1280, height: 720 });
const { page, wait } = S;
const ev = (fn, a) => page.evaluate(fn, a);
const until = (fn, a, ms = 240000) => page.waitForFunction(fn, a, { timeout: ms });
const jpeg = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.jpg`), type: 'jpeg', quality: 86, timeout: 180000 }); log(`picture ${name}.jpg`); };
const ALL = ['carwash', 'store', 'diner', 'campsite', 'boathouse', 'taxi', 'bar', 'petrol', 'bodyshop', 'scrapyard', 'arcade', 'gym', 'farm', 'bowling', 'sawmill', 'motel', 'drivein', 'warehouse', 'cinema', 'vineyard', 'clubhouse', 'airstrip', 'club', 'marina', 'hangar', 'foodtruck', 'laundromat', 'keysboat', 'airboat', 'dealership'];

try {
    await installHelpers(page);
    await ev(() => {
        const g = window.__NH, T = window.T;
        g.input.wantLock = false; g.hour = 12; g.settings.autosave = 0;
        if (g.police) g.police.crime = () => {};
        g.business.nextRaid = 1e9;          // (no raid by chance while the test runs)
        T.atSign = (id, dist = 2.2) => { const s = g.property.byId.get(id); T.foot(s.x - s.out[0] * dist, s.z - s.out[1] * dist, Math.atan2(s.out[0], s.out[1])); return s; };
        // a game hour of the property clock (what the game does every 30 s of play)
        T.hours = (n, from) => { const P = g.property, B = g.business; for (let k = 0; k < n; k++) { P.clock += 1; g.hour = ((from ?? g.hour) + (from === undefined ? 1 : k + 1)) % 24; B.second(g); } };
    });

    // ---- 1. every kind on the map, each bought
    let st = await ev((all) => {
        const g = window.__NH, P = g.property, kinds = P.sites.filter((s) => s.type === 'biz').map((s) => s.kind);
        const missing = all.filter((k) => !kinds.includes(k));
        const bought = [], refused = [];
        for (const s of P.sites) if (s.type === 'biz') { g.money = s.price; const r = P.buy(s.id); if (r === true) bought.push(s.kind); else refused.push(`${s.kind}: ${r}`); }
        const nb = g.business.info('b:keysboat'), na = g.business.info('b:airboat');
        return { missing, bought: bought.length, refused, n: kinds.length, mine: g.business.mine().length, money: g.money, keys: nb && nb.county, glades: na && na.district, app: !!(g.phone && g.phone.apps.find((a) => a.id === 'business')) };
    }, ALL);
    check(st.missing.length === 0, `every kind of business is on the map (${st.n}; missing: ${st.missing.join(', ') || 'none'})`);
    check(st.bought === st.n && st.mine === st.n && st.money === 0, `each kind bought (${st.bought} of ${st.n}${st.refused.length ? `; refused ${st.refused.join('; ')}` : ''})`);
    check(/Monroe|Keys/i.test(st.keys || '') && /Everglades|glades/i.test(st.glades || ''), `the boat rental is in the Keys (${st.keys}), the airboat tours in the Everglades (${st.glades})`);
    await until(() => window.__NH.phone.apps.some((a) => a.id === 'business'), null, 30000).catch(() => {});
    st = await ev(() => !!window.__NH.phone.apps.find((a) => a.id === 'business'));
    check(st, 'the phone has the Businesses app');

    // ---- 2. takings over game days: hour, weather, district, reputation
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business;
        const club = P.byId.get('b:club'), oc = P.own['b:club'];
        g.hour = 12; B.factors(club, oc); const noon = P.rate(club, oc);
        g.hour = 23; B.factors(club, oc); const night = P.rate(club, oc);
        const dayAvg = P.dayRate(club, oc);
        // weather: rain over the boat rental and the taxi firm
        const W = g.world.weather, keep = W.at;
        const boat = P.byId.get('b:keysboat'), ob = P.own['b:keysboat'], taxi = P.byId.get('b:taxi'), ot = P.own['b:taxi'];
        W.at = (x, z, out = {}) => Object.assign(out, { rain: 0, thunder: 0, wind: 3, hail: 0 });
        B.factors(boat, ob); B.factors(taxi, ot); const dry = [P.dayRate(boat, ob), P.dayRate(taxi, ot)];
        W.at = (x, z, out = {}) => Object.assign(out, { rain: 1, thunder: 0.4, wind: 6, hail: 0 });
        B.factors(boat, ob); B.factors(taxi, ot); const wet = [P.dayRate(boat, ob), P.dayRate(taxi, ot)];
        W.at = keep;
        // district: the same kind of place in a rich and a poor district (the factors of trade)
        const trade = P.sites.filter((s) => s.type === 'biz').map((s) => [s.kind, s.dkind, s.trade]);
        // reputation
        const r0 = B.repFactor(); g.reputation = { value: 80 }; const r1 = B.repFactor(); delete g.reputation;
        return { noon, night, dayAvg, dry, wet, trade, r0, r1 };
    });
    check(st.night > st.noon * 2, `the club takes ${Math.round(st.night / 24)} an hour at 23:00, ${Math.round(st.noon / 24)} at noon`);
    check(st.wet[0] < st.dry[0] * 0.7 && st.wet[1] > st.dry[1] * 1.1, `rain: the boat rental ${Math.round(st.dry[0])} -> ${Math.round(st.wet[0])} a day, the taxi firm ${Math.round(st.dry[1])} -> ${Math.round(st.wet[1])}`);
    const tr = st.trade.map((t) => t[2]);
    check(Math.max(...tr) > 1.1 && Math.min(...tr) < 0.95, `the districts' trade runs from ${Math.min(...tr)} to ${Math.max(...tr)}`);
    check(st.r1 > st.r0, `reputation raises the takings (${st.r0.toFixed(2)} -> ${st.r1.toFixed(2)})`);

    // three game days, hour by hour, for every business
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business, T = window.T;
        for (const s of B.mine()) { const o = P.own[s.id]; P.settle(s, o); o.c = 0; o.hs = null; }
        const m0 = g.money, d0 = Math.floor(P.clock / 24);
        for (let d = 0; d < 3; d++) { T.hours(24, d * 24); if (d < 2) for (const s of B.mine()) P.collect(s.id); }      // (collected each day: a full safe takes no more)
        const club = B.info('b:club'), wash = B.info('b:carwash');
        let total = 0; for (const s of B.mine()) total += B.info(s.id).history.reduce((a, b) => a + b, 0);
        return { days: Math.floor(P.clock / 24) - d0, club: club.history, wash: wash.history, cash: club.cash, cap: club.cap, total, moneyMoved: g.money - m0, log: B.log.slice(0, 3).map((e) => e.text) };
    });
    log(`three days: club ${st.club.join(' ')}; car wash ${st.wash.join(' ')}`);
    check(st.days >= 3 && st.club.filter((v) => v > 0).length >= 3 && st.total > 0, `the chart fills over ${st.days} game days (all businesses together ${st.total})`);
    check(st.cash > 0 && st.cash <= st.cap, `the club's safe ${st.cash} of ${st.cap}`);
    check(st.log.some((t) => /Yesterday your businesses took/.test(t)), `a word each new game day ("${st.log[0]}")`);
    await jpeg('01-takings-day');

    // ---- 3. upgrades: takings, safe and risk; the manager
    st = await ev(() => {
        const g = window.__NH, B = g.business, id = 'b:bodyshop';
        const a = B.info(id);
        const r = {};
        for (const k of ['staff', 'equipment', 'decor', 'advertising', 'security']) { g.money = 1e6; const before = B.info(id); r[k] = { ok: B.upgrade(id, k), day: [before.day, B.info(id).day], cap: [before.cap, B.info(id).cap], risk: [before.risk, B.info(id).risk] }; }
        g.money = 0; const poor = B.upgrade(id, 'staff');
        g.money = 1e7; for (let k = 0; k < 3; k++) B.upgrade(id, 'staff');
        const maxed = B.upgrade(id, 'staff');
        return { a, r, poor, maxed, z: B.info(id) };
    });
    check(st.r.staff.ok === true && st.r.staff.day[1] > st.r.staff.day[0], `staff: ${st.r.staff.day.join(' -> ')} a day`);
    check(st.r.equipment.day[1] > st.r.equipment.day[0] && st.r.equipment.cap[1] > st.r.equipment.cap[0], `equipment: ${st.r.equipment.day.join(' -> ')} a day, the safe ${st.r.equipment.cap.join(' -> ')}`);
    check(st.r.decor.day[1] > st.r.decor.day[0], `decor: ${st.r.decor.day.join(' -> ')} a day`);
    check(st.r.advertising.day[1] > st.r.advertising.day[0] && st.r.advertising.risk[1] > st.r.advertising.risk[0], `advertising: ${st.r.advertising.day.join(' -> ')} a day, raid risk ${st.r.advertising.risk.join(' -> ')} %`);
    check(st.r.security.risk[1] < st.r.security.risk[0] && st.r.security.day[1] === st.r.security.day[0], `security: raid risk ${st.r.security.risk.join(' -> ')} %, takings unchanged`);
    check(typeof st.poor === 'string' && typeof st.maxed === 'string', `refusals: "${st.poor}", "${st.maxed}"`);
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business, id = 'b:marina', s = P.byId.get(id), o = P.own[id];
        g.hour = 11; g.money = B.info(id).managerCost; const hire = B.hire(id), left = g.money;
        P.settle(s, o); o.c = 0;
        window.T.hours(3, 11);
        const after = B.info(id);
        return { hire, left, cash: after.cash, money: g.money, manager: after.manager, cut: after.factors.manager };
    });
    check(st.hire === true && st.left === 0 && st.manager && st.cut < 1, `a manager hired (keeps ${Math.round((1 - st.cut) * 100)} %)`);
    check(st.cash === 0 && st.money > 0, `the manager paid ${st.money} into the account in three game hours (the safe holds ${st.cash})`);

    // ---- 4. raids
    // (a) a gang raid fought off
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business, s = P.byId.get('b:club');
        window.T.foot(s.x - s.out[0] * 400, s.z - s.out[1] * 400);
        const r = B.raids.trigger('b:club', 'gang', true);
        const c = g.activities.current;
        const blip = []; P.blips(blip);
        const b = blip.find((q) => q.label && q.label.startsWith(s.name));
        return { r, name: s.name, kind: c && c.kind, type: c && c.type, limit: c && c.limit, calls: g.phone.calls.length ? g.phone.calls[0].name : '', msgs: g.phone.messages[0] && g.phone.messages[0].text, blip: b && b.color };
    });
    check(st.r === 'gang' && st.kind === 'bizraid' && st.limit >= 60, `a gang raid starts (${st.limit} s to get there)`);
    check(st.calls.startsWith(st.name) && /hitting/.test(st.msgs || '') && st.blip === '#ff3b30', `the phone rings ("${st.calls}"), a message, a red marker on the map`);
    await ev(() => { const g = window.__NH, s = g.property.byId.get('b:club'); window.T.foot(s.x - s.out[0] * 14, s.z - s.out[1] * 14, Math.atan2(s.out[0], s.out[1])); });
    await until(() => { const c = window.__NH.activities.current; return c && c.arrived && window.__NH.business.raids.hostiles.list.length > 0; }, null, 60000);
    await until(() => window.__NH.business.raids.hostiles.list.some((h) => h.p), null, 30000).catch(() => {});
    await wait(6);
    st = await ev(() => { const H = window.__NH.business.raids.hostiles; return { n: H.list.length, placed: H.list.filter((h) => h.p).length }; });
    log(`the gang: ${st.n} men, ${st.placed} standing in the world`);
    check(st.n >= 2, `${st.n} raiders at the door`);
    await ev(() => { const g = window.__NH, s = g.property.byId.get('b:club'); g.debugCam = { x: s.x - s.out[0] * 9 + s.out[1] * 3, y: g.world.groundAt(s.x, s.z) + 2.4, z: s.z - s.out[1] * 9 - s.out[0] * 3, yaw: Math.atan2(s.out[0], s.out[1]), pitch: -0.08 }; });
    await wait(4);
    await jpeg('02-gang-raid');
    st = await ev(() => {
        const g = window.__NH, B = g.business, H = B.raids.hostiles, m0 = g.money;
        g.debugCam = null;
        for (const h of H.list) H.kill(h);
        return { m0 };
    });
    await until(() => !window.__NH.activities.current, null, 60000);
    let st2 = await ev(() => ({ money: window.__NH.money, msg: document.getElementById('msg').textContent, rd: window.__NH.property.own['b:club'].rd, left: window.__NH.business.raids.hostiles.list.length }));
    check(st2.money > st.m0 && st2.rd === 1 && /safe/.test(st2.msg) && st2.left === 0, `the gang fought off: "${st2.msg}" (+${st2.money - st.m0})`);

    // (b) a robber chased down
    await ev(() => { const g = window.__NH, s = g.property.byId.get('b:bodyshop'); window.T.foot(s.x - s.out[0] * 300, s.z - s.out[1] * 300); g.business.raids.trigger('b:bodyshop', 'robber', true); window.T.foot(s.x - s.out[0] * 30, s.z - s.out[1] * 30); });
    await until(() => { const c = window.__NH.activities.current; return c && c.kind === 'bizraid' && c.rcar; }, null, 60000);
    await wait(30);
    st = await ev(() => { const c = window.__NH.activities.current, p = c.rcar.group.position, s = c.site; return { moved: Math.hypot(p.x - s.kx, p.z - s.kz), flee: c.rcar.ai.mode }; });
    log(`the robber's car moved ${st.moved.toFixed(1)} m (${st.flee})`);
    await ev(() => { const g = window.__NH, car = g.activities.current.rcar, p = car.group.position; g.debugCam = { x: p.x + 8, y: p.y + 4, z: p.z + 8, yaw: Math.atan2(-8, -8), pitch: -0.25 }; });
    await wait(3);
    await jpeg('03-robber-chase');
    await ev(() => { const g = window.__NH, car = g.activities.current.rcar, p = car.group.position; car.damage = 1; window.T.foot(p.x + 4, p.z + 4); g.debugCam = null; });
    await until(() => !window.__NH.activities.current, null, 60000);
    st = await ev(() => ({ msg: document.getElementById('msg').textContent, rd: window.__NH.property.own['b:bodyshop'].rd, cars: window.__NH.business.raids.cars.list.length }));
    check(/back|stopped/.test(st.msg) && st.rd === 1 && st.cars === 0, `the robber stopped: "${st.msg}"`);

    // (c) a raid missed: money and stock lost
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business, s = P.byId.get('b:warehouse'), o = P.own['b:warehouse'];
        P.settle(s, o); o.c = P.cap(s, o) * 0.8;
        const before = B.info('b:warehouse');
        window.T.foot(s.x - s.out[0] * 500, s.z - s.out[1] * 500);
        B.raids.trigger('b:warehouse', 'gang', true);
        g.activities.current.limit = 0.3;
        return { cash: before.cash, day: before.day };
    });
    await until(() => !window.__NH.activities.current, null, 60000);
    st2 = await ev(() => { const i = window.__NH.business.info('b:warehouse'); return { cash: i.cash, day: i.day, low: i.stockLow, msg: document.getElementById('msg').textContent, rl: window.__NH.property.own['b:warehouse'].rl }; });
    check(st2.cash < st.cash * 0.6 && st2.low && st2.day < st.day && st2.rl === 1 && /loses/.test(st2.msg), `a raid missed: safe ${st.cash} -> ${st2.cash}, takings ${st.day} -> ${st2.day} a day while the stock is low ("${st2.msg}")`);
    // a job brings fresh stock
    st = await ev(() => { const g = window.__NH, P = g.property, s = P.byId.get('b:warehouse'), o = P.own['b:warehouse']; P.jobDone({ site: s, J: s.job }); return { low: g.business.info('b:warehouse').stockLow }; }).catch((e) => ({ err: String(e) }));
    check(st.low === false, `a job brings fresh stock (${JSON.stringify(st)})`);
    await ev(() => { const g = window.__NH; if (g.activities.current) g.activities.endActivity(''); });

    // (d) nobody to answer: settled at once, both ways
    st = await ev(() => {
        const g = window.__NH, B = g.business, P = g.property, keep = Math.random;
        const s = P.byId.get('b:cinema'), o = P.own['b:cinema'];
        P.settle(s, o); o.c = 5000;
        Math.random = () => 0.01; const a = B.raids.trigger('b:cinema', 'robber', false); const ta = B.raids.lastAuto; const cashA = Math.floor(P.cash(s, o));
        Math.random = () => 0.99; const b = B.raids.trigger('b:cinema', 'gang', false); const tb = B.raids.lastAuto; const cashB = Math.floor(P.cash(s, o));
        Math.random = keep;
        return { a, b, ta, tb, cashA, cashB, rd: o.rd, rl: o.rl, cur: !!g.activities.current };
    });
    check(st.a === 'auto' && st.b === 'auto' && !st.cur, 'a raid nobody can answer is settled at once');
    check(/saw them off/.test(st.ta) && st.cashA >= 5000 && st.rd === 1, `the guards stop one: "${st.ta}"`);
    check(/gone from the safe/.test(st.tb) && st.cashB < st.cashA && st.rl === 1, `the other is lost: "${st.tb}"`);
    st = await ev(() => { const g = window.__NH, B = g.business; const keep = g.missions.current; g.missions.current = { id: 't' }; const r = B.raids.trigger('b:club', 'gang'); g.missions.current = keep; return { r, cur: !!g.activities.current }; });
    check(st.r === 'auto' && !st.cur, 'no raid to play during a mission (settled by the guards instead)');
    // raids happen by themselves: over many game days at least one
    st = await ev(() => {
        const g = window.__NH, B = g.business, keep = B.raids.canAnswer;
        B.raids.canAnswer = () => false;          // (settled at once: the test goes on)
        const n0 = B.raids.count.auto;
        B.nextRaid = g.property.clock; window.T.hours(24 * 20);
        B.raids.canAnswer = keep; B.nextRaid = 1e9;
        return { n: B.raids.count.auto - n0 };
    });
    check(st.n >= 3 && st.n <= 40, `${st.n} raids by themselves in 20 game days over 30 businesses`);

    // ---- 5. the jobs: every one finds its stops; a promotion and a stolen car played through
    st = await ev(() => {
        const P = window.__NH.property, bad = [];
        let n = 0;
        for (const s of P.sites) if (s.type === 'biz') for (const J of s.jobs) { n++; let ok = false; for (let k = 0; k < 4 && !ok; k++) ok = !!P.legsFor(s, J); if (!ok) bad.push(`${s.kind}:${J.title}`); }
        return { bad, n, two: P.sites.filter((s) => s.type === 'biz' && s.jobs.length > 1).length };
    });
    check(st.bad.length === 0, `all ${st.n} jobs find their stops (${st.two} kinds have two)${st.bad.length ? `: not ${st.bad.join(', ')}` : ''}`);
    st = await ev(() => { const g = window.__NH, B = g.business; window.T.atSign('b:club', 3); const m0 = g.money; const r = B.startMission('b:club', 1); return { r, m0, kind: g.activities.current && g.activities.current.kind, title: g.property.job && g.property.job.J.title }; });
    check(st.r === true && st.kind === 'propjob' && /Promote/.test(st.title), `the club's promotion starts ("${st.title}")`);
    const m0 = st.m0;
    for (let k = 0; k < 3; k++) {
        await until((k2) => { const j = window.__NH.property.job; return j && j.i === k2; }, k, 60000);
        await ev(() => { const g = window.__NH, L = g.property.job.target; window.T.foot(L.x, L.z); });
    }
    await until(() => !window.__NH.activities.current, null, 60000);
    st = await ev((m) => ({ got: window.__NH.money - m, boosted: window.__NH.property.boosted(window.__NH.property.own['b:club']), msg: document.getElementById('msg').textContent, led: (window.__NH.phone && window.__NH.phone.ledger || []).slice(0, 6).map((l) => `${l.why}:${l.d}`).join(' | ') }), m0);
    check((st.got === 4800 || /^Cash in[^|]*:4800$/.test(st.led.split(' | ')[0])) && st.boosted, `the promotion done: +${st.got}, takings boosted ("${st.msg}"; money in and out: ${st.led})`);      // (round 31: a random inspection or raid can move money during the walk; the promotion's own payment is the newest line of the phone's money log)
    // the stolen car for the garage
    st = await ev(() => { const g = window.__NH; window.T.atSign('b:bodyshop', 3); g.enterVehicle(g.ownCar, true); return g.business.startMission('b:bodyshop', 1); });
    check(st === true, 'the garage\'s stolen-car job starts');
    await until(() => { const j = window.__NH.property.job; return j && j.i === 0 && j.wreck; }, null, 60000);
    st = await ev(() => { const j = window.__NH.property.job, L = j.target, w = j.wreck.group.position; const blip = []; j.blips(blip); return { search: L.search, off: Math.hypot(blip[0].x - w.x, blip[0].z - w.z), size: blip[0].size, dmg: j.wreck.damage || 0 }; });
    check(st.search > 0 && st.off > 10 && st.size > 6 && st.dmg < 0.1, `the stolen car hides in a search area (marker ${st.off.toFixed(0)} m off the car)`);
    await ev(() => { const g = window.__NH, j = g.property.job, w = j.wreck.group.position; g.exitVehicle(); window.T.foot(w.x + 5, w.z); });
    await until(() => window.__NH.property.job && window.__NH.property.job.target.seen, null, 30000);
    await ev(() => { const g = window.__NH, j = g.property.job; g.enterVehicle(j.wreck, true); });
    await until(() => window.__NH.property.job && window.__NH.property.job.i === 1, null, 60000);
    const m1 = await ev(() => window.__NH.money);
    await ev(() => { const g = window.__NH, L = g.property.job.target, v = g.vehicle; v.place(L.x, g.world.groundAt(L.x, L.z), L.z, 0); v.vel.set(0, 0, 0); v.speed = 0; });
    await until(() => !window.__NH.activities.current, null, 60000);
    st = await ev((m) => ({ got: window.__NH.money - m, mode: window.__NH.mode }), m1);
    check(st.got === 12000, `the stolen car brought back: +${st.got}`);

    // ---- 6. the phone app
    await ev(() => { const g = window.__NH; window.T.atSign('b:club', 6); g.hour = 20; g.phone.show(); g.phone.openApp('business'); });
    await until(() => document.querySelectorAll('#ph-screen [data-biz]').length > 0, null, 30000);
    await wait(3);
    st = await ev(() => {
        const sc = document.getElementById('ph-screen'), rows = [...sc.querySelectorAll('[data-biz]')], g = window.__NH;
        const total = Number(sc.querySelector('[data-total]').dataset.total), sum = rows.reduce((a, r) => a + Number(r.dataset.day), 0);
        return { rows: rows.length, total, sum, collectAll: !!sc.querySelector('[data-act="collectall"]'), forsale: !!sc.querySelector('[data-act="forsale"]'), text: sc.textContent.slice(0, 120), n: g.business.mine().length };
    });
    check(st.rows === st.n && Math.abs(st.total - st.sum) <= st.rows && st.forsale, `the app lists ${st.rows} businesses, ${st.total} a day in all`);
    await jpeg('04-phone-list');
    await ev(() => { const r = document.querySelector('#ph-screen [data-biz="b:club"]'); r.click(); });
    await until(() => !!document.querySelector('#ph-screen .biz-chart'), null, 30000);
    await wait(2);
    st = await ev(() => {
        const sc = document.getElementById('ph-screen'), g = window.__NH, i = g.business.info('b:club');
        return { bars: sc.querySelectorAll('.biz-chart rect').length, hist: sc.querySelector('[data-history]').dataset.history, want: i.history.join(','), ups: sc.querySelectorAll('[data-up]').length, jobs: sc.querySelectorAll('[data-job]').length, big: sc.querySelector('.ph-big').textContent, cash: i.cash };
    });
    check(st.bars === 7 && st.hist === st.want && st.ups === 5 && st.jobs === 2, `a business's page: a chart of 7 days (${st.hist}), 5 upgrades, 2 jobs, the safe ${st.big}`);
    // scroll the chart into the picture
    await ev(() => { const c = document.querySelector('#ph-screen .biz-chartbox'); if (c) c.scrollIntoView({ block: 'start' }); });
    await jpeg('05-phone-business');
    st = await ev(() => { const g = window.__NH; g.money = 1e6; const before = g.business.info('b:club').upgrades.find((u) => u.key === 'decor').level; document.querySelector('#ph-screen [data-up="decor"]').click(); return { before, after: g.business.info('b:club').upgrades.find((u) => u.key === 'decor').level }; });
    check(st.after === st.before + 1, `decor bought from the phone (${st.before} -> ${st.after})`);
    await ev(() => { const g = window.__NH; g.phone.hide(); });

    // the map: the legend's "Your businesses"
    st = await ev(() => { const g = window.__NH, out = []; g.property.blips(out); const mine = out.filter((b) => b.cat === 'mybiz'); return { n: mine.length, color: mine[0] && mine[0].color, kind: mine[0] && mine[0].kind }; });
    check(st.n === 30 && st.color === '#00abeb' && /a day/.test(st.kind), `the map marks your ${st.n} businesses ("${st.kind}")`);
    await page.keyboard.press('KeyM');
    await wait(8);
    await jpeg('06-map-businesses');
    await page.keyboard.press('KeyM');
    await wait(3);
    // the panel at the sign
    await ev(() => { const g = window.__NH; window.T.atSign('b:club'); g.property.open(g.property.byId.get('b:club')); });
    await until(() => window.__NH.state === 'modal');
    await wait(3);
    st = await ev(() => ({ ups: document.querySelectorAll('#ipanel button[data-do="bizup"]').length, mgr: !!document.querySelector('#ipanel button[data-do="bizhire"], #ipanel button[data-do="bizfire"]'), job2: !!document.querySelector('#ipanel button[data-do="job2"]') }));
    check(st.ups >= 3 && st.mgr && st.job2, `the sign's panel has the upgrades, the manager and the second job (${JSON.stringify(st)})`);
    await page.click('#ipanel button[data-do="bizhire"]', { force: true }).catch(() => {});
    await wait(2);
    st = await ev(() => window.__NH.property.own['b:club'].m);
    check(st === 1, 'a manager hired from the panel');
    await jpeg('07-panel');
    await ev(() => window.__NH.panel.close());

    // ---- 7. saving: everything comes back; an old save loads
    st = await ev(() => {
        const g = window.__NH, P = g.property, B = g.business;
        const data = JSON.parse(JSON.stringify(P.serialize()));
        const want = { up: P.own['b:bodyshop'].up, m: P.own['b:marina'].m, sl: P.own['b:warehouse'].sl > P.clock, hs: B.info('b:club').history, rd: P.own['b:club'].rd, log: B.log.length };
        P.load(null);
        const none = B.mine().length;
        P.load(data);
        const got = { up: P.own['b:bodyshop'].up, m: P.own['b:marina'].m, sl: P.own['b:warehouse'].sl > P.clock, hs: B.info('b:club').history, rd: P.own['b:club'].rd, log: B.log.length };
        // a save from before the empire: the property record without any of it
        const old = { v: 1, clock: 50, slept: -1e6, next: 70, own: { 'b:carwash': { w: 0, t: 2, c: 300, a: 49, b: 0, n: 100, u: 500, j: 1, cars: [] }, 'b:club': { w: 0, t: 0, c: 0, a: 50, b: 0, n: 0, u: 0, j: 0, cars: [] } } };
        P.load(old);
        const oi = B.info('b:carwash');
        const oldOk = { n: B.mine().length, tier: oi.tier, cash: oi.cash, ups: oi.upgrades.every((u) => u.level === 0), mgr: oi.manager, day: oi.day };
        P.load(data);
        return { want, got, none, oldOk, bytes: JSON.stringify(data).length };
    });
    check(JSON.stringify(st.want) === JSON.stringify(st.got), `the empire comes back from a save (${JSON.stringify(st.got).slice(0, 160)}; wanted ${JSON.stringify(st.want).slice(0, 160)})`);
    check(st.none === 0, 'a game without property owns nothing');
    check(st.oldOk.n === 2 && st.oldOk.tier === 2 && st.oldOk.cash >= 290 && st.oldOk.ups && !st.oldOk.mgr && st.oldOk.day > 0, `a save from before the empire loads (${JSON.stringify(st.oldOk)})`);
    log(`the property record in the save: ${st.bytes} bytes with 30 businesses`);
    // the real save and a reload
    const kept = await ev(() => { const g = window.__NH; g.save(); return { up: g.property.own['b:bodyshop'].up, m: g.property.own['b:club'].m }; });
    await page.reload({ timeout: 400000 });
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-continue', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 400000);
    st = await ev(() => { const g = window.__NH; return { up: g.property.own['b:bodyshop'] && g.property.own['b:bodyshop'].up, m: g.property.own['b:club'] && g.property.own['b:club'].m, n: g.business.mine().length }; });
    check(JSON.stringify(st.up) === JSON.stringify(kept.up) && st.m === 1 && st.n === 30, `after a reload: ${st.n} businesses, upgrades ${JSON.stringify(st.up)}, manager ${st.m}`);

    // ---- 8. cost
    st = await ev(() => {
        const g = window.__NH, B = g.business, P = g.property;
        const t0 = performance.now(); for (let k = 0; k < 300; k++) B.hour(1); const hour = (performance.now() - t0) / 300;
        const t1 = performance.now(); for (let k = 0; k < 20000; k++) B.second(g); const sec = (performance.now() - t1) / 20000;
        return { hour, sec, n: B.mine().length, clock: P.clock };
    });
    log(`cost: the hourly tick for ${st.n} businesses ${st.hour.toFixed(3)} ms (once every 30 s of play); the per-second check ${(st.sec * 1000).toFixed(2)} us`);
    check(st.hour < 2 && st.sec < 0.01, 'the businesses cost next to nothing');
} catch (e) {
    problems.push(`the run stopped: ${e.stack || e}`);
    console.log(e);
}
for (const p of S.problems) if (!/favicon|ResizeObserver/.test(p)) { problems.push(p); console.log(`[business] ${p.slice(0, 300)}`); }
await S.browser.close();
if (problems.length) { console.log(`[business] FAILED (${problems.length})`); process.exit(1); }
console.log('[business] passed');
process.exit(0);
