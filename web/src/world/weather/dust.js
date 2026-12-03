// Round 20 (the look): dust trails. Cars, lorries and bikes driving on dirt roads, grass, sand or the dry fields
// kick up brown clouds that billow, drift with the wind and settle over a few seconds. Everything goes into the one
// particle pool the weather already owns (game/weather/particles.js: one draw call, fixed slots, no allocation), so
// this adds no draw call and no shader. How much: by the speed, the surface, how wet the ground is and the pool's size
// at the quality level (Low has a third of Ultra's). Mini: none.
//
// The surface under each vehicle near the camera is looked up a few times a second (the nearest road: on a dirt
// track, or off the tarmac) and kept on the vehicle; the cheap traffic on the dirt tracks throws a little too.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DIRT = 5;          // world/plan.js ROAD.DIRT.id

// the particle: a big soft brown puff, slow to rise, dragged by the wind (colour set per puff below)
const PUFF = { life: 2.6, size0: 0.7, size1: 4.2, r: 0.56, g: 0.46, b: 0.34, alpha: 0.3, drag: 0.9, rise: 0.22, grav: 0 };
// a few heavier grains thrown out low (they fall back)
const GRIT = { life: 0.7, size0: 0.12, size1: 0.18, r: 0.36, g: 0.29, b: 0.21, alpha: 0.55, drag: 0.4, grav: 9, rise: 0 };

export class DustTrails {
    constructor(game) {
        this.game = game;
        this.acc = 0;
        this.emitted = 0;          // (for the tests)
        this.on = true;
    }

    // the surface factor under a vehicle: 1 a dirt track, 0.75 open ground, 0 tarmac or water
    surface(v, x, z) {
        const w = this.game.world, plan = w.plan;
        if (w.waterLevelAt && w.groundAt(x, z) < w.waterLevelAt(x, z) + 0.3) return 0;
        const nr = plan.nearestRoad ? plan.nearestRoad(x, z, 16) : null;
        if (nr && nr.edge.cls === DIRT && nr.dist < 4.5) return 1;
        if (!nr) return 0.8;
        const half = nr.edge.cls === 4 ? 9 : nr.edge.cls === 0 ? 8 : 5.5;
        return nr.dist > half + 1.5 ? 0.75 : 0;
    }

    update(dt, fx, scale) {
        const g = this.game, w = g.world;
        if (!this.on || !fx || dt <= 0 || scale <= 0) return;
        const wet = w.weather.wet || 0, rain = w.weather.rain || 0;
        const dry = clamp(1 - wet * 1.6 - rain * 2, 0, 1);
        if (dry <= 0.02) return;
        const cam = g.camera.position;
        const rg = PUFF;
        for (const v of g.vehicles) {
            if (!v.pos || !v.quat || (v.type !== 'car' && v.type !== 'bike')) continue;
            const sp = Math.abs(v.speed || 0);
            if (sp < 2.5 || !(v.groundedCount > 0)) continue;
            const dx = v.pos.x - cam.x, dz = v.pos.z - cam.z;
            if (dx * dx + dz * dz > 140 * 140) continue;
            v._dustT = (v._dustT || 0) - dt;
            if (v._dustT <= 0) { v._dustT = 0.3 + Math.random() * 0.1; v._dustK = this.surface(v, v.pos.x, v.pos.z); }
            const k = v._dustK || 0;
            if (k <= 0) continue;
            // puffs a second: up to about 30 for the player's car at speed on a track, scaled by the pool's size
            const rate = k * dry * sstep(2.5, 22, sp) * (v === g.vehicle ? 30 : 18) * scale;
            v._dustAcc = (v._dustAcc || 0) + rate * dt;
            const wheels = v.wheels;
            const big = (v.spec && v.spec.L > 7) || (v.kind && /semi|tanker|flatbed|pete|truck|bus/.test(v.kind)) ? 1.5 : 1;
            while (v._dustAcc >= 1) {
                v._dustAcc -= 1;
                // a rear wheel (or the back of the car without wheel data)
                let lx = (Math.random() - 0.5) * 1.6, lz = -1.6, ly = -(v.cg || 0.5) + 0.2;
                if (wheels && wheels.length) {
                    const wh = wheels[(Math.random() * wheels.length) | 0];
                    if (wh.front && wheels.length > 2 && Math.random() < 0.7) continue;
                    lx = wh.x; lz = wh.z - 0.35;
                }
                const q = v.quat, px = lx, py = ly, pz = lz;
                // rotate the local point by the vehicle's quaternion (no allocation)
                const ix = q.w * px + q.y * pz - q.z * py, iy = q.w * py + q.z * px - q.x * pz, iz = q.w * pz + q.x * py - q.y * px, iw = -q.x * px - q.y * py - q.z * pz;
                const wx = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y + v.pos.x;
                const wy = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z + v.pos.y;
                const wz = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x + v.pos.z;
                const vx = (v.vel ? v.vel.x : 0), vz = (v.vel ? v.vel.z : 0);
                const tone = 0.85 + Math.random() * 0.3;
                rg.r = 0.5 * tone; rg.g = 0.38 * tone; rg.b = 0.26 * tone;
                rg.life = 2.2 + Math.random() * 1.6 + 0.6 * k;
                rg.size0 = 0.6 * big; rg.size1 = (3.2 + Math.random() * 2.2 + sp * 0.06) * big * (0.75 + 0.25 * k);
                rg.alpha = (0.26 + 0.16 * k) * (0.6 + 0.4 * dry);
                fx.spawn(wx, wy, wz, vx * 0.3 + (Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 1.1 + sp * 0.02, vz * 0.3 + (Math.random() - 0.5) * 2.2, rg);
                this.emitted++;
                if (k > 0.9 && Math.random() < 0.3 * scale) fx.spawn(wx, wy, wz, vx * 0.2 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, vz * 0.2 + (Math.random() - 0.5) * 3, GRIT);
            }
        }
        // the cheap traffic on the dirt tracks
        const T = g.traffic;
        if (T && T.agents) {
            for (const a of T.agents) {
                if (!a.edge || a.edge.cls !== DIRT || a.v < 4) continue;
                const dx = a.x - cam.x, dz = a.z - cam.z;
                if (dx * dx + dz * dz > 110 * 110 || Math.random() > a.v * dt * 1.1 * scale * dry) continue;
                const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
                const tone = 0.85 + Math.random() * 0.3;
                rg.r = 0.58 * tone; rg.g = 0.47 * tone; rg.b = 0.34 * tone;
                rg.life = 2.4 + Math.random() * 1.4; rg.size0 = 0.7; rg.size1 = 3.4 + Math.random() * 1.8; rg.alpha = 0.24 * dry;
                fx.spawn(a.x - s * (a.len || 4.4) * 0.45, (a.y || 0) + 0.4, a.z - c * (a.len || 4.4) * 0.45, s * a.v * 0.3 + (Math.random() - 0.5) * 1.6, 0.6 + Math.random(), c * a.v * 0.3 + (Math.random() - 0.5) * 1.6, rg);
                this.emitted++;
            }
        }
    }
}
