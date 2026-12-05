// Los Angeles (round 23): the beach on the game's own coast west of the city (data/cities/losangeles.js belt.w.coast;
// world/miami/region.js lays the sand and the sea). The real beach is 15 km further west than this map reaches, so the
// beach, its boardwalk and the pier are the game's own, laid by rule along whatever coast the region made, at the
// landmark hook `la_beach` (only its latitude counts: the pier's root stands on the shore level with it).
//
// Seen from the sea (west) to the land (east), measured inland from the water's edge (e, metres):
//   -330 .. 135   Starlight Pier: a deck 16 m wide on piles, the small amusement park on a wider part out over the
//                 water (an original big wheel and a coaster, drawn and moved by beach_rt.js; their feet and the
//                 deck are here), a cafe at the end; lamps and rails; walkable and drivable (a platform of the world)
//      0 .. 120   the sand: lifeguard towers every 220 m, umbrellas, three volleyball courts
//    121 .. 134   the boardwalk (a promenade of pale concrete), lamps and palms along its land side
//    135 .. 140   the bike path
//    142 .. 158   shops and food stands in short rows, with gaps to walk through
//    162 .. 194   car parks, each joined by a drive to the nearest street of the belt
// Everything is built with the world's own primitives (facade boxes, plain boxes, posts, props, trees, pads), so it is
// drawn in the same batches as the rest of the city: no new material or texture. Each piece stands on the ground or
// on the deck; nothing is laid in a road (the belt's streets keep 200 m off the shore: belt.w.coast.keep).
import { LA_SITES } from './sites.js';

const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const FAC = { STUCCO: 6, HOTEL: 7, SHOP0: 12, SHOP1: 13, SHOP2: 14, SHOP3: 15, WOOD: 19, DECO: 27 };
const DECK = 0x8a7258, PILE = 0x5a4a3a, RAIL = 0xeeeae0, WHITE = 0xf4f2ea;
// the beach's own names (original)
export const BEACH_NAMES = { beach: 'Sunset Shores', pier: 'Starlight Pier', park: 'Starlight Pier Playland', wheel: 'the Starlight Wheel', coaster: 'the Gull Run coaster' };
const STANDS = [
    { t: 'TACOS', c: 0xe8742a }, { t: 'ICE CREAM', c: 0xf2a6c8 }, { t: 'HOT DOGS', c: 0xd8382a }, { t: 'LEMONADE', c: 0xf2d23a }, { t: 'SURF RENTAL', c: 0x2a9ad8 },
    { t: 'CHURROS', c: 0xc88a3a }, { t: 'SMOOTHIES', c: 0x5ac85a }, { t: 'FISH & CHIPS', c: 0x3a6ab8 }, { t: 'BIKE HIRE', c: 0x2ab8a6 }, { t: 'COFFEE', c: 0x6a4a32 },
];

export function beach(ctx) {
    const { G, z: hz } = ctx, plan = G.plan, M = plan.miami, C = G.C;
    if (!M || !M.coastLine || !M.coastSpan) throw new Error('no coast on this map (belt.w.coast)');
    const H = (x, z) => plan.heightAt(x, z);
    const [zA, zB] = M.coastSpan;
    // the pier's root level with the hook, kept 900 m inside the coast's ends
    const zc = Math.round(Math.max(zA + 900, Math.min(zB - 900, hz)));
    const z0 = zc - 720, z1 = zc + 720, STEP = 20;
    const xc = (z) => M.coastLine(z);
    const X = (e, z) => xc(z) + e;
    const L = { zc, z0, z1, xc0: xc(zc), towers: [], courts: [], stands: [], lots: [], views: {}, names: BEACH_NAMES };
    const solid = (x, z, hx, hz, y0, y1) => C.cols.push({ t: 'box', x, z, hx, hz, y0, y1 });
    const near = (z, a, r) => Math.abs(z - a) < r;

    // ---------------------------------------------------------------- the pier (first: what is on the shore keeps off it)
    const PW = 16, xRoot = X(140, zc), xEnd = X(-330, zc);
    const Y = Math.max(H(xRoot, zc), H(xRoot, zc - PW / 2), H(xRoot, zc + PW / 2)) + 0.12;
    const park = { x0: X(-300, zc), x1: X(-110, zc), z0: zc - PW / 2 - 46, z1: zc + PW / 2 };
    const head = { x0: X(-342, zc), x1: X(-300, zc), z0: zc - 15, z1: zc + 15 };
    const decks = [
        { x0: xEnd + 0, x1: xRoot, z0: zc - PW / 2, z1: zc + PW / 2 },
        park, head,
    ];
    for (const d of decks) {
        C.platforms.push({ x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, y0: Y, y1: Y });
        // the planks, in pieces of about 20 m (each its own box, so the chunks share them out)
        const nx = Math.max(1, Math.round((d.x1 - d.x0) / 20)), nz = Math.max(1, Math.round((d.z1 - d.z0) / 20));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const w = (d.x1 - d.x0) / nx, dd = (d.z1 - d.z0) / nz;
            G.plain(d.x0 + w * (i + 0.5), Y - 0.45, d.z0 + dd * (j + 0.5), w + 0.02, 0.45, dd + 0.02, DECK, { asIs: true });
        }
        // the piles: two rows under the narrow deck, a grid under the wide parts, down into the sand or the sea floor
        for (let x = d.x0 + 3; x < d.x1 - 1; x += 12) for (let z = d.z0 + 1.2; z <= d.z1 - 1.1; z += Math.max(6, (d.z1 - d.z0 - 2.4) / Math.max(1, Math.round((d.z1 - d.z0 - 2.4) / 12)))) {
            const g = H(x, z);
            if (g > Y - 0.9) continue;
            C.cyl.push({ x, y: g - 0.6, z, r: 0.34, h: Y - 0.45 - (g - 0.6), color: PILE, kind: 0 });
            if (g < 0.2) C.cols.push({ t: 'circle', x, z, r: 0.4, y0: g - 0.6, y1: Y - 0.5 });
        }
    }
    // the rails round the edge of the decks (not across the root, where the boardwalk meets it, nor where two decks join)
    const railX = (x0, x1, z) => { if (x1 - x0 < 0.5) return; G.plain((x0 + x1) / 2, Y, z, x1 - x0, 1.1, 0.16, RAIL, { asIs: true }); solid((x0 + x1) / 2, z, (x1 - x0) / 2, 0.25, Y - 1, Y + 1.2); };
    const railZ = (x, z0r, z1r) => { if (z1r - z0r < 0.5) return; G.plain(x, Y, (z0r + z1r) / 2, 0.16, 1.1, z1r - z0r, RAIL, { asIs: true }); solid(x, (z0r + z1r) / 2, 0.25, (z1r - z0r) / 2, Y - 1, Y + 1.2); };
    const nd = decks[0];
    railX(park.x1, xRoot - 8, nd.z0); railX(park.x1, xRoot - 8, nd.z1); railX(head.x1, park.x0, nd.z0); railX(head.x1, park.x0, nd.z1);
    railX(park.x0, park.x1, park.z0); railZ(park.x0, park.z0, nd.z0); railZ(park.x1, park.z0, nd.z0);
    railX(head.x0, head.x1, head.z0); railX(head.x0, head.x1, head.z1); railZ(head.x0, head.z0, head.z1);
    railZ(head.x1, head.z0, nd.z0); railZ(head.x1, nd.z1, head.z1);
    // lamps along the pier, both sides
    for (let x = xRoot - 14; x > head.x1; x -= 26) for (const s of [-1, 1]) {
        const z = zc + s * (PW / 2 - 0.6);
        if (s < 0 && x > park.x0 && x < park.x1) continue;
        C.props.push({ type: G.PROP.LAMP, x, z, y: Y, rot: s > 0 ? Math.PI : 0 });
        C.lights.push({ x, y: Y + 7.4, z: z - s * 1.9, kind: 'lamp', gy: Y });
    }
    // the gate over the pier's root: two posts and a lit name board
    const gx = xRoot - 4;
    for (const s of [-1, 1]) G.plain(gx, Y, zc + s * (PW / 2 - 0.5), 0.9, 7.2, 0.9, WHITE, { asIs: true, collide: true });
    G.plain(gx, Y + 7.2, zc, 1.2, 1.6, PW, 0x1a4f9a, { asIs: true });
    C.lights.push({ x: gx - 0.8, y: Y + 8, z: zc, kind: 'neon', col: [0.3, 0.8, 1], r: 8, gy: Y }, { x: gx + 0.8, y: Y + 8, z: zc, kind: 'neon', col: [1, 0.8, 0.3], r: 8, gy: Y });
    L.gate = { x: gx, y: Y + 8, z: zc };
    // the cafe at the end, and stands along the narrow deck
    G.box((head.x0 + head.x1) / 2 + 4, zc, 16, 18, Y, 5.2, FAC.SHOP2, 1, { bury: 0.4, collide: true });
    for (const [k, x] of [[0, X(-30, zc)], [1, X(-55, zc)], [2, X(-80, zc)], [3, X(40, zc)]]) {
        const s = STANDS[(k * 3 + 1) % STANDS.length], z = zc + PW / 2 - 2.6;
        G.plain(x, Y, z, 4.2, 2.6, 3.0, WHITE, { asIs: true, collide: true });
        G.plain(x, Y + 2.6, z - 0.4, 4.8, 0.35, 4.0, s.c, { asIs: true });
        L.stands.push({ x, z, y: Y, name: s.t, onPier: true });
    }
    // the amusement park's own feet (the wheel and the coaster themselves move: beach_rt.js)
    // (the wheel turns about an east-west axle: its face is seen from the beach both ways and from the boardwalk)
    const wheel = { x: park.x0 + 42, z: park.z0 + 22.5, y: Y, R: 21, hub: 24.5 };
    for (const s of [-1, 1]) {
        // an A-frame each side of the wheel, from the deck to the hub
        for (const lean of [-1, 1]) {
            const fx = wheel.x + s * 3.6, fz = wheel.z + lean * 7.5;
            G.plain(fx, Y, fz, 0.9, 1.2, 0.9, 0x6a7078, { asIs: true, collide: true });      // (the legs themselves lean: beach_rt.js)
        }
    }
    G.plain(wheel.x + 9, Y, wheel.z, 5, 2.8, 9, 0xc8402a, { asIs: true, collide: true });      // the ticket booth at its foot
    const coaster = { x0: park.x0 + 80, x1: park.x1 - 8, z0: park.z0 + 4, z1: nd.z0 - 1, y: Y };
    // the coaster's columns, every 12 m round its loop of track (the track and the train: beach_rt.js)
    L.coasterPath = coasterPath(coaster);
    for (let i = 0; i < L.coasterPath.length; i += 3) {
        const p = L.coasterPath[i];
        if (p.h < 2.5) continue;
        C.cyl.push({ x: p.x, y: Y, z: p.z, r: 0.28, h: p.h - 0.35, color: 0xe8e4dc, kind: 3 });
    }
    G.plain((coaster.x0 + coaster.x1) / 2, Y, coaster.z1 - 3.5, 12, 3.2, 5, 0x2a6ab8, { asIs: true, collide: true });      // the station
    // a carousel's pavilion
    const cx = park.x0 + 18, cz = park.z1 - 10;
    C.cyl.push({ x: cx, y: Y, z: cz, r: 6, h: 0.6, color: 0xd8c8a0, kind: 0 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; C.cyl.push({ x: cx + Math.cos(a) * 5.4, y: Y + 0.6, z: cz + Math.sin(a) * 5.4, r: 0.14, h: 3.4, color: 0xf2d23a, kind: 3 }); }
    C.cyl.push({ x: cx, y: Y + 4.0, z: cz, r: 6.6, h: 0.5, color: 0xd83a5a, kind: 0 });
    C.cols.push({ t: 'circle', x: cx, z: cz, r: 6, y0: Y, y1: Y + 4.5 });
    C.lights.push({ x: cx, y: Y + 3.6, z: cz, kind: 'neon', col: [1, 0.5, 0.7], r: 9, gy: Y });
    L.pier = { x0: xEnd, x1: xRoot, z0: zc - PW / 2, z1: zc + PW / 2, y: Y, park, head };
    L.wheel = wheel; L.coaster = coaster; L.carousel = { x: cx, z: cz, y: Y };

    // ---------------------------------------------------------------- along the shore
    const pierClear = (z, m) => near(z, zc, PW / 2 + m);
    // the volleyball courts: on the sand south of the pier
    for (let k = 0; k < 3; k++) {
        const z = zc + 70 + k * 24, x = X(88, z), g = H(x, z);
        for (const s of [-1, 1]) C.cyl.push({ x, y: g - 0.2, z: z + s * 5, r: 0.07, h: 2.65, color: 0xe8e8e0, kind: 3 });
        G.plain(x, g + 1.55, z, 0.04, 1.0, 10, 0x1a1a1a, { asIs: true });
        L.courts.push({ x, z, y: g });
    }
    for (let z = z0; z <= z1; z += STEP) {
        const zm = z + STEP / 2;
        if (zm > z1) break;
        const n = Math.round((z - z0) / STEP);
        const onPier = pierClear(zm, 4);
        // the boardwalk and the bike path (pads: drawn with the roads, laid on the ground)
        if (!onPier) {
            G.pad(X(121, zm), z, X(134, zm), z + STEP, 'walk');
            G.pad(X(135, zm), z, X(140, zm), z + STEP, 'asphalt');
            // the bike path's yellow middle line
            G.plain(X(137.5, zm), H(X(137.5, zm), zm) + 0.08, zm, 0.14, 0.03, STEP * 0.55, 0xe8c030, { asIs: true });
        }
        G.mark(X(118, zm), z, X(141, zm), z + STEP, 2);
        // lamps on the boardwalk's sea side, palms on its land side
        if (n % 2 === 0 && !pierClear(zm, 8)) {
            const lx = X(121.6, zm);
            G.prop(G.PROP.LAMP, lx, zm, -Math.PI / 2);
            C.lights.push({ x: lx + 1.9, y: H(lx, zm) + 7.4, z: zm, kind: 'lamp', gy: H(lx, zm) });
        }
        if (!pierClear(zm, 6)) G.tree(X(134.6, zm + 4), zm + 4, G.TREE.PALM, 1.45 + 0.3 * hsh(n, 3), true);
        // the sand: umbrellas in groups, not by the pier, the courts or the towers
        if (!onPier && !(zm > zc + 55 && zm < zc + 135)) {
            for (let k = 0; k < 3; k++) {
                if (hsh(n, 10 + k) > 0.45) continue;
                const e = 30 + hsh(n, 20 + k) * 55, uz = z + hsh(n, 30 + k) * STEP, ux = X(e, uz);
                if (H(ux, uz) < 0.9) continue;
                G.prop(G.PROP.UMBRELLA, ux, uz, hsh(n, 40 + k) * 6.28);
            }
        }
    }
    // lifeguard towers every 220 m (not on the pier)
    for (let z = z0 + 60; z <= z1 - 40; z += 220) {
        const tz = pierClear(z, 30) ? z + 60 : z, tx = X(52, tz);
        G.prop(G.PROP.LIFEGUARD, tx, tz, -Math.PI / 2);
        L.towers.push({ x: tx, z: tz, y: H(tx, tz), yaw: -Math.PI / 2 });
    }
    // shops and food stands in short rows on the land side, a gap every row to walk through to the car parks
    let row = 0;
    L.walkways = [];
    for (let z = z0 + 30; z < z1 - 40; z += 100) {
        row++;
        // (the gap after each row: a way through from the car parks to the boardwalk, on foot or by car)
        if (z + 100 < z1 - 40 && !pierClear(z + 78, 20)) L.walkways.push(z + 78);
        if (pierClear(z + 30, 34)) continue;
        if (row % 2) {
            // a row of beach shops: one long low building with shop fronts on the sea side
            const len = 52, mz = z + len / 2, x = X(150, mz), g = Math.min(H(x - 8, mz - len / 2), H(x - 8, mz + len / 2), H(x + 8, mz)) - 0.1;
            const b = G.box(x, mz, 16, len, g, 4.2 + (row % 3 === 0 ? 3.4 : 0), [FAC.SHOP0, FAC.SHOP1, FAC.SHOP3, FAC.DECO][row % 4], 1, { bury: 1.5, tint: 0.95 });
            G.shopSigns(b, g, [3]);
            L.stands.push({ x: x - 8, z: mz, y: g, name: 'shops' });
        } else {
            // food stands: kiosks with an awning in their colour
            for (let k = 0; k < 5; k++) {
                const s = STANDS[(row * 5 + k) % STANDS.length], sz = z + 6 + k * 11, sx = X(148, sz), g = H(sx, sz);
                G.plain(sx, g, sz, 4.4, 2.7, 6, WHITE, { collide: true });
                G.plain(sx - 2.8, g + 2.5, sz, 2.4, 0.3, 6.6, s.c);
                C.lights.push({ x: sx - 3.2, y: g + 2.3, z: sz, kind: 'neon', col: [1, 0.85, 0.6], r: 4, gy: g });
                L.stands.push({ x: sx - 2.5, z: sz, y: g, name: s.t });
            }
        }
    }
    // car parks: on the land behind the shops, each with a drive to the nearest street of the belt
    for (const dz of [-560, -330, 230, 470]) {
        const lz0 = zc + dz, lz1 = lz0 + 90, mz = (lz0 + lz1) / 2;
        const a = X(162, mz), b = X(194, mz);
        G.pad(a, lz0, b, lz1, 'parking', false);
        G.mark(a, lz0, b, lz1, 2);
        const lot = { x0: a, x1: b, z0: lz0, z1: lz1, y: H((a + b) / 2, mz) };
        const nr = plan.nearestRoad(b + 30, mz, 260);
        if (nr && nr.x > b) {
            // a straight drive east to the street (a pad, axis-aligned), stopped at its kerb
            const half = 4.5, end = nr.x - 6;
            if (end > b + 1) { G.pad(b, mz - half, end, mz + half, 'asphalt', true); G.mark(b, mz - half, end, mz + half, 2); lot.drive = { x0: b, x1: end, z: mz }; }
        }
        // lamps round the edge of the car park
        for (const zz of [lz0 + 4, lz1 - 4]) { const lx = (a + b) / 2; G.prop(G.PROP.LAMP, lx, zz, 0); C.lights.push({ x: lx, y: H(lx, zz) + 7.4, z: zz + 1.9, kind: 'lamp', gy: H(lx, zz) }); }
        L.lots.push(lot);
    }
    // the swimmers' and surfers' water (beach_rt.js), and the collectable sights here (game/citygames/sights.js reads
    // content.citySights)
    L.surf = { e0: -140, e1: -12, z0: z0 + 60, z1: z1 - 60 };
    const sights = C.citySights || (C.citySights = []);
    sights.push(
        { key: 'la_pier_end', x: head.x1 - 5, z: zc + 10, name: 'The end of Starlight Pier', text: 'Three hundred metres out over the Pacific: the whole coast behind you, and nothing ahead but the sea.' },
        { key: 'la_wheel', x: wheel.x + 12, z: wheel.z + 18, name: 'The Starlight Wheel', text: 'A big wheel on a pier, lit up at night so the whole beach can see it turn.' },
        { key: 'la_tower', x: L.towers[0].x - 6, z: L.towers[0].z + 4, name: 'Lifeguard tower', text: 'A hut on stilts and a red rescue float: somebody is always watching the water here.' },
        { key: 'la_boardwalk', x: X(127, zc + 300), z: zc + 300, name: 'Sunset Shores boardwalk', text: 'Skaters, cyclists, tacos and sunglasses: the boardwalk is busiest just before sunset.' },
    );
    // places a picture or a test looks from (beach:<name>)
    const V = L.views;
    V.centre = { x: X(60, zc), z: zc }; V.air = { x: X(650, zc + 520), z: zc + 520, y: 260 };
    V.pierEnd = { x: head.x1 - 4, z: zc - 9, y: Y }; V.pierView = { x: X(45, zc + 150), z: zc + 150 };
    V.sea = { x: X(-60, zc - 260), z: zc - 260, y: 0 }; V.sand = { x: X(70, zc - 170), z: zc - 170 };
    V.walk = { x: X(128, zc - 120), z: zc - 120 }; V.walkFar = { x: X(128, zc - 420), z: zc - 420 };
    V.wheel = { x: wheel.x, z: wheel.z, y: Y + wheel.hub }; V.far = { x: X(1500, zc + 400), z: zc + 400, y: 60 };
    V.lot = L.lots.length ? { x: (L.lots[0].x0 + L.lots[0].x1) / 2, z: (L.lots[0].z0 + L.lots[0].z1) / 2 } : V.centre;
    LA_SITES.BEACH = L;
    return L;
}

// The coaster's loop of track over its part of the deck: a long oval with two hills and a dip, 60 points, each
// { x, z, h } (h: metres above the deck).
export function coasterPath(c) {
    const pts = [], cxm = (c.x0 + c.x1) / 2, czm = (c.z0 + c.z1) / 2, ax = (c.x1 - c.x0) / 2 - 2, az = (c.z1 - c.z0) / 2 - 2;
    for (let i = 0; i < 60; i++) {
        const a = i / 60 * Math.PI * 2;
        const h = 2.2 + 9 * Math.max(0, Math.sin(a * 2 + 0.4)) ** 1.5 + 4.5 * Math.max(0, Math.sin(a + 2.1));
        pts.push({ x: cxm + Math.cos(a) * ax, z: czm + Math.sin(a) * az * (0.75 + 0.25 * Math.cos(a * 2)), h });
    }
    return pts;
}
