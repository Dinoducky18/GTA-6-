// What stands in the suburban and the rural county, and in the city's newer districts:
// detached houses with garages, drives and gardens, schools, strip malls with car parks,
// petrol stations, a golf course; farms with fields, barns, silos and sheds, a small town
// with a main street, cabins in the forest, a sawmill, the quarry's works.
//
// lots.js calls these cell by cell (a cell is the piece of land between four neighbouring
// lattice points) with its own primitives in G; nothing here names a coordinate except
// the few one-off places, which are found from the district seeds.

import { hash2, hash3, clamp } from '../core/rng.js';
import { DISTRICTS, ROAD, QUARRY, HARLOW_LAKE } from './plan.js';
import { FAC } from './styles.js';
import { FUEL } from '../data/brands.js';
import { CHAINS } from '../data/chains.js';

const ROOFS = [0x6b4a36, 0x5d5f63, 0x8c3b2b, 0x3f4a55, 0x4a3a2c, 0x7a5a44, 0x55606a, 0x2f3a3a];
const SIDING = [0.86, 0.92, 0.98, 1.04, 1.1];
const FENCE = [0xe8e4da, 0x8a6a4a, 0x7a5a3c, 0xd9d2c2];
const HOME_CARS = ['suv', 'suv', 'saloon', 'saloon', 'hatch', 'pickup', 'van', 'muscle'];
const FARM_CARS = ['pickup', 'pickup', 'pickup', 'suv', 'van'];
const CROPS = ['wheat', 'corn', 'plough', 'pasture', 'hay', 'wheat', 'soy', 'pasture'];

// Fields are several cells large: a cell's crop is that of the field it belongs to.
export function cropOf(i, j, seed) {
    const fi = Math.floor((i + (hash2(0, Math.floor(j / 2), seed + 311) < 0.5 ? 1 : 0)) / 3), fj = Math.floor(j / 2);
    return CROPS[Math.floor(hash2(fi, fj, seed + 312) * CROPS.length)];
}

export function countyGenerators(G) {
    const { plan, rng, H, minH, box, plain, cyl, gable, tree, prop, ground, sign, pad, parkedCar, roofStuff, cornice, shopSigns, roadFaces, signOf, TREE, PROP, seed } = G;

    // ------------------------------------------------------------ a lot's own axes
    // u runs along the road the lot faces, v from the road into the lot.
    const frame = (r, f) => {
        if (f === 0) return { ox: r.cx, oz: r.z0, ux: 1, uz: 0, vx: 0, vz: 1, L: r.w, Dp: r.d, f };
        if (f === 2) return { ox: r.cx, oz: r.z1, ux: -1, uz: 0, vx: 0, vz: -1, L: r.w, Dp: r.d, f };
        if (f === 1) return { ox: r.x1, oz: r.cz, ux: 0, uz: 1, vx: -1, vz: 0, L: r.d, Dp: r.w, f };
        return { ox: r.x0, oz: r.cz, ux: 0, uz: -1, vx: 1, vz: 0, L: r.d, Dp: r.w, f };
    };
    const wx = (F, u, v) => F.ox + F.ux * u + F.vx * v;
    const wz = (F, u, v) => F.oz + F.uz * u + F.vz * v;
    const sx = (F, a, b) => Math.abs(F.ux) * a + Math.abs(F.vx) * b;     // world size along x of a local a-by-b rectangle
    const sz = (F, a, b) => Math.abs(F.uz) * a + Math.abs(F.vz) * b;
    const yawOut = (F) => Math.atan2(-F.vx, -F.vz);                       // facing the road
    const yawAlong = (F) => Math.atan2(F.ux, F.uz);
    const gAt = (F, u, v, a, b) => { const x = wx(F, u, v), z = wz(F, u, v), hw = sx(F, a, b) / 2, hd = sz(F, a, b) / 2; return minH(x - hw, z - hd, x + hw, z + hd); };
    const lbox = (F, u, v, a, b, g, h, style, flags = 0, opt = {}) => box(wx(F, u, v), wz(F, u, v), sx(F, a, b), sz(F, a, b), g, h, style, flags, opt);
    const lplain = (F, u, v, a, b, y, h, color, opt = {}) => plain(wx(F, u, v), y, wz(F, u, v), sx(F, a, b), h, sz(F, a, b), color, opt);
    const lpad = (F, u, v, a, b, layer) => { const x = wx(F, u, v), z = wz(F, u, v), hw = sx(F, a, b) / 2, hd = sz(F, a, b) / 2; pad(x - hw, z - hd, x + hw, z + hd, layer, F.ux !== 0); };
    const lgable = (F, u, v, a, b, y, h, color, alongU) => {
        // the ridge runs along u (or along v): gables lie with their ridge along world z at rot 0
        const ridgeX = alongU ? F.ux !== 0 : F.vx !== 0;
        const w = sx(F, a, b), d = sz(F, a, b);
        gable(wx(F, u, v), wz(F, u, v), ridgeX ? d : w, ridgeX ? w : d, y, h, ridgeX ? Math.PI / 2 : 0, color);
    };
    const ltree = (F, u, v, type, s) => tree(wx(F, u, v), wz(F, u, v), type, s);
    // Which face to build towards: a residential street before a collector, never a highway.
    const frontOf = (r) => {
        let best = -1, bs = -1;
        for (const f of roadFaces(r)) {
            const e = [r.N, r.E, r.S, r.W][f];
            const sc = e.cls === ROAD.RESID.id ? 5 : e.cls === ROAD.LANE.id ? 4 : e.cls === ROAD.STREET.id ? 3 : e.cls === ROAD.AVENUE.id ? 2 : e.cls === ROAD.HIGHWAY.id ? -1 : 1;
            if (sc > bs) { bs = sc; best = f; }
        }
        return bs < 0 ? -1 : best;
    };
    const edgeOfFace = (r, f) => [r.N, r.E, r.S, r.W][f];
    const fenceRun = (F, u0, u1, v, color, h = 1.5) => { if (u1 - u0 > 1) lplain(F, (u0 + u1) / 2, v, u1 - u0, 0.12, H(wx(F, (u0 + u1) / 2, v), wz(F, (u0 + u1) / 2, v)) - 0.2, h + 0.2, color, { collide: true }); };
    const fenceSide = (F, u, v0, v1, color, h = 1.5) => { if (v1 - v0 > 1) lplain(F, u, (v0 + v1) / 2, 0.12, v1 - v0, H(wx(F, u, (v0 + v1) / 2), wz(F, u, (v0 + v1) / 2)) - 0.2, h + 0.2, color, { collide: true }); };
    // dead-end streets end in a turning circle: nothing is built on it
    const nearBulb = (x, z, rad) => {
        for (const b of G.bulbs) if ((b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + rad) ** 2) return true;
        return false;
    };

    // ------------------------------------------------------------ a house and its garden
    function house(F, u0, u1, palette, o = {}) {
        const lw = u1 - u0, uc = (u0 + u1) / 2;
        const style = rng.pick(palette);
        const floors = rng.chance(o.two ?? 0.3) ? 2 : 1;
        const side = rng.sign();
        let gw = o.garage === false || rng.chance(0.28) ? 0 : (lw > 21 && rng.chance(0.45) ? 6.0 : 3.8);
        let hw = clamp(rng.float(9, 13.5), 7, lw - gw - 4.5);
        if (hw < 7) { gw = 0; hw = clamp(lw - 5, 6, 12); }
        const hd = rng.float(8, 10.5);
        const setb = rng.float(6, 8.5) + (o.setback || 0);
        if (setb + hd + 2 > F.Dp || hw < 5.5) return false;
        const uh = uc - side * gw / 2, ug = uc + side * hw / 2;
        const vh = setb + hd / 2;
        if (nearBulb(wx(F, uh, vh), wz(F, uh, vh), Math.max(hw, hd) / 2 + 2)) return false;
        const g = gAt(F, uh, vh, hw, hd);
        const hgt = floors * 3.0 + 0.4;
        lbox(F, uh, vh, hw, hd, g, hgt, style, 0, { tint: rng.pick(SIDING) * rng.float(0.97, 1.03) });
        const roof = rng.pick(ROOFS);
        if (style === FAC.MODERN) lplain(F, uh, vh, hw + 0.7, hd + 0.7, g + hgt - 0.3, 0.35, 0xeeeeea);
        else lgable(F, uh, vh, hw + 0.9, hd + 0.9, g + hgt, rng.float(2.2, 3.4), roof, hw >= hd);
        // the front door: a step and a small porch roof
        const ud = uh - side * hw * 0.2;
        lplain(F, ud, setb - 0.7, 2.4, 1.4, g - 0.1, 0.32, 0xb9b3a6);
        if (rng.chance(0.4)) lplain(F, ud, setb - 0.75, 2.8, 1.5, g + 2.5, 0.16, 0xf0ece2);
        lplain(F, ud, setb - 0.04, 1.0, 0.1, g + 0.2, 2.05, rng.pick([0x6a2f25, 0x2f4a66, 0x3a3a3a, 0xf2f0ea, 0x4a6a3f]));
        lpad(F, ud, (setb - 1.4) / 2, 1.3, setb - 1.4, 'walk');
        // (round 22: on a flat roof the stack stands on the roof, not 0.55 m above it; in a city only, Miami's own land is as it was)
        if (rng.chance(0.3)) { lplain(F, uh + side * hw * 0.25, vh, 0.8, 0.8, g + hgt + (G.cityTidy && style === FAC.MODERN ? 0.05 : 0.6), 2.0, 0x8a5a48); lplain(F, uh + side * hw * 0.25, vh, 1.05, 1.05, g + hgt + (G.cityTidy && style === FAC.MODERN ? 2.05 : 2.6), 0.14, 0x6f6a62); }
        else if (style !== FAC.MODERN && hash3(Math.round(wx(F, uh, vh)), Math.round(wz(F, uh, vh)), 7, 7171) < 0.34) {
            // a chimney on a third more of the houses, by the house's own numbers (not the lot's random stream)
            const cu = uh - side * hw * 0.22;
            lplain(F, cu, vh, 0.8, 0.8, g + hgt + 0.6, 2.0, 0x8a5a48); lplain(F, cu, vh, 1.05, 1.05, g + hgt + 2.6, 0.14, 0x6f6a62);
        }
        // garage, its door and the drive
        let vf = setb;
        if (gw > 0) {
            const gd = 6.4, gf = setb + rng.float(-0.8, 1.6);
            vf = gf;
            const gg = gAt(F, ug, gf + gd / 2, gw, gd);
            lbox(F, ug, gf + gd / 2, gw, gd, gg, 2.8, style, 0, { tint: rng.pick(SIDING) * 0.97 });
            if (style !== FAC.MODERN && rng.chance(0.7)) lgable(F, ug, gf + gd / 2, gw + 0.5, gd + 0.5, gg + 2.8, 1.3, roof, false);
            else lplain(F, ug, gf + gd / 2, gw + 0.4, gd + 0.4, gg + 2.7, 0.25, 0xe2ded4);
            lplain(F, ug, gf - 0.05, gw - 0.9, 0.1, gg + 0.1, 2.15, rng.pick([0xf0f0ec, 0xdcd8cc, 0x8a8f96, 0x6a5a48]));
        }
        const dw = gw > 0 ? gw - 0.4 : 3.2, udr = gw > 0 ? ug : uc + side * (hw / 2 + 2.2);
        if (gw > 0 || Math.abs(udr - uc) + dw / 2 < lw / 2) {
            lpad(F, udr, vf / 2, dw, vf, 'walk');
            if (rng.chance(o.cars ?? 0.42)) { const uo = udr + (gw > 5 ? rng.sign() * 1.4 : 0); parkedCar(wx(F, uo, vf - 3.4), wz(F, uo, vf - 3.4), yawOut(F) + (rng.chance(0.5) ? Math.PI : 0), rng.pick(o.carKinds || HOME_CARS)); }
            if (rng.chance(0.2)) prop(PROP.MAILBOX, wx(F, udr - side * (dw / 2 + 0.9), 0.6), wz(F, udr - side * (dw / 2 + 0.9), 0.6), yawOut(F));
        }
        // garden: trees, a pool or a shed behind
        if (rng.chance(0.55)) ltree(F, uh - side * hw * 0.3 + rng.float(-1.5, 1.5), setb * 0.42, rng.chance(0.2) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.6, 0.95));
        const back = setb + hd + 1.5;
        if (F.Dp - back > 6) {
            for (let k = rng.int(0, 2); k > 0; k--) ltree(F, rng.float(u0 + 2, u1 - 2), rng.float(back + 2, F.Dp - 2), rng.chance(0.25) ? TREE.PINE : TREE.BROAD, rng.float(0.7, 1.15));
            const roll = rng.next();
            if (roll < 0.1 && F.Dp - back > 9) {
                const pu = uh, pv = back + 4.5, pg = H(wx(F, pu, pv), wz(F, pu, pv));
                lplain(F, pu, pv, 8.2, 5.2, pg - 0.3, 0.42, 0xe9e4da);
                G.C.pools.push({ x: wx(F, pu, pv), z: wz(F, pu, pv), y: pg + 0.1, w: sx(F, 7, 4), d: sz(F, 7, 4) });
            } else if (roll < 0.26) {
                const su = u0 + 2.4 + (side > 0 ? 0 : lw - 4.8), sv = F.Dp - 2.6, sg = H(wx(F, su, sv), wz(F, su, sv));
                lplain(F, su, sv, 2.8, 2.4, sg - 0.2, 2.3, rng.pick([0x7a5a3c, 0x8a3a2a, 0x5a6a5a]), { collide: true });
                lgable(F, su, sv, 3.2, 2.8, sg + 2.1, 0.9, roof, true);
                G.C.gables[G.C.gables.length - 1].onPlain = true;      // (round 12: its walls are plain boxes: drawn as far as they are)
            }
        }
        return true;
    }

    function backFence(r, F, color, hedge) {
        // along the back of the lots, where another garden (not a road) lies behind
        const backEdge = edgeOfFace(r, (F.f + 2) % 4);
        if (backEdge) return;
        const c = hedge ? 0x3d6b35 : color;
        if (hedge) lplain(F, 0, F.Dp - 0.5, F.L - 1, 0.9, H(wx(F, 0, F.Dp - 0.5), wz(F, 0, F.Dp - 0.5)) - 0.2, 1.6, c, { collide: true });
        else fenceRun(F, -F.L / 2 + 0.5, F.L / 2 - 0.5, F.Dp - 0.2, c);
    }

    // ------------------------------------------------------------ suburbs
    const SUB_PAL = [
        [FAC.RANCH, FAC.RANCH, FAC.HOUSE_BRICK, FAC.RANCH],
        [FAC.HOUSE_BRICK, FAC.HOUSE_BRICK, FAC.RANCH, FAC.STUCCO],
        [FAC.RANCH, FAC.MODERN, FAC.RANCH, FAC.HOUSE_BRICK],
    ];
    function suburb(r, ds) {
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const sp = G.special.get(r.lot);
        if (sp === 'school') return school(r, ds);
        if (sp === 'park') return parkCell(r);
        if (sp === 'strip') return stripMall(r);
        if (sp === 'petrol') return petrol(r);
        if (sp === 'lighthouse') return lighthouse(r);
        const f = ds.dens !== undefined && !rng.chance(ds.dens) ? -1 : frontOf(r);
        if (f < 0) {
            // no street to face (or a lot left wild): gardens run together into a patch of trees
            for (let k = rng.int(2, 5); k > 0; k--) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), rng.chance(0.3) ? TREE.PINE : TREE.BROAD, rng.float(0.8, 1.3));
            // a wall where a highway runs past
            for (const hf of roadFaces(r)) { if (edgeOfFace(r, hf).cls !== ROAD.HIGHWAY.id) continue; const F = frame(r, hf); lplain(F, 0, 1.0, F.L - 2, 0.3, H(wx(F, 0, 1), wz(F, 0, 1)) - 0.3, 2.6, 0xb9b3a6, { collide: true }); }
            return;
        }
        const F = frame(r, f);
        const pal = SUB_PAL[ds.id % SUB_PAL.length];
        const n = F.L > 34 && rng.chance(0.62) ? 2 : 1;
        const fc = rng.pick(FENCE), hedge = rng.chance(0.25);
        for (let k = 0; k < n; k++) {
            const u0 = -F.L / 2 + k * (F.L / n) + 0.6, u1 = -F.L / 2 + (k + 1) * (F.L / n) - 0.6;
            const ok = house(F, u0, u1, pal);
            // a fence between this garden and the next
            if (ok && k < n - 1 && rng.chance(0.5)) fenceSide(F, u1 + 0.6, 15, F.Dp - 0.3, fc);
        }
        backFence(r, F, fc, hedge);
        // a side street: a hedge or a fence along it
        for (const sf of roadFaces(r)) {
            if (sf === f || sf === (f + 2) % 4) continue;
            const S = frame(r, sf);
            if (rng.chance(0.6)) lplain(S, 0, 0.6, S.L - 12, 0.9, H(wx(S, 0, 0.6), wz(S, 0, 0.6)) - 0.2, 1.5, 0x3d6b35, { collide: true });
        }
    }

    function school(r, ds) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = frontOf(r) < 0 ? (roadFaces(r)[0] ?? 2) : frontOf(r);
        const F = frame(r, f);
        const a = Math.min(F.L - 6, 34), b = Math.min(F.Dp * 0.4, 14);
        const g = gAt(F, 0, 9 + b / 2, a, b);
        const hgt = 3.4 * 2;
        const m = lbox(F, 0, 9 + b / 2, a, b, g, hgt, FAC.BRICK_RED, 0, { tint: 1.02 });
        cornice(m.x, m.z, m.w, m.d, g + hgt, 0xd8d0c0);
        roofStuff(m.x, m.z, m.w, m.d, g + hgt, false);
        // gym wing behind, flag, sign, playground and the bus
        if (F.Dp > 9 + b + 13) { const gg = gAt(F, -a / 4, 9 + b + 6, a / 2, 11); lbox(F, -a / 4, 9 + b + 6, a / 2, 11, gg, 7.2, FAC.CONCRETE, 0); lplain(F, -a / 4, 9 + b + 6, a / 2 + 0.6, 11.6, gg + 6.9, 0.5, 0xbdb7aa); }
        cyl(wx(F, a / 2 - 2, 4), H(wx(F, a / 2 - 2, 4), wz(F, a / 2 - 2, 4)), wz(F, a / 2 - 2, 4), 0.07, 9, 0xd8d8d8, { kind: 3 });
        sign(wx(F, 0, 9 - 0.14), g + hgt - 1.3, wz(F, 0, 9 - 0.14), yawOut(F), 8, 1.3, signOf('SCHOOL'));
        lpad(F, 0, 4.2, Math.min(F.L - 4, 30), 8, 'parking');
        parkedCar(wx(F, -a / 2 + 6, 4.2), wz(F, -a / 2 + 6, 4.2), yawAlong(F), 'schoolbus');
        for (let k = 0; k < 3; k++) if (rng.chance(0.7)) parkedCar(wx(F, 2 + k * 3, 4.2), wz(F, 2 + k * 3, 4.2), yawOut(F), rng.pick(HOME_CARS));
        for (let k = 0; k < 4; k++) ltree(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), F.Dp - rng.float(2, 5), TREE.BROAD, rng.float(0.8, 1.1));
        (G.C.landmarks.schools || (G.C.landmarks.schools = [])).push({ x: m.x, z: m.z, y: g, district: ds.id });
    }

    function parkCell(r) {
        ground(r.x0 - 0.5, r.z0 - 0.5, r.x1 + 0.5, r.z1 + 0.5, 'park');
        for (let k = rng.int(5, 9); k > 0; k--) tree(rng.float(r.x0 + 3, r.x1 - 3), rng.float(r.z0 + 3, r.z1 - 3), rng.chance(0.15) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.8, 1.35));
        for (let k = 0; k < 3; k++) prop(PROP.BENCH, rng.float(r.x0 + 4, r.x1 - 4), rng.float(r.z0 + 4, r.z1 - 4), rng.float(0, 6.28));
        // a gazebo in the middle of some
        if (rng.chance(0.5)) {
            const g = H(r.cx, r.cz);
            cyl(r.cx, g, r.cz, 3.2, 0.35, 0xc9c1b2, { kind: 1 });
            for (let k = 0; k < 6; k++) cyl(r.cx + Math.cos(k * 1.047) * 2.8, g + 0.3, r.cz + Math.sin(k * 1.047) * 2.8, 0.09, 2.5, 0xf0ece2, { collide: false, kind: 3 });
            cyl(r.cx, g + 2.8, r.cz, 3.5, 0.3, 0x5a6a5a, { collide: false, kind: 1 });
        }
    }

    function stripMall(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        let f = -1, bs = -1;
        for (const k of roadFaces(r)) { const w = ROAD_W(edgeOfFace(r, k)); if (w > bs) { bs = w; f = k; } }
        if (f < 0) return;
        const F = frame(r, f);
        const a = F.L - 3, b = Math.min(12, F.Dp * 0.32), v = F.Dp - b / 2 - 1.5;
        const g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, 5.6, FAC.STRIP_MALL, 1, { tint: rng.float(0.92, 1.06) });
        shopSigns(m, g, [f]);
        lplain(F, 0, v - b / 2 - 1.3, a, 2.6, g + 3.5, 0.18, 0xd8d2c6);       // the canopy over the walk
        for (let u = -a / 2 + 0.3; u <= a / 2; u += 4.5) cyl(wx(F, u, v - b / 2 - 2.4), g, wz(F, u, v - b / 2 - 2.4), 0.1, 3.5, 0xc8c2b6, { collide: false, kind: 3 });
        plain(m.x, g + 5.5, m.z, m.w + 0.5, 0.5, m.d + 0.5, 0xcfc8ba);
        // the car park, two rows, and a sign on a pole at the road
        const pv = (v - b / 2 - 3) / 2;
        lpad(F, 0, pv, F.L - 2, v - b / 2 - 3.2, 'parking');
        for (let u = -F.L / 2 + 3.5; u < F.L / 2 - 3; u += 3.0) {
            if (rng.chance(0.42)) parkedCar(wx(F, u, pv - 3.2), wz(F, u, pv - 3.2), yawOut(F), undefined);
            if (rng.chance(0.3)) parkedCar(wx(F, u, pv + 3.2), wz(F, u, pv + 3.2), yawOut(F) + Math.PI, undefined);
        }
        const px = wx(F, F.L / 2 - 2.5, 1.6), pz = wz(F, F.L / 2 - 2.5, 1.6), pg = H(px, pz);
        cyl(px, pg, pz, 0.16, 7.5, 0x5a5e62, { kind: 3 });
        sign(px, pg + 6.6, pz, yawAlong(F), 4.2, 1.5, G.shopSign());
        sign(px, pg + 5.0, pz, yawAlong(F), 4.2, 1.2, G.shopSign());
        G.C.lights.push({ x: wx(F, 0, pv), y: g + 7, z: wz(F, 0, pv), kind: 'lamp', gy: g });
    }
    const ROAD_W = (e) => (e ? [18.4, 11.6, 6, 8, 17, 6, 8.4][e.cls] : 0);

    // A petrol station: canopy over two rows of pumps, a shop behind, the price sign.
    function petrol(r, name) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        let f = -1, bs = -1;
        for (const k of roadFaces(r)) { const w = ROAD_W(edgeOfFace(r, k)); if (w > bs) { bs = w; f = k; } }
        if (f < 0) return;
        const F = frame(r, f);
        lpad(F, 0, (F.Dp - 9) / 2, F.L - 2, F.Dp - 10, 'asphalt');
        const cv = Math.min(13, F.Dp * 0.36), ca = Math.min(F.L - 10, 18), g = gAt(F, 0, cv, ca, 8);
        lplain(F, 0, cv, ca, 8, g + 4.7, 0.7, 0xf2f0ea);
        // the brand's colour band round the canopy (data/chains.js: plain paint, no logo)
        const fuel = name || rng.pick(FUEL); if (name) rng.next();
        const deck = G.lastPlain();
        lplain(F, 0, cv, ca + 0.1, 8.1, g + 4.9, 0.3, (CHAINS[fuel.toLowerCase()] || CHAINS.shell).band);
        // near the player: the canopy, the pumps and the shop's glass front as models (world/kit/), in the brand's colour
        const band = G.lastPlain(), bc = [(band.color >> 16) & 255, (band.color >> 8) & 255, band.color & 255].map((v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) / 0.8);
        const kyaw = Math.atan2(-F.uz, F.ux);
        G.kit({ p: G.KP.petrolCanopy, x: wx(F, 0, cv), y: g + 4.7, z: wz(F, 0, cv), yaw: kyaw, sx: ca, sz: 8, tint: bc, hide: [deck, band], on: false, rad: ca / 2 + 4 });
        for (const su of [-1, 1]) for (const sv of [-1, 1]) cyl(wx(F, su * (ca / 2 - 1.2), cv + sv * 2.6), g, wz(F, su * (ca / 2 - 1.2), cv + sv * 2.6), 0.2, 4.7, 0xd8d8d8, { kind: 3 });
        for (const su of [-0.5, 0.5]) for (const sv of [-1, 1]) {
            lplain(F, su * (ca - 6), cv + sv * 2.6, 1.6, 0.7, g, 1.5, 0xe8e6e0, { collide: true });
            const isl = G.lastPlain();
            lplain(F, su * (ca - 6), cv + sv * 2.6, 1.7, 0.75, g + 1.5, 0.25, 0x33363a);
            G.kit({ p: G.KP.petrolPump, x: wx(F, su * (ca - 6), cv + sv * 2.6), y: g, z: wz(F, su * (ca - 6), cv + sv * 2.6), yaw: kyaw, tint: bc, hide: [isl, G.lastPlain()], on: false, rad: 2 });
        }
        G.C.lights.push({ x: wx(F, 0, cv), y: g + 4.6, z: wz(F, 0, cv), kind: 'canopy', gy: g });     // (the canopy's lights: render/nightlights.js)
        const b = Math.min(8, F.Dp - cv - 8), v = F.Dp - b / 2 - 1.5;
        if (b > 4) {
            const sg = gAt(F, 0, v, 14, b);
            const m = lbox(F, 0, v, Math.min(14, F.L - 6), b, sg, 4.8, FAC.PETROL, 1, { tint: 1.0 });
            plain(m.x, sg + 4.7, m.z, m.w + 0.4, 0.4, m.d + 0.4, 0xe9e6de);
            // the shop's glass front, on the face towards the pumps
            const kf = [[0, -1], [1, 0], [0, 1], [-1, 0]].findIndex((n) => Math.abs(n[0] + F.vx) < 0.01 && Math.abs(n[1] + F.vz) < 0.01);
            if (kf >= 0) { const Wf = kf === 0 || kf === 2 ? m.w : m.d; G.kitFace(m, kf, Wf / 2, sg, 0.17, { p: G.KP.kioskFront, sx: Wf - 0.7, sy: 1, on: false, rad: Wf / 2 }); }
        }
        const nm = signOf(fuel); if (!name) rng.next();
        sign(wx(F, 0, cv - 4.06), g + 5.05, wz(F, 0, cv - 4.06), yawOut(F), 5.5, 0.9, nm);
        const px = wx(F, -F.L / 2 + 2.5, 1.8), pz = wz(F, -F.L / 2 + 2.5, 1.8), pg = H(px, pz);
        cyl(px, pg, pz, 0.18, 8.5, 0x5a5e62, { kind: 3 });
        sign(px, pg + 7.4, pz, yawAlong(F), 4.4, 1.6, nm);
        // (round 30, details) for the street brands (world/brands/street.js): the price board on this pole, a topper at each pump island's end
        {
            const vyaw = Math.atan2(F.vx, F.vz), pumps = [];
            for (const su of [-0.5, 0.5]) for (const sv of [-1, 1]) { const u = su * (ca - 6) + 0.95, x = wx(F, u, cv + sv * 2.6), z = wz(F, u, cv + sv * 2.6); pumps.push({ x, y: g, z, rot: vyaw }); }
            (G.C.brandSpots || (G.C.brandSpots = [])).push({ kind: 'fuel', brand: String(fuel).toLowerCase(), x: wx(F, 0, cv), z: wz(F, 0, cv), pole: { x: px, y: pg, z: pz, rot: yawAlong(F) }, pumps, canopy: { x: wx(F, 0, cv), y: g, z: wz(F, 0, cv), rot: vyaw, sx: ca } });
        }
        if (rng.chance(0.6)) parkedCar(wx(F, ca / 4, cv - 1.0), wz(F, ca / 4, cv - 1.0), yawAlong(F), undefined);
        (G.C.landmarks.petrol || (G.C.landmarks.petrol = [])).push({ x: wx(F, 0, cv), z: wz(F, 0, cv) });
    }

    function lighthouse(r) {
        const g = H(r.cx, r.cz);
        cyl(r.cx, g, r.cz, 3.2, 22, 0xf2f0ea, { kind: 5 });
        cyl(r.cx, g + 8, r.cz, 3.25, 3, 0xc1121f, { collide: false, kind: 5 });
        cyl(r.cx, g + 22, r.cz, 3.8, 0.4, 0x33363a, { collide: false, kind: 1 });
        cyl(r.cx, g + 22.4, r.cz, 1.9, 2.6, 0xdfeaf0, { collide: false, kind: 1 });
        cyl(r.cx, g + 25, r.cz, 2.3, 0.9, 0xc1121f, { collide: false, kind: 1 });
        G.C.lights.push({ x: r.cx, y: g + 23.6, z: r.cz, kind: 'beacon' });
        const F = frame(r, roadFaces(r)[0] ?? 2);
        house(F, -F.L / 2 + 1, -2, [FAC.RANCH], { garage: false, two: 0 });
        G.C.landmarks.lighthouse = { x: r.cx, z: r.cz, y: g };
    }

    // ------------------------------------------------------------ the village centre
    function village(r, ds) {
        const sp = G.special.get(r.lot);
        if (sp === 'park') return parkCell(r);
        if (sp === 'school') return school(r, ds);
        if (sp === 'petrol') return petrol(r);
        const faces = roadFaces(r);
        const main = faces.find((f) => edgeOfFace(r, f).cls === ROAD.AVENUE.id);
        const roll = rng.next();
        if (main !== undefined && roll < 0.55) return shopRow(r, main, 2);
        if (roll < 0.32 && r.w > 30 && r.d > 30) return stripMall(r);
        if (roll < 0.47) {
            // flats over three floors
            ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
            const w = r.w - rng.float(6, 10), d = r.d - rng.float(12, 16);
            const g = minH(r.cx - w / 2, r.cz - d / 2, r.cx + w / 2, r.cz + d / 2), h = 3.2 * 3 + 0.4;
            box(r.cx, r.cz, w, d, g, h, rng.pick([FAC.MODERN, FAC.STUCCO, FAC.BRICK_BROWN]), 0);
            cornice(r.cx, r.cz, w, d, g + h, 0xe2ddd0);
            for (let k = 0; k < 3; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.chance(0.5) ? r.z0 + 2.5 : r.z1 - 2.5, TREE.BROAD, rng.float(0.7, 1.0));
            return;
        }
        return suburb(r, ds);
    }

    // A row of shops with flats or stores above, along one face.
    function shopRow(r, f, maxFloors) {
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        const F = frame(r, f);
        const dep = Math.min(rng.float(10, 13), F.Dp - 6);
        let u = -F.L / 2 + 0.3;
        while (u < F.L / 2 - 4) {
            let wU = rng.float(7, 11);
            if (F.L / 2 - (u + wU) < 5) wU = F.L / 2 - u - 0.3;
            const floors = rng.int(1, maxFloors);
            const hgt = 4.6 + (floors - 1) * 3.4 + (rng.chance(0.5) ? 0.8 : 0.3);
            const g = gAt(F, u + wU / 2, 0.4 + dep / 2, wU, dep);
            const b = lbox(F, u + wU / 2, 0.4 + dep / 2, wU - 0.1, dep, g, hgt, rng.pick([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.BRICK_RED]), 1, { tint: rng.float(0.8, 1.1) });
            shopSigns(b, g, [f]);
            plain(b.x, g + hgt - 0.5, b.z, b.w + 0.4, 0.5, b.d + 0.4, rng.pick([0xd8d0c0, 0xb9b1a3, 0x9c8f80]));
            u += wU;
        }
        // yards behind: cars and bins
        if (F.Dp - dep > 9) { lpad(F, 0, dep + (F.Dp - dep) / 2, F.L - 4, F.Dp - dep - 3, 'asphalt'); for (let k = 0; k < 3; k++) if (rng.chance(0.5)) parkedCar(wx(F, -F.L / 3 + k * F.L / 3, F.Dp - 4), wz(F, -F.L / 3 + k * F.L / 3, F.Dp - 4), yawOut(F), undefined); }
    }

    // ------------------------------------------------------------ the golf course
    function golf(r, ds) {
        const sp = G.special.get(r.lot);
        ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, 'fairway');
        if (sp === 'clubhouse') {
            const f = roadFaces(r)[0] ?? 2, F = frame(r, f);
            lpad(F, 0, 7, F.L - 4, 12, 'parking');
            for (let u = -F.L / 2 + 4; u < F.L / 2 - 3; u += 3) if (rng.chance(0.45)) parkedCar(wx(F, u, 5), wz(F, u, 5), yawOut(F), rng.pick(['suv', 'saloon', 'super', 'muscle']));
            const a = Math.min(F.L - 8, 26), b = 13, v = 15 + b / 2, g = gAt(F, 0, v, a, b);
            const m = lbox(F, 0, v, a, b, g, 6.6, FAC.STUCCO, 0, { tint: 1.06 });
            lgable(F, 0, v, a + 1.2, b + 1.2, g + 6.6, 3.4, 0x6b4a36, true);
            sign(wx(F, 0, 15 - 0.14), g + 4.6, wz(F, 0, 15 - 0.14), yawOut(F), 6.5, 1.1, signOf('GOLF CLUB'));
            G.C.landmarks.clubhouse = { x: m.x, z: m.z, y: g };
            return;
        }
        // a hole here and there: a green with a flag, bunkers beside it
        const h = hash2(r.i, r.j, seed + 301);
        if (h < 0.16) {
            const gx = r.cx + rng.float(-8, 8), gz = r.cz + rng.float(-8, 8), gy = H(gx, gz);
            ground(gx - 9, gz - 7, gx + 9, gz + 7, 'green');
            cyl(gx, gy, gz, 0.025, 2.2, 0xf0f0f0, { collide: false, kind: 3 });
            plain(gx + 0.3, gy + 1.75, gz, 0.6, 0.4, 0.03, 0xd9281e);
            for (let k = rng.int(1, 2); k > 0; k--) { const a = rng.float(0, 6.28), bx = gx + Math.cos(a) * 14, bz = gz + Math.sin(a) * 11; ground(bx - 4, bz - 3, bx + 4, bz + 3, 'bunker'); }
        } else if (h < 0.4) {
            for (let k = rng.int(2, 6); k > 0; k--) tree(rng.float(r.x0, r.x1), rng.float(r.z0, r.z1), rng.chance(0.3) ? TREE.PINE : TREE.BROAD, rng.float(0.9, 1.4));
        }
    }

    // ------------------------------------------------------------ Cedar Fork
    const TOWN_PAL = [FAC.RANCH, FAC.WOOD, FAC.HOUSE_BRICK, FAC.RANCH, FAC.HOUSE];
    function town(r, ds) {
        const sp = G.special.get(r.lot);
        if (sp === 'elevator') return elevator(r);
        if (sp === 'petrol') return petrol(r);
        if (sp === 'school') return school(r, ds);
        if (sp === 'church') return church(r);
        if (sp === 'park') return parkCell(r);
        const faces = roadFaces(r);
        const main = faces.find((f) => edgeOfFace(r, f).cls === ROAD.AVENUE.id);
        const near = Math.hypot(r.cx - ds.seed[0], r.cz - ds.seed[1]);
        if (main !== undefined && near < 330) return shopRow(r, main, 2);
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const f = frontOf(r);
        if (f < 0 || rng.chance(0.18)) {
            for (let k = rng.int(1, 4); k > 0; k--) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), TREE.BROAD, rng.float(0.8, 1.3));
            return;
        }
        const F = frame(r, f);
        const n = F.L > 34 && rng.chance(0.6) ? 2 : 1;
        const fc = rng.pick(FENCE);
        for (let k = 0; k < n; k++) house(F, -F.L / 2 + k * (F.L / n) + 0.6, -F.L / 2 + (k + 1) * (F.L / n) - 0.6, TOWN_PAL, { two: 0.5, cars: 0.6, carKinds: FARM_CARS.concat(HOME_CARS) });
        backFence(r, F, fc, false);
    }

    function church(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const f = frontOf(r) < 0 ? 2 : frontOf(r), F = frame(r, f);
        const a = 10, b = Math.min(20, F.Dp - 14), v = 9 + b / 2, g = gAt(F, 0, v, a, b);
        lbox(F, 0, v, a, b, g, 6.5, FAC.RANCH, 0, { tint: 1.1 });
        lgable(F, 0, v, a + 0.8, b + 0.8, g + 6.5, 4.2, 0x4a3a2c, false);
        const tg = gAt(F, 0, 7, 4, 4);
        lbox(F, 0, 7, 4.2, 4.2, tg, 13, FAC.RANCH, 0, { tint: 1.1 });
        lgable(F, 0, 7, 4.8, 4.8, tg + 13, 5.5, 0x3f4a55, true);
        lgable(F, 0, 7, 4.8, 4.8, tg + 13, 5.5, 0x3f4a55, false);
        for (let k = 0; k < 4; k++) ltree(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), rng.float(3, F.Dp - 3) , TREE.BROAD, rng.float(0.8, 1.2));
        G.C.landmarks.church = { x: wx(F, 0, 7), z: wz(F, 0, 7), y: tg };
    }

    // The grain elevator by the highway: a tall headhouse, a row of bins, a shed.
    function elevator(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'dirt');
        const f = roadFaces(r)[0] ?? 2, F = frame(r, f);
        const v = Math.min(F.Dp - 9, 22), g = gAt(F, -F.L / 4, v, 9, 9);
        lbox(F, -F.L / 4, v, 9, 9, g, 32, FAC.SILO, 0, { tint: 1.0 });
        lplain(F, -F.L / 4, v, 9.6, 9.6, g + 31.6, 0.6, 0xbfc2c0);
        lbox(F, -F.L / 4, v, 5, 5, g + 32, 5, FAC.SILO, 0, { bury: 0.3, collide: false });
        G.C.lights.push({ x: wx(F, -F.L / 4, v), y: g + 38, z: wz(F, -F.L / 4, v), kind: 'beacon' });
        for (let k = 0; k < 4; k++) {
            const u = -F.L / 4 + 8.5 + k * 7.2;
            if (u > F.L / 2 - 4) break;
            const cx = wx(F, u, v), cz = wz(F, u, v);
            cyl(cx, H(cx, cz) - 0.5, cz, 3.4, 23, 0xcfd2d0, { kind: 5 });
            cyl(cx, H(cx, cz) + 22.5, cz, 2.2, 1.6, 0xb9bcba, { collide: false, kind: 5 });
        }
        lplain(F, 2, v, F.L / 2 + 6, 1.2, g + 24.5, 1.4, 0x9a9d9b);
        if (v > 16) { const sg = gAt(F, F.L / 6, 7, 16, 8); lbox(F, F.L / 6, 7, 16, 8, sg, 5, FAC.FARM_SHED, 0); lgable(F, F.L / 6, 7, 16.4, 8.4, sg + 5, 1.6, 0x7c858c, true); sign(wx(F, F.L / 6, 3 - 0.14), sg + 3.9, wz(F, F.L / 6, 3 - 0.14), yawOut(F), 6, 1.0, signOf('FEED & SEED')); }
        parkedCar(wx(F, F.L / 3, F.Dp - 5), wz(F, F.L / 3, F.Dp - 5), yawAlong(F), 'semi');
        G.C.landmarks.elevator = { x: wx(F, -F.L / 4, v), z: wz(F, -F.L / 4, v), y: g };
    }

    // ------------------------------------------------------------ farmland
    // Fields are several cells large: a cell's crop is that of the field it belongs to.
    const crop = (i, j) => cropOf(i, j, seed);
    // A farmstead in about four of every five blocks of five by five cells, at a road: on the
    // first cell of the block (from a point the hash chooses) that is a big enough field
    // with a road. Worked out from the plan, so the same cell whatever was built first and
    // however often the land there is built again.
    const FB = 5;
    const steads = new Map();
    const steadOf = (bi, bj) => {
        const bk = bi * 4096 + bj;
        let s = steads.get(bk);
        if (s !== undefined) return s;
        s = -1;
        if (hash2(bi, bj, seed + 313) < 0.8) {
            for (let k = Math.floor(hash2(bi, bj, seed + 314) * 14); k < FB * FB && s < 0; k++) {
                const c = G.farmCellAt(bi * FB + (k % FB), bj * FB + Math.floor(k / FB));
                if (c && c.w > 30 && c.d > 30 && frontOf(c) >= 0) s = c.lot;
            }
        }
        steads.set(bk, s);
        return s;
    };
    function farm(r, ds) {
        const sp = G.special.get(r.lot);
        if (sp === 'petrol') return petrol(r);
        if (sp === 'boathouse') return boathouse(r);
        const faces = roadFaces(r);
        const cropHere = crop(r.i, r.j);
        // the block's farmstead (steadOf)
        if (steadOf(Math.floor(r.i / FB), Math.floor(r.j / FB)) === r.lot) return farmstead(r, frontOf(r));
        // the field, right up to the next one (a road keeps its verge)
        ground(r.x0 - (r.W ? 0 : 0.6), r.z0 - (r.N ? 0 : 0.6), r.x1 + (r.E ? 0 : 0.6), r.z1 + (r.S ? 0 : 0.6), cropHere);
        if (cropHere === 'hay') {
            for (let k = rng.int(2, 5); k > 0; k--) { const x = rng.float(r.x0 + 3, r.x1 - 3), z = rng.float(r.z0 + 3, r.z1 - 3); cyl(x, H(x, z) - 0.1, z, 0.8, 1.3, 0xc9b266, { kind: 6 }); }
        } else if (cropHere === 'pasture') {
            // board fences along the road, a tree or two for shade, a trough
            for (const f of faces) { const F = frame(r, f); fenceRun(F, -F.L / 2, F.L / 2, 0.8, 0xe8e4da, 1.1); }
            if (rng.chance(0.5)) tree(rng.float(r.x0 + 4, r.x1 - 4), rng.float(r.z0 + 4, r.z1 - 4), TREE.BROAD, rng.float(1.0, 1.5));
            if (rng.chance(0.3)) { const x = rng.float(r.x0 + 4, r.x1 - 4), z = rng.float(r.z0 + 4, r.z1 - 4); plain(x, H(x, z), z, 2.6, 0.6, 0.9, 0x8a9096); }
        } else {
            // wire fences on posts along the roads round the crops
            for (const f of faces) if (rng.chance(0.55)) { const F = frame(r, f); fenceRun(F, -F.L / 2 + 1, F.L / 2 - 1, 0.6, 0x9a8a72, 0.9); }
        }
        // a line of trees where two fields meet
        if (!r.E && crop(r.i + 1, r.j) !== cropHere && hash2(r.i, r.j, seed + 315) < 0.45) for (let z = r.z0 + 3; z < r.z1; z += rng.float(7, 12)) tree(r.x1 + 0.3, z, rng.chance(0.2) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.8, 1.3));
        if (!r.S && crop(r.i, r.j + 1) !== cropHere && hash2(r.i, r.j, seed + 316) < 0.35) for (let x = r.x0 + 3; x < r.x1; x += rng.float(7, 12)) tree(x, r.z1 + 0.3, TREE.BROAD, rng.float(0.8, 1.3));
        // now and then a lone shed in a field
        if (faces.length && rng.chance(0.03)) { const F = frame(r, faces[0]), g = gAt(F, 0, 12, 9, 7); lbox(F, 0, 12, 9, 7, g, 4.2, FAC.FARM_SHED, 0, { tint: rng.float(0.8, 1.05) }); lgable(F, 0, 12, 9.4, 7.4, g + 4.2, 1.3, 0x7c858c, true); }
    }

    function farmstead(r, f) {
        ground(r.x0, r.z0, r.x1, r.z1, 'dirt');
        const F = frame(r, f);
        const side = rng.sign();
        // the farmhouse by the road, in its own bit of lawn
        ground(Math.min(wx(F, side * 2, 2), wx(F, side * F.L / 2, 20)), Math.min(wz(F, side * 2, 2), wz(F, side * F.L / 2, 20)), Math.max(wx(F, side * 2, 2), wx(F, side * F.L / 2, 20)), Math.max(wz(F, side * 2, 2), wz(F, side * F.L / 2, 20)), 'lawn');
        house(F, side > 0 ? 2 : -F.L / 2 + 1, side > 0 ? F.L / 2 - 1 : -2, [FAC.RANCH, FAC.WOOD, FAC.RANCH], { two: 0.7, garage: false, cars: 0.8, carKinds: FARM_CARS });
        // the barn behind, a silo or two beside it
        const bu = -side * F.L / 4, bv = F.Dp - 11, ba = Math.min(12, F.L / 2 - 3), bb = 17;
        const g = gAt(F, bu, bv, ba, bb);
        lbox(F, bu, bv, ba, bb, g, 6.4, FAC.BARN, 0, { tint: rng.float(0.9, 1.08) });
        lgable(F, bu, bv, ba + 0.8, bb + 0.8, g + 6.4, 4.4, rng.pick([0x55606a, 0x6a2f25, 0x4a4a48]), false);
        // a ventilator on the ridge (world/kit/)
        G.kit({ p: G.KP.cupola, x: wx(F, bu, bv), y: g + 6.4 + 4.4 - 0.35, z: wz(F, bu, bv), yaw: Math.atan2(-F.vz, F.vx), on: false, rad: 9 });
        for (let k = rng.int(1, 2), q = 0; q < k; q++) {
            const sxx = wx(F, bu + side * (ba / 2 + 3.4), bv - 4 + q * 6.2), szz = wz(F, bu + side * (ba / 2 + 3.4), bv - 4 + q * 6.2), sh = rng.float(11, 16);
            cyl(sxx, H(sxx, szz) - 0.4, szz, 2.5, sh, 0xc8ccca, { kind: 5 });
            cyl(sxx, H(sxx, szz) + sh - 0.4, szz, 1.7, 1.2, 0xaab0ae, { collide: false, kind: 5 });
        }
        // a machine shed, the tractor, the pickup
        if (F.L > 34) {
            const su = side * F.L / 4, sv = F.Dp - 7, sg = gAt(F, su, sv, 13, 8);
            lbox(F, su, sv, 13, 8, sg, 4.6, FAC.FARM_SHED, 0, { tint: rng.float(0.85, 1.05) });
            lgable(F, su, sv, 13.4, 8.4, sg + 4.6, 1.5, 0x7c858c, true);
        }
        parkedCar(wx(F, -side * 3, F.Dp / 2), wz(F, -side * 3, F.Dp / 2), yawAlong(F) + rng.float(-0.4, 0.4), 'tractor');
        if (rng.chance(0.5)) parkedCar(wx(F, 0, F.Dp / 2 + 5), wz(F, 0, F.Dp / 2 + 5), yawOut(F), 'pickup');
        // a windbreak along one side, a fence at the road with the gate left open
        for (let v = 4; v < F.Dp - 2; v += rng.float(5, 8)) ltree(F, -side * (F.L / 2 - 1), v, rng.chance(0.6) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.9, 1.3));
        fenceRun(F, -F.L / 2, -5, 0.8, 0xe8e4da, 1.1); fenceRun(F, 5, F.L / 2, 0.8, 0xe8e4da, 1.1);
        (G.C.landmarks.farms || (G.C.landmarks.farms = [])).push({ x: wx(F, bu, bv), z: wz(F, bu, bv) });
    }

    function boathouse(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        // towards the lake: a boat shed at the water, a jetty out into it
        const dx = HARLOW_LAKE.x - r.cx, dz = HARLOW_LAKE.z - r.cz, l = Math.hypot(dx, dz) || 1;
        let x = r.cx, z = r.cz;
        for (let k = 0; k < 60 && H(x, z) > 1.3; k++) { x += dx / l * 2; z += dz / l * 2; }
        const bx = x - dx / l * 9, bz = z - dz / l * 9, g = H(bx, bz);
        box(bx, bz, 9, 7, g, 3.6, FAC.WOOD, 0, { tint: 0.95 });
        gable(bx, bz, 9.8, 7.8, g + 3.6, 2.4, Math.abs(dx) > Math.abs(dz) ? Math.PI / 2 : 0, 0x4a3a2c);
        const ew = Math.abs(dx) > Math.abs(dz);
        const jx = x + dx / l * 8, jz = z + dz / l * 8;
        plain(jx, 0.5, jz, ew ? 22 : 2.4, 0.25, ew ? 2.4 : 22, 0x7a5a3c);
        (G.C.platforms || (G.C.platforms = [])).push({ x0: jx - (ew ? 11 : 1.2), x1: jx + (ew ? 11 : 1.2), z0: jz - (ew ? 1.2 : 11), z1: jz + (ew ? 1.2 : 11), y0: 0.75, y1: 0.75 });
        G.C.landmarks.boathouse = { x: bx, z: bz, y: g };
    }

    // ------------------------------------------------------------ forest
    function forest(r, ds) {
        const sp = G.special.get(r.lot);
        ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, 'forest');
        if (sp === 'sawmill') return sawmill(r);
        if (sp === 'ranger') return ranger(r);
        const faces = roadFaces(r);
        if (faces.length && rng.chance(0.07)) {
            const F = frame(r, rng.pick(faces));
            const w = rng.float(7, 10), dd = rng.float(6, 8), g = gAt(F, 0, 10, w, dd);
            lbox(F, 0, 10, w, dd, g, 3.2, FAC.WOOD, 0, { tint: rng.float(0.8, 1.1) });
            lgable(F, 0, 10, w + 1, dd + 1, g + 3.2, 2.6, 0x4a3a2c, true);
            if (rng.chance(0.6)) parkedCar(wx(F, w / 2 + 3, 8), wz(F, w / 2 + 3, 8), yawOut(F), rng.pick(['pickup', 'suv']));
        }
    }

    function sawmill(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'dirt');
        const F = frame(r, roadFaces(r)[0] ?? 2);
        const a = Math.min(F.L - 10, 26), g = gAt(F, -3, F.Dp - 10, a, 12);
        lbox(F, -3, F.Dp - 10, a, 12, g, 7, FAC.FARM_SHED, 0, { tint: 0.9 });
        lgable(F, -3, F.Dp - 10, a + 0.6, 12.6, g + 7, 2.4, 0x6a6f6a, true);
        cyl(wx(F, a / 2, F.Dp - 5), g, wz(F, a / 2, F.Dp - 5), 0.7, 16, 0x5a4a44, { kind: 4 });
        // stacks of sawn timber and piles of logs in the yard
        for (let k = 0; k < 6; k++) {
            const u = -F.L / 2 + 4 + k * ((F.L - 8) / 6), v = rng.float(5, F.Dp - 20), y = H(wx(F, u, v), wz(F, u, v));
            if (rng.chance(0.5)) for (let s = 0; s < rng.int(1, 3); s++) lplain(F, u, v, 2.4, 5.5, y + s * 1.0, 1.0, rng.pick([0xc9a56c, 0xb8935a, 0xd4b47e]), { collide: s === 0 });      // (round 12: each bale on the one under it, 1.0 m; at 1.1 m they stood 10 cm apart in the air)
            else for (let s = 0; s < 3; s++) lplain(F, u, v + s * 0.2, 5.5 - s * 1.1, 6.5, y + s * 0.55, 0.6, 0x5a4030, { collide: s === 0 });
        }
        sign(wx(F, -3, F.Dp - 16.1), g + 5.6, wz(F, -3, F.Dp - 16.1), yawOut(F), 7, 1.1, signOf('MILLBROOK LUMBER'));
        parkedCar(wx(F, F.L / 2 - 5, 6), wz(F, F.L / 2 - 5, 6), yawAlong(F), 'flatbed');
        parkedCar(wx(F, F.L / 2 - 5, 12), wz(F, F.L / 2 - 5, 12), yawAlong(F), 'pickup');
        G.C.landmarks.sawmill = { x: wx(F, -3, F.Dp - 10), z: wz(F, -3, F.Dp - 10), y: g };
    }

    function ranger(r) {
        const F = frame(r, roadFaces(r)[0] ?? 2);
        const g = gAt(F, 0, 12, 11, 8);
        lbox(F, 0, 12, 11, 8, g, 3.4, FAC.WOOD, 0, { tint: 1.0 });
        lgable(F, 0, 12, 12, 9, g + 3.4, 2.8, 0x3f5a3f, true);
        cyl(wx(F, 8, 6), H(wx(F, 8, 6), wz(F, 8, 6)), wz(F, 8, 6), 0.07, 8, 0xd8d8d8, { kind: 3 });
        parkedCar(wx(F, -8, 8), wz(F, -8, 8), yawOut(F), 'suv');
        G.C.landmarks.ranger = { x: wx(F, 0, 12), z: wz(F, 0, 12), y: g };
    }

    // ------------------------------------------------------------ the quarry
    function quarry(r, ds) {
        const sp = G.special.get(r.lot);
        const dq = Math.hypot(r.cx - QUARRY.x, r.cz - QUARRY.z);
        ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, dq < QUARRY.r + 90 ? 'gravel' : 'forest');
        if (sp !== 'works') {
            if (dq < QUARRY.r + 60 && dq > 40 && rng.chance(0.25)) { const x = rng.float(r.x0 + 6, r.x1 - 6), z = rng.float(r.z0 + 6, r.z1 - 6); const hw = rng.float(7, 12), hd = rng.float(7, 12), R = Math.hypot(hw, hd) / 2; gable(x, z, hw, hd, minH(x - R, z - R, x + R, z + R) - 0.3, rng.float(2.5, 5), rng.float(0, 3), rng.pick([0x8a8a84, 0x9a968c, 0x7a7670])); /* (round 12: from the lowest ground under the heap, not under its middle) */ G.C.cols.push({ t: 'circle', x, z, r: 3.2, y0: H(x, z), y1: H(x, z) + 3 }); }
            return;
        }
        const F = frame(r, roadFaces(r)[0] ?? 2);
        // the crusher and its conveyor, the site office, the lorries
        const g = gAt(F, -F.L / 5, F.Dp - 9, 11, 9);
        lbox(F, -F.L / 5, F.Dp - 9, 11, 9, g, 13, FAC.METAL_SHED, 0, { tint: 0.85 });
        lplain(F, -F.L / 5 + 12, F.Dp - 9, 16, 1.4, g + 7, 1.2, 0x6a6e70);
        for (let k = 0; k < 2; k++) cyl(wx(F, -F.L / 5 + 9 + k * 8, F.Dp - 9), g, wz(F, -F.L / 5 + 9 + k * 8, F.Dp - 9), 0.25, 7, 0x6a6e70, { kind: 3 });
        { const hx = wx(F, -F.L / 5 + 21, F.Dp - 9), hz = wz(F, -F.L / 5 + 21, F.Dp - 9); gable(hx, hz, 9, 9, Math.min(g, minH(hx - 6.4, hz - 6.4, hx + 6.4, hz + 6.4)) - 0.3, 5, 0.6, 0x9a968c); }      // (round 12: the heap from the ground under it, not the crusher's 21 m off: it stood 0.7 m in the air)
        const og = gAt(F, F.L / 4, 8, 8, 5);
        lbox(F, F.L / 4, 8, 8, 5, og, 3.0, FAC.FARM_SHED, 0, { tint: 1.05 });
        parkedCar(wx(F, -F.L / 4, 8), wz(F, -F.L / 4, 8), yawAlong(F), 'garbage');
        parkedCar(wx(F, -F.L / 4, 13), wz(F, -F.L / 4, 13), yawAlong(F), 'pickup');
        G.C.landmarks.quarry = { x: QUARRY.x, z: QUARRY.z, y: H(QUARRY.x, QUARRY.z), works: { x: wx(F, -F.L / 5, F.Dp - 9), z: wz(F, -F.L / 5, F.Dp - 9) } };
    }

    // ------------------------------------------------------------ the city's newer districts
    // Northgate: brick tenements round a yard, a slab of flats now and then.
    function blocks(r, ds) {
        const sp = G.special.get(r.lot);
        if (sp === 'watertower') {
            ground(r.x0, r.z0, r.x1, r.z1, 'park');
            const g = H(r.cx, r.cz);
            for (let k = 0; k < 6; k++) cyl(r.cx + Math.cos(k * 1.047) * 5, g, r.cz + Math.sin(k * 1.047) * 5, 0.35, 24, 0x9aa0a6, { kind: 3 });
            cyl(r.cx, g + 24, r.cz, 7.5, 9, 0xd8dcde, { collide: false, kind: 5 });
            cyl(r.cx, g + 33, r.cz, 5.5, 1.6, 0xb9bec2, { collide: false, kind: 5 });
            G.C.cols.push({ t: 'circle', x: r.cx, z: r.cz, r: 5.5, y0: g, y1: g + 34 });
            G.C.lights.push({ x: r.cx, y: g + 35.5, z: r.cz, kind: 'beacon' });
            for (let k = 0; k < 5; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), TREE.BROAD, rng.float(0.8, 1.2));
            G.C.landmarks.watertower = { x: r.cx, z: r.cz, y: g };
            return;
        }
        if (rng.chance(0.1) && r.w > 26 && r.d > 26) {
            ground(r.x0, r.z0, r.x1, r.z1, 'grass');
            const w = r.w - rng.float(8, 14), d = Math.min(r.d - 10, rng.float(13, 17));
            const g = minH(r.cx - w / 2, r.cz - d / 2, r.cx + w / 2, r.cz + d / 2), h = 3.4 * rng.int(7, 12);
            box(r.cx, r.cz, w, d, g, h, rng.pick([FAC.CONCRETE, FAC.MODERN, FAC.OFFICE]), 0);
            cornice(r.cx, r.cz, w, d, g + h, 0xb8b2a6);
            roofStuff(r.cx, r.cz, w, d, g + h, h > 34);
            for (let k = 0; k < 4; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.chance(0.5) ? r.z0 + 3 : r.z1 - 3, TREE.BROAD, rng.float(0.7, 1.0));
            return;
        }
        G.oldQuarter(r, { floors: [3, 6], shop: 0.5, ground: 'plaza', unit: [12, 18] });
    }

    return { suburb, village, golf, town, farm, forest, quarry, blocks, petrol, frame };
}
