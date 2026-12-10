// Parked cars along the kerbs and in driveways: instanced and static until someone
// takes one (a crime unless it is yours), when it becomes a full physics car. The
// island's generator names a kind of car for each space; here each becomes one of the
// models of that kind (carprofiles.js), drawn at three levels of detail by distance.

import { lodScale, LOD } from '../world/lod.js';

import { CarInstancer } from '../vehicles/carinst.js';
import { VARIANTS, SERVICE, PROFILES } from '../vehicles/carprofiles.js';
import { prebuild } from '../vehicles/carprebuild.js';
import * as THREE from 'three';
import { fitGround, newFit, footprintOf } from '../vehicles/groundfit.js';

const _fq = new THREE.Quaternion();

const BUCKET = 48;
const WANT_WHOLE = { whole: true, urgent: false }, WANT_URGENT = { whole: true, urgent: true };
export const PARKED_NEAR = { verylow: [0, 10, 0, 35], low: [9, 40, 3, 80], medium: [12, 60, 5, 120], high: [15, 75, 8, 150], ultra: [18, 95, 12, 180] };

export class Parked {
    constructor(game) {
        this.game = game;
        this.builtRadius = Math.min(170, game.quality.propRadius * 0.7 + 30);
        this.radius = this.builtRadius;
        this.inst = new CarInstancer(game.scene, { caps: [8, 64, 220], wheelCaps: [48, 700], impostors: 600, dynamic: false, physical: game.quality.name !== 'low', wear: game.quality.name !== 'low' });
        this.buckets = new Map();
        this.clear = [];        // spots kept free of parked cars: [x, z, r]
        this.lastX = 1e9; this.lastZ = 1e9; this.dirty = true; this.lastNight = -1;
        // ask now for the far and mid bodies of every model that can turn up (they are grown off the main
        // thread: carprebuild.js), the far ones first; game.init waits for the far ones
        const all = [...new Set([...Object.values(VARIANTS).flat(), ...SERVICE, 'police', 'taxi'])];
        for (const k of all) prebuild.want(k, 2);
        for (const k of all) prebuild.want(k, 1);
        this.waiting = 0;
        // the parked cars of every chunk of the land in full detail, as the chunks come and go
        const city = game.world.city;
        city.listeners.push({ add: (ch) => this.addChunk(ch), remove: (ch) => this.removeChunk(ch) });
        for (const ch of city.live.values()) this.addChunk(ch);
    }

    key(x, z) { return Math.floor(x / BUCKET) * 4096 + Math.floor(z / BUCKET); }

    addChunk(ch) {
        const cols = this.game.world.colliders;
        ch.parked.forEach((c, i) => {
            if (c.taken) return;
            // the model: the same one every time for the same place
            if (!c.model) { const v = VARIANTS[c.kind]; c.model = true; if (v) { const h = Math.abs(Math.floor(c.x * 7.3 + c.z * 3.1 + i * 13)); c.kind = v[h % v.length]; } }
            for (let k = 0; k < this.clear.length; k += 3) if (Math.hypot(c.x - this.clear[k], c.z - this.clear[k + 1]) <= this.clear[k + 2] + 2.5) { c.taken = true; return; }
            const key = this.key(c.x, c.z);
            let b = this.buckets.get(key);
            if (!b) this.buckets.set(key, b = []);
            b.push(c);
            // solid until something hits them hard enough to move them
            const S = PROFILES[c.kind];
            c.col = cols.addOBB(c.x, c.z, S.L / 2 - 0.05, S.W / 2 - 0.05, Math.PI / 2 - c.rot, c.y, c.y + S.H, { parked: c });
        });
        this.dirty = true;
    }

    removeChunk(ch) {
        const gone = [];
        for (const c of ch.parked) {
            if (!c.col) continue;
            gone.push(c.col); c.col = null;
            const b = this.buckets.get(this.key(c.x, c.z));
            if (b) { const k = b.indexOf(c); if (k >= 0) { b[k] = b[b.length - 1]; b.pop(); } if (!b.length) this.buckets.delete(this.key(c.x, c.z)); }
        }
        if (gone.length) this.game.world.colliders.removeList(gone);
        this.dirty = true;
    }

    // Draw parked cars up to this far (never further than the island was built for).
    setRadius(propRadius) {
        this.radius = Math.min(this.builtRadius, Math.min(170, propRadius * 0.7 + 30));
        this.dirty = true;
    }

    hide(c) {
        c.taken = true;
        if (c.col) c.col.alive = false;
        this.dirty = true;
    }

    // Keep a spot clear (where the player starts, activity markers): the parked cars
    // there are removed for good, now and whenever that piece of land is built again.
    clearAround(x, z, r) {
        this.clear.push(x, z, r);
        this.near(x, z, r + 4, (c) => { if (Math.hypot(c.x - x, c.z - z) <= r + 2.5) this.hide(c); });
    }

    // Every parked car within r of a spot (roughly: whole buckets).
    near(x, z, r, fn) {
        const i0 = Math.floor((x - r) / BUCKET), i1 = Math.floor((x + r) / BUCKET), j0 = Math.floor((z - r) / BUCKET), j1 = Math.floor((z + r) / BUCKET);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const b = this.buckets.get(i * 4096 + j);
            if (b) for (let k = b.length - 1; k >= 0; k--) if (!b[k].taken) fn(b[k]);
        }
    }

    update(dt, game) {
        const p = game.camera.position;
        const night = game.world.sky.dusk;
        const moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ);
        // (a body that was not ready when the cars were last laid out has arrived: lay them out again)
        if (this.waiting && (this.waitT = (this.waitT || 0) + dt) > 0.4) { this.waitT = 0; this.dirty = true; }
        if (this.dirty || moved > 4) this.refresh(p.x, p.z, game);
        this.inst.setWet(game.world.weather.wet || 0);
        this.inst.mat.userData.uNight.value = night; this.inst.matNear.userData.uNight.value = night;
    }

    refresh(cx, cz, game) {
        this.lastX = cx; this.lastZ = cz; this.dirty = false;
        const inst = this.inst, r = this.radius, r2 = r * r;
        const [r0, r1, max0, rFar] = PARKED_NEAR[game.quality.level] || PARKED_NEAR[game.quality.name] || PARKED_NEAR.high;
        let near = 0;
        this.waiting = 0;
        inst.dirt = 0.2 + 0.4 * (game.world.weather.wet || 0);
        inst.begin();
        const i0 = Math.floor((cx - r) / BUCKET), i1 = Math.floor((cx + r) / BUCKET), j0 = Math.floor((cz - r) / BUCKET), j1 = Math.floor((cz + r) / BUCKET);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const b = this.buckets.get(i * 4096 + j);
            if (!b) continue;
            for (const c of b) {
                if (c.taken) continue;
                const d2 = (c.x - cx) ** 2 + (c.z - cz) ** 2;
                if (d2 > r2) continue;
                // (round 9: by the car's size on the screen, world/lod.js; cross-faded at each edge, carinst.js)
                const lk = Math.min(LOD.k, lodScale((PROFILES[c.kind] && PROFILES[c.kind].L) || 4.6, 4.6)), lf = inst.lodFade(d2, r0 * lk, r1 * lk, near < max0, rFar * lk);
                let lod = lf.lod;
                if (lod === 0) near++;
                // it may be taken, or hit and woken: have its full body ready (from 60 m: a car
                // driven into it at speed is there in two seconds; grown when it wakes, it is
                // a long frame)
                if (d2 < 3600) prebuild.want(c.kind, 0, d2 < 625 ? WANT_URGENT : WANT_WHOLE);
                const want = lod;
                // standing on the ground as it is under the four wheels (once for each car, the first time it is shown: a
                // parked car does not move): tilted to the slope and at the height where no tyre is in the road
                let fit = c.fit;
                if (!fit) { const f = footprintOf(c.kind); fit = c.fit = newFit(); fitGround(game.world, f.hl, f.hw, c.x, c.z, c.rot, c.y, fit, 1, f.clear); }
                _fq.set(fit.qx, fit.qy, fit.qz, fit.qw);
                { const A = inst.A; A[0] = c.x; A[1] = fit.y; A[2] = c.z; A[3] = c.rot; A[4] = 0; A[5] = 0; }      // (round 23: carinst.js addFadedA reads them there)
                lod = inst.addFadedA(lf, c.kind, c.color, 0, 0, 0, 0, _fq);
                if (lod !== want) this.waiting++;
            }
        }
        inst.end(0, game.world.sky.dusk);
    }

    nearest(p, r) {
        let best = null, bd = r;
        this.near(p.x, p.z, r + 3, (c) => {
            const d = Math.hypot(c.x - p.x, c.z - p.z) - 1.0;
            if (d < bd) { bd = d; best = c; }
        });
        return best;
    }

    takeOver(c, game) {
        this.hide(c);
        const pre = game.takeStandby ? game.takeStandby(c) : null;        // (round 26: made ahead when it was the likeliest to be hit, game/collide.js)
        const car = game.spawnCar(c.kind, c.x, c.z, c.rot, { paint: c.color, finish: 'metallic', tint: 0.3 }, pre);
        car.npc = true;
        car.wokeAt = game.realTime;
        return car;
    }
}
