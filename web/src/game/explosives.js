// Things that go off: hand grenades (bought at Harbor Arms, thrown with N), fuel pumps
// (at petrol stations and beside the tuning garages) and, through destruction.js, gas
// bottles in workshops and the storage tanks of the tank farms. A blast is
// game.destruction.blast(): it breaks what is near, throws people and cars, and can
// start a fire.

import * as THREE from 'three';
import { PROPS } from '../world/interiors/props.js';
import { styleName } from '../world/interiors/layout.js';
import { box, merge } from '../core/geom.js';
import { hintedMaterial } from '../core/geom.js';
import { makeInstanced } from '../world/nearfield.js';

const FUSE = 2.4, PUMP_ENERGY = 1500, PUMP_RADIUS = 11, GRENADE_ENERGY = 520, GRENADE_RADIUS = 7.5;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _f = new THREE.Vector3();
const hit = { col: null, nx: 0, ny: 0, nz: 0 };

export class Explosives {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        // grenades in flight: a few small dark eggs
        const geo = new THREE.SphereGeometry(0.06, 8, 6); geo.scale(1, 1.3, 1);
        const mat = new THREE.MeshStandardMaterial({ color: 0x2f3a24, roughness: 0.6, metalness: 0.3 });
        this.pool = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(geo, mat); m.visible = false; game.scene.add(m); return { mesh: m, live: false, vel: new THREE.Vector3(), t: 0 }; });
        this.cool = 0;
        // fuel pumps
        this.pumps = [];
        this.wait = [];           // petrol stations that have appeared and still want their pumps
        this.placed = false;
        this.hookPumps();
        const P = [];
        for (const b of PROPS.pump.parts) { const [w, h, d, x, y, z, col, hint] = b; P.push(box(w, h, d, hint === 'p' ? 0xd8dade : col, x, y + h / 2, z, hint === 'e' ? [0, 0.4, 0, 0.6] : [0, 0.6, 0.2, 0])); }
        this.pumpMesh = makeInstanced(merge(P), hintedMaterial({}), 256);
        this.pumpMesh.frustumCulled = false;
        this.pumpMesh.castShadow = true;
        this.pumpMesh.name = 'explosives:pumps';
        game.scene.add(this.pumpMesh);
        this.fillPumps();
        this.timer = 0;
    }

    // Two pumps beside every tuning garage, and a row in front of every petrol station.
    hookPumps() {
        const g = this.game, C = this.world.content, plan = this.world.plan, cols = this.world.colliders, reg = g.interiors.reg;
        const clear = (x, z) => {
            if (plan.heightAt(x, z) < 0.5 || reg.at(x, z, 1.2) >= 0) return false;
            const nr = plan.nearestRoad(x, z, 30);
            if (nr && nr.dist < 6.2) return false;       // not on the carriageway
            for (const c of cols.query(x, z, 3)) if (c.alive && Math.hypot(c.x - x, c.z - z) < 1.6 + Math.min(c.r, 2)) return false;
            return true;
        };
        const add = (x, z, rot) => {
            if (!clear(x, z)) return false;
            const y = this.world.groundAt(x, z);
            const col = cols.addBox(x, z, 0.5, 0.5, y, y + 2.1, { explosive: PUMP_ENERGY, blastR: PUMP_RADIUS, pump: true, breakable: true, phys: { mass: 300, breakSpeed: 6 } });
            const p = { x, y, z, rot, col, gone: 0 };
            col.onExplode = () => { p.gone = 180; this.fillPumps(); };
            this.pumps.push(p);
            return true;
        };
        // petrol stations: by the name of the building's style, as they come into the map
        reg.onAdd.push((e) => {
            if (!/PETROL|GAS_STATION|FUEL/.test(styleName(e.b.style))) return;
            this.wait.push(e.id);
        });
        this.addPump = add;
    }

    // Beside the tuning garages, once the buildings round them are known.
    placeGarages() {
        const C = this.world.content, add = this.addPump;
        for (const s of (C.spots && C.spots.garages) || []) {
            // on the pavement beside the garage's kerb spot, either side of it
            const ax = Math.sin(s.yaw), az = Math.cos(s.yaw), ox = -Math.cos(s.yaw), oz = Math.sin(s.yaw);
            for (const side of [1, -1]) {
                let n = 0;
                for (const along of [9, -9, 13, -13, 17, -17]) {
                    if (n >= 2) break;
                    if (add(s.x + ax * along + ox * side * 4.6, s.z + az * along + oz * side * 4.6, s.yaw)) n++;
                }
                if (n) break;
            }
        }
        this.fillPumps();
    }

    fillPumps() {
        let n = 0;
        for (const p of this.pumps) {
            if (p.gone > 0 || n >= 256) continue;
            _q.setFromAxisAngle(_up, p.rot);
            _m.compose(_p.set(p.x, p.y, p.z), _q, _s);
            this.pumpMesh.setMatrixAt(n++, _m);
        }
        this.pumpMesh.count = n;
        this.pumpMesh.instanceMatrix.needsUpdate = true;
    }

    // Throw a grenade the way the player is looking.
    throwGrenade() {
        const g = this.game;
        if (g.ordnance) { g.ordnance.migrate(); if (g.ordnance.count('frag') <= 0) { g.ui.message('No grenades: Harbor Arms sells them', 2); return false; } g.ordnance.take('frag'); return !!g.ordnance.throwOne('frag', 2.4, false); }
        if ((g.progress.grenades || 0) <= 0) { g.ui.message('No grenades: Harbor Arms sells them', 2); return false; }
        const gr = this.pool.find((x) => !x.live);
        if (!gr || this.cool > 0) return false;
        g.progress.grenades--;
        this.cool = 0.7;
        const cam = g.camera;
        cam.getWorldDirection(_f);
        const pl = g.player.pos;
        gr.mesh.position.set(pl.x + _f.x * 0.5, pl.y + 1.5, pl.z + _f.z * 0.5);
        gr.vel.set(_f.x * 15, _f.y * 15 + 4.5, _f.z * 15);
        gr.t = FUSE; gr.live = true; gr.mesh.visible = true;
        if (g.player.playUpperBody) g.player.playUpperBody('push');
        g.ui.message(`Grenade away (${g.progress.grenades} left)`, 1.5);
        return true;
    }

    update(dt, game) {
        this.cool = Math.max(0, this.cool - dt);
        // (with the explosives of ordnance.js in the game N is theirs: cook, throw, the explosive in hand)
        if (!game.ordnance && game.state === 'playing' && game.mode === 'foot' && game.input.consume('throw') && !(game.range && game.range.active)) this.throwGrenade();
        const cols = this.world.colliders;
        for (const gr of this.pool) {
            if (!gr.live) continue;
            gr.t -= dt;
            const p = gr.mesh.position, v = gr.vel;
            v.y -= 12 * dt;
            // walls: stop at what is in the way and bounce off it
            const sp = v.length(), step = sp * dt;
            if (sp > 0.5) {
                const t = cols.rayHit(p.x, p.y, p.z, v.x / sp, v.y / sp, v.z / sp, step + 0.08, hit, true);
                if (hit.col) {
                    p.addScaledVector(v, Math.max(0, t - 0.08) / sp);
                    const vn = v.x * hit.nx + v.y * hit.ny + v.z * hit.nz;
                    v.x -= 1.5 * vn * hit.nx; v.y -= 1.5 * vn * hit.ny; v.z -= 1.5 * vn * hit.nz;
                    v.multiplyScalar(0.6);
                } else p.addScaledVector(v, dt);
            }
            const gy = this.world.groundAt(p.x, p.z, p.y + 0.3) + 0.07;
            if (p.y < gy) { p.y = gy; if (v.y < 0) v.y *= -0.35; v.x *= 0.7; v.z *= 0.7; }
            gr.mesh.rotation.x += dt * 9; gr.mesh.rotation.z += dt * 6;
            if (gr.t <= 0) {
                gr.live = false; gr.mesh.visible = false;
                game.destruction.blast(p.x, p.y + 0.3, p.z, GRENADE_ENERGY, GRENADE_RADIUS, { byPlayer: true });
            }
        }
        if (!this.placed && game.interiors.reg.ready) { this.placed = true; this.placeGarages(); }
        // a petrol station that has just appeared gets its pumps (one a frame)
        if (this.wait.length) {
            const id = this.wait.shift(), inf = game.interiors.info(id);
            if (inf) { const d = inf.doors[0]; let any = false; for (const k of [-1, 1]) any = this.addPump(d.x + d.nx * 7 + d.nz * k * 3.2, d.z + d.nz * 7 - d.nx * k * 3.2, Math.atan2(d.nx, d.nz) + Math.PI / 2) || any; if (any) this.fillPumps(); }
        }
        // pumps are put back when nobody is looking
        this.timer -= dt;
        if (this.timer <= 0) {
            this.timer = 2;
            const P = game.playerPos();
            let changed = false;
            for (const p of this.pumps) {
                if (p.gone <= 0) continue;
                p.gone -= 2;
                if (p.gone <= 0 && Math.hypot(P.x - p.x, P.z - p.z) > 150) { p.col.alive = true; p.col.exploded = false; changed = true; } else if (p.gone <= 0) p.gone = 2;
            }
            if (changed) this.fillPumps();
        }
    }
}
