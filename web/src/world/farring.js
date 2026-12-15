// The far ring: what there is to see beyond the land that is built in detail, so that
// the horizon is never empty and nothing seems to be still loading, however short the
// draw distance:
//   - the whole land as one coarse mesh (a vertex every 64 m), coloured like the ground
//     (fields, forest, town), a little below the real ground so that it only shows where
//     the detailed terrain has ended; over woods it rises into a dark canopy there;
//   - the city's skyline: every tall building of the towered districts as a box (their real
//     sizes: the same generator that builds them is asked once, at the start) with its real
//     walls (round 9): a small atlas baked once from the facade layers, the near facade's window
//     grid, shop band, roof and lit windows (pbr/far.js farFacadeMaterial), so the switch from
//     the near building to its far copy is a cross-dissolve of two pictures of the same wall.
//     All of it is one instanced draw call (HLOD: hundreds of far buildings merged into one);
//     copies inside the detailed land are left out of it as the camera moves (refill()).
// Both are drawn with world/pbr/far.js: the haze is capped for them, with an aerial perspective
// (colours lose saturation with distance), and the skyline gives way by dither where the real
// buildings stand. A handful of draw calls in all.

import * as THREE from 'three';
import { WORLD, HM_NX, HM_NZ, GRID, DISTRICTS, D } from './plan.js';
import { miamiSkyline } from './miami/build.js';
import { OPT, decodeSky } from './optdata.js';     // (round 31: the Optimization pack)
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { fbm2 } from '../core/rng.js';
import { KIND_GROUND, GROUND_COLORS } from './terrain.js';
import { FAC, FAC_LAYERS } from './styles.js';
import { farMaterial, farFacadeMaterial, FAR } from './pbr/far.js';
import { unitBox } from './buildings.js';
import { makeFacadeArray } from './textures.js';
import { PBR } from './pbr/pbr.js';
import { xpRim } from './expanse/index.js';

const STEP = 16;        // heightmap cells between vertices: 64 m
const WOODS = new Set(['ridge', 'forest', 'woods']);
const UPV = new THREE.Vector3(0, 1, 0);
const TOWERS = new Set(['downtown', 'midtown', 'beach', 'towers', 'deco']);
const TALL = 20;        // metres: what counts for the skyline
const INDUSTRIAL = new Set([FAC.METAL_SHED, FAC.FACTORY, FAC.HANGAR, FAC.BARN, FAC.SILO, FAC.FARM_SHED]);
const BAKE = 64;        // px of a style's tile in the far facade atlas

// The far facade atlas (round 9): the painted facade layers (textures.js, the same seed as the near ones, so the same
// walls) painted at twice the size and boxed down to BAKE px a layer: 28 layers, 0.46 MB with its mipmaps. Once, at start-up.
export function bakeFarFacade() {
    const big = makeFacadeArray(BAKE * 2, { capabilities: { getMaxAnisotropy: () => 1 } });
    const src = big.image.data, S2 = BAKE * 2, out = new Uint8Array(BAKE * BAKE * 4 * FAC_LAYERS);
    for (let l = 0; l < FAC_LAYERS; l++) for (let y = 0; y < BAKE; y++) for (let x = 0; x < BAKE; x++) for (let c = 0; c < 4; c++) {
        const o = l * S2 * S2 * 4, a = o + ((y * 2) * S2 + x * 2) * 4 + c;
        out[l * BAKE * BAKE * 4 + (y * BAKE + x) * 4 + c] = (src[a] + src[a + 4] + src[a + S2 * 4] + src[a + S2 * 4 + 4] + 2) >> 2;
    }
    big.dispose();
    const tex = new THREE.DataArrayTexture(out, BAKE, BAKE, FAC_LAYERS);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.name = 'far facade atlas';
    tex.needsUpdate = true;
    return tex;
}

// The tall buildings of the towered districts, from the generator that builds them (FarRing.skyline). Round 31: in two
// parts. skylineChunks() builds every chunk of every towered district (the costly part, 0.1 to 0.8 s of the start): the
// Optimization pack keeps its answer (web/tools/packs/opt.mjs), and the game passes it in as `chunkPart`. The landmarks'
// own and the Miami quarter's towers are added here every time (cheap, and the landmarks are made at each start).
export function skylineChunks(plan, C) {
    const S = C.CHUNK, items = [];
    const c0x = Math.floor(WORLD.x0 / S), c1x = Math.ceil(WORLD.x1 / S), c0z = Math.floor(WORLD.z0 / S), c1z = Math.ceil(WORLD.z1 / S);
    for (let cj = c0z; cj < c1z; cj++) for (let ci = c0x; ci < c1x; ci++) {
        const d = plan.district((ci + 0.5) * S, (cj + 0.5) * S);
        if (d === D.SEA || DISTRICTS[d].miami || !TOWERS.has(DISTRICTS[d].kind)) continue;
        const ch = C.newChunk(ci, cj);
        while (!C.stepChunk(ch));
        for (const b of ch.boxes) if (b.h - b.bury >= TALL || b.y0 + b.h - plan.heightAt(b.x, b.z) >= TALL * 2) items.push(b);
    }
    return items;
}
export function skylineItems(plan, C, chunkPart = null) {
    const items = chunkPart ? chunkPart.slice() : skylineChunks(plan, C);
    for (const b of C.boxes) if (b.h - b.bury >= TALL) items.push(b);       // the landmarks' own
    // the Miami quarter's, from the map data: its towers (35 m and up; its many lower blocks would add
    // triangles to every view of the old city, where the quarter is seen far off across the strait)
    for (const b of miamiSkyline(plan, 35)) items.push(b);
    return items;
}

export class FarRing {
    constructor(plan, C, albedo, scene, quality) {
        this.group = new THREE.Group();
        scene.add(this.group);
        this.land(plan, C);
        this.skyline(plan, C);
    }

    land(plan, C) {
        const hm = plan.hm, cell = WORLD.cell;
        const nx = Math.floor((HM_NX - 1) / STEP) + 1, nz = Math.floor((HM_NZ - 1) / STEP) + 1;
        const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), can = new Float32Array(nx * nz);
        const at = (i, j) => hm[Math.max(0, Math.min(HM_NZ - 1, j)) * HM_NX + Math.max(0, Math.min(HM_NX - 1, i))];
        for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
            const i = a * STEP, j = b * STEP, k = b * nx + a;
            const x = WORLD.x0 + i * cell, z = WORLD.z0 + j * cell;
            // the lowest ground round the vertex, so that the mesh never comes up through the real one
            let h = at(i, j);
            for (const [di, dj] of [[8, 0], [-8, 0], [0, 8], [0, -8], [6, 6], [-6, 6], [6, -6], [-6, -6]]) h = Math.min(h, at(i + di, j + dj));
            pos[k * 3] = x; pos[k * 3 + 1] = h - 2.5; pos[k * 3 + 2] = z;
            const d = plan.district(x, z), kind = d === D.SEA ? 'sea' : DISTRICTS[d].kind;
            let c = KIND_GROUND[kind] || KIND_GROUND.sea;
            if (kind === 'farm') { const g = C.cellGround(Math.floor((x - GRID.x0) / GRID.pitch), Math.floor((z - GRID.z0) / GRID.pitch)); if (g && GROUND_COLORS[g.type]) c = GROUND_COLORS[g.type]; }
            const swamp = kind === 'glades' || kind === 'cypress' || kind === 'mangrove';
            if (h < 3 && kind !== 'docks' && !swamp) c = GROUND_COLORS.sand;
            const sh = h > 90 ? 0.9 : 1;
            // (the colours are sRGB bytes; the material wants linear)
            col[k * 3] = Math.pow(c[0] / 255 * sh, 2.2); col[k * 3 + 1] = Math.pow(c[1] / 255 * sh, 2.2); col[k * 3 + 2] = Math.pow(c[2] / 255 * sh, 2.2);
            can[k] = WOODS.has(kind) && h > 3 ? 1 : kind === 'mangrove' && h > -1.5 && h < 1 ? 0.7 : 0;
        }
        // normals over the whole grid, once
        const all = new THREE.BufferGeometry();
        all.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const ai = [];
        for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) { const p = b * nx + a; ai.push(p, p + nx, p + 1, p + 1, p + nx, p + nx + 1); }
        all.setIndex(ai);
        all.computeVertexNormals();
        const normal = all.attributes.normal;
        // in nine pieces, so that what is behind the camera is not drawn
        const mat = farMaterial({ canopy: true });
        const PX = 3, PZ = 3;
        for (let pj = 0; pj < PZ; pj++) for (let pi = 0; pi < PX; pi++) {
            const a0 = Math.floor((nx - 1) * pi / PX), a1 = Math.floor((nx - 1) * (pi + 1) / PX), b0 = Math.floor((nz - 1) * pj / PZ), b1 = Math.floor((nz - 1) * (pj + 1) / PZ);
            const idx = [];
            for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) {
                const p = b * nx + a, q = p + 1, r = p + nx, s = r + 1;
                if (Math.max(pos[p * 3 + 1], pos[q * 3 + 1], pos[r * 3 + 1], pos[s * 3 + 1]) < -4) continue;      // open sea
                idx.push(p, r, q, q, r, s);
            }
            if (!idx.length) continue;
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            g.setAttribute('color', new THREE.BufferAttribute(col, 3));
            g.setAttribute('aCanopy', new THREE.BufferAttribute(can, 1));
            g.setIndex(idx);
            g.setAttribute('normal', normal);
            g.boundingSphere = new THREE.Sphere(new THREE.Vector3(WORLD.x0 + (a0 + a1) / 2 * STEP * cell, 30, WORLD.z0 + (b0 + b1) / 2 * STEP * cell), Math.hypot((a1 - a0), (b1 - b0)) * STEP * cell / 2 + 300);
            const mesh = new THREE.Mesh(g, mat);
            mesh.matrixAutoUpdate = false;
            mesh.userData.drawRank = 2;        // (round 16: the far silhouettes last, behind everything near; render/drawsort.js. Was drawn first)
            this.group.add(mesh);
        }
        if (CITYMAP) this.skirt(plan, mat, at);
    }

    // (round 21) Another city: what lies beyond the world's edge. The plan ends at the belt's rim; past it the far
    // ring goes on for some kilometres as a coarse apron (a vertex every 512 m) that carries the edge outwards:
    // where the edge is land it is land, rising into the backdrop of that side (data/cities/<id>.js belt:
    // `rim` for all sides or for one, `n: { rim: 'mountains' }`): wooded hills, desert, mountains; where the edge
    // is water (a river, the bay) it stays below the water, so the water goes on to the horizon. Never a sea
    // behind an inland edge. One mesh, drawn last, in the far ring's own material.
    skirt(plan, mat, at) {
        const B = CITY_DEF.belt || {}, S = 512, cell = WORLD.cell, REACH = B.reach || 9000;
        const BACK = { hills: [110, 3500, 1], forest: [80, 3500, 1], mountains: [950, 8000, 0.6], desert: [140, 5000, 0], plain: [14, 4000, 0], sea: [0, 1, 0] };
        const COL = { hills: [74, 96, 58], forest: [70, 92, 56], mountains: [112, 104, 92], desert: [186, 160, 118], plain: [128, 148, 84], sea: [150, 140, 110] };
        const x0 = WORLD.x0 - Math.ceil(REACH / S) * S, z0 = WORLD.z0 - Math.ceil(REACH / S) * S;
        const nx = Math.round((WORLD.x1 + Math.ceil(REACH / S) * S - x0) / S) + 1, nz = Math.round((WORLD.z1 + Math.ceil(REACH / S) * S - z0) / S) + 1;
        const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), can = new Float32Array(nx * nz), inside = new Uint8Array(nx * nz);
        for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
            const k = b * nx + a, x = x0 + a * S, z = z0 + b * S;
            const cx = Math.max(WORLD.x0, Math.min(WORLD.x1, x)), cz = Math.max(WORLD.z0, Math.min(WORLD.z1, z));
            const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
            inside[k] = x > WORLD.x0 + 1 && x < WORLD.x1 - 1 && z > WORLD.z0 + 1 && z < WORLD.z1 - 1 ? 1 : 0;
            // the edge's own ground there: the lowest over 500 m along it (a river mouth stays a river mouth)
            const ei = Math.round((cx - WORLD.x0) / cell), ej = Math.round((cz - WORLD.z0) / cell);
            let h = at(ei, ej), hi = h;
            for (let q = -4; q <= 4; q++) { const v = Math.abs(dx) >= Math.abs(dz) ? at(ei, ej + q * 30) : at(ei + q * 30, ej); if (v < h) h = v; if (v > hi) hi = v; }
            const side = Math.abs(dx) >= Math.abs(dz) ? (dx < 0 ? 'w' : 'e') : (dz < 0 ? 'n' : 's');
            const rim = xpRim(side) || (B[side] && B[side].rim) || B.rim || 'hills', bk = BACK[rim] || BACK.hills;      // (round 26: the world expanse's side may have its own)
            let y, c;
            if (h < 0.5) { y = -8; c = COL.sea; }
            else {
                const t = Math.min(1, d / bk[1]), rise = bk[0] * t * t * (3 - 2 * t) * (0.55 + 0.45 * Math.abs(fbm2(x / 2600, z / 2600, 3, 977)));
                y = hi - 3 + rise; c = COL[rim] || COL.hills; can[k] = bk[2] * Math.min(1, d / 400);
            }
            pos[k * 3] = x; pos[k * 3 + 1] = inside[k] ? -30 : y; pos[k * 3 + 2] = z;
            col[k * 3] = Math.pow(c[0] / 255, 2.2); col[k * 3 + 1] = Math.pow(c[1] / 255, 2.2); col[k * 3 + 2] = Math.pow(c[2] / 255, 2.2);
        }
        const idx = [];
        for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) {
            const p = b * nx + a, q = p + 1, r = p + nx, t = r + 1;
            if (inside[p] || inside[q] || inside[r] || inside[t]) continue;
            if (Math.max(pos[p * 3 + 1], pos[q * 3 + 1], pos[r * 3 + 1], pos[t * 3 + 1]) < -4) continue;      // open water
            idx.push(p, r, q, q, r, t);
        }
        if (!idx.length) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('aCanopy', new THREE.BufferAttribute(can, 1));
        g.setIndex(idx);
        g.computeVertexNormals();
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3((WORLD.x0 + WORLD.x1) / 2, 100, (WORLD.z0 + WORLD.z1) / 2), Math.hypot(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) / 2 + REACH * 1.5);
        const mesh = new THREE.Mesh(g, mat);
        mesh.matrixAutoUpdate = false;
        mesh.userData.drawRank = 2;
        this.group.add(mesh);
        this.skirtMesh = mesh;
    }

    // The tall buildings of the towered districts, from the generator that builds them.
    skyline(plan, C) {
        const t0 = performance.now();
        // (round 31: the Optimization pack has this map's list worked out already: world/optdata.js)
        const pre = OPT.sky ? decodeSky(OPT.sky, plan) : null;
        OPT.stats.skyUsed = !!pre;
        const items = skylineItems(plan, C, pre);
        OPT.stats.skyMs = performance.now() - t0;
        OPT.stats.skyItems = items.length;
        this.count = items.length;
        if (!items.length) return;
        // (round 9) the walls of the near buildings, baked small, instead of plain coloured boxes: see pbr/far.js farFacadeMaterial
        this.facadeTex = bakeFarFacade();
        const n = items.length;
        const geo = unitBox();
        geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
        geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
        const mesh = new THREE.InstancedMesh(geo, farFacadeMaterial(this.facadeTex), n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        geo.attributes.aBox.setUsage(THREE.DynamicDrawUsage); geo.attributes.aTint.setUsage(THREE.DynamicDrawUsage);
        // every copy's matrix and attributes, once; the mesh holds those that are not wholly inside the detailed land (refill())
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
        const mats = new Float32Array(n * 16), box = new Float32Array(n * 4), tint = new Float32Array(n), reach = new Float32Array(n), xz = new Float32Array(n * 2);
        items.forEach((b, i) => {
            m.compose(p.set(b.x, b.y0, b.z), b.rot ? q.setFromAxisAngle(UPV, b.rot) : q.identity(), s.set(b.w, b.h, b.d)).toArray(mats, i * 16);
            box[i * 4] = b.style ?? FAC.CONCRETE; box[i * 4 + 1] = b.seed ?? 0.5;
            box[i * 4 + 2] = ((b.flags || 0) & 1) | (INDUSTRIAL.has(b.style) ? 2 : 0); box[i * 4 + 3] = b.bury || 0;
            tint[i] = b.tint ?? 0.95;
            reach[i] = 0.5 * Math.max(b.w, b.d); xz[i * 2] = b.x; xz[i * 2 + 1] = b.z;
        });
        this.all = { mats, box, tint, reach, xz, n };
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.name = 'far skyline';
        this.group.add(mesh);
        this.sky = mesh;
        this.lastFill = { x: 1e9, z: 1e9, near: -1 };
    }

    // The copies the skyline draws: those whose far edge is beyond where the detailed buildings start to give way (the
    // rest would be collapsed by the shader anyway: leaving them out saves their vertices). Done again when the camera has
    // moved 60 m or the band has changed; it depends on where the camera is, never where it looks, so a quick turn finds
    // everything there.
    refill(cx, cz, near) {
        const A = this.all, mesh = this.sky, L = this.lastFill;
        if (Math.abs(cx - L.x) + Math.abs(cz - L.z) < 60 && Math.abs(near - L.near) < 1) return;
        L.x = cx; L.z = cz; L.near = near;
        const keep = near - 70;         // (60 m of camera travel and a margin before the next refill)
        const dm = mesh.instanceMatrix.array, db = mesh.geometry.attributes.aBox.array, dt = mesh.geometry.attributes.aTint.array;
        let k = 0;
        for (let i = 0; i < A.n; i++) {
            const d = Math.hypot(A.xz[i * 2] - cx, A.xz[i * 2 + 1] - cz) + A.reach[i];
            if (d < keep) continue;
            { const Mt = A.mats, s0 = i * 16, d0 = k * 16; for (let q = 0; q < 16; q++) dm[d0 + q] = Mt[s0 + q]; }      // (round 23: no subarray() object per tree)
            db[k * 4] = A.box[i * 4]; db[k * 4 + 1] = A.box[i * 4 + 1]; db[k * 4 + 2] = A.box[i * 4 + 2]; db[k * 4 + 3] = A.box[i * 4 + 3];
            dt[k] = A.tint[i];
            k++;
        }
        mesh.count = k;
        for (const [a, w] of [[mesh.instanceMatrix, 16], [mesh.geometry.attributes.aBox, 4], [mesh.geometry.attributes.aTint, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, k * w)); a.needsUpdate = true; }
        this.drawn = k;
    }

    // near: where the detailed buildings end (metres from the camera).
    update(camPos, near, sky) {
        // the photographic materials thin out by dither over the same band; the painted
        // ones end at an edge, so there the skyline starts just beyond it
        FAR.near.value[0] = PBR.ready ? near - 60 : near + 100;
        FAR.near.value[1] = PBR.ready ? near + 60 : near + 160;
        if (this.sky) this.refill(camPos.x, camPos.z, FAR.near.value[0]);
        FAR.night.value = sky ? sky.dusk : 0;
        // the share of windows lit, as the near facade's (world/city.js)
        const h = sky ? sky.hour : 13;
        FAR.lit.value = h >= 17 && h < 22 ? 0.42 : h >= 22 || h < 1 ? 0.32 : h < 5 ? 0.14 : h < 8 ? 0.28 : 0.25;
    }
}
