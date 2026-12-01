// The final heist's helicopter getaway (sbs-hd-vehicles), the hook story/steps_c1.js calls:
//
//   game.heliGetaway.start({ from: { x, z }, to, mission, done(ok) })   true when it started
//
//   1. board    a helicopter is waiting on open ground near the vault (a marker and the waypoint): get in
//   2. pickup   the rest of the crew wait on a roof 250-700 m away: land on it (within 14 m of the marker,
//               slow, on the skids) and they climb in
//   3. escape   the police know: four stars and their helicopter comes after you (it follows aircraft:
//               crime/response.js); lose it: out of its sight for 12 seconds and more than 350 m away, or
//               the stars run out. Then done(true). The helicopter wrecked: done(false).
//
// When the mission moves on without it (the tests' auto, an abort, a failed mission) everything it
// made is taken away again. The finale's board offers "By helicopter" once this exists (finale/index.js).

import * as THREE from 'three';
import { Heli } from '../../vehicles/heli.js';
import { makeCrowd, setLook, lookDirty } from '../characters.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _Y = new THREE.Vector3(0, 1, 0);
const LOOKS = [{ skin: 0xc68c64, shirt: 0x051a53, pants: 0x1d2a44, hair: 0x111111 }, { skin: 0x8d5524, shirt: 0x00abeb, pants: 0x222222, hair: 0x0a0a0a }, { skin: 0xf1c27d, shirt: 0xffc837, pants: 0x2b2b3a, hair: 0x5a3a1a }];

export class HeliGetaway {
    constructor(game, AS) {
        this.game = game; this.AS = AS;
        this.phase = 'off';
        this.heli = null; this.crew = null; this.marker = null;
        this.stats = { started: 0, boarded: 0, picked: 0, escaped: 0, failed: 0, cleaned: 0 };
    }
    get active() { return this.phase !== 'off'; }

    start(o = {}) {
        const g = this.game, AS = this.AS;
        if (this.active) this.cleanup();
        const from = o.from || g.playerPos();
        // a helicopter on open ground near the vault (the street itself if nothing is clear)
        const spot = AS.findOpen(from.x, from.z, 160, 8) || AS.findOpen(from.x, from.z, 320, 6);
        if (!spot) return false;
        const h = AS.hookHeli(new Heli(g.world, 0));
        h.place(spot.x, spot.y, spot.z, Math.atan2(from.x - spot.x, from.z - spot.z) + Math.PI);
        h.onCrash = (veh, impact, px, py, pz) => g.onCrash(veh, impact, px, py, pz);
        h.rental = true; h.mission = true; h.awake = true;
        g.scene.add(h.group); g.vehicles.push(h);
        h.syncVisual(1, 0);
        this.heli = h;
        this.opts = o; this.done = o.done || (() => {});
        this.mission = o.mission || null;
        this.missionStep = g.missions && g.missions.current ? g.missions.current.o : null;
        this.phase = 'board'; this.t = 0; this.boardT = 0; this.lostT = 0;
        this.showMarker(spot.x, spot.y, spot.z, 4);
        if (g.nav) g.nav.setWaypoint(spot.x, spot.z, 'The helicopter', { quiet: true });
        g.ui.message('The helicopter is waiting: get in (F)', 4);
        this.stats.started++;
        return true;
    }

    // The mission went on without the getaway (auto, abort, failed): tidy up.
    stale() {
        const M = this.game.missions;
        if (!this.missionStep) return false;
        return !M || !M.current || M.current.o !== this.missionStep;
    }

    update(dt) {
        if (!this.active) return;
        const g = this.game, h = this.heli;
        this.t += dt;
        if (this.stale()) { this.cleanup(); return; }
        if (!h || h.crashed > 0) { this.finish(false, 'The helicopter went down'); return; }
        const inIt = g.mode === 'drive' && g.vehicle === h;
        if (this.phase === 'board') {
            if (inIt) this.toPickup();
        } else if (this.phase === 'pickup') {
            const R = this.roof;
            const d = Math.hypot(h.pos.x - R.x, h.pos.z - R.z);
            if (inIt && h.onGround && d < 14 && h.speed < 3 && h.surface !== 'water') {
                this.boardT += dt;
                g.ui.hint(`The crew are climbing in... ${Math.max(0, 2.5 - this.boardT).toFixed(1)}`);
                if (this.boardT > 2.5) this.toEscape();
            } else { this.boardT = 0; if (d < 60 && inIt && this.t % 3 < dt) g.ui.message('Land on the roof by the crew', 2); }
            this.animCrew(dt);
        } else if (this.phase === 'escape') {
            const pol = g.police, Rr = g.crimes && g.crimes.response, ph = Rr && Rr.heli;
            const P = g.playerPos();
            const far = !ph || Math.hypot(ph.x - P.x, ph.y - P.y, ph.z - P.z) > 350;
            if (ph && !ph.sees && far) this.lostT += dt; else if (ph && ph.sees) this.lostT = Math.max(0, this.lostT - dt * 2);
            if (this.t > 3 && (this.lostT > 12 || (pol && pol.wanted === 0))) this.finish(true);
            else if (this.t % 4 < dt) g.ui.hint(ph ? `Lose the police helicopter: ${Math.round(Math.hypot(ph.x - P.x, ph.z - P.z))} m behind${this.lostT > 0 ? `, out of sight ${Math.round(this.lostT)} s` : ''}` : 'Lose the police');
        }
    }

    toPickup() {
        const g = this.game, AS = this.AS, h = this.heli;
        // a roof 250-700 m away, towards the drop if there is one
        const to = this.opts.to, ang = to ? Math.atan2(to.x - h.pos.x, to.z - h.pos.z) : Math.random() * Math.PI * 2;
        let roof = null;
        for (const dist of [420, 300, 600, 250, 700]) {
            for (let k = 0; k < 6 && !roof; k++) {
                const a = ang + k * 1.05;
                roof = AS.findRoof(h.pos.x + Math.sin(a) * dist, h.pos.z + Math.cos(a) * dist, 160, 10, 120, 12);
            }
            if (roof) break;
        }
        if (roof) AS.makeWalkable(roof);
        else {
            // no roof built round here: the crew wait on open ground instead
            const o = AS.findOpen(h.pos.x + Math.sin(ang) * 400, h.pos.z + Math.cos(ang) * 400, 300, 10);
            roof = o || { x: h.pos.x + Math.sin(ang) * 300, z: h.pos.z + Math.cos(ang) * 300, y: g.world.groundAt(h.pos.x + Math.sin(ang) * 300, h.pos.z + Math.cos(ang) * 300) };
        }
        this.roof = { x: roof.x, z: roof.z, y: roof.y, onRoof: !!roof.col };
        if (this.AS.roofs.length) for (const r of this.AS.roofs) if (r.col === roof.col) r.keep = true;
        this.showCrew();
        this.showMarker(roof.x, roof.y, roof.z, 7);
        if (g.nav) g.nav.setWaypoint(roof.x, roof.z, 'The crew', { quiet: true });
        g.ui.message(this.roof.onRoof ? 'Pick the crew up from the roof (land by them)' : 'Pick the crew up (land by them)', 4);
        this.phase = 'pickup'; this.t = 0; this.stats.boarded++;
    }

    toEscape() {
        const g = this.game, pol = g.police, R = g.crimes && g.crimes.response;
        if (this.crew) this.crew.visible = false;
        if (this.marker) this.marker.visible = false;
        for (const r of this.AS.roofs) r.keep = false;
        if (g.nav) g.nav.clear('player');
        if (pol) { pol.wanted = Math.max(pol.wanted, 4); pol.gunCrime = true; pol.seenTimer = 0; if (pol.lastSeen) pol.lastSeen.copy(g.playerPos()); }
        if (R) R.setHelicopter('on');
        g.ui.big('LOSE THE POLICE', 2.5);
        g.ui.message('The crew are aboard. The police helicopter is coming: lose it', 4);
        this.phase = 'escape'; this.t = 0; this.lostT = 0; this.stats.picked++;
    }

    finish(ok, why = '') {
        const g = this.game, R = g.crimes && g.crimes.response, pol = g.police;
        if (ok) {
            this.stats.escaped++;
            if (pol) { pol.wanted = 0; pol.gunCrime = false; }
            g.ui.big('GOT AWAY', 2.5);
        } else { this.stats.failed++; if (why) g.ui.message(why, 3); }
        if (R) R.setHelicopter('auto');
        const done = this.done;
        this.cleanup(true);
        try { done(ok); } catch (e) { console.error(e); }
    }

    cleanup(quiet = false) {
        if (!quiet) this.stats.cleaned++;
        const g = this.game;
        if (this.crew) { this.crew.visible = false; }
        if (this.marker) this.marker.visible = false;
        for (const r of this.AS.roofs) r.keep = false;
        const R = g.crimes && g.crimes.response;
        if (R && this.phase === 'escape' && !quiet) R.setHelicopter('auto');
        // (the helicopter stays where it is, like any other: the fleet's clean-up takes it when nobody is near)
        if (this.heli) { this.heli.mission = false; this.heli.getaway = false; }
        if (g.nav && this.phase !== 'escape' && this.phase !== 'off') g.nav.clear('player');
        this.heli = null; this.phase = 'off'; this.missionStep = null;
    }

    showMarker(x, y, z, r) {
        if (!this.marker) {
            const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
            this.marker = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffc837, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
            this.marker.frustumCulled = false; this.marker.name = 'getaway marker';
            this.game.scene.add(this.marker);
        }
        this.marker.position.set(x, y, z); this.marker.scale.set(r, 40, r); this.marker.visible = true;
    }

    showCrew() {
        if (!this.crew) {
            this.crew = makeCrowd(3); this.crew.count = 3; this.crew.frustumCulled = false; this.crew.name = 'getaway crew';
            for (let i = 0; i < 3; i++) setLook(this.crew, i, LOOKS[i]);
            lookDirty(this.crew);
            this.game.scene.add(this.crew);
        }
        this.crew.visible = true; this.wave = 0;
        this.animCrew(0);
    }
    animCrew(dt) {
        if (!this.crew || !this.crew.visible) return;
        this.wave += dt;
        const R = this.roof;
        for (let i = 0; i < 3; i++) {
            const a = i * 2.1 + 0.4;
            _p.set(R.x + Math.cos(a) * 5, R.y, R.z + Math.sin(a) * 5);
            _q.setFromAxisAngle(_Y, Math.atan2(R.x - _p.x, R.z - _p.z) + Math.sin(this.wave * 2 + i) * 0.2);
            _m.compose(_p, _q, _s);
            this.crew.setMatrixAt(i, _m);
        }
        this.crew.instanceMatrix.needsUpdate = true;
    }
}
