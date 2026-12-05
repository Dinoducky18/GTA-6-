// Brightwater County beyond its houses: what a suburb has besides homes, each chosen by
// rule (a lot at a corner of two collector streets, the block nearest a district's middle
// that is big enough, the road it faces) and built from lots.js's primitives.
//
//   mall        a shopping mall over a whole block: anchor stores, a glass atrium, the
//               big car park round it, trolleys and lamp masts
//   hospital    a ward block, an emergency entrance with ambulances, a helipad
//   police      a station with its patrol cars; fire: the station with engine bays
//   office      an office park: glass blocks round a car park
//   church      a church with a steeple and its car park
//   fastfood    a drive-in: a small restaurant, the drive-through lane, the sign on a pole
//   pond        a park round a pond, with a jetty and ducks' island
//   garden      what stands in a garden besides the house (lots.js calls it after a house
//               lot): a table and chairs, a barbecue, a trampoline, a swing set, a
//               basketball hoop on the drive, the bins at the kerb

import { ROAD } from '../plan.js';
import { FAC } from '../styles.js';
import { localTools, pick } from './local.js';
import { CITYMAP } from '../../core/city.js';

const ANCHORS = [['WALMART', 'TARGET'], ['TARGET', 'BEST BUY'], ['PUBLIX', 'HOME DEPOT'], ['WALMART', 'BEST BUY'], ['PUBLIX', 'TARGET']];
const FOOD = ['BURGER BARN', 'TACO SHACK', 'CHICKEN COOP', "MCDONALD'S", 'BURGER KING', 'KFC', 'TACO BELL', "WENDY'S"];

export function suburbanGenerators(G) {
    const { rng, H, minH, box, plain, cyl, tree, prop, ground, sign, pad, cornice, roofStuff, shopSigns, roadFaces, parkedCar, signOf, TREE, PROP } = G;
    const L = localTools(G);
    const { frame, wx, wz, yawOut, yawAlong, gAt, lbox, lplain, lpad, lgable, ltree, bigFace, edgeOf } = L;

    // ------------------------------------------------------------ the mall (q: a block)
    function mall(q) {
        const f = q.face, F = frame(q, f);
        ground(q.x0, q.z0, q.x1, q.z1, 'concrete');
        // the building at the back of the block, the car park before it
        const a = Math.min(F.L - 16, 150), b = Math.min(F.Dp * 0.42, 60), v = F.Dp - b / 2 - 8;
        const g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, 11, FAC.STRIP_MALL, 1, { tint: 1.02 });
        cornice(m.x, m.z, m.w, m.d, g + 11, 0xd8d0c0);
        roofStuff(m.x, m.z, Math.min(m.w, 30), Math.min(m.d, 30), g + 11, false);
        // two anchor stores at the ends, a taller glass atrium in the middle with its name
        // (the anchors are real big stores, by the mall's place: their signs in the stores' colours; data/chains.js)
        const anchors = ANCHORS[Math.floor(Math.abs(q.x0 * 0.013 + q.z0 * 0.007)) % ANCHORS.length];
        for (const s of [-1, 1]) { const ab = lbox(F, s * (a / 2 - 14), v - 2, 28, b + 4, g, 14, FAC.CONCRETE, 1, { tint: 0.98 }); const n0 = G.C.signs.length; shopSigns(ab, g, [f]); for (let k = n0; k < G.C.signs.length; k++) G.C.signs[k].idx = signOf(anchors[s < 0 ? 0 : 1]); }
        const at = lbox(F, 0, v - b / 2 + 6, 24, 14, g, 17, FAC.GLASS_TEAL, 1);
        void at;
        sign(wx(F, 0, v - b / 2 - 1.2), g + 12.5, wz(F, 0, v - b / 2 - 1.2), yawOut(F), 16, 2.6, signOf('MALL'));
        for (let u = -a / 2 + 32; u < a / 2 - 32; u += 12) sign(wx(F, u, v - b / 2 - 0.15), g + 4.2, wz(F, u, v - b / 2 - 0.15), yawOut(F), 7, 1.0, G.shopSign());
        // the car park: rows of bays, cars in about half of them, lamp masts, trolley bays
        const pv0 = 4, pv1 = v - b / 2 - 4;
        lpad(F, 0, (pv0 + pv1) / 2, F.L - 6, pv1 - pv0, 'parking');
        for (let vv = pv0 + 4; vv < pv1 - 3; vv += 12) {
            for (let u = -F.L / 2 + 6; u < F.L / 2 - 5; u += 2.9) {
                if (rng.chance(0.5)) parkedCar(wx(F, u, vv), wz(F, u, vv), yawOut(F), undefined);
                if (rng.chance(0.45)) parkedCar(wx(F, u, vv + 5.6), wz(F, u, vv + 5.6), yawOut(F) + Math.PI, undefined);
            }
            for (let u = -F.L / 2 + 18; u < F.L / 2 - 10; u += 36) {
                const x = wx(F, u, vv + 2.8), z = wz(F, u, vv + 2.8), gg = H(x, z);
                cyl(x, gg, z, 0.18, 10, 0x6a6e72, { kind: 3 });
                G.C.lights.push({ x, y: gg + 10, z, kind: 'lamp', gy: gg });
                lplain(F, u + 6, vv + 2.8, 4, 1.4, gg, 1.1, 0x8a9096);
            }
        }
        const px = wx(F, F.L / 2 - 4, 2.5), pz = wz(F, F.L / 2 - 4, 2.5), pg = H(px, pz);
        cyl(px, pg, pz, 0.3, 12, 0x5a5e62, { kind: 3 });
        sign(px, pg + 10.5, pz, yawAlong(F), 6, 2.2, signOf('MALL'));
        (G.C.landmarks.malls || (G.C.landmarks.malls = [])).push({ x: m.x, z: m.z, y: g });
    }

    // a civic building facing its road, with what stands before it
    function civicBlock(r, style, hgt, name, cars, kind) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        const a = Math.min(F.L - 6, 36), b = Math.min(F.Dp - 16, 22), v = 13 + b / 2;
        const g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, hgt, style, 0, { tint: 1.02 });
        cornice(m.x, m.z, m.w, m.d, g + hgt, 0xd8d0c0);
        // a portico on round columns over the entrance (world/kit/)
        const pf = [[0, -1], [1, 0], [0, 1], [-1, 0]].findIndex((n) => Math.abs(n[0] + F.vx) < 0.01 && Math.abs(n[1] + F.vz) < 0.01);
        if (pf >= 0) { const Wf = pf === 0 || pf === 2 ? m.w : m.d; G.kitFace(m, pf, Wf / 2, g, 0, { p: G.KP.portico, sx: Math.min(12, Wf * 0.45), on: false, rad: 7 }); }
        roofStuff(m.x, m.z, m.w, m.d, g + hgt, false);
        sign(wx(F, 0, v - b / 2 - 0.15), g + Math.min(hgt - 1.5, 7), wz(F, 0, v - b / 2 - 0.15), yawOut(F), Math.min(12, a * 0.5), 1.5, signOf(name));
        lpad(F, 0, 6, F.L - 4, 10, 'parking');
        cars.forEach((c, k) => parkedCar(wx(F, -F.L / 2 + 5 + k * 3.2, 6), wz(F, -F.L / 2 + 5 + k * 3.2, 6), yawOut(F), c));
        const fx = wx(F, a / 2 + 2, 2), fz = wz(F, a / 2 + 2, 2);
        cyl(fx, H(fx, fz), fz, 0.07, 9, 0xd8d8d8, { kind: 3 });
        plain(fx + 0.8, H(fx, fz) + 7.6, fz, 1.6, 1.0, 0.04, 0x2a4a8a);
        (G.C.landmarks[kind] || (G.C.landmarks[kind] = [])).push({ x: m.x, z: m.z, y: g, out: { x: -F.vx, z: -F.vz } });
        return { F, m, g, a, b, v };
    }
    function hospital(r) {
        const o = civicBlock(r, FAC.MODERN, 3.6 * 6, 'HOSPITAL', ['ambulance', 'ambulance', 'saloon', 'suv'], 'hospitals');
        const { F, g, a, v, b } = o;
        // the emergency canopy and a helipad on the roof
        lplain(F, -a / 4, v - b / 2 - 3, 10, 6, g + 3.8, 0.4, 0xc1121f);
        const hx = wx(F, a / 4, v), hz = wz(F, a / 4, v);
        cyl(hx, g + 3.6 * 6, hz, 5, 0.3, 0x3a3d40, { collide: false, kind: 1 });
        plain(hx, g + 3.6 * 6 + 0.32, hz, 4, 0.02, 0.8, 0xf2f2f2); plain(hx, g + 3.6 * 6 + 0.32, hz, 0.8, 0.02, 4, 0xf2f2f2);
        G.C.lights.push({ x: hx, y: g + 3.6 * 6 + 1, z: hz, kind: 'beacon' });
    }
    function police(r) { civicBlock(r, FAC.CONCRETE, 3.6 * 2, 'POLICE', ['police', 'police', 'police', 'saloon'], 'police'); }
    function fire(r) {
        const o = civicBlock(r, FAC.BRICK_RED, 7.8, 'FIRE DEPT', ['firetruck', 'saloon'], 'fire');
        const { F, g, a, v, b } = o;
        for (let k = -1; k <= 1; k++) lplain(F, k * a / 3.2, v - b / 2 - 0.06, a / 4, 0.12, g + 0.1, 4.6, 0xc1121f);
        lplain(F, a / 2 - 2, v, 4, 4, g, 15, 0x8a3b2a);
    }
    // an office park: two or three glass blocks round a car park (q: a block or a lot)
    function office(q) {
        ground(q.x0, q.z0, q.x1, q.z1, 'concrete');
        const f = q.face ?? (bigFace(q) >= 0 ? bigFace(q) : 2), F = frame(q, f);
        lpad(F, 0, F.Dp * 0.3, F.L - 6, F.Dp * 0.4, 'parking');
        for (let u = -F.L / 2 + 5; u < F.L / 2 - 4; u += 2.9) if (rng.chance(0.55)) parkedCar(wx(F, u, F.Dp * 0.3 - 2.8), wz(F, u, F.Dp * 0.3 - 2.8), yawOut(F), undefined);
        const n = F.L > 70 ? 3 : F.L > 40 ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const u = -F.L / 2 + (k + 0.5) * F.L / n, a = Math.min(F.L / n - 8, 30), b = Math.min(F.Dp * 0.4, 22), v = F.Dp * 0.55 + b / 2;
            if (v + b / 2 > F.Dp - 2) continue;
            const g = gAt(F, u, v, a, b), hgt = 3.8 * rng.int(3, 6);
            const m = lbox(F, u, v, a, b, g, hgt, pick(rng, [FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.OFFICE, FAC.MODERN]), 0);
            cornice(m.x, m.z, m.w, m.d, g + hgt, 0xb8bcc0);
            roofStuff(m.x, m.z, m.w, m.d, g + hgt, false);
            if (k === 0) sign(wx(F, u, v - b / 2 - 0.15), g + hgt - 1.6, wz(F, u, v - b / 2 - 0.15), yawOut(F), Math.min(10, a * 0.6), 1.4, signOf(pick(rng, ['OFFICE PARK', 'GENERAL ELECTRIC', 'AMAZON', 'BAYSIDE SAVINGS'])));
        }
        for (let k = 0; k < 6; k++) ltree(F, rng.float(-F.L / 2 + 3, F.L / 2 - 3), rng.chance(0.5) ? 1.5 : F.Dp - 2, TREE.BROAD, rng.float(0.8, 1.1));
    }
    function church(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        const a = 12, b = Math.min(24, F.Dp - 14), v = 9 + b / 2, g = gAt(F, 0, v, a, b);
        lbox(F, 0, v, a, b, g, 7, pick(rng, [FAC.BRICK_RED, FAC.RANCH, FAC.STUCCO]), 0, { tint: 1.05 });
        lgable(F, 0, v, a + 0.8, b + 0.8, g + 7, 4.6, 0x3f4a55, false);
        const tg = gAt(F, 0, 7, 4.4, 4.4);
        lbox(F, 0, 7, 4.4, 4.4, tg, 15, FAC.RANCH, 0, { tint: 1.1 });
        lgable(F, 0, 7, 5, 5, tg + 15, 7, 0x3f4a55, true); lgable(F, 0, 7, 5, 5, tg + 15, 7, 0x3f4a55, false);
        // near the player the tower's two crossed gables give way to a belfry and a spire (world/kit/)
        G.kit({ p: G.KP.steeple, x: wx(F, 0, 7), y: tg + 15, z: wz(F, 0, 7), yaw: Math.atan2(-F.uz, F.ux), hideG: G.C.gables.slice(-2), on: false, rad: 4 });
        sign(wx(F, a / 2 + 4, 1.6), tg + 1.4, wz(F, a / 2 + 4, 1.6), yawOut(F), 3.2, 0.8, signOf('CHURCH'));
        if (F.L > 34) { lpad(F, -F.L / 4 - 3, F.Dp / 2, F.L / 2 - 10, F.Dp - 6, 'parking'); for (let k = 0; k < 6; k++) if (rng.chance(0.5)) parkedCar(wx(F, -F.L / 4 - 3, 6 + k * 3), wz(F, -F.L / 4 - 3, 6 + k * 3), yawAlong(F), undefined); }
        for (let k = 0; k < 3; k++) ltree(F, rng.float(a / 2 + 3, F.L / 2 - 2), rng.float(6, F.Dp - 3), TREE.BROAD, rng.float(0.9, 1.3));
        (G.C.landmarks.churches || (G.C.landmarks.churches = [])).push({ x: wx(F, 0, 7), z: wz(F, 0, 7), y: tg });
    }
    function fastfood(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        lpad(F, 0, F.Dp / 2, F.L - 3, F.Dp - 3, 'asphalt');
        const a = 14, b = 10, v = F.Dp * 0.55, g = gAt(F, 0, v, a, b);
        const name = pick(rng, FOOD);
        const m = lbox(F, 0, v, a, b, g, 4.6, pick(rng, [FAC.PETROL, FAC.STRIP_MALL, FAC.BRICK_RED]), 1);
        lgable(F, 0, v, a + 1, b + 1, g + 4.6, 1.6, pick(rng, [0xc1121f, 0xf4a261, 0xd8a12a]), true);
        sign(wx(F, 0, v - b / 2 - 0.15), g + 3.6, wz(F, 0, v - b / 2 - 0.15), yawOut(F), 7, 1.1, signOf(name));
        // the drive-through window and its lane round the side, the menu board
        lplain(F, a / 2 + 0.6, v, 1.2, 3, g + 2.6, 0.2, 0xd8d0c0);
        lplain(F, a / 2 + 5, v - b / 2 - 3, 0.3, 1.8, g, 2.0, 0x2a2e34);
        for (let u = -F.L / 2 + 4; u < -a / 2 - 2; u += 2.9) if (rng.chance(0.55)) parkedCar(wx(F, u, v), wz(F, u, v), yawOut(F), undefined);
        if (rng.chance(0.6)) parkedCar(wx(F, a / 2 + 4, v + 1), wz(F, a / 2 + 4, v + 1), yawAlong(F) + Math.PI / 2, undefined);
        const px = wx(F, F.L / 2 - 2.5, 2), pz = wz(F, F.L / 2 - 2.5, 2), pg = H(px, pz);
        cyl(px, pg, pz, 0.22, 11, 0x5a5e62, { kind: 3 });
        sign(px, pg + 9.6, pz, yawAlong(F), 4.6, 1.8, signOf(name));
        L.nightlife(m, f, g + 3, 1.6, 'diner');
        G.C.lights.push({ x: wx(F, 0, v - b / 2 - 3), y: g + 6, z: wz(F, 0, v - b / 2 - 3), kind: 'lamp', gy: g });
    }
    function pond(r) {
        ground(r.x0 - 0.5, r.z0 - 0.5, r.x1 + 0.5, r.z1 + 0.5, 'park');
        const g = H(r.cx, r.cz), pw = Math.min(r.w - 12, 26), pd = Math.min(r.d - 12, 20);
        plain(r.cx, g - 0.25, r.cz, pw + 1.5, 0.3, pd + 1.5, 0x8a7a5a);
        G.C.pools.push({ x: r.cx, z: r.cz, y: g + 0.05, w: pw, d: pd });
        { const dx = r.cx + pw / 2 - 3, dg = H(dx, r.cz); plain(dx, (CITYMAP && Math.abs(dg - g) > 0.15 ? dg : g) + 0.25, r.cz, 6, 0.2, 1.6, 0x8a6a4a); }      // (round 23, another city: on a slope, on the ground at its own place, not in the air; Miami's land as it was)
        cyl(r.cx - pw / 5, g - 0.2, r.cz - pd / 6, 2.2, 0.5, 0x5a7a3a, { collide: false, kind: 1 });
        for (let k = rng.int(5, 9); k > 0; k--) { const a = rng.float(0, 6.28); tree(r.cx + Math.cos(a) * (pw / 2 + rng.float(4, 9)), r.cz + Math.sin(a) * (pd / 2 + rng.float(4, 9)), rng.chance(0.3) ? TREE.CYPRESS : TREE.BROAD, rng.float(0.8, 1.3)); }
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.7; prop(PROP.BENCH, r.cx + Math.cos(a) * (pw / 2 + 3), r.cz + Math.sin(a) * (pd / 2 + 3), -a - Math.PI / 2); }
        (G.C.landmarks.ponds || (G.C.landmarks.ponds = [])).push({ x: r.cx, z: r.cz, y: g });
    }

    // ------------------------------------------------------------ in the gardens
    // Small things in the open parts of a lot that has a house on it (nothing is put where
    // something already stands: lots.js's occupancy map).
    function garden(r) {
        const free = (x, z, rad) => !G.isOcc(x, z) && !G.isOcc(x + rad, z) && !G.isOcc(x - rad, z) && !G.isOcc(x, z + rad) && !G.isOcc(x, z - rad);
        const spot = (rad) => { for (let k = 0; k < 8; k++) { const x = rng.float(r.x0 + rad + 1, r.x1 - rad - 1), z = rng.float(r.z0 + rad + 1, r.z1 - rad - 1); if (free(x, z, rad)) return [x, z]; } return null; };
        const n = rng.int(1, 3);
        for (let k = 0; k < n; k++) {
            const roll = rng.next(), s = spot(roll < 0.2 ? 2.4 : 1.4);
            if (!s) continue;
            const [x, z] = s, g = H(x, z);
            if (roll < 0.2) { cyl(x, g + 0.5, z, 1.8, 0.12, 0x2a2e34, { collide: false, kind: 1 }); for (let a = 0; a < 4; a++) cyl(x + Math.cos(a * 1.57) * 1.6, g, z + Math.sin(a * 1.57) * 1.6, 0.04, 0.5, 0x8a9096, { collide: false, kind: 3 }); }
            else if (roll < 0.45) { plain(x, g + 0.72, z, 1.4, 0.05, 0.9, 0xf2f2ee); plain(x, g, z, 0.08, 0.72, 0.08, 0x8a9096); for (const sx of [-1, 1]) plain(x + sx * 1.0, g, z, 0.45, 0.85, 0.45, 0xf2f2ee); if (rng.chance(0.5)) prop(PROP.UMBRELLA, x, z, 0, { color: pick(rng, [0xf2f2f2, 0x2a8fe0, 0x31b36b, 0xe6403a]) }); }
            else if (roll < 0.6) { cyl(x, g, z, 0.35, 0.9, 0x2a2a2a, { collide: false, kind: 1 }); plain(x, g + 0.9, z, 0.9, 0.06, 0.6, 0x3a3a3a); }
            else if (roll < 0.75) { const rot = rng.float(0, 3.14); plain(x, g + 2.2, z, 3.2, 0.12, 0.12, 0xc1121f, { rot }); for (const sx of [-1.5, 1.5]) plain(x + Math.cos(rot) * sx, g, z - Math.sin(rot) * sx, 0.1, 2.3, 1.4, 0xc1121f, { rot }); }
            else if (roll < 0.88) { plain(x, g, z, 1.8, 0.7, 0.9, pick(rng, [0x7a5a3c, 0x5a6a5a, 0xd9d2c2])); }
            else { plain(x, g, z, 1.2, 0.9, 1.2, pick(rng, [0x2f6a3a, 0x3a3a3a, 0x2a4a8a])); }
        }
        // the bins out at the kerb, a basketball hoop by the drive
        const fs = roadFaces(r);
        if (fs.length && rng.chance(0.45)) {
            const F = frame(r, fs[0]), u = rng.float(-F.L / 2 + 3, F.L / 2 - 3);
            prop(PROP.BIN, wx(F, u, 0.4), wz(F, u, 0.4), yawOut(F));
            if (rng.chance(0.5)) prop(PROP.BIN, wx(F, u + 0.8, 0.4), wz(F, u + 0.8, 0.4), yawOut(F));
        }
        if (fs.length && rng.chance(0.2)) {
            const F = frame(r, fs[0]), u = rng.float(-F.L / 2 + 3, F.L / 2 - 3), x = wx(F, u, 1.2), z = wz(F, u, 1.2);
            // (the board is 0.4 m out from the pole: an arm joins them, or the board hangs in the air)
            if (free(x, z, 0.3)) { cyl(x, H(x, z), z, 0.06, 3.0, 0x3a3a3a, { collide: false, kind: 3 }); lplain(F, u, 1.6, 1.2, 0.08, H(x, z) + 2.7, 0.8, 0xf2f2f2); lplain(F, u, 1.38, 0.08, 0.4, H(x, z) + 2.95, 0.08, 0x3a3a3a); }
        }
    }

    return { mall, hospital, police, fire, office, church, fastfood, pond, garden };
}

