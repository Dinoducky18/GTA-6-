// What kind of place is this? Materials and scattered props are chosen by rule from two
// answers, never from a district's name or a coordinate:
//   zone class   0 open land, 1 centre (towers, offices, hotels), 2 old town (brick and
//                stucco terraces), 3 residential (villas among gardens), 4 industrial
//                (sheds, factories, docks), 5 suburb (detached houses with garages,
//                strip malls, petrol stations), 6 farmland (fields, barns, silos)
//   vegetation   how many conifers, dry-land plants (palms, cactus) and broadleaf trees
//                grow nearby
// Both are grids of 16 m cells, available to shaders as textures and to the scatter
// rules as functions. The land is far too large to be built before the game starts, so
// both come from the plan: the kind of district a cell lies in (the same thing that
// decides what is built there and what is planted) and, where houses only stand along
// the roads, whether a road is near.

import * as THREE from 'three';
import { WORLD, DISTRICTS, D } from '../plan.js';

export const ZONE = { OPEN: 0, CENTRE: 1, OLD: 2, RESIDENTIAL: 3, INDUSTRIAL: 4, SUBURB: 5, FARM: 6 };
export const ZONES = 7;
// How the class is written into the zone texture's red channel (and read back in shaders).
export const ZONE_STEP = 36;
export const ZONE_GLSL = '7.083';        // 255 / ZONE_STEP
const CELL = 16;

// The zone class of a district of each kind (-3: residential, but only near a road).
const KIND_ZONE = {
    downtown: 1, midtown: 1, beach: 1, old: 2, blocks: 2, villas: -3, docks: 4, industry: 4, foundry: 4,
    suburb: 5, village: 5, town: 5, farm: 6, airfield: 0, ridge: 0, forest: 0, woods: 0, golf: 0, quarry: 0,
    deco: 1, towers: 1, civic: 1, marina: -3, port: 4, airport: 0,
};
// What grows there: conifers, dry-land plants, broadleaf (0..1 each).
const KIND_VEG = {
    ridge: [0.85, 0, 0.15], forest: [0.8, 0, 0.2], woods: [0.4, 0, 0.5], quarry: [0.2, 0.1, 0.2], airfield: [0, 0.8, 0], beach: [0, 0.5, 0.05],
    villas: [0.15, 0.05, 0.4], suburb: [0.05, 0, 0.3], village: [0, 0, 0.25], town: [0, 0, 0.3], golf: [0.1, 0, 0.3], farm: [0, 0, 0.06],
    deco: [0, 0.4, 0.05], marina: [0, 0.2, 0.2], civic: [0, 0.1, 0.3], airport: [0, 0.3, 0.05],
};

function blur(src, W, H, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        let s = 0;
        for (let d = -r; d <= r; d++) { const x = i + d; if (x >= 0 && x < W) s += src[j * W + x]; }
        tmp[j * W + i] = s;
    }
    const k = 1 / ((2 * r + 1) * (2 * r + 1));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        let s = 0;
        for (let d = -r; d <= r; d++) { const y = j + d; if (y >= 0 && y < H) s += tmp[y * W + i]; }
        out[j * W + i] = s * k;
    }
    return out;
}

export function buildZones(content) {
    const plan = content.plan;
    const W = Math.ceil((WORLD.x1 - WORLD.x0) / CELL), H = Math.ceil((WORLD.z1 - WORLD.z0) / CELL);
    const cellOf = (x, z) => Math.max(0, Math.min(H - 1, Math.floor((z - WORLD.z0) / CELL))) * W + Math.max(0, Math.min(W - 1, Math.floor((x - WORLD.x0) / CELL)));
    const cls = new Uint8Array(W * H);
    const veg = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = WORLD.x0 + (i + 0.5) * CELL, z = WORLD.z0 + (j + 0.5) * CELL;
        const d = plan.district(x, z);
        if (d === D.SEA) continue;
        const kind = DISTRICTS[d].kind, k = j * W + i;
        let zc = KIND_ZONE[kind] || 0;
        if (zc < 0) zc = plan.nearestRoad(x, z, 70) ? -zc : 0;
        cls[k] = zc;
        const v = KIND_VEG[kind];
        if (v) { veg[0][k] = v[0]; veg[1][k] = v[1]; veg[2][k] = v[2]; }
    }
    const vs = veg.map((a) => blur(a, W, H, 3));
    const zdata = new Uint8Array(W * H * 4), vdata = new Uint8Array(W * H * 4);
    for (let k = 0; k < W * H; k++) {
        zdata[k * 4] = cls[k] * ZONE_STEP; zdata[k * 4 + 3] = 255;
        vdata[k * 4] = Math.min(255, vs[0][k] * 255); vdata[k * 4 + 1] = Math.min(255, vs[1][k] * 255); vdata[k * 4 + 2] = Math.min(255, vs[2][k] * 255); vdata[k * 4 + 3] = 255;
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
        // the same without making an array: 0 conifers, 1 dry-land plants, 2 broadleaf
        veg: (x, z, which) => vdata[cellOf(x, z) * 4 + which] / 255,
    };
}
