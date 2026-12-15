// What stands on the land: buildings block by block in the manner of each district,
// street furniture along every pavement, trees, parked cars, signs, and the places
// where the landmarks and the things to do are. The city's districts are built here;
// the suburbs, the farmland, the small town and the rest are in lots_county.js.
//
// populate() does not build the land. It returns the static content (the landmarks, the
// park, the airfield, the places for things to do: always there) and the means to build
// any 200 m chunk of the land when it is wanted: newChunk, stepChunk, plantChunk. Every cell
// and every street draws its own random numbers, so a region comes out the same each
// time it is built, whatever was built before it.

import { P as KP } from './kit/names.js';
import { Rng, mulberry32, hash2, fbm2, clamp, lerp } from '../core/rng.js';
import { D, DISTRICTS, GRID, ROAD_BY_ID, ROAD, PARK, LAKE, RUNWAY, AIRFIELD_PAD, WORLD, HM_NX, HM_NZ, QUARRY, HARLOW_LAKE, NO_TREES, inNoTrees } from './plan.js';
import { FAC } from './styles.js';
import { hh1, seedKey, facePoint } from './interiors/layout.js';
import { hash3 } from '../core/rng.js';
import { SHOPS, LOCAL, HOTELS, FIRMS, ROADSIDE, PLACE_SIGNS, SPANISH } from '../data/brands.js';
import { countyGenerators, cropOf } from './lots_county.js';
import { districtGenerators } from './districts/index.js';
import { swampGenerators } from './everglades/content.js';
import { SWAMP_KINDS } from './plan.js';
import { KEYS_SIGNS } from './districts/keys.js';

import { miamiChunk } from './miami/build.js';
import { CITYMAP } from '../core/city.js';
import { treeHere } from './cities/biome.js';
import { CITY_WORLD } from './cities/index.js';
import { citySpots } from './cities/spots.js';
import { CITY_DEF } from '../data/cities/index.js';
import { toGame as regionToGame } from './miami/consts.js';
import { makeRoadside } from './roadside.js';
import { MINI, POTATO } from '../core/edition.js';
import { LC as MLC } from './miami/region.js';
import { makeTidy } from './tidy.js';
import { makeKeepOff, treeR, PROP_R, PROP_PLANT } from './keepoff.js';
import { inMiami as inRegion } from './miami/consts.js';
export const SIGN_NAMES = [...SHOPS, ...LOCAL, ...HOTELS, ...FIRMS, ...ROADSIDE, ...PLACE_SIGNS, ...KEYS_SIGNS];
const SIGN_SHOP0 = 0, SIGN_SHOPN = SHOPS.length + LOCAL.length;
const SIGN_HOTEL0 = SIGN_SHOPN, SIGN_FIRM0 = SIGN_HOTEL0 + HOTELS.length;

export const TREE = { BROAD: 0, PINE: 1, PALM: 2, CYPRESS: 3, CACTUS: 4, MANGROVE: 5, BALDCYPRESS: 6, SABAL: 7, LIVEOAK: 8 };
// trees that stand in the water (the swamp's): they grow where the ground is under it
export const WET_TREES = new Set([TREE.MANGROVE, TREE.BALDCYPRESS]);
export const PROP = { LAMP: 0, BENCH: 1, BIN: 2, HYDRANT: 3, BUSSTOP: 4, MAILBOX: 5, UMBRELLA: 6, LIFEGUARD: 7, BOLLARD: 8, CONE: 9, BARRIER: 10, TLIGHT: 11, BILLBOARD: 12, PHONE: 13, TURBINE: 14, WINDSOCK: 15, RLIGHT: 16, UPOLE: 17, WIRE: 18, HSIGN: 19,
    // (round 28, world) the shop fronts' own street furniture (lots.js shopDress, props.js)
    ASIGN: 20, PLANTER: 21, NEWSBOX: 22, BIKERACK: 23, CAFESET: 24, PRODUCE: 25, ICECHEST: 26, BARBERPOLE: 27,
    // (round 30, buildings: the fuller streets of Light and Full, lots.js dress30) an iron tree-pit grate, a parking meter
    TREEPIT: 28, METER: 29 };   // (round 20: utility poles, their wire spans, highway signs: world/roadside.js)
export const CAR_KINDS = ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super'];
// (round 30) the fuller streets (dress30): Light and Full only; the Mini edition's streets are built exactly as before
const DENSE30 = !MINI;

const PAINTS = [0xc8ccd2, 0x1d1f24, 0xf2f2f0, 0x7a0e12, 0x16335f, 0x9aa3ad, 0x2c4a2f, 0xb8860b, 0x5a1d6b, 0xd65a1a, 0x0f6f8f, 0x3a3a40, 0xe8d9b0, 0x8b1a1a];

export function populate(plan, seed, opts = {}) {
    const rng = new Rng((seed * 9176 + 11) >>> 0);
    const C0 = {
        boxes: [], plain: [], gables: [], cyl: [], trees: [], props: [], parked: [], signs: [], pools: [],
        ground: [], cols: [], lights: [], tlights: [], landmarks: {}, spots: { garages: [], taxi: [], bikes: [], boats: [], planes: [], ramps: [], hospitals: [], police: [], gunshops: [] },
        cranes: [], containers: [], pads: [], bulbs: [], platforms: [], kit: [],
    };
    // where the primitives below put things: the static content, or the chunk being built
    let C = C0;
    const occ = new Uint8Array(HM_NX * HM_NZ);
    C0.occ = occ;
    const mark = (x0, z0, x1, z1, v = 1) => {
        const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - WORLD.x0) / WORLD.cell)), i1 = Math.min(HM_NX - 1, Math.ceil((Math.max(x0, x1) - WORLD.x0) / WORLD.cell));
        const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - WORLD.z0) / WORLD.cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((Math.max(z0, z1) - WORLD.z0) / WORLD.cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * HM_NX + i] = Math.max(occ[j * HM_NX + i], v);
    };
    const isOcc = (x, z) => {
        const i = Math.round((x - WORLD.x0) / WORLD.cell), j = Math.round((z - WORLD.z0) / WORLD.cell);
        if (i < 0 || j < 0 || i >= HM_NX || j >= HM_NZ) return 1;
        return occ[j * HM_NX + i];
    };
    const H = (x, z) => plan.heightAt(x, z);
    const minH = (x0, z0, x1, z1) => Math.min(H(x0, z0), H(x1, z0), H(x0, z1), H(x1, z1), H((x0 + x1) / 2, (z0 + z1) / 2));
    const maxH = (x0, z0, x1, z1) => Math.max(H(x0, z0), H(x1, z0), H(x0, z1), H(x1, z1), H((x0 + x1) / 2, (z0 + z1) / 2));

    // ------------------------------------------------------------ primitives
    // A facade box: centre x,z, size w (x) by d (z), from ground g up h metres.
    // Every building has an id that is the same each time the map is built: the lot it
    // stands on (a lattice cell; -1 for one-off structures) and its number on that lot.
    let curLot = -1, lotN = 0, looseN = 0;
    let curCell = null;         // the lot being built (the facade's front door looks towards the street that lot has)
    const setLot = (lot) => { curLot = lot; lotN = 0; if (lot < 0) curCell = null; };
    // The side of a building that is nearest the street on its lot: 0 to 3 as world/interiors/layout.js FACE_N (north is -z), -1 where the lot has no street.
    // (Kept on the record as `_ff`: the facade paints its front door there and the interior cuts its door there, frontFace() in layout.js; worked out
    // here, while the lot is built, because asking the road network for every building of a chunk in one frame cost up to 12 ms.)
    const faceToStreet = (b, r) => {
        let best = -1, bd = 1e9;
        const d0 = r.N ? b.z - b.d / 2 - r.z0 : 1e9, d1 = r.E ? r.x1 - (b.x + b.w / 2) : 1e9, d2 = r.S ? r.z1 - (b.z + b.d / 2) : 1e9, d3 = r.W ? b.x - b.w / 2 - r.x0 : 1e9;
        if (d0 < bd) { bd = d0; best = 0; } if (d1 < bd) { bd = d1; best = 1; } if (d2 < bd) { bd = d2; best = 2; } if (d3 < bd) { bd = d3; best = 3; }
        return best;
    };
    const nextId = () => (curLot >= 0 ? curLot * 64 + Math.min(63, lotN++) : 0x4000000 + looseN++);
    const box = (x, z, w, d, g, h, style, flags = 0, opt = {}) => {
        const bury = opt.bury ?? 3;
        const b = { id: nextId(), lot: curLot, x, z, w, d, y0: g - bury, h: h + bury, bury, style, flags, seed: rng.next(), tint: opt.tint ?? rng.float(0.82, 1.08) };
        C.boxes.push(b);
        if (curCell) { const f = faceToStreet(b, curCell); if (f >= 0) b._ff = f; }
        if (opt.collide !== false) C.cols.push({ t: 'box', x, z, hx: w / 2, hz: d / 2, y0: g - bury, y1: g + h });
        mark(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 2);
        return b;
    };
    // A box or a post that stands on the ground (its foot within a few centimetres of the ground at its middle,
    // or sunk a little into it) was set at the height of its middle: on a slope one end or one side stood in the air,
    // up to 2 m for a hedge on a hillside (test/floating.mjs). Such a thing now reaches down to the lowest ground
    // under its corners; one longer than 8 m whose ground falls more than 0.3 m along it (a hedge, a fence, a
    // wall) is laid as steps of about 4 m, each on its own ground. Things set higher than that on purpose (a
    // shelf, a deck, a sign, a roof piece) are left where they are.
    // (round 12: a piece 0.45 m high or more that starts up to 25 cm above the ground under its middle is meant to stand on it too: a
    // lounger, a cabinet, a sign, a post set at the lot's height or at the ground a few metres off stood 6 to 22 cm in the air)
    const onGround = (x, y, z, h) => { const gc = H(x, z); return h > 0.1 && y > gc - 0.7 && y < gc + (h >= 0.45 ? 0.25 : 0.06) ? gc : null; };
    const footMin = (x, z, hw, hd, c, s) => {
        let m = 1e9;
        for (const [a, b] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd], [0, 0]]) m = Math.min(m, H(x + a * c + b * s, z - a * s + b * c));
        return m;
    };
    const plain = (x, y, z, w, h, d, color, opt = {}) => {
        const gc = opt.asIs ? null : onGround(x, y, z, h);
        if (gc !== null) {
            const rot = opt.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
            const L = Math.max(w, d);
            if (L > 8) {
                // (the ground at the two ends of the long side)
                const ax = w >= d ? c : s, az = w >= d ? -s : c;
                const g0 = H(x - ax * L / 2, z - az * L / 2), g1 = H(x + ax * L / 2, z + az * L / 2);
                if (Math.abs(g1 - gc) > 0.3 || Math.abs(g0 - gc) > 0.3) {
                    const n = Math.ceil(L / 4), seg = L / n, off = y - gc;
                    for (let k = 0; k < n; k++) {
                        const t = -L / 2 + seg * (k + 0.5), sx = x + ax * t, sz = z + az * t;
                        plain(sx, H(sx, sz) + off, sz, w >= d ? seg + 0.02 : w, h, w >= d ? d : seg + 0.02, color, { ...opt, asIs: false });
                    }
                    return;
                }
            }
            const gm = footMin(x, z, w / 2 * 0.98, d / 2 * 0.98, c, s);
            if (gm < y - 0.03) { h += y - gm + 0.03; y = gm - 0.03; }
        }
        C.plain.push({ x, y, z, w, h, d, color, rot: opt.rot || 0 });
        // (opt.a: the collider's own angle, which runs from +x towards +z while the drawn box's yaw runs the other
        // way; a causeway's parapet over the bay passes -rot, or it would stand across the diagonal road it lines)
        if (opt.collide) C.cols.push(opt.rot ? { t: 'obb', x, z, hx: w / 2, hz: d / 2, a: opt.a ?? opt.rot, y0: y, y1: y + h } : { t: 'box', x, z, hx: w / 2, hz: d / 2, y0: y, y1: y + h });
    };
    const cyl = (x, y, z, r, h, color, opt = {}) => {
        // (as plain above: a post, a tank, a silo on a slope reaches down to the lowest ground round its foot)
        if (onGround(x, y, z, h) !== null) { const gm = footMin(x, z, r * 0.7, r * 0.7, 1, 0); if (gm < y - 0.03) { h += y - gm + 0.03; y = gm - 0.03; } }
        C.cyl.push({ x, y, z, r, h, color, kind: opt.kind || 0 });
        if (opt.collide !== false) C.cols.push({ t: 'circle', x, z, r, y0: y, y1: y + h });
    };
    const gable = (x, z, w, d, y, h, rot, color) => { C.gables.push({ x, z, w, d, y, h, rot, color }); };
    // A piece of the building kit (world/kit/): drawn near the player in place of the boxes in `hide` (plain), `hideG`
    // (gables), `hideC` (cylinders). { p, x, y, z, yaw, sx, sy, sz, tint, w, near, hide, hideG, hideC }; no random number is drawn.
    const lastPlain = () => C.plain[C.plain.length - 1];
    const kit = (r) => { const o = { yaw: 0, sx: 1, sy: 1, sz: 1, tint: null, w: 0, near: false, ...r }; C.kit.push(o); return o; };
    const kitFace = (b, f, a, y, out, r) => { const p = facePoint(b, f, a, out, {}); return kit({ ...r, x: p.x, y, z: p.z, yaw: [Math.PI, Math.PI / 2, 0, -Math.PI / 2][f] }); };
    const tree = (x, z, type, s = 1, collide = true) => {
        type = treeHere(type);      // (round 21: another city's own trees, world/cities/biome.js; Miami: as asked)
        const y = H(x, z);
        if (y < (WET_TREES.has(type) ? -1.6 : 0.8) || (NO_TREES.length && inNoTrees(x, z))) return;      // (swamp trees stand in the water; none on the off-road parks and the raceway: plan.js NO_TREES)
        if (CITYMAP && CITY_WORLD.noTree && CITY_WORLD.noTree(plan, x, z, y, s)) return;      // (round 23: a city's own rule, world/cities/<id>/index.js)
        C.trees.push({ x, z, y, type, s, rot: rng.float(0, Math.PI * 2) });
        if (collide) C.cols.push({ t: 'circle', x, z, r: 0.3 * s + 0.05, y0: y, y1: y + 6 * s, tree: true });
    };
    const prop = (type, x, z, rot, extra) => {
        const y = H(x, z) + (extra && extra.dy || 0);
        const p = { type, x, z, y, rot, ...(extra || {}) };
        C.props.push(p);
        return p;
    };
    const ground = (x0, z0, x1, z1, type) => C.ground.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), type });
    const sign = (x, y, z, rot, w, h, idx) => C.signs.push({ x, y, z, rot, w, h, idx });
    // A flat piece of made ground (a drive, a car park, a forecourt): drawn with the roads,
    // laid on the terrain. layer: 'walk' (concrete), 'asphalt', 'parking' (marked bays).
    const pad = (x0, z0, x1, z1, layer, alongX = false) => {
        C.pads.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), layer, alongX });
        mark(x0, z0, x1, z1, 2);
    };
    // (in the old town (Little Haiti) one sign in two is in Spanish: a window cafe, a bakery, a pharmacy; the same one number of the lot's stream as before)
    const SPAN = SPANISH.map((n) => SIGN_NAMES.indexOf(n));
    const shopSign = (x, z) => { const i = rng.int(0, SIGN_SHOPN - 1); if (x !== undefined && (i & 1) && DISTRICTS[plan.district(x, z)] && DISTRICTS[plan.district(x, z)].kind === 'old') return SPAN[(i >> 1) % SPAN.length]; return SIGN_SHOP0 + i; };

    // Flat-roof clutter: AC units, stair houses, water tanks, antennae.
    const roofStuff = (x, z, w, d, top, tall, kind = 0) => {
        if (w < 6 || d < 6) return;
        const n = Math.min(6, Math.floor((w * d) / 120) + rng.int(0, 2));
        for (let k = 0; k < n; k++) {
            const sw = rng.float(1.2, 3.2), sd = rng.float(1.2, 3.2), sh = rng.float(0.8, 2.2);
            const px = x + rng.float(-w / 2 + sw, w / 2 - sw), pz = z + rng.float(-d / 2 + sd, d / 2 - sd);
            plain(px, top, pz, sw, sh, sd, rng.pick([0x9aa0a6, 0xb5b8bb, 0x7d8388, 0xc9c5bc]));
            const unit = lastPlain();
            // a fan cowl on the first unit (no random number for it: the lots keep the layout they had)
            if (k === 0) plain(px, top + sh, pz, sw * 0.7, 0.22, sd * 0.7, 0x474c52);
            // (kit2: a packaged unit or a chiller in some of the boxes' places, by the box's own position; no random number)
            const hu = hash3(Math.round(px * 4), Math.round(pz * 4), k, 5153);
            kit({ p: hu < 0.45 ? KP.roofAc : hu < 0.75 ? KP.roofHvac : KP.chiller, x: px, y: top, z: pz, sx: sw, sy: sh, sz: sd, hide: k === 0 ? [unit, lastPlain()] : [unit] });
        }
        // a vent stack on some roofs, by the roof's own numbers (not the lot's random stream: the instance count of the plain field is what a roof costs)
        const hs = (i) => hash3(Math.round(x * 4), Math.round(z * 4), i, 5151);
        if (hs(1) < 0.55) {
            const vx = x + (hs(10) - 0.5) * (w - 3), vz = z + (hs(20) - 0.5) * (d - 3), vh = 1.0 + hs(30) * 0.8;
            plain(vx, top, vz, 0.55, vh, 0.55, 0x7d8388);
            kit({ p: KP.vent, x: vx, y: top, z: vz, sx: 0.8, sy: vh / 1.1, sz: 0.8, near: true, hide: [lastPlain()] });
        }
        if (rng.chance(0.6)) {
            const sx = x + rng.float(-w / 4, w / 4), sz = z + rng.float(-d / 4, d / 4);
            plain(sx, top, sz, 3.2, 3.0, 3.6, 0x8d8a84);
            const house = lastPlain();
            // the stair house's door
            plain(sx, top, sz + 1.8 + 0.03, 1.0, 2.0, 0.08, 0x2a2d31);
            // (kit2: a lift overrun in its place on most tall roofs and a few low ones)
            kit({ p: hs(40) < (tall ? 0.6 : 0.2) ? KP.elevatorOverrun : KP.stairhouse, x: sx, y: top, z: sz, sx: 3.2, sy: 3.0, sz: 3.6, hide: [house, lastPlain()] });
        }
        // (kit2) near the player only, by the roof's own numbers: a solar array, a cluster of satellite dishes, a billboard
        // on the back edge of some wide low roofs (no box stands for them far away: small things, or seen from the street)
        if (!tall && w >= 12 && d >= 10 && hs(50) < 0.3) kit({ p: KP.solarArray, x: x - w / 2 + 3.4, y: top, z: z + d / 2 - 2.8, near: true });
        if (w >= 8 && d >= 8 && hs(60) < 0.35) kit({ p: KP.dishCluster, x: x + w / 2 - 1.7, y: top, z: z - d / 2 + 1.3, yaw: hs(61) * 6.28, near: true });
        if (!tall && w >= 14 && d >= 10 && top < 40 && hs(70) < 0.14) kit({ p: KP.roofBillboard, x, y: top, z: z - d / 2 + 2.7, tint: [0.3 + 0.7 * hs(71), 0.3 + 0.7 * hs(72), 0.3 + 0.7 * hs(73)] });
        if (kind === 1 && rng.chance(0.55)) {
            // Old-style water tank on legs.
            const tx = x + rng.float(-w / 3, w / 3), tz = z + rng.float(-d / 3, d / 3);
            plain(tx, top, tz, 2.6, 2.4, 2.6, 0x5a4a3c);
            cyl(tx, top + 2.4, tz, 1.7, 3.2, 0x7a5a3e, { collide: false, kind: 2 });
            kit({ p: KP.waterTank, x: tx, y: top, z: tz, hide: [lastPlain()], hideC: [C.cyl[C.cyl.length - 1]] });
        }
        if (tall) {
            cyl(x + w * 0.2, top, z - d * 0.15, 0.25, rng.float(8, 18), 0xd0d0d0, { collide: false, kind: 3 });
            // near the player, a mast with cross arms, a dish and guy wires in its place (world/kit/)
            { const m = C.cyl[C.cyl.length - 1]; kit({ p: KP.antenna, x: m.x, y: top, z: m.z, sx: 1, sy: m.h / 5, sz: 1, hideC: [m] }); }
            C.lights.push({ x: x + w * 0.2, y: top + 14, z: z - d * 0.15, kind: 'beacon' });
        }
    };
    const cornice = (x, z, w, d, top, color) => {
        const n0 = C.plain.length;
        plain(x, top - 0.6, z, w + 0.7, 0.6, d + 0.7, color);
        // parapet lip
        plain(x, top, z - d / 2 + 0.15, w, 0.9, 0.3, color);
        plain(x, top, z + d / 2 - 0.15, w, 0.9, 0.3, color);
        plain(x - w / 2 + 0.15, top, z, 0.3, 0.9, d - 0.6, color);
        plain(x + w / 2 - 0.15, top, z, 0.3, 0.9, d - 0.6, color);
        // near the player: a moulded cornice and a parapet with its coping on every side, mitred at the corners (world/kit/)
        const tint = [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) / 0.83);
        const fb = { x, z, w, d };
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? w : d;
            kitFace(fb, f, W / 2, top - 0.75, 0, { p: KP.cornice, w: W, tint, top: f === 0, hide: f === 0 ? C.plain.slice(n0, n0 + 5) : null });
            kitFace(fb, f, W / 2, top, 0, { p: KP.coping, w: W, tint });
        }
    };
    // The shop fronts' awnings as real slabs over the pavement, in the bays where the facade shader paints one (the same
    // hash, world/interiors/layout.js hh1), so a near shop front has depth: a canopy with a valance, its colour the stripes'.
    const awnings = (b, g, f) => {
        const along = f === 0 || f === 2, Wf = along ? b.w : b.d, nS = Math.max(1, Math.floor(Wf / 9 + 0.5)), bw = Wf / nS, key = seedKey(b.seed) + f * 17;
        if (b.h - b.bury < 6) return;
        const p = {};
        for (let i = 0; i < nS; i++) {
            const h = hh1(i, -7, key);
            const fr = (v) => v - Math.floor(v);
            if (fr(h * 29) < 0.45) continue;
            const a0 = i * bw + 0.28, a1 = (i + 1) * bw - 0.28, mid = (a0 + a1) / 2, wd = a1 - a0;
            const col = fr(h * 41) < 0.5 ? 0xa31c14 : 0x185a34;
            facePoint(b, f, mid, 0.66, p);
            plain(p.x, g + 2.6, p.z, along ? wd : 1.32, 0.42, along ? 1.32 : wd, col);      // one box: the canopy and its valance
            const tint = col === 0xa31c14 ? [0.44, 0.012, 0.008] : [0.009, 0.12, 0.04];
            // (kit2: a striped canvas awning with a scalloped valance or a box awning in some bays, by the bay's hash)
            const av = fr(h * 53);
            kitFace(b, f, mid, g + 2.55, 0, { p: av < 0.4 ? KP.awning : av < 0.75 ? KP.awningStriped : KP.awningBox, sx: wd, tint: tint.map((v) => v / 0.8), hide: [lastPlain()], on: false });
        }
    };
    // (round 28, world) Street furniture in front of the shops, by the kind of shop the facade shows in that bay
    // (world/shopwin.js: the same hash, so the window and the pavement agree): an A-frame board outside a diner or a
    // cafe, cafe tables, a produce stand or an ice chest outside a convenience store, planters outside clothes shops and
    // pharmacies, a barber's pole by the barber's door; newspaper boxes and bike racks here and there. At the end of the
    // bay away from its door, within 1.6 m of the wall so the pavement stays clear. Mini: about half as many.
    const fr1 = (v) => v - Math.floor(v);
    const shopDress = (b, g, f) => {
        const along = f === 0 || f === 2, Wf = along ? b.w : b.d, nS = Math.max(1, Math.floor(Wf / 9 + 0.5)), bw = Wf / nS, key = seedKey(b.seed) + f * 17;
        if (b.h - b.bury < 4 || bw < 5) return;
        const rot = f === 0 ? Math.PI : f === 2 ? 0 : f === 1 ? Math.PI / 2 : -Math.PI / 2;
        const p = {};
        const put = (type, a, out, r = rot, extra) => { facePoint(b, f, a, out, p); if (Math.abs(H(p.x, p.z) - g) < 0.6) prop(type, p.x, p.z, r, extra); };
        for (let i = 0; i < nS; i++) {
            const h = hh1(i, -7, key);
            if (MINI && fr1(h * 61.3) < 0.5) continue;
            const T = Math.floor(fr1(h * 7.31) * 7);
            const doorLeft = fr1(h * 3.3) < 0.5;
            const a0 = i * bw, end = doorLeft ? a0 + bw - 1.3 : a0 + 1.3, inner = doorLeft ? -1 : 1;
            const r2 = fr1(h * 19.7);
            if (T === 3 || T === 6) {
                put(PROP.ASIGN, doorLeft ? a0 + 2.6 : a0 + bw - 2.6, 1.5, rot + (r2 - 0.5) * 0.5);
                if (T === 6 || r2 > 0.5) put(PROP.CAFESET, end + inner * 0.2, 1.35, rot + r2 * 1.2);
            } else if (T === 0) {
                put(r2 < 0.5 ? PROP.PRODUCE : PROP.ICECHEST, end, 0.75);
                if (r2 > 0.7) put(PROP.NEWSBOX, end + inner * 1.6, 0.6);
            } else if (T === 1 || T === 4) {
                put(PROP.PLANTER, end, 0.55);
                if (r2 > 0.55) put(PROP.ASIGN, end + inner * 1.5, 1.4, rot + (r2 - 0.5));
            } else if (T === 5) {
                put(PROP.BARBERPOLE, doorLeft ? a0 + 0.28 + 0.4 + fr1(h * 3.3) * (bw - 2.66) + 1.45 : a0 + 0.28 + 0.4 + fr1(h * 3.3) * (bw - 2.66) - 0.35, 0.12, rot, { dy: 0 });
                if (r2 > 0.5) put(PROP.ASIGN, end, 1.4, rot + 0.3);
            } else if (T === 2) {
                if (r2 > 0.4) put(PROP.ASIGN, end, 1.4, rot - 0.25);
            }
            if (fr1(h * 77.1) < 0.14) put(PROP.BIKERACK, a0 + bw * 0.5, 1.2, rot);
            else if (fr1(h * 77.1) > 0.9) put(PROP.NEWSBOX, a0 + bw * 0.5, 0.6);
        }
    };
    // Signs over shopfronts on every side of a box that faces a road.
    const shopSigns = (b, g, faces) => {
        if (b.flags & 1) for (const f of faces) { awnings(b, g, f); shopDress(b, g, f); }
        for (const f of faces) {
            const len = f === 0 || f === 2 ? b.w : b.d;
            const n = Math.max(1, Math.round(len / 10));
            for (let s = 0; s < n; s++) {
                if (rng.chance(0.25)) continue;
                const along = (-len / 2) + (s + 0.5) * (len / n);
                const sw = Math.min(len / n * 0.75, rng.float(4, 7.5)), sh = 0.9;
                const y = g + 3.85;
                if (f === 0) sign(b.x + along, y, b.z - b.d / 2 - 0.12, Math.PI, sw, sh, shopSign(b.x, b.z));
                else if (f === 2) sign(b.x - along, y, b.z + b.d / 2 + 0.12, 0, sw, sh, shopSign(b.x, b.z));
                else if (f === 1) sign(b.x + b.w / 2 + 0.12, y, b.z + along, Math.PI / 2, sw, sh, shopSign(b.x, b.z));
                else sign(b.x - b.w / 2 - 0.12, y, b.z - along, -Math.PI / 2, sw, sh, shopSign(b.x, b.z));
            }
        }
    };

    // ------------------------------------------------------------ the cells
    // A cell is the land between four neighbouring lattice points; its rectangle is what
    // lies inside all four sides, less the roads' own width. Cells are worked out when
    // asked for: the land is built region by region, not all at once.
    const nx = GRID.nx, nz = GRID.nz;
    const lx = plan.lx, lz = plan.lz;
    const cellAt = (i, j) => {
        if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return null;
        const a = j * nx + i;
        const mx = (lx[a] + lx[a + 1] + lx[a + nx] + lx[a + nx + 1]) / 4, mz = (lz[a] + lz[a + 1] + lz[a + nx] + lz[a + nx + 1]) / 4;
        const d0 = plan.district(mx, mz);
        if (d0 === D.SEA || DISTRICTS[d0].miami) return null;        // (the Miami quarter has no lots: world/miami/build.js)
        const N = plan.edgeAt(i, j, true), S = plan.edgeAt(i, j + 1, true), W = plan.edgeAt(i, j, false), E = plan.edgeAt(i + 1, j, false);
        // (where the lattice sways, a road is a little wider across the cell than its width)
        const skew = Math.abs(lx[a] - lx[a + nx]) + Math.abs(lz[a] - lz[a + 1]) > 0.01 ? 0.5 : 0;
        const ins = (e) => (e ? ROAD_BY_ID[e.cls].width / 2 + ROAD_BY_ID[e.cls].walk + skew : 0.6);
        const r = { x0: Math.max(lx[a], lx[a + nx]) + ins(W), x1: Math.min(lx[a + 1], lx[a + nx + 1]) - ins(E), z0: Math.max(lz[a], lz[a + 1]) + ins(N), z1: Math.min(lz[a + nx], lz[a + nx + 1]) - ins(S), N, S, W, E, i, j, lot: a };
        r.w = r.x1 - r.x0; r.d = r.z1 - r.z0; r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2;
        r.d0 = d0; r.kind = DISTRICTS[d0].kind;
        r.mx = mx; r.mz = mz;           // (the lattice middle: which chunk builds the cell)
        return r;
    };
    const cellLand = (r, m = 2) => {
        if (H(r.cx, r.cz) < m || plan.inland(r.cx, r.cz) < 10) return false;
        if (H(r.x0, r.z0) < m || H(r.x1, r.z0) < m || H(r.x0, r.z1) < m || H(r.x1, r.z1) < m) return false;
        if (plan.inland(r.x0, r.z0) < 10 || plan.inland(r.x1, r.z0) < 10 || plan.inland(r.x0, r.z1) < 10 || plan.inland(r.x1, r.z1) < 10) return false;
        return true;
    };
    const inPark = (x, z, pad = 0) => (x - PARK.x) ** 2 + (z - PARK.z) ** 2 < (PARK.r + pad) ** 2;
    const inLake = (x, z, pad = 0) => (x - LAKE.x) ** 2 + (z - LAKE.z) ** 2 < (LAKE.r + pad) ** 2;
    const inPad = (x, z) => x > AIRFIELD_PAD.x0 && x < AIRFIELD_PAD.x1 && z > AIRFIELD_PAD.z0 && z < AIRFIELD_PAD.z1;
    const roadFaces = (r) => { const f = []; if (r.N) f.push(0); if (r.E) f.push(1); if (r.S) f.push(2); if (r.W) f.push(3); return f; };
    const bigRoad = (e) => e && (e.cls === ROAD.AVENUE.id || e.cls === ROAD.STREET.id);

    // The cell nearest to a spot that will do (looked for in rings round the spot).
    const nearestCell = (x, z, pred, rings = 30) => {
        const ci = Math.round((x - GRID.x0) / GRID.pitch - 0.5), cj = Math.round((z - GRID.z0) / GRID.pitch - 0.5);
        let best = null, bd = 1e9;
        for (let q = 0; q <= rings; q++) {
            if (best && (q - 3) * GRID.pitch > bd) break;
            for (let dj = -q; dj <= q; dj++) {
                const step = Math.abs(dj) === q ? 1 : 2 * q;
                for (let di = -q; di <= q; di += step || 1) {
                    const c = cellAt(ci + di, cj + dj);
                    if (!c) continue;
                    const d = Math.hypot(c.cx - x, c.cz - z);
                    if (d < bd && pred(c)) { bd = d; best = c; }
                }
            }
        }
        return best;
    };
    // Landmark cells chosen first.
    const towerCell = nearestCell(DISTRICTS[0].seed[0], DISTRICTS[0].seed[1], (r) => r.d0 === D.DOWNTOWN && r.w > 28 && r.d > 28 && cellLand(r));
    const clockCell = nearestCell(DISTRICTS[3].seed[0], DISTRICTS[3].seed[1], (r) => r.d0 === D.OLD_QUARTER && r.w > 24 && r.d > 24 && cellLand(r));
    const used = new Set();       // lots taken by a landmark
    if (towerCell) {
        used.add(towerCell.lot);
        const g = maxH(towerCell.x0, towerCell.z0, towerCell.x1, towerCell.z1);
        C.landmarks.tower = { x: towerCell.cx, z: towerCell.cz, y: g, w: Math.min(towerCell.w, towerCell.d) - 4 };
        ground(towerCell.x0, towerCell.z0, towerCell.x1, towerCell.z1, 'plaza');
        mark(towerCell.x0, towerCell.z0, towerCell.x1, towerCell.z1, 2);
    }
    if (clockCell) {
        used.add(clockCell.lot);
        const g = H(clockCell.cx, clockCell.cz);
        C.landmarks.clock = { x: clockCell.cx, z: clockCell.cz, y: g };
        ground(clockCell.x0, clockCell.z0, clockCell.x1, clockCell.z1, 'cobble');
        C.cols.push({ t: 'box', x: clockCell.cx, z: clockCell.cz, hx: 3.6, hz: 3.6, y0: g - 2, y1: g + 48 });
        mark(clockCell.cx - 4, clockCell.cz - 4, clockCell.cx + 4, clockCell.cz + 4, 2);
        for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + Math.PI / 4;
            tree(clockCell.cx + Math.cos(a) * 11, clockCell.cz + Math.sin(a) * 11, TREE.BROAD, 0.8);
            prop(PROP.BENCH, clockCell.cx + Math.cos(a + 0.4) * 8, clockCell.cz + Math.sin(a + 0.4) * 8, -a + Math.PI / 2);
        }
    }

    // One-off places of the counties and the newer districts, each on the cell nearest to
    // where it belongs (found from the district seeds, like the tower and the clock).
    const special = new Map();
    const places = [];
    const hasRoad = (r) => !!(r.N || r.S || r.E || r.W);
    const place = (name, x, z, pred) => {
        const c = nearestCell(x, z, (r) => pred(r) && r.w > 30 && r.d > 30 && hasRoad(r) && !used.has(r.lot) && !special.has(r.lot) && cellLand(r));
        if (c) { special.set(c.lot, name); places.push({ name, x: c.cx, z: c.cz, district: c.d0, lot: c.lot }); }
        return c;
    };
    for (const ds of DISTRICTS) {
        const sx = ds.seed[0], sz = ds.seed[1], k = (r) => r.d0 === ds.id;
        if (ds.kind === 'suburb') {
            place('school', sx + 60, sz - 40, k);
            place('park', sx - 150, sz + 120, k); place('park', sx + 420, sz - 300, k); place('park', sx - 380, sz - 420, k); place('park', sx + 700, sz + 600, k);
        } else if (ds.kind === 'village') {
            place('park', sx, sz, k); place('petrol', sx - 200, sz + 330, k); place('school', sx + 230, sz - 180, k);
        } else if (ds.kind === 'town') {
            place('elevator', sx + 140, sz + 380, k); place('church', sx - 150, sz - 60, k); place('petrol', sx + 60, sz - 380, k);
            place('school', sx - 200, sz + 150, k); place('park', sx + 140, sz + 60, k);
        } else if (ds.kind === 'golf') place('clubhouse', sx, sz, k);
        else if (ds.kind === 'woods') place('sawmill', sx, sz, k);
        else if (ds.kind === 'forest') place('ranger', sx, sz, k);
        else if (ds.kind === 'quarry') place('works', QUARRY.x - QUARRY.r - 120, QUARRY.z + 60, k);
        else if (ds.kind === 'blocks') place('watertower', sx, sz, k);
    }
    if (!CITYMAP) place('lighthouse', DISTRICTS[D.NORTHSHORE].seed[0] - 1500, DISTRICTS[D.NORTHSHORE].seed[1] - 300, (r) => r.kind === 'suburb');
    if (!CITYMAP) place('boathouse', HARLOW_LAKE.x - 60, HARLOW_LAKE.z + HARLOW_LAKE.r + 90, (r) => r.kind === 'farm');
    // (and those of world/districts/: the stadium, malls, hospitals, the airstrip...)
    let dist = null;
    // strip malls and petrol stations stand at corners where main roads cross
    const majorRoad = (e) => e && (e.cls === ROAD.STREET.id || e.cls === ROAD.AVENUE.id || e.cls === ROAD.HIGHWAY.id || e.cls === ROAD.RURAL.id);
    const cornerSpecial = (r) => {
        if (r.kind !== 'suburb' && r.kind !== 'farm') return null;
        if (!((majorRoad(r.N) || majorRoad(r.S)) && (majorRoad(r.W) || majorRoad(r.E)))) return null;
        if (r.w < 30 || r.d < 30) return null;
        const h = hash2(r.i, r.j, seed + 21);
        if (r.kind === 'suburb') return h < 0.07 ? 'strip' : h < 0.1 ? 'petrol' : null;
        return [r.N, r.S, r.W, r.E].some((e) => e && e.cls === ROAD.HIGHWAY.id) && h < 0.3 ? 'petrol' : null;
    };
    // Turning circles at the end of dead-end residential streets (drawn with the roads).
    const isBulb = (n) => n.edges.length === 1 && plan.edges[n.edges[0]].cls === ROAD.RESID.id;
    const bulbsIn = (i0, j0, i1, j1) => {
        const out = [];
        for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
            const ni = plan.gridNode[j * nx + i];
            if (ni >= 0 && isBulb(plan.nodes[ni])) { const n = plan.nodes[ni]; out.push({ x: n.x, z: n.z, y: n.y, r: 9.5, node: n.id }); }
        }
        return out;
    };
    // (city landmarks that stand on or over a road on purpose: see the landmark hooks below)
    const ON_ROAD = /bridge|stack|river|boulevard|connector|beltline|welcome|stripsigns|desert|lake|pond|reservoir|fountain|canal|allatoona|woodstock|marietta|gwinnett|ballpark|liberty|park/i;
    const G = {
        plan, get C() { return C; }, rng, H, minH, maxH, box, plain, cyl, gable, kit, kitFace, lastPlain, KP, tree, prop, ground, sign, pad, roofStuff, cornice, shopSigns, shopSign, roadFaces, mark, isOcc,
        parkedCar: (x, z, rot, kind) => parkedCar(x, z, rot, kind), oldQuarter: (r, o) => oldQuarter(r, o),
        signOf: (name) => Math.max(0, SIGN_NAMES.indexOf(name)), TREE, PROP, seed, special, bulbs: [], farmCellAt: (i, j) => farmCellAt(i, j),
        places, downtown: (r, o) => downtown(r, o), containerYard: (x0, z0, x1, z1, g) => containerYard(x0, z0, x1, z1, g), cellAt: (i, j) => cellAt(i, j), cellLand: (r) => cellLand(r),
    };
    // (round 22, the clean-up: world/tidy.js keeps what is built on a real street map out of its streets; in Miami only
    // inside the real-map quarter, so the invented land is built exactly as before)
    const tidy = plan.miami && !MINI ? makeTidy(plan, ROAD_BY_ID, { inScope: CITYMAP ? null : (x, z) => inRegion(x, z, 0) }) : null;
    G.tidy = tidy; plan.tidy = tidy; G.cityTidy = CITYMAP && !!tidy;
    // (round 31, hd look: "trees in the middle of the road") the last word on every chunk and on the static content, in every
    // edition and every city: no tree, plant or piece of street furniture whose footprint touches a roadway, a junction or
    // a pavement's walking lane; no tree or plant on a drive or a car park (world/keepoff.js; web/test/r31_keepoff.test.mjs).
    // What breaks the rule is taken out (with its collider, its lamp's light, its wires); nothing else moves and no random
    // number is drawn, so every other thing stands where it stood.
    const keepOff = makeKeepOff(plan, ROAD_BY_ID, true);
    plan.keepOff = keepOff; G.keepOff = keepOff;
    const padsIn = new Set();
    const KO_STATS = { trees: 0, props: 0 };
    C0.keepOffStats = KO_STATS;
    const KO_OFF = typeof globalThis !== 'undefined' && globalThis.__NH_KEEPOFF_OFF === true;      // (the test's "before": web/test/r31_keepoff.test.mjs --before)
    const keepClean = (ch, treesOnly = false) => {
        if (KO_OFF) return;
        const key = ch === C0 ? 'static' : ch.key;
        if (!padsIn.has(key)) { padsIn.add(key); keepOff.addPads(ch.pads); }
        const gone = new Set(), ck = (x, z) => Math.round(x * 8) * 100003 + Math.round(z * 8);
        let w = 0;
        for (let k = 0; k < ch.trees.length; k++) { const t = ch.trees[k]; if (keepOff.test(t.x, t.z, t.y, treeR(t.s), 'tree')) { gone.add(ck(t.x, t.z)); KO_STATS.trees++; } else ch.trees[w++] = t; }
        ch.trees.length = w;
        if (!treesOnly) {
            const goneLamps = [], goneWires = new Set();
            w = 0;
            for (let k = 0; k < ch.props.length; k++) {
                const p = ch.props[k], r = p.type === PROP.TREEPIT ? 0.55 : PROP_R[p.type];
                let bad = false;
                if (r !== null && r !== undefined) bad = !!keepOff.test(p.x, p.z, p.y, r, p.type === PROP.TREEPIT ? 'road' : PROP_PLANT.has(p.type) ? 'tree' : 'prop');
                if (bad) { KO_STATS.props++; gone.add(ck(p.x, p.z)); if (p.type === PROP.LAMP) goneLamps.push(p); if (p.wires) for (const q of p.wires) goneWires.add(q); } else ch.props[w++] = p;
            }
            ch.props.length = w;
            if (goneWires.size) { w = 0; for (let k = 0; k < ch.props.length; k++) if (!goneWires.has(ch.props[k])) ch.props[w++] = ch.props[k]; ch.props.length = w; }
            if (goneLamps.length) { w = 0; for (let k = 0; k < ch.lights.length; k++) { const l = ch.lights[k]; let drop = false; if (l.kind === 'lamp') for (const p of goneLamps) if (Math.abs(l.x - p.x) < 2.4 && Math.abs(l.z - p.z) < 2.4) { drop = true; break; } if (!drop) ch.lights[w++] = l; } ch.lights.length = w; }
        }
        if (gone.size) { w = 0; for (let k = 0; k < ch.cols.length; k++) { const c = ch.cols[k]; if (!(c.t === 'circle' && c.r < 1 && gone.has(ck(c.x, c.z)))) ch.cols[w++] = c; } ch.cols.length = w; }
    };
    const county = countyGenerators(G);
    dist = districtGenerators(G);
    dist.places(place);
    // the Everglades (world/everglades/content.js): its places, and its lots built by its own rule
    const swamp = swampGenerators(G);
    if (!CITYMAP) swamp.places();      // (round 21: another city has no swamp)
    // (round 21) another city's landmark hooks (data/cities/<id>.js `landmarks`): each builds at its real place with
    // the builder of that name in world/cities/<id>/index.js; a builder that fails is left out and said so
    if (CITYMAP) for (const L of CITY_DEF.landmarks || []) {
        const fn = CITY_WORLD.landmarks[L.build]; if (!fn) continue;
        let [x, z] = regionToGame(L.lat, L.lon);
        // (round 21, the owner: "random buildings in the road") the game's streets are a simplified copy of the map's, so a
        // building at its true place can stand in one (the Times Square tower in Seventh Avenue). A landmark that is a
        // building is moved straight away from the street until it is clear of the roadway and its pavement by its own
        // half-width (def.r, 10 m unless given). What belongs on or over a road says so (def.onRoad) or is known by its
        // name: bridges, interchanges, boulevards, trails, signs, rivers and lakes.
        if (!L.onRoad && !ON_ROAD.test(`${L.id || ''} ${L.build || ''}`)) {
            for (let k = 0; k < 5; k++) {
                const nr = plan.nearestRoad(x, z, 60);
                if (!nr) break;
                const need = ROAD_BY_ID[nr.edge.cls].width / 2 + 3 + (L.r || 10);
                if (nr.dist >= need) break;
                let dx = x - nr.x, dz = z - nr.z, d = Math.hypot(dx, dz);
                if (d < 0.5) { const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b]; dx = -(B.z - A.z); dz = B.x - A.x; d = Math.hypot(dx, dz) || 1; }
                x += dx / d * (need - nr.dist + 0.5); z += dz / d * (need - nr.dist + 0.5);
            }
        }
        const y = H(x, z);
        // (kept apart from the Miami land's own landmarks, C.landmarks.tower and the like, which world/landmarks.js builds by name:
        // a city's are C.cityLandmarks[id], and C.landmarks['city_' + id] for rules that ask for a landmark)
        const nb0 = C.boxes.length, np0 = C.plain.length, nc0 = C.cyl.length, lid = L.id || L.build, onRoad = !!L.onRoad || ON_ROAD.test(`${L.id || ''} ${L.build || ''}`);
        const len0 = {}; for (const k of Object.keys(C)) if (Array.isArray(C[k])) len0[k] = C[k].length;
        try { const back = fn({ G, x, z, y, yaw: L.yaw || 0, def: L });
            // (round 22: what this landmark built is marked as its own, for the sweep and for clearing the map's buildings from under it)
            for (let k = nb0; k < C.boxes.length; k++) { C.boxes[k].lm = lid; if (onRoad) C.boxes[k].onRoad = true; }
            for (let k = np0; k < C.plain.length; k++) { C.plain[k].lm = lid; if (onRoad) C.plain[k].onRoad = true; }
            for (let k = nc0; k < C.cyl.length; k++) { C.cyl[k].lm = lid; if (onRoad) C.cyl[k].onRoad = true; }
            // (round 22) a landmark that is a building and still reaches into a roadway or over a pavement (the move above only knew
            // its middle and a guessed half-width) is moved, with everything built with it, by the shortest way that clears its
            // own boxes; and its boxes reach down to the lowest ground under their corners
            if (tidy && !onRoad) {
                const sh = tidy.landmarkShift(C.boxes.slice(nb0), C.plain.slice(np0));
                if (sh) {
                    if (typeof globalThis !== 'undefined' && globalThis.__NH_TIDY_LOG) globalThis.__NH_TIDY_LOG.push(`${L.name || lid}: moved ${Math.hypot(sh[0], sh[1]).toFixed(0)} m`);
                    const dy = H(x + sh[0], z + sh[1]) - y;
                    for (const k of Object.keys(len0)) for (let q = len0[k]; q < C[k].length; q++) {
                        const o = C[k][q]; if (!o || typeof o !== 'object') continue;
                        if (o.x0 !== undefined && o.x1 !== undefined) { o.x0 += sh[0]; o.x1 += sh[0]; o.z0 += sh[1]; o.z1 += sh[1]; }
                        if (o.x !== undefined) { o.x += sh[0]; o.z += sh[1]; }
                        if (o.y !== undefined) o.y += dy; if (o.y0 !== undefined && o.y1 === undefined) o.y0 += dy; else if (o.y0 !== undefined) { o.y0 += dy; o.y1 += dy; }
                        if (o.gy !== undefined) o.gy += dy;
                    }
                    x += sh[0]; z += sh[1];
                }
                tidy.landmarkClean(C, len0);
            }
            if (tidy) {
                tidy.seat(C, len0);
                for (let k = nb0; k < C.boxes.length; k++) {
                    const b = C.boxes[k]; if (b.y0 > H(b.x, b.z) + 1.5) continue;      // (an upper stage)
                    const a = b.rot || 0, c = Math.cos(a), sn = Math.sin(a);
                    let gm = 1e9; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) gm = Math.min(gm, H(b.x + u * b.w / 2 * c + v * b.d / 2 * sn, b.z - u * b.w / 2 * sn + v * b.d / 2 * c));
                    if (b.y0 > gm - 0.4) { const d = b.y0 - (gm - 0.4); b.y0 -= d; b.h += d; b.bury = (b.bury || 0) + d; }
                }
            }
            // (round 23: a builder that chose its own place, a block of the belt's lots, returns it: { x, z }; the others return nothing)
            if (back && Number.isFinite(back.x) && Number.isFinite(back.z)) { x = back.x; z = back.z; }
            const rec = { x, z, y: H(x, z), name: L.name, city: true }; (C.cityLandmarks || (C.cityLandmarks = {}))[L.id || L.build] = rec; C.landmarks['city_' + (L.id || L.build)] = rec; }
        catch (e) { console.warn(`landmark ${L.name || L.build}: ${e && e.message}`); }
    }
    // (round 22) the map's own buildings under a landmark's building or under one of its big standing pieces are left out
    if (CITYMAP && tidy) tidy.setLandmarks(C.boxes.filter((b) => b.lm && !b.onRoad), C.plain.filter((p) => p.lm && !p.onRoad && p.h > 3 && Math.min(p.w, p.d) > 4 && p.y < H(p.x, p.z) + 1));

    const DT = { x: DISTRICTS[0].seed[0], z: DISTRICTS[0].seed[1], rad: 420, k: 1, tall: 1 };
    const OQ = { floors: [2, 5], shop: 0.65, ground: 'cobble', unit: [6, 10] };
    // (HD map) Calle Verde: one to three floors of pastel render, a shop on nearly every busy frontage
    const OQ_HAVANA = { floors: [1, 3], shop: 0.85, ground: 'plaza', unit: [7, 12], styles: [FAC.STUCCO, FAC.DECO, FAC.STUCCO, FAC.DECO, FAC.MODERN], tint: [0.9, 1.15], roofs: [0xd8c8a8, 0xe8dcc4, 0xc87a5a] };
    // A cell that buildCell would give to farm() as a field or farmstead (not a petrol
    // station or a boathouse), or null. Asked before the cell is built (lots_county.js
    // chooses each block's farmstead by it, so the choice does not depend on what was
    // built first).
    const farmCellAt = (i, j) => {
        const r = cellAt(i, j);
        if (!r || r.kind !== 'farm' || used.has(r.lot) || r.w < 8 || r.d < 8) return null;
        if (inLake(r.cx, r.cz, 10) || inPad(r.cx, r.cz) || inPark(r.cx, r.cz, 15) || !cellLand(r)) return null;
        if (!special.has(r.lot)) { const cs = cornerSpecial(r); if (cs) special.set(r.lot, cs); }
        const sp = special.get(r.lot);
        return sp === 'petrol' || sp === 'boathouse' ? null : r;
    };
    // What stands on one cell.
    const buildCell = (r) => {
        if (used.has(r.lot)) return;
        if (r.w < 8 || r.d < 8) return;
        if (inLake(r.cx, r.cz, 10) || inPad(r.cx, r.cz)) return;
        if (inPark(r.cx, r.cz, 15)) return;
        // a cell always draws the same random numbers, whatever was built before it
        rng.next = mulberry32((Math.imul(r.i + 1, 73856093) ^ Math.imul(r.j + 1, 19349663) ^ Math.imul(seed + 7, 83492791)) >>> 0);
        setLot(r.lot);
        curCell = r;
        const ds = DISTRICTS[r.d0];
        if (dist.claim(r, ds)) return;
        if (SWAMP_KINDS.has(ds.kind)) { swamp.cell(r, ds); return; }
        if (!cellLand(r)) { coastCell(r, ds.kind); return; }
        if (!special.has(r.lot)) { const cs = cornerSpecial(r); if (cs) special.set(r.lot, cs); }
        switch (ds.kind) {
            case 'downtown': downtown(r); break;
            case 'midtown': downtown(r, { x: ds.seed[0], z: ds.seed[1], rad: 1000, k: 0.5, tall: 0.45 }); break;
            // (HD map: Calle Verde's low pastel blocks, Lumen Yards' painted warehouses among the brick blocks)
            case 'old': if (ds.look === 'havana') oldQuarter(r, OQ_HAVANA); else oldQuarter(r); break;
            case 'blocks': if (ds.look === 'arts' && hash2(r.i, r.j, seed + 611) < 0.45) artsYard(r); else county.blocks(r, ds); break;
            case 'beach': boardwalk(r); break;
            case 'docks': harborside(r); break;
            case 'villas': sunset(r); break;
            case 'industry': case 'foundry': rustbelt(r); break;
            case 'airfield': airfieldCell(r); break;
            case 'ridge': pineCell(r); break;
            case 'suburb': county.suburb(r, ds); break;
            case 'village': county.village(r, ds); break;
            case 'golf': county.golf(r, ds); break;
            case 'town': county.town(r, ds); break;
            case 'farm': county.farm(r, ds); break;
            case 'forest': case 'woods': county.forest(r, ds); break;
            case 'quarry': county.quarry(r, ds); break;
            default: dist.build(r, ds);
        }
        dist.after(r, ds);
    };

    // ------------------------------------------------------------ chunks
    // The land is built in chunks of 200 m square (a spatial hash on the world's x and z),
    // each in two stages:
    //   1  what stands on the cells whose middle lies in the chunk and along the streets
    //      whose middle does (a few cells at a time, so no frame waits for a whole chunk)
    //   2  the trees of its open land, which need to know what the chunks round it built
    // A chunk's content has the same lists as the static content (C0), for that piece of
    // land only. world/stream.js asks for chunks as the player moves and drops them again.
    const CHUNK = 200;
    const newChunk = (ci, cj) => ({
        ci, cj, key: (cj + 512) * 1024 + ci + 512, k: 0, stage: 0,
        x0: ci * CHUNK, z0: cj * CHUNK, size: CHUNK, cx: (ci + 0.5) * CHUNK, cz: (cj + 0.5) * CHUNK, rad: CHUNK * 0.71 + 34,
        boxes: [], plain: [], gables: [], cyl: [], trees: [], props: [], parked: [], signs: [], pools: [], ground: [], cols: [], lights: [], tlights: [], containers: [], pads: [], bulbs: [], kit: [],
        landmarks: C0.landmarks, spots: C0.spots, cranes: C0.cranes, platforms: C0.platforms, occ,
    });
    // Is there anything to build in a chunk (land)?
    const chunkHasLand = (ci, cj) => {
        for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) if (plan.district((ci + a / 2) * CHUNK, (cj + b / 2) * CHUNK) !== D.SEA) return true;
        // (open water with one of the Keys' bridges in it: its road is drawn with the chunk)
        return plan.bridgeInChunk(ci, cj);
    };
    // What of the lattice belongs to a chunk: cells, streets and junctions by where their middle is.
    const survey = (ch) => {
        const P = GRID.pitch, m = 80;
        const i0 = Math.max(0, Math.floor((ch.x0 - m - GRID.x0) / P)), i1 = Math.min(nx - 1, Math.ceil((ch.x0 + CHUNK + m - GRID.x0) / P));
        const j0 = Math.max(0, Math.floor((ch.z0 - m - GRID.z0) / P)), j1 = Math.min(nz - 1, Math.ceil((ch.z0 + CHUNK + m - GRID.z0) / P));
        const inside = (x, z) => x >= ch.x0 && x < ch.x0 + CHUNK && z >= ch.z0 && z < ch.z0 + CHUNK;
        ch.cells = []; ch.edges = []; ch.nodes = []; ch.nearBulbs = [];
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const a = j * nx + i;
            if (i < nx - 1 && j < nz - 1 && inside((lx[a] + lx[a + 1] + lx[a + nx] + lx[a + nx + 1]) / 4, (lz[a] + lz[a + 1] + lz[a + nx] + lz[a + nx + 1]) / 4)) { const r = cellAt(i, j); if (r) ch.cells.push(r); }
            for (let w = 0; w < 2; w++) {
                const e = plan.edgeAt(i, j, w === 0);
                if (e && inside((plan.nodes[e.a].x + plan.nodes[e.b].x) / 2, (plan.nodes[e.a].z + plan.nodes[e.b].z) / 2)) ch.edges.push(e);
            }
            const ni = plan.gridNode[a];
            if (ni >= 0) {
                const n = plan.nodes[ni];
                if (isBulb(n)) { const bl = { x: n.x, z: n.z, y: n.y, r: 9.5, node: n.id }; ch.nearBulbs.push(bl); if (inside(n.x, n.z)) { ch.bulbs.push(bl); mark(n.x - 9.5, n.z - 9.5, n.x + 9.5, n.z + 9.5, 1); } }
                if (inside(n.x, n.z)) ch.nodes.push(n);
            }
        }
        // the Miami quarter's streets, junctions and buildings (world/miami/region.js)
        if (plan.miami && plan.miami.chunks) plan.miami.survey(plan, ch, isBulb);
    };
    const MCTX = { crane: (x, z, g, out) => dist.M.crane(x, z, g, out), containerYard: (x0, z0, x1, z1, g) => containerYard(x0, z0, x1, z1, g), portId: DISTRICTS.findIndex((d) => d.miami && d.kind === 'port') };
    const KERBS_DRY = CITYMAP && CITY_DEF.kerbsDry === true;
    const CELL_LISTS = ['boxes', 'plain', 'gables', 'cyl', 'trees', 'props', 'parked', 'signs', 'pools', 'cols', 'lights', 'tlights', 'containers', 'pads', 'kit'], cellN = {};
    const fwMark = (e) => {
        const A = plan.nodes[e.a], B = plan.nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, off = e.off || 0;
        const hw = e.fw ? e.hw + 0.6 : e.tube ? plan.tubeHalf(e) + 5 : (e.deckW || 11) / 2, n = Math.max(1, Math.ceil(e.len / 3)), m = Math.max(1, Math.ceil(hw / 1.5));
        for (let k = 0; k <= n; k++) for (let q = -m; q <= m; q++) { const x = A.x + dx * e.len * k / n - dz * (off + hw * q / m), z = A.z + dz * e.len * k / n + dx * (off + hw * q / m); mark(x - 1.6, z - 1.6, x + 1.6, z + 1.6, 1); }
    };
    const fwClear = (ch) => {
        const M = plan.miami, onFw = (o) => M.fwAt(plan, o.x, o.z, o.y ?? o.y0 ?? H(o.x, o.z));
        // (and what stood down in a freeway's cutting or a tunnel's approach, below the ground as it was: a street's lamp, bin or tree on the cutting's floor or side)
        // (round 23: a city whose module says `kerbsDry: true` (Houston, its streets along the bayous' channels) also loses what
        // would stand in the water at the edge of a kerb; every other city as before)
        const low = (o) => { const g = H(o.x, o.z); return g < -0.2 && (o.y ?? o.y0 ?? g) < 0.2 && (KERBS_DRY || plan.lowAt(o.x, o.z) > 0); };
        const on = (o) => onFw(o) || low(o);
        const keep = (list) => { let any = false; for (let k = 0; k < list.length; k++) if (on(list[k])) { any = true; break; } return any ? list.filter((o) => !on(o)) : list; };
        ch.props = keep(ch.props); ch.trees = keep(ch.trees); ch.parked = keep(ch.parked);
        { let any = false; for (const l of ch.lights) if (l.kind === 'lamp' && M.fwAt(plan, l.x, l.z, l.gy ?? H(l.x, l.z))) { any = true; break; } if (any) ch.lights = ch.lights.filter((l) => !(l.kind === 'lamp' && M.fwAt(plan, l.x, l.z, l.gy ?? H(l.x, l.z)))); }
        { let any = false; for (const c of ch.cols) if (c.t === 'circle' && c.r < 1 && M.fwAt(plan, c.x, c.z, c.y0 + 0.5)) { any = true; break; } if (any) ch.cols = ch.cols.filter((c) => !(c.t === 'circle' && c.r < 1 && M.fwAt(plan, c.x, c.z, c.y0 + 0.5))); }
    };
    // One piece of stage 1; true when the stage is done.
    const stepChunk = (ch) => {
        C = ch;
        if (!ch.cells) survey(ch);
        G.bulbs = ch.nearBulbs;
        if (ch.k < ch.cells.length) {
            const end = Math.min(ch.cells.length, ch.k + 6);
            for (; ch.k < end; ch.k++) {
                if (!CITYMAP || !tidy) { buildCell(ch.cells[ch.k]); continue; }
                // (round 22, a city's belt: a lot whose buildings, walls or hedges reach into a real street that crosses the belt,
                // into a building of the map or a landmark, or lie buried in a hillside, is left open land)
                for (let q = 0; q < CELL_LISTS.length; q++) cellN[CELL_LISTS[q]] = ch[CELL_LISTS[q]].length;
                buildCell(ch.cells[ch.k]);
                if (tidy.cellBad(ch, cellN, ch.cells[ch.k])) for (let q = 0; q < CELL_LISTS.length; q++) ch[CELL_LISTS[q]].length = cellN[CELL_LISTS[q]];
            }
        } else if (ch.miami && !ch.miamiDone) {
            ch.miamiDone = miamiChunk(G, plan.miami, ch, MCTX);
        } else {
            // (round 22, a city) a freeway's strip, a deck and a tunnel's lid are taken ground: no tree is planted there afterwards
            if (CITYMAP) for (const e of ch.edges) if (e.fw || e.span || e.tube) fwMark(e);
            for (const e of ch.edges) { if (e.bridge || e.fw || e.tube) continue; street(e); if (roadside) roadside(e); }      // (a bridge of the Keys is built whole: world/keys/bridges.js; round 20: the roadside, world/roadside.js)
            for (const n of ch.nodes) { if (n.signal) signals(n); if (n.edges.length === 1) barriers(n); }
            // (round 22, a city) what a street beside a freeway's strip stood on it (a lamp post, a tree, a parked car) is taken off again
            if (CITYMAP && plan.miami && plan.miami.fwCells) fwClear(ch);
            if (tidy && (CITYMAP || ch.miami)) tidy.clean(ch);      // (round 22: nothing left standing in a roadway or inside a building)
            keepClean(ch);      // (round 31: nor on a pavement's walking lane, a drive or a car park; every edition)
            ch.stage = 1;
        }
        setLot(-1);
        C = C0;
        return ch.stage >= 1;
    };
    // The surface of a cell's lot, for the maps of the ground that are painted once for
    // the whole land (the lots themselves are only known where a region has been built).
    const cellGround = (i, j) => {
        const r = cellAt(i, j);
        const type = r ? cellType(r, i, j) : null;
        if (!type) return null;
        r.type = type;
        // (the open land's lots reach to the kerb where no street runs: widened once, however often asked)
        if (!r.grown && (r.kind === 'farm' || r.kind === 'golf' || type === 'forest')) { r.grown = true; r.x0 -= r.W ? 0 : 0.6; r.x1 += r.E ? 0 : 0.6; r.z0 -= r.N ? 0 : 0.6; r.z1 += r.S ? 0 : 0.6; }
        return r;
    };
    // The surface type of a cell's lot (null: none, too small or awash). Changes nothing.
    const cellType = (r, i, j) => {
        if (r.w < 8 || r.d < 8 || H(r.cx, r.cz) < 2.2) return null;
        let type = null;
        switch (r.kind) {
            case 'downtown': case 'midtown': case 'blocks': case 'beach': type = 'plaza'; break;
            case 'old': type = 'cobble'; break;
            case 'docks': type = 'concrete'; break;
            case 'industry': case 'foundry': type = hash2(i, j, seed + 31) < 0.35 ? 'dirt' : 'concrete'; break;
            case 'airfield': type = 'desert'; break;
            case 'ridge': case 'forest': case 'woods': type = 'forest'; break;
            case 'villas': type = 'grass'; break;
            case 'suburb': case 'village': case 'town': type = 'lawn'; break;
            case 'golf': type = 'fairway'; break;
            case 'farm': type = cropOf(i, j, seed); break;
            case 'quarry': type = Math.hypot(r.cx - QUARRY.x, r.cz - QUARRY.z) < QUARRY.r + 90 ? 'gravel' : 'forest'; break;
            case 'deco': case 'towers': type = 'plaza'; break;
            case 'marina': type = 'lawn'; break;
            case 'port': type = 'concrete'; break;
            case 'airport': type = dist && dist.M.inField(r.cx, r.cz) ? 'grass' : 'concrete'; break;
            case 'civic': type = 'park'; break;
            case 'key': type = 'grass'; break;
            case 'keytown': type = 'lawn'; break;
        }
        return type;
    };

    function downtown(r, o = DT) {
        const cen = clamp(1 - Math.hypot(r.cx - o.x, r.cz - o.z) / o.rad, 0, 1) * o.k;
        const roll = rng.next();
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        if (roll < 0.07) {
            // A small plaza with trees and benches.
            for (let k = 0; k < 4; k++) tree(r.cx + rng.float(-r.w / 3, r.w / 3), r.cz + rng.float(-r.d / 3, r.d / 3), TREE.BROAD, rng.float(0.8, 1.1));
            cyl(r.cx, g, r.cz, 3.2, 0.6, 0xb8b0a2, { kind: 1 });
            C.pools.push({ x: r.cx, z: r.cz, y: g + 0.55, w: 5.6, d: 5.6, round: true });
            for (let k = 0; k < 3; k++) prop(PROP.BENCH, r.cx + rng.float(-r.w / 3, r.w / 3), r.cz + rng.float(-r.d / 3, r.d / 3), rng.float(0, 6.28));
            return;
        }
        if (roll < 0.13) {
            // Parking garage.
            const h = 3.4 * rng.int(3, 5);
            const b = box(r.cx, r.cz, r.w - 2, r.d - 2, g, h, FAC.CONCRETE, 0);
            cornice(b.x, b.z, b.w, b.d, g + h, 0x9c9a94);
            return;
        }
        const styles = [FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.OFFICE, FAC.DARK_GOLD, FAC.MODERN, FAC.OFFICE, FAC.GLASS_BLUE];
        const split = r.w > 30 && r.d > 30 && rng.chance(0.22);
        const parts = [];
        if (split) {
            if (rng.chance(0.5)) {
                const m = lerp(r.x0, r.x1, rng.float(0.4, 0.6));
                parts.push({ x0: r.x0, x1: m - 1, z0: r.z0, z1: r.z1 }, { x0: m + 1, x1: r.x1, z0: r.z0, z1: r.z1 });
            } else {
                const m = lerp(r.z0, r.z1, rng.float(0.4, 0.6));
                parts.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: m - 1 }, { x0: r.x0, x1: r.x1, z0: m + 1, z1: r.z1 });
            }
        } else parts.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
        for (const p of parts) {
            const set = rng.float(0.3, 2.0);
            const w = p.x1 - p.x0 - set * 2, dd = p.z1 - p.z0 - set * 2;
            if (w < 8 || dd < 8) continue;
            const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2;
            const style = rng.pick(styles);
            let hgt = lerp(22, 70, cen) * rng.float(0.55, 1.45);
            if (rng.chance(0.18 * cen + 0.03)) hgt += rng.float(50, 110) * o.tall;
            if (split) hgt *= 0.75;
            hgt = Math.max(14, hgt);
            const podium = rng.chance(0.55) && hgt > 40;
            const gg = minH(x - w / 2, z - dd / 2, x + w / 2, z + dd / 2);
            if (podium) {
                const ph = rng.pick([9.2, 13.8]);
                const pb = box(x, z, w, dd, gg, ph, rng.pick([FAC.CONCRETE, FAC.OFFICE, FAC.STUCCO]), 1);
                shopSigns(pb, gg, roadFaces(r));
                // (a tower never comes out thinner than five metres)
                const ins = Math.max(0.5, Math.min(rng.float(2.5, 6), (Math.min(w, dd) - 5) / 2));
                const tw = w - ins * 2, td = dd - ins * 2;
                const tb = box(x, z, tw, td, gg + ph, hgt - ph, style, 0, { bury: 0.5, collide: false });
                C.cols.push({ t: 'box', x, z, hx: tw / 2, hz: td / 2, y0: gg + ph, y1: gg + hgt });
                let top = gg + hgt;
                if (hgt > 80 && rng.chance(0.6) && Math.min(tw, td) > 11) {
                    const s2 = Math.min(rng.float(3, 6), (Math.min(tw, td) - 5) / 2), th = rng.float(12, 30);
                    box(x, z, tw - s2 * 2, td - s2 * 2, top, th, style, 0, { bury: 0.5, collide: false });
                    top += th;
                    roofStuff(x, z, tw - s2 * 2, td - s2 * 2, top, true);
                } else {
                    roofStuff(x, z, tw, td, top, hgt > 70);
                }
                cornice(x, z, tb.w, tb.d, gg + hgt, 0x8a8f96);
                plain(x, gg + ph, z, w, 0.8, dd, 0x8c8a86);
            } else {
                const b = box(x, z, w, dd, gg, hgt, style, 1);
                shopSigns(b, gg, roadFaces(r));
                cornice(x, z, w, dd, gg + hgt, style === FAC.OFFICE ? 0xb8b2a6 : 0x7f868f);
                let top = gg + hgt;
                if (hgt > 60 && rng.chance(0.5) && Math.min(w, dd) > 11) {
                    const s2 = Math.min(rng.float(3, 7), (Math.min(w, dd) - 5) / 2), th = rng.float(10, 24);
                    box(x, z, w - s2 * 2, dd - s2 * 2, top, th, style, 0, { bury: 0.5, collide: false });
                    top += th;
                    roofStuff(x, z, w - s2 * 2, dd - s2 * 2, top, true);
                } else roofStuff(x, z, w, dd, top, hgt > 70);
            }
        }
    }

    // o: storeys, how many ground floors on busy streets are shops, the paving.
    function oldQuarter(r, o = OQ) {
        const g0 = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, o.ground);
        const dep = Math.min(rng.float(9, 12), Math.min(r.w, r.d) / 2 - 1);
        const units = [];
        const row = (ax0, ax1, fixed0, fixed1, alongX, face, roadE) => {
            let a = ax0;
            while (a < ax1 - 3) {
                let wU = rng.float(o.unit[0], o.unit[1]);
                if (ax1 - (a + wU) < 5) wU = ax1 - a;
                units.push({ alongX, a0: a, a1: a + wU, f0: fixed0, f1: fixed1, face, roadE });
                a += wU;
            }
        };
        if (r.d < dep * 2 + 4 || r.w < dep * 2 + 4) {
            // A small block: one row of houses.
            if (r.w >= r.d) row(r.x0, r.x1, r.z0, r.z1, true, r.N ? 0 : 2, r.N || r.S);
            else row(r.z0, r.z1, r.x0, r.x1, false, r.W ? 3 : 1, r.W || r.E);
        } else {
            row(r.x0, r.x1, r.z0, r.z0 + dep, true, 0, r.N);
            row(r.x0, r.x1, r.z1 - dep, r.z1, true, 2, r.S);
            row(r.z0 + dep, r.z1 - dep, r.x0, r.x0 + dep, false, 3, r.W);
            row(r.z0 + dep, r.z1 - dep, r.x1 - dep, r.x1, false, 1, r.E);
            // Courtyard.
            ground(r.x0 + dep, r.z0 + dep, r.x1 - dep, r.z1 - dep, 'grass');
            if (rng.chance(0.7)) tree(r.cx + rng.float(-2, 2), r.cz + rng.float(-2, 2), TREE.BROAD, rng.float(0.7, 1.0));
        }
        for (const u of units) {
            const x0 = u.alongX ? u.a0 : u.f0, x1 = u.alongX ? u.a1 : u.f1;
            const z0 = u.alongX ? u.f0 : u.a0, z1 = u.alongX ? u.f1 : u.a1;
            const w = x1 - x0 - 0.1, dd = z1 - z0 - 0.1;
            if (w < 3 || dd < 3) continue;
            const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
            const style = rng.pick(o.styles || [FAC.BRICK_RED, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.BRICK_BROWN]);
            const floors = rng.int(o.floors[0], o.floors[1]);
            const hgt = floors * 3.4 + (rng.chance(0.5) ? 0.6 : 0);
            const g = minH(x0, z0, x1, z1);
            const shop = bigRoad(u.roadE) && rng.chance(o.shop);
            const b = box(x, z, w, dd, g, hgt, style, shop ? 1 : 0, { tint: o.tint ? rng.float(o.tint[0], o.tint[1]) : rng.float(0.78, 1.1) });
            if (shop) shopSigns(b, g, [u.face]);
            if (rng.chance(0.45)) {
                const rot = u.alongX ? 0 : Math.PI / 2;
                gable(x, z, w + 0.4, dd + 0.4, g + hgt, rng.float(2.2, 3.6), rot, rng.pick(o.roofs || [0x8a3b2a, 0x6e4a3a, 0x5b5f66, 0x7c3326]));
            } else {
                plain(x, g + hgt - 0.5, z, w + 0.4, 0.5, dd + 0.4, rng.pick([0xd8d0c0, 0xb9b1a3, 0x9c8f80]));
                if (rng.chance(0.35)) roofStuff(x, z, w, dd, g + hgt, false, 1);
            }
        }
        void g0;
    }

    function boardwalk(r) {
        const shoreD = plan.inland(r.cx, r.cz);
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        if (shoreD < 170 && rng.chance(0.75)) {
            // Beach hotel.
            const w = r.w - rng.float(2, 5), dd = r.d - rng.float(2, 5);
            const floors = rng.int(7, 22);
            const hgt = 4.6 + floors * 3.2;
            const style = rng.pick([FAC.HOTEL, FAC.HOTEL, FAC.STUCCO, FAC.MODERN]);
            const b = box(r.cx, r.cz, w, dd, g, hgt, style, 1);
            shopSigns(b, g, roadFaces(r));
            cornice(r.cx, r.cz, w, dd, g + hgt, 0xe8e2d6);
            roofStuff(r.cx, r.cz, w, dd, g + hgt, false);
            if (rng.chance(0.75)) {
                const idx = SIGN_HOTEL0 + rng.int(0, HOTELS.length - 1);
                const sw = Math.min(w * 0.8, 16);
                sign(r.cx, g + hgt + 2.0, r.cz + dd / 2 - 0.5, 0, sw, sw * 0.2, idx);
                plain(r.cx, g + hgt, r.cz + dd / 2 - 0.8, sw, 0.3, 0.3, 0x555555);
            }
            for (let k = 0; k < 2; k++) tree(r.cx + rng.float(-r.w / 2, r.w / 2), r.z1 + 1.2, TREE.PALM, rng.float(0.9, 1.2));
        } else {
            const n = r.w > 30 ? 2 : 1;
            for (let k = 0; k < n; k++) {
                const x0 = n === 1 ? r.x0 : (k === 0 ? r.x0 : r.cx + 0.5), x1 = n === 1 ? r.x1 : (k === 0 ? r.cx - 0.5 : r.x1);
                const w = x1 - x0 - 1, x = (x0 + x1) / 2;
                const dd = r.d - 2;
                const floors = rng.int(1, 4);
                const hgt = 4.6 + floors * 3.3;
                const gg = minH(x0, r.z0, x1, r.z1);
                const b = box(x, r.cz, w, dd, gg, hgt, rng.pick([FAC.STUCCO, FAC.HOTEL, FAC.MODERN, FAC.STUCCO]), 1, { tint: rng.float(0.85, 1.1) });
                shopSigns(b, gg, roadFaces(r));
                cornice(x, r.cz, w, dd, gg + hgt, rng.pick([0xf0e8da, 0xe0d2bc, 0xd9e6ea]));
                roofStuff(x, r.cz, w, dd, gg + hgt, false);
            }
        }
    }

    function harborside(r) {
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const roll = rng.next();
        if (roll < 0.25 && r.w > 20 && r.d > 20) {
            containerYard(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, g);
            return;
        }
        const w = r.w - rng.float(2, 6), dd = r.d - rng.float(2, 6);
        const style = rng.pick([FAC.METAL_SHED, FAC.METAL_SHED, FAC.FACTORY, FAC.BRICK_BROWN, FAC.CONCRETE]);
        const hgt = style === FAC.BRICK_BROWN ? 3.6 * rng.int(2, 5) : rng.float(9, 16);
        const b = box(r.cx, r.cz, w, dd, g, hgt, style, 0, { tint: rng.float(0.75, 1.1) });
        if (style === FAC.METAL_SHED) {
            // (round 18: a gable turned a quarter takes its width along z: the two sizes swapped with it, or the roof
            // overhung the walls by the difference, the owner's flat grey slabs floating above the buildings)
            gable(r.cx, r.cz, w > dd ? w + 0.3 : dd + 0.3, w > dd ? dd + 0.3 : w + 0.3, g + hgt, Math.min(w, dd) * 0.12, w > dd ? 0 : Math.PI / 2, rng.pick([0x7c858c, 0x5e6e78, 0x8a8d84]));
            // a ridge vent along the roof and two ventilator housings on it, by the shed's own numbers (not the lot's random stream)
            const ry = g + hgt + Math.min(w, dd) * 0.12 - 0.15, along = w > dd, len = (along ? w : dd) * 0.6;
            plain(r.cx, ry, r.cz, along ? len : 0.7, 0.6, along ? 0.7 : len, 0x6a7178);
            for (let k = 0; k < 2; k++) { const t = (hash3(Math.round(r.cx), Math.round(r.cz), k, 6161) - 0.5) * len * 0.8; plain(r.cx + (along ? t : 0), ry + 0.6, r.cz + (along ? 0 : t), 1.0, 0.7, 1.0, 0x8a9096); }
        }
        else { cornice(r.cx, r.cz, w, dd, g + hgt, 0x8a8278); roofStuff(r.cx, r.cz, w, dd, g + hgt, false, 1); }
        if (rng.chance(0.55)) {
            const faces = roadFaces(r); if (faces.length) {
                const f = rng.pick(faces), idx = SIGN_FIRM0 + rng.int(0, FIRMS.length - 1);
                const sw = Math.min((f % 2 === 0 ? w : dd) * 0.6, 14), sy = g + hgt - 2.2;
                if (f === 0) sign(r.cx, sy, b.z - dd / 2 - 0.12, Math.PI, sw, sw * 0.2, idx);
                else if (f === 2) sign(r.cx, sy, b.z + dd / 2 + 0.12, 0, sw, sw * 0.2, idx);
                else if (f === 1) sign(b.x + w / 2 + 0.12, sy, r.cz, Math.PI / 2, sw, sw * 0.2, idx);
                else sign(b.x - w / 2 - 0.12, sy, r.cz, -Math.PI / 2, sw, sw * 0.2, idx);
            }
        }
        // Parked vans and pickups in the yard.
        if (rng.chance(0.5)) parkedCar(r.x0 + 3, r.z1 - 3, 0, rng.pick(['van', 'pickup']));
    }

    function containerYard(x0, z0, x1, z1, g) {
        const cols = [0xb03a2e, 0x2e6fb0, 0x2f8f4e, 0xd8a12a, 0x7a3e9a, 0xd85a1a, 0x5a6b74, 0x1f4f7f, 0x9b2f2f, 0xe3e3e3];
        const L = 12.2, Wc = 2.45, Hc = 2.6;
        const along = x1 - x0 > z1 - z0;
        const len = along ? x1 - x0 : z1 - z0, wid = along ? z1 - z0 : x1 - x0;
        const nL = Math.floor(len / (L + 1.2)), nW = Math.floor(wid / (Wc + 0.25));
        for (let a = 0; a < nL; a++) {
            for (let b = 0; b < nW; b++) {
                if ((b % 6) === 5) continue;   // aisles
                const stack = rng.int(0, 4);
                const cx = along ? x0 + (a + 0.5) * (L + 1.2) : x0 + (b + 0.5) * (Wc + 0.25);
                const cz = along ? z0 + (b + 0.5) * (Wc + 0.25) : z0 + (a + 0.5) * (L + 1.2);
                // (round 12: the stack from the lowest ground under its own box, never above the yard's height: 6 to 8 cm in the air)
                const hxc = along ? L / 2 : Wc / 2, hzc = along ? Wc / 2 : L / 2, gb = stack > 0 ? Math.min(g, minH(cx - hxc, cz - hzc, cx + hxc, cz + hzc) - 0.02) : g;
                for (let s = 0; s < stack; s++) {
                    C.containers.push({ x: cx, y: gb + s * Hc, z: cz, rot: along ? 0 : Math.PI / 2, color: rng.pick(cols) });
                }
                if (stack > 0) C.cols.push({ t: 'box', x: cx, z: cz, hx: hxc, hz: hzc, y0: gb, y1: gb + stack * Hc });
            }
        }
        mark(x0, z0, x1, z1, 2);
    }

    function sunset(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'grass');
        const faces = roadFaces(r);
        const front = faces.length ? rng.pick(faces) : 2;
        const w = Math.min(r.w - 10, rng.float(10, 17)), dd = Math.min(r.d - 10, rng.float(9, 14));
        if (w < 6 || dd < 6) return;
        // House stands towards the road it faces.
        let x = r.cx, z = r.cz;
        const setb = rng.float(6, 9);
        if (front === 0) z = r.z0 + setb + dd / 2; else if (front === 2) z = r.z1 - setb - dd / 2;
        else if (front === 1) x = r.x1 - setb - w / 2; else x = r.x0 + setb + w / 2;
        const g = minH(x - w / 2, z - dd / 2, x + w / 2, z + dd / 2);
        const style = rng.pick([FAC.HOUSE, FAC.HOUSE, FAC.STUCCO, FAC.MODERN]);
        const floors = rng.int(1, 2);
        const hgt = floors * 3.1 + 0.4;
        box(x, z, w, dd, g, hgt, style, 0, { tint: rng.float(0.85, 1.12) });
        if (style !== FAC.MODERN && rng.chance(0.8)) {
            gable(x, z, (w > dd ? w : dd) + 0.8, (w > dd ? dd : w) + 0.8, g + hgt, rng.float(2.4, 3.6), w > dd ? 0 : Math.PI / 2,      // (round 18: sizes swapped with the turn)
                rng.pick([0xa0482e, 0x8c3b2b, 0x5d5f63, 0x6b4a36, 0x3f4a55]));
        } else {
            plain(x, g + hgt - 0.3, z, w + 0.6, 0.35, dd + 0.6, 0xeeeeea);
            if (rng.chance(0.5)) box(x + w * 0.2, z + dd * 0.1, w * 0.5, dd * 0.6, g + hgt, 3.0, style, 0, { bury: 0.3, collide: false });
        }
        // Pool behind, garden trees, a hedge along the road.
        const backX = front === 1 ? -1 : front === 3 ? 1 : 0, backZ = front === 0 ? 1 : front === 2 ? -1 : 0;
        if (rng.chance(0.55)) {
            const px = x + backX * (w / 2 + 5), pz = z + backZ * (dd / 2 + 5);
            if (px > r.x0 + 4 && px < r.x1 - 4 && pz > r.z0 + 4 && pz < r.z1 - 4) {
                const pw = backX ? 4 : 8, pd = backX ? 8 : 4;
                const pg = H(px, pz);
                plain(px, pg - 0.3, pz, pw + 1.2, 0.42, pd + 1.2, 0xe9e4da);
                C.pools.push({ x: px, z: pz, y: pg + 0.1, w: pw, d: pd });
            }
        }
        for (let k = 0; k < rng.int(2, 5); k++) {
            const tx = rng.float(r.x0 + 2, r.x1 - 2), tz = rng.float(r.z0 + 2, r.z1 - 2);
            if (Math.abs(tx - x) < w / 2 + 2 && Math.abs(tz - z) < dd / 2 + 2) continue;
            tree(tx, tz, rng.chance(0.25) ? TREE.CYPRESS : rng.chance(0.2) ? TREE.PALM : TREE.BROAD, rng.float(0.7, 1.15));
        }
        for (const f of faces) {
            if (!rng.chance(0.6)) continue;
            const hc = 0x3d6b35;
            const gap = 4;
            if (f === 0 || f === 2) {
                const zz = f === 0 ? r.z0 + 0.6 : r.z1 - 0.6;
                const l1 = (x - gap) - r.x0, l2 = r.x1 - (x + gap);
                if (l1 > 1) plain(r.x0 + l1 / 2, H(r.x0 + l1 / 2, zz) - 0.2, zz, l1, 1.5, 0.9, hc, { collide: true });
                if (l2 > 1) plain(x + gap + l2 / 2, H(x + gap + l2 / 2, zz) - 0.2, zz, l2, 1.5, 0.9, hc, { collide: true });
            } else {
                const xx = f === 3 ? r.x0 + 0.6 : r.x1 - 0.6;
                const l1 = (z - gap) - r.z0, l2 = r.z1 - (z + gap);
                if (l1 > 1) plain(xx, H(xx, r.z0 + l1 / 2) - 0.2, r.z0 + l1 / 2, 0.9, 1.5, l1, hc, { collide: true });
                if (l2 > 1) plain(xx, H(xx, z + gap + l2 / 2) - 0.2, z + gap + l2 / 2, 0.9, 1.5, l2, hc, { collide: true });
            }
        }
        // Driveway car.
        if (rng.chance(0.45)) {
            const cx = x + (front === 1 ? w / 2 + 3.5 : front === 3 ? -w / 2 - 3.5 : w * 0.3);
            const cz = z + (front === 0 ? -dd / 2 - 3.5 : front === 2 ? dd / 2 + 3.5 : dd * 0.3);
            parkedCar(cx, cz, front === 0 || front === 2 ? 0 : Math.PI / 2, rng.pick(['suv', 'saloon', 'super', 'muscle', 'hatch']));
        }
    }

    // (HD map) Lumen Yards: a one- or two-storey warehouse turned gallery, its walls painted in big blocks of
    // colour (the murals), a roll-up door, cars and a food truck's spot at the kerb
    function artsYard(r) {
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const w = r.w - rng.float(2, 5), dd = r.d - rng.float(2, 5), hgt = rng.pick([5.5, 7, 9.5]);
        const b = box(r.cx, r.cz, w, dd, g, hgt, rng.pick([FAC.FACTORY, FAC.BRICK_RED, FAC.CONCRETE, FAC.METAL_SHED]), 0, { tint: rng.float(0.85, 1.1) });
        plain(r.cx, g + hgt - 0.3, r.cz, w + 0.3, 0.4, dd + 0.3, 0x9a968e);
        const MURAL = [0xff4f8b, 0x00abeb, 0xffc837, 0x31b36b, 0x8a4fff, 0xff7a2a, 0x2ad4c8, 0xf2f2f2];
        const faces = roadFaces(r);
        for (const f of faces.length ? faces : [0]) {
            const along = f === 0 || f === 2, L = along ? w : dd;
            const n = Math.max(1, Math.floor(L / 9));
            for (let k = 0; k < n; k++) {
                const u = -L / 2 + (k + 0.5) * (L / n), hh = rng.float(hgt * 0.45, hgt * 0.9), ww = L / n - rng.float(0.6, 2.5), c = rng.pick(MURAL);
                const y = g + rng.float(0.2, hgt - hh - 0.1);
                if (f === 0) plain(r.cx + u, y, r.cz - dd / 2 - 0.06, ww, hh, 0.06, c);
                else if (f === 2) plain(r.cx + u, y, r.cz + dd / 2 + 0.06, ww, hh, 0.06, c);
                else if (f === 1) plain(r.cx + w / 2 + 0.06, y, r.cz + u, 0.06, hh, ww, c);
                else plain(r.cx - w / 2 - 0.06, y, r.cz + u, 0.06, hh, ww, c);
            }
        }
        if (faces.length && rng.chance(0.6)) shopSigns(b, g, [faces[0]]);
        for (let k = rng.int(0, 2); k > 0; k--) parkedCar(rng.float(r.x0 + 4, r.x1 - 4), r.z1 - 2.5, 0, rng.pick(['hatch', 'van', 'saloon', 'pickup']));
    }
    function rustbelt(r) {
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        const roll = rng.next();
        ground(r.x0, r.z0, r.x1, r.z1, roll < 0.35 ? 'dirt' : 'concrete');
        if (roll < 0.5) {
            const w = r.w - rng.float(3, 8), dd = r.d - rng.float(3, 8);
            const style = rng.pick([FAC.FACTORY, FAC.FACTORY, FAC.METAL_SHED, FAC.CONCRETE]);
            const hgt = rng.float(9, 17);
            box(r.cx, r.cz, w, dd, g, hgt, style, 0, { tint: rng.float(0.7, 1.05) });
            // Saw-tooth roof lights.
            const n = Math.floor(w / 8);
            // (round 18: each tooth spans its share of the width along x and the whole depth along z, its ridge along z:
            // turned a quarter, they stuck out past the end walls by the depth, as flat grey slabs over the walls)
            for (let k = 0; k < n; k++) gable(r.cx - w / 2 + (k + 0.5) * (w / n), r.cz, w / n, dd, g + hgt, 2.2, 0, 0x6f7377);
            // (round 18) a parapet round the roof, so the teeth stand inside a wall top, not on a bare edge
            { const pc = 0x6a6660, py = g + hgt - 0.05, ph = 0.9, pt = 0.3;
                const A = { asIs: true };
                plain(r.cx, py, r.cz - dd / 2 + pt / 2, w, ph, pt, pc, A); plain(r.cx, py, r.cz + dd / 2 - pt / 2, w, ph, pt, pc, A);
                plain(r.cx - w / 2 + pt / 2, py, r.cz, pt, ph, dd, pc, A); plain(r.cx + w / 2 - pt / 2, py, r.cz, pt, ph, dd, pc, A); }
            if (rng.chance(0.4)) cyl(r.cx + w / 2 - 3, g, r.cz - dd / 2 + 3, rng.float(1.0, 1.8), hgt + rng.float(10, 25), 0x8a6a5a, { kind: 4 });
            if (rng.chance(0.4)) {
                const faces = roadFaces(r);
                if (faces.length) {
                    const f = faces[0], idx = SIGN_FIRM0 + rng.int(0, FIRMS.length - 1);
                    const sw = Math.min(12, (f % 2 === 0 ? w : dd) * 0.5);
                    if (f === 0) sign(r.cx, g + hgt - 2.5, r.cz - dd / 2 - 0.12, Math.PI, sw, sw * 0.2, idx);
                    else if (f === 2) sign(r.cx, g + hgt - 2.5, r.cz + dd / 2 + 0.12, 0, sw, sw * 0.2, idx);
                    else if (f === 1) sign(r.cx + w / 2 + 0.12, g + hgt - 2.5, r.cz, Math.PI / 2, sw, sw * 0.2, idx);
                    else sign(r.cx - w / 2 - 0.12, g + hgt - 2.5, r.cz, -Math.PI / 2, sw, sw * 0.2, idx);
                }
            }
        } else if (roll < 0.72) {
            // Tank farm.
            const n = rng.int(2, 4);
            for (let k = 0; k < n; k++) {
                const tr = rng.float(4.5, 8);
                const tx = rng.float(r.x0 + tr + 1, r.x1 - tr - 1), tz = rng.float(r.z0 + tr + 1, r.z1 - tr - 1);
                cyl(tx, H(tx, tz), tz, tr, rng.float(7, 15), rng.pick([0xd9d6cf, 0xbfc4c6, 0x9aa5a8]), { kind: 5 });
                mark(tx - tr, tz - tr, tx + tr, tz + tr, 2);
            }
            plain(r.cx, g + 4, r.cz, r.w - 6, 0.6, 0.6, 0x7a6a5a);
            // (the pipe on trestles every 8 m: it ran across the yard 4 m up with nothing under it)
            for (let t = -(r.w - 6) / 2 + 1; t <= (r.w - 6) / 2 - 1; t += 8) plain(r.cx + t, H(r.cx + t, r.cz), r.cz, 0.3, g + 4 - H(r.cx + t, r.cz), 0.3, 0x5a5048);
        } else if (roll < 0.86) {
            // Scrap and gravel heaps, trucks.
            for (let k = 0; k < 3; k++) {
                const hx = rng.float(r.x0 + 5, r.x1 - 5), hz = rng.float(r.z0 + 5, r.z1 - 5);
                gable(hx, hz, rng.float(6, 10), rng.float(6, 10), H(hx, hz) - 0.2, rng.float(2, 4), rng.float(0, 3), rng.pick([0x6a5a48, 0x7a7a74, 0x5b4636]));
                C.cols.push({ t: 'box', x: hx, z: hz, hx: 3, hz: 3, y0: H(hx, hz), y1: H(hx, hz) + 3 });
            }
            parkedCar(r.cx, r.cz, rng.chance(0.5) ? 0 : Math.PI / 2, 'pickup');
        } else {
            const w = Math.min(r.w - 6, 18), dd = Math.min(r.d - 6, 14);
            box(r.cx, r.cz, w, dd, g, 3.6 * rng.int(1, 3), FAC.BRICK_BROWN, 0);
            cyl(r.cx + w / 2 + 3, g, r.cz, 1.6, rng.float(25, 40), 0x7e5a48, { kind: 4 });
        }
        // Chain-link fence along roads.
        for (const f of roadFaces(r)) {
            if (!rng.chance(0.5)) continue;
            const fc = 0x8a9096;
            if (f === 0 || f === 2) { const zz = f === 0 ? r.z0 + 0.4 : r.z1 - 0.4; plain(r.cx, H(r.cx, zz), zz, r.w - 8, 2.0, 0.08, fc); }
            else { const xx = f === 3 ? r.x0 + 0.4 : r.x1 - 0.4; plain(xx, H(xx, r.cz), r.cz, 0.08, 2.0, r.d - 8, fc); }
        }
    }

    function airfieldCell(r) {
        const g = minH(r.x0, r.z0, r.x1, r.z1);
        ground(r.x0, r.z0, r.x1, r.z1, 'desert');
        const roll = rng.next();
        if (roll < 0.15) {
            const w = Math.min(r.w - 8, 26), dd = Math.min(r.d - 8, 12);
            const b = box(r.cx, r.cz, w, dd, g, 3.4 * rng.int(1, 2), rng.pick([FAC.STUCCO, FAC.MODERN]), 1);
            shopSigns(b, g, roadFaces(r));
            cornice(r.cx, r.cz, w, dd, g + b.h - b.bury, 0xeae0cc);
        } else {
            for (let k = 0; k < rng.int(1, 4); k++) {
                const tx = rng.float(r.x0 + 2, r.x1 - 2), tz = rng.float(r.z0 + 2, r.z1 - 2);
                tree(tx, tz, TREE.CACTUS, rng.float(0.7, 1.3));
            }
        }
    }

    function pineCell(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'forest');
        if (rng.chance(0.18) && (r.N || r.S || r.E || r.W)) {
            const faces = roadFaces(r);
            const f = rng.pick(faces);
            let x = r.cx, z = r.cz;
            if (f === 0) z = r.z0 + 9; else if (f === 2) z = r.z1 - 9; else if (f === 1) x = r.x1 - 9; else x = r.x0 + 9;
            const w = rng.float(7, 10), dd = rng.float(6, 8);
            const g = minH(x - w / 2, z - dd / 2, x + w / 2, z + dd / 2);
            box(x, z, w, dd, g, 3.2, FAC.WOOD, 0, { tint: rng.float(0.8, 1.1) });
            gable(x, z, (w > dd ? w : dd) + 1, (w > dd ? dd : w) + 1, g + 3.2, 2.6, w > dd ? 0 : Math.PI / 2, 0x4a3a2c);      // (round 18: sizes swapped with the turn)
            if (rng.chance(0.6)) parkedCar(x + w / 2 + 3, z, Math.PI / 2, rng.pick(['pickup', 'suv']));
        }
    }

    function coastCell(r, kind) {
        if (dist.coast(r, kind)) return;
        const g = Math.max(1.0, H(r.cx, r.cz));
        if (kind === 'beach' || kind === 'downtown' || kind === 'old') {
            // Beach: umbrellas, palms, a lifeguard tower.
            for (let k = 0; k < 7; k++) {
                const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1);
                const h = H(x, z);
                if (h > 0.5 && h < 3.5) prop(PROP.UMBRELLA, x, z, rng.float(0, 6.28), { color: rng.pick([0xe6403a, 0x2a8fe0, 0xffc837, 0xf2f2f2, 0x31b36b]) });
            }
            if (rng.chance(0.25)) {
                const x = r.cx, z = r.cz, h = H(x, z);
                if (h > 0.6) prop(PROP.LIFEGUARD, x, z, Math.PI);
            }
            for (let k = 0; k < 2; k++) {
                const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1);
                if (H(x, z) > 1.5) tree(x, z, TREE.PALM, rng.float(0.9, 1.25));
            }
        } else if (kind === 'docks' || kind === 'industry') {
            if (H(r.cx, r.cz) > 1.5) {
                ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
                if (rng.chance(0.6)) containerYard(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, H(r.cx, r.cz));
            }
        } else if (kind !== 'airfield' && kind !== 'foundry' && kind !== 'midtown' && kind !== 'blocks') {
            // a wooded or a grassy shore
            const woods = kind === 'ridge' || kind === 'forest' || kind === 'woods';
            for (let k = 0; k < (woods ? 3 : kind === 'villas' ? 3 : 1); k++) {
                const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1);
                if (H(x, z) > 2) tree(x, z, woods ? TREE.PINE : kind === 'villas' ? TREE.CYPRESS : TREE.BROAD, rng.float(0.8, 1.2));
            }
        }
        void g;
    }

    function parkedCar(x, z, rot, kind) {
        const y = H(x, z);
        if (y < 1) return;
        C.parked.push({ x, z, y, rot, kind: kind || rng.pick(CAR_KINDS), color: rng.pick(PAINTS) });
    }

    // (round 20) poles and wires, highway signs, billboards, parked lorries, fences, hedges and palms (not in Mini)
    const roadside = MINI ? null : makeRoadside({ plan, seed, H, prop, tree, plain, parkedCar, sign, signCount: SIGN_NAMES.length - PLACE_SIGNS.length - KEYS_SIGNS.length, col: (c) => C.cols.push(c), PROP, TREE });
    // ------------------------------------------------------------ the streets
    // What lines a street, by the kind of district it runs through: lamps every so many
    // metres (0: none, but avenues are always lit), street trees, how much furniture
    // stands on the pavement, how full the parking lanes are.
    const STREETS = {
        downtown: { lamp: 30, tree: 13, palm: true, furn: 1, park: 0.5 }, midtown: { lamp: 30, tree: 13, furn: 0.8, park: 0.32, palmAve: true },
        beach: { lamp: 30, tree: 12, palm: true, furn: 1, park: 0.45 }, old: { lamp: 30, tree: 0, furn: 1, park: 0.55 },
        blocks: { lamp: 30, tree: 16, furn: 0.8, park: 0.36, palmAve: true }, villas: { lamp: 30, tree: 14, furn: 1, park: 0.22, noMail: true, palmAve: true },
        docks: { lamp: 30, tree: 0, furn: 1, park: 0.3, vans: true }, industry: { lamp: 30, tree: 0, furn: 1, park: 0.3, vans: true },
        foundry: { lamp: 30, tree: 0, furn: 0.7, park: 0.2, vans: true }, airfield: { lamp: 0, tree: 0, furn: 0, park: 0.15 },
        ridge: { lamp: 0, tree: 0, furn: 0, park: 0.05, posts: 0.3 },
        suburb: { lamp: 45, tree: 0, furn: 0.12, park: 0.1, oneSide: true, noMail: true }, village: { lamp: 30, tree: 15, furn: 0.8, park: 0.4 },
        town: { lamp: 36, tree: 0, furn: 0.5, park: 0.3 }, golf: { lamp: 0, tree: 0, furn: 0, park: 0 },
        farm: { lamp: 0, tree: 0, furn: 0, park: 0, posts: 0.1 }, forest: { lamp: 0, tree: 0, furn: 0, park: 0, posts: 0.25 },
        woods: { lamp: 0, tree: 0, furn: 0, park: 0, posts: 0.25 }, quarry: { lamp: 0, tree: 0, furn: 0, park: 0 },
        // the coastal city (world/districts/)
        deco: { lamp: 30, tree: 11, palm: true, furn: 0.8, park: 0.4 }, towers: { lamp: 28, tree: 12, furn: 1, park: 0.4, palmAve: true },
        marina: { lamp: 36, tree: 12, palm: true, furn: 0.3, park: 0.15, noMail: true }, port: { lamp: 30, tree: 0, furn: 0.6, park: 0.25, vans: true },
        airport: { lamp: 30, tree: 18, palm: true, furn: 0.3, park: 0.1 }, civic: { lamp: 30, tree: 10, palmAve: true, furn: 0.8, park: 0.35 },
        // the Everglades: nothing along the trail and the levees but the marsh
        glades: { lamp: 0, tree: 0, furn: 0, park: 0 }, cypress: { lamp: 0, tree: 0, furn: 0, park: 0 }, mangrove: { lamp: 0, tree: 0, furn: 0, park: 0 },
        // the Florida Keys (world/districts/keys.js)
        key: { lamp: 45, tree: 16, palm: true, furn: 0.2, park: 0.1, noMail: true }, keytown: { lamp: 30, tree: 12, palm: true, furn: 0.7, park: 0.5 },
    };
    function street(e) {
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const rx = -dz, rz = dx;    // right of travel a->b
        const startPad = (A.junction ? (e.ew ? A.hx : A.hz) : 0) + 2.5;
        const endPad = (B.junction ? (e.ew ? B.hx : B.hz) : 0) + 2.5;
        const usable = e.len - startPad - endPad;
        const ds = DISTRICTS[e.district], S = STREETS[ds.kind];
        const hwm = cls.width / 2 + cls.walk;
        mark(Math.min(A.x, B.x) - (e.ew ? 0 : hwm), Math.min(A.z, B.z) - (e.ew ? hwm : 0), Math.max(A.x, B.x) + (e.ew ? 0 : hwm), Math.max(A.z, B.z) + (e.ew ? hwm : 0), 1);
        if (usable < 4) return;
        const p30 = C.props.length, t30 = C.trees.length;      // (round 30: what this street had put up, for dress30)
        // an edge always draws the same random numbers
        rng.next = mulberry32((Math.imul(A.gi + 1, 2654435761) ^ Math.imul(A.gj + 1, 40503) ^ Math.imul(seed + (e.ew ? 11 : 13), 83492791)) >>> 0);
        const at = (s, off) => [A.x + dx * s + rx * off, A.z + dz * s + rz * off];
        const paved = e.cls !== ROAD.DIRT.id, highway = e.cls === ROAD.HIGHWAY.id;
        const lampStep = !paved ? 0 : highway ? (S.lamp ? 45 : 0) : S.lamp ? (cls === ROAD.LANE ? 22 : S.lamp) : cls === ROAD.AVENUE ? 30 : 0;
        for (const side of [-1, 1]) {
            const off = side * (cls.width / 2);
            const faceRoad = side > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);    // yaw that faces the road from this side
            // Lamps.
            if (lampStep && !(S.oneSide && side < 0)) {
                for (let s = startPad + (side > 0 ? 4 : 4 + lampStep / 2); s < e.len - endPad; s += lampStep) {
                    const [x, z] = at(s, off + side * 0.55);
                    const p = prop(PROP.LAMP, x, z, faceRoad);
                    const [lx2, lz2] = at(s, off - side * 1.6);
                    C.lights.push({ x: lx2, y: p.y + 7.6, z: lz2, kind: 'lamp', gy: H(lx2, lz2) });
                }
            } else if (S.posts && paved && rng.chance(S.posts)) {
                // Wooden posts with reflectors (as bollards).
                for (let s = startPad; s < e.len - endPad; s += 15) { const [x, z] = at(s, off + side * 0.7); prop(PROP.BOLLARD, x, z, 0); }
            }
            // Street trees.
            if (S.tree && cls.walk >= 3) {
                for (let s = startPad + 8; s < e.len - endPad - 3; s += S.tree) {
                    if (rng.chance(0.2)) continue;
                    const [x, z] = at(s, off + side * 1.1);
                    const palm = S.palm || (S.palmAve && cls === ROAD.AVENUE);
                    tree(x, z, palm ? TREE.PALM : TREE.BROAD, palm ? rng.float(0.9, 1.2) : rng.float(0.65, 0.9));
                }
            }
            if (S.furn && cls.walk >= 1.5) {
                const k = S.furn;
                if (rng.chance(0.5 * k)) { const [x, z] = at(startPad + rng.float(2, usable - 2), off + side * 0.45); prop(PROP.HYDRANT, x, z, faceRoad); }
                if (rng.chance(0.55 * k)) { const [x, z] = at(startPad + 1.5, off + side * 0.6); prop(PROP.BIN, x, z, faceRoad); }
                if (rng.chance(0.35 * k) && cls.walk >= 2) { const [x, z] = at(startPad + rng.float(3, Math.max(3.5, usable - 3)), off + side * (cls.walk - 0.7)); prop(PROP.BENCH, x, z, faceRoad); }
                if (!S.noMail && rng.chance(0.18 * k)) { const [x, z] = at(e.len - endPad - 1.5, off + side * 0.7); prop(PROP.MAILBOX, x, z, faceRoad); }
                if (cls === ROAD.AVENUE && rng.chance(0.3 * k)) { const [x, z] = at(startPad + usable * 0.5, off + side * 1.6); prop(PROP.BUSSTOP, x, z, faceRoad); }
                if (rng.chance(0.06 * k) && cls.walk >= 2) { const [x, z] = at(startPad + usable * 0.3, off + side * (cls.walk - 0.6)); prop(PROP.PHONE, x, z, faceRoad); }
            }
            // Parked cars in the parking lanes.
            if (cls.park > 0 && S.park > 0) {
                // (round 30, sbs-r30-streetlife: fuller kerbs in the busy districts, not in Mini; the same draws of the generator
                // as before, so nothing else in the street moves:
                // a hash of the place, not the generator, decides the extra cars: no other draw of the street changes)
                const hs1 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
                const more = MINI || S.park < 0.25 ? 0 : Math.min(0.82, S.park * 1.38) - S.park;
                for (let s = startPad + 9; s < e.len - endPad - 7; s += 6.4) {
                    if (!rng.chance(S.park)) {
                        if (!(more > 0)) continue;
                        const [x, z] = at(s, side * (cls.width / 2 - cls.park / 2 - 0.05)), hh = hs1(x * 0.731 + z * 1.913 + 7.7);
                        if (hh >= more / (1 - S.park)) continue;
                        const y = H(x, z);
                        if (y < 1) continue;
                        const kinds = S.vans ? ['van', 'pickup', 'saloon', 'suv'] : CAR_KINDS;
                        C.parked.push({ x, z, y, rot: side > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz), kind: kinds[Math.floor(hs1(hh * 91.3 + 2.1) * kinds.length) % kinds.length], color: PAINTS[Math.floor(hs1(hh * 37.9 + 5.3) * PAINTS.length) % PAINTS.length] });
                        continue;
                    }
                    const [x, z] = at(s, side * (cls.width / 2 - cls.park / 2 - 0.05));
                    const yaw = side > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
                    parkedCar(x, z, yaw, S.vans ? rng.pick(['van', 'pickup', 'saloon', 'suv', 'boxtruck', 'expressbox']) : undefined);
                }
            }
            // A causeway over the river has a low wall on either side.
            if (plan.inland((A.x + B.x) / 2, (A.z + B.z) / 2) < 14 && cls.walk === 0) {
                const [x, z] = at(e.len / 2, side * (cls.width / 2 + 0.6));
                plain(x, plan.edgeHeight(e, 0.5) - 0.4, z, e.len + 0.4, 1.3, 0.35, 0xb9b5aa, { rot: Math.atan2(-dz, dx), a: Math.atan2(dz, dx), collide: true });
            }
        }
        // Billboards along avenues in the busy districts, and now and then beside a highway.
        dist.street(e, { A, B, cls, dx, dz, rx, rz, startPad, endPad, usable, S, ds });
        if (DENSE30) dress30(e, A, B, cls, dx, dz, rx, rz, startPad, endPad, usable, S, p30, t30);
        const urban = S.furn >= 0.5;
        if ((cls === ROAD.AVENUE && urban && rng.chance(0.18)) || (highway && !S.lamp && rng.chance(0.035))) {
            const side = rng.sign();
            const [x, z] = at(startPad + usable / 2, side * (cls.width / 2 + cls.walk + (highway ? 5 : 2.5)));
            if ((!isOcc(x, z) || isOcc(x, z) === 1) && H(x, z) > 1.5) {
                const faceRoad = side > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);
                const g = H(x, z);
                prop(PROP.BILLBOARD, x, z, faceRoad);
                const fx = Math.sin(faceRoad), fz = Math.cos(faceRoad);
                sign(x + fx * 0.35, g + 7.5, z + fz * 0.35, faceRoad, 9, 3.2, rng.int(0, SIGN_NAMES.length - PLACE_SIGNS.length - KEYS_SIGNS.length - 1));
            }
        }
    }
    // (round 30, buildings: the owner's "jam-packed" streets; Light and Full only, never in Mini) More on the pavements of
    // the city's streets: a hydrant where a side had none, street trees in iron-grated pits (grates under the trees that
    // were there too), parking meters along the parking lanes, rows of bollards, more benches, planters, bike racks,
    // newspaper boxes and post boxes. Its own random numbers (the street's own numbers are kept: nothing that stood
    // before moves), and every piece keeps clear of what stands there already, of the street-name and speed-limit posts of
    // world/streetdetail.js (9 m from each end of a block at the kerb, and the junction corners) and of the corners.
    function dress30(e, A, B, cls, dx, dz, rx, rz, startPad, endPad, usable, S, p0, t0) {
        if (!S.furn || cls.walk < 1.5 || e.cls === ROAD.DIRT.id || e.cls === ROAD.HIGHWAY.id || usable < 10) return;
        const keep = rng.next;
        rng.next = mulberry32((Math.imul(Math.round(A.x * 4) + 7, 2246822519) ^ Math.imul(Math.round(A.z * 4) + 11, 3266489917) ^ Math.imul(Math.round(B.x * 4 + B.z * 4) + (e.ew ? 97 : 101), 668265263)) >>> 0);
        try {
            const half = cls.width / 2;
            // what stands on each side already: [s along, o into the pavement from the kerb]
            const occ = { '-1': [], '1': [] };
            const lay = (x, z) => { const ux = x - A.x, uz = z - A.z, lat = ux * rx + uz * rz; return [ux * dx + uz * dz, lat < 0 ? -1 : 1, Math.abs(lat) - half]; };
            // (everything of the chunk along this street's pavements: this street's own, and the real map's trees and posts)
            const near = (x, z) => { const [s, sd, o] = lay(x, z); return s > -2 && s < e.len + 2 && o > -1 && o < cls.walk + 0.5 ? [s, sd, o] : null; };
            for (let i = 0; i < C.props.length; i++) { const p = C.props[i], q = near(p.x, p.z); if (q) occ[q[1]].push([q[0], q[2], p.type]); }
            for (let i = 0; i < C.trees.length; i++) { const t = C.trees[i], q = near(t.x, t.z); if (q) occ[q[1]].push([q[0], q[2], -1]); }
            void p0; void t0;
            for (const sd of [-1, 1]) for (const s of [9, e.len - 9]) occ[sd].push([s, 0.55, -2]);      // (streetdetail.js speed posts)
            const free = (sd, s, o, r) => {
                if (s < startPad + 0.4 || s > e.len - endPad - 0.4) return false;
                for (const q of occ[sd]) if ((q[0] - s) ** 2 + (q[1] - o) ** 2 < r * r) return false;
                return true;
            };
            const at = (s, sd, o) => [A.x + dx * s + rx * sd * (half + o), A.z + dz * s + rz * sd * (half + o)];
            const put = (type, sd, s, o, r, rot) => {
                if (!free(sd, s, o, r)) return null;
                const [x, z] = at(s, sd, o);
                occ[sd].push([s, o, type]);
                return prop(type, x, z, rot, { r30: true });
            };
            const along = Math.atan2(dx, dz), urban = S.furn >= 0.5, wide = cls.walk >= 3;
            for (const sd of [-1, 1]) {
                const faceRoad = sd > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);
                // a hydrant on a side that had none
                if (usable > 45 && !occ[sd].some((q) => q[2] === PROP.HYDRANT)) for (const f of [0.62, 0.4, 0.8]) if (put(PROP.HYDRANT, sd, startPad + usable * f, 0.45, 1.2, faceRoad)) break;
                // grates under the street trees already planted, and trees in grated pits on narrower pavements of the city
                for (const q of occ[sd].slice()) if (q[2] === -1 && q[1] > 0.5 && q[1] < 1.6 && q[0] > 0 && q[0] < e.len && !occ[sd].some((r) => r[2] === PROP.TREEPIT && Math.abs(r[0] - q[0]) < 0.5)) {
                    const [x, z] = at(q[0], sd, q[1]); prop(PROP.TREEPIT, x, z, along, { r30: true }); occ[sd].push([q[0], q[1], PROP.TREEPIT]);
                }
                if (S.tree && urban && cls.walk >= 2 && cls.walk < 3) {
                    for (let s = startPad + 7; s < e.len - endPad - 4; s += S.tree * 1.3) {
                        if (!rng.chance(0.7) || !free(sd, s, 0.95, 2.2)) continue;
                        const [x, z] = at(s, sd, 0.95), n0 = C.trees.length;
                        const palm = S.palm || (S.palmAve && cls === ROAD.AVENUE);
                        tree(x, z, palm ? TREE.PALM : TREE.BROAD, palm ? rng.float(0.8, 1.05) : rng.float(0.55, 0.75));
                        if (C.trees.length > n0) { occ[sd].push([s, 0.95, -1]); prop(PROP.TREEPIT, x, z, along, { r30: true }); }
                    }
                }
                // parking meters along the parking lane, one to two bays
                if (cls.park > 0 && S.park > 0 && urban) for (let s = startPad + 12.2; s < e.len - endPad - 6; s += 19.2) if (rng.chance(0.6)) put(PROP.METER, sd, s, 0.4, 0.9, faceRoad);
                // a row of bollards near one end of a block
                if (cls === ROAD.AVENUE && S.furn >= 0.6 && rng.chance(0.15)) {
                    const s0 = rng.chance(0.5) ? startPad + 3.2 : e.len - endPad - 5.6;
                    if ([0, 1.2, 2.4].every((k) => free(sd, s0 + k, 0.35, 0.8))) for (const k of [0, 1.2, 2.4]) put(PROP.BOLLARD, sd, s0 + k, 0.35, 0.5, 0);
                }
                // a bench, planters, a bike rack in the kerb-side strip of wide pavements, between the trees and lamps (the
                // building side is the shop fronts' own: lots.js shopDress, which may be in the next chunk and not seen here)
                if (wide && rng.chance(0.25)) put(PROP.BENCH, sd, startPad + rng.float(0.2, 0.8) * usable, 1.15, 1.8, faceRoad + Math.PI);
                if (wide && urban && rng.chance(0.35)) for (let k = 0; k < 1; k++) put(PROP.PLANTER, sd, startPad + rng.float(0.1, 0.9) * usable, 1.1, 1.5, along);
                if (cls.walk >= 2.5 && S.furn >= 0.6 && rng.chance(0.2)) put(PROP.BIKERACK, sd, startPad + rng.float(0.25, 0.75) * usable, 1.1, 1.7, along);
                // newspaper boxes near the start of the block, a post box near its end
                if (S.furn >= 0.6 && rng.chance(0.18)) put(PROP.NEWSBOX, sd, startPad + 4.6, 0.75, 1.1, faceRoad);
                if (!S.noMail && rng.chance(0.1)) put(PROP.MAILBOX, sd, e.len - endPad - 4.2, 0.7, 1.6, faceRoad);
            }
        } finally { rng.next = keep; }
    }
    // Traffic lights at a signalled junction: a post on the near right corner of every arm.
    function signals(n) {
        for (let k = 0; k < 4; k++) {
            const ei = n.arms[k]; if (ei < 0) continue;
            const e = plan.edges[ei], cls = ROAD_BY_ID[e.cls];
            const o = plan.nodes[e.a === n.id ? e.b : e.a];
            const ax = (o.x - n.x) / e.len, az = (o.z - n.z) / e.len;     // out along this arm
            const mx = -ax, mz = -az;               // travel direction of cars arriving on this arm
            const rx = -mz, rz = mx;                 // their right
            const along = (k % 2 === 0 ? n.hz : n.hx) + 1.0;
            let x = n.x + ax * along + rx * (cls.width / 2 + 0.7);
            let z = n.z + az * along + rz * (cls.width / 2 + 0.7);
            // (round 22: where the streets of a real map meet at a slant the corner is in the next arm's roadway: the post
            // moves back along its own kerb until it stands clear of every roadway)
            if (tidy && (CITYMAP || n.miami)) for (let q = 0; q < 10 && !tidy.clearOf(x, z, 0.3); q++) { x += ax * 1.5; z += az * 1.5; }
            const yaw = Math.atan2(-mx, -mz);       // faces the arriving cars
            C.tlights.push({ x, z, y: H(x, z), yaw, node: n.id, arm: k, reach: cls.width / 2 - 1.5 });
            C.cols.push({ t: 'circle', x, z, r: 0.2, y0: H(x, z), y1: H(x, z) + 6 });
        }
    }

    // ------------------------------------------------------------ dead ends at the water
    // A street that stops at the beach or the quay gets a row of barriers across its end
    // (they give way to a car, but nobody drives into the sea without noticing).
    function barriers(n) {
        const e = plan.edges[n.edges[0]], cls = ROAD_BY_ID[e.cls];
        const o = plan.nodes[e.a === n.id ? e.b : e.a];
        const dx = (n.x - o.x) / e.len, dz = (n.z - o.z) / e.len;     // outwards
        let sea = false;
        for (let k = 10; k <= 70 && !sea; k += 10) if (H(n.x + dx * k, n.z + dz * k) < 0.3) sea = true;
        if (!sea) return;
        const rx = -dz, rz = dx;
        const rot = Math.atan2(-rz, rx);    // the barrier's long side across the road
        const half = cls.width / 2 - 1.0;
        for (let w = -half; w <= half + 0.01; w += 2.2) {
            const x = n.x - dx * 1.5 + rx * w, z = n.z - dz * 1.5 + rz * w;
            if (H(x, z) > 0.3) prop(PROP.BARRIER, x, z, rot);
        }
    }

    // ------------------------------------------------------------ the park
    if (!CITYMAP) {      // (round 21: the Miami land's own; another city has none of it)
        const steps = 26;
        for (let k = 0; k < 160; k++) {
            const a = rng.float(0, Math.PI * 2), rr = Math.sqrt(rng.next()) * (PARK.r - 6);
            const x = PARK.x + Math.cos(a) * rr, z = PARK.z + Math.sin(a) * rr;
            if (Math.abs(x - PARK.x) < 4 || Math.abs(z - PARK.z) < 4) continue;
            if ((x - PARK.x) ** 2 + (z - PARK.z) ** 2 < 18 * 18) continue;
            tree(x, z, rng.chance(0.15) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.8, 1.35));
        }
        ground(PARK.x - PARK.r, PARK.z - PARK.r, PARK.x + PARK.r, PARK.z + PARK.r, 'park');
        ground(PARK.x - PARK.r, PARK.z - 2.5, PARK.x + PARK.r, PARK.z + 2.5, 'path');
        ground(PARK.x - 2.5, PARK.z - PARK.r, PARK.x + 2.5, PARK.z + PARK.r, 'path');
        const g = H(PARK.x, PARK.z);
        C.landmarks.fountain = { x: PARK.x, z: PARK.z, y: g };
        cyl(PARK.x, g, PARK.z, 6.5, 0.7, 0xc9c1b2, { kind: 1 });
        C.pools.push({ x: PARK.x, z: PARK.z, y: g + 0.6, w: 12, d: 12, round: true });
        cyl(PARK.x, g, PARK.z, 0.8, 3.2, 0xd8d0c0, { kind: 1 });
        for (let k = 0; k < steps; k++) {
            const t = (k / steps) * 2 - 1;
            if (Math.abs(t) < 0.15) continue;
            const along = t * (PARK.r - 8);
            prop(PROP.BENCH, PARK.x + along, PARK.z + 4, Math.PI);
            prop(PROP.BENCH, PARK.x - 4, PARK.z + along, Math.PI / 2);
            if (k % 3 === 0) {
                prop(PROP.LAMP, PARK.x + along, PARK.z - 3.2, 0, { small: true });
                C.lights.push({ x: PARK.x + along, y: g + 4, z: PARK.z - 3.2, kind: 'lamp', gy: H(PARK.x + along, PARK.z - 3.2), small: true });
            }
        }
        mark(PARK.x - PARK.r, PARK.z - PARK.r, PARK.x + PARK.r, PARK.z + PARK.r, 1);
    }

    // ------------------------------------------------------------ the airfield
    if (!CITYMAP) {      // (round 21: the Miami land's own; another city has none of it)
        const zR = RUNWAY.z;
        C.landmarks.runway = { ...RUNWAY, y: H((RUNWAY.x0 + RUNWAY.x1) / 2, zR) };
        mark(RUNWAY.x0, zR - RUNWAY.w / 2, RUNWAY.x1, zR + RUNWAY.w / 2, 1);
        ground(AIRFIELD_PAD.x0, AIRFIELD_PAD.z0, AIRFIELD_PAD.x1, AIRFIELD_PAD.z1, 'desert');
        ground(RUNWAY.x0 + 80, zR - 95, RUNWAY.x1 - 300, zR - 40, 'apron');
        // the edge lights' fittings (their glow: world/landmarks.js) and a windsock at each end
        for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 30) for (const s of [-1, 1]) prop(PROP.RLIGHT, x, zR + s * (RUNWAY.w / 2 + 1), 0);
        for (const wx of [RUNWAY.x0 + 60, RUNWAY.x1 - 60]) prop(PROP.WINDSOCK, wx, zR + RUNWAY.w / 2 + 30, 0.5);
        // Hangars along the north side.
        for (let k = 0; k < 5; k++) {
            const x = RUNWAY.x0 + 140 + k * 62, z = zR - 128;
            const g = H(x, z);
            box(x, z, 44, 34, g, 14, FAC.HANGAR, 0, { tint: rng.float(0.85, 1.05) });
            gable(x, z, 45, 35, g + 14, 4, 0, 0x8e979e);
            if (k === 1 || k === 3) C.spots.planes.push({ x, z: z + 30, y: g, yaw: Math.PI, kind: k === 1 ? 0 : 1 + (k === 3 ? 0 : 1) });
        }
        // Terminal and the control tower.
        const tx = RUNWAY.x0 + 470, tz = zR - 130;
        const tg = H(tx, tz);
        const tb = box(tx, tz, 70, 26, tg, 9.2, FAC.GLASS_TEAL, 1);
        shopSigns(tb, tg, [2]);
        cornice(tx, tz, 70, 26, tg + 9.2, 0xd8d8d8);
        C.landmarks.control = { x: tx + 50, z: tz - 4, y: H(tx + 50, tz - 4) };
        C.cols.push({ t: 'circle', x: tx + 50, z: tz - 4, r: 4, y0: tg, y1: tg + 38 });
        mark(tx + 46, tz - 8, tx + 54, tz, 2);
        C.spots.planes.push({ x: RUNWAY.x0 + 260, z: zR - 72, y: H(RUNWAY.x0 + 260, zR - 72), yaw: Math.PI / 2, kind: 1 });
        C.spots.planes.push({ x: RUNWAY.x0 + 320, z: zR - 72, y: H(RUNWAY.x0 + 320, zR - 72), yaw: Math.PI / 2, kind: 2 });
        C.spots.planes.push({ x: RUNWAY.x0 + 380, z: zR - 72, y: H(RUNWAY.x0 + 380, zR - 72), yaw: Math.PI / 2, kind: 3 });
        C.spots.planes.push({ x: RUNWAY.x0 + 200, z: zR - 72, y: H(RUNWAY.x0 + 200, zR - 72), yaw: Math.PI / 2, kind: 0 });
        // Fuel tanks.
        for (let k = 0; k < 3; k++) cyl(RUNWAY.x1 - 120 + k * 16, H(RUNWAY.x1 - 120, zR - 120), zR - 120, 6, 8, 0xe6e6e0, { kind: 5 });
        // The drive-in screen in the flats south of the runway.
        const sx = RUNWAY.x0 + 700, sz = zR + 150;
        C.landmarks.screen = { x: sx, z: sz, y: H(sx, sz) };
        C.cols.push({ t: 'box', x: sx, z: sz, hx: 14, hz: 1.2, y0: H(sx, sz), y1: H(sx, sz) + 18 });
        for (let k = 0; k < 14; k++) parkedCar(sx - 30 + (k % 7) * 9, sz + 30 + Math.floor(k / 7) * 12, Math.PI, undefined);
        // Windsock poles and runway lights handled by the landmark builder.
    }

    // ------------------------------------------------------------ other landmarks
    if (!CITYMAP) {      // (round 21: the Miami land's own; another city has none of it)
        // Big wheel and roller coaster on the Boardwalk beach; the pier runs out to sea.
        const bx = DISTRICTS[2].seed[0], bz = DISTRICTS[2].seed[1];
        // Find the beach line straight south of the district centre.
        let beachZ = bz;
        for (let z = bz - 200; z < bz + 400; z += 4) { if (H(bx, z) < 1.2) { beachZ = z; break; } }
        const wz = beachZ - 34, wx = bx + 40;
        C.landmarks.wheel = { x: wx, z: wz, y: H(wx, wz) };
        C.cols.push({ t: 'box', x: wx, z: wz, hx: 3, hz: 6, y0: H(wx, wz), y1: H(wx, wz) + 70 });
        mark(wx - 30, wz - 8, wx + 30, wz + 8, 2);
        const cx = bx - 70, cz = beachZ - 40;
        C.landmarks.coaster = { x: cx, z: cz, y: H(cx, cz) };
        mark(cx - 45, cz - 22, cx + 45, cz + 22, 2);
        C.landmarks.pier = { x: bx - 5, z0: beachZ - 22, z1: beachZ + 210, w: 14, y: 4.0 };
        C.spots.boats.push({ x: bx + 16, z: beachZ + 60, kind: 0 }, { x: bx + 18, z: beachZ + 110, kind: 1 });
        // Harborside quay with gantry cranes facing the bay.
        const hx = DISTRICTS[1].seed[0] - 40, hz = DISTRICTS[1].seed[1];
        let quayZ = hz; let found = false;
        for (let x = hx - 200; x < hx + 200 && !found; x += 20) {
            for (let z = hz - 150; z < hz + 300; z += 4) { if (H(x, z) < 1.0) { quayZ = z; found = true; C.landmarks.quay = { x, z }; break; } }
        }
        for (let k = 0; k < 3; k++) {
            const qx = (C.landmarks.quay ? C.landmarks.quay.x : hx) - 60 + k * 60;
            let qz = quayZ;
            for (let z = hz - 200; z < hz + 300; z += 2) { if (H(qx, z) < 1.0) { qz = z; break; } }
            C.cranes.push({ x: qx, z: qz - 14, y: H(qx, qz - 18), yaw: 0, main: k === 1 });
            C.cols.push({ t: 'box', x: qx - 9, z: qz - 14, hx: 1.2, hz: 12, y0: H(qx, qz - 14), y1: H(qx, qz - 14) + 50 });
            C.cols.push({ t: 'box', x: qx + 9, z: qz - 14, hx: 1.2, hz: 12, y0: H(qx, qz - 14), y1: H(qx, qz - 14) + 50 });
        }
        C.spots.boats.push({ x: (C.landmarks.quay ? C.landmarks.quay.x : hx) + 100, z: quayZ + 30, kind: 1 });
        C.spots.boats.push({ x: (C.landmarks.quay ? C.landmarks.quay.x : hx) + 130, z: quayZ + 28, kind: 0 });
        // (and the yachts of the harbour: a motor yacht and a sport-fishing yacht, boat.js types 6 and 3)
        C.spots.boats.push({ x: (C.landmarks.quay ? C.landmarks.quay.x : hx) + 170, z: quayZ + 34, kind: 6 }, { x: (C.landmarks.quay ? C.landmarks.quay.x : hx) + 215, z: quayZ + 30, kind: 3 });
        // Smokestacks.
        const sx = DISTRICTS[5].seed[0], sz = DISTRICTS[5].seed[1];
        const sc = nearestCell(sx, sz, (r) => r.d0 === D.RUSTBELT && cellLand(r));
        const ssx = sc ? sc.cx : sx, ssz = sc ? sc.cz : sz;
        C.landmarks.stacks = { x: ssx, z: ssz, y: H(ssx, ssz) };
        C.cols.push({ t: 'circle', x: ssx - 9, z: ssz, r: 4.2, y0: H(ssx, ssz), y1: H(ssx, ssz) + 90 });
        C.cols.push({ t: 'circle', x: ssx + 9, z: ssz, r: 4.2, y0: H(ssx, ssz), y1: H(ssx, ssz) + 90 });
        // Hillside sign facing the middle of town.
        const hs = { x: -990, z: -300 };
        C.landmarks.sign = { x: hs.x, z: hs.z, y: H(hs.x, hs.z) };
        // Fire lookout on the ridge: the highest point near the ridge's south shoulder.
        let best = { x: 27, z: -575, h: -1 };
        for (let z = -760; z < -420; z += 12) for (let x = -300; x < 300; x += 12) { const h = H(x, z); if (h > best.h) best = { x, z, h }; }
        C.landmarks.lookout = { x: best.x, z: best.z, y: best.h };
        C.cols.push({ t: 'box', x: best.x, z: best.z, hx: 3.5, hz: 3.5, y0: best.h - 1, y1: best.h + 22 });
        mark(best.x - 5, best.z - 5, best.x + 5, best.z + 5, 2);
    }

    // ------------------------------------------------------------ trees in open land
    // Stage 2 of a chunk: the trees between what was built (in it and round it).
    const plantChunk = (ch) => {
        C = ch;
        const gx0 = WORLD.x0 + 40, gz0 = WORLD.z0 + 40;
        const step = 9;
        // how thickly trees stand in a district of each kind
        const dens = {
            downtown: 0.02, docks: 0.01, beach: 0.05, old: 0.03, villas: 0.3, industry: 0.04, airfield: 0.015, ridge: 0.62, midtown: 0.02, blocks: 0.03, foundry: 0.03,
            suburb: 0.03, village: 0.03, golf: 0.035, town: 0.05, farm: 0.006, forest: 0.5, woods: 0.4, quarry: 0.1,
            deco: 0.04, marina: 0.06, towers: 0.02, port: 0.005, airport: 0.01, civic: 0.06,
            glades: 0, cypress: 0, mangrove: 0,
        };
        const treeScale = opts.treeDensity ?? 1;
        const a0 = Math.ceil((ch.x0 - gx0) / step), a1 = Math.ceil((ch.x0 + ch.size - gx0) / step);
        const b0 = Math.ceil((ch.z0 - gz0) / step), b1 = Math.ceil((ch.z0 + ch.size - gz0) / step);
        for (let b = b0; b < b1; b++) {
            const z = gz0 + b * step;
            for (let a = a0; a < a1; a++) {
                const x = gx0 + a * step;
                const d = plan.district(x, z);
                if (d === D.SEA) continue;
                const jx = x + (hash2(Math.round(x), Math.round(z), seed + 3) - 0.5) * step * 0.9;
                const jz = z + (hash2(Math.round(x), Math.round(z), seed + 4) - 0.5) * step * 0.9;
                const kind = DISTRICTS[d].kind;
                if (hash2(Math.round(jx * 3), Math.round(jz * 3), seed + 5) > dens[kind] * 1.6 * treeScale) continue;
                const h = H(jx, jz);
                if (h < 2.2 || h > 205) continue;
                if (isOcc(jx, jz)) continue;
                if (inLake(jx, jz, 6) || inPad(jx, jz) || inPark(jx, jz, 4)) continue;
                const n = 0.5 + 0.5 * fbm2(jx / 120, jz / 120, 3, seed + 99);
                let p = dens[kind] * (0.4 + 1.2 * n) * treeScale;
                if (kind === 'ridge' && h > 160) p *= 0.4;
                if (hash2(Math.round(jx * 3), Math.round(jz * 3), seed + 5) > p) continue;
                const woods = kind === 'ridge' || kind === 'forest' || kind === 'woods';
                let type = TREE.BROAD;
                if (kind === 'ridge') type = h > 40 || hash2(Math.round(jx), Math.round(jz), 7) < 0.7 ? TREE.PINE : TREE.BROAD;
                else if (kind === 'forest') type = h > 60 || hash2(Math.round(jx), Math.round(jz), 7) < 0.72 ? TREE.PINE : TREE.BROAD;
                else if (kind === 'woods' || kind === 'quarry') type = hash2(Math.round(jx), Math.round(jz), 7) < 0.4 ? TREE.PINE : TREE.BROAD;
                else if (kind === 'villas') type = hash2(Math.round(jx), Math.round(jz), 8) < 0.3 ? TREE.CYPRESS : hash2(Math.round(jx), Math.round(jz), 9) < 0.35 ? TREE.PINE : TREE.BROAD;
                else if (kind === 'airfield') type = TREE.CACTUS;
                else if (kind === 'beach' || kind === 'deco' || kind === 'marina' || kind === 'civic' || kind === 'airport') type = hash2(Math.round(jx), Math.round(jz), 8) < 0.7 ? TREE.PALM : TREE.BROAD;
                else if (kind === 'suburb' || kind === 'golf' || kind === 'town') type = hash2(Math.round(jx), Math.round(jz), 8) < 0.15 ? TREE.PINE : TREE.BROAD;
                tree(jx, jz, type, 0.75 + 0.6 * hash2(Math.round(jx), Math.round(jz), 10), !woods || hash2(Math.round(jx), Math.round(jz), 12) < (kind === 'ridge' ? 0.5 : 0.35));
            }
        }
        if (tidy && (CITYMAP || ch.miami)) tidy.clean(ch, true);      // (round 22: the open land's trees too: none in a roadway or a building)
        keepClean(ch, true);
        C = C0;
        ch.stage = 2;
    };

    // ------------------------------------------------------------ places for things to do
    {
        // Garages (tuning), taxi ranks, the bike dealer, hospitals and police stations
        // at the kerb of chosen streets.
        const kerbSpot = (x, z, pred = () => true) => {
            const nr = plan.nearestRoad(x, z, 500);
            if (!nr) return null;
            const e = nr.edge, cls = ROAD_BY_ID[e.cls];
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
            const off = cls.width / 2 - 1.4;
            const t = clamp(nr.t, 0.35, 0.65);
            const px = lerp(A.x, B.x, t) - dz * off, pz = lerp(A.z, B.z, t) + dx * off;
            if (!pred(e)) return null;
            return { x: px, z: pz, y: plan.roadHeightOnEdge(e, px, pz), yaw: Math.atan2(dx, dz), edge: e.id };
        };
        const add = (list, x, z, extra) => { const s = kerbSpot(x, z); if (s) list.push({ ...s, ...extra }); };
        add(C.spots.garages, DISTRICTS[5].seed[0] - 60, DISTRICTS[5].seed[1] + 80, { name: "Vic's Garage" });
        add(C.spots.garages, DISTRICTS[0].seed[0] - 160, DISTRICTS[0].seed[1] - 110, { name: 'Meridian Motor Works' });
        add(C.spots.garages, DISTRICTS[4].seed[0] + 180, DISTRICTS[4].seed[1] + 160, { name: 'Hilltop Customs' });
        add(C.spots.taxi, DISTRICTS[0].seed[0] + 90, DISTRICTS[0].seed[1] - 40, { name: 'Downtown taxi rank' });
        add(C.spots.taxi, DISTRICTS[2].seed[0] + 60, DISTRICTS[2].seed[1] - 120, { name: 'Boardwalk taxi rank' });
        add(C.spots.bikes, DISTRICTS[0].seed[0] + 120, DISTRICTS[0].seed[1] + 100, { name: 'Moto Meridian' });
        add(C.spots.bikes, DISTRICTS[3].seed[0] - 60, DISTRICTS[3].seed[1] - 120, { name: 'Old Quarter Motorcycles' });
        add(C.spots.hospitals, DISTRICTS[0].seed[0] - 60, DISTRICTS[0].seed[1] + 150, { name: 'Meridian General' });
        add(C.spots.police, DISTRICTS[0].seed[0] + 200, DISTRICTS[0].seed[1] - 150, { name: 'Police headquarters' });
        add(C.spots.police, DISTRICTS[3].seed[0] + 50, DISTRICTS[3].seed[1] - 200, { name: 'Old Quarter precinct' });
        add(C.spots.gunshops, DISTRICTS[0].seed[0] + 60, DISTRICTS[0].seed[1] - 120, { name: 'Harbor Arms' });
        add(C.spots.gunshops, DISTRICTS[1].seed[0] - 40, DISTRICTS[1].seed[1] - 60, { name: 'Harbor Arms Dockside' });
        add(C.spots.gunshops, DISTRICTS[3].seed[0] + 90, DISTRICTS[3].seed[1] + 70, { name: 'Harbor Arms Old Quarter' });
        // the counties have their own
        const BW = DISTRICTS[D.BRIGHTWATER].seed, CF = DISTRICTS[D.CEDAR_FORK].seed, MT = DISTRICTS[D.MIDTOWN].seed;
        add(C.spots.garages, BW[0] + 130, BW[1] + 100, { name: 'Brightwater Auto' });
        add(C.spots.garages, CF[0] - 90, CF[1] + 200, { name: 'Cedar Fork Tractor & Tune' });
        add(C.spots.taxi, BW[0] - 90, BW[1] - 60, { name: 'Brightwater taxi rank' });
        add(C.spots.taxi, MT[0] + 60, MT[1] + 40, { name: 'Midtown taxi rank' });
        add(C.spots.hospitals, BW[0] + 60, BW[1] - 200, { name: 'Brightwater Medical Center' });
        add(C.spots.hospitals, CF[0] - 100, CF[1] - 120, { name: 'Cedar Fork Clinic' });
        add(C.spots.police, BW[0] - 180, BW[1] + 60, { name: "Brightwater sheriff's office" });
        add(C.spots.police, CF[0] + 90, CF[1] + 90, { name: "Cedar Fork sheriff's office" });
        add(C.spots.gunshops, CF[0] + 50, CF[1] - 150, { name: 'Harbor Arms Cedar Fork' });
        // and every county more of them (world/districts/index.js)
        dist.spots(C, add);
        // (round 21) another city: the map's own hospitals, police stations and garages, and the rest named after their districts (world/cities/spots.js)
        if (CITYMAP) citySpots(C, plan, kerbSpot, DISTRICTS);
        // Stunt ramps on long straight runs.
        const ramps = [];
        const runs = [];
        for (const e of plan.edges) {
            if (e.miami || e.hd) continue;        // (the ramps stay where they were before the Miami quarter) (HD map: and the new land)
            if (e.cls !== ROAD.AVENUE.id && e.cls !== ROAD.RURAL.id && e.cls !== ROAD.STREET.id) continue;
            const A = plan.nodes[e.a];
            if (A.junction) continue;
            runs.push(e);
        }
        const rr = new Rng(seed * 31 + 5);
        // (ten more since the counties: the first ten come out as they always did)
        for (let k = 0; k < 900 && ramps.length < 20; k++) {
            const e = rr.pick(runs); if (!e) break;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            if (ramps.some((r) => Math.hypot(r.x - A.x, r.z - A.z) < 300)) continue;
            const d = e.district;
            if (ramps.filter((r) => r.district === d).length >= 2) continue;
            const dir = rr.chance(0.5) ? 1 : -1;
            const dx = (B.x - A.x) / e.len * dir, dz = (B.z - A.z) / e.len * dir;
            const cls = ROAD_BY_ID[e.cls];
            const lane = cls.lanes === 2 ? cls.laneW * 1.5 : cls.laneW * 0.5;
            const mx = (A.x + B.x) / 2 - dz * lane, mz = (A.z + B.z) / 2 + dx * lane;
            ramps.push({ x: mx, z: mz, y: plan.heightAt(mx, mz), yaw: Math.atan2(dx, dz), district: d, edge: e.id });
        }
        C.spots.ramps = ramps;
    }
    // The static content is always there; the rest is built by region (world/stream.js).
    C0.plan = plan; C0.seed = seed;
    C0.CHUNK = CHUNK;
    // (HD map: the new land's places after all the others, so every old place keeps its place in the list)
    if (DISTRICTS.some((d) => d.hd)) { const old = places.filter((p) => !DISTRICTS[p.district].hd), nw = places.filter((p) => DISTRICTS[p.district].hd); places.length = 0; places.push(...old, ...nw); }
    C0.places = places;
    // ------------------------------------------------------------ what kind of place is this?
    // For placing things by rule instead of by coordinate (animals, missions): what a spot
    // is, and which lots round a spot are of some kind. Nothing here needs the land to
    // have been built there.
    const USE = { wheat: 'field', corn: 'field', soy: 'field', hay: 'field', plough: 'field', pasture: 'pasture', forest: 'forest', lawn: 'garden', grass: 'garden',
        plaza: 'paved', cobble: 'paved', concrete: 'paved', fairway: 'golf', desert: 'scrub', gravel: 'quarry', dirt: 'yard' };
    const ZONE_OF = { downtown: 'centre', midtown: 'centre', beach: 'centre', old: 'old town', blocks: 'old town', villas: 'residential', docks: 'industrial', industry: 'industrial',
        foundry: 'industrial', suburb: 'suburb', village: 'suburb', town: 'suburb', farm: 'farmland', airfield: 'open', ridge: 'open', forest: 'open', woods: 'open', golf: 'open', quarry: 'open',
        deco: 'centre', towers: 'centre', civic: 'centre', marina: 'residential', port: 'industrial', airport: 'open' };
    const lotInfo = (r) => {
        const g = cellGround(r.i, r.j), sp = special.get(r.lot) || null;
        const road = (e) => (e ? ROAD_BY_ID[e.cls].name : null);
        return { lot: r.lot, i: r.i, j: r.j, x: r.cx, z: r.cz, w: r.w, d: r.d, district: DISTRICTS[r.d0].name, county: DISTRICTS[r.d0].county, kind: r.kind, zone: ZONE_OF[r.kind] || 'open',
            surface: g ? g.type : null, landUse: sp === 'park' ? 'park' : g ? USE[g.type] || 'open' : 'shore', place: sp, roads: { north: road(r.N), east: road(r.E), south: road(r.S), west: road(r.W) } };
    };
    // The lot a spot lies on (null: on a road, or at sea).
    const lotAt = (x, z) => {
        const ci = Math.round((x - GRID.x0) / GRID.pitch - 0.5), cj = Math.round((z - GRID.z0) / GRID.pitch - 0.5);
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const r = cellAt(ci + di, cj + dj); if (r && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r; }
        return null;
    };
    // { county, district, kind, zone, landUse, surface, place, water, waterEdge, inland,
    //   elevation, road: { class, dist } }. landUse: road, water, shore, field, pasture,
    // forest, garden, park, paved, golf, scrub, quarry, yard, open.
    C0.describe = (x, z) => {
        const d = plan.districtNear(x, z), ds = d === D.SEA ? null : DISTRICTS[d];
        const h = H(x, z), inland = plan.inland(x, z), nr = plan.nearestRoad(x, z, 300);
        const r = lotAt(x, z), info = r ? lotInfo(r) : null;
        const water = h < 0.2 || inLake(x, z, 0) && h < LAKE.level;
        const onRoad = !!nr && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + ROAD_BY_ID[nr.edge.cls].walk;
        return {
            county: ds ? ds.county : -1, district: ds ? ds.name : 'sea', kind: ds ? ds.kind : 'sea', zone: ds ? ZONE_OF[ds.kind] || 'open' : 'open',
            landUse: water ? 'water' : onRoad ? 'road' : Math.abs(inland) < 25 ? 'shore' : info ? info.landUse : 'open',
            surface: info ? info.surface : null, place: info ? info.place : null, lot: info ? info.lot : -1,
            water, waterEdge: Math.abs(inland) < 40, inland, elevation: h, road: nr ? { class: ROAD_BY_ID[nr.edge.cls].name, dist: nr.dist } : null,
        };
    };
    // The surface of the lot under a spot ('lawn', 'plaza', 'wheat'...; null: a road, the sea,
    // or a lot with no surface of its own). Cheap enough to ask per fire step.
    C0.surfaceAt = (x, z) => { const r = lotAt(x, z); return r ? cellType(r, r.i, r.j) : null; };
    // The lots within r metres of a spot that pred(lot) accepts, nearest first (at most `max`).
    C0.lotsNear = (x, z, r, pred = () => true, max = 200) => {
        const out = [], ci = Math.round((x - GRID.x0) / GRID.pitch - 0.5), cj = Math.round((z - GRID.z0) / GRID.pitch - 0.5), n = Math.ceil(r / GRID.pitch) + 1;
        for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
            const c = cellAt(ci + di, cj + dj);
            if (!c || Math.hypot(c.cx - x, c.cz - z) > r || !cellLand(c)) continue;
            const info = lotInfo(c);
            if (pred(info)) out.push(info);
        }
        out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
        return out.slice(0, max);
    };
    // Every lot's surface over the whole land, then the static content's own (for the maps
    // of the ground that are painted once; dropped again with forgetGrounds()).
    let allGrounds = null;
    C0.grounds = () => {
        if (!allGrounds) {
            allGrounds = [];
            for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const g = cellGround(i, j); if (g) allGrounds.push(g); }
            for (const g of C0.ground) allGrounds.push(g);
            // the Miami quarter's ground, from the map's land use: runs of 8 m cells
            const M = plan.miami;
            if (M) {
                const T = { [MLC.PARK]: 'grass', [MLC.SPORT]: 'grass', [MLC.CEMETERY]: 'lawn', [MLC.GOLF]: 'fairway', [MLC.BEACH]: 'sand', [MLC.PORT]: 'concrete', [MLC.PAVED]: 'apron', [MLC.WOOD]: 'forest' };
                const DENSE = new Set(['towers', 'midtown', 'deco', 'port']);
                const PAVED_KINDS = new Set(['downtown', 'blocks', 'old', 'industry', 'foundry', 'docks', 'civic', 'airport', 'airfield']);
                for (let j = 0; j < M.H; j++) {
                    let i = 0;
                    while (i < M.W) {
                        const k = j * M.W + i, v = M.lab[k];
                        let type = T[v];
                        // (round 18: shops, offices and works sit on paving and car parks, not on lawn; only homes keep gardens)
                        if (v === MLC.LAND) { const d = M.dist[k], dk = d !== 255 ? DISTRICTS[d].kind : ''; type = DENSE.has(dk) ? 'plaza' : PAVED_KINDS.has(dk) ? (hash2(i >> 3, j >> 3, 77) < 0.55 ? 'concrete' : 'apron') : 'lawn'; }
                        let n = 1;
                        while (i + n < M.W && M.lab[k + n] === v && (v !== MLC.LAND || M.dist[k + n] === M.dist[k])) n++;
                        if (type) allGrounds.push({ x0: M.x0 + i * M.cell, z0: M.z0 + j * M.cell, x1: M.x0 + (i + n) * M.cell, z1: M.z0 + (j + 1) * M.cell, type });
                        i += n;
                    }
                }
            }
        }
        return allGrounds;
    };
    C0.forgetGrounds = () => { allGrounds = null; };
    keepClean(C0);      // (round 31: the static content: the landmarks' and the districts' own trees and furniture)
    Object.assign(C0, { newChunk, stepChunk, plantChunk, chunkHasLand, cellAt, cellGround, cellLand, nearestCell });
    // (for the automated tests, like window.__NH: web/test/city_sweep.test.mjs --browser sweeps the page's own plan and content)
    if (typeof window !== 'undefined') window.__NH_sweepEnv = () => ({ plan, C: C0, ROAD_BY_ID, DISTRICTS, SEA: D.SEA, bld: plan.miami && plan.miami.data.bld,
        bounds: CITYMAP || !plan.miami ? { x0: WORLD.x0, z0: WORLD.z0, x1: WORLD.x1, z1: WORLD.z1 } : { x0: plan.miami.x0 - 100, z0: plan.miami.z0 - 100, x1: plan.miami.x0 + plan.miami.w + 100, z1: plan.miami.z0 + plan.miami.h + 100 } });
    return C0;
}
