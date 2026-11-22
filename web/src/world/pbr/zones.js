// What kind of place is this? Worked out from what stands there, never from district
// names or map coordinates, so that any map built from the same kinds of content gets
// the right materials and street furniture:
//   zone class   0 open land, 1 centre (towers, offices, hotels), 2 old town (brick and
//                stucco terraces), 3 residential (houses, villas, cabins), 4 industrial
//                (sheds, factories, hangars), from the facade styles of the buildings
//                within about 60 m
//   vegetation   how many conifers, dry-land plants (palms, cactus) and broadleaf trees
//                grow nearby
// Both are grids of 16 m cells, available to shaders as textures and to the scatter
// rules as functions.

import * as THREE from 'three';
import { WORLD } from '../plan.js';
import { FAC } from '../styles.js';
import { TREE } from '../lots.js';

export const ZONE = { OPEN: 0, CENTRE: 1, OLD: 2, RESIDENTIAL: 3, INDUSTRIAL: 4 };
const CELL = 16;

const STYLE_ZONE = {
    [FAC.GLASS_BLUE]: 1, [FAC.GLASS_TEAL]: 1, [FAC.OFFICE]: 1, [FAC.DARK_GOLD]: 1, [FAC.CONCRETE]: 1, [FAC.HOTEL]: 1,
    [FAC.BRICK_RED]: 2, [FAC.BRICK_BROWN]: 2, [FAC.STUCCO]: 2,
    [FAC.HOUSE]: 3, [FAC.MODERN]: 3, [FAC.WOOD]: 3,
    [FAC.METAL_SHED]: 4, [FAC.FACTORY]: 4, [FAC.HANGAR]: 4,
};

function blur(src, W, H, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        let s = 0;
        for (let d = -r; d <= r; d++) { const x = i + d; if (x >= 0 && x < W) s += src[j * W + x]; }
        tmp[j * W + i] = s;
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        let s = 0;
        for (let d = -r; d <= r; d++) { const y = j + d; if (y >= 0 && y < H) s += tmp[y * W + i]; }
        out[j * W + i] = s;
    }
    return out;
}

export function buildZones(content) {
    const W = Math.ceil((WORLD.x1 - WORLD.x0) / CELL), H = Math.ceil((WORLD.z1 - WORLD.z0) / CELL);
    const cellOf = (x, z) => Math.max(0, Math.min(H - 1, Math.floor((z - WORLD.z0) / CELL))) * W + Math.max(0, Math.min(W - 1, Math.floor((x - WORLD.x0) / CELL)));
    const acc = [0, 1, 2, 3, 4].map(() => new Float32Array(W * H));
    for (const b of content.boxes) {
        const z = STYLE_ZONE[b.style];
        if (!z) continue;
        acc[z][cellOf(b.x, b.z)] += b.w * b.d;
    }
    const sm = acc.map((a, i) => (i ? blur(a, W, H, 3) : a));
    const cls = new Uint8Array(W * H);
    for (let k = 0; k < W * H; k++) {
        let best = 0, bv = 60;      // less than a small house within reach: open land
        for (let z = 1; z <= 4; z++) if (sm[z][k] > bv) { bv = sm[z][k]; best = z; }
        cls[k] = best;
    }
    const veg = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
    for (const t of content.trees) {
        const v = t.type === TREE.PINE ? 0 : (t.type === TREE.PALM || t.type === TREE.CACTUS) ? 1 : 2;
        veg[v][cellOf(t.x, t.z)] += 1;
    }
    const vs = veg.map((a) => blur(a, W, H, 2));
    const zdata = new Uint8Array(W * H * 4), vdata = new Uint8Array(W * H * 4);
    for (let k = 0; k < W * H; k++) {
        zdata[k * 4] = cls[k] * 51; zdata[k * 4 + 3] = 255;
        vdata[k * 4] = Math.min(255, vs[0][k] * 20); vdata[k * 4 + 1] = Math.min(255, vs[1][k] * 40); vdata[k * 4 + 2] = Math.min(255, vs[2][k] * 20); vdata[k * 4 + 3] = 255;
    }
    const tex = (data, filter) => {
        const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
        t.magFilter = t.minFilter = filter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
        return t;
    };
    return {
        W, H, cell: CELL, cls,
        zoneTex: tex(zdata, THREE.NearestFilter), vegTex: tex(vdata, THREE.LinearFilter),
        classAt: (x, z) => cls[cellOf(x, z)],
        // 0..1 each: conifers, dry-land plants, broadleaf
        vegAt: (x, z) => { const k = cellOf(x, z) * 4; return [vdata[k] / 255, vdata[k + 1] / 255, vdata[k + 2] / 255]; },
    };
}
