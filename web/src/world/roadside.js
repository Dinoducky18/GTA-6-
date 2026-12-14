// Round 20 (the look): the roadside of the flat suburbs and the open country, placed street by street after
// world/lots.js has built a street's own furniture. Everything goes into the existing instanced fields (props,
// trees, plain boxes, parked cars), so it adds a field per new kind of thing, not a draw call per thing:
//   - wooden utility poles on one side of a road, one per lattice street (about 45 m apart), the whole straight
//     line on the same side, with a span of sagging wires to the next street's pole (PROP.UPOLE, PROP.WIRE)
//   - green highway signs beside the highways outside the city (PROP.HSIGN)
//   - more billboards along the highways through the suburbs and the country
//   - lorries parked on the highway's shoulder now and then
//   - pale ranch fences along the country roads, hedges and palms along the suburban ones
// Placement uses its own hash of the street, never the street's random sequence, so nothing else the street
// places moves (a place still always looks the same).

import { DISTRICTS, ROAD_BY_ID, ROAD } from './plan.js';
import { hash2 } from '../core/rng.js';

// district kinds that have poles along their roads, and how often a line of streets has them
const POLES = { suburb: 0.8, villas: 0.55, village: 0.75, town: 0.7, farm: 0.65, ridge: 0.5, forest: 0.45, woods: 0.45, airfield: 0.6, golf: 0.3, quarry: 0.6, key: 0.85, keytown: 0.6, marina: 0.35, industry: 0.45, foundry: 0.45 };
// the open roadside where highway signs, billboards and parked lorries go
const OPEN = new Set(['suburb', 'villas', 'village', 'town', 'farm', 'ridge', 'forest', 'woods', 'airfield', 'golf', 'quarry', 'key', 'glades', 'industry', 'foundry']);
const COUNTRY = new Set(['farm', 'ridge', 'forest', 'woods', 'airfield', 'quarry']);
const LEAFY = new Set(['suburb', 'villas', 'key', 'keytown', 'village', 'marina']);
const LORRIES = ['semi', 'semi', 'tanker', 'flatbed', 'pete379', 'boxtruck'];      // (round 30: a box truck in a brand's livery now and then)

// the wire span ending at each street's pole, and each street's pole, by street id (the latest built; a region built
// again replaces its entries, so these hold at most one entry per street of the map)
const INCOMING = new Map(), POLE_AT = new Map();

export function makeRoadside(ctx) {
    const { plan, seed, H, prop, tree, plain, parkedCar, sign, signCount, col, PROP, TREE } = ctx;
    const h = (a, b, k) => hash2(a, b, seed * 31 + k);
    const kindOf = (e) => DISTRICTS[e.district] && DISTRICTS[e.district].kind;

    // the pole of a street, or null: a lattice street outside the city whose line has poles here
    const poleOf = (e) => {
        if (!e || e.bridge || e.causeway) return null;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        if (A.gi === undefined || A.gi >= 900 || B.miami || A.miami) return null;
        const kind = kindOf(e), pr = POLES[kind];
        if (!pr) return null;
        const line = e.ew ? A.gj : A.gi, along = e.ew ? A.gi : A.gj;
        // lines come and go in runs of a dozen streets
        if (h(line, Math.floor(along / 12), e.ew ? 101 : 102) > pr) return null;
        const cls = ROAD_BY_ID[e.cls];
        const side = h(line, 7, e.ew ? 103 : 104) < 0.5 ? -1 : 1;
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx;
        const off = side * (cls.width / 2 + cls.walk + (cls.walk > 0 ? 1.4 : 2.4));
        const x = (A.x + B.x) / 2 + rx * off, z = (A.z + B.z) / 2 + rz * off;
        const y = H(x, z);
        if (y < 0.9) return null;
        return { x, z, y, side, dx, dz, rx, rz };
    };

    return function roadside(e) {
        const kind = kindOf(e);
        if (!kind) return;
        const cls = ROAD_BY_ID[e.cls], A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx;
        const gi = A.gi ?? (e.id & 1023), gj = A.gj ?? (e.id >> 10);
        const highway = e.cls === ROAD.HIGHWAY.id;
        // ---- utility poles and the wires on to the next street's pole along the same line
        const P = poleOf(e);
        if (P) {
            // the cross-arm across the line: local +Z towards the road
            const pole = prop(PROP.UPOLE, P.x, P.z, Math.atan2(-P.rx * P.side, -P.rz * P.side), { wires: [] });
            // its wire spans: the one it starts (here) and the one that ends at it (made by the previous street, perhaps
            // in another region: found by this street's id). A pole knocked down takes both with it (world/nearfield.js)
            const inc = INCOMING.get(e.id);
            if (inc) pole.wires.push(inc);
            POLE_AT.set(e.id, pole);
            const nx = e.ew ? plan.edgeAt(B.gi, B.gj, true) : plan.edgeAt(B.gi, B.gj, false);
            const Q = nx && nx.a === e.b ? poleOf(nx) : null;
            if (Q && Q.side === P.side) {
                const len = Math.hypot(Q.x - P.x, Q.z - P.z);
                if (len > 15 && len < 75) {
                    const w = prop(PROP.WIRE, P.x, P.z, Math.atan2(Q.x - P.x, Q.z - P.z), { len, rise: Q.y - P.y });
                    pole.wires.push(w);
                    INCOMING.set(nx.id, w);
                    // (the next pole may already be built: it takes this span too)
                    const q = POLE_AT.get(nx.id);
                    if (q && q.wires.indexOf(w) < 0) q.wires.push(w);
                }
            }
        }
        if (!OPEN.has(kind)) return;
        const startPad = (A.junction ? (e.ew ? A.hx : A.hz) : 0) + 3, endPad = (B.junction ? (e.ew ? B.hx : B.hz) : 0) + 3;
        const usable = e.len - startPad - endPad;
        if (usable < 10) return;
        const at = (s, off) => [A.x + dx * s + rx * off, A.z + dz * s + rz * off];
        const psd = P ? P.side : 0;
        if (highway) {
            // ---- a green sign for the traffic from a (on its right), now and then
            if (h(gi, gj, 111) < 0.07) {
                const [x, z] = at(startPad + usable * 0.35, cls.width / 2 + 3.2);
                const y = H(x, z);
                if (y > 0.9) {
                    const rot = Math.atan2(-dx, -dz);
                    prop(PROP.HSIGN, x, z, rot);
                    const c = Math.cos(rot), sn = Math.sin(rot);
                    for (const px of [-2.2, 2.2]) col({ t: 'circle', x: x + c * px, z: z - sn * px, r: 0.15, y0: y, y1: y + 6 });
                }
            }
            // ---- a billboard on the far side from the poles
            if (h(gi, gj, 112) < 0.06) {
                const side = psd ? -psd : (h(gi, gj, 113) < 0.5 ? -1 : 1);
                const [x, z] = at(startPad + usable * 0.6, side * (cls.width / 2 + 7));
                const y = H(x, z);
                if (y > 1.5) {
                    const face = side > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);
                    prop(PROP.BILLBOARD, x, z, face);
                    const fx = Math.sin(face), fz = Math.cos(face);
                    sign(x + fx * 0.35, y + 7.5, z + fz * 0.35, face, 9, 3.2, Math.floor(h(gi, gj, 114) * signCount));
                }
            }
            // ---- a lorry parked on the shoulder
            if (h(gi, gj, 115) < 0.035) {
                const side = h(gi, gj, 116) < 0.5 ? -1 : 1;
                const [x, z] = at(startPad + usable * 0.5, side * (cls.width / 2 + 3.4));
                if (H(x, z) > 1) parkedCar(x, z, side > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz), LORRIES[Math.floor(h(gi, gj, 117) * LORRIES.length)]);
            }
            return;
        }
        // ---- pale ranch fences along the country roads (the far side from the poles)
        if (COUNTRY.has(kind) && h(gi, gj, 121) < 0.45) {
            const side = psd ? -psd : 1;
            const off = side * (cls.width / 2 + cls.walk + 3.2);
            const [x, z] = at(startPad + usable / 2, off);
            const L = usable - 2;
            const [x0, z0] = at(startPad + 1, off), [x1, z1] = at(e.len - endPad - 1, off);
            const g = Math.min(H(x0, z0), H(x1, z1), H(x, z));
            if (g > 0.9 && Math.abs(H(x0, z0) - H(x1, z1)) < 1.2) plain(x, g - 0.2, z, L, 1.32, 0.12, 0xd9d2c2, { rot: Math.atan2(-dz, dx), collide: true });
        }
        // ---- the suburbs: palms and shrubby palms at the verge, a hedge now and then
        if (LEAFY.has(kind) && cls.walk > 0) {
            for (const side of [-1, 1]) {
                const off = side * (cls.width / 2 + cls.walk + 2.6);
                if (h(gi * 2 + (side > 0 ? 1 : 0), gj, 131) < 0.35) {
                    const n = 1 + Math.floor(h(gi, gj * 2 + (side > 0 ? 1 : 0), 132) * 3);
                    for (let k = 0; k < n; k++) {
                        const s = startPad + usable * (k + 0.5 + (h(gi + k, gj, 133) - 0.5) * 0.5) / n;
                        const [x, z] = at(s, off + side * h(gi, gj + k, 134) * 1.5);
                        const r = h(gi + k, gj + k, 135);
                        tree(x, z, TREE.PALM, 0.75 + r * 0.6);      // (one kind: a second would wake another tree field, more draw calls)
                    }
                } else if (side !== psd && h(gi, gj * 2 + (side > 0 ? 1 : 0), 136) < 0.22) {
                    const L = Math.min(usable - 4, 18);
                    const [x, z] = at(startPad + 2 + L / 2 + h(gi, gj, 137) * Math.max(0, usable - L - 4), off + side * 0.6);
                    const y = H(x, z);
                    if (y > 0.9) plain(x, y - 0.2, z, L, 1.35, 0.9, 0x3d6b35, { rot: Math.atan2(-dz, dx), collide: true });
                }
            }
        }
    };
}

// (for the automated tests, like window.__NH: web/test/r20look.mjs finds its streets by their district's kind)
if (typeof window !== 'undefined') window.__NH_DISTRICTS = DISTRICTS;
