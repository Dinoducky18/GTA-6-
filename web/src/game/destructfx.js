// What flies and drifts when a building is hit: lumps of wall, splinters of glass, dust,
// smoke and flames. Everything comes from fixed pools (one instanced mesh each), so a
// collapse never costs more than the pools hold: a lump that has come to rest stays
// where it lies as rubble until the pool needs it for a newer one.

import * as THREE from 'three';
import { makeInstanced } from '../world/nearfield.js';

const CAPS = {
    low: { chunks: 140, puffs: 50, flames: 60 },
    medium: { chunks: 260, puffs: 90, flames: 120 },
    high: { chunks: 420, puffs: 140, flames: 200 },
    ultra: { chunks: 640, puffs: 200, flames: 300 },
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// Soft round sprites that face the camera: smoke and dust (blended) or flames (added).
export class Puffs {
    constructor(scene, cap, additive) {
        this.cap = cap;
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.aPos.setUsage(THREE.DynamicDrawUsage);
        this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.aCol.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aPos', this.aPos); g.setAttribute('aCol', this.aCol);
        g.instanceCount = 0;
        const mat = new THREE.ShaderMaterial({
            vertexShader: /* glsl */`
                attribute vec4 aPos; attribute vec4 aCol;
                varying vec2 vUv; varying vec4 vCol;
                void main() {
                    vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
                    mv.xy += position.xy * aPos.w;
                    vUv = position.xy;
                    vCol = aCol;
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: /* glsl */`
                varying vec2 vUv; varying vec4 vCol;
                void main() {
                    float d = length(vUv) * 2.0;
                    float a = smoothstep(1.0, 0.15, d) * vCol.a;
                    if (a < 0.004) discard;
                    gl_FragColor = vec4(vCol.rgb${additive ? ' * a' : ''}, ${additive ? '1.0' : 'a'});
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
            transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        this.mesh = new THREE.Mesh(g, mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = additive ? 6 : 5;
        this.mesh.name = additive ? 'destruction:flames' : 'destruction:smoke';
        scene.add(this.mesh);
        this.items = [];
        this.additive = additive;
    }
    // r, g, b: colour; size grows by `grow` a second; rises by `rise`
    add(x, y, z, size, life, r, g, b, alpha, grow = 0.6, rise = 0.6, vx = 0, vz = 0) {
        if (this.items.length >= this.cap) this.items.shift();
        this.items.push({ x, y, z, size, life, age: 0, r, g, b, alpha, grow, rise, vx, vz });
    }
    update(dt) {
        const P = this.aPos.array, C = this.aCol.array, it = this.items;
        let n = 0;
        for (let i = 0; i < it.length; i++) {
            const p = it[i];
            p.age += dt;
            if (p.age >= p.life) continue;
            p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.rise * dt; p.size += p.grow * dt;
            const k = p.age / p.life;
            it[n] = p;
            P[n * 4] = p.x; P[n * 4 + 1] = p.y; P[n * 4 + 2] = p.z; P[n * 4 + 3] = p.size;
            const a = p.alpha * (this.additive ? (1 - k) : Math.min(1, k * 6) * (1 - k));
            // flames go from yellow to red as they rise
            if (this.additive) { C[n * 4] = p.r; C[n * 4 + 1] = p.g * (1 - 0.6 * k); C[n * 4 + 2] = p.b * (1 - k); } else { C[n * 4] = p.r; C[n * 4 + 1] = p.g; C[n * 4 + 2] = p.b; }
            C[n * 4 + 3] = a;
            n++;
        }
        it.length = n;
        this.mesh.geometry.instanceCount = n;
        this.mesh.visible = n > 0;
        if (n) { this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; }
    }
}

export class DestructFx {
    constructor(scene, world, qualityName) {
        this.world = world;
        const cap = CAPS[qualityName] || CAPS.high;
        this.cap = cap;
        // lumps: unit boxes
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
        this.chunks = makeInstanced(geo, mat, CAPS.ultra.chunks, true);
        this.chunks.frustumCulled = false;
        this.chunks.castShadow = false; this.chunks.receiveShadow = true;
        this.chunks.name = 'destruction:chunks';
        scene.add(this.chunks);
        this.items = [];          // every lump, flying or lying; index = instance slot
        this.next = 0;
        this.flying = 0;
        this.smoke = new Puffs(scene, CAPS.ultra.puffs, false);
        this.flames = new Puffs(scene, CAPS.ultra.flames, true);
        // the light of fire and blasts, and the lamp of the room the player stands in: no
        // light of its own (one more light in the scene is one more in every lit shader,
        // everywhere, all the time): it borrows one of the two lamps that are the
        // headlights while driving, when that lamp has nothing else to do (lend())
        this.light = { intensity: 0, color: 0xff8a3a, distance: 60 };
        this.flash = 0;
        this.lightPos = new THREE.Vector3();
    }
    setQuality(name) { this.cap = CAPS[name] || CAPS.high; }

    // A lump of something: size (sx, sy, sz), colour, velocity. life 0: it stays as rubble.
    chunk(x, y, z, sx, sy, sz, color, vx, vy, vz, life = 0) {
        const cap = this.cap.chunks;
        let i;
        if (this.items.length < cap) { i = this.items.length; this.items.push(null); } else {
            // reuse the oldest that has come to rest (or simply the oldest)
            i = -1;
            for (let k = 0; k < cap; k++) { const j = (this.next + k) % cap; if (!this.items[j] || this.items[j].rest) { i = j; break; } }
            if (i < 0) i = this.next;
            this.next = (i + 1) % cap;
        }
        const it = this.items[i] || (this.items[i] = {});
        it.x = x; it.y = y; it.z = z; it.sx = sx; it.sy = sy; it.sz = sz; it.vx = vx; it.vy = vy; it.vz = vz;
        it.rx = Math.random() * 6.28; it.ry = Math.random() * 6.28; it.rz = Math.random() * 6.28;
        it.wx = (Math.random() - 0.5) * 9; it.wy = (Math.random() - 0.5) * 6; it.wz = (Math.random() - 0.5) * 9;
        it.rest = false; it.life = life; it.age = 0; it.dead = false;
        _c.setHex(color); const v = 0.8 + Math.random() * 0.4;
        const c = this.chunks.instanceColor.array;
        c[i * 3] = _c.r * v; c[i * 3 + 1] = _c.g * v; c[i * 3 + 2] = _c.b * v;
        this.chunks.instanceColor.needsUpdate = true;
        if (this.chunks.count < this.items.length) this.chunks.count = this.items.length;
        this.write(i, it);
        return it;
    }
    write(i, it) {
        _q.setFromEuler(_e.set(it.rx, it.ry, it.rz));
        _m.compose(_p.set(it.x, it.y, it.z), _q, it.dead ? _s.set(0, 0, 0) : _s.set(it.sx, it.sy, it.sz));
        _m.toArray(this.chunks.instanceMatrix.array, i * 16);
        this.chunks.instanceMatrix.needsUpdate = true;
    }

    // A section of wall (or floor) breaking up: n lumps from a box round (x, y, z), thrown along (dx, dy, dz).
    shatter(x, y, z, hx, hy, hz, color, n, dx = 0, dy = 0, dz = 0, speed = 4, size = 0.55) {
        n = Math.max(1, Math.round(n * (this.cap.chunks / 420)));
        for (let i = 0; i < n; i++) {
            const s = size * (0.45 + Math.random() * 0.9);
            this.chunk(x + (Math.random() - 0.5) * 2 * hx, y + (Math.random() - 0.5) * 2 * hy, z + (Math.random() - 0.5) * 2 * hz,
                s * (0.6 + Math.random() * 0.8), s * (0.35 + Math.random() * 0.6), s * (0.6 + Math.random() * 0.8), color,
                dx * speed * (0.4 + Math.random()) + (Math.random() - 0.5) * speed * 0.6, dy * speed + Math.random() * speed * 0.5, dz * speed * (0.4 + Math.random()) + (Math.random() - 0.5) * speed * 0.6);
        }
    }
    // Splinters of glass: small, bright, gone after a few seconds.
    glass(x, y, z, hx, hy, hz, dx, dy, dz, n = 8) {
        n = Math.max(2, Math.round(n * (this.cap.chunks / 420)));
        for (let i = 0; i < n; i++) {
            const s = 0.06 + Math.random() * 0.16;
            this.chunk(x + (Math.random() - 0.5) * 2 * hx, y + (Math.random() - 0.5) * 2 * hy, z + (Math.random() - 0.5) * 2 * hz, s, s * 1.4, 0.012, 0xcfe6f2,
                dx * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 1.5, Math.random() * 1.5 + dy, dz * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 1.5, 4 + Math.random() * 4);
        }
    }
    dust(x, y, z, r, n = 4, dark = 0) {
        for (let i = 0; i < n; i++) {
            const g = 0.62 - dark * 0.45 + Math.random() * 0.1;
            this.smoke.add(x + (Math.random() - 0.5) * r, y + Math.random() * r * 0.5, z + (Math.random() - 0.5) * r, r * (0.6 + Math.random() * 0.6), 2.2 + Math.random() * 2.5, g, g * 0.97, g * 0.92, 0.5 + dark * 0.2, r * 0.45, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2);
        }
    }
    flame(x, y, z, size = 1.2, life = 0.7) {
        this.flames.add(x, y, z, size, life, 1.0, 0.62 + Math.random() * 0.2, 0.18, 0.75, -size * 0.5, 1.6 + Math.random() * 1.2, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
    }
    fireball(x, y, z, r) {
        const n = Math.round(6 + r * 1.5);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.28, e = Math.random() * 1.2, d = Math.random() * r * 0.45;
            this.flames.add(x + Math.cos(a) * Math.cos(e) * d, y + Math.sin(e) * d, z + Math.sin(a) * Math.cos(e) * d, r * (0.5 + Math.random() * 0.5), 0.5 + Math.random() * 0.5, 1.0, 0.7, 0.25, 0.9, r * 1.2, 2.5, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
        }
        this.dust(x, y + r * 0.3, z, r * 0.9, Math.round(4 + r * 0.6), 0.8);
        // (round 20) a thick column of dark smoke that rises and spreads for several seconds after the flash (from the
        // same pool: no new draw call; the pool's size by level keeps the cost)
        const m = Math.round(3 + r * 0.7);
        for (let i = 0; i < m; i++) {
            const g = 0.1 + Math.random() * 0.07, a = Math.random() * 6.28, d = Math.random() * r * 0.35;
            this.smoke.add(x + Math.cos(a) * d, y + r * (0.4 + Math.random() * 0.6), z + Math.sin(a) * d, r * (0.8 + Math.random() * 0.6), 5 + Math.random() * 4, g * 1.1, g, g * 0.9, 0.62, r * 0.7, 1.6 + Math.random() * 2.2, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4);
        }
        this.flash = Math.max(this.flash, Math.min(1, r / 8));
        this.lightPos.set(x, y + 1.5, z);
    }

    update(dt, camPos, fireAt, lampAt) {
        // lumps in flight
        const items = this.items, world = this.world;
        let flying = 0;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (!it || it.dead) continue;
            if (it.life > 0) { it.age += dt; if (it.age > it.life) { it.dead = true; it.rest = true; this.write(i, it); continue; } }
            if (it.rest) continue;
            flying++;
            it.vy -= 14 * dt;
            it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
            it.rx += it.wx * dt; it.ry += it.wy * dt; it.rz += it.wz * dt;
            const half = Math.max(0.03, Math.min(it.sx, it.sy, it.sz) * 0.5);
            const gy = world.groundAt(it.x, it.z, it.y + 0.3) + half;
            if (it.y < gy) {
                it.y = gy;
                if (it.vy < -1.2) { it.vy *= -0.28; it.vx *= 0.6; it.vz *= 0.6; it.wx *= 0.5; it.wy *= 0.5; it.wz *= 0.5; } else {
                    it.vy = 0; it.vx *= 0.5; it.vz *= 0.5;
                    if (it.vx * it.vx + it.vz * it.vz < 0.2) { it.rest = true; it.rx = 0; it.rz = 0; }
                }
            }
            this.write(i, it);
        }
        this.flying = flying;
        this.smoke.update(dt);
        this.flames.update(dt);
        // the light: a flash that dies away, or the nearest fire flickering
        this.flash = Math.max(0, this.flash - dt * 2.2);
        let I = this.flash * 420;
        if (fireAt) {
            const f = 40 + 18 * Math.sin(performance.now() * 0.021) + 12 * Math.sin(performance.now() * 0.047);
            if (f > I) { I = f; this.lightPos.copy(fireAt); }
        }
        // (neither: the lamp of the room the player stands in, so that people and things in it are lit)
        const lamp = I <= 0 && lampAt;
        if (lamp) { I = 26; this.lightPos.copy(lampAt); }
        this.light.color = lamp ? 0xfff0d8 : 0xff8a3a;
        this.light.distance = lamp ? 16 : 60;
        this.light.intensity = I;
        void camPos;
    }

    // Light a borrowed spot light (the game's second headlight lamp, when it is idle) as
    // this light: pointing down from above the fire, the flash or the room's lamp, wide.
    // Returns false (and gives the lamp its own colour back) when there is nothing to light.
    lend(l) {
        const L = this.light;
        if (!l.userData.ownColor) l.userData.ownColor = l.color.getHex();
        if (L.intensity <= 0) { if (l.userData.lent) { l.color.setHex(l.userData.ownColor); l.userData.lent = false; } return false; }
        l.userData.lent = true;
        l.color.setHex(L.color);
        l.intensity = L.intensity;
        l.distance = L.distance + 3;
        l.angle = 1.32;
        const p = this.lightPos;
        l.position.set(p.x, p.y + 2.2, p.z);
        l.target.position.set(p.x, p.y - 3, p.z);
        l.target.updateMatrixWorld();
        return true;
    }

    clear() {
        for (let i = 0; i < this.items.length; i++) { const it = this.items[i]; if (it) { it.dead = true; it.rest = true; this.write(i, it); } }
        this.smoke.items.length = 0; this.flames.items.length = 0;
    }
}
