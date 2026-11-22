// The shooting range behind Harbor Arms: an indoor hall with a firing line and steel
// targets from ten to fifty metres that stand up for a few seconds each. Sixty seconds;
// a hit scores by how near the middle it is and how far away the target stands. The
// hall is its own place (built once, far out over the sea and high up, shown and solid
// only while a round is being shot), so nothing of the city is in the line of fire.

import * as THREE from 'three';
import { box, merge } from '../core/geom.js';

const W = 7, LEN = 62, H = 6, Y = 160, LINE = 5.5, TIME = 60, R = 0.5;
const LANES = [[-4.6, 14], [-3.1, 30], [-1.55, 22], [0, 50], [1.55, 38], [3.1, 10], [4.6, 44]];

function ringsTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e9e4d8'; ctx.beginPath(); ctx.arc(128, 128, 128, 0, 7); ctx.fill();
    for (let i = 0; i < 10; i++) {
        ctx.beginPath(); ctx.arc(128, 128, 128 * (1 - i / 10), 0, 7);
        ctx.fillStyle = i < 4 ? (i % 2 ? '#e9e4d8' : '#d9d2c2') : i < 7 ? '#1d2a44' : i < 9 ? '#00ABEB' : '#FFC837';
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = i < 4 ? '#1d2a44' : '#f4f8ff'; ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

export class Range {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.active = false;
        // somewhere over deep water in a corner of the map
        const plan = this.world.plan;
        let cx = -1900, cz = 1380;
        for (const [x, z] of [[-1900, 1380], [1900, 1380], [-1900, -1440], [1900, -1440]]) if (plan.heightAt(x, z + LEN / 2) < -2) { cx = x; cz = z; break; }
        this.cx = cx; this.cz = cz; this.Y = Y;
        const P = [], f = 0x3b4048, wall = 0x2a3856, m = [0, 0.9, 0, 0];
        P.push(box(W * 2, 0.4, LEN, f, cx, Y - 0.2, cz + LEN / 2, m));                               // floor
        P.push(box(W * 2, 0.4, LEN, 0x1c2028, cx, Y + H + 0.2, cz + LEN / 2, m));                    // ceiling
        P.push(box(0.4, H, LEN, wall, cx - W - 0.2, Y + H / 2, cz + LEN / 2, m));
        P.push(box(0.4, H, LEN, wall, cx + W + 0.2, Y + H / 2, cz + LEN / 2, m));
        P.push(box(W * 2, H, 0.4, wall, cx, Y + H / 2, cz - 0.2, m));
        P.push(box(W * 2, H, 0.6, 0x6b5a40, cx, Y + H / 2, cz + LEN + 0.3, m));                      // the sand at the far end
        P.push(box(W * 2, 0.08, 0.5, 0x7a5230, cx, Y + 0.95, cz + LINE + 0.25, m));                  // the bench along the firing line
        P.push(box(W * 2, 0.9, 0.12, 0x202a40, cx, Y + 0.45, cz + LINE + 0.25, m));
        for (let i = 0; i <= 7; i++) P.push(box(0.08, 2.2, 1.6, 0x16233f, cx - 5.4 + i * 1.55, Y + 1.1, cz + LINE - 0.6, m));   // stalls
        for (let d = 10; d <= 50; d += 10) P.push(box(W * 2, 0.02, 0.25, d % 20 ? 0xcfd6e2 : 0xffc837, cx, Y + 0.012, cz + LINE + d, m));
        for (let i = 0; i < 6; i++) P.push(box(W * 1.4, 0.06, 0.5, 0xfff2c8, cx, Y + H - 0.03, cz + 4 + i * 10.5, m));          // lamps
        for (const s of [-1, 1]) P.push(box(0.06, 0.5, LEN - 4, 0x00abeb, cx + s * (W - 0.03), Y + 2.6, cz + LEN / 2, m));
        this.group = new THREE.Group();
        const hall = new THREE.Mesh(merge(P), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
        hall.frustumCulled = false;
        this.group.add(hall);
        // the targets: a ringed plate on a post that swings up
        const tex = ringsTexture();
        const plate = new THREE.CircleGeometry(R, 28).rotateY(Math.PI).translate(0, 0.62, 0);
        const post = new THREE.BoxGeometry(0.06, 0.62, 0.04).translate(0, 0.2, 0.03);
        const pm = new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }), sm = new THREE.MeshBasicMaterial({ color: 0x20242c, fog: false });
        this.targets = LANES.map(([x, d]) => {
            const g = new THREE.Group();
            g.add(new THREE.Mesh(plate, pm)); g.add(new THREE.Mesh(post, sm));
            g.position.set(cx + x, Y + 0.9, cz + LINE + d);
            g.rotation.x = Math.PI / 2;
            this.group.add(g);
            return { g, x: cx + x, y: Y + 1.52, z: cz + LINE + d, d, up: 0, k: 0, hit: false };
        });
        this.group.visible = false;
        game.scene.add(this.group);
        // walls that stop the player and the bullets, and a floor to stand on: only
        // while a round is on
        const cols = this.world.colliders;
        this.cols = [
            cols.addBox(cx - W - 0.4, cz + LEN / 2, 0.4, LEN / 2 + 1, Y - 1, Y + H + 1), cols.addBox(cx + W + 0.4, cz + LEN / 2, 0.4, LEN / 2 + 1, Y - 1, Y + H + 1),
            cols.addBox(cx, cz - 0.4, W + 1, 0.4, Y - 1, Y + H + 1), cols.addBox(cx, cz + LEN + 0.4, W + 1, 0.4, Y - 1, Y + H + 1),
            cols.addBox(cx, cz + LINE + 0.25, W, 0.25, Y, Y + 0.98),
        ];
        for (const c of this.cols) c.alive = false;
        this.floor = { x0: cx - W - 1, x1: cx + W + 1, z0: cz - 1, z1: cz + LEN + 1, y0: Y, y1: Y };
    }

    // In from the shop (marker: where to come back to).
    start(marker) {
        const g = this.game, W8 = g.weapons, L = W8.L;
        if (this.active || g.mode !== 'foot') return;
        this.active = true; this.marker = marker;
        this.back = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z, yaw: g.rig.yaw, hour: g.hour, weather: this.world.weather.setting };
        this.time = TIME; this.score = 0; this.hits = 0; this.shots0 = W8.shots; this.next = 1.2; this.done = 0;
        for (const t of this.targets) { t.up = 0; t.k = 0; t.hit = false; t.g.rotation.x = Math.PI / 2; }
        this.group.visible = true;
        for (const c of this.cols) c.alive = true;
        this.world.platforms.push(this.floor);
        // midday light and no rain indoors
        g.hour = 12.5;
        this.world.weather.setting = 'clear'; this.world.weather.set('clear', true);
        g.player.place(this.cx, Y, this.cz + 3.2, 0);
        g.rig.yaw = 0; g.rig.pitch = 0; g.rig.pos.set(this.cx, Y + 2, this.cz);
        if (!L.current) { const all = L.all(); if (all[1]) W8.equip(all[1], true); }
        W8.safe = true; W8.targets = this;
        W8.resetState();
        g.ui.big('SHOOTING RANGE', 2);
        g.ui.message('Sixty seconds. Hit the targets that stand up: the middle and the far ones score most. E leaves.', 5);
    }

    stop(finished) {
        const g = this.game, W8 = g.weapons;
        if (!this.active) return;
        this.active = false;
        this.group.visible = false;
        for (const c of this.cols) c.alive = false;
        const i = this.world.platforms.indexOf(this.floor);
        if (i >= 0) this.world.platforms.splice(i, 1);
        W8.safe = false; W8.targets = null;
        const b = this.back;
        g.hour = (b.hour + (TIME - this.time) * 24 / (g.settings.dayMinutes * 60)) % 24;
        this.world.weather.setting = b.weather;
        g.player.place(b.x, b.y, b.z, b.yaw);
        g.rig.yaw = b.yaw; g.rig.pitch = -0.1;
        g.ui.mission(null);
        const shots = W8.shots - this.shots0;
        if (finished) {
            const prize = Math.min(400, this.score);
            const pr = g.progress.range || (g.progress.range = { best: 0 });
            const record = this.score > pr.best;
            if (record) pr.best = this.score;
            g.money += prize;
            g.ui.big(`${this.score} POINTS`, 3);
            g.ui.message(`${this.hits} hits with ${shots} shots${record ? ' (your best round)' : ''}  +$${prize}`, 5);
            if (g.audio && prize > 0) g.audio.cash();
            g.autosaveSoon('range');
        } else g.ui.message('You left the range', 2);
    }

    // The bullet's path against the plates that are standing (called from Weapons.cast).
    rayHit(ox, oy, oz, dx, dy, dz, best, H) {
        if (dz <= 1e-6) return best;
        for (const t of this.targets) {
            if (t.k < 0.85 || t.hit) continue;
            const s = (t.z - oz) / dz;
            if (s <= 0 || s >= best) continue;
            const px = ox + dx * s - t.x, py = oy + dy * s - t.y;
            const r = Math.hypot(px, py);
            if (r > R) continue;
            best = s; H.kind = 'target'; H.ref = t; H.r = r; H.nx = 0; H.ny = 0; H.nz = -1;
        }
        return best;
    }
    struck(H) {
        const t = H.ref, g = this.game;
        if (t.hit) return;
        t.hit = true; t.up = 0;
        const ring = Math.max(1, 10 - Math.floor(H.r / R * 10));
        const pts = Math.round(ring * (1 + (t.d - 10) / 20));
        this.score += pts; this.hits++;
        g.weapons.sound.ding(ring / 10);
        g.weapons.fx.burst(H.x, H.y, H.z, 0, 0.2, -1, 6, 0xffe9a8, 4, 0.02, 9.8, 0.25);
        g.ui.message(`${ring}${ring === 10 ? ' (bull)' : ''} at ${t.d} m: +${pts}`, 1.2);
    }

    update(dt, game) {
        if (!this.active) return;
        const input = game.input;
        this.time -= dt;
        // stand the next target up
        this.next -= dt;
        if (this.next <= 0 && this.time > 1) {
            this.next = 0.9 + Math.random() * 0.9;
            let n = 0;
            for (const t of this.targets) if (t.up > 0) n++;
            if (n < 3) {
                const down = this.targets.filter((t) => t.up <= 0 && t.k < 0.05);
                if (down.length) { const t = down[Math.floor(Math.random() * down.length)]; t.up = 3 + Math.random() * 1.5; t.hit = false; }
            }
        }
        for (const t of this.targets) {
            if (t.up > 0) t.up -= dt;
            const want = t.up > 0 && !t.hit ? 1 : 0;
            t.k = Math.max(0, Math.min(1, t.k + (want ? dt * 6 : -dt * 5)));
            t.g.rotation.x = (1 - t.k) * Math.PI / 2;
        }
        const shots = game.weapons.shots - this.shots0;
        game.ui.mission(`SHOOTING RANGE<br><span style="font-size:28px">${this.score}</span><br><span style="font-size:14px">${Math.max(0, Math.ceil(this.time))} s &middot; ${this.hits} hits, ${shots} shots &middot; E to leave</span>`);
        if (this.time <= 0) this.stop(true);
        else if (input.consume('start') || game.mode !== 'foot' || game.player.pos.y < Y - 3) this.stop(false);
    }

    blips() { /* the range is not on the map */ }
}
