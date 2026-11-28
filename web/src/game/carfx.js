// What a crash throws about: bumpers and mirrors that come off tumble away and lie in
// the road for a while; a badly damaged engine smokes (grey, then black); broken glass
// and a burst tyre make their noise through the game's sound if it has one.

import * as THREE from 'three';
import { applySoftState } from '../vehicles/cage.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _size = new THREE.Vector2();

export class CarFx {
    constructor(game) {
        this.game = game;
        this.loose = [];
        // smoke: soft round puffs that rise, swell and fade
        const N = 240;
        this.N = N;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        g.setAttribute('aPuff', new THREE.BufferAttribute(new Float32Array(N * 3), 3));      // size, opacity, darkness
        // (a puff's size is in metres: on screen it follows the field of view and the height
        // of the drawing buffer, uScale is half that height; 252 is the 505 px it was tuned at)
        this.mat = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false,
            uniforms: { uScale: { value: 252 } },
            vertexShader: `attribute vec3 aPuff; uniform float uScale; varying vec3 vPuff;
                void main() { vPuff = aPuff; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aPuff.x * uScale * projectionMatrix[1][1] / max(0.5, -mv.z); }`,
            fragmentShader: `varying vec3 vPuff;
                void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, d) * vPuff.y; if (a < 0.01) discard; gl_FragColor = vec4(vec3(mix(0.62, 0.06, vPuff.z)), a); }`,
        });
        this.points = new THREE.Points(g, this.mat);
        this.points.frustumCulled = false; this.points.renderOrder = 5;
        game.scene.add(this.points);
        this.puffs = [];
        for (let i = 0; i < N; i++) this.puffs.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dark: 0 });
        this.next = 0; this.emit = 0;
        // broken glass: small triangles that fall, bounce once and lie for a moment (one instanced mesh)
        const SN = 220;
        this.SN = SN;
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.03, -0.02, 0, 0.035, -0.012, 0, 0.004, 0.034, 0]), 3));
        sg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
        this.shards = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: 0xbfd6dc, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.75, side: THREE.DoubleSide }), SN);
        this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.shards.frustumCulled = false; this.shards.count = 0;
        game.scene.add(this.shards);
        this.shard = [];
        for (let i = 0; i < SN; i++) this.shard.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 1, lain: false });
        this.shardNext = 0; this.shardLive = 0;
    }

    // a pane has broken out: its pieces fall from where it was
    shatter(car, pane) {
        const size = pane.size || [0.5, 0.4, 0.5], n = Math.min(36, 10 + Math.round((size[0] + size[2]) * size[1] * 60));
        for (let i = 0; i < n; i++) {
            const s = this.shard[this.shardNext]; this.shardNext = (this.shardNext + 1) % this.SN;
            _v.set(pane.c[0] + (Math.random() - 0.5) * size[0], pane.c[1] + (Math.random() - 0.5) * size[1] - car.cg, pane.c[2] + (Math.random() - 0.5) * size[2]).applyQuaternion(car.group.quaternion).add(car.group.position);
            s.p.copy(_v);
            s.v.set(car.vel.x * 0.6 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.6, car.vel.z * 0.6 + (Math.random() - 0.5) * 2.4);
            s.w.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
            s.q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
            s.s = 0.6 + Math.random() * 1.3; s.life = 5 + Math.random() * 3; s.lain = false;
        }
        this.shardLive = this.SN;
    }

    updateShards(dt) {
        if (!this.shardLive) return;
        let live = 0;
        const world = this.game.world, arr = this.shards;
        for (let i = 0; i < this.SN; i++) {
            const s = this.shard[i];
            if (s.life <= 0) { _m.makeScale(0, 0, 0); arr.setMatrixAt(i, _m); continue; }
            s.life -= dt; live++;
            if (!s.lain) {
                s.v.y -= 9.81 * dt;
                s.p.addScaledVector(s.v, dt);
                const w = s.w.length();
                if (w > 1e-4) { _q.setFromAxisAngle(_s.copy(s.w).divideScalar(w), w * dt); s.q.premultiply(_q); }
                const gy = world.groundAt(s.p.x, s.p.z, s.p.y + 0.5) + 0.01;
                if (s.p.y < gy) {
                    s.p.y = gy;
                    if (Math.abs(s.v.y) > 1.2) { s.v.y = -s.v.y * 0.25; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.4); }
                    else { s.lain = true; s.q.setFromAxisAngle(_s.set(1, 0, 0), -Math.PI / 2).multiply(_q.setFromAxisAngle(_s.set(0, 0, 1), Math.random() * 6.28)); }
                }
            }
            const k = s.s * Math.min(1, s.life * 2);
            _m.compose(s.p, s.q, _s.set(k, k, k));
            arr.setMatrixAt(i, _m);
        }
        arr.count = this.SN; arr.instanceMatrix.needsUpdate = true; arr.visible = live > 0;
        this.shardLive = live;
    }

    // a part has been knocked off: let it fly
    onPartLoose(car, p, ld) {
        if (!p.mesh.geometry.boundingBox) p.mesh.geometry.computeBoundingBox();
        const piv = p.pivot, scene = this.game.scene;
        piv.updateWorldMatrix(true, false);
        piv.matrixWorld.decompose(_v, _q, _s);
        const o = new THREE.Group();
        o.position.copy(_v); o.quaternion.copy(_q);
        const mesh = p.mesh.clone();
        mesh.geometry = p.mesh.geometry;
        o.add(mesh);
        scene.add(o);
        const v = car.vel;
        // (a panel the soft-body solver had already torn off and laid in the road stays where it lies)
        if ((p.softState || 0) >= 1.5 && !ld) { this.loose.push({ o, vel: new THREE.Vector3(), ang: new THREE.Vector3(), age: 0, low: 0.02, rest: true }); if (this.loose.length > 14) scene.remove(this.loose.shift().o); return; }
        this.loose.push({ o, vel: new THREE.Vector3(v.x * 0.7 + (ld ? -ld.x : 0) * 2 + (Math.random() - 0.5) * 2, 2 + Math.random() * 2, v.z * 0.7 + (ld ? -ld.z : 0) * 2 + (Math.random() - 0.5) * 2), ang: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9), age: 0, low: p.name.startsWith('mirror') ? 0.08 : 0.16 });
        if (this.loose.length > 14) scene.remove(this.loose.shift().o);
        const a = this.game.audio;
        if (a && a.knock) a.knock(20);
    }
    onGlass(car, c, pane) {
        const a = this.game.audio, near = car.group.position.distanceTo(this.game.camera.position) < 40;
        if (a && a.knock && near) a.knock(5);
        if (pane && near) this.shatter(car, pane);
    }
    onBurst(car) { const a = this.game.audio; if (a && a.impact && car === this.game.vehicle) a.impact(9, true); }

    puff(x, y, z, vx, vy, vz, dark, size) {
        const p = this.puffs[this.next]; this.next = (this.next + 1) % this.N;
        p.life = p.max = 1.6 + Math.random() * 1.2; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.dark = dark; p.size = size;
    }

    update(dt, game) {
        this.updateShards(dt);
        // cars that are soft bodies just now: panels and wheels from the solver's state
        for (const c of game.vehicles) if (c.softHandle) applySoftState(c, dt);
        // parts in flight
        const world = game.world;
        for (let i = this.loose.length - 1; i >= 0; i--) {
            const l = this.loose[i], o = l.o;
            l.age += dt;
            if (l.age > 25) { game.scene.remove(o); this.loose.splice(i, 1); continue; }
            if (l.rest) continue;
            l.vel.y -= 9.8 * dt;
            o.position.addScaledVector(l.vel, dt);
            const w = l.ang.length();
            if (w > 1e-3) o.quaternion.premultiply(_q.setFromAxisAngle(_v.copy(l.ang).divideScalar(w), w * dt));
            // (the ground is met by the part's lowest corner, not by its hinge: a door or a bonnet hangs a metre from
            // its hinge, and it came to rest standing in the air or half in the road: test/floating.mjs --after)
            const lift = partLift(l, world);
            if (lift > 0) {
                o.position.y += lift;
                if (l.vel.y < -1.2) { l.vel.y *= -0.3; l.vel.x *= 0.6; l.vel.z *= 0.6; l.ang.multiplyScalar(0.5); }
                else {
                    l.vel.y = 0; l.vel.x *= 1 - Math.min(1, dt * 5); l.vel.z *= 1 - Math.min(1, dt * 5); l.ang.multiplyScalar(1 - Math.min(1, dt * 6));
                    if (l.vel.lengthSq() < 0.05) { l.rest = true; layFlat(l, world); }
                }
            }
        }
        // smoke from engines that have had enough
        this.emit += dt;
        if (this.emit > 0.07) {
            this.emit = 0;
            for (const c of game.vehicles) {
                if (c.type !== 'car' || !(c.damage > 0.85) || !c.model.engineAt) continue;
                if (c.group.position.distanceToSquared(game.camera.position) > 120 * 120) continue;
                const e = c.model.engineAt;
                _v.set(e[0] + (Math.random() - 0.5) * 0.5, e[1] - c.cg + 0.05, e[2] + (Math.random() - 0.5) * 0.3).applyQuaternion(c.group.quaternion).add(c.group.position);
                const k = Math.min(1, (c.damage - 0.85) / 0.6);
                this.puff(_v.x, _v.y, _v.z, c.vel.x * 0.3 + (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.8, c.vel.z * 0.3 + (Math.random() - 0.5) * 0.4, k, 0.5 + k * 0.5);
            }
        }
        const pos = this.points.geometry.attributes.position.array, pf = this.points.geometry.attributes.aPuff.array;
        let live = 0;
        for (let i = 0; i < this.N; i++) {
            const p = this.puffs[i];
            if (p.life <= 0) { pf[i * 3 + 1] = 0; continue; }
            p.life -= dt; live++;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - dt * 0.8; p.vz *= 1 - dt * 0.8;
            const u = 1 - p.life / p.max;
            pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
            pf[i * 3] = p.size * (0.5 + u * 2.2); pf[i * 3 + 1] = Math.min(1, u * 6) * (1 - u) * 0.75; pf[i * 3 + 2] = p.dark;
        }
        this.points.visible = live > 0;
        if (live > 0) this.mat.uniforms.uScale.value = game.renderer.getDrawingBufferSize(_size).y * 0.5;
        this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.aPuff.needsUpdate = true;
    }
}

// Give every car the game makes its effects.
export function installCarFx(game) {
    const fx = new CarFx(game);
    game.carFx = fx;
    game.systems.push(fx);
    const spawn = game.spawnCar.bind(game);
    game.spawnCar = (...a) => { const car = spawn(...a); car.fx = fx; return car; };
    return fx;
}

// A loose part's lowest corners against the ground under each: how far it has to rise to rest on the ground (negative:
// how far it is above it). The corners of its mesh's box, through the mesh's place in the part and the part's turn.
const _pc = new THREE.Vector3(), _pq = new THREE.Quaternion(), _py = new THREE.Vector3(0, 1, 0), _pa = new THREE.Vector3();
function partLift(l, world) {
    const o = l.o, mesh = o.children[0], bb = mesh && mesh.geometry.boundingBox;
    if (!bb) { const gy = world.groundAt(o.position.x, o.position.z, o.position.y + 1) + l.low; return gy - o.position.y; }
    let lift = -1e9;
    for (let k = 0; k < 8; k++) {
        _pc.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z);
        _pc.applyQuaternion(mesh.quaternion).add(mesh.position).applyQuaternion(o.quaternion).add(o.position);
        const d = world.groundAt(_pc.x, _pc.z, _pc.y + 1) + 0.01 - _pc.y;
        if (d > lift) lift = d;
    }
    return lift;
}
// A part that has stopped lies flat on its broad side (its thinnest axis upright), on the ground.
function layFlat(l, world) {
    const o = l.o, mesh = o.children[0], bb = mesh && mesh.geometry.boundingBox;
    if (!bb) return;
    const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
    _pa.set(sx <= sy && sx <= sz ? 1 : 0, sy < sx && sy <= sz ? 1 : 0, sz < sx && sz < sy ? 1 : 0).applyQuaternion(mesh.quaternion).applyQuaternion(o.quaternion);
    if (_pa.y < 0) _pa.negate();
    o.quaternion.premultiply(_pq.setFromUnitVectors(_pa, _py));
    o.position.y += partLift(l, world);
}
