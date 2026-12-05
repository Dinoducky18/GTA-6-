// Where the crimes happen, chosen by rule and never by coordinates or district names, so
// that the same code finds its places on any map built from the same kinds of content:
// a building is known by its facade style (what kind of place it is), by whether it has
// a shop front, by its size and by the road it faces.
//
//   stores      shop fronts, spread out over the map, each with a door on the pavement
//   banks       the largest shop-fronted buildings among the offices and towers
//   hardware    one shop per kind of area (centre, old town, housing, industry): petrol,
//               tools, lock picks
//   clothes     shops where the wardrobe can be changed
//   fences      doors of sheds and factories where stolen goods are bought
//   chop shops  the largest sheds, by a road wide enough to drive a car in
//   homes       one for each playable character, each in a different kind of area
//   meters      parking meters along kerbs with parking, beside shop fronts
//
// Stores, banks, hardware and clothes shops are found among the buildings as the land is
// built round the player (poll). Homes, fences and chop shops are chosen over the whole
// plan at the start, by the kind of lot (byRule): the plan knows every lot's kind without
// the land being built, the lot chosen is built once as data (no meshes) to find its
// building, and the same rule gives the same buildings in every game and after every
// load, wherever the player has been. Buildings are known by their id, which is the same
// each time their land is built.
//
// Every place is { x, z, y, out: {x, z} (unit vector from the wall to the street),
// box (the building), kind, name }.

import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { kindHere } from '../world/plan.js';
import { FAC } from '../world/styles.js';
import { ROAD_BY_ID, DISTRICTS, GRID } from '../world/plan.js';

export const ZONE = { OPEN: 0, CENTRE: 1, OLD: 2, RESIDENTIAL: 3, INDUSTRIAL: 4 };
const STYLE_ZONE = {
    [FAC.GLASS_BLUE]: 1, [FAC.GLASS_TEAL]: 1, [FAC.OFFICE]: 1, [FAC.DARK_GOLD]: 1, [FAC.CONCRETE]: 1, [FAC.HOTEL]: 1,
    [FAC.BRICK_RED]: 2, [FAC.BRICK_BROWN]: 2, [FAC.STUCCO]: 2,
    [FAC.HOUSE]: 3, [FAC.MODERN]: 3, [FAC.WOOD]: 3,
    [FAC.METAL_SHED]: 4, [FAC.FACTORY]: 4, [FAC.HANGAR]: 4,
    // the counties' own: houses and ranches, the shops among them, and the farms' sheds and barns
    [FAC.RANCH]: 3, [FAC.HOUSE_BRICK]: 3, [FAC.STRIP_MALL]: 3, [FAC.PETROL]: 3,
    [FAC.FARM_SHED]: 4, [FAC.BARN]: 4,
};
export const zoneOfBox = (b) => STYLE_ZONE[b.style] || 0;
// A shed or a works that a fence or a chop shop can be in (not a hangar of the airfield,
// not a one-off structure).
const isWorks = (b) => zoneOfBox(b) === ZONE.INDUSTRIAL && b.style !== FAC.HANGAR && (b.lot >= 0 || CITYMAP);      // (round 21: in another city the map's own sheds count too)

const CELL = 48;
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

// (the shops to rob are the town's real corner shops and pharmacies: data/chains.js, lettering only)
const STORE_NAMES = ['7-Eleven', 'Wawa', 'CVS Pharmacy', 'Walgreens', '7-Eleven', 'Wawa', 'Walgreens', 'CVS Pharmacy', '7-Eleven', 'Wawa', 'CVS Pharmacy', 'Walgreens', '7-Eleven', 'Wawa'];
const BANK_NAMES = ['Bayside Savings', 'Biscayne Trust Bank', 'First Brickell Bank'];
const HARDWARE_NAMES = ['Dockside Hardware and Fuel', 'Old Town Ironmongers and Fuel', 'Hillside Fuel and Tools', 'Rustbelt Tool and Fuel'];
const CLOTHES_NAMES = ['Threadbare', 'Pier Outfitters', 'Second Skin'];

export class Places {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.plan = game.world.plan;
        const C = game.world.content;
        this.src = C.boxes || []; this.seen = this.src.length;
        this.boxes = this.src.filter((b) => b.w > 3 && b.d > 3 && b.h - (b.bury || 0) > 2.4);
        // buildings by grid cell, to find the ones round a point
        this.grid = new Map();
        for (const b of this.boxes) { b._placed = true; this.index(b); }
        // the middle of each kind of area (weighted by floor area)
        this.centre = [0, 1, 2, 3, 4].map(() => ({ x: 0, z: 0, w: 0 }));
        for (const b of this.boxes) { const c = this.centre[zoneOfBox(b)], w = b.w * b.d; c.x += b.x * w; c.z += b.z * w; c.w += w; }
        for (const c of this.centre) if (c.w > 0) { c.x /= c.w; c.z /= c.w; }
        this.used = new Set();          // building ids already given a place
        this.stores = []; this.banks = []; this.hardware = []; this.clothes = []; this.fences = []; this.chops = []; this.homes = []; this.meters = [];
        // (by rule first: what it chooses must not depend on what happens to be built already)
        try { this.byRule(); } catch (e) { console.warn('places: could not choose homes, fences and chop shops by rule', e); }
        try { this.choose(); } catch (e) { console.warn('places: could not choose every place', e); }
    }

    index(b) {
        const i0 = Math.floor((b.x - b.w / 2) / CELL), i1 = Math.floor((b.x + b.w / 2) / CELL), j0 = Math.floor((b.z - b.d / 2) / CELL), j1 = Math.floor((b.z + b.d / 2) / CELL);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 8192 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(b); }
    }

    // A map that is built as the player approaches: buildings that were not there before
    // are taken in, and the same rules look among them for more shops, banks, fences and
    // the rest (never nearer to the ones there are than those rules allow). Returns the
    // new places (null: nothing new). Cheap when nothing has changed: two comparisons.
    // A district that arrives all at once is taken in a few hundred buildings a call
    // (`backlog` says there is more to come: the caller comes back the sooner).
    poll(most = 300) {
        const src = this.world.content.boxes || [];
        if (src === this.src && src.length === this.seen) { this.backlog = false; return null; }
        const fresh = [];
        let i = src === this.src ? this.seen : 0;
        for (const end = Math.min(src.length, i + most); i < end; i++) {
            const b = src[i];
            if (b._placed || !(b.w > 3 && b.d > 3 && b.h - (b.bury || 0) > 2.4)) continue;
            b._placed = true; this.boxes.push(b); this.index(b); fresh.push(b);
        }
        this.src = src; this.seen = i;
        this.backlog = i < src.length;
        if (!fresh.length) return null;
        let added = [];
        try { added = this.extend(fresh); } catch (e) { console.warn('places: could not extend', e); }
        return added.length ? added : null;
    }
    extend(fresh) {
        const added = [];
        const shops = fresh.filter((b) => b.flags & 1);
        const area = (b) => b.w * b.d;
        const take = (list, cand, n, apart, score, kind, names) => {
            const ok = cand.filter((b) => !list.some((p) => Math.hypot(p.box.x - b.x, p.box.z - b.z) < apart));
            const got = this.spread(ok, n, apart, score, kind, names, list.length);
            list.push(...got); added.push(...got);
        };
        take(this.banks, shops.filter((b) => zoneOfBox(b) === ZONE.CENTRE), 1, 1200, area, 'bank', BANK_NAMES);
        take(this.hardware, shops, 1, 900, (b) => hash(b.x + 1, b.z), 'hardware', HARDWARE_NAMES);
        take(this.clothes, shops, 1, 900, (b) => hash(b.x, b.z + 1), 'clothes', CLOTHES_NAMES);
        take(this.stores, shops, 10, 170, (b) => hash(b.x, b.z), 'store', STORE_NAMES);
        // (fences, chop shops and homes were chosen over the whole plan at the start: byRule)
        this.metersFor(shops);
        return added;
    }

    zoneAt(x, z) {
        // the kind of the nearest building within 60 m, or open land
        let best = 0, bd = 60 * 60;
        this.near(x, z, 60, (b) => { const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < bd && zoneOfBox(b)) { bd = d; best = zoneOfBox(b); } });
        return best;
    }
    // Far from buildings and off the street grid: the countryside.
    rural(x, z) {
        if (this.zoneAt(x, z) === ZONE.CENTRE || this.zoneAt(x, z) === ZONE.OLD) return false;
        let n = 0;
        this.near(x, z, 70, () => n++);
        return n <= 6;
    }

    near(x, z, r, fn) {
        const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
        const seen = this._seen || (this._seen = new Set());
        seen.clear();
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const a = this.grid.get(i * 8192 + j);
            if (!a) continue;
            for (const b of a) { if (seen.has(b)) continue; seen.add(b); fn(b); }
        }
    }

    // The building whose wall is nearest to (x, z) within r metres: { box, dist, nx, nz, px, pz }
    // (the point on the wall and the wall's outward normal).
    wallNear(x, z, r, want = null) {
        let best = null;
        this.near(x, z, r + 1, (b) => {
            if (want && !want(b)) return;
            const dx = x - b.x, dz = z - b.z, hx = b.w / 2, hz = b.d / 2;
            const qx = Math.max(-hx, Math.min(hx, dx)), qz = Math.max(-hz, Math.min(hz, dz));
            let ox = dx - qx, oz = dz - qz, d = Math.hypot(ox, oz), nx, nz, px = b.x + qx, pz = b.z + qz;
            if (d < 1e-6) {
                // inside the footprint: the nearest face
                const ex = hx - Math.abs(dx), ez = hz - Math.abs(dz);
                if (ex < ez) { nx = Math.sign(dx) || 1; nz = 0; px = b.x + nx * hx; pz = z; d = -ex; } else { nx = 0; nz = Math.sign(dz) || 1; px = x; pz = b.z + nz * hz; d = -ez; }
            } else if (Math.abs(ox) > Math.abs(oz)) { nx = Math.sign(ox); nz = 0; } else { nx = 0; nz = Math.sign(oz); }
            if (d < r && (!best || d < best.dist)) best = { box: b, dist: d, nx, nz, px, pz };
        });
        return best;
    }

    // The door of a building: the middle of the wall that faces the nearest road, on the
    // ground just outside it. null if there is no road near or the spot is walled in.
    // live false: by the plan only (the sea as it is on the map, nothing that stands
    // there now), so that a choice made by rule is the same whatever the weather or what
    // has been built round it.
    door(b, live = true) {
        if (b._door !== undefined) return b._door;
        b._door = null;
        const nr = this.plan.nearestRoad(b.x, b.z, Math.max(b.w, b.d) / 2 + 45);
        if (!nr) return null;
        // (round 23) in another city a building of the map may be turned (b.rot): the door is worked out in the building's own
        // frame and turned back, so that it is on its wall (it was put as if the building stood square, inside it or in the
        // next building: the Navy Yard's chop shop). Miami is worked out as before.
        const rot = CITYMAP ? b.rot || 0 : 0, rc = Math.cos(rot), rs = Math.sin(rot);
        const toW = (lx, lz) => [b.x + lx * rc + lz * rs, b.z - lx * rs + lz * rc];
        const wdx = nr.x - b.x, wdz = nr.z - b.z, dx = wdx * rc - wdz * rs, dz = wdx * rs + wdz * rc;
        let out, x, z;
        if (Math.abs(dx) / b.w > Math.abs(dz) / b.d) { out = { x: Math.sign(dx) || 1, z: 0 }; x = out.x * (b.w / 2 + 0.55); z = Math.max(-b.d / 2 + 1.2, Math.min(b.d / 2 - 1.2, dz)); }
        else { out = { x: 0, z: Math.sign(dz) || 1 }; z = out.z * (b.d / 2 + 0.55); x = Math.max(-b.w / 2 + 1.2, Math.min(b.w / 2 - 1.2, dx)); }
        // along the wall to a spot that is clear to stand on (in the building's frame)
        const ax = -out.z, az = out.x;
        if (rot) { const ox = out.x, oz = out.z; out = { x: ox * rc + oz * rs, z: -ox * rs + oz * rc }; }
        const cols = this.world.colliders, tidy = CITYMAP ? this.plan.tidy : null;
        for (const s of [0, 1.6, -1.6, 3.2, -3.2, 5, -5]) {
            const lx = x + ax * s, lz = z + az * s;
            if (Math.abs(lx) > b.w / 2 + 0.6 || Math.abs(lz) > b.d / 2 + 0.6) continue;
            const [tx, tz] = toW(lx, lz);
            // (a city: the spot and the way out to the street are not inside another building of the map)
            if (tidy && tidy.inMapBuilding && (tidy.inMapBuilding(tx + out.x * 0.7, tz + out.z * 0.7, 0, -0.1) || tidy.inMapBuilding(tx + out.x * 2.5, tz + out.z * 2.5, 0, -0.1))) continue;
            let clear = true;
            if (live) for (const c of cols.query(tx + out.x * 0.6, tz + out.z * 0.6, 1.6)) {
                if (c.parked) continue;
                if (Math.hypot(c.x - (tx + out.x * 0.6), c.z - (tz + out.z * 0.6)) < 0.9 + Math.min(c.r || 0.5, 0.8) && c.y1 - c.y0 > 0.6 && c.type === 1) { clear = false; break; }
            }
            if (!clear) continue;
            const y = this.world.groundAt(tx + out.x * 0.5, tz + out.z * 0.5, 500);
            if (y < (live ? this.world.waterLevelAt(tx, tz) : this.world.baseWaterLevelAt(tx, tz)) + 0.2) continue;
            b._door = { x: tx, z: tz, y, out, box: b, road: nr };
            return b._door;
        }
        return null;
    }

    place(b, kind, name, live = true) {
        const d = this.door(b, live);
        if (!d) return null;
        this.used.add(b.id);
        // (round 21) another city: a bank or a shop in a building the map names as one keeps its real name; the rest are named after the city or their district
        if (CITYMAP) {
            const real = b.shopName && ((kind === 'bank' && b.shopKind === 'bank') || (kind === 'store' && /^shop:(convenience|supermarket|chemist|alcohol|deli|general)|^pharmacy/.test(b.shopKind || '')) || (kind === 'hardware' && /^shop:(hardware|doityourself)/.test(b.shopKind || '')) || (kind === 'clothes' && /^shop:(clothes|fashion|boutique)/.test(b.shopKind || '')));
            const dn = () => { const di = this.world.plan.districtNear(b.x, b.z); return di === 255 ? CITY_DEF.name : DISTRICTS[di].name; };
            if (real) name = b.shopName;
            else if (kind === 'bank') name = [`First ${CITY_DEF.name} Bank`, `${CITY_DEF.name} Trust`, `${dn()} Savings`][this.banks.length % 3];
            else if (kind === 'chop') name = `${dn()} Breakers`;
        }
        return { x: d.x + d.out.x * 0.7, z: d.z + d.out.z * 0.7, y: d.y, out: d.out, wall: { x: d.x, z: d.z }, box: b, kind, name, yaw: Math.atan2(d.out.x, d.out.z) };
    }

    // Up to n of the candidates, each at least `apart` metres from the others, taken in
    // the order of `score` (highest first).
    spread(list, n, apart, score, kind, names, nameAt = 0) {
        const out = [];
        const sorted = list.filter((b) => !this.used.has(b.id)).map((b) => [score(b), b]).sort((a, b) => b[0] - a[0]);
        for (const [, b] of sorted) {
            if (out.length >= n) break;
            if (out.some((p) => Math.hypot(p.box.x - b.x, p.box.z - b.z) < apart)) continue;
            const p = this.place(b, kind, names ? names[(nameAt + out.length) % names.length] : '');
            if (p) out.push(p);
        }
        return out;
    }

    choose() {
        const shops = this.boxes.filter((b) => b.flags & 1);
        const byZone = (z) => this.boxes.filter((b) => zoneOfBox(b) === z);
        const area = (b) => b.w * b.d;
        const dist = (b, c) => Math.hypot(b.x - c.x, b.z - c.z);
        // banks: the biggest shop-fronted buildings among the towers (any big central building if none)
        let cand = shops.filter((b) => zoneOfBox(b) === ZONE.CENTRE);
        // (round 21, another city: the buildings the map names as banks first)
        if (CITYMAP) { const real = this.boxes.filter((b) => b.shopKind === 'bank' && b.w * b.d > 150); if (real.length >= 2) cand = real; }
        if (cand.length < 2) cand = byZone(ZONE.CENTRE);
        if (cand.length < 2) cand = shops;
        this.banks = this.spread(cand, 2, 350, area, 'bank', BANK_NAMES);
        // hardware and fuel: for each kind of area, the shop nearest its middle
        for (const z of [ZONE.INDUSTRIAL, ZONE.OLD, ZONE.RESIDENTIAL, ZONE.CENTRE]) {
            const c = this.centre[z];
            if (!c.w) continue;
            let list = shops.filter((b) => zoneOfBox(b) === z);
            if (!list.length) list = shops.length ? shops : byZone(z);
            const got = this.spread(list, 1, 0, (b) => -dist(b, c), 'hardware', [HARDWARE_NAMES[this.hardware.length % HARDWARE_NAMES.length]]);
            this.hardware.push(...got);
        }
        // clothes: shops in the centre, the old town and among the houses
        for (const z of [ZONE.CENTRE, ZONE.OLD, ZONE.RESIDENTIAL]) {
            const c = this.centre[z];
            if (!c.w) continue;
            const list = shops.filter((b) => zoneOfBox(b) === z || !this.centre[z].w);
            const got = this.spread(list.length ? list : shops, 1, 0, (b) => -Math.abs(dist(b, c) - 120), 'clothes', [CLOTHES_NAMES[this.clothes.length % CLOTHES_NAMES.length]]);
            this.clothes.push(...got);
        }
        // stores to rob: shop fronts spread over the map
        this.stores = this.spread(shops, 14, 170, (b) => hash(b.x, b.z), 'store', STORE_NAMES);
        this.metersFor(shops);
    }

    // Parking meters: along kerbs with parking, in front of shop fronts.
    metersFor(shops) {
        const seenEdge = this.meterEdges || (this.meterEdges = new Set());
        for (const b of shops) {
            if (this.meters.length >= 400) break;
            const d = this.door(b);
            if (!d || !d.road) continue;
            const e = d.road.edge, cls = ROAD_BY_ID[e.cls];
            if (!cls || !(cls.park > 0)) continue;
            const key = e.id * 4 + (d.out.x > 0 ? 0 : d.out.x < 0 ? 1 : d.out.z > 0 ? 2 : 3);
            if (seenEdge.has(key)) continue;
            seenEdge.add(key);
            // at the kerb, a little way along from the door
            const kerb = Math.max(0.6, Math.hypot(d.road.x - d.x, d.road.z - d.z) - cls.width / 2 - 0.35);
            const ax = -d.out.z, az = d.out.x;
            for (const s of [-4.5, 4.5]) {
                const x = d.x + d.out.x * kerb + ax * s, z = d.z + d.out.z * kerb + az * s;
                this.meters.push({ x, z, y: this.world.groundAt(x, z, 500), yaw: Math.atan2(d.out.x, d.out.z), broken: false });
            }
        }
    }

    // ------------------------------------------------------------------ by rule, over the whole plan
    // Homes (one per character, each in its own kind of area, the four over the three
    // counties), fences and chop shops (one per stretch of the map that has works or farms
    // in it). A lot is chosen by its kind and by where it lies (or a hash of its cell),
    // then its chunk is built as data to find the building. Never by list order, so the
    // same buildings in every game whatever has been built so far.
    byRule() {
        const C = this.world.content;
        if (!C.cellAt || !C.newChunk) return;
        const t0 = performance.now();
        // the lots, by kind (the plan's, nothing built; every other cell each way is plenty to choose from)
        const lots = new Map();
        for (let j = 0; j < GRID.nz - 1; j += 2) for (let i = 0; i < GRID.nx - 1; i += 2) {
            const r = C.cellAt(i, j);
            if (!r || r.w < 12 || r.d < 12) continue;
            let a = lots.get(r.kind); if (!a) lots.set(r.kind, a = []);
            a.push({ i, j, lot: r.lot, x: r.cx, z: r.cz, mx: r.mx ?? r.cx, mz: r.mz ?? r.cz, county: DISTRICTS[r.d0].county });
        }
        // (round 21) another city: its real districts have no lots; a few spots of each stand for them (every 400 m,
        // at most 16 a district), and a kind of place the city does not have is looked for in the kind most like it
        if (CITYMAP) {
            const plan = this.world.plan, M = plan.miami, n = new Map();
            if (M) for (let z = M.z0 + 200; z < M.z0 + M.h; z += 400) for (let x = M.x0 + 200; x < M.x0 + M.w; x += 400) {
                const d = plan.district(x, z); if (d === 255 || !DISTRICTS[d].miami) continue;
                const c = n.get(d) || 0; if (c >= 16) continue; n.set(d, c + 1);
                const k = DISTRICTS[d].kind; let a = lots.get(k); if (!a) lots.set(k, a = []);
                a.push({ i: Math.round(x / 400), j: Math.round(z / 400), lot: -1 - a.length, x, z, mx: x, mz: z, county: DISTRICTS[d].county, city: true });
            }
        }
        const of = (...kinds) => { let r = kinds.flatMap((k) => lots.get(k) || []); if (!r.length && CITYMAP) r = [...new Set(kinds.map(kindHere))].flatMap((k) => lots.get(k) || []); return r; };
        const mid = (list) => { let x = 0, z = 0; for (const l of list) { x += l.x; z += l.z; } return list.length ? { x: x / list.length, z: z / list.length } : null; };
        const tower = C.landmarks && C.landmarks.tower ? C.landmarks.tower : mid(of('downtown')) || { x: 0, z: 0 };
        const dist = (l, c) => Math.hypot(l.x - c.x, l.z - c.z);
        const area = (b) => b.w * b.d;
        // the buildings of a chunk, built here as data once (only what the rule asks for is built)
        const built = new Map(), CH = C.CHUNK || 200;
        const boxesIn = (ci, cj) => {
            const key = ci * 4096 + cj;
            let list = built.get(key);
            if (!list) {
                const ch = C.newChunk(ci, cj);
                for (let n = 0; n < 400 && !C.stepChunk(ch); n++);
                list = ch.boxes.filter((b) => b.w > 3 && b.d > 3 && b.h - (b.bury || 0) > 2.4);
                built.set(key, list);
            }
            return list;
        };
        // the kind and county of the lot a building stands on
        const lotKind = new Map();
        const lotOf = (lot) => {
            let k = lotKind.get(lot);
            if (k === undefined) { const r = lot >= 0 ? C.cellAt(lot % GRID.nx, Math.floor(lot / GRID.nx)) : null; k = r ? { kind: r.kind, county: DISTRICTS[r.d0].county } : null; lotKind.set(lot, k); }
            return k;
        };
        // Through the chunks of the lots given (in their order, at most `tries` chunks): the
        // first that has a building that `ok` accepts on a lot that `where` accepts, the best
        // by `score`. (Anywhere in the chunk: the counties' generators build a block's houses
        // from one of its cells.)
        const first = (cands, where, ok, score, kind, name, tries = 8) => {
            const seen = new Set();
            for (const l of cands) {
                const ci = Math.floor(l.mx / CH), cj = Math.floor(l.mz / CH), key = ci * 4096 + cj;
                if (seen.has(key)) continue;
                if (seen.size >= tries) break;
                seen.add(key);
                const list = boxesIn(ci, cj).filter((b) => !this.used.has(b.id) && ok(b) && (CITYMAP || where(lotOf(b.lot) || {}))).sort((a, b) => score(b) - score(a) || a.id - b.id);
                for (const b of list) { const p = this.place(b, kind, name, false); if (p) return p; }
            }
            return null;
        };
        const byDist = (list, c, far = false) => list.map((l) => [(far ? -1 : 1) * dist(l, c), l]).sort((a, b) => a[0] - b[0] || a[1].lot - b[1].lot).map((e) => e[1]);
        const house = (b) => area(b) < 500 && !(b.flags & 1);
        const homeOk = (z) => (b) => house(b) && zoneOfBox(b) === z;
        const old = of('old'), country = mid(of('town')) || mid(of('farm')) || tower;
        this.homes = [
            // a house in the inner suburbs (Brightwater County): the suburban lots nearest town
            first(byDist(of('suburb').filter((l) => l.county === 1), tower), (l) => l.kind === 'suburb' && l.county === 1, homeOk(ZONE.RESIDENTIAL), area, 'home', ''),
            // a flat in the old town: the old lots nearest its middle
            first(byDist(old, mid(old) || tower), (l) => l.kind === 'old', homeOk(ZONE.OLD), area, 'home', ''),
            // a villa far out: the hillside villas farthest from town
            first(byDist(of('villas'), tower, true), (l) => l.kind === 'villas', homeOk(ZONE.RESIDENTIAL), area, 'home', ''),
            // a cabin (Cedar Fork County): the farm and wood lots nearest the small town, a timber house first
            first(byDist(of('farm', 'woods').filter((l) => l.county === 2), country), (l) => (l.kind === 'farm' || l.kind === 'woods') && l.county === 2, homeOk(ZONE.RESIDENTIAL), (b) => (b.style === FAC.WOOD ? 1000 : 0) + area(b), 'home', '', 24),
        ];
        // (round 21) another city: a home the rule above found no place for (no farms, no villas there): a small
        // building in another kind of district, a different one for each, the far ones for the later homes
        if (CITYMAP) {
            const ALT = [['suburb', 'villas', 'blocks'], ['old', 'blocks', 'midtown'], ['villas', 'marina', 'blocks', 'old'], ['blocks', 'old', 'midtown', 'towers']];
            const small = (b) => area(b) < 900 && !(b.flags & 1);
            for (let i = 0; i < 4; i++) {
                if (this.homes[i]) continue;
                for (const k of ALT[i]) { const c = lots.get(k); if (!c || !c.length) continue; this.homes[i] = first(byDist(c, tower, i >= 2), () => true, small, area, 'home', '', 10); if (this.homes[i]) break; }
            }
        }
        // (anything the rule could not find: among the buildings there are, as before)
        for (let i = 0; i < 4; i++) if (!this.homes[i]) this.homes[i] = this.spread(this.boxes.filter((b) => house(b) && zoneOfBox(b) !== ZONE.CENTRE), 1, 0, (b) => hash(b.x + i, b.z), 'home', [''])[0] || null;
        // fences and chop shops: one in each square of `size` metres whose works and farm
        // lots have a building for it, the lot by a hash of its cell
        const regions = (list, size) => {
            const by = new Map();
            for (const l of list) { const k = Math.floor(l.x / size) * 4096 + Math.floor(l.z / size); let a = by.get(k); if (!a) by.set(k, a = []); a.push(l); }
            return [...by.keys()].sort((a, b) => a - b).map((k) => by.get(k).sort((a, b) => hash(b.i, b.j) - hash(a.i, a.j)));
        };
        const WORKS = ['docks', 'industry', 'foundry', 'port', 'farm', 'woods', 'quarry'], works = of(...WORKS), atWorks = (l) => WORKS.includes(l.kind);
        this.fences = [];
        for (const r of regions(works, 2600)) { const p = first(r, atWorks, (b) => isWorks(b) && area(b) < 900, (b) => hash(b.z, b.x), 'fence', 'The fence', 3); if (p) this.fences.push(p); }
        // (round 22, another city that has no small shed in its works districts, Las Vegas: a fence all the same, behind the
        // first small plain building of those districts, then of any district; a player must be able to sell what was taken)
        if (CITYMAP && !this.fences.length) {
            const plainSmall = (b) => area(b) < 1400 && !(b.flags & 1) && b.h - (b.bury || 0) < 14;
            for (const r of regions(works, 2600)) { const p = first(r, atWorks, plainSmall, (b) => hash(b.z, b.x), 'fence', 'The fence', 10); if (p) { this.fences.push(p); break; } }
            if (!this.fences.length) for (const r of regions([...lots.values()].flat(), 2600)) { const p = first(r, () => true, plainSmall, (b) => hash(b.z, b.x), 'fence', 'The fence', 6); if (p) { this.fences.push(p); break; } }
        }
        this.chops = [];
        const CHOP_NAMES = ['Rustbelt Breakers', 'Quayside Breakers', 'Breakers Yard', 'Cedar Salvage', 'Foundry Scrap', 'Northside Auto Parts'];
        for (const r of regions(works, 3400)) { const p = first(r, atWorks, (b) => isWorks(b) && area(b) >= 100, area, 'chop', CHOP_NAMES[this.chops.length % CHOP_NAMES.length], 3); if (p) this.chops.push(p); }
        this.ruleCost = { chunks: built.size, ms: Math.round(performance.now() - t0) };
    }

    // The home of character i (the same every time for the same map).
    home(i) { return this.homes[i] || this.homes.find((h) => h) || null; }
}
