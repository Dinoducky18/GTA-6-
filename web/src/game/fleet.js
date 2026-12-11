// Vehicles waiting to be used: motorbikes at the dealers, a jet ski and a centre-console
// at the docks, a light aircraft and three fighter jets at the Airfield. They are free
// to take (test rides and rentals, no crime) and come back to their place after a while.

import { Bike, BIKE_NAMES } from '../vehicles/bike.js';
import { Boat, BOAT_TYPES } from '../vehicles/boat.js';
import { Plane, PLANE_TYPES } from '../vehicles/plane.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { MINI } from '../core/edition.js';

export class Fleet {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.slots = [];
        const C = this.world.content;
        // bikes in a row at the kerb by each dealer
        for (const s of C.spots.bikes) {
            const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
            // five to a dealer, a different five at each
            const first = C.spots.bikes.indexOf(s) * 5;
            // (the dealers of the counties keep three: s.count)
            [0, 1, 2, 3, 4].slice(0, MINI ? 2 : s.count || 5).map((j) => BIKE_NAMES[(first + j) % BIKE_NAMES.length]).forEach((name, i) => {
                const x = s.x + fx * (i - 2) * 1.9, z = s.z + fz * (i - 2) * 1.9;
                this.slots.push({ kind: 'bike', name, x, z, yaw: s.yaw + Math.PI / 2 * 0.9, make: () => new Bike(this.world, name) });
            });
            game.activities.addMarker('bike', s.x, s.z, 3.5, { name: s.name });
        }
        // boats: find water deep enough near each dock spot
        for (const s of C.spots.boats) {
            const p = this.findWater(s.x, s.z);
            if (!p) continue;
            if (this.world.plan.tidy && !this.openWater(p.x, p.z)) continue;      // (round 22, on a real map: no speedboat on a pond)
            const type = s.kind || 0;
            this.slots.push({ kind: 'boat', name: BOAT_TYPES[type].name, x: p.x, z: p.z, yaw: Math.PI, make: () => new Boat(this.world, type) });
        }
        // aircraft on the apron
        for (const s of C.spots.planes) {
            const type = s.kind || 0;
            this.slots.push({ kind: 'plane', name: PLANE_TYPES[type].name, x: s.x, z: s.z, yaw: s.yaw, make: () => new Plane(this.world, type) });
        }
        // (only those near the start are made now: with rentals in every county, the rest
        // are made as the player comes within NEAR of them and dropped again beyond FAR)
        let P = null; try { P = game.playerPos(); } catch (e) { P = null; }
        for (const sl of this.slots) if (!P || Math.hypot(P.x - sl.x, P.z - sl.z) < Fleet.NEAR) this.spawn(sl);
        this.timer = 0;
    }

    // (round 22) open water: deep here, and water most of the way round at 70 m (a river, a bay, a lake; not a pond or a basin)
    openWater(x, z) {
        const plan = this.world.plan;
        if (!(plan.heightAt(x, z) < -1.5)) return false;
        let n = 0; for (let a = 0; a < 8; a++) if (plan.heightAt(x + Math.cos(a * Math.PI / 4) * 70, z + Math.sin(a * Math.PI / 4) * 70) < -0.5) n++;
        if (n >= 5) return true;
        // Round 28: or moorings in a river, a basin or a slip: water that runs on for 250 m one way or another. The test
        // above (water all round at 70 m) took out every boat at New York's moorings, and the story's "Take a boat from
        // the moorings" found none there. A pond is still left out: its water does not run on.
        for (let a = 0; a < 16; a++) {
            const dx = Math.cos(a * Math.PI / 8), dz = Math.sin(a * Math.PI / 8);
            let d = 10;
            while (d <= 250 && plan.heightAt(x + dx * d, z + dz * d) < -0.5) d += 10;
            if (d > 250) return true;
        }
        return false;
    }
    findWater(x, z) {
        const plan = this.world.plan;
        for (let r = 0; r < 120; r += 6) {
            for (let a = 0; a < 12; a++) {
                const px = x + Math.cos(a * 0.52) * r, pz = z + Math.sin(a * 0.52) * r;
                if (plan.heightAt(px, pz) < -1.5 && plan.heightAt(px + 4, pz) < -1 && plan.heightAt(px - 4, pz) < -1 && plan.heightAt(px, pz + 4) < -1 && plan.heightAt(px, pz - 4) < -1) {
                    // not under the pier
                    const p = this.world.content.landmarks.pier;
                    if (p && Math.abs(px - p.x) < p.w / 2 + 4 && pz > p.z0 - 5 && pz < p.z1 + 5) continue;
                    return { x: px, z: pz };
                }
            }
        }
        return null;
    }

    spawn(sl) {
        const g = this.game;
        const v = sl.make();
        // (sbs-hd-vehicles: a slot can say the height it stands at: a helicopter on a roof)
        v.place(sl.x, Number.isFinite(sl.y) ? sl.y : this.world.groundAt(sl.x, sl.z), sl.z, sl.yaw);
        v.onCrash = (veh, impact, px, py, pz) => g.onCrash(veh, impact, px, py, pz);
        v.onProp = (col, speed, veh) => g.onProp(col, speed, veh);
        v.awake = false;
        v.rental = sl.rental !== false;        // (a slot can hold somebody's boat: taking it is theft)
        v.slot = sl;
        g.scene.add(v.group);
        g.vehicles.push(v);
        v.syncVisual(1, 0);
        sl.vehicle = v;
    }

    update(dt, game) {
        this.timer -= dt;
        if (this.timer > 0) return;
        this.timer = 2;
        // (round 28: at most one vehicle is made a check, 0.3 s apart while more are due: each is a model built at once, 5 to
        // 29 ms, and a drive into range of a dealer or the docks met several in one frame)
        let made = false;
        // (during a round on the shooting range the player's real place is where he comes back to)
        const P = game.range && game.range.active ? game.range.back : game.playerPos();
        for (const sl of this.slots) {
            const v = sl.vehicle;
            const away = Math.hypot(P.x - sl.x, P.z - sl.z);
            if (v && game.vehicles.includes(v)) {
                // left somewhere else: take it back when nobody is looking; standing in its
                // place far from the player: dropped until the player comes back
                const vp = v.group.position;
                const moved = Math.hypot(vp.x - sl.x, vp.z - sl.z) > 15;
                if (moved && game.vehicle !== v && away > 220 && vp.distanceTo(P) > 220) { game.removeVehicle(v); sl.vehicle = null; }
                else if (!moved && game.vehicle !== v && away > Fleet.FAR) { game.removeVehicle(v); sl.vehicle = null; }
            } else if (!sl.pending && away > 220 && away < Fleet.NEAR) {
                if (made) { this.timer = 0.3; continue; }
                this.spawn(sl); made = true;
            }
        }
    }

    blips(out) {
        for (const sl of this.slots) {
            if (sl.kind === 'bike' || sl.hidden || sl.failed) continue;
            out.push({ x: sl.x, z: sl.z, color: sl.kind === 'boat' ? '#2ad8c8' : '#f0f0ff', size: 3.5, cat: 'dealer', icon: sl.kind === 'boat' ? 'boat' : sl.kind === 'car' ? 'car' : 'plane', label: sl.label || (sl.kind === 'boat' ? 'Boat' : sl.kind === 'heli' ? 'Helicopter' : 'Aircraft'), kind: 'free to take' });
        }
    }
}

// (metres from the player: a rental is made within NEAR of its place and dropped beyond FAR)
Fleet.NEAR = 1500;
Fleet.FAR = 2200;
// (the Mini edition: the whole island is within 1.5 km, so the rentals are made only near the player, and two bikes to a dealer)
if (MINI) { Fleet.NEAR = 350; Fleet.FAR = 500; }

void ROAD_BY_ID;
