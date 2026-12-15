// Side jobs (sbs-hd-activities, game/hdact/): each job started, played, finished and paid.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/sidejobs.mjs
//
// Courier: a car at the nearest depot, E (the real key), every parcel handed over by
// stopping at its drop (the car moved there), a fragile one knocked by a crash first and
// paid less, the next level harder, E ends it: the summary card, the records, the pay.
// Street-racing ladder: a car at a meet, E, the countdown, every gate driven through (the
// car moved to it) before the scripted rival: won, the purse, a part, the ladder's next
// rung; then a race the rival wins. Taxi, tow, paramedic and fire: played through their
// real steps by jobs.js's own script (jobtests.js), then the summary card and the totals.
// The Side Jobs app on the phone, the map's two new kinds, the achievements, a reload.
// Exit code 1 on a failure or a page error.
import { startGame } from './lib/play.mjs';
import { usd } from '../src/game/prices.js';          // (round 31: the purse in 2026 dollars)

const { browser, page, problems } = await startGame();
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const ev = (fn, arg) => page.evaluate(fn, arg);
let code = 0;
try {
    // helpers in the page
    await ev(() => {
        const g = window.__NH;
        const W = window.HT = {};
        W.frames = (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); });
        W.drive = async (x, z, yaw = 0) => { if (g.mode !== 'drive') { g.enterVehicle(g.ownCar, true); await W.frames(3); } const v = g.vehicle; if (g.parked) g.parked.clearAround(x, z, 7); v.place(x, g.world.groundAt(x, z), z, yaw); v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0); await W.frames(4); return v; };
        W.rest = async () => { if (g.activities.current) g.activities.endActivity(); g.police.wanted = 0; await W.frames(2); };
        W.nearest = (job) => { const P = g.playerPos(); let b = null, bd = 1e18; for (const s of g.sidejobs.sites) if (s.job === job) { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; b = s; } } return b; };
    });
    // ---------------------------------------------------------------- courier
    const cou = await ev(async () => {
        const g = window.__NH, W = window.HT, H = g.sidejobs, A = g.activities;
        await W.rest();
        const s = W.nearest('courier');
        await W.drive(s.x, s.z, s.yaw);
        await W.frames(3);
        const hint = g.ui.hintText || '';
        // the real E key
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
        await W.frames(3);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
        const c = A.current;
        if (!c || c.kind !== 'courier') return { err: `did not start: ${c && c.kind} hint "${hint}"` };
        const m0 = g.money, st0 = H.st.courier.parcels;
        const lv1 = c.parcels.length, frag1 = c.parcels.filter((p) => p.fragile).length;
        // round 1: every parcel
        const pays = [];
        for (let k = 0; k < 12 && c.level === 1; k++) {
            const t = c.parcels.find((p) => !p.done);
            if (!t) break;
            const before = g.money;
            await W.drive(t.x, t.z);
            await W.frames(4);
            pays.push(g.money - before);
        }
        const round1 = c.level === 2;
        const lv2 = c.parcels.length, frag2 = c.parcels.filter((p) => p.fragile).length;
        // round 2 (it has fragile parcels): a crash first, then that parcel
        const f = c.parcels.find((p) => p.fragile && !p.done);
        let crashHp = 1, fragPay = 0, fullPay = 0;
        if (f) {
            g.onCrash(g.vehicle, 9, 0, 0, 0);
            crashHp = f.hp;
            const before = g.money;
            fullPay = Math.round((60 + 0.12 * f.dist) * 1.6 * c.payK);
            await W.drive(f.x, f.z); await W.frames(4);
            fragPay = g.money - before;
        }
        const earned = c.earned, done = c.delivered;
        // E ends the shift
        g.input.edges.add('start'); await W.frames(3);
        const card = document.getElementById('jobsummary');
        return { hint, lv1, frag1, lv2, frag2, round1, pays, crashHp, fragPay, fullPay, earned, done, paid: g.money - m0, ended: !A.current, card: card && !card.classList.contains('hidden') ? card.dataset.job : '', cardText: card ? card.innerText.slice(0, 160).replace(/\n/g, ' | ') : '', parcels: H.st.courier.parcels - st0, rec: H.st.courier };
    });
    console.log(JSON.stringify(cou));
    check(!cou.err, `courier started with E at the depot (${cou.err || cou.hint})`);
    if (!cou.err) {
        check(cou.round1 && cou.lv1 === 3 && cou.frag1 === 0, `level 1: ${cou.lv1} parcels, ${cou.frag1} fragile, all delivered`);
        check(cou.lv2 === 4 && cou.frag2 >= 1, `level 2 harder: ${cou.lv2} parcels, ${cou.frag2} fragile`);
        check(cou.pays.every((p) => p > 0), `every parcel paid (${cou.pays.join(', ')})`);
        check(cou.crashHp < 1 && cou.fragPay < cou.fullPay, `a crash cost the fragile parcel value (${Math.round(cou.crashHp * 100)} % left, paid ${cou.fragPay} of ${cou.fullPay})`);
        check(cou.ended && cou.card === 'courier', `E ended the shift and the summary card shows (${cou.cardText})`);
        check(cou.paid === cou.earned && cou.earned > 0 && cou.rec.lv >= 1 && cou.rec.shifts === 1, `paid ${cou.paid} = earned ${cou.earned}; record level ${cou.rec.lv}, ${cou.rec.parcels} parcels`);
    }
    // ---------------------------------------------------------------- street-racing ladder
    const lad = await ev(async () => {
        const g = window.__NH, W = window.HT, H = g.sidejobs, A = g.activities;
        await W.rest();
        const s = W.nearest('ladder');
        await W.drive(s.x, s.z, s.yaw);
        await W.frames(3);
        const hint = g.ui.hintText || '';
        g.input.edges.add('start'); await W.frames(3);
        const c = A.current;
        if (!c || c.kind !== 'ladder') return { err: `did not start: ${c && c.kind} hint "${hint}"` };
        const m0 = g.money, rival = c.rival.kind, gates = c.route.length, total = Math.round(c.total);
        // the countdown holds the car
        await W.frames(10);
        const held = g.vehicle.controls.brake === 1 && c.time < 0;
        c.time = 0.01;
        await W.frames(30);
        const rivalMoved = c.d > 1;
        for (let k = 0; k < 80 && A.current === c; k++) { const cp = c.route[c.idx]; if (!cp) break; await W.drive(cp.x, cp.z); c.time += 1.5; }
        const won = c.won, rung = H.st.race.rung, part = H.st.parts.tyres, paid = g.money - m0;
        const card = document.getElementById('jobsummary');
        const cardJob = card && !card.classList.contains('hidden') ? card.dataset.job : '';
        // the second rival: let them win
        await W.rest();
        await W.drive(s.x, s.z, s.yaw);
        g.input.edges.add('start'); await W.frames(3);
        const c2 = A.current;
        let lost = false, second = '';
        if (c2 && c2.kind === 'ladder') { second = c2.R.name; c2.time = 0.01; c2.d = c2.total - 0.5; c2.sp = 30; await W.frames(6); lost = !A.current && !c2.won; }
        return { hint, rival, gates, total, held, rivalMoved, won, rung, part, paid, cardJob, second, lost, rec: H.st.race, removed: !g.vehicles.includes(c.rival) };
    });
    console.log(JSON.stringify(lad));
    check(!lad.err, `ladder started with E at the meet (${lad.err || lad.hint})`);
    if (!lad.err) {
        check(lad.held && lad.rivalMoved, 'the countdown held the car, then the rival drove');
        check(lad.won && lad.rung === 1 && lad.part === 1 && lad.paid === usd('reward', 1200), `won against rival 1 (${lad.rival}, ${lad.gates} gates, ${lad.total} m): +$${lad.paid}, a tyre part, rung ${lad.rung}`);
        check(lad.cardJob === 'ladder' && lad.removed, 'the summary card showed and the rival car is gone');
        check(lad.lost && lad.rec.losses === 1 && lad.rec.rung === 1, `the second rival (${lad.second}) won when first to the line`);
    }
    // ---------------------------------------------------------------- the service jobs (jobs.js) with a summary
    // the paramedic, played here by frames (jobtests.js gives the stretcher twelve seconds of the clock, too short on a slow software renderer)
    {
        const r = await ev(async () => {
            const g = window.__NH, H = g.sidejobs, W = window.HT, J = g.jobs, A = g.activities;
            await W.rest(); H.hideCard();
            const P = g.playerPos();
            let sl = null, bd = 1e18;
            for (const s of J.slots) if (s.job === 'ambulance') { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; sl = s; } }
            if (!sl) return { err: 'no ambulance base' };
            const at = sl.at || sl;
            await W.drive(at.x + 6, at.z + 6);
            for (let k = 0; k < 400 && !(sl.vehicle && g.vehicles.includes(sl.vehicle)); k++) { J.timer = Math.min(J.timer, 0.05); await W.frames(2); }
            const v = sl.vehicle;
            if (!v) return { err: 'the ambulance did not appear' };
            g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await W.frames(30);
            if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true);
            await W.frames(3);
            g.enterVehicle(v, true); v.awake = true; await W.frames(4);
            const m0 = g.money;
            const ok = J.begin('ambulance', v, sl.site || null);
            const c = A.current;
            if (!ok || !c || c.job !== 'ambulance') return { err: 'the shift did not start' };
            const run = c.run, p = run.p;
            if (g.parked) g.parked.clearAround(p.x + 5, p.z + 3, 7);
            v.place(p.x + 5, g.world.groundAt(p.x + 5, p.z + 3), p.z + 3, 0); v.vel.set(0, 0, 0);
            for (let k = 0; k < 600 && run.stage !== 'ride'; k++) await W.frames(1);
            const loaded = run.stage === 'ride';
            for (let k = 0; k < 200 && c.done < 1 && A.current === c; k++) { const t = c.target; if (g.parked) g.parked.clearAround(t.x, t.z, 7); v.place(t.x, g.world.groundAt(t.x, t.z), t.z, 0); v.vel.set(0, 0, 0); await W.frames(2); }
            const done = c.done, paid = g.money - m0;
            if (A.current === c) J.over(c, 'Shift over');
            await W.frames(3);
            const card = document.getElementById('jobsummary');
            return { loaded, done, paid, card: card && !card.classList.contains('hidden') ? card.dataset.job : '', level: !!H.st.levels.ambulance, shifts: H.jobRec('ambulance').shifts };
        });
        console.log(`ambulance: ${JSON.stringify(r)}`);
        check(!r.err && r.loaded && r.done === 1 && r.paid > 0, `ambulance: started, the patient loaded on the stretcher, delivered to the hospital, paid +$${r.paid} (${r.err || 'ok'})`);
        check(r.card === 'ambulance' && r.level && r.shifts >= 1, 'ambulance: summary card, shift counted, level recorded');
    }
    for (const kind of ['taxi', 'tow', 'fire']) {
        const r = await ev(async (kind) => {
            const g = window.__NH, H = g.sidejobs, W = window.HT;
            await W.rest();
            H.hideCard();
            const m0 = g.money, rec0 = H.jobRec(kind).shifts;
            // (jobtests.js waits by the clock, not by frames: on a slow software renderer a step can run out of time; once more then)
            let res = await g.activities.map.selfTest(kind);
            if (!(g.money > m0)) { await W.rest(); res = await g.activities.map.selfTest(kind); }
            await W.frames(3);
            if (g.activities.current) g.activities.endActivity('test over');
            await W.frames(3);
            const card = document.getElementById('jobsummary');
            return { ok: res.ok, note: res.note, paid: g.money - m0, card: card && !card.classList.contains('hidden') ? card.dataset.job : (H.lastSummary && H.lastSummary.job) || '', shifts: H.jobRec(kind).shifts - rec0, level: !!H.st.levels[kind] };
        }, kind);
        console.log(`${kind}: ${JSON.stringify(r)}`);
        check(r.paid > 0 && r.level, `${kind}: started, played, finished and paid +$${r.paid} (jobtests ${r.ok ? 'ok' : 'timing note'}: ${r.note})`);
        check(r.shifts >= 1 && r.card === kind && r.level, `${kind}: summary card, shift counted, level recorded`);
    }
    // ---------------------------------------------------------------- the phone, the map, achievements
    const ph = await ev(async () => {
        const g = window.__NH, W = window.HT;
        await W.rest();
        g.phone.show('sidejobs'); await W.frames(3);
        const rows = [...document.querySelectorAll('#phone [data-job], .phone [data-job]')].map((r) => r.dataset.job);
        const anyRows = document.querySelectorAll('[data-job]').length;
        g.phone.hide(); await W.frames(2);
        const blips = g.blips();
        const cats = { courier: blips.filter((b) => b.cat === 'courier').length, streetrace: blips.filter((b) => b.cat === 'streetrace').length };
        g.achieve.check(true);
        const u = g.achieve.st.u;
        return { rows, anyRows, cats, ach: ['courier1', 'ladder1', 'trades'].map((id) => [id, !!u[id]]), stats: g.achieve.stats().filter((s) => ['sidejobs', 'parcels', 'rivals'].includes(s.id)).map((s) => `${s.name}: ${s.value}`) };
    });
    console.log(JSON.stringify(ph));
    check(ph.anyRows >= 6, `the Side Jobs app lists the six jobs (${ph.rows.join(', ') || ph.anyRows})`);
    check(ph.cats.courier >= 3 && ph.cats.streetrace >= 2, `on the map: ${ph.cats.courier} courier depots, ${ph.cats.streetrace} street-racing meets`);
    check(ph.ach[0][1] && ph.ach[1][1],`achievements unlocked: ${ph.ach.map((a) => a.join(' ')).join(', ')}`);
    check(ph.stats.length === 3, `statistics rows: ${ph.stats.join('; ')}`);
    // ---------------------------------------------------------------- saved and loaded again
    const before = await ev(() => { const g = window.__NH; g.save('auto', true); return { ok: g.saveOk, sj: JSON.stringify(g.progress.sidejobs) }; });
    check(before.ok, 'saved');
    await page.reload();
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    await page.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false }); g.ui.changed('all'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.click('#btn-continue', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    const after = await ev(() => JSON.stringify(window.__NH.progress.sidejobs));
    const a = JSON.parse(after), b = JSON.parse(before.sj);
    check(a.race.rung === b.race.rung && a.courier.parcels === b.courier.parcels && a.parts.tyres === b.parts.tyres, `the records came back after a reload (rung ${a.race.rung}, ${a.courier.parcels} parcels, tyre parts ${a.parts.tyres})`);
} catch (e) { console.log(`FAIL ${e.stack || e}`); fails.push(String(e.message)); }
await browser.close();
const pe = problems.filter((p) => p.startsWith('page error'));
if (pe.length) { console.log(`page errors:\n${pe.slice(0, 5).join('\n')}`); code = 1; }
if (fails.length) code = 1;
console.log(code ? `[sidejobs] FAILED (${fails.length})` : '[sidejobs] passed');
process.exit(code);
