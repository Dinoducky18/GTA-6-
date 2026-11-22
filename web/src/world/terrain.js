// The ground: a height-field mesh in chunks with two levels of detail, coloured by a
// painted map of the island (grass, sand, paving, desert, forest floor) and a tiling
// grain close up. Rock shows where it is steep; rain darkens it.

import * as THREE from 'three';
import { WORLD, HM_NX, HM_NZ, D } from './plan.js';
import { fbm2, clamp, smoothstep } from '../core/rng.js';

const CHUNK = 64;   // cells of 4 m: 256 m chunks

const GROUND_COLORS = {
    plaza: [176, 172, 162], cobble: [138, 128, 116], grass: [104, 146, 72], concrete: [150, 148, 140], dirt: [125, 106, 80],
    desert: [201, 176, 131], forest: [79, 95, 60], park: [100, 150, 70], path: [190, 174, 138], apron: [120, 120, 118], sand: [214, 196, 154],
};
const DISTRICT_GROUND = {
    [D.DOWNTOWN]: [112, 140, 78], [D.HARBORSIDE]: [128, 128, 118], [D.BOARDWALK]: [176, 166, 120], [D.OLD_QUARTER]: [116, 136, 80],
    [D.SUNSET_HILLS]: [108, 150, 74], [D.RUSTBELT]: [122, 108, 82], [D.AIRFIELD]: [196, 172, 128], [D.PINE_RIDGE]: [74, 92, 56], [D.SEA]: [150, 140, 110],
};

export function paintAlbedo(plan, content, scale = 1) {
    const W = Math.round(2048 * scale), H = Math.round(W * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const sx = (WORLD.x1 - WORLD.x0) / W, sz = (WORLD.z1 - WORLD.z0) / H;
    for (let j = 0; j < H; j++) {
        const z = WORLD.z0 + (j + 0.5) * sz;
        for (let i = 0; i < W; i++) {
            const x = WORLD.x0 + (i + 0.5) * sx;
            const h = plan.heightRaw(x, z);
            const dist = plan.district(x, z);
            let col = DISTRICT_GROUND[dist] || DISTRICT_GROUND[D.SEA];
            let r = col[0], g = col[1], b = col[2];
            const n = fbm2(x / 60, z / 60, 3, 5);
            const n2 = fbm2(x / 14, z / 14, 2, 6);
            // dry and lush patches
            r += n * 18 + n2 * 8; g += n * 14 + n2 * 8; b += n * 6;
            if (dist === D.SUNSET_HILLS && n > 0.25) { r += 30; g += 10; b -= 5; }
            // beach sand near the water line, wet sand below it
            if (h < 3.6 && dist !== D.HARBORSIDE) {
                const t = smoothstep(3.6, 2.2, h);
                r = r + (214 - r) * t; g = g + (196 - g) * t; b = b + (154 - b) * t;
            }
            if (h < 0.6) { const t = smoothstep(0.6, -1.5, h); r *= 1 - 0.3 * t; g *= 1 - 0.28 * t; b *= 1 - 0.22 * t; }
            if (h < -3) { const t = smoothstep(-3, -20, h); r = r * (1 - t) + 120 * t; g = g * (1 - t) + 128 * t; b = b * (1 - t) + 110 * t; }
            // high ground: thinner grass, rock
            if (h > 90) { const t = smoothstep(90, 170, h); r = r + (128 - r) * t; g = g + (122 - g) * t; b = b + (108 - b) * t; }
            const k = (j * W + i) * 4;
            d[k] = clamp(r, 0, 255); d[k + 1] = clamp(g, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    // Lots and grounds.
    const toPx = (x, z) => [(x - WORLD.x0) / sx, (z - WORLD.z0) / sz];
    for (const gr of content.ground) {
        const col = GROUND_COLORS[gr.type];
        if (!col) continue;
        const [x0, y0] = toPx(gr.x0, gr.z0), [x1, y1] = toPx(gr.x1, gr.z1);
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${gr.type === 'park' ? 0.75 : 0.92})`;
        if (gr.type === 'park') {
            ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, 7); ctx.fill();
        } else ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    // Soft shade under trees.
    ctx.fillStyle = 'rgba(30,40,20,0.22)';
    for (const t of content.trees) {
        const [x, y] = toPx(t.x, t.z);
        ctx.beginPath(); ctx.arc(x, y, 2.2 * t.s / sx, 0, 7); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    // canvas row 0 is the north edge (z0) and the shader maps z0 to v = 0: no flip, or
    // the whole island is painted mirrored north to south
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
}

export function terrainMaterial(albedo, detail) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.userData.uWet = { value: 0 };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uAlbedo = { value: albedo };
        sh.uniforms.uDetail = { value: detail };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uWorld = { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vWP; varying vec3 vWN;
                uniform sampler2D uAlbedo; uniform sampler2D uDetail; uniform float uWet; uniform vec4 uWorld;`)
            .replace('#include <map_fragment>', `
                vec2 auv = (vWP.xz - uWorld.xy) / uWorld.zw;
                vec3 base = texture2D(uAlbedo, auv).rgb;
                vec3 dt = texture2D(uDetail, vWP.xz / 3.1).rgb;
                vec3 dt2 = texture2D(uDetail, vWP.xz / 23.0).rgb;
                float grainF = (dt.r - 0.5) * 0.22 + (dt2.g - 0.5) * 0.35;
                base *= 1.0 + grainF;
                float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
                vec3 rock = vec3(0.42, 0.40, 0.36) * (0.85 + (dt2.g - 0.5) * 0.6 + (dt.r - 0.5) * 0.25);
                base = mix(base, rock, smoothstep(0.32, 0.55, slope));
                // underwater: a little blue-green
                base = mix(base, base * vec3(0.7, 0.85, 0.85), smoothstep(0.5, -2.0, vWP.y));
                float wetK = uWet * smoothstep(-0.5, 1.0, vWP.y);
                base *= 1.0 - 0.35 * wetK;
                diffuseColor.rgb *= base;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.55, uWet);');
    };
    return mat;
}

export class Terrain {
    constructor(plan, material) {
        this.plan = plan;
        this.group = new THREE.Group();
        this.chunks = [];
        const ncx = Math.ceil((HM_NX - 1) / CHUNK), ncz = Math.ceil((HM_NZ - 1) / CHUNK);
        for (let cj = 0; cj < ncz; cj++) {
            for (let ci = 0; ci < ncx; ci++) {
                const i0 = ci * CHUNK, j0 = cj * CHUNK;
                const i1 = Math.min(HM_NX - 1, i0 + CHUNK), j1 = Math.min(HM_NZ - 1, j0 + CHUNK);
                let minH = 1e9, maxH = -1e9;
                for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = plan.hm[j * HM_NX + i]; minH = Math.min(minH, h); maxH = Math.max(maxH, h); }
                if (maxH < -12) continue;   // deep sea floor: never seen through the water
                const near = new THREE.Mesh(this.build(i0, j0, i1, j1, 1), material);
                const far = new THREE.Mesh(this.build(i0, j0, i1, j1, 4), material);
                for (const m of [near, far]) { m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); }
                far.visible = false;
                const cx = WORLD.x0 + (i0 + i1) / 2 * WORLD.cell, cz = WORLD.z0 + (j0 + j1) / 2 * WORLD.cell;
                this.chunks.push({ near, far, cx, cz, minH, maxH });
            }
        }
    }

    build(i0, j0, i1, j1, step) {
        const plan = this.plan;
        const nx = Math.floor((i1 - i0) / step) + 1, nz = Math.floor((j1 - j0) / step) + 1;
        // the grid, plus one dropped vertex under every edge vertex for the skirts
        const edgeCount = 2 * nx + 2 * (nz - 2);
        const verts = nx * nz + edgeCount;
        const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3);
        const idx = [];
        const n = new THREE.Vector3();
        let v = 0;
        const put = (i, j, drop) => {
            if (v >= verts) throw new Error('terrain: vertex budget exceeded');
            const x = WORLD.x0 + i * WORLD.cell, z = WORLD.z0 + j * WORLD.cell;
            const h = plan.hm[Math.min(HM_NZ - 1, j) * HM_NX + Math.min(HM_NX - 1, i)];
            pos[v * 3] = x; pos[v * 3 + 1] = h - drop; pos[v * 3 + 2] = z;
            plan.normalAt(x, z, n);
            nor[v * 3] = n.x; nor[v * 3 + 1] = n.y; nor[v * 3 + 2] = n.z;
            return v++;
        };
        const grid = [];
        for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) grid.push(put(i0 + a * step, j0 + b * step, 0));
        for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) {
            const p = grid[b * nx + a], q = grid[b * nx + a + 1], r = grid[(b + 1) * nx + a], s = grid[(b + 1) * nx + a + 1];
            idx.push(p, r, q, q, r, s);
        }
        // Skirts hide cracks between levels of detail: each edge vertex gets one vertex
        // dropped 3 m below it (shared by the two skirt quads that meet there), and the
        // skirt is drawn from both sides.
        const dropOf = new Map();
        const dropped = (top) => {
            let d = dropOf.get(top);
            if (d === undefined) {
                const i = Math.round((pos[top * 3] - WORLD.x0) / WORLD.cell), j = Math.round((pos[top * 3 + 2] - WORLD.z0) / WORLD.cell);
                d = put(i, j, 3);
                dropOf.set(top, d);
            }
            return d;
        };
        const skirt = (list) => {
            for (let k = 0; k < list.length - 1; k++) {
                const a = list[k], b = list[k + 1];
                const a2 = dropped(a), b2 = dropped(b);
                idx.push(a, a2, b, b, a2, b2);
                idx.push(a, b, a2, b, b2, a2);
            }
        };
        const top = [], bottom = [], left = [], right = [];
        for (let a = 0; a < nx; a++) { top.push(grid[a]); bottom.push(grid[(nz - 1) * nx + a]); }
        for (let b = 0; b < nz; b++) { left.push(grid[b * nx]); right.push(grid[b * nx + nx - 1]); }
        skirt(top); skirt(bottom); skirt(left); skirt(right);
        // every index must point at a real vertex (a bad one is dropped by some browsers
        // and stretched to the origin by others)
        let maxIdx = 0;
        for (let k = 0; k < idx.length; k++) if (idx[k] > maxIdx) maxIdx = idx[k];
        if (maxIdx >= v) throw new Error(`terrain: index ${maxIdx} out of range (${v} vertices)`);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
        g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
        g.computeBoundingSphere();
        return g;
    }

    update(camPos, drawDistance) {
        for (const c of this.chunks) {
            const d = Math.hypot(c.cx - camPos.x, c.cz - camPos.z);
            const vis = d < drawDistance + 200;
            const near = d < 420;
            c.near.visible = vis && near;
            c.far.visible = vis && !near;
        }
    }
}
