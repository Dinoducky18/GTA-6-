// Where a mission happens, chosen by rule and never by coordinates written in the code.
//
// A rule names the kind of place, and the resolver finds one on whatever map the game
// has built from its seed: a district by its kind (DISTRICTS[].kind: 'beach', 'docks',
// 'farm' ...) and county, then a lot round it by what the lot is (world.lotsNear: zone,
// land use, named place such as 'school' or 'sawmill'), then the kerb of the road in
// front of it. A rule can also ask for a place of the crime system (a bank, a chop shop,
// a fence: crime/places.js, found as the buildings stream in), one of the map's own spots
// (hospitals, gun shops, police, taxi ranks), a landmark, open water near the shore, or a
// point some distance from another point of the same mission.
//
//   rule = {
//     district: 'beach' | ['farm', 'woods'],  county: 0 | 1 | 2,
//     zone: 'centre' | 'old town' | 'residential' | 'industrial' | 'suburb' | 'farmland' | 'open',
//     landUse: 'field' | 'pasture' | 'forest' | 'garden' | 'park' | 'paved' | 'golf' | 'quarry' | 'yard' ...,
//     place: 'school' | 'park' | 'petrol' | 'church' | 'sawmill' | ...,   (a named one-off place)
//     crime: 'bank' | 'store' | 'chop' | 'fence' | 'hardware' | 'clothes',
//     spot: 'hospitals' | 'gunshops' | 'police' | 'taxi' | 'garages' | 'boats',
//     landmark: 'pier' | 'tower' | 'lookout' | ...,
//     from: 'start' | 'prev' | 'player' | <key of another resolved point>,  dist: [min, max],
//     water: true (a point on the water), road: 'lane' (in a lane) | 'kerb' (default) | 'none',
//     pick: n (which of the candidates; varies the place between missions)
//   }
// Every result is { x, z, yaw, y, edge?, t?, lot?, box?, place? }.

import { DISTRICTS, ROAD_BY_ID, kindHere } from '../../world/plan.js';
import { CITYMAP } from '../../core/city.js';
import { clamp } from '../../core/rng.js';
import { MINI, MINI_DISTRICT_MAP } from '../../core/edition.js';

// sbs-mini: on the island alone, a place named in another district kind or county is found in the island's
// own kind that is most like it (core/edition.js MINI_DISTRICT_MAP), in Meridian County
const miniKind = (k) => MINI_DISTRICT_MAP[k] || k;
function miniRule(rule) {
    if (!rule || typeof rule !== 'object' || rule.__mini) return rule;
    const r = { ...rule, __mini: true };
    if (r.district) r.district = Array.isArray(r.district) ? [...new Set(r.district.map(miniKind))] : miniKind(r.district);
    if (r.county !== undefined) r.county = 0;
    if (r.or) r.or = miniRule(r.or);
    return r;
}

// (round 21) another city: a rule's kinds of district become the kinds this city has (world/plan.js kindHere), and a
// county the city does not have is not asked for (what is found then is in the city itself)
let cityCounties = null;
function cityRule(rule) {
    if (!rule || typeof rule !== 'object' || rule.__city) return rule;
    if (!cityCounties) cityCounties = new Set(DISTRICTS.filter((d) => !d.off).map((d) => d.county));
    const r = { ...rule, __city: true };
    if (r.district) r.district = Array.isArray(r.district) ? [...new Set(r.district.map(kindHere))] : kindHere(r.district);
    if (r.county !== undefined && !cityCounties.has(r.county)) delete r.county;
    if (r.or) r.or = cityRule(r.or);
    return r;
}

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

export class Where {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.plan = game.world.plan;
    }

    // Districts that fit a rule, in a fixed order.
    districts(rule) {
        let kinds = rule.district ? [].concat(rule.district) : null;
        // (round 21) another city: only its own districts; a kind it does not have is the kind most like it, and a
        // county it does not have (no countryside round New York) is not asked for
        if (CITYMAP) {
            if (kinds) kinds = [...new Set(kinds.map(kindHere))];
            const here = DISTRICTS.filter((d) => !d.off);
            const county = rule.county !== undefined && here.some((d) => d.county === rule.county) ? rule.county : undefined;
            const list = here.filter((d) => (!kinds || kinds.includes(d.kind)) && (county === undefined || d.county === county));
            return list.length ? list : here.filter((d) => !kinds || kinds.includes(d.kind));
        }
        return DISTRICTS.filter((d) => (!kinds || kinds.includes(d.kind)) && (rule.county === undefined || d.county === rule.county) && (!MINI || d.id < 8));
    }

    // A point at the kerb (or in the lane) of the road nearest (x, z).
    kerb(x, z, mode = 'kerb', reach = 600) {
        const plan = this.plan, nr = plan.nearestRoad(x, z, reach);
        if (!nr) return null;
        if (mode === 'none') return { x, z, y: this.world.groundAt(x, z), yaw: 0, edge: nr.edge, t: nr.t };
        const e = nr.edge, cls = ROAD_BY_ID[e.cls], A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const t = clamp(nr.t, 0.25, 0.75);
        const off = mode === 'lane' ? (cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5) : cls.width / 2 - (cls.park > 0 ? 1.2 : 1.6);
        const px = A.x + (B.x - A.x) * t - dz * off, pz = A.z + (B.z - A.z) * t + dx * off;
        return { x: px, z: pz, y: plan.edgeHeight(e, t), yaw: Math.atan2(dx, dz), edge: e, t };
    }

    // Open water within reach of (x, z), clear of the land on every side.
    water(x, z, reach = 700) {
        const plan = this.plan;
        for (let r = 30; r < reach; r += 15) {
            for (let a = 0; a < 16; a++) {
                const px = x + Math.cos(a * 0.3927) * r, pz = z + Math.sin(a * 0.3927) * r;
                const ok = (u, v) => plan.heightAt(u, v) < -1.6;
                if (ok(px, pz) && ok(px + 8, pz) && ok(px - 8, pz) && ok(px, pz + 8) && ok(px, pz - 8)) return { x: px, z: pz, y: 0, yaw: Math.atan2(px - x, pz - z), water: true };
            }
        }
        return null;
    }

    // The anchor of a rule: where to look round.
    anchor(rule, ctx, key) {
        const P = this.game.playerPos();
        if (rule.from) {
            const base = rule.from === 'player' ? { x: P.x, z: P.z } : rule.from === 'prev' ? ctx.prev : ctx.points[rule.from] || ctx.points.start;
            if (!base) return null;
            const [lo, hi] = rule.dist || [150, 400];
            // a few directions, the first one whose distance by road is reasonable
            const a0 = hash(key) * Math.PI * 2;
            for (let k = 0; k < 10; k++) {
                const a = a0 + k * 2.4, r = lo + (hi - lo) * hash(key + k);
                const x = base.x + Math.cos(a) * r, z = base.z + Math.sin(a) * r;
                const d = this.world.describe(x, z);
                if (d.water && !rule.water) continue;
                if (rule.county !== undefined && d.county !== rule.county) continue;
                return { x, z };
            }
            return { x: base.x, z: base.z };
        }
        const ds = this.districts(rule);
        if (!ds.length) return null;
        const d = ds[Math.floor(hash(key + ':d') * ds.length) % ds.length];
        return { x: d.seed[0], z: d.seed[1], district: d };
    }

    // Resolve a rule. key names the point (the same key gives the same point: callers
    // keep the answer). ctx: { points: { start, ... }, prev }. Returns null if nothing
    // fits yet (a crime place whose building has not been built: ask again later).
    resolve(rule, ctx = { points: {} }, key = 'p') {
        if (!rule) return null;
        if (MINI) rule = miniRule(rule);
        if (CITYMAP) rule = cityRule(rule);
        const g = this.game, C = this.world.content;
        if (rule.x !== undefined && rule.z !== undefined) return { x: rule.x, z: rule.z, y: this.world.groundAt(rule.x, rule.z), yaw: rule.yaw || 0 };
        if (rule.same) return (rule.same === 'prev' ? ctx.prev : ctx.points[rule.same]) || null;
        const anchor = this.anchor(rule, ctx, key);
        if (rule.landmark) {
            const L = C.landmarks && C.landmarks[rule.landmark];
            if (!L) return null;
            const x = L.x ?? (L.x0 + L.x1) / 2, z = L.z ?? (L.z0 + L.z1) / 2;
            if (rule.water) return this.water(x, z);
            return this.kerb(x, z, rule.road || 'kerb');
        }
        if (rule.spot) {
            const list = (C.spots && C.spots[rule.spot]) || [];
            const a = anchor || g.playerPos();
            let best = null, bd = 1e18;
            for (const s of list) { const d = (s.x - a.x) ** 2 + (s.z - a.z) ** 2; if (d < bd) { bd = d; best = s; } }
            if (!best) return null;
            if (rule.water) return this.water(best.x, best.z);
            return { x: best.x, z: best.z, y: this.world.groundAt(best.x, best.z), yaw: best.yaw || 0, name: best.name };
        }
        if (rule.crime) {
            const P = g.crimes && g.crimes.places;
            const list = P ? { bank: P.banks, store: P.stores, chop: P.chops, fence: P.fences, hardware: P.hardware, clothes: P.clothes }[rule.crime] || [] : [];
            const a = anchor || g.playerPos();
            let best = null, bd = 1e18;
            for (const s of list) {
                if (rule.county !== undefined && this.world.countyAt(s.x, s.z) !== rule.county) continue;
                const d = (s.x - a.x) ** 2 + (s.z - a.z) ** 2;
                if (d < bd) { bd = d; best = s; }
            }
            if (!best) return null;
            const m = best.marker || best;
            return { x: best.x + (best.out ? best.out.x * 1.5 : 0), z: best.z + (best.out ? best.out.z * 1.5 : 0), y: this.world.groundAt(best.x, best.z), yaw: best.out ? Math.atan2(-best.out.x, -best.out.z) : 0, place: best, box: best.box, name: best.name, door: { x: m.x, z: m.z } };
        }
        if (!anchor) return null;
        if (rule.water) return this.water(anchor.x, anchor.z, 1400);
        let x = anchor.x, z = anchor.z, lot = null;
        if (rule.zone || rule.landUse || rule.place || rule.district) {
            const pred = (l) => (!rule.zone || l.zone === rule.zone) && (!rule.landUse || l.landUse === rule.landUse) && (!rule.place || l.place === rule.place)
                && (!rule.district || [].concat(rule.district).includes(l.kind)) && (rule.county === undefined || l.county === rule.county)
                && !!(l.roads.north || l.roads.south || l.roads.east || l.roads.west);
            const lots = this.world.lotsNear(anchor.x, anchor.z, rule.reach || 700, pred, 40);
            if (lots.length) {
                const i = rule.pick !== undefined ? rule.pick % lots.length : Math.floor(hash(key + ':l') * Math.min(lots.length, 12));
                lot = lots[i];
                x = lot.x; z = lot.z;
            }
        }
        const k = this.kerb(x, z, rule.road || 'kerb') || this.kerb(x, z, rule.road || 'kerb', 2500);
        if (!k) return null;
        if (lot) { k.lot = lot.lot; k.lotX = lot.x; k.lotZ = lot.z; }
        return k;
    }
}

export { hash };
