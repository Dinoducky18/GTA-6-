// The two disasters that are weather taken to its end: a hurricane and a blizzard. Both
// take the simulated sky over (sim.hold) for some game hours, so everything the weather
// already does gets worse by itself: the wind pushes cars and throws street furniture,
// the rain or snow fills the air, people stay in, traffic crawls. What they add:
//   hurricane   the sea rising up the shore (storm surge), power cuts, trees and things
//               coming down on parked cars, debris in the air that can hit you
//   blizzard    a whiteout, snow that gets deep enough to hold cars fast, ice, the cold
//               itself, branches breaking under the snow

import * as THREE from 'three';
import { bearing } from './tornado.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BOARD = { life: 2.2, size0: 0.5, size1: 0.5, r: 0.2, g: 0.16, b: 0.1, alpha: 0.9, grav: 1.5, drag: 1.5 };
const SPRAY = { life: 1.6, size0: 2, size1: 7, r: 0.8, g: 0.84, b: 0.88, alpha: 0.14, drag: 2 };
const SNOW = { life: 1.8, size0: 2.5, size1: 8, r: 0.95, g: 0.96, b: 1, alpha: 0.16, drag: 2 };
const _v = new THREE.Vector3();

// What both do when something comes down near the player: a tree is felled and the
// nearest car to it, parked or not, is crushed under it.
function treeFall(d, game, mgr, radius) {
    const P = game.playerPos();
    // a parked car somewhere round the player, and the tree nearest to it
    // (none left close by, after other storms have taken them: a little farther out)
    const parked = [];
    for (const R of [radius, radius * 2.5]) {
        const list = game.world.colliders.query(P.x, P.z, R);
        for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.parked && !c.parked.taken && c.alive !== false && Math.hypot(c.x - P.x, c.z - P.z) > 7) parked.push(c); }
        if (parked.length) break;
    }
    const a = Math.random() * 6.283, r = 8 + Math.random() * radius;
    const pick = parked.length ? parked[Math.floor(Math.random() * parked.length)] : null;
    const x = pick ? pick.x : P.x + Math.cos(a) * r, z = pick ? pick.z : P.z + Math.sin(a) * r;
    let tree = null, bd = 1e9;
    mgr.treesNear(x, z, 14, (e) => { const dd = (e.t.x - x) ** 2 + (e.t.z - z) ** 2; if (!e.down && dd < bd) { bd = dd; tree = e; } });
    if (tree) mgr.fell(tree, 180 + Math.random() * 120, false, d);
    // what stood under it is woken now and crushed a moment later (crush(), below): a frame
    // builds a car or dents one, not both
    mgr.wake(x, z, 4, 1, d);
    (d.falls || (d.falls = [])).push({ x, z, t: 0.2 });
}

// The blow of what came down, on the car under it.
function crush(d, h, game, mgr) {
    const f = d.falls && d.falls[0];
    if (!f) return;
    f.t -= h;
    if (f.t > 0) return;
    const P = game.playerPos();
    let hit = 0, tried = 0;
    mgr.vehiclesNear(f.x, f.z, 5, (v, dx, dz) => {
        if (hit || v === game.vehicle || v.emergency) return;
        tried++;
        if (!mgr.hitCar(v, 9 + Math.random() * 5, dx || 1, dz, d, 0.95)) return;
        mgr.hitCar(v, 7, -(dx || 1), -dz, null, 0.9, true);
        hit++;
    });
    if (hit || !tried || f.t < -2) d.falls.shift();        // (done, nothing there, or given up)
    if (hit && game.audio && Math.hypot(f.x - P.x, f.z - P.z) < 60) game.audio.impact(14, false);
}

export class Hurricane {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 30;
        this.rise = o.surge ?? 2.6;         // metres of storm surge at the peak
        this.build = o.build ?? 30; this.peak = o.peak ?? 110; this.decay = o.decay ?? 40;
        this.k = 0;
        this.fallT = 4; this.hurtT = 3; this.cutT = 10; this.bldT = 2;
        this.sirenOn = false;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('HURRICANE WARNING: destructive wind, flooding rain and a storm surge on the coast. Get off the roads and away from the sea.', 12);
        f.say('Hurricane warning. Landfall is expected shortly. Winds above 140 km/h, the sea rising along the shore, power cuts.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    dangerAt() { return this.phase === 'active' ? 0.5 + 0.5 * this.k : 0; }
    line() { return this.phase === 'warning' ? 'HURRICANE WARNING' : this.phase === 'aftermath' ? 'Hurricane damage: power out, roads flooded' : `HURRICANE: wind ${Math.round(this.game.world.weather.windSpeed * 3.6)} km/h`; }
    begin() {
        const w = this.game.world.weather;
        w.sim.hold('hurricane', this.mgr.rate > 4);
        this.sirenOn = true;
    }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather, P = game.playerPos();
        const total = this.build + this.peak + this.decay;
        this.k = clamp(Math.min(this.t / this.build, (total - this.t) / this.decay), 0, 1);
        // the surge follows the wind onto the shore
        w.seaRise = Math.max(w.seaRise, 0) + (this.rise * this.k - w.seaRise) * Math.min(1, h * 0.4);
        if (this.t > this.build + this.peak && !this.released) { this.released = true; w.set(w.setting, mgr.rate > 4); }
        crush(this, h, game, mgr);
        if (this.k < 0.4) return this.t < total;
        this.sirenOn = this.t < this.build + 10;
        // things come down
        this.fallT -= h;
        if (this.fallT <= 0) { this.fallT = 5 + Math.random() * 6; treeFall(this, game, mgr, 60); }
        // the power goes, area by area
        this.cutT -= h;
        if (this.cutT <= 0) {
            this.cutT = 25 + Math.random() * 20;
            const a = Math.random() * 6.283, r = Math.random() * 250;
            mgr.outage(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 320 + Math.random() * 200, 90 + Math.random() * 60);
        }
        // buildings (when they can be damaged at all)
        this.bldT -= h;
        if (this.bldT <= 0) {
            this.bldT = 3;
            const a = Math.random() * 6.283, r = 20 + Math.random() * 120, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            mgr.damageBuildings(x, game.world.groundAt(x, z) + 10 + Math.random() * 20, z, 25, 1.2e6 * this.k, 'wind', this);
            if (game.world.groundAt(x, z) < w.seaRise) mgr.damageBuildings(x, w.seaRise, z, 30, 8e5, 'flood', this);
        }
        // out in it on foot: something will hit you sooner or later
        this.hurtT -= h;
        if (this.hurtT <= 0) {
            this.hurtT = 3 + Math.random() * 4;
            if (game.mode === 'foot' && game.wx.windNow > 28) {
                // (not under a roof: nothing solid close by on the windward side)
                mgr.hurtPlayer(7 + Math.random() * 6, this);
                game.player.knock = Math.max(game.player.knock, 1.1);
                if (game.audio) game.audio.thud();
                mgr.wx.forecast.warn('Flying debris! Get inside a vehicle or behind a wall.', 4);
            }
        }
        return this.t < total;
    }
    frame(dt, game, st) {
        if (this.phase !== 'active') return;
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position;
        const wind = game.wx.windNow || 0;
        st.debrisExtra = Math.max(st.debrisExtra, this.k);
        st.flood = Math.max(st.flood, w.seaRise > 0.5 && game.world.groundAt(cam.x, cam.z) < w.seaRise + 3 ? 0.8 : 0);
        if (wind < 22) return;
        // boards, branches and sheets of spray going by
        this.emit = (this.emit || 0) + fx.cap * 0.12 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const up = -55 - Math.random() * 25, side = (Math.random() - 0.5) * 110;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            const gy = game.world.groundAt(x, z);
            const o = i % 2 ? SPRAY : BOARD;
            fx.spawn(x, gy + 0.5 + Math.random() * (o === BOARD ? 9 : 4), z, w.windX * wind * 0.9, o === BOARD ? 2 + Math.random() * 4 : 0.5, w.windZ * wind * 0.9, o);
        }
    }
    settle() {
        const g = this.game, w = g.world.weather, P = g.playerPos();
        if (!this.released) w.set(w.setting, this.mgr.rate > 4);
        this.sirenOn = false;
        this.site = this.mgr.response.open(P.x, P.z, 75, 80, { max: 6, vehicles: ['firetruck', 'ambulance', 'police'] });
        this.mgr.wx.forecast.say(`The hurricane has passed ${bearing(w.windX, w.windZ)}. The water is going down. Crews are out.`, 9);
    }
    // the water runs off, the lights come back
    after(h) {
        const w = this.game.world.weather;
        w.seaRise = Math.max(0, w.seaRise - h * this.rise / 60);
        return this.t < 80 || w.seaRise > 0.01;
    }
    end() {
        const w = this.game.world.weather;
        w.seaRise = 0;
        w.set(w.setting, false);
        if (this.site) this.mgr.response.close(this.site);
    }
}

export class Blizzard {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 25;
        this.len = o.len ?? 150;
        this.k = 0;
        this.fallT = 6; this.coldT = 0; this.stuckSaid = false;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('BLIZZARD WARNING: heavy snow and gales, visibility near nothing. Do not travel.', 12);
        f.say('Blizzard warning. Heavy snow, drifting, whiteout conditions and ice. Stay where you are if you can.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    dangerAt() { return this.phase === 'active' ? 0.4 + 0.5 * this.k : 0; }
    line() { return this.phase === 'warning' ? 'BLIZZARD WARNING' : this.phase === 'aftermath' ? `Deep snow: ${Math.round(this.game.world.weather.snowDepth)} cm, ice on the roads` : 'BLIZZARD: whiteout'; }
    begin() { this.game.world.weather.sim.hold('blizzard', this.mgr.rate > 4); }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather;
        this.k = clamp(Math.min(this.t / 20, (this.len - this.t) / 20), 0, 1);
        // (when the test runs it fast the snow has no time to fall: it is laid down)
        if (mgr.rate > 4) { const sim = w.sim; for (let i = 0; i < sim.snowD.length; i++) { sim.snowD[i] = Math.min(60, sim.snowD[i] + h * 0.35); sim.ice[i] = Math.min(1, sim.ice[i] + h * 0.01); } sim.groundVersion++; }
        crush(this, h, game, mgr);
        if (this.k < 0.5) return this.t < this.len;
        // branches and trees break under the snow and the wind
        this.fallT -= h;
        if (this.fallT <= 0) {
            this.fallT = 7 + Math.random() * 8; treeFall(this, game, mgr, 45);
            // light street furniture gives way under the snow and the gale (umbrellas, bins, bus shelters)
            const P = game.playerPos(), a = Math.random() * 6.283;
            mgr.breakProps(P.x + Math.cos(a) * 25, P.z + Math.sin(a) * 25, 30, 300, 1, (dx, dz, out) => out.set(w.windX * 4, 0.6, w.windZ * 4), this);
        }
        // the cold: on foot, out in it, health drains slowly
        this.coldT -= h;
        if (this.coldT <= 0) {
            this.coldT = 2.5;
            if (game.mode === 'foot') { mgr.hurtPlayer(3, this); if (!this.coldSaid) { this.coldSaid = true; mgr.wx.forecast.warn('You are freezing. Get into a vehicle.', 5); } }
        }
        // a car that can no longer move
        const v = game.vehicle;
        if (v && v.type === 'car' && w.snowDepth > 30 && !this.stuckSaid && v.speed < 2 && v.controls.throttle > 0.5) { this.stuckSaid = true; mgr.wx.forecast.warn('The snow is too deep: the car is stuck.', 5); }
        return this.t < this.len;
    }
    frame(dt, game) {
        if (this.phase !== 'active' || this.k < 0.3) return;
        // sheets of blown snow along the ground
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position, wind = game.wx.windNow || 0;
        this.emit = (this.emit || 0) + fx.cap * 0.1 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const up = -40 - Math.random() * 20, side = (Math.random() - 0.5) * 90;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            fx.spawn(x, game.world.groundAt(x, z) + 0.4 + Math.random() * 2.5, z, w.windX * wind * 0.8, 0.3, w.windZ * wind * 0.8, SNOW);
        }
    }
    settle() {
        const g = this.game, w = g.world.weather, P = g.playerPos();
        w.set(w.setting, this.mgr.rate > 4);
        // (snow ploughs there are none: the fire brigade and the police close the worst of it)
        this.site = this.mgr.response.open(P.x, P.z, 70, 70, { max: 5, vehicles: ['police', 'ambulance'] });
        this.mgr.wx.forecast.say(`The blizzard is over. ${Math.round(w.snowDepth)} cm of snow on the ground, ice under it. Roads are being cleared.`, 9);
    }
    // the roads are cleared: the snow goes faster than the thaw alone would take it
    after(h) {
        const sim = this.game.world.weather.sim;
        if (this.mgr.rate > 4 || sim.fix === null) for (let i = 0; i < sim.snowD.length; i++) sim.snowD[i] = Math.max(0, sim.snowD[i] - h * 0.25);
        sim.groundVersion++;
        return this.t < 70;
    }
    end() {
        const w = this.game.world.weather;
        w.set(w.setting, false);
        if (this.site) this.mgr.response.close(this.site);
    }
}
void _v;
