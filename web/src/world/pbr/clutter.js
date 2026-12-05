// Ground clutter and grass.
//   decals   flat cut-outs on the ground and on walls: manhole covers and worn patches
//            along the roads (more where roads are worn), fallen leaves round broadleaf
//            trees, tags on the walls of old and industrial buildings
//   grass    tufts of photographed blades that follow the camera over every lawn and
//            verge (a mask of the island says where turf is: not on roads, lots of
//            hard ground, buildings, sand or forest floor), swaying in the wind
// All of it is placed by rule (zone class, surface type, what grows nearby).

import * as THREE from 'three';
import { NearField, makeInstanced, chunkData } from '../nearfield.js';
import { ROAD_BY_ID, ROAD, WORLD, HM_NX, HM_NZ } from '../plan.js';
import { Rng, hash2 } from '../../core/rng.js';
import { FAC } from '../styles.js';
import { TREE } from '../lots.js';
import { ZONE } from './zones.js';
import { pixelTexture } from '../../assets/textures.js';
import { LEAF_SEASON } from '../foliage.js';     // (round 19)
import { IS_HD } from './surfq.js';

const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

const HARD = new Set(['plaza', 'cobble', 'concrete', 'apron', 'dirt', 'desert', 'path', 'sand', 'forest', 'plough', 'gravel', 'bunker', 'green']);
// 2 lawn, 3 ripe grain (tall, golden), 4 a green crop (tall), 1 thin grass
const TURF = { park: 2, grass: 2, lawn: 2, fairway: 2, wheat: 3, corn: 4, soy: 4, pasture: 1, hay: 1 };

// Per 4 m cell: road (carriageway and pavement) and turf (0 none, 1 thin, 2 lawn, 3 and 4
// crops). Made once for the whole land from the plan: where roads run, what the zone
// class and the vegetation say grows, what each lot's surface is. What is built on a
// chunk is cut out of the turf when the chunk comes into full detail (chunkMasks).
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
    // thin grass wherever the zone and the vegetation allow it (decided per 16 m, then cell by cell)
    const step = 4, hm = plan.hm;
    for (let j = 0; j < HM_NZ; j += step) for (let i = 0; i < HM_NX; i += step) {
        const x = WORLD.x0 + (i + 2) * WORLD.cell, z = WORLD.z0 + (j + 2) * WORLD.cell;
        if (hm[j * HM_NX + i] < -2) continue;
        const zc = zones.classAt(x, z);
        if (zc === ZONE.INDUSTRIAL || zc === ZONE.CENTRE || zc === ZONE.OLD) continue;
        if (zones.veg(x, z, 0) > 0.4 || zones.veg(x, z, 1) > 0.3) continue;
        for (let b = j; b < j + step && b < HM_NZ; b++) for (let a = i; a < i + step && a < HM_NX; a++) {
            const k = b * HM_NX + a, h = hm[k];
            if (h > 3.8 && h < 85 && !road[k]) turf[k] = 1;
        }
    }
    const masks = { road, turf, cell, plan, occ: C.occ };
    lotMasks(masks, C.grounds());
    return masks;
}
// The surfaces of lots: hard ground has no grass, lawns and crops their own kind.
function lotMasks(masks, grounds) {
    const { road, turf, plan, occ } = masks;
    for (const gr of grounds) {
        const v = HARD.has(gr.type) ? 0 : TURF[gr.type] ?? -1;
        if (v < 0) continue;
        const i0 = Math.max(0, Math.floor((gr.x0 - WORLD.x0) / WORLD.cell)), i1 = Math.min(HM_NX - 1, Math.ceil((gr.x1 - WORLD.x0) / WORLD.cell));
        const j0 = Math.max(0, Math.floor((gr.z0 - WORLD.z0) / WORLD.cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((gr.z1 - WORLD.z0) / WORLD.cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * HM_NX + i;
            if (v === 0) turf[k] = 0;
            else if (!road[k] && occ[k] < 2 && plan.hm[k] > 1.5) turf[k] = v;
        }
    }
}
// A chunk has been built: its lots as they really are, and no grass where something stands.
export function chunkMasks(masks, plan, ch) {
    lotMasks(masks, ch.ground);
    const i0 = Math.max(0, Math.floor((ch.x0 - 30 - WORLD.x0) / WORLD.cell)), i1 = Math.min(HM_NX - 1, Math.ceil((ch.x0 + ch.size + 30 - WORLD.x0) / WORLD.cell));
    const j0 = Math.max(0, Math.floor((ch.z0 - 30 - WORLD.z0) / WORLD.cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((ch.z0 + ch.size + 30 - WORLD.z0) / WORLD.cell));
    const turf = masks.turf, occ = masks.occ;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * HM_NX + i; if (occ[k] >= 2) turf[k] = 0; }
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

function decalField(city, tex, opts) {
    if (!tex) return null;
    const geo = new THREE.PlaneGeometry(1, 1);
    if (!opts.upright) geo.rotateX(-Math.PI / 2);
    const mesh = makeInstanced(geo, decalMaterial(tex, opts), opts.cap, true, [{ name: 'aUvRect', size: 4 }]);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    const f = new NearField(mesh, { radius: opts.radius, extra: [{ name: 'aUvRect', size: 4, fill: (b, a, o) => { a[o] = b.u; a[o + 1] = b.v; a[o + 2] = b.uw; a[o + 3] = b.vh; } }] });
    f.upright = !!opts.upright;
    city.fields.push(f);
    city.scene.add(mesh);
    return f;
}

// The four kinds of decal, empty: chunks fill them as they come into full detail.
export function decalFields(city, P) {
    const q = city.quality;
    const tex = (use) => { const a = P.atlas[use]; return a ? pixelTexture(a.data, a.size, a.size, { aniso: 4 }) : null; };
    const k = { low: 0.5, medium: 0.8, high: 1, ultra: 1.3 }[q.name] || 1;
    const out = {
        manhole: decalField(city, tex('manhole'), { radius: 160, cap: 400, rough: 0.5, metal: 0.6 }),
        damage: decalField(city, tex('damage'), { radius: 200, cap: 600 }),
        leaves: decalField(city, tex('leaves'), { radius: 45, cap: Math.round(2500 * k) }),
        tags: decalField(city, tex('graffiti'), { radius: 220, cap: 300, upright: true }),
    };
    for (const key of Object.keys(out)) if (!out[key]) delete out[key];
    return out;
}

const WEAR = [0.35, 0.3, 0.6, 0.15, 1.0, 0.12, 0.5];
const TAGGED = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.FACTORY, FAC.METAL_SHED, FAC.CONCRETE, FAC.STUCCO]);

export function chunkDecals(city, P, ch) {
    const plan = city.plan, zones = P.zones, q = city.quality, D = city.pbrDecals;
    if (!D) return;
    const rng = new Rng((4711 + (typeof ch.key === 'number' ? ch.key * 31 : 0)) >>> 0);
    const k = { low: 0.5, medium: 0.8, high: 1, ultra: 1.3 }[q.name] || 1;
    const manholes = [], damage = [], leaves = [], tags = [];
    for (const e of ch.edges || []) {
        if (e.cls === ROAD.DIRT.id) continue;        // no manholes or patched tar on a farm track
        const cls = ROAD_BY_ID[e.cls];
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, yaw = Math.atan2(dx, dz);
        for (let s = 14 + rng.float(0, 30); cls.walk > 0 && s < e.len - 14; s += rng.float(35, 80)) {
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
    for (const t of ch.trees) {
        // (leaves lie under the trees of streets and gardens; a wood has its own floor)
        if (t.type !== TREE.BROAD || !rng.chance(0.6 * k) || (zones.classAt(t.x, t.z) === ZONE.OPEN && !rng.chance(0.15))) continue;
        const n = rng.int(3, 7);
        for (let i = 0; i < n; i++) {
            const a = rng.float(0, 6.28), d = Math.sqrt(rng.next()) * 3.2 * t.s, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
            const size = rng.float(0.16, 0.3), au = rng.next();
            leaves.push({ x, y: Math.max(plan.heightAt(x, z), t.y) + 0.2, z, rot: rng.float(0, 6.28), w: size, h: size, u: rng.int(0, 1) * 0.5, v: rng.int(0, 1) * 0.5, uw: 0.5, vh: 0.5,
                r: 0.8 + au * 0.9, g: 0.9 - au * 0.25, b: 0.5 - au * 0.3 });
        }
    }
    for (const b of ch.boxes) {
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
    const put = (f, items) => {
        if (!f || !items.length) return;
        f.add(ch.key, chunkData(items, (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(0, b.rot, 0)), _s.set(b.w, f.upright ? b.h : 1, f.upright ? 1 : b.h)), (b, c) => c.setRGB(b.r ?? 1, b.g ?? 1, b.b ?? 1), ch.cx, ch.cz, ch.rad));
    };
    put(D.manhole, manholes); put(D.damage, damage); put(D.leaves, leaves); put(D.tags, tags);
}

// ------------------------------------------------------------------------ grass
const GRASS_Q = { low: null, medium: { r: 26, cell: 1.0 }, high: { r: 38, cell: 0.8 }, ultra: { r: 52, cell: 0.7 }, hd: { r: 60, cell: 0.62 } };

export class Grass {
    constructor(city, P) {
        // (round 19: the desktop HD edition, at Ultra, a wider and denser patch)
        const q = GRASS_Q[city.quality.name === 'ultra' && IS_HD ? 'hd' : city.quality.name];
        const at = P.atlas.blades;
        this.ok = !!(q && at);
        if (!this.ok) return;
        this.plan = city.plan; this.masks = P.masks; this.q = q;
        this.cap = Math.ceil(Math.PI * q.r * q.r / (q.cell * q.cell) * 0.75);
        // (round 9) room for the denser nearest ring (setDense): a second tuft per cell within 40 % of the radius
        this.dense = false; this.layDense = false;
        this.uDense = { value: 0 }; this.uSplit = { value: 1e9 };
        this.exBuf = new Float32Array(Math.ceil(Math.PI * (q.r * 0.4) ** 2 / (q.cell * q.cell) * 0.75) * 8);
        this.cap += Math.ceil(Math.PI * (q.r * 0.4) ** 2 / (q.cell * q.cell) * 0.75);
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
        this.uTime = { value: 0 }; this.uCam = { value: new THREE.Vector3() }; this.uGust = { value: 0 };
        mat.onBeforeCompile = (sh) => {
            sh.uniforms.uTime = this.uTime; sh.uniforms.uCam = this.uCam; sh.uniforms.uR = { value: q.r }; sh.uniforms.uDense = this.uDense; sh.uniforms.uSplit = this.uSplit;
            sh.uniforms.uLeafSeason = LEAF_SEASON; sh.uniforms.uGust = this.uGust;
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uCam; uniform float uR; uniform float uDense; uniform float uSplit; uniform vec2 uLeafSeason; uniform float uGust; varying float vDry;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    {
                        vec3 ip = instanceMatrix[3].xyz;
                        float d = distance(ip.xz, uCam.xz);
                        // tufts shrink into the ground towards the edge of the patch: nothing pops
                        transformed.y *= smoothstep(uR, uR * 0.6, d);
                        if (float(gl_InstanceID) >= uSplit) transformed.y *= uDense;      // (round 9: the denser nearest ring)
                        float w = sin(uTime * 1.7 + ip.x * 0.7 + ip.z * 0.5) + 0.5 * sin(uTime * 3.1 + ip.z * 1.3);
                        // (round 19) gusts that roll across the lawn as waves, stronger in a wind
                        float gw = sin(dot(ip.xz, vec2(0.21, 0.13)) - uTime * 2.4) * 0.5 + 0.5;
                        w += gw * gw * uGust * 2.2;
                        transformed.x += w * 0.07 * position.y; transformed.z += w * 0.04 * position.y;
                        // (round 19) patches of drier, straw-coloured grass in the dry season (world/foliage.js)
                        vDry = uLeafSeason.x * smoothstep(0.45, 0.95, fract(sin(dot(floor(ip.xz / 7.0), vec2(12.9898, 78.233))) * 43758.5453));
                    }`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDry;')
                .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.15 - 0.6 * vMapUv.y;\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.12, 0.62), vDry * 0.6);');
        };
        mat.customProgramCacheKey = () => 'nh-grass';
        mat.userData.motionSway = { kind: 'grass' };        // (round 22) render/motionsway.js: the sway above as a function of uTime
        this.mesh = makeInstanced(geo, mat, this.cap, true);
        this.mesh.frustumCulled = false;
        this.mesh.receiveShadow = true;
        city.scene.add(this.mesh);
        this.lastX = 1e9; this.lastZ = 1e9;
    }

    // (round 9) twice the tufts in the nearest ring, where the frame has room for it (world/pbr/post.js: High and Ultra
    // with temporal upscaling; the frame floor's first step takes it back). The patch is laid again at once.
    setDense(on) { if (!this.ok || this.dense === on) return; this.dense = on; if (on) { this.layDense = true; this.lastX = 1e9; } }

    update(dt, cam, wind) {
        if (!this.ok) return;
        this.uTime.value += dt * (0.6 + wind);
        this.uGust.value = Math.min(1, Math.max(0, wind || 0));
        // (round 9) the nearest ring's extra tufts grow in or shrink away over about a second; gone: laid no more
        const dv = this.uDense.value, dt2 = this.dense ? 1 : 0;
        if (dv !== dt2) { this.uDense.value = dt2 > dv ? Math.min(1, dv + dt) : Math.max(0, dv - dt); if (!this.dense && this.uDense.value === 0 && this.layDense) { this.layDense = false; this.lastX = 1e9; } }
        this.uCam.value.copy(cam);
        const dx = cam.x - this.lastX, dz = cam.z - this.lastZ;
        if (dx * dx + dz * dz < 25) return;
        this.lastX = cam.x; this.lastZ = cam.z;
        const { r, cell } = this.q, M = this.masks, plan = this.plan;
        const arr = this.mesh.instanceMatrix.array, col = this.mesh.instanceColor.array;
        const i0 = Math.floor((cam.x - r) / cell), i1 = Math.ceil((cam.x + r) / cell), j0 = Math.floor((cam.z - r) / cell), j1 = Math.ceil((cam.z + r) / cell);
        let n = 0, ne = 0;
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
            const h2 = hash2(i, j, 79), a = h2 * 6.283, w = 0.55 + 0.5 * h1, hgt = (t === 2 ? 0.26 : t === 3 ? 0.7 : t === 4 ? 0.85 : 0.34) + 0.22 * h2;
            const ca = Math.cos(a) * w, sa = Math.sin(a) * w, o = n * 16;
            arr[o] = ca; arr[o + 1] = 0; arr[o + 2] = -sa; arr[o + 3] = 0;
            arr[o + 4] = 0; arr[o + 5] = hgt; arr[o + 6] = 0; arr[o + 7] = 0;
            arr[o + 8] = sa; arr[o + 9] = 0; arr[o + 10] = ca; arr[o + 11] = 0;
            arr[o + 12] = x; arr[o + 13] = y - 0.02; arr[o + 14] = z; arr[o + 15] = 1;
            const g = 0.75 + 0.5 * hash2(i, j, 80);
            if (t === 3) { col[n * 3] = 1.9 * g; col[n * 3 + 1] = 1.5 * g; col[n * 3 + 2] = 0.55 * g; }
            else { col[n * 3] = 0.85 * g + (t === 1 ? 0.25 : 0); col[n * 3 + 1] = (t === 4 ? 1.2 : 1.05) * g; col[n * 3 + 2] = 0.6 * g; }
            n++;
            // (round 9) the nearest ring: a second, smaller tuft in the same cell, its own place and turn; laid after the
            // others (index >= uSplit) so that the shader can grow them in and out (uDense): nothing pops
            if (this.layDense && ddx * ddx + ddz * ddz < r2 * 0.16 && ne < this.exBuf.length / 8) {
                const h3 = hash2(i, j, 81), x2 = (i + ((h1 + 0.5) % 1)) * cell, z2 = (j + hash2(i, j, 82)) * cell, E = this.exBuf, q8 = ne * 8;
                E[q8] = x2; E[q8 + 1] = z2; E[q8 + 2] = h3 * 6.283; E[q8 + 3] = w * 0.8; E[q8 + 4] = hgt * (0.8 + 0.3 * h3);
                E[q8 + 5] = col[(n - 1) * 3] * 0.95; E[q8 + 6] = col[(n - 1) * 3 + 1]; E[q8 + 7] = col[(n - 1) * 3 + 2] * 0.95;
                ne++;
            }
        }
        this.uSplit.value = n;
        for (let e = 0; e < ne && n < cap; e++, n++) {
            const E = this.exBuf, q8 = e * 8, c2 = Math.cos(E[q8 + 2]) * E[q8 + 3], s2 = Math.sin(E[q8 + 2]) * E[q8 + 3], o2 = n * 16;
            arr[o2] = c2; arr[o2 + 1] = 0; arr[o2 + 2] = -s2; arr[o2 + 3] = 0;
            arr[o2 + 4] = 0; arr[o2 + 5] = E[q8 + 4]; arr[o2 + 6] = 0; arr[o2 + 7] = 0;
            arr[o2 + 8] = s2; arr[o2 + 9] = 0; arr[o2 + 10] = c2; arr[o2 + 11] = 0;
            arr[o2 + 12] = E[q8]; arr[o2 + 13] = plan.heightAt(E[q8], E[q8 + 1]) - 0.02; arr[o2 + 14] = E[q8 + 1]; arr[o2 + 15] = 1;
            col[n * 3] = E[q8 + 5]; col[n * 3 + 1] = E[q8 + 6]; col[n * 3 + 2] = E[q8 + 7];
        }
        this.mesh.count = n;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.mesh.instanceColor.needsUpdate = true;
    }
}
