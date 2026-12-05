// What grows in the swamp's water, near the camera: sawgrass in tufts out of the shallow
// water (the near field, every few metres, swaying in the wind; a far field of larger,
// sparser clumps out to a few hundred metres, so the prairie reads as grass and not as a
// lake), and lily pads with a few white flowers on the sloughs, the lakes and the domes.
// Beyond the far field the terrain's own sawgrass gold and the water's grass fade (water.js)
// carry the look. Three instanced draws, made from the plan by rule (world/everglades/swamp.js),
// placed by hash so they come back the same; nothing is kept per chunk.

import * as THREE from 'three';
import { hash2, fbm2, smoothstep } from '../../core/rng.js';
import { sloughAt } from './swamp.js';

// near radius and cell, far radius and cell, lily pad radius
const Q = {
    low: { r: 44, cell: 1.25, R: 200, CELL: 4.2, lily: 50 },
    medium: { r: 56, cell: 1.1, R: 250, CELL: 3.8, lily: 60 },
    high: { r: 68, cell: 1.15, R: 300, CELL: 3.8, lily: 70 },
    ultra: { r: 84, cell: 1.0, R: 360, CELL: 3.4, lily: 80 },
};

// A tuft of sawgrass: blades from a base, curving out and up, olive at the foot and pale
// gold at the tips (vertex colours; no texture, so it is the same in both builds).
function tuftGeometry(blades = 9) {
    const pos = [], col = [], nor = [];
    // (linear colours: olive at the foot, sawgrass gold, pale straw at the tips)
    const base = [0.07, 0.08, 0.025], mid = [0.24, 0.2, 0.06], tip = [0.48, 0.38, 0.14];
    for (let b = 0; b < blades; b++) {
        const a = b * 2.399 + 0.3, lean = 0.15 + 0.35 * ((b * 7) % 5) / 4, h = 0.8 + 0.5 * ((b * 3) % 4) / 3;
        const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * 0.06, sz = dx * 0.06;
        const r0 = 0.1 + 0.1 * ((b * 5) % 3) / 2;
        // two segments: the blade bends outwards near the top
        const p0 = [dx * r0, 0, dz * r0], p1 = [dx * (r0 + lean * 0.45), h * 0.6, dz * (r0 + lean * 0.45)], p2 = [dx * (r0 + lean * 1.35), h, dz * (r0 + lean * 1.35)];
        const quad = (A, B, wa, wb, ca, cb) => {
            const v = [[A[0] - sx * wa, A[1], A[2] - sz * wa], [A[0] + sx * wa, A[1], A[2] + sz * wa], [B[0] + sx * wb, B[1], B[2] + sz * wb], [B[0] - sx * wb, B[1], B[2] - sz * wb]];
            for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...v[k]); col.push(...(k < 2 ? ca : cb)); nor.push(dx * 0.4, 0.9, dz * 0.4); }
        };
        quad(p0, p1, 1, 0.75, base, mid);
        // (the tip as one triangle)
        const v = [[p1[0] - sx * 0.75, p1[1], p1[2] - sz * 0.75], [p1[0] + sx * 0.75, p1[1], p1[2] + sz * 0.75], p2];
        for (const k of [0, 1, 2]) { pos.push(...v[k]); col.push(...(k < 2 ? mid : tip)); nor.push(dx * 0.4, 0.9, dz * 0.4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
}
// A lily pad: a flat disc with its notch (and, on some, a white flower on top: a second
// instance kind would cost a draw; the flower is part of every pad, mirrored under the water on most)
function padGeometry() {
    const pos = [], col = [], nor = [];
    const n = 10, g0 = [0.03, 0.075, 0.018], g1 = [0.055, 0.12, 0.03];
    for (let k = 0; k < n; k++) {
        const a0 = 0.35 + k / n * (Math.PI * 2 - 0.7), a1 = 0.35 + (k + 1) / n * (Math.PI * 2 - 0.7);
        pos.push(0, 0, 0, Math.cos(a1) * 0.5, 0, Math.sin(a1) * 0.5, Math.cos(a0) * 0.5, 0, Math.sin(a0) * 0.5);
        col.push(...g1, ...g0, ...g0); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    // the flower: a few petals in a small pyramid (its height is the instance's y scale)
    const w = [0.85, 0.84, 0.78], y = [0.85, 0.6, 0.08];
    for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2;
        pos.push(0.1, 0.0, 0, 0.1 + Math.cos(a) * 0.09, 0.07, Math.sin(a) * 0.09, 0.1 + Math.cos(a + 0.6) * 0.09, 0.07, Math.sin(a + 0.6) * 0.09);
        col.push(...y, ...w, ...w); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
}

export class SwampFlora {
    constructor(world, scene, quality) {
        this.world = world; this.plan = world.plan;
        this.perfName = 'swamp flora';
        this.uTime = { value: 0 }; this.uCam = { value: new THREE.Vector3() }; this.uR = { value: new THREE.Vector4() };
        this.setQuality(quality);
        this.stats = { near: 0, far: 0, lily: 0, ms: 0 };
        const P = (world.content.everglades || {}).places || {};
        this.clear = [];
        if (P.dock && P.dock.gate) this.clear.push({ x0: P.dock.gate.x - 6, x1: P.dock.end.x + 14, z0: P.dock.end.z - 20, z1: P.dock.end.z + 20 });
        const grassMat = (far) => {
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
            m.onBeforeCompile = (sh) => {
                sh.uniforms.uTime = this.uTime; sh.uniforms.uCam = this.uCam; sh.uniforms.uR = this.uR;
                sh.vertexShader = sh.vertexShader
                    .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uCam; uniform vec4 uR;')
                    .replace('#include <begin_vertex>', `#include <begin_vertex>
                        {
                            vec3 ip = instanceMatrix[3].xyz;
                            float d = distance(ip.xz, uCam.xz);
                            // shrink into the water at the edges of the field: nothing pops
                            ${far ? 'transformed.y *= smoothstep(uR.z, uR.z * 0.82, d) * smoothstep(uR.x * 0.7, uR.x, d);' : 'transformed.y *= smoothstep(uR.x, uR.x * 0.7, d);'}
                            float w = sin(uTime * 1.4 + ip.x * 0.3 + ip.z * 0.21) + 0.5 * sin(uTime * 2.6 + ip.z * 0.9);
                            transformed.x += w * 0.06 * position.y * position.y; transformed.z += w * 0.035 * position.y * position.y;
                        }`);
            };
            m.customProgramCacheKey = () => 'nh-sawgrass' + (far ? '-far' : '');
            // (round 22: the sawgrass is left on the camera's reprojection, as before: its own motion vectors measured 3.5 to 4.8 % of a
            // frame in the swamp, over the round's budget. To try them: m.userData.motionSway = { kind: 'grass', from: far ? () => this.uR.value.x * 0.7 : 0, speed: far ? 1.3 : 0.52 };)
            return m;
        };
        const mk = (geo, mat, cap) => {
            const mesh = new THREE.InstancedMesh(geo, mat, cap);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
            scene.add(mesh);
            return mesh;
        };
        const q = this.q;
        this.capNear = Math.ceil(Math.PI * Q.ultra.r * Q.ultra.r / (Q.ultra.cell ** 2) * 0.8);
        this.capFar = Math.ceil(Math.PI * Q.ultra.R * Q.ultra.R / (Q.ultra.CELL ** 2) * 0.6);
        this.capLily = 6000;
        this.near = mk(tuftGeometry(9), grassMat(false), this.capNear); this.near.name = 'sawgrass';
        this.far = mk(tuftGeometry(5), grassMat(true), this.capFar); this.far.name = 'sawgrass far';
        this.lily = mk(padGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide }), this.capLily); this.lily.name = 'lily pads';
        this.lastN = { x: 1e9, z: 1e9 }; this.lastF = { x: 1e9, z: 1e9 }; this.lastL = { x: 1e9, z: 1e9 };
        void q;
    }
    setQuality(quality) {
        this.q = Q[quality && quality.name] || Q.medium;
        this.uR.value.set(this.q.r, this.q.cell, this.q.R, this.q.CELL);
        this.lastN = { x: 1e9, z: 1e9 }; this.lastF = { x: 1e9, z: 1e9 }; this.lastL = { x: 1e9, z: 1e9 };
    }
    // Does sawgrass grow here (and how thick, 0..1)? Shallow water and the mud just above it,
    // in the swamp, not on the slough's open water, the mangroves or anything built.
    grassAt(x, z, h) {
        // (the mud of the banks is bare: the gators and turtles lie there)
        if (h < -0.42 || h > 0.05) return 0;
        const plan = this.plan, m = plan.swampAt(x, z);
        if (m < 0.45) return 0;
        const d = plan.district(x, z);
        if (d === 255) return 0;
        const occ = this.world.content.occ;
        if (occ) { const i = Math.round((x + 6800) / 4), j = Math.round((z + 10480) / 4); if (occ[j * 3401 + i] >= 2) return 0; }
        if (plan.inland(x, z) < 240) return 0;              // (the mangrove coast)
        // (open water kept clear round the dock, where the airboats come and go)
        for (const r of this.clear) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return 0;
        const sl = sloughAt(x, z);
        return (1 - smoothstep(0.15, 0.45, sl)) * smoothstep(0.45, 0.8, m) * (0.55 + 0.45 * smoothstep(-0.3, 0.3, fbm2(x / 40, z / 40, 2, 651)));
    }

    update(dt, game) {
        const t0 = performance.now();
        const cam = game.camera.position;
        this.uTime.value += dt * (0.7 + (this.world.weather ? this.world.weather.wind || 0 : 0));
        this.uCam.value.copy(cam);
        const plan = this.plan;
        // nothing to do far from the swamp
        const near = plan.swampAt(cam.x, cam.z) > 0 || plan.swampAt(cam.x + 300, cam.z) > 0 || plan.swampAt(cam.x - 300, cam.z) > 0 || plan.swampAt(cam.x, cam.z + 300) > 0 || plan.swampAt(cam.x, cam.z - 300) > 0;
        if (!near) { this.near.count = this.far.count = this.lily.count = 0; this.near.visible = this.far.visible = this.lily.visible = false; this.lastN.x = this.lastF.x = this.lastL.x = 1e9; return; }
        const q = this.q;
        const moved = (l, d) => (cam.x - l.x) ** 2 + (cam.z - l.z) ** 2 > d * d;
        if (moved(this.lastN, q.r * 0.08)) { this.fillNear(cam); this.lastN = { x: cam.x, z: cam.z }; }
        else if (moved(this.lastF, q.R * 0.08)) { this.fillFar(cam); this.lastF = { x: cam.x, z: cam.z }; }
        else if (moved(this.lastL, q.lily * 0.12)) { this.fillLily(cam); this.lastL = { x: cam.x, z: cam.z }; }
        this.stats.ms = performance.now() - t0;
    }
    put(mesh, n, x, y, z, s, hs, a) {
        const arr = mesh.instanceMatrix.array, o = n * 16, c = Math.cos(a) * s, si = Math.sin(a) * s;
        arr[o] = c; arr[o + 1] = 0; arr[o + 2] = -si; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = hs; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = si; arr[o + 9] = 0; arr[o + 10] = c; arr[o + 11] = 0;
        arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }
    fillNear(cam) {
        const { r, cell } = this.q, plan = this.plan, cap = this.capNear, r2 = r * r;
        let n = 0;
        const i0 = Math.floor((cam.x - r) / cell), i1 = Math.ceil((cam.x + r) / cell), j0 = Math.floor((cam.z - r) / cell), j1 = Math.ceil((cam.z + r) / cell);
        for (let j = j0; j <= j1 && n < cap; j++) for (let i = i0; i <= i1 && n < cap; i++) {
            const h1 = hash2(i, j, 661);
            const x = (i + h1) * cell, z = (j + hash2(i, j, 662)) * cell;
            if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > r2) continue;
            const h = plan.heightAt(x, z), k = this.grassAt(x, z, h);
            if (k <= 0 || hash2(i, j, 663) > k * 1.3) continue;
            const s = 0.9 + 0.7 * hash2(i, j, 664);
            this.put(this.near, n++, x, h - 0.05, z, s, 1.05 + 0.6 * hash2(i, j, 665), h1 * 6.283);
        }
        this.near.count = n; this.near.visible = n > 0; this.near.instanceMatrix.needsUpdate = true;
        this.stats.near = n;
        this.near.instanceMatrix.clearUpdateRanges && this.near.instanceMatrix.clearUpdateRanges();
    }
    fillFar(cam) {
        const { R, CELL, r } = this.q, plan = this.plan, cap = this.capFar, R2 = R * R, ri2 = (r * 0.7) ** 2;
        let n = 0;
        const i0 = Math.floor((cam.x - R) / CELL), i1 = Math.ceil((cam.x + R) / CELL), j0 = Math.floor((cam.z - R) / CELL), j1 = Math.ceil((cam.z + R) / CELL);
        for (let j = j0; j <= j1 && n < cap; j++) for (let i = i0; i <= i1 && n < cap; i++) {
            const h1 = hash2(i, j, 671);
            const x = (i + h1) * CELL, z = (j + hash2(i, j, 672)) * CELL;
            const d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2;
            if (d2 > R2 || d2 < ri2) continue;
            const h = plan.heightAt(x, z), k = this.grassAt(x, z, h);
            if (k <= 0 || hash2(i, j, 673) > k * 1.2) continue;
            const s = 2.4 + 1.6 * hash2(i, j, 674);
            this.put(this.far, n++, x, h - 0.05, z, s, 1.1 + 0.5 * hash2(i, j, 675), h1 * 6.283);
        }
        this.far.count = n; this.far.visible = n > 0; this.far.instanceMatrix.needsUpdate = true;
        this.stats.far = n;
    }
    fillLily(cam) {
        const R = this.q.lily, plan = this.plan, cap = this.capLily, R2 = R * R, cell = 1.6;
        let n = 0;
        const i0 = Math.floor((cam.x - R) / cell), i1 = Math.ceil((cam.x + R) / cell), j0 = Math.floor((cam.z - R) / cell), j1 = Math.ceil((cam.z + R) / cell);
        for (let j = j0; j <= j1 && n < cap; j++) for (let i = i0; i <= i1 && n < cap; i++) {
            const h1 = hash2(i, j, 681);
            if (h1 > 0.5) continue;
            const x = (i + hash2(i, j, 682)) * cell, z = (j + hash2(i, j, 683)) * cell;
            if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > R2) continue;
            const h = plan.heightAt(x, z);
            if (h > -0.3 || h < -2.2 || plan.swampAt(x, z) < 0.6 || plan.inland(x, z) < 240) continue;
            // in patches, thickest near the edges of open water
            const patch = fbm2(x / 22, z / 22, 2, 685) + 0.35 * smoothstep(-1.2, -0.4, h);
            if (patch < 0.25 + h1) continue;
            // (no flower: the pad mirrored, its petals under the water; the material is two-sided)
            const s = 0.5 + 0.9 * hash2(i, j, 684), flower = hash2(i, j, 686) < 0.12 ? 1 : -1;
            this.put(this.lily, n++, x, 0.015, z, s, flower, h1 * 12.6);
        }
        this.lily.count = n; this.lily.visible = n > 0; this.lily.instanceMatrix.needsUpdate = true;
        this.stats.lily = n;
    }
}
