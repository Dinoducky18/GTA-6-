// The Florida Keys' lots (world/keys/keysplan.js shapes the islands; this builds what
// stands on them, with lots.js's primitives, so it streams with the chunks and draws in
// the same instanced fields as everything else). All by rule: the road a lot faces (US-1
// or a side street), which side of the chain it is on (bay or ocean), whether it is at
// the water's edge.
//
//   key       Key Largo, Islamorada, Marathon, Big Pine Key. Along US-1: motels, bait and
//             tackle shops, dive shops and fishing charters, seafood shacks, petrol
//             stations, tiki bars. Off it: houses on stilts (raised against the storms),
//             palms; Big Pine Key's pine woods. At the water: mangroves on the bay side,
//             beaches on the ocean side, marinas, private docks with boats, tiki bars on
//             stilts over the water, stilt houses out in the flats, boats at anchor
//   keytown   Key West. The old town (west of New Town): wooden "conch" houses with
//             porches, white picket fences and tin roofs; Duval Street (bars with their
//             names in neon, shops, balconies over the pavement); Whitehead Street; the
//             lighthouse; the harbour with the sunset pier; the marker at the southernmost
//             point; Key West International (a runway for small planes) in New Town
//
// The places (places(), on the lot nearest where each belongs): the state park on Key
// Largo's ocean side, the sport fishing piers in Islamorada, the seaplane base in
// Marathon, the deer refuge's ranger post on Big Pine Key, and Key West's lighthouse,
// sunset pier, southernmost point and airport. Their positions are written to
// C.landmarks.keys (for game/keys.js: the activities and the viewpoints).

import { KEYS_D0, DISTRICTS } from '../plan.js';
import { FAC } from '../styles.js';
import { hash2 } from '../../core/rng.js';
import { localTools, pick } from './local.js';
import { KEYS, KD, keysLateral, centreX, centreZ } from '../keys/keysplan.js';
import { kitTint } from '../kit/names.js';

// the words over the Keys' doors (lots.js adds them to the sign atlas; all invented but the
// street and place names, which are the real ones)
export const KEYS_SIGNS = [
    'DUVAL ST', 'SALTY PELICAN', 'CONCH REPUBLIC', 'MILE 0', 'SOUTHERNMOST POINT', 'KEY WEST INTL', 'SEAPLANE BASE',
    'DIVE SHOP', 'TIKI BAR', 'SUNSET PIER', 'STATE PARK', 'FISHING CHARTERS', 'KEY LIME PIE', 'CONCH FRITTERS',
    'JET SKI RENTALS', 'LIGHTHOUSE',
];
const PASTEL = [0xf4c6cf, 0xbfe6d8, 0xf8e2a8, 0xc6dcf2, 0xf2f2ee, 0xe8c8f0, 0xffd8b8, 0xc8f0e0];
const TIN = 0xb9bec3, WHITE = 0xf4f4ef, WOOD = 0x8a6a4a, THATCH = 0xc9a35a;
const HULL = [0xf4f4f0, 0xe8ecf0, 0x1f3a5a, 0xf0ece0, 0x2a7ab0, 0xd8261f];
const BARS = ['SALTY PELICAN', 'CONCH REPUBLIC', 'TIKI BAR', 'BLUE TIDE BAR', 'LUCKY ANCHOR', 'MOONGLOW', 'LUNA LOUNGE', 'NEON RHUMBA'];
const SHOPS_KW = ['KEY LIME PIE', 'CONCH FRITTERS', 'DRIFTWOOD SURF', 'DIVE SHOP', 'PIER 9 FISH', 'GULLWING CAFE', 'SUNSET PHARMACY'];
const ROADSIDE_K = ['BAIT & TACKLE', 'DIVE SHOP', 'FISHING CHARTERS', 'CONCH FRITTERS', 'KEY LIME PIE', 'JET SKI RENTALS', 'PIER 9 FISH'];

export function keysGenerators(G, { M, R, S, blocks }) {
    const { plan, rng, H, box, plain, cyl, tree, prop, ground, sign, pad, cornice, shopSigns, roadFaces, parkedCar, signOf, TREE, PROP, special, seed } = G;
    const L = localTools(G);
    const { frame, wx, wz, yawOut, yawAlong, gAt, lbox, lplain, lpad, lgable, ltree, edgeOf, bigFace, quietFace, waterFace, dryRect, nightlife } = L;
    const KL = () => (G.C.landmarks.keys || (G.C.landmarks.keys = {}));
    const once = new Set();      // (the platforms are the static content's: added once, however often a chunk is built)

    const onUS1 = (r) => [r.N, r.E, r.S, r.W].some((e) => e && e.us1);
    const us1Face = (r) => { const fs = roadFaces(r); for (const f of fs) if (edgeOf(r, f).us1) return f; return -1; };
    const ocean = (x, z) => keysLateral(x, z).side > 0;
    const isKW = (r) => r.kind === 'keytown';
    const oldTown = (r) => r.cx < -5750;
    const DUVAL_I = 14, WHITEHEAD_I = 12;
    const onLine = (e, i) => e && !e.ew && plan.nodes[e.a].gi === i;
    const duvalFace = (r) => { for (const f of roadFaces(r)) if (onLine(edgeOf(r, f), DUVAL_I)) return f; return -1; };

    // ------------------------------------------------------------ small things
    // a boat moored at (x, z), its length along angle a (as meridian.js's)
    const boat = (x, z, a, len = 9, y = 0.05) => {
        const c = Math.cos(a), s = Math.sin(a), rot = -a;
        plain(x, y, z, len, 1.1, len * 0.32, pick(rng, HULL), { rot });
        plain(x - c * len * 0.08, y + 1.1, z - s * len * 0.08, len * 0.36, 0.9, len * 0.22, WHITE, { rot });
        if (len > 10 && rng.chance(0.5)) plain(x - c * len * 0.1, y + 2.0, z - s * len * 0.1, len * 0.2, 1.2, len * 0.2, 0x2a2e34, { rot });     // a fly bridge
        else if (rng.chance(0.35)) cyl(x + c * len * 0.05, y + 1.05, z + s * len * 0.05, 0.07, len * 1.05, 0xe8e8e8, { collide: false, kind: 3 });
    };
    // a wooden dock from (x, z) out along (ox, oz), len long; piles every 3 m
    const dock = (x, z, ox, oz, len, wid = 2.6, y = 0.7) => {
        const mx = x + ox * len / 2, mz = z + oz * len / 2, alongX = ox !== 0;
        plain(mx, y, mz, alongX ? len : wid, 0.22, alongX ? wid : len, WOOD);
        const deckBox = G.lastPlain(), c0 = G.C.cyl.length;
        for (let t = 1; t <= len; t += 3) for (const s of [-1, 1]) cyl(x + ox * t + (alongX ? 0 : s * wid / 2), -1.8, z + oz * t + (alongX ? s * wid / 2 : 0), 0.13, y + 1.8, 0x5a4a3a, { collide: false, kind: 3 });
        // near the player (world/kit/, kit2): planked 3 m sections on stringers with their pilings and cleats, a head with
        // bumper piles, a ladder and a life ring, in place of the slab and the piles (one unit for the dock)
        const grp = { x: mx, z: mz, rad: len / 2 + 4 }, yaw = Math.atan2(-oz, ox), piles = G.C.cyl.slice(c0);
        for (let t = 0; t < len - 0.01; t += 3) G.kit({ p: G.KP.dockDeck, x: x + ox * t, y, z: z + oz * t, yaw, sx: Math.min(3, len - t) / 3, sz: wid / 2.6, group: grp, on: false, hide: t === 0 ? [deckBox] : null, hideC: t === 0 ? piles : null });
        G.kit({ p: G.KP.dockEnd, x: x + ox * len, y, z: z + oz * len, yaw, sz: wid / 2.6, group: grp, on: false });
        // a boat lift beside some docks near their ends, where the water is deep enough (by the dock's own position: no random number)
        const lt = len - 6, lx = x + ox * lt + oz * (wid / 2 + 2.8), lz = z + oz * lt - ox * (wid / 2 + 2.8);
        if (len >= 10 && H(lx, lz) < -0.3 && hash2(Math.round(x), Math.round(z), seed + 405) < 0.5) G.kit({ p: G.KP.boatLift, x: lx, y: 0, z: lz, yaw, group: grp, on: false });
    };
    // (kit2) a corrugated tin roof with its trim in place of the last gable drawn (the roof's colour: tin or rust)
    const tinRoof = (color = TIN) => { const gb = G.C.gables[G.C.gables.length - 1]; G.kit({ p: G.KP.tinRoof, x: gb.x, y: gb.y, z: gb.z, yaw: gb.rot || 0, sx: gb.w, sy: gb.h, sz: gb.d, tint: kitTint(color, 0.71), hideG: [gb], on: false, rad: Math.max(gb.w, gb.d) / 2 + 2 }); };
    // the way out to the water from a lot's middle: the unit step, and where the shore is
    const towardsWater = (r, wf) => (wf === 0 ? [0, -1] : wf === 1 ? [1, 0] : wf === 2 ? [0, 1] : [-1, 0]);
    const shoreFrom = (x, z, o, max = 60) => { for (let s = 0; s < max; s += 2) { if (H(x + o[0] * s, z + o[1] * s) < 0.4) return [x + o[0] * s, z + o[1] * s]; } return null; };

    // a raised house (on stilts, against the storm surge): the posts, the box, a tin roof
    function stiltHouse(F, u, v, a, b, opt = {}) {
        const g = opt.g ?? gAt(F, u, v, a, b), lift = opt.lift ?? 2.6, hgt = opt.h ?? 3.2;
        const st = pick(rng, [FAC.HOUSE, FAC.RANCH, FAC.WOOD]);
        lbox(F, u, v, a, b, g + lift, hgt, st, 0, { bury: 0.25, tint: rng.float(0.92, 1.1) });
        const c0 = G.C.cyl.length, sink = opt.water ? 2 : 0.1;
        for (const su of [-1, 1]) for (const sv of [-1, 1]) cyl(wx(F, u + su * (a / 2 - 0.4), v + sv * (b / 2 - 0.4)), g - (opt.water ? 2 : 0.1), wz(F, u + su * (a / 2 - 0.4), v + sv * (b / 2 - 0.4)), 0.16, lift + (opt.water ? 2 : 0.1), 0x9a8a76, { kind: 3 });
        const posts = G.C.cyl.slice(c0);
        lgable(F, u, v, a + 0.8, b + 0.8, g + lift + hgt, 1.7, TIN, a >= b);
        tinRoof();
        // a deck round the front and the stair up to it
        // (the deck stands out 2.6 m in front of the house: two posts under its outer edge, and the stair is
        // steps down to the ground, not one board half way up in the air)
        lplain(F, u, v - b / 2 - 1.3, a, 2.6, g + lift - 0.2, 0.2, WOOD);
        const deckBox = G.lastPlain();
        for (const su of [-1, 1]) cyl(wx(F, u + su * (a / 2 - 0.3), v - b / 2 - 2.35), g - (opt.water ? 2 : 0.1), wz(F, u + su * (a / 2 - 0.3), v - b / 2 - 2.35), 0.12, lift - 0.2 + (opt.water ? 2 : 0.1), 0x9a8a76, { kind: 3 });
        const stepPlains = [];
        if (!opt.water) {
            const su = u + a / 2 - 1, gs = gAt(F, su, v - b / 2 - 3.2, 1.0, 2.4) - 0.1;
            for (let k = 0; k < 5; k++) { const top = g + lift * (k + 1) / 6; lplain(F, su, v - b / 2 - 4.16 + k * 0.48, 1.0, 0.48, gs, Math.max(0.2, top - gs), WOOD); stepPlains.push(G.lastPlain()); }
        }
        // near the player (kit2): braced pilings and girders, a planked deck with a rail, a stair with handrails
        const grp = { x: wx(F, u, v), z: wz(F, u, v), rad: Math.max(a, b) / 2 + 6 }, out = yawOut(F);
        G.kit({ p: G.KP.stiltFrame, x: wx(F, u, v), y: g - sink, z: wz(F, u, v), yaw: Math.atan2(-F.uz, F.ux), sx: a / 10, sy: (lift + sink) / 2.6, sz: b / 9, hideC: posts, group: grp, on: false });
        G.kit({ p: G.KP.stiltDeck, x: wx(F, u, v - b / 2), y: g + lift - 0.2, z: wz(F, u, v - b / 2), yaw: out, sx: a, hide: [deckBox], group: grp, on: false });
        if (!opt.water) G.kit({ p: G.KP.stiltStair, x: wx(F, u + a / 2 - 1, v - b / 2 - 2.6), y: g, z: wz(F, u + a / 2 - 1, v - b / 2 - 2.6), yaw: out, sy: lift / 2.6, hide: stepPlains, group: grp, on: false });
        return g + lift;
    }
    // a conch house: one or two floors of painted weatherboard, a porch across the front
    // (a gallery on the floor above in a two-floor house), a tin roof, a picket fence
    function conch(F, u, v, a, b) {
        const g = gAt(F, u, v, a, b) + 0.5, floors = rng.chance(0.45) ? 2 : 1, hgt = floors * 3.1;
        const st = pick(rng, [FAC.HOUSE, FAC.HOUSE, FAC.RANCH, FAC.WOOD]);
        lbox(F, u, v, a, b, g, hgt, st, 0, { bury: 0.8, tint: rng.float(0.98, 1.12) });
        lgable(F, u, v, a + 0.9, b + 0.9, g + hgt, 1.9, TIN, true);
        tinRoof();
        // the porch: a floor, posts every 2.2 m, its own roof; a gallery above in a two-floor house
        const pv = v - b / 2 - 1.2, col = pick(rng, PASTEL);
        // (the house stands half a metre up: the porch floor is skirted down to the ground, not a slab in the air)
        const gp = Math.min(g - 0.15, gAt(F, u, pv, a, 2.4) - 0.05);
        lplain(F, u, pv, a, 2.4, gp, g + 0.1 - gp, 0xd8d2c4);
        for (let k = 0; k < floors; k++) {
            const y = g + k * 3.1;
            for (let t = -a / 2 + 0.2; t <= a / 2; t += 2.2) lplain(F, u + t, pv - 1.05, 0.16, 0.16, y, 2.9, WHITE);
            lplain(F, u, pv, a + 0.3, 2.6, y + 2.9, 0.14, k === floors - 1 ? TIN : col);
            lplain(F, u, pv - 1.1, a, 0.06, y + (k ? 0.95 : 0.85), 0.08, WHITE);       // the rail
        }
        // shutters as strips of colour beside the windows
        for (let t = -a / 2 + 1.4; t < a / 2 - 1; t += 2.6) lplain(F, u + t, v - b / 2 - 0.04, 0.5, 0.08, g + 0.9, 1.5, col);
        // the picket fence along the street, the gate gap in the middle
        const fy = H(wx(F, u, 0.4), wz(F, u, 0.4));
        for (const s of [-1, 1]) lplain(F, u + s * (a / 4 + 0.9), 0.4, a / 2 - 1.6, 0.08, fy, 0.9, WHITE, { collide: true });
        if (rng.chance(0.7)) ltree(F, u + rng.float(-a / 2, a / 2), rng.float(1.5, 2.5), rng.chance(0.6) ? TREE.PALM : TREE.BROAD, rng.float(0.7, 1.1));
    }
    // a building on Duval Street: two floors, shop or bar below, a balcony over the pavement
    function duvalBuilding(F, u, wU, dep, bar) {
        const g = gAt(F, u, 0.4 + dep / 2, wU, dep), floors = rng.int(2, 3), hgt = 4.4 + (floors - 1) * 3.4;
        const st = pick(rng, [FAC.WOOD, FAC.STUCCO, FAC.DECO, FAC.HOUSE]);
        const b = lbox(F, u, 0.4 + dep / 2, wU - 0.2, dep, g, hgt, st, 1, { tint: rng.float(0.95, 1.12) });
        // the balcony on posts at the kerb, its rail, a tin roof over the top floor's gallery
        lplain(F, u, -1.3, wU - 0.4, 2.8, g + 4.2, 0.2, pick(rng, PASTEL));
        lplain(F, u, -2.6, wU - 0.4, 0.06, g + 5.2, 0.08, WHITE);
        // (the posts go on up past the balcony floor to the rail: it was a rail hanging in the air over the floor's edge)
        for (let t = -wU / 2 + 0.4; t <= wU / 2 - 0.3; t += 3) lplain(F, u + t, -2.6, 0.18, 0.18, g, 5.28, WHITE, { collide: true });
        lplain(F, u, 0.4 + dep / 2, wU + 0.4, dep + 0.4, g + hgt, 0.3, TIN);
        if (bar) {
            const nm = signOf(pick(rng, BARS));
            sign(wx(F, u, 0.25), g + 3.3, wz(F, u, 0.25), yawOut(F), Math.min(wU * 0.8, 7), 1.0, nm);
            nightlife(b, F.f, g + 2.4, Math.max(2.2, hgt - 3.6), 'club');
        } else {
            sign(wx(F, u, 0.25), g + 3.3, wz(F, u, 0.25), yawOut(F), Math.min(wU * 0.8, 6), 0.9, signOf(pick(rng, SHOPS_KW)));
        }
        return b;
    }
    // a tiki bar on stilts over the water at (x, z), out along o
    function tikiBar(x, z, o, name = 'TIKI BAR') {
        const len = 16, deckY = 1.3;
        const cx = x + o[0] * (len / 2 + 3), cz = z + o[1] * (len / 2 + 3);
        dock(x, z, o[0], o[1], 4, 2.4, deckY);
        plain(cx, deckY, cz, 14, 0.3, 14, WOOD);
        for (let a = 0; a < 4; a++) { const px = cx + (a & 1 ? 6.5 : -6.5), pz = cz + (a & 2 ? 6.5 : -6.5); cyl(px, -2, pz, 0.2, deckY + 2, 0x5a4a3a, { kind: 3 }); }
        const b = box(cx, cz, 6, 6, deckY + 0.3, 2.8, FAC.WOOD, 1, { bury: 0.2, tint: 1.05 });
        G.gable(cx, cz, 13, 13, deckY + 3.1, 3.2, 0, THATCH);
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; cyl(cx + Math.cos(a) * 4.6, deckY + 0.3, cz + Math.sin(a) * 4.6, 0.25, 0.8, 0x6a4a2a, { collide: false, kind: 1 }); }
        sign(cx + o[0] * 3.15, deckY + 2.4, cz + o[1] * 3.15, Math.atan2(o[0], o[1]), 4.4, 0.8, signOf(name));
        nightlife(b, o[0] > 0 ? 1 : o[0] < 0 ? 3 : o[1] > 0 ? 2 : 0, deckY + 2.2, 0.8, 'club');
        (KL().tiki || (KL().tiki = [])).push({ x: cx, z: cz, y: deckY + 0.3 });
    }
    // a stilt house out in the flats (x, z in 1-2.5 m of water)
    function flatsHouse(x, z, yaw) {
        const F = { ox: x, oz: z, ux: Math.cos(yaw), uz: Math.sin(yaw), vx: -Math.sin(yaw), vz: Math.cos(yaw), L: 10, Dp: 10, f: 0 };
        // (axis-aligned primitives: the house turns in quarter turns only)
        const q = Math.round(yaw / (Math.PI / 2)) & 3;
        F.ux = [1, 0, -1, 0][q]; F.uz = [0, 1, 0, -1][q]; F.vx = -F.uz; F.vz = F.ux;
        const a = rng.float(8, 11), b = rng.float(7, 9);
        stiltHouse(F, 0, 0, a, b, { g: 0.2, lift: 2.4, water: true });
        // the platform round it and a boat tied alongside
        plain(x, 2.25, z, a + 4, 0.2, b + 4, WOOD);
        for (const s of [-1, 1]) for (const t of [-1, 1]) cyl(x + s * (a / 2 + 1.8), -2.2, z + t * (b / 2 + 1.8), 0.15, 4.4, 0x5a4a3a, { kind: 3 });
        if (rng.chance(0.7)) boat(x + a / 2 + 5, z, Math.PI / 2, rng.float(7, 10));
        (KL().stilts || (KL().stilts = [])).push({ x, z });
    }

    // ------------------------------------------------------------ a lot on a key
    function key(r, ds) {
        const fs = roadFaces(r);
        const bigPine = r.d0 === KEYS_D0 + KD.BIG_PINE;
        if (!fs.length) {
            // inland lots with no road: mangrove scrub and palms, Big Pine's pine woods
            ground(r.x0, r.z0, r.x1, r.z1, bigPine ? 'forest' : 'grass');
            const n = bigPine ? 9 : 3;
            for (let k = 0; k < n; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), bigPine ? TREE.PINE : rng.chance(0.5) ? TREE.PALM : TREE.BROAD, rng.float(0.6, 1.0));
            return;
        }
        const uf = us1Face(r);
        if (uf >= 0) return roadside(r, uf);
        if (bigPine && hash2(r.i, r.j, seed + 401) < 0.55) {
            ground(r.x0, r.z0, r.x1, r.z1, 'forest');
            for (let k = 0; k < 8; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), TREE.PINE, rng.float(0.65, 1.0));
            return;
        }
        // houses on stilts along the side streets, two to a lot
        ground(r.x0, r.z0, r.x1, r.z1, 'grass');
        const f = quietFace(r) >= 0 ? quietFace(r) : fs[0], F = frame(r, f);
        const n = F.L > 30 ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const u0 = -F.L / 2 + k * F.L / n, uc = u0 + F.L / n / 2, a = Math.min(F.L / n - 6, rng.float(9, 13)), b = Math.min(F.Dp - 12, rng.float(8, 11));
            if (a < 6 || b < 6) continue;
            stiltHouse(F, uc, 8 + b / 2, a, b);
            if (rng.chance(0.6)) parkedCar(wx(F, uc + a / 2 + 1.5, 4), wz(F, uc + a / 2 + 1.5, 4), yawOut(F), pick(rng, ['pickup', 'suv', 'saloon', 'van']));
            if (rng.chance(0.5)) { lplain(F, uc - a / 2 - 1.5, 6, 3, 2.2, H(wx(F, uc - a / 2 - 1.5, 6), wz(F, uc - a / 2 - 1.5, 6)), 0.6, pick(rng, HULL)); }   // a boat on a trailer
            ltree(F, rng.float(u0 + 1, u0 + F.L / n - 1), F.Dp - 3, TREE.PALM, rng.float(0.9, 1.25));
        }
        const wf = waterFace(r, 14);
        if (wf >= 0) privateDock(r, wf);
    }
    // a business on US-1
    function roadside(r, f) {
        const h = hash2(r.i, r.j, seed + 402);
        if (h < 0.3 && r.w > 30 && r.d > 30) return R.motel(r);
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const F = frame(r, f);
        if (h < 0.42) {
            // a petrol station: canopy on posts, two pumps, the shop behind
            lpad(F, 0, 9, F.L - 4, 16, 'asphalt');
            lplain(F, 0, 9, 14, 8, gAt(F, 0, 9, 14, 8) + 4.6, 0.6, 0xf2f2ee);
            for (const s of [-1, 1]) for (const t of [-1, 1]) lplain(F, s * 5.5, 9 + t * 2.8, 0.3, 0.3, gAt(F, 0, 9, 1, 1), 4.6, 0xd8d8d8, { collide: true });
            const g = gAt(F, 0, 22, 12, 8), m = lbox(F, 0, 22, 12, 8, g, 3.8, FAC.PETROL, 1);
            sign(wx(F, 0, 17.9), g + 3.0, wz(F, 0, 17.9), yawOut(F), 6, 0.9, signOf(pick(rng, ['EXXON', 'SHELL', 'BP', 'CHEVRON', 'GAS & GO'])));
            nightlife(m, f, g + 2.2, 1.2, 'diner');
            return;
        }
        // a shack: bait and tackle, a dive shop, a charter office, a seafood shack, a pie shop
        const name = pick(rng, ROADSIDE_K);
        const a = Math.min(F.L - 8, rng.float(12, 18)), b = Math.min(F.Dp - 14, rng.float(9, 12)), v = 10 + b / 2;
        const g = gAt(F, 0, v, a, b) + 0.4;
        const st = pick(rng, [FAC.WOOD, FAC.WOOD, FAC.STUCCO, FAC.DECO]);
        const m = lbox(F, 0, v, a, b, g, 3.8, st, 1, { bury: 0.6, tint: rng.float(0.95, 1.12) });
        lgable(F, 0, v, a + 1, b + 1, g + 3.8, 1.6, TIN, true);
        tinRoof();
        lplain(F, 0, v - b / 2 - 1.4, a, 2.8, g + 2.9, 0.12, pick(rng, PASTEL));
        sign(wx(F, 0, v - b / 2 - 0.15), g + 3.2, wz(F, 0, v - b / 2 - 0.15), yawOut(F), Math.min(8, a * 0.6), 1.0, signOf(name));
        lpad(F, 0, 4.5, F.L - 4, 7, 'parking');
        for (let k = 0; k < 3; k++) if (rng.chance(0.5)) parkedCar(wx(F, -F.L / 3 + k * F.L / 3, 4.5), wz(F, -F.L / 3 + k * F.L / 3, 4.5), yawOut(F), pick(rng, ['pickup', 'suv', 'hatch', 'van']));
        if (name === 'FISHING CHARTERS' || name === 'DIVE SHOP' || name === 'JET SKI RENTALS') { const pv = v + b / 2 + 3; lplain(F, rng.float(-4, 4), pv, 3, 7, H(wx(F, 0, pv), wz(F, 0, pv)), 0.9, pick(rng, HULL)); }
        if (rng.chance(0.4)) nightlife(m, f, g + 2.2, 1.1, 'diner');
        for (let k = rng.int(1, 3); k > 0; k--) ltree(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), F.Dp - 3, TREE.PALM, rng.float(0.9, 1.3));
        (KL().shops || (KL().shops = [])).push({ x: m.x, z: m.z, name });
    }
    function privateDock(r, wf) {
        const o = towardsWater(r, wf);
        const s = shoreFrom(r.cx, r.cz, o, 50);
        if (!s) return;
        dock(s[0], s[1], o[0], o[1], 12, 2.2, 0.8);
        if (rng.chance(0.75)) { const bx = s[0] + o[0] * 10 + (o[0] ? 0 : 4), bz = s[1] + o[1] * 10 + (o[1] ? 0 : 4); if (H(bx, bz) < -0.6) boat(bx, bz, o[0] ? 0 : Math.PI / 2, rng.float(6, 10)); }
    }

    // ------------------------------------------------------------ Key West
    function keytown(r, ds) {
        const fs = roadFaces(r);
        if (!fs.length) { ground(r.x0, r.z0, r.x1, r.z1, 'lawn'); for (let k = 0; k < 3; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), rng.chance(0.6) ? TREE.PALM : TREE.BROAD, rng.float(0.7, 1.1)); return; }
        const df = duvalFace(r);
        if (df >= 0) return duval(r, df);
        const uf = us1Face(r);
        if (!oldTown(r)) {
            // New Town: motels and shops on the main road, ranch houses on stilts behind
            if (uf >= 0) return hash2(r.i, r.j, seed + 403) < 0.4 && r.w > 30 && r.d > 30 ? R.motel(r) : roadside(r, uf);
            return key(r, ds);
        }
        // the old town: conch houses, two or three to a lot along the quieter street
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const f = uf >= 0 ? uf : (quietFace(r) >= 0 ? quietFace(r) : fs[0]), F = frame(r, f);
        const n = Math.max(1, Math.floor(F.L / 13));
        for (let k = 0; k < n; k++) {
            const u0 = -F.L / 2 + k * F.L / n, uc = u0 + F.L / n / 2;
            const a = Math.min(F.L / n - 2.6, rng.float(7.5, 10)), b = Math.min(F.Dp * 0.5, rng.float(9, 13));
            if (a < 5) continue;
            conch(F, uc, 3.4 + b / 2, a, b);
            if (rng.chance(0.25)) parkedCar(wx(F, uc, -2.2), wz(F, uc, -2.2), yawAlong(F), pick(rng, ['hatch', 'saloon', 'suv']));
        }
        // gardens behind: palms, a pool now and then
        for (let k = rng.int(1, 3); k > 0; k--) ltree(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), F.Dp - rng.float(2, 6), TREE.PALM, rng.float(0.9, 1.3));
        if (F.Dp > 26 && rng.chance(0.3)) { const pv = F.Dp - 6, pg = H(wx(F, 0, pv), wz(F, 0, pv)); lplain(F, 0, pv, 8, 4, pg - 0.3, 0.42, 0xe9e4da); G.C.pools.push({ x: wx(F, 0, pv), z: wz(F, 0, pv), y: pg + 0.1, w: L.sx(F, 7, 3), d: L.sz(F, 7, 3) }); }
    }
    // Duval Street: a row of bars and shops with balconies (both sides of the street)
    function duval(r, f) {
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        const F = frame(r, f);
        const dep = Math.min(rng.float(12, 16), F.Dp - 4);
        let u = -F.L / 2 + 0.3;
        while (u < F.L / 2 - 5) {
            let wU = rng.float(8, 12);
            if (F.L / 2 - (u + wU) < 6) wU = F.L / 2 - u - 0.3;
            duvalBuilding(F, u + wU / 2, wU, dep, rng.chance(0.5));
            u += wU;
        }
        for (let k = rng.int(1, 3); k > 0; k--) prop(PROP.BENCH, wx(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), -3.1), wz(F, rng.float(-F.L / 2 + 2, F.L / 2 - 2), -3.1), yawOut(F));
        (KL().duval || (KL().duval = [])).push({ x: r.cx, z: r.cz });
    }

    // ------------------------------------------------------------ at the water's edge
    function coast(r) {
        const wf = waterFace(r, 20);
        const x = r.cx, z = r.cz, oc = ocean(x, z), h = hash2(r.i, r.j, seed + 404);
        const nearUS1 = Math.min(Math.abs(x - centreX(z)), Math.abs(z - centreZ(x))) < 160;
        if (wf < 0) { mangroves(r, 4); return true; }
        const o = towardsWater(r, wf);
        // Key West's harbour (the north shore of the old town): marinas
        if (isKW(r) && !oc && oldTown(r)) { M.marinaShore(r); return true; }
        if (oc) {
            // the ocean side: beaches with umbrellas and palms, a fishing pier now and then
            if (h < 0.55) M.beach(r);
            else mangroves(r, 3);
            if (h > 0.93) { const s = shoreFrom(x, z, o, 60); if (s) { dock(s[0], s[1], o[0], o[1], 40, 2.8, 1.2); (KL().piers || (KL().piers = [])).push({ x: s[0] + o[0] * 38, z: s[1] + o[1] * 38, o }); } }
        } else {
            // the bay side: mangroves, marinas by the road, a tiki bar on stilts, stilt houses in the flats
            if (nearUS1 && h < 0.35) M.marinaShore(r);
            else mangroves(r, 5);
            if (h > 0.9 && h < 0.96) { const s = shoreFrom(x, z, o, 60); if (s) tikiBar(s[0], s[1], o, h < 0.93 ? 'TIKI BAR' : 'SALTY PELICAN'); }
            if (h > 0.6 && h < 0.75 && !isKW(r)) {
                const d = rng.float(70, 140), fx = x + o[0] * d + (o[0] ? 0 : rng.float(-20, 20)), fz = z + o[1] * d + (o[1] ? 0 : rng.float(-20, 20));
                const fh = H(fx, fz);
                if (fh < -0.8 && fh > -3.2) flatsHouse(fx, fz, rng.float(0, Math.PI * 2));
            }
        }
        // boats at anchor off the shore
        if (h > 0.4 && h < 0.7) {
            const d = rng.float(40, 90), bx = x + o[0] * d + (o[0] ? 0 : rng.float(-15, 15)), bz = z + o[1] * d + (o[1] ? 0 : rng.float(-15, 15));
            if (H(bx, bz) < -1) boat(bx, bz, rng.float(0, Math.PI * 2), rng.float(7, 13));
        }
        return true;
    }
    // mangroves along the waterline: low broad trees, dense, on the very edge
    function mangroves(r, n) {
        for (let k = 0; k < n * 2; k++) {
            const x = rng.float(r.x0 - 6, r.x1 + 6), z = rng.float(r.z0 - 6, r.z1 + 6), h = H(x, z);
            if (h > 0.85 && h < 2.6) tree(x, z, TREE.BROAD, rng.float(0.45, 0.7), false);
        }
    }

    // ------------------------------------------------------------ the one-off places
    function places(place, takeBlock) {
        const inD = (k) => (r) => r.d0 === KEYS_D0 + k;
        const X = KEYS.X_NS, Z = KEYS.Z_EW;
        // Key Largo: the state park on the ocean side (a block), Islamorada's sport fishing
        // piers on the bay, Marathon's seaplane base, the ranger post on Big Pine Key
        takeBlock(place('kl_park', X + 170, 1500, (r) => inD(KD.KEY_LARGO)(r) && ocean(r.cx, r.cz)), 'kl_park', 2, 2, 2);
        const shoreLot = (r) => [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([ox, oz]) => H(r.cx + ox * 55, r.cz + oz * 55) < 0.4);
        place('isl_charters', X - 120, 3300, (r) => inD(KD.ISLAMORADA)(r) && !ocean(r.cx, r.cz) && shoreLot(r));
        place('mar_seaplane', 900, Z - 170, (r) => inD(KD.MARATHON)(r) && !ocean(r.cx, r.cz) && shoreLot(r));
        place('mar_hospital', 1500, Z + 60, inD(KD.MARATHON));
        place('mar_police', 600, Z - 60, inD(KD.MARATHON));
        place('bp_refuge', -3700, Z - 300, inD(KD.BIG_PINE));
        // Key West: the lighthouse on Whitehead Street, the sunset pier at the old town's
        // north shore, the southernmost point at its south shore, the airport in New Town
        const kw = inD(KD.KEY_WEST);
        place('kw_lighthouse', -6160, Z + 140, (r) => kw(r) && [r.E, r.W].some((e) => onLine(e, WHITEHEAD_I)));
        place('kw_sunset', -6120, Z - 420, kw);
        place('kw_southernmost', -6120, Z + 400, kw);
        takeBlock(place('kw_airport', -5250, Z + 260, (r) => kw(r) && r.cx > -5600), 'kw_airport', 10, 4, 4);
        place('kw_police', -5900, Z - 60, kw);
    }
    function claim(r, ds) {
        const sp = special.get(r.lot);
        if (!sp || !sp.startsWith('kl_') && !sp.startsWith('isl_') && !sp.startsWith('mar_') && !sp.startsWith('bp_') && !sp.startsWith('kw_')) return false;
        if (sp.endsWith('-part')) { ground(r.x0, r.z0, r.x1, r.z1, sp.startsWith('kw_airport') ? 'grass' : 'park'); return true; }
        const q = blocks.get(r.lot) || null;
        switch (sp) {
            case 'kl_park': statePark(q || r); return true;
            case 'isl_charters': charters(r); return true;
            case 'mar_seaplane': seaplaneBase(r); return true;
            case 'mar_hospital': S.hospital(r); KL().hospital = { x: r.cx, z: r.cz }; return true;
            case 'mar_police': case 'kw_police': S.police(r); return true;
            case 'bp_refuge': refuge(r); return true;
            case 'kw_lighthouse': lighthouse(r); return true;
            case 'kw_sunset': sunsetPier(r); return true;
            case 'kw_southernmost': southernmost(r); return true;
            case 'kw_airport': airport(q || r); return true;
        }
        return false;
    }
    function statePark(q) {
        ground(q.x0, q.z0, q.x1, q.z1, 'park');
        const f = q.face ?? 2, F = frame(q, f);
        const g = gAt(F, 0, 14, 16, 10), m = lbox(F, 0, 14, 16, 10, g, 4, FAC.WOOD, 1, { tint: 1.05 });
        lgable(F, 0, 14, 17, 11, g + 4, 2, 0x6a7a5a, true);
        sign(wx(F, 0, 8.8), g + 3.1, wz(F, 0, 8.8), yawOut(F), 7, 1.0, signOf('STATE PARK'));
        lpad(F, 0, 4, Math.min(F.L - 4, 30), 6, 'parking');
        // picnic shelters: a roof on four posts over a table on two legs (the roof and the table top stood in the air)
        for (let k = 0; k < 4; k++) {
            const u = -F.L / 3 + k * F.L / 4.5, v = F.Dp * 0.55, x = wx(F, u, v), z = wz(F, u, v), h = H(x, z);
            G.gable(x, z, 5, 4, h + 2.6, 1.0, 0, 0x7a5a3a);
            for (const a of [-2.2, 2.2]) for (const b of [-1.7, 1.7]) cyl(x + a, H(x + a, z + b), z + b, 0.09, h + 2.62 - H(x + a, z + b), WOOD, { kind: 3 });
            lplain(F, u, v, 2, 1, h + 0.7, 0.08, WOOD);
            for (const a of [-0.8, 0.8]) lplain(F, u + a, v, 0.08, 0.8, H(wx(F, u + a, v), wz(F, u + a, v)), h + 0.71 - H(wx(F, u + a, v), wz(F, u + a, v)), WOOD);
        }
        for (let k = 0; k < 10; k++) tree(rng.float(q.x0 + 3, q.x1 - 3), rng.float(q.z0 + 3, q.z1 - 3), rng.chance(0.5) ? TREE.PALM : TREE.BROAD, rng.float(0.8, 1.2));
        KL().park = { x: m.x, z: m.z, y: g };
    }
    function charters(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const wf = waterFace(r, 40), o = wf >= 0 ? towardsWater(r, wf) : [-1, 0];
        const g = H(r.cx, r.cz), m = box(r.cx, r.cz, 10, 8, g, 3.6, FAC.WOOD, 1, { tint: 1.05 });
        sign(r.cx + o[0] * 5.2, g + 2.9, r.cz + o[1] * 5.2, Math.atan2(o[0], o[1]), 6, 1.0, signOf('FISHING CHARTERS'));
        const s = shoreFrom(r.cx, r.cz, o, 80) || [r.cx + o[0] * 20, r.cz + o[1] * 20];
        // three long piers with sport fishing boats in their berths (fly bridges, outriggers)
        for (let k = -1; k <= 1; k++) {
            const px = s[0] + (o[0] ? 0 : k * 18), pz = s[1] + (o[1] ? 0 : k * 18);
            dock(px, pz, o[0], o[1], 46, 2.6, 0.9);
            for (let t = 7; t < 46; t += 8) for (const side of [-1, 1]) if (rng.chance(0.8)) { const bx = px + o[0] * t + (o[0] ? 0 : side * 5.5), bz = pz + o[1] * t + (o[1] ? 0 : side * 5.5); if (H(bx, bz) < -0.8) boat(bx, bz, o[0] ? 0 : Math.PI / 2, rng.float(11, 15)); }
        }
        nightlife(m, wf >= 0 ? wf : 3, g + 2.4, 1.0, 'diner');
        KL().charters = { x: s[0] + o[0] * 50, z: s[1] + o[1] * 50, dock: { x: s[0] + o[0] * 10, z: s[1] + o[1] * 10 }, o };
    }
    function seaplaneBase(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const wf = waterFace(r, 40), o = wf >= 0 ? towardsWater(r, wf) : [0, -1];
        const g = H(r.cx, r.cz), m = box(r.cx, r.cz, 16, 12, g, 6, FAC.HANGAR, 0, { tint: 0.98 });
        G.gable(r.cx, r.cz, 16.6, 12.6, g + 6, 2.0, 0, 0x8e979e);
        sign(r.cx + o[0] * 8.2, g + 4.6, r.cz + o[1] * 8.2, Math.atan2(o[0], o[1]), 7, 1.0, signOf('SEAPLANE BASE'));
        const s = shoreFrom(r.cx, r.cz, o, 80) || [r.cx + o[0] * 20, r.cz + o[1] * 20];
        dock(s[0], s[1], o[0], o[1], 30, 3.2, 0.8);
        // the ramp down into the water, a windsock
        plain(s[0] - (o[0] ? 0 : 10), -0.4, s[1] - (o[1] ? 0 : 10), o[0] ? 20 : 8, 0.5, o[0] ? 8 : 20, 0x9a968c);
        cyl(r.cx + 10, g, r.cz + 8, 0.08, 6, 0xd8d8d8, { collide: false, kind: 3 }); plain(r.cx + 11.2, g + 5.4, r.cz + 8, 2.4, 0.6, 0.6, 0xff6a1a);
        KL().seaplane = { x: r.cx - o[0] * 4, z: r.cz - o[1] * 4, y: g, water: { x: s[0] + o[0] * 60, z: s[1] + o[1] * 60 }, o };
        void m;
    }
    function refuge(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'forest');
        const g = H(r.cx, r.cz);
        box(r.cx, r.cz, 8, 6, g, 3.2, FAC.WOOD, 0, { tint: 0.95 });
        G.gable(r.cx, r.cz, 8.6, 6.6, g + 3.2, 1.6, 0, 0x5a6a4a);
        for (let k = 0; k < 10; k++) tree(rng.float(r.x0 + 2, r.x1 - 2), rng.float(r.z0 + 2, r.z1 - 2), TREE.PINE, rng.float(0.7, 1.05));
        KL().refuge = { x: r.cx, z: r.cz };
    }
    // the Key West lighthouse: a white tower with a black lantern, the keeper's conch house
    function lighthouse(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'lawn');
        const x = r.cx, z = r.cz, g = H(x, z), top = g + 26;
        cyl(x, g, z, 2.4, 3, 0xf4f4ef, { kind: 1 });
        cyl(x, g + 3, z, 1.9, 21, 0xf8f8f4, { kind: 1 });
        plain(x, g + 24, z, 5.2, 0.3, 5.2, 0x1a1a1a);            // the gallery
        cyl(x, g + 24.3, z, 1.3, 2.6, 0x1a1a1a, { kind: 2 });    // the lantern room
        cyl(x, g + 26.9, z, 0.9, 1.2, 0x1a1a1a, { collide: false, kind: 2 });
        G.C.lights.push({ x, y: g + 25.6, z, kind: 'beacon' });
        const F = frame(r, roadFaces(r)[0] ?? 2);
        conch(F, F.L / 2 - 8, 6, 8, 7);
        sign(x + 2.5, g + 2.2, z, Math.PI / 2, 3.6, 0.6, signOf('LIGHTHOUSE'));
        KL().lighthouse = { x, z, y: g, top };
    }
    // the sunset pier: a wide deck out over the harbour, its rail, lamps, a crowd's benches
    function sunsetPier(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        const o = [0, -1];
        const s = shoreFrom(r.cx, r.cz, o, 120) || [r.cx, r.z0 - 10];
        const len = 70, w = 16, y = 1.6;
        const z0 = s[1] - len, z1 = s[1] + 6;
        plain(s[0], y - 0.3, (z0 + z1) / 2, w, 0.3, z1 - z0, 0x9a7a58);
        for (let zz = z0 + 3; zz < z1; zz += 8) for (const sx of [-1, 1]) cyl(s[0] + sx * (w / 2 - 0.5), -2.5, zz, 0.3, y + 2.2, 0x5a4a3a, { kind: 3 });
        for (const sx of [-1, 1]) plain(s[0] + sx * (w / 2 - 0.1), y, (z0 + z1) / 2, 0.12, 1.0, z1 - z0, WHITE, { collide: true });
        plain(s[0], y, z0 + 0.1, w, 1.0, 0.12, WHITE, { collide: true });
        for (let zz = z0 + 6; zz < z1 - 4; zz += 14) for (const sx of [-1, 1]) { G.C.props.push({ type: PROP.LAMP, x: s[0] + sx * (w / 2 - 0.6), z: zz, y, rot: sx > 0 ? -Math.PI / 2 : Math.PI / 2 }); G.C.lights.push({ x: s[0] + sx * (w / 2 - 2.2), y: y + 7.4, z: zz, kind: 'lamp', gy: y }); }
        for (let k = 0; k < 5; k++) G.C.props.push({ type: PROP.BENCH, x: s[0] + rng.float(-5, 5), z: z0 + 8 + k * 10, y, rot: Math.PI });
        sign(s[0], y + 3.2, z1 - 0.5, Math.PI, 6, 1.0, signOf('SUNSET PIER'));
        cyl(s[0] - 3.5, y + 0.0, z1 - 0.5, 0.12, 3.2, 0x5a4a3a, { collide: false, kind: 3 }); cyl(s[0] + 3.5, y + 0.0, z1 - 0.5, 0.12, 3.2, 0x5a4a3a, { collide: false, kind: 3 });
        if (!once.has('sunset')) { once.add('sunset'); G.C.platforms.push({ x0: s[0] - w / 2, x1: s[0] + w / 2, z0, z1, y0: y, y1: y }); }
        KL().sunset = { x: s[0], z: z0 + 10, y, shore: { x: s[0], z: z1 + 4 } };
    }
    // the marker at the southernmost point: a big painted buoy on the sea wall
    function southernmost(r) {
        ground(r.x0, r.z0, r.x1, r.z1, 'plaza');
        const o = [0, 1];
        const s = shoreFrom(r.cx, r.cz, o, 120) || [r.cx, r.z1];
        const x = s[0], z = s[1] - 5, g = Math.max(1.2, H(x, z));
        cyl(x, g, z, 1.6, 0.6, 0x9a968c, { kind: 1 });
        cyl(x, g + 0.6, z, 1.25, 1.2, 0x1a1a1a, { kind: 1 });
        cyl(x, g + 1.8, z, 1.15, 1.2, 0xd8261f, { kind: 1 });
        cyl(x, g + 3.0, z, 1.0, 0.9, 0xf2c230, { kind: 1 });
        cyl(x, g + 3.9, z, 0.6, 0.4, 0x1a1a1a, { collide: false, kind: 1 });
        sign(x, g + 2.4, z - 1.35, Math.PI, 2.4, 0.6, signOf('SOUTHERNMOST POINT'));
        // the sea wall along the shore
        plain(x, g - 0.8, z + 4, 40, 1.4, 1.2, 0xc8c2b4, { collide: true });
        KL().southernmost = { x, z, y: g };
    }
    // Key West International: a paved runway for small planes, a terminal, a hangar
    function airport(q) {
        ground(q.x0, q.z0, q.x1, q.z1, 'grass');
        const along = q.x1 - q.x0 >= q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
        const len = (along ? q.x1 - q.x0 : q.z1 - q.z0) - 16, g = Math.max(2.5, H(cx, cz));
        plain(cx, g - 0.1, cz, along ? len : 22, 0.16, along ? 22 : len, 0x4c4c50);
        for (let t = -len / 2 + 20; t < len / 2 - 20; t += 24) plain(cx + (along ? t : 0), g + 0.07, cz + (along ? 0 : t), along ? 10 : 0.5, 0.02, along ? 0.5 : 10, 0xf2f2f2);
        const tx = cx + (along ? -len / 4 : -40), tz = cz + (along ? -40 : -len / 4);
        const tg = H(tx, tz);
        const t = box(tx, tz, 26, 14, tg, 6, FAC.MODERN, 1, { tint: 1.04 });
        sign(tx, tg + 4.8, tz + (along ? -7.15 : 0), Math.PI, 8, 1.1, signOf('KEY WEST INTL'));
        box(tx + (along ? 40 : 0), tz + (along ? 0 : 40), 22, 16, tg, 7, FAC.HANGAR, 0);
        const wsx = cx + (along ? len / 2 - 10 : 18), wsz = cz + (along ? 18 : len / 2 - 10);
        cyl(wsx, H(wsx, wsz), wsz, 0.08, 6, 0xd8d8d8, { collide: false, kind: 3 }); plain(wsx + 1.2, H(wsx, wsz) + 5.4, wsz, 2.4, 0.6, 0.6, 0xff6a1a);
        G.C.landmarks.kwAirport = { x: cx, z: cz, y: g, along, len, x0: along ? cx - len / 2 : cx, x1: along ? cx + len / 2 : cx, z0: along ? cz : cz - len / 2, z1: along ? cz : cz + len / 2 };
        KL().airport = G.C.landmarks.kwAirport;
        void t;
    }

    // ------------------------------------------------------------ the rentals and services
    function spots(C, add) {
        const sd = (k, dx = 0, dz = 0) => { const s = DISTRICTS[KEYS_D0 + k].seed; return [s[0] + dx, s[1] + dz]; };
        add(C.spots.garages, ...sd(KD.MARATHON, -300, 0), { name: 'Overseas Auto Body' });
        add(C.spots.gunshops, ...sd(KD.KEY_LARGO, 0, -400), { name: 'Harbor Arms Key Largo' });
        add(C.spots.bikes, ...sd(KD.KEY_WEST, -200, 60), { name: 'Duval Scooter Rental', count: 3 });
        add(C.spots.taxi, ...sd(KD.KEY_WEST, -300, 0), { name: 'Key West taxi rank' });
        add(C.spots.taxi, ...sd(KD.MARATHON, 200, 0), { name: 'Marathon taxi rank' });
        add(C.spots.hospitals, ...sd(KD.MARATHON, 250, 60), { name: 'Marathon Community Hospital' });
        add(C.spots.police, ...sd(KD.KEY_WEST, -200, -60), { name: 'Key West police' });
        add(C.spots.police, ...sd(KD.KEY_LARGO, 0, 300), { name: 'Monroe County sheriff, Key Largo' });
        // boats on the water by every key, found off the shore: x, z, the way out to the water,
        // the boat type (vehicles/boat.js BOAT_TYPES: 0 jet ski, 1 centre-console, 2 party
        // pontoon, 3 sport-fishing yacht, 4 sloop, 5 flats skiff, 6 motor yacht)
        const water = (x, z, dx, dz) => { for (let k = 0; k < 200; k++) { if (H(x, z) < -1.6) return [x, z]; x += dx * 6; z += dz * 6; } return null; };
        const X = KEYS.X_NS, Z = KEYS.Z_EW;
        const boatAt = [[X, 1300, -1, 0, 1], [X, 3500, -1, 0, 3], [X, 1100, 1, 0, 0], [1300, Z, 0, -1, 2], [900, Z, 0, 1, 0], [-3700, Z, 0, 1, 4], [-5900, Z, 0, -1, 6], [-5600, Z, 0, -1, 0], [-6200, Z, 0, 1, 0],
            [X, 2400, -1, 0, 5], [X, 3700, -1, 0, 1], [700, Z, 0, -1, 5], [1550, Z, 0, -1, 1], [-5750, Z, 0, -1, 1], [-6050, Z, 0, -1, 4], [-5800, Z, 0, 1, 3]];
        for (const [x, z, dx, dz, kind] of boatAt) { const p = water(x, z, dx, dz); if (p) C.spots.boats.push({ x: p[0] + dx * 12, z: p[1] + dz * 12, kind, keys: true }); }
        // light aircraft at Key West International and at the seaplane base
        for (const [lot, q] of blocks) {
            if (special.get(lot) !== 'kw_airport') continue;
            const along = q.x1 - q.x0 >= q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, len = (along ? q.x1 - q.x0 : q.z1 - q.z0) - 16;
            const x = along ? cx - len / 2 + 25 : cx, z = along ? cz : cz - len / 2 + 25;
            C.spots.planes.push({ x, z, y: Math.max(2.5, H(cx, cz)), yaw: along ? Math.PI / 2 : 0, kind: 0, keys: true });
            (C.spots.strips || (C.spots.strips = [])).push({ x0: along ? cx - len / 2 + 8 : cx, z0: along ? cz : cz - len / 2 + 8, x1: along ? cx + len / 2 - 8 : cx, z1: along ? cz : cz + len / 2 - 8 });
        }
    }

    return { key, keytown, coast, places, claim, spots, KEYS_SIGNS };
}
