// The games of the going-out places, played in their rooms (venues.js starts them and
// runs their frame while the world goes on behind): darts (301 down), pool, the games
// in time with a beat (dancing, the bench press, the treadmill, the punch bag) and
// ten-pin bowling. Each is { name, enter(), update(dt, inp), camera(cam), hud(), exit() }.
// inp: { e, space, click (pressed this frame), hold (mouse button or Space held),
// release, mx, my (mouse movement in pixels), moveX, moveY (WASD or the arrows) }.
//
// Nothing here makes objects per frame: positions are kept in typed arrays, what is
// drawn is written into the instanced meshes of venues.js (its `kit`).

import * as THREE from 'three';

// The face of the dartboard (metres from the bull; venues.js draws it with the same numbers).
export const BOARD = { order: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], bull: 0.016, outer: 0.038, t0: 0.175, t1: 0.192, d0: 0.283, d1: 0.3, size: 0.8 };

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _t = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const yawQ = (yaw) => _q.setFromAxisAngle(_up, yaw);
// The camera of a game stays inside the room it is played in (venues.js says which before the game's frame).
const ROOM = { on: false, x0: 0, z0: 0, x1: 0, z1: 0, top: 0 };
export function cameraRoom(r, top) { ROOM.on = !!r; if (r) { ROOM.x0 = r.x0 + 0.32; ROOM.x1 = r.x1 - 0.32; ROOM.z0 = r.z0 + 0.32; ROOM.z1 = r.z1 - 0.32; ROOM.top = top - 0.2; } }
function look(cam, x, y, z, tx, ty, tz) {
    if (ROOM.on) { x = clamp(x, ROOM.x0, ROOM.x1); z = clamp(z, ROOM.z0, ROOM.z1); y = Math.min(y, ROOM.top); }
    cam.up.set(0, 1, 0); cam.position.set(x, y, z); cam.lookAt(_t.set(tx, ty, tz));
}
// a point of a thing's own floor plan (lx to its right, lz to its front) in the world
const wx = (it, lx, lz) => it.x + lx * Math.cos(it.rot) + lz * Math.sin(it.rot);
const wz = (it, lx, lz) => it.z - lx * Math.sin(it.rot) + lz * Math.cos(it.rot);
// a seeded random number (the games are the same for the same throws)
function lcg(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// ====================================================================== darts
export class Darts {
    constructor(V, R, it) { this.V = V; this.R = R; this.it = it; this.name = 'darts'; }
    enter() {
        const it = this.it, g = this.V.game;
        const fx = this.fx = Math.sin(it.rot), fz = this.fz = Math.cos(it.rot);
        this.rx = Math.cos(it.rot); this.rz = -Math.sin(it.rot);
        this.bx = it.x + fx * 0.045; this.by = it.y + 1.73; this.bz = it.z + fz * 0.045;
        this.sx = it.x + fx * 2.37; this.sz = it.z + fz * 2.37;
        g.player.place(this.sx, it.y, this.sz, Math.atan2(-fx, -fz));
        this.rem = 301; this.turn = 1; this.k = 0; this.thrown = 0; this.turnStart = 301;
        this.ax = 0; this.ay = 0.05; this.t = 0; this.state = 'aim'; this.wait = 0; this.last = 'Three darts a turn';
        this.stuck = new Float32Array(6); this.nStuck = 0;
        this.fly = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, t: 0 };
        this.rnd = lcg(977 + this.R.site.id);
        this.swayX = 0; this.swayY = 0;
        this.m = this.V.life.take();       // (against somebody: venue_life.js works their turns out)
    }
    score(x, y) {
        const r = Math.hypot(x, y);
        if (r < BOARD.bull) return { pts: 50, text: 'Bull: 50' };
        if (r < BOARD.outer) return { pts: 25, text: 'Outer bull: 25' };
        if (r > BOARD.d1) return { pts: 0, text: 'Off the board' };
        let a = Math.atan2(x, y) + Math.PI / 20;
        if (a < 0) a += Math.PI * 2;
        const n = BOARD.order[Math.floor(a / (Math.PI / 10)) % 20];
        if (r >= BOARD.t0 && r <= BOARD.t1) return { pts: n * 3, text: `Treble ${n}: ${n * 3}` };
        if (r >= BOARD.d0) return { pts: n * 2, text: `Double ${n}: ${n * 2}` };
        return { pts: n, text: `${n}` };
    }
    update(dt, inp) {
        const V = this.V, g = V.game;
        this.t += dt;
        // the hand is never still (worse after a drink)
        const a = 0.026 * (1 + (V.drunk > 0 ? 1.3 * V.drunkK : 0)), t = this.t;
        this.swayX = a * (Math.sin(t * 1.7) + 0.6 * Math.sin(t * 3.1 + 1)); this.swayY = a * (Math.cos(t * 1.3) + 0.6 * Math.sin(t * 2.3 + 2));
        if (this.state === 'aim') {
            this.ax = clamp(this.ax + inp.mx * 0.0011 + inp.moveX * dt * 0.3, -0.42, 0.42);
            this.ay = clamp(this.ay - inp.my * 0.0011 + inp.moveY * dt * 0.3, -0.42, 0.42);
            if (inp.click || inp.e || inp.space) {
                const f = this.fly;
                f.x1 = this.ax + this.swayX + (this.rnd() - 0.5) * 0.018; f.y1 = this.ay + this.swayY + (this.rnd() - 0.5) * 0.018; f.t = 0;
                this.state = 'fly';
                if (g.player.playUpperBody) g.player.playUpperBody('throw');
            }
        } else if (this.state === 'fly') {
            const f = this.fly;
            f.t += dt / 0.32;
            if (f.t >= 1) this.land(f.x1, f.y1);
        } else if (this.state === 'pause') {
            this.wait -= dt;
            if (this.wait <= 0) {
                if (this.rem === 0) { this.finish(true); return; }
                if (this.m) { this.last = this.V.life.dartsTurn(this.m); this.V.hudT = 0; if (this.m.rem === 0) { this.finish(false); return; } }
                if (this.turn >= 12) { this.finish(false); return; }
                this.turn++; this.k = 0; this.nStuck = 0; this.turnStart = this.rem; this.state = 'aim';
            }
        }
        this.draw();
    }
    land(x, y) {
        const g = this.V.game, s = this.score(x, y);
        if (this.nStuck < 3) { this.stuck[this.nStuck * 2] = x; this.stuck[this.nStuck * 2 + 1] = y; this.nStuck++; }
        this.k++; this.thrown++;
        if (g.audio) g.audio.knock(8);
        const left = this.rem - s.pts;
        if (left < 0) { this.rem = this.turnStart; this.last = `${s.text}. Bust: back to ${this.rem}`; this.end(1.3); this.V.flash('Bust', false); }
        else {
            this.rem = left; this.last = s.text;
            if (s.pts >= 40) this.V.flash(s.text, true);
            if (left === 0) { this.end(1.2); this.V.flash('Game shot!', true); } else if (this.k >= 3) this.end(1.0); else this.state = 'aim';
        }
        this.V.hudT = 0;
    }
    end(wait) { this.state = 'pause'; this.wait = wait; }
    finish(won) {
        const V = this.V, s = this.R.site, n = this.thrown;
        const rec = V.map.prog.acts[s.id] || (V.map.prog.acts[s.id] = { n: 0 });
        rec.n++;
        let msg;
        if (won) {
            const best = rec.d === undefined || n < rec.d;
            if (best) rec.d = n;
            const pay = V.win(s, n <= 12 ? 80 : n <= 18 ? 50 : n <= 27 ? 30 : 15, 'darts');
            msg = `301 in ${n} darts  +$${pay}${best ? '  (your best here)' : ''}`;
            if (V.game.audio) V.game.audio.fanfare();
        } else msg = this.m && this.m.rem === 0 ? `${this.m.name} gets there first, with you on ${this.rem}` : `Out of turns with ${this.rem} to go`;
        if (this.m) msg += V.life.settle(this.m, won);
        V.quit(msg);
    }
    // a point of the board's face (x to the right, y up, out from the wall) in the world
    at(x, y, out, o) { o[0] = this.bx + this.rx * x + this.fx * out; o[1] = this.by + y; o[2] = this.bz + this.rz * x + this.fz * out; return o; }
    draw() {
        const K = this.V.kit, D = K.darts, G = K.glow, it = this.it;
        const o = this._o || (this._o = [0, 0, 0]);
        yawQ(it.rot);
        let n = 0;
        for (let i = 0; i < this.nStuck; i++) { this.at(this.stuck[i * 2], this.stuck[i * 2 + 1], 0.075, o); D.put(n++, o[0], o[1], o[2], _q, 1, 1, 1, 0xc8102e); }
        if (this.state === 'fly') {
            const f = this.fly, u = f.t, e = this.eye();
            this.at(f.x1, f.y1, 0.075, o);
            const hx = e[0] + this.rx * 0.16 - this.fx * 0.35, hy = e[1] - 0.16, hz = e[2] + this.rz * 0.16 - this.fz * 0.35;
            D.put(n++, hx + (o[0] - hx) * u, hy + (o[1] - hy) * u + Math.sin(u * Math.PI) * 0.12, hz + (o[2] - hz) * u, _q, 1, 1, 1, 0xc8102e);
        } else if (this.state === 'aim') {
            // the dart in the hand, low and to the right, moving with the hand
            const e = this.eye();
            D.put(n++, e[0] + this.rx * (0.17 + this.swayX * 0.8) - this.fx * 0.42, e[1] - 0.17 + this.swayY * 0.8, e[2] + this.rz * (0.17 + this.swayX * 0.8) - this.fz * 0.42, _q, 1, 1, 1, 0xc8102e);
        }
        D.show(n);
        // where the dart would go: a small cross on the board
        let m = 0;
        if (this.state === 'aim') {
            this.at(this.ax + this.swayX, this.ay + this.swayY, 0.012, o);
            G.put(m++, o[0], o[1], o[2], _q, 0.05, 0.006, 0.004, 0xffd23f);
            G.put(m++, o[0], o[1], o[2], _q, 0.006, 0.05, 0.004, 0xffd23f);
        }
        G.show(m);
    }
    eye() { const e = this._e || (this._e = [0, 0, 0]); e[0] = this.sx - this.fx * 0.3; e[1] = this.it.y + 1.66; e[2] = this.sz - this.fz * 0.3; return e; }
    camera(cam) { const e = this.eye(); look(cam, e[0], e[1], e[2], this.bx, this.by - 0.03, this.bz); }
    hud() { this.V.hud('Darts: 301 down', `To go <b>${this.rem}</b> &middot; turn ${this.turn} of 12, dart ${Math.min(3, this.k + 1)} of 3${this.m ? ` &middot; ${this.m.name} <b>${this.m.rem}</b>` : ''} &middot; ${this.last}`, 'Mouse (or WASD): aim   Click, E or Space: throw   X: stop'); }
    exit() {}
}

// ====================================================================== pool
const POOL_COLS = [0xf4f1e8, 0xffd23f, 0x2f5f9a, 0xc8102e, 0x6a4a8a, 0xff7b29, 0x1f8a4c];
const POCKETS = [[-0.62, -1.22], [0.62, -1.22], [-0.645, 0], [0.645, 0], [-0.62, 1.22], [0.62, 1.22]];
const BR = 0.035, PX = 0.615, PZ = 1.215;
export class Pool {
    constructor(V, R, it) { this.V = V; this.R = R; this.it = it; this.name = 'pool'; }
    enter() {
        const it = this.it, g = this.V.game;
        const b = this.b = { x: new Float32Array(7), z: new Float32Array(7), vx: new Float32Array(7), vz: new Float32Array(7), on: new Uint8Array(7) };
        const rack = [[0, -0.55], [-0.037, -0.615], [0.037, -0.615], [-0.074, -0.68], [0, -0.68], [0.074, -0.68]];
        b.x[0] = 0; b.z[0] = 0.7; b.on[0] = 1;
        for (let i = 0; i < 6; i++) { b.x[i + 1] = rack[i][0]; b.z[i + 1] = rack[i][1]; b.on[i + 1] = 1; }
        this.th = Math.PI; this.pw = 0; this.pt = 0; this.charging = false; this.state = 'aim'; this.shots = 0; this.potted = 0; this.foul = false; this.last = 'Pot all six'; this.rollT = 0;
        g.player.place(wx(it, 0, 1.95), it.y, wz(it, 0, 1.95), it.rot + Math.PI);
        this.m = this.V.life.take();
        if (this.m) this.last = `${this.m.name} cleared the last table in ${this.V.life.poolShots(this.m)} shots: beat that`;
    }
    update(dt, inp) {
        const b = this.b;
        if (this.state === 'aim') {
            this.th -= inp.mx * 0.004 + inp.moveX * dt * 1.4;
            if (inp.hold) { this.charging = true; this.pt += dt; const u = (this.pt / 1.1) % 2; this.pw = u < 1 ? u : 2 - u; }
            else if (this.charging) {
                this.charging = false;
                const v = 0.5 + this.pw * 3.4;
                b.vx[0] = Math.sin(this.th) * v; b.vz[0] = Math.cos(this.th) * v;
                this.pw = 0; this.pt = 0; this.shots++; this.state = 'roll'; this.rollT = 0; this.foul = false; this.pottedNow = 0;
                if (this.V.game.audio) this.V.game.audio.click();
                this.V.hudT = 0;
            }
            this.V.meter(this.charging ? this.pw : null);
        } else if (this.state === 'roll') {
            this.rollT += dt;
            const h = Math.min(dt, 0.05) / 4;
            let moving = false;
            for (let s = 0; s < 4; s++) moving = this.physics(h) || moving;
            if (!moving || this.rollT > 14) this.settle();
        }
        this.draw();
    }
    physics(h) {
        const b = this.b;
        let moving = false;
        for (let i = 0; i < 7; i++) {
            if (!b.on[i]) continue;
            const sp = Math.hypot(b.vx[i], b.vz[i]);
            if (sp < 0.02) { b.vx[i] = 0; b.vz[i] = 0; continue; }
            moving = true;
            const k = Math.max(0, sp - 0.5 * h) / sp;
            b.vx[i] *= k; b.vz[i] *= k;
            b.x[i] += b.vx[i] * h; b.z[i] += b.vz[i] * h;
            // a pocket takes it
            let gone = false;
            for (const p of POCKETS) if ((b.x[i] - p[0]) ** 2 + (b.z[i] - p[1]) ** 2 < 0.075 * 0.075) { gone = true; break; }
            if (gone) { b.on[i] = 0; b.vx[i] = 0; b.vz[i] = 0; if (i === 0) this.foul = true; else { this.potted++; this.pottedNow++; } if (this.V.game.audio) this.V.game.audio.knock(20); continue; }
            if (b.x[i] > PX) { b.x[i] = PX; b.vx[i] = -Math.abs(b.vx[i]) * 0.78; } else if (b.x[i] < -PX) { b.x[i] = -PX; b.vx[i] = Math.abs(b.vx[i]) * 0.78; }
            if (b.z[i] > PZ) { b.z[i] = PZ; b.vz[i] = -Math.abs(b.vz[i]) * 0.78; } else if (b.z[i] < -PZ) { b.z[i] = -PZ; b.vz[i] = Math.abs(b.vz[i]) * 0.78; }
        }
        for (let i = 0; i < 7; i++) {
            if (!b.on[i]) continue;
            for (let j = i + 1; j < 7; j++) {
                if (!b.on[j]) continue;
                const dx = b.x[j] - b.x[i], dz = b.z[j] - b.z[i], d2 = dx * dx + dz * dz;
                if (d2 >= 4 * BR * BR || d2 < 1e-9) continue;
                const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, ov = 2 * BR - d;
                b.x[i] -= nx * ov / 2; b.z[i] -= nz * ov / 2; b.x[j] += nx * ov / 2; b.z[j] += nz * ov / 2;
                const rel = (b.vx[j] - b.vx[i]) * nx + (b.vz[j] - b.vz[i]) * nz;
                if (rel >= 0) continue;
                const imp = -rel * 0.97;
                b.vx[i] -= nx * imp; b.vz[i] -= nz * imp; b.vx[j] += nx * imp; b.vz[j] += nz * imp;
            }
        }
        return moving;
    }
    settle() {
        const b = this.b, V = this.V;
        for (let i = 0; i < 7; i++) { b.vx[i] = 0; b.vz[i] = 0; }
        if (this.foul) {
            // the white comes back; a shot is added
            b.on[0] = 1; b.x[0] = 0; b.z[0] = 0.7;
            for (let k = 0; k < 8; k++) { let clash = false; for (let j = 1; j < 7; j++) if (b.on[j] && (b.x[j] - b.x[0]) ** 2 + (b.z[j] - b.z[0]) ** 2 < 4.2 * BR * BR) clash = true; if (!clash) break; b.x[0] += 0.08; }
            this.shots++; this.last = 'The white went down: one shot added'; V.flash('Foul', false);
        } else if (this.pottedNow > 0) { this.last = this.pottedNow > 1 ? `${this.pottedNow} down with one shot` : 'Potted'; V.flash(this.last, true); } else this.last = 'Nothing down';
        if (this.potted >= 6) { this.finish(true); return; }
        if (this.shots >= 30) { this.finish(false); return; }
        this.state = 'aim'; this.th = Math.atan2(-b.x[0], -0.6 - b.z[0]);
        V.hudT = 0;
    }
    finish(won) {
        const V = this.V, s = this.R.site, n = this.shots;
        const rec = V.map.prog.acts[s.id] || (V.map.prog.acts[s.id] = { n: 0 });
        rec.n++;
        if (!won) { V.quit(`Thirty shots and ${6 - this.potted} still on the table${V.life.settle(this.m, false)}`); return; }
        const best = rec.p === undefined || n < rec.p;
        if (best) rec.p = n;
        const pay = V.win(s, n <= 7 ? 60 : n <= 10 ? 35 : n <= 14 ? 20 : 10, 'pool');
        if (V.game.audio) V.game.audio.fanfare();
        V.quit(`Table cleared in ${n} shots  +$${pay}${best ? '  (your best here)' : ''}${this.m ? V.life.settle(this.m, n <= this.m.shots, `${this.m.shots} shots`) : ''}`);
    }
    draw() {
        const K = this.V.kit, it = this.it, b = this.b, y = it.y + 0.78 + BR;
        let n = 0;
        for (let i = 0; i < 7; i++) if (b.on[i]) K.balls.put(n++, wx(it, b.x[i], b.z[i]), y, wz(it, b.x[i], b.z[i]), null, BR, BR, BR, POOL_COLS[i]);
        K.balls.show(n);
        let m = 0, g = 0;
        if (this.state === 'aim' && b.on[0]) {
            const sx = Math.sin(this.th), sz = Math.cos(this.th), back = 0.68 + this.pw * 0.26;
            yawQ(this.th + it.rot);
            const cx = b.x[0] - sx * back, cz = b.z[0] - sz * back;
            K.matte.put(m++, wx(it, cx, cz), y + 0.02, wz(it, cx, cz), _q, 0.014, 0.014, 1.2, 0xc9a56c);
            const ax = b.x[0] + sx * 0.45, az = b.z[0] + sz * 0.45;
            K.glow.put(g++, wx(it, ax, az), y - BR + 0.004, wz(it, ax, az), _q, 0.008, 0.004, 0.8, 0xffffff);
        }
        K.matte.show(m); K.glow.show(g);
    }
    camera(cam) {
        const it = this.it, top = Math.min(this.R.F.plan.ceil - 0.25, it.y + 2.45);
        look(cam, wx(it, 0, 2.05), top, wz(it, 0, 2.05), wx(it, 0, -0.15), it.y + 0.78, wz(it, 0, -0.15));
    }
    hud() { this.V.hud('Pool', `Shots <b>${this.shots}</b> &middot; potted ${this.potted} of 6 &middot; ${this.last}`, 'Mouse (or A, D): aim   Hold the mouse button or Space, let go: shoot   X: stop'); }
    exit() { this.V.meter(null); }
}

// ====================================================================== in time with the beat
const L4 = [['A', 'KeyA', 'ArrowLeft'], ['W', 'KeyW', 'ArrowUp'], ['S', 'KeyS', 'ArrowDown'], ['D', 'KeyD', 'ArrowRight']];
export const RHYTHMS = {
    dance: { title: 'On the dance floor', lanes: L4, n: 28, lead: 1.5, keys: 'A, W, S, D (or the arrows) as each note meets the line   X: stop' },
    karaoke: { title: 'Karaoke night', lanes: L4, n: 24, lead: 1.5, keys: 'A, W, S, D (or the arrows) as each note meets the line: stay with the song   X: stop' },
    weights: { title: 'Bench press', offer: 'the bench press', cost: 10, field: 'b', unit: ' reps', what: 'reps', lanes: [['Space', 'Space']], n: 12, lead: 1.4, gap: (i) => 1.5 - i * 0.04, use: 9, miss: 14, keys: 'Space (or click) as each note meets the line: one rep   X: stop' },
    treadmill: { title: 'Treadmill', offer: 'the treadmill', cost: 10, field: 'r', unit: ' steps', what: 'steps', lanes: [L4[0], L4[3]], n: 40, lead: 1.2, gap: (i) => 0.52 - i * 0.004, use: 3.2, miss: 7, keys: 'A and D in turn, as each note meets the line   X: stop' },
    punchbag: { title: 'Punch bag', offer: 'the punch bag', cost: 10, field: 'h', unit: ' hits', what: 'hits', lanes: [['A', 'KeyA', 'ArrowLeft'], ['W', 'KeyW', 'ArrowUp'], ['D', 'KeyD', 'ArrowRight']], n: 24, lead: 1.3, gap: (i) => (i % 4 === 3 ? 0.95 : 0.56), use: 4.5, miss: 8, keys: 'A: left   W: straight   D: right, as each note meets the line   X: stop' },
};
const PAD4 = [[14, 2], [12, 3], [13, 0], [15, 1]], PAD3 = [[14, 2], [12, 3], [15, 1]], PAD2 = [[14, 2], [15, 1]], PAD1 = [[0]];
const WIN_GOOD = 0.17, WIN_PERFECT = 0.085, WIN_LATE = 0.22;
export class Rhythm {
    constructor(V, R, it, kind) { this.V = V; this.R = R; this.it = it; this.kind = kind; this.cfg = RHYTHMS[kind]; this.name = kind; }
    enter() {
        const V = this.V, g = V.game, it = this.it, c = this.cfg, pl = g.player;
        const n = c.n, nl = c.lanes.length;
        this.nt = new Float32Array(n); this.nk = new Uint8Array(n); this.ns = new Uint8Array(n);      // time, lane, state (0 to come, 1 on screen, 2 hit, 3 missed)
        this.els = new Array(n).fill(null);
        const rnd = lcg(1234 + this.R.site.id * 7 + (this.kind.length << 4));
        this.dance = this.kind === 'dance' || this.kind === 'karaoke';      // (on the beat of a tune, for tips, no breath to run out of)
        this.padWas = 0;
        this.clk = this.now0();
        this.t0 = this.clk;
        let t = this.dance ? Math.ceil(this.t0 * V.bps() + 4) / V.bps() : 2.2, last = -1;
        for (let i = 0; i < n; i++) {
            this.nt[i] = t;
            let k = this.kind === 'treadmill' ? i % 2 : Math.floor(rnd() * nl);
            if (nl > 2 && k === last) k = (k + 1) % nl;
            this.nk[i] = k; last = k;
            // (dancing: on the beats of the tune, now and then a beat's rest)
            t += this.dance ? (rnd() < 0.2 ? 2 : 1) / V.bps() : c.gap(i);
        }
        this.endT = this.nt[n - 1] + 0.9;
        this.next = 0; this.hits = 0; this.perfect = 0; this.misses = 0; this.score = 0; this.done = 0; this.last = 'Get ready'; this.tk = 0; this.anim = 0;
        this.maxSt = 55 + 4.5 * V.strength(); this.st = this.maxSt;
        // the keys are taken as they go down, not looked at once a frame: a tap between two
        // slow frames counts, and is timed from when it was made
        this.qk = new Int8Array(8); this.qt = new Float64Array(8); this.qn = 0;
        this.onKey = (e) => {
            if (e.repeat || this.qn >= 8) return;
            for (let k = 0; k < c.lanes.length; k++) for (let j = 1; j < c.lanes[k].length; j++) if (c.lanes[k][j] === e.code) { this.qk[this.qn] = k; this.qt[this.qn++] = performance.now(); return; }
        };
        window.addEventListener('keydown', this.onKey);
        // the lanes at the foot of the screen
        const el = V.el.lanes;
        if (el) { el.classList.remove('hidden'); el.innerHTML = c.lanes.map((l, i) => `<div class="vlane" data-k="${i}"><b>${l[0]}</b></div>`).join(''); this.cols = Array.from(el.children); }
        if (!this.dance) V.meter(1);
        // where the player is, and what the body does
        this.px = it.x; this.pz = it.z; this.py = it.y; this.yaw = it.rot;
        if (this.kind === 'weights') { this.lying = true; this.py = it.y + 0.55; this.yaw = it.rot; it.t = 'benchfree'; V.I.propsDirty = true; }       // (the bar is in the player's hands now)
        else if (this.kind === 'treadmill') { this.py = it.y + 0.2; this.yaw = it.rot + Math.PI; }
        else if (this.kind === 'karaoke') { this.px = wx(it, 0, 0.9); this.pz = wz(it, 0, 0.9); this.yaw = it.rot; }      // (in front of the speaker, facing the room)
        else if (this.kind === 'punchbag') {
            // on the side of the bag that looks into the room (the camera behind then has room to stand)
            const rm = V.box || { x0: V.back.x, x1: V.back.x, z0: V.back.z, z1: V.back.z };
            const dx = it.x - (rm.x0 + rm.x1) / 2, dz = it.z - (rm.z0 + rm.z1) / 2, d = Math.hypot(dx, dz) || 1;
            this.dx = dx / d; this.dz = dz / d; this.px = it.x - this.dx * 0.72; this.pz = it.z - this.dz * 0.72; this.yaw = Math.atan2(this.dx, this.dz);
        }
        pl.place(this.px, this.py, this.pz, this.yaw);
    }
    // the clock the notes are on: the tune's beats for dancing, the game's own time otherwise
    now0() { return this.dance ? this.V.beat() / this.V.bps() : 0; }
    // (dancing keeps one clock from its first note to its last: the tune's while it sounds, and on from there by the game's time if it stops)
    now() { return this.dance ? this.clk : this.tk; }
    update(dt, inp) {
        const V = this.V, g = V.game, c = this.cfg, pl = g.player;
        this.tk += dt;
        if (this.dance) { const b = V.beatLive(), want = b >= 0 ? b / V.bps() : -1; this.clk = want >= 0 && Math.abs(want - (this.clk + dt)) < 0.6 ? want : this.clk + dt; }
        const now = this.now(), n = c.n;
        // notes come on screen a little before they are due
        while (this.next < n && this.nt[this.next] - now <= c.lead) {
            const i = this.next++;
            this.ns[i] = 1;
            if (this.cols) {
                const e = document.createElement('i');
                e.className = 'vnote';
                const lead = c.lead * 1.15;
                e.style.animationDuration = `${lead.toFixed(2)}s`;
                e.style.animationDelay = `${(this.nt[i] - now - c.lead).toFixed(2)}s`;
                this.cols[this.nk[i]].appendChild(e);
                this.els[i] = e;
            }
        }
        // keys
        const ts = (g.timeScale || 1) / 1000, tn = performance.now();
        for (let q = 0; q < this.qn; q++) this.press(this.qk[q], now - Math.min(0.12, (tn - this.qt[q]) * ts));
        this.qn = 0;
        if (c.lanes[0][1] === 'Space' && inp.click) this.press(0, now);
        // a gamepad: the d-pad or the four face buttons are the lanes (left, up, down, right; X, Y, A, B)
        const gp = g.input.gp;
        if (gp) {
            const nl = c.lanes.length, B = nl === 4 ? PAD4 : nl === 3 ? PAD3 : nl === 2 ? PAD2 : PAD1;
            let bits = 0;
            for (let k = 0; k < nl; k++) for (let j = 0; j < B[k].length; j++) { const b = gp.buttons[B[k][j]]; if (b && b.pressed) bits |= 1 << k; }
            for (let k = 0; k < nl; k++) if ((bits >> k & 1) && !(this.padWas >> k & 1) && !(nl === 1 && inp.click)) this.press(k, now);
            this.padWas = bits;
        }
        // notes that went by
        for (let i = this.done; i < this.next; i++) {
            if (this.ns[i] === 1 && now - this.nt[i] > WIN_LATE) this.judge(i, 0);
            if (i === this.done && this.ns[i] > 1) this.done++;
        }
        // the body
        if (this.anim > 0) this.anim -= dt;
        if (this.kind === 'treadmill') pl.speed = 2.6 + Math.min(2, this.hits * 0.06);
        else if (this.kind === 'dance') { pl.speed = 1.4; this.yaw += dt * 0.9; }
        pl.pos.set(this.px, this.py, this.pz); pl.yaw = this.yaw;
        if (!this.dance) {
            this.st = Math.min(this.maxSt, this.st + 6 * dt);
            if (this.st <= 0) { this.finish(true); return; }
        }
        if (this.kind === 'weights') {
            // the bar goes up with each rep and comes down again
            const u = Math.max(0, this.anim) / 0.5, lift = Math.sin(Math.min(1, u) * Math.PI) * 0.32;
            yawQ(this.it.rot);
            V.kit.matte.put(0, wx(this.it, 0, -0.3), this.it.y + 0.86 + lift, wz(this.it, 0, -0.3), _q, 1.5, 0.035, 0.035, 0xcfd4d8);
            V.kit.matte.put(1, wx(this.it, -0.68, -0.3), this.it.y + 0.86 + lift, wz(this.it, -0.68, -0.3), _q, 0.05, 0.34, 0.34, 0x141518);
            V.kit.matte.put(2, wx(this.it, 0.68, -0.3), this.it.y + 0.86 + lift, wz(this.it, 0.68, -0.3), _q, 0.05, 0.34, 0.34, 0x141518);
            V.kit.matte.show(3);
        }
        if (now > this.endT || this.done >= n) this.finish(false);
    }
    press(k, now) {
        // the note of this lane nearest its moment
        let bi = -1, bd = WIN_LATE;
        for (let i = this.done; i < this.next; i++) if (this.ns[i] === 1 && this.nk[i] === k) { const d = Math.abs(this.nt[i] - now); if (d < bd) { bd = d; bi = i; } }
        if (bi < 0) { if (!this.dance) this.st -= this.cfg.miss * 0.5; return; }
        this.judge(bi, bd < WIN_PERFECT ? 2 : bd < WIN_GOOD ? 1 : 0);
    }
    judge(i, q) {
        const V = this.V, g = V.game, c = this.cfg;
        this.ns[i] = q > 0 ? 2 : 3;
        const e = this.els[i];
        if (e) { e.remove(); this.els[i] = null; }
        if (q > 0) {
            this.hits++; if (q === 2) this.perfect++;
            this.score += this.dance ? (q === 2 ? 6 : 3) : 1;
            this.last = q === 2 ? 'Perfect' : 'Good';
            if (!this.dance) this.st -= c.use;
            this.anim = 0.5;
            const up = this.kind === 'punchbag' ? (this.nk[i] === 1 ? 'push' : 'jab') : this.kind === 'weights' ? 'push' : this.dance && q === 2 ? 'wave' : null;
            if (up && g.player.playUpperBody) g.player.playUpperBody(up);
            if (g.audio && this.kind === 'punchbag') g.audio.thud();
            V.flash(this.last, true);
        } else {
            this.misses++; this.last = 'Missed';
            if (!this.dance) this.st -= c.miss;
            V.flash('Missed', false);
        }
        if (!this.dance) V.meter(this.st / this.maxSt);
    }
    finish(spent) {
        const V = this.V, g = V.game, c = this.cfg, s = this.R.site, Lo = g.loadouts && g.loadouts[g.who];
        let msg;
        if (this.kind === 'karaoke') {
            const r = V.map.prog.acts[s.id] || (V.map.prog.acts[s.id] = { n: 0 }), tips = Math.round(this.score / 2);
            r.n++;
            const rec = tips > 0 && (r.k === undefined || tips > r.k);
            if (rec) r.k = tips;
            const pay = V.win(s, tips, 'bar');
            msg = `${this.hits} of ${c.n} notes: ${this.hits >= c.n * 0.8 ? 'the bar sings along' : this.hits >= c.n * 0.5 ? 'polite applause' : 'somebody unplugs the machine'}. $${pay} in the hat.${rec ? '  (your best here)' : ''}`;
        } else if (this.dance) {
            const rec = V.map.record(s, this.score) && this.score > 0, pay = V.win(s, this.score, 'club');
            g.hour = (g.hour + 1) % 24;
            msg = `${this.hits} of ${c.n} steps in time: $${pay} in tips. An hour has gone by.${rec ? '  (your best here)' : ''}`;
        } else {
            const clean = !spent && this.hits >= c.n * 0.75;
            let rec = false;
            if (c.field === 'b') rec = V.map.record(s, this.hits);
            else { const r = V.map.prog.acts[s.id] || (V.map.prog.acts[s.id] = { n: 0 }); r.n++; if (r[c.field] === undefined || this.hits > r[c.field]) { r[c.field] = this.hits; rec = true; } }
            if (Lo) Lo.health = Math.min(100, Lo.health + (clean ? 100 : 25));
            V.map.prog.fitness = (V.map.prog.fitness || 0) + this.hits;
            const got = clean && V.gain();
            if (g.skills) g.skills.gym(this.kind, this.hits / c.n, clean);      // (strength and stamina: skills.js)
            msg = `${c.title}: ${this.hits} of ${c.n} ${c.what}${spent ? ', then out of breath' : ''}.${clean ? ' Health restored.' : ''}${got ? ` Strength ${V.strength()} of 10.` : clean && V.strength() < 10 ? ' (No more strength to gain today.)' : ''}${rec ? '  (your best here)' : ''}`;
        }
        V.quit(msg);
    }
    camera(cam, dt) {
        const it = this.it, k = this.kind;
        if (k === 'karaoke') look(cam, wx(it, 0.9, 3.2), it.y + 1.6, wz(it, 0.9, 3.2), this.px, this.py + 1.2, this.pz);
        else if (this.dance) { const a = this.tk * 0.35; look(cam, this.px + Math.sin(a) * 3.3, this.py + 1.9, this.pz + Math.cos(a) * 3.3, this.px, this.py + 1.05, this.pz); }
        else if (k === 'weights') look(cam, wx(it, 1.5, 2.1), it.y + 1.45, wz(it, 1.5, 2.1), it.x, it.y + 0.8, it.z);
        else if (k === 'treadmill') look(cam, wx(it, 1.3, 2.5), it.y + 1.6, wz(it, 1.3, 2.5), it.x, it.y + 1.1, it.z);
        else look(cam, this.px - this.dx * 1.7 + this.dz * 0.9, this.py + 1.65, this.pz - this.dz * 1.7 - this.dx * 0.9, it.x, it.y + 1.3, it.z);
        void dt;
    }
    hud() {
        const c = this.cfg;
        this.V.hud(c.title, this.dance ? `Tips <b>$${this.score}</b> &middot; ${this.hits} in time, ${this.misses} missed &middot; ${this.last}` : `<b>${this.hits}</b> of ${c.n} ${c.what} &middot; ${this.misses} missed &middot; breath ${Math.max(0, Math.round(this.st / this.maxSt * 100))} % &middot; ${this.last}`, c.keys);
    }
    exit() {
        window.removeEventListener('keydown', this.onKey);
        if (this.it.t === 'benchfree') { this.it.t = 'weightbench'; this.V.I.propsDirty = true; }
        const el = this.V.el.lanes;
        if (el) { el.innerHTML = ''; el.classList.add('hidden'); }
        this.V.meter(null);
        this.cols = null;
    }
}

// ====================================================================== bowling
// The lane from above: s runs from the foul line (0) to the pit, x across it. The ball
// and the pins are discs that knock each other on; a pin that is hit goes over.
const LANE_HW = 0.53, HEAD = 7.1, PIN_R = 0.057, BALL_R = 0.108, PIT = 8.25;
const PIN_AT = [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3]];
export class Bowling {
    constructor(V, R, it) { this.V = V; this.R = R; this.it = it; this.name = 'bowling'; }
    enter() {
        const it = this.it, g = this.V.game;
        this.dx = it.dir[0]; this.dz = it.dir[1]; this.rx = -this.dz; this.rz = this.dx;       // along the lane, and across it
        this.fx = it.foul[0]; this.fz = it.foul[1]; this.y = it.y;
        const p = this.p = { x: new Float32Array(10), s: new Float32Array(10), vx: new Float32Array(10), vs: new Float32Array(10), st: new Uint8Array(10), tilt: new Float32Array(10), ax: new Float32Array(10), az: new Float32Array(10) };       // st: 0 standing, 1 going over, 2 gone
        void p;
        this.rolls = []; this.frame = 0; this.ball = 0; this.state = 'aim';
        this.sx = 0; this.aim = 0; this.pw = 0; this.pt = 0; this.charging = false; this.spin = 0;
        this.b = { x: 0, s: 0, vx: 0, vs: 0, on: false, gutter: false };
        this.wait = 0; this.last = 'Ten frames'; this.camS = 0; this.rollT = 0;
        if (it.pins) { it.pins.hidden = true; this.V.I.propsDirty = true; }
        this.rack();
        this.m = this.V.life.take();
        g.player.place(this.fx - this.dx * 0.7 - this.rx * 0.42, this.y, this.fz - this.dz * 0.7 - this.rz * 0.42, Math.atan2(this.dx, this.dz));
    }
    rack() { const p = this.p; for (let i = 0; i < 10; i++) { p.x[i] = PIN_AT[i][0] * 0.152; p.s[i] = HEAD + PIN_AT[i][1] * 0.264; p.vx[i] = 0; p.vs[i] = 0; p.st[i] = 0; p.tilt[i] = 0; } this.stood = 10; }
    standing() { let n = 0; for (let i = 0; i < 10; i++) if (this.p.st[i] === 0) n++; return n; }
    update(dt, inp) {
        const V = this.V, g = V.game, b = this.b;
        if (this.state === 'aim') {
            this.sx = clamp(this.sx + inp.moveX * dt * 0.5, -0.42, 0.42);
            this.aim = clamp(this.aim + inp.mx * 0.0009, -0.14, 0.14);
            if (inp.hold) { this.charging = true; this.pt += dt; const u = (this.pt / 1.0) % 2; this.pw = u < 1 ? u : 2 - u; }
            else if (this.charging) {
                this.charging = false;
                const v = 5.2 + this.pw * 4.2;
                b.x = this.sx; b.s = 0.15; b.vs = v * Math.cos(this.aim); b.vx = v * Math.sin(this.aim); b.on = true; b.gutter = false;
                this.spin = 0; this.pw = 0; this.pt = 0; this.state = 'roll'; this.rollT = 0;
                if (g.player.playUpperBody) g.player.playUpperBody('throw');
                if (g.audio) g.audio.knock(30);
            }
            V.meter(this.charging ? this.pw : null);
            // (the bowler stands beside the ball's line, not on it: the lane ahead is in view)
            g.player.pos.set(this.fx - this.dx * 0.7 + this.rx * (this.sx - 0.42), this.y, this.fz - this.dz * 0.7 + this.rz * (this.sx - 0.42));
        } else if (this.state === 'roll') {
            this.rollT += dt;
            // spin: A and D bend the ball's path while it rolls, more the further it has gone
            this.spin = clamp(this.spin + inp.moveX * dt * 2.2, -1, 1);
            const h = Math.min(dt, 0.05) / 4;
            let moving = false;
            for (let k = 0; k < 4; k++) moving = this.physics(h) || moving;
            if ((!b.on && !moving) || this.rollT > 9) { this.state = 'settle'; this.wait = 0.7; }
        } else if (this.state === 'settle') {
            const p = this.p;
            for (let i = 0; i < 10; i++) if (p.st[i] === 1) p.tilt[i] = Math.min(1, p.tilt[i] + dt * 4);
            this.wait -= dt;
            if (this.wait <= 0) this.scoreRoll();
        } else if (this.state === 'over') { this.wait -= dt; if (this.wait <= 0) { this.finish(); return; } }
        this.draw(dt);
    }
    physics(h) {
        const b = this.b, p = this.p;
        let moving = false;
        if (b.on) {
            moving = true;
            if (!b.gutter) {
                b.vx += this.spin * 2.4 * Math.min(1, b.s / 5) * h;
                b.x += b.vx * h;
                if (Math.abs(b.x) > LANE_HW) { b.gutter = true; b.x = Math.sign(b.x) * 0.64; b.vx = 0; if (this.V.game.audio) this.V.game.audio.knock(15); }
            }
            b.s += b.vs * h;
            b.vs = Math.max(2.5, b.vs - 0.25 * h);
            if (b.s > PIT) b.on = false;
        }
        for (let i = 0; i < 10; i++) {
            if (p.st[i] === 2) continue;
            // the ball meets a pin
            if (b.on && !b.gutter) this.knock(b.x, b.s, b.vx, b.vs, BALL_R, 4.5, i, true);
            if (p.st[i] !== 1) continue;
            const sp = Math.hypot(p.vx[i], p.vs[i]);
            p.tilt[i] = Math.min(1, p.tilt[i] + h * 5);
            if (sp < 0.04) { p.vx[i] = 0; p.vs[i] = 0; continue; }
            moving = true;
            const k = Math.max(0, sp - 2.2 * h) / sp;
            p.vx[i] *= k; p.vs[i] *= k;
            p.x[i] += p.vx[i] * h; p.s[i] += p.vs[i] * h;
            if (Math.abs(p.x[i]) > 0.72 || p.s[i] > PIT + 0.1) { p.st[i] = 2; continue; }
            // a pin on the move meets the others (lying down it sweeps wider)
            for (let j = 0; j < 10; j++) if (j !== i && p.st[j] !== 2) this.knock(p.x[i], p.s[i], p.vx[i], p.vs[i], PIN_R * (1 + p.tilt[i]), 1, j, false, i);
        }
        return moving;
    }
    // a moving disc at (x, s) with velocity (vx, vs), radius r and mass m meets pin i
    knock(x, s, vx, vs, r, m, i, ball, from = -1) {
        const p = this.p, b = this.b;
        const ddx = p.x[i] - x, dds = p.s[i] - s, rr = r + PIN_R * (p.st[i] === 1 ? 1 + p.tilt[i] * 0.6 : 1), d2 = ddx * ddx + dds * dds;
        if (d2 >= rr * rr || d2 < 1e-9) return;
        const d = Math.sqrt(d2), nx = ddx / d, ns = dds / d;
        const rel = (p.vx[i] - vx) * nx + (p.vs[i] - vs) * ns;
        if (rel >= 0) return;
        if (!ball && p.st[i] === 0 && -rel < 0.45) return;            // a nudge leaves a pin standing
        const pm = 0.7, imp = -(1 + 0.72) * rel / (1 / m + 1 / pm);
        p.vx[i] += nx * imp / pm; p.vs[i] += ns * imp / pm;
        if (ball) { b.vx -= nx * imp / m; b.vs -= ns * imp / m; } else if (from >= 0) { p.vx[from] -= nx * imp / m; p.vs[from] -= ns * imp / m; }
        if (p.st[i] === 0) { p.st[i] = 1; p.ax[i] = nx; p.az[i] = ns; if (this.V.game.audio) this.V.game.audio.knock(10); }
        p.x[i] += nx * (rr - d) * 0.5; p.s[i] += ns * (rr - d) * 0.5;
    }
    scoreRoll() {
        const V = this.V, p = this.p;
        const up = this.standing(), down = this.stood - up;
        this.stood = up;
        this.rolls.push(down);
        // what comes next: the frames' own rules
        const tenth = this.frame === 9;
        let newFrame = false, rerack = false, over = false;
        if (!tenth) {
            if (this.ball === 0 && up === 0) { this.last = 'STRIKE!'; newFrame = true; }
            else if (this.ball === 0) { this.last = down === 0 ? 'Gutter' : `${down} down`; this.ball = 1; }
            else { this.last = up === 0 ? 'Spare' : `${down} down, ${up} left standing`; newFrame = true; }
        } else {
            const r = this.rolls, i0 = this.tenthAt;
            const n = r.length - i0;
            if (n === 1) { if (up === 0) { this.last = 'STRIKE!'; rerack = true; } else this.last = `${down} down`; this.ball = 1; }
            else if (n === 2) {
                const strike1 = r[i0] === 10;
                if (strike1 || up === 0) { this.last = up === 0 ? (strike1 ? 'STRIKE!' : 'Spare') : `${down} down`; if (up === 0) rerack = true; this.ball = 2; } else { this.last = `${down} down`; over = true; }
            } else { this.last = up === 0 ? 'STRIKE!' : `${down} down`; over = true; }
        }
        V.flash(this.last, down > 0);
        for (let i = 0; i < 10; i++) if (p.st[i] === 1) p.st[i] = 2;        // the fallen are swept away
        if (this.m && (newFrame || over)) this.V.life.bowlFrame(this.m);      // (the other bowler's frame)
        if (newFrame) { this.frame++; this.ball = 0; this.rack(); if (this.frame === 9) this.tenthAt = this.rolls.length; }
        if (rerack) this.rack();
        if (over) { this.state = 'over'; this.wait = 1.2; } else { this.state = 'aim'; this.aim = 0; }
        this.b.on = false;
        V.hudT = 0;
    }
    // The score so far by the game's rules (a strike: ten and the next two balls; a spare: ten and the next).
    total() {
        const r = this.rolls;
        let t = 0, i = 0;
        for (let f = 0; f < 10 && i < r.length; f++) {
            if (r[i] === 10) { t += 10 + (r[i + 1] || 0) + (r[i + 2] || 0); i++; }
            else if (i + 1 < r.length && r[i] + r[i + 1] === 10) { t += 10 + (r[i + 2] || 0); i += 2; }
            else { t += r[i] + (r[i + 1] || 0); i += 2; }
        }
        return t;
    }
    sheet() {
        const r = this.rolls;
        let out = '', i = 0;
        for (let f = 0; f < 10 && i < r.length; f++) {
            if (f === 9) { let a = ''; for (let k = i; k < r.length; k++) a += r[k] === 10 ? 'X' : k > i && r[k - 1] !== 10 && r[k - 1] + r[k] === 10 ? '/' : r[k] === 0 ? '-' : r[k]; out += a; break; }
            if (r[i] === 10) { out += 'X '; i++; } else { out += `${r[i] === 0 ? '-' : r[i]}${i + 1 < r.length ? (r[i] + r[i + 1] === 10 ? '/' : r[i + 1] === 0 ? '-' : r[i + 1]) : ''} `; i += 2; }
        }
        return out.trim();
    }
    finish() {
        const V = this.V, s = this.R.site, sc = this.total();
        const rec = V.map.record(s, sc), pay = V.win(s, Math.max(0, sc - 70) * 1.5, 'bowling');
        if (sc >= 120 && V.game.audio) V.game.audio.fanfare();
        const theirs = this.m ? V.life.bowlTotal(this.m) : 0;
        V.quit(`Ten frames: ${sc} points${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}${this.m ? V.life.settle(this.m, sc > theirs, `${theirs} points`) : ''}`);
    }
    X(x, s) { return this.fx + this.dx * s + this.rx * x; }
    Z(x, s) { return this.fz + this.dz * s + this.rz * x; }
    draw(dt) {
        const K = this.V.kit, p = this.p, b = this.b, y = this.y + 0.036;
        let n = 0;
        for (let i = 0; i < 10; i++) {
            if (p.st[i] === 2) continue;
            let q = null;
            if (p.tilt[i] > 0) {
                // over, round the line across the way it was pushed (lane's axes to the world's)
                const wxp = this.rx * p.ax[i] + this.dx * p.az[i], wzp = this.rz * p.ax[i] + this.dz * p.az[i];
                _ax.set(wzp, 0, -wxp).normalize();
                q = _q2.setFromAxisAngle(_ax, p.tilt[i] * 1.5);
            }
            K.pins.put(n++, this.X(p.x[i], p.s[i]), y + (p.tilt[i] > 0 ? 0.04 * p.tilt[i] : 0), this.Z(p.x[i], p.s[i]), q, 1, 1, 1, 0xf4f1e8);
        }
        K.pins.show(n);
        let m = 0, gl = 0;
        if (this.state === 'aim') {
            K.balls.put(m++, this.X(this.sx, 0.15), y + BALL_R, this.Z(this.sx, 0.15), null, BALL_R, BALL_R, BALL_R, 0x16335f);
            // the line the ball will take
            const ca = Math.cos(this.aim), sa = Math.sin(this.aim);
            yawQ(Math.atan2(this.dx * ca + this.rx * sa, this.dz * ca + this.rz * sa));
            const cx = this.sx + Math.sin(this.aim) * 1.9, cs = 0.15 + Math.cos(this.aim) * 1.9;
            K.glow.put(gl++, this.X(cx, cs), y + 0.006, this.Z(cx, cs), _q, 0.03, 0.004, 3.4, 0xffd23f);
        } else if (b.on) K.balls.put(m++, this.X(b.x, b.s), y + (b.gutter ? 0.04 : BALL_R), this.Z(b.x, b.s), null, BALL_R, BALL_R, BALL_R, 0x16335f);
        K.balls.show(m); K.glow.show(gl);
        // the camera follows the ball down the lane a little way
        const want = this.state === 'roll' || this.state === 'settle' ? clamp(b.s - 2.2, 0, 3.6) : 0;
        this.camS += (want - this.camS) * Math.min(1, dt * 3);
    }
    camera(cam) {
        const s = this.camS - 2.7, x = this.sx * 0.6 + 0.22;
        look(cam, this.fx + this.dx * s + this.rx * x, this.y + 1.62 - this.camS * 0.14, this.fz + this.dz * s + this.rz * x, this.fx + this.dx * 7, this.y + 0.25, this.fz + this.dz * 7);
    }
    hud() {
        const f = Math.min(10, this.frame + 1);
        this.V.hud('Bowling', `Frame <b>${f}</b> of 10, ball ${this.ball + 1} &middot; <b>${this.total()}</b> points${this.m ? ` (${this.m.name} ${this.V.life.bowlTotal(this.m)})` : ''} &middot; ${this.sheet() || 'no balls yet'} &middot; ${this.last}`, this.state === 'roll' ? 'A, D: spin the ball left or right while it rolls   X: stop' : 'A, D: move   Mouse: the line   Hold the mouse button or Space, let go: bowl   X: stop');
    }
    exit() { if (this.it.pins) { this.it.pins.hidden = false; this.V.I.propsDirty = true; } this.V.meter(null); }
}
