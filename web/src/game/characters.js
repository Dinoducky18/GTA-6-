// People: one merged figure whose legs and arms swing in the vertex shader, coloured
// per instance (skin, shirt, trousers, hair), so a crowd is one draw call. A figure
// knocked over by a car lies down and gets up again; one who is shot may not.

import * as THREE from 'three';
import { part, merge, box, cyl } from '../core/geom.js';

// aMat.x carries the part (0 body, 1 head, 2 left leg, 3 right leg, 4 left arm, 5 right arm)
// and aMat.y the colour class (0 skin, 1 shirt, 2 trousers, 3 shoes, 4 hair).
function P(geo, partId, cls, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    return part(geo, 0xffffff, x, y, z, rx, ry, rz, [partId, cls, 0, 0], sx, sy, sz);
}

export function buildPersonGeometry() {
    const p = [];
    const cy = (r0, r1, h, seg = 8) => new THREE.CylinderGeometry(r1, r0, h, seg);
    // legs and shoes
    for (const [s, id] of [[1, 2], [-1, 3]]) {
        p.push(P(cy(0.07, 0.085, 0.84), id, 2, s * 0.1, 0.5, 0));
        p.push(P(new THREE.BoxGeometry(0.11, 0.08, 0.26), id, 3, s * 0.1, 0.04, 0.04));
    }
    p.push(P(new THREE.BoxGeometry(0.36, 0.2, 0.22), 0, 2, 0, 0.98, 0));
    const torso = new THREE.CylinderGeometry(0.2, 0.17, 0.48, 10);
    p.push(P(torso, 0, 1, 0, 1.25, 0, 0, 0, 0, 1, 1, 0.62));
    p.push(P(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1, 0, 1.47, 0, 0, 0, 0, 1, 0.35, 0.62));
    p.push(P(cy(0.05, 0.05, 0.09, 6), 1, 0, 0, 1.53, 0));
    p.push(P(new THREE.SphereGeometry(0.115, 12, 9), 1, 0, 0, 1.65, 0.01, 0, 0, 0, 0.88, 1.05, 0.98));
    p.push(P(new THREE.SphereGeometry(0.122, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), 1, 4, 0, 1.67, -0.01, -0.25, 0, 0, 0.92, 1.0, 1.02));
    p.push(P(new THREE.BoxGeometry(0.03, 0.02, 0.02), 1, 3, 0.04, 1.67, 0.105));
    p.push(P(new THREE.BoxGeometry(0.03, 0.02, 0.02), 1, 3, -0.04, 1.67, 0.105));
    // arms
    for (const [s, id] of [[1, 4], [-1, 5]]) {
        p.push(P(cy(0.05, 0.058, 0.3), id, 1, s * 0.245, 1.3, 0, 0, 0, s * 0.06));
        p.push(P(cy(0.04, 0.05, 0.28), id, 0, s * 0.255, 1.01, 0.01, 0, 0, s * 0.03));
        p.push(P(new THREE.SphereGeometry(0.048, 8, 6), id, 0, s * 0.26, 0.84, 0.015));
    }
    return merge(p);
}

export function personMaterial() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aMat;
                attribute vec3 aSkin; attribute vec3 aShirt; attribute vec3 aPants; attribute vec3 aHair; attribute vec4 aAnim;
                varying vec3 vPC;
                mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
                mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
                mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }`)
            .replace('#include <begin_vertex>', `
                vec3 transformed = position;
                {
                    float partId = floor(aMat.x + 0.5);
                    float sw = sin(aAnim.x) * aAnim.y;
                    float run = clamp(aAnim.y - 0.6, 0.0, 1.0);
                    vec3 hip = vec3(0.0, 0.93, 0.0), sh = vec3(0.0, 1.44, 0.0);
                    if (partId == 2.0) { transformed = rotX(sw * 0.62) * (transformed - hip) + hip; }
                    else if (partId == 3.0) { transformed = rotX(-sw * 0.62) * (transformed - hip) + hip; }
                    else if (partId == 4.0) { transformed = rotX(-sw * 0.55 - run * 0.6) * (transformed - sh) + sh; }
                    else if (partId == 5.0) { transformed = rotX(sw * 0.55 - run * 0.6) * (transformed - sh) + sh; }
                    // holding a gun (aAnim.w = 3 + the pitch of the aim, + 10 with both
                    // hands): the right arm points it, the left supports a long gun
                    if (aAnim.w > 1.5 && partId >= 4.0) {
                        float two = step(10.0, aAnim.w);
                        float ang = -(1.5708 + aAnim.w - 3.0 - two * 10.0);
                        vec3 joint = vec3(partId == 4.0 ? 0.245 : -0.245, 1.44, 0.0);
                        vec3 v = position - joint;
                        if (partId == 5.0) { v.y *= mix(1.0, 0.62, two); transformed = rotY(0.3 * two) * (rotX(ang) * v) + joint; }
                        else if (two > 0.5) { v.y *= 1.12; transformed = rotY(-0.62) * (rotX(ang + 0.1) * v) + joint; }
                    }
                    transformed.y += abs(cos(aAnim.x)) * 0.035 * aAnim.y;
                    transformed.z += run * 0.08 * (transformed.y - 0.9);
                    // knocked over: rotate about the feet, falling backwards
                    if (aAnim.z > 0.001) transformed = rotX(-1.5 * aAnim.z) * transformed + vec3(0.0, 0.12 * aAnim.z, 0.0);
                    // a wave of the arms for a fright
                    if (aAnim.w > 0.5 && aAnim.w < 1.5 && partId >= 4.0) transformed = rotZ((partId == 4.0 ? -1.0 : 1.0) * 2.4) * (transformed - sh) + sh;
                    float cls = floor(aMat.y + 0.5);
                    vPC = cls < 0.5 ? aSkin : cls < 1.5 ? aShirt : cls < 2.5 ? aPants : cls < 3.5 ? vec3(0.08) : aHair;
                }`)
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vPC;')
            .replace('#include <map_fragment>', 'diffuseColor.rgb *= vPC;');
    };
    return mat;
}

// Where the right hand is when the figure holds a gun at this pitch (the same
// arithmetic as the vertex shader above), in the figure's own frame (+z ahead, +x left).
export function gunHand(pitch, two, out) {
    const ang = -(Math.PI / 2 + pitch), c = Math.cos(ang), sn = Math.sin(ang);
    let vx = -0.015; const vy = -0.6 * (two ? 0.62 : 1), vz = 0.015;
    const y1 = c * vy - sn * vz; let z1 = sn * vy + c * vz;
    if (two) { const c2 = Math.cos(0.3), s2 = Math.sin(0.3); const x2 = vx * c2 + z1 * s2; z1 = -vx * s2 + z1 * c2; vx = x2; }
    out.x = -0.245 + vx; out.y = 1.44 + y1 + 0.03; out.z = z1;
    return out;
}

const SKINS = [0xf1c8a8, 0xe0ac86, 0xc68c64, 0x9a6a46, 0x6e4a32, 0x4a3022, 0xf6d6bc];
const SHIRTS = [0xd8d8d8, 0x2a4a8a, 0xb02a2a, 0x2a7a4a, 0xe0b030, 0x222222, 0x7a3a8a, 0xf08a3a, 0x5a8ab0, 0xe8e0d0, 0x00abeb, 0xffc837];
const PANTS = [0x2a3a5a, 0x1a1a1a, 0x5a4a3a, 0x8a8070, 0x3a3a3a, 0x2a2a4a, 0xa09070];
const HAIR = [0x1a1410, 0x3a2a1a, 0x6a4a2a, 0xb08a50, 0x8a8a8a, 0x2a1a10, 0xd8c890];

export function randomLook(rng) {
    const r = () => rng();
    const pick = (a) => a[Math.floor(r() * a.length) % a.length];
    return { skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(PANTS), hair: pick(HAIR), height: 0.92 + r() * 0.16, width: 0.9 + r() * 0.2 };
}

// An instanced crowd of capacity n.
export function makeCrowd(n) {
    const geo = buildPersonGeometry();
    const mk = (name, size) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size));
    mk('aSkin', 3); mk('aShirt', 3); mk('aPants', 3); mk('aHair', 3); mk('aAnim', 4);
    const mesh = new THREE.InstancedMesh(geo, personMaterial(), n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geo.attributes.aAnim.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    return mesh;
}

const _c = new THREE.Color();
export function setLook(mesh, i, look) {
    const g = mesh.geometry.attributes;
    _c.setHex(look.skin); g.aSkin.setXYZ(i, _c.r, _c.g, _c.b);
    _c.setHex(look.shirt); g.aShirt.setXYZ(i, _c.r, _c.g, _c.b);
    _c.setHex(look.pants); g.aPants.setXYZ(i, _c.r, _c.g, _c.b);
    _c.setHex(look.hair); g.aHair.setXYZ(i, _c.r, _c.g, _c.b);
}
export function lookDirty(mesh) {
    const g = mesh.geometry.attributes;
    g.aSkin.needsUpdate = true; g.aShirt.needsUpdate = true; g.aPants.needsUpdate = true; g.aHair.needsUpdate = true;
}
