// The look of Los Angeles beyond its landmarks (round 21): things put by rule over the whole city once, as the
// static content is made, with the world's own primitives.
//   billboards   along the avenues of Hollywood, Koreatown, Mid-Wilshire and Downtown, on the land behind the
//                pavement where no building stands, facing the traffic
//   murals       on the blank street walls of low warehouses and shops in the Arts District, Echo Park, Boyle
//                Heights and the other old and industrial districts: a patchwork of painted panels, each wall its own
//   scrub        low dry oaks scattered over the golden hills of Griffith Park, Mount Lee and Elysian Park
// Nothing is a coordinate: every piece is found from the map (a kind of road, a kind of district, a wall, a slope).
import { DISTRICTS } from '../../plan.js';

const hsh = (i, k) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const HALF = [18.4, 11.6, 6, 8, 17, 6, 8.4];
const PAINTS = [0xd8482c, 0xe8a020, 0x1e8a8a, 0x2a4a9a, 0xd85a8a, 0x6a2a8a, 0xf0d060, 0x2a8a4a, 0xf2ece0, 0x18181c, 0xe87840, 0x4ab0d8];

export function dress(G) {
    const plan = G.plan, M = plan.miami; if (!M || !M.data || !M.data.bld) return { billboards: 0, murals: 0, scrub: 0 };
    const B = M.data.bld;
    const kinds = (x, z) => { const d = plan.district(x, z), D = DISTRICTS[d]; return D ? D.kind : ''; };
    // the map's buildings on a coarse grid: is a spot inside one (with a margin)?
    const GS = 48, grid = new Map();
    for (let i = 0; i < B.n; i++) {
        if (B.h[i] <= 0) continue;
        const r = Math.hypot(B.w[i], B.d[i]) / 2, x = M.x0 + B.x[i], z = M.z0 + B.z[i];
        for (let a = Math.floor((x - r) / GS); a <= Math.floor((x + r) / GS); a++) for (let b = Math.floor((z - r) / GS); b <= Math.floor((z + r) / GS); b++) { const k = a * 4096 + b; (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    }
    const built = (x, z, m) => {
        for (const i of grid.get(Math.floor(x / GS) * 4096 + Math.floor(z / GS)) || []) {
            const dx = x - M.x0 - B.x[i], dz = z - M.z0 - B.z[i], c = Math.cos(B.rot[i]), s = Math.sin(B.rot[i]);
            if (Math.abs(dx * c + dz * s) < B.w[i] / 2 + m && Math.abs(-dx * s + dz * c) < B.d[i] / 2 + m) return true;
        }
        return false;
    };
    const out = { billboards: 0, murals: 0, scrub: 0 };

    // ---- billboards
    const BB = new Set(['deco', 'midtown', 'towers', 'old', 'blocks']);
    for (let k = M.edgeBase; k < plan.edges.length; k++) {
        const e = plan.edges[k]; if (!e || e.cls !== 0 || e.bridge || e.len < 70 || hsh(k, 1) > 0.5) continue;
        const A = plan.nodes[e.a], Bn = plan.nodes[e.b], rx = (Bn.x - A.x) / e.len, rz = (Bn.z - A.z) / e.len;
        const side = hsh(k, 2) < 0.5 ? -1 : 1, mx = (A.x + Bn.x) / 2, mz = (A.z + Bn.z) / 2;
        const x = mx - rz * side * (HALF[0] / 2 + 5.2), z = mz + rx * side * (HALF[0] / 2 + 5.2);
        if (!BB.has(kinds(x, z)) || G.H(x, z) < 1.5 || G.isOcc(x, z) || built(x, z, 2.5)) continue;
        const nr = plan.nearestRoad(x, z, 12); if (nr && nr.edge !== e && nr.dist < 8) continue;
        const face = side > 0 ? Math.atan2(-rx, -rz) : Math.atan2(rx, rz);
        G.prop(G.PROP.BILLBOARD, x, z, face);
        G.sign(x + Math.sin(face) * 0.35, G.H(x, z) + 7.5, z + Math.cos(face) * 0.35, face, 9, 3.2, G.shopSign());
        G.mark(x - 1, z - 1, x + 1, z + 1, 2);
        out.billboards++;
    }

    // ---- murals: on the wall of a low, wide building that faces a street
    const MU = new Set(['foundry', 'industry', 'old', 'blocks']);
    for (let i = 0; i < B.n && out.murals < 140; i++) {
        const h = B.h[i]; if (h < 5.5 || h > 15 || hsh(i, 11) > 0.045) continue;
        if (Math.max(B.w[i], B.d[i]) < 16 || Math.min(B.w[i], B.d[i]) < 8) continue;
        // (round 22: on the wall as it is built: the box trimmed back from the street and its neighbours, world/tidy.js; none on a building left out)
        const fit = plan.tidy ? plan.tidy.fit(i) : null; if (plan.tidy && !fit) continue;
        const w = fit ? fit.w : B.w[i], d = fit ? fit.d : B.d[i]; if (Math.max(w, d) < 16 || Math.min(w, d) < 8) continue;
        const x = fit ? fit.x : M.x0 + B.x[i], z = fit ? fit.z : M.z0 + B.z[i];
        if (!MU.has(kinds(x, z))) continue;
        const nr = plan.nearestRoad(x, z, 60); if (!nr) continue;
        const c = Math.cos(B.rot[i]), s = Math.sin(B.rot[i]);
        const lx = (nr.x - x) * c + (nr.z - z) * s, lz = -(nr.x - x) * s + (nr.z - z) * c;
        // the long wall nearest the street
        const onX = w >= d;            // the long side runs along the box's own x
        const sgn = (onX ? lz : lx) >= 0 ? 1 : -1, wallLen = onX ? w : d, off = (onX ? d : w) / 2 + 0.08;
        const nx = onX ? -s * sgn : c * sgn, nz = onX ? c * sgn : s * sgn;           // out of the wall
        const tx = onX ? c : -s, tz = onX ? s : c;                                   // along it
        const cx = x + nx * off, cz = z + nz * off;
        if (built(cx + nx * 1.5, cz + nz * 1.5, 0.2)) continue;
        const g = G.H(cx, cz), cols = Math.min(8, Math.floor((wallLen - 2) / 2.2)), rows = Math.min(3, Math.floor((h - 1.6) / 1.9));
        if (cols < 4 || rows < 2) continue;
        const rot = -B.rot[i] + (onX ? 0 : Math.PI / 2), p0 = Math.floor(hsh(i, 12) * PAINTS.length), st = 1 + Math.floor(hsh(i, 13) * 4);
        for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
            const t = (a - (cols - 1) / 2) * 2.2, col = PAINTS[(p0 + ((a * st + b * (st + 1) + ((a ^ b) & 1) * 3) % 5)) % PAINTS.length];
            G.plain(cx + tx * t, g + 1.2 + b * 1.9, cz + tz * t, 2.2, 1.9, 0.1, col, { rot, asIs: true });
        }
        out.murals++;
    }

    // ---- scrub on the dry hills
    const HILL = new Set(['civic', 'woods', 'villas']);
    const S = 56;
    for (let gz = Math.ceil(M.z0 / S); gz * S < M.z0 + M.h; gz++) for (let gx = Math.ceil(M.x0 / S); gx * S < M.x0 + M.w; gx++) {
        const r = hsh(gx * 7919 + gz, 21); if (r > 0.55) continue;
        const x = gx * S + (hsh(gx * 7919 + gz, 22) - 0.5) * S * 0.9, z = gz * S + (hsh(gx * 7919 + gz, 23) - 0.5) * S * 0.9;
        const y = G.H(x, z); if (y < 22) continue;
        if (!HILL.has(kinds(x, z)) || G.isOcc(x, z) || built(x, z, 3)) continue;
        const nr = plan.nearestRoad(x, z, 14); if (nr && nr.dist < 10) continue;
        G.tree(x, z, r < 0.12 ? G.TREE.CYPRESS : G.TREE.LIVEOAK, 0.32 + hsh(gx * 7919 + gz, 24) * 0.4, false);
        out.scrub++;
    }
    return out;
}
