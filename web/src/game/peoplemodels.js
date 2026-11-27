// Round 5 people models: what the Blender scripts in web/tools/blender/people/ made, as the
// game uses it (the files are in web/models/people/ and ride in the people pack, see
// build.mjs peopleModels; humanpack.js decodes them with the rest of the pack).
//
//   detail_skin_ao.webp            ambient occlusion of the base mesh in the skin layout (ears,
//                                  nostrils, eye sockets, lips, fingers, toes, armpits):
//                                  multiplied into every skin texture once, while loading
//   detail_outfit_<outfit>.webp    folds, contact shadows and seams of each outfit, in its own
//                                  layout: multiplied into the outfit's texture once
//   detail_far_shade.webp          a shirt's, trousers' and shoes' shading baked into the skin
//                                  layout: kept in the skin textures' alpha (unused before), the
//                                  far level darkens its painted clothes by it
//
// Nothing here runs per frame and no texture, material or shader is made in play: the
// pictures are folded into textures that existed already, and farCoverage() makes one small
// texture while the game loads.

import * as THREE from 'three';

const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// The grey picture of a detail map at `size` x `size` (rows as the texture's), or null.
const _cache = new Map();
function grey(pack, name, size) {
    const key = `${name}@${size}`;
    if (_cache.has(key)) return _cache.get(key);
    const bmp = pack.images.get(name);
    let out = null;
    if (bmp && typeof document !== 'undefined') {
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(bmp, 0, 0, size, size);
        const d = cx.getImageData(0, 0, size, size).data;
        out = new Uint8Array(size * size);
        for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
    }
    _cache.set(key, out);
    return out;
}

// Applies the detail maps to one layer of a texture array being filled (data: RGBA bytes, the
// layer starting at `o`). `what` is { skin: true } for a skin texture or { outfit: name }.
export function applyDetail(pack, what, data, o, size) {
    if (what.skin) {
        const ao = grey(pack, 'detail_skin_ao.webp', size), far = grey(pack, 'detail_far_shade.webp', size);
        if (!ao && !far) return false;
        for (let i = 0, n = size * size; i < n; i++) {
            const p = o + i * 4;
            if (ao) {
                // softened: the creases read, the skin does not turn grey
                const k = 0.45 + 0.55 * (ao[i] / 255) ** 0.85;
                data[p] *= k; data[p + 1] *= k ** 1.08; data[p + 2] *= k ** 1.15;      // (creases a little warmer)
            }
            data[p + 3] = far ? far[i] : 255;
        }
        return true;
    }
    if (what.outfit) {
        const det = grey(pack, `detail_outfit_${what.outfit}.webp`, size);
        if (!det) return false;
        for (let i = 0, n = size * size; i < n; i++) {
            const p = o + i * 4, k = det[i] / 255;
            data[p] *= k; data[p + 1] *= k; data[p + 2] *= k;
        }
        return true;
    }
    return false;
}

export function hasDetail(pack) { return !!(pack && pack.images && pack.images.has('detail_far_shade.webp')); }

// Where clothes may reach, per texel of the skin layout, for the far level: how far along the
// arm (r) and the leg (g) a point is, how high on the head (b) and on the trunk (a). The far
// body has 741 polygons, so the same numbers per vertex made sleeves, collars and hems zigzag
// across its triangles; read from this texture (rasterised from the 13,000-vertex base mesh)
// the edges are smooth curves at any distance. 256 x 256, no mipmaps (the shader compares the
// values with the cut of each person's clothes).
export function farCoverage(pack, mask, size = 256) {
    const data = new Uint8Array(size * size * 4);
    const cov = new Uint8Array(size * size);
    const uv = pack.body.uv, map = pack.body.map, idx = pack.body.idx;
    const ch = [mask.arm, mask.leg, mask.head, mask.torso];
    const val = new Float32Array(12);
    for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        const ax = uv[a * 2] * size, ay = uv[a * 2 + 1] * size, bx = uv[b * 2] * size, by = uv[b * 2 + 1] * size, cx = uv[c * 2] * size, cy = uv[c * 2 + 1] * size;
        const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(det) < 1e-9) continue;
        for (let k = 0; k < 4; k++) { val[k * 3] = ch[k][map[a]]; val[k * 3 + 1] = ch[k][map[b]]; val[k * 3 + 2] = ch[k][map[c]]; }
        // one texel of padding round the triangle, so neighbouring islands' edges meet
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)) + 1);
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)) + 1);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = x + 0.5, py = y + 0.5;
            let w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det, w0 = 1 - w1 - w2;
            const inside = w0 >= 0 && w1 >= 0 && w2 >= 0;
            const i = y * size + x;
            if (!inside) {
                // a padding texel: only if nothing inside a triangle has claimed it, and the point clamped onto the triangle
                if (cov[i] === 2 || Math.min(w0, w1, w2) < -1.5 / Math.max(1, Math.sqrt(Math.abs(det)))) continue;
                w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s;
            }
            for (let k = 0; k < 4; k++) data[i * 4 + k] = Math.round(c01(w0 * val[k * 3] + w1 * val[k * 3 + 1] + w2 * val[k * 3 + 2]) * 255);
            cov[i] = inside ? 2 : 1;
        }
    }
    // grow the islands by a few texels (filtering at an island's edge must not reach empty texels)
    for (let pass = 0; pass < 4; pass++) {
        const add = [];
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const i = y * size + x;
            if (cov[i]) continue;
            let n = 0; const sum = [0, 0, 0, 0];
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const xx = x + dx, yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
                const j = yy * size + xx;
                if (!cov[j]) continue;
                for (let k = 0; k < 4; k++) sum[k] += data[j * 4 + k];
                n++;
            }
            if (n) add.push(i, Math.round(sum[0] / n), Math.round(sum[1] / n), Math.round(sum[2] / n), Math.round(sum[3] / n));
        }
        for (let q = 0; q < add.length; q += 5) { const i = add[q]; for (let k = 0; k < 4; k++) data[i * 4 + k] = add[q + 1 + k]; cov[i] = 1; }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    return tex;
}
