// What the round 30 designs share (web/tools/city/synth.mjs): the lots of each kind of district and a few helpers.
// A lot rule: { w: [min, max] frontage, d: [min, max] depth, setback, gap, tags(r, x, z, w, d) -> map tags or null }.

const lv = (a, b, r) => Math.round(a + (b - a) * r);
const pickR = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// the standard lots by district kind; `o` overrides any of them for one city ({ towers: { ... } })
export function lotRules(o = {}) {
    const R = {
        towers: { w: [26, 48], d: [28, 44], setback: 1, gap: 0.6, infill: true, tags: (r, x, z, w, d, near = 1) => {
            const t = r * r;
            const h = t < 0.07 * near ? 160 + 260 * (t / (0.07 * near)) : r < 0.5 ? 50 + 120 * r : 22 + 40 * r;
            return { building: pickR(['office', 'office', 'office', 'commercial', 'hotel', 'apartments'], (r * 97) % 1), height: h.toFixed(0) };
        } },
        midtown: { w: [18, 38], d: [22, 38], setback: 1.5, gap: 0.6, infill: true, tags: (r) => ({ building: pickR(['office', 'apartments', 'commercial', 'apartments', 'hotel'], (r * 53) % 1), 'building:levels': String(r < 0.15 ? lv(14, 30, r / 0.15) : lv(4, 12, r)) }) },
        old: { w: [7, 13], d: [16, 24], setback: 0.5, gap: 0, infill: true, tags: (r) => ({ building: r < 0.55 ? 'commercial' : 'apartments', 'building:levels': String(lv(2, 4, r)) }) },
        blocks: { w: [8, 12], d: [15, 21], setback: 3, gap: 1.6, tags: (r) => ({ building: r < 0.85 ? 'apartments' : 'commercial', 'building:levels': String(lv(2, 4, r)) }) },
        villas: { w: [9, 13], d: [12, 17], setback: 5, gap: 3, tags: (r) => ({ building: 'house', 'building:levels': String(r < 0.6 ? 2 : r < 0.9 ? 1 : 3) }) },
        foundry: { w: [24, 52], d: [24, 46], setback: 1, gap: 1, infill: true, tags: (r) => ({ building: r < 0.6 ? 'warehouse' : r < 0.85 ? 'commercial' : 'apartments', 'building:levels': String(lv(3, 8, r)) }) },
        industry: { w: [36, 84], d: [30, 64], setback: 6, gap: 6, tags: (r) => ({ building: r < 0.7 ? 'industrial' : 'warehouse', 'building:levels': String(r < 0.8 ? 1 : 2) }) },
        port: { w: [40, 90], d: [30, 60], setback: 8, gap: 8, tags: (r) => ({ building: 'warehouse', 'building:levels': String(r < 0.8 ? 1 : 2) }) },
        // (museums, schools, halls, a church: big and low, far apart, with lawns between)
        civic: { w: [24, 52], d: [22, 44], setback: 8, gap: 14, tags: (r) => (r < 0.5 ? { building: ['civic', 'school', 'public', 'church', 'university'][Math.floor(r * 10)], 'building:levels': String(2 + Math.floor(r * 6)) } : null) },
        suburb: { w: [11, 15], d: [12, 16], setback: 7, gap: 5, tags: () => ({ building: 'house', 'building:levels': '1' }) },
    };
    for (const k of Object.keys(o)) R[k] = o[k] && R[k] ? { ...R[k], ...o[k] } : o[k];
    return R;
}

// the build rule from the district kinds: the district at the lot (S.district), its kind's lot, a chance of a gap
export function byDistrict(S, rules, extra = {}) {
    return (x, z, hw, r) => {
        if (S.isWater(x, z)) return null;
        const d = S.district(x, z); if (!d) return null;
        const k = (extra.kind && extra.kind(d, x, z)) || d.lot || d.kind;
        const rule = rules[k];
        if (!rule) return null;
        if (extra.skip && extra.skip(d, x, z, r)) return null;
        return extra.rule ? extra.rule(d, rule, x, z) : rule;
    };
}

// a polyline of the line x = f(z) from z0 to z1 every step
export const lineZ = (f, z0, z1, step = 60) => { const out = []; for (let z = z0; z < z1; z += step) out.push([f(z), z]); out.push([f(z1), z1]); return out; };
export const lineX = (f, x0, x1, step = 60) => { const out = []; for (let x = x0; x < x1; x += step) out.push([x, f(x)]); out.push([x1, f(x1)]); return out; };
// a piecewise-linear function through [[t, v], ...]
export const pw = (pts) => (t) => { if (t <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (t <= pts[k][0]) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; return va + (vb - va) * (t - a) / (b - a); } return pts[pts.length - 1][1]; };
// a rectangle as a polygon
export const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// a circle-ish polygon
export const disc = (x, z, r, n = 20) => Array.from({ length: n }, (_, k) => [x + r * Math.cos(k / n * 2 * Math.PI), z + r * Math.sin(k / n * 2 * Math.PI)]);
// a smooth bump for hills: height h at (x, z), falling to nothing at radius r
export const hill = (x, z, r, h) => (px, pz) => { const d = Math.hypot(px - x, pz - z) / r; return d >= 1 ? 0 : h * (1 - d * d) * (1 - d * d); };
// named places spread over the districts of given kinds: n of them with names from a list
export function spread(S, n, kinds, seed, make) {
    const ds = S.districts.filter((d) => kinds.includes(d.kind));
    if (!ds.length) return;
    for (let i = 0; i < n; i++) {
        const d = ds[i % ds.length], seeds = [[d.lat, d.lon], ...(d.more || [])], sd = seeds[Math.floor(S.rnd(seed, i, 3) * seeds.length)];
        const [x, z] = S.xz(sd[0], sd[1]);
        const a = S.rnd(seed, i, 1) * Math.PI * 2, r = 60 + 340 * S.rnd(seed, i, 2);
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (px < 50 || pz < 50 || px > S.W - 50 || pz > S.H - 50 || S.isWater(px, pz)) continue;
        S.poi(px, pz, make(i, d));
    }
}
