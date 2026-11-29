// Near decals (round 9): small marks that make the ground and the walls next to the camera look used, drawn only
// in the nearest ring and faded out with distance, all in one instanced draw call.
//
//   kinds     cracks, stains and chewing-gum spots on the pavements, oil spots and patched cracks in the lanes,
//             tyre marks where cars brake (near the ends of a street), puddles in the low spots (only while the
//             ground is wet: they fade in with the rain and out as it dries, and they are smooth and mirror the
//             sky), posters and graffiti on the lower walls of buildings (original designs drawn here, at load)
//   placing   per chunk of the world, when the chunk comes into full detail (world/city.js listeners), by rule from
//             what is there: the roads and their pavements, the buildings' walls, the zone (worn districts get more
//             cracks and tags); a fixed seed per chunk, so a place always looks the same
//   drawing   the records of the live chunks within the ring (Low none, Medium 30 m, High 40 m, Ultra 50 m) are
//             copied into one InstancedMesh when the camera has moved 4 m; the shader fades every decal over the
//             outer third of the ring (no decal appears or goes at once), and over 2 s when the set changes. No
//             shadows cast, not in the wet-road mirror. The frame floor takes the whole ring away first ('extras').
// Cost: one draw call, a few hundred instances, small transparent quads near the camera.

import * as THREE from 'three';
import { ROAD_BY_ID, ROAD } from './plan.js';
import { Rng } from '../core/rng.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

// The atlas: 4 x 4 cells. [col, row] of each kind's cells.
const CELLS = {
    crack: [[0, 0], [1, 0]], stain: [[2, 0], [3, 0]], oil: [[0, 1], [1, 1]], puddle: [[2, 1], [3, 1]],
    tyre: [[0, 2], [1, 2]], gum: [[2, 2]], patch: [[3, 2]], poster: [[0, 3], [1, 3], [2, 3]], tag: [[3, 3]],
};
// per kind: roughness, metal-free darkness of the colour, wet only
const LOOK = { crack: [0.9, 1, 0], stain: [0.85, 1, 0], oil: [0.25, 1, 0], puddle: [0.04, 1, 1], tyre: [0.6, 1, 0], gum: [0.7, 1, 0], patch: [0.8, 1, 0], poster: [0.75, 1, 0], tag: [0.6, 1, 0] };

export const DECAL_RING = { verylow: 0, low: 0, medium: 30, high: 40, ultra: 50 };

// ------------------------------------------------------------------ the artwork (original, drawn at load)
function drawAtlas(S = 1024) {
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const x = c.getContext('2d');
    const C = S / 4, rng = new Rng(9091);
    const cell = (col, row, fn) => { x.save(); x.translate(col * C, row * C); x.beginPath(); x.rect(2, 2, C - 4, C - 4); x.clip(); fn(); x.restore(); };
    const blob = (cx, cy, r, n, jit, fill) => {
        x.beginPath();
        for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = r * (1 + rng.float(-jit, jit)); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
        x.closePath(); x.fillStyle = fill; x.fill();
    };
    const soft = (cx, cy, r, rgba0, rgba1) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, rgba0); g.addColorStop(1, rgba1); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
    // cracks: a branching dark line with a lighter chipped rim
    const crack = (seed) => {
        let r = null;
        const walk = (px, py, a, len, w, depth) => {
            x.beginPath(); x.moveTo(px, py);
            for (let i = 0; i < len; i++) {
                a += r.float(-0.5, 0.5); px += Math.cos(a) * 6; py += Math.sin(a) * 6;
                x.lineTo(px, py);
                if (depth < 2 && r.chance(0.08)) { x.stroke(); walk(px, py, a + r.float(-1.2, 1.2), len * 0.4 | 0, w * 0.6, depth + 1); x.beginPath(); x.moveTo(px, py); }
            }
            x.lineWidth = w; x.stroke();
        };
        x.lineCap = 'round'; x.lineJoin = 'round';
        // the same path twice: a lighter chipped rim, then the dark crack in it
        x.strokeStyle = 'rgba(150,150,145,0.35)'; r = new Rng(seed); walk(10, C * r.float(0.3, 0.7), r.float(-0.3, 0.3), 42, 7, 1);
        x.strokeStyle = 'rgba(14,13,12,0.9)'; r = new Rng(seed); walk(10, C * r.float(0.3, 0.7), r.float(-0.3, 0.3), 42, 2.6, 1);
    };
    cell(0, 0, () => crack(11)); cell(1, 0, () => crack(29));
    // stains: soft irregular darker patches
    for (const [col, tint] of [[2, '40,34,26'], [3, '30,32,30']]) cell(col, 0, () => {
        for (let i = 0; i < 7; i++) soft(C * rng.float(0.3, 0.7), C * rng.float(0.3, 0.7), C * rng.float(0.12, 0.3), `rgba(${tint},0.38)`, `rgba(${tint},0)`);
    });
    // oil spots: a dark core with a faint rainbow rim
    for (const col of [0, 1]) cell(col, 1, () => {
        const cx = C / 2 + rng.float(-10, 10), cy = C / 2 + rng.float(-10, 10);
        soft(cx, cy, C * 0.42, 'rgba(70,40,110,0.18)', 'rgba(20,90,90,0)');
        blob(cx, cy, C * 0.3, 28, 0.25, 'rgba(8,8,10,0.55)');
        for (let i = 0; i < 4; i++) blob(cx + rng.float(-40, 40), cy + rng.float(-40, 40), C * rng.float(0.05, 0.12), 14, 0.3, 'rgba(6,6,8,0.6)');
    });
    // puddles: an irregular shape, nearly opaque (the shader makes it a mirror), soft edge
    for (const col of [2, 3]) cell(col, 1, () => {
        x.filter = 'blur(6px)';
        blob(C / 2, C / 2, C * 0.36, 40, 0.22, 'rgba(30,34,38,0.95)');
        blob(C / 2 + rng.float(-30, 30), C / 2 + rng.float(-30, 30), C * 0.18, 20, 0.3, 'rgba(30,34,38,0.95)');
        x.filter = 'none';
    });
    // tyre marks: two parallel arcs of rubber with tread breaks
    for (const col of [0, 1]) cell(col, 2, () => {
        const bend = col ? 0.6 : 0.15;
        for (const off of [-0.17, 0.17]) {
            x.beginPath();
            for (let i = 0; i <= 40; i++) { const t = i / 40, px = C * (0.5 + off + bend * (t - 0.5) * (t - 0.5)), py = C * (0.04 + 0.92 * t); if (i) x.lineTo(px, py); else x.moveTo(px, py); }
            x.lineWidth = C * 0.075; x.strokeStyle = 'rgba(10,10,10,0.55)'; x.setLineDash([C * 0.05, C * 0.012]); x.stroke(); x.setLineDash([]);
        }
    });
    // gum: many small light spots
    cell(2, 2, () => { for (let i = 0; i < 26; i++) blob(rng.float(14, C - 14), rng.float(14, C - 14), rng.float(3, 7), 9, 0.3, `rgba(${rng.int(40, 70)},${rng.int(40, 70)},${rng.int(40, 70)},0.7)`); });
    // patch: a rectangle of newer tar with a sealed seam
    cell(3, 2, () => { x.fillStyle = 'rgba(14,14,16,0.5)'; x.fillRect(C * 0.12, C * 0.2, C * 0.76, C * 0.6); x.strokeStyle = 'rgba(5,5,5,0.7)'; x.lineWidth = 5; x.strokeRect(C * 0.12, C * 0.2, C * 0.76, C * 0.6); });
    // posters (original designs: invented names, shapes and colours), a little torn and faded
    const poster = (col, bg, fg, title, sub, shape) => cell(col, 3, () => {
        const px = C * 0.12, py = C * 0.08, pw = C * 0.76, ph = C * 0.84;
        x.fillStyle = bg; x.fillRect(px, py, pw, ph);
        x.fillStyle = fg;
        if (shape === 'sun') { x.beginPath(); x.arc(C / 2, C * 0.42, C * 0.17, 0, Math.PI * 2); x.fill(); for (let i = 0; i < 6; i++) x.fillRect(px, C * (0.5 + i * 0.035), pw, C * 0.012); }
        else if (shape === 'wave') { x.beginPath(); x.moveTo(px, C * 0.55); for (let i = 0; i <= 20; i++) x.lineTo(px + pw * i / 20, C * (0.5 + 0.05 * Math.sin(i * 0.9))); x.lineTo(px + pw, py + ph); x.lineTo(px, py + ph); x.fill(); }
        else { x.beginPath(); x.moveTo(C / 2, C * 0.2); x.lineTo(C * 0.72, C * 0.6); x.lineTo(C * 0.28, C * 0.6); x.closePath(); x.fill(); }
        x.font = `bold ${C * 0.12}px sans-serif`; x.textAlign = 'center'; x.fillStyle = fg === '#ffffff' ? '#ffffff' : fg;
        x.fillText(title, C / 2, C * 0.2);
        x.font = `${C * 0.06}px sans-serif`; x.fillText(sub, C / 2, C * 0.84);
        // torn corner and fading
        x.globalCompositeOperation = 'destination-out';
        x.beginPath(); x.moveTo(px + pw, py + ph); x.lineTo(px + pw - C * 0.16, py + ph); x.lineTo(px + pw, py + ph - C * 0.12); x.fill();
        for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${rng.float(0.05, 0.25)})`; x.fillRect(rng.float(px, px + pw), rng.float(py, py + ph), rng.float(2, 10), rng.float(2, 10)); }
        x.globalCompositeOperation = 'source-over';
    });
    poster(0, '#f2c14e', '#1b3a6b', 'SOLAR FEST', 'pier 9 - sat night', 'sun');
    poster(1, '#13505b', '#f7f3e3', 'TIDE LINE', 'live at the warehouse', 'wave');
    poster(2, '#e4572e', '#ffffff', 'KITE CLUB', 'beach lessons daily', 'tri');
    // graffiti: an invented tag, two-tone letters with an outline and drips
    cell(3, 3, () => {
        x.font = `bold italic ${C * 0.3}px sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round';
        x.lineWidth = C * 0.05; x.strokeStyle = 'rgba(20,20,30,0.9)'; x.strokeText('ZUMO', C / 2, C * 0.6);
        const g = x.createLinearGradient(0, C * 0.35, 0, C * 0.62); g.addColorStop(0, 'rgba(250,90,180,0.95)'); g.addColorStop(1, 'rgba(90,220,250,0.95)');
        x.fillStyle = g; x.fillText('ZUMO', C / 2, C * 0.6);
        x.fillStyle = 'rgba(90,220,250,0.8)'; for (let i = 0; i < 6; i++) x.fillRect(C * rng.float(0.2, 0.8), C * 0.6, 3, C * rng.float(0.04, 0.16));
    });
    return c;
}

// ------------------------------------------------------------------ the material
function decalMaterial(map) {
    const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -14 });
    const U = { uRing: { value: new THREE.Vector2(30, 40) }, uWet: { value: 0 }, uAppear: { value: 1 } };
    mat.userData.u = U;
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aRect; attribute vec4 aLook; uniform vec2 uRing; uniform float uWet; varying float vFade; varying vec2 vLook;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aRect.xy + uv * aRect.zw;')
            .replace('#include <project_vertex>', `#include <project_vertex>
                {
                    vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
                    float d = distance(ip, cameraPosition);
                    // faded over the outer third of the ring; puddles only while it is wet
                    vFade = (1.0 - smoothstep(uRing.x, uRing.y, d)) * aLook.z * mix(1.0, smoothstep(0.15, 0.6, uWet), aLook.y);
                    vLook = vec2(aLook.x, aLook.y);
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vFade; varying vec2 vLook; uniform float uAppear;')
            .replace('#include <map_fragment>', `#include <map_fragment>
                diffuseColor.a *= vFade * uAppear;
                if (diffuseColor.a < 0.01) discard;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;');
    };
    mat.customProgramCacheKey = () => 'nh-r9-decal';
    return mat;
}

export class Decals {
    // city: world/city.js (its live chunks and listeners), plan: world/plan.js, scene: where the mesh goes
    constructor(city, plan, scene, opts = {}) {
        this.city = city; this.plan = plan;
        this.cap = opts.cap || 700;
        this.ring = 40;                 // m; 0: off
        this.chunks = new Map();        // key -> records [{ x, y, z, m (Matrix4 elements), rect, look }]
        const tex = new THREE.CanvasTexture(drawAtlas(opts.size || 1024));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
        this.texture = tex;
        const geo = new THREE.PlaneGeometry(1, 1);
        geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4));
        geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4));
        this.mat = decalMaterial(tex);
        this.mesh = new THREE.InstancedMesh(geo, this.mat, this.cap);
        this.mesh.name = 'near decals';
        this.mesh.count = 0;
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = false; this.mesh.receiveShadow = true;
        this.mesh.renderOrder = 3;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(this.mesh);
        this.last = new THREE.Vector3(1e9, 0, 1e9);
        this.drawn = 0; this.dirty = true; this.appear = 1; this.target = this.ring;
        this.listener = { add: (ch) => this.addChunk(ch), remove: (ch) => this.removeChunk(ch) };
        if (city && city.listeners) city.listeners.push(this.listener);
        if (city && city.live) for (const ch of city.live.values()) this.addChunk(ch);
    }

    // The ring's radius (0: none). A change fades over about two seconds: the decals fade out before the ring
    // shrinks, and fade in after it grows (no decal appears or goes at once).
    setRing(r) { this.target = r; }

    // ---- the records of a chunk, by rule
    addChunk(ch) {
        if (!ch || this.chunks.has(ch.key)) return;
        const plan = this.plan, out = [];
        const rng = new Rng((90210 + (typeof ch.key === 'number' ? ch.key * 131 : String(ch.key).length * 977)) >>> 0);
        const add = (kind, x, y, z, yaw, w, h, pitch = 0, upright = false, opacity = 1) => {
            const cells = CELLS[kind], [col, row] = cells[rng.int(0, cells.length - 1)], L = LOOK[kind];
            if (upright) _q.setFromEuler(_e.set(0, yaw, 0, 'YXZ'));
            else _q.setFromEuler(_e.set(-Math.PI / 2 + pitch, yaw, 0, 'YXZ'));
            _m.compose(_p.set(x, y, z), _q, _s.set(w, h, 1));
            out.push({ x, y, z, m: Float32Array.from(_m.elements), rect: [col / 4, 1 - (row + 1) / 4, 0.25, 0.25], look: [L[0], L[2], opacity, 0] });
        };
        for (const e of ch.edges || []) {
            const cls = ROAD_BY_ID[e.cls];
            if (!cls || !(e.len > 8)) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, yaw = Math.atan2(dx, dz);
            const at = (s, o, lift = 0.03) => {
                const t = Math.max(0, Math.min(1, s / e.len)), y = plan.edgeHeight(e, t);
                const slope = (plan.edgeHeight(e, Math.min(1, t + 2 / e.len)) - plan.edgeHeight(e, Math.max(0, t - 2 / e.len))) / 4;
                return { x: A.x + dx * s + rx * o, y: y + lift, z: A.z + dz * s + rz * o, pitch: Math.atan(slope) };
            };
            const dirt = e.cls === ROAD.DIRT.id;
            const half = cls.width / 2;
            // the lanes: cracks, oil, patches, puddles; tyre marks towards the ends (braking for the junction)
            for (let s = 6 + rng.float(0, 8); s < e.len - 6; s += rng.float(7, 16)) {
                const r = rng.next(), o = rng.float(-half + 0.8, half - 0.8), p = at(s, o);
                const ry = yaw + rng.float(-0.4, 0.4) + (rng.chance(0.5) ? Math.PI : 0);
                if (dirt) { if (r < 0.35) add('puddle', p.x, p.y + 0.01, p.z, ry, rng.float(1.2, 2.6), rng.float(1, 2), p.pitch); continue; }
                if (r < 0.28) add('crack', p.x, p.y, p.z, ry + rng.float(-1, 1), rng.float(1.2, 2.6), rng.float(1.2, 2.6), p.pitch, false, 0.85);
                else if (r < 0.48) { const lane = Math.round(o / 3.4) * 3.4 + (o > 0 ? -1.7 : 1.7); const q2 = at(s, Math.max(-half + 1, Math.min(half - 1, lane))); add('oil', q2.x, q2.y, q2.z, ry, rng.float(0.7, 1.4), rng.float(0.7, 1.4), q2.pitch, false, 0.8); }
                else if (r < 0.58) add('patch', p.x, p.y, p.z, yaw, rng.float(1.2, 2.2), rng.float(0.8, 1.6), p.pitch, false, 0.8);
                else if (r < 0.75) add('puddle', p.x, p.y + 0.005, p.z, ry, rng.float(1.0, 2.8), rng.float(0.8, 2.0), p.pitch);
                else if (r < 0.85) add('stain', p.x, p.y, p.z, ry, rng.float(1.5, 3), rng.float(1.5, 3), p.pitch, false, 0.7);
            }
            if (!dirt && e.len > 30) for (const s0 of [rng.float(8, 18), e.len - rng.float(8, 18)]) if (rng.chance(0.45)) {
                const o = rng.float(-half + 1.5, half - 1.5), p = at(s0, o);
                add('tyre', p.x, p.y + 0.002, p.z, yaw + rng.float(-0.12, 0.12), rng.float(1.6, 2.2), rng.float(5, 9), p.pitch, false, 0.75);
            }
            // the pavements: stains, gum, cracks, puddles
            if (cls.walk > 0) for (const side of [-1, 1]) for (let s = 4 + rng.float(0, 6); s < e.len - 4; s += rng.float(6, 14)) {
                const r = rng.next(), o = side * (half + cls.walk * rng.float(0.25, 0.75)), p = at(s, o, 0.035);
                const ry = rng.float(0, 6.28);
                if (r < 0.3) add('stain', p.x, p.y, p.z, ry, rng.float(0.8, 1.8), rng.float(0.8, 1.8), p.pitch, false, 0.6);
                else if (r < 0.5) add('gum', p.x, p.y, p.z, ry, rng.float(0.8, 1.4), rng.float(0.8, 1.4), p.pitch, false, 0.9);
                else if (r < 0.68) add('crack', p.x, p.y, p.z, ry, rng.float(0.8, 1.6), rng.float(0.8, 1.6), p.pitch, false, 0.7);
                else if (r < 0.8) add('puddle', p.x, p.y + 0.004, p.z, ry, rng.float(0.6, 1.4), rng.float(0.5, 1.2), p.pitch);
            }
        }
        // the walls: posters at eye height on the street side, tags lower down
        for (const b of ch.boxes || []) {
            if (!(b.h - (b.bury || 0) >= 3) || (b.flags & 1) || !(b.w > 3 && b.d > 3)) continue;
            for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (!rng.chance(0.22)) continue;
                const len = ax ? b.d : b.w;
                if (len < 3) continue;
                const o = rng.float(-0.35, 0.35) * (len - 2);
                const x = b.x + ax * (b.w / 2 + 0.025) + (ax ? 0 : o), z = b.z + az * (b.d / 2 + 0.025) + (ax ? o : 0);
                const g = plan.heightAt(b.x + ax * (b.w / 2 + 0.8), b.z + az * (b.d / 2 + 0.8));
                if (g < (b.y0 ?? g) - 0.5) continue;
                const yaw = Math.atan2(ax, az);
                if (rng.chance(0.6)) add('poster', x, g + rng.float(1.3, 1.7), z, yaw, 0.9, 1.25, 0, true, 0.95);
                else add('tag', x, g + rng.float(0.9, 1.5), z, yaw, rng.float(1.6, 2.6), rng.float(1.0, 1.5), 0, true, 0.9);
            }
        }
        this.chunks.set(ch.key, { cx: ch.cx ?? (ch.x0 + (ch.size || 0) / 2), cz: ch.cz ?? (ch.z0 + (ch.size || 0) / 2), rad: ch.rad || (ch.size || 200) * 0.75, items: out });
        this.dirty = true;
    }
    removeChunk(ch) { if (ch && this.chunks.delete(ch.key)) this.dirty = true; }

    // Every frame: the ring follows the camera (a refill every 4 m); wet: the ground's wetness (puddles).
    update(cam, wet, dt = 0.016) {
        const U = this.mat.userData.u;
        U.uWet.value = wet;
        const t = this.target ?? this.ring;
        if (t !== this.ring) {
            // going: faded out first; coming: faded in from nothing; another size (a change of level): at once
            if (this.ring > 0 && t > 0) { this.ring = t; this.dirty = true; }
            else if (t > 0) { this.ring = t; this.appear = 0; this.dirty = true; }
            else { this.appear = Math.max(0, this.appear - dt * 0.5); if (this.appear <= 0) { this.ring = 0; this.dirty = true; } }
        } else if (this.ring > 0) this.appear = Math.min(1, this.appear + dt * 0.5);
        U.uRing.value.set(this.ring * 0.66, Math.max(1, this.ring));
        U.uAppear.value = this.appear;
        this.mesh.visible = this.ring > 0;
        if (!(this.ring > 0)) { this.mesh.count = 0; this.drawn = 0; return; }
        const dx = cam.x - this.last.x, dz = cam.z - this.last.z;
        if (!this.dirty && dx * dx + dz * dz < 16) return;
        this.last.copy(cam); this.dirty = false;
        const R = this.ring + 4, R2 = R * R;
        const mArr = this.mesh.instanceMatrix.array, rect = this.mesh.geometry.attributes.aRect, look = this.mesh.geometry.attributes.aLook;
        let n = 0;
        for (const c of this.chunks.values()) {
            if ((c.cx - cam.x) ** 2 + (c.cz - cam.z) ** 2 > (R + c.rad) ** 2) continue;
            for (const it of c.items) {
                if (n >= this.cap) break;
                const ex = it.x - cam.x, ez = it.z - cam.z;
                if (ex * ex + ez * ez > R2) continue;
                mArr.set(it.m, n * 16);
                rect.array.set(it.rect, n * 4); look.array.set(it.look, n * 4);
                n++;
            }
        }
        this.mesh.count = n; this.drawn = n;
        this.mesh.instanceMatrix.needsUpdate = true; rect.needsUpdate = true; look.needsUpdate = true;
    }

    stats() { let all = 0; for (const c of this.chunks.values()) all += c.items.length; return { decals: this.drawn, placed: all, chunks: this.chunks.size, ring: this.ring }; }

    dispose() {
        if (this.city && this.city.listeners) { const i = this.city.listeners.indexOf(this.listener); if (i >= 0) this.city.listeners.splice(i, 1); }
        this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.texture.dispose();
    }
}
