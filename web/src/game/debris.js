// Things knocked loose: a lamp post, a bench, a bin sent tumbling by a car. Each is a
// small rigid body that bounces, slides and settles. Hydrants gush water.

import { MINI } from '../core/edition.js';
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _c = new THREE.Color();

export class Debris {
    constructor(scene, world) {
        this.scene = scene;
        this.world = world;
        this.items = [];
        this.geoCache = new Map();
        // water jets from broken hydrants: instanced droplets
        const dg = new THREE.SphereGeometry(0.07, 5, 4);
        const dm = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.7 });
        this.drops = new THREE.InstancedMesh(dg, dm, 600);
        this.drops.count = 0;
        this.drops.frustumCulled = false;
        scene.add(this.drops);
        this.jets = [];
        this.dropState = [];
        this._m = new THREE.Matrix4();
    }

    spawn(prop, material, vel, mass) {
        if (MINI) return;       // (round 15: no debris in the Mini edition)
        let g = this.geoCache.get(prop.geoFn);
        if (!g) { g = prop.geoFn(); this.geoCache.set(prop.geoFn, g); }
        // (drawn as an instanced mesh of one, as the props stand in their fields: the same shader programs, already
        // compiled at load. A plain mesh of the props' material needed programs of its own, compiled in the frame of
        // the first prop knocked down: test/crash_hitch.mjs)
        const mesh = new THREE.InstancedMesh(g, material, 1);
        const src = prop.field && prop.field.mesh;
        if (src && src.instanceColor) {
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
            if (prop.index !== undefined && prop.index < src.count) src.getColorAt(prop.index, _c); else _c.setRGB(1, 1, 1);
            mesh.setColorAt(0, _c);
        }
        mesh.castShadow = true;
        mesh.position.set(prop.x, prop.y, prop.z);
        mesh.rotation.y = prop.rot || 0;
        mesh.userData.debris = true;
        this.scene.add(mesh);
        const light = mass < 50;
        const it = {
            mesh, prop,
            vel: new THREE.Vector3(vel.x * (light ? 1.1 : 0.7), Math.max(1.5, vel.length() * (light ? 0.35 : 0.15)), vel.z * (light ? 1.1 : 0.7)),
            ang: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4),
            // (its height from its shape: the props' records carry no size of their own, and every prop was taken for
            // 1 m tall, so a lamp post neither fell over as a tall thing nor rested on its length)
            age: 0, rest: 0, height: propHeight(prop, g),
        };
        // a tall pole falls over rather than flying
        if (!light) { it.ang.set(vel.z * 0.25, 0, -vel.x * 0.25); it.vel.y = 0.5; }
        this.items.push(it);
        if (prop.phys && prop.phys.water) this.jets.push({ x: prop.x, y: prop.y + 0.4, z: prop.z, t: 25 });
        if (this.items.length > 40) {
            const old = this.items.shift();
            this.scene.remove(old.mesh);
        }
        return it;
    }

    update(dt, camPos) {
        for (let i = this.items.length - 1; i >= 0; i--) {
            const it = this.items[i];
            it.age += dt;
            const m = it.mesh;
            if (it.rest < 1) {
                it.vel.y -= 9.81 * dt;
                m.position.addScaledVector(it.vel, dt);
                const wl = it.ang.length();
                if (wl > 1e-4) { _q.setFromAxisAngle(_v.copy(it.ang).divideScalar(wl), wl * dt); m.quaternion.premultiply(_q); }
                const gy = this.world.groundAt(m.position.x, m.position.z, m.position.y + 1);
                // lowest point: approximate with the object's up axis
                const up = _v.set(0, 1, 0).applyQuaternion(m.quaternion);
                const low = Math.min(0, up.y * it.height) + 0.05;
                if (m.position.y + low < gy) {
                    m.position.y = gy - low;
                    if (it.vel.y < 0) it.vel.y *= -0.3;
                    it.vel.x *= 0.7; it.vel.z *= 0.7;
                    it.ang.multiplyScalar(0.75);
                    // tall things come to rest lying down
                    if (Math.abs(up.y) > 0.35 && it.height > 2) it.ang.addScaledVector(new THREE.Vector3(up.z, 0, -up.x), 6 * dt * Math.sign(up.y));
                }
                if (it.vel.lengthSq() < 0.05 && it.ang.lengthSq() < 0.05) it.rest += dt; else it.rest = 0;
                // a tall thing lying on a slope came to rest on its foot alone, its top in the air downhill or in the
                // ground uphill: laid along the ground between its two ends once it has stopped (test/floating.mjs --after)
                if (it.rest > 0.25 && !it.laid && it.height > 1.5) {
                    it.laid = true;
                    const u = _v.set(0, 1, 0).applyQuaternion(m.quaternion);
                    if (Math.abs(u.y) < 0.6) {
                        const g0 = this.world.groundAt(m.position.x, m.position.z, m.position.y + 1);
                        const tx = m.position.x + u.x * it.height, tz = m.position.z + u.z * it.height;
                        const g1 = this.world.groundAt(tx, tz, m.position.y + it.height * Math.max(0, u.y) + 1);
                        const want = Math.max(-0.8, Math.min(0.8, (g1 - g0) / it.height));
                        const l = Math.hypot(u.x, u.z);
                        if (l > 1e-3) {
                            _a.set(u.z / l, 0, -u.x / l);
                            _q.setFromAxisAngle(_a, Math.asin(Math.max(-1, Math.min(1, u.y))) - Math.asin(want));
                            m.quaternion.premultiply(_q);
                            m.position.y = g0 + 0.05;
                        }
                    }
                    // (and it stays so: the contact above takes the ground under the foot for the ground under the top)
                    it.rest = 1; it.vel.set(0, 0, 0); it.ang.set(0, 0, 0);
                }
            }
            const d = m.position.distanceTo(camPos);
            if (it.age > 90 || d > 400) {
                this.scene.remove(m);
                this.items.splice(i, 1);
                if (it.prop && it.prop.field) { it.prop.broken = false; it.prop.field.show(it.prop.index); if (it.prop.col) it.prop.col.alive = true; }
            }
        }
        // water jets
        let n = 0;
        const arr = this.drops.instanceMatrix.array;
        const t = performance.now() / 1000;
        for (let j = this.jets.length - 1; j >= 0; j--) {
            const jet = this.jets[j];
            jet.t -= dt;
            if (jet.t <= 0) { this.jets.splice(j, 1); continue; }
            for (let k = 0; k < 120 && n < 600; k++) {
                const ph = ((t * 0.9 + k / 120) % 1);
                const a = k * 2.4;
                const r = ph * 1.6;
                const y = jet.y + ph * 9 - ph * ph * 9.5;
                this._m.makeTranslation(jet.x + Math.cos(a) * r, y, jet.z + Math.sin(a) * r);
                this._m.toArray(arr, n * 16);
                n++;
            }
        }
        this.drops.count = n;
        this.drops.instanceMatrix.needsUpdate = true;
    }
}

// A prop's height: its collider's when it has one, else its shape's.
function propHeight(prop, geo) {
    const ph = (prop.phys && prop.phys.h) || (prop.col && prop.col.phys && prop.col.phys.h);
    if (ph) return ph;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    return Math.max(0.2, bb.max.y - Math.max(0, bb.min.y));
}
