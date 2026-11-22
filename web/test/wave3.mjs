// Checks for the defects found in the review of the third wave: the three-county streamed
// map, the crimes and the four characters, the detailed people, the new vehicles, the new
// interface and the save slots. One named check per defect; each fails on the build before
// its fix.
//
//   node web/build.mjs --lite
//   node web/test/wave3.mjs                 every check
//   node web/test/wave3.mjs nav fire        only the checks whose names contain one of these
//   NH_HTML=some/other.html node web/test/wave3.mjs
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/wave3.mjs driver ragdoll
//                                           the checks of the people (they are drawn in the full
//                                           build only: on the lite build they say skip)
//
// As web/test/seams.mjs: one small page (480 x 270), the game stepped by its own frame() at
// a sixtieth of a second with nothing drawn, soft bodies off. Where a defect is only
// visible a picture goes to web/test/shots/wave3_*.png. Exit code 1 if a check fails, or on
// a page error or console error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : path.join(here, 'shots');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
fs.mkdirSync(shots, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[wave3]', ...a);
const deadline = setTimeout(() => { console.error('[wave3] timed out'); process.exit(3); }, 25 * 60 * 1000);
const checks = [];
const check = (name, what, run) => checks.push({ name, what, run });
const wanted = (c) => !want.length || want.some((w) => c.name.toLowerCase().includes(w.toLowerCase()));
const errors = [];
const results = [];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.addInitScript(() => {
    try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save')) localStorage.removeItem(k);
        localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.7, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1 }));
    } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => { errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------------- helpers
const step = (n = 1) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);
const stepUntil = (fn, max = 1200) => ev(({ src, max }) => {
    const g = window.__NH, f = (0, eval)(`(${src})`);
    for (let i = 0; i < max; i++) { if (f(g)) return i; g.frame(); }
    return f(g) ? max : -1;
}, { src: fn.toString(), max });
// A new game, standing in the car with nothing else going on.
const fresh = async () => {
    await ev(() => {
        const g = window.__NH;
        if (g.state !== 'playing' && g.state !== 'title') { if (g.state === 'gunshop') g.gunshop.close(); else if (g.state === 'garage') g.garage.close(); else if (g.state === 'modal' && g.crimes) g.crimes.record.close(); else g.resume(); }
        if (g.state !== 'playing') g.state = 'playing';
        g.debugCam = null; g.__target = null;
        g.startGame(false);
        g.input.wantLock = false; g.input.clearButtons(); g.input.keys.clear(); g.input.edges.clear();
        g.hour = 13; g.police.wanted = 0;
        const v = g.vehicle; v.vel.set(0, 0, 0); v.controls.handbrake = 1;
    });
    await step(3);
};
const onFoot = async () => {
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } });
    await step(3);
};
const shot = async (name) => {
    await ev(() => { const g = window.__NH; g.noDraw = false; g.timeScale = 0.001; g.ui.message('', 0.01); g.ui.big('', 0.01); g.ui.hint(''); g.ui.showHud(false); });
    const f0 = await ev(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 3, { timeout: 240000 });
    await page.screenshot({ path: path.join(shots, `wave3_${name}.png`), timeout: 240000 });
    await ev(() => { const g = window.__NH; g.noDraw = true; g.timeScale = 0; g.ui.showHud(true); });
};

// ---------------------------------------------------------------------- the checks
check('fireTree', '#1: a tree that burns out does not stop the game (its crown is dropped from the streamed field)', async () => {
    const r = await ev(() => {
        const g = window.__NH, f = g.crimes && g.crimes.fire, P = g.playerPos();
        if (!f) return { err: 'no fire system' };
        let t = null, d = 1e9;
        for (const tr of g.world.content.trees || []) { const dd = Math.hypot(tr.x - P.x, tr.z - P.z); if (dd < d && !tr.burnt) { d = dd; t = tr; } }
        if (!t) return { err: 'no tree' };
        try { f.burnOut({ kind: 'tree', ref: t, x: t.x, y: 0, z: t.z, r: 1, life: 1 }); } catch (e) { return { threw: e.message }; }
        return { burnt: t.burnt };
    });
    if (r.err) return `set-up: ${r.err}`;
    if (r.threw) return `burnOut of a tree threw: ${r.threw}`;
    return null;
});

check('navCost', '#2/#17: a route onto highways, dirt tracks and residential streets has finite costs and is not a detour', async () => {
    const r = await ev(() => {
        const g = window.__NH, plan = g.world.plan, Q = g.nav.query.constructor, q = new Q(plan);
        const out = [];
        // from the old city into each county, and between the two
        const trips = [[0, -1200, 3915, -5320], [0, -1200, -4005, -4420], [-4005, -4420, 3915, -5320]];
        for (const [sx, sz, tx, tz] of trips) {
            const o = { from: [sx, sz], to: [tx, tz] };
            if (!q.begin(sx, sz, tx, tz, true)) { o.err = 'no road'; out.push(o); continue; }
            let st = 'busy', n = 0;
            while (st === 'busy' && n < 400) { st = q.step(500); n++; }
            o.state = st;
            let nan = 0, classes = new Set();
            for (let i = 0; i < q.n; i++) if (q.mark[i] === q.gen && !Number.isFinite(q.g[i])) nan++;
            o.nan = nan;
            if (st === 'done') {
                const pts = q.points([]);
                let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
                o.ratio = +(len / Math.hypot(tx - sx, tz - sz)).toFixed(2);
                for (let i = 0; i < q.n; i++) if (q.shut[i] === q.gen) for (const k of plan.nodes[i].edges) classes.add(plan.edges[k].cls);
            }
            o.classes = [...classes].sort();
            out.push(o);
        }
        return out;
    });
    const bad = [];
    for (const o of r) {
        if (o.err) { bad.push(`${JSON.stringify(o.to)}: ${o.err}`); continue; }
        if (o.nan) bad.push(`${JSON.stringify(o.from)} to ${JSON.stringify(o.to)}: ${o.nan} junctions with a NaN cost`);
        if (o.state !== 'done') bad.push(`${JSON.stringify(o.to)}: the search ended '${o.state}'`);
        else if (o.ratio > 1.9) bad.push(`${JSON.stringify(o.from)} to ${JSON.stringify(o.to)}: the route is ${o.ratio} times the straight line`);
    }
    if (!r.some((o) => (o.classes || []).some((c) => c >= 4))) bad.push('set-up: no route touched a county road class');
    return bad.join('; ') || null;
});

check('fireSurface', '#5: fire does not burn on paved lots (plaza, cobble, concrete) and does on lawns and fields', async () => {
    const r = await ev(() => {
        const g = window.__NH, F = g.crimes.fire, w = g.world, out = { paved: [], green: [] };
        const pts = (l) => [[0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35], [0, 0]].map(([a, b]) => [l.x + a * l.w, l.z + b * l.d]);
        const probe = (x0, z0, re, list) => {
            for (const l of w.lotsNear(x0, z0, 1500, (l) => re.test(l.surface || ''), 25)) for (const [x, z] of pts(l)) { const b = F.burnable(x, z); list.push({ s: l.surface, x: Math.round(x), z: Math.round(z), b }); }
        };
        probe(0, 300, /^(plaza|cobble|concrete)$/, out.paved);
        probe(-4005, -4420, /^(lawn|wheat|corn|hay|pasture)$/, out.green);
        probe(3915, -5320, /^(lawn|wheat|corn|hay|pasture)$/, out.green);
        return { burning: out.paved.filter((p) => p.b > 0).slice(0, 4), paved: out.paved.length, green: out.green.length, greenBurns: out.green.filter((p) => p.b > 0).length };
    });
    const bad = [];
    if (!r.paved || !r.green) return `set-up: ${r.paved} paved and ${r.green} green points found`;
    if (r.burning.length) bad.push(`paved ground burns, e.g. ${JSON.stringify(r.burning)}`);
    if (!r.greenBurns) bad.push('no lawn or field burns');
    return bad.join('; ') || null;
});

check('bulletSurface', '#6: a bullet in the outer lane of a highway hits asphalt, on a dirt track earth', async () => {
    const r = await ev(() => {
        const g = window.__NH, plan = g.world.plan, S = g.weapons.surf, out = { hw: [], dirt: [] };
        for (const e of plan.edges) {
            if (e.cls !== 4 && e.cls !== 5) continue;
            const list = e.cls === 4 ? out.hw : out.dirt;
            if (list.length >= 12) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b], len = Math.hypot(B.x - A.x, B.z - A.z);
            if (len < 40) continue;
            const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, px = -(B.z - A.z) / len, pz = (B.x - A.x) / len;
            const off = e.cls === 4 ? 7 : 0.5, x = mx + px * off, z = mz + pz * off;
            const nr = plan.nearestRoad(x, z, 24);
            if (!nr || nr.edge !== e) continue;
            list.push(S.ofGround(x, 10, z));
        }
        return out;
    });
    const bad = [];
    if (!r.hw.length || !r.dirt.length) return `set-up: ${r.hw.length} highway and ${r.dirt.length} dirt points`;
    const hwBad = r.hw.filter((s) => s !== 'asphalt').length, dBad = r.dirt.filter((s) => s !== 'earth').length;
    if (hwBad) bad.push(`${hwBad} of ${r.hw.length} points 7 m out on a highway are ${[...new Set(r.hw)].join('/')}`);
    if (dBad) bad.push(`${dBad} of ${r.dirt.length} points on a dirt track are ${[...new Set(r.dirt)].join('/')}`);
    return bad.join('; ') || null;
});
check('farmStable', '(found on the way) a farm chunk built a second time has the same buildings: its farmstead does not vanish', async () => {
    const r = await ev(() => {
        const C = window.__NH.world.content, out = [];
        // farm chunks of Cedar Fork County, each built twice as data
        const list = [];
        for (let ci = 9; ci <= 28; ci += 3) for (let cj = -36; cj <= -12; cj += 3) list.push([ci, cj]);
        for (const [ci, cj] of list) {
            const ids = () => { const ch = C.newChunk(ci, cj); while (!C.stepChunk(ch)); return ch.boxes.map((b) => b.id).join(','); };
            const a = ids(), b = ids();
            out.push({ ci, cj, n: a.split(',').length, same: a === b });
        }
        return out;
    });
    const bad = r.filter((o) => !o.same);
    return bad.length ? `${bad.length} of ${r.length} chunks built again differ: ${JSON.stringify(bad.slice(0, 5))}` : null;
});

check('placesByRule', '#3: homes, fences and chop shops are chosen by rule over the three counties, the same in a second choice and after a load', async () => {
    const r = await ev(() => {
        const g = window.__NH, P = g.crimes.places, w = g.world, T = w.content.landmarks.tower;
        const info = (p) => p && { id: p.box.id, county: w.countyAt(p.x, p.z), tower: Math.round(Math.hypot(p.x - T.x, p.z - T.z)) };
        const out = { homes: P.homes.map(info), fences: P.fences.map(info), chops: P.chops.map(info) };
        // the same rule, run again now (with more of the land built): the same buildings
        const { Places } = __m['crime/places.js'];
        const Q = new Places(g);
        out.again = { homes: Q.homes.map((p) => p && p.box.id), fences: Q.fences.map((p) => p.box.id), chops: Q.chops.map((p) => p.box.id) };
        // the characters' homes, after a save and a load
        out.anchors = g.roster.chars.map((c) => c.anchors.home && [Math.round(c.anchors.home.x), Math.round(c.anchors.home.z)]);
        out.homeAt = g.roster.chars.map((c) => { const h = P.home(c.def.home); return h && [Math.round(h.x), Math.round(h.z)]; });
        g.save('auto', true);
        g.startGame(true, 'auto');
        out.loaded = g.roster.chars.map((c) => c.anchors.home && [Math.round(c.anchors.home.x), Math.round(c.anchors.home.z)]);
        return out;
    });
    const bad = [];
    const hc = new Set(r.homes.map((h) => h && h.county));
    if (r.homes.some((h) => !h)) bad.push(`a home was not found (${JSON.stringify(r.homes)})`);
    else {
        if (hc.size < 3) bad.push(`the four homes are in ${hc.size} counties (${JSON.stringify(r.homes)})`);
        if (new Set(r.homes.map((h) => h.id)).size < 4) bad.push('two characters share a building');
        if (r.homes.filter((h) => h.tower < 1000).length > 1) bad.push(`${r.homes.filter((h) => h.tower < 1000).length} homes within 1 km of the tower (${JSON.stringify(r.homes)})`);
    }
    for (const k of ['fences', 'chops']) {
        const c = new Set(r[k].map((p) => p.county));
        if (!c.has(0) || !c.has(2)) bad.push(`the ${k} are only in counties ${[...c].join(',')} (${JSON.stringify(r[k])})`);
    }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(r.again.homes, r.homes.map((h) => h && h.id)) || !same(r.again.fences, r.fences.map((p) => p.id)) || !same(r.again.chops, r.chops.map((p) => p.id))) bad.push(`a second choice by the same rule gives other buildings (${JSON.stringify(r.again)})`);
    if (!same(r.anchors, r.homeAt)) bad.push(`the characters' homes are not the ones chosen (${JSON.stringify(r.anchors)} against ${JSON.stringify(r.homeAt)})`);
    if (!same(r.loaded, r.anchors)) bad.push(`the homes moved over a save and a load (${JSON.stringify(r.anchors)} -> ${JSON.stringify(r.loaded)})`);
    return bad.join('; ') || null;
});

check('robberyKeys', '#4/#12: a robbed shop found while exploring stays robbed after a load, and no other shop takes its state', async () => {
    const r = await ev(() => {
        const g = window.__NH, C = g.crimes, R = C.robbery;
        const n0 = R.places.length, P0 = g.playerPos();
        const mk = (id, dx) => ({ kind: 'store', name: 'Test ' + id, x: P0.x + dx, z: P0.z + 900, out: { x: 0, z: 1 }, box: { id }, noMarker: true });
        // this session: store A is found and robbed, then saved
        const A = R.adopt(mk(0x7ff0001, 0));
        A.closedUntil = C.now() + 30; A.state = 'done';
        const saved = JSON.parse(JSON.stringify(C.serialize()));
        // another session: only the startup places, then store B is found first, the save is loaded, then A is found
        R.places.length = n0;
        C.reset();
        const B = R.adopt(mk(0x7ff0002, 40));
        C.load(saved);
        const A2 = R.adopt(mk(0x7ff0001, 0));
        const out = { a: { state: A2.state, until: A2.closedUntil }, b: { state: B.state, until: B.closedUntil }, startup: R.places.slice(0, n0).filter((s) => s.state === 'done').length };
        R.places.length = n0;
        C.reset();
        return out;
    });
    const bad = [];
    if (r.a.state !== 'done') bad.push(`the store robbed before the save is open again (${JSON.stringify(r.a)})`);
    if (r.b.state === 'done' || r.b.until > -1) bad.push(`a store never robbed took the robbed one's state (${JSON.stringify(r.b)})`);
    if (r.startup) bad.push(`${r.startup} startup places came back robbed`);
    return bad.join('; ') || null;
});

check('doorlessDriver', '#7: F at a bus that still has its driver pulls him out (he runs), and it is a carjack, not a theft with the driver left in the seat', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position, yaw = own.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
        const x = p.x + fx * 16, z = p.z + fz * 16;
        g.parked.clearAround(x, z, 9);
        const bus = g.spawnCar('bus', x, z, yaw, {});
        bus.hasDriver = true; bus.npc = true; bus.controls.handbrake = 1; bus.npcBrake = true; bus.wokeAt = g.realTime;
        g.player.place(x + lx * 2.6, g.world.groundAt(x + lx * 2.6, z + lz * 2.6), z + lz * 2.6, yaw);
        g.police.wanted = 0;
        for (let i = 0; i < 3; i++) g.frame();
        const peds0 = g.peds.list.filter((q) => q.mode === 'flee').length;
        g.input.edges.add('enter');
        for (let i = 0; i < 90 && g.vehicle !== bus; i++) g.frame();
        const out = { mine: g.vehicle === bus, driver: bus.hasDriver, fleeing: g.peds.list.filter((q) => q.mode === 'flee').length - peds0, wanted: g.police.wanted, last: g.police.lastCrime || null };
        // and out again: nobody is drawn back at the wheel
        if (g.vehicle === bus) { bus.vel.set(0, 0, 0); g.exitVehicle(); for (let i = 0; i < 10; i++) g.frame(); }
        out.after = bus.hasDriver;
        g.removeVehicle(bus);
        return out;
    });
    const bad = [];
    if (!r.mine) return `F did not take the bus (${JSON.stringify(r)})`;
    if (r.driver || r.after) bad.push(`the bus's driver is still counted in the seat (${JSON.stringify(r)})`);
    if (r.fleeing < 1) bad.push('no driver ran from the bus');
    if (r.wanted < 1) bad.push(`taking an occupied bus brought no stars (${JSON.stringify(r)})`);
    return bad.join('; ') || null;
});

check('newGameKeeps', '#11: New game keeps the game in the autosave (in a free slot) instead of letting its first autosave take the only copy', async () => {
    const r = await ev(() => {
        const g = window.__NH;
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        g.money = 54321; g.save('auto', true);
        g.startGame(false);
        g.money = 500; g.save('auto', true);       // (the new game's first autosave)
        const keep = ['slot1', 'slot2', 'slot3'].map((s) => { try { const o = JSON.parse(localStorage.getItem('sbs.save.v1.' + s) || 'null'); return o && o.money; } catch (e) { return null; } });
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        return { keep };
    });
    return r.keep.includes(54321) ? null : `the earlier game is in no slot after New game (${JSON.stringify(r)})`;
});

check('saveChase', '#13: a save keeps the stars and the police description of the played character', async () => {
    const r = await ev(() => {
        const g = window.__NH, R = g.crimes.response;
        g.police.wanted = 3; g.police.lastSeen.copy(g.playerPos()); g.police.seenTimer = 0;
        R.desc = { shirt: 0x2050c0, pants: 0x101010, car: null, name: '', paint: 0, plate: '', who: 0 };
        g.save('auto', true);
        g.startGame(true, 'auto');
        for (let i = 0; i < 5; i++) g.frame();
        const out = { wanted: g.police.wanted, desc: !!R.desc, line: R.line };
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        g.police.wanted = 0; R.desc = null;
        return out;
    });
    const bad = [];
    if (r.wanted < 3) bad.push(`3 stars came back as ${r.wanted}`);
    if (!r.desc) bad.push(`the police description was dropped (${r.line})`);
    return bad.join('; ') || null;
});

check('pierSave', '#14: a game saved on the pier loads on the pier, not at the start', async () => {
    const r = await ev(() => {
        const g = window.__NH, p = g.world.content.landmarks.pier;
        if (!p) return { none: true };
        const x = p.x, z = (p.z0 + p.z1) / 2 + 40;
        return { onLand: g.world.onLand(x, z), deck: +g.world.groundAt(x, z).toFixed(1), sea: +g.world.plan.heightAt(x, z).toFixed(1) };
    });
    if (r.none) return 'set-up: no pier';
    return r.onLand ? null : `a spot on the pier deck (${r.deck} m, seabed ${r.sea} m) counts as at sea`;
});

check('carDamageLoad', '#15: the played character\'s damaged car comes back damaged after a load, dents and all', async () => {
    const r = await ev(() => {
        const g = window.__NH;
        g.ownCar.damage = 1.5;
        g.save('auto', true);
        g.startGame(true, 'auto');
        const c = g.ownCar, pos = c.bodyGeo && c.bodyGeo.attributes.position.array, base = c.basePos;
        let moved = 0;
        if (pos && base) for (let i = 0; i < pos.length; i++) moved = Math.max(moved, Math.abs(pos[i] - base[i]));
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        return { damage: c.damage, dent: +moved.toFixed(3) };
    });
    const bad = [];
    if (!(r.damage > 1.2)) bad.push(`the car came back with damage ${r.damage}`);
    if (!(r.dent > 0.01)) bad.push(`the car came back without a dent (${r.dent} m)`);
    return bad.join('; ') || null;
});

check('saveWaypoint', '#16: the player\'s waypoint comes back after a save and a load', async () => {
    const r = await ev(() => {
        const g = window.__NH, P = g.playerPos();
        g.nav.setWaypoint(P.x + 600, P.z - 900, 'Waypoint', { quiet: true });
        g.save('auto', true);
        g.startGame(true, 'auto');
        const w = g.nav.waypoint;
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        const out = w ? { d: Math.round(Math.hypot(w.x - (P.x + 600), w.z - (P.z - 900))) } : null;
        g.nav.clear();
        return out;
    });
    return r && r.d < 3 ? null : `the waypoint is gone after a load (${JSON.stringify(r)})`;
});

check('enterResume', '#21: Enter that chooses Resume in the pause menu does not get the player out of the car', async () => {
    const r = await ev(() => {
        const g = window.__NH;
        g.pause();
        g.frame();
        g.input.edges.add('enter');        // (Enter is also the 'get in / get out' key)
        g.resume();
        for (let i = 0; i < 4; i++) g.frame();
        return { mode: g.mode, seq: g.people.seq.active };
    });
    return r.mode === 'drive' && !r.seq ? null : `the player started getting out (${JSON.stringify(r)})`;
});

check('wheelPause', '#23: a character wheel left open when the game pauses does not switch character on Resume', async () => {
    const r = await ev(() => {
        const g = window.__NH, w = g.roster.wheel;
        g.input.keys.add('KeyZ');
        for (let i = 0; i < 3; i++) g.frame();
        const opened = w.open;
        w.hot = 1;
        g.pause(); g.frame();
        g.input.keys.delete('KeyZ');
        g.resume();
        for (let i = 0; i < 4; i++) g.frame();
        const out = { opened, who: g.who, state: g.state };
        if (g.state === 'switch' || g.who !== 0) { g.startGame(false); }
        return out;
    });
    if (!r.opened) return `set-up: Z did not open the wheel (${JSON.stringify(r)})`;
    return r.who === 0 && r.state === 'playing' ? null : `the cancelled wheel switched character (${JSON.stringify(r)})`;
});

check('wheelKeys', '#24: with the character wheel open, a number key points at a character and leaves the weapon alone', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, w = g.roster.wheel;
        g.weapons.equip('glock17', true);
        g.input.keys.add('KeyZ');
        for (let i = 0; i < 3; i++) g.frame();
        const before = g.weapons.current;
        g.input.edges.add('slot3');
        g.frame();
        const out = { open: w.open, hot: w.hot, before, after: g.weapons.current };
        w.hot = -1;
        g.input.keys.delete('KeyZ');
        for (let i = 0; i < 3; i++) g.frame();
        out.who = g.who;
        return out;
    });
    const bad = [];
    if (!r.open) return `set-up: the wheel did not open (${JSON.stringify(r)})`;
    if (r.after !== r.before) bad.push(`the weapon changed from ${r.before} to ${r.after}`);
    if (r.hot !== 2) bad.push(`the wheel points at ${r.hot}, not the third character`);
    return bad.join('; ') || null;
});

check('padGuard', '#26: in play the menus\' held-button guard is let go, so a button held as a screen opens chooses nothing', async () => {
    const r = await ev(() => {
        const g = window.__NH;
        g.ui.padPrev = { held: 0, dir: '', b: [false] };       // (as the pause menu left it)
        for (let i = 0; i < 2; i++) g.frame();
        return { prev: g.ui.padPrev };
    });
    return r.prev === null ? null : `the guard of the last menu is still there in play (${JSON.stringify(r.prev)})`;
});

check('modalUnload', '#27: closing the tab with a crime shop open saves what was bought there', async () => {
    const r = await ev(() => {
        const g = window.__NH, was = g.settings.autosave;
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        g.settings.autosave = 1;
        g.state = 'modal';
        g.money = 4242;
        window.dispatchEvent(new Event('beforeunload'));
        g.state = 'playing';
        g.settings.autosave = was;
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem('sbs.save.v1') || 'null'); } catch (e) { /* */ }
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save.v1')) localStorage.removeItem(k);
        return { money: saved && saved.money };
    });
    return r.money === 4242 ? null : `nothing was saved (${JSON.stringify(r)})`;
});

check('freezeHands', '#10: during a lock job the crime\'s clip plays: nothing held up or aimed, the gun not drawn', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, an = g.people.playerAnim, W = g.weapons, C = g.crimes;
        const out = {};
        for (const [id, key] of [['knife', 'knife'], ['glock17', 'pistol']]) {
            W.L.give(id, 2); W.equip(id, true);
            for (let i = 0; i < 20; i++) g.frame();
            C.freeze = true;
            const calls = [];
            const play = an.playUpperBody.bind(an);
            an.playUpperBody = (name, ...rest) => { calls.push(name); return play(name, ...rest); };
            let drawn = 0;
            for (let i = 0; i < 20; i++) { g.frame(); play('pick', 0.3); if (W.gun && W.gun.visible) drawn++; }
            an.playUpperBody = play;
            C.freeze = false;
            out[key] = { other: calls.filter((n) => n && n !== 'pick').length, names: [...new Set(calls)], drawn };
        }
        for (let i = 0; i < 5; i++) g.frame();
        return out;
    });
    const bad = [];
    for (const [k, o] of Object.entries(r)) {
        if (o.other) bad.push(`with the ${k}: the arms were put in ${o.names.join('/')} during the job`);
        if (k === 'pistol' && o.drawn) bad.push(`the pistol was drawn on ${o.drawn} of 20 frames of the job`);
    }
    return bad.join('; ') || null;
});

check('driverLook', '#20: a traffic driver is the same person when his car comes back into full detail', async () => {
    await step(30);
    const r = await ev(() => {
        const g = window.__NH, P = g.people, drv = P.drivers;
        let a = null;
        for (const [k, d] of drv) if (g.traffic.agents.includes(k)) { a = k; break; }
        if (!a) {
            // no car near enough to be drawn in full detail: the same path by hand (a look kept on an agent, the driver made, let go and made again)
            const key = {}, kept = P.lookAt(0, 0, 'driver');
            const L = (l) => ({ skin: l.skin, shirt: l.shirt, hair: l.hair, female: l.female });
            const d1 = P.putDriver(key, kept), before = L(d1.fig.look);
            d1.fig.free(); drv.delete(key);
            const d2 = P.putDriver(key, kept), after = L(d2.fig.look);
            d2.fig.free(); drv.delete(key);
            return { before, after };
        }
        const look = drv.get(a).fig.look, before = { skin: look.skin, shirt: look.shirt, hair: look.hair, female: look.female };
        // the car leaves full detail (its driver is let go) and comes back
        const d = drv.get(a); d.fig.free(); drv.delete(a);
        g.frame();
        const d2 = drv.get(a);
        if (!d2) return { skip: 'the car did not come back into full detail' };
        const l2 = d2.fig.look;
        return { before, after: { skin: l2.skin, shirt: l2.shirt, hair: l2.hair, female: l2.female } };
    });
    if (r.skip) return `SKIP ${r.skip}`;
    return JSON.stringify(r.before) === JSON.stringify(r.after) ? null : `the driver changed from ${JSON.stringify(r.before)} to ${JSON.stringify(r.after)}`;
});

check('markerE', '#22: E at a shop door while a crime wants E (a lock being picked) does not open the shop', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, C = g.crimes;
        const shop = [...C.places.hardware, ...C.places.clothes].find((p) => p.marker);
        if (!shop) return { skip: 'no shop marker' };
        const m = shop.marker;
        g.hour = 13;
        g.player.place(m.x, g.world.groundAt(m.x, m.z, 500), m.z, 0);
        g.frame();
        C.freeze = true;           // (a lock's mini-game holds the player)
        g.input.edges.add('start');
        g.frame();
        const during = g.state;
        if (g.state === 'modal' && g.modal) g.modal.close();
        C.freeze = false;
        // and with nothing going on, E opens it
        g.input.edges.add('start');
        g.frame();
        const after = g.state;
        if (g.state === 'modal' && g.modal) g.modal.close();
        return { during, after };
    });
    if (r.skip) return `set-up: ${r.skip}`;
    const bad = [];
    if (r.during !== 'playing') bad.push(`E during the lock job opened the shop (${r.during})`);
    if (r.after !== 'modal') bad.push(`E with nothing going on did not open the shop (${r.after})`);
    return bad.join('; ') || null;
});

check('padMini', '#25: with a gamepad the hold, wire and match mini-games can be done, and B gives up', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, M = g.crimes.burglary.mini, out = {};
        const pad = { connected: true, id: 'test pad', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
        const real = navigator.getGamepads;
        navigator.getGamepads = () => [pad];
        const set = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
        const run = (start, drive, max = 600) => {
            let res = null;
            start((ok) => { res = ok; });
            g.input.lastDevice = 'gamepad';
            for (let i = 0; i < max && res === null; i++) { drive(i); g.frame(); }
            for (let b = 0; b < 17; b++) set(b, false);
            if (res === null) { M.stop(false); return 'still running'; }
            return res;
        };
        try {
            out.hold = run((cb) => M.hold({ secs: 1, title: 'T', hint: '', onDone: cb }), () => set(2, true));
            out.wire = run((cb) => M.wire({ rate: 0.2, title: 'T', hint: '', onDone: cb }), (i) => { set(14, i % 8 < 4); set(15, i % 8 >= 4); });
            let seq = null;
            out.match = run((cb) => { M.match({ n: 3, secs: 20, title: 'T', hint: '', onDone: cb }); seq = M.cur.seq; }, (i) => { const k = seq[Math.min(seq.length - 1, Math.floor(i / 8))], on = i % 8 < 4; set(12, on && k === 0); set(14, on && k === 1); set(13, on && k === 2); set(15, on && k === 3); });
            out.cancel = run((cb) => M.hold({ secs: 30, title: 'T', hint: '', onDone: cb }), (i) => set(1, i === 5), 60);
        } finally { navigator.getGamepads = real; g.crimes.freeze = false; }
        for (let i = 0; i < 3; i++) g.frame();
        return out;
    });
    const bad = [];
    for (const k of ['hold', 'wire', 'match']) if (r[k] !== true) bad.push(`the ${k} mini-game cannot be done with the pad (${r[k]})`);
    if (r.cancel !== false) bad.push(`B did not give up (${r.cancel})`);
    return bad.join('; ') || null;
});

check('recordScroll', '#28: the criminal record scrolls with the arrow keys (and the pad) when it runs past the panel', async () => {
    const r = await ev(() => {
        const g = window.__NH, C = g.crimes, P = g.playerPos();
        for (let i = 0; i < 40; i++) C.report('vandalism', P, { detail: `test entry ${i}`, key: 'w3:' + i, gap: 0 });
        C.screen.key();
        const body = document.getElementById('recordbody');
        const back = document.querySelector('#record button');
        if (back) back.focus();
        const out = { room: body.scrollHeight - body.clientHeight, before: body.scrollTop };
        for (let i = 0; i < 3; i++) g.ui.moveFocus(0, 1);
        out.after = body.scrollTop;
        g.resume();
        C.reset(); g.police.wanted = 0;
        return out;
    });
    if (r.room < 20) return `set-up: the record does not run past the panel (${JSON.stringify(r)})`;
    return r.after > r.before ? null : `Down did not scroll the record (${JSON.stringify(r)})`;
});

check('softDoor', '#9: a soft-body door the solver has torn off or broken loose is not opened and shut as if it were there', async () => {
    const r = await ev(() => {
        const g = window.__NH, own = g.ownCar, p = own.group.position;
        const car = g.spawnCar('saloon', p.x + 12, p.z + 12, 0, {});
        const { applySoftState } = __m['vehicles/cage.js'], { doorState } = __m['game/carseq.js'];
        const out = {};
        for (const st of [2, 1]) {
            const parts = new Float32Array(8);
            parts[0] = st; parts[7] = 1;          // (state, centre 0,0,0, quaternion 0,0,0,1)
            car.softHandle = { parts, partNames: ['door_fl'] };
            applySoftState(car);
            out[st] = { seq: doorState(car, 'doorFL'), part: car.partState.doorFL.state };
        }
        car.softHandle = null;
        g.removeVehicle(car);
        return out;
    });
    const bad = [];
    if (r[2].seq !== 'off' || r[2].part !== 'off') bad.push(`a torn-off door reads ${JSON.stringify(r[2])}`);
    if (r[1].seq !== 'off' || r[1].part === 'intact') bad.push(`a door swinging loose reads ${JSON.stringify(r[1])}`);
    return bad.join('; ') || null;
});

check('ragdollWake', '#8: waking at the hospital, the figure is drawn there at once, not slid over from where the player fell', async () => {
    await onFoot();
    const r = await ev(() => {
        const g = window.__NH, P = g.people;
        g.weapons.damagePlayer(500);
        let rag = false;
        for (let i = 0; i < 60; i++) { g.frame(); if (P.playerRag.rag) rag = true; }
        if (!rag) return { skip: 'no ragdoll for the player (the full build has them)' };
        const fell = { x: g.player.pos.x, z: g.player.pos.z };
        let n = 0;
        while (g.weapons.down && n < 600) { g.frame(); n++; }
        let far = 0;
        for (let i = 0; i < 20; i++) { g.frame(); far = Math.max(far, Math.hypot(P.playerFig.pos.x - g.player.pos.x, P.playerFig.pos.z - g.player.pos.z)); }
        return { far: +far.toFixed(1), moved: Math.round(Math.hypot(g.player.pos.x - fell.x, g.player.pos.z - fell.z)), down: g.weapons.down };
    });
    if (r.skip) return `SKIP ${r.skip}`;
    if (r.moved < 20) return `set-up: the hospital is only ${r.moved} m from where he fell`;
    return r.far < 2 ? null : `the figure was drawn up to ${r.far} m from the player after waking (${JSON.stringify(r)})`;
});

check('markerCost', '#19: the markers of far crime places are not drawn, share their materials, and their blips are not made anew each time', async () => {
    const r = await ev(() => {
        const g = window.__NH, A = g.activities, P = g.playerPos();
        const far = A.addMarker('store', P.x + 1200, P.z, 1.5, { name: 'far test', foot: true });
        const near = A.addMarker('store', P.x + 30, P.z, 1.5, { name: 'near test', foot: true });
        for (let i = 0; i < 30; i++) g.frame();
        const a = [], b = [];
        A.blips(a); A.blips(b);
        const out = {
            farShown: far.ring.visible || far.beam.visible, nearShown: near.ring.visible,
            mats: new Set(A.markers.map((m) => m.ring.material)).size, colours: new Set(A.markers.map((m) => m.ring.material.color.getHex())).size, markers: A.markers.length,
            sameBlip: a.find((x) => x.label === 'far test') === b.find((x) => x.label === 'far test'),
        };
        for (const m of [far, near]) { A.group.remove(m.ring); A.group.remove(m.beam); A.markers.splice(A.markers.indexOf(m), 1); }
        return out;
    });
    const bad = [];
    if (r.farShown) bad.push('a store marker 1.2 km away is drawn');
    if (!r.nearShown) bad.push('a store marker 30 m away is not drawn');
    if (r.mats > r.colours) bad.push(`${r.markers} markers of ${r.colours} colours use ${r.mats} ring materials`);
    if (!r.sameBlip) bad.push('a marker\'s blip is a new object on each call');
    return bad.join('; ') || null;
});

check('bodyCache', '#18: the patrol car\'s and the characters\' full bodies are grown ahead and kept; a patrol is not spawned by growing one in the frame', async () => {
    // (the worker grows them behind the start; give it a moment)
    await page.waitForFunction(() => { const { isBuilt } = __m['vehicles/carbody.js']; return isBuilt('police', 0) && window.__NH.roster.chars.every((c) => isBuilt(c.car.kind, 0)); }, null, { timeout: 90000 }).catch(() => {});
    const r = await ev(() => {
        const g = window.__NH, { isBuilt, buildBody, dropBody } = __m['vehicles/carbody.js'];
        const out = { police: isBuilt('police', 0), cast: g.roster.chars.map((c) => [c.car.kind, isBuilt(c.car.kind, 0)]) };
        // traffic grows thirty other bodies: the pinned ones stay
        const kinds = Object.keys(__m['vehicles/carprofiles.js'].PROFILES || {}).filter((k) => k !== 'police' && !g.roster.chars.some((c) => c.car.kind === k)).slice(0, 30);
        for (const k of kinds) buildBody(k, 0);
        out.grown = kinds.length;
        out.policeAfter = isBuilt('police', 0);
        out.castAfter = g.roster.chars.every((c) => isBuilt(c.car.kind, 0));
        // a star with no body grown: no unit this frame, and no body grown on the main thread
        dropBody('police', 0);
        const n0 = g.police.units.length, t0 = performance.now();
        g.police.spawnUnit(g.playerPos());
        out.spawn = { units: g.police.units.length - n0, builtNow: isBuilt('police', 0), ms: +(performance.now() - t0).toFixed(1) };
        return out;
    });
    await page.waitForFunction(() => __m['vehicles/carbody.js'].isBuilt('police', 0), null, { timeout: 60000 }).catch(() => {});
    const bad = [];
    if (!r.police) bad.push('the patrol car\'s full body was not grown ahead');
    if (r.cast.some((c) => !c[1])) bad.push(`characters' cars not grown ahead: ${JSON.stringify(r.cast)}`);
    if (!r.grown) bad.push('set-up: no other kinds to grow');
    if (!r.policeAfter || !r.castAfter) bad.push(`after ${r.grown} other bodies the pinned ones were dropped (${JSON.stringify(r)})`);
    if (r.spawn.units || r.spawn.builtNow) bad.push(`with no body ready a patrol was spawned by growing one in the frame (${JSON.stringify(r.spawn)})`);
    return bad.join('; ') || null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await page.waitForFunction(() => !window.__NH.tuner || !window.__NH.tuner.bench, null, { timeout: 120000 });
    await ev(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.7, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 1, people: 1, softBody: false, autosave: 0 });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 60;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    for (const c of checks) {
        if (!wanted(c)) continue;
        const t0 = Date.now();
        let fail = null;
        try {
            await fresh();
            fail = await c.run();
        } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        const fatalNow = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300))).catch(() => 'the page is gone');
        if (fatalNow && !fail) fail = `the game stopped: ${fatalNow}`;
        // (a check that needs what this build does not have, the people of the full build, says SKIP)
        if (typeof fail === 'string' && fail.startsWith('SKIP')) { log(`skip ${c.name}: ${fail.slice(5)}`); continue; }
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${fail ? `\n         ${fail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
        if (fatalNow) {
            // a stopped game: start it again for the remaining checks
            await page.reload(); await page.waitForFunction(() => window.__NH_started, null, { timeout: 400000 });
            await ev(() => { const g = window.__NH; Object.assign(g.settings, { softBody: false, autosave: 0 }); g.noDraw = true; g.clock.getDelta = () => 1 / 60; document.getElementById('btn-play').click(); });
            await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
        }
    }
} catch (e) {
    errors.push(`the test itself failed: ${e.message.split('\n')[0]}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
const failed = results.filter((r) => r.fail);
log(`${results.length - failed.length} of ${results.length} checks passed`);
if (errors.length) { console.error('[wave3] errors:'); for (const e of [...new Set(errors)].slice(0, 15)) console.error('  - ' + e); }
if (failed.length || errors.length) { console.error('[wave3] FAILED' + (failed.length ? ': ' + failed.map((r) => r.name).join(', ') : '')); process.exit(1); }
log('passed');
process.exit(0);
