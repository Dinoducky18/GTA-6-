// Animal bodies from a parametric generator, drawn instanced and animated in the vertex
// shader.
//
// Each body plan (quadruped, bird, fish) is ONE template mesh made of unit primitives
// (spheres, cylinders, cones, boxes), each vertex tagged with the part it belongs to. The
// vertex shader reads the species' proportions from a small float texture (species.js,
// one row per species) and puts every part where that species has it: a cow's long
// heavy body and short neck, a horse's long legs and arched neck, a cat's tail held up, a
// rabbit's long ears. It then moves the parts by the instance's pose: legs that swing
// in the gait asked for (walk, trot, gallop, hop) at a phase the simulation advances by
// the distance walked (so the feet do not slide), a neck that lowers to graze, a head
// that turns, a wagging tail, lying down, sitting; wings that flap, glide or fold; a fish
// body that bends as it swims. Fur and feather colours and patterns (patches, a pale
// belly, spots, stripes, a saddle, socks) are per instance.
//
// So all quadrupeds are one draw call per level of detail, all birds another, all fish a
// third, whatever the species. The meshes carry their own world transform per instance
// (iPos: x, y, z, yaw), so they are never frustum culled by three.js; the caller culls.
//
// Instance attributes (Float32, 4 each):
//   iPos   x, y, z, yaw                 iPose  pitch, roll, scale, crouch (lying down)
//   iAnim  quad: phase, amplitude, gait (0 walk, 1 trot, 2 gallop, 3 hop), head (-1 graze .. 1 alert)
//          bird: flap phase (or walk phase), flap amplitude (or step), fold (1 wings folded), head (-1 peck)
//          fish: swim phase, bend amplitude
//   iAnim2 quad: tail wag angle, head yaw, sit, bark      bird: tail tilt, head yaw, legs tucked, dihedral
//   iColA  colour A rgb, species row       iColB  colour B rgb, pattern (0: the species' own)

import * as THREE from 'three';
import { PLANS, GAIT } from './species.js';

const TEXW = 8;

// ------------------------------------------------------------------ templates
function prims(list, geom, part) {
    const g = geom.index ? geom.toNonIndexed() : geom;
    list.push({ g, part });
}
function mergePrims(list) {
    let n = 0;
    for (const p of list) n += p.g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), part = new Float32Array(n);
    let o = 0;
    for (const p of list) {
        const c = p.g.attributes.position.count;
        pos.set(p.g.attributes.position.array, o * 3);
        nor.set(p.g.attributes.normal.array, o * 3);
        part.fill(p.part, o, o + c);
        o += c;
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
    return geo;
}
// a cylinder along +y from 0 to 1 of radius 1 (tip at 1 for a cone)
const cylY = (top, radial, hs, open = false) => new THREE.CylinderGeometry(top, 1, 1, radial, hs, open).translate(0, 0.5, 0);
const sph = (w, h) => new THREE.SphereGeometry(1, w, h);
// a box with x from 0 to 1 (wing segments), or centred
const boxX = () => new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0);
const boxZ = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const boxC = () => new THREE.BoxGeometry(1, 1, 1);

function quadTemplate(lod) {
    const L = [], hi = lod === 0;
    prims(L, sph(hi ? 14 : 8, hi ? 9 : 5), 0);
    for (let k = 1; k <= 4; k++) prims(L, cylY(1, hi ? 7 : 5, 2, !hi), k);
    prims(L, cylY(1, hi ? 8 : 5, 1, true), 5);           // neck
    prims(L, sph(hi ? 10 : 6, hi ? 7 : 4), 6);           // head
    prims(L, cylY(1, hi ? 8 : 5, 1), 7);                 // snout
    prims(L, cylY(0, hi ? 6 : 4, 1), 8); prims(L, cylY(0, hi ? 6 : 4, 1), 9);       // ears
    prims(L, cylY(1, hi ? 6 : 4, hi ? 4 : 2), 10);      // tail
    prims(L, cylY(0, hi ? 6 : 4, 1), 11); prims(L, cylY(0, hi ? 6 : 4, 1), 12);     // horns, antlers, tusks
    prims(L, boxC(), 13);                                // mane
    if (hi) { prims(L, sph(6, 4), 14); prims(L, sph(6, 4), 15); }                    // eyes
    prims(L, cylY(0, 4, 1), 16); prims(L, cylY(0, 4, 1), 17);                         // antler tines
    return mergePrims(L);
}
function birdTemplate(lod) {
    const L = [], hi = lod === 0;
    prims(L, sph(hi ? 10 : 6, hi ? 7 : 4), 0);
    prims(L, sph(hi ? 8 : 5, hi ? 6 : 3), 1);
    prims(L, cylY(0, hi ? 6 : 4, 1), 2);
    prims(L, boxX(), 3); prims(L, boxX(), 4); prims(L, boxX(), 5); prims(L, boxX(), 6);
    prims(L, boxZ(), 7);
    prims(L, cylY(1, hi ? 4 : 3, 1, true), 8); prims(L, cylY(1, hi ? 4 : 3, 1, true), 9);
    if (hi) { prims(L, sph(5, 3), 10); prims(L, sph(5, 3), 11); prims(L, boxC(), 12); }
    prims(L, cylY(1, hi ? 6 : 4, 1, true), 13);
    return mergePrims(L);
}
function fishTemplate(lod) {
    const L = [], hi = lod === 0;
    const body = new THREE.SphereGeometry(1, hi ? 10 : 6, hi ? 8 : 5);
    prims(L, body, 0);
    prims(L, boxC(), 1); prims(L, boxC(), 2); prims(L, boxC(), 3); prims(L, boxC(), 4);
    prims(L, cylY(0.6, hi ? 6 : 4, 1), 5);
    return mergePrims(L);
}

// ------------------------------------------------------------------ the shape texture
function shapeTexture(plan) {
    const rows = PLANS[plan];
    const data = new Float32Array(TEXW * Math.max(1, rows.length) * 4);
    rows.forEach((s, j) => {
        s.shape.forEach((t, k) => { for (let c = 0; c < 4; c++) data[(j * TEXW + k) * 4 + c] = t[c] || 0; });
    });
    const tex = new THREE.DataTexture(data, TEXW, Math.max(1, rows.length), THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
}

// ------------------------------------------------------------------ GLSL
const COMMON = /* glsl */`
    uniform highp sampler2D uShape;
    attribute float aPart;
    attribute vec4 iPos; attribute vec4 iPose; attribute vec4 iAnim; attribute vec4 iAnim2; attribute vec4 iColA; attribute vec4 iColB;
    #ifndef ANIMAL_DEPTH
    varying vec3 vCA; varying vec3 vCB; varying vec4 vPat; varying vec3 vBP;
    #endif
    vec4 S(int k) { return texelFetch(uShape, ivec2(k, int(iColA.w + 0.5)), 0); }
    mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
    mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
    mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
    // a template cylinder (x, t, z) placed along axis A from O, radius r, length len
    vec3 seg(vec3 P, vec3 O, vec3 A, vec3 U, float len, float r) { vec3 V = cross(U, A); return O + A * (P.y * len) + (U * P.x + V * P.z) * r; }
    vec3 segN(vec3 N, vec3 A, vec3 U) { vec3 V = cross(U, A); return U * N.x + A * N.y + V * N.z; }
    vec3 ell(vec3 P, vec3 C, vec3 U, vec3 A, vec3 r) { vec3 V = cross(U, A); return C + U * (P.x * r.x) + A * (P.y * r.y) + V * (P.z * r.z); }
    vec3 ellN(vec3 N, vec3 U, vec3 A, vec3 r) { vec3 V = cross(U, A); return normalize(U * (N.x / r.x) + A * (N.y / r.y) + V * (N.z / r.z)); }
    vec3 perpTo(vec3 d, vec3 hint) { vec3 u = cross(hint, d); float l = length(u); return l > 1e-4 ? u / l : vec3(1.0, 0.0, 0.0); }
    float patOf(float def) { float p = floor(iColB.w + 0.5); return p > 0.5 ? p : def; }
    float seedOf() { return iColB.w - floor(iColB.w + 0.5); }
    float hh(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    // what the animal is in the world: pose (roll, slope), size, yaw, place
    void place(inout vec3 p, inout vec3 n, vec3 rollC, float lift) {
        float roll = iPose.y;
        if (abs(roll) > 1e-3) { p = rollC + rotZ(roll) * (p - rollC); n = rotZ(roll) * n; p.y += lift * abs(sin(roll)); }
        mat3 R = rotY(iPos.w) * rotX(iPose.x);
        p = R * (p * iPose.z) + iPos.xyz;
        n = R * n;
    }
`;

const QUAD = /* glsl */`
    // cls: 0 coat, 1 colour C (hooves, nose), 2 horn, 3 eyes, 4 colour B forced
    void animal(vec3 P, vec3 N, out vec3 op, out vec3 on, out float cls, out float ly, out vec3 bp) {
        vec4 t0 = S(0), t1 = S(1), t2 = S(2), t3 = S(3), t4 = S(4), t5 = S(5), t6 = S(6);
        float L = t0.x, Hb = t0.y, Wb = t0.z, Lg = t0.w;
        float part = floor(aPart + 0.5);
        float phase = iAnim.x, amp = iAnim.y, hp = iAnim.w;
        int gait = int(iAnim.z + 0.5);
        float crouch = iPose.w, sit = iAnim2.z;
        float Lh = Lg + Hb * 0.12;                         // hip height standing
        float cy0 = Lg + Hb * 0.42;                        // body centre standing
        float A_g = gait == 0 ? ${GAIT.amp[0].toFixed(3)} : gait == 1 ? ${GAIT.amp[1].toFixed(3)} : gait == 2 ? ${GAIT.amp[2].toFixed(3)} : ${GAIT.amp[3].toFixed(3)};
        // the body: lowered when lying, bobbing in the gait, pitched in a gallop or a hop, sitting on its haunches
        float bob = amp * Hb * (gait >= 2 ? 0.09 : 0.035) * abs(sin(phase * (gait == 3 ? 1.0 : 2.0)));
        float yr = mix(Lh, Hb * 0.32, sit);
        float alpha = asin(clamp((Lh - yr) / (L * 0.7), 0.0, 0.95));
        float ds = (mix(cy0, Hb * 0.5, crouch) - cy0) + (yr - Lh) + bob * (1.0 - crouch);
        float bpitch = (gait == 2 ? 0.07 * sin(phase) : gait == 3 ? -0.18 * sin(phase) : 0.0) * amp - alpha;
        vec3 R0 = vec3(0.0, Lh + ds, -L * 0.36);
        mat3 BR = rotX(bpitch);
        #define BODY(v) (R0 + BR * ((v) + vec3(0.0, ds, 0.0) - R0))
        cls = 0.0; ly = 0.0;
        vec3 p = vec3(0.0), n = vec3(0.0, 1.0, 0.0);
        // neck and head frame
        float neckA = hp < 0.0 ? mix(t1.y, -0.8, -hp) : t1.y + 0.3 * hp;
        float yaw = iAnim2.y;
        mat3 HY = rotY(yaw);
        vec3 N0 = vec3(0.0, cy0 + Hb * 0.26, L * 0.40);
        vec3 dN = HY * vec3(0.0, sin(neckA), cos(neckA));
        vec3 Ux = HY * vec3(1.0, 0.0, 0.0);
        float r0n = Hb * 0.5 * t6.z, r1n = t1.w * 0.42;
        vec3 N1 = N0 + dN * t1.x;
        float headA = neckA + t6.x + (hp < 0.0 ? -0.35 * hp : 0.0) + 0.35 * iAnim2.w;
        vec3 Zh = HY * vec3(0.0, sin(headA), cos(headA));
        vec3 Yh = cross(Zh, Ux);
        float hs = t1.w, hl = t1.z;
        vec3 HC = N1 + Zh * hl * 0.28;
        if (part < 0.5) {
            // body
            float k = mix(1.0, t6.y, clamp(P.z * 0.5 + 0.5, 0.0, 1.0));
            vec3 r = vec3(Wb * 0.5 * k, Hb * 0.5 * k, L * 0.5);
            float fl = t3.w * (0.5 + 0.5 * sin(P.x * 23.0 + P.y * 17.0) * sin(P.z * 19.0 + P.y * 7.0));
            p = vec3(0.0, cy0, 0.0) + P * r + N * fl;
            n = normalize(N / r);
            ly = P.y; bp = P * vec3(Wb, Hb, L) * 0.5;
            p = BODY(p); n = BR * n;
        } else if (part < 4.5) {
            // legs: hip, knee, foot; the hip goes with the body, the leg hangs from it
            int li = int(part) - 1;
            bool front = li < 2;
            float side = (li == 0 || li == 2) ? 1.0 : -1.0;
            float off = gait == 0 ? (li == 0 ? ${GAIT.off[0][0].toFixed(3)} : li == 1 ? ${GAIT.off[0][1].toFixed(3)} : li == 2 ? ${GAIT.off[0][2].toFixed(3)} : ${GAIT.off[0][3].toFixed(3)})
                : gait == 1 ? (li == 0 ? ${GAIT.off[1][0].toFixed(3)} : li == 1 ? ${GAIT.off[1][1].toFixed(3)} : li == 2 ? ${GAIT.off[1][2].toFixed(3)} : ${GAIT.off[1][3].toFixed(3)})
                : gait == 2 ? (li == 0 ? ${GAIT.off[2][0].toFixed(3)} : li == 1 ? ${GAIT.off[2][1].toFixed(3)} : li == 2 ? ${GAIT.off[2][2].toFixed(3)} : ${GAIT.off[2][3].toFixed(3)})
                : (li == 0 ? ${GAIT.off[3][0].toFixed(3)} : li == 1 ? ${GAIT.off[3][1].toFixed(3)} : li == 2 ? ${GAIT.off[3][2].toFixed(3)} : ${GAIT.off[3][3].toFixed(3)});
            float ph = phase + 6.2831853 * off;
            float th = A_g * amp * sin(ph);
            float kb = (0.25 + A_g) * amp * max(0.0, cos(ph));
            float th1 = th + (front ? 0.0 : 0.2), th2 = th - kb * (front ? 1.25 : 0.9) - (front ? 0.0 : 0.28);
            // lying: folded under the body; sitting: the hind legs folded
            float fold = front ? crouch : max(crouch, sit);
            th1 = mix(th1, 1.25, fold); th2 = mix(th2, -1.6, fold);
            vec3 H = BODY(vec3(side * Wb * 0.3, Lh, front ? L * 0.34 : -L * 0.36));
            float l = mix(max(H.y, 0.02), Lh, fold);
            float l1 = l * 0.5, l2 = l * 0.5;
            vec3 D1 = vec3(0.0, -cos(th1), sin(th1)), D2 = vec3(0.0, -cos(th2), sin(th2));
            vec3 U = vec3(1.0, 0.0, 0.0);
            float rt = t3.y * Hb * (front ? 1.0 : 1.18);
            float t = P.y;
            float r = mix(rt, rt * 0.42, smoothstep(0.0, 1.0, t)) * (t > 0.93 ? 1.18 : 1.0);
            if (t < 0.501) { p = H + D1 * (t * 2.0 * l1) + (U * P.x + cross(U, D1) * P.z) * r; n = segN(N, D1, U); }
            else { vec3 K = H + D1 * l1; p = K + D2 * ((t - 0.5) * 2.0 * l2) + (U * P.x + cross(U, D2) * P.z) * r; n = segN(N, D2, U); }
            if (t > 1.0 - t5.w) cls = 1.0;
            float pat = patOf(t4.x);
            if (abs(pat - 3.0) < 0.5 && t > 0.3) cls = max(cls, 4.0);
            if (abs(pat - 7.0) < 0.5 && t > 0.62 && hh(seedOf() * 91.0 + float(li)) > 0.45) cls = max(cls, 4.0);
            ly = 0.0; bp = vec3(side * Wb * 0.3, -t, front ? L * 0.34 : -L * 0.36);
        } else if (part < 5.5) {
            // neck
            p = BODY(seg(P, N0, dN, Ux, t1.x * 1.05, mix(r0n, r1n, P.y)));
            n = BR * segN(N, dN, Ux);
            ly = dot(N, vec3(0.0, 0.0, 1.0)) * 0.5 + (P.z > 0.0 ? 0.0 : -0.6);
            bp = vec3(P.x, P.y, P.z) * 0.2 + vec3(0.0, 0.3, L * 0.45);
        } else if (part < 6.5) {
            // head
            vec3 r = vec3(hs * 0.42, hs * 0.5, hl * 0.5);
            p = BODY(ell(P, HC, Ux, Yh, r)); n = BR * ellN(N, Ux, Yh, r);
            ly = P.y - 0.2; bp = P * 0.15 + vec3(0.0, 0.5, L * 0.6);
            float pat = patOf(t4.x);
            if (abs(pat - 3.0) < 0.5) cls = 4.0;
            if (abs(pat - 7.0) < 0.5 && P.y > 0.0 && abs(P.x) < 0.22 && P.z > -0.2) cls = 4.0;
        } else if (part < 7.5) {
            // snout, its tip the nose
            vec3 O = HC + Zh * hl * 0.12 - Yh * hs * 0.12;
            float r = hs * t6.w * 1.6;
            p = BODY(seg(P, O, Zh, Ux, t3.z + hl * 0.3, r * mix(1.0, 0.72, P.y))); n = BR * segN(N, Zh, Ux);
            if (P.y > 0.9) cls = 1.0;
            ly = -0.3; bp = P * 0.1 + vec3(0.0, 0.4, L * 0.7);
            float pat = patOf(t4.x);
            if (abs(pat - 3.0) < 0.5) cls = max(cls, 4.0);
        } else if (part < 9.5) {
            // ears
            float side = part < 8.5 ? 1.0 : -1.0;
            float et = t2.w, el = t2.z;
            vec3 E0 = HC + Yh * hs * 0.4 + Ux * side * hs * 0.26 - Zh * hl * 0.12;
            vec3 d = et < 0.5 ? Yh + Ux * side * 0.35 - Zh * 0.15
                : et < 1.5 ? -Yh * 0.9 + Ux * side * 0.6 + Zh * 0.1
                : et < 2.5 ? Yh + Ux * side * 0.55
                : et < 3.5 ? Yh + Ux * side * 0.12 - Zh * 0.4
                : Ux * side + Yh * 0.3 - Zh * 0.15;
            if (et > 0.5 && et < 1.5) E0 = HC + Yh * hs * 0.32 + Ux * side * hs * 0.36;
            d = normalize(d);
            vec3 U = perpTo(d, Zh);
            vec3 V = cross(U, d);
            float r = el * (et > 1.5 && et < 2.5 ? 0.6 : 0.36);
            p = BODY(E0 + d * (P.y * el) + (U * P.x + V * P.z * 0.32) * r);
            n = BR * normalize(U * N.x + d * N.y + V * N.z * 3.0);
        } else if (part < 10.5) {
            // tail: wags, and bends a little along its length
            float t = P.y;
            float w = iAnim2.x * (0.35 + t);
            float ta = t2.y + (sit > 0.5 ? -0.9 * sit : 0.0);
            vec3 d = rotY(w) * vec3(0.0, sin(ta), -cos(ta));
            vec3 U = rotY(w) * vec3(1.0, 0.0, 0.0);
            vec3 T0 = vec3(0.0, cy0 + Hb * 0.22, -L * 0.47);
            float th = t4.w;
            float r = th * mix(0.75, 0.35, t) + (th > 0.05 ? th * 0.7 * sin(3.14159 * t) : 0.0);
            p = BODY(T0 + d * (t * t2.x) + (U * P.x + cross(U, d) * P.z) * r);
            n = BR * segN(N, d, U);
            ly = P.z > 0.0 ? 0.3 : -0.6; bp = vec3(P.x * 0.1, 0.2, -L * 0.5 - t * t2.x);
            float pat = patOf(t4.x);
            if (abs(pat - 2.0) < 0.5 && t > 0.82 && th > 0.05) cls = 4.0;
        } else if (part < 12.5 || part > 15.5) {
            // horns (cow, goat), antlers and their tines, tusks
            float side = (part < 11.5 || part == 16.0) ? 1.0 : -1.0;
            float ht = t4.y, hlen = t3.x;
            bool tine = part > 15.5;
            vec3 O = HC + Yh * hs * 0.42 + Ux * side * hs * 0.24;
            vec3 d = Ux * side + Yh * 0.55 + Zh * 0.25;
            float r = hlen * 0.2;
            if (ht > 1.5 && ht < 2.5) { d = Yh * 0.8 - Zh * 0.9 + Ux * side * 0.25; r = hlen * 0.16; }
            else if (ht > 2.5 && ht < 3.5) {
                d = Yh - Zh * 0.35 + Ux * side * 0.5; r = 0.028;
                if (tine) { O = O + normalize(d) * hlen * 0.45; d = Yh + Zh * 0.7 + Ux * side * 0.15; hlen *= 0.55; r = 0.02; }
            } else if (ht > 3.5) { O = HC + Zh * hl * 0.5 - Yh * hs * 0.15 + Ux * side * hs * 0.22; d = Yh * 0.7 + Zh * 0.5 + Ux * side * 0.35; r = 0.018; }
            if (tine && (ht < 2.5 || ht > 3.5)) hlen = 0.0;
            d = normalize(d);
            vec3 U = perpTo(d, Zh);
            p = BODY(O + d * (P.y * hlen) + (U * P.x + cross(U, d) * P.z) * r);
            n = BR * segN(N, d, U);
            cls = 2.0;
        } else if (part < 13.5) {
            // mane along the top of the neck
            float t = P.y + 0.5, ml = t4.z;
            vec3 V = cross(Ux, dN);
            float rr = mix(r0n, r1n, t);
            p = BODY(N0 + dN * (t * t1.x * 1.02) - V * (rr * 0.82 + (P.z + 0.5) * 0.12 * ml) + Ux * P.x * 0.05 * ml);
            n = BR * normalize(-V * N.z + Ux * N.x + dN * N.y);
            if (ml < 0.01) p = BODY(N0);
            cls = 4.0;
            ly = 1.0; bp = vec3(0.0);
        } else {
            // eyes
            float side = part < 14.5 ? 1.0 : -1.0;
            vec3 E = HC + Zh * hl * 0.16 + Yh * hs * 0.14 + Ux * side * hs * 0.37;
            float r = hs * 0.085;
            p = BODY(E + (Ux * P.x + Yh * P.y + Zh * P.z) * r);
            n = BR * (Ux * N.x + Yh * N.y + Zh * N.z);
            cls = 3.0;
        }
        #undef BODY
        // lying dead: rolled onto a side round the body's middle
        vec3 rollC = vec3(0.0, mix(cy0, Hb * 0.5, crouch), 0.0);
        place(p, n, rollC, Wb * 0.5 - rollC.y);
        op = p; on = n;
    }
`;

const BIRD = /* glsl */`
    // cls: 0 body (colour A), 1 beak and legs, 3 eyes, 4 wings and tail (colour B), 5 head, 6 comb
    void animal(vec3 P, vec3 N, out vec3 op, out vec3 on, out float cls, out float ly, out vec3 bp) {
        vec4 t0 = S(0), t1 = S(1), t2 = S(2), t3 = S(3);
        float bL = t0.x, bH = t0.y, bW = t0.z, lg = t0.w;
        float part = floor(aPart + 0.5);
        float ph = iAnim.x, fa = iAnim.y, fold = iAnim.z, hp = iAnim.w;
        float tuck = iAnim2.z;
        vec3 Cb = vec3(0.0, lg * (1.0 - tuck) + bH * 0.5, 0.0);
        float walk = (1.0 - min(1.0, (1.0 - fold) * 4.0)) * fa;      // on the ground the amplitude is the step
        Cb.y += walk * bH * 0.06 * abs(sin(ph));
        cls = 0.0; ly = 0.0; bp = P * 0.1;
        vec3 p = vec3(0.0), n = vec3(0.0, 1.0, 0.0);
        float yaw = iAnim2.y;
        mat3 HY = rotY(yaw);
        // pecking: the neck dips; walking pigeons bob the head
        float na = hp < 0.0 ? mix(t1.y, -1.2, -hp) : t1.y;
        vec3 Nb = Cb + vec3(0.0, bH * 0.28, bL * 0.36);
        vec3 dN = HY * vec3(0.0, sin(na), cos(na));
        float bobF = walk * 0.35 * bL * max(0.0, sin(ph * 2.0));
        vec3 HC = Nb + dN * (t1.x + t1.z * 0.3) + HY * vec3(0.0, 0.0, bobF);
        float hs = t1.z;
        vec3 Zh = HY * normalize(vec3(0.0, hp < 0.0 ? mix(-0.15, -1.3, -hp) : -0.12, 1.0));
        vec3 Ux = HY * vec3(1.0, 0.0, 0.0);
        vec3 Yh = cross(Zh, Ux);
        if (part < 0.5) {
            vec3 r = vec3(bW * 0.5, bH * 0.5, bL * 0.5);
            p = Cb + P * r; n = normalize(N / r);
            ly = P.y;
        } else if (part < 1.5) {
            vec3 r = vec3(hs * 0.5);
            p = HC + P * r; n = N;
            cls = 5.0;
        } else if (part < 2.5) {
            float bd = max(t3.x, hs * 0.18);
            vec3 O = HC + Zh * hs * 0.38;
            vec3 V = cross(Ux, Zh);
            p = O + Zh * (P.y * t1.w) + Ux * P.x * hs * 0.17 + V * P.z * bd;
            n = normalize(Ux * N.x + Zh * N.y + V * N.z);
            cls = 1.0;
        } else if (part < 6.5) {
            // wings: an inner and an outer segment each side; flap, glide or fold
            bool outer = part == 4.0 || part == 6.0;
            float side = part < 4.5 ? 1.0 : -1.0;
            float hspan = max(0.02, t2.x * 0.5 - bW * 0.35);
            float li = hspan * 0.45, lo = hspan * 0.55;
            float a1 = fa * sin(ph) + iAnim2.w;
            float a2 = a1 + fa * 0.55 * sin(ph - 0.7);
            vec3 o1 = normalize(vec3(side * cos(a1), sin(a1), -0.12));
            vec3 o2 = normalize(vec3(side * cos(a2), sin(a2), -0.25));
            vec3 f1 = normalize(vec3(side * 0.25, 0.12, -1.0));
            vec3 f2 = normalize(vec3(side * 0.06, 0.06, -1.0));
            vec3 d1 = normalize(mix(o1, f1, fold)), d2 = normalize(mix(o2, f2, fold));
            float s1 = li * mix(1.0, 0.55, fold), s2 = lo * mix(1.0, 0.45, fold);
            vec3 root = Cb + vec3(side * bW * 0.36, bH * 0.22, bL * 0.06);
            vec3 cz = normalize(mix(vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.15), fold));
            vec3 d = outer ? d2 : d1;
            vec3 O = outer ? root + d1 * s1 : root;
            float len = outer ? s2 : s1;
            cz = normalize(cz - d * dot(cz, d));
            vec3 nr = cross(cz, d);
            float ch = t2.y * (outer ? mix(0.88, 0.32, P.x) : mix(1.0, 0.88, P.x)) * mix(1.0, 0.7, fold);
            p = O + d * (P.x * len) + cz * ((P.z - (outer ? 0.12 : 0.0)) * ch) + nr * (P.y * 0.012 * (1.0 + bW * 2.0));
            n = normalize(d * N.x + nr * N.y + cz * N.z);
            cls = 4.0;
            ly = outer ? (0.5 + P.x * 0.5) : P.x * 0.5;       // how far out along the wing (for dark tips)
        } else if (part < 7.5) {
            float tilt = -0.12 + iAnim2.x;
            vec3 dir = vec3(0.0, sin(tilt), -cos(tilt));
            vec3 O = Cb + vec3(0.0, bH * 0.12, -bL * 0.4);
            vec3 U = vec3(1.0, 0.0, 0.0);
            vec3 A = cross(dir, U);
            float w = mix(t2.w * 0.4, t2.w, P.z);
            p = O + U * (P.x * w) + A * (P.y * 0.015) + dir * (P.z * t2.z);
            n = normalize(U * N.x + A * N.y + dir * N.z);
            cls = 4.0;
        } else if (part < 9.5) {
            float side = part < 8.5 ? 1.0 : -1.0;
            float sw = walk * 0.5 * sin(ph + side * 1.5708);
            vec3 D = vec3(0.0, -cos(sw), sin(sw));
            vec3 O = Cb + vec3(side * bW * 0.18, -bH * 0.3, 0.0);
            float l = (lg + bH * 0.22) * (1.0 - tuck * 0.85);
            vec3 U = vec3(1.0, 0.0, 0.0);
            p = O + D * (P.y * l) + (U * P.x + cross(U, D) * P.z) * t3.w;
            n = segN(N, D, U);
            cls = 1.0;
        } else if (part < 11.5) {
            float side = part < 10.5 ? 1.0 : -1.0;
            vec3 E = HC + Zh * hs * 0.22 + Yh * hs * 0.12 + Ux * side * hs * 0.4;
            p = E + N * hs * 0.1; n = N;
            cls = 3.0;
        } else if (part > 12.5) {
            // the neck: from the body into the head
            vec3 A = HC - Nb + dN * hs * 0.1;
            float l = length(A);
            A /= max(l, 1e-4);
            vec3 U = perpTo(A, Ux);
            float r0 = min(bW, bH) * 0.32, r1 = hs * 0.34;
            p = Nb - dN * bH * 0.15 + A * (P.y * (l + bH * 0.1)) + (U * P.x + cross(U, A) * P.z) * mix(r0, r1, P.y);
            n = segN(N, A, U);
            cls = 5.0;
        } else {
            // a comb (chickens)
            vec3 O = HC + Yh * hs * 0.48;
            p = O + Ux * P.x * 0.015 + Yh * (P.y + 0.5) * t3.z * hs * 0.55 + Zh * P.z * hs * 0.6;
            n = normalize(Ux * N.x + Yh * N.y + Zh * N.z);
            if (t3.z < 0.01) p = HC;
            cls = 6.0;
        }
        place(p, n, Cb, 0.0);
        op = p; on = n;
    }
`;

const FISH = /* glsl */`
    void animal(vec3 P, vec3 N, out vec3 op, out vec3 on, out float cls, out float ly, out vec3 bp) {
        vec4 t0 = S(0), t1 = S(1);
        float len = t0.x, h = t0.y, w = t0.z, tail = t0.w;
        float part = floor(aPart + 0.5);
        bool vert = t1.w > 0.5;
        vec3 p = vec3(0.0), n = N;
        cls = 0.0; ly = 0.0; bp = P * 0.1;
        if (part < 0.5) { vec3 r = vec3(w * 0.5, h * 0.5, len * 0.5); p = P * r; n = normalize(N / r); ly = P.y; }
        else if (part < 1.5) {
            // the tail fin: vertical on a fish, flukes on a dolphin
            vec3 q = vec3(P.x * 0.02, P.y * tail, (P.z - 0.5) * tail * 0.6);
            if (vert) q = vec3(P.y * tail, P.x * 0.02, (P.z - 0.5) * tail * 0.6);
            q.z -= len * 0.48; p = q; ly = 0.0;
        } else if (part < 2.5) { p = vec3(P.x * 0.02, h * 0.42 + (P.y + 0.5) * t1.x, P.z * len * 0.22 * (0.8 - P.y)); ly = 1.0; }
        else if (part < 4.5) { float side = part < 3.5 ? 1.0 : -1.0; p = vec3(side * (w * 0.45 + (P.x + 0.5) * t1.y), -h * 0.15 + P.y * 0.01, len * 0.16 + P.z * t1.y * 0.6); ly = -0.5; }
        else { p = vec3(0.0, -h * 0.05, len * 0.46) + vec3(P.x * h * 0.14, P.z * h * 0.12, P.y * t1.z); ly = 0.0; if (t1.z < 0.01) p = vec3(0.0); }
        // swimming: a wave down the body, bigger towards the tail
        float zr = clamp(0.5 - p.z / len, 0.0, 1.2);
        float b = iAnim.y * sin(iAnim.x - zr * 3.2) * zr * len * 0.22;
        if (vert) p.y += b; else p.x += b;
        place(p, n, vec3(0.0), 0.0);
        op = p; on = n;
    }
`;

// vertex: the animal, then the colour of each vertex for the fragment stage
const COLOUR_V = /* glsl */`
    {
        float pat = patOf(S(4).x);
        vec3 cA = iColA.rgb, cB = iColB.rgb;
        #if ANIMAL_PLAN == 0
            vec3 cC = S(5).rgb;
            vec3 horn = mix(vec3(0.82, 0.78, 0.68), vec3(0.42, 0.34, 0.26), step(2.5, S(4).y) * step(S(4).y, 3.5));
            if (aCls > 3.5) { vCA = cB; vCB = cB; vPat = vec4(-1.0, 0.0, 0.0, 0.0); }
            else if (aCls > 2.5) { vCA = vec3(0.04, 0.03, 0.03); vCB = vCA; vPat = vec4(-1.0, 0.0, 0.0, 0.0); }
            else if (aCls > 1.5) { vCA = horn; vCB = horn; vPat = vec4(-1.0, 0.0, 0.0, 0.0); }
            else if (aCls > 0.5) { vCA = cC; vCB = cC; vPat = vec4(-1.0, 0.0, 0.0, 0.0); }
            else { vCA = cA; vCB = cB; vPat = vec4(pat, seedOf() * 100.0, aLy, 0.0); }
        #elif ANIMAL_PLAN == 1
            vec3 head = floor(iColB.w + 0.5) > 0.5 ? cA : S(4).rgb, beak = S(5).rgb;
            float tip = S(3).y;
            if (aCls > 5.5) { vCA = vec3(0.78, 0.1, 0.08); vCB = vCA; }
            else if (aCls > 4.5) { vCA = head; vCB = head; }
            else if (aCls > 3.5) { vCA = mix(cB, vec3(0.06, 0.06, 0.07), tip * smoothstep(0.62, 0.8, aLy)); vCB = vCA; }
            else if (aCls > 2.5) { vCA = vec3(0.03); vCB = vCA; }
            else if (aCls > 0.5) { vCA = beak; vCB = beak; }
            else { vCA = mix(cA, cA * 1.12 + 0.06, smoothstep(0.0, -0.8, aLy)); vCB = vCA; }
            vPat = vec4(-1.0, 0.0, 0.0, 0.0);
        #else
            vCA = cA; vCB = cB; vPat = vec4(9.0, 0.0, aLy, 0.0);
        #endif
        vBP = aBP;
    }
`;

const COLOUR_F = /* glsl */`
    varying vec3 vCA; varying vec3 vCB; varying vec4 vPat; varying vec3 vBP;
    float aH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float aNoise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(aH(i), aH(i + vec3(1, 0, 0)), f.x), mix(aH(i + vec3(0, 1, 0)), aH(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(aH(i + vec3(0, 0, 1)), aH(i + vec3(1, 0, 1)), f.x), mix(aH(i + vec3(0, 1, 1)), aH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    vec3 animalColour() {
        float pat = vPat.x, m = 0.0;
        if (pat < -0.5) return vCA;
        vec3 q = vBP + vec3(vPat.y);
        if (pat < 0.5) m = 0.0;
        else if (pat < 1.5) m = smoothstep(0.47, 0.53, aNoise(q * 3.2) * 0.75 + aNoise(q * 7.0) * 0.25);
        else if (pat < 2.5) m = smoothstep(-0.1, -0.5, vPat.z);
        else if (pat < 3.5) m = 0.0;
        else if (pat < 4.5) m = smoothstep(0.7, 0.74, aNoise(q * 14.0));
        else if (pat < 5.5) m = smoothstep(0.2, 0.7, sin(vBP.z * 60.0 + aNoise(q * 10.0) * 3.0)) * 0.8;
        else if (pat < 6.5) m = smoothstep(0.05, 0.4, vPat.z);
        else if (pat < 7.5) m = 0.0;
        else return mix(vCB, vCA, smoothstep(-0.25, 0.3, vPat.z));
        return mix(vCA, vCB, m);
    }
`;

function makeMaterial(plan, depth) {
    const PLAN_ID = { quad: 0, bird: 1, fish: 2 }[plan];
    const BODY = plan === 'quad' ? QUAD : plan === 'bird' ? BIRD : FISH;
    const mat = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
    const uniforms = { uShape: { value: null } };
    mat.userData.uniforms = uniforms;
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uShape = uniforms.uShape;
        const head = `#define ANIMAL_PLAN ${PLAN_ID}\n${depth ? '#define ANIMAL_DEPTH\n' : ''}` + COMMON + BODY;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${head}\nvec3 aP; vec3 aN; float aCls; float aLy; vec3 aBP;`);
        if (depth) {
            sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'animal(position, normal, aP, aN, aCls, aLy, aBP);\nvec3 transformed = aP;');
        } else {
            sh.vertexShader = sh.vertexShader
                .replace('#include <beginnormal_vertex>', `animal(position, normal, aP, aN, aCls, aLy, aBP);\nvec3 objectNormal = aN;\n${COLOUR_V}`)
                .replace('#include <begin_vertex>', 'vec3 transformed = aP;');
            sh.fragmentShader = sh.fragmentShader
                .replace('#include <common>', `#include <common>\n${COLOUR_F}`)
                .replace('#include <color_fragment>', 'diffuseColor.rgb *= animalColour();');
        }
    };
    mat.customProgramCacheKey = () => `animal-${plan}-${depth ? 'd' : 'c'}`;
    return mat;
}

// ------------------------------------------------------------------ the meshes
// caps: instances per level of detail
const CAPS = { quad: [160, 900], bird: [200, 900], fish: [48, 160] };
const ATTRS = ['iPos', 'iPose', 'iAnim', 'iAnim2', 'iColA', 'iColB'];

export class AnimalDraw {
    constructor(scene) {
        this.meshes = {};
        this.lists = {};
        const builders = { quad: quadTemplate, bird: birdTemplate, fish: fishTemplate };
        for (const plan of ['quad', 'bird', 'fish']) {
            const tex = shapeTexture(plan);
            const mat = makeMaterial(plan, false), dmat = makeMaterial(plan, true);
            mat.userData.uniforms.uShape.value = tex; dmat.userData.uniforms.uShape.value = tex;
            this.meshes[plan] = [0, 1].map((lod) => {
                const geo = builders[plan](lod);
                const cap = CAPS[plan][lod];
                const arrays = {};
                for (const a of ATTRS) {
                    const arr = new Float32Array(cap * 4);
                    const at = new THREE.InstancedBufferAttribute(arr, 4);
                    at.setUsage(THREE.DynamicDrawUsage);
                    geo.setAttribute(a, at);
                    arrays[a] = arr;
                }
                geo.instanceCount = 0;
                geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
                const mesh = new THREE.Mesh(geo, mat);
                mesh.name = `animals ${plan} ${lod}`;
                mesh.frustumCulled = false;
                mesh.receiveShadow = true;
                // the near quadrupeds and birds cast shadows (with the same shape in the depth pass)
                mesh.castShadow = lod === 0 && plan !== 'fish';
                mesh.customDepthMaterial = dmat;
                mesh.matrixAutoUpdate = false;
                scene.add(mesh);
                return { mesh, geo, arrays, cap, n: 0, tris: geo.attributes.position.count / 3 };
            });
        }
    }

    // Before a frame's instances are written.
    begin() { for (const p in this.meshes) for (const m of this.meshes[p]) m.n = 0; }

    // One animal into the plan's mesh at a level of detail; false when that mesh is full.
    push(a, lod) {
        const m = this.meshes[a.sp.plan][lod];
        if (m.n >= m.cap) return false;
        const i = m.n++ * 4, A = m.arrays;
        A.iPos[i] = a.x; A.iPos[i + 1] = a.y; A.iPos[i + 2] = a.z; A.iPos[i + 3] = a.yaw;
        A.iPose[i] = a.pitch; A.iPose[i + 1] = a.roll; A.iPose[i + 2] = a.scale; A.iPose[i + 3] = a.crouch;
        A.iAnim[i] = a.phase; A.iAnim[i + 1] = a.amp; A.iAnim[i + 2] = a.sp.plan === "bird" ? a.fold : a.gait; A.iAnim[i + 3] = a.head;
        A.iAnim2[i] = a.a0; A.iAnim2[i + 1] = a.a1; A.iAnim2[i + 2] = a.a2; A.iAnim2[i + 3] = a.a3;
        A.iColA[i] = a.ca[0]; A.iColA[i + 1] = a.ca[1]; A.iColA[i + 2] = a.ca[2]; A.iColA[i + 3] = a.sp.row;
        A.iColB[i] = a.cb[0]; A.iColB[i + 1] = a.cb[1]; A.iColB[i + 2] = a.cb[2]; A.iColB[i + 3] = a.pat;
        return true;
    }

    // After: send what was written (only that much) to the graphics card.
    end() {
        let tris = 0;
        for (const p in this.meshes) {
            for (const m of this.meshes[p]) {
                m.geo.instanceCount = m.n;
                tris += m.n * m.tris;
                if (!m.n) continue;
                for (const a of ATTRS) {
                    const at = m.geo.attributes[a];
                    at.clearUpdateRanges();
                    at.addUpdateRange(0, m.n * 4);
                    at.needsUpdate = true;
                }
            }
        }
        this.tris = tris;
    }

    // One instance of every mesh somewhere out of sight, so that the first frames (the
    // title screen) compile their programs and shadow programs with everything else.
    warm(x, y, z) {
        this.begin();
        this.pushWarm(x, y, z);
        this.end();
    }
    // (the same within a frame's instances: after a change of settings)
    pushWarm(x, y, z) {
        const dummy = this._dummy || (this._dummy = { yaw: 0, pitch: 0, roll: 0, scale: 0.001, crouch: 0, phase: 0, amp: 0, gait: 0, head: 0, a0: 0, a1: 0, a2: 0, a3: 0, ca: [1, 1, 1], cb: [1, 1, 1], pat: 0, fold: 1 });
        dummy.x = x; dummy.y = y - 500; dummy.z = z;
        for (const p in this.meshes) for (const lod of [0, 1]) { dummy.sp = { plan: p, row: 0 }; this.push(dummy, lod); }
    }
}
