// What a crash shows and how it feels, for every car and both physics models (the soft-body solver and the
// game's cheap model). The bending of the body itself is done elsewhere: physics/softbody_game.js and
// vehicles/cage.js for a soft body, vehicles/crumple.js for the cheap model. This file adds what follows from it:
//
//   - pieces fly from where the cars met (one pooled instanced mesh, 96 pieces, drawn only while some are in
//     the air or on the road) and a puff of dust rises (the smoke points of carfx.js);
//   - on a soft body the glass cracks and breaks where the body has bent round it, the lamps there go out and
//     the mirrors come off (the cheap model does the same in carparts.dentParts and crumple.js);
//   - the engine: steam from a body that is half wrecked, grey and black smoke after that (carfx.js), it cuts
//     out for a moment after a very hard stop, keeps cutting out once the car is badly damaged, and in the end
//     catches fire (the crime system's car fire, crime/fire.js: it burns, then goes up);
//   - the feel, for the car the player drives: the crunch goes on for as long as the car is losing speed and
//     is as loud as the energy it has lost, the camera shakes with it, and the driver is hurt by a stop from
//     speed (nothing below 35 km/h, most of the health at 100);
//   - the second line of the frame counter: "body: 180 nodes, 1,260 beams, 14 bent, 3 broken".
//
// Hooks: game.onCrash() calls onCrash(); the soft-body hook calls onShape() when a body's mesh has followed its
// cage; game.updatePlay() calls controls() after the player's controls are set; the game's systems call update().
// Nothing here runs for a car that has not crashed: the cars with something to show are kept in a list.

import * as THREE from 'three';
import { crackPane, breakLamp, detachPart, smoothSkin } from '../vehicles/carparts.js';
import { bindLattice } from '../vehicles/cage.js';
import { crashDetailOf } from '../core/settings.js';
import { warmCrumple, CRUMPLE_STATS } from '../vehicles/crumple.js';

const PIECES = 96, STRIDE = 14;        // x y z  vx vy vz  qx qy qz qw  spin  life  size  lain
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const _axis = new THREE.Vector3(), _d = [0, 0, 0], _dc = [0, 0, 0];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const rnd = Math.random;

export class CrashFx {
    constructor(game) {
        this.game = game;
        this.perfName = 'crash';
        this.cars = [];              // cars that have crashed and have something to show: steam, a failing engine
        // the pieces: bits of plastic and metal, one mesh
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.06, 0, -0.04, 0.07, 0, -0.03, 0.05, 0.012, 0.05, -0.06, 0, -0.04, 0.05, 0.012, 0.05, -0.05, 0, 0.045]), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
        this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }), PIECES);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false; this.mesh.count = PIECES; this.mesh.visible = false;
        for (let i = 0; i < PIECES; i++) this.mesh.setMatrixAt(i, ZERO);
        game.scene.add(this.mesh);
        this.p = new Float32Array(PIECES * STRIDE);
        this.next = 0; this.live = 0;
        // the player's own crash as it happens (one at a time)
        this.win = { on: false, car: null, until: 0, t0: 0, v0: 0, vmin: 0, acc: 0, soundAt: 0, last: 0 };
        this.ring = new Float32Array(8); this.ri = 0;
        this.counts = { crashes: 0, pieces: 0, crunches: 0, hurt: 0, stalls: 0, fires: 0, panes: 0, lamps: 0 };
        this.foldStats = CRUMPLE_STATS;      // what the cheap model's last fold cost (the crash test reads it)
    }

    simple() { return crashDetailOf(this.game.settings) === 'simple'; }

    // what this file keeps for a car that has crashed
    stateOf(car) {
        let st = car.crashFx;
        if (!st) {
            st = car.crashFx = { stall: 0, cough: 3, steam: 0, fuse: 0, lit: false, told: false, smoke: 0, stalled: false, burning: false, pts: null, bind: null, bindFor: null, n: 0 };
            this.cars.push(car);
        } else if (this.cars.indexOf(car) < 0) this.cars.push(car);
        return st;
    }

    // ------------------------------------------------------------------ a crash (any vehicle; from game.onCrash)
    onCrash(car, impact, px, py, pz) {
        const g = this.game;
        car.hitAt = g.realTime;                 // (the soft-body hook promotes a car that has just been hit)
        if (car.type !== 'car' || !(impact > 0)) return;
        this.counts.crashes++;
        const st = this.stateOf(car);
        const near = g.camera.position.distanceToSquared(car.group.position) < 70 * 70;
        if (near && impact > 3) {
            const n = Math.min(22, Math.round(2 + impact * 1.1)) >> (this.simple() ? 1 : 0);
            this.burst(px, py, pz, car.vel, impact, n);
            const fx = g.carFx;
            if (fx && fx.puff) for (let i = 0; i < (impact > 9 ? 4 : 2); i++) fx.puff(px + (rnd() - 0.5) * 0.6, py + rnd() * 0.3, pz + (rnd() - 0.5) * 0.6, car.vel.x * 0.2 + (rnd() - 0.5) * 1.5, 0.5 + rnd() * 0.8, car.vel.z * 0.2 + (rnd() - 0.5) * 1.5, 0.12, 0.45 + Math.min(0.5, impact * 0.03));
        }
        // a soft body's glass where the blow fell (where the body bends round a pane, onShape breaks it)
        if (car._soft && impact > 6 && car.model.panes && car.paneState) {
            const lp = _v.set(px, py, pz).sub(car.group.position).applyQuaternion(_q.copy(car.group.quaternion).invert());
            lp.y += car.cg;
            for (const name in car.model.panes) {
                const c = car.model.panes[name].c, dist = Math.hypot(c[0] - lp.x, c[1] - lp.y, c[2] - lp.z), was = car.paneState[name] || 0;
                if (dist > (impact > 9 ? 0.9 : 0.6) || was >= 2) continue;
                if (name === 'ws') { if (was < 1) this.pane(car, name, 1); } else this.pane(car, name, impact > 15 && dist < 0.6 ? 2 : 1);
            }
            // the shock of a hard stop cracks the screen at the end that hit, also where the body has not bent round it
            if (impact > 11 && Math.abs(lp.z) > car.hl * 0.6 && Math.abs(lp.z) > Math.abs(lp.x) * 1.5) {
                const name = lp.z > 0 ? 'ws' : 'rw';
                if (car.model.panes[name]) this.pane(car, name, impact > 21 ? 2 : 1);
            }
        }
        if (car !== g.vehicle) return;
        // the player's own crash: watched from here until the car has stopped losing speed
        const W = this.win;
        if (!W.on || W.car !== car) {
            W.on = true; W.car = car; W.acc = 0; W.soundAt = g.realTime; W.t0 = g.realTime;
            let v0 = car.speed;
            for (let i = 0; i < 8; i++) if (this.ring[i] > v0) v0 = this.ring[i];
            W.v0 = v0; W.vmin = car.speed; W.last = car.speed;
        }
        W.until = g.realTime + 0.35;
        void st;
    }

    pane(car, name, level) {
        if ((car.paneState[name] || 0) >= level) return;
        crackPane(car, name, level);
        this.counts.panes++;
    }

    // n pieces from a point, thrown with the car and outwards
    burst(x, y, z, vel, impact, n) {
        const p = this.p, k = Math.min(1, impact / 18);
        for (let i = 0; i < n; i++) {
            const o = this.next * STRIDE;
            this.next = (this.next + 1) % PIECES;
            const a = rnd() * Math.PI * 2, sp = (1 + rnd() * 5) * (0.4 + k);
            p[o] = x + (rnd() - 0.5) * 0.5; p[o + 1] = y + (rnd() - 0.3) * 0.5; p[o + 2] = z + (rnd() - 0.5) * 0.5;
            p[o + 3] = vel.x * 0.45 + Math.cos(a) * sp; p[o + 4] = 1.2 + rnd() * 3.5 * (0.4 + k); p[o + 5] = vel.z * 0.45 + Math.sin(a) * sp;
            _q.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
            p[o + 6] = _q.x; p[o + 7] = _q.y; p[o + 8] = _q.z; p[o + 9] = _q.w;
            p[o + 10] = (rnd() - 0.5) * 24; p[o + 11] = 6 + rnd() * 6; p[o + 12] = 0.5 + rnd() * 1.3; p[o + 13] = 0;
        }
        this.counts.pieces += n;
        this.live = PIECES;
    }

    pieces(dt) {
        if (!this.live) return;
        const p = this.p, world = this.game.world, mesh = this.mesh;
        let live = 0, wrote = false;
        for (let i = 0; i < PIECES; i++) {
            const o = i * STRIDE;
            if (p[o + 11] <= 0) continue;
            p[o + 11] -= dt;
            if (p[o + 11] <= 0) { mesh.setMatrixAt(i, ZERO); wrote = true; continue; }
            live++;
            if (!p[o + 13]) {
                p[o + 4] -= 9.81 * dt;
                p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
                _q.set(p[o + 6], p[o + 7], p[o + 8], p[o + 9]);
                _q.premultiply(_q2.setFromAxisAngle(_axis.set(0.6, 0.3, 0.74), p[o + 10] * dt));
                p[o + 6] = _q.x; p[o + 7] = _q.y; p[o + 8] = _q.z; p[o + 9] = _q.w;
                const gy = world.groundAt(p[o], p[o + 2], p[o + 1] + 0.5) + 0.015;
                if (p[o + 1] < gy) {
                    p[o + 1] = gy;
                    if (p[o + 4] < -1.5) { p[o + 4] *= -0.3; p[o + 3] *= 0.55; p[o + 5] *= 0.55; p[o + 10] *= 0.5; }
                    else { p[o + 13] = 1; p[o + 6] = 0; p[o + 8] = 0; p[o + 7] = Math.sin(i); p[o + 9] = Math.cos(i); }       // it lies flat
                }
            } else if (p[o + 11] > 1) continue;         // lying: nothing to write until it fades
            const k = p[o + 12] * Math.min(1, p[o + 11]);
            _m.compose(_v.set(p[o], p[o + 1], p[o + 2]), _q.set(p[o + 6], p[o + 7], p[o + 8], p[o + 9]), _s.set(k, k, k));
            mesh.setMatrixAt(i, _m);
            wrote = true;
        }
        if (wrote) mesh.instanceMatrix.needsUpdate = true;      // (pieces that lie still are not sent again)
        mesh.visible = live > 0;
        this.live = live;
    }

    // ------------------------------------------------------------------ a soft body's mesh has followed its cage
    // Glass, lamps and mirrors go by how far the body has bent where they are: the cage's movement at a few
    // points of each (bound to the lattice once per soft body; this runs only when the shape changes).
    onShape(car, h) {
        if (!car.model || !car.model.panes || !car.paneState || !h.cage || !h.cageRest) return;
        const st = this.stateOf(car);
        const panes = car.model.panes, lamps = car.model.lamps || [];
        if (st.bindFor !== h) {
            const names = Object.keys(panes), pts = [];
            for (const name of names) {
                const c = panes[name].c, s = panes[name].size || [0.5, 0.4, 0.5];
                // the middle and four points towards the frame, along the pane's two longest sides
                const a = s[0] >= s[1] || s[0] >= s[2] ? 0 : 1, b = a === 0 ? (s[1] >= s[2] ? 1 : 2) : 2;
                pts.push(c[0], c[1], c[2]);
                for (const [ax, sg] of [[a, 1], [a, -1], [b, 1], [b, -1]]) { const q = [c[0], c[1], c[2]]; q[ax] += sg * s[ax] * 0.45; pts.push(q[0], q[1], q[2]); }
            }
            st.nPane = names.length; st.names = names;
            for (const l of lamps) pts.push(l.pos[0], l.pos[1], l.pos[2]);
            st.mirrors = ['mirrorL', 'mirrorR'].filter((n) => car.parts[n]);
            for (const n of st.mirrors) { const c = car.parts[n].def.centre; pts.push(c[0], c[1], c[2]); }
            st.bind = bindLattice(h.dims, h.cageRest, Float32Array.from(pts));
            st.bindFor = h;
        }
        const B = st.bind, cage = h.cage, rest = h.cageRest;
        const at = (k, out) => {
            let x = 0, y = 0, z = 0;
            for (let c = 0; c < 8; c++) { const w = B.w[k * 8 + c]; if (w === 0) continue; const o = B.idx[k * 8 + c] * 3; x += (cage[o] - rest[o]) * w; y += (cage[o + 1] - rest[o + 1]) * w; z += (cage[o + 2] - rest[o + 2]) * w; }
            out[0] = x; out[1] = y; out[2] = z;
            return Math.hypot(x, y, z);
        };
        for (let i = 0; i < st.nPane; i++) {
            const name = st.names[i], was = car.paneState[name] || 0;
            if (was >= (name === 'ws' ? 3 : 2)) continue;
            const moved = at(i * 5, _dc);
            let strain = 0;
            for (let k = 1; k < 5; k++) { at(i * 5 + k, _d); const e = Math.hypot(_d[0] - _dc[0], _d[1] - _dc[1], _d[2] - _dc[2]); if (e > strain) strain = e; }
            if (name === 'ws') { const lv = strain > 0.3 ? 3 : strain > 0.07 ? 2 : strain > 0.025 || moved > 0.12 ? 1 : 0; if (lv > was) this.pane(car, name, lv); }
            else { const lv = strain > 0.05 || moved > 0.25 ? 2 : strain > 0.02 || moved > 0.1 ? 1 : 0; if (lv > was) this.pane(car, name, lv); }
        }
        let k = st.nPane * 5;
        for (let i = 0; i < lamps.length; i++, k++) if (!car.lampOut.has(i) && at(k, _d) > 0.12) { breakLamp(car, i); this.counts.lamps++; }
        for (const n of st.mirrors) { if (!car.parts[n].gone && at(k, _d) > 0.12) detachPart(car, n, _v2.set(_d[0], 0, _d[2]).normalize()); k++; }
    }

    // ------------------------------------------------------------------ the controls (after the player's own are set)
    controls(v) {
        const st = v.crashFx;
        if (!st || !(st.stall > 0)) return;
        // the engine has cut out: no drive (in reverse the brake pedal is the throttle)
        if (v.gear < 0) v.controls.brake = 0; else v.controls.throttle = 0;
    }

    // The car the player drives is made ready for its first crash a piece a frame, from the moment they get in:
    // which vertices of the shell and of each panel are one point (for the normals of bent metal), the copies
    // of the glass as built, and one cold run of the fold. Left to the crash itself all of that was in the
    // frame of the impact, the longest frame of the crash.
    warm(v) {
        const w = v.crashWarm || (v.crashWarm = { i: -1, k: 0, names: v.parts ? Object.keys(v.parts) : [] });
        if (w.i < 0) { if (v.smoothNormals && v.model && v.model.bodyVerts && !v.weld) v.smoothNormals(); w.i = 0; return; }
        if (w.i < w.names.length) {
            const p = v.parts[w.names[w.i++]];
            if (p && !p.gone && p.mesh.geometry.userData.skinVerts && !p.mesh.geometry.userData.weld) smoothSkin(p.mesh.geometry, p.base);
            return;
        }
        // ... and the fold of the cheap model (a soft body takes it too when it hits a car that is not one)
        if (!warmCrumple(v, w.k++)) w.done = true;
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        this.pieces(dt);
        const v = game.vehicle && game.vehicle.type === 'car' ? game.vehicle : null;
        if (v && !(v.crashWarm && v.crashWarm.done)) this.warm(v);
        const W = this.win;
        if (v) {
            const sp = v.speed;
            this.ring[this.ri] = sp; this.ri = (this.ri + 1) & 7;
            if (W.on && W.car === v) {
                // the energy the car has lost since the last frame, into the crunch
                if (sp < W.last) W.acc += 0.5 * v.mass * (W.last * W.last - sp * sp);
                W.last = sp;
                if (sp < W.vmin) W.vmin = sp;
                const now = game.realTime;
                if (now - W.soundAt > 0.09 && W.acc > 0) {
                    const s = Math.sqrt(2 * W.acc / v.mass);          // the speed that much energy is, for this car
                    if (s > 2.5) {
                        if (game.audio) game.audio.impact(s, true);
                        game.rig.addShake(Math.min(0.5, s / 30));
                        this.counts.crunches++;
                        W.acc = 0; W.soundAt = now;
                    }
                }
                // (0.8 s at the longest: a car that rubs along a wall while braking is not one long crash)
                if (now > W.until || now - W.t0 > 0.8) this.endCrash(v);
            } else if (W.on) W.on = false;
        } else if (W.on) W.on = false;
        // cars that have crashed: steam, the engine
        for (let i = this.cars.length - 1; i >= 0; i--) {
            const c = this.cars[i], st = c.crashFx;
            if (!c.group.parent || c.wreck) { this.cars.splice(i, 1); continue; }
            const dmg = c.damage || 0;
            if (dmg < 0.02 && !(st.stall > 0)) { st.lit = false; st.fuse = 0; st.told = false; st.smoke = 0; st.stalled = false; this.cars.splice(i, 1); continue; }
            st.smoke = dmg > 1.15 ? 3 : dmg > 0.85 ? 2 : dmg > 0.25 ? 1 : 0;
            st.burning = !!c.fire;
            if (st.stall > 0) { st.stall -= dt; st.stalled = st.stall > 0; }
            // steam from a body that is half wrecked (grey and black smoke later: carfx.js)
            if (st.smoke === 1 && c.model.engineAt && (st.steam -= dt) <= 0) {
                st.steam = 0.22;
                if (c.group.position.distanceToSquared(game.camera.position) < 90 * 90 && game.carFx) {
                    const e = c.model.engineAt;
                    _v.set(e[0] + (rnd() - 0.5) * 0.5, e[1] - c.cg + 0.05, e[2] + (rnd() - 0.5) * 0.3).applyQuaternion(c.group.quaternion).add(c.group.position);
                    game.carFx.puff(_v.x, _v.y, _v.z, c.vel.x * 0.3 + (rnd() - 0.5) * 0.3, 0.8 + rnd() * 0.6, c.vel.z * 0.3 + (rnd() - 0.5) * 0.3, 0.05, 0.3 + (dmg - 0.25) * 0.5);
                }
            }
            // a badly damaged engine keeps cutting out (the car the player drives)
            if (st.smoke === 3 && c === v && !c.fire) {
                if (!st.told) { st.told = true; game.ui.message('The engine is failing', 2.5); }
                if (!(st.stall > 0) && (st.cough -= dt) <= 0) { st.stall = 0.5 + rnd() * 0.9; st.cough = Math.max(1.2, 5 - (dmg - 1.15) * 9) + rnd() * 2; this.counts.stalls++; }
            }
            // ... and in the end burns (crime/fire.js: flames, then it goes up)
            if (dmg >= 1.42 && !c.fire && !st.lit) {
                st.fuse += dt;
                const fire = game.crimes && game.crimes.fire;
                if (st.fuse > 1.5 && fire && fire.igniteCar) { st.lit = true; if (fire.igniteCar(c, 'crash')) this.counts.fires++; }
            }
        }
    }

    // the player's car has stopped losing speed: what the stop did to the engine and to the driver
    endCrash(v) {
        const g = this.game, W = this.win;
        W.on = false;
        const dv = (W.v0 - W.vmin) * 3.6;           // km/h lost in the crash
        if (!(dv > 0)) return;
        const st = this.stateOf(v);
        if (dv > 45 && !(st.stall > 0)) { st.stall = 1 + Math.min(1.5, (dv - 45) * 0.03); this.counts.stalls++; g.ui.message('The engine has stalled', 1.8); }
        if (dv > 35 && g.weapons && g.weapons.damagePlayer && g.driverHurt !== false) {
            const n = Math.min(75, (dv - 35) * 0.75) / (v.armour || 1);
            this.counts.hurt += n;
            g.weapons.damagePlayer(n, undefined, undefined, 'crash');
        }
    }

    // ------------------------------------------------------------------ the frame counter's second line
    meterLine() {
        const g = this.game, v = g.vehicle;
        if (!v || v.type !== 'car' || g.mode !== 'drive') return '';
        const h = v._soft ? v._soft.handle : null;
        if (h && h.ready && h.nodes) return `<br><i>body: ${h.nodes} nodes, ${h.beams.toLocaleString('en-US')} beams, ${Math.round(h.bent || 0)} bent, ${Math.round(h.broken || 0)} broken</i>`;
        const hits = v.crushLog ? v.crushLog.length : 0;
        return `<br><i>body: simple model${g.settings.softBody ? '' : ' (soft bodies off)'}, ${hits} ${hits === 1 ? 'fold' : 'folds'}, ${Math.round(Math.min(1, (v.damage || 0) / 1.5) * 100)} % damaged</i>`;
    }
}

export function installCrashFx(game) {
    const fx = new CrashFx(game);
    game.crashFx = fx;
    game.systems.push(fx);
    return fx;
}
