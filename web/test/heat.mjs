// Police heat and investigations (game/heat.js, round 12), played in Chromium with software
// rendering:
//
//   node web/test/heat.mjs             the whole run (exit code 0 when every check passes)
//   node web/test/heat.mjs --unit 1    only the rules, in node.js (no browser)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html (the default)
//
//   - the rules: tiers, the pace of a case from its evidence, decay, lying low, a case that
//     goes cold, the bounty when there is no property, prices
//   - heat from a crime the police hear of, from a street event gone bad; what it does to the
//     police (sooner, more patrol cars in the traffic) and to a shop keeper (less in the till)
//   - a heist (the missions' own events) opens a case
//   - the evidence: a witness scared off, the getaway car with other plates, repainted, items
//     picked up by walking back, a bribe, the hacker, the lawyer, the detective
//   - the phone's Heat app: counties, cases, a case's page, a payment from the phone
//   - the warrant: police waiting at the player's home (walk up: three stars), a stake-out
//     that runs out on a business (its safe and stock lost the way a business raid loses them)
//   - a checkpoint near an open case that knows the getaway car
//   - an arrest closes the cases past 40 %
//   - saving and reloading the page: heat, cases and the warrant come back
//   - cost: the per-second update
// Pictures (1280x720 JPEG) go to web/test/shots/r12-police/.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const problems = [];
const check = (ok, msg) => { if (!ok) { problems.push(msg); console.log(`[heat] FAIL ${msg}`); } else console.log(`[heat] ok   ${msg}`); return ok; };
const log = (m) => console.log(`[heat] ${m}`);

// ---------------------------------------------------------------- the rules, in node.js
async function unit() {
    const M = await import(pathToFileURL(path.join(here, '..', 'src', 'game', 'heat.js')).href);
    const { K, tierOf, paceOf, evidenceLeft, Heat } = M;
    check(tierOf(0) === 0 && tierOf(24.9) === 0 && tierOf(25) === 1 && tierOf(50) === 2 && tierOf(99) === 3, 'tiers: Calm, Watchful from 25, High from 50, Lockdown from 75');
    const full = { witnesses: 3, cameras: 2, masked: false, car: { plate: 'X', gone: false }, items: 2 };
    const p0 = paceOf(full), masked = paceOf({ ...full, masked: true }), noCar = paceOf({ ...full, car: { plate: 'X', gone: true } });
    check(Math.abs(p0 - 3.45) < 1e-6, `a typical job builds ${p0.toFixed(2)} % a game hour (about ${Math.round(100 / p0)} game hours to a warrant)`);
    check(masked < p0 && noCar < p0 && Math.abs(p0 - noCar - K.pace.car) < 1e-9, `a mask (${masked.toFixed(2)}) and a dumped car (${noCar.toFixed(2)}) slow it`);
    check(!evidenceLeft({ witnesses: 0, cameras: 0, items: 0, car: { gone: true } }) && evidenceLeft({ witnesses: 1 }), 'no evidence left: nothing to build on');
    // a small game without a world: decay, lying low, cold, the bounty
    const msgs = [];
    const g = { progress: {}, hour: 12, money: 50000, who: 0, state: 'playing', world: { countyAt: () => 1 }, playerPos: () => ({ x: 0, y: 0, z: 0 }), police: { wanted: 0 }, systems: [], vehicles: [], ui: { message: (t) => msgs.push(t), toast: (t) => msgs.push(t), big: () => {} } };
    const H = new Heat(g);
    H.add(0, 0, 40, 'a test');
    check(H.at(0, 0) === 40 && g.progress.heat.c[1] === 40, 'heat goes into the county where it happened');
    H.hours(4);
    check(Math.abs(H.at(0, 0) - (40 - 4 * K.decayPerHour)) < 1e-6, `it falls ${K.decayPerHour} a game hour (${H.at(0, 0).toFixed(1)} after four)`);
    H.hours(6);
    const h10 = H.at(0, 0);
    H.hours(1);
    check(Math.abs(h10 - H.at(0, 0) - K.decayPerHour * K.lowKeyDecay) < 1e-6, `lying low (six quiet game hours) it falls twice as fast (${h10.toFixed(2)} -> ${H.at(0, 0).toFixed(2)})`);
    H.add(0, 0, 5, 'again');
    const c = H.openCase({ kind: 'heist', title: 'Test job', x: 10, z: 10, witnesses: 2, cameras: 1, items: 1, car: null });
    const pace = paceOf(c.ev);
    H.hours(2);
    check(Math.abs(c.progress - pace * 2) < 1e-6, `a case builds at its pace while the heat is fresh (${c.progress.toFixed(2)} % after two hours)`);
    H.hours(6); const a = c.progress; H.hours(1);
    check(Math.abs(c.progress - a - pace * K.lowKeyPace) < 1e-6, 'lying low: half the pace');
    check(H.act(c.id, 'lawyer') === true && c.progress === Math.max(0, a + pace * K.lowKeyPace - K.lawyerCut) && g.money === 50000 - K.price.lawyer, 'the lawyer knocks it back once, for the price');
    check(H.act(c.id, 'lawyer') !== true, 'not twice');
    for (const w of ['witness', 'witness', 'footage', 'cleaner']) H.act(c.id, w);
    check(c.state === 'cold', 'witnesses bribed, footage wiped, items cleaned: the case goes cold');
    // the bounty: no property, a case at 100 %
    const c2 = H.openCase({ kind: 'bank', title: 'Bank job', x: 0, z: 0, witnesses: 4, cameras: 3, items: 3, car: null });
    c2.progress = 99.9; H.hours(1);
    check(c2.state === 'warrant' && H.warrant && H.warrant.kind === 'bounty', 'a case at 100 % with no property: a bounty');
    H.hours(K.bountyHours + 1);
    check(!H.warrant && c2.state === 'cold', 'the bounty runs out after a game day');
    check(msgs.some((t) => /Tip: the police are building a case/.test(t)), 'the first case shows the tip');
    // the crew AI's form: add(county, amount, 'hostage')
    const h0 = g.progress.heat.c[2];
    const c3 = H.openCase({ kind: 'heist', title: 'Hostage test', x: 0, z: 0, witnesses: 1, cameras: 0, items: 0, car: null });
    H.add(2, 15, 'hostage');
    check(g.progress.heat.c[2] === h0 + 15, 'add(county, amount, reason): heat in that county');
    H.add(1, 15, 'hostage');
    check(c3.ev.witnesses === 2 && c3.ev.items === 1, 'a hostage hurt: one more witness (the victim) and an item for the open case there');
    H.beginJob('four', 'Hostage job', { x: 0, z: 0 }); H.add(1, 20, 'hostage'); const c4 = H.endJob({});
    check(c4.ev.witnesses >= 1 && c4.ev.items >= 1, 'a hostage hurt during a job: a victim witness in the case it opens');
}

if (arg('unit')) {
    await unit();
    if (problems.length) { console.log('[heat] FAILED'); process.exit(1); }
    console.log('[heat] passed'); process.exit(0);
}
await unit();

// ---------------------------------------------------------------- in the game
const { startGame, installHelpers } = await import('./lib/play.mjs');
const shots = path.join(here, 'shots', 'r12-police');
fs.mkdirSync(shots, { recursive: true });
const S = await startGame({ shots, quality: 'low', width: 1280, height: 720 });
const { page, wait } = S;
const ev = (fn, a) => page.evaluate(fn, a);
const until = (fn, a, ms = 240000) => page.waitForFunction(fn, a, { timeout: ms });
// (the game runs at a few frames a second here: the heat's once-a-second look is made due, then frames are waited for)
const tick = async (n = 3) => { await ev(() => { window.__NH.heat.secT = 0; }); await wait(n); };
const jpeg = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.jpg`), type: 'jpeg', quality: 86, timeout: 180000 }); log(`picture ${name}.jpg`); };

try {
    await installHelpers(page);
    await ev(() => {
        const g = window.__NH;
        g.input.wantLock = false; g.hour = 12; g.settings.autosave = 0; g.money = 200000;
        if (g.business) g.business.nextRaid = 1e9;
        if (g.street) g.street.gapUntil = 1e12;
    });
    // (the Heat app is added a moment after the start)
    await until(() => window.__NH.heat && window.__NH.heat.appDone && window.__NH.phone.apps.some((a) => a.id === 'heat'), null, 60000);
    check(true, 'the Heat app is on the phone');

    // ---- 1. heat from a crime and a street event; what it does
    let st = await ev(() => {
        const g = window.__NH, H = g.heat, P = g.playerPos();
        const h0 = H.at(P.x, P.z);
        const e = g.crimes.report('robbery', P, { immediate: true, detail: 'test' });
        const h1 = H.at(P.x, P.z);
        let h2 = h1, kind = '';
        const S = g.street;
        if (S && S.force) { for (const k of ['robbery', 'crash', 'tourist', 'snatch', 'gang', 'breakdown']) { let x = null; try { x = S.force(k); } catch (err) { x = null; } if (x) break; } const a = S.active[0]; if (a) { kind = a.kind; S.finish(a, 'done', { side: 'bad' }); h2 = H.at(P.x, P.z); } }
        g.crimes.clearWanted('', { quiet: true });
        return { h0, h1, h2, kind, status: e && e.status };
    });
    check(st.h1 - st.h0 === 8, `armed robbery the police hear of: +8 heat (${st.h0} -> ${st.h1})`);
    if (st.kind) check(Math.abs(st.h2 - st.h1 - 4) < 1e-6, `a street event gone bad (${st.kind}): +4 heat`); else log('no street event could be started here: that check skipped');
    await ev(() => { const g = window.__NH, H = g.heat, P = g.playerPos(); H.st.c[H.county(P.x, P.z)] = 80; });
    await tick();
    st = await ev(() => {
        const g = window.__NH;
        return { k: g.police.heatK, share: g.traffic.policeShare, cap: (() => { g.police.wanted = 2; const c = g.police.unitCap(); g.police.wanted = 0; return c; })() };
    });
    check(Math.abs(st.k - 0.8) < 0.02 && st.share > 0.12, `at heat 80 the police know it (heatK ${st.k.toFixed(2)}) and the traffic has more patrol cars (${(st.share * 100).toFixed(1)} % instead of 5 %)`);
    check(st.cap === 4, `at Lockdown one more patrol car joins a two-star chase (${st.cap} instead of 3)`);
    st = await ev(() => {
        const g = window.__NH, C = g.crimes, P = g.playerPos();
        const shop = { kind: 'store', name: 'Test Mart', x: P.x, z: P.z, cash: 1000 };
        C.emit('robbery:start', { place: shop });
        return shop.cash;
    });
    check(st === 700, `a wary keeper where the heat is high: ${st} in the till instead of 1000`);

    // ---- 2. a heist (the missions' events) opens a case
    st = await ev(() => {
        const g = window.__NH, H = g.heat, M = g.missions;
        const def = [...M.defs.values()].find((d) => d.kind === 'heist' && d.track === 'crew') || [...M.defs.values()].find((d) => d.kind === 'heist');
        const n0 = H.st.cases.length;
        M.emit('started', { id: def.id, name: def.name });
        const job = !!H.job;
        H.sampleJob(g.playerPos());
        M.lastResult = { lines: [] };
        M.emit('done', { id: def.id, name: def.name, first: true, money: 0, time: 1 });
        const c = H.st.cases[H.st.cases.length - 1];
        return { job, n: H.st.cases.length - n0, title: c && c.title, name: def.name, cams: c && c.ev.cameras, state: c && c.state };
    });
    check(st.job && st.n === 1 && st.title === st.name, `a heist being played is watched, and when it is done a case opens: "${st.title}" (${st.state}, ${st.cams} camera)`);

    // ---- 3. evidence: witnesses scared off, the car changed, items picked up
    st = await ev(async () => {
        const g = window.__NH, H = g.heat, P = g.playerPos();
        // people round the player as the witnesses
        const peds = []; g.peds.forNear(P.x, P.z, 200, (p) => { if (p.mode !== 'dead' && !p.cowed && peds.length < 2) peds.push(p); });
        const car = g.spawnCar('saloon', P.x + 8, P.z + 8, 0, { paint: 0x2050c0 });
        const plate = g.crimes.carcrime.plate(car);
        const c = H.openCase({ kind: 'heist', title: 'Evidence test', x: P.x + 400, z: P.z, witnesses: peds.length, cameras: 2, items: 2, car: { plate, name: car.name, paint: car.material.userData.uPaint.value.getHex() }, carRef: car, peds });
        const w0 = c.ev.witnesses;
        if (peds[0]) peds[0].cowed = true;
        H.checkEvidence(c);
        const w1 = c.ev.witnesses;
        if (peds[0]) peds[0].cowed = false;
        // other plates
        car.plate = 'OTHER 123';
        H.checkEvidence(c);
        const plates = c.ev.car.gone && c.ev.car.why;
        // a second car, repainted
        const car2 = g.spawnCar('hatch', P.x - 8, P.z + 8, 0, { paint: 0xc02020 });
        const c2 = H.openCase({ kind: 'heist', title: 'Paint test', x: P.x + 500, z: P.z, witnesses: 0, cameras: 1, items: 0, car: { plate: g.crimes.carcrime.plate(car2), name: car2.name, paint: car2.material.userData.uPaint.value.getHex() }, carRef: car2 });
        car2.material.userData.uPaint.value.setHex(0x10a010);
        H.checkEvidence(c2);
        const paint = c2.ev.car.gone && c2.ev.car.why;
        g.removeVehicle(car); g.removeVehicle(car2);
        // items picked up by walking back past the spot
        window.T.foot(c.x, c.z + 10);
        return { w0, w1, plates, paint, id: c.id, peds: peds.length };
    });
    await tick();
    st.items = await ev((id) => window.__NH.heat.caseById(id).ev.items, st.id);
    if (st.peds) check(st.w1 === st.w0 - 1, `a witness scared off (a gun at them) no longer counts (${st.w0} -> ${st.w1})`); else log('nobody about to be a witness: that check skipped');
    check(st.plates === 'other plates', 'the getaway car with other plates is no use to the police');
    check(st.paint === 'repainted', 'a repainted getaway car is no use to the police');
    check(st.items === 0, 'walking back past the spot picks up what was left behind');
    const evId = st.id;

    // ---- 4. the phone's Heat app
    st = await ev(async () => {
        const g = window.__NH, ph = g.phone;
        ph.show(); await new Promise((r) => setTimeout(r, 900));
        ph.openApp('heat'); await new Promise((r) => setTimeout(r, 400));
        const s = document.querySelector('#phone') || document.body;
        const cases = document.querySelectorAll('[data-case]').length, counties = document.querySelectorAll('[data-county]').length;
        const text = (ph.e.screen.textContent || '');
        return { cases, counties, how: /build a case/.test(text), news: /Police news/i.test(text), id: s ? 1 : 0 };
    });
    check(st.counties === 4 && st.cases >= 2 && st.how && st.news, `the Heat app: ${st.counties} counties, ${st.cases} open cases, the police news and how it works`);
    await jpeg('heat_app');
    st = await ev(async (id) => {
        const g = window.__NH, ph = g.phone;
        const r = document.querySelector(`[data-case="${id}"]`);
        if (r && r._pick) r._pick();
        await new Promise((r2) => setTimeout(r2, 400));
        const acts = [...ph.e.screen.querySelectorAll('[data-act]')].map((x) => x.dataset.act);
        const c = g.heat.caseById(id), m0 = g.money, p0 = c.progress;
        c.progress = 50;
        const lw = document.querySelector('[data-act="lawyer"]');
        if (lw && lw._pick) lw._pick();
        await new Promise((r2) => setTimeout(r2, 300));
        return { acts, paid: m0 - g.money, progress: c.progress, p0 };
    }, evId);
    check(['witness', 'footage', 'car', 'cleaner', 'lawyer', 'detective'].every((a) => st.acts.includes(a)), `a case's page lists the evidence and what to do (${st.acts.join(', ')})`);
    check(st.paid === 5000 && Math.abs(st.progress - 20) < 0.5, `the lawyer paid from the phone: -$${st.paid}, the case back to ${st.progress.toFixed(1)} %`);
    await jpeg('heat_case');
    await ev(() => { window.__NH.phone.hide(); });

    // ---- 5. the warrant: police at the player's home; a stake-out run out on a business
    st = await ev(() => {
        const g = window.__NH, P = g.property, H = g.heat;
        const home = P.sites.find((s) => s.type === 'home');
        g.money = 10e6; const r = P.buy(home.id);
        const c = H.openCase({ kind: 'heist', title: 'Warrant test', x: home.x + 30, z: home.z + 30, witnesses: 3, cameras: 2, items: 1, car: null });
        c.progress = 99.9;
        H.hours(1);
        const early = H.warrant && H.st.clock < H.warrant.from;
        H.hours(1);          // (the police take a game hour to get there)
        return { early, bought: r, state: c.state, w: H.warrant && { kind: H.warrant.kind, id: H.warrant.site.id }, home: home.id, x: home.x, z: home.z, kx: home.kx, kz: home.kz, id: c.id };
    });
    check(st.early && st.bought === true && st.state === 'warrant' && st.w && st.w.kind === 'stake' && st.w.id === st.home, 'a case at 100 %: a warrant; an hour later the police wait at the home nearest the job');
    const home = st;
    await ev((h) => { window.T.foot(h.kx + 120, h.kz + 120); window.T.cam(h.kx + 40, window.__NH.world.groundAt(h.kx, h.kz) + 18, h.kz + 40, Math.atan2(-40, -40), -0.35); }, home);
    for (let k = 0; k < 60 && (await ev(() => window.__NH.heat.cops.filter((x) => x.key === 'stake').length)) < 2; k++) await tick(2);
    check((await ev(() => window.__NH.heat.cops.filter((x) => x.key === 'stake').length)) === 2, 'two patrol cars wait at the kerb of the home');
    // (the camera down the road behind the two cars, looking at them)
    await ev(() => { const g = window.__NH, k = g.heat.cops.filter((x) => x.key === 'stake'), a = k[0].car.group.position, b = k[1].car.group.position; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, yaw = Math.atan2(b.x - a.x, b.z - a.z); window.T.cam(mx - Math.sin(yaw) * 26 + Math.cos(yaw) * 4, g.world.groundAt(mx, mz) + 6, mz - Math.cos(yaw) * 26 - Math.sin(yaw) * 4, yaw, -0.18); });
    await wait(20);
    await jpeg('stakeout');
    await ev((h) => { window.__NH.debugCam = null; window.T.foot(h.x + 20, h.z + 20); }, home);
    await tick();
    st = await ev((h) => {
        const g = window.__NH, H = g.heat;
        return { wanted: g.police.wanted, state: H.caseById(h.id).state, w: !!H.warrant, units: g.police.units.length };
    }, home);
    check(st.wanted >= 3 && st.state === 'caught' && !st.w, `walking up to the stake-out: ${st.wanted} stars, the waiting cars join in (${st.units} patrol cars)`);
    st = await ev(() => {
        const g = window.__NH, P = g.property, H = g.heat, B = g.business;
        g.crimes.clearWanted('', { quiet: true });
        const biz = P.sites.find((s) => s.type === 'biz');
        g.money = 10e6; P.buy(biz.id);
        // (the home is sold back: the business is the nearest property)
        delete P.own[home_id()];
        function home_id() { return P.sites.find((s) => s.type === 'home' && P.own[s.id]).id; }
        const o = P.own[biz.id]; P.settle(biz, o); o.c = 20000;
        const c = H.openCase({ kind: 'bank', title: 'Raid test', x: biz.x, z: biz.z, witnesses: 2, cameras: 3, items: 0, car: null });
        c.progress = 99.9; H.hours(1);
        const w = H.warrant && H.warrant.site.id;
        const safe0 = o.c;
        H.hours(13);
        return { w, id: biz.id, state: c.state, safe0, safe1: o.c, stock: o.sl > P.clock, raided: !H.warrant };
    });
    check(st.w === st.id && st.state === 'raided' && st.safe1 < st.safe0 && st.stock, `nobody came: the police raid the business (safe ${st.safe0} -> ${st.safe1}, stock taken, the business raid's own loss)`);

    // ---- 6. a checkpoint near an open case knows the getaway car
    st = await ev(async () => {
        const g = window.__NH, H = g.heat;
        g.crimes.clearWanted('', { quiet: true });
        const P = g.playerPos();
        const car = g.spawnCar('saloon', P.x + 6, P.z, 0, { paint: 0x303030 });
        const c = H.openCase({ kind: 'heist', title: 'Checkpoint test', x: P.x, z: P.z, witnesses: 2, cameras: 1, items: 0, car: { plate: g.crimes.carcrime.plate(car), name: car.name, paint: car.material.userData.uPaint.value.getHex() }, carRef: car });
        H.st.c[c.county] = 70;
        window.__ckCar = car;
        return { ok: true };
    });
    for (let k = 0; k < 60 && !(await ev(() => window.__NH.heat.cops.some((x) => x.key === 'check'))); k++) await tick(2);
    st = await ev(() => {
        const g = window.__NH, H = g.heat, car = window.__ckCar;
        const ck = H.cops.find((x) => x.key === 'check');
        if (!ck) return { ok: false };
        g.enterVehicle(car);
        car.place(ck.x + 5, g.world.groundAt(ck.x + 5, ck.z), ck.z, 0);
        window.T.cam(ck.x + 25, g.world.groundAt(ck.x, ck.z) + 12, ck.z + 25, Math.atan2(-25, -25), -0.3);
        return { ok: true, x: ck.x, z: ck.z };
    });
    check(st.ok, 'a checkpoint is set up near the open case where the heat is High');
    if (st.ok) {
        await wait(10);
        await jpeg('checkpoint');
        for (let k = 0; k < 6 && (await ev(() => window.__NH.police.wanted)) < 2; k++) await tick(2);
        st = await ev(() => { const g = window.__NH; return { wanted: g.police.wanted, line: g.crimes.response.line || '' }; });
        check(st.wanted >= 2, `driving the getaway car up to it: ${st.wanted} stars`);
    }
    await ev(() => { const g = window.__NH; g.debugCam = null; if (g.mode === 'drive') g.exitVehicle(); g.crimes.clearWanted('', { quiet: true }); });

    // ---- 7. an arrest closes the cases past 40 %
    st = await ev(() => {
        const g = window.__NH, H = g.heat, P = g.playerPos();
        const a = H.openCase({ kind: 'heist', title: 'Arrest A', x: P.x, z: P.z, witnesses: 3, cameras: 1, items: 0, car: null });
        const b = H.openCase({ kind: 'heist', title: 'Arrest B', x: P.x, z: P.z, witnesses: 3, cameras: 1, items: 0, car: null });
        a.progress = 60; b.progress = 10;
        const i = H.county(P.x, P.z); H.st.c[i] = 50;
        g.crimes.emit('arrest', { stars: 2, fine: 0, offences: 0, hours: 0 });
        return { a: a.state, b: b.state, h: H.st.c[i] };
    });
    check(st.a === 'charged' && st.b === 'open' && st.h === 20, `an arrest: the case at 60 % is charged, the one at 10 % stays open, heat 50 -> ${st.h}`);

    // ---- 8. saving and reloading
    const kept = await ev(() => { const g = window.__NH, H = g.heat; H.add(g.playerPos().x, g.playerPos().z, 5, 'save test'); g.save(); const i = H.info(); return { c: i.counties.map((x) => x.heat), cases: i.cases.map((c) => `${c.id}:${c.state}:${c.progress}`), news: i.news.length }; });
    await page.reload({ timeout: 400000 });
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-continue', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 400000);
    st = await ev(() => { const H = window.__NH.heat, i = H.info(); return { c: i.counties.map((x) => x.heat), cases: i.cases.map((c) => `${c.id}:${c.state}:${c.progress}`), news: i.news.length }; });
    check(JSON.stringify(st.cases) === JSON.stringify(kept.cases) && st.news === kept.news && st.c.every((v, k) => Math.abs(v - kept.c[k]) <= 1), `after a reload the heat (${st.c.join(', ')}) and ${st.cases.length} cases come back`);
    // a save from before the heat: progress without it
    st = await ev(() => { const g = window.__NH; delete g.progress.heat; g.progress = { ...g.progress }; const i = g.heat.info(); return { n: i.cases.length, c: i.counties.map((x) => x.heat) }; });
    check(st.n === 0 && st.c.every((v) => v === 0), 'a save from before the heat starts calm with no cases');

    // ---- 9. cost
    st = await ev(() => {
        const g = window.__NH, H = g.heat;
        const t0 = performance.now(); for (let k = 0; k < 2000; k++) { H.secT = 0; H.update(0.016, g); } const sec = (performance.now() - t0) / 2000;
        const t1 = performance.now(); for (let k = 0; k < 20000; k++) H.update(0.016, g); const frame = (performance.now() - t1) / 20000;
        return { sec, frame };
    });
    log(`cost: the once-a-second look ${(st.sec * 1000).toFixed(1)} us, a frame in between ${(st.frame * 1000).toFixed(2)} us`);
    check(st.sec < 0.5 && st.frame < 0.01, 'the heat costs next to nothing');
} catch (e) {
    problems.push(`the run stopped: ${e.stack || e}`);
    console.log(e);
}
for (const p of S.problems) if (!/favicon|ResizeObserver/.test(p)) { problems.push(p); console.log(`[heat] ${p.slice(0, 300)}`); }
await S.browser.close();
if (problems.length) { console.log(`[heat] FAILED (${problems.length})`); process.exit(1); }
console.log('[heat] passed');
process.exit(0);
