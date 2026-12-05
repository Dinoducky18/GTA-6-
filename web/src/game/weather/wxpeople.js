// People and the weather: some carry an umbrella and put it up when it rains, the rest
// run for it and are soon gone; in the cold they wear coats and hats; in bad weather
// fewer of them are out at all, and in deep snow they trudge.
//
// The townsfolk are simulated in ai/peds.js and drawn as figures by game/people.js. This
// file only reads them and sets what those two offer: p.umbrella (the arm comes up, see
// people.js), p.speed, peds.weatherK (how many are out), the clothes. The umbrellas are
// boxes in one instanced mesh of their own (one draw call, made at load). Coats: the
// people are skinned meshes whose clothes are chosen when the figure is made
// (game/humans.js), so in the cold a person who comes into view is given a coat's colour
// and long sleeves (p.lookExtra); with the old block figures a coat's tails are drawn too.

import * as THREE from 'three';

const UMBRELLA_COLORS = [0x15171c, 0x15171c, 0x1d2a44, 0x7a1420, 0x1e5a3a, 0xd8c23a, 0x6a2a7a, 0xc8ccd0];
const COAT_COLORS = [0x23262e, 0x3a3128, 0x2a3a52, 0x5a4a3a, 0x40222a, 0x2e4034, 0x6a6e76];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(1, 0, 0), _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _d = new THREE.Vector3(), _q3 = new THREE.Quaternion();
const _p3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color();
const hash = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };

export class WxPeople {
    constructor(game) {
        this.game = game;
        this.bad = 0;         // 0 fine .. 1 nobody would go out in this
        this.umbrellas = 0;   // how many are up (for the tests)
        this.coats = 0;
        // the umbrellas' boxes: shaft, canopy, crown (three a person), drawn after the figures
        this.cap = 3 * 64;
        this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }), this.cap);
        this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        game.scene.add(this.mesh);
        this.n = 0;
        const pool = game.people && game.people.pool;
        if (pool) {
            const end = pool.end.bind(pool);
            pool.end = () => { this.draw(pool); end(); };
        }
    }
    box(q, p, ox, oy, oz, sx, sy, sz, color) {
        if (this.n >= this.cap) return;
        _p3.set(ox, oy, oz).applyQuaternion(q).add(p);
        _m.compose(_p3, q, _s.set(sx, sy, sz));
        this.mesh.setMatrixAt(this.n, _m);
        this.mesh.setColorAt(this.n, _c.setHex(color));
        this.n++;
    }

    update(dt, game, w) {
        const peds = game.peds;
        if (!peds) return;
        const wet = Math.max(w.rain, w.snow * 0.7, w.hail);
        // how many people are out: half in steady rain, a third in a storm, hardly anyone in a hurricane
        const bad = Math.min(1, Math.max(wet * 0.75, w.hail, w.dust * 0.9, w.fog * 0.3, Math.max(0, w.windSpeed - 12) / 18, w.thunder * 0.8, w.whiteout));
        this.bad += (bad - this.bad) * Math.min(1, dt * 0.5);
        peds.weatherK = 1 - 0.78 * this.bad;
        const cold = w.temp < 9, deep = Math.min(1, Math.max(0, w.snowDepth - 6) / 25);
        const raining = wet > 0.14, pelting = w.hail > 0.25 || wet > 0.85;
        const figs = game.people ? game.people.pedFigs : null;
        const cam = game.camera.position;
        for (let i = peds.list.length - 1; i >= 0; i--) {
            const p = peds.list[i];
            let x = p.wx;
            if (!x) {
                const h = hash(p.slot * 3.7 + p.speed * 11);
                x = p.wx = { has: h < 0.42, color: UMBRELLA_COLORS[Math.floor(hash(p.slot + 0.5) * UMBRELLA_COLORS.length)], coat: COAT_COLORS[Math.floor(hash(p.slot + 1.5) * COAT_COLORS.length)], base: p.speed, up: 0, coatOn: false, hatOn: h > 0.3 && h < 0.75 };
            }
            const calm = p.mode === 'walk' || p.mode === 'idle' || p.mode === 'wait' || p.mode === 'cross';
            const wantUp = raining && x.has && calm && w.windSpeed < 17 && !pelting ? 1 : 0;
            x.up += (wantUp - x.up) * Math.min(1, dt * 3);
            p.umbrella = x.up > 0.5;
            // without one: run; with one in a gale or hail: run too
            const hurry = raining && !p.umbrella;
            p.speed = x.base * (hurry ? 2.6 : 1) * (1 - 0.5 * deep);
            if (hurry && p.mode === 'idle') p.mode = 'walk';
            // those who ran for shelter have found it once they are out of sight
            if (hurry && p.mode === 'walk') {
                x.out = (x.out || 0) + dt;
                const dx = p.x - cam.x, dz = p.z - cam.z;
                if (x.out > 6 && dx * dx + dz * dz > 55 * 55 && peds.list.length > peds.target()) { peds.remove(i); continue; }
            } else x.out = 0;
            // coats in the cold
            const e = figs ? figs.get(p) : null;
            const humans = !!(game.people && game.people.pool && game.people.pool.humans);
            if (humans) {
                // (a figure not made yet is made in a coat; one already on screen keeps what it wears)
                if (!e && cold && !p.lookExtra) { p.lookExtra = { shirt: x.coat, sleeves: 1, shorts: false }; x.coatLook = true; }
                else if (!e && !cold && x.coatLook) { p.lookExtra = null; x.coatLook = false; }
                x.coatOn = !!x.coatLook;
            } else if (e && e.fig && x.coatOn !== cold) {
                const L = e.fig.look;
                if (cold) { x.was = { shirt: L.shirt, sleeves: L.sleeves, shorts: L.shorts, hairStyle: L.hairStyle, hat: L.hat }; L.shirt = x.coat; L.sleeves = 1; L.shorts = false; if (x.hatOn && L.hairStyle < 3) { L.hairStyle = 3; L.hat = COAT_COLORS[(p.slot + 3) % COAT_COLORS.length]; } } else if (x.was) Object.assign(L, x.was);
                x.coatOn = cold;
            }
        }
    }

    // Extra blocks for the figures on screen: an umbrella over the head, the tails of a coat.
    draw(pool) {
        const game = this.game, figs = game.people.pedFigs, humans = !!pool.humans;
        let ups = 0, coats = 0;
        this.n = 0;
        // (round 23: a plain loop over the records, not for..of with [p, e]: a two-element array for every person, every frame)
        for (const e of figs.values()) {
            const fig = e.fig, x = e.ped ? e.ped.wx : null;
            if (!x || !fig.visible || !fig.f) continue;
            const h = fig.look.height;
            if (x.coatOn) coats++;
            if (x.coatOn && !humans) {
                const f = fig.f;
                pool.box(f.pelvis.q, f.pelvis.p, 0, -0.07 * h, 0, 0.36 * h * fig.look.width * fig.look.build, 0.3 * h, 0.23 * h * fig.look.build * fig.look.belly, x.coat, 0, 0);
            }
            if (x.up > 0.05) {
                ups++;
                // the canopy over the head, a little tilted into the wind; the shaft from the hand up to it
                const w = game.world.weather, tilt = Math.min(0.45, w.windSpeed * 0.03);
                _q.setFromAxisAngle(_y, fig.yaw);
                _q2.setFromAxisAngle(_x.set(w.windZ, 0, -w.windX), -tilt).multiply(_q);
                fig.handPos('R', _p);
                fig.headPos(_p2);
                _p2.y += (0.3 + 0.2 * x.up) * h; _p2.x -= w.windX * tilt * 0.25; _p2.z -= w.windZ * tilt * 0.25;
                _d.subVectors(_p2, _p);
                const len = _d.length() || 1;
                _q3.setFromUnitVectors(_y, _d.divideScalar(len));
                this.box(_q3, _p, 0, len * 0.5, 0, 0.022, len, 0.022, 0x30323a);
                const s = (0.25 + 0.75 * x.up) * 1.05;
                this.box(_q2, _p2, 0, 0, 0, s, 0.05, s, x.color);
                this.box(_q2, _p2, 0, 0.06, 0, s * 0.62, 0.07, s * 0.62, x.color);
            }
        }
        this.umbrellas = ups; this.coats = coats;
        const m = this.mesh;
        m.count = this.n; m.visible = this.n > 0;
        if (this.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
}
