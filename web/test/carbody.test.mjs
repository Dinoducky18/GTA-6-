// The car catalogue and the body generator, checked without a browser:
//
//   node --import ./web/test/lib/three-node.mjs web/test/carbody.test.mjs [all]
//
// For every model (or one in five without `all`): the full, mid and far bodies grow
// without an error or a NaN, every triangle has a normal, the panels that the damage
// code and the soft-body solver know by name are there, doors have hinges, handles and
// sills, seats and steering wheel are inside the body, the interaction points exist, and
// the metadata (year, manufacturer, tier, security level) is complete. For some: the body
// survives the trip from the worker (packed, cloned, unpacked) and its welded form is a
// valid indexed mesh. Also: the wheel designs, and the size of the catalogue.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(path.resolve(here, '..', 'src', 'vehicles', f)).href);
const { buildBody, wholeBody, dropBody, adoptBody, isBuilt, hasDoors } = await imp('carbody.js');
const { PROFILES, VARIANTS, SERVICE } = await imp('carprofiles.js');
const { VEHICLE_META, TIERS } = await imp('vehiclemeta.js');
const { INTERIOR } = await imp('carinterior.js');
const { buildWheel, buildCaliper, buildSuspension, RIM_DESIGNS } = await imp('wheels.js');
const { packModel, unpackModel } = await imp('carpack.js');
const { answer } = await imp('carworker.js');
const { BIKE_LIST } = await imp('bikemodel.js');

const all = process.argv.includes('all');
const problems = [];
const bad = (id, what) => { problems.push(`${id}: ${what}`); };
const finite = (g, id, what) => {
    for (const k of ['position', 'normal']) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad(id, `${what}: ${k} is not a number at ${i}`); return false; } }
    return true;
};
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

const ids = Object.keys(PROFILES);
let checked = 0, maxFull = 0, sumFull = 0, sumMid = 0, sumFar = 0;
const t0 = Date.now();
ids.forEach((id, n) => {
    if (!all && n % 5 !== 0 && !['saloon', 'p911', 'beetle', 'gclass', 'bus', 'tractor', 'cobra', 'semi'].includes(id)) return;
    const P = PROFILES[id];
    let full, mid, far;
    try { full = buildBody(id, 0); mid = buildBody(id, 1); far = buildBody(id, 2); } catch (e) { bad(id, 'does not grow: ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); return; }
    checked++;
    let nFull = tris(full.geometry);
    finite(full.geometry, id, 'shell'); finite(mid.geometry, id, 'mid'); finite(far.geometry, id, 'far');
    for (const [name, p] of Object.entries(full.parts)) { finite(p.geometry, id, name); nFull += tris(p.geometry); if (p.geometry.userData.skinVerts === undefined) bad(id, `${name} has no skin count`); }
    maxFull = Math.max(maxFull, nFull); sumFull += nFull; sumMid += tris(mid.geometry); sumFar += tris(far.geometry);
    // (round 27) a car with its own body definition (carbodydef.js) has the denser grid: its budget is higher
    // (round 28) a double-decker (deck2: the Routemaster) has a second row of windows, seats and stairs: 40,000
    const budget = PROFILES[id].body ? 50000 : PROFILES[id].deck2 ? 40000 : 34000;
    if (nFull > budget) bad(id, `full body is ${nFull} triangles (budget ${budget})`);
    if (tris(mid.geometry) > 6500) bad(id, `mid body is ${tris(mid.geometry)} triangles`);
    if (tris(far.geometry) > 700) bad(id, `far body is ${tris(far.geometry)} triangles`);
    // panels by the names the rest of the game uses
    for (const name of ['bumperF', 'bumperR']) if (!full.parts[name]) bad(id, `no ${name}`);
    const nd = full.shape.doors.length;
    if (hasDoors(id) !== nd > 0) bad(id, 'hasDoors disagrees with the body');
    if (nd >= 1) for (const name of ['doorFL', 'doorFR']) {
        const d = full.parts[name];
        if (!d) { bad(id, `no ${name}`); continue; }
        if (!d.hinge || !d.handle || !d.axis || !(d.max > 0.5)) bad(id, `${name} lacks hinge, handle or opening angle`);
        if (!(d.sill > 0.1 && d.sill < 1.6)) bad(id, `${name} sill at ${d.sill}`);
        if (Math.abs(d.handle[0]) > P.W / 2 + 0.3 || Math.abs(d.handle[0]) < 0.3) bad(id, `${name} handle at x ${d.handle[0].toFixed(2)}`);
    }
    if (nd >= 2 && !P.cab4) for (const name of ['doorRL', 'doorRR']) if (!full.parts[name]) bad(id, `no ${name}`);
    // people: seats and wheel inside the body, the points the theft code reads
    const s = full.seats[0], w = full.steer, pts = full.points;
    if (!(Math.abs(s.x) < P.W / 2 - 0.15 && s.y > 0.2 && s.y < P.H)) bad(id, `driver's seat at ${s.x.toFixed(2)}, ${s.y.toFixed(2)}`);
    if (!(w.y > s.y && w.y < P.H + 0.4 && w.z > s.z)) bad(id, 'steering wheel is not ahead of and above the seat');
    for (const k of ['seats', 'eye', 'wheel', 'column', 'gearLever', 'handbrake', 'pedals', 'kneePanel']) if (!pts || !pts[k]) bad(id, `no point ${k}`);
    if (pts && !pts.ignition && !pts.startButton) bad(id, 'neither a key cylinder nor a start button');
    if (nd >= 1 && pts && !(pts.doorHandle && pts.windowDriver && pts.doors && pts.doors.fl && pts.doors.fr)) bad(id, 'no door points (doorHandle, windowDriver, doors.fl / fr)');
    if (nd >= 1 && pts && (P.securityLevel <= 2) !== !!pts.doorLock) bad(id, 'door lock does not match the security level');
    if (pts && (P.securityLevel <= 2) !== !!pts.ignition) bad(id, 'ignition does not match the security level');
    // (round 28) a car whose instruments are a screen (or none, or a dial face drawn in place) has no needles to turn
    const needles = !INTERIOR[id] || INTERIOR[id].cluster === 'dials2';
    for (const k of needles ? ['steer', 'speed', 'revs', 'columnCover', 'kneePanel'] : ['steer', 'columnCover', 'kneePanel']) if (!full.moving || !full.moving[k]) bad(id, `no moving piece ${k}`);
    if (full.wheels.length !== 4) bad(id, 'not four wheels');
    if (!full.lamps.some((l) => l.kind === 1) && !P.tractor) bad(id, 'no headlamp');
    if (!full.lamps.some((l) => l.kind === 2)) bad(id, 'no tail lamp');
    // metadata
    const M = VEHICLE_META[id];
    if (!M || !(M.year > 1900) || !M.manufacturer || !TIERS.includes(M.tier) || !(M.securityLevel >= 1 && M.securityLevel <= 4)) bad(id, 'metadata incomplete: ' + JSON.stringify(M));
    // the trip from the worker
    if (checked % 6 === 1) {
        dropBody(id, 0);
        const packed = answer({ id, lod: 0, whole: true });
        const copy = structuredClone(packed.data);
        const { model, whole } = unpackModel(copy);
        adoptBody(id, 0, model, whole);
        if (!isBuilt(id, 0)) bad(id, 'adopted body is not kept');
        let n2 = tris(model.geometry);
        for (const p of Object.values(model.parts)) n2 += tris(p.geometry);
        if (n2 !== nFull) bad(id, `after the worker trip ${n2} triangles, before ${nFull}`);
        const g = whole.geometry, ix = g.index.array, nv = g.attributes.position.count;
        let ok = true;
        for (let i = 0; i < ix.length; i++) if (ix[i] >= nv) ok = false;
        if (!ok) bad(id, 'welded body has an index out of range');
        // (the near body of traffic leaves out what cannot be seen from outside: a fifth to a third)
        if (!(g.index.count / 3 <= nFull && g.index.count / 3 > nFull * 0.55)) bad(id, `welded body has ${g.index.count / 3} triangles, the panels ${nFull}`);
        if (nv > nFull * 3 * 0.75) bad(id, `welding kept ${nv} of ${nFull * 3} vertices`);
        if (!model.profile || !model.shape || typeof model.shape.top !== 'function') bad(id, 'adopted body lost its profile or shape');
        void wholeBody;
    }
});
console.log(`[carbody] ${checked} of ${ids.length} models grown in ${((Date.now() - t0) / 1000).toFixed(1)} s; triangles: full ${Math.round(sumFull / checked)} on average (most ${maxFull}), mid ${Math.round(sumMid / checked)}, far ${Math.round(sumFar / checked)}`);

// wheels
let wn = 0;
for (const rim of RIM_DESIGNS) for (const d of [0, 1, 2]) {
    const g = buildWheel(0.34, 0.24, rim, 0xc8ccd0, d);
    finite(g, 'wheel ' + rim, 'detail ' + d);
    if (d === 0 && (tris(g) < 900 || tris(g) > 6500)) bad('wheel ' + rim, `${tris(g)} triangles`);
    wn++;
}
finite(buildWheel(0.34, 0.24, 'five', 0xc8ccd0, 0, true), 'wheel', 'burst');
finite(buildCaliper(0.34, 0.24), 'caliper', '');
finite(buildSuspension(0.34, 0.24, { front: true, driven: true }), 'suspension', '');
if (RIM_DESIGNS.length < 12) bad('wheels', `only ${RIM_DESIGNS.length} designs`);
console.log(`[carbody] ${RIM_DESIGNS.length} wheel designs, ${wn} wheels built`);

// the catalogue
const total = Object.keys(VEHICLE_META).length;
const byTier = {};
for (const m of Object.values(VEHICLE_META)) byTier[m.tier] = (byTier[m.tier] || 0) + 1;
console.log(`[carbody] catalogue: ${ids.length} cars, trucks, buses and tractors, ${Object.keys(BIKE_LIST).length} motorbikes, ${total} vehicles in all; by tier ${JSON.stringify(byTier)}`);
if (total < 120) bad('catalogue', `only ${total} entries`);
for (const b of Object.keys(BIKE_LIST)) if (!VEHICLE_META[b]) bad(b, 'motorbike without metadata');
for (const [k, list] of Object.entries(VARIANTS)) for (const id of list) if (!PROFILES[id]) bad('VARIANTS.' + k, `unknown model ${id}`);
for (const id of SERVICE) if (!PROFILES[id]) bad('SERVICE', `unknown model ${id}`);
const unused = ids.filter((id) => !Object.values(VARIANTS).flat().includes(id) && !SERVICE.includes(id) && !['police', 'taxi', 'policesuv', 'swat', 'mf135'].includes(id));
if (unused.length) console.log(`[carbody] never in traffic or parked: ${unused.join(', ')}`);

if (problems.length) { console.error(`[carbody] FAILED (${problems.length})`); for (const p of problems.slice(0, 40)) console.error('  - ' + p); process.exit(1); }
console.log('[carbody] all checks pass');
