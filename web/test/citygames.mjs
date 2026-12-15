// Round 22: a city's collectables ("sights") and its own activities (game/citygames/).
//   node web/build.mjs --lite && NH_CITY=<id> node web/test/citygames.mjs [sights] [activities] [<activity id> ...]
// sights      about forty cards, found by rule; every one stands on dry land inside the map, outside every
//             building of the map's data (a roof card on its roof, a bridge card on its deck), with a street
//             within reach; collecting one pays and is counted on the map screen and in the album with a
//             picture and a line; the full set pays its reward; all of it comes back after a save and a reload
// activities  every activity of the city has its marker at a place found by rule; each is started, played to
//             its end by script (its own auto()), pays and keeps its record; one is failed on purpose and
//             leaves no record; the records come back after a save and a reload
// The game is stepped by its own frame() (nothing drawn, a thirtieth of a second a frame).
import { openCity, play, CITY } from './lib/city.mjs';
import { usd } from '../src/game/prices.js';          // (round 31: the album's pay in 2026 dollars)

const want = process.argv.slice(2);
const log = (...a) => console.log(`[citygames ${CITY}]`, ...a);
const deadline = setTimeout(() => { console.error('[citygames] timed out'); process.exit(3); }, 35 * 60 * 1000);
const { browser, page, errors } = await openCity(CITY, { width: 480, height: 270 });
await play(page);
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(() => { const g = window.__NH; Object.assign(g.settings, { softBody: false, disasters: 'off', traffic: 0.2, people: 0.3 }); g.applySettings(); g.noDraw = true; g.clock.getDelta = () => 1 / 30; });
const results = [];
const run = async (name, what, fn) => {
    if (want.length && !want.includes(name) && !(name === 'activities' && want.some((w) => /_/.test(w)))) return;
    const t0 = Date.now(); let why = null;
    try { why = await fn(); } catch (e) { why = `threw: ${String(e.message).split('\n')[0]}`; }
    results.push({ name, why });
    log(`${why ? 'FAIL' : 'ok  '} ${name}: ${what}${why ? `\n        ${why}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
};

await run('sights', 'the set: found by rule, all reachable, collected, counted, in the album, the full set paid, saved', async () => {
    const r = await ev(() => {
        const g = window.__NH, S = g.cityGames && g.cityGames.sights, w = g.world, plan = w.plan;
        if (!S) return { none: true };
        const bad = [], kinds = {};
        const M = plan.miami, B = M.data.bld;
        for (const c of S.cards) {
            kinds[c.kind] = (kinds[c.kind] || 0) + 1;
            // (round 23: a card reached on foot, on a pedestrian street or a pier that a city laid, c.foot, may be further from a street)
            const nr = plan.nearestRoad(c.x, c.z, c.foot ? 700 : 120);
            const h = plan.heightAt(c.x, c.z);
            const inB = S.buildingAt(c.x, c.z, 0);
            if (!Number.isFinite(c.x) || !Number.isFinite(c.z) || !Number.isFinite(c.y)) { bad.push(`${c.id}: no place`); continue; }
            if (c.kind === 'roof') { if (inB < 0) bad.push(`${c.id}: not over a building`); else if (Math.abs((plan.heightAt(c.x, c.z) + c.roof + 1.3) - c.y) > 26) bad.push(`${c.id}: not at its roof's height`); }
            // (round 23: a river bridge is a carried road, which the street lookup leaves out since round 22: any road, for a bridge card)
            else if (c.kind === 'bridge') { const nb = plan.nearestRoad(c.x, c.z, 120, () => false); if (!nb || !nb.edge.bridge || nb.dist > 12) bad.push(`${c.id}: not on a bridge deck`); if (c.y < 3) bad.push(`${c.id}: at the water`); }
            else {
                if (inB >= 0) bad.push(`${c.id}: inside a building`);
                if (h < 0.3 && !(c.foot && w.groundAt(c.x, c.z) > 0.7)) bad.push(`${c.id}: in the water (${h.toFixed(1)})`);      // (a foot card may stand on a pier's deck)
                if (!nr || nr.dist > (c.foot ? 700 : 40)) bad.push(`${c.id}: no street within ${c.foot ? 700 : 40} m`);
                if (c.foot ? !(w.groundAt(c.x, c.z) > w.waterLevelAt(c.x, c.z) + 0.4) : !w.onLand(c.x, c.z)) bad.push(`${c.id}: not on land`);
                if (Math.abs(c.y - 1.3 - w.groundAt(c.x, c.z)) > 1.5) bad.push(`${c.id}: not at the ground`);
            }
            if (!nr && c.kind !== 'bridge') bad.push(`${c.id}: outside the map`);
            if (!c.text || !c.name) bad.push(`${c.id}: no name or no line`);
        }
        // each ground card once more with the place built round the player: not inside anything solid
        // (a landmark's own model, a wall, a tree), and it can be stood on
        if (g.mode === 'drive') g.exitVehicle();
        let moved = 0;
        for (const c of S.cards) {
            if (c.kind === 'roof' || c.kind === 'bridge') continue;
            g.player.place(c.x + 9, w.groundAt(c.x + 9, c.z, 300), c.z, 0);
            for (let i = 0; i < 45; i++) g.frame();
            S.t = 0; S.update(0.03); S.t = 0; c.seen = 1; S.settle(c);
            if (c.moved) moved++;
            if (S.blocked(c.x, c.z, c.y)) bad.push(`${c.id}: inside something solid`);
            if (S.buildingAt(c.x, c.z, 0) >= 0) bad.push(`${c.id}: moved into a building`);
            if (plan.heightAt(c.x, c.z) < 0.3 && !(c.foot && w.groundAt(c.x, c.z) > 0.7)) bad.push(`${c.id}: moved into the water`);
            if (Math.abs(c.y - 1.3 - w.groundAt(c.x, c.z)) > 1.5) bad.push(`${c.id}: not at the ground after the place was built`);
        }
        const ids = new Set(S.cards.map((c) => c.id));
        // collect: walk onto the first, by the game's own frames
        const c0 = S.cards.find((c) => c.kind !== 'roof' && c.kind !== 'bridge' && !c.got), n0 = S.count();
        g.player.place(c0.x + 30, w.groundAt(c0.x + 30, c0.z, 300), c0.z, 0); for (let i = 0; i < 3; i++) g.frame();
        const money0 = g.money;
        if (g.mode === 'drive') g.exitVehicle();
        g.player.place(c0.x, w.groundAt(c0.x, c0.z, 300), c0.z, 0);
        for (let i = 0; i < 20; i++) g.frame();
        const one = { got: S.has(c0.id), paid: g.money - money0, n: S.count() - n0 };
        // a roof card: stand on the roof (as the stairs or a helicopter would leave you)
        const rf = S.cards.find((c) => c.kind === 'roof');
        let roof = null;
        if (rf) { g.player.place(rf.x, rf.y - 1.3, rf.z, 0); g.player.vel.set(0, 0, 0); S.t = 0; S.update(0.03); roof = { got: S.has(rf.id) }; }
        g.pause(); g.drawPauseMap();
        const chip = (document.getElementById('sightschip') || {}).textContent || '';
        g.state = 'playing'; g.modal = null; g.ui.hideAll(); document.getElementById('app').classList.remove('paused');
        const el = document.createElement('div'); S.screen(el);
        const rows = [...el.querySelectorAll('[data-sight]')];
        const album = { rows: rows.length, got: rows.filter((x) => x.dataset.got === '1').length, pics: rows.filter((x) => { const i = x.querySelector('img'); return i && /^data:image\//.test(i.src); }).length, line: rows[0] ? rows[0].textContent.slice(0, 160) : '' };
        const blips = []; S.blips(blips);
        // the rest of the set
        const before = g.money;
        for (const c of S.cards) if (!c.got) S.collect(c);
        const full = { n: S.count(), total: S.total(), flag: !!g.progress.sightsFull, paid: g.money - before };
        g.save('slot3', true); g.startGame(false);
        const wiped = S.count();
        g.startGame(true, 'slot3');
        return { total: S.cards.length, unique: ids.size, kinds, bad, moved, one, roof, chip, album, blips: blips.length, full, wiped, back: S.count(), backFlag: !!g.progress.sightsFull, app: g.phone.apps.some((a) => a.id === 'cityguide'), legend: S.legend() };
    });
    if (r.none) return 'no sights in this city';
    log(`  ${r.total} cards: ${JSON.stringify(r.kinds)}; ${r.moved} moved out of something solid once their place was built; first collected ${JSON.stringify(r.one)}; roof ${JSON.stringify(r.roof)}; chip "${r.chip}"; album ${JSON.stringify(r.album)}; full set ${JSON.stringify(r.full)}; after reload ${r.back}`);
    if (r.total < 36 || r.total > 44) return `${r.total} cards, not about forty`;
    if (r.unique !== r.total) return 'two cards share an id';
    if (r.bad.length) return `not reachable: ${r.bad.slice(0, 8).join('; ')}${r.bad.length > 8 ? ` (+${r.bad.length - 8})` : ''}`;
    if (!r.kinds.landmark || Object.keys(r.kinds).length < 3) return `too few kinds of place: ${JSON.stringify(r.kinds)}`;
    if (!r.one.got || r.one.paid !== usd('reward', 150) || r.one.n !== 1) return `collecting a card: ${JSON.stringify(r.one)}`;
    if (r.roof && !r.roof.got) return 'the roof card could not be collected from its roof';
    if (!/Sights\s*\d+\/\d+/.test(r.chip)) return `not counted on the map screen: "${r.chip}"`;
    if (r.album.rows !== r.total || r.album.pics !== r.total || !r.album.got) return `the album: ${JSON.stringify(r.album)}`;
    if (!r.app) return 'no City Guide on the phone';
    if (r.full.n !== r.total || !r.full.flag || r.full.paid < usd('reward', 10000)) return `the full set: ${JSON.stringify(r.full)}`;
    if (r.wiped !== 0 || r.back !== r.total || !r.backFlag) return `save and reload: new game ${r.wiped}, loaded ${r.back}`;
    return null;
});

await run('activities', 'each activity: a marker by rule, started, played to its end by script, paid, recorded; one failed; saved', async () => {
    const list = await ev(() => { const CG = window.__NH.cityGames; return CG ? CG.list() : null; });
    if (!list || !list.length) return 'this city has no activities';
    const only = want.filter((w) => /_/.test(w));
    const bad = [];
    for (const a of list) {
        if (only.length && !only.includes(a.id)) continue;
        if (!a.placed) { bad.push(`${a.id}: no marker`); continue; }
        const st = await ev((id) => {
            const g = window.__NH, CG = g.cityGames, def = CG.byId.get(id), w = g.world, plan = w.plan;
            if (g.missions.current) g.missions.abort();
            if (CG.run) CG.quit();
            if (g.panel && g.panel.isOpen) g.panel.close();
            if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
            if (g.crimes) g.crimes.clearWanted('', { quiet: true });
            g.weapons.down = false; g.weapons.health = 100;
            if (g.money < 5000) g.money = 5000;
            const p = def.p, nr = plan.nearestRoad(p.x, p.z, 150);
            const place = { land: w.onLand(p.x, p.z), h: +plan.heightAt(p.x, p.z).toFixed(1), road: nr ? Math.round(nr.dist) : -1, inB: CG.sights ? CG.sights.buildingAt(p.x, p.z, 0) : -1, district: w.districtName(p.x, p.z) };
            // at the marker, in the way the activity asks for
            if (def.kind === 'drive') { if (g.mode !== 'drive') { const car = g.ownCar && g.vehicles.includes(g.ownCar) ? g.ownCar : g.vehicles.find((v) => v.type === 'car'); g.enterVehicle(car, true); } CG.tp(p); }
            else { if (g.mode === 'drive') g.exitVehicle(); CG.tp(p); }
            for (let i = 0; i < 10; i++) g.frame();
            const inMarker = !!(CG.A.inMarker && CG.A.inMarker.cg === def);
            const lock = def.locked ? def.locked(CG) : null;
            const money = g.money, n0 = CG.rec(id).n;
            const ok = CG.start(id, { force: !!lock });
            return { place, inMarker, lock, ok, money, n0, why: ok ? null : CG.why(def), marker: !!def.marker, onMap: (() => { const o = []; CG.A.blips(o); return true; })() };
        }, a.id);
        if (!st.place.land || st.place.h < 0.3 || st.place.road < 0 || st.place.road > 150) { bad.push(`${a.id}: its marker is not at a reachable place ${JSON.stringify(st.place)}`); }
        if (!st.ok) { bad.push(`${a.id}: did not start (${st.why})`); log(`  ${a.id}: FAIL did not start: ${st.why}`); continue; }
        const r = await ev(({ id, money, n0 }) => {
            const g = window.__NH, CG = g.cityGames;
            let rounds = 0, notes = new Set();
            for (; rounds < 600 && CG.run; rounds++) { CG.auto(); for (let k = 0; k < 10 && CG.run; k++) g.frame(); if (CG.run && CG.run.note) notes.add(CG.run.note.replace(/[0-9]+/g, '#').slice(0, 60)); }
            if (g.panel && g.panel.isOpen) g.panel.close();
            const last = CG.last, rec = CG.rec(id);
            return { rounds, done: !CG.run, last, rec, paid: Math.round(g.money - money), n: rec.n - n0, cur: !!CG.A.current, state: g.state, note: CG.run ? CG.run.note : '', notes: [...notes].slice(0, 6) };
        }, { id: a.id, money: st.money, n0: st.n0 });
        const ok = r.done && r.last && r.last.id === a.id && r.last.pass && r.n === 1 && !r.cur && r.state === 'playing';
        if (!ok) bad.push(`${a.id}: ${JSON.stringify({ done: r.done, last: r.last, n: r.n, note: r.note, cur: r.cur, state: r.state })}`);
        log(`  ${a.id} "${a.name}" (${a.kind}, in ${st.place.district}${st.lock ? `, locked: ${st.lock}` : ''}): ${ok ? 'passed' : 'FAIL'}; ${r.last ? `${r.last.text || ''} ${r.last.medal || ''} pay ${r.last.pay}` : 'no result'}; money ${r.paid >= 0 ? '+' : ''}${r.paid}; record ${JSON.stringify(r.rec)}; ${r.rounds} rounds`);
    }
    // one failed on purpose leaves no record; the records come back after a save and a reload
    const first = (only.length ? list.find((a) => only.includes(a.id)) : list[0]);
    const f = await ev((id) => {
        const g = window.__NH, CG = g.cityGames, def = CG.byId.get(id);
        if (def.kind === 'drive' && g.mode !== 'drive') { const car = g.ownCar && g.vehicles.includes(g.ownCar) ? g.ownCar : g.vehicles.find((v) => v.type === 'car'); g.enterVehicle(car, true); }
        if (def.kind !== 'drive' && g.mode === 'drive') g.exitVehicle();
        CG.tp(def.p); for (let i = 0; i < 5; i++) g.frame();
        const n0 = CG.rec(id).n, m0 = g.money;
        const ok = CG.start(id, { force: true });
        for (let i = 0; i < 20; i++) g.frame();
        CG.fail('The test failed it on purpose');
        for (let i = 0; i < 5; i++) g.frame();
        if (g.panel && g.panel.isOpen) g.panel.close();
        const after = { ok, n: CG.rec(id).n - n0, run: !!CG.run, cur: !!CG.A.current, last: CG.last, lost: Math.round(m0 - g.money) };
        const recs = JSON.stringify(CG.prog);
        g.save('slot3', true); g.startGame(false);
        const wiped = Object.keys(CG.prog).length;
        g.startGame(true, 'slot3');
        const el = document.createElement('div'); CG.screen(el);
        return { ...after, wiped, same: JSON.stringify(CG.prog) === recs, rows: el.querySelectorAll('[data-activity]').length };
    }, first.id);
    log(`  failed on purpose (${first.id}): ${JSON.stringify(f)}`);
    if (!f.ok || f.n !== 0 || f.run || f.cur || !f.last || f.last.pass) bad.push(`a failure left a record or a running activity: ${JSON.stringify(f)}`);
    if (f.wiped !== 0 || !f.same) bad.push('the records did not come back after a save and a reload');
    if (f.rows !== list.length) bad.push('the City Guide does not list every activity');
    return bad.length ? bad.join('; ') : null;
});

await browser.close();
clearTimeout(deadline);
const failed = results.filter((r) => r.why);
if (errors.length) { console.error(`[citygames ${CITY}] ${errors.length} error(s):`); for (const e of errors.slice(0, 12)) console.error('   ', e); }
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} page or console errors` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
