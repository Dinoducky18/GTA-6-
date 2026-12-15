// Property income (sbs-hd-activities, game/hdact/income.js):
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/income.mjs
//
// Buys the cheapest home and the cheapest business, runs the property clock on: rent and
// takings build up (rent to its cap), the Landlord app's "Collect everything" (a real
// click) collects both, a home upgrade raises the rent, an inspection is called (the
// message, the Landlord row), met (pass and fail), missed (a fine) and handled by a
// consultant; a raid shows in the app; saved and reloaded (all of it back); then a save
// from before this piece (no `income`, no `sidejobs`) loads and works. No page errors.
import { startGame } from './lib/play.mjs';

const { browser, page, problems } = await startGame();
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const ev = (fn, arg) => page.evaluate(fn, arg);
const restart = async () => {
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    await ev(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, autoRes: false }); g.ui.changed('all'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.click('#btn-continue', { force: true, timeout: 120000, noWaitAfter: true });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
    await ev(() => { const g = window.__NH; window.HT = { frames: (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); }) }; });
};
try {
    await ev(() => {
        const g = window.__NH;
        window.HT = { frames: (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); }) };
    });
    const r1 = await ev(async () => {
        const g = window.__NH, P = g.property, I = g.income, W = window.HT;
        g.money = 500000;
        const homes = P.sites.filter((s) => s.type === 'home').sort((a, b) => a.price - b.price);
        const bizs = P.sites.filter((s) => s.type === 'biz').sort((a, b) => a.price - b.price);
        const h = homes[0], b = bizs[0];
        const bh = P.buy(h.id), bb = P.buy(b.id);
        if (g.business) g.business.freeze = true;
        await W.frames(3);
        // a game day on the property clock
        I.rec(h);
        P.clock += 24;
        await W.frames(70);           // (a second: the income and the businesses look)
        const rate = I.rate(h), rent = I.rent(h), bizCash = Math.floor(P.cash(b, P.own[b.id]));
        // two days more: the rent box is full at its cap
        P.clock += 48;
        const capped = I.rent(h), cap = I.cap(h);
        // the Landlord app: Collect everything (a click)
        g.phone.show('landlord'); await W.frames(3);
        const m0 = g.money;
        const btn = document.querySelector('[data-act="collectall"]');
        const rowsHome = document.querySelectorAll('[data-home]').length, rowsBiz = document.querySelectorAll('[data-biz]').length;
        if (btn) btn.click();
        await W.frames(3);
        const got = g.money - m0;
        g.phone.hide(); await W.frames(2);
        // an upgrade raises the rent
        const r0 = I.rate(h), up = I.upgradeHome(h.id, 'furnish'), r1 = I.rate(h);
        return { bh, bb, home: h.name, hp: h.price, biz: b.name, rate: Math.round(rate), rent: Math.round(rent), bizCash, capped: Math.round(capped), cap: Math.round(cap), got, rowsHome, rowsBiz, up, r0: Math.round(r0), r1: Math.round(r1), tot: I.st.tot };
    });
    console.log(JSON.stringify(r1));
    check(r1.bh === true && r1.bb === true, `bought ${r1.home} ($${r1.hp}) and ${r1.biz}`);
    check(r1.rate === Math.round(r1.hp * 0.012) && Math.abs(r1.rent - r1.rate) <= Math.max(2, r1.rate * 0.03), `rent builds up: $${r1.rent} after a game day ($${r1.rate} a day)`);      // (round 31: at 2026 prices the day's rent is 20 times larger; the same timing slack, as a share)
    check(r1.bizCash > 0, `the business's takings build up: $${r1.bizCash} in the safe`);
    check(r1.capped === r1.cap && r1.cap === r1.rate * 2, `the rent box stops at its cap ($${r1.capped} of $${r1.cap})`);
    check(r1.rowsHome === 1 && r1.rowsBiz === 1, 'the Landlord app lists the home and the business');
    check(r1.got >= r1.cap + 1 && r1.tot.rent === r1.cap, `Collect everything: +$${r1.got} (rent $${r1.tot.rent}, safes $${Math.round(r1.tot.biz)})`);
    check(r1.up === true && r1.r1 === Math.round(r1.r0 * 1.3), `an upgrade raises the rent: $${r1.r0} -> $${r1.r1} a day`);
    // inspections
    const r2 = await ev(async () => {
        const g = window.__NH, P = g.property, I = g.income, W = window.HT, st = I.st;
        const h = P.sites.filter((s) => s.type === 'home' && P.own[s.id])[0];
                const pc = I.passChance.bind(I);
        // 1: called, met and passed
        g.police.wanted = 0;
        st.next = P.clock; st.pend = null;
        await W.frames(70);
        const called = !!st.pend, inbox = (g.phone.messages || []).slice(0, 6).some((m) => m.from === 'City Inspections') ? 1 : 0;
        const site = called ? P.byId.get(st.pend.id) : null;
        g.phone.show('landlord'); await W.frames(3);
        const rowShown = !!document.querySelector('[data-act="inspection"]') && !!document.querySelector('[data-act="consultant"]');
        g.phone.hide(); await W.frames(2);
        I.passChance = () => 1;
        const m0 = g.money;
        if (g.mode === 'drive') g.vehicle.place(site.x, g.world.groundAt(site.x, site.z), site.z, 0); else g.player.place(site.x, g.world.groundAt(site.x, site.z, 1e9), site.z, 0);
        void 0;
        await W.frames(70);
        const passed = st.tot.pass, bonus = g.money - m0;
        const goTo = (x, z) => { if (g.mode === 'drive') g.vehicle.place(x, g.world.groundAt(x, z), z, 0); else g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); };
        // 2: met and failed
        I.passChance = () => 0; const m1 = g.money;
        st.next = P.clock; await W.frames(70);
        const s2 = st.pend && P.byId.get(st.pend.id);
        I.passChance = () => 0;
        if (s2) goTo(s2.x, s2.z);
        await W.frames(70);
        const failed = st.tot.fail, fine = m1 - g.money;
        // 3: missed (called while far from everything)
        I.passChance = pc;
        const far = g.playerPos();
        goTo(far.x + 2500, far.z);
        st.next = P.clock; await W.frames(70);
        const pend3 = !!st.pend, m2 = g.money;
        P.clock += 5; await W.frames(70);
        const missedFine = m2 - g.money, fail2 = st.tot.fail;
        // 4: a consultant
        st.next = P.clock; await W.frames(70);
        const cost = I.consultantCost(), m3 = g.money, paid = I.payConsultant();
        return { called, inbox, site: site && site.name, rowShown, passed, bonus, failed, fine, pend3, missedFine, fail2, paid, cost, consultantPaid: m3 - g.money, pass2: st.tot.pass, home: h && h.name };
    });
    console.log(JSON.stringify(r2));
    check(r2.called && r2.inbox >= 1 && r2.rowShown, `an inspection was called at ${r2.site}: a message and the Landlord rows`);
    check(r2.passed === 1 && r2.bonus > 0, `met and passed: +$${r2.bonus}`);
    check(r2.failed === 1 && r2.fine > 0, `met and failed: a fine of $${r2.fine}`);
    check(r2.pend3 && r2.fail2 === 2 && r2.missedFine > 0, `missed: a fine of $${r2.missedFine}`);
    check(r2.paid === true && r2.pass2 === 2 && r2.consultantPaid === r2.cost, `a consultant ($${r2.cost}) passes it`);
    // a raid shows in the app
    const r3 = await ev(async () => {
        const g = window.__NH, P = g.property, W = window.HT, B = g.business;
        if (!B || !B.raids) return { skip: true };
        const b = P.sites.find((s) => s.type === 'biz' && P.own[s.id]); let r0 = null;
        try { r0 = B.raids.trigger(b.id, 'robber', true); } catch (e) { return { err: String(e) }; }
        await W.frames(3);
        g.phone.show('landlord'); await W.frames(3);
        const row = !!document.querySelector('[data-act="raid"]');
        g.phone.hide(); await W.frames(2);
        const on = !!B.raids.cur;
        if (B.raids.reset) B.raids.reset();
        if (g.activities.current) g.activities.endActivity();
        return { row, on, r0 };
    });
    check(r3.skip || (!r3.err && (!r3.on || r3.row)), `a raid on the business shows in the app (${JSON.stringify(r3)})`);
    // achievements
    const ach = await ev(() => { const g = window.__NH; g.achieve.check(true); const u = g.achieve.st.u; return ['rent1', 'inspect3'].map((id) => [id, !!u[id], g.achieve.rows().find((r) => r.id === id).text]); });
    check(ach[0][1], `achievement Rent Day unlocked (${ach.map((a) => a.join(' ')).join(', ')})`);
    // saved, reloaded
    const before = await ev(() => { const g = window.__NH; g.save('auto', true); return { ok: g.saveOk, inc: JSON.stringify(g.progress.income) }; });
    check(before.ok, 'saved');
    await page.reload();
    await restart();
    const after = await ev(() => { const g = window.__NH, I = g.income, P = g.property; const h = P.sites.find((s) => s.type === 'home' && P.own[s.id]); return { st: I.st, up: h ? I.rec(h).up.furnish : -1, rate: h ? Math.round(I.rate(h)) : 0 }; });
    const b = JSON.parse(before.inc);
    check(after.up === 1 && after.st.tot.rent === b.tot.rent && after.st.tot.pass === b.tot.pass && after.st.log.length === b.log.length, `after a reload: the upgrade, $${after.st.tot.rent} rent collected, ${after.st.tot.pass} inspections passed, ${after.st.log.length} log lines`);
    // an old save: without income and sidejobs
    const old = await ev(() => {
        // (the game saves itself when the page closes: not this time, or it would write the records back)
        const g = window.__NH; g.settings.autosave = 0; g.state = 'title';
        const k = 'sbs.save.v1', raw = localStorage.getItem(k);
        if (!raw) return { err: 'no autosave' };
        const s = JSON.parse(raw);
        if (s.progress) { delete s.progress.income; delete s.progress.sidejobs; }
        localStorage.setItem(k, JSON.stringify(s));
        return { ok: true };
    });
    check(old.ok, `an old save written (${old.err || 'without income and sidejobs'})`);
    await page.reload();
    await restart();
    const r4 = await ev(async () => {
        const g = window.__NH, I = g.income, P = g.property, H = g.sidejobs, W = window.HT;
        await W.frames(70);
        const h = P.sites.find((s) => s.type === 'home' && P.own[s.id]);
        const r0 = h ? I.rent(h) : -1;
        P.clock += 24; await W.frames(3);
        return { owned: !!h, r0: Math.round(r0), r1: h ? Math.round(I.rent(h)) : -1, rate: h ? Math.round(I.rate(h)) : 0, st: !!g.progress.income, sj: !!g.progress.sidejobs, rung: H.st.race.rung, tot: I.st.tot.rent };
    });
    console.log(JSON.stringify(r4));
    check(r4.owned && r4.st && r4.sj && r4.rung === 0 && r4.tot === 0 && r4.r1 >= r4.rate - 2, `the old save loads: the home is still owned, rent builds up again ($${r4.r1}), the new records start empty`);
} catch (e) { console.log(`FAIL ${e.stack || e}`); fails.push(String(e.message)); }
await browser.close();
const pe = problems.filter((p) => p.startsWith('page error'));
if (pe.length) { console.log(`page errors:\n${pe.slice(0, 5).join('\n')}`); fails.push('page errors'); }
console.log(fails.length ? `[income] FAILED (${fails.length})` : '[income] passed');
process.exit(fails.length ? 1 : 0);
