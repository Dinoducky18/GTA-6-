// Cedar Fork County beyond its fields: the small town's main street places, what stands by
// the highways, the forest's campsites, the lake's docks, wind turbines on the high
// fields, an airstrip, and the clutter of working farms. All chosen by rule (a lot on the
// main street, a corner on a highway, the highest fields, the lots by the lake shore).
//
//   diner, motel, store   on Cedar Fork's main street (the highway through the town)
//   truckstop             a big forecourt, a diner and rows of lorries at a highway corner
//   drivein               a drive-in cinema: the screen, the projection hut, rows of cars
//   airstrip              a grass strip over a row of field lots, a hangar, a windsock
//   campsite              tents, picnic tables, fire rings, a trailhead in the forest
//   turbine               a wind turbine (the rotor is a prop: lots.js PROP.TURBINE)
//   lakeDock              jetties with rowing boats on the lake shore, a bait shop
//   yard                  machinery and bales round a farmstead or a field's corner

import { FAC } from '../styles.js';
import { ROAD, KEEP_CLEAR } from '../plan.js';
import { localTools, pick } from './local.js';

export function ruralGenerators(G) {
    const { rng, H, minH, box, plain, cyl, tree, prop, ground, sign, pad, cornice, roofStuff, shopSigns, roadFaces, parkedCar, signOf, TREE, PROP } = G;
    const L = localTools(G);
    const { frame, wx, wz, yawOut, yawAlong, gAt, lbox, lplain, lpad, lgable, ltree, bigFace } = L;

    function mainStreet(r, name, style, floors, cars) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        lpad(F, 0, 6, F.L - 3, 10, 'parking');
        const a = Math.min(F.L - 6, 26), b = Math.min(F.Dp - 16, 14), v = 13 + b / 2, g = gAt(F, 0, v, a, b), hgt = 4.4 + (floors - 1) * 3.2;
        const m = lbox(F, 0, v, a, b, g, hgt, style, 1, { tint: rng.float(0.9, 1.08) });
        cornice(m.x, m.z, m.w, m.d, g + hgt, 0xe2ddd0);
        sign(wx(F, 0, v - b / 2 - 0.15), g + Math.min(hgt - 0.9, 3.9), wz(F, 0, v - b / 2 - 0.15), yawOut(F), Math.min(9, a * 0.6), 1.2, signOf(name));
        cars.forEach((c, k) => { if (rng.chance(0.75)) parkedCar(wx(F, -F.L / 2 + 4 + k * 3.1, 6), wz(F, -F.L / 2 + 4 + k * 3.1, 6), yawOut(F), c); });
        return { F, m, g, a, b, v, hgt };
    }
    function diner(r) {
        const o = mainStreet(r, 'COUNTRY DINER', FAC.PETROL, 1, ['pickup', 'pickup', 'saloon', 'suv', 'pickup']);
        lplain(o.F, 0, o.v - o.b / 2 - 1.2, o.a, 2.4, o.g + 3.2, 0.15, 0xc1121f);
        const px = wx(o.F, o.F.L / 2 - 2, 2), pz = wz(o.F, o.F.L / 2 - 2, 2), pg = H(px, pz);
        cyl(px, pg, pz, 0.2, 8, 0x5a5e62, { kind: 3 });
        sign(px, pg + 6.8, pz, yawAlong(o.F), 4.2, 1.4, signOf('COUNTRY DINER'));
        L.nightlife(o.m, o.F.f, o.g + 2.6, 1.6, 'diner');
        (G.C.landmarks.diners || (G.C.landmarks.diners = [])).push({ x: o.m.x, z: o.m.z, y: o.g });
    }
    function motel(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        // an L of rooms round the car park, the office by the road, the sign on a pole
        const a = F.L - 4, b = 9, v = F.Dp - b / 2 - 2, g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, 6.4, pick(rng, [FAC.STUCCO, FAC.RANCH]), 0, { tint: 1.04 });
        lplain(F, 0, v - b / 2 - 1.2, a, 2.4, g + 3.0, 0.15, 0xe8e2d4);
        lplain(F, 0, v - b / 2 - 1.2, a, 2.4, g + 6.2, 0.2, 0x8a3b2a);
        for (let u = -a / 2 + 2; u < a / 2; u += 3.4) lplain(F, u, v - b / 2 - 0.05, 1.0, 0.1, g + 0.05, 2.1, pick(rng, [0x2f4a66, 0x6a2f25, 0x3a5a40]));
        const ob = lbox(F, -F.L / 2 + 7, 7, 10, 7, gAt(F, -F.L / 2 + 7, 7, 10, 7), 3.6, FAC.PETROL, 1);
        lpad(F, 0, (v - b / 2) / 2 + 1, F.L - 4, v - b / 2 - 3, 'parking');
        for (let u = -a / 2 + 3; u < a / 2 - 2; u += 3.4) if (rng.chance(0.45)) parkedCar(wx(F, u, v - b / 2 - 4.5), wz(F, u, v - b / 2 - 4.5), yawOut(F) + Math.PI, pick(rng, ['pickup', 'saloon', 'suv', 'van', 'hatch']));
        const px = wx(F, F.L / 2 - 2.5, 2), pz = wz(F, F.L / 2 - 2.5, 2), pg = H(px, pz);
        cyl(px, pg, pz, 0.22, 10, 0x5a5e62, { kind: 3 });
        sign(px, pg + 8.4, pz, yawAlong(F), 5, 2.0, signOf('MOTEL'));
        L.nightlife(m, f, g + 3.4, 2.6, 'motel');
        void ob;
        (G.C.landmarks.motels || (G.C.landmarks.motels = [])).push({ x: m.x, z: m.z, y: g });
    }
    function store(r) {
        const o = mainStreet(r, 'GENERAL STORE', FAC.WOOD, 2, ['pickup', 'pickup', 'suv']);
        lplain(o.F, 0, o.v - o.b / 2 - 1.4, o.a, 2.8, o.g + 3.1, 0.15, 0x5a3d28);
        for (let u = -o.a / 2 + 1; u <= o.a / 2 - 1; u += 4) cyl(wx(o.F, u, o.v - o.b / 2 - 2.6), o.g, wz(o.F, u, o.v - o.b / 2 - 2.6), 0.1, 3.1, 0x5a3d28, { collide: false, kind: 3 });
        lgable(o.F, 0, o.v, o.a + 0.6, o.b + 0.6, o.g + o.hgt, 2.2, 0x5d5f63, true);
    }
    function truckstop(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const f = bigFace(r) >= 0 ? bigFace(r) : 2, F = frame(r, f);
        lpad(F, 0, F.Dp / 2, F.L - 2, F.Dp - 2, 'asphalt');
        // the diesel island under its canopy, the shop and diner, rows of lorries behind
        const g = gAt(F, -F.L / 4, 10, 16, 9);
        lplain(F, -F.L / 4, 10, 18, 10, g + 5.4, 0.8, 0xf2f0ea);
        for (const s of [-1, 1]) for (const t of [-1, 1]) cyl(wx(F, -F.L / 4 + s * 7, 10 + t * 3.5), g, wz(F, -F.L / 4 + s * 7, 10 + t * 3.5), 0.22, 5.4, 0xd8d8d8, { kind: 3 });
        G.C.lights.push({ x: wx(F, -F.L / 4, 10), y: g + 5.3, z: wz(F, -F.L / 4, 10), kind: 'lamp', gy: g });
        const sb = lbox(F, F.L / 4, 9, Math.min(16, F.L / 2 - 4), 10, gAt(F, F.L / 4, 9, 16, 10), 4.6, FAC.PETROL, 1);
        sign(wx(F, F.L / 4, 3.85), sb.y0 + sb.bury + 3.7, wz(F, F.L / 4, 3.85), yawOut(F), 7, 1.0, signOf('TRUCK STOP'));
        L.nightlife(sb, f, sb.y0 + sb.bury + 2.8, 1.6, 'diner');
        for (let u = -F.L / 2 + 5; u < F.L / 2 - 4; u += 4.6) if (rng.chance(0.65)) parkedCar(wx(F, u, F.Dp - 8), wz(F, u, F.Dp - 8), yawOut(F), pick(rng, ['semi', 'semi', 'pete379', 'tanker', 'flatbed']));
        const px = wx(F, -F.L / 2 + 2.5, 1.8), pz = wz(F, -F.L / 2 + 2.5, 1.8), pg = H(px, pz);
        cyl(px, pg, pz, 0.3, 14, 0x5a5e62, { kind: 3 });
        sign(px, pg + 12.4, pz, yawAlong(F), 6, 2.2, signOf('TRUCK STOP'));
        (G.C.landmarks.truckstops || (G.C.landmarks.truckstops = [])).push({ x: sb.x, z: sb.z, y: g });
    }
    // the drive-in cinema (q: a lot or a block)
    function drivein(q) {
        ground(q.x0, q.z0, q.x1, q.z1, 'dirt');
        const f = bigFace(q) >= 0 ? bigFace(q) : 2, F = frame(q, f);
        const sv = F.Dp - 5, g = gAt(F, 0, sv, 26, 2);
        lplain(F, 0, sv, 26, 1.2, g + 4, 12, 0xf2f2ee, { collide: true });
        for (const s of [-1, 1]) lplain(F, s * 10, sv + 1, 0.8, 0.8, g, 16, 0x5a5e62);
        lplain(F, 0, sv - 1, 27, 0.5, g + 3.6, 0.6, 0x2a2e34);
        const hb = lbox(F, 0, F.Dp * 0.35, 6, 5, gAt(F, 0, F.Dp * 0.35, 6, 5), 3.2, FAC.WOOD, 1);
        void hb;
        for (let row = 0; row < 4; row++) for (let u = -F.L / 2 + 5; u < F.L / 2 - 4; u += 4) {
            const v = sv - 14 - row * 8;
            if (v < 6) continue;
            if (rng.chance(0.5)) parkedCar(wx(F, u, v), wz(F, u, v), yawOut(F) + Math.PI, undefined);
            if (u % 8 < 4) cyl(wx(F, u + 2, v + 2), H(wx(F, u + 2, v + 2), wz(F, u + 2, v + 2)), wz(F, u + 2, v + 2), 0.05, 1.2, 0x4a4e52, { collide: false, kind: 3 });
        }
        const px = wx(F, F.L / 2 - 2.5, 1.8), pz = wz(F, F.L / 2 - 2.5, 1.8), pg = H(px, pz);
        cyl(px, pg, pz, 0.2, 8, 0x5a5e62, { kind: 3 });
        sign(px, pg + 6.8, pz, yawAlong(F), 4.6, 1.6, signOf('DRIVE-IN'));
        G.C.landmarks.drivein2 = { x: wx(F, 0, sv), z: wz(F, 0, sv), y: g };
        // the picture on the screen at night (render/neon.js draws the light of a film)
        (G.C.screens || (G.C.screens = [])).push({ x: wx(F, 0, sv - 0.65), z: wz(F, 0, sv - 0.65), y: g + 4 + 6, w: 25, h: 11, rot: yawOut(F) });
    }
    // a grass airstrip over a row of lots (q: the row's rectangle), the strip along its length
    function airstrip(q) {
        const along = q.x1 - q.x0 > q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
        const len = along ? q.x1 - q.x0 - 10 : q.z1 - q.z0 - 10, g = H(cx, cz);
        ground(q.x0, q.z0, q.x1, q.z1, 'pasture');
        // the mown strip, its white edge markers, a hangar and a windsock at one end
        plain(cx, g - 0.12, cz, along ? len : 24, 0.18, along ? 24 : len, 0x6a9a48);
        for (let t = -len / 2; t <= len / 2; t += 40) for (const s of [-1, 1]) { const x = cx + (along ? t : s * 12.5), z = cz + (along ? s * 12.5 : t); plain(x, H(x, z), z, along ? 3 : 0.8, 0.3, along ? 0.8 : 3, 0xf2f2f2); }
        const hx = cx - (along ? len / 2 - 25 : -30), hz = cz - (along ? -30 : len / 2 - 25), hg = H(hx, hz);
        box(hx, hz, 22, 16, hg, 7, FAC.HANGAR, 0, { tint: 0.95 });
        G.gable(hx, hz, along ? 22.6 : 16.6, along ? 16.6 : 22.6, hg + 7, 2.2, along ? 0 : Math.PI / 2, 0x8e979e);      // (round 18: sizes swapped with the turn)
        sign(hx, hg + 5.6, hz + (along ? -8.2 : 0), Math.PI, 6, 1.0, signOf('AIRSTRIP'));
        const wsx = cx + (along ? len / 2 - 10 : 18), wsz = cz + (along ? 18 : len / 2 - 10);
        prop(PROP.WINDSOCK, wsx, wsz, rng.float(-0.6, 0.6));      // (the sock points along +x of the prop, down the wind)
        parkedCar(hx + (along ? 16 : 0), hz + (along ? 0 : 16), along ? Math.PI / 2 : 0, 'pickup');
        KEEP_CLEAR.push(along ? { x0: cx - len / 2 - 30, x1: cx + len / 2 + 30, z0: cz - 45, z1: cz + 45 } : { x0: cx - 45, x1: cx + 45, z0: cz - len / 2 - 30, z1: cz + len / 2 + 30 });      // (no boulders on the strip)
        G.C.landmarks.airstrip = { x: cx, z: cz, y: g, along, len, x0: along ? cx - len / 2 : cx, x1: along ? cx + len / 2 : cx, z0: along ? cz : cz - len / 2, z1: along ? cz : cz + len / 2 };
    }
    function campsite(r) {
        // pitches round a clearing: tents, cars, picnic tables and fire rings; a toilet block
        const n = rng.int(3, 6);
        for (let k = 0; k < n; k++) {
            const x = rng.float(r.x0 + 5, r.x1 - 5), z = rng.float(r.z0 + 5, r.z1 - 5), g = H(x, z);
            if (G.isOcc(x, z)) continue;
            G.gable(x, z, 2.4, 3.2, g, 1.5, rng.float(0, 3.14), pick(rng, [0x2a8fe0, 0xe6403a, 0x31b36b, 0xf4a261, 0x6a0572]));
            plain(x + 3, g + 0.75, z, 1.8, 0.06, 0.8, 0x8a6a4a); plain(x + 3, g + 0.4, z + 0.7, 1.8, 0.05, 0.3, 0x8a6a4a); plain(x + 3, g + 0.4, z - 0.7, 1.8, 0.05, 0.3, 0x8a6a4a);
            // (the picnic table's two trestles under the top and the benches: they were boards in the air)
            for (const a of [-0.75, 0.75]) plain(x + 3 + a, G.H(x + 3 + a, z), z, 0.08, g + 0.75 - G.H(x + 3 + a, z), 1.7, 0x6a5038);
            cyl(x - 2.6, g, z + 1.5, 0.6, 0.25, 0x5a5650, { collide: false, kind: 1 });
            if (rng.chance(0.5)) parkedCar(x, z + 4, rng.float(0, 6.28), pick(rng, ['pickup', 'suv', 'van']));
            G.mark(x - 2, z - 2, x + 2, z + 2, 2);
        }
        const tx = r.cx, tz = r.z0 + 3, tg = H(tx, tz);
        box(tx, tz, 5, 3.5, tg, 2.8, FAC.WOOD, 0, { tint: 0.95 });
        sign(r.x0 + 3, H(r.x0 + 3, r.cz) + 1.6, r.cz, -Math.PI / 2, 3, 0.8, signOf('CAMPGROUND'));
        (G.C.landmarks.campsites || (G.C.landmarks.campsites = [])).push({ x: r.cx, z: r.cz, y: H(r.cx, r.cz) });
    }
    // a wind turbine: the tower (a tall drum, seen from far off), the nacelle, the rotor prop
    function turbine(x, z, yaw) {
        const g = H(x, z);
        cyl(x, g, z, 1.9, 4, 0xe8e8e6, { kind: 1 });
        cyl(x, g, z, 1.5, 78, 0xf2f2f0, { kind: 5 });
        cyl(x, g + 77, z, 1.8, 3.4, 0xf2f2f0, { collide: false, kind: 1 });
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        plain(x - fx * 2, g + 77.2, z - fz * 2, 3, 3.2, 3, 0xeeeeec, { rot: yaw });
        // (round 31) the hub the rotor turns on, joining it to the nacelle (the rotor hung a metre clear of it)
        plain(x + fx * 2.5, g + 78.0, z + fz * 2.5, 1.6, 0.8, 1.6, 0xe4e4e2, { rot: yaw });
        // (its height from the tower's foot, not the ground under the rotor: on a slope the two differ)
        prop(PROP.TURBINE, x + fx * 2.8, z + fz * 2.8, yaw, { dy: 78.8 + g - H(x + fx * 2.8, z + fz * 2.8) });
        G.C.lights.push({ x, y: g + 81, z, kind: 'beacon' });
        G.mark(x - 3, z - 3, x + 3, z + 3, 2);
    }
    // the lake shore: a jetty or two with rowing boats, a bait shop by the road
    function lakeDock(r, boatFn, dockFn) {
        const wf = L.waterFace(r, 30);
        if (wf < 0) return false;
        const out = wf === 0 ? [0, -1] : wf === 1 ? [1, 0] : wf === 2 ? [0, 1] : [-1, 0];
        let px = r.cx, pz = r.cz; for (let s = 0; s < 25 && H(px, pz) > 0.3 + G.lakeLevel(px, pz); s++) { px += out[0] * 2; pz += out[1] * 2; }
        const len = 22, mx = px + out[0] * len / 2, mz = pz + out[1] * len / 2, lv = G.lakeLevel(px, pz);
        plain(mx, lv + 0.5, mz, out[0] ? len : 2.2, 0.22, out[0] ? 2.2 : len, 0x8a6a4a);
        for (let t = 4; t < len; t += 5) for (const s of [-1, 1]) if (rng.chance(0.6)) {
            const bx = px + out[0] * t + (out[0] ? 0 : s * 2.6), bz = pz + out[1] * t + (out[1] ? 0 : s * 2.6);
            plain(bx, lv + 0.05, bz, out[0] ? 1.3 : 4, 0.5, out[0] ? 4 : 1.3, pick(rng, [0x8a3b2a, 0x2f4a66, 0xe8e4da, 0x3a5a40]));
        }
        const f = bigFace(r);
        if (f >= 0 && rng.chance(0.5)) { const F = frame(r, f), g = gAt(F, 0, 8, 7, 5); const b = lbox(F, 0, 8, 7, 5, g, 3.2, FAC.WOOD, 1); lgable(F, 0, 8, 7.6, 5.6, g + 3.2, 1.6, 0x4a3a2c, true); sign(wx(F, 0, 5.4), g + 2.6, wz(F, 0, 5.4), yawOut(F), 4, 0.8, signOf('BAIT & TACKLE')); void b; }
        (G.C.landmarks.docks || (G.C.landmarks.docks = [])).push({ x: mx, z: mz, y: lv + 0.7, out });
        void boatFn; void dockFn;
        return true;
    }
    // the clutter of a working farm: bales, a combine or a plough, troughs, a fuel tank
    function yard(r) {
        const free = (x, z) => !G.isOcc(x, z) && !G.isOcc(x + 2, z) && !G.isOcc(x - 2, z) && !G.isOcc(x, z + 2) && !G.isOcc(x, z - 2);
        for (let k = rng.int(2, 4); k > 0; k--) {
            const x = rng.float(r.x0 + 4, r.x1 - 4), z = rng.float(r.z0 + 4, r.z1 - 4);
            if (!free(x, z)) continue;
            const g = H(x, z), roll = rng.next(), rot = rng.float(0, 3.14);
            if (roll < 0.3) { for (let s = 0; s < 3; s++) cyl(x + s * 1.7, g, z, 0.75, 1.2, 0xc9b266, { kind: 6 }); cyl(x + 0.85, g + 1.2, z, 0.75, 1.2, 0xc9b266, { kind: 6 }); }
            else if (roll < 0.5) { plain(x, g + 0.4, z, 3.2, 2.6, 7, 0x3a8a3a, { rot, collide: true }); plain(x, g + 3.0, z, 2.2, 1.2, 2.4, 0x3a8a3a, { rot }); plain(x + Math.cos(rot) * 0, g + 0.3, z, 6, 1.0, 1.2, 0xd8b030, { rot: rot + Math.PI / 2 }); }
            else if (roll < 0.65) { plain(x, g, z, 3.6, 0.8, 1.6, 0x8a2a1f, { rot }); for (let s = -1; s <= 1; s++) plain(x + Math.cos(rot) * s * 1.2, g, z - Math.sin(rot) * s * 1.2, 0.2, 0.6, 1.8, 0x5a5650, { rot }); }
            else if (roll < 0.8) { plain(x, g, z, 2.6, 0.6, 0.9, 0x8a9096, { rot }); }
            else { cyl(x, g + 1.2, z, 0.9, 2.2, 0xd8d8d0, { kind: 5 }); plain(x, g, z, 1.6, 1.2, 0.3, 0x5a5650, { rot }); }
        }
    }
    return { diner, motel, store, truckstop, drivein, airstrip, campsite, turbine, lakeDock, yard };
}

