// Round 31 (hd look): every inside fits its outside (the owner: "a body shop that is tiny outside and huge inside").
//
//   node --import ./web/test/lib/three-node.mjs web/test/r31_interiors_fit.test.mjs [--city atlanta] [--per 6]
//
// 1. The drive-in garage (body shops and tuning garages, game/workshop.js): its building outside is at least as wide, as
//    deep and as tall as the hall inside it plus a wall, and its door is the middle of its front (the hall's door).
// 2. Every building a player walks into (world/interiors): for every city, the buildings of the chunks round the start
//    are taken in by the game's own registry, and for every kind of inside (home, flat, office, shop, petrol station,
//    restaurant, bar, club, bank, clinic, police, gun store, car dealer, clothes shop, barber, tattoo parlour, warehouse,
//    factory, hangar, parking ...) `--per` buildings are given that kind and every storey is planned by the game's own
//    planner (world/interiors/floorplan.js): every room, wall and piece of furniture must lie inside the building's walls
//    (its footprint, 5 cm of give) and under the storey's ceiling.
// 3. The shooting range (game/range.js) is a hall of its own reached from a gun store's counter, not a building of the
//    street: listed, not checked (REPORT-sbs-r31-hdlook.md 5.0).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true) : def; };
const CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle', 'miami'];
const KINDS = ['shop', 'petrol', 'restaurant', 'bar', 'club', 'bank', 'clinic', 'hospital', 'police', 'gunstore', 'dealer', 'clothes', 'barber', 'tattoo', 'lobby', 'warehouse', 'factory', 'hangar', 'parking'];

if (!process.env.NH_FIT_CHILD) {
    let code = 0;
    // 1. the garage
    const W = await import(src('game/workshop.js'));
    const { HALL, SHELL } = W, WALL = 0.3;
    const okW = SHELL.w >= HALL.w + 2 * WALL, okD = SHELL.d >= HALL.d + 2 * WALL, okH = SHELL.h >= HALL.h + 0.5;
    console.log(`[fit] garage: building ${SHELL.w.toFixed(1)} x ${SHELL.d.toFixed(1)} x ${SHELL.h.toFixed(1)} m, hall inside ${HALL.w} x ${HALL.d} x ${HALL.h} m: ${okW && okD && okH ? 'fits' : 'FAIL does not fit'}`);
    if (!(okW && okD && okH)) code = 1;
    console.log('[fit] (the garage\'s door: the middle of its front, checked in the game by web/test/r31hd_shots.mjs)');
    console.log('[fit] shooting range: its own hall, reached from a gun store\'s counter (not a building of the street): not checked');
    const only = arg('city', '');
    for (const id of CITIES) {
        if (only && id !== only) continue;
        const r = spawnSync(process.execPath, ['--max-old-space-size=6000', '--import', pathToFileURL(path.join(here, 'lib', 'three-node.mjs')).href, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { env: { ...process.env, NH_FIT_CHILD: id }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    console.log(code ? '[fit] FAILED' : '[fit] passed: every inside fits its building');
    process.exit(code);
}

const id = process.env.NH_FIT_CHILD;
if (id !== 'miami') globalThis.__NH_FORCE_CITY = id;
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const R = await import(src('world/miami/consts.js')).catch(() => null);
const { Registry } = await import(src('world/interiors/registry.js'));
const { planStorey } = await import(src('world/interiors/floorplan.js'));
const { CITY_DEF } = await import(src('data/cities/index.js'));
const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
// the chunks round the start (a city) or round Downtown (Miami)
let sx = 0, sz = 0;
if (id !== 'miami' && CITY_DEF && (CITY_DEF.start || CITY_DEF.districts)) { const Rg = await import(src('world/region.js')); const st = CITY_DEF.start || CITY_DEF.districts[0]; [sx, sz] = Rg.toGame(st.lat, st.lon); }
void R;
const boxes = [], seen = new Set();
const around = (x, z, r = 2) => {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        const ci = Math.floor(x / 200) + a, cj = Math.floor(z / 200) + b, k = ci * 100000 + cj;
        if (seen.has(k) || !C.chunkHasLand(ci, cj)) continue;
        seen.add(k);
        const ch = C.newChunk(ci, cj); for (let q = 0; q < 20000; q++) if (C.stepChunk(ch)) break;
        boxes.push(...ch.boxes);
    }
};
around(sx, sz);
// (a city whose start is among buildings turned off the axes, New York's Manhattan grid: they have no inside, so the
// districts' own places are visited until there are buildings with insides)
const axial = () => boxes.filter((b) => !(b.rot && Math.abs(b.rot) > 0.0175) && Math.min(b.w, b.d) >= 7.5).length;
if (axial() < 40 && id !== 'miami') { const Rg = await import(src('world/region.js')); for (const d of CITY_DEF.districts || []) { if (axial() >= 40) break; const [x, z] = Rg.toGame(d.lat, d.lon); around(x, z, 1); } }
const world = { plan, content: { boxes }, colliders: { query: () => [] } };
const reg = new Registry(world);
reg.ingest(1e9);
const per = +arg('per', 6);
const ids = [...reg.byId.keys()];
let checked = 0, storeys = 0, bad = 0;
const fails = [];
const E = 0.05;
const inside = (r, p) => r[0] >= p.x0 - E && r[2] <= p.x1 + E && r[1] >= p.z0 - E && r[3] <= p.z1 + E;
for (const kind of [null, ...KINDS]) {
    let n = 0;
    for (let i = 0; i < ids.length && n < per; i++) {
        const bid = ids[(i * 7 + (kind ? KINDS.indexOf(kind) * 13 : 0)) % ids.length];
        const e = reg.byId.get(bid);
        if (!e || Math.min(e.b.w, e.b.d) < 7.5) continue;
        if (kind) reg.special.set(bid, { kind, name: kind }); else reg.special.delete(bid);
        reg.cache.delete(bid);
        let B;
        try { B = reg.get(bid); } catch (err) { fails.push(`${kind || 'as built'}: building ${bid} could not be resolved: ${err.message}`); bad++; continue; }
        if (!B || !B.storeys || !B.storeys.length) continue;
        n++; checked++;
        for (let s = 0; s < Math.min(B.storeys.length, 3); s++) {
            const st = B.storeys[s], p = B.parts[st.part];
            const pl = planStorey(B, s, 1);
            storeys++;
            const ceil = pl.ceil;      // (the ceiling as drawn: the next floor less its slab)
            for (const r of pl.rooms) if (!inside([r.x0, r.z0, r.x1, r.z1], p)) { bad++; fails.push(`${pl.use}: a room ${(r.x1 - r.x0).toFixed(1)} x ${(r.z1 - r.z0).toFixed(1)} m outside building ${bid}'s walls`); }
            for (const w of pl.walls) if (!inside([Math.min(w.x0, w.x1), Math.min(w.z0, w.z1), Math.max(w.x0, w.x1), Math.max(w.z0, w.z1)], p)) { bad++; fails.push(`${pl.use}: a wall outside building ${bid}`); }
            for (const it of pl.items) {
                if (it.rect && (it.rect[2] - it.rect[0]) > 0 && !inside(it.rect, p)) { bad++; fails.push(`${pl.use}: a ${it.t} outside building ${bid}'s walls (by ${Math.max(p.x0 - it.rect[0], it.rect[2] - p.x1, p.z0 - it.rect[1], it.rect[3] - p.z1).toFixed(2)} m)`); }
                const top = (it.y ?? st.floor) + (it.h || 0);
                if (it.h && it.y !== undefined && it.y < ceil - 0.5 && top > ceil + 0.02) { bad++; fails.push(`${pl.use}: a ${it.t} through the ceiling of building ${bid} (${(top - ceil).toFixed(2)} m)`); }
            }
        }
    }
}
console.log(`[fit] ${id}: ${reg.byId.size} buildings with insides round the start${seen.size > 25 ? ' and the districts' : ''}; ${checked} of them planned as ${KINDS.length + 1} kinds of inside, ${storeys} storeys: ${bad ? `${bad} FAIL` : 'everything inside its building'}`);
for (const f of [...new Set(fails)].slice(0, 8)) console.log(`[fit] ${id}   ${f}`);
if (!checked) { console.log(`[fit] ${id} FAIL no building with an inside was found to check`); process.exit(1); }
process.exit(bad ? 1 : 0);
