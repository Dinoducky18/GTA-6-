// The coastal city round the old island, Meridian County beyond its core (the districts of
// plan.js with the kinds below). Everything is chosen by rule from the lot: how far it is
// from the sea, which roads it faces, whether a canal runs beside it; never by a place's
// coordinates.
//
//   deco     Coral Beach: Art Deco hotels in pastel along the beach (boardwalk, palms,
//            lifeguard towers, umbrellas, volleyball), a strip of clubs and bars behind
//            them (tagged as nightlife), condominium towers further in
//   marina   Palm Isles: finger islands between canals (plan.carveCanals), villas facing
//            the street with gardens, pools and a private dock on the water; a marina of
//            piers and moored boats on the shore, a yacht club
//   towers   Bayfront: glass skyscrapers on podiums of shops, plazas, a nightlife corner
//   port     Seaport: container stacks, warehouses, a tank farm, lorries; gantry cranes and
//            a moored container ship on the quay
//   airport  Meridian International: the runway, a taxiway and the apron across its
//            levelled field, a terminal with a control tower, hangars, airliners at the
//            gates, a car park, cargo sheds and fuel tanks
//   civic    Founders Park: the stadium (one block of four by four lots), parks with
//            fountains, a museum, a convention centre, mid-rise flats

import { ROAD, AIRPORT, AIRPORTS, ROAD_BY_ID } from '../plan.js';
import { FAC } from '../styles.js';
import { localTools, pick } from './local.js';

const PASTEL = [0xf4c6cf, 0xbfe6d8, 0xf8e2a8, 0xc6dcf2, 0xf2ece0, 0xe8c8f0, 0xffd8b8];
const BOAT_HULL = [0xf4f4f0, 0xe8ecf0, 0x1f3a5a, 0xf0ece0, 0x2a2e34];
const DECO_HOTELS = ['CORAL PALMS', 'THE AZURE', 'SEABREEZE', 'BELLE MAR', 'THE ORCHID', 'SUNRAY HOTEL', 'PELICAN', 'MOONGLOW'];
const CLUBS = ['CLUB NOVA', 'VELVET', 'LUNA LOUNGE', 'NEON RHUMBA', 'SALSA ROOM', 'BLUE TIDE BAR', 'NEON NOODLE', 'LUCKY ANCHOR'];

export function meridianGenerators(G) {
    const { plan, rng, H, minH, box, plain, cyl, tree, prop, ground, sign, pad, roofStuff, cornice, shopSigns, roadFaces, parkedCar, signOf, TREE, PROP } = G;
    const L = localTools(G);
    const { frame, wx, wz, yawOut, yawAlong, gAt, lbox, lplain, lpad, lgable, ltree, edgeOf, bigFace, quietFace, waterFace, dryRect, nightlife } = L;

    // ------------------------------------------------------------ small things
    // a sailing or motor boat moored at (x, z), its length along the angle a
    const boat = (x, z, a, len = 9) => {
        const c = Math.cos(a), s = Math.sin(a);
        const rot = -a;
        plain(x, 0.05, z, len, 1.1, len * 0.32, pick(rng, BOAT_HULL), { rot });
        plain(x - c * len * 0.08, 1.15, z - s * len * 0.08, len * 0.38, 0.9, len * 0.22, 0xf8f8f6, { rot });
        if (rng.chance(0.4)) cyl(x + c * len * 0.05, 1.1, z + s * len * 0.05, 0.07, len * 1.1, 0xe8e8e8, { collide: false, kind: 3 });
    };
    const dock = (x, z, len, wid, alongX) => {
        plain(x, 0.55, z, alongX ? len : wid, 0.25, alongX ? wid : len, 0x8a6a4a);
        for (let t = -len / 2 + 1; t <= len / 2; t += 3) cyl(x + (alongX ? t : wid / 2), -1.5, z + (alongX ? wid / 2 : t), 0.14, 2.3, 0x5a4a3a, { collide: false, kind: 3 });
        (G.C.platforms || (G.C.platforms = []));
    };
    const palms = (x0, z0, x1, z1, n) => { for (let k = 0; k < n; k++) tree(rng.float(x0, x1), rng.float(z0, z1), TREE.PALM, rng.float(0.9, 1.3)); };
    const cafe = (x, z) => { const g = H(x, z); plain(x, g + 0.72, z, 0.8, 0.05, 0.8, 0xf2f2ee); plain(x, g, z, 0.08, 0.72, 0.08, 0x3a3a3a); prop(PROP.UMBRELLA, x, z, rng.float(0, 6.28), { color: pick(rng, [0xf2f2f2, 0xe6403a, 0x2a8fe0, 0x31b36b]) }); };

    // ------------------------------------------------------------ Coral Beach
    function deco(r, ds) {
        const shore = plan.inland(r.cx, r.cz);
        const faces = roadFaces(r);
        if (!faces.length) { ground(r.x0, r.z0, r.x1, r.z1, 'grass'); palms(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, 4); return; }
        // the face towards the sea
        const t = [[r.cx, r.z0 - 30], [r.x1 + 30, r.cz], [r.cx, r.z1 + 30], [r.x0 - 30, r.cz]].map(([x, z]) => plan.inland(x, z));
        let sea = 0; for (let f = 1; f < 4; f++) if (t[f] < t[sea]) sea = f;
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        if (shore < 150) return decoHotel(r, faces.includes(sea) ? sea : faces[0]);
        const big = bigFace(r);
        if (shore < 330 && big >= 0 && rng.chance(0.85)) return strip(r, big, true);
        if (rng.chance(0.4) && r.w > 26 && r.d > 26) return condo(r, faces[0], 1);
        return decoFlats(r, faces[0]);
    }
    // an Art Deco hotel on the ocean front: a central tower with a fin and its name, a
    // rounded corner, a terrace of cafe tables and palms before it
    function decoHotel(r, f) {
        const F = frame(r, f);
        const a = F.L - 2, b = Math.min(F.Dp - 9, rng.float(16, 24)), v = 7 + b / 2;
        const floors = rng.int(3, 7), hgt = 4.4 + floors * 3.3;
        const g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, hgt, FAC.DECO, 1, { tint: rng.float(0.95, 1.08) });
        cornice(m.x, m.z, m.w, m.d, g + hgt, 0xfbfaf6);
        // the fin over the entrance, a step higher, and the name on it
        const fh = hgt + rng.float(4, 8);
        lplain(F, 0, 7 - 0.5, 1.4, 1.2, g, fh, 0xfbfaf6, { collide: true });
        const name = signOf(pick(rng, DECO_HOTELS));
        sign(wx(F, 0, 7 - 1.15), g + hgt - 1.2, wz(F, 0, 7 - 1.15), yawOut(F), Math.min(10, a * 0.6), 1.6, name);
        nightlife(m, f, g + hgt * 0.45, hgt * 0.5, 'hotel');
        // a rounded corner (a drum of the same colour) and the band of eyebrows over the windows
        if (rng.chance(0.6)) cyl(wx(F, -a / 2 + 2.2, 7 + 2.2), g, wz(F, -a / 2 + 2.2, 7 + 2.2), 2.6, hgt + 0.6, pick(rng, PASTEL), { kind: 1 });
        for (let fl = 1; fl <= floors; fl++) lplain(F, 0, 7 - 0.35, a - 1, 0.7, g + 4.4 + fl * 3.3 - 0.9, 0.12, 0xfbfaf6);
        roofStuff(m.x, m.z, m.w, m.d, g + hgt, false);
        // the terrace: tables under umbrellas, palms at the kerb
        for (let u = -a / 2 + 3; u < a / 2 - 2; u += rng.float(4, 6)) if (rng.chance(0.55)) cafe(wx(F, u, 3.6), wz(F, u, 3.6));
        for (let u = -F.L / 2 + 2; u < F.L / 2; u += rng.float(8, 11)) ltree(F, u, 1.2, TREE.PALM, rng.float(1.0, 1.35));
        // a pool behind
        if (F.Dp - v - b / 2 > 10) { const pv = v + b / 2 + 5, pg = H(wx(F, 0, pv), wz(F, 0, pv)); lplain(F, 0, pv, 12, 6, pg - 0.3, 0.42, 0xe9e4da); G.C.pools.push({ x: wx(F, 0, pv), z: wz(F, 0, pv), y: pg + 0.1, w: L.sx(F, 11, 5), d: L.sz(F, 11, 5) }); }
    }
    // a strip of bars, clubs and shops on a busy street (night: the neon goes here)
    function strip(r, f, deco) {
        const F = frame(r, f);
        const dep = Math.min(rng.float(12, 16), F.Dp - 5);
        let u = -F.L / 2 + 0.3;
        while (u < F.L / 2 - 4) {
            let wU = rng.float(7, 12);
            if (F.L / 2 - (u + wU) < 5) wU = F.L / 2 - u - 0.3;
            const floors = rng.int(1, 3), hgt = 4.6 + (floors - 1) * 3.4 + 0.8;
            const g = gAt(F, u + wU / 2, 0.4 + dep / 2, wU, dep);
            const st = deco ? pick(rng, [FAC.DECO, FAC.DECO, FAC.STUCCO, FAC.MODERN]) : pick(rng, [FAC.STUCCO, FAC.BRICK_BROWN, FAC.MODERN]);
            const b = lbox(F, u + wU / 2, 0.4 + dep / 2, wU - 0.1, dep, g, hgt, st, 1, { tint: rng.float(0.88, 1.1) });
            plain(b.x, g + hgt - 0.5, b.z, b.w + 0.4, 0.5, b.d + 0.4, 0xfbfaf6);
            if (rng.chance(0.55)) {
                // a club or a bar: its name in lights, an awning, a doorman's rope
                const nm = signOf(pick(rng, CLUBS));
                sign(wx(F, u + wU / 2, 0.25), g + 3.9, wz(F, u + wU / 2, 0.25), yawOut(F), Math.min(wU * 0.8, 7), 1.1, nm);
                nightlife(b, f, g + 3.2, Math.max(2.5, hgt - 4), 'club');
                lplain(F, u + wU / 2, -0.5, wU * 0.7, 1.4, g + 2.8, 0.12, pick(rng, [0x1a1a1a, 0x6a0572, 0xc1121f, 0x0d3b66]));
            } else shopSigns(b, g, [f]);
            u += wU;
        }
        // tables on the pavement, a palm here and there
        for (let k = rng.int(1, 4); k > 0; k--) cafe(wx(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), -1.6), wz(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), -1.6));
        if (F.Dp - dep > 8) { lpad(F, 0, dep + (F.Dp - dep) / 2, F.L - 3, F.Dp - dep - 2, 'parking'); for (let k = 0; k < 4; k++) if (rng.chance(0.35)) parkedCar(wx(F, -F.L / 3 + k * F.L / 4.5, dep + (F.Dp - dep) / 2), wz(F, -F.L / 3 + k * F.L / 4.5, dep + (F.Dp - dep) / 2), yawOut(F), undefined); }
    }
    // a condominium tower with balconies, a pool deck and palms
    function condo(r, f, k = 1) {
        const F = frame(r, f);
        const a = Math.min(F.L - 6, rng.float(18, 28)), b = Math.min(F.Dp - 10, rng.float(14, 20)), v = 6 + b / 2;
        const hgt = (3.2 * rng.int(8, 20)) * k;
        const g = gAt(F, 0, v, a, b);
        const m = lbox(F, 0, v, a, b, g, hgt, pick(rng, [FAC.HOTEL, FAC.HOTEL, FAC.MODERN, FAC.GLASS_TEAL]), 0, { tint: rng.float(0.92, 1.08) });
        cornice(m.x, m.z, m.w, m.d, g + hgt, 0xf4f2ec);
        roofStuff(m.x, m.z, m.w, m.d, g + hgt, hgt > 60);
        lpad(F, 0, 3, Math.min(F.L - 4, 20), 4, 'walk');
        if (F.Dp - v - b / 2 > 9) { const pv = v + b / 2 + 4.5, pg = H(wx(F, 0, pv), wz(F, 0, pv)); lplain(F, 0, pv, 14, 7, pg - 0.3, 0.42, 0xe9e4da); G.C.pools.push({ x: wx(F, 0, pv), z: wz(F, 0, pv), y: pg + 0.1, w: L.sx(F, 13, 6), d: L.sz(F, 13, 6) }); }
        for (let u = -F.L / 2 + 2; u < F.L / 2; u += rng.float(7, 10)) ltree(F, u, 1.2, TREE.PALM, rng.float(0.95, 1.3));
    }
    // two to four floors of Art Deco flats round a palm court
    function decoFlats(r, f) {
        const F = frame(r, f);
        const n = F.L > 30 ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const u0 = -F.L / 2 + k * F.L / n + 1, u1 = -F.L / 2 + (k + 1) * F.L / n - 1, a = u1 - u0;
            const b = Math.min(F.Dp - 8, rng.float(12, 18)), v = 4 + b / 2, hgt = 3.3 * rng.int(2, 4) + 0.8;
            const g = gAt(F, (u0 + u1) / 2, v, a, b);
            const m = lbox(F, (u0 + u1) / 2, v, a, b, g, hgt, FAC.DECO, 0, { tint: rng.float(0.92, 1.1) });
            cornice(m.x, m.z, m.w, m.d, g + hgt, 0xfbfaf6);
            lplain(F, (u0 + u1) / 2, 4 - 0.4, a * 0.3, 0.6, g, hgt + 2.2, 0xfbfaf6);
        }
        palms(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, rng.int(1, 3));
    }
    // the beach itself (a lot that is mostly sand): umbrellas, palms, a lifeguard tower,
    // a volleyball net, the boardwalk along the top of the sand, a beach bar
    function beach(r) {
        for (let k = 0; k < 6; k++) {
            const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1), h = H(x, z);
            if (h > 0.4 && h < 2.8) prop(PROP.UMBRELLA, x, z, rng.float(0, 6.28), { color: pick(rng, [0xe6403a, 0x2a8fe0, 0xffc837, 0xf2f2f2, 0x31b36b, 0xff7ab8]) });
        }
        if (rng.chance(0.35)) { for (let k = 0; k < 6; k++) { const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1), h = H(x, z); if (h > 0.6 && h < 2.5) { prop(PROP.LIFEGUARD, x, z, seaYaw(x, z)); break; } } }
        if (rng.chance(0.3)) {
            for (let k = 0; k < 6; k++) {
                const x = rng.float(r.x0 + 6, r.x1 - 6), z = rng.float(r.z0 + 6, r.z1 - 6), h = H(x, z);
                if (h > 0.8 && h < 2.6) { for (const s of [-4.5, 4.5]) cyl(x + s, Math.min(h, H(x + s, z)), z, 0.06, h + 2.45 - Math.min(h, H(x + s, z)), 0xdddddd, { collide: false, kind: 3 }); /* (each post from the sand under it: they stood in the air on a sloping beach) */ plain(x, h + 1.5, z, 9, 0.9, 0.04, 0xf2f2f2); (G.C.landmarks.volleyball || (G.C.landmarks.volleyball = [])).push({ x, z, y: h }); break; }
            }
        }
        for (let k = 0; k < 3; k++) { const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1); if (H(x, z) > 1.8) tree(x, z, TREE.PALM, rng.float(0.95, 1.35)); }
        // the boardwalk: planks where the sand meets the land, a few metres wide
        for (let x = r.x0 + 3; x < r.x1; x += 6) {
            let zb = null;
            for (let z = r.z0; z <= r.z1; z += 2) { const h = H(x, z); if (h > 2.2 && h < 3.4) { zb = z; break; } }
            if (zb === null) continue;
            const h = H(x, zb);
            const dz = H(x, zb + 3) - H(x, zb - 3), dx = H(x + 3, zb) - H(x - 3, zb);
            const rot = Math.atan2(-dx, -dz);
            // (round 12: down to the sand, the top where it was (h + 0.48): a plank 0.3 m up stood in the air; set on the ground,
            // plain() reaches it down to the lowest sand under its corners)
            plain(x, h - 0.02, zb, 6.4, 0.5, 3.6, 0xa07850, { rot });
        }
        if (rng.chance(0.12)) {
            for (let k = 0; k < 5; k++) {
                const x = rng.float(r.x0 + 5, r.x1 - 5), z = rng.float(r.z0 + 5, r.z1 - 5), h = H(x, z);
                if (h > 1.4 && h < 3) { box(x, z, 6, 4, h, 3.0, FAC.WOOD, 1, { tint: 1.05 }); plain(x, h + 2.9, z, 7, 0.3, 5.2, 0xd8c08a); sign(x, h + 2.4, z + 2.15, 0, 4, 0.8, signOf('BLUE TIDE BAR')); break; }
            }
        }
    }
    // a sign flat on the face f of box b
    const faceSign = (b, f, y, w, h, idx) => {
        if (f === 0) sign(b.x, y, b.z - b.d / 2 - 0.12, Math.PI, w, h, idx);
        else if (f === 2) sign(b.x, y, b.z + b.d / 2 + 0.12, 0, w, h, idx);
        else if (f === 1) sign(b.x + b.w / 2 + 0.12, y, b.z, Math.PI / 2, w, h, idx);
        else sign(b.x - b.w / 2 - 0.12, y, b.z, -Math.PI / 2, w, h, idx);
    };
    const seaYaw = (x, z) => { const dx = H(x + 6, z) - H(x - 6, z), dz = H(x, z + 6) - H(x, z - 6); return Math.atan2(-dx, -dz); };

    // ------------------------------------------------------------ Palm Isles
    function marina(r, ds) {
        const wf = waterFace(r, 18);
        const faces = roadFaces(r);
        const dry = dryRect(r);
        if (dry.w < 10 || dry.d < 10) { if (H(r.cx, r.cz) < 1) marinaShore(r); return; }
        ground(dry.x0, dry.z0, dry.x1, dry.z1, 'lawn');
        if (faces.length && wf < 0) {
            // a lot on the street with no water: a villa, or the yacht club on a cross street
            const f = quietFace(r) >= 0 ? quietFace(r) : faces[0];
            if (edgeOf(r, f).cls === ROAD.STREET.id && rng.chance(0.15)) return condo(dry, f, 0.6);
            return villa(dry, f, -1);
        }
        if (faces.length) return villa(dry, quietFace(r) >= 0 ? quietFace(r) : faces[0], wf);
        // a lot between a villa and the canal: the garden, a pool, the dock and the boat
        const F = frame(dry, wf >= 0 ? (wf + 2) % 4 : 0);
        // (frame from the side away from the water: v runs towards the canal)
        palms(dry.x0 + 2, dry.z0 + 2, dry.x1 - 2, dry.z1 - 2, rng.int(2, 4));
        if (rng.chance(0.6)) { const pv = F.Dp * 0.45, pg = H(wx(F, 0, pv), wz(F, 0, pv)); lplain(F, 0, pv, 12, 7, pg - 0.3, 0.42, 0xe9e4da); G.C.pools.push({ x: wx(F, 0, pv), z: wz(F, 0, pv), y: pg + 0.1, w: L.sx(F, 11, 6), d: L.sz(F, 11, 6) }); }
        lplain(F, rng.float(-4, 4), F.Dp * 0.25, 2.2, 1.0, H(wx(F, 0, F.Dp * 0.25), wz(F, 0, F.Dp * 0.25)) + 0.05, 0.5, 0xf2f2f2);    // loungers
        // a pool house or a boathouse on the water, a fence between the gardens
        if (rng.chance(0.6)) { const u = rng.float(-F.L / 4, F.L / 4), v = F.Dp - 7, g = gAt(F, u, v, 7, 5); lbox(F, u, v, 7, 5, g, 3.2, pick(rng, [FAC.MODERN, FAC.DECO, FAC.WOOD]), 0, { tint: rng.float(0.95, 1.08) }); lplain(F, u, v, 7.6, 5.6, g + 3.0, 0.3, 0xf4f4f0); }
        lplain(F, 0, F.Dp / 2, 0.12, F.Dp - 3, H(wx(F, 0, F.Dp / 2), wz(F, 0, F.Dp / 2)) - 0.2, 1.6, 0xf2f0ea, { collide: true });
        if (wf >= 0) { waterDock({ ...dry, cx: dry.cx - (wf % 2 ? 0 : dry.w / 4), cz: dry.cz - (wf % 2 ? dry.d / 4 : 0) }, wf); waterDock({ ...dry, cx: dry.cx + (wf % 2 ? 0 : dry.w / 4), cz: dry.cz + (wf % 2 ? dry.d / 4 : 0) }, wf); }
    }
    // a villa facing the street: two floors of white render or Deco, a flat roof terrace,
    // palms, a hedge, the car in the drive; with the water behind, a dock and a boat
    function villa(r, f, wf) {
        const F = frame(r, f);
        // two houses to a wide lot, each on its own plot along the street
        const n = F.L > 36 ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const u0 = -F.L / 2 + k * F.L / n, u1 = u0 + F.L / n, uc = (u0 + u1) / 2, lw = u1 - u0;
            const a = Math.min(lw - 7, rng.float(12, 18)), b = Math.min(F.Dp - 12, rng.float(11, 15)), v = 7 + b / 2;
            if (a < 8 || b < 7) continue;
            const g = gAt(F, uc, v, a, b), hgt = 3.2 * rng.int(1, 2) + 0.6;
            const st = pick(rng, [FAC.MODERN, FAC.MODERN, FAC.DECO, FAC.STUCCO]);
            lbox(F, uc, v, a, b, g, hgt, st, 0, { tint: rng.float(0.95, 1.08) });
            if (st === FAC.STUCCO) lgable(F, uc, v, a + 0.9, b + 0.9, g + hgt, 2.2, 0xb8583a, a >= b);
            else { lplain(F, uc, v, a + 0.6, b + 0.6, g + hgt - 0.3, 0.35, 0xf4f4f0); if (rng.chance(0.5)) lbox(F, uc + a * 0.2, v, a * 0.45, b * 0.6, g + hgt, 3.0, st, 0, { bury: 0.3, collide: false }); }
            const ud = Math.min(uc + a / 2 + 2.2, u1 - 2);
            lpad(F, ud, 3.5, 3.2, 7, 'walk');
            if (rng.chance(0.7)) parkedCar(wx(F, ud, 3.6), wz(F, ud, 3.6), yawOut(F), pick(rng, ['suv', 'super', 'muscle', 'saloon', 'super']));
            lplain(F, uc - lw / 4, 0.6, lw / 2 - 3, 0.9, H(wx(F, uc - lw / 4, 0.6), wz(F, uc - lw / 4, 0.6)) - 0.2, 1.3, 0x3d6b35, { collide: true });
            for (let q = rng.int(1, 3); q > 0; q--) ltree(F, rng.float(u0 + 1.5, u1 - 1.5), rng.chance(0.5) ? 2 : F.Dp - 2, TREE.PALM, rng.float(0.9, 1.3));
            if (F.Dp - v - b / 2 > 8) { const pv = v + b / 2 + 4, pg = H(wx(F, uc, pv), wz(F, uc, pv)); lplain(F, uc, pv, Math.min(10, lw - 4), 5, pg - 0.3, 0.42, 0xe9e4da); G.C.pools.push({ x: wx(F, uc, pv), z: wz(F, uc, pv), y: pg + 0.1, w: L.sx(F, Math.min(9, lw - 5), 4), d: L.sz(F, Math.min(9, lw - 5), 4) }); }
            // a fence between the two plots
            if (k === 1) lplain(F, u0, F.Dp / 2 + 3, 0.12, F.Dp - 8, H(wx(F, u0, F.Dp / 2), wz(F, u0, F.Dp / 2)) - 0.2, 1.6, 0xf2f0ea, { collide: true });
        }
        if (wf >= 0) waterDock(r, wf);
    }
    // a private dock on the water side of a lot, with a boat tied up (some of the time)
    function waterDock(r, wf) {
        const along = wf === 0 || wf === 2;        // the dock runs along the shore
        const x = wf === 1 ? r.x1 + 2 : wf === 3 ? r.x0 - 2 : r.cx + rng.float(-r.w / 4, r.w / 4);
        const z = wf === 0 ? r.z0 - 2 : wf === 2 ? r.z1 + 2 : r.cz + rng.float(-r.d / 4, r.d / 4);
        dock(x, z, 12, 3, along);
        if (rng.chance(0.7)) {
            const off = 3.6, bx = x + (wf === 1 ? off : wf === 3 ? -off : 0), bz = z + (wf === 2 ? off : wf === 0 ? -off : 0);
            if (H(bx, bz) < -0.8) boat(bx, bz, along ? 0 : Math.PI / 2, rng.float(7, 12));
        }
    }
    // the marina: piers out from the shore with boats in their berths
    function marinaShore(r) {
        if (rng.chance(0.4)) return;
        const wf = waterFace(r, 30);
        if (wf < 0) return;
        const out = wf === 0 ? [0, -1] : wf === 1 ? [1, 0] : wf === 2 ? [0, 1] : [-1, 0];
        const n = rng.int(1, 3);
        for (let k = 0; k < n; k++) {
            const bx = r.cx + (out[0] ? 0 : (k - (n - 1) / 2) * 14), bz = r.cz + (out[1] ? 0 : (k - (n - 1) / 2) * 14);
            let px = bx, pz = bz; for (let s = 0; s < 20 && H(px, pz) > 0.2; s++) { px += out[0] * 2; pz += out[1] * 2; }
            const len = 36, mx = px + out[0] * len / 2, mz = pz + out[1] * len / 2;
            dock(mx, mz, len, 2.6, out[0] !== 0);
            for (let t = 5; t < len; t += 6.5) for (const side of [-1, 1]) {
                if (!rng.chance(0.75)) continue;
                const qx = px + out[0] * t + (out[0] ? 0 : side * 5.2), qz = pz + out[1] * t + (out[1] ? 0 : side * 5.2);
                if (H(qx, qz) < -1) boat(qx, qz, out[0] ? Math.PI / 2 : 0, rng.float(8, 14));
            }
        }
        (G.C.landmarks.marinas || (G.C.landmarks.marinas = [])).push({ x: r.cx, z: r.cz, y: 0.5, out });
    }

    // ------------------------------------------------------------ Bayfront
    function towers(r, ds) {
        const big = bigFace(r);
        // a corner of bars and clubs on the avenues now and then
        if (big >= 0 && edgeOf(r, big).cls === ROAD.AVENUE.id && rng.chance(0.12)) { ground(r.x0, r.z0, r.x1, r.z1, 'plaza'); return strip(r, big, false); }
        G.downtown(r, { x: ds.seed[0], z: ds.seed[1], rad: 900, k: 1.15, tall: 1.5 });
        // planters and benches on the plazas at the foot of the towers
        for (const f of roadFaces(r)) {
            if (!rng.chance(0.5)) continue;
            const F = frame(r, f);
            for (let u = -F.L / 2 + 4; u < F.L / 2 - 3; u += rng.float(7, 11)) { const g = H(wx(F, u, 0.9), wz(F, u, 0.9)); lplain(F, u, 0.9, 2.2, 1.1, g, 0.6, 0x9a968c); ltree(F, u, 0.9, TREE.PALM, rng.float(0.75, 0.95), false); }
        }
    }

    // ------------------------------------------------------------ Seaport
    function port(r, ds) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const g = minH(r.x0, r.z0, r.x1, r.z1), roll = rng.next();
        if (roll < 0.3 && r.w > 20 && r.d > 20) G.containerYard(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, g);
        else if (roll < 0.75) {
            const w = r.w - rng.float(3, 6), d = r.d - rng.float(3, 6), hgt = rng.float(10, 15);
            const b = box(r.cx, r.cz, w, d, g, hgt, pick(rng, [FAC.METAL_SHED, FAC.METAL_SHED, FAC.CONCRETE]), 0, { tint: rng.float(0.75, 1.05) });
            lgable(frame(r, 0), 0, r.d / 2, w + 0.3, d + 0.3, g + hgt, Math.min(w, d) * 0.1, pick(rng, [0x7c858c, 0x5e6e78, 0x8a8d84]), w > d);
            const f = bigFace(r);
            if (f >= 0) faceSign(b, f, g + hgt - 2.2, Math.min(12, (f % 2 ? b.d : b.w) * 0.5), 2.2, signOf(pick(rng, ['FEDEX', 'UPS', 'DHL', 'AMAZON', 'SEAPORT'])));
            void b;
            for (let k = 0; k < 3; k++) if (rng.chance(0.6)) parkedCar(rng.float(r.x0 + 4, r.x1 - 4), r.z1 - 3, 0, pick(rng, ['semi', 'van', 'pickup']));
        } else if (roll < 0.86) {
            for (let k = rng.int(2, 4); k > 0; k--) { const tr = rng.float(5, 8), tx = rng.float(r.x0 + tr + 1, r.x1 - tr - 1), tz = rng.float(r.z0 + tr + 1, r.z1 - tr - 1); cyl(tx, H(tx, tz), tz, tr, rng.float(8, 14), pick(rng, [0xe6e6e0, 0xd0d4d6]), { kind: 5 }); G.mark(tx - tr, tz - tr, tx + tr, tz + tr, 2); }
        } else {
            // a lorry park
            lpad(frame(r, 0), 0, r.d / 2, r.w - 4, r.d - 4, 'asphalt');
            for (let x = r.x0 + 4; x < r.x1 - 3; x += 4.5) if (rng.chance(0.6)) parkedCar(x, r.cz, 0, pick(rng, ['semi', 'semi', 'flatbed', 'van']));
        }
        // a fence along the roads, lamps on high masts
        for (const f of roadFaces(r)) { if (!rng.chance(0.6)) continue; const F = frame(r, f); lplain(F, 0, 0.4, F.L - 10, 0.08, H(wx(F, 0, 0.4), wz(F, 0, 0.4)), 2.2, 0x8a9096); }
        if (rng.chance(0.3)) { cyl(r.x0 + 2, H(r.x0 + 2, r.z0 + 2), r.z0 + 2, 0.25, 24, 0x9aa0a6, { kind: 3 }); G.C.lights.push({ x: r.x0 + 2, y: H(r.x0 + 2, r.z0 + 2) + 23, z: r.z0 + 2, kind: 'lamp', gy: H(r.x0 + 2, r.z0 + 2) }); }
    }
    // the quay: concrete to the water, gantry cranes over it, a ship alongside
    function quay(r) {
        const wf = waterFace(r, 30);
        if (H(r.cx, r.cz) > 0.8) ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        if (wf < 0) return;
        const out = wf === 0 ? [0, -1] : wf === 1 ? [1, 0] : wf === 2 ? [0, 1] : [-1, 0];
        let px = r.cx, pz = r.cz; for (let s = 0; s < 25 && H(px, pz) > 0.5; s++) { px += out[0] * 2; pz += out[1] * 2; }
        const qx = px - out[0] * 14, qz = pz - out[1] * 14, g = Math.max(1.5, H(qx, qz));
        if (H(qx, qz) < 1.2) return;
        crane(qx, qz, g, out);
        // a container ship moored alongside (every other quay lot)
        if (rng.chance(0.5)) {
            const sx = px + out[0] * 22, sz = pz + out[1] * 22;
            if (H(sx, sz) < -4) {
                const along = out[1] !== 0, L2 = 120, W2 = 22, rot = along ? 0 : Math.PI / 2;
                plain(sx, -2, sz, along ? L2 : W2, 9, along ? W2 : L2, 0x1f3a5a, { collide: true });
                plain(sx, 7, sz, along ? L2 : W2, 0.6, along ? W2 : L2, 0xb03a2e);
                const bx = sx - (along ? L2 * 0.38 : 0), bz = sz - (along ? 0 : L2 * 0.38);
                plain(bx, 7.6, bz, along ? 12 : 18, 14, along ? 18 : 12, 0xf2f2ee, { collide: true });
                const cols = [0xb03a2e, 0x2e6fb0, 0x2f8f4e, 0xd8a12a, 0x5a6b74, 0xe3e3e3];
                for (let a = -3; a <= 4; a++) for (let s = 0; s < rng.int(1, 3); s++) for (let b2 = -2; b2 <= 2; b2++) {
                    G.C.containers.push({ x: sx + (along ? a * 13 : b2 * 3.6), y: 7.6 + s * 2.6, z: sz + (along ? b2 * 3.6 : a * 13), rot: along ? 0 : Math.PI / 2, color: pick(rng, cols) });
                }
                void rot;
            }
        }
        (G.C.landmarks.quays || (G.C.landmarks.quays = [])).push({ x: qx, z: qz, y: g });
    }
    // a gantry crane: four legs on rails, the girder high over the water, the boom out
    function crane(x, z, g, out) {
        const ax = out[0] !== 0;      // the boom points along x
        const col = pick(rng, [0xd8a12a, 0xc1121f, 0x2e6fb0]);
        const lw = 16, ld = 12, Hh = 38;
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
            const lx = x + (ax ? a * ld / 2 : b * lw / 2), lz = z + (ax ? b * lw / 2 : a * ld / 2);
            plain(lx, g, lz, 1.2, Hh, 1.2, col, { collide: true });
        }
        plain(x, g + Hh, z, ax ? ld + 2 : lw + 2, 3, ax ? lw + 2 : ld + 2, col);
        plain(x + out[0] * 26, g + Hh + 1, z + out[1] * 26, ax ? 70 : 3, 2.4, ax ? 3 : 70, col);
        plain(x - out[0] * 4, g + Hh + 3, z - out[1] * 4, ax ? 10 : 5, 4, ax ? 5 : 10, 0xe8e8e8);
        plain(x + out[0] * 26, g + Hh - 0.2, z + out[1] * 26, 1.5, 1.2, 1.5, 0x333333);      // (the trolley runs under the boom: it hung 0.8 m below it)
        G.C.lights.push({ x, y: g + Hh + 6, z, kind: 'beacon' });
        G.C.lights.push({ x: x + out[0] * 60, y: g + Hh + 2.5, z: z + out[1] * 60, kind: 'crane' });       // the boom's tip
        G.C.lights.push({ x: x + out[0] * 26, y: g + Hh - 2, z: z + out[1] * 26, kind: 'lamp', gy: g, small: true });     // the trolley's work light
    }

    // ------------------------------------------------------------ Meridian International
    // (HD map: every airport of AIRPORTS, Meridian International and in HD Sawtooth Field; A is the one a lot is on)
    let A = AIRPORT;
    const fieldOf = (x, z) => { for (const F of AIRPORTS) if (Math.abs(x - F.x) < F.len / 2 + 150 && Math.abs(z - F.z) < F.b - 10) return F; return null; };
    const inField = (x, z) => !!fieldOf(x, z);
    // a lot on the airport's field: the runway, the taxiway and the apron where they cross
    // it, the terminal, the tower, hangars and the airliners at the gates
    function airfield(r) {
        A = fieldOf(r.cx, r.cz) || AIRPORT;
        const x0 = r.x0 - 0.6, x1 = r.x1 + 0.6;
        ground(r.x0 - 0.6, r.z0 - 0.6, r.x1 + 0.6, r.z1 + 0.6, 'grass');
        const rx0 = Math.max(x0, A.x - A.len / 2), rx1 = Math.min(x1, A.x + A.len / 2);
        const band = (zc, hw, layer) => { const z0 = Math.max(r.z0 - 0.6, zc - hw), z1 = Math.min(r.z1 + 0.6, zc + hw); if (z1 - z0 > 0.5 && rx1 - rx0 > 0.5) { pad(rx0, z0, rx1, z1, layer, true); return true; } return false; };
        const g = H(r.cx, r.cz);
        // the runway: asphalt, a dashed centre line, edge lines, the threshold bars at the ends
        if (band(A.z, A.w / 2, 'asphalt')) {
            for (let x = Math.ceil(rx0 / 30) * 30; x < rx1 - 15; x += 30) plain(x + 7.5, Math.max(H(x, A.z), H(x + 7.5, A.z), H(x + 15, A.z)) + 0.01, A.z, 15, 0.03, 0.9, 0xf4f4f0);      // (round 12: on the runway along its length, not 6 cm over it)
            for (const s of [-1, 1]) if (Math.abs(A.z + s * (A.w / 2 - 1.2) - r.cz) < r.d / 2 + 1) plain((rx0 + rx1) / 2, H(r.cx, A.z) + 0.06, A.z + s * (A.w / 2 - 1.2), rx1 - rx0, 0.03, 0.6, 0xf4f4f0);
            for (const end of [A.x - A.len / 2 + 12, A.x + A.len / 2 - 12]) if (end > rx0 && end < rx1) for (let k = -5; k <= 5; k++) if (k) plain(end, H(end, A.z) + 0.06, A.z + k * 3.6, 24, 0.03, 1.6, 0xf4f4f0);
            // edge lights
            for (let x = Math.ceil(rx0 / 60) * 60; x < rx1; x += 60) for (const s of [-1, 1]) { G.C.lights.push({ x, y: H(x, A.z) + 0.6, z: A.z + s * (A.w / 2 + 1.5), kind: 'lamp', gy: H(x, A.z), small: true }); const lz = A.z + s * (A.w / 2 + 1.5); if (lz >= r.z0 - 0.6 && lz < r.z1 + 0.6) prop(PROP.RLIGHT, x, lz, 0); }
            // a windsock beside each end of the runway
            for (const wx of [A.x - A.len / 2 + 150, A.x + A.len / 2 - 150]) if (wx > rx0 && wx <= rx1 && Math.abs(A.z + A.w / 2 + 40 - r.cz) < r.d / 2) prop(PROP.WINDSOCK, wx, A.z + A.w / 2 + 40, 0.4);
        }
        // the taxiway north of it, with links across, and the apron before the terminal
        band(A.z - 95, 11, 'asphalt');
        for (let x = A.x - A.len / 2 + 120; x < A.x + A.len / 2; x += 360) if (x > x0 && x < x1) pad(x - 11, Math.max(r.z0 - 0.6, A.z - 95), x + 11, Math.min(r.z1 + 0.6, A.z), 'asphalt', false);
        const apron = Math.abs(r.cx - A.x) < 420 && r.cz < A.z - 110 && r.cz > A.z - 230;
        if (apron) { pad(r.x0 - 0.6, Math.max(r.z0 - 0.6, A.z - 230), r.x1 + 0.6, Math.min(r.z1 + 0.6, A.z - 106), 'asphalt', true); if (r.cz < A.z - 180 && hash(r) < 0.6) airliner(r.cx, r.cz + 5, Math.PI, g); }
        // the terminal along the north edge of the apron (a lot's slice of it each)
        if (Math.abs(r.cx - A.x) < 330 && r.cz < A.z - 230 && r.cz > A.z - 300) {
            const z1 = r.z1, w = r.w + 1.2, gg = minH(r.x0, r.z0, r.x1, r.z1);
            const b = box(r.cx, z1 - 14, w, 24, gg, 16, FAC.GLASS_TEAL, 1, { tint: 1.02 });
            // sun fins in front of the glass on the land side (world/kit/)
            G.kitFace(b, 0, w / 2, gg + 4.6, 0, { p: G.KP.terminalFins, sx: w, sy: 11.4, on: false, rad: w / 2 + 2 });
            plain(r.cx, gg + 16, z1 - 14, w, 0.8, 26, 0xe8e8e8);
            plain(r.cx, gg + 5, z1 + 4, w, 0.5, 8, 0xd8d8d8);       // the canopy over the kerb... and the jet bridges
            if (hash(r) < 0.55) plain(r.cx, gg + 4, z1 + 12, 3, 3, 16, 0xc8ccd2);
            if (Math.abs(r.cx - A.x) < r.w / 2 + 1) sign(r.cx, gg + 12, z1 - 26.2, Math.PI, 16, 2.4, signOf(A.sign || 'MERIDIAN INTL'));
            void b;
        }
        // the control tower at the east end of the terminal
        if (Math.abs(r.cx - (A.x + 400)) < r.w / 2 + 0.6 && r.cz < A.z - 230 && r.cz > A.z - 300) {
            const gg = H(r.cx, r.cz);
            cyl(r.cx, gg, r.cz, 3.2, 44, 0xe8e8e4, { kind: 5 });
            cyl(r.cx, gg + 44, r.cz, 6, 5, 0x2a4a5a, { kind: 1 });
            cyl(r.cx, gg + 49, r.cz, 6.6, 0.8, 0xe8e8e4, { collide: false, kind: 1 });
            cyl(r.cx, gg + 49.8, r.cz, 0.15, 8, 0xd0d0d0, { collide: false, kind: 3 });
            G.C.lights.push({ x: r.cx, y: gg + 58, z: r.cz, kind: 'beacon' });
            G.C.landmarks.atc = { x: r.cx, z: r.cz, y: gg };
        }
        // hangars beyond the terminal, cargo sheds and fuel tanks south of the runway
        const dxA = Math.abs(r.cx - A.x);
        if (dxA > 430 && dxA < 760 && r.cz < A.z - 120 && r.cz > A.z - 290 && hash(r) < 0.7) {
            const gg = minH(r.x0, r.z0, r.x1, r.z1);
            box(r.cx, r.cz, r.w - 4, r.d - 6, gg, 15, FAC.HANGAR, 0, { tint: 0.95 });
            G.gable(r.cx, r.cz, r.d - 5.4, r.w - 3.4, gg + 15, 3.5, Math.PI / 2, 0x8e979e);      // (round 18: sizes swapped with the turn, or the roof overhung the hangar)
        }
        if (r.cz > A.z + 80 && dxA < 600) {
            const gg = minH(r.x0, r.z0, r.x1, r.z1), roll = hash(r);
            if (roll < 0.35) { box(r.cx, r.cz, r.w - 5, r.d - 8, gg, 11, FAC.METAL_SHED, 0, { tint: 0.85 }); for (let k = 0; k < 2; k++) parkedCar(r.x0 + 6 + k * 8, r.z0 + 3, 0, 'semi'); }
            else if (roll < 0.5) for (let k = 0; k < 3; k++) cyl(r.x0 + 8 + k * 13, gg, r.cz, 5.5, 9, 0xe6e6e0, { kind: 5 });
        }
        // the field's own lights on the roofs and the windsock
        if (Math.abs(r.cx - (A.x - A.len / 2 + 60)) < r.w / 2 + 1 && Math.abs(r.cz - (A.z + 50)) < r.d / 2 + 1) { cyl(r.cx, g, r.cz, 0.08, 6, 0xd8d8d8, { collide: false, kind: 3 }); plain(r.cx + 1.2, g + 5.4, r.cz, 2.4, 0.6, 0.6, 0xff6a1a); }
    }
    const hash = (r) => { const x = Math.sin(r.i * 127.1 + r.j * 311.7 + 4.4) * 43758.5453; return x - Math.floor(x); };
    // an airliner on the apron: fuselage, wings, tailplane, fin, engines (boxes and drums)
    function airliner(x, z, yaw, g) {
        const along = Math.abs(Math.sin(yaw)) > 0.5;      // nose along x
        const P = (dx, dy, dz, w, h, d, c) => plain(x + (along ? dz : dx), g + dy, z + (along ? dx : dz), along ? d : w, h, along ? w : d, c, { collide: dy < 2 });
        const body = 0xf4f4f2, tailC = pick(rng, [0x0d3b66, 0xc1121f, 0x2a9d8f, 0xf4a261]);
        P(0, 2.2, 0, 4.0, 4.0, 38, body);
        P(0, 3.0, 2, 34, 0.5, 6, 0xe0e2e4);
        P(0, 4.6, -16.5, 12, 0.35, 3.5, 0xe0e2e4);
        P(0, 5.5, -16.5, 0.5, 6, 4.5, tailC);
        for (const s of [-1, 1]) cyl(x + (along ? 3 : s * 7), g + 1.1, z + (along ? s * 7 : 3), 1.2, 2.2, 0xc8ccd2, { kind: 1 });
        P(0, 0, 14, 0.3, 2.2, 0.3, 0x333333);
    }
    function airportTown(r, ds) {
        // round the field: an airport hotel, car parks, rental car lots, offices
        const f = bigFace(r);
        if (f < 0) { ground(r.x0, r.z0, r.x1, r.z1, 'grass'); return; }
        const F = frame(r, f), roll = rng.next();
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        if (roll < 0.25) return condo(r, f, 0.7);
        if (roll < 0.6) {
            lpad(F, 0, F.Dp / 2, F.L - 3, F.Dp - 3, 'parking');
            for (let v = 5; v < F.Dp - 4; v += 6) for (let u = -F.L / 2 + 3; u < F.L / 2 - 2; u += 2.9) if (rng.chance(0.55)) parkedCar(wx(F, u, v), wz(F, u, v), yawOut(F) + (v % 12 < 6 ? 0 : Math.PI), undefined);
            return;
        }
        const a = F.L - 6, b = Math.min(F.Dp - 10, 18), g = gAt(F, 0, 6 + b / 2, a, b);
        const m = lbox(F, 0, 6 + b / 2, a, b, g, 3.6 * rng.int(2, 4), pick(rng, [FAC.MODERN, FAC.OFFICE, FAC.GLASS_BLUE]), 1);
        cornice(m.x, m.z, m.w, m.d, g + m.h - m.bury, 0xd8d8d8);
        shopSigns(m, g, [f]);
    }

    // ------------------------------------------------------------ Founders Park
    function civic(r, ds) {
        const roll = rng.next(), faces = roadFaces(r), f = bigFace(r);
        if (roll < 0.35 || !faces.length) return park(r);
        if (roll < 0.47) {
            // a plaza with a sculpture and a fountain
            ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
            const g = H(r.cx, r.cz);
            cyl(r.cx, g, r.cz, 5, 0.6, 0xc9c1b2, { kind: 1 });
            G.C.pools.push({ x: r.cx, z: r.cz, y: g + 0.55, w: 9, d: 9, round: true });
            plain(r.cx, g + 0.6, r.cz, 1.2, rng.float(4, 9), 1.2, pick(rng, [0xb87333, 0xd8d0c0, 0x4a4e52]));
            for (let k = 0; k < 6; k++) prop(PROP.BENCH, r.cx + Math.cos(k) * 10, r.cz + Math.sin(k) * 10, -k + Math.PI / 2);
            for (let k = 0; k < 4; k++) tree(r.cx + (k % 2 ? 1 : -1) * r.w * 0.35, r.cz + (k > 1 ? 1 : -1) * r.d * 0.35, TREE.PALM, 1.1);
            return;
        }
        if (roll < 0.6 && f >= 0) {
            // a museum or the convention centre: a long low hall with a colonnade
            ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
            const F = frame(r, f), a = F.L - 4, b = Math.min(F.Dp - 9, 26), v = 6 + b / 2, g = gAt(F, 0, v, a, b), hgt = rng.float(11, 16);
            const m = lbox(F, 0, v, a, b, g, hgt, pick(rng, [FAC.CONCRETE, FAC.MODERN, FAC.GLASS_TEAL]), 0, { tint: 1.04 });
            cornice(m.x, m.z, m.w, m.d, g + hgt, 0xe8e2d6);
            for (let u = -a / 2 + 1; u <= a / 2 - 1; u += 3.2) cyl(wx(F, u, 4.4), g, wz(F, u, 4.4), 0.45, hgt - 1, 0xf2eee6, { kind: 1 });
            lplain(F, 0, 4.4, a, 2.4, g + hgt - 1, 1.0, 0xf2eee6);
            sign(wx(F, 0, 3.0), g + hgt - 2.4, wz(F, 0, 3.0), yawOut(F), Math.min(12, a * 0.5), 1.4, signOf(rng.chance(0.5) ? 'MUSEUM' : 'CONVENTION CTR'));
            return;
        }
        ground(r.x0, r.z0, r.x1, r.z1, 'grass');
        return condo(r, faces[0], 0.75);
    }
    function park(r) {
        ground(r.x0 - 0.5, r.z0 - 0.5, r.x1 + 0.5, r.z1 + 0.5, 'park');
        for (let k = rng.int(5, 10); k > 0; k--) tree(rng.float(r.x0 + 3, r.x1 - 3), rng.float(r.z0 + 3, r.z1 - 3), rng.chance(0.4) ? TREE.PALM : TREE.BROAD, rng.float(0.85, 1.3));
        for (let k = 0; k < 4; k++) prop(PROP.BENCH, rng.float(r.x0 + 4, r.x1 - 4), rng.float(r.z0 + 4, r.z1 - 4), rng.float(0, 6.28));
        for (let k = 0; k < 3; k++) { const x = rng.float(r.x0 + 4, r.x1 - 4), z = rng.float(r.z0 + 4, r.z1 - 4); prop(PROP.LAMP, x, z, 0, { small: true }); G.C.lights.push({ x, y: H(x, z) + 4, z, kind: 'lamp', gy: H(x, z), small: true }); }
        if (rng.chance(0.3)) { const g = H(r.cx, r.cz); cyl(r.cx, g, r.cz, 4, 0.5, 0xc9c1b2, { kind: 1 }); G.C.pools.push({ x: r.cx, z: r.cz, y: g + 0.45, w: 7, d: 7, round: true }); }
    }
    // The stadium over a block of lots (q: the block's rectangle): oval stands in three
    // tiers, a roof ring, four light towers, the pitch and its lines, the name.
    function stadium(q) {
        const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, g = minH(q.x0, q.z0, q.x1, q.z1);
        const ax = Math.min(80, (q.x1 - q.x0) / 2 - 6), az = Math.min(62, (q.z1 - q.z0) / 2 - 6);
        ground(q.x0, q.z0, q.x1, q.z1, 'plaza');
        const gp = H(cx, cz) + 0.08;
        plain(cx, gp, cz, ax * 1.05, 0.1, az * 0.9, 0x3f8a3a);
        plain(cx, gp + 0.1, cz, 0.3, 0.02, az * 0.88, 0xf4f4f0);
        plain(cx, gp + 0.1, cz, ax * 1.0, 0.02, 0.3, 0xf4f4f0);
        const N = 36;
        let stadiumGrp = null;
        for (let k = 0; k < N; k++) {
            const a = (k + 0.5) / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            // (each tier's pieces as long as its own ring is round, a little more: no gaps)
            const ring = 2 * Math.PI * Math.sqrt((ax * ax + az * az) / 2) / N;
            const seg = ring + 1.2;
            for (let t = 0; t < 3; t++) {
                const rr = 0.72 + t * 0.12;
                const x = cx + ca * ax * rr, z = cz + sa * az * rr;
                plain(x, g, z, ring * rr * 1.25 + 1.5, 3 + t * 6, 7.5, t === 2 ? 0xd8d8dc : pick(rng, [0x2e6fb0, 0x2e6fb0, 0xc1121f, 0xd8d8dc]), { rot: -a + Math.PI / 2, collide: t === 2 });
            }
            if (k % 2 === 0) {
                plain(cx + ca * ax * 1.0, g + 17, cz + sa * az * 1.0, seg * 2.3, 0.6, 9, 0xf0f0f0, { rot: -a + Math.PI / 2 });
                // a lattice girder under each piece of the roof ring (world/kit/), all one group
                const grp = stadiumGrp || (stadiumGrp = { x: cx, z: cz, rad: Math.max(ax, az) + 10 });
                for (const off of [-3, 3]) G.kit({ p: G.KP.stadiumTruss, x: cx + ca * (ax + off * 0.5), y: g + 17 - 2.25, z: cz + sa * (az + off * 0.5), yaw: -a + Math.PI / 2, sx: seg * 2.3 / 11, on: false, group: grp });
            }
        }
        for (const [sx2, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const x = cx + sx2 * ax * 0.95, z = cz + sz2 * az * 0.95;
            cyl(x, g, z, 0.7, 36, 0x8a9096, { kind: 3 });
            plain(x, g + 36, z, 6, 3, 1, 0xf8f8f0);
            G.C.lights.push({ x, y: g + 37, z, kind: 'beacon' });
            G.C.lights.push({ x: x - sx2 * 6, y: g + 35, z: z - sz2 * 6, kind: 'flood', gy: g, r: 40 });      // floodlights on the pitch (render/nightlights.js)
        }
        sign(cx, g + 15, cz + az * 1.06 + 4.2, 0, 22, 3, signOf('STADIUM'));
        for (let x = q.x0 + 6; x < q.x1 - 4; x += 3) for (const z of [q.z0 + 4, q.z1 - 4]) if (rng.chance(0.35)) parkedCar(x, z, Math.PI / 2, undefined);
        G.C.landmarks.stadium = { x: cx, z: cz, y: g, ax, az };
        G.C.cols.push({ t: 'circle', x: cx, z: cz, r: 1, y0: g, y1: g + 0.1 });
    }

    return { deco, beach, marina, marinaShore, towers, port, quay, airfield, airportTown, civic, park, stadium, condo, strip, boat, dock, crane, airliner, inField };
}

void ROAD_BY_ID;
