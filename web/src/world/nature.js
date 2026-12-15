// Round 30 (nature): the small living things at ground level outdoors, near the camera, in the Light and Full
// editions (the Mini edition makes none of it: world/city.js does not create this).
//
//   ground cover  grass tufts and weeds where they grow in a real street: along the kerb's gutter, in the joint at the
//                 back of the pavement, at the foot of walls, round the trees, on park and lawn ground and on open
//                 land; flowering clumps among them. Low shrub beds along the front yards of residential streets.
//                 A desert city (biome.trees 'desert': Las Vegas) gets dry grass, agave rosettes and round scrub
//                 instead; a dry one (Los Angeles) paler grass and some rosettes.
//   sway          every plant leans and sways in the wind in its vertex shader, by its height: a tall clump further and
//                 slower, a short tuft quicker and less
//   litter        a few sheets of paper on the pavements round the camera; in a gust they lift, tumble along with
//                 the wind and settle again (a sheet left far behind is laid down again near the camera)
//   flags         a flagpole at some street corners of the city, its flag (an original design, drawn here) waving
//                 with the wind's strength and direction
//   fountain      the park fountain's jet and falling water (Miami's park; computed in the vertex shader)
//
// Placing: by rule per chunk when the chunk comes into full detail (the same listeners as world/decals.js), from
// what is there: the roads, the buildings' feet, the trees, the ground rectangles; a fixed seed per chunk. Nothing
// is placed on a road, in a building or on a drive. Drawing: one instanced mesh per shape (tufts, shrubs,
// rosettes, litter, poles, flags; the fountain one more), refilled when the camera has moved 4 m, with only the
// records within the ring (by quality: none at Very low, 45 m at Low ... 85 m at Ultra for the tufts; further for
// the bigger shapes). No shadows cast (they receive them). About 7 draw calls in all.

import * as THREE from 'three';
import { ROAD_BY_ID, ROAD, DISTRICTS } from './plan.js';
import { Rng, hash2 } from '../core/rng.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { GROUND_WEAR } from './roads.js';

const BIOME = (CITYMAP && CITY_DEF && CITY_DEF.biome && CITY_DEF.biome.trees) || 'tropical';
const DESERT = BIOME === 'desert', DRY = BIOME === 'dry';
// (fewer fallen leaves on the pavements of a dry or desert city: world/roads.js)
GROUND_WEAR.leafy.value = DESERT ? 0.25 : DRY ? 0.6 : 1;
const LEAFY = new Set(['suburb', 'villas', 'village', 'town', 'key', 'keytown', 'marina', 'farm']);
const WORN = new Set(['industry', 'foundry', 'docks', 'port', 'quarry']);
// rings by quality, metres: [tufts, shrubs and rosettes, flags and fountain]
const RINGS = { verylow: [0, 0, 0], low: [45, 70, 160], medium: [60, 95, 220], high: [72, 115, 260], ultra: [85, 135, 300] };
const CAP = { tuft: 3600, shrub: 700, rosette: 500 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const UPY = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ the artwork (original, drawn at load)
// One atlas of four square cells: 0 grass blades, 1 a leafy clump, 2 flat (opaque, for the rosettes and the paper),
// 3 blades with flowers. White-ish greens: each instance's colour tints it.
function drawAtlas(S = 256) {
    const c = document.createElement('canvas');
    c.width = S * 4; c.height = S;
    const x = c.getContext('2d'), rng = new Rng(3030);
    const blades = (ox, n, flowers) => {
        for (let i = 0; i < n; i++) {
            const bx = ox + S * (0.08 + 0.84 * rng.next()), lean = (rng.next() - 0.5) * S * 0.35, h = S * (0.45 + 0.52 * rng.next()), w = S * (0.012 + 0.018 * rng.next());
            const g = 150 + rng.int(0, 90), r = Math.round(g * (0.55 + 0.25 * rng.next())), b = Math.round(g * (0.35 + 0.2 * rng.next()));
            x.fillStyle = `rgb(${r},${g},${b})`;
            x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx + lean * 0.3, S - h * 0.6, bx + lean, S - h); x.quadraticCurveTo(bx + lean * 0.3 + w * 0.5, S - h * 0.55, bx + w, S); x.closePath(); x.fill();
        }
        if (flowers) for (let i = 0; i < 26; i++) {
            const fx = ox + S * (0.1 + 0.8 * rng.next()), fy = S * (0.15 + 0.5 * rng.next()), r = S * (0.018 + 0.02 * rng.next());
            x.fillStyle = ['#fff4b0', '#ffffff', '#f6a8d8', '#c8a8ff', '#ffd040'][rng.int(0, 4)];
            for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; x.beginPath(); x.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, r * 0.75, 0, Math.PI * 2); x.fill(); }
            x.fillStyle = '#e0a020'; x.beginPath(); x.arc(fx, fy, r * 0.5, 0, Math.PI * 2); x.fill();
        }
    };
    blades(0, 70, false);
    // a leafy clump: overlapping round leaves, darker inside
    for (let i = 0; i < 230; i++) {
        const a = rng.next() * Math.PI * 2, rr = Math.sqrt(rng.next()) * S * 0.44, lx = S + S / 2 + Math.cos(a) * rr, ly = S * 0.55 + Math.sin(a) * rr * 0.85;
        const g = 120 + Math.round(110 * (1 - rr / (S * 0.44)) * rng.next() + 30 * rng.next());
        x.fillStyle = `rgb(${Math.round(g * 0.62)},${g},${Math.round(g * 0.45)})`;
        x.save(); x.translate(lx, ly); x.rotate(rng.next() * Math.PI); x.beginPath(); x.ellipse(0, 0, S * 0.035, S * 0.018, 0, 0, Math.PI * 2); x.fill(); x.restore();
    }
    // flat: a soft vertical gradient (lighter at the tips of a rosette's leaves)
    const gr = x.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#f2f2ea'); gr.addColorStop(1, '#b8b8b0');
    x.fillStyle = gr; x.fillRect(S * 2, 0, S, S);
    blades(S * 3, 55, true);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    return tex;
}
// the flag: an original design (a navy field, a sun in yellow, two light blue waves), drawn here
function drawFlag() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = '#0b2a66'; x.fillRect(0, 0, 256, 160);
    x.fillStyle = '#ffc837'; x.beginPath(); x.arc(84, 70, 30, 0, Math.PI * 2); x.fill();
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; x.save(); x.translate(84, 70); x.rotate(a); x.fillRect(36, -3, 14, 6); x.restore(); }
    x.strokeStyle = '#4fc3f0'; x.lineWidth = 9;
    for (const y0 of [122, 142]) { x.beginPath(); for (let i = 0; i <= 32; i++) { const px = i * 8, py = y0 + Math.sin(i * 0.8) * 5; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
}

// ------------------------------------------------------------------ the shapes (unit size: an instance scales them)
// aCellH: x the atlas cell's left edge (0, 0.25, 0.5, 0.75), y how high up the plant this vertex is (0 foot, 1 tip)
function cards(n, w, h, tiltOut = 0, cell = 0) {
    const pos = [], uv = [], nor = [], hh = [];
    for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2;
        const ox = -Math.sin(a) * tiltOut, oz = Math.cos(a) * tiltOut;
        const P = [[-cx, 0, -cz], [cx, 0, -cz + 0], [cx + ox, h, -cz + oz], [-cx + ox, h, -cz + oz]];
        P[1][2] = cz; P[2][2] = cz + oz;
        const U = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); uv.push(cell * 0.25 + U[k][0] * 0.25, U[k][1]); nor.push(0, 1, 0); hh.push(U[k][1]); }
    }
    return geo(pos, uv, nor, hh);
}
function geo(pos, uv, nor, hh) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(hh, 1));
    return g;
}
// a shrub: a dome of five leafy cards (three standing, two leaning out)
function shrubGeo() {
    const pos = [], uv = [], nor = [], hh = [];
    const card = (a, tilt, y0) => {
        const ca = Math.cos(a), sa = Math.sin(a), tx = -sa * tilt, tz = ca * tilt;
        const P = [[-ca * 0.55, y0, -sa * 0.55], [ca * 0.55, y0, sa * 0.55], [ca * 0.55 + tx, y0 + 1, sa * 0.55 + tz], [-ca * 0.55 + tx, y0 + 1, -sa * 0.55 + tz]];
        const U = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); uv.push(0.25 + U[k][0] * 0.25, 0.08 + U[k][1] * 0.84); nor.push(0, 1, 0); hh.push(U[k][1]); }
    };
    card(0, 0, -0.1); card(Math.PI / 3, 0, -0.1); card(Math.PI * 2 / 3, 0, -0.1); card(0.4, 0.45, 0.05); card(0.4 + Math.PI, 0.45, 0.05);
    return geo(pos, uv, nor, hh);
}
// a rosette (agave, yucca): leaves as tapered blades radiating up and out from the foot
function rosetteGeo(n = 13) {
    const pos = [], uv = [], nor = [], hh = [], rng = new Rng(77);
    for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + rng.float(-0.2, 0.2), up = rng.float(0.35, 1.25), L = rng.float(0.75, 1.0), w = 0.09;
        const dx = Math.cos(a), dz = Math.sin(a), rx = -dz, rz = dx;
        const tip = [dx * L * Math.cos(up * 0.9), Math.sin(up) * L * 0.95 + 0.05, dz * L * Math.cos(up * 0.9)];
        const mid = [dx * L * 0.45, Math.sin(up) * L * 0.5 + 0.06, dz * L * 0.45];
        const b0 = [rx * w, 0, rz * w], b1 = [-rx * w, 0, -rz * w], m0 = [mid[0] + rx * w * 0.9, mid[1], mid[2] + rz * w * 0.9], m1 = [mid[0] - rx * w * 0.9, mid[1], mid[2] - rz * w * 0.9];
        const T = [[b0, b1, m1], [b0, m1, m0], [m0, m1, tip]], H = [[0, 0, 0.5], [0, 0.5, 0.5], [0.5, 0.5, 1]];
        for (let t = 0; t < 3; t++) for (let k = 0; k < 3; k++) { pos.push(...T[t][k]); uv.push(0.5 + 0.02 + 0.2 * (k / 2), 0.1 + 0.8 * H[t][k]); nor.push(dx * 0.4, 0.9, dz * 0.4); hh.push(H[t][k]); }
    }
    return geo(pos, uv, nor, hh);
}

// the plants' material: the atlas, cut out, both sides, swaying by height in the wind
function plantMaterial(tex, U) {
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uFar = U.uFar;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWind; uniform float uFar; attribute float aH; varying float vShade;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    // (darker at the foot, where the clump shades itself; and shrunk to nothing over the last fifth of the
                    // ring, so that no plant appears or goes at once as the camera moves)
                    vShade = 0.5 + 0.5 * aH;
                    float dc = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, cameraPosition.xz);
                    transformed *= 1.0 - smoothstep(uFar * 0.78, uFar * 0.98, dc);
                    vec3 ip = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
                    float sz = length(instanceMatrix[1].xyz);
                    float fq = clamp(inversesqrt(max(sz, 0.15)), 0.8, 2.6);
                    float ph = uTime * 2.1 * fq + ip.x * 0.37 + ip.z * 0.29;
                    float gust = 0.55 + 0.45 * sin(uTime * 0.6 + ip.x * 0.05 + ip.z * 0.04);
                    float a = aH * aH * (0.05 + 0.22 * uWind.y * gust) * (0.6 + 0.4 * sin(ph));
                    vec3 wl = normalize(vec3(uWind.x, 0.0, uWind.z) * mat3(instanceMatrix) + vec3(1e-4, 0.0, 0.0));
                    transformed.xz += (wl.xz * (0.5 + 0.5 * uWind.y) + vec2(sin(ph * 1.3), cos(ph * 0.9)) * 0.35) * a;
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vShade;')
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vShade;');
    };
    m.customProgramCacheKey = () => 'nh-nature-plant';
    return m;
}

export class Nature {
    // city: world/city.js (its live chunks, listeners and quality), plan: world/plan.js, scene: where the meshes go
    constructor(city, plan, scene, content) {
        this.city = city; this.plan = plan; this.content = content;
        this.chunks = new Map();
        this.U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(1, 0.2, 0) }, uFar: { value: 80 } };
        this.atlas = drawAtlas();
        this.plantMat = plantMaterial(this.atlas, this.U);
        const mk = (name, g, cap) => {
            const mesh = new THREE.InstancedMesh(g, this.plantMat, cap);
            mesh.name = name; mesh.count = 0; mesh.frustumCulled = false;
            mesh.castShadow = false; mesh.receiveShadow = true;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
            mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
            scene.add(mesh);
            return mesh;
        };
        // (a tuft's cards; the flowering ones show the fourth cell: two geometries would be two draws, so the cell is
        // chosen per instance by its colour's sign: see the tuft shader patch below)
        this.mesh = { tuft: mk('nature tufts', cards(3, 1, 1), CAP.tuft), shrub: mk('nature shrubs', shrubGeo(), CAP.shrub), rosette: mk('nature rosettes', rosetteGeo(), CAP.rosette) };
        // (the shrubs and rosettes have the longer ring: a material of their own, the same program, its own fade distance)
        this.U2 = { uTime: this.U.uTime, uWind: this.U.uWind, uFar: { value: 120 } };
        this.bigMat = plantMaterial(this.atlas, this.U2);
        this.mesh.shrub.material = this.bigMat; this.mesh.rosette.material = this.bigMat;
        this.flowerGeo = cards(3, 1, 1, 0, 3);
        this.mesh.flower = mk('nature flowers', this.flowerGeo, 700);
        this.buildLitter(scene);
        this.buildFlags(scene);
        this.buildFountain(scene);
        this.last = new THREE.Vector3(1e9, 0, 1e9);
        this.dirty = true;
        this.listener = { add: (ch) => this.addChunk(ch), remove: (ch) => this.removeChunk(ch) };
        if (city && city.listeners) city.listeners.push(this.listener);
        if (city && city.live) for (const ch of city.live.values()) this.addChunk(ch);
        this.drawn = {};
    }

    // ------------------------------------------------------------ placing, per chunk
    addChunk(ch) {
        if (!ch || this.chunks.has(ch.key)) return;
        const plan = this.plan, H = (x, z) => plan.heightAt(x, z);
        const rng = new Rng((30303 + (typeof ch.key === 'number' ? ch.key * 977 : String(ch.key).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7))) >>> 0);
        const rec = { tuft: [], shrub: [], rosette: [], flower: [], flag: [] };
        const blockers = [];
        for (const b of ch.boxes || []) blockers.push([b.x - b.w / 2 - 0.3, b.z - b.d / 2 - 0.3, b.x + b.w / 2 + 0.3, b.z + b.d / 2 + 0.3, b]);
        for (const p of ch.pads || []) blockers.push([p.x0 - 0.2, p.z0 - 0.2, p.x1 + 0.2, p.z1 + 0.2, null]);
        const blocked = (x, z) => { for (const r of blockers) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return true; return false; };
        // colours: green tufts by the climate, a little apart from each other
        const grass = (k = 1) => {
            if (DESERT) return _c.setRGB(0.78 * k, 0.7 * k, 0.45 * k);
            if (DRY) return rng.chance(0.5) ? _c.setRGB(0.72 * k, 0.72 * k, 0.42 * k) : _c.setRGB(0.55 * k, 0.68 * k, 0.38 * k);
            return _c.setRGB((0.36 + 0.12 * rng.next()) * k, (0.46 + 0.1 * rng.next()) * k, (0.27 + 0.07 * rng.next()) * k);
        };
        // (each plant: x, y, z, width, height, turn, r, g, b; packed into one Float32Array per kind when the chunk is done)
        // (round 31, hd look: no shrub, flower or rosette on a roadway, a pavement's walking lane, a drive or a car park, and no
        // tuft in a roadway beyond the gutter's crack or on a junction: world/keepoff.js. The random numbers are drawn as before)
        const KO = plan.keepOff || null;
        const put = (kind, x, y, z, s, sy, col) => {
            const rot = rng.float(0, Math.PI * 2);
            if (KO && (kind === 'tuft' ? KO.test(x, z, y, 0, 'road') : KO.test(x, z, y, s * 0.45, 'tree'))) return;
            rec[kind].push(x, y, z, s, sy, rot, col.r, col.g, col.b);
        };
        const tuft = (x, y, z, s) => { if (!DESERT && rng.chance(0.12)) put('flower', x, y, z, s * 1.1, s * 0.9, _c.setRGB(0.72, 0.78, 0.68)); else put('tuft', x, y, z, s * rng.float(0.8, 1.3), s, grass(rng.float(0.85, 1.1))); };
        const rosette = (x, y, z, s) => put('rosette', x, y, z, s, s * rng.float(0.8, 1.2), rng.chance(0.6) ? _c.setRGB(0.5, 0.62, 0.52) : _c.setRGB(0.42, 0.5, 0.3));
        const scrub = (x, y, z, s) => put('shrub', x, y, z, s, s * 0.7, DESERT ? _c.setRGB(0.62, 0.62, 0.42) : _c.setRGB(0.5, 0.6, 0.35));
        // ---- the streets
        for (const e of ch.edges || []) {
            const cls = ROAD_BY_ID[e.cls];
            if (!cls || !(e.len > 8) || e.bridge || e.fw || e.tube || e.causeway) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, half = cls.width / 2;
            const kind = DISTRICTS[e.district] && DISTRICTS[e.district].kind;
            const leafy = LEAFY.has(kind) || e.cls === ROAD.RESID.id, worn = WORN.has(kind);
            const at = (s, o) => { const t = Math.max(0, Math.min(1, s / e.len)); return [A.x + dx * s + rx * o, plan.edgeHeight(e, t), A.z + dz * s + rz * o]; };
            if (cls.walk > 0) for (const side of [-1, 1]) {
                // weeds in the gutter at the kerb's foot
                for (let s = rng.float(2, 7); s < e.len - 3; s += rng.float(worn ? 2.5 : 4, worn ? 7 : 11)) {
                    const [x, y, z] = at(s, side * (half - 0.07));
                    const n = rng.int(1, 3);
                    for (let k = 0; k < n; k++) tuft(x + dx * k * 0.18, y + 0.02, z + dz * k * 0.18, rng.float(0.14, 0.26));
                }
                // the joint at the back of the pavement, and beyond it: front-yard beds in a residential street
                const back = half + cls.walk;
                for (let s = rng.float(2, 6); s < e.len - 3; s += rng.float(2.5, 7)) {
                    const [x, y, z] = at(s, side * (back - 0.1));
                    if (blocked(x, z)) continue;
                    tuft(x, y + 0.17, z, rng.float(0.18, 0.34));
                }
                // (and a few small ones in the slab joints across the pavement)
                for (let s = rng.float(3, 9); s < e.len - 3; s += rng.float(5, 12)) {
                    const [x, y, z] = at(s, side * (half + rng.float(0.4, cls.walk - 0.3)));
                    if (!blocked(x, z)) put('tuft', x, y + 0.17, z, rng.float(0.12, 0.2), rng.float(0.08, 0.14), grass(0.95));
                }
                if (leafy && !DESERT) {
                    for (let s = rng.float(3, 10); s < e.len - 4; s += rng.float(2.2, 4)) {
                        if (hash2(Math.floor(s / 14), e.id | 0, 31) < 0.4) continue;      // (beds in runs, with gaps)
                        const o = side * (back + rng.float(0.5, 1.1)), [x, , z] = at(s, o), y = H(x, z);
                        if (blocked(x, z) || y < 0.5) continue;
                        put('shrub', x, y, z, rng.float(0.7, 1.15), rng.float(0.55, 0.95), _c.setRGB(0.45 + 0.15 * rng.next(), 0.62 + 0.2 * rng.next(), 0.36 + 0.1 * rng.next()));
                        if (rng.chance(0.35)) put('flower', x + rng.float(-0.6, 0.6), y, z + rng.float(-0.6, 0.6), rng.float(0.35, 0.5), rng.float(0.3, 0.45), _c.setRGB(0.72, 0.78, 0.68));
                    }
                }
                if (DESERT || DRY) for (let s = rng.float(4, 12); s < e.len - 4; s += rng.float(7, 18)) {
                    const o = side * (back + rng.float(0.8, 3)), [x, , z] = at(s, o), y = H(x, z);
                    if (blocked(x, z) || y < 0.5) continue;
                    if (rng.chance(DESERT ? 0.55 : 0.35)) rosette(x, y, z, rng.float(0.45, 0.9)); else scrub(x, y, z, rng.float(0.5, 0.95));
                }
            } else if (!e.span) {
                // a country road's verges
                for (const side of [-1, 1]) for (let s = rng.float(1, 4); s < e.len - 2; s += rng.float(1.2, 3.5)) {
                    const o = side * (half + rng.float(0.2, 2.6)), [x, , z] = at(s, o), y = H(x, z);
                    if (y < 0.5 || blocked(x, z)) continue;
                    if (DESERT && rng.chance(0.2)) { (rng.chance(0.5) ? rosette : scrub)(x, y, z, rng.float(0.4, 0.8)); continue; }
                    tuft(x, y, z, rng.float(0.25, 0.5));
                }
            }
        }
        // ---- the foot of the walls
        for (const b of ch.boxes || []) {
            if (!(b.h - (b.bury || 0) >= 2.5) || !(b.w > 2.5 && b.d > 2.5) || b.rot) continue;
            for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const len = ax ? b.d : b.w;
                const gy = H(b.x + ax * (b.w / 2 + 0.6), b.z + az * (b.d / 2 + 0.6));
                if (gy < (b.y0 ?? gy) - 0.6 || gy < 0.3) continue;
                const nr = plan.nearestRoad(b.x + ax * (b.w / 2 + 1), b.z + az * (b.d / 2 + 1), 12);
                const y = nr && nr.edge && nr.dist < 9 ? Math.max(gy, plan.edgeHeight(nr.edge, nr.t ?? 0.5) + 0.17) : gy;
                for (let t = -len / 2 + rng.float(0.3, 2); t < len / 2 - 0.3; t += rng.float(1.5, 5.5)) {
                    if (rng.chance(0.45)) continue;
                    const x = b.x + ax * (b.w / 2 + 0.1) + (ax ? 0 : t), z = b.z + az * (b.d / 2 + 0.1) + (ax ? t : 0);
                    const n = rng.int(1, 3);
                    for (let k = 0; k < n; k++) tuft(x + (ax ? 0 : k * 0.2), y, z + (ax ? k * 0.2 : 0), rng.float(0.16, 0.34));
                }
            }
        }
        // ---- round the trees, and on park and lawn ground
        for (const t of ch.trees || []) {
            if (t.y < 0.3) continue;
            const n = DESERT ? rng.int(0, 2) : rng.int(2, 6);
            for (let k = 0; k < n; k++) {
                const a = rng.float(0, Math.PI * 2), r = rng.float(0.35, 2.2), x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
                if (blocked(x, z)) continue;
                const y = H(x, z);
                if (DESERT) { (rng.chance(0.5) ? rosette : scrub)(x, y, z, rng.float(0.4, 0.8)); continue; }
                if (rng.chance(0.12)) put('shrub', x, y, z, rng.float(0.5, 0.9), rng.float(0.4, 0.7), grass(0.9)); else tuft(x, y, z, rng.float(0.22, 0.5));
            }
        }
        for (const g of ch.ground || []) {
            const lawn = g.type === 'park' || g.type === 'grass' || g.type === 'forest', desert = g.type === 'desert';
            if (!lawn && !desert) continue;
            const area = (g.x1 - g.x0) * (g.z1 - g.z0), n = Math.min(160, Math.round(area / (desert ? 60 : 28)));
            for (let k = 0; k < n; k++) {
                const x = rng.float(g.x0, g.x1), z = rng.float(g.z0, g.z1);
                let path = false;
                for (const p of ch.ground) if ((p.type === 'path' || p.type === 'plaza') && x > p.x0 - 0.4 && x < p.x1 + 0.4 && z > p.z0 - 0.4 && z < p.z1 + 0.4) { path = true; break; }
                if (path || blocked(x, z)) continue;
                const y = H(x, z);
                if (y < 0.4) continue;
                if (desert || DESERT) { const r = rng.next(); if (r < 0.3) rosette(x, y, z, rng.float(0.4, 0.9)); else if (r < 0.65) scrub(x, y, z, rng.float(0.4, 0.9)); else tuft(x, y, z, rng.float(0.2, 0.4)); }
                else tuft(x, y, z, rng.float(0.22, 0.48));
            }
        }
        // ---- open land in the chunk: a few tufts (rosettes and scrub in a desert), away from roads and buildings. Not
        // where the photographic build already grows its grass (world/pbr/clutter.js)
        const pbrGrass = this.city && this.city.pbrGrass && this.city.pbrGrass.ok;
        const size = 200, x0 = ch.x0, z0 = ch.z0;
        if (Number.isFinite(x0) && Number.isFinite(z0) && (!pbrGrass || DESERT || DRY)) {
            for (let k = 0; k < 70; k++) {
                const x = x0 + rng.float(0, size), z = z0 + rng.float(0, size), y = H(x, z);
                if (y < 0.6 || blocked(x, z)) continue;
                const nr = plan.nearestRoad(x, z, 40);
                if (nr) { const c = ROAD_BY_ID[nr.edge ? nr.edge.cls : 1] || ROAD.STREET; if (nr.dist < c.width / 2 + c.walk + 1.2) continue; }
                const m = rng.int(2, 5);
                for (let j = 0; j < m; j++) {
                    const px = x + rng.float(-1.5, 1.5), pz = z + rng.float(-1.5, 1.5), py = H(px, pz);
                    if (DESERT) { const r = rng.next(); if (r < 0.25) rosette(px, py, pz, rng.float(0.4, 0.85)); else if (r < 0.6) scrub(px, py, pz, rng.float(0.35, 0.8)); else tuft(px, py, pz, rng.float(0.2, 0.38)); }
                    else tuft(px, py, pz, rng.float(0.25, 0.5));
                }
            }
        }
        // ---- flagpoles: at one street corner in about fourteen of the city's (axis-aligned) junctions
        for (const n of ch.nodes || []) {
            if (!n || !(n.edges && n.edges.length >= 3) || hash2(Math.round(n.x), Math.round(n.z), 3030) > 0.07) continue;
            let hw = 0, walk = 0, ok = true;
            for (const eid of n.edges) {
                const e = typeof eid === 'number' ? plan.edges[eid] : eid; if (!e) { ok = false; break; }
                const c = ROAD_BY_ID[e.cls]; if (!c || !(c.walk > 0)) { ok = false; break; }
                const A = plan.nodes[e.a], B = plan.nodes[e.b], ax = Math.abs(B.x - A.x), az = Math.abs(B.z - A.z);
                if (Math.min(ax, az) > 0.05 * Math.max(ax, az)) { ok = false; break; }
                hw = Math.max(hw, c.width / 2); walk = Math.max(walk, c.walk);
            }
            if (!ok) continue;
            const sx = hash2(Math.round(n.x), 1, 3031) < 0.5 ? -1 : 1, sz = hash2(Math.round(n.z), 2, 3032) < 0.5 ? -1 : 1;
            const x = n.x + sx * (hw + walk - 0.6), z = n.z + sz * (hw + walk - 0.6);
            if (blocked(x, z) || (KO && KO.test(x, z, n.y ?? H(x, z), 0.15, 'prop'))) continue;
            rec.flag.push({ x, z, y: (n.y ?? H(x, z)) + 0.18, yaw: rng.float(0, 6.28) });
        }
        for (const k of ['tuft', 'shrub', 'rosette', 'flower']) rec[k] = Float32Array.from(rec[k]);
        this.chunks.set(ch.key, { cx: ch.cx ?? (x0 + size / 2), cz: ch.cz ?? (z0 + size / 2), rad: ch.rad || size * 0.75, rec });
        this.dirty = true;
    }
    removeChunk(ch) { if (ch && this.chunks.delete(ch.key)) this.dirty = true; }

    // ------------------------------------------------------------ litter that blows
    buildLitter(scene) {
        const N = 26, g = new THREE.PlaneGeometry(0.26, 0.32);
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0.55, 0.9, 0.7, 0.9, 0.55, 0.7, 0.7, 0.7], 2));
        g.setAttribute('aH', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
        const m = new THREE.MeshStandardMaterial({ map: this.atlas, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
        this.litter = new THREE.InstancedMesh(g, m, N);
        this.litter.name = 'nature litter'; this.litter.frustumCulled = false; this.litter.count = 0;
        this.litter.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const cols = [[1, 1, 0.97], [0.93, 0.9, 0.8], [0.85, 0.75, 0.55], [0.9, 0.55, 0.45], [0.6, 0.75, 0.9]];
        for (let i = 0; i < N; i++) this.litter.setColorAt(i, _c.setRGB(...cols[i % cols.length]));
        this.litterCols = cols;
        scene.add(this.litter);
        this.sheets = Array.from({ length: N }, (_, i) => ({ i, live: false, x: 0, y: 0, z: 0, gy: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, air: 0 }));
        this.litterRng = new Rng(4040);
    }
    // a place on a pavement or in a gutter within 35 m of the camera, or null
    litterSpot(cam) {
        const r = this.litterRng, plan = this.plan;
        const nr = plan.nearestRoad(cam.x + r.float(-30, 30), cam.z + r.float(-30, 30), 40);
        if (!nr || !nr.edge) return null;
        const e = nr.edge, c = ROAD_BY_ID[e.cls];
        if (!c || !(c.walk > 0) || e.bridge || e.fw) return null;
        const A = plan.nodes[e.a], B = plan.nodes[e.b], L = e.len || 1, dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
        const side = r.sign(), o = side * (c.width / 2 + (r.chance(0.3) ? -0.3 : r.float(0.3, c.walk - 0.3)));
        const s = r.float(0, L), x = A.x + dx * s - dz * o, z = A.z + dz * s + dx * o;
        const y = plan.edgeHeight(e, s / L) + (Math.abs(o) > c.width / 2 ? 0.19 : 0.04);
        return [x, y, z];
    }
    updateLitter(cam, dt, time, weather, on) {
        const M = this.litter;
        M.visible = on;
        if (!on) { M.count = 0; return; }
        const wind = Math.max(0, weather.windSpeed || 3), wx = weather.windX ?? 1, wz = weather.windZ ?? 0, r = this.litterRng;
        let spawned = 0;
        for (const p of this.sheets) {
            const far = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 48 * 48;
            if ((!p.live || far) && spawned < 2) {
                const q = this.litterSpot(cam); spawned++;
                if (!q) continue;
                Object.assign(p, { live: true, x: q[0], y: q[1] + 0.005, z: q[2], gy: q[1] + 0.005, vx: 0, vy: 0, vz: 0, rx: -Math.PI / 2, ry: r.float(0, 6.28), rz: 0, sx: 0, sy: 0, sz: 0, air: 0 });
            }
            if (!p.live) continue;
            // a gust for this sheet: the wind's strength, rising and falling at its own pace; above ~4 m/s it moves
            const gust = wind * (0.55 + 0.55 * Math.sin(time * 0.9 + p.i * 1.7) * Math.sin(time * 0.37 + p.i));
            if (gust > 4 || p.air > 0) {
                const push = Math.max(0, gust - 3) * 0.6;
                p.vx += (wx * push - p.vx) * Math.min(1, dt * 1.6); p.vz += (wz * push - p.vz) * Math.min(1, dt * 1.6);
                if (gust > 6.5 && p.y < p.gy + 0.05 && r.chance(dt * 1.5)) { p.vy = 0.8 + gust * 0.12; p.air = 1; }
                p.vy -= 3.2 * dt;           // (paper falls slowly: drag)
                p.vy = Math.max(p.vy, -1.2);
                p.sx += (r.float(-1, 1) * gust * 0.5 - p.sx * 0.5) * dt; p.sz += (r.float(-1, 1) * gust * 0.5 - p.sz * 0.5) * dt;
                p.rx += (p.sx * 2 + Math.hypot(p.vx, p.vz) * 1.4) * dt; p.rz += p.sz * 2 * dt; p.ry += p.sx * dt;
            } else { p.vx *= 1 - Math.min(1, dt * 2.5); p.vz *= 1 - Math.min(1, dt * 2.5); p.vy -= 3.2 * dt; }
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            if (p.y <= p.gy) {
                p.y = p.gy; p.vy = 0;
                if (p.air > 0 && gust < 6) { p.air = 0; }
                // lying flat again on the ground, a little turned
                p.rx += (-Math.PI / 2 - p.rx) * Math.min(1, dt * 4); p.rz *= 1 - Math.min(1, dt * 4);
            }
        }
        let n = 0;
        for (const p of this.sheets) {
            if (!p.live) continue;
            _q.setFromEuler(_e.set(p.rx, p.ry, p.rz, 'YXZ'));
            _m.compose(_p.set(p.x, p.y + 0.01, p.z), _q, _s.set(1, 1, 1));
            M.setMatrixAt(n, _m); M.setColorAt(n, _c.setRGB(...this.litterCols[p.i % this.litterCols.length]));
            n++;
        }
        M.count = n; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
    }

    // ------------------------------------------------------------ flags
    buildFlags(scene) {
        const cap = 48;
        const pole = new THREE.CylinderGeometry(0.045, 0.07, 9, 6); pole.translate(0, 4.5, 0);
        const knob = new THREE.SphereGeometry(0.1, 8, 6); knob.translate(0, 9.05, 0);
        const pg = mergeTwo(pole, knob);
        this.poles = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.35, metalness: 0.8 }), cap);
        this.poles.name = 'nature flagpoles'; this.poles.frustumCulled = false; this.poles.count = 0; this.poles.castShadow = true;
        const fg = new THREE.PlaneGeometry(1.8, 1.1, 12, 4); fg.translate(0.9 + 0.05, 8.25, 0);
        const fm = new THREE.MeshStandardMaterial({ map: drawFlag(), side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
        fm.onBeforeCompile = (sh) => {
            sh.uniforms.uTime = this.U.uTime; sh.uniforms.uWind = this.U.uWind;
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWind;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    {
                        float u = clamp((position.x - 0.05) / 1.8, 0.0, 1.0);
                        float s = clamp(uWind.y, 0.0, 1.5), ph = uTime * (3.0 + 4.0 * s) + instanceMatrix[3].x * 0.3;
                        // calm: the flag hangs down the pole, a little stirring; a wind: it streams out and ripples
                        float stream = smoothstep(0.03, 0.4, s);
                        float droop = (1.0 - stream) * u * 1.1;
                        transformed.z += sin(ph - u * 6.0) * u * (0.05 + 0.18 * stream);
                        transformed.y -= droop * 0.9; transformed.x -= droop * 0.75 * u;
                    }`);
        };
        fm.customProgramCacheKey = () => 'nh-nature-flag';
        this.flags = new THREE.InstancedMesh(fg, fm, cap);
        this.flags.name = 'nature flags'; this.flags.frustumCulled = false; this.flags.count = 0;
        scene.add(this.poles, this.flags);
        this.flagCap = cap;
    }

    // ------------------------------------------------------------ the park fountain's water
    buildFountain(scene) {
        const L = this.content && this.content.landmarks && this.content.landmarks.fountain;
        if (!L) return;
        const N = 900, seed = new Float32Array(N), pos = new Float32Array(N * 3);
        const r = new Rng(5050);
        for (let i = 0; i < N; i++) seed[i] = r.next();
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 10);
        const mat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.U.uTime, uDay: { value: 1 } },
            transparent: true, depthWrite: false,
            vertexShader: /* glsl */`
                attribute float aSeed; uniform float uTime; varying float vA;
                void main() {
                    // a central jet (two in three drops) and a ring of eight small arcs from the rim of the bowl
                    float t = fract(uTime * 0.55 + aSeed * 7.31), k = fract(aSeed * 13.7);
                    vec3 p;
                    if (k < 0.66) {
                        float a = aSeed * 50.0, sp = 0.35 + 0.35 * fract(aSeed * 3.3);
                        vec3 v = vec3(cos(a) * sp, 7.2 + 0.8 * fract(aSeed * 5.1), sin(a) * sp);
                        float tt = t * 1.6; p = vec3(0.0, 1.9, 0.0) + v * tt - vec3(0.0, 4.9 * tt * tt, 0.0);
                    } else {
                        float a = floor(fract(aSeed * 29.0) * 8.0) / 8.0 * 6.2832, tt = t * 0.75;
                        vec3 v = vec3(-cos(a) * 1.5, 2.4, -sin(a) * 1.5);
                        p = vec3(cos(a) * 5.4, 0.75, sin(a) * 5.4) + v * tt - vec3(0.0, 4.9 * tt * tt, 0.0);
                    }
                    vA = smoothstep(0.55, 0.75, p.y) * (1.0 - t * 0.5);
                    vec4 mv = modelViewMatrix * vec4(p, 1.0);
                    gl_Position = projectionMatrix * mv;
                    gl_PointSize = clamp(260.0 / -mv.z, 1.5, 14.0);
                }`,
            fragmentShader: /* glsl */`
                uniform float uDay; varying float vA;
                void main() {
                    vec2 d = gl_PointCoord - 0.5; float r = dot(d, d);
                    if (r > 0.25) discard;
                    gl_FragColor = vec4(vec3(0.82, 0.9, 0.97) * (0.35 + 0.65 * uDay), vA * (1.0 - r * 4.0) * 0.55);
                }`,
        });
        this.fountain = new THREE.Points(g, mat);
        this.fountain.name = 'nature fountain'; this.fountain.position.set(L.x, L.y, L.z);
        this.fountain.renderOrder = 4;
        scene.add(this.fountain);
        this.fountainAt = L;
    }

    // ------------------------------------------------------------ every frame
    update(cam, time, weather, dt = 1 / 60, sky = null) {
        const q = (this.city && this.city.quality) || {}, R = RINGS[q.name] || RINGS.medium;
        this.U.uTime.value = time;
        const ws = Math.max(0, weather.windSpeed || 3);
        this.U.uWind.value.set(weather.windX ?? 1, Math.min(2, ws / 14), weather.windZ ?? 0);
        this.U.uFar.value = Math.max(1, R[0]); this.U2.uFar.value = Math.max(1, R[1]);
        this.updateLitter(cam, Math.min(0.1, dt), time, weather, R[0] > 0);
        if (this.fountain) {
            const d = Math.hypot(this.fountainAt.x - cam.x, this.fountainAt.z - cam.z);
            this.fountain.visible = d < R[2] + 60;
            this.fountain.material.uniforms.uDay.value = 1 - ((sky && sky.night) || 0);
        }
        const dx = cam.x - this.last.x, dz = cam.z - this.last.z;
        if (!this.dirty && dx * dx + dz * dz < 16 && this.ringKey === R) return;
        this.last.copy(cam); this.dirty = false; this.ringKey = R;
        const lists = { tuft: [R[0], this.mesh.tuft], flower: [R[0], this.mesh.flower], shrub: [R[1], this.mesh.shrub], rosette: [R[1], this.mesh.rosette] };
        for (const k in lists) {
            const [ring, mesh] = lists[k];
            const R2 = ring * ring, cap = mesh.instanceMatrix.count, mA = mesh.instanceMatrix.array, cA = mesh.instanceColor.array;
            let n = 0;
            if (ring > 0) for (const c of this.chunks.values()) {
                if ((c.cx - cam.x) ** 2 + (c.cz - cam.z) ** 2 > (ring + c.rad) ** 2) continue;
                const A = c.rec[k];
                for (let i = 0; i < A.length && n < cap; i += 9) {
                    const ex = A[i] - cam.x, ez = A[i + 2] - cam.z;
                    if (ex * ex + ez * ez > R2) continue;
                    // (a turn about the vertical and a scale: the matrix written out by hand)
                    const co = Math.cos(A[i + 5]), si = Math.sin(A[i + 5]), w = A[i + 3], h = A[i + 4], o = n * 16;
                    mA[o] = co * w; mA[o + 1] = 0; mA[o + 2] = -si * w; mA[o + 3] = 0;
                    mA[o + 4] = 0; mA[o + 5] = h; mA[o + 6] = 0; mA[o + 7] = 0;
                    mA[o + 8] = si * w; mA[o + 9] = 0; mA[o + 10] = co * w; mA[o + 11] = 0;
                    mA[o + 12] = A[i]; mA[o + 13] = A[i + 1]; mA[o + 14] = A[i + 2]; mA[o + 15] = 1;
                    cA[n * 3] = A[i + 6]; cA[n * 3 + 1] = A[i + 7]; cA[n * 3 + 2] = A[i + 8];
                    n++;
                }
            }
            mesh.count = n; mesh.visible = n > 0; this.drawn[k] = n;
            mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
        }
        // the flags
        let f = 0;
        const F2 = R[2] * R[2];
        if (R[2] > 0) for (const c of this.chunks.values()) for (const it of c.rec.flag) {
            if (f >= this.flagCap) break;
            if ((it.x - cam.x) ** 2 + (it.z - cam.z) ** 2 > F2) continue;
            _m.compose(_p.set(it.x, it.y, it.z), _q.setFromAxisAngle(UPY, Math.atan2(-(this.U.uWind.value.z), this.U.uWind.value.x) + (this.U.uWind.value.y < 0.03 ? it.yaw : 0)), _s.set(1, 1, 1));
            this.poles.setMatrixAt(f, _m); this.flags.setMatrixAt(f, _m); f++;
        }
        this.poles.count = f; this.flags.count = f; this.drawn.flag = f;
        this.poles.visible = this.flags.visible = f > 0;
        this.poles.instanceMatrix.needsUpdate = true; this.flags.instanceMatrix.needsUpdate = true;
    }

    stats() { let placed = 0; for (const c of this.chunks.values()) for (const k in c.rec) placed += k === 'flag' ? c.rec[k].length : c.rec[k].length / 9; return { ...this.drawn, placed, chunks: this.chunks.size }; }
}

function mergeTwo(a, b) {
    const A = a.toNonIndexed(), B = b.toNonIndexed(), g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) {
        const x = A.attributes[k], y = B.attributes[k];
        const arr = new Float32Array(x.array.length + y.array.length); arr.set(x.array); arr.set(y.array, x.array.length);
        g.setAttribute(k, new THREE.BufferAttribute(arr, x.itemSize));
    }
    return g;
}
