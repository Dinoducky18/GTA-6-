// A flood: after long rain (or because the settings asked for one) the water rises over
// the low ground, stands for a while, and drains away over some game hours.
//
// Near the shore it is the sea's own surface raised (world.weather.seaRise): wherever the
// land lies below the new level it is under water, on any map. Inland it is a sheet of
// muddy water some hundreds of metres across that gathers in the lowest ground round the
// place: a disc whose rim slopes away under the higher ground, drawn with the sea's
// material. Either way world.waterLevelAt() answers with the water as it stands, so the
// player swims and cars are in water as they would be in the sea.
// What this file adds: cars float off their wheels and drift with the current, engines
// stall in water above the sills, parked cars and traffic in the water are set adrift,
// people make for higher ground, the player is tired out by swimming in it, and mud is
// left where it stood.

import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _v = new THREE.Vector3();
const SPLASH = { life: 0.7, size0: 0.4, size1: 1.6, r: 0.75, g: 0.8, b: 0.82, alpha: 0.3, grav: 6 };

export class Flood {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 14;
        const world = game.world;
        const here = world.plan.heightAt(o.x, o.z), sea = world.baseWaterLevelAt(o.x, o.z);
        this.riseT = o.rise ?? 45; this.holdT = o.hold ?? 50; this.drainT = o.drain ?? 110;
        this.tick = 0; this.woken = 0; this.hurtT = 0; this.bldT = 0;
        this.stalled = new Set();
        this.sirenOn = false;
        this.base = world.weather.seaRise || 0;
        this.depth = 0;
        if (o.mode ? o.mode === 'sea' : here - sea < 2.6) {
            // near the shore: the sea and the rivers come up over the low ground
            this.mode = 'sea';
            this.level = o.level ?? (o.natural ? clamp(1.6 + world.weather.ground.rainAcc * 0.07, 1.8, 3.6) : clamp(here - sea + 1.5, 2.4, 4));
        } else {
            // inland: the water gathers in the lowest ground round the place, a sheet of it
            // some hundreds of metres across whose edge slopes away under the higher ground
            this.mode = 'local';
            this.cx = o.x; this.cz = o.z; this.R = o.radius ?? 280;
            let low = here;
            for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 40) * this.R * 0.55; low = Math.min(low, world.plan.heightAt(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r)); }
            this.low = low - 0.4;
            this.level = o.level ?? clamp(here - this.low + 1.4, 1.6, 6);        // metres of water over the lowest point
            // (the sheet itself was made with the game: a unit disc with a rim that drops by one)
            this.sheet = mgr.assets.sheet;
            this.sheet.scale.set(this.R, this.level + 4, this.R);
            world.weather.flood = this;
        }
    }
    // how far the sheet's surface lies below its middle at u = distance / radius
    rim(u) { const t = clamp((u - 0.6) / 0.4, 0, 1); return -(this.level + 4) * t * t * (3 - 2 * t); }
    // (world.waterLevelAt asks this while the flood is on)
    levelAt(x, z) {
        if (this.depth <= 0.02) return -1e9;
        const dx = x - this.cx, dz = z - this.cz, d2 = dx * dx + dz * dz;
        if (d2 > this.R * this.R) return -1e9;
        return this.low + this.depth + this.rim(Math.sqrt(d2) / this.R);
    }
    // how high the water stands now: over the sea's level, or over the lowest ground
    set(k) {
        const w = this.game.world.weather;
        if (this.mode === 'sea') { w.seaRise = Math.max(this.base, this.level * k); this.depth = w.seaRise; return; }
        this.depth = this.level * k;
        this.sheet.visible = this.depth > 0.02;
        this.sheet.position.set(this.cx, this.low + this.depth, this.cz);
        if (this.sheet.material.uniforms) this.sheet.material.uniforms.uWaterY.value = this.low + this.depth;
    }
    dangerAt(x, z) { const w = this.game.world; return this.depth > 0.2 && w.waterLevelAt(x, z) - w.plan.heightAt(x, z) > 0.3 ? 0.9 : 0; }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('FLOOD WARNING: the water is rising over low ground. Move to higher ground. Do not drive into water.', 10);
        f.say('Flood warning for low-lying streets and the shore. The water will take hours to drain.', 9);
        if (this.game.audio) this.game.audio.alert();
    }
    line() { return this.phase === 'warning' ? 'FLOOD WARNING' : this.phase === 'aftermath' ? 'Flood water draining' : `FLOOD: ${this.depth.toFixed(1)} m of water over the low ground`; }
    begin() { this.sirenOn = true; }

    step(h, game) {
        const k = clamp(this.t / this.riseT, 0, 1);
        this.set(k * k * (3 - 2 * k));
        this.sirenOn = this.t < 20;
        this.water(h, game);
        return this.t < this.riseT + this.holdT;
    }
    after(h, game) {
        this.set(clamp(1 - this.t / this.drainT, 0, 1));
        this.water(h, game);
        return this.t < this.drainT;
    }

    // what the water does to what stands in it
    water(h, game) {
        const mgr = this.mgr, world = game.world, P = game.playerPos();
        const rise = this.mode === 'sea' ? this.depth : this.low + this.depth;      // the height of the water's surface
        if (this.depth <= 0.05) return;
        // physics cars: engines stall
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            const under = world.waterLevelAt(v.pos.x, v.pos.z) - (v.pos.y - (v.cg || 0.5));           // water above the car's floor
            if (under > 0.55 && !this.stalled.has(v) && v.spec) {
                // water in the intake: the engine stops and stays stopped until it is dry again
                this.stalled.add(v);
                v.floodSpec = { torque: v.spec.torque, power: v.spec.power };
                v.spec.torque = 0; v.spec.power = 0; v.stalledByFlood = true;
                v.damage = Math.max(v.damage || 0, 0.5);
                this.harm.cars++;
                if (v === game.vehicle) { mgr.wx.forecast.warn('The engine has taken in water and stalled.', 5); if (game.audio) game.audio.thud(); }
            }
        }
        this.tick -= h;
        if (this.tick > 0) return;
        this.tick = 0.5;
        // parked cars and traffic standing in the water near the player come loose
        if (this.woken < 14) {
            const list = world.colliders.query(P.x, P.z, 70);
            for (let i = 0; i < list.length; i++) {
                const c = list[i];
                if (!c.parked || c.parked.taken || c.alive === false) continue;
                if (world.waterLevelAt(c.x, c.z) - world.groundAt(c.x, c.z) < 0.75) continue;
                const cars = mgr.wake(c.x, c.z, 2.5, 1, this);
                this.woken += cars.length;
                for (const car of cars) { car.vel.set((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6); if (car.angVel) car.angVel.y = (Math.random() - 0.5) * 0.3; }
                break;
            }
        }
        if (game.traffic) {
            const ag = game.traffic.agents;
            let n = 0;
            for (let i = ag.length - 1; i >= 0; i--) {
                const a = ag[i], depth = world.waterLevelAt(a.x, a.z) - world.groundAt(a.x, a.z);
                if (depth < 0.45) { if (a.floodV !== undefined) { a.vmax = a.floodV; a.floodV = undefined; } continue; }
                if (a.floodV === undefined) { a.floodV = a.vmax; a.vmax = 0.01; }
                // those in deep water near the player become cars that float
                if (depth > 0.8 && n < 1 && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 80 * 80 && mgr.room() > 0 && mgr.ready(a.kind)) { const car = game.traffic.toPhysics(a, game); car.npcBrake = true; n++; mgr.wakeLeft--; }
            }
        }
        // people: out of the water, uphill
        if (game.peds) {
            for (const p of game.peds.list) {
                const depth = world.waterLevelAt(p.x, p.z) - world.groundAt(p.x, p.z);
                if (depth < 0.2 || p.mode === 'dead') continue;
                const e = 8, gx = world.groundAt(p.x + e, p.z) - world.groundAt(p.x - e, p.z), gz = world.groundAt(p.x, p.z + e) - world.groundAt(p.x, p.z - e);
                const gl = Math.hypot(gx, gz);
                const sp = depth > 0.9 ? 1.4 : 3.2;           // wading is slow
                if (gl > 0.02) { p.mode = 'flee'; p.timer = 3; p.vx = gx / gl * sp; p.vz = gz / gl * sp; p.wave = depth > 0.6 ? 1 : 0; } else if (p.mode !== 'flee') { p.mode = 'flee'; p.timer = 3; p.vx = (p.x - P.x) > 0 ? sp : -sp; p.vz = 0; }
                this.harm.people += p.wading ? 0 : 1; p.wading = true;
            }
        }
        this.bldT -= 0.5;
        if (this.bldT <= 0) {
            this.bldT = 4;
            const a = Math.random() * 6.283, r = Math.random() * 120, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            if (world.groundAt(x, z) < rise) mgr.damageBuildings(x, rise, z, 40, 6e5, 'flood', this);
            // light things float off
            mgr.breakProps(P.x, P.z, 60, 70, 1, (dx, dz, out) => out.set((Math.random() - 0.5) * 1.5, 0.3, (Math.random() - 0.5) * 1.5), this);
        }
        // swimming in flood water wears you down
        if (game.mode === 'foot' && game.player.swimming) { this.hurtT += 0.5; if (this.hurtT >= 2) { this.hurtT = 0; mgr.hurtPlayer(4, this); mgr.wx.forecast.warn('The current is strong. Get out of the water.', 3, 1); } }
    }

    // Cars in the water float and drift (in the frame's own time, as their physics runs).
    float(dt, game) {
        const world = game.world;
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            const wl = world.waterLevelAt(v.pos.x, v.pos.z), gy = world.groundAt(v.pos.x, v.pos.z);
            const depth = wl - gy;                                  // water over the road here
            const under = wl - (v.pos.y - (v.cg || 0.5));           // water above the car's floor
            if (depth > 0.3 && under > 0.25) {
                // lift (the car's own water code only slows its sinking), and the current towards lower ground
                const lift = clamp(under * 1.5, 0, 1.25);
                v.vel.y += 9.81 * lift * dt * (v.vel.y > 1.2 ? 0 : 1);
                v.vel.y *= 1 - Math.min(1, 1.2 * dt);
                const e = 6, gx = world.groundAt(v.pos.x + e, v.pos.z) - world.groundAt(v.pos.x - e, v.pos.z), gz = world.groundAt(v.pos.x, v.pos.z + e) - world.groundAt(v.pos.x, v.pos.z - e);
                const gl = Math.hypot(gx, gz) || 1, flow = clamp(depth, 0, 1.5) * 0.9;
                v.vel.x += (-gx / gl * flow - v.vel.x) * Math.min(1, 0.5 * dt); v.vel.z += (-gz / gl * flow - v.vel.z) * Math.min(1, 0.5 * dt);
                if (v.angVel) v.angVel.multiplyScalar(1 - Math.min(1, 1.5 * dt));
                v.awake = true;
                if (v.npcBrake && under > 0.6) { v.controls.handbrake = 0; v.controls.brake = 0; }
            }
        }
    }

    frame(dt, game, st) {
        if (this.depth > 0.05 && this.phase !== 'warning') this.float(dt, game);
        const world = game.world, cam = game.camera.position;
        const depth = world.waterLevelAt(cam.x, cam.z) - world.groundAt(cam.x, cam.z);
        st.flood = Math.max(st.flood, this.depth > 0.2 ? clamp(0.25 + (depth + 3) / 4, 0.1, 1) : 0);
        // people standing in water are drawn up to their chests in it; cars throw a bow wave
        if (game.peds) for (const p of game.peds.list) { const wl = world.waterLevelAt(p.x, p.z); if (p.y < wl - 1.25) p.y = wl - 1.25; }
        const v = game.vehicle;
        if (v && v.type === 'car' && v.speed > 2 && world.waterLevelAt(v.pos.x, v.pos.z) - world.groundAt(v.pos.x, v.pos.z) > 0.15 && Math.random() < dt * 30) {
            const f = v.forward(_v), fx = this.mgr.fx, wl = world.waterLevelAt(v.pos.x, v.pos.z);
            for (const s of [-1, 1]) fx.spawn(v.pos.x + f.x * 2 + f.z * s, wl + 0.1, v.pos.z + f.z * 2 - f.x * s, f.z * s * 3 + v.vel.x * 0.4, 2 + Math.random() * 2, -f.x * s * 3 + v.vel.z * 0.4, SPLASH);
        }
    }

    settle() {
        const P = this.game.playerPos();
        this.sirenOn = false;
        this.site = this.mgr.response.open(P.x, P.z, 80, this.drainT, { max: 6, vehicles: ['firetruck', 'police', 'ambulance'] });
        this.mgr.wx.forecast.say('The flood has peaked. The water is draining: it will take hours. Roads into the flooded streets are closed.', 9);
    }
    end() {
        const w = this.game.world.weather, sim = w.sim;
        if (this.mode === 'sea') w.seaRise = this.base;
        else {
            if (w.flood === this) w.flood = null;
            this.sheet.visible = false;
        }
        this.depth = 0;
        // engines dry out; the ground stays wet and puddled
        for (const v of this.stalled) if (v.floodSpec && v.spec) { v.spec.torque = v.floodSpec.torque; v.spec.power = v.floodSpec.power; v.stalledByFlood = false; }
        // (and mud where it stood, until it is cleared away)
        const P = this.game.playerPos();
        this.mgr.fire.scour(this.mode === 'sea' ? P.x : this.cx, this.mode === 'sea' ? P.z : this.cz, this.mode === 'sea' ? 350 : this.R * 0.7, 0.55, this.mode === 'sea' ? this.level : this.low + this.level);
        const top = this.mode === 'sea' ? this.level + 1 : this.low + this.level + 1;
        for (let i = 0; i < sim.wet.length; i++) if (sim.alt[i] < top) { sim.wet[i] = 1; sim.puddle[i] = Math.max(sim.puddle[i], 0.9); }
        sim.groundVersion++;
        if (this.site) this.mgr.response.close(this.site);
    }
}

// The inland flood's sheet of water: a unit disc, flat to six tenths of its radius, its
// rim dropping by one (the flood scales it). Made once when the game starts.
export function buildSheet(scene, world) {
    const rings = 10, seg = 48, pos = [], idx = [];
    for (let i = 0; i <= rings; i++) {
        const u = i / rings, t = clamp((u - 0.6) / 0.4, 0, 1), drop = -t * t * (3 - 2 * t);
        for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a) * u, drop, Math.sin(a) * u); }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
        const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg;
        idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // The sea's own material, muddy: its waves, reflections and shore line, on a surface that
    // stands where this mesh is (the sea's stands at one level everywhere).
    let mat = null;
    const wm = world && world.water;
    if (wm && wm.mat && wm.mat.vertexShader.includes('p.y = uWaterY + y;') && wm.mat.fragmentShader.includes('float depth = uWaterY - ground;')) {
        mat = wm.mat.clone();
        mat.uniforms = { ...wm.uniforms, uWaterY: { value: 0 }, uAmp: { value: 0.1 }, uDeep: { value: new THREE.Color(0x2e2a1e) }, uShallow: { value: new THREE.Color(0x6b6048) } };
        mat.vertexShader = wm.mat.vertexShader.replace('p.y = uWaterY + y;', 'p.y = wp.y + y;');
        mat.fragmentShader = wm.mat.fragmentShader.replace('float depth = uWaterY - ground;', 'float depth = vWP.y - ground;');
    } else mat = new THREE.MeshStandardMaterial({ color: 0x57503f, roughness: 0.12, metalness: 0.0, transparent: true, opacity: 0.86, depthWrite: false });
    const sheet = new THREE.Mesh(geo, mat);
    sheet.renderOrder = 2; sheet.frustumCulled = false; sheet.visible = false;
    scene.add(sheet);
    return sheet;
}
