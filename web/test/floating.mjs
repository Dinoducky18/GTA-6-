// Things that float: every placed object in every district, against what is under it.
// ("There are random things that float in the air.")
//
//   node web/build.mjs --lite && node web/test/floating.mjs [stops] [--after] [--shots] [--json out.json]
//   NH_HTML=... NH_Q=low|high node web/test/floating.mjs
//
// The game is teleported to every district of the map (the old island, the counties round it,
// Meridian's ring, the Everglades, the Keys and each neighbourhood of the Miami quarter: 67
// stops), the land there is built (world.focus), a few frames run, and then everything that is
// drawn within 400 m (each field of the city item by item: props, street furniture, signs, lamps,
// traffic lights, trees and plants, clutter, kit pieces, containers; and every other mesh in the
// scene: parked cars, landmarks, activity markers, interiors' props, animals, the Keys' bridges)
// is measured by web/test/lib/float_probe.js: the lowest point of its box as drawn against the
// highest support under its footprint (the ground the game uses, the terrain as drawn, bridge
// decks, platforms, floors and the tops of solid things such as buildings and kerbs).
//
// A thing floats when its base is more than 0.3 m above both. Things that hang on purpose are
// listed apart and do not count (HANGS below: wall signs, neon, the kit's wall pieces, lights on
// their arms, birds, mission markers, aircraft).
//
// --after   also the physics part: props knocked over, debris after an explosion and car parts
//           that come to rest, a ragdoll, and objects when the terrain under them changes detail
// --shots   pictures of the worst ones (web/test/shots/r9-fixes/), 1280 x 720 JPEG
// stops     a comma list of district names (or parts of names) instead of all
// Exit code 1 when anything floats (logic or drawn), on a page error.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startGame, installHelpers } from './lib/play.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const jsonAt = args.indexOf('--json');
const JSON_OUT = jsonAt >= 0 ? args[jsonAt + 1] : null;
const names = args.filter((a, i) => !a.startsWith('--') && (jsonAt < 0 || i !== jsonAt + 1));
const SHOTS = flag('--shots');
const AFTER = flag('--after');
const shotDir = path.join(here, 'shots', 'r9-fixes');
fs.mkdirSync(shotDir, { recursive: true });
const probe = fs.readFileSync(path.join(here, 'lib', 'float_probe.js'), 'utf8');
// (round 12: the limit is 5 cm, was 0.3 m; NH_FLOAT_M=0.3 gives the round 9 count)
const LIMIT = +(process.env.NH_FLOAT_M || 0.05);
const deadline = setTimeout(() => { console.error('[floating] timed out'); process.exit(3); }, (+process.env.NH_TIMEOUT_MIN || 120) * 60000);

const { DISTRICTS } = await import('../src/world/plan.js');
// the area a district belongs to, for the table
const area = (d) => d.id < 8 ? 'old island' : d.id < 30 ? (['Meridian County', 'Brightwater County', 'Cedar Fork County'][d.county] || 'counties') : d.id < 36 ? 'Meridian ring' : d.swamp ? 'Everglades' : (d.kind === 'key' || d.kind === 'keytown') ? 'Keys' : 'Miami quarter';
let stops = DISTRICTS.map((d) => ({ name: d.name, area: area(d), x: d.seed[0], z: d.seed[1] }));
if (names.length) { const want = names.join(',').toLowerCase().split(','); stops = stops.filter((s) => want.some((w) => s.name.toLowerCase().includes(w) || s.area.toLowerCase().includes(w))); }

// Things meant to hang or to fly: listed, never counted as floating.
// (round 12: the activity markers' rings, columns of light and map icons, kept by the renderer (post._near) and the activities system)
const HANGS = /^(plain \(wire\)|mesh post\._near|mesh systems\[Activities\]|systems(\[\w+\])?.flags|activities: marker|mesh postcards|landmarks.group|signs|msigns|neon|far |mesh missions|missions|mesh activities|activities: map markers|style: shop markers|stores: door rings|mesh news|news|mesh ordnance|ordnance|city.bulbs|city.glow|city.pool|bulbs|glow|animals bird|animal leads|mesh keys-bridges|keys-bridges|interior:striplamp|interior:lamp|interior:switch|mesh phone|mesh social|glass |destruction:smoke|destruction:flames|swamp splashes|mesh jobs: tow|sidelife: flag|places:signs|property: signs|mesh places:signs|mesh property: signs|mesh heli|mesh weapons.gun)/;
// Not objects on the ground at all (the ground itself, water, sky, buildings' own boxes, the player and cars being driven)
const NOT = /^(mesh )?(terrain|ground|roads?|water|sea|sky|stars|clouds|rain|boxes|buildings|interior:shell|interior:storey|interior:glass|interior:extras|interior:doors|keys-bridges-far|player|vehicles?|precip|cover)/;

const { browser, page, problems, wait, quality } = await startGame({ quality: process.env.NH_Q || 'low', width: SHOTS ? 1280 : 640, height: SHOTS ? 720 : 360, resScale: SHOTS ? 1 : 0.4 });
await installHelpers(page);
await page.evaluate(probe);
await page.evaluate((l) => { window.__FP.limit = l; }, LIMIT);
await page.evaluate(() => { const g = window.__NH; g.noDraw = true; g.settings.people = 0; });

const results = [];
const families = {};
let code = 0;
for (const s of stops) {
    const t0 = Date.now();
    // on foot on the road nearest the district's centre, the land there built
    const at = await page.evaluate(({ x, z }) => {
        const g = window.__NH, plan = g.world.plan;
        const nr = plan.nearestRoad(x, z, 1500);
        const p = nr ? { x: nr.x, z: nr.z } : { x, z };
        window.T.foot(p.x, p.z, 0);
        g.world.focus(p.x, p.z);
        g.world.focus(null);
        return p;
    }, s);
    await wait(6);
    const r = await page.evaluate(({ x, z, hangs, not }) => {
        const H = new RegExp(hangs), N = new RegExp(not);
        // (a plain box or cylinder of the city is told apart by its size and colour: the family it belongs to)
        const sig = (p) => p.w !== undefined && p.h !== undefined && p.d !== undefined ? `${p.w.toFixed(2)} x ${p.h.toFixed(2)} x ${p.d.toFixed(2)} #${(p.color || 0).toString(16)}` : p.r !== undefined && p.h !== undefined ? `r ${p.r.toFixed(2)} h ${p.h.toFixed(2)} #${(p.color || 0).toString(16)}` : '';
        return window.__FP.scan({ x, z, r: 400, rec: sig, skip: (n) => N.test(n), skipMesh: (m, label) => N.test(label || '') || m.isSkinnedMesh });
    }, { x: at.x, z: at.z, hangs: HANGS.source, not: NOT.source });
    let n = 0, fl = 0, hang = 0;
    const per = {};
    for (const [name, t] of Object.entries(r.tot)) {
        n += t.n;
        if (HANGS.test(name)) { hang += t.floatL; continue; }
        fl += t.floatL + Math.max(0, t.floatD - t.floatL);
        if (t.floatL || t.floatD) per[name] = { n: t.n, logic: t.floatL, drawn: t.floatD, max: +t.max.toFixed(2) };
    }
    for (const q of r.rows) {
        if (HANGS.test(q.name) || Math.max(q.gapL, q.gapD) <= LIMIT) continue;
        const k = q.name + (q.rec ? ' | ' + q.rec : '');
        const f = families[k] || (families[k] = { n: 0, max: 0, at: [] });
        f.n++; f.max = Math.max(f.max, q.gapL, q.gapD); if (f.at.length < 3) f.at.push(`${s.name} (${q.x}, ${q.z}) +${Math.max(q.gapL, q.gapD)}`);
    }
    const rows = r.rows.filter((q) => !HANGS.test(q.name)).sort((a, b) => Math.max(b.gapL, b.gapD) - Math.max(a.gapL, a.gapD));
    results.push({ ...s, at, n, float: fl, hang, per, rows30: rows.filter((q) => Math.max(q.gapL, q.gapD) > 0.3).length, worst: rows.slice(0, 12), all: rows });
    console.log(`[floating] ${s.area} / ${s.name}: ${n} objects, ${fl} floating${hang ? ` (${hang} hanging on purpose, not counted)` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    for (const [name, t] of Object.entries(per)) console.log(`    ${name}: ${t.logic} over the ground the game uses, ${t.drawn} over the terrain as drawn, of ${t.n}; up to ${t.max} m`);
    if (rows.length) console.log(`    worst: ${rows.slice(0, 4).map((q) => `${q.name} at (${q.x}, ${q.z}) base ${q.base} gap ${q.gapL}/${q.gapD}`).join('; ')}`);
}

// ---- the table per area
const areas = {};
for (const r of results) { const a = areas[r.area] || (areas[r.area] = { stops: 0, n: 0, float: 0 }); a.stops++; a.n += r.n; a.float += r.float; }
console.log('\n[floating] per area: | area | stops | objects | floating |');
for (const [a, t] of Object.entries(areas)) console.log(`[floating] | ${a} | ${t.stops} | ${t.n} | ${t.float} |`);
const byName = {};
for (const r of results) for (const [name, t] of Object.entries(r.per)) { const b = byName[name] || (byName[name] = { logic: 0, drawn: 0, max: 0 }); b.logic += t.logic; b.drawn += t.drawn; b.max = Math.max(b.max, t.max); }
console.log('[floating] per kind of object: ' + JSON.stringify(byName));
const total = results.reduce((a, r) => a + r.float, 0);
const over30 = results.reduce((a, r) => a + r.rows30, 0);
console.log('[floating] families (the kind of object, its size and colour where it is a plain box): count, highest, where');
for (const [k, f] of Object.entries(families).sort((a, b) => b[1].n - a[1].n).slice(0, +process.env.NH_FAMILIES || 40)) console.log(`[floating]   ${f.n} x ${k}, up to ${f.max.toFixed(2)} m: ${f.at.join('; ')}`);

// ---- after physics
let after = null;
if (AFTER) after = await afterPhysics();

if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ quality, results, areas, byName, families, after }, null, 1));
if (SHOTS) {
    // the worst few, seen from 8 m away at eye height
    // (NH_SHOT_AT = "x,z,yaw;x,z,yaw...": pictures at those places, the same before and after a change; else the worst few)
    const worst = process.env.NH_SHOT_AT ? process.env.NH_SHOT_AT.split(';').map((t) => { const [x, z, yaw] = t.split(',').map(Number); return { x, z, yaw, name: 'place', stop: '', gapL: 0, gapD: 0, supL: null, supD: null }; })
        : results.flatMap((r) => r.worst.map((w) => ({ ...w, stop: r.name }))).sort((a, b) => Math.max(b.gapL, b.gapD) - Math.max(a.gapL, a.gapD)).slice(0, +process.env.NH_SHOTS_N || 4);
    await page.evaluate(() => { window.__NH.noDraw = false; });
    for (const [i, w] of worst.entries()) {
        await page.evaluate((w) => {
            const g = window.__NH;
            window.T.foot(w.x + 9, w.z + 9, 0);
            g.world.focus(w.x, w.z); g.world.focus(null);
            // (from the road nearest to it, 10 to 14 m away, a little above head height, looking at it)
            const plan = g.world.plan, gy = g.world.groundAt(w.x, w.z, 1e9);
            let cx = w.x - 10, cz = w.z - 10;
            for (let k = 0; k < 16; k++) { const a = (Number.isFinite(w.yaw) ? w.yaw : 0) + k * 0.39, px = w.x - Math.sin(a) * 12, pz = w.z - Math.cos(a) * 12, nr = plan.nearestRoad(px, pz, 8); if (nr && nr.dist < 5) { cx = px; cz = pz; break; } }
            const cy = g.world.groundAt(cx, cz, 1e9) + 3.2, d = Math.hypot(w.x - cx, w.z - cz);
            g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(w.x - cx, w.z - cz), pitch: Math.atan2(gy + 1.0 - cy, d) };
            window.T.foot(cx + 2, cz + 2, 0);
        }, w);
        await wait(8);
        const file = path.join(shotDir, `${process.env.NH_SHOT_TAG || 'float'}-${i + 1}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 300000 });
        console.log(`[floating] picture ${path.relative(process.cwd(), file)}: ${w.name} in ${w.stop}, ${Math.max(w.gapL, w.gapD)} m up`);
    }
    await page.evaluate(() => { window.__NH.debugCam = null; window.__NH.noDraw = true; });
}

console.log(`[floating] limit ${LIMIT} m; of them ${over30} more than 0.3 m up`);
console.log(`[floating] ${total} floating objects in ${results.length} stops${after ? `; after physics: ${after.bad} of ${after.n} at rest in the air` : ''}`);
if (total > 0 || (after && after.bad > 0)) code = 1;
if (problems.length) { console.log('[floating] problems:\n' + problems.slice(0, 8).join('\n')); code = 1; }
await browser.close();
clearTimeout(deadline);
process.exit(code);

// The physics part: things that come to rest after being hit, blown up or knocked down, and
// things standing when the ground under them changes its detail.
async function afterPhysics() {
    // on the hills of Pinecrest (the steepest streets): lamps knocked down, a car's panels torn off, a blast among props
    const at = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan;
        const x0 = -1173, z0 = -405, nr = plan.nearestRoad(x0, z0, 1500);
        window.T.foot(nr.x, nr.z, 0); g.world.focus(nr.x, nr.z); g.world.focus(null);
        return { x: nr.x, z: nr.z };
    });
    await wait(6);
    await page.evaluate(({ x, z }) => {
        const g = window.__NH, W = g.world, V3 = g.camera.position.constructor;
        // the lamps and posts on the steepest ground within 150 m, ten of them, each hit from the side the ground falls to
        const cand = [];
        for (const c of W.colliders.query(x, z, 150)) {
            if (!c.alive || !c.breakable || !c.prop || !c.phys) continue;
            const s = Math.abs(W.groundAt(c.x + 3, c.z) - W.groundAt(c.x - 3, c.z)) + Math.abs(W.groundAt(c.x, c.z + 3) - W.groundAt(c.x, c.z - 3));
            cand.push({ c, s });
        }
        cand.sort((a, b) => b.s - a.s);
        window.__AF = { knocked: 0 };
        for (const { c } of cand.slice(0, 10)) {
            const dx = W.groundAt(c.x + 3, c.z) - W.groundAt(c.x - 3, c.z), dz = W.groundAt(c.x, c.z + 3) - W.groundAt(c.x, c.z - 3);
            const l = Math.hypot(dx, dz) || 1;
            g.onProp(c, 12, { vel: new V3(-dx / l * 12, 0, -dz / l * 12) });
            window.__AF.knocked++;
        }
        // a car's panels torn off on the slope: a parked saloon, its doors, bonnet, boot and bumpers off
        const s = g.laneSpot(W.plan.nearestRoad(x, z, 100).edge, 0.5);
        const car = g.spawnCar('saloon', s.x, s.z, s.yaw, {});
        car.vel.set(3, 0, 2);
        for (const n of Object.keys(car.parts || {})) if (/door|bonnet|boot|bumper/.test(n)) { const p = car.parts[n]; p.gone = false; g.carFx.onPartLoose(car, p, null); p.gone = true; p.pivot.visible = false; }
        window.__AF.car = car;
        // a blast among props 30 m on
        g.destruction.blast(s.x + Math.sin(s.yaw) * 30, W.groundAt(s.x + Math.sin(s.yaw) * 30, s.z + Math.cos(s.yaw) * 30) + 0.5, s.z + Math.cos(s.yaw) * 30, 900, 9, { quiet: true });
    }, at);
    // (eight seconds of the game's time for everything to come to rest)
    await page.waitForFunction((t) => window.__NH.realTime > t, await page.evaluate(() => window.__NH.realTime + 8), { timeout: 900000 });
    const r = await page.evaluate(() => {
        const g = window.__NH, W = g.world, FP = window.__FP, V3 = g.camera.position.constructor;
        const out = { n: 0, bad: 0, rows: [] };
        const box = (obj) => { obj.updateMatrixWorld(true); const b = { min: new V3(1e9, 1e9, 1e9), max: new V3(-1e9, -1e9, -1e9) }; obj.traverse((m) => { if (!m.isMesh) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; for (let k = 0; k < 8; k++) { const v = new V3(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld); b.min.min(v); b.max.max(v); } }); return b; };
        // how far each thing's lowest point lies above what is under its box (float_probe.js gapOf)
        const check = (name, obj, still) => {
            const b = box(obj);
            const o = { base: b.min.y, ox: (b.min.x + b.max.x) / 2, oz: (b.min.z + b.max.z) / 2, cx: (b.min.x + b.max.x) / 2, cz: (b.min.z + b.max.z) / 2, ex: b.max.x - b.min.x, ez: b.max.z - b.min.z, top: b.max.y };
            const gp = FP.gapOf(o);
            out.n++;
            const bad = Math.min(gp.gapL, gp.gapD) > 0.3;
            if (bad) out.bad++;
            out.rows.push({ name, still, gap: +Math.min(gp.gapL, gp.gapD).toFixed(2), x: +o.cx.toFixed(1), z: +o.cz.toFixed(1) });
        };
        const m0 = (it) => it.mesh;
        for (const it of g.debris.items) {
            // a long thing: its two ends against the ground under each (the foot and the top)
            // (its length from its shape, whatever the game took it for)
            if (!m0(it).geometry.boundingBox) m0(it).geometry.computeBoundingBox();
            const bbh = m0(it).geometry.boundingBox.max.y - Math.max(0, m0(it).geometry.boundingBox.min.y);
            const m = it.mesh, u = new V3(0, 1, 0).applyQuaternion(m.quaternion), h = Math.max(it.height, bbh);
            const ends = [0, 0.5, 1].map((t) => { const p = m.position.clone().addScaledVector(u, h * t); return +(p.y - W.groundAt(p.x, p.z, p.y + 1)).toFixed(2); });
            check(`knocked-down prop (${it.prop.type})`, m, it.rest > 0);
            out.rows[out.rows.length - 1].ends = ends;
            // (lying or upside down with an end more than 0.45 m up: an end in the air)
            if (h > 1.2 && u.y < 0.6 && Math.max(...ends) > 0.45) { out.rows[out.rows.length - 1].endInAir = true; out.bad++; }
        }
        for (const l of g.carFx.loose) check('car part', l.o, !!l.rest);
        // the blast's chunks and the crash pieces lying on the road (instanced: each live one)
        const cf = g.crashFx;
        if (cf && cf.p) for (let i = 0; i < 96; i++) { const o = i * 14; if (cf.p[o + 11] <= 0) continue; const y = cf.p[o + 1], gy = W.groundAt(cf.p[o], cf.p[o + 2], y + 1); out.n++; if (y - gy > 0.3) { out.bad++; out.rows.push({ name: 'crash piece', gap: +(y - gy).toFixed(2) }); } }
        return out;
    });
    console.log(`[floating] after physics (Pinecrest hills): ${r.n} things at rest, ${r.bad} in the air`);
    for (const q of r.rows) console.log(`    ${q.name}${q.still ? '' : ' (still moving)'}: ${q.gap} m over the ground${q.ends ? `, foot / middle / top ${q.ends.join(' / ')} m` : ''}${q.endInAir ? ' END IN THE AIR' : ''}`);
    return r;
}
