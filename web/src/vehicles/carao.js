// Ambient occlusion baked in Blender (web/tools/blender/cars/bake_ao.py) for every level
// of detail of every generated car body: one number a vertex saying how much of the sky
// that point sees. It darkens the vertex colour (and so the paint, which is the colour
// times the paint) in wheel arches, panel gaps, grille openings, under the bumpers, on
// the underside and in the cabin. Nothing is added to the drawing: no triangles, no
// textures, no shader.
//
// The build embeds web/models/cars/ao/<id>.ao (zlib, see bake_ao.py) as
// window.__NH_CAR_AO = { id: base64 }. The tables are kept compressed and opened when a
// body of that model is grown (in the page or in the worker that grows bodies: the page
// hands it the same table, carprebuild.js). A table whose vertex counts do not match the
// body as grown now (the generator changed since the bake) is ignored for that level.

import { MINI } from '../core/edition.js';

let table = null;                // id -> Uint8Array (compressed)
const open = new Map();          // id -> [lod] -> [Uint8Array per piece] (the last few opened)
export const aoStats = { applied: 0, mismatched: 0, models: 0 };

function bytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
// the page: read what the build embedded. The worker: take the page's table (already bytes).
export function setCarAo(src) {
    table = new Map();
    for (const [id, v] of Object.entries(src || {})) table.set(id, typeof v === 'string' ? bytes(v) : v);
    open.clear();
    aoStats.models = table.size;
    return table.size;
}
export function carAoTable() { if (!table) return null; const o = {}; for (const [k, v] of table) o[k] = v; return o; }
export function loadCarAo() {
    return setCarAo((typeof window !== 'undefined' && window.__NH_CAR_AO) || {});
}

// ---- a small zlib inflater (RFC 1950/1951), synchronous, so a body can be grown in one go
function inflate(src) {
    let pos = 2, bit = 0, out = new Uint8Array(src.length * 6), len = 0;
    const need = (n) => { if (len + n > out.length) { const o = new Uint8Array(Math.max(out.length * 2, len + n)); o.set(out); out = o; } };
    const bits = (n) => { let v = 0; for (let i = 0; i < n; i++) { v |= ((src[pos] >> bit) & 1) << i; if (++bit === 8) { bit = 0; pos++; } } return v; };
    const build = (lens) => {
        const max = Math.max(...lens), count = new Uint16Array(max + 1), offs = new Uint16Array(max + 2);
        for (const l of lens) if (l) count[l]++;
        for (let i = 1; i <= max; i++) offs[i + 1] = offs[i] + count[i];
        const sym = new Uint16Array(lens.length);
        for (let i = 0; i < lens.length; i++) if (lens[i]) sym[offs[lens[i]]++] = i;
        return { count, sym, max };
    };
    const decode = (h) => {
        let code = 0, first = 0, index = 0;
        for (let l = 1; l <= h.max; l++) {
            code |= bits(1);
            const c = h.count[l];
            if (code - first < c) return h.sym[index + code - first];
            index += c; first += c; first <<= 1; code <<= 1;
        }
        throw new Error('bad code');
    };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let fixedL = null, fixedD = null;
    for (;;) {
        const last = bits(1), type = bits(2);
        if (type === 0) {
            if (bit) { bit = 0; pos++; }
            const n = src[pos] | (src[pos + 1] << 8); pos += 4;
            need(n); out.set(src.subarray(pos, pos + n), len); len += n; pos += n;
        } else {
            let lh, dh;
            if (type === 1) {
                if (!fixedL) { const l = new Array(288); for (let i = 0; i < 288; i++) l[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8; fixedL = build(l); fixedD = build(new Array(30).fill(5)); }
                lh = fixedL; dh = fixedD;
            } else {
                const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4;
                const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
                const cl = new Array(19).fill(0);
                for (let i = 0; i < hc; i++) cl[ORD[i]] = bits(3);
                const ch = build(cl), lens = [];
                while (lens.length < hl + hd) {
                    const s = decode(ch);
                    if (s < 16) lens.push(s);
                    else if (s === 16) { const p = lens[lens.length - 1], r = 3 + bits(2); for (let i = 0; i < r; i++) lens.push(p); }
                    else { const r = s === 17 ? 3 + bits(3) : 11 + bits(7); for (let i = 0; i < r; i++) lens.push(0); }
                }
                lh = build(lens.slice(0, hl)); dh = build(lens.slice(hl));
            }
            for (;;) {
                const s = decode(lh);
                if (s < 256) { need(1); out[len++] = s; continue; }
                if (s === 256) break;
                const n = LB[s - 257] + bits(LE[s - 257]), ds = decode(dh), d = DB[ds] + bits(DE[ds]);
                need(n);
                for (let i = 0; i < n; i++) { out[len] = out[len - d]; len++; }
            }
        }
        if (last) break;
    }
    return out.subarray(0, len);
}

function lodsOf(id) {
    if (!table || !table.has(id)) return null;
    let o = open.get(id);
    if (o) return o;
    try {
        const raw = inflate(table.get(id));
        const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
        // per level: the number of pieces, then each piece's count and bytes
        o = [];
        for (let p = 0; p < raw.length;) {
            const n = dv.getUint32(p, true), lod = []; p += 4;
            for (let i = 0; i < n; i++) { const c = dv.getUint32(p, true); p += 4; lod.push(raw.subarray(p, p + c)); p += c; }
            o.push(lod);
        }
    } catch (e) { o = []; }
    open.set(id, o);
    if (open.size > 6) open.delete(open.keys().next().value);
    return o;
}

// The pieces of a body in the order the bake wrote them (dump_bodies.mjs): the shell, then the panels.
function piecesOf(m) {
    const list = [m.geometry];
    for (const p of Object.values(m.parts || {})) if (p.geometry) list.push(p.geometry);
    return list;
}

// How dark a point gets: the open sky keeps its colour, a closed corner goes to about a fifth.
const STRENGTH = 0.82;
const curve = new Float32Array(256);
for (let i = 0; i < 256; i++) { const a = Math.pow(i / 255, 0.85); curve[i] = 1 - STRENGTH * (1 - a); }

const TAIL_AO = 150;
// The factor a baked value darkened a colour by (to see the colour as it was grown).
export function aoFactor(b) { return curve[b]; }
// One array of baked values for geometries merged in this order, or null if one has none.
export function aoOfMerged(geos) {
    let n = 0;
    for (const g of geos) { if (!g.userData.ao) return null; n += g.userData.ao.length; }
    const out = new Uint8Array(n);
    let o = 0;
    for (const g of geos) { out.set(g.userData.ao, o); o += g.userData.ao.length; }
    return out;
}

// Darken a freshly grown body's vertex colours (carbody.js buildBody). Returns true if applied.
export function applyAo(id, lod, m) {
    // (round 20) a fourth level, when there is one, is the Mini edition's full body (it keeps the coarser grid)
    const all = lodsOf(id), lv = all && (lod === 0 && MINI && all[3] ? all[3] : all[Math.min(2, lod)]);
    if (!lv || !m || !m.geometry) return false;
    const geos = piecesOf(m);
    let ok = lv.length === geos.length;
    // (round 20) a piece may carry detail added after the bake at its end (userData.tailVerts): the
    // baked values cover the vertices before it, the added ones get a fixed, half-shaded value
    const extra = (g) => g.userData.tailVerts || 0;
    // (a table baked with the detail, web/tools/bake_ao.mjs, covers every vertex: nothing to fill in)
    for (let i = 0; i < geos.length && ok; i++) { const n = geos[i].attributes.position.count; ok = lv[i].length === n || lv[i].length === n - extra(geos[i]); }
    if (!ok) { aoStats.mismatched++; return false; }
    for (let i = 0; i < geos.length; i++) {
        let ao = lv[i];
        const col = geos[i].attributes.color;
        if (extra(geos[i]) && ao.length < geos[i].attributes.position.count) { const a = new Uint8Array(ao.length + extra(geos[i])); a.set(ao); a.fill(TAIL_AO, ao.length); ao = a; }
        if (!col) continue;
        const c = col.array;
        for (let v = 0; v < ao.length; v++) { const k = curve[ao[v]]; c[v * 3] *= k; c[v * 3 + 1] *= k; c[v * 3 + 2] *= k; }
        col.needsUpdate = true;
        geos[i].userData.ao = ao;        // (the traffic body is cut by the colours as they were: carbody.js trafficCut)
    }
    aoStats.applied++;
    return true;
}
