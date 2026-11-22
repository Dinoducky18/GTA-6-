// Wildfire. The fire lives on a grid laid over the whole map (the same grid as the burn
// map the ground materials read: world/weather/cover.js). A cell is unburnt, burning or
// burnt. What can burn is worked out by rule when the fire first reaches a cell: open
// land and gardens above the shore, more where trees and scrub grow (the zone and
// vegetation maps), nothing on roads, in water or in town centres. A burning cell lights
// its neighbours: faster downwind and uphill, the drier the country the faster, hardly
// at all on wet ground, and rain puts it out. It burns for as long as it has fuel and
// leaves burnt ground, bare trunks and a black scar that the ground materials draw and
// that greens over again after some days.
//
// Fires start by lightning in dry country (disasters.js), by the dice in dry heat, from
// the settings, and from the small fires of the crime system (crime/fire.js): grass, a
// tree or a bench set alight there, by the player's petrol and lighter (arson) or by a
// lightning strike, grows into a wildfire when the country round it is dry enough.
//
// The two share the work: this grid is the fire at the scale of the map (hectares, the
// wind, the scar), crime/fire.js the fire on things near the player. Where a wildfire
// reaches street furniture or cars near the player it sets them alight through
// crime/fire.js, so they burn, explode and burn out as an arson fire's do, and the fire
// engines at a wildfire put out the crime system's flames near them too.
//
// Flames, smoke and embers over the burning cells come from the shared particle pool; no
// light is added; the smoke darkens the sky (weather.smoke).

import * as THREE from 'three';
import { ZONE } from '../../world/pbr/zones.js';
import { PROP } from '../../world/lots.js';
import { bearing } from './tornado.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const FLAME = { life: 0.8, size0: 4.4, size1: 0.8, r: 1.0, g: 0.36, b: 0.05, alpha: 0.6, add: 1, rise: 9 };
const FLAME2 = { life: 0.6, size0: 2.6, size1: 0.5, r: 1.0, g: 0.62, b: 0.14, alpha: 0.55, add: 1, rise: 11 };
const SMOKE = { life: 6.5, size0: 3.5, size1: 20, r: 0.16, g: 0.15, b: 0.14, alpha: 0.42, drag: 0.5, rise: 2.2 };
const PLUME = { life: 11, size0: 12, size1: 60, r: 0.2, g: 0.18, b: 0.16, alpha: 0.4, drag: 0.35, rise: 1.6 };
const EMBER = { life: 2.4, size0: 0.22, size1: 0.1, r: 1, g: 0.55, b: 0.12, alpha: 1, add: 1, drag: 1.2, rise: 3 };
const GLOW = { life: 0.5, size0: 26, size1: 30, r: 1, g: 0.35, b: 0.05, alpha: 0.16, add: 1 };
// what the crime system's fire will burn of the street furniture (crime/fire.js PROP_BURNS)
const BURNS_PROP = (c) => c.prop.type === PROP.BENCH || c.prop.type === PROP.BIN || c.prop.type === PROP.UMBRELLA || c.prop.type === PROP.MAILBOX || c.prop.type === PROP.BUSSTOP || c.prop.type === PROP.PHONE;
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class FireGrid {
    constructor(game, mgr) {
        this.game = game; this.mgr = mgr;
        const cover = game.world.weather.cover, b = cover.bounds;
        this.cover = cover;
        this.w = cover.bw; this.h = cover.bh; this.cell = cover.burnCell; this.cellZ = (b.z1 - b.z0) / cover.bh;
        this.x0 = b.x0; this.z0 = b.z0;
        const n = this.w * this.h;
        this.state = new Uint8Array(n);           // 0 unburnt, 1 burning, 2 burnt
        this.fuel = new Float32Array(n).fill(-1); // -1: not worked out yet
        this.left = new Float32Array(n);          // seconds of burning left
        this.scar = new Float32Array(n);          // 0..1 for the burn map
        this.mud = new Float32Array(n);           // 0..1 scoured or muddy ground (a tornado's track, after a flood)
        this.muddy = false; this.mudT = 0;
        this.burning = [];                        // indices
        this.tick = 0; this.mapT = 0; this.dirty = false; this.fadeT = 0;
        this.total = 0;                           // cells burnt since the fire began
        this.smoke = 0;
        this.near = null;
        // (no lamp of its own: another light would cost every lit surface in the game a little
        // every frame; the fire shows by flames and glow that add their light to the picture)
        this.emit = 0;
    }
    // The crime system's fire (crime/fire.js), when it is there.
    get small() { const c = this.game.crimes; return c && c.fire ? c.fire : null; }
    idx(x, z) {
        const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cellZ);
        return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
    }
    cx(k) { return this.x0 + ((k % this.w) + 0.5) * this.cell; }
    cz(k) { return this.z0 + (Math.floor(k / this.w) + 0.5) * this.cellZ; }

    // How much there is to burn in a cell, 0..1 (worked out once).
    fuelOf(k) {
        if (k < 0) return 0;
        let f = this.fuel[k];
        if (f >= 0) return f;
        const world = this.game.world, zones = world.weather.zones, x = this.cx(k), z = this.cz(k);
        // (a far part of the map may not be there to ask: then it is taken for open country)
        let h = 10;
        try { h = world.plan.heightAt(x, z); } catch (e) { this.fuel[k] = 0.5; return 0.5; }
        if (!Number.isFinite(h)) { this.fuel[k] = 0.5; return 0.5; }
        f = 0;
        if (h > 2.4 && h > world.baseWaterLevelAt(x, z) + 2) {
            const cls = zones.classAt(x, z), v = zones.vegAt(x, z);
            const growth = clamp(v[0] * 0.9 + v[2] * 0.6 + v[1] * 0.45, 0, 1);
            f = cls === ZONE.OPEN ? 0.5 + 0.5 * growth : cls === ZONE.RESIDENTIAL ? 0.22 + 0.4 * growth : cls === ZONE.OLD ? 0.05 + 0.2 * growth : 0.02 + 0.1 * growth;
            // a road through the cell is a fire break (a wide one a good one)
            const nr = world.plan.nearestRoad(x, z, this.cell * 0.7);
            if (nr && nr.dist < this.cell * 0.45) f *= cls === ZONE.OPEN ? 0.55 : 0.25;
        }
        this.fuel[k] = f;
        return f;
    }
    fuelAt(x, z) { return this.fuelOf(this.idx(x, z)); }
    // A place with plenty to burn between r0 and r1 of a point (for a fire that starts by itself).
    fuelSpot(x, z, r0, r1) {
        let best = null, bf = 0.45;
        for (let i = 0; i < 24; i++) {
            const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, f = this.fuelAt(px, pz);
            if (f > bf) { bf = f; best = { x: px, z: pz }; }
        }
        return best;
    }

    // Set a place alight. force: whatever the fuel and the wet say (the settings' button).
    ignite(x, z, force = false) {
        const k = this.idx(x, z);
        if (k < 0 || this.state[k] === 1) return false;
        let f = this.fuelOf(k);
        if (force) { f = Math.max(f, 0.5); this.fuel[k] = f; if (this.state[k] === 2) this.state[k] = 0; }
        if (this.state[k] !== 0 || f < 0.08) return false;
        this.state[k] = 1;
        this.left[k] = 9 + 16 * f + Math.random() * 6;
        this.burning.push(k);
        this.onCell(k, this.game, this.game.playerPos());
        return true;
    }
    // A small fire (crime/fire.js) on grass, a tree or street furniture in dry country
    // spreads into the grid: the cell under it catches, and a wildfire begins if none is
    // burning. Looked at twice a second; each small fire is asked once, after it has
    // burnt a few seconds.
    fromSmall(game) {
        const small = this.small;
        if (!small || !small.nodes.length) return;
        if (this.mgr.freq === 'off' && !this.mgr.find('wildfire')) return;
        const w = game.world.weather, g = this._gs || (this._gs = {});
        for (const n of small.nodes) {
            if (n.wild || n.age < 4 || n.kind === 'car' || n.kind === 'wall' || n.by === 'wildfire') continue;
            n.wild = true;
            const k = this.idx(n.x, n.z);
            if (k < 0 || this.state[k] !== 0) continue;
            w.sim.groundAt(n.x, n.z, g);
            if (g.wet > 0.25 || g.snow > 0.5 || this.fuelOf(k) < 0.3) continue;
            if (Math.random() > 0.25 + 0.6 * clamp((g.dry - 0.35) / 0.45, 0, 1)) continue;
            if (!this.ignite(n.x, n.z)) continue;
            if (n.by === 'player') this.arson = (this.arson || 0) + 1;
            if (!this.mgr.find('wildfire')) this.mgr.trigger('wildfire', { x: n.x, z: n.z, warn: 4, lit: true, cause: n.by === 'player' ? 'arson' : n.by === 'lightning' ? 'lightning' : 'fire' });
            return;
        }
    }
    // Set what stands at (x, z) alight through the small fires: a car or a piece of street
    // furniture near the player (the camera), while the crime system's pool has room left
    // for the player's own fires. False when it could not (then the caller harms it its own way).
    lightThing(what, ref) {
        const small = this.small;
        if (!small || small.nodes.length > 48) return false;
        try {
            if (what === 'car') return small.igniteCar(ref, 'wildfire');
            if (what === 'prop') { if (ref.prop.onFire) return true; small.igniteProp(ref, 'wildfire'); return true; }
        } catch (e) { /* the crime system's business */ }
        return false;
    }

    // Bare, torn or muddy ground within r of a place (below `under` metres, if given): it is drawn
    // by the ground materials and cleared away again in a few game hours.
    scour(x, z, r, k, under = 1e9) {
        const plan = this.game.world.plan;
        const n = Math.ceil(r / this.cell), i0 = Math.floor((x - this.x0) / this.cell), j0 = Math.floor((z - this.z0) / this.cellZ);
        for (let j = j0 - n; j <= j0 + n; j++) for (let i = i0 - n; i <= i0 + n; i++) {
            if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
            const q = j * this.w + i, dx = this.cx(q) - x, dz = this.cz(q) - z;
            if (dx * dx + dz * dz > r * r || this.mud[q] >= k) continue;
            if (under < 1e8 && plan.heightAt(this.cx(q), this.cz(q)) > under) continue;
            this.mud[q] = k;
        }
        this.muddy = true; this.dirty = true;
    }

    // ------------------------------------------------------------ spread
    step(h, game) {
        this.tick += h;
        if (this.tick < 0.5) return;
        const dt = this.tick; this.tick = 0;
        this.fromSmall(game);
        if (this.muddy) {
            this.mudT += dt;
            if (this.mudT > 4) {
                const k = this.mudT / 130; this.mudT = 0;
                let any = false;
                for (let i = 0; i < this.mud.length; i++) if (this.mud[i] > 0) { this.mud[i] = Math.max(0, this.mud[i] - k); if (this.mud[i] > 0) any = true; }
                this.muddy = any; this.dirty = true;
            }
        }
        const list = this.burning;
        if (!list.length) {
            // the scar greens over, slowly (a game day and more)
            this.fadeT = this.scarred ? this.fadeT + dt : 0;
            if (this.fadeT > 4 && this.scarred) {
                const k = this.fadeT / 900; this.fadeT = 0;
                let any = false;
                for (let i = 0; i < this.scar.length; i++) if (this.scar[i] > 0) { this.scar[i] = Math.max(0, this.scar[i] - k); if (this.scar[i] > 0) any = true; else this.state[i] = 0; }
                this.scarred = any; this.dirty = true;
            }
            return;
        }
        this.fadeT = 0;
        const world = game.world, w = world.weather, sim = w.sim, g = this._g || (this._g = {});
        const wind = w.windSpeed, wx = w.windX, wz = w.windZ;
        const P = game.playerPos();
        for (let n = list.length - 1; n >= 0; n--) {
            const k = list[n], x = this.cx(k), z = this.cz(k);
            sim.groundAt(x, z, g);
            const o = sim.sample(x, z, this._o || (this._o = {}));
            const rain = o.rain + o.snow;
            // it burns down; rain and wet ground kill it sooner
            this.left[k] -= dt * (1 + 6 * rain + 2 * g.wet);
            this.scar[k] = Math.min(1, this.scar[k] + dt * 0.12);
            if (this.left[k] <= 0) {
                this.state[k] = 2; this.scar[k] = 1; this.total++;
                list.splice(n, 1);
                this.scarred = true; this.dirty = true;
                continue;
            }
            // neighbours
            const dry = clamp(0.25 + 1.1 * g.dry, 0.2, 1.3) * (1 - clamp(g.wet * 1.5, 0, 0.95)) * (1 - clamp(rain * 1.4, 0, 0.97)) * (g.snow > 1 ? 0.05 : 1);
            const hk = world.plan.heightAt(x, z), i0 = k % this.w, j0 = Math.floor(k / this.w);
            for (let q = 0; q < 8; q++) {
                const i = i0 + NB[q][0], j = j0 + NB[q][1];
                if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
                const m = j * this.w + i;
                if (this.state[m] !== 0) continue;
                const f = this.fuelOf(m);
                if (f < 0.08) continue;
                const dl = q < 4 ? 1 : 1.414, along = (NB[q][0] * wx + NB[q][1] * wz) / dl;
                const windK = along > 0 ? 1 + along * wind * 0.2 : Math.max(0.15, 1 + along * 0.8);
                const slope = clamp(1 + (world.plan.heightAt(this.cx(m), this.cz(m)) - hk) / this.cell * 3, 0.5, 2.2);
                const p = 0.07 * f * dry * windK * slope / dl * (this.cellRate || 17 / this.cell);
                if (Math.random() < 1 - Math.exp(-p * dt)) {
                    this.state[m] = 1; this.left[m] = 9 + 16 * f + Math.random() * 6;
                    list.push(m);
                    this.onCell(m, game, P);
                }
            }
        }
        this.dirty = true;
    }
    // A cell has caught: what stands in it.
    onCell(k, game, P) {
        const mgr = this.mgr, d = mgr.find('wildfire'), x = this.cx(k), z = this.cz(k), r = this.cell * 0.75;
        const dp = Math.hypot(x - P.x, z - P.z);
        // crowns burn off (the trunks stand)
        mgr.treesNear(x, z, r, (e) => mgr.fell(e, 420 + Math.random() * 240, true, d));
        if (dp < 260) {
            // street furniture that burns catches (crime/fire.js) near the player; the rest is knocked down
            let lit = 0;
            if (dp < 150) {
                const list = game.world.colliders.query(x, z, r);
                for (let i = 0; i < list.length && lit < 2; i++) { const c = list[i]; if (c.prop && !c.prop.broken && !c.prop.onFire && BURNS_PROP(c) && this.lightThing('prop', c)) { lit++; if (d) d.harm.props++; } }
            }
            if (!lit) mgr.breakProps(x, z, r, 120, 1, (dx, dz, out) => out.set((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2), d);
            const cars = mgr.wake(x, z, r, 1, d);
            for (const c of cars) c.toScorch = true;
            mgr.people(x, z, 55, false);
        }
        // a building at the edge of the fire
        if (game.destruction && game.destruction.ignite) {
            const list = game.world.colliders.query(x, z, this.cell);
            for (let i = 0; i < list.length; i++) { const c = list[i]; if (!c.breakable && !c.parked && c.y1 - c.y0 > 4) { try { game.destruction.ignite(c.x, c.y0 + 2, c.z); if (d) d.harm.buildings++; } catch (e) { /* not our system */ } break; } }
        }
    }
    scorch(v, d) {
        if (v.scorched) return;
        if (!this.mgr.hitCar(v, 6, 1, 0, d, 0.9)) return;        // (this frame has had its blow: next time)
        v.scorched = true;
        this.mgr.hitCar(v, 5, -1, 0.5, null, 0.9, true);
        v.damage = Math.max(v.damage || 0, 1.3);
        // blackened paint, burst tyres
        const u = v.material && v.material.userData;
        if (u && u.uPaint && u.uPaint.value && u.uPaint.value.multiplyScalar) { u.uPaint.value.multiplyScalar(0.12); if (u.uPaintRough) u.uPaintRough.value = 0.95; if (u.uPaintMetal) u.uPaintMetal.value = 0; }
        if (v.burstTyre) { v.burstTyre(0); v.burstTyre(3); }
    }

    // ------------------------------------------------------------ what a frame shows
    frame(dt, game, st) {
        const list = this.burning, world = game.world, w = world.weather, cam = game.camera.position, fx = this.mgr.fx;
        // the burn map for the ground materials
        this.mapT -= dt;
        if (this.dirty && this.mapT <= 0) {
            this.mapT = 0.4; this.dirty = false;
            const d = this.cover.burn.image.data, s = this.scar;
            let any = 0;
            const m = this.mud;
            for (let i = 0; i < s.length; i++) { const v = s[i] * 255, u = m[i] * 255; d[i * 2] = v; d[i * 2 + 1] = u; if (v > 0 || u > 0) any++; }
            this.cover.burn.needsUpdate = true;
            this.cover.burnt = any;
        }
        if (!list.length) { this.smoke += (0 - this.smoke) * Math.min(1, dt * 0.15); w.smoke = this.smoke; this.near = null; return; }
        // the nearest fire, and how much of it is close
        let best = -1, bd = 1e18, close = 0, sx = 0, sz = 0;
        for (let n = 0; n < list.length; n++) {
            const k = list[n], dx = this.cx(k) - cam.x, dz = this.cz(k) - cam.z, d2 = dx * dx + dz * dz;
            if (d2 < bd) { bd = d2; best = k; }
            if (d2 < 420 * 420) close++;
            sx += this.cx(k); sz += this.cz(k);
        }
        const dist = Math.sqrt(bd), nx = this.cx(best), nz = this.cz(best);
        this.near = { x: nx, z: nz, d: dist };
        // smoke over the country: by how much burns and how near; downwind of it more
        const cxm = sx / list.length, czm = sz / list.length;
        const down = ((cam.x - cxm) * w.windX + (cam.z - czm) * w.windZ) / (Math.hypot(cam.x - cxm, cam.z - czm) || 1);
        const want = clamp((list.length / 70) * (0.5 + 0.5 * Math.max(0, down)) + close / 30, 0, 1) * clamp(1.4 - Math.hypot(cam.x - cxm, cam.z - czm) / 2500, 0, 1);
        this.smoke += (want - this.smoke) * Math.min(1, dt * 0.25);
        w.smoke = this.smoke;
        // flames on the cells in view, as many as the particle pool affords
        this.emit += dt;
        if (this.emit > 0.045) {
            const e = this.emit; this.emit = 0;
            const budget = Math.round(clamp(fx.cap * e * 0.55, 3, 60));
            const half = this.cell * 0.5;
            for (let i = 0; i < budget; i++) {
                // (of three cells picked, the one nearest the camera: the flames stand thick where they are looked at)
                let k = list[Math.floor(Math.random() * list.length)];
                for (let q = 0; q < 2; q++) { const c = list[Math.floor(Math.random() * list.length)]; if ((this.cx(c) - cam.x) ** 2 + (this.cz(c) - cam.z) ** 2 < (this.cx(k) - cam.x) ** 2 + (this.cz(k) - cam.z) ** 2) k = c; }
                const x = this.cx(k) + (Math.random() - 0.5) * this.cell, z = this.cz(k) + (Math.random() - 0.5) * this.cellZ;
                const dx = x - cam.x, dz = z - cam.z, d2 = dx * dx + dz * dz;
                const y = world.groundAt(x, z);
                if (d2 < 300 * 300) {
                    fx.spawn(x, y + 0.6, z, w.windX * 2, 3 + Math.random() * 3, w.windZ * 2, Math.random() < 0.5 ? FLAME : FLAME2);
                    if (i % 3 === 0) fx.spawn(x, y + 3, z, w.windX * 2, 4, w.windZ * 2, SMOKE);
                    if (i % 5 === 0) fx.spawn(x, y + 1.5, z, (Math.random() - 0.5) * 6, 5 + Math.random() * 6, (Math.random() - 0.5) * 6, EMBER);
                } else if (d2 < 1500 * 1500) {
                    if (i % 2 === 0) fx.spawn(x, y + 6, z, 0, 0, 0, GLOW);
                    if (i % 3 === 0) fx.spawn(x, y + 10, z, w.windX * 3, 6, w.windZ * 3, PLUME);
                }
                void half;
            }
        }
        if (dist < 500) st.fire = { k: clamp(1.25 - dist / 220, 0.06, 1), pan: game.wx.panOf(nx, nz), x: nx, z: nz, d: dist };
    }
}

// The event round the fire: the alarm, what burns in it, the fire brigade, the end.
export class Wildfire {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 6;
        this.o = o;
        this.x = o.x; this.z = o.z;
        this.max = o.max ?? 240;          // contained after this long at the latest
        this.heatT = 0; this.sayT = 8; this.peak = 0;
        this.sirenOn = false;
        if (!o.natural && !o.lit) {
            // from the settings: a fire a little way off, upwind, in the best fuel there is nearby
            // (and where there is none, as in a town centre, it burns what it is given)
            const w = game.world.weather;
            const spot = mgr.fire.fuelSpot(o.x - w.windX * 60, o.z - w.windZ * 60, 20, 90) || { x: o.x - w.windX * 55, z: o.z - w.windZ * 55 };
            this.x = spot.x; this.z = spot.z;
            this.forced = true;
        }
    }
    announce() {
        const g = this.game, P = g.playerPos(), w = g.world.weather;
        const where = bearing(this.x - P.x, this.z - P.z);
        const f = this.mgr.wx.forecast;
        f.warn(`WILDFIRE reported ${where} of you. The wind carries it ${bearing(w.windX, w.windZ)}. Keep clear.`, 10);
        f.say(`A wildfire is burning ${where} of your position${this.o.cause === 'lightning' ? ', started by lightning' : ''}. It is spreading with the wind.`, 9);
        if (g.audio) g.audio.alert();
        this.light();
    }
    light() {
        const fire = this.mgr.fire, c = fire.cell;
        if (this.forced) {
            // dry enough to carry it, whatever the weather was (it is a test of the fire)
            const sim = this.game.world.weather.sim, k = sim.cellAt(this.x, this.z);
            for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const q = k + j * sim.gw + i; if (q >= 0 && q < sim.dry.length) { sim.dry[q] = Math.max(sim.dry[q], 0.85); sim.wet[q] = 0; sim.puddle[q] = 0; sim.snowD[q] = 0; } }
        }
        if (this.forced) {
            // (and something to burn round it, where a town would give it nothing)
            const k0 = fire.idx(this.x, this.z), world = this.game.world;
            if (k0 >= 0) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
                const q = k0 + j * fire.w + i;
                if (q < 0 || q >= fire.state.length || i * i + j * j > 10) continue;
                if (world.plan.heightAt(fire.cx(q), fire.cz(q)) > world.baseWaterLevelAt(fire.cx(q), fire.cz(q)) + 0.6) fire.fuel[q] = Math.max(fire.fuelOf(q), 0.42);
            }
        }
        let lit = 0;
        for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (fire.ignite(this.x + dx * c, this.z + dz * c, this.forced)) lit++;
        return lit;
    }
    line() { const f = this.mgr.fire; return this.phase === 'aftermath' ? 'Wildfire out: burnt ground, smoke clearing' : `WILDFIRE: ${f.burning.length} cells burning`; }
    begin() { if (!this.mgr.fire.burning.length) this.light(); this.sirenOn = true; }
    dangerAt(x, z) { const f = this.mgr.fire, k = f.idx(x, z); if (k >= 0 && f.state[k] === 1) return 1; const n = f.near; return n && Math.hypot(x - n.x, z - n.z) < 250 ? 0.8 : 0; }
    blip(out) { const n = this.mgr.fire.near; if (n) out.push({ x: n.x, z: n.z, color: '#ff7a20', size: 6, edge: true }); }

    step(h, game) {
        const mgr = this.mgr, fire = mgr.fire, world = game.world, P = game.playerPos();
        this.peak = Math.max(this.peak, fire.burning.length);
        this.sirenOn = this.t < 15;
        // the fire brigade arrives once it is big enough to be seen, and wets a ring round its engines
        if (!this.site && this.t > 12 && fire.near && fire.near.d < 600) {
            const n = fire.near, dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz) || 1;
            this.site = mgr.response.open(n.x + dx / d * Math.min(d * 0.6, 70), n.z + dz / d * Math.min(d * 0.6, 70), 55, this.max + 80, { max: 5, vehicles: ['firetruck', 'firetruck', 'police'] });
        }
        if (this.site) {
            const small = fire.small;
            for (const c of this.site.cars) {
                const k = fire.idx(c.pos.x, c.pos.z); if (k >= 0 && fire.state[k] === 1) fire.left[k] -= h * 4;
                // (and the flames on things near them, the crime system's included)
                if (small) for (const n of small.nodes) if (n.kind !== 'car' && (n.x - c.pos.x) ** 2 + (n.z - c.pos.z) ** 2 < 30 * 30) n.fuel -= h * 3;
            }
        }
        // contained in the end: what still burns burns out
        if (this.t > this.max) for (const k of fire.burning) fire.left[k] -= h * 3;
        // heat: what is in a burning cell
        this.heatT -= h;
        if (this.heatT <= 0) {
            this.heatT = 0.5;
            for (const v of game.vehicles) {
                const k = fire.idx(v.pos.x, v.pos.z);
                if (k < 0 || fire.state[k] !== 1 || v.emergency) continue;
                // near the player a car in the flames catches and burns out (crime/fire.js); farther off it is scorched
                if (v !== game.vehicle && !v.fire && !v.wreck && v.type === 'car' && v.pos.distanceToSquared(game.camera.position) < 150 * 150 && fire.lightThing('car', v)) { if (!v.scorched) { v.scorched = true; this.harm.cars++; } continue; }
                if (v.fire || v.wreck) continue;
                if (v.toScorch && !v.scorched) { fire.scorch(v, this); continue; }
                if (v === game.vehicle) { v.damage = Math.min(1.5, (v.damage || 0) + 0.06); mgr.hurtPlayer(7, this); mgr.wx.forecast.warn('You are in the fire. Drive out of it!', 3); } else fire.scorch(v, this);
            }
            if (game.mode === 'foot') {
                const k = fire.idx(P.x, P.z);
                if (k >= 0 && fire.state[k] === 1) { mgr.hurtPlayer(9, this); mgr.wx.forecast.warn('You are burning. Get out of the fire!', 3); } else if (fire.near && fire.near.d < 30) mgr.hurtPlayer(2, this);
            }
            if (fire.near && fire.near.d < 400) mgr.people(fire.near.x, fire.near.z, 70, false);
            void world;
        }
        this.sayT -= h;
        if (this.sayT <= 0 && fire.near) { this.sayT = 14; if (fire.near.d < 350) mgr.wx.forecast.warn(`WILDFIRE ${Math.round(fire.near.d / 10) * 10} m ${bearing(fire.near.x - P.x, fire.near.z - P.z)} of you`, 5); }
        return fire.burning.length > 0;
    }
    settle() {
        this.sirenOn = false;
        this.harm.cells = this.mgr.fire.total;
        this.mgr.wx.forecast.say(`The wildfire is out. ${Math.round(this.mgr.fire.total * this.mgr.fire.cell * this.mgr.fire.cellZ / 10000)} hectares burnt. The smoke will hang for a while.`, 9);
    }
    after() { return this.t < 50; }
    end() { if (this.site) this.mgr.response.close(this.site); }
}
