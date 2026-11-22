// Parked cars along the kerbs and in driveways: instanced and static until someone
// takes one (a crime unless it is yours), when it becomes a full physics car. The
// island's generator names a kind of car for each space; here each becomes one of the
// models of that kind (carprofiles.js), drawn at three levels of detail by distance.

import { CarInstancer } from '../vehicles/carinst.js';
import { VARIANTS, SERVICE, PROFILES } from '../vehicles/carprofiles.js';
import { prebuild } from '../vehicles/carprebuild.js';

const BUCKET = 48;
export const PARKED_NEAR = { low: [9, 40, 3, 80], medium: [12, 60, 5, 120], high: [15, 75, 8, 150], ultra: [18, 95, 12, 180] };

export class Parked {
    constructor(game) {
        this.game = game;
        const list = game.world.content.parked;
        this.list = list;
        this.builtRadius = Math.min(170, game.quality.propRadius * 0.7 + 30);
        this.radius = this.builtRadius;
        this.inst = new CarInstancer(game.scene, { caps: [8, 64, 220], wheelCaps: [48, 700], impostors: 600, dynamic: false, physical: game.quality.name !== 'low', wear: game.quality.name !== 'low' });
        this.buckets = new Map();
        const cols = game.world.colliders;
        list.forEach((c, i) => {
            // the model: the same one every time for the same place
            const v = VARIANTS[c.kind];
            if (v) { const h = Math.abs(Math.floor(c.x * 7.3 + c.z * 3.1 + i * 13)); c.kind = v[h % v.length]; }
            const key = Math.floor(c.x / BUCKET) * 4096 + Math.floor(c.z / BUCKET);
            let b = this.buckets.get(key);
            if (!b) this.buckets.set(key, b = []);
            b.push(c);
            // solid until something hits them hard enough to move them
            const S = PROFILES[c.kind];
            c.col = cols.addOBB(c.x, c.z, S.L / 2 - 0.05, S.W / 2 - 0.05, Math.PI / 2 - c.rot, c.y, c.y + S.H, { parked: c });
        });
        this.lastX = 1e9; this.lastZ = 1e9; this.dirty = true; this.lastNight = -1;
        // ask now for the far and mid bodies of every model that can turn up (they are grown off the main
        // thread: carprebuild.js), the far ones first; game.init waits for the far ones
        const all = [...new Set([...Object.values(VARIANTS).flat(), ...SERVICE, 'police', 'taxi'])];
        for (const k of all) prebuild.want(k, 2);
        for (const k of all) prebuild.want(k, 1);
        this.waiting = 0;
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
    // there are removed for good.
    clearAround(x, z, r) {
        for (const c of this.list) {
            if (c.taken || Math.abs(c.x - x) > r + 4 || Math.abs(c.z - z) > r + 4) continue;
            if (Math.hypot(c.x - x, c.z - z) > r + 2.5) continue;
            this.hide(c);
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
        const [r0, r1, max0, rFar] = PARKED_NEAR[game.quality.name] || PARKED_NEAR.high;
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
                let lod = inst.lodFor(d2, r0, r1, near < max0, rFar);
                if (lod === 0) near++;
                if (d2 < 400) prebuild.want(c.kind, 0, { whole: true });       // it may be taken: have its full body ready
                const want = lod;
                while (!inst.add(c.kind, lod, c.x, c.y, c.z, c.rot, c.color, 0, 0, 0, 0) && lod < 3) lod++;
                if (lod !== want) this.waiting++;
            }
        }
        inst.end(0, game.world.sky.dusk);
    }

    nearest(p, r) {
        let best = null, bd = r;
        for (const c of this.list) {
            if (c.taken) continue;
            const dx = c.x - p.x, dz = c.z - p.z;
            if (Math.abs(dx) > r + 3 || Math.abs(dz) > r + 3) continue;
            const d = Math.hypot(dx, dz) - 1.0;
            if (d < bd) { bd = d; best = c; }
        }
        return best;
    }

    takeOver(c, game) {
        this.hide(c);
        const car = game.spawnCar(c.kind, c.x, c.z, c.rot, { paint: c.color, finish: 'metallic', tint: 0.3 });
        car.npc = true;
        car.wokeAt = game.realTime;
        return car;
    }
}
