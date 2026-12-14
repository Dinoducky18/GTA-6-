// New Orleans' street fabric (round 30): what makes a block of the old quarter look like itself, set by rule on the right
// kinds of building and district, and the tombs of the cemeteries.
//
//   balconies   cast-iron balconies along the street front of the two-, three- and four-storey houses of the French
//               Quarter and the Marigny (and of some in the other old districts): a floor on brackets at every storey
//               above the first, a railing of bars with a lace band under the top rail; drawn as pieces of the building
//               kit (world/kit/: one shared mesh, near the camera only, inside the kit's triangle budget; no new
//               material, texture or draw call), turned with their building like every kit piece (kit/rules.js put())
//   galleries   on the shops of the corners, the balcony of the second storey is a deep gallery over the pavement on
//               slim iron posts (only where the pavement in front is wide enough for the posts to stand clear of the road)
//   tombs       the cities of the dead: rows of white tombs above the ground, family tombs with pitched tops, vaults with a
//               cornice, a cross or an obelisk on a plinth, filling the ground the map marks as cemetery (its land class),
//               clear of the streets that cross it, with walks between the rows
//
// Plain data and plain arithmetic: node.js runs it too (the tests). Nothing here imports three.js.
import { addPiece, KIT_EXTRA } from '../../kit/names.js';
import { KIT_CITY } from '../../kit/rules.js';
import { FAC } from '../../styles.js';
import { frontFace } from '../../interiors/layout.js';
import { CITY } from '../../../core/city.js';
import { DISTRICTS, ROAD_BY_ID } from '../../plan.js';
import { LC } from '../../miami/region.js';

// ---------------------------------------------------------------- the pieces (kit space: x along the wall, y up, z out)
// (the block mesher of New York's fabric: each block's corners in the order of a box, a colour (linear) and material
// numbers [roughness, metalness, glow, tint mask] on every vertex)
const FACES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
function mesher() {
    const pos = [], nrm = [], col = [], mat = [];
    const tri = (a, b, c, rgb, m) => {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
        nx /= l; ny /= l; nz /= l;
        for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); col.push(rgb[0], rgb[1], rgb[2]); mat.push(m[0], m[1], m[2], m[3]); }
    };
    const block = (P, rgb, m, skipBottom = true) => {
        FACES.forEach((f, i) => {
            if (skipBottom && i === 2) return;
            tri(P[f[0]], P[f[2]], P[f[1]], rgb, m); tri(P[f[0]], P[f[3]], P[f[2]], rgb, m);
        });
    };
    const box = (x0, y0, z0, x1, y1, z1, rgb, m, skipBottom) => block([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], rgb, m, skipBottom);
    const done = () => ({ n: pos.length / 3, pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), mat: new Float32Array(mat) });
    return { box, done };
}
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const IRON = lin(0x1c1f1e), IRON_G = lin(0x22302a), FLOOR = lin(0x5a4a3c), M_IRON = [0.5, 0.75, 0, 0], M_WOOD = [0.85, 0, 0, 0];

// the sizes the rules need
export const BALC = { bay: 3.0, out: 1.25, rail: 1.05 };
export const GAL = { out: 2.5 };

// one bay of balcony: the floor on two brackets, the railing (posts, top and bottom rails, bars, a lace band)
function balconyPiece(out, posts) {
    const g = mesher(), B = BALC.bay / 2, O = out, R = BALC.rail;
    g.box(-B, -0.16, 0.02, B, 0, O, FLOOR, M_WOOD, false);
    g.box(-B, -0.2, O - 0.06, B, -0.04, O + 0.02, IRON, M_IRON, false);
    if (!posts) for (const x of [-B + 0.3, B - 0.3]) { g.box(x - 0.04, -0.6, 0.02, x + 0.04, -0.16, 0.3, IRON, M_IRON); g.box(x - 0.04, -0.3, 0.02, x + 0.04, -0.16, O * 0.8, IRON, M_IRON); }
    // the railing at the outer edge and the two short returns to the wall
    g.box(-B, R - 0.05, O - 0.06, B, R, O, IRON, M_IRON, false);
    g.box(-B, 0, O - 0.05, B, 0.06, O - 0.01, IRON, M_IRON, false);
    g.box(-B, R - 0.28, O - 0.045, B, R - 0.16, O - 0.015, IRON_G, M_IRON, false);
    for (let k = 0; k < 10; k++) { const x = -B + 0.15 + k * (BALC.bay - 0.3) / 9; g.box(x - 0.015, 0.06, O - 0.045, x + 0.015, R - 0.05, O - 0.015, IRON, M_IRON, false); }
    for (const x of [-B, B - 0.04]) g.box(x, 0, 0.02, x + 0.04, R, O, IRON, M_IRON, false);
    // (a gallery: a roof board over it, the next floor's gallery, is the piece above; its posts are their own piece)
    return g.done();
}
// a gallery's post: one storey of slim iron column with a little capital (scaled to the storey)
function postPiece() {
    const g = mesher();
    g.box(-0.06, 0, -0.06, 0.06, 1, 0.06, IRON, M_IRON);
    g.box(-0.11, 0, -0.11, 0.11, 0.04, 0.11, IRON, M_IRON);
    g.box(-0.1, 0.95, -0.1, 0.1, 1, 0.1, IRON, M_IRON);
    return g.done();
}

export const NP = {};
function register(name, l0) { NP[name] = addPiece(name); KIT_EXTRA.set(name, [l0, l0]); }
register('nolaBalcony', balconyPiece(BALC.out, false));
register('nolaGallery', balconyPiece(GAL.out, true));
register('nolaPost', postPiece());

// ---------------------------------------------------------------- what each building gets
// The chunk (below) marks a building with b.nola: { balc: true, gal: true } once it knows its district and the room in
// front of it; the kit's rule then puts the pieces on the face its door is on.
function nolaKit(b, front, s, out, put) {
    const no = b.nola;
    if (!no) return;
    const Hh = b.h - b.bury, W = front === 0 || front === 2 ? b.w : b.d, fh = s.floorH || 3.4;
    const n = Math.max(1, Math.round((W - 0.6) / BALC.bay)), bay = (W - 0.6) / n, sx = bay / BALC.bay;
    for (let k = 1; k * fh + BALC.rail + 0.4 < Hh; k++) {
        const y = k * fh + 0.05, gal = no.gal && k <= 2;
        for (let i = 0; i < n; i++) { const o = put(out, b, front, 0.3 + (i + 0.5) * bay, y, 0, gal ? NP.nolaGallery : NP.nolaBalcony, sx, 1, 1, null); o.nola = gal ? 'gallery' : 'balcony'; }
        if (gal && k === 1) for (let i = 0; i <= n; i++) { const o = put(out, b, front, 0.3 + i * bay, 0, GAL.out - 0.08, NP.nolaPost, 1, y, 1, null); o.nola = 'post'; }
        if (gal && k === 2) for (let i = 0; i <= n; i++) { const o = put(out, b, front, 0.3 + i * bay, fh + 0.05, GAL.out - 0.08, NP.nolaPost, 1, fh, 1, null); o.nola = 'post'; }
    }
}
// (every city's module is loaded whichever city is played: the rule is New Orleans' only when New Orleans is played)
if (CITY === 'neworleans') KIT_CITY.after = nolaKit;

// the districts where (almost) every old house has its balconies; elsewhere in the old districts some do
const QUARTER = new Set(['French Quarter', 'Faubourg Marigny']);
const BALC_STYLES = new Set([FAC.STUCCO, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.HOTEL, FAC.DECO, FAC.MODERN, FAC.HOUSE]);
const ROAD_W = ROAD_BY_ID.map((c) => c.width);

// the point `out` metres in front of face f of box b, `a` along it from its middle
function facePt(b, f, a, out) {
    const half = f === 0 || f === 2 ? b.d / 2 : b.w / 2;
    const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], t = [[1, 0], [0, 1], [-1, 0], [0, -1]][f];
    let dx = n[0] * (half + out) + t[0] * a, dz = n[1] * (half + out) + t[1] * a;
    if (b.rot) { const c = Math.cos(b.rot), q = Math.sin(b.rot), x0 = dx; dx = x0 * c + dz * q; dz = -x0 * q + dz * c; }
    return [b.x + dx, b.z + dz];
}

// Called from index.js chunk() for every chunk of the map: marks the buildings that get balconies and galleries.
export function balconyChunk({ G, ch, hsh }) {
    const plan = G.plan, boxes = ch.boxes || [];
    const inRoad = (x, z, m) => {
        const nr = plan.nearestRoad(x, z, 30);
        if (!nr) return false;
        for (const id of [nr.edge.a, nr.edge.b]) { const nd = plan.nodes[id]; if (nd.junction && Math.hypot(nd.x - x, nd.z - z) < Math.max(nd.hx || 0, nd.hz || 0) + 1 + m) return true; }
        return nr.dist < ROAD_W[nr.edge.cls] / 2 + m;
    };
    for (const b of boxes) {
        if (b.id === undefined && b.lot === undefined) { delete b.nola; continue; }
        const Hh = b.h - (b.bury || 0);
        if (Hh < 5.8 || Hh > 17 || b.w < 5 || b.d < 5 || b.ruin || !BALC_STYLES.has(b.style)) { delete b.nola; continue; }
        const dId = plan.district(b.x, b.z), ds = dId === 255 ? null : DISTRICTS[dId];
        if (!ds) { delete b.nola; continue; }
        const k = (b.id !== undefined ? b.id : Math.floor(b.x * 7 + b.z * 13)) & 0xffff;
        const want = QUARTER.has(ds.name) ? hsh(k, 81) < 0.85 : ds.kind === 'old' ? hsh(k, 81) < 0.35 : false;
        if (!want) { delete b.nola; continue; }
        const no = { balc: true };
        // a gallery on posts: a shop (most often on a corner) with room for the posts on the pavement in front
        if ((b.flags & 1) === 1 && hsh(k, 82) < 0.55) {
            const front = frontFace(plan, b), W = front === 0 || front === 2 ? b.w : b.d;
            let ok = W >= 6 && W <= 40;
            for (let i = 0; ok && i <= 4; i++) { const [x, z] = facePt(b, front, -W / 2 + 0.3 + i * (W - 0.6) / 4, GAL.out); if (inRoad(x, z, 0.6)) ok = false; }
            if (ok) no.gal = true;
        }
        b.nola = no;
    }
}

// ---------------------------------------------------------------- the tombs
const TOMB_COL = [0xeae6dc, 0xdcd8ce, 0xcec8bc, 0xf0ece2, 0xbcb6a8, 0xe2dccc];
// Called from index.js chunk(): rows of tombs on the cemetery ground of the chunk, clear of the streets and of what
// already stands there. A tomb is two or three of the plain boxes and a pitched top (the shared instanced batches).
export function tombChunk({ G, M, ch, hsh }) {
    const plan = G.plan, size = ch.size;
    const PX = 4.3, PZ = 8.0;      // a tomb's pitch along its row, and from row to row (a walk of about 4.5 m between)
    const trees = ch.trees || [];
    const nearTree = (x, z) => { for (const t of trees) if (Math.abs(t.x - x) < 2.6 && Math.abs(t.z - z) < 2.6) return true; return false; };
    const clear = (x, z) => {
        const nr = plan.nearestRoad(x, z, 40);
        if (!nr) return true;
        const c = ROAD_BY_ID[nr.edge.cls];
        if (nr.dist < c.width / 2 + c.walk + 2.2) return false;
        for (const id of [nr.edge.a, nr.edge.b]) { const nd = plan.nodes[id]; if (Math.hypot(nd.x - x, nd.z - z) < Math.max(nd.hx || 0, nd.hz || 0) + 6) return false; }
        return true;
    };
    let n = 0;
    for (let zz = Math.ceil(ch.z0 / PZ) * PZ + PZ / 2; zz < ch.z0 + size; zz += PZ) {
        const row = Math.round(zz / PZ);
        if (((row % 7) + 7) % 7 === 3) continue;          // (a wide walk every seventh row)
        for (let xx = Math.ceil(ch.x0 / PX) * PX + PX / 2; xx < ch.x0 + size; xx += PX) {
            const col = Math.round(xx / PX);
            if (((col % 9) + 9) % 9 === 4) continue;      // (a cross walk every ninth tomb)
            if (M.classAt(xx, zz) !== LC.CEMETERY || M.classAt(xx - 2, zz - 2) !== LC.CEMETERY || M.classAt(xx + 2, zz + 2) !== LC.CEMETERY || M.classAt(xx - 2, zz + 2) !== LC.CEMETERY || M.classAt(xx + 2, zz - 2) !== LC.CEMETERY) continue;
            if (G.isOcc(xx, zz) >= 2 || nearTree(xx, zz) || !clear(xx, zz)) continue;
            const g = G.H(xx, zz);
            if (!(g > 0.2)) continue;
            const h = hsh(col * 31 + 7, row * 17 + 3), c = TOMB_COL[Math.floor(hsh(col, row + 911) * TOMB_COL.length) % TOMB_COL.length];
            // (rows face alternately north and south, back to back in pairs)
            const w = 2.5 + hsh(col + 3, row) * 0.6, d = 2.6 + hsh(col, row + 5) * 0.6;
            if (h < 0.5) {
                // a family tomb: a plinth, the vault, a pitched top with a little cross
                const bh = 2.0 + hsh(col + 9, row + 1) * 1.2;
                G.plain(xx, g - 0.05, zz, w + 0.3, 0.45, d + 0.3, 0xb8b2a6, { asIs: true });
                G.plain(xx, g + 0.4, zz, w, bh, d, c, { asIs: true, collide: true });
                G.gable(xx, zz, d + 0.2, w + 0.2, g + 0.4 + bh, 0.7 + hsh(col, row + 3) * 0.4, Math.PI / 2, c);
                if (h < 0.22) { G.plain(xx, g + 1.1 + bh, zz, 0.12, 0.9, 0.12, 0x9a9488, { asIs: true }); G.plain(xx, g + 1.65 + bh, zz, 0.5, 0.1, 0.12, 0x9a9488, { asIs: true }); }
            } else if (h < 0.82) {
                // a vault with a flat top and a cornice, its door slab dark on the walk side
                const bh = 1.6 + hsh(col + 4, row + 2) * 1.4, side = row & 1 ? 1 : -1;
                G.plain(xx, g - 0.05, zz, w, bh + 0.05, d, c, { asIs: true, collide: true });
                G.plain(xx, g + bh - 0.02, zz, w + 0.3, 0.28, d + 0.3, 0xd8d2c4, { asIs: true });
                G.plain(xx, g + 0.3, zz + side * (d / 2 + 0.02), w * 0.55, bh * 0.6, 0.05, 0x8a8478, { asIs: true });
            } else {
                // a cross or an obelisk on a stepped plinth
                G.plain(xx, g - 0.05, zz, 1.6, 0.5, 1.6, 0xc8c2b6, { asIs: true, collide: true });
                G.plain(xx, g + 0.45, zz, 1.0, 0.4, 1.0, c, { asIs: true });
                if (h < 0.92) { G.plain(xx, g + 0.85, zz, 0.3, 2.4, 0.3, c, { asIs: true }); G.plain(xx, g + 2.45, zz, 1.1, 0.25, 0.3, c, { asIs: true }); }
                else { G.plain(xx, g + 0.85, zz, 0.5, 2.8, 0.5, c, { asIs: true }); G.plain(xx, g + 3.65, zz, 0.26, 0.4, 0.26, c, { asIs: true }); }
            }
            G.mark(xx - w / 2, zz - d / 2, xx + w / 2, zz + d / 2, 2);
            n++;
        }
    }
    return n;
}
