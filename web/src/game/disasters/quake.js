// An earthquake: a few seconds of early warning, a main shock of about a quarter of a
// minute, aftershocks. While the ground shakes the camera shakes with it, every vehicle
// is thrown about on its springs, parked cars rock and some are hit by what falls off
// the buildings, street furniture topples, trees come down, people fall and then run.
// Cracks open in the roads near the player (found from the road graph, not from the map):
// they stay until the crews have mended them, and a car that hits one at speed is thrown
// up, dented underneath and may lose a tyre.

import * as THREE from 'three';
import { CITYMAP } from '../../core/city.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _v = new THREE.Vector3();
const DUST = { life: 3, size0: 1.5, size1: 6, r: 0.55, g: 0.52, b: 0.47, alpha: 0.28, drag: 0.8, rise: 0.6 };

export class Earthquake {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 5;
        this.mag = o.mag ?? 0.75 + Math.random() * 0.25;
        this.len = 15;
        this.s = 0;                       // how hard it shakes now, 0..1
        this.segs = [];                   // crack segments, for the cars
        this.shocks = [{ at: 24 + Math.random() * 10, k: 0.5, len: 5 }, { at: 55 + Math.random() * 12, k: 0.32, len: 4 }];
        this.tick = 0; this.woken = 0; this.bldT = 0; this.cracked = false; this.fellPeople = false;
        this.sirenOn = false;
        this.clock = 0;
        this.toHit = [];
        // (round 22) in a city the quake breaks glass and throws loose things about but brings no building down:
        // what each wall takes stays under a quarter of what the weakest wall stands (game/destruction.js: a pane breaks at 4, a glass wall or a shop front falls from about 11)
        this.gentle = o.gentle ?? CITYMAP;
        this.alarms = [];                 // cars whose alarm is going: { v, t, honk }
        this.glassT = 0;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('EARTHQUAKE EARLY WARNING: strong shaking in seconds. Stop the car. Keep away from buildings.', 6);
        f.say('Earthquake early warning. Strong shaking is seconds away. Stop, and keep clear of glass and building fronts.', 6);      // (round 22: on the radio line too)
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'aftermath' ? 'Earthquake: aftershocks likely, roads damaged' : 'EARTHQUAKE'; }
    begin() { this.mgr.wx.forecast.say('Earthquake. Roads may be cracked and the power may be out. Expect aftershocks.', 9); }

    // the shaking's work on the world, for a slice of time
    shake(h, game, s) {
        const mgr = this.mgr, P = game.playerPos();
        this.tick -= h;
        if (this.tick > 0) return;
        this.tick = 0.5;
        const due = this.toHit.shift();
        if (due && game.vehicles.indexOf(due) >= 0) { if (mgr.hitCar(due, 6 + Math.random() * 6 * s, Math.random() - 0.5, Math.random() - 0.5, this, 0.95)) this.dust(due.pos.x, due.pos.y + 1, due.pos.z, 4); else this.toHit.unshift(due); }
        // parked cars: they rock, and now and then something lands on one
        if (this.woken < 9 && s > 0.3) {
            const cars = mgr.wake(P.x, P.z, 48, 1, this);
            this.woken += cars.length;
            // (what falls on them lands a moment later: a frame builds a car or dents one, not both)
            for (const c of cars) if (c.wasParked && Math.random() < 0.6) this.toHit.push(c);
            // (round 22) car alarms: a parked car that is shaken sounds its horn and flashes its lamps for a while
            for (const c of cars) if (c.wasParked && this.alarms.length < 8) { this.alarms.push({ v: c, t: 9 + Math.random() * 9, honk: Math.random() * 0.5 }); this.harm.alarms = (this.harm.alarms || 0) + 1; }
        }
        mgr.breakProps(P.x + (Math.random() - 0.5) * 60, P.z + (Math.random() - 0.5) * 60, 30, 450, s > 0.5 ? 2 : 1, (dx, dz, out) => out.set((Math.random() - 0.5) * 3, 0.5, (Math.random() - 0.5) * 3), this);
        mgr.treesNear(P.x, P.z, 90, (e) => { if (Math.random() < 0.012 * s) mgr.fell(e, 200 + Math.random() * 100, false, this); });
        this.bldT -= 0.5;
        if (this.bldT <= 0) {
            this.bldT = 1;
            const a = Math.random() * 6.283, r = Math.random() * 150, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            mgr.damageBuildings(x, game.world.groundAt(x, z) + 6, z, 45, (this.gentle ? 8e4 : 5e6) * s, 'quake', this);
            // (round 22) glass coming down off the fronts near the player: shards from a few storeys up, at the
            // building line of the nearest street (the destruction system's own shards, where it is there)
            const D = game.destruction;
            if (D && D.fx && D.fx.glass && s > 0.25) {
                const nr = game.world.plan.nearestRoad(P.x + (Math.random() - 0.5) * 50, P.z + (Math.random() - 0.5) * 50, 60);
                if (nr) {
                    const A = game.world.plan.nodes[nr.edge.a], B = game.world.plan.nodes[nr.edge.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                    const side = Math.random() < 0.5 ? 1 : -1, nx = -(B.z - A.z) / l * side, nz = (B.x - A.x) / l * side;
                    const gx = nr.x + nx * 11, gz = nr.z + nz * 11;
                    try { D.fx.glass(gx, game.world.groundAt(gx, gz) + 6 + Math.random() * 10, gz, 1.2, 0.8, 1.2, -nx * 2, 0, -nz * 2, 10); this.harm.glass = (this.harm.glass || 0) + 1; } catch (e) { /* no shards */ }
                }
            }
        }
    }
    dust(x, y, z, n) { const fx = this.mgr.fx; for (let i = 0; i < n; i++) fx.spawn(x + (Math.random() - 0.5) * 3, y + Math.random() * 2, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2, DUST); }

    step(h, game) {
        const mgr = this.mgr, t = this.t;
        this.s = this.mag * clamp(Math.min(t / 2, (this.len - t) / 4), 0, 1) * (0.75 + 0.25 * Math.sin(t * 2.1));
        this.shake(h, game, this.s);
        this.harm.shake = Math.max(this.harm.shake || 0, this.s);
        const P = game.playerPos();
        if (!this.fellPeople && t > 1.2) {
            this.fellPeople = true;
            if (game.peds) game.peds.forNear(P.x, P.z, 90, (p) => { if (Math.random() < 0.5) { p.mode = 'down'; p.timer = 2 + Math.random() * 4; p.vx = (Math.random() - 0.5) * 2; p.vz = (Math.random() - 0.5) * 2; this.harm.people++; } });
            if (game.mode === 'foot' && this.mag > 0.7) { game.player.knock = Math.max(game.player.knock, 1.4); mgr.hurtPlayer(6, this); }
            if (Math.random() < 0.7) mgr.outage(P.x, P.z, 260 + Math.random() * 200, 80 + Math.random() * 60);
        }
        if (!this.cracked && t > 3) { this.cracked = true; this.crackQueue = 5 + Math.round(this.mag * 4); this.crackAt = { x: P.x, z: P.z }; }
        this.cars(h, game);
        if (t > this.len * 0.4) mgr.people(P.x, P.z, 80, false);
        return t < this.len;
    }

    // Cracks: jagged dark strips along and across the roads round a point.
    crack(game, cx, cz, n) {
        const world = game.world, plan = world.plan;
        const pos = [], idx = [];
        let made = 0, biggest = null;
        for (let k = 0; k < n * 3 && made < n; k++) {
            const a = Math.random() * 6.283, r = 10 + Math.random() * 75;
            const nr = plan.nearestRoad(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 50);
            if (!nr) continue;
            const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b];
            let dir = Math.atan2(B.x - A.x, B.z - A.z) + (Math.random() < 0.5 ? 0 : Math.PI / 2) + (Math.random() - 0.5) * 0.9;
            let x = nr.x + (Math.random() - 0.5) * 4, z = nr.z + (Math.random() - 0.5) * 4;
            const len = 14 + Math.random() * 30, steps = Math.max(5, Math.round(len / 2.6));
            let px = 0, pz = 0, base = pos.length / 3;
            for (let i = 0; i <= steps; i++) {
                const u = i / steps, wd = (0.18 + 0.75 * Math.sin(u * Math.PI)) * (0.6 + 0.8 * Math.random());
                const sx = Math.cos(dir), sz = -Math.sin(dir);
                const y = world.groundAt(x, z) + 0.05;
                pos.push(x - sx * wd * 0.5, y, z - sz * wd * 0.5, x + sx * wd * 0.5, y, z + sz * wd * 0.5);
                if (i) { const b = base + (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); this.segs.push({ x0: px, z0: pz, x1: x, z1: z }); }
                px = x; pz = z;
                dir += (Math.random() - 0.5) * 0.7;
                x += Math.sin(dir) * len / steps; z += Math.cos(dir) * len / steps;
            }
            this.dust(nr.x, world.groundAt(nr.x, nr.z) + 0.5, nr.z, 6);
            if (!this.biggest || len > this.biggest.len) biggest = { x: nr.x, z: nr.z, len };
            made++;
        }
        if (!made) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, this.mgr.assets.crackMat);
        mesh.frustumCulled = false; mesh.renderOrder = 1;
        game.scene.add(mesh);
        (this.meshes || (this.meshes = [])).push(mesh);
        if (biggest) this.biggest = biggest;
        this.cracks = (this.cracks || 0) + made;
    }
    // Cars and cracks.
    cars(h, game) {
        if (!this.segs.length) return;
        for (const v of game.vehicles) {
            if ((v.type !== 'car' && v.type !== 'bike') || !(v.groundedCount > 0) || v.speed < 4) continue;
            if (v.crackT && this.clock - v.crackT < 1.2) continue;
            const x = v.pos.x, z = v.pos.z;
            for (const s of this.segs) {
                const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz || 1;
                const u = clamp(((x - s.x0) * dx + (z - s.z0) * dz) / l2, 0, 1);
                const ex = s.x0 + dx * u - x, ez = s.z0 + dz * u - z;
                if (ex * ex + ez * ez > 1.3 * 1.3) continue;
                v.crackT = this.clock;
                const sp = v.speed;
                v.vel.y += 1.8 + sp * 0.07;
                if (v.angVel) v.angVel.x += (Math.random() - 0.5) * 1.5;
                const f = v.forward ? v.forward(_v) : _v.set(0, 0, 1);
                this.mgr.hitCar(v, 3.5 + sp * 0.3, -f.x, -f.z, this, 0.1);
                if (sp > 13 && v.burstTyre && Math.random() < 0.5) v.burstTyre(Math.floor(Math.random() * 4));
                if (v === game.vehicle) { if (game.rig) game.rig.addShake(0.5); this.mgr.wx.forecast.warn('The road is cracked: slow down.', 3, 1); }
                break;
            }
        }
    }

    frame(dt, game, st) {
        this.clock = (this.clock || 0) + dt;
        // (the cracks open one a frame: each is a little geometry to build)
        if (this.crackQueue > 0) { this.crackQueue--; this.crack(game, this.crackAt.x, this.crackAt.z, 1); }
        const s = this.s;
        st.quake = Math.max(st.quake, s);
        // (round 22) the alarms: lamps flashing twice a second, the horn in bursts (the nearest ones are heard)
        for (let i = this.alarms.length - 1; i >= 0; i--) {
            const a = this.alarms[i], v = a.v;
            a.t -= dt;
            if (a.t <= 0 || game.vehicles.indexOf(v) < 0 || v === game.vehicle) { if (v !== game.vehicle) v.lightsOn = false; this.alarms.splice(i, 1); continue; }
            v.lightsOn = Math.floor(a.t * 4) % 2 === 0;
            a.honk -= dt;
            if (a.honk <= 0) {
                a.honk = 0.55;
                if (i < 3 && game.audio && game.audio.ok && v.pos.distanceToSquared(game.camera.position) < 70 * 70) { try { game.audio.at(v.pos.x, v.pos.y, v.pos.z).toot(0.7); } catch (e) { /* no sound */ } }
            }
        }
        if (s > 0.02) {
            if (game.rig) game.rig.addShake(dt * 6 * s);
            // on foot the ground moves under you
            if (game.mode === 'foot') { const pl = game.player; pl.pos.x += (Math.random() - 0.5) * 0.5 * s * dt * 8; pl.pos.z += (Math.random() - 0.5) * 0.5 * s * dt * 8; }
            this.mgr.shake = Math.max(this.mgr.shake, s);
            // every vehicle is thrown about on its springs (in the frame's own time, as its physics is)
            const mgr = this.mgr, P = game.playerPos();
            mgr.vehiclesNear(P.x, P.z, 160, (v) => {
                if ((v.type === 'plane' || v.type === 'heli') && v.pos.y - game.world.groundAt(v.pos.x, v.pos.z) > 3) return;
                v.vel.x += (Math.random() - 0.5) * 16 * s * dt; v.vel.z += (Math.random() - 0.5) * 16 * s * dt;
                if (v.groundedCount > 0) v.vel.y += Math.random() * 5 * s * dt;
                if (v.angVel) { v.angVel.y += (Math.random() - 0.5) * 2.5 * s * dt; v.angVel.x += (Math.random() - 0.5) * 3 * s * dt; v.angVel.z += (Math.random() - 0.5) * 3 * s * dt; }
            });
        }
    }

    dangerAt(x, z) { const P = this.game.playerPos(); return this.s > 0.05 && Math.hypot(x - P.x, z - P.z) < 3000 ? 0.4 + 0.6 * this.s : 0; }
    settle() {
        this.s = 0;
        if (this.biggest) this.site = this.mgr.response.open(this.biggest.x, this.biggest.z, 38, 85, { max: 5 });
        this.mgr.wx.forecast.say('The shaking has stopped. Roads are cracked: drive slowly. Aftershocks are likely.', 9);
    }
    // aftershocks, then the crews mend the roads
    after(h, game) {
        this.s = 0;
        for (const a of this.shocks) {
            if (this.t < a.at || this.t > a.at + a.len) continue;
            if (!a.said) { a.said = true; this.mgr.wx.forecast.warn('AFTERSHOCK', 4); }
            this.s = this.mag * a.k * clamp(Math.min((this.t - a.at) / 1, (a.at + a.len - this.t) / 2), 0, 1);
            this.shake(h, game, this.s);
        }
        this.cars(h, game);
        return this.t < 90;
    }
    end() {
        this.s = 0;
        for (const a of this.alarms) if (a.v !== this.game.vehicle) a.v.lightsOn = false;
        this.alarms.length = 0;
        for (const m of this.meshes || []) { this.game.scene.remove(m); m.geometry.dispose(); }
        this.segs.length = 0;
        if (this.site) this.mgr.response.close(this.site);
    }
}
