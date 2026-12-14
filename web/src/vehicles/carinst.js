// Cars drawn many at a time: traffic and parked cars. Each model has three levels of
// detail, each one instanced mesh (one draw call however many cars), and beyond them
// every car of every model is a box in one shared mesh:
//
//   0  near      the full body with its cabin, real glass (a second, see-through mesh)
//                and wheels with spokes and brake discs
//   1  mid       one simplified mesh with dark glass, simple wheels
//   2  far       a few hundred triangles with the wheels baked in
//   3  impostor  a two-box shape in the car's colour, one draw call for all of them
//
// Nothing is grown here while the game plays: a body that is not ready is asked for
// (carprebuild.js grows it in a worker) and the car is drawn one level down until it
// arrives. Levels that have not been used for a while give their buffers back.

import * as THREE from 'three';
import { wholeBody, buildBody, isBuilt, hasWhole } from './carbody.js';
import { carMaterial, setFinish } from './carmaterial.js';
import { glassMaterial } from './carparts.js';
import { buildWheel } from './wheels.js';
import { PROFILES } from './carprofiles.js';
import { glbBody } from './carglb.js';
import { prebuild } from './carprebuild.js';
import { merge, box } from '../core/geom.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
// (round 29, the Mini edition: at most one new car-model batch made in any 12 ms, and a near batch kept 20 s unused, not 40 frames)
const MINI_ED = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
let madeAt = -1e9;
// (round 21) a city's own taxi paints (data/cities/<id>.js colors.taxis: ['#rrggbb', ...]); one after the other
// (round 23) the slots' keys ('<kind>:<lod>') made once each: joining the two for every car, every frame, made new strings
const KEYS = new Map();
function slotKey(kind, lod) { let k = KEYS.get(kind); if (!k) KEYS.set(kind, k = [kind + ':0', kind + ':1', kind + ':2', kind + ':3']); return k[lod] || kind + ':' + lod; }
const CITY_TAXIS = CITYMAP && CITY_DEF.colors && Array.isArray(CITY_DEF.colors.taxis) ? CITY_DEF.colors.taxis.map((c) => parseInt(String(c).replace('#', ''), 16)) : null;
let taxiN = 0;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _col = new THREE.Color();
const _y = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(1, 0, 0), _flip = new THREE.Quaternion().setFromAxisAngle(_y, Math.PI);
const WR = 0.35, WW = 0.25;
export const LEVELS = 4;
export const FADE_BAND = 0.14;          // share of a level's range over which it cross-fades into the next
const _lf = { lod: 0, p: -1 };

// the impostor: a body, a cabin of dark glass, a dark strip for the wheels; one unit long, wide and high
let impostorGeo = null;
function impostor() {
    if (impostorGeo) return impostorGeo;
    impostorGeo = merge([
        box(1, 0.4, 1, 0xffffff, 0, 0.36, 0, [1, 0.35, 0.5, 0]),
        box(0.84, 0.4, 0.5, 0x1a2228, 0, 0.76, -0.04, [0, 0.1, 0.8, 7]),
        box(0.86, 0.06, 0.48, 0xffffff, 0, 0.97, -0.04, [1, 0.35, 0.5, 0]),
        box(0.98, 0.18, 0.9, 0x0c0c0e, 0, 0.09, 0, [0, 0.9, 0, 0]),
    ]);
    return impostorGeo;
}

export class CarInstancer {
    // caps: instances per model at each level; dynamic: refilled every frame
    constructor(scene, { caps = [12, 96, 160], wheelCaps = [64, 480], impostors = 400, dynamic = true, shadows = true, wear = true, physical = true } = {}) {
        this.A = new Float64Array(8);      // (round 23: addA()'s numbers: x, y, z, yaw, spin, steer, fade)
        this.scene = scene; this.caps = caps; this.dynamic = dynamic; this.shadows = shadows;
        this.slots = new Map();     // kind:lod -> { mesh, glass, n }
        this.list = [];
        this.mat = carMaterial({ instanced: true, wear });
        setFinish(this.mat, 'metallic');
        this.matNear = carMaterial({ instanced: true, physical, wear });
        setFinish(this.matNear, 'metallic');
        this.glassMat = glassMaterial(0.35);
        this.wheelMat = carMaterial({ wear: false });
        setFinish(this.wheelMat, 'metallic', 0xffffff);
        this.wheelCaps = wheelCaps;
        this.wheels = new Map();    // rim design (near) or 'lod' -> { mesh, n }
        this.tris = [0, 0, 0, 0];
        this.levels = LEVELS;
        this.dirt = 0.15; this.dust = 0;      // how dirty and dusty the cars drawn here are (the game sets these by weather and place)
        this.frame = 0;
        // the impostors
        const g = impostor().clone();
        g.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(impostors * 4), 4));
        g.setAttribute('aWear', new THREE.InstancedBufferAttribute(new Float32Array(impostors * 4), 4));
        const im = new THREE.InstancedMesh(g, this.mat, impostors);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(impostors * 3), 3);
        if (dynamic) im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
        scene.add(im);
        this.imp = { mesh: im, n: 0, cap: impostors, tris: g.attributes.position.count / 3 };
    }

    // Which level a car at squared distance d2 is drawn at: [r0, r1, r2] are the distances at which
    // near, mid and far end; nearOk says whether another near car is allowed.
    lodFor(d2, r0, r1, nearOk, r2 = 1e9) { return d2 < r0 * r0 && nearOk ? 0 : d2 < r1 * r1 ? 1 : d2 < r2 * r2 ? 2 : 3; }

    // (round 9) The same with a cross-fade: in the last FADE_BAND share of a level's range the car is drawn at that level
    // AND the next one down, with complementary dither masks (carmaterial.js: no pixel twice, none missing), so a car
    // never pops from one level to the next. Returns the level in .lod and, inside a band, the fade's progress (0 -> 1
    // as the car goes away) in .p (-1 outside). radii: the three ranges, already scaled for the car's size on screen.
    lodFade(d2, r0, r1, nearOk, r2, out = _lf) {
        const lod = this.lodFor(d2, r0, r1, nearOk, r2);
        out.lod = lod; out.p = -1;
        if (lod >= 3) return out;
        const R = lod === 0 ? r0 : lod === 1 ? r1 : r2, a = R * (1 - FADE_BAND), d = Math.sqrt(d2);
        if (d > a) out.p = Math.min(0.999, (d - a) / (R - a));
        return out;
    }
    // Draws a car at its level and, inside a fade band, at the next level too. Returns the level it was drawn at.
    addFaded(f, kind, x, y, z, yaw, color, lights, brake, siren, ind, spin = 0, steer = 0, quat = null) {
        const A = this.A; A[0] = x; A[1] = y; A[2] = z; A[3] = yaw; A[4] = spin; A[5] = steer;
        return this.addFadedA(f, kind, color, lights, brake, siren, ind, quat);
    }
    // (round 23) addFaded() with the car's place, heading, wheel spin and steering in this.A[0..5] (the traffic writes them there):
    // fractions handed to a function the engine does not compile into its caller are new objects, a dozen a car a frame
    addFadedA(f, kind, color, lights, brake, siren, ind, quat = null) {
        let lod = f.lod;
        const A = this.A;
        A[6] = 0;
        if (f.p < 0) {
            while (!this.addA(kind, lod, color, lights, brake, siren, ind, quat) && lod < 3) lod++;
            return lod;
        }
        // outgoing at its own level (code 0.05 + 0.4 p), incoming one level down (0.55 + 0.4 p). The incoming copy only on a
        // level that is drawn anyway (this frame or the last): a fade never adds a draw call; without one the car stays solid
        // at its own level until the band's end. A level that is not ready or is full: drawn solid one level down, as before.
        const both = this.live(kind, lod + 1);
        A[6] = both ? 0.05 + 0.4 * f.p : 0;
        if (!this.addA(kind, lod, color, lights, brake, siren, ind, quat)) {
            lod++;
            A[6] = 0;
            while (!this.addA(kind, lod, color, lights, brake, siren, ind, quat) && lod < 3) lod++;
            return lod;
        }
        A[6] = 0.55 + 0.4 * f.p;
        if (both && !this.addA(kind, lod + 1, color, lights, brake, siren, ind, quat)) {
            // (the level below was full: the car is made solid again at its own level, never half there)
            const sl = this.slots.get(slotKey(kind, lod)), a = sl.mesh.geometry.attributes.aWear;
            a.setW(sl.n - 1, Math.floor(a.getW(sl.n - 1) + 0.001));
        }
        return lod;
    }
    live(kind, lod) {
        if (lod >= 3) return this.imp.n > 0 || this.imp.was > 0;
        const s = this.slots.get(slotKey(kind, lod));
        return !!s && (s.n > 0 || s.was > 0);
    }

    slot(kind, lod) {
        const key = slotKey(kind, lod);
        let s = this.slots.get(key);
        if (s) { s.used = this.frame; return s; }
        const glb = glbBody(kind, lod);      // a model from a file, if this id has one
        if (!glb) {
            // not grown yet: ask for it, draw the car a level down meanwhile
            const ready = lod === 0 ? hasWhole(kind, 0) && isBuilt(kind, 0) : isBuilt(kind, lod);
            if (!ready) { prebuild.want(kind, lod, { whole: lod === 0 }); return null; }
        }
        // (round 29, Mini: a new batch is a geometry copy and its upload, 5-18 ms on a slow laptop; two in one frame, from the
        // traffic and the parked cars, made one of the slowest frames of a drive. The car is drawn a level down meanwhile.)
        if (MINI_ED) { const now = performance.now(); if (now - madeAt < 12) return null; madeAt = now; }
        const cap = this.caps[lod];
        const src = glb || (lod === 2 ? buildBody(kind, 2) : wholeBody(kind, lod));
        const geo = src.geometry.clone();
        geo.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        geo.setAttribute('aWear', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        const mesh = new THREE.InstancedMesh(geo, lod === 0 ? this.matNear : this.mat, cap);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        if (this.dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0; mesh.frustumCulled = false;
        mesh.castShadow = this.shadows && lod < 2; mesh.receiveShadow = lod < 2;
        this.scene.add(mesh);
        const P = PROFILES[kind];
        s = {
            key, lod, mesh, glass: null, n: 0, used: this.frame, rust: P && P.year < 1992 ? 0.5 : P && P.year < 2005 ? 0.12 : 0,
            tris: (geo.index ? geo.index.count : geo.attributes.position.count) / 3,
            model: glb ? buildBody(kind, lod === 2 ? 2 : 1) : lod === 2 ? src : src.model, noWheels: !!(glb && glb.noWheels),
        };
        if (lod === 0 && src.glass) {
            s.glass = new THREE.InstancedMesh(src.glass, this.glassMat, cap);
            s.glass.instanceMatrix = mesh.instanceMatrix;     // the same cars
            s.glass.count = 0; s.glass.frustumCulled = false; s.glass.renderOrder = 3;
            this.scene.add(s.glass);
        }
        this.slots.set(key, s);
        this.list.push(s);
        return s;
    }

    wheelSlot(rim, lod) {
        const key = lod === 0 ? rim : 'lod';
        let s = this.wheels.get(key);
        if (s) return s;
        const cap = this.wheelCaps[lod === 0 ? 0 : 1];
        const mesh = new THREE.InstancedMesh(buildWheel(WR, WW, lod === 0 ? rim : 'five', 0xc4c8cc, lod === 0 ? 1 : 2), this.wheelMat, cap);
        if (this.dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = this.shadows;
        this.scene.add(mesh);
        s = { mesh, n: 0, cap };
        this.wheels.set(key, s);
        return s;
    }

    begin() {
        this.frame++;
        for (const s of this.list) s.n = 0;
        for (const s of this.wheels.values()) s.n = 0;
        this.imp.n = 0;
    }

    // One car. state: lights, brake (+2 reversing), siren, indicators. spin and steer turn
    // the wheels (lod 0 and 1). Returns false if that level is full or not ready.
    // fade: 0 drawn solid; in (0.05, 0.45) going out, in (0.55, 0.95) coming in (see lodFade)
    add(kind, lod, x, y, z, yaw, color, lights, brake, siren, ind, spin = 0, steer = 0, quat = null, fade = 0) {
        const A = this.A; A[0] = x; A[1] = y; A[2] = z; A[3] = yaw; A[4] = spin; A[5] = steer; A[6] = fade;
        return this.addA(kind, lod, color, lights, brake, siren, ind, quat);
    }
    // (round 23) add() with x, y, z, yaw, spin, steer and fade in this.A[0..6]
    addA(kind, lod, color, lights, brake, siren, ind, quat = null) {
        const A = this.A, x = A[0], y = A[1], z = A[2], yaw = A[3], spin = A[4], steer = A[5], fade = A[6];
        if (quat) _q.copy(quat); else _q.setFromAxisAngle(_y, yaw);
        if (lod >= 3) {
            const im = this.imp, P = PROFILES[kind];
            if (im.n >= im.cap || !P) return false;
            const i = im.n++;
            _m.compose(_p.set(x, y, z), _q, _s.set(P.W, P.box ? Math.max(P.H, P.box.y1) : P.H, P.L));
            im.mesh.setMatrixAt(i, _m);
            im.mesh.setColorAt(i, _col.setHex(color));
            { const st = im.mesh.geometry.attributes.aState.array, we = im.mesh.geometry.attributes.aWear.array, i4 = i * 4; st[i4] = lights; st[i4 + 1] = brake; st[i4 + 2] = 0; st[i4 + 3] = 0; we[i4] = 0; we[i4 + 1] = 0; we[i4 + 2] = 0; we[i4 + 3] = fade; }
            return true;
        }
        const s = this.slot(kind, lod);
        if (!s) return false;
        const i = s.n;
        if (i >= this.caps[lod]) return false;
        s.n++;
        _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
        s.mesh.setMatrixAt(i, _m);
        _col.setHex(color);
        s.mesh.setColorAt(i, _col);
        // (+4: daytime lamps, on every car that is being driven)
        const st = s.mesh.geometry.attributes.aState.array, i4 = i * 4;
        st[i4] = lights + (this.dynamic ? 4 : 0); st[i4 + 1] = brake; st[i4 + 2] = siren; st[i4 + 3] = ind;
        // every car its own plate and its own share of the dirt that is about (and rust, on the old ones)
        const h = Math.abs(Math.floor(color * 0.37 + kind.length * 131 + kind.charCodeAt(0) * 17 + (this.dynamic ? 0 : x * 3.1 + z * 7.3))) % 997;
        const we = s.mesh.geometry.attributes.aWear.array;
        we[i4] = this.dirt * (0.35 + (h % 13) / 12 * 0.65); we[i4 + 1] = this.dust * (0.4 + (h % 7) / 6 * 0.6); we[i4 + 2] = s.rust * (0.3 + (h % 5) / 4 * 0.7); we[i4 + 3] = h % 32 + fade;
        if (lod === 2 || s.noWheels) return true;
        // (in a fade band the wheels go with whichever of the two levels is the more visible: never two sets at once)
        if (fade > 0 && (fade < 0.5 ? fade >= 0.25 : fade < 0.75)) return true;
        const model = s.model, P = model.profile;
        const ws = this.wheelSlot(P.rim || 'five', lod);
        const wheels = model.extraWheels && model.extraWheels.length ? (model.allWheels || (model.allWheels = model.wheels.concat(model.extraWheels))) : model.wheels;      // (round 23: joined once, not every frame)
        for (const w of wheels) {
            if (ws.n >= ws.cap) break;
            _p.set(w.x, w.y, w.z).applyQuaternion(_q); _p.x += x; _p.y += y; _p.z += z;
            _q2.copy(_q);
            if (w.front && steer) _q2.multiply(_qa.setFromAxisAngle(_y, steer));
            // the right-hand wheels are turned round, not mirrored (a mirrored instance would be inside out)
            if (!w.left) { _q2.multiply(_flip); _q2.multiply(_qa.setFromAxisAngle(_x, -spin)); } else _q2.multiply(_qa.setFromAxisAngle(_x, spin));
            const k = w.r / WR;
            _m.compose(_p, _q2, _s.set(w.w / WW, k, k));
            _m.toArray(ws.mesh.instanceMatrix.array, ws.n * 16);
            ws.n++;
        }
        return true;
    }

    end(time, night) {
        const t = this.tris; t[0] = t[1] = t[2] = t[3] = 0;
        let stale = null;
        for (const s of this.list) {
            const m = s.mesh;
            m.count = s.n; m.visible = s.n > 0;
            if (s.glass) { s.glass.count = s.n; s.glass.visible = s.n > 0; }
            t[s.lod] += s.n * s.tris;
            if (!s.n && !s.was) { if (s.lod === 0 && this.frame - s.used > (this.dynamic ? 1800 : MINI_ED ? 600 : 40)) stale = s; continue; }
            s.was = s.n;
            m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aState.needsUpdate = true; m.geometry.attributes.aWear.needsUpdate = true;
        }
        // a near level nobody has needed for a while gives its buffers back (one a frame at most)
        if (stale) this.drop(stale);
        const im = this.imp;
        im.mesh.count = im.n; im.mesh.visible = im.n > 0;
        if (im.n || im.was) { im.was = im.n; im.mesh.instanceMatrix.needsUpdate = true; im.mesh.instanceColor.needsUpdate = true; im.mesh.geometry.attributes.aState.needsUpdate = true; }
        t[3] = im.n * im.tris;
        for (const s of this.wheels.values()) { s.mesh.count = s.n; s.mesh.visible = s.n > 0; s.mesh.instanceMatrix.needsUpdate = true; }
        for (const mat of [this.mat, this.matNear]) { mat.userData.uTime.value = time; mat.userData.uNight.value = night; }
    }

    drop(s) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        if (s.glass) this.scene.remove(s.glass);
        this.slots.delete(s.key);
        this.list.splice(this.list.indexOf(s), 1);
    }

    setWet(w) { this.mat.userData.uWet.value = w; this.matNear.userData.uWet.value = w; this.wheelMat.userData.uWet.value = w; }

    dispose() {
        for (const s of this.list.slice()) this.drop(s);
        for (const s of this.wheels.values()) this.scene.remove(s.mesh);
        this.scene.remove(this.imp.mesh);
        this.imp.mesh.geometry.dispose();
        this.mat.dispose(); this.matNear.dispose(); this.glassMat.dispose(); this.wheelMat.dispose();
    }
}
const _qa = new THREE.Quaternion();

// Compile every shader the cars use before the game starts, so that none is compiled the first time a
// car of some kind comes into view (a compile is a stutter of its own). The scene must have its lights
// and sky as in play. The materials are kept, which keeps their programs.
const warm = [];
export function prewarmCars(renderer, scene, camera, { physical = true, wear = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -500, 0, 0.001, -500, 0, 0, -500, 0.001]), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(12), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    const meshes = [];
    const add = (mat, instanced, recv, colors = true) => {
        let mesh;
        if (instanced) {
            const gi = g.clone();
            gi.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
            gi.setAttribute('aWear', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
            mesh = new THREE.InstancedMesh(gi, mat, 1);
            if (colors) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
        } else mesh = new THREE.Mesh(g, mat);
        mesh.frustumCulled = false; mesh.receiveShadow = recv; mesh.castShadow = true;
        scene.add(mesh); meshes.push(mesh);
        if (!warm.includes(mat)) warm.push(mat);
    };
    const far = carMaterial({ instanced: true, wear }), near = carMaterial({ instanced: true, physical, wear });
    add(far, true, true); add(far, true, false); add(near, true, true);
    const own = carMaterial({ wear }), ownP = carMaterial({ physical: true, wear }), plain = carMaterial({ wear: false });
    add(own, false, true); add(own, false, false); add(plain, false, false); add(plain, true, false);
    if (physical) add(ownP, false, true);
    // the same with a body shop's look (carlook.js): an owned car with paint work, a gun with a finish
    const ownL = carMaterial({ wear, look: true }), ownPL = carMaterial({ physical: true, wear, look: true }), plainL = carMaterial({ wear: false, look: true });
    add(ownL, false, true); add(ownL, false, false); add(plainL, false, false);
    if (physical) add(ownPL, false, true);
    const glass = glassMaterial(0.3);
    add(glass, false, false); add(glass, true, false);
    // (the wheels and the near glass of traffic are instanced without a colour per car: another program)
    add(plain, true, false, false); add(glass, true, false, false);
    try { renderer.compile(scene, camera); } catch (e) { /* they compile when first drawn, as before */ }
    for (const m of meshes) scene.remove(m);
    return warm.length;
}

// The paint a model wears when nobody chose one (buses, fire engines...), or null.
export function liveryOf(kind) {
    const p = PROFILES[kind];
    if (CITY_TAXIS && CITY_TAXIS.length && (kind === 'taxi' || (p && p.taxi))) return CITY_TAXIS[taxiN++ % CITY_TAXIS.length];
    return p && p.livery !== undefined ? p.livery : kind === 'taxi' ? 0xf2c200 : null;
}
