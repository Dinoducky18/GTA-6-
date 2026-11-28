// The far ring: what there is to see beyond the land that is built in detail, so that
// the horizon is never empty and nothing seems to be still loading, however short the
// draw distance:
//   - the whole land as one coarse mesh (a vertex every 64 m), coloured like the ground
//     (fields, forest, town), a little below the real ground so that it only shows where
//     the detailed terrain has ended; over woods it rises into a dark canopy there;
//   - the city's skyline: every tall building of the towered districts as a plain box
//     (their real sizes: the same generator that builds them is asked once, at the start).
// Both are drawn with world/pbr/far.js: the haze is capped for them, and the skyline
// gives way by dither where the real buildings stand. A handful of draw calls in all.

import * as THREE from 'three';
import { WORLD, HM_NX, HM_NZ, GRID, DISTRICTS, D } from './plan.js';
import { miamiSkyline } from './miami/build.js';
import { KIND_GROUND, GROUND_COLORS } from './terrain.js';
import { FAC } from './styles.js';
import { farMaterial, FAR } from './pbr/far.js';
import { PBR } from './pbr/pbr.js';

const STEP = 16;        // heightmap cells between vertices: 64 m
const WOODS = new Set(['ridge', 'forest', 'woods']);
const UPV = new THREE.Vector3(0, 1, 0);
const TOWERS = new Set(['downtown', 'midtown', 'beach', 'towers', 'deco']);
const TALL = 20;        // metres: what counts for the skyline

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
            mesh.renderOrder = -5;
            this.group.add(mesh);
        }
    }

    // The tall buildings of the towered districts, from the generator that builds them.
    skyline(plan, C) {
        const S = C.CHUNK, items = [];
        const c0x = Math.floor(WORLD.x0 / S), c1x = Math.ceil(WORLD.x1 / S), c0z = Math.floor(WORLD.z0 / S), c1z = Math.ceil(WORLD.z1 / S);
        for (let cj = c0z; cj < c1z; cj++) for (let ci = c0x; ci < c1x; ci++) {
            const d = plan.district((ci + 0.5) * S, (cj + 0.5) * S);
            if (d === D.SEA || DISTRICTS[d].miami || !TOWERS.has(DISTRICTS[d].kind)) continue;
            const ch = C.newChunk(ci, cj);
            while (!C.stepChunk(ch));
            for (const b of ch.boxes) if (b.h - b.bury >= TALL || b.y0 + b.h - plan.heightAt(b.x, b.z) >= TALL * 2) items.push(b);
        }
        for (const b of C.boxes) if (b.h - b.bury >= TALL) items.push(b);       // the landmarks' own
        // the Miami quarter's, from the map data: its towers (35 m and up; its many lower blocks would add
        // triangles to every view of the old city, where the quarter is seen far off across the strait)
        for (const b of miamiSkyline(plan, 35)) items.push(b);
        this.count = items.length;
        if (!items.length) return;
        const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
        const mesh = new THREE.InstancedMesh(geo, farMaterial({ instanced: true, dither: true, windows: true }), items.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
        const GLASS = new Set([FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD]);
        items.forEach((b, i) => {
            mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y0, b.z), b.rot ? q.setFromAxisAngle(UPV, b.rot) : q.identity(), s.set(b.w, b.h, b.d)));
            mesh.setColorAt(i, (GLASS.has(b.style) ? c.setRGB(0.26, 0.36, 0.46) : b.style === FAC.HOTEL || b.style === FAC.STUCCO ? c.setRGB(0.78, 0.66, 0.6) : c.setRGB(0.55, 0.55, 0.53)).multiplyScalar(0.86 + 0.28 * ((b.seed * 7.3) % 1)));
        });
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        this.sky = mesh;
    }

    // near: where the detailed buildings end (metres from the camera).
    update(camPos, near, sky) {
        // the photographic materials thin out by dither over the same band; the painted
        // ones end at an edge, so there the skyline starts just beyond it
        FAR.near.value[0] = PBR.ready ? near - 60 : near + 100;
        FAR.near.value[1] = PBR.ready ? near + 60 : near + 160;
        if (this.sky) this.sky.material.emissive.setScalar(0.05 * (sky ? sky.dusk : 0));
        FAR.night.value = sky ? sky.dusk : 0;
    }
}
