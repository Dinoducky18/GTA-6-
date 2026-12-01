// The look of moving through air and water (sbs-hd-vehicles): spray off a boat's bow and a jet
// ski's tail, the wake left on the water behind a boat, the rotor wash under a hovering
// helicopter (dust on the ground, spray on the water), smoke from a hurt aircraft and the fire
// of a wreck. Three instanced meshes, all made at start-up with a fixed number of slots:
//
//   glow    additive puffs (spray, fire): they fade by going dark, so no per-instance opacity
//   puffs   ordinary puffs (dust, smoke): they fade by shrinking
//   wakes   flat foam strips lying on the water, additive, fading the same way
//
// Nothing is allocated while it runs: the particles live in typed arrays, a new one takes the
// oldest slot when the pool is full, and the matrices are written straight into the arrays.

import * as THREE from 'three';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _Y = new THREE.Vector3(0, 1, 0);
const F = 14;      // floats a particle: x y z vx vy vz t life size grow r g b grav

class Pool {
    constructor(scene, cap, geo, mat, name) {
        this.cap = cap;
        this.d = new Float32Array(cap * F);
        this.n = 0; this.next = 0;
        this.mesh = new THREE.InstancedMesh(geo, mat, cap);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = name;
        this.mesh.castShadow = false; this.mesh.receiveShadow = false;
        this.mesh.visible = false;
        this.live = new Uint8Array(cap);
        scene.add(this.mesh);
    }
    emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b, grav) {
        let i = this.next;
        this.next = (this.next + 1) % this.cap;
        const o = i * F, d = this.d;
        d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
        d[o + 6] = 0; d[o + 7] = life; d[o + 8] = size; d[o + 9] = grow; d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = grav;
        this.live[i] = 1;
        return i;
    }
    update(dt, fadeByColour) {
        const d = this.d, arr = this.mesh.instanceMatrix.array, col = this.mesh.instanceColor.array;
        let n = 0;
        for (let i = 0; i < this.cap; i++) {
            if (!this.live[i]) continue;
            const o = i * F;
            d[o + 6] += dt;
            const t = d[o + 6], life = d[o + 7];
            if (t >= life) { this.live[i] = 0; continue; }
            d[o + 4] -= d[o + 13] * dt;
            const drag = Math.exp(-1.6 * dt);
            d[o + 3] *= drag; d[o + 5] *= drag;
            d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
            const k = t / life;
            const s = d[o + 8] * (1 + d[o + 9] * k) * (fadeByColour ? 1 : 1 - k * k);
            _m.compose(_p.set(d[o], d[o + 1], d[o + 2]), _q.identity(), _s.set(s, s, s));
            _m.toArray(arr, n * 16);
            const f = fadeByColour ? (1 - k) * (1 - k) : 1;
            col[n * 3] = d[o + 10] * f; col[n * 3 + 1] = d[o + 11] * f; col[n * 3 + 2] = d[o + 12] * f;
            n++;
        }
        this.n = n;
        this.mesh.count = n; this.mesh.visible = n > 0;
        if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    }
}

// a soft round spot and a foam strip, painted once
function spotTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function foamTexture() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 64, 64);
    // two bright edges (the arms of the V) and a speckled middle
    for (let i = 0; i < 64; i++) {
        const e = Math.min(i, 63 - i) / 32;
        const a = Math.max(0, 1 - e * 3.2) * 0.9 + 0.12;
        x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.fillRect(i, 0, 1, 64);
    }
    for (let k = 0; k < 160; k++) { x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect((k * 37) % 64, (k * 53) % 64, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class AirSeaFx {
    constructor(scene) {
        const spot = spotTexture();
        const quad = new THREE.PlaneGeometry(1, 1);
        // (the puffs face the camera: a sprite-like quad turned each frame in the vertex shader would need a material of
        // its own, so they are low balls instead: three draws in all)
        const ball = new THREE.IcosahedronGeometry(0.5, 1);
        this.glow = new Pool(scene, 520, ball, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: true }), 'airsea glow');
        this.puffs = new Pool(scene, 360, ball, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), 'airsea puffs');
        const strip = quad.clone().rotateX(-Math.PI / 2);
        this.wakes = new Pool(scene, 220, strip, new THREE.MeshBasicMaterial({ map: foamTexture(), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'airsea wakes');
        this.wakeYaw = new Float32Array(this.wakes.cap);
        this.wakeLen = new Float32Array(this.wakes.cap);
        void spot;
        this.made = 0;
    }
    spray(x, y, z, vx, vy, vz, size = 0.5) { this.made++; return this.glow.emit(x, y, z, vx, vy, vz, 0.7 + Math.random() * 0.5, size, 1.2, 0.75, 0.8, 0.82, 9.8); }
    fire(x, y, z, size = 1.2) { this.made++; return this.glow.emit(x, y, z, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 0.4, size, 0.6, 1, 0.45, 0.12, -1); }
    dust(x, y, z, vx, vy, vz, size = 1.4) { this.made++; return this.puffs.emit(x, y, z, vx, vy, vz, 1.1 + Math.random() * 0.6, size, 1.6, 0.62, 0.56, 0.46, 0.4); }
    smoke(x, y, z, dark = 0.3, size = 1.3) { this.made++; const c = 0.12 + (1 - dark) * 0.55; return this.puffs.emit(x, y, z, (Math.random() - 0.5) * 1.2, 2.5 + Math.random() * 1.5, (Math.random() - 0.5) * 1.2, 2.2 + Math.random() * 1.2, size, 2.4, c, c, c * 1.02, -0.4); }
    // a strip of foam across the water, along yaw, w metres wide
    wake(x, y, z, yaw, w, len = 2.2, life = 4) {
        this.made++;
        const i = this.wakes.emit(x, y, z, 0, 0, 0, life, w, 1.4, 0.8, 0.85, 0.88, 0);
        this.wakeYaw[i] = yaw; this.wakeLen[i] = len;
        return i;
    }

    update(dt) {
        this.glow.update(dt, true);
        this.puffs.update(dt, false);
        // the wakes: flat, turned along their boat's heading, wider with age
        const P = this.wakes, d = P.d, arr = P.mesh.instanceMatrix.array, col = P.mesh.instanceColor.array;
        let n = 0;
        for (let i = 0; i < P.cap; i++) {
            if (!P.live[i]) continue;
            const o = i * F;
            d[o + 6] += dt;
            const t = d[o + 6], life = d[o + 7];
            if (t >= life) { P.live[i] = 0; continue; }
            const k = t / life, w = d[o + 8] * (1 + d[o + 9] * k);
            _q.setFromAxisAngle(_Y, this.wakeYaw[i]);
            _m.compose(_p.set(d[o], d[o + 1], d[o + 2]), _q, _s.set(w, 1, this.wakeLen[i]));
            _m.toArray(arr, n * 16);
            const f = (1 - k) * 0.9;
            col[n * 3] = d[o + 10] * f; col[n * 3 + 1] = d[o + 11] * f; col[n * 3 + 2] = d[o + 12] * f;
            n++;
        }
        P.mesh.count = n; P.mesh.visible = n > 0;
        if (n) { P.mesh.instanceMatrix.needsUpdate = true; P.mesh.instanceColor.needsUpdate = true; }
    }
    count() { return this.glow.n + this.puffs.n + this.wakes.n; }
}
