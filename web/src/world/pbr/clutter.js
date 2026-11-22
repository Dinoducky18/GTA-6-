// Ground clutter and grass.
//   decals   flat cut-outs on the ground and on walls: manhole covers and worn patches
//            along the roads (more where roads are worn), fallen leaves round broadleaf
//            trees, tags on the walls of old and industrial buildings
//   grass    tufts of photographed blades that follow the camera over every lawn and
//            verge (a mask of the island says where turf is: not on roads, lots of
//            hard ground, buildings, sand or forest floor), swaying in the wind
// All of it is placed by rule (zone class, surface type, what grows nearby).

import * as THREE from 'three';
import { NearField, makeInstanced } from '../nearfield.js';
import { ROAD_BY_ID, WORLD, HM_NX, HM_NZ } from '../plan.js';
import { Rng, hash2 } from '../../core/rng.js';
import { FAC } from '../styles.js';
import { TREE } from '../lots.js';
import { ZONE } from './zones.js';
import { pixelTexture } from '../../assets/textures.js';

const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

// Per 4 m cell: road (carriageway and pavement) and turf (0 none, 1 thin, 2 lawn).
export function buildMasks(plan, C, zones) {
    const road = new Uint8Array(HM_NX * HM_NZ), turf = new Uint8Array(HM_NX * HM_NZ);
    const cell = (x, z) => {
        const i = Math.round((x - WORLD.x0) / WORLD.cell), j = Math.round((z - WORLD.z0) / WORLD.cell);
        return i < 0 || j < 0 || i >= HM_NX || j >= HM_NZ ? -1 : j * HM_NX + i;
    };
    for (const e of plan.edges) {
        const A = plan.nodes[e.a], B = plan.nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const half = cls.width / 2 + cls.walk + 1.5, n = Math.ceil(e.len / 2);
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        for (let k = 0; k <= n; k++) for (let o = -half; o <= half; o += 2) {
            const c = cell(A.x + dx * e.len * k / n - dz * o, A.z + dz * e.len * k / n + dx * o);
            if (c >= 0) road[c] = 1;
        }
    }
    for (let j = 0; j < HM_NZ; j++) for (let i = 0; i < HM_NX; i++) {
        const k = j * HM_NX + i;
        if (road[k] || C.occ[k] >= 2) continue;
        const x = WORLD.x0 + i * WORLD.cell, z = WORLD.z0 + j * WORLD.cell;
        const h = plan.hm[k];
        if (h < 3.8) continue;
        const zc = zones.classAt(x, z);
        if (zc === ZONE.INDUSTRIAL) continue;
        const [pine, dry] = zones.vegAt(x, z);
        if (pine > 0.4 || dry > 0.3 || h > 85) continue;
        turf[k] = 1;
    }
    const HARD = new Set(['plaza', 'cobble', 'concrete', 'apron', 'dirt', 'desert', 'path', 'sand', 'forest']);
    for (const gr of C.ground) {
        const v = HARD.has(gr.type) ? 0 : (gr.type === 'park' || gr.type === 'grass') ? 2 : -1;
        if (v < 0) continue;
        const i0 = Math.max(0, Math.floor((gr.x0 - WORLD.x0) / WORLD.cell)), i1 = Math.min(HM_NX - 1, Math.ceil((gr.x1 - WORLD.x0) / WORLD.cell));
        const j0 = Math.max(0, Math.floor((gr.z0 - WORLD.z0) / WORLD.cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((gr.z1 - WORLD.z0) / WORLD.cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * HM_NX + i;
            if (v === 0) turf[k] = 0;
            else if (!road[k] && C.occ[k] < 2 && plan.hm[k] > 1.5) turf[k] = 2;
        }
    }
    return { road, turf, cell };
}

// ------------------------------------------------------------------------ decals
function decalMaterial(tex, opts = {}) {
    const mat = new THREE.MeshStandardMaterial({
        map: tex, transparent: true, depthWrite: false, alphaTest: 0.04, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0,
        polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, side: opts.upright ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aUvRect;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aUvRect.xy + uv * aUvRect.zw;');
    };
    mat.customProgramCacheKey = () => 'nh-decal';
    return mat;
}

function decalField(city, tex, items, opts) {
    if (!items.length) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    if (!opts.upright) geo.rotateX(-Math.PI / 2);
    const mesh = makeInstanced(geo, decalMaterial(tex, opts), Math.min(items.length, opts.cap), true, [{ name: 'aUvRect', size: 4 }]);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    city.fields.push(new NearField(mesh, items, {
        radius: opts.radius,
        matrixOf: (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(0, b.rot, 0)), _s.set(b.w, opts.upright ? b.h : 1, opts.upright ? 1 : b.h)),
        colorOf: (b, c) => c.setRGB(b.r ?? 1, b.g ?? 1, b.b ?? 1),
        extra: [{ name: 'aUvRect', size: 4, fill: (b, a, o) => { a[o] = b.u; a[o + 1] = b.v; a[o + 2] = b.uw; a[o + 3] = b.vh; } }],
    }));
    city.scene.add(mesh);
}

export function buildDecals(city, P) {
    const plan = city.plan, C = city.C, zones = P.zones, q = city.quality;
    const rng = new Rng(4711);
    const tex = (use) => { const a = P.atlas[use]; return a ? pixelTexture(a.data, a.size, a.size, { aniso: 4 }) : null; };
    const k = { low: 0.5, medium: 0.8, high: 1, ultra: 1.3 }[q.name] || 1;
    const manholes = [], damage = [], leaves = [], tags = [];
    const WEAR = [0.35, 0.3, 0.6, 0.15, 1.0];
    for (const e of plan.edges) {
        const cls = ROAD_BY_ID[e.cls];
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, yaw = Math.atan2(dx, dz);
        for (let s = 14 + rng.float(0, 30); s < e.len - 14; s += rng.float(35, 80)) {
            const o = (rng.chance(0.5) ? 1 : -1) * rng.float(0.8, cls.width / 2 - 1.2);
            manholes.push({ x: A.x + dx * s + rx * o, y: plan.edgeHeight(e, s / e.len) + 0.045, z: A.z + dz * s + rz * o, rot: rng.float(0, 6.28), w: 0.82, h: 0.82, u: 0, v: 0, uw: 1, vh: 1 });
        }
        const wear = WEAR[zones.classAt((A.x + B.x) / 2, (A.z + B.z) / 2)] ?? 0.4;
        for (let s = 12; s < e.len - 12; s += 9) {
            if (!rng.chance(0.05 + 0.3 * wear)) continue;
            const o = rng.float(-1, 1) * (cls.width / 2 - 1.5), w = rng.float(2.2, 5.5), row = rng.int(0, 3), g = rng.float(0.18, 0.34);
            damage.push({ x: A.x + dx * s + rx * o, y: plan.edgeHeight(e, s / e.len) + 0.04, z: A.z + dz * s + rz * o, rot: yaw + Math.PI / 2 + rng.float(-0.25, 0.25), w, h: w * 0.25, u: 0, v: row * 0.25, uw: 1, vh: 0.25, r: g, g, b: g });
        }
    }
    for (const t of C.trees) {
        if (t.type !== TREE.BROAD || !rng.chance(0.6 * k)) continue;
        const n = rng.int(3, 7);
        for (let i = 0; i < n; i++) {
            const a = rng.float(0, 6.28), d = Math.sqrt(rng.next()) * 3.2 * t.s, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
            const size = rng.float(0.16, 0.3), au = rng.next();
            leaves.push({ x, y: Math.max(plan.heightAt(x, z), t.y) + 0.2, z, rot: rng.float(0, 6.28), w: size, h: size, u: rng.int(0, 1) * 0.5, v: rng.int(0, 1) * 0.5, uw: 0.5, vh: 0.5,
                r: 0.8 + au * 0.9, g: 0.9 - au * 0.25, b: 0.5 - au * 0.3 });
        }
    }
    const TAGGED = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.FACTORY, FAC.METAL_SHED, FAC.CONCRETE, FAC.STUCCO]);
    for (const b of C.boxes) {
        if (!TAGGED.has(b.style) || (b.flags & 1) || b.h - b.bury < 3) continue;
        const p = b.style === FAC.FACTORY || b.style === FAC.METAL_SHED ? 0.3 : 0.1;
        for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (!rng.chance(p)) continue;
            const len = ax ? b.d : b.w, o = rng.float(-0.35, 0.35) * len, w = rng.float(1.4, 2.8), c = rng.int(0, 15);
            const x = b.x + ax * (b.w / 2 + 0.03) + (ax ? 0 : o), z = b.z + az * (b.d / 2 + 0.03) + (ax ? o : 0);
            const g = plan.heightAt(b.x + ax * (b.w / 2 + 0.8), b.z + az * (b.d / 2 + 0.8));
            tags.push({ x, y: g + rng.float(1.0, 1.9), z, rot: Math.atan2(ax, az), w, h: w * 0.62, u: (c % 4) * 0.25, v: Math.floor(c / 4) * 0.25, uw: 0.25, vh: 0.25, r: 0.9, g: 0.9, b: 0.9 });
        }
    }
    const tm = tex('manhole'), td = tex('damage'), tl = tex('leaves'), tg = tex('graffiti');
    if (tm) decalField(city, tm, manholes, { radius: 160, cap: 400, rough: 0.5, metal: 0.6 });
    if (td) decalField(city, td, damage, { radius: 200, cap: 600 });
    if (tl) decalField(city, tl, leaves, { radius: 45, cap: Math.round(2500 * k) });
    if (tg) decalField(city, tg, tags, { radius: 220, cap: 300, upright: true });
    return manholes.length + damage.length + leaves.length + tags.length;
}

// ------------------------------------------------------------------------ grass
const GRASS_Q = { low: null, medium: { r: 26, cell: 1.0 }, high: { r: 38, cell: 0.8 }, ultra: { r: 52, cell: 0.7 } };

export class Grass {
    constructor(city, P) {
        const q = GRASS_Q[city.quality.name];
        const at = P.atlas.blades;
        this.ok = !!(q && at);
        if (!this.ok) return;
        this.plan = city.plan; this.masks = P.masks; this.q = q;
        this.cap = Math.ceil(Math.PI * q.r * q.r / (q.cell * q.cell) * 0.75);
        // three crossed cards of blades; the normal points up, so a tuft is lit like the lawn
        const pos = [], uv = [], nor = [], idx = [];
        for (let k = 0; k < 3; k++) {
            const a = k * Math.PI / 3 + 0.3, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, o = pos.length / 3;
            pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
            uv.push(0, 1, 1, 1, 1, 0, 0, 0);
            nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
            idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        const mat = new THREE.MeshStandardMaterial({ map: pixelTexture(at.data, at.size, at.size, { aniso: 2 }), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, alphaToCoverage: !!city.quality.antialias });
        this.uTime = { value: 0 }; this.uCam = { value: new THREE.Vector3() };
        mat.onBeforeCompile = (sh) => {
            sh.uniforms.uTime = this.uTime; sh.uniforms.uCam = this.uCam; sh.uniforms.uR = { value: q.r };
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uCam; uniform float uR;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    {
                        vec3 ip = instanceMatrix[3].xyz;
                        float d = distance(ip.xz, uCam.xz);
                        // tufts shrink into the ground towards the edge of the patch: nothing pops
                        transformed.y *= smoothstep(uR, uR * 0.6, d);
                        float w = sin(uTime * 1.7 + ip.x * 0.7 + ip.z * 0.5) + 0.5 * sin(uTime * 3.1 + ip.z * 1.3);
                        transformed.x += w * 0.07 * position.y; transformed.z += w * 0.04 * position.y;
                    }`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.15 - 0.6 * vMapUv.y;');
        };
        mat.customProgramCacheKey = () => 'nh-grass';
        this.mesh = makeInstanced(geo, mat, this.cap, true);
        this.mesh.frustumCulled = false;
        this.mesh.receiveShadow = true;
        city.scene.add(this.mesh);
        this.lastX = 1e9; this.lastZ = 1e9;
    }

    update(dt, cam, wind) {
        if (!this.ok) return;
        this.uTime.value += dt * (0.6 + wind);
        this.uCam.value.copy(cam);
        const dx = cam.x - this.lastX, dz = cam.z - this.lastZ;
        if (dx * dx + dz * dz < 25) return;
        this.lastX = cam.x; this.lastZ = cam.z;
        const { r, cell } = this.q, M = this.masks, plan = this.plan;
        const arr = this.mesh.instanceMatrix.array, col = this.mesh.instanceColor.array;
        const i0 = Math.floor((cam.x - r) / cell), i1 = Math.ceil((cam.x + r) / cell), j0 = Math.floor((cam.z - r) / cell), j1 = Math.ceil((cam.z + r) / cell);
        let n = 0;
        const cap = this.cap, r2 = r * r;
        for (let j = j0; j <= j1 && n < cap; j++) for (let i = i0; i <= i1 && n < cap; i++) {
            const h1 = hash2(i, j, 77);
            const x = (i + h1) * cell, z = (j + hash2(i, j, 78)) * cell;
            const ddx = x - cam.x, ddz = z - cam.z;
            if (ddx * ddx + ddz * ddz > r2) continue;
            const c = M.cell(x, z);
            if (c < 0) continue;
            const t = M.turf[c];
            if (!t || (t === 1 && h1 > 0.45)) continue;
            const y = plan.heightAt(x, z);
            const h2 = hash2(i, j, 79), a = h2 * 6.283, w = 0.55 + 0.5 * h1, hgt = (t === 2 ? 0.26 : 0.34) + 0.22 * h2;
            const ca = Math.cos(a) * w, sa = Math.sin(a) * w, o = n * 16;
            arr[o] = ca; arr[o + 1] = 0; arr[o + 2] = -sa; arr[o + 3] = 0;
            arr[o + 4] = 0; arr[o + 5] = hgt; arr[o + 6] = 0; arr[o + 7] = 0;
            arr[o + 8] = sa; arr[o + 9] = 0; arr[o + 10] = ca; arr[o + 11] = 0;
            arr[o + 12] = x; arr[o + 13] = y - 0.02; arr[o + 14] = z; arr[o + 15] = 1;
            const g = 0.75 + 0.5 * hash2(i, j, 80);
            col[n * 3] = 0.85 * g + (t === 1 ? 0.25 : 0); col[n * 3 + 1] = 1.05 * g; col[n * 3 + 2] = 0.6 * g;
            n++;
        }
        this.mesh.count = n;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.mesh.instanceColor.needsUpdate = true;
    }
}
