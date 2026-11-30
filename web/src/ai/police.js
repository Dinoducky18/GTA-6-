// The police: crimes seen by someone raise the wanted level (one to five stars). Patrol
// cars join the chase, more come from out of sight; they drive real physics cars,
// follow the streets when they cannot see you and come straight at you when they can.
// Break their line of sight long enough and they give up, a star at a time. Stop next to
// one and you are busted. Gunfire that is heard brings a star, shooting a person two,
// shooting at the police three or more; from three stars on, with guns involved, the
// officers get out and shoot back (see officers.js) and nobody is let off with a fine.

import { MINI, MINI_CAPS } from '../core/edition.js';
import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/rng.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { pinBody, isBuilt } from '../vehicles/carbody.js';

const UNITS = [0, 2, 3, 4, 6, 8];
const _fwd = new THREE.Vector3();

export class Police {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.net = game.net;
        // the patrol car is spawned in one frame when a star is earned: its full body is grown
        // now, off the main thread, and kept (vehicles/carbody.js pinBody)
        pinBody('police');
        prebuild.want('police', 0, { whole: true });
        this.wanted = 0;
        this.units = [];
        this.seenTimer = 0;
        this.seen = false;
        this.lastSeen = new THREE.Vector3();
        this.spawnTimer = 0;
        this.bustTimer = 0;
        this.chaseTime = 0;
        this.cooldown = 0;
        // HEAT (round 12, game/heat.js sets it each second): the heat of the county the player
        // is in, 0 to 1. More heat: patrol cars come sooner, one more at Lockdown, and they
        // search longer before a star is lost.
        this.heatK = 0;
    }

    // HEAT (round 12): is the patrol car's full body ready to be spawned in one frame? (asks for it if not)
    prebuilt() {
        pinBody('police');
        prebuild.want('police', 0, { whole: true, urgent: true });
        return isBuilt('police', 0);
    }
    // HEAT (round 12): patrol cars allowed in a chase at this wanted level
    unitCap() { return UNITS[this.wanted] + (this.heatK >= 0.75 && this.wanted > 0 ? 1 : 0); }

    witnesses(pos) {
        let n = 0;
        if (this.game.peds) this.game.peds.forNear(pos.x, pos.z, 30, () => n++);
        if (this.game.traffic) for (const a of this.game.traffic.agents) if ((a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < 35 * 35) n++;
        return n;
    }
    policeNear(pos, r) {
        for (const u of this.units) if (u.car.group.position.distanceTo(pos) < r) return true;
        if (this.game.traffic) for (const a of this.game.traffic.agents) if (a.kind === 'police' && (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < r * r) return true;
        return false;
    }

    crime(type, pos) {
        const g = this.game;
        // one incident with a patrol car counts once: contacts are resolved 120 times a
        // second, and a shunt lasts several of them
        if (type === 'cop') {
            if (this.copCooldown > 0) return;
            this.copCooldown = 5;
        }
        let add = 0, floor = 0;
        const gun = type === 'shots' || type === 'shootped' || type === 'shootcop';
        if (type === 'shots') floor = 1;
        else if (type === 'shootped') {
            // a person shot: two stars at once, and one more for every third after that (up to four)
            floor = 2;
            this.pedShots = (this.pedShots || 0) + 1;
            if (this.wanted >= 2 && this.wanted < 4 && this.pedShots % 3 === 0) add = 1;
        } else if (type === 'shootcop') {
            // an officer or a patrol car shot: three stars, and one more for each new incident
            floor = 3;
            if (this.wanted >= 3 && !(this.copShot > 0)) add = 1;
            this.copShot = 8;
        } else if (type === 'theft') add = this.witnesses(pos) > 0 || this.policeNear(pos, 70) ? 1 : 0;
        else if (type === 'carjack') add = 1;
        else if (type === 'ped') add = 1;
        else if (type === 'cop') add = 1;
        else if (type === 'speeding') add = this.wanted === 0 ? 1 : 0;
        if (gun && (floor > this.wanted || add || this.wanted > 0)) { this.gunCrime = true; this.lastSeen.copy(pos); this.seenTimer = 0; }
        if (!add && floor <= this.wanted) return;
        const before = this.wanted;
        if (before === 0) this.chaseTime = 0;      // a new chase
        this.wanted = Math.min(5, Math.max(this.wanted + (type === 'theft' && this.wanted > 0 ? 0 : add), floor, 1));
        this.lastSeen.copy(pos);
        this.seenTimer = 0;
        if (this.wanted > before) {
            g.ui.message(this.wanted === 1 ? 'The police have been called' : `Wanted level ${this.wanted}`, 2.5);
            if (g.audio) g.audio.alert();
        }
    }

    // A crime reported by the crime system (crime/crimes.js), which has worked out for
    // itself who saw it: at least `floor` stars, or `add` more than there are.
    raise(add, floor, pos, gun = false) {
        const g = this.game, before = this.wanted;
        if (gun) this.gunCrime = true;
        if (!add && floor <= this.wanted) { if (this.wanted > 0) { this.lastSeen.copy(pos); this.seenTimer = Math.min(this.seenTimer, 2); } return; }
        this.wanted = Math.min(5, Math.max(this.wanted + add, floor, 1));
        this.lastSeen.copy(pos);
        this.seenTimer = 0;
        if (this.wanted > before) {
            g.ui.message(before === 0 ? 'The police have been called' : `Wanted level ${this.wanted}`, 2.5);
            if (g.audio) g.audio.alert();
        }
    }

    // A shot was fired at pos and carries noise metres: a crime if someone hears it
    // (people on the street, drivers, the police themselves).
    shotsFired(pos, noise) {
        let heard = this.policeNear(pos, noise * 1.3);
        const g = this.game;
        if (!heard && g.peds) { const r2 = noise * noise; for (const p of g.peds.list) if (p.mode !== 'dead' && (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < r2) { heard = true; break; } }
        if (!heard && g.traffic) { const r2 = noise * noise * 0.36; for (const a of g.traffic.agents) if ((a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 < r2) { heard = true; break; } }
        if (heard) this.crime('shots', pos);
        return heard;
    }

    searchCircle() {
        if (this.wanted === 0 || this.seenTimer < 1.5) return null;
        return { x: this.lastSeen.x, z: this.lastSeen.z, r: 50 + 30 * this.wanted };
    }

    update(dt, game) {
        const P = game.playerPos();
        const pv = game.mode === 'drive' && game.vehicle ? game.vehicle.vel : game.player.vel;
        this.cooldown = Math.max(0, this.cooldown - dt);
        this.copCooldown = Math.max(0, (this.copCooldown || 0) - dt);
        this.copShot = Math.max(0, (this.copShot || 0) - dt);
        // speeding past a patrol car
        if (this.wanted === 0 && game.mode === 'drive' && game.vehicle && game.vehicle.speed > 33 && game.traffic) {
            for (const a of game.traffic.agents) if (a.kind === 'police' && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 30 * 30) { this.crime('speeding', P); break; }
        }
        if (this.wanted === 0) {
            this.gunCrime = false; this.pedShots = 0; this.chaseTime = 0;
            for (let i = this.units.length - 1; i >= 0; i--) this.retire(i, P);
            game.ui.setStars(0, false);
            return;
        }
        this.chaseTime += dt;
        // patrol cars nearby join in
        if (game.traffic) {
            for (const a of game.traffic.agents.slice()) {
                if (a.kind !== 'police') continue;
                if ((a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 110 * 110 && this.active() < this.unitCap()) {
                    const car = game.traffic.toPhysics(a, game);
                    this.addUnit(car);
                }
            }
        }
        // more from out of sight
        this.spawnTimer -= dt;
        if (this.active() < this.unitCap() && this.spawnTimer <= 0) {
            this.spawnTimer = 3.5 * (1 - 0.45 * this.heatK);      // (HEAT: sooner where the heat is high)
            this.spawnUnit(P);
        }
        // GETAWAY FIX (round 9, game/crew4/steps.js sets pursuitCap on a crew heist's escape):
        // only the nearest `pursuitCap` patrol cars chase; the others search round where the
        // player was last seen, slower, and do not count as seeing the player
        const cap = this.pursuitCap;
        if (cap > 0) {
            const order = this._order || (this._order = []);
            order.length = 0;
            for (const u of this.units) { u.pursue = true; if (!u.hold && !u.empty && !u.block) { u._d = u.car.group.position.distanceTo(P); order.push(u); } }
            if (order.length > cap) { order.sort((a, b) => a._d - b._d); for (let i = cap; i < order.length; i++) order[i].pursue = false; }
            this.chasing = Math.min(cap, order.length);
        } else { for (const u of this.units) u.pursue = true; this.chasing = this.units.length; }
        // who can see the player
        this.seen = false;
        for (const u of this.units) {
            const c = u.car.group.position;
            const d = c.distanceTo(P);
            u.sees = false;
            if (d < 170 && u.pursue) {
                const O = game.ordnance;      // (smoke and tear gas hide the player: game/ordnance.js)
                const blocked = this.world.colliders.raycast(c.x, c.y + 1.2, c.z, P.x, P.y + 1.0, P.z, 2.5) < 1 || !!(O && O.clouds.length && O.blocks(c.x, c.y + 1.2, c.z, P.x, P.y + 1.0, P.z));
                // (do they know it is him? what they were told to look for is in crime/response.js)
                u.sees = !blocked && (!game.crimes || game.crimes.response.recognise(u, d));
                if (u.sees) this.seen = true;
            }
        }
        if (this.seen) { this.seenTimer = 0; this.lastSeen.copy(P); }
        else {
            this.seenTimer += dt;
            const need = 6 + this.wanted * 3 + 5 * this.heatK;      // (HEAT: they search longer)
            if (this.seenTimer > need) {
                this.wanted--;
                this.seenTimer = this.wanted > 0 ? 1.6 : 0;
                if (this.wanted === 0) { game.ui.big('LOST THEM', 2.5); game.money += 0; }
                else game.ui.message(`Wanted level ${this.wanted}`, 2);
            }
        }
        // escalation over a long chase
        if (this.seen && this.chaseTime > 50 * this.wanted && this.wanted < 3) { this.wanted++; this.chaseTime = 0; }
        // drive the units
        for (let i = this.units.length - 1; i >= 0; i--) {
            const u = this.units[i];
            if (u.car.group.position.distanceTo(P) > 450) { this.retire(i, P); continue; }
            this.driveUnit(u, dt, P, pv);
        }
        // busted: stopped next to a police car that can see you
        const slow = game.mode === 'foot' ? game.player.speed < 3 : game.vehicle && game.vehicle.speed < 2;
        let near = false;
        for (const u of this.units) if (u.sees && u.car.group.position.distanceTo(P) < 9 && u.car.speed < 4) near = true;
        // (GETAWAY FIX: a passenger in the crew's car while the AI drives the escape is not busted at a jam)
        const crewRide = this.pursuitCap > 0 && game.four && game.four.getaway && game.four.getaway.aiDrives && game.vehicle === game.four.getaway.car;
        if (slow && near && !(this.gunCrime && this.wanted >= 3) && !crewRide) {
            this.bustTimer += dt;
            game.ui.hint(`Busted in ${Math.max(0, 3 - this.bustTimer).toFixed(1)}... drive off!`);
            if (this.bustTimer > 3) this.bust(game);
        } else this.bustTimer = Math.max(0, this.bustTimer - dt * 2);
        game.ui.setStars(this.wanted, this.seen);
    }

    // Patrol cars still crewed (a car whose officers are all down is out of the chase).
    active() { let n = 0; for (const u of this.units) if (!u.empty) n++; return n; }

    addUnit(car) {
        car.siren = true;
        car.lightsOn = true;
        car.npc = true;
        car.policeCar = true;
        this.units.push({ car, path: null, pathTimer: 0, wp: 0, stuck: 0, reverse: 0, sees: false, hold: false, empty: false, crew: 0, again: 0 });
    }

    spawnUnit(P) {
        if (MINI && this.units.length >= MINI_CAPS.police) return null;      // (round 15: two police cars at most in the Mini edition)
        const g = this.game;
        // (the patrol car's full body is grown off the main thread: until it is there, the unit comes a little later)
        pinBody('police');
        prebuild.want('police', 0, { whole: true, urgent: true });
        if (!isBuilt('police', 0)) return;
        const camF = new THREE.Vector3();
        g.camera.getWorldDirection(camF);
        for (let k = 0; k < 10; k++) {
            const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 90;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            if (Math.cos(a) * camF.x + Math.sin(a) * camF.z > 0.5) continue;
            const nr = this.world.plan.nearestRoad(x, z, 60);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            // face the player along the road
            const toP = Math.atan2(P.x - s.x, P.z - s.z);
            let yaw = s.yaw;
            if (Math.abs(wrapAngle(toP - yaw)) > Math.PI / 2) yaw = wrapAngle(yaw + Math.PI);
            const car = g.spawnCar('police', s.x, s.z, yaw, { paint: 0x111111, finish: 'gloss', tint: 0.6 });
            this.addUnit(car);
            return;
        }
    }

    retire(i, P) {
        const u = this.units[i];
        const d = u.car.group.position.distanceTo(P);
        u.car.siren = false;
        if (d > 120 || this.wanted === 0) {
            if (d > 90 && this.game.vehicle !== u.car) { this.game.removeVehicle(u.car); this.units.splice(i, 1); return; }
            // drive off slowly
            u.car.controls.throttle = 0.3; u.car.controls.brake = 0; u.car.controls.steer = 0;
        }
        if (this.wanted === 0 && d > 90) { this.game.removeVehicle(u.car); this.units.splice(i, 1); }
    }

    driveUnit(u, dt, P, pv) {
        const car = u.car;
        if (this.game.vehicle === car) return;   // the player took it
        const c = car.group.position;
        const dist = c.distanceTo(P);
        // the officers are out of the car (or will not be coming back to it): it stays put
        if (u.hold || u.empty) {
            car.controls.throttle = 0; car.controls.brake = 1; car.controls.handbrake = 1; car.controls.steer = 0;
            if (u.empty) car.siren = false;
            return;
        }
        const lead = Math.min(1.5, dist / 30);
        let tx = P.x + pv.x * lead, tz = P.z + pv.z * lead;
        // (GETAWAY FIX: a car beyond the chase cap searches round the last place the player was seen)
        const searching = u.pursue === false;
        if (searching) { const k = (u.sk ??= Math.floor(Math.random() * 4)), L = this.lastSeen; tx = L.x + (k & 1 ? 40 : -40); tz = L.z + (k & 2 ? 40 : -40); }
        let gx = tx, gz = tz;
        if (!u.sees || dist > 140) {
            u.pathTimer -= dt;
            if (!u.path || u.pathTimer <= 0) {
                u.pathTimer = 2.5;
                const a = this.net.nearestNode(c.x, c.z), b = this.net.nearestNode(tx, tz);
                u.path = this.net.route(a, b);
                u.wp = u.path && u.path.length > 1 ? 1 : 0;
            }
            if (u.path && u.wp < u.path.length) {
                const n = this.net.nodes[u.path[u.wp]];
                gx = n.x; gz = n.z;
                if (Math.hypot(n.x - c.x, n.z - c.z) < 14) u.wp++;
            }
        }
        const yaw = car.yaw;
        const want = Math.atan2(gx - c.x, gz - c.z);
        let err = wrapAngle(want - yaw);
        // avoid walls ahead
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const look = 10 + car.speed * 0.6;
        const cols = this.world.colliders;
        const probe = (ang) => cols.raycast(c.x, c.y + 0.6, c.z, c.x + Math.sin(yaw + ang) * look, c.y + 0.6, c.z + Math.cos(yaw + ang) * look, 1.0);
        const fwdHit = probe(0);
        if (fwdHit < 1) {
            const l = probe(0.45), r = probe(-0.45);
            err += l > r ? 0.6 : -0.6;
        }
        void fx; void fz;
        const ctl = car.controls;
        const reversing = u.reverse > 0;
        if (reversing) {
            // backing off whatever stopped it: briefly, and only while the way behind is clear
            u.reverse -= dt;
            if (!this.clearBehind(car)) u.reverse = 0;
            ctl.throttle = 0; ctl.brake = 1; ctl.steer = clamp(err * 1.5, -1, 1); ctl.handbrake = 0;
            if (u.reverse <= 0) { u.pathTimer = 0; u.path = null; }       // then another way
            return;
        }
        ctl.steer = clamp(-err * 2.2, -1, 1);
        let vDes = 34 * (1 - Math.min(Math.abs(err), 1.3) / 1.6) + 5;
        if (searching) vDes = Math.min(vDes, 16);      // (GETAWAY FIX: searching, not chasing)
        if (dist < 20 && u.sees) vDes = Math.max(8, Math.hypot(pv.x, pv.z) + 6);
        // a gunfight: pull up at a distance instead of ramming, so the officers can get out
        if (this.gunCrime && this.wanted >= 3 && u.sees && dist < 38 && Math.hypot(pv.x, pv.z) < 9) vDes = 0;
        // smoke and tear gas ahead (game/ordnance.js): the cars and the van stop at its edge
        const O = this.game.ordnance;
        if (O && O.clouds.length) { const cp = car.group.position; if (O.cloudAt(cp.x + Math.sin(car.yaw || 0) * 6, cp.z + Math.cos(car.yaw || 0) * 6, 3)) vDes = 0; }
        const v = car.forwardSpeed();
        ctl.throttle = v < vDes ? 1 : 0;
        ctl.brake = v > vDes + 3 ? clamp((v - vDes) / 6, 0, 1) : 0;
        ctl.handbrake = Math.abs(err) > 1.3 && car.speed > 12 ? 1 : 0;
        // stuck against something: back off a little if the way behind is clear (not over and
        // over again: after the third time in half a minute, one out of sight is put on the
        // nearest road a little way off, facing the player; one in sight goes another way)
        if (car.speed < 1.0 && ctl.throttle > 0) {
            u.stuck += dt;
            if (u.stuck > 2.2) {
                u.stuck = 0;
                const now = this.game.realTime;
                if (now - (u.stuckAt || -1e9) > 30) u.stuckN = 0;
                u.stuckAt = now; u.stuckN = (u.stuckN || 0) + 1;
                if (u.stuckN >= 3 && this.reposition(u, P)) u.stuckN = 0;
                else if (this.clearBehind(car)) u.reverse = 1.0;
                else { u.pathTimer = 0; u.path = null; }
            }
        } else u.stuck = 0;
    }

    // nothing within 5 m behind the car (walls, cars)
    clearBehind(car) {
        const c = car.group.position, yaw = car.yaw;
        const bx = c.x - Math.sin(yaw) * ((car.hl || 2.3) + 5), bz = c.z - Math.cos(yaw) * ((car.hl || 2.3) + 5);
        if (this.world.colliders.raycast(c.x, c.y + 0.6, c.z, bx, c.y + 0.6, bz, 1.0) < 1) return false;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        for (const v of this.game.vehicles) {
            if (v === car) continue;
            const p = v.group.position, dx = p.x - c.x, dz = p.z - c.z, ahead = dx * fx + dz * fz;
            if (ahead < 0 && ahead > -((car.hl || 2.3) + (v.hl || 2.3) + 5) && Math.abs(-dx * fz + dz * fx) < 2.2) return false;
        }
        return true;
    }

    // A patrol car hopelessly stuck where the player cannot see it: put on the nearest road
    // a little way off, facing the player. Returns true if it was moved.
    reposition(u, P) {
        const g = this.game, car = u.car, c = car.group.position;
        const cam = g.camera.position;
        g.camera.getWorldDirection(_fwd);
        const dx = c.x - cam.x, dz = c.z - cam.z, d = Math.hypot(dx, dz);
        if (d < 60 && dx * _fwd.x + dz * _fwd.z > -0.2 * d) return false;          // in sight
        const nr = this.world.plan.nearestRoad(c.x + (P.x - c.x) * 0.15, c.z + (P.z - c.z) * 0.15, 80);
        if (!nr) return false;
        const s = g.laneSpot(nr.edge, nr.t);
        let yaw = s.yaw;
        if (Math.abs(wrapAngle(Math.atan2(P.x - s.x, P.z - s.z) - yaw)) > Math.PI / 2) yaw = wrapAngle(yaw + Math.PI);
        car.place(s.x, this.world.groundAt(s.x, s.z), s.z, yaw);
        u.path = null; u.pathTimer = 0; u.reverse = 0;
        return true;
    }

    bust(game) {
        const fine = Math.min(1500, Math.round(game.money * 0.1));
        game.money -= fine;
        game.ui.big('BUSTED', 3);
        game.ui.message(`Fined $${fine}. The police let you go with a warning.`, 4);
        this.wanted = 0;
        this.gunCrime = false;
        this.bustTimer = 0;
        this.seenTimer = 0;
        for (const u of this.units) { u.car.siren = false; u.car.controls.throttle = 0; u.car.controls.brake = 1; }
    }

    blips(out) {
        for (const u of this.units) {
            const p = u.car.group.position;
            out.push({ x: p.x, z: p.z, color: Math.floor(this.game.realTime * 4) % 2 ? '#3a7bff' : '#ff3a3a', size: 4, cat: 'police', label: 'Police', kind: 'patrol car' });
        }
    }
    legend() { return this.wanted ? '<span style="color:#3a7bff">&#9679;</span> police &nbsp; ' : ''; }
}
