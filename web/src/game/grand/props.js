// What the grand heists put into the world (round 23f): an original building for each heist, the prize inside it, and a
// helicopter that the air team flies away in. All of it is made once while the game loads (the programs compiled then),
// hidden, and lent to a grand heist while it runs; nothing is made in play.
//
//   Pavilion   a hall of its own (an exhibition pavilion, a jewel show, a print works, a depository): floor, walls with a
//              wide door, a roof and a canopy, the banner with its name, the colliders of its walls; inside, the prize on
//              its plinth in a glass case with laser posts round it (or the presses, or the gold), and a control box on
//              the outside wall for the hackers
//   prize kinds   'document' (the Declaration of Independence: a parchment in a frame), 'gem' (the Koh-i-Noor on a
//              cushion), 'painting' (the Mona Lisa: a portrait in a gold frame, drawn here, a likeness of nobody), 'press'
//              (two printing presses and pallets of fresh notes), 'gold' (stacks of gold bars on pallets)
//   clearSpot(game, t, w, d)   a place for a hall of w x d metres near t: on dry, level land, off every road and clear of
//              every building, wall, tree and post (found by rule round the target, never written in)
//   AirTeam   a helicopter flown by script (it rises, turns and flies off; the rotors turn), for the air team's exit

import * as THREE from 'three';
import { ROAD_BY_ID } from '../../world/plan.js';
import { Heli } from '../../vehicles/heli.js';

const W = 16, D = 12, H = 5.4, T = 0.35;

// ---------------------------------------------------------------------- textures drawn here
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function bannerTex(title, sub, bg, fg) {
    const c = canvas(1024, 192), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 1024, 192);
    x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(10, 10, 1004, 172);
    x.fillStyle = fg; x.textAlign = 'center';
    x.font = 'bold 68px Georgia, serif'; x.fillText(title, 512, 98);
    x.font = 'italic 34px Georgia, serif'; x.fillText(sub, 512, 152);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}
function parchmentTex() {
    const c = canvas(512, 640), x = c.getContext('2d');
    const gr = x.createRadialGradient(256, 320, 60, 256, 320, 420); gr.addColorStop(0, '#efe0b8'); gr.addColorStop(1, '#b89a62');
    x.fillStyle = gr; x.fillRect(0, 0, 512, 640);
    x.fillStyle = '#3a2a18'; x.textAlign = 'center';
    x.font = 'italic bold 30px Georgia, serif'; x.fillText('In Congress, July 4, 1776', 256, 70);
    x.font = 'bold 26px Georgia, serif'; x.fillText('The unanimous Declaration', 256, 110);
    x.globalAlpha = 0.75;
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let y = 150; y < 470; y += 11) { let px = 40; while (px < 470) { const w = 8 + rnd() * 34; x.fillRect(px, y, Math.min(w, 472 - px), 2.2); px += w + 5; } }
    for (let k = 0; k < 40; k++) { x.save(); x.translate(60 + (k % 8) * 52 + rnd() * 10, 500 + Math.floor(k / 8) * 26 + rnd() * 6); x.rotate(-0.2 + rnd() * 0.3); x.fillRect(0, 0, 30 + rnd() * 20, 2.5); x.restore(); }
    x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
// a portrait in the old manner: a seated woman with folded hands before a hazy landscape (drawn here; nobody's likeness)
function portraitTex() {
    const c = canvas(384, 512), x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#6f7a52'); sky.addColorStop(0.45, '#4f5a3a'); sky.addColorStop(1, '#2a2416');
    x.fillStyle = sky; x.fillRect(0, 0, 384, 512);
    x.fillStyle = 'rgba(120,140,110,0.5)'; x.beginPath(); x.moveTo(0, 210); x.bezierCurveTo(90, 160, 150, 240, 384, 190); x.lineTo(384, 260); x.lineTo(0, 260); x.fill();
    x.fillStyle = '#241a10'; x.beginPath(); x.ellipse(192, 400, 150, 160, 0, Math.PI, 0); x.lineTo(342, 512); x.lineTo(42, 512); x.fill();
    x.fillStyle = '#1a120a'; x.beginPath(); x.ellipse(192, 175, 72, 96, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#c49a6a'; x.beginPath(); x.ellipse(192, 180, 50, 66, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#b58a5a'; x.fillRect(176, 240, 32, 40);
    x.fillStyle = '#c49a6a'; x.beginPath(); x.moveTo(150, 290); x.quadraticCurveTo(192, 270, 234, 290); x.lineTo(230, 320); x.lineTo(154, 320); x.fill();
    x.fillStyle = '#c8a070'; x.beginPath(); x.ellipse(170, 450, 40, 18, 0.2, 0, Math.PI * 2); x.ellipse(214, 444, 40, 18, -0.2, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#5a3a24'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(176, 205); x.quadraticCurveTo(192, 212, 208, 203); x.stroke();
    x.fillStyle = '#2a1a10'; x.fillRect(170, 168, 12, 4); x.fillRect(202, 168, 12, 4);
    const v = x.createRadialGradient(192, 256, 120, 192, 256, 330); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,14,6,0.55)');
    x.fillStyle = v; x.fillRect(0, 0, 384, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

// ---------------------------------------------------------------------- a clear place for a hall
// Near t (out to 160 m): dry level land, the hall's corners and middle off every road (with a margin) and away from every
// collider (buildings, walls, trees, posts, parked cars aside). Returns { x, z, yaw } with the door toward the nearest road.
export function clearSpot(game, t, w = W + 2, d = D + 2) {
    const world = game.world, plan = world.plan, cols = world.colliders;
    const R = Math.hypot(w, d) / 2;
    for (let r = 0; r <= 160; r += 8) {
        const n = r === 0 ? 1 : Math.max(6, Math.round(r / 5));
        for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + r * 0.13;
            const x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r;
            const rn = plan.nearestRoad(x, z, 120);
            if (!rn) continue;
            const cls = ROAD_BY_ID[rn.edge.cls] || ROAD_BY_ID[1];
            if (rn.dist < cls.width / 2 + R + 2) continue;
            if (rn.dist > 70) continue;          // (somewhere a car can still get near)
            const g0 = world.groundAt(x, z, 1e9);
            let ok = plan.heightAt(x, z) > 0.5;
            for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (!ok) break;
                const cx = x + u * R * 0.95, cz = z + v * R * 0.95;
                if (plan.heightAt(cx, cz) < 0.5 || Math.abs(world.groundAt(cx, cz, 1e9) - g0) > 1.2) ok = false;
                const rr = plan.nearestRoad(cx, cz, 30);
                if (rr && rr.dist < (ROAD_BY_ID[rr.edge.cls] || ROAD_BY_ID[1]).width / 2 + 1.5) ok = false;
                if (ok && plan.tidy && plan.tidy.inMapBuilding && plan.tidy.inMapBuilding(cx, cz, plan.heightAt(cx, cz), 1.5)) ok = false;
            }
            if (!ok) continue;
            if (plan.tidy && plan.tidy.inMapBuilding && plan.tidy.inMapBuilding(x, z, plan.heightAt(x, z), 2)) continue;
            const near = cols.query(x, z, R + 14);
            if (near.some((c) => c.alive !== false && !c.parked && !c.four && !c.grand && Math.hypot(c.x - x, c.z - z) < R + 1.5 + Math.max(c.hx || 0, c.hz || 0))) continue;
            const yaw = Math.atan2(rn.x - x, rn.z - z);
            return { x, z, y: g0, yaw, road: { x: rn.x, z: rn.z } };
        }
    }
    return null;
}

// ---------------------------------------------------------------------- the hall
export class Pavilion {
    constructor(game, o) {
        this.game = game; this.o = o;
        const g = this.group = new THREE.Group(); g.name = `grand:${o.id}`; g.visible = false;
        game.scene.add(g);
        const wall = new THREE.MeshStandardMaterial({ color: o.wall, roughness: 0.85 });
        const trim = new THREE.MeshStandardMaterial({ color: o.trim, roughness: 0.5, metalness: 0.2 });
        const floor = new THREE.MeshStandardMaterial({ color: o.floor || 0xb8b2a6, roughness: 0.7 });
        const box = (w, h, d, m, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
        // floor, roof and walls (the front with a door 4 m wide), the front facing +z
        box(W, 0.25, D, floor, 0, 0.12, 0);
        box(W + 1.2, 0.4, D + 1.2, trim, 0, H + 0.2, 0);
        box(W, H, T, wall, 0, H / 2, -D / 2 + T / 2);
        box(T, H, D, wall, -W / 2 + T / 2, H / 2, 0);
        box(T, H, D, wall, W / 2 - T / 2, H / 2, 0);
        const side = (W - 4) / 2;
        box(side, H, T, wall, -W / 2 + side / 2, H / 2, D / 2 - T / 2);
        box(side, H, T, wall, W / 2 - side / 2, H / 2, D / 2 - T / 2);
        box(4, H - 3.2, T, wall, 0, 3.2 + (H - 3.2) / 2, D / 2 - T / 2);
        box(6, 0.2, 2.4, trim, 0, 3.4, D / 2 + 1.1);                                   // the canopy over the door
        for (const sx of [-2.9, 2.9]) box(0.18, 3.4, 0.18, trim, sx, 1.7, D / 2 + 2.2);
        // the banner over the door
        this.bannerTex = bannerTex(o.title, o.sub, o.bannerBg || '#051a53', o.bannerFg || '#ffc837');
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 1.8), new THREE.MeshStandardMaterial({ map: this.bannerTex, roughness: 0.6 }));
        ban.position.set(0, H - 0.9, D / 2 + 0.02); g.add(ban);
        // the control box on the outside of the right-hand wall (the hackers' place)
        box(0.5, 1.2, 0.8, new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.5, metalness: 0.6, emissive: 0x103010 }), W / 2 + 0.3, 1.1, D / 2 - 2.5);
        this.box = { x: W / 2 + 1.2, z: D / 2 - 2.5 };
        // the prize, its case and the lasers
        this.prize = new THREE.Group(); g.add(this.prize);
        this.lasers = new THREE.Group(); g.add(this.lasers);
        this.makePrize(o.prize);
        this.group.traverse((m) => { if (m.isMesh) m.raycast = () => {}; });
        this.cols = [];
        try { g.visible = true; game.renderer.compile(g, game.camera); } catch (e) { /* compiled when first drawn */ }
        g.visible = false;
    }
    makePrize(kind) {
        const P = this.prize, L = this.lasers;
        const gold = new THREE.MeshStandardMaterial({ color: 0xd4a83a, metalness: 0.9, roughness: 0.28 });
        const dark = new THREE.MeshStandardMaterial({ color: 0x1e1e24, roughness: 0.6 });
        const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false });
        const add = (geo, m, x, y, z, parent = P) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; parent.add(me); return me; };
        const cz = -D / 2 + 3.2;
        this.casePos = { x: 0, z: cz };
        if (kind === 'press') {
            const steel = new THREE.MeshStandardMaterial({ color: 0x3c4a58, metalness: 0.7, roughness: 0.4 }), green = new THREE.MeshStandardMaterial({ color: 0x6f8f5a, roughness: 0.8 });
            for (const sx of [-3.6, 3.6]) {
                add(new THREE.BoxGeometry(3.2, 2.2, 2.4), steel, sx, 1.35, cz);
                for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.35, 0.35, 2.6, 14).rotateZ(Math.PI / 2), dark, sx, 2.6 + k * 0.01, cz - 0.8 + k * 0.8);
            }
            for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(1.1, 0.5 + (k % 3) * 0.25, 0.8), green, -1.4 + (k % 3) * 1.4, 0.5, cz + 2.4 + Math.floor(k / 3) * 1.1);
        } else if (kind === 'gold') {
            const bar = new THREE.BoxGeometry(0.5, 0.18, 0.25);
            for (let p = 0; p < 4; p++) {
                const px = -4.5 + p * 3, pz = cz;
                add(new THREE.BoxGeometry(1.4, 0.2, 1.1), new THREE.MeshStandardMaterial({ color: 0x6a5232, roughness: 0.9 }), px, 0.35, pz);
                for (let y = 0; y < 4; y++) for (let i = 0; i < 6; i++) add(bar, gold, px - 0.45 + (i % 2) * 0.55, 0.55 + y * 0.19, pz - 0.35 + Math.floor(i / 2) * 0.35);
            }
        } else {
            add(new THREE.BoxGeometry(1.4, 1.1, 1.0), dark, 0, 0.8, cz);                                      // the plinth
            add(new THREE.BoxGeometry(1.5, 1.2, 1.1), glass, 0, 1.95, cz);                                     // the glass case
            if (kind === 'document') {
                add(new THREE.BoxGeometry(0.95, 1.15, 0.06), gold, 0, 1.95, cz - 0.15);
                const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.02), new THREE.MeshStandardMaterial({ map: parchmentTex(), roughness: 0.9 }));
                pm.position.set(0, 1.95, cz - 0.11); P.add(pm); this.item = pm;
            } else if (kind === 'painting') {
                add(new THREE.BoxGeometry(0.98, 1.26, 0.08), gold, 0, 1.98, cz - 0.15);
                const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.06), new THREE.MeshStandardMaterial({ map: portraitTex(), roughness: 0.8 }));
                pm.position.set(0, 1.98, cz - 0.1); P.add(pm); this.item = pm;
            } else {
                add(new THREE.BoxGeometry(0.6, 0.15, 0.6), new THREE.MeshStandardMaterial({ color: 0x6a0f22, roughness: 0.95 }), 0, 1.43, cz);
                const gem = add(new THREE.OctahedronGeometry(0.16, 1).scale(1, 0.75, 1.15), new THREE.MeshStandardMaterial({ color: 0xeaf6ff, metalness: 0.4, roughness: 0.02, emissive: 0x335566, emissiveIntensity: 0.6 }), 0, 1.65, cz);
                this.item = gem; this.spin = gem;
            }
            // laser posts round it and the beams between them
            const post = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8), beam = new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false, transparent: true, opacity: 0.85 });
            const corners = [[-1.4, -1.2], [1.4, -1.2], [1.4, 1.3], [-1.4, 1.3]];
            for (const [x, z] of corners) add(post, dark, x, 0.6, cz + z, L);
            for (let k = 0; k < 4; k++) {
                const [x0, z0] = corners[k], [x1, z1] = corners[(k + 1) % 4], len = Math.hypot(x1 - x0, z1 - z0);
                for (const y of [0.45, 0.95]) { const b = add(new THREE.BoxGeometry(0.02, 0.02, len), beam, (x0 + x1) / 2, y, cz + (z0 + z1) / 2, L); b.rotation.y = Math.atan2(x1 - x0, z1 - z0); b.castShadow = false; }
            }
        }
    }
    // to the world point of a point of the hall (local x across, z out of the door)
    at(lx, lz) { const p = this.p, c = Math.cos(p.yaw), s = Math.sin(p.yaw); return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, yaw: p.yaw }; }
    show(p) {
        const g = this.game, cols = g.world.colliders;
        this.hide();
        this.p = p;
        const y = g.world.groundAt(p.x, p.z, 1e9);
        this.group.position.set(p.x, y, p.z); this.group.rotation.set(0, p.yaw, 0); this.group.visible = true;
        this.prize.visible = true; this.lasers.visible = true;
        if (this.item) this.item.visible = true;
        if (g.parked && g.parked.clearAround) g.parked.clearAround(p.x, p.z, 16);
        // the walls stop people and cars (the door is open)
        const side = (W - 4) / 2;
        for (const [lx, lz, hx, hz] of [[0, -D / 2 + T / 2, W / 2, T / 2], [-W / 2 + T / 2, 0, T / 2, D / 2], [W / 2 - T / 2, 0, T / 2, D / 2], [-W / 2 + side / 2, D / 2 - T / 2, side / 2, T / 2], [W / 2 - side / 2, D / 2 - T / 2, side / 2, T / 2]]) {
            const q = this.at(lx, lz);
            try { this.cols.push(cols.addOBB(q.x, q.z, hx, hz, -p.yaw, y, y + H, { kind: 'pavilion', grand: true })); } catch (e) { /* no colliders: walk through */ }
        }
        return this;
    }
    hide() {
        const cols = this.game.world.colliders;
        for (const c of this.cols) { try { cols.remove(c); } catch (e) { /* gone */ } }
        this.cols.length = 0;
        this.group.visible = false;
    }
    // the prize is taken: out of its case (the presses stay, their pallets go)
    take() { if (this.item) this.item.visible = false; else this.prize.visible = false; this.lasers.visible = false; }
    lasersOff() { this.lasers.visible = false; }
    update(t) { if (this.spin && this.group.visible) this.spin.rotation.y = t * 0.8; }
}

// ---------------------------------------------------------------------- the air team's helicopter
// A helicopter of the game's own, flown by script (not by its physics): on the ground with its rotors turning, then up,
// round and away to the far side of the city. Taken out of the game's vehicles while it is flown so nothing else moves it.
export class AirTeam {
    constructor(game) { this.game = game; this.heli = null; this.t = 0; this.phase = 'off'; this.dir = 0; }
    ensure() {
        if (this.heli || this.failed) return this.heli;
        try {
            this.heli = new Heli(this.game.world, 0);
            if (this.game.airsea && this.game.airsea.hookHeli) this.game.airsea.hookHeli(this.heli);
            this.heli.group.visible = false;
            this.game.scene.add(this.heli.group);
        } catch (e) { this.failed = true; this.heli = null; }
        return this.heli;
    }
    // on the ground at p, rotors turning
    park(p) {
        const h = this.heli;
        if (!h) return false;
        h.place(p.x, p.y, p.z, p.yaw || 0);
        h.group.visible = true;
        h.rpm01 = 0.6;
        this.phase = 'ground'; this.t = 0; this.home = { x: p.x, z: p.z };
        try { h.syncVisual(1, 0); } catch (e) { /* drawn as it is */ }
        return true;
    }
    lift(dir) { if (this.heli && this.phase === 'ground') { this.phase = 'up'; this.t = 0; this.dir = dir; } }
    update(dt) {
        const h = this.heli;
        if (!h || this.phase === 'off') return;
        this.t += dt;
        h.rpm01 = Math.min(1, h.rpm01 + dt * 0.4);
        if (this.phase === 'up' || this.phase === 'away') {
            h.prevPos.copy(h.pos); h.prevQuat.copy(h.quat);
            const climb = this.phase === 'up' ? 4 : 1.5, fwd = this.phase === 'up' ? Math.min(14, this.t * 3) : 32;
            h.pos.y += climb * dt;
            h.pos.x += Math.sin(this.dir) * fwd * dt; h.pos.z += Math.cos(this.dir) * fwd * dt;
            if (this.phase === 'up' && this.t > 6) { this.phase = 'away'; this.t = 0; }
            if (this.phase === 'away' && this.t > 25) { this.hide(); return; }
        }
        try { h.syncVisual(1, dt); } catch (e) { /* the rotors stay still */ }
        if (h.rotor) h.rotor.rotation.y += h.rpm01 * 40 * dt;
    }
    hide() { if (this.heli) this.heli.group.visible = false; this.phase = 'off'; }
}

export const HALL = { W, D, H };
