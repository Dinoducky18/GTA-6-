// The counties north of Atlanta (round 21): Cobb, Cherokee with Woodstock, and Gwinnett. They are not surveyed
// maps: they are the city's outer belt on its north side (data/cities/atlanta.js `belt.n.parts`), generated land of
// the game's own suburban, small-town and woodland rules, brought near and carrying the real names. The rules lay
// the streets and most of what stands there (a stadium in the ballpark district, a green in Marietta, a main
// street in Woodstock, a mall and strip centres in Gwinnett); these builders add what makes each the place it is
// named after: the bandstand and the courthouse front on Marietta Square, the ballpark's name and lights,
// Woodstock's depot and the rail line through town with a freight train on it, the lake beyond it, the mall's
// sign and Gwinnett's water tower, and the green county-line signs on the roads that lead there.
import { tools, COL, FAC } from './kit.js';
import { DISTRICTS, GRID } from '../../plan.js';

const dist = (name) => DISTRICTS.find((d) => d.name === name && d.belt);
// the place the rules made in a district (a 'stadium', a 'park', a 'mall' ...), or null
const placeIn = (G, name, d) => (d && G.places.find((p) => p.name === name && p.district === d.id)) || null;
// a green sign beside the road nearest to a spot, facing both ways along it
function signAtRoad(G, lines, x, z, reach = 260) {
    const nr = G.plan.nearestRoad(x, z, reach); if (!nr) return false;
    const a = G.plan.nodes[nr.edge.a], b = G.plan.nodes[nr.edge.b], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    const off = [18.4, 11.6, 6, 8, 17, 6, 8.4][nr.edge.cls] / 2 + 3.2;
    lines.forEach((str, k) => {
        for (const s of [-1, 1]) {
            const T = tools({ G, x: nr.x + s * -uz * off + ux * s * 4, z: nr.z + s * ux * off + uz * s * 4, y: 0, yaw: Math.atan2(ux, uz) });
            T.roadSign(str, 0, 0, s > 0 ? 2 : 0, 3.4 + (lines.length - 1 - k) * 1.5, 0.95);
        }
    });
    return true;
}
// the lattice cell (a lot) a spot lies in
const cellNear = (G, x, z) => G.cellAt(Math.round((x - GRID.x0) / GRID.pitch - 0.5), Math.round((z - GRID.z0) / GRID.pitch - 0.5));
// where a builder put its place (the rules chose the lot): kept beside the hook's own entry, as '<id>_at', for the map and the tests
const built = (G, ctx, x, z) => { G.C.landmarks[(ctx.def.id || ctx.def.build) + '_at'] = { x, z, y: G.H(x, z), name: ctx.def.name, city: true }; };
// keep the rules from building on a lot (it becomes open grass)
const reserve = (G, r) => { if (r && !G.special.has(r.lot)) { G.special.set(r.lot, 'airstrip-part'); return true; } return false; };

export const counties = {
    // Cobb County: the ballpark district at Cumberland. The rules put the stadium; this names and lights it.
    ballpark(ctx) {
        const G = ctx.G, d = dist(ctx.def.district), p = placeIn(G, 'stadium', d) || { x: d.seed[0], z: d.seed[1] };
        const T = tools({ G, x: p.x, z: p.z, y: G.H(p.x, p.z), yaw: 0 }), y = T.Y;
        built(G, ctx, p.x, p.z);
        for (const [a, b] of [[-84, -84], [84, -84], [84, 84], [-84, 84]]) {
            T.cyl(a, y, b, 0.6, 34, 0x8a9098, { kind: 3, collide: true }); T.pbox(a, y + 33, b, 9, 5, 1.2, 0x30343a, { turn: Math.atan2(-a, -b) });
            T.light(a * 0.96, y + 35, b * 0.96, 'flood');
        }
        for (const face of [0, 1, 2, 3]) { const lx = face === 1 ? 96 : face === 3 ? -96 : 0, lz = face === 0 ? 96 : face === 2 ? -96 : 0; T.pbox(lx, y + 9, lz, face % 2 ? 0.5 : 46, 5, face % 2 ? 46 : 0.5, COL.navy); T.text('THE BALLPARK AT CUMBERLAND', lx + (face === 1 ? 0.4 : face === 3 ? -0.4 : 0), y + 11.5, lz + (face === 0 ? 0.4 : face === 2 ? -0.4 : 0), 2.4, face, 1, 44); }
        T.text('HOME OF THE PEACHTREE RAILS', 0, y + 9.9, 96.4, 1.2, 0, 0, 40);
        signAtRoad(G, ['COBB COUNTY', 'CUMBERLAND  BALLPARK'], d.seed[0], d.seed[1] + 420);
        signAtRoad(G, ['I-75 NORTH', 'MARIETTA  KENNESAW'], d.seed[0] - 300, d.seed[1] - 380);
    },

    // Cobb County: Marietta Square. The rules make the green in the middle of the village; here is its bandstand,
    // its fountain, the courthouse front with its clock, and the old theatre's sign across the street.
    mariettaSquare(ctx) {
        const G = ctx.G, d = dist(ctx.def.district), p = placeIn(G, 'park', d) || { x: d.seed[0], z: d.seed[1] };
        const T = tools({ G, x: p.x, z: p.z, y: G.H(p.x, p.z), yaw: 0 }), y = T.Y;
        built(G, ctx, p.x, p.z);
        // the bandstand
        T.cyl(-8, y, 0, 4.6, 0.9, COL.limestone, { kind: 1, collide: true });
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; T.cyl(-8 + Math.cos(a) * 3.9, y + 0.9, Math.sin(a) * 3.9, 0.14, 3.1, COL.white, { kind: 3 }); }
        T.dome(-8, y + 4, 0, 5, 2.4, 0x7a2a22, 5); T.cyl(-8, y + 6.4, 0, 0.1, 1.4, COL.gold, { kind: 3 });
        // the fountain
        T.cyl(9, y, 0, 3.6, 0.6, COL.granite, { kind: 1, collide: true }); T.water(9, 0, 6.4, 6.4, y + 0.66, true);
        T.cyl(9, y + 0.6, 0, 0.5, 2.4, COL.granite, { kind: 1 }); T.cyl(9, y + 3, 0, 1.3, 0.3, COL.granite, { kind: 1 });
        for (const [a, b] of [[-16, -14], [16, -14], [-16, 14], [16, 14], [0, -16], [0, 16]]) T.lamp(a, b, 4.5);
        T.text('MARIETTA SQUARE', 0, y + 2.6, 17.5, 0.9, 0, 2); T.text('MARIETTA SQUARE', 0, y + 2.6, -17.5, 0.9, 2, 2);
        // the courthouse on the lot east of the green, the theatre on the lot west (lots the rules then leave alone)
        const east = cellNear(G, p.x + 2 * GRID.pitch + 6, p.z), west = cellNear(G, p.x - 2 * GRID.pitch - 6, p.z);
        if (reserve(G, east)) {
            const E = tools({ G, x: east.cx, z: east.cz, y: G.H(east.cx, east.cz), yaw: -Math.PI / 2 }), ey = E.Y;
            E.fbox(0, -2, 28.8, 21.6, ey, 13.2, FAC.BRICK_RED, { tint: 1.05, name: 'Cobb County Courthouse' });
            for (let k = 0; k < 4; k++) E.cyl(-7.5 + k * 5, ey, 10.6, 0.6, 10.4, COL.white, { kind: 1, collide: true });
            E.pbox(0, ey + 10.4, 10.2, 19, 1, 3.4, COL.white); G.gable(...E.at(0, 10.2), 19, 3.4, ey + 11.4, 3, E.yaw, COL.white);
            E.fbox(0, -2, 7.2, 7.2, ey + 13.2, 7.2, FAC.BRICK_RED, { collide: false }); E.dome(0, ey + 20.4, -2, 4, 3.4, COL.copper, 5);
            E.pbox(0, ey + 15.2, 1.75, 2.6, 2.6, 0.2, COL.white); E.light(0, ey + 25, -2, 'flood');
            E.text('COBB COUNTY COURTHOUSE', 0, ey + 9.3, 12.1, 0.8, 0, 1, 18);
        }
        if (reserve(G, west)) {
            const W = tools({ G, x: west.cx, z: west.cz, y: G.H(west.cx, west.cz), yaw: Math.PI / 2 }), wy = W.Y;
            W.fbox(0, -2, 25.2, 24, wy, 10.8, FAC.BRICK_BROWN, { tint: 1.15, flags: 1, name: 'The Strand' });
            W.pbox(0, wy + 4.3, 12, 12, 1.6, 4.4, 0x2a1a14); W.text('THE STRAND', 0, wy + 5.1, 14.3, 1.1, 0, 1, 11);
            W.pbox(8, wy + 6, 10.6, 1, 9, 1.6, 0x8a1a1a);
            for (let k = 0; k < 3; k++) W.light(-4 + k * 4, wy + 4.2, 13, 'lamp', { gy: wy });
        }
        signAtRoad(G, ['COBB COUNTY', 'MARIETTA  TOWN SQUARE'], d.seed[0] + 60, d.seed[1] + 520);
    },

    // Cherokee County: Woodstock. A rail line through the town beside Main Street (a level crossing at every
    // street), the old depot with its platform, a freight train standing on the line.
    woodstock(ctx) {
        const G = ctx.G, d = dist(ctx.def.district), sx = d.seed[0], sz = d.seed[1];
        // a row of lots across the town, a block south of its middle, kept clear for the line
        const j = Math.round((sz + 100 - GRID.z0) / GRID.pitch - 0.5), i0 = Math.round((sx - GRID.x0) / GRID.pitch - 0.5);
        const row = [];
        for (let di = -14; di <= 14; di++) { const r = G.cellAt(i0 + di, j); if (r && r.d0 === d.id && reserve(G, r)) row.push(r); }
        if (row.length < 4) throw new Error('no room for the rail line');
        const lineZ = (r) => r.cz;
        let cars = 0;
        for (const r of row) {
            const z = lineZ(r), g0 = G.H(r.cx, z);
            G.ground(r.x0, r.z0, r.x1, r.z1, 'gravel');
            const n = Math.max(2, Math.round((r.x1 - r.x0) / 8)), seg = (r.x1 - r.x0) / n;
            for (let k = 0; k < n; k++) {
                const x = r.x0 + (k + 0.5) * seg, g = G.H(x, z);
                G.plain(x, g - 0.2, z, seg + 0.3, 0.42, 3.6, COL.track, { asIs: true });
                for (const e of [-0.72, 0.72]) G.plain(x, g + 0.22, z + e, seg + 0.3, 0.16, 0.12, COL.rail, { asIs: true });
            }
            // crossbucks where the line leaves the lot towards a street
            for (const [has, ex] of [[r.W, r.x0 - 2.5], [r.E, r.x1 + 2.5]]) if (has) { G.cyl(ex, G.H(ex, z - 4.5), z - 4.5, 0.09, 3.6, COL.white, { collide: false, kind: 3 }); G.plain(ex, G.H(ex, z - 4.5) + 2.9, z - 4.5, 0.08, 0.22, 1.5, COL.white, { rot: 0.6, asIs: true }); G.plain(ex, G.H(ex, z - 4.5) + 2.9, z - 4.5, 0.08, 0.22, 1.5, COL.white, { rot: -0.6, asIs: true }); }
            // the freight train: a locomotive and boxcars on the lots east of the depot
            if (r.cx > sx + 60 && cars < 5 && r.x1 - r.x0 > 26) {
                const T = tools({ G, x: r.cx, z, y: g0, yaw: 0 }), y = g0 + 0.38, loco = cars === 0;
                T.pbox(0, y + 0.9, 0, loco ? 19 : 16.5, loco ? 3.4 : 3.2, 3, loco ? 0x1c3a2a : [0x7a3a2a, 0x3a4a6a, 0x8a7a3a, 0x5a5a5e][cars % 4], { collide: true });
                T.pbox(0, y + 0.3, 0, loco ? 18 : 15.5, 0.6, 2.2, 0x1a1a1c);
                if (loco) { T.pbox(6.2, y + 4.3, 0, 4.4, 1.1, 2.9, 0x1c3a2a); T.pbox(-2, y + 4.3, 0, 11, 0.3, 1.6, 0xd8b020); T.light(9.6, y + 3.2, 0, 'lamp', { gy: g0 }); }
                cars++;
            }
        }
        // the depot on the lot north of the line nearest the town's middle
        const dep = G.cellAt(i0, j - 1);
        if (dep && reserve(G, dep)) {
            const T = tools({ G, x: dep.cx, z: dep.cz, y: G.H(dep.cx, dep.cz), yaw: 0 }), y = T.Y;
            built(G, ctx, dep.cx, dep.cz);
            T.fbox(0, 2, 25.6, 9, y + 0.6, 4.4, FAC.WOOD, { tint: 1.1, name: 'Woodstock Depot', bury: 1 });
            G.gable(...T.at(0, 2), 30, 13, y + 5, 3.2, 0, 0x5a3a2a);
            T.pbox(0, y, 9.5, 34, 0.7, 5, 0xb8b0a0, { collide: true });
            for (let k = 0; k < 5; k++) T.cyl(-13 + k * 6.5, y + 0.7, 11.2, 0.12, 3.6, 0x3a2a20, { kind: 3 });
            T.pbox(0, y + 4.3, 9.6, 34, 0.2, 5.2, 0x5a3a2a);
            T.text('WOODSTOCK', 0, y + 3.9, 6.6, 1.0, 0, 1, 14); T.text('WOODSTOCK', -12.9, y + 3.6, 2, 0.7, 3, 1, 7); T.text('WOODSTOCK', 12.9, y + 3.6, 2, 0.7, 1, 1, 7);
            for (const a of [-14, 14]) T.lamp(a, 11.4, 4.2);
        }
        signAtRoad(G, ['CHEROKEE COUNTY', 'WOODSTOCK  MAIN STREET'], sx, sz + 560);
        signAtRoad(G, ['I-575 NORTH', 'WOODSTOCK  LAKE ALLATOONA'], sx - 520, sz + 300);
    },

    // Cherokee County: the lake beyond Woodstock, in a level hollow among the pines; a boat ramp and a dock
    allatoona(ctx) {
        const G = ctx.G, T = tools(ctx), y = T.Y, R = ctx.def.flat || 130;
        // the lots under and round the water are left open
        for (let dz = -R - 40; dz <= R + 40; dz += GRID.pitch) for (let dx = -R - 40; dx <= R + 40; dx += GRID.pitch) if (dx * dx + dz * dz < (R + 30) ** 2) reserve(G, cellNear(G, T.X + dx, T.Z + dz));
        const wy = y + 1.5;
        T.water(0, 0, R * 1.86, R * 1.5, wy, true); T.water(-R * 0.42, R * 0.22, R * 1.1, R * 1.0, wy, true); T.water(R * 0.4, -R * 0.2, R * 1.15, R * 0.95, wy, true);
        // the dock and the ramp on the south shore
        T.pbox(-20, y + 1.7, R * 0.72, 3.2, 0.3, 30, COL.wood); T.pbox(-20, y + 1.7, R * 0.72 - 13, 12, 0.3, 3.2, COL.wood);
        for (let k = 0; k < 6; k++) T.cyl(-21.5 + (k % 2) * 3, y, R * 0.72 - 12 + (k >> 1) * 11, 0.16, 2.2, 0x4a3a2a, { kind: 3 });
        T.pbox(24, y + 1.2, R * 0.78, 9, 0.5, 26, COL.concrete);
        T.fbox(48, R * 0.86 + 12, 12.8, 9, y + 2.2, 3.6, FAC.WOOD, { name: 'Allatoona Bait & Boats', flags: 1, bury: 2 });
        T.text('BAIT  BOATS  ICE', 48, y + 6.6, R * 0.86 + 16.7, 0.8, 0, 0);
        for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, rr = R + 14 + (k % 3) * 9; T.tree(Math.cos(a) * rr, Math.sin(a) * rr * 0.86, G.TREE.PINE, 1.2 + (k % 4) * 0.2); }
        T.lamp(-26, R * 0.86, 5); T.lamp(34, R * 0.9, 5);
        signAtRoad(G, ['LAKE ALLATOONA', 'BOAT RAMP  DAY USE'], T.X, T.Z + R + 60, 420);
        // (a boat for the taking at the dock, where the game's boats are listed)
        if (G.C.spots && G.C.spots.boats) { const [bx, bz] = T.at(-14, R * 0.72 - 6); G.C.spots.boats.push({ x: bx, z: bz, kind: 0, y: wy }); }
    },

    // Gwinnett County: the big mall (the rules build it); its tall sign on the highway side, the county's water
    // tower, the county-line signs
    gwinnett(ctx) {
        // (an inland county: the one-off places the rules keep for a coast, a lighthouse or a boat house, become parks)
        for (const q of G.places) if ((q.name === 'lighthouse' || q.name === 'boathouse') && G.special.get(q.lot) === q.name) { G.special.set(q.lot, 'park'); q.name = 'park'; }
        // (the rules give a mall to every third suburb: whichever of Gwinnett's three has it is where the sign goes)
        const G = ctx.G, d = dist(ctx.def.district), p = placeIn(G, 'mall', d) || placeIn(G, 'mall', dist('Norcross')) || placeIn(G, 'mall', dist('Lawrenceville')) || { x: d.seed[0] + 300, z: d.seed[1] - 100 };
        const T = tools({ G, x: p.x, z: p.z, y: G.H(p.x, p.z), yaw: 0 }), y = T.Y;
        built(G, ctx, p.x, p.z);
        // the pylon sign
        // the pylon sign: on the verge of the nearest road, on the mall's side of it
        const nr = G.plan.nearestRoad(p.x, p.z, 300), nd = nr ? Math.hypot(p.x - nr.x, p.z - nr.z) || 1 : 1, off = nr ? [18.4, 11.6, 6, 8, 17, 6, 8.4][nr.edge.cls] / 2 + 5 : 0;
        const sxz = nr ? [nr.x - p.x + (p.x - nr.x) / nd * off, nr.z - p.z + (p.z - nr.z) / nd * off] : [0, 90];
        for (const e of [-1, 1]) T.cyl(sxz[0] + e * 3, y, sxz[1], 0.4, 17, 0x8a9098, { kind: 3, collide: true });
        T.pbox(sxz[0], y + 11.5, sxz[1], 11, 5.5, 0.9, 0x1c3a6a);
        T.text('GWINNETT PLACE', sxz[0], y + 15, sxz[1] + 0.5, 1.5, 0, 1, 10); T.text('GWINNETT PLACE', sxz[0], y + 15, sxz[1] - 0.5, 1.5, 2, 1, 10);
        T.text('MALL  CINEMA  FOOD COURT', sxz[0], y + 12.9, sxz[1] + 0.5, 0.7, 0, 0, 10); T.text('MALL  CINEMA  FOOD COURT', sxz[0], y + 12.9, sxz[1] - 0.5, 0.7, 2, 0, 10);
        T.light(sxz[0], y + 17.6, sxz[1], 'flood');
        // the water tower, on a lot of its own north of the mall
        const lot = cellNear(G, d.seed[0] - 250, d.seed[1] - 330);
        if (reserve(G, lot)) {
            const W = tools({ G, x: lot.cx, z: lot.cz, y: G.H(lot.cx, lot.cz), yaw: 0 }), wy = W.Y;
            W.cyl(0, wy, 0, 1.6, 30, COL.white, { collide: true });
            for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; W.cyl(Math.cos(a) * 6, wy, Math.sin(a) * 6, 0.35, 30, COL.white, { kind: 3 }); }
            W.cyl(0, wy + 30, 0, 9, 9, 0xe6ecf0); W.dome(0, wy + 39, 0, 9, 3.4, 0xe6ecf0, 5);
            for (const f of [0, 1, 2, 3]) W.text('GWINNETT', [0, 9.1, 0, -9.1][f], wy + 34.5, [9.1, 0, -9.1, 0][f], 2.2, f, 1, 13);
            W.light(0, wy + 43, 0, 'beacon');
        }
        signAtRoad(G, ['GWINNETT COUNTY', 'DULUTH  GWINNETT PLACE'], d.seed[0] - 200, d.seed[1] + 480);
        const nor = dist('Norcross'); if (nor) signAtRoad(G, ['I-85 NORTH', 'NORCROSS  DULUTH  LAWRENCEVILLE'], nor.seed[0], nor.seed[1] + 380);
    },
};
