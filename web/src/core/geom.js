// Small helpers to build merged geometries from primitives with per-vertex colour and
// material hints. Every prop, car and landmark is assembled this way.

import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const flat = new WeakMap();

// A primitive placed at (x,y,z) with Euler rotation (rx,ry,rz) and colour. `mat` is a
// vec4 of material hints: x paint mask, y roughness, z metalness, w emissive.
export function part(geom, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, mat = null, sx = 1, sy = 1, sz = 1) {
    // (the un-indexed copy of a shared primitive is made once and copied from then on)
    let src = geom;
    if (geom.index) { src = flat.get(geom); if (!src) { src = geom.toNonIndexed(); flat.set(geom, src); } }
    const g = src.clone();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const col = new Float32Array(n * 3);
    const mt = new Float32Array(n * 4);
    const mm = mat || [0, 0.7, 0, 0];
    for (let i = 0; i < n; i++) {
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        mt[i * 4] = mm[0]; mt[i * 4 + 1] = mm[1]; mt[i * 4 + 2] = mm[2]; mt[i * 4 + 3] = mm[3];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mt, 4));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g;
}

export function merge(parts) {
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mt = new Float32Array(n * 4), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of parts) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
        col.set(g.attributes.color.array, o * 3);
        mt.set(g.attributes.aMat.array, o * 4);
        if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
        o += c;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aMat', new THREE.BufferAttribute(mt, 4));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const CYL = (seg = 12, top = 1, bottom = 1) => new THREE.CylinderGeometry(top, bottom, 1, seg);
export const SPHERE = (w = 12, h = 8) => new THREE.SphereGeometry(1, w, h);

// Box helper: centre x,y,z, size w,h,d.
export function box(w, h, d, color, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    return part(BOX, color, x, y, z, rx, ry, rz, mat, w, h, d);
}
export function cyl(r, h, color, x, y, z, mat, seg = 12, rx = 0, ry = 0, rz = 0, rTop = null) {
    const g = rTop === null ? CYL(seg) : CYL(seg, rTop / r, 1);
    return part(g, color, x, y, z, rx, ry, rz, mat, r, h, r);
}

// Material that understands the aMat hints and vertex colours, optionally tinted per
// instance by instanceColor where the paint mask is set.
export function hintedMaterial(opts = {}) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...opts });
    mat.userData.uNight = { value: 0 };
    mat.userData.uEmit = { value: new THREE.Color(1, 1, 1) };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = mat.userData.uNight;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;')
            .replace('#include <color_vertex>', `
                #if defined( USE_COLOR_ALPHA )
                    vColor = vec4( 1.0 );
                #elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
                    vColor = vec3( 1.0 );
                #endif
                #ifdef USE_COLOR
                    vColor *= color;
                #endif
                #ifdef USE_INSTANCING_COLOR
                    vColor.xyz = mix(vColor.xyz, vColor.xyz * instanceColor.xyz, aMat.x);
                #endif`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec4 vMat;\nuniform float uNight;')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.z;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMat.w * (0.15 + 0.85 * uNight) * 3.0;');
    };
    return mat;
}
