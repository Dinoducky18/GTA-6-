// The flight scenes (round 22): a short departure at the flight point (the helicopter or the aircraft the
// city has leaves the ground) and a short arrival (it comes down, and the character stands at the flight point).
//
//   scene.play({ kind: 'depart' | 'arrive', point: { x, z }, craft: 'heli' | 'jet', title, sub, done })
// It runs as the game's modal (the world is drawn, nobody can move), with a camera of its own (game.debugCam),
// a strip of words at the bottom, and it can be skipped: Enter, Space, E, Esc, a click or a tap. A departure
// lasts DEPART seconds and an arrival ARRIVE seconds at most (both under 8). The aircraft are made here from a
// few boxes, cylinders and cones with plain materials (no texture, so no shader gains a texture). Nothing is
// allocated while a scene runs.

import * as THREE from 'three';
import { makeAirliner } from '../../world/cities/airport/runtime.js';

export const DEPART = 7, ARRIVE = 6;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

function makeHeli() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x0f2a6a, roughness: 0.45, metalness: 0.4 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.15, metalness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.6, metalness: 0.5 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xffc837, roughness: 0.5, metalness: 0.2 });
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 10), body); cabin.scale.set(1, 0.95, 1.7); cabin.position.set(0, 1.75, 0.4); g.add(cabin);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), glass); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1.3, 0.95); nose.position.set(0, 1.75, 1.5); g.add(nose);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 5.2, 8), body); boom.rotation.x = Math.PI / 2; boom.position.set(0, 2.0, -3.9); g.add(boom);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.9), trim); fin.position.set(0, 2.6, -6.3); g.add(fin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 6), dark); mast.position.set(0, 3.2, 0.2); g.add(mast);
    const rotor = new THREE.Group(); rotor.position.set(0, 3.55, 0.2);
    for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.05, 0.3), dark); b.rotation.y = i * Math.PI / 2; rotor.add(b); }
    g.add(rotor);
    const tail = new THREE.Group(); tail.position.set(0.22, 2.3, -6.3);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.9, 0.16), dark); tail.add(tb); g.add(tail);
    for (const sx of [-1, 1]) {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6), dark); skid.rotation.x = Math.PI / 2; skid.position.set(sx * 1.1, 0.12, 0.3); g.add(skid);
        for (const sz of [-0.8, 1.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 5), dark); leg.position.set(sx * 0.95, 0.6, sz); leg.rotation.z = sx * -0.3; g.add(leg); }
    }
    g.userData.rotor = rotor; g.userData.tail = tail;
    return g;
}
function makeJet() {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.4, metalness: 0.3 });
    const navy = new THREE.MeshStandardMaterial({ color: 0x051a53, roughness: 0.45, metalness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.5, metalness: 0.6 });
    const sky = new THREE.MeshStandardMaterial({ color: 0x00abeb, roughness: 0.5, metalness: 0.2 });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 16, 14), white); fus.rotation.x = Math.PI / 2; fus.position.set(0, 2.6, 0); g.add(fus);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.4, 14), white); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.6, 9.7); g.add(nose);
    const tailc = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.6, 14), white); tailc.rotation.x = -Math.PI / 2; tailc.position.set(0, 2.9, -10.3); g.add(tailc);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.22, 15.6), sky); stripe.position.set(0, 2.75, 0); g.add(stripe);
    for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.22, 3.0), white); wing.position.set(sx * 5.6, 2.1, -0.6); wing.rotation.y = sx * -0.32; wing.rotation.z = sx * 0.06; g.add(wing);
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.55, 2.6, 10), dark); eng.rotation.x = Math.PI / 2; eng.position.set(sx * 3.9, 1.45, 0.6); g.add(eng);
        const stab = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 1.5), white); stab.position.set(sx * 2.3, 3.2, -10.6); stab.rotation.y = sx * -0.3; g.add(stab);
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 10), dark); gear.rotation.z = Math.PI / 2; gear.position.set(sx * 2.0, 0.42, -0.9); g.add(gear);
    }
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.8, 2.6), navy); fin.position.set(0, 5.1, -10.8); fin.rotation.x = -0.35; g.add(fin);
    const ng = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.4, 10), dark); ng.rotation.z = Math.PI / 2; ng.position.set(0, 0.34, 7.2); g.add(ng);
    return g;
}

export class FlightScene {
    constructor(game) {
        this.game = game;
        this.on = false; this.kind = ''; this.t = 0; this.dur = 0; this.craft = null; this.done = null; this.skipped = false; this.last = null;
        this.cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
        this.p = { x: 0, z: 0, y: 0, dx: 0, dz: 1 };
        this.crafts = {};
        this.bar = null;
        this.onKey = (e) => { if (this.on && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE' || e.code === 'Escape')) this.skip(); };
        this.onTap = () => { if (this.on && this.t > 0.4) this.skip(); };
    }
    mesh(craft) {
        if (!this.crafts[craft]) { const m = craft === 'heli' ? makeHeli() : craft === 'liner' ? makeAirliner(0) : makeJet(); m.visible = false; m.name = `travel:${craft}`; this.game.scene.add(m); this.crafts[craft] = m; }
        return this.crafts[craft];
    }
    words(title, sub) {
        if (typeof document === 'undefined') return;
        if (!this.bar) {
            const b = this.bar = document.createElement('div');
            b.id = 'flightbar';
            b.style.cssText = 'position:absolute;left:0;right:0;bottom:0;z-index:40;padding:1.1rem 1.4rem 1.3rem;background:linear-gradient(transparent,rgba(5,26,83,0.92) 45%);color:#fff;display:none;pointer-events:auto;';
            b.innerHTML = '<div class="fb-t" style="font-size:1.35rem;font-weight:800"></div><div class="fb-s" style="font-size:0.95rem;opacity:0.9;margin-top:0.15rem"></div><div style="font-size:0.8rem;color:#ffc837;margin-top:0.4rem">Enter, Space or a click: skip</div>';
            (document.getElementById('app') || document.body).appendChild(b);
            b.addEventListener('click', this.onTap);
        }
        this.bar.querySelector('.fb-t').textContent = title || '';
        this.bar.querySelector('.fb-s').textContent = sub || '';
        this.bar.style.display = title ? 'block' : 'none';
    }

    play(o) {
        const g = this.game, w = g.world;
        if (this.on) this.finish();
        if (g.state !== 'playing') { if (o.done) o.done(false); return false; }
        this.kind = o.kind; this.t = 0; this.dur = o.kind === 'depart' ? DEPART : ARRIVE; this.done = o.done || null; this.skipped = false;
        this.craftKind = o.craft === 'heli' ? 'heli' : 'jet';
        // (round 23) a flight point at an airport with a runway: an airliner takes off from the runway, or lands on it
        this.rw = o.craft !== 'heli' && o.point && o.point.runway ? o.point.runway : null;
        if (this.rw) this.craftKind = 'liner';
        // the line the aircraft moves along: the street at the flight point
        const p = this.p; p.x = o.point.x; p.z = o.point.z; p.dx = 0; p.dz = 1;
        try {
            const nr = w.plan.nearestRoad(p.x, p.z, 400);
            if (nr && nr.edge) { const A = w.plan.nodes[nr.edge.a], B = w.plan.nodes[nr.edge.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; p.dx = (B.x - A.x) / l; p.dz = (B.z - A.z) / l; }
        } catch (e) { /* north will do */ }
        p.y = w.groundAt(p.x, p.z, 300);
        this.craft = this.mesh(this.craftKind);
        this.craft.visible = true;
        g.state = 'modal'; g.modal = this;
        g.input.releaseLock(); g.input.clearButtons();
        if (g.weapons && g.weapons.hide) g.weapons.hide();
        if (g.mode === 'drive' && g.vehicle) { g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1; } else g.player.vel.set(0, 0, 0);
        g.ui.showHud(false);
        g.debugCam = this.cam;
        this.words(o.title, o.sub);
        window.addEventListener('keydown', this.onKey);
        this.on = true;
        this.update(0);
        return true;
    }
    skip() { if (!this.on) return; this.skipped = true; this.finish(); }
    close() { this.skip(); }      // (Esc: the game closes its modal)
    finish() {
        const g = this.game;
        if (!this.on) return;
        this.on = false;
        this.last = { kind: this.kind, t: this.t, skipped: this.skipped, craft: this.craftKind };
        if (this.craft) this.craft.visible = false;
        window.removeEventListener('keydown', this.onKey);
        this.words('');
        if (g.debugCam === this.cam) g.debugCam = null;
        if (g.state === 'modal' && g.modal === this) {
            g.state = 'playing'; g.modal = null;
            g.ui.hideAll(); g.ui.showHud(true);
            if (g.canvas && g.canvas.focus) g.canvas.focus();
            g.input.clearButtons();
            if (g.weapons && g.weapons.refresh) g.weapons.refresh();
        }
        const fn = this.done; this.done = null;
        if (fn) fn(!this.skipped);
    }
    // (every frame while the scene is the game's modal)
    update(dt) {
        if (!this.on) return;
        const g = this.game, p = this.p, c = this.craft, cam = this.cam;
        this.t += dt;
        if (g.input.consume('start') || g.input.consume('space')) { this.skip(); return; }
        if (this.t >= this.dur) { this.finish(); return; }
        // k: 0 on the ground at the flight point .. 1 away in the air (a departure runs it forward, an arrival back)
        const k = this.kind === 'depart' ? this.t / this.dur : 1 - this.t / this.dur;
        if (this.rw) { this.runwayFrame(); return; }
        const sx = -p.dz, sz = p.dx;       // (to the side of the street)
        let x, y, z, pitch = 0, roll = 0;
        if (this.craftKind === 'heli') {
            const up = ease((k - 0.18) / 0.82), fwd = ease((k - 0.45) / 0.55);
            x = p.x + sx * 9 + p.dx * fwd * 120; z = p.z + sz * 9 + p.dz * fwd * 120; y = p.y + 0.05 + up * 46;
            pitch = fwd * 0.22;
            const spin = 6 + 34 * Math.min(1, k * 5 + 0.2);
            c.userData.rotor.rotation.y += spin * dt; c.userData.tail.rotation.x += spin * 1.6 * dt;
        } else {
            // (along the street: it gathers speed toward the camera, lifts its nose beside it and climbs past)
            const run = k * k, lift = ease((k - 0.55) / 0.45);
            x = p.x + sx * 14 + p.dx * (run * 250 - 30); z = p.z + sz * 14 + p.dz * (run * 250 - 30); y = p.y + 0.05 + lift * 42;
            pitch = -Math.min(1, lift * 3) * 0.24;
        }
        c.position.set(x, y, z);
        c.rotation.set(pitch, Math.atan2(p.dx, p.dz), roll, 'YXZ');
        // the camera: beside the flight point, a little above a person's eyes, turned to the aircraft
        const ahead = this.craftKind === 'heli' ? -10 : 115, aside = this.craftKind === 'heli' ? 16 : 20;
        const cx = p.x - sx * aside + p.dx * ahead, cz = p.z - sz * aside + p.dz * ahead, cy = p.y + 2.6 + (this.craftKind === 'heli' ? k * 3 : 0);
        cam.x = cx; cam.y = cy; cam.z = cz;
        const dx = x - cx, dy = y + 2 - cy, dz = z - cz;
        cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        // (while a window is open the game does not move its camera: it is put there here)
        const C3 = g.camera;
        if (C3) { C3.up.set(0, 1, 0); C3.position.set(cx, cy, cz); C3.lookAt(x, y + 2, z); }
    }
    // (round 23) on a runway: westbound, from its east threshold. A departure rolls toward the camera, lifts its nose
    // and climbs past it; an arrival comes over the threshold, touches down near the camera and rolls out.
    runwayFrame() {
        const g = this.game, r = this.rw, c = this.craft, cam = this.cam, T = this.t;
        const dx = -r.dx, dz = -r.dz, ox = r.bx, oz = r.bz, sx = -dz, sz = dx, y0 = r.y;
        let u, h, pitch;
        if (this.kind === 'depart') {
            u = 350 + 45 * T + 4 * T * T;
            const k = Math.max(0, T - 4.4); h = k * k * 6; pitch = -Math.min(0.2, k * 0.12);
        } else {
            const td = 4.4;
            if (T < td) { u = 72 * T; h = 24 * (1 - T / td) * (1 - T / td * 0.3); pitch = -0.05; }
            else { const k = T - td; u = 72 * td + 72 * k - 9 * k * k; h = 0; pitch = 0; }
        }
        const x = ox + dx * u, z = oz + dz * u, y = y0 + 0.05 + h;
        c.position.set(x, y, z);
        c.rotation.set(pitch, Math.atan2(dx, dz), 0, 'YXZ');
        // the camera: beside the runway, 38 m off its edge, on a mast's height
        // (a departure passes the camera as it lifts its nose; an arrival touches down just before it)
        const uc = this.kind === 'depart' ? 660 : 400, side = r.w / 2 + 38;
        const cx = ox + dx * uc + sx * side, cz = oz + dz * uc + sz * side, cy = y0 + 5.5;
        cam.x = cx; cam.y = cy; cam.z = cz;
        const ddx = x - cx, ddy = y + 4 - cy, ddz = z - cz;
        cam.yaw = Math.atan2(ddx, ddz); cam.pitch = Math.atan2(ddy, Math.hypot(ddx, ddz));
        const C3 = g.camera;
        if (C3) { C3.up.set(0, 1, 0); C3.position.set(cx, cy, cz); C3.lookAt(x, y + 4, z); }
    }

}
