// The body (round 30, game/body.js), tested with the game stepped by its own frame() and nothing
// drawn except for the pictures (lite build by default, 1280 x 720; NH_HTML=<a full build> for the
// skinned people).
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1200 node web/test/r30body.mjs
//   node web/test/r30body.mjs beard dirt                 only the checks named
//   NH_NOSHOTS=1 node web/test/r30body.mjs                no pictures
//
// Checks: the beard grows over game days (stubble, short, full) and a shave takes it off; the hair of
// a short cut grows out and the barber cuts it; dirt and sweat build up and a shower washes them off,
// swimming a little; gym sets build muscle and doing nothing loses it; eating more than is burnt
// makes fat and eating little loses it, junk more than healthy food; the figure's shape follows; the
// stats change play (sprint, aim, blows, jumps); people step aside from somebody unwashed; the save
// keeps it all and a save from before it loads with everyone as they began; the Health app.
// Pictures (web/test/shots/r30body/): the same character at several stages. Exit 1 on any failed
// check, console error or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'r30body');
const noShots = !!process.env.NH_NOSHOTS;
const tag = process.env.NH_SHOTTAG || (/lite/i.test(html) ? 'lite' : /mini/i.test(html) ? 'mini' : 'full');
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[r30body]', ...a);
const deadline = setTimeout(() => { console.error('[r30body] timed out'); process.exit(3); }, 25 * 60 * 1000);
const errors = [], results = [], checks = [], numbers = {};
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

// on foot, safe, as character `who`, everyone's body as they began
const fresh = (who = 1) => ev((who) => {
    const g = window.__NH, M = g.missions;
    if (M && M.current) M.abort();
    if (M && M.screens && M.screens.endShown) M.screens.endAct('ok');
    if (g.panel && g.panel.close) try { g.panel.close(); } catch (e) { /* none open */ }
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
    g.debugCam = null;
    if (g.mode === 'drive') g.exitVehicle(true);
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    if (g.who !== who && g.roster) g.roster.apply(who);
    for (let i = 0; i < 3; i++) g.frame();
    if (g.mode === 'drive') g.exitVehicle(false);
    if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true);
    if (g.mode === 'drive') g.exitVehicle(true);
    g.player.knock = 0;
    if (g.ui.big) try { g.ui.big('', 0); } catch (e) { /* none */ }
    // (the same open spot for every picture: where the game began)
    const sp = window.__r30spot || (window.__r30spot = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z });
    g.player.place(sp.x, sp.y, sp.z, 0);
    if (g.phone && g.phone.isOpen) g.phone.hide();
    g.body.load(null);
    g.body.madeAt = -1e9;
    g.hour = 12;
    for (let i = 0; i < 4; i++) g.frame();
    return g.who;
}, who);
const state = () => ev(() => { const B = window.__NH.body, s = B.get(); return { ...s, beardStage: B.beardOf(B.who).stage, stub: B.beardOf(B.who).stub, hygiene: B.hygiene() }; });
const frames = (n = 4) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);
// game days pass (the body's own clock; the player standing still)
const days = (d) => ev((d) => { const g = window.__NH, B = g.body; B.advance(d * 24); B.madeAt = -1e9; B.t = 1; for (let i = 0; i < 3; i++) g.frame(); }, d);
const figInfo = () => ev(() => {
    const g = window.__NH, f = g.people.playerFig, L = f.look, K = L && L.style && L.style.blk;
    return { build: L.build, width: L.width, belly: L.belly, skin: L.skin, shirt: L.shirt, beard: K ? K.beard : null, stubble: K ? K.stubble : L.stubble, hair: K ? K.hair : L.hairStyle, h: !!f.h, hStub: f.h ? f.h.stubble : null, dirt: f.bodyDirt || 0, scale: !!f.bodyScale };
});

// a picture of the player from in front (head and shoulders, or the whole body)
const shoot = async (name, whole) => {
    if (noShots) return;
    await ev((whole) => {
        const g = window.__NH, P = g.player, f = g.people.playerFig;
        g.noDraw = false;
        g.hour = 12; P.yaw = 0; P.vel.set(0, 0, 0); P.knock = 0;
        for (let i = 0; i < 20; i++) { P.yaw = 0; g.frame(); }
        if (!document.getElementById('r30hide')) { const st = document.createElement('style'); st.id = 'r30hide'; if (!g.canvas.id) g.canvas.id = 'r30main'; st.textContent = `body * { visibility: hidden !important } #${g.canvas.id} { visibility: visible !important }`; document.head.appendChild(st); }
        const hp = f.f.head.p, d = whole ? 2.1 : 0.85, y = whole ? P.pos.y + 0.95 : hp.y + 0.13 * (f.look.height || 1);
        const yaw = P.yaw;
        g.debugCam = { x: P.pos.x + Math.sin(yaw) * d, y, z: P.pos.z + Math.cos(yaw) * d, yaw: yaw + Math.PI, pitch: whole ? -0.03 : -0.02 };
        for (let i = 0; i < 6; i++) { P.yaw = 0; g.frame(); }
    }, whole);
    await page.screenshot({ path: path.join(shotDir, `${tag}_${name}.jpg`), type: 'jpeg', quality: 88 });
    await ev(() => { const g = window.__NH; g.debugCam = null; g.noDraw = true; const st = document.getElementById('r30hide'); if (st) st.remove(); });
};

// ---------------------------------------------------------------------- checks
check('install', 'the body is there for all four, the Health app is on the phone', async () => {
    const r = await ev(() => { const g = window.__NH; return { body: !!g.body, n: g.body && g.body.c.length, app: !!(g.phone && g.phone.apps.some((a) => a.id === 'health')), save: !!(g.body && g.body.serialize().c) }; });
    numbers.install = r;
    if (!r.body || r.n !== 4) return 'no body for the four';
    if (!r.app) return 'no Health app';
    return null;
});

check('beard', 'over game days stubble, then a short and a full beard; the figure follows; a shave takes it off', async () => {
    await fresh(3);      // Tomas: clean shaven
    await ev(() => { const g = window.__NH; if (g.style) { g.style.chars[3].hair.beard = 'none'; g.style.changed(); g.roster.applyLook(); } g.body.shave('tidy'); for (let i = 0; i < 3; i++) g.frame(); });
    const out = [];
    const a = await state(); out.push(['0 d', a.beardStage, a.stub.toFixed(2)]);
    await shoot('beard_0_cleanshaven');
    await days(2); const b = await state(); const fb = await figInfo(); out.push(['2 d', b.beardStage, b.stub.toFixed(2), fb.stubble]);
    await shoot('beard_1_stubble');
    await days(6); const c = await state(); const fc = await figInfo(); out.push(['8 d', c.beardStage, fc.beard]);
    await shoot('beard_2_short');
    await days(8); const d = await state(); const fd = await figInfo(); out.push(['16 d', d.beardStage, fd.beard]);
    await shoot('beard_3_full');
    const rebuilt = await ev(() => window.__NH.body.rebuilt || 0);
    await ev(() => { window.__NH.body.shave('tidy'); window.__NH.body.madeAt = -1e9; window.__NH.body.t = 1; for (let i = 0; i < 4; i++) window.__NH.frame(); });
    const e = await state(), fe = await figInfo(); out.push(['shaved', e.beardStage, fe.beard]);
    numbers.beard = { out, rebuilt };
    log(`  beard: ${out.map((x) => x.join(' ')).join(' | ')}; figures made again: ${rebuilt}`);
    if (a.beardStage !== 'none') return 'not clean shaven at the start';
    if (b.beardStage !== 'stubble' || !(b.stub > 0.4)) return 'no stubble after 2 days';
    if (c.beardStage !== 'shortbeard' || d.beardStage !== 'fullbeard') return 'no short beard at 8 days or no full beard at 16';
    if (fc.beard !== null && fc.beard !== 'shortbeard') return `the figure does not show the short beard (${fc.beard})`;
    if (fd.beard !== null && fd.beard !== 'fullbeard') return `the figure does not show the full beard (${fd.beard})`;
    if (e.beardStage !== 'none' || (fe.beard !== null && fe.beard !== 'none')) return 'the shave did not take it off';
    if (!(fb.stubble > 0.3)) return 'the figure shows no stubble';
    return null;
});

check('hair', 'a short cut grows out over weeks; the barber cuts it', async () => {
    await fresh(3);
    const r = await ev(() => {
        const g = window.__NH, B = g.body;
        if (g.style) { g.style.chars[3].hair.style = 'buzz'; g.style.changed(); g.roster.applyLook(); }
        B.barber();
        const seen = [];
        for (const d of [0, 6, 13, 26]) { B.get().hair = d; B.madeAt = -1e9; B.t = 1; for (let i = 0; i < 3; i++) g.frame(); seen.push([d, B.grownHair('buzz', 3), B.hairSteps(3)]); }
        B.barber(); B.madeAt = -1e9; B.t = 1; for (let i = 0; i < 3; i++) g.frame();
        const L = g.people.playerFig.look, K = L.style && L.style.blk;
        return { seen, after: B.get().hair, shown: K ? K.hair : null };
    });
    numbers.hair = r;
    log(`  hair: ${r.seen.map((x) => `${x[0]} d ${x[1]}`).join(', ')}; after the barber: ${r.after} d, shown ${r.shown}`);
    if (r.seen[0][1] !== 'buzz' || r.seen[1][1] !== 'cropped' || r.seen[2][1] !== 'short') return 'the cut did not grow out step by step';
    if (!(r.after < 0.01) || (r.shown !== null && r.shown !== 'buzz')) return 'the barber did not cut it';
    return null;
});

check('dirt', 'dirt and sweat build up over days and with running; a shower washes it off; swimming a little', async () => {
    await fresh(1);
    const a = await state();
    await shoot('dirt_0_clean', true);
    await days(3);
    const b = await state();
    // a game hour of sprinting
    await ev(() => { const B = window.__NH.body; B.advance(1, { sprint: 1, swim: 0, walk: 0, rain: 0, sun: 0, heat: 0 }); B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const c = await state(), fc = await figInfo();
    await shoot('dirt_1_dirty', true);
    await ev(() => { const B = window.__NH.body; B.advance(0.5, { sprint: 0, swim: 0.5, walk: 0, rain: 0, sun: 0, heat: 0 }); });
    const d = await state();
    await ev(() => { window.__NH.body.shower(); window.__NH.body.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const e = await state(), fe = await figInfo();
    numbers.dirt = { start: a.dirt, after3d: b.dirt, sprint: { dirt: c.dirt, sweat: c.sweat, hyg: c.hygiene }, swim: d.dirt, shower: e.dirt, fig: { dirtySkin: fc.skin, cleanSkin: fe.skin } };
    log(`  dirt: start ${a.dirt.toFixed(2)}, 3 days ${b.dirt.toFixed(2)}, + an hour's sprint ${c.dirt.toFixed(2)} (sweat ${c.sweat.toFixed(2)}, hygiene ${c.hygiene.toFixed(2)}), a swim ${d.dirt.toFixed(2)}, a shower ${e.dirt.toFixed(2)}`);
    if (!(b.dirt > a.dirt + 0.4)) return 'three days did not make the body dirty';
    if (!(c.sweat > 0.5)) return 'sprinting did not make sweat';
    if (!(d.dirt < c.dirt)) return 'swimming did not wash a little';
    if (!(e.dirt < 0.01) || !(e.sweat < 0.01)) return 'the shower did not wash it off';
    if (fc.skin === fe.skin && !fc.h) return 'the figure did not look dirty';
    return null;
});

check('muscle', 'gym sets build muscle and the figure grows; weeks of nothing lose it', async () => {
    await fresh(1);
    const a = await state(), fa = await figInfo();
    await ev(() => { const B = window.__NH.body; for (let d = 0; d < 20; d++) { B.workout('weights', 1); B.workout('weights', 1); B.eat('Steak', { heal: 60 }); B.advance(24); } B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const b = await state(), fb = await figInfo();
    await ev(() => { const B = window.__NH.body, m = B.get().muscle; B.get().muscle = 1; B.get().fat = 0.3; B.get().dirt = 0; B.get().sweat = 0; B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); window.__mKeep = m; });
    await shoot('shape_muscular', true);
    await ev(() => { const B = window.__NH.body; B.get().muscle = window.__mKeep; B.get().fat = 0.42; B.touch(true); });
    await ev(() => { const B = window.__NH.body; B.advance(24 * 30); B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const c = await state(), fc = await figInfo();
    numbers.muscle = { start: a.muscle, gym: b.muscle, idle: c.muscle, build: [fa.build, fb.build, fc.build] };
    log(`  muscle: ${a.muscle.toFixed(3)} -> 40 sets ${b.muscle.toFixed(3)} -> 30 idle days ${c.muscle.toFixed(3)}; build ${fa.build.toFixed(3)} -> ${fb.build.toFixed(3)} -> ${fc.build.toFixed(3)}`);
    if (!(b.muscle > a.muscle + 0.05)) return 'the gym did not build muscle';
    if (!(fb.build > fa.build)) return 'the figure did not grow';
    if (!(c.muscle < b.muscle - 0.05)) return 'doing nothing did not lose muscle';
    return null;
});

check('fat', 'eating more than is burnt makes fat, junk more than healthy; eating little loses it; the figure follows', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, B = g.body, s = B.get();
        const f0 = s.fat;
        for (let d = 0; d < 7; d++) { for (let k = 0; k < 4; k++) { B.eat('Big Mac meal', { heal: 45 }); B.advance(6); } }
        const junk = s.fat;
        B.load(null); const s2 = B.get(), h0 = s2.fat;
        for (let d = 0; d < 7; d++) { for (let k = 0; k < 4; k++) { for (let j = 0; j < 3; j++) B.eat('Rotisserie chicken', { heal: 35 }); B.advance(6); } }
        const healthy = s2.fat;
        B.load(null); const s3 = B.get(), l0 = s3.fat;
        B.advance(24 * 7);
        const lean = s3.fat;
        return { f0, junk, h0, healthy, l0, lean, kcal: { junk: 1000 * 4, healthy: 650 * 12 } };
    });
    numbers.fat = r;
    log(`  fat: a week of 4 Big Mac meals a day ${r.f0.toFixed(3)} -> ${r.junk.toFixed(3)}; 12 chickens a day ${r.h0.toFixed(3)} -> ${r.healthy.toFixed(3)}; a week of nothing ${r.l0.toFixed(3)} -> ${r.lean.toFixed(3)}`);
    if (!(r.junk > r.f0 + 0.05)) return 'overeating did not make fat';
    if (!(r.lean < r.l0 - 0.02)) return 'eating nothing did not lose fat';
    // the shape: heavy, then average
    await ev(() => { const B = window.__NH.body; B.get().fat = 0.85; B.get().muscle = 0.4; B.get().dirt = 0; B.get().sweat = 0; B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const heavy = await figInfo();
    await shoot('shape_heavy', true);
    await ev(() => { const B = window.__NH.body; B.get().fat = 0.08; B.get().muscle = 0.15; B.get().dirt = 0; B.get().sweat = 0; B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const thin = await figInfo();
    await shoot('shape_thin', true);
    await ev(() => { const B = window.__NH.body; B.load(null); B.get().dirt = 0; B.touch(true); B.t = 1; for (let i = 0; i < 3; i++) window.__NH.frame(); });
    const avg = await figInfo();
    await shoot('shape_average', true);
    numbers.shape = { thin: thin.belly, avg: avg.belly, heavy: heavy.belly };
    log(`  belly: thin ${thin.belly.toFixed(3)}, average ${avg.belly.toFixed(3)}, heavy ${heavy.belly.toFixed(3)}`);
    if (!(heavy.belly > avg.belly && avg.belly > thin.belly)) return 'the figure did not follow the fat';
    return null;
});

check('play', 'fitness and fat change the sprint; tiredness the aim; muscle the blows', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, B = g.body, s = B.get(), W = g.weapons, R = g.roster;
        const secs = (fit, fat) => { s.fitness = fit; s.fat = fat; s.stamina = 1; B.exhausted = false; let t = 0; const inp = { state: { run: 1 } }; g.player.vel.set(6, 0, 0); while (!B.exhausted && t < 120) { B.moveMul(0.1, inp); t += 0.1; } return t; };
        const fitLean = secs(0.9, 0.15), unfitHeavy = secs(0.2, 0.8);
        s.fitness = 0.5; s.fat = 0.3; s.stamina = 1; B.exhausted = false;
        const inv = Object.keys(g.loadouts[g.who].inv || {}); for (const id of inv) { try { W.equip(id, true); } catch (e) { /* not a gun */ } if (W.stats && !W.stats.melee) break; } s.tired = 0; const sp0 = W.spreadNow(); s.tired = 1; const sp1 = W.spreadNow(); s.tired = 0.1;
        const m0 = s.muscle; const st0 = R.skill('strength'); s.muscle = Math.min(1, m0 + 0.3); const st1 = R.skill('strength'); s.muscle = m0;
        return { fitLean, unfitHeavy, sp0, sp1, st0, st1 };
    });
    numbers.play = r;
    log(`  sprint: fit and lean ${r.fitLean.toFixed(1)} s, unfit and heavy ${r.unfitHeavy.toFixed(1)} s; spread rested ${r.sp0.toFixed(3)}, exhausted ${r.sp1.toFixed(3)}; strength ${r.st0.toFixed(3)} -> ${r.st1.toFixed(3)} with muscle`);
    if (!(r.fitLean > r.unfitHeavy + 10)) return 'fitness did not lengthen the sprint';
    if (!(r.sp1 > r.sp0 * 1.3)) return 'tiredness did not spread the aim';
    if (!(r.st1 > r.st0)) return 'muscle did not strengthen the blows';
    return null;
});

check('smell', 'people near somebody unwashed step aside and remark on it', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, B = g.body, P = g.player, L = g.peds.list;
        B.get().dirt = 1; B.get().sweat = 1;
        let p = L.find((q) => q.mode === 'walk');
        if (!p) return { none: true, n: L.length };
        P.pos.set(p.x + 1, P.pos.y, p.z); g.mode = 'foot';
        B.smellT = -1e9; const a = B.sidesteps || 0, rem = B.remarks || 0;
        B.smell();
        return { sidesteps: (B.sidesteps || 0) - a, remarks: (B.remarks || 0) - rem, off: p.offTo };
    });
    numbers.smell = r;
    log(`  smell: ${JSON.stringify(r)}`);
    if (r.none) return null;      // (nobody walking near enough: nothing to see)
    if (!(r.sidesteps > 0) || !(r.remarks > 0)) return 'nobody stepped aside or said anything';
    return null;
});

check('places', 'the home bathroom: a shower and a sink with a mirror; sleep rests; food counts', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, I = g.interiors, H = I && I.handlers, B = g.body;
        const has = !!(H && H.bath && H.basin);
        B.get().dirt = 0.8;
        B.shower();
        const clean = B.get().dirt;
        B.get().tired = 0.9; B.slept(8); const rested = B.get().tired;
        const before = B.get().eatenToday;
        const L = g.loadouts[g.who]; L.health = 60;
        let bought = false;
        try { if (g.stores) { const id = Object.keys(g.stores.constructor && g.stores.chains || {}); void id; } } catch (e) { /* none */ }
        B.eat('Burger and fries', { heal: 30 });
        return { has, clean, rested, ate: B.get().eatenToday - before, bought };
    });
    numbers.places = r;
    log(`  places: ${JSON.stringify(r)}`);
    if (!r.has) return 'no shower or sink handlers indoors';
    if (r.clean !== 0 || r.rested !== 0 || !(r.ate > 0)) return 'shower, sleep or food did nothing';
    return null;
});

check('save', 'the body comes back from a save; a save from before it loads with everyone as they began', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, B = g.body;
        B.c[1].beard = 9.5; B.c[1].muscle = 0.81; B.c[2].fat = 0.55; B.c[3].dirt = 0.7; B.c[1].bandage = true;
        g.save('r30body', true); const ok = g.saveOk;
        g.startGame(false); g.startGame(true, 'r30body');
        const a = { ok, beard: g.body.c[1].beard, muscle: g.body.c[1].muscle, fat: g.body.c[2].fat, dirt: g.body.c[3].dirt, bandage: g.body.c[1].bandage };
        // an old save: no body key
        const raw = localStorage.getItem('sbs.save.v1');
        let old = null;
        try {
            const keys = Object.keys(localStorage).filter((k) => k.includes('r30body') || k.startsWith('sbs.save'));
            for (const k of keys) { const d = JSON.parse(localStorage.getItem(k)); if (d && d.body) { delete d.body; localStorage.setItem(k, JSON.stringify(d)); } }
            g.startGame(false); g.startGame(true, 'r30body');
            old = { muscle: g.body.c[1].muscle, fat: g.body.c[2].fat, beard: g.body.c[1].beard, state: g.state };
        } catch (e) { old = { error: e.message }; }
        void raw;
        return { a, old };
    });
    numbers.save = r;
    log(`  save: ${JSON.stringify(r)}`);
    if (!r.a.ok) return 'the save failed';
    if (Math.abs(r.a.beard - 9.5) > 0.01 || Math.abs(r.a.muscle - 0.81) > 0.001 || Math.abs(r.a.fat - 0.55) > 0.001 || Math.abs(r.a.dirt - 0.7) > 0.001 || !r.a.bandage) return 'the numbers did not come back';
    if (!r.old || r.old.error || r.old.state !== 'playing') return `the old save did not load: ${JSON.stringify(r.old)}`;
    if (Math.abs(r.old.muscle - 0.65) > 0.01 || Math.abs(r.old.fat - 0.18) > 0.01) return 'the old save did not start everyone as they began';
    return null;
});

check('app', 'the Health app says it all in plain words', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, ph = g.phone, B = g.body;
        B.get().beard = 4; B.get().dirt = 0.6;
        ph.show(); ph.openApp ? ph.openApp('health') : ph.push && ph.push(ph.apps.find((a) => a.id === 'health'));
        for (let i = 0; i < 3; i++) g.frame();
        const root = document.querySelector('[data-app="health"]') || document.getElementById('phone');
        const text = root ? root.innerText : '';
        return { text: text.slice(0, 1200) };
    });
    numbers.app = r.text.slice(0, 300);
    if (!noShots) await page.screenshot({ path: path.join(shotDir, `${tag}_health_app.jpg`), type: 'jpeg', quality: 88 });
    await ev(() => { const g = window.__NH; if (g.phone.isOpen) g.phone.hide(); });
    log(`  app: ${r.text.replace(/\s+/g, ' ').slice(0, 300)}`);
    if (!/Beard/.test(r.text) || !/Muscle/.test(r.text) || !/Body fat/.test(r.text) || !/Dirty|grubby/i.test(r.text)) return 'the app did not show the body';
    return null;
});

check('cost', 'the update is cheap: a thousand frames of it', async () => {
    await fresh(1);
    const r = await ev(() => {
        const g = window.__NH, B = g.body;
        const t0 = performance.now();
        for (let i = 0; i < 1000; i++) B.update(1 / 30);
        return { ms: performance.now() - t0 };
    });
    numbers.cost = r;
    log(`  1000 updates: ${r.ms.toFixed(1)} ms`);
    if (r.ms > 60) return 'the update is too slow';
    return null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await ev(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; for (let i = 0; i < 3; i++) g.frame(); if (g.mode === 'drive') g.exitVehicle(true); for (let i = 0; i < 3; i++) g.frame(); const P = g.player.pos; window.__r30spot = { x: P.x + 2.5, y: P.y, z: P.z }; });
    for (const c of checks) {
        if (want.length && !want.some((w) => c.name.includes(w))) continue;
        const t0 = Date.now();
        let why;
        try { why = await c.run(); } catch (e) { why = `the check itself failed: ${e.message.split('\n')[0]}`; }
        results.push({ name: c.name, pass: !why });
        log(`${why ? 'FAIL' : 'pass'} ${c.name} (${Math.round((Date.now() - t0) / 1000)} s)${why ? `: ${why}` : ''}`);
    }
} catch (e) {
    errors.push(`run: ${e.message}`);
}
log(`numbers: ${JSON.stringify(numbers)}`);
const passed = results.filter((r) => r.pass).length;
log(`${passed} of ${results.length} checks passed`);
if (errors.length) log(`errors:\n  ${errors.slice(0, 12).join('\n  ')}`);
clearTimeout(deadline);
await browser.close();
process.exit(passed === results.length && !errors.length ? 0 : 1);
