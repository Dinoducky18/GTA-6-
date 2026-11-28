// Homes and businesses to buy (game/property.js, game/propsites.js), played through in
// Chromium with software rendering:
//
//   node web/test/property.mjs            the whole run (exit code 0 when every check passes)
//   node web/test/property.mjs --cost 1   also measures what the piece costs
//   node web/test/property.mjs --plan 1   only the placing, in node.js (no browser)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html (the default)
//
//   - the places: about 24 homes and 24 businesses over the three counties, ids unique,
//     the interface game.property.list() / buy(id) / collect(id)
//   - at a "For sale" sign: the prompt, E (the real key) opens the panel, Buy (a real
//     click) with too little money says why, with enough buys
//   - a home: sleep (six hours, full health, saved), a car put in the garage and taken
//     out again with its paint and its damage, the locker, waking at home after hospital
//   - a business: takings build up with the property clock up to the cap, collecting,
//     an upgrade, the job (the car moved from stop to stop), trouble met and trouble missed
//   - saving: everything comes back after a reload; a save from before this piece (no
//     `property` key) loads with nothing owned
//   - no money from nothing: the clock keys and the day-length setting do not hurry the takings
// Screenshots go to web/test/shots/wip-property/ (the sign, the panels, the map, the pause page).

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const problems = [];
const check = (ok, msg) => { if (!ok) { problems.push(msg); console.log(`[property] FAIL ${msg}`); } return ok; };
const log = (m) => console.log(`[property] ${m}`);

// ---------------------------------------------------------------- the placing, in node.js
async function planOnly() {
    const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
    const { Plan } = await import(src('world/plan.js'));
    const { populate } = await import(src('world/lots.js'));
    const { planSites } = await import(src('game/actsites.js'));
    const { planProperty, BIZ } = await import(src('game/propsites.js'));
    const plan = new Plan(1); plan.build();
    const C = populate(plan, 1, {});
    const S = planSites(plan, C, {});
    const t0 = performance.now();
    const P = planProperty(plan, C, { sites: S.sites, existing: S.sites });
    const ms = performance.now() - t0;
    const P2 = planProperty(plan, C, { sites: S.sites, existing: S.sites });
    const homes = P.filter((p) => p.type === 'home'), biz = P.filter((p) => p.type === 'biz');
    log(`placed ${homes.length} homes and ${biz.length} businesses in ${ms.toFixed(0)} ms`);
    check(homes.length >= 20 && homes.length <= 30, `${homes.length} homes (about 24 wanted)`);
    check(biz.length >= 20 && biz.length <= 32, `${biz.length} businesses (about 24, and up to 5 more from the business empire, wanted)`);
    check(new Set(P.map((p) => p.id)).size === P.length, 'ids are not unique');
    check(JSON.stringify(P) === JSON.stringify(P2), 'a second run places them differently');
    for (let c = 0; c < 3; c++) { check(homes.some((p) => p.county === c), `no home in county ${c}`); check(biz.some((p) => p.county === c), `no business in county ${c}`); }
    for (const k of Object.keys(BIZ)) if (k !== 'airboat' || (C.places || []).some((q) => q.name === 'dock')) check(biz.some((p) => p.kind === k), `no ${k} was placed`);     // (the airboat dock is the Everglades' own: there only when its content is built)
    for (const p of P) check(plan.heightRaw(p.x, p.z) > 0.4, `${p.id} stands in the water`);
    let close = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z) < 30) close++;
    check(close === 0, `${close} pairs of places closer than 30 m`);
    const withB = homes.filter((p) => p.building >= 0).length;
    log(`${withB} of ${homes.length} homes belong to a building; prices ${Math.min(...homes.map((p) => p.price))} to ${Math.max(...homes.map((p) => p.price))}`);
    for (const p of P) log(`  ${p.id.padEnd(13)} ${['Miami-Dade', 'West Dade', 'South Dade', 'Monroe'][p.county].padEnd(12)} ${String(p.price).padStart(7)}  ${p.name}`);
}

if (arg('plan')) {
    await planOnly();
    if (problems.length) { console.log('[property] FAILED'); process.exit(1); }
    console.log('[property] passed'); process.exit(0);
}

// ---------------------------------------------------------------- in the game
const { startGame, installHelpers } = await import('./lib/play.mjs');
const shots = path.join(here, 'shots', 'wip-property');
const T0 = Date.now();
const S = await startGame({ shots, quality: 'low' });
const { page, wait, shot } = S;
const ev = (fn, a) => page.evaluate(fn, a);
const until = (fn, a, ms = 240000) => page.waitForFunction(fn, a, { timeout: ms });
const hintHas = (text) => until((t) => { const els = [document.getElementById('hint'), ...document.querySelectorAll('#crimehint, .crimehint, #hud *')]; return els.some((e) => e && e.children.length < 3 && (e.textContent || '').includes(t)); }, text, 120000);
const key = async (k) => { await page.keyboard.down(k); await wait(3); await page.keyboard.up(k); await wait(2); };
const panelClick = async (sel) => { await page.click(`#ipanel ${sel}`, { force: true, timeout: 60000 }); await wait(2); };

try {
    await installHelpers(page);
    await ev(() => {
        const g = window.__NH, T = window.T;
        g.input.wantLock = false; g.hour = 12; g.settings.autosave = 0;
        if (g.police) g.police.crime = () => {};          // (the test's teleports are not crimes)
        if (g.business) { g.business.freeze = true; g.business.nextRaid = 1e9; }      // (the business empire's district, hour, weather and raids would move the exact sums: web/test/business.mjs tests them)
        // on foot in front of a place's sign, facing it; the camera fixed on it
        T.atSign = (id, dist = 2.2) => {
            const s = g.property.byId.get(id);
            const x = s.x - s.out[0] * dist, z = s.z - s.out[1] * dist;
            T.foot(x, z, Math.atan2(s.out[0], s.out[1]));
            return s;
        };
        T.lookAt = (id, d = 6.5, h = 2.6) => { const s = g.property.byId.get(id); const y = g.world.groundAt(s.x, s.z); g.debugCam = { x: s.x - s.out[0] * d + s.out[1] * 1.5, y: y + h, z: s.z - s.out[1] * d - s.out[0] * 1.5, yaw: Math.atan2(s.out[0] - s.out[1] * 0.2, s.out[1] + s.out[0] * 0.2), pitch: -0.08 }; };
    });

    // ---- the places and the interface
    const info = await ev(() => {
        const P = window.__NH.property, L = P.list();
        return { n: L.length, homes: L.filter((p) => p.type === 'home').length, biz: L.filter((p) => p.type === 'biz').length, keys: Object.keys(L[0]), first: L[0],
            counties: [...new Set(L.map((p) => p.county))], cheapHome: L.filter((p) => p.type === 'home').sort((a, b) => a.price - b.price)[0], cheapBiz: L.filter((p) => p.type === 'biz').sort((a, b) => a.price - b.price)[0],
            dear: L.filter((p) => p.type === 'biz').sort((a, b) => b.price - a.price)[0], badBuy: P.buy('nothing'), badCollect: P.collect('nothing') };
    });
    log(`${info.homes} homes and ${info.biz} businesses; cheapest home ${info.cheapHome.name} $${info.cheapHome.price}; cheapest business ${info.cheapBiz.name} $${info.cheapBiz.price}`);
    check(info.homes >= 20 && info.biz >= 20, `too few places: ${info.homes} homes, ${info.biz} businesses`);
    for (const k of ['id', 'name', 'kind', 'county', 'x', 'z', 'price', 'owned', 'income', 'cash']) check(info.keys.includes(k), `list() has no "${k}"`);
    check(info.counties.length >= 3, `places in ${info.counties.length} counties`);     // (four with the Keys' boat rental)
    const kinds = await ev(() => window.__NH.property.sites.filter((s) => s.type === 'biz').map((s) => s.kind));
    for (const k of ['carwash', 'store', 'diner', 'campsite', 'boathouse', 'taxi', 'bar', 'petrol', 'bodyshop', 'scrapyard', 'arcade', 'gym', 'farm', 'bowling', 'sawmill', 'motel', 'drivein', 'warehouse', 'cinema', 'vineyard', 'clubhouse', 'airstrip', 'club', 'marina', 'hangar']) check(kinds.includes(k), `no ${k} for sale in the game`);
    check(typeof info.badBuy === 'string' && typeof info.badCollect === 'string', 'buy() and collect() of an unknown id do not give a reason');
    // the cheapest business earns its price in about two hours of play, the dearest far longer
    const hours = (p) => p.price / p.income * 12 / 60;
    log(`pays for itself: ${info.cheapBiz.name} in ${hours(info.cheapBiz).toFixed(1)} h, ${info.dear.name} in ${hours(info.dear).toFixed(1)} h of play`);
    check(hours(info.cheapBiz) > 1.5 && hours(info.cheapBiz) < 2.6, `the cheapest business pays for itself in ${hours(info.cheapBiz).toFixed(1)} h (about 2 wanted)`);
    check(hours(info.dear) > 6, `the dearest business pays for itself in only ${hours(info.dear).toFixed(1)} h`);

    const programs0 = await ev(() => window.__NH.renderer.info.programs.length);

    // ---- a home: the sign, the prompt, the panel
    const home = info.cheapHome.id;
    await ev((id) => { const g = window.__NH; g.money = 100; window.T.atSign(id); window.T.lookAt(id); }, home);
    await until((id) => window.__NH.property.at && window.__NH.property.at.id === id, home);
    await wait(6);
    await shot('01-sign-home-for-sale');
    const prompt = await ev(() => window.__NH.property._offer.text);
    check(/for sale/.test(prompt) && /\$/.test(prompt), `the prompt at a sign reads "${prompt}"`);
    const shown = await ev(() => { const e = document.getElementById('hint'); const all = document.getElementById('hud').innerText; return { hint: e ? e.textContent : '', hud: all.includes('for sale') }; });
    check(shown.hud || /for sale/.test(shown.hint), 'the prompt is not on screen');
    const sign = await ev(() => { const P = window.__NH.property; return { vis: P.signs.filter((s) => s.mesh.visible).length, site: P.signs[0].site && P.signs[0].site.id }; });
    check(sign.vis >= 1 && sign.site === home, `the sign of ${home} is not drawn (${sign.vis} drawn, first ${sign.site})`);
    await ev(() => { window.__NH.debugCam = null; });
    await key('KeyE');
    await until(() => window.__NH.state === 'modal' && !document.getElementById('ipanel').classList.contains('hidden'));
    await wait(3);
    await shot('02-panel-home-for-sale');
    await panelClick('button[data-do="buy"]');
    let st = await ev((id) => ({ owned: !!window.__NH.property.own[id], money: window.__NH.money, msg: document.getElementById('msg').textContent }), home);
    check(!st.owned && st.money === 100 && /Not enough/.test(st.msg), `buying with $100 went through or gave no reason ("${st.msg}")`);
    await ev((p) => { window.__NH.money = p + 5000; window.__NH.panel.render(); }, info.cheapHome.price);
    await panelClick('button[data-do="buy"]');
    st = await ev((id) => ({ owned: !!window.__NH.property.own[id], who: window.__NH.property.own[id] && window.__NH.property.own[id].w, money: window.__NH.money }), home);
    check(st.owned && st.money === 5000 && st.who === 0, `the home was not bought (owned ${st.owned}, money ${st.money})`);
    await wait(3);
    await shot('03-panel-home-owned');

    // ---- the locker: ammunition at shop prices
    const ammo = await ev(() => { const g = window.__NH, L = g.loadouts[g.who]; const cal = Object.keys(L.ammo)[0]; L.ammo[cal] = 0; g.money = 60000; g.panel.render(); return { cal, money: g.money }; });
    await panelClick('button[data-do="ammo"][data-v="*"]');
    st = await ev((cal) => { const g = window.__NH; return { have: g.loadouts[g.who].ammo[cal], money: g.money }; }, ammo.cal);
    check(st.have > 0 && st.money < ammo.money, `the locker did not restock (${st.have} rounds, money ${st.money})`);
    await ev(() => { window.__NH.money = 5000; });

    // ---- sleep
    const before = await ev(() => { const g = window.__NH; g.loadouts[g.who].health = 40; g.hour = 12; return { clock: g.property.clock }; });
    await panelClick('button[data-do="sleep"]');
    await until(() => window.__NH.state === 'playing' && Math.abs(window.__NH.hour - 18) < 0.5 && !window.__NH.property.sleeping, null, 120000);
    st = await ev(() => { const g = window.__NH; let saved = null; try { saved = JSON.parse(localStorage.getItem('sbs.save.v1')); } catch (e) { saved = null; } return { hour: g.hour, health: g.loadouts[g.who].health, clock: g.property.clock, saved: !!(saved && saved.property && Object.keys(saved.property.own).length) }; });
    check(Math.abs(st.hour - 18) < 0.5 && st.health === 100, `after sleeping: hour ${st.hour.toFixed(1)}, health ${st.health}`);
    check(st.saved, 'sleeping did not save the game with the home in it');
    check(st.clock - before.clock >= 5.9, `the property clock moved ${(st.clock - before.clock).toFixed(2)} h in a night's sleep`);
    // a second sleep straight after: six hours pass, but the businesses do not count them again
    const c1 = st.clock;
    await ev((id) => window.__NH.property.sleep(id), home);
    await until(() => !window.__NH.property.sleeping && Math.abs(window.__NH.hour - 0) < 0.5 || Math.abs(window.__NH.hour - 24) < 0.5, null, 120000);
    st = await ev(() => ({ clock: window.__NH.property.clock }));
    check(st.clock - c1 < 1, `a second sleep moved the property clock ${(st.clock - c1).toFixed(2)} h`);

    // ---- the garage: a car that is not the player's own, with paint and damage
    await ev((id) => {
        const g = window.__NH, s = g.property.byId.get(id);
        const car = g.spawnCar('hatch', s.kx, s.kz, s.kyaw, { kind: 'hatch', paint: 0x1f7a3a, finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.3, tune: {} });
        car.applySavedDamage ? car.applySavedDamage(0.6) : (car.damage = 0.6);
        car.rental = false;
        g.enterVehicle(car, true);
        window.T.car = car;
    }, home);
    await until((id) => window.__NH.property.at && window.__NH.property.atMode === 'garage', home);
    await key('KeyE');
    await until(() => window.__NH.state === 'modal');
    await wait(2);
    await shot('04-panel-garage');
    await panelClick('button[data-do="store"]');
    st = await ev((id) => { const g = window.__NH, o = g.property.own[id]; return { n: o.cars.length, rec: o.cars[0], gone: !g.vehicles.includes(window.T.car), mode: g.mode }; }, home);
    check(st.n === 1 && st.gone && st.mode === 'foot', `the car was not put away (${st.n} in the garage, gone ${st.gone}, ${st.mode})`);
    check(st.rec && st.rec.kind === 'hatch' && st.rec.paint === 0x1f7a3a && st.rec.dmg > 0.5, `the stored car lost its paint or its damage: ${JSON.stringify(st.rec)}`);
    await panelClick('button[data-do="take"]');
    await until(() => window.__NH.state === 'playing');
    st = await ev((id) => { const g = window.__NH, o = g.property.own[id], v = g.property.spares[0]; return { n: o.cars.length, out: !!v && g.vehicles.includes(v), kind: v && v.kind, paint: v && v.material.userData.uPaint.value.getHex(), dmg: v && v.damage, owned: v && v.owned }; }, home);
    check(st.n === 0 && st.out && st.kind === 'hatch' && st.paint === 0x1f7a3a && st.dmg > 0.5 && st.owned, `the car did not come out as it went in: ${JSON.stringify(st)}`);
    // the player's own car cannot simply be put away; put the spare back for the reload
    st = await ev((id) => {
        const g = window.__NH, P = g.property, s = P.byId.get(id), o = P.own[id];
        g.enterVehicle(g.ownCar, true); g.ownCar.place(s.kx, g.world.groundAt(s.kx, s.kz), s.kz, s.kyaw); g.ownCar.vel.set(0, 0, 0);
        const own = P.storeCar(s, o);
        g.exitVehicle();
        const v = P.spares[0]; g.enterVehicle(v, true); v.vel.set(0, 0, 0);
        const back = P.storeCar(s, o);
        return { own, back, n: o.cars.length };
    }, home);
    check(typeof st.own === 'string' && st.back === true && st.n === 1, `own car: "${st.own}"; the spare went back: ${st.back}`);
    // no money out of the garage: a car from the street never becomes the player's own
    // car (a dealer would buy it back), another character's car is not taken in, and a
    // garbled tune in a save is cleaned before a car is made from it
    st = await ev((id) => {
        const g = window.__NH, P = g.property, s = P.byId.get(id), o = P.own[id], out = {};
        g.enterVehicle(g.ownCar, true); g.ownCar.vel.set(0, 0, 0);
        const before = g.carConfig;
        out.swap = P.takeCar(s, o, 0); out.same = g.carConfig === before && g.vehicle === g.ownCar && o.cars.length === 1;
        out.bought = P.carRecord(g.ownCar).bought === true;
        g.ownCar.friend = 2; g.ownCar.owned = true;
        const mine = g.ownCar; g.ownCar = null;
        out.theirs = P.cannotStore(s, o, mine);
        g.ownCar = mine; mine.friend = undefined;
        g.exitVehicle();
        const keep = P.serialize();
        P.load({ own: { [id]: { w: 0, cars: [{ kind: 'hatch', tune: { engine: 'x', armour: -100, turbo: 1e9, junk: 5 }, bought: 'yes' }] } } });
        out.tune = P.own[id].cars[0].tune; out.flag = P.own[id].cars[0].bought;
        P.load(JSON.parse(JSON.stringify(keep)));
        let bad = 0;
        for (const b of ['b:hangar', 'b:airstrip']) { const q = P.byId.get(b); for (let k = 0; q && k < 300; k++) { const L = P.legsFor(q, q.job); if (!L || !(L[0].x > -6800 && L[0].x < 6800 && L[0].z > -10480 && L[0].z < 14200)) bad++; } }
        out.bad = bad;
        return out;
    }, home);
    check(typeof st.swap === 'string' && st.same, `a car from the street took the place of the player's own car: ${JSON.stringify(st.swap)}`);
    check(st.bought, 'the record of the player\'s own car is not marked as bought');
    check(typeof st.theirs === 'string' && /somebody else/.test(st.theirs), `another character's car may be stored: "${st.theirs}"`);
    check(st.tune && st.tune.engine === 0 && st.tune.armour === 0 && st.tune.turbo === 3 && st.tune.junk === undefined && st.flag === undefined, `a garbled stored car was not cleaned: ${JSON.stringify(st.tune)} ${st.flag}`);
    check(st.bad === 0, `${st.bad} of 600 flight jobs have their drop outside the map`);

    // ---- a business
    const biz = info.cheapBiz.id;
    await ev((id) => { const g = window.__NH; g.money = 0; window.T.atSign(id); window.T.lookAt(id); g.hour = 13; }, biz);
    await until((id) => window.__NH.property.at && window.__NH.property.at.id === id, biz);
    await wait(6);
    await shot('05-sign-business-for-sale');
    await ev(() => { window.__NH.debugCam = null; });
    await key('KeyE');
    await until(() => window.__NH.state === 'modal');
    await wait(2);
    await shot('06-panel-business-for-sale');
    await ev((p) => { window.__NH.money = p; window.__NH.panel.render(); }, info.cheapBiz.price);
    await panelClick('button[data-do="buy"]');
    st = await ev((id) => ({ owned: !!window.__NH.property.own[id], money: window.__NH.money, cash: window.__NH.property.list().find((p) => p.id === id).cash }), biz);
    check(st.owned && st.money === 0 && st.cash === 0, `the business was not bought cleanly: ${JSON.stringify(st)}`);
    // takings: half a day, then far past the cap
    st = await ev((id) => { const P = window.__NH.property; P.clock += 12; const a = P.list().find((p) => p.id === id); P.clock += 200; const b = P.list().find((p) => p.id === id); return { half: a.cash, income: a.income, full: b.cash, cap: b.cap }; }, biz);
    check(Math.abs(st.half - st.income / 2) <= 2, `after half a day the safe holds ${st.half} (takings ${st.income} a day)`);
    check(st.full === st.cap && st.cap === Math.round(st.income * 1.5), `the safe holds ${st.full}, its cap is ${st.cap}`);
    await ev(() => window.__NH.panel.render());
    await wait(2);
    await shot('07-panel-business-owned');
    await panelClick('button[data-do="collect"]');
    st = await ev((id) => ({ money: window.__NH.money, cash: window.__NH.property.list().find((p) => p.id === id).cash, again: window.__NH.property.collect(id) }), biz);
    check(st.money === Math.round(info.cheapBiz.income * 1.5) && st.cash === 0 && typeof st.again === 'string', `collecting: money ${st.money}, left ${st.cash}, a second collect says "${st.again}"`);
    // an upgrade
    await ev((p) => { window.__NH.money = Math.round(p * 0.35); window.__NH.panel.render(); }, info.cheapBiz.price);
    await panelClick('button[data-do="upgrade"]');
    st = await ev((id) => { const p = window.__NH.property.list().find((q) => q.id === id); return { tier: p.tier, income: p.income, money: window.__NH.money }; }, biz);
    check(st.tier === 1 && st.income === Math.round(info.cheapBiz.income * 1.3) && st.money === 0, `the upgrade: ${JSON.stringify(st)}`);

    // ---- the job (a supply run in the player's car: out and back)
    await panelClick('button[data-do="job"]');
    await until(() => window.__NH.state === 'playing' && window.__NH.activities.current && window.__NH.activities.current.kind === 'propjob');
    await ev(() => { const g = window.__NH; g.enterVehicle(g.ownCar, true); });
    await until(() => window.__NH.property.job && window.__NH.property.job.i === 0);
    await wait(4);
    await shot('08-job-under-way');
    for (let leg = 0; leg < 2; leg++) {
        await ev(() => { const g = window.__NH, j = g.property.job, L = j.target, v = g.vehicle; v.place(L.x, g.world.groundAt(L.x, L.z), L.z, 0); v.vel.set(0, 0, 0); v.speed = 0; });
        if (leg === 0) await until(() => window.__NH.property.job && window.__NH.property.job.i === 1);
    }
    await until(() => !window.__NH.activities.current);
    st = await ev((id) => { const P = window.__NH.property, p = P.list().find((q) => q.id === id), o = P.own[id]; P.clock += 12; const cash = P.list().find((q) => q.id === id).cash; return { boosted: p.boosted, jobs: o.j, cash, income: p.income }; }, biz);
    check(st.boosted && st.jobs === 1, `the job did not raise the takings: ${JSON.stringify(st)}`);
    check(Math.abs(st.cash - st.income / 2 * 1.5) <= 60, `half a boosted day brought ${st.cash} (takings ${st.income} a day)`);

    // ---- trouble: met in time, then missed
    await ev((id) => { const g = window.__NH, P = g.property, s = P.byId.get(id); g.exitVehicle(); window.T.foot(s.x - s.out[0] * 60, s.z - s.out[1] * 60); P.tryTrouble(s); }, biz);
    await until(() => window.__NH.activities.current && window.__NH.activities.current.kind === 'proptrouble');
    await wait(4);
    await shot('09-trouble');
    await ev((id) => { window.T.atSign(id, 6); }, biz);
    await until(() => !window.__NH.activities.current);
    st = await ev((id) => ({ cash: window.__NH.property.list().find((q) => q.id === id).cash, msg: document.getElementById('msg').textContent }), biz);
    check(st.cash > 0 && /safe/.test(st.msg), `trouble met in time still cost money or gave no word ("${st.msg}", safe ${st.cash})`);
    const safe0 = st.cash;
    await ev((id) => { const g = window.__NH, P = g.property, s = P.byId.get(id); window.T.foot(s.x - s.out[0] * 80, s.z - s.out[1] * 80); P.tryTrouble(s); g.activities.current.limit = 0.5; }, biz);
    await until(() => !window.__NH.activities.current);
    st = await ev((id) => { const p = window.__NH.property.list().find((q) => q.id === id); return { cash: p.cash, income: p.income, msg: document.getElementById('msg').textContent }; }, biz);
    check(st.cash < safe0 && /loses a day/.test(st.msg), `trouble missed cost nothing ("${st.msg}", safe ${safe0} -> ${st.cash})`);
    // never during a mission
    st = await ev((id) => { const g = window.__NH, P = g.property; const keep = g.missions.current; g.missions.current = { id: 'test' }; const r = P.tryTrouble(P.byId.get(id)); g.missions.current = keep; return { r, cur: !!g.activities.current }; }, biz);
    check(st.r === false && !st.cur, 'trouble started during a mission');

    // ---- every kind's job finds its stops; the scrapyard's wreck is driven home
    st = await ev(() => {
        const P = window.__NH.property, bad = [];
        for (const s of P.sites) if (s.type === 'biz') { let ok = false; for (let k = 0; k < 3 && !ok; k++) ok = !!P.legsFor(s, s.job); if (!ok) bad.push(s.kind); }
        return bad;
    });
    check(st.length === 0, `no stops found for the job of: ${st.join(', ')}`);
    await ev(() => {
        const g = window.__NH, P = g.property, s = P.byId.get('b:scrapyard');
        g.money = s.price; window.T.atSign(s.id);
        window.T.scrap = { buy: P.buy(s.id), start: P.startJob(s.id) };
        g.enterVehicle(g.ownCar, true);
    });
    await until(() => window.__NH.property.job && window.__NH.property.job.i === 0 && window.__NH.property.job.wreck);
    await ev(() => { const g = window.__NH, j = g.property.job; g.exitVehicle(); g.enterVehicle(j.wreck, true); });
    await until(() => window.__NH.property.job && window.__NH.property.job.i === 1);
    await wait(3);
    await shot('08b-wreck-job');
    await ev(() => { const g = window.__NH, L = g.property.job.target, v = g.vehicle; window.T.wreck = v; v.place(L.x, g.world.groundAt(L.x, L.z), L.z, 0); v.vel.set(0, 0, 0); v.speed = 0; });
    await until(() => !window.__NH.activities.current);
    st = await ev(() => { const g = window.__NH, P = g.property; return { scrap: window.T.scrap, boosted: P.boosted(P.own['b:scrapyard']), gone: !g.vehicles.includes(window.T.wreck), mode: g.mode }; });
    check(st.scrap.buy === true && st.scrap.start === true && st.boosted && st.gone && st.mode === 'foot', `the wreck job: ${JSON.stringify(st)}`);
    await ev(() => { const P = window.__NH.property; delete P.own['b:scrapyard']; const s = P.byId.get('b:scrapyard'); s.ver++; P.blipOf(s); });

    // ---- the phone, when there is one: the app is added, and collects
    st = await ev(async (id) => {
        const g = window.__NH, P = g.property, apps = [], notes = [];
        // (with the real phone in the game: the app it already took; without: a stand-in phone that the property system finds)
        const realPhone = g.phone && g.phone.apps ? g.phone : null;
        if (realPhone) { const a = realPhone.apps.find((x) => x.id === 'property'); if (a) apps.push(a); } else {
            g.phone = { addApp: (a) => apps.push(a), notify: (n) => notes.push(n) };
            await new Promise((r) => { const w = () => (apps.length ? r() : setTimeout(w, 100)); w(); setTimeout(r, 60000); });
        }
        if (!apps.length) { if (realPhone) g.phone = realPhone; else delete g.phone; return { apps: 0 }; }
        const el = document.createElement('div');
        P.clock += 6;
        apps[0].open(el);
        const b = el.querySelector('[data-propcollect]'), m0 = g.money;
        if (b) b.click();
        const r = { apps: apps.length, id: apps[0].id, name: apps[0].name, text: el.textContent.slice(0, 80), button: !!b, got: g.money - m0 };
        if (realPhone) g.phone = realPhone; else delete g.phone;
        return r;
    }, biz);
    check(st.apps === 1 && st.id === 'property' && st.button && st.got > 0, `the phone's app: ${JSON.stringify(st)}`);

    // ---- no money from nothing: the clock keys and the length of a day
    st = await ev(async (id) => {
        const g = window.__NH, P = g.property;
        const c0 = P.clock; g.hour = (g.hour + 5) % 24; g.settings.dayMinutes = 4;
        const f0 = g.stats.frames, t0 = g.playTime;
        await new Promise((r) => { const w = () => (g.stats.frames > f0 + 20 ? r() : setTimeout(w, 50)); w(); });
        const r = { clock: P.clock - c0, played: g.playTime - t0 };
        g.settings.dayMinutes = 12;
        return r;
    }, biz);
    check(Math.abs(st.clock - st.played / 30) < 0.05, `the property clock moved ${st.clock.toFixed(3)} h in ${st.played.toFixed(1)} s of play (the hour keys or the day length changed it)`);

    // ---- waking at home after hospital
    st = await ev((id) => {
        const g = window.__NH, P = g.property, s = P.byId.get(id);
        window.T.foot(s.x - s.out[0] * 30, s.z - s.out[1] * 30);
        g.weapons.down = true; g.weapons.wake();
        const p = g.player.pos;
        return { d: Math.hypot(p.x - s.x, p.z - s.z), where: g.weapons.where };
    }, home);
    check(st.d < 6 && /home/i.test(st.where || ''), `after hospital the player woke ${st.d.toFixed(0)} m from the home ("${st.where}")`);

    // ---- the map and the pause page
    await ev((id) => { window.T.atSign(id, 4); }, home);
    await wait(4);
    await page.keyboard.press('Escape');
    await until(() => window.__NH.state === 'paused');
    await wait(4);
    const legend = await ev(() => Array.from(document.querySelectorAll('#maplegend button')).map((b) => b.textContent));
    for (const name of ['Homes for sale', 'Businesses for sale', 'Owned property']) check(legend.includes(name), `the map's legend has no "${name}" (${legend.join(', ')})`);
    const chips = await ev(() => document.getElementById('pausestats').textContent);
    check(/Property\s*2\/\d+/.test(chips), `the pause screen's figures do not count the property ("${chips}")`);
    await shot('10-pause-map');
    // zoomed in on the home: the tooltip names it
    const tip = await ev((id) => {
        const g = window.__NH, s = g.property.byId.get(id), M = g.ui.maps;
        const b = g.blips().find((q) => q === s.blip);
        return b ? { label: b.label, kind: b.kind, cat: b.cat, tip: M.tipFor ? String(M.tipFor(b)) : '' } : null;
    }, home);
    check(tip && /yours/.test(tip.label) && tip.cat === 'property', `the home's place on the map: ${JSON.stringify(tip)}`);
    await page.click('#pausemenu button[data-act="property"]', { force: true });
    await until(() => !document.getElementById('property').classList.contains('hidden'));
    await wait(3);
    await new Promise((r) => setTimeout(r, 1500));
    await shot('11-pause-property-page');
    const pageText = await ev(() => document.getElementById('propertybody').innerText);
    check(pageText.includes(info.cheapHome.name) && pageText.includes(info.cheapBiz.name) && /Worth/.test(pageText) && /Takings a day/.test(pageText), 'the Property page does not list what is owned');
    await page.click('#property button[data-act="back"]', { force: true });
    await until(() => !document.getElementById('pause').classList.contains('hidden'));

    // ---- save, reload, continue
    await page.click('#pausemenu button[data-act="save"]', { force: true });
    await until(() => /saved/i.test(document.getElementById('pausenote').textContent));
    const kept = await ev(() => { const P = window.__NH.property; return { own: JSON.parse(JSON.stringify(P.serialize().own)), money: window.__NH.money }; });
    await page.reload({ timeout: 400000 });
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-continue', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 400000);
    st = await ev(() => { const P = window.__NH.property; return { own: P.serialize().own, list: P.list().filter((p) => p.owned).map((p) => p.id) }; });
    check(st.list.length === 2 && st.list.includes(home) && st.list.includes(biz), `after the reload ${st.list.join(', ') || 'nothing'} is owned`);
    check(st.own[home] && st.own[home].cars.length === 1 && st.own[home].cars[0].paint === 0x1f7a3a && st.own[home].cars[0].dmg > 0.5, `the garage after the reload: ${JSON.stringify(st.own[home] && st.own[home].cars)}`);
    check(st.own[biz] && st.own[biz].t === 1 && st.own[biz].j === 1 && Math.abs(st.own[biz].c - kept.own[biz].c) < 30, `the business after the reload: ${JSON.stringify(st.own[biz])} (was ${JSON.stringify(kept.own[biz])})`);

    // ---- a save from before this piece: no `property` key
    await ev(() => {
        const g = window.__NH; g.settings.autosave = 0;
        const s = JSON.parse(localStorage.getItem('sbs.save.v1')); delete s.property; localStorage.setItem('sbs.save.v1', JSON.stringify(s));
        window.onbeforeunload = null; g.save = () => true;       // (the page's own save on closing must not write it back)
    });
    await page.reload({ timeout: 400000 });
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-continue', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 400000);
    st = await ev(() => { const P = window.__NH.property; return { owned: P.list().filter((p) => p.owned).length, n: P.list().length, clock: P.clock }; });
    check(st.owned === 0 && st.n === info.n, `an old save loads with ${st.owned} places owned`);

    const programs1 = await ev(() => window.__NH.renderer.info.programs.length);
    log(`shader programs: ${programs0} when play began, ${programs1} at the end`);

    // ---------------------------------------------------------------- what it costs
    if (arg('cost')) {
        await installHelpers(page);
        const cost = await ev(async (id) => {
            const g = window.__NH, P = g.property, s = P.byId.get(id);
            g.input.wantLock = false; g.hour = 12;
            if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
            g.player.place(s.x - s.out[0] * 7, g.world.groundAt(s.x, s.z), s.z - s.out[1] * 7, Math.atan2(s.out[0], s.out[1]));
            g.rig.yaw = Math.atan2(s.out[0], s.out[1]); g.rig.pitch = -0.05;
            const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const w = () => (g.stats.frames >= f0 + n ? r() : setTimeout(w, 30)); w(); });
            await frames(40);
            const progs0 = g.renderer.info.programs.length;
            const shown = P.signs.filter((q) => q.mesh.visible).length;
            // (frame about, with the signs and without, so that what streams in meanwhile counts for both)
            let withSigns = 0, without = 0;
            const N = 16;
            for (let k = 0; k < N * 2; k++) { const on = k % 4 === 0 || k % 4 === 3; P.group.visible = on; await frames(1); if (on) withSigns += g.renderer.info.render.calls / N; else without += g.renderer.info.render.calls / N; }
            P.group.visible = true;
            // the script time of the system: its update called many times in a row
            const t0 = performance.now(); for (let k = 0; k < 20000; k++) { P.nearT = 1; P.slowT = 1; P.update(0, g); } const upd = (performance.now() - t0) / 20000;
            const pp = g.playerPos();
            const t1 = performance.now(); for (let k = 0; k < 2000; k++) P.refresh(pp); const ref = (performance.now() - t1) / 2000;
            const t2 = performance.now(); for (let k = 0; k < 2000; k++) P.second(g); const sec = (performance.now() - t2) / 2000;
            const out = []; const t3 = performance.now(); for (let k = 0; k < 2000; k++) { out.length = 0; P.blips(out); } const bl = (performance.now() - t3) / 2000;
            const t4 = performance.now(); for (let k = 0; k < 200; k++) P.list(); const li = (performance.now() - t4) / 200;
            return { shown, withSigns, without, upd, ref, sec, bl, li, progs0, progs1: g.renderer.info.programs.length, quality: g.quality.name };
        }, home);
        log(`cost (${cost.quality}, at a sign): draw calls ${cost.withSigns.toFixed(1)} with the signs, ${cost.without.toFixed(1)} without (${cost.shown} signs drawn)`);
        log(`cost: update ${(cost.upd * 1000).toFixed(2)} us a frame; refresh ${(cost.ref * 1000).toFixed(1)} us (4 a second); the once-a-second check ${(cost.sec * 1000).toFixed(1)} us; map places ${(cost.bl * 1000).toFixed(1)} us (10 a second); list() ${(cost.li * 1000).toFixed(0)} us (when asked)`);
        log(`cost: shader programs ${cost.progs0} before, ${cost.progs1} after`);
        check(cost.progs1 === cost.progs0, `shader programs were compiled while standing at a sign (${cost.progs0} -> ${cost.progs1})`);
        check(cost.withSigns - cost.without <= 3.01, `the signs add ${(cost.withSigns - cost.without).toFixed(1)} draw calls`);
    }
    for (const p of S.problems) if (!/network request/.test(p) || !/^network request: (about|chrome)/.test(p)) check(false, p.split('\n')[0]);
} catch (e) {
    check(false, `the test itself failed: ${String(e && e.message || e).split('\n')[0]}`);
    try { await shot('99-failure'); } catch (e2) { /* no picture */ }
} finally {
    await S.browser.close();
}
log(`${((Date.now() - T0) / 1000).toFixed(0)} s`);
if (problems.length) { console.log('[property] FAILED'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('[property] passed');
