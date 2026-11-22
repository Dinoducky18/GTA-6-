// A lot's own axes and the primitives of lots.js in them, for the generators of
// world/districts/. u runs along the road a lot faces, v from that road into the lot
// (the same frame as lots_county.js). Also: what the lot's sides are (road, water, the
// next lot), and the nightlife tag that the night lighting reads.

import { ROAD } from '../plan.js';

// Building flags (b.flags): 1 shop front (buildings.js), 4 nightlife: a club, a bar or a
// hotel with a neon sign; its chunk lists where the sign goes (chunk.nightlife).
export const FLAG = { SHOP: 1, NIGHT: 4 };
const ROAD_W = [18.4, 11.6, 6, 8, 17, 6, 8.4];

export function localTools(G) {
    const { H, minH, box, plain, gable, tree, pad, roadFaces } = G;
    const frame = (r, f) => {
        if (f === 0) return { ox: r.cx, oz: r.z0, ux: 1, uz: 0, vx: 0, vz: 1, L: r.w, Dp: r.d, f };
        if (f === 2) return { ox: r.cx, oz: r.z1, ux: -1, uz: 0, vx: 0, vz: -1, L: r.w, Dp: r.d, f };
        if (f === 1) return { ox: r.x1, oz: r.cz, ux: 0, uz: 1, vx: -1, vz: 0, L: r.d, Dp: r.w, f };
        return { ox: r.x0, oz: r.cz, ux: 0, uz: -1, vx: 1, vz: 0, L: r.d, Dp: r.w, f };
    };
    const wx = (F, u, v) => F.ox + F.ux * u + F.vx * v;
    const wz = (F, u, v) => F.oz + F.uz * u + F.vz * v;
    const sx = (F, a, b) => Math.abs(F.ux) * a + Math.abs(F.vx) * b;
    const sz = (F, a, b) => Math.abs(F.uz) * a + Math.abs(F.vz) * b;
    const yawOut = (F) => Math.atan2(-F.vx, -F.vz);
    const yawAlong = (F) => Math.atan2(F.ux, F.uz);
    const gAt = (F, u, v, a, b) => { const x = wx(F, u, v), z = wz(F, u, v), hw = sx(F, a, b) / 2, hd = sz(F, a, b) / 2; return minH(x - hw, z - hd, x + hw, z + hd); };
    const lbox = (F, u, v, a, b, g, h, style, flags = 0, opt = {}) => box(wx(F, u, v), wz(F, u, v), sx(F, a, b), sz(F, a, b), g, h, style, flags, opt);
    const lplain = (F, u, v, a, b, y, h, color, opt = {}) => plain(wx(F, u, v), y, wz(F, u, v), sx(F, a, b), h, sz(F, a, b), color, opt);
    const lpad = (F, u, v, a, b, layer) => { const x = wx(F, u, v), z = wz(F, u, v), hw = sx(F, a, b) / 2, hd = sz(F, a, b) / 2; pad(x - hw, z - hd, x + hw, z + hd, layer, F.ux !== 0); };
    const lgable = (F, u, v, a, b, y, h, color, alongU) => {
        const ridgeX = alongU ? F.ux !== 0 : F.vx !== 0;
        const w = sx(F, a, b), d = sz(F, a, b);
        gable(wx(F, u, v), wz(F, u, v), ridgeX ? d : w, ridgeX ? w : d, y, h, ridgeX ? Math.PI / 2 : 0, color);
    };
    const ltree = (F, u, v, type, s, collide = true) => tree(wx(F, u, v), wz(F, u, v), type, s, collide);
    const edgeOf = (r, f) => [r.N, r.E, r.S, r.W][f];
    const roadW = (e) => (e ? ROAD_W[e.cls] : 0);
    // the face on the widest road (or -1)
    const bigFace = (r) => { let f = -1, bs = -1; for (const k of roadFaces(r)) { const w = roadW(edgeOf(r, k)); if (w > bs) { bs = w; f = k; } } return f; };
    // the face on the quietest road that is not a highway (or -1)
    const quietFace = (r) => {
        let best = -1, bs = -1;
        for (const f of roadFaces(r)) {
            const e = edgeOf(r, f);
            const sc = e.cls === ROAD.RESID.id ? 5 : e.cls === ROAD.LANE.id ? 4 : e.cls === ROAD.STREET.id ? 3 : e.cls === ROAD.AVENUE.id ? 2 : e.cls === ROAD.HIGHWAY.id ? -1 : 1;
            if (sc > bs) { bs = sc; best = f; }
        }
        return bs < 0 ? -1 : best;
    };
    // the side of a lot that has water beyond it (0 N, 1 E, 2 S, 3 W; -1 none)
    const waterFace = (r, reach = 14) => {
        const t = [[r.cx, r.z0 - reach], [r.x1 + reach, r.cz], [r.cx, r.z1 + reach], [r.x0 - reach, r.cz]];
        let best = -1, bh = 0.4;
        for (let f = 0; f < 4; f++) { const h = H(t[f][0], t[f][1]); if (h < bh) { bh = h; best = f; } }
        return best;
    };
    // the lot's rectangle less what is under water (for a lot on a canal or the shore)
    const dryRect = (r) => {
        const q = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 };
        const dry = (x, z) => H(x, z) > 1.6;
        while (q.x1 - q.x0 > 8 && !(dry(q.x1, r.cz) && dry(q.x1, r.z0 + 2) && dry(q.x1, r.z1 - 2))) q.x1 -= 2;
        while (q.x1 - q.x0 > 8 && !(dry(q.x0, r.cz) && dry(q.x0, r.z0 + 2) && dry(q.x0, r.z1 - 2))) q.x0 += 2;
        while (q.z1 - q.z0 > 8 && !(dry(r.cx, q.z1) && dry(q.x0 + 2, q.z1) && dry(q.x1 - 2, q.z1))) q.z1 -= 2;
        while (q.z1 - q.z0 > 8 && !(dry(r.cx, q.z0) && dry(q.x0 + 2, q.z0) && dry(q.x1 - 2, q.z0))) q.z0 += 2;
        return { ...r, x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1, w: q.x1 - q.x0, d: q.z1 - q.z0, cx: (q.x0 + q.x1) / 2, cz: (q.z0 + q.z1) / 2 };
    };
    // A nightlife tag: the building's flag, and a place for a neon sign on the face f of
    // box b (centred, from y0 up h metres).
    const nightlife = (b, f, y0, h, kind = 'neon') => {
        b.flags |= FLAG.NIGHT;
        const C = G.C, list = C.nightlife || (C.nightlife = []);
        const w = f === 0 || f === 2 ? b.w : b.d;
        const x = f === 1 ? b.x + b.w / 2 + 0.15 : f === 3 ? b.x - b.w / 2 - 0.15 : b.x;
        const z = f === 0 ? b.z - b.d / 2 - 0.15 : f === 2 ? b.z + b.d / 2 + 0.15 : b.z;
        const rot = f === 0 ? Math.PI : f === 2 ? 0 : f === 1 ? Math.PI / 2 : -Math.PI / 2;
        list.push({ x, y: y0, z, rot, w: Math.min(w * 0.8, 14), h, id: b.id, kind });
    };
    return { frame, wx, wz, sx, sz, yawOut, yawAlong, gAt, lbox, lplain, lpad, lgable, ltree, edgeOf, roadW, bigFace, quietFace, waterFace, dryRect, nightlife };
}

// Pick from a list with the lot's random numbers.
export const pick = (rng, list) => list[Math.floor(rng.next() * list.length) % list.length];
