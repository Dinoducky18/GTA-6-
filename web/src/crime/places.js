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
// Every place is { x, z, y, out: {x, z} (unit vector from the wall to the street),
// box (the building), kind, name }.

import { FAC } from '../world/styles.js';
import { ROAD_BY_ID } from '../world/plan.js';

export const ZONE = { OPEN: 0, CENTRE: 1, OLD: 2, RESIDENTIAL: 3, INDUSTRIAL: 4 };
const STYLE_ZONE = {
    [FAC.GLASS_BLUE]: 1, [FAC.GLASS_TEAL]: 1, [FAC.OFFICE]: 1, [FAC.DARK_GOLD]: 1, [FAC.CONCRETE]: 1, [FAC.HOTEL]: 1,
    [FAC.BRICK_RED]: 2, [FAC.BRICK_BROWN]: 2, [FAC.STUCCO]: 2,
    [FAC.HOUSE]: 3, [FAC.MODERN]: 3, [FAC.WOOD]: 3,
    [FAC.METAL_SHED]: 4, [FAC.FACTORY]: 4, [FAC.HANGAR]: 4,
};
export const zoneOfBox = (b) => STYLE_ZONE[b.style] || 0;

const CELL = 48;
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

const STORE_NAMES = ['Corner Market', 'Night Owl Grocery', 'Harbor Liquor', 'Quay Convenience', 'Sunny Mart', 'Pier Pharmacy', 'Lucky Seven', 'Meridian News', 'Dockside Deli', 'Golden Gull', 'Tide Electronics', 'Anchor Jewellers', 'Bay Tobacco', 'Seaview Market'];
const BANK_NAMES = ['Meridian Savings', 'Harbor Trust Bank', 'First Island Bank'];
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
        this.used = new Set();
        this.stores = []; this.banks = []; this.hardware = []; this.clothes = []; this.fences = []; this.chops = []; this.homes = []; this.meters = [];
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
        const shops = fresh.filter((b) => b.flags & 1), ind = fresh.filter((b) => zoneOfBox(b) === ZONE.INDUSTRIAL);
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
        take(this.fences, ind.filter((b) => area(b) < 900), 1, 1200, (b) => hash(b.z, b.x), 'fence', ['The fence']);
        take(this.chops, ind, 1, 1500, area, 'chop', ['Breakers Yard']);
        for (let i = 0; i < 4; i++) if (!this.homes[i]) { const h = this.spread(fresh.filter((b) => area(b) < 500 && !(b.flags & 1) && zoneOfBox(b) !== ZONE.CENTRE), 1, 0, (b) => hash(b.x + i, b.z), 'home', [''])[0]; if (h) this.homes[i] = h; }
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
    door(b) {
        if (b._door !== undefined) return b._door;
        b._door = null;
        const nr = this.plan.nearestRoad(b.x, b.z, Math.max(b.w, b.d) / 2 + 45);
        if (!nr) return null;
        const dx = nr.x - b.x, dz = nr.z - b.z;
        let out, x, z;
        if (Math.abs(dx) / b.w > Math.abs(dz) / b.d) { out = { x: Math.sign(dx) || 1, z: 0 }; x = b.x + out.x * (b.w / 2 + 0.55); z = b.z + Math.max(-b.d / 2 + 1.2, Math.min(b.d / 2 - 1.2, dz)); }
        else { out = { x: 0, z: Math.sign(dz) || 1 }; z = b.z + out.z * (b.d / 2 + 0.55); x = b.x + Math.max(-b.w / 2 + 1.2, Math.min(b.w / 2 - 1.2, dx)); }
        // along the wall to a spot that is clear to stand on
        const ax = -out.z, az = out.x;
        const cols = this.world.colliders;
        for (const s of [0, 1.6, -1.6, 3.2, -3.2, 5, -5]) {
            const tx = x + ax * s, tz = z + az * s;
            if (Math.abs(tx - b.x) > b.w / 2 + 0.6 || Math.abs(tz - b.z) > b.d / 2 + 0.6) continue;
            let clear = true;
            for (const c of cols.query(tx + out.x * 0.6, tz + out.z * 0.6, 1.6)) {
                if (c.parked) continue;
                if (Math.hypot(c.x - (tx + out.x * 0.6), c.z - (tz + out.z * 0.6)) < 0.9 + Math.min(c.r || 0.5, 0.8) && c.y1 - c.y0 > 0.6 && c.type === 1) { clear = false; break; }
            }
            if (!clear) continue;
            const y = this.world.groundAt(tx + out.x * 0.5, tz + out.z * 0.5, 500);
            if (y < this.world.waterLevelAt(tx, tz) + 0.2) continue;
            b._door = { x: tx, z: tz, y, out, box: b, road: nr };
            return b._door;
        }
        return null;
    }

    place(b, kind, name) {
        const d = this.door(b);
        if (!d) return null;
        this.used.add(b);
        return { x: d.x + d.out.x * 0.7, z: d.z + d.out.z * 0.7, y: d.y, out: d.out, wall: { x: d.x, z: d.z }, box: b, kind, name, yaw: Math.atan2(d.out.x, d.out.z) };
    }

    // Up to n of the candidates, each at least `apart` metres from the others, taken in
    // the order of `score` (highest first).
    spread(list, n, apart, score, kind, names, nameAt = 0) {
        const out = [];
        const sorted = list.filter((b) => !this.used.has(b)).map((b) => [score(b), b]).sort((a, b) => b[0] - a[0]);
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
        // fences: back doors of sheds and factories, away from the middle of town
        const ind = byZone(ZONE.INDUSTRIAL);
        const town = this.centre[ZONE.CENTRE].w ? this.centre[ZONE.CENTRE] : this.centre[ZONE.OLD];
        this.fences = this.spread(ind.length ? ind.filter((b) => area(b) < 900) : this.boxes, 2, 500, (b) => hash(b.z, b.x) + Math.min(1, dist(b, town) / 800), 'fence', ['The fence', 'The fence']);
        // chop shops: the largest sheds
        this.chops = this.spread(ind.length ? ind : this.boxes, 2, 600, area, 'chop', ['Rustbelt Breakers', 'Quayside Breakers']);
        // homes: each in a different kind of area
        const pickHome = (list, score) => this.spread(list.filter((b) => area(b) < 500 && !(b.flags & 1)), 1, 0, score, 'home', [''])[0] || null;
        const res = byZone(ZONE.RESIDENTIAL), old = byZone(ZONE.OLD), cabins = this.boxes.filter((b) => b.style === FAC.WOOD);
        const far = (b) => dist(b, town);
        this.homes = [
            pickHome(res.length ? res : this.boxes, (b) => -Math.abs(far(b) - 420)),           // a house in the inner suburbs
            pickHome(old.length ? old : this.boxes, (b) => -dist(b, this.centre[ZONE.OLD])),    // a flat in the old town
            pickHome(res.length ? res : this.boxes, far),                                       // a villa far out
            pickHome(cabins.length ? cabins : ind.length ? ind : this.boxes, (b) => (cabins.length ? far(b) : -dist(b, this.centre[ZONE.INDUSTRIAL]))),   // a cabin, or a room by the works
        ];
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

    // The home of character i (the same every time for the same map).
    home(i) { return this.homes[i] || this.homes.find((h) => h) || null; }
}
