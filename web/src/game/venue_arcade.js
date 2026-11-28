// The two games on the arcade's cabinets, both made for this game: Dockside Dash (a
// drive down a busy quay road seen from above) and Star Courier (a small ship against
// waves of drones). Each is drawn on a canvas of 256 by 192 that is the cabinet's screen
// (venues.js: a plane with the canvas as its texture); the canvas is drawn on only while
// its game is being played, and once more for the title card when it is over.
//
//   ARCADE[n]                      { id, title }
//   drawAttract(ctx, n, scores)    the title card with the high scores
//   new ArcadePlay(venues, room, cabinet)

const W = 256, H = 192;
export const ARCADE = [{ id: 'dash', title: 'Dockside Dash' }, { id: 'courier', title: 'Star Courier' }];
const CARS = ['#ff5a3a', '#ffd23f', '#4dff9a', '#29d8ff', '#e07bff', '#f4f1e8'];
function lcg(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const text = (x, t, px, py, size, col, align = 'center') => { x.font = `900 ${size}px monospace`; x.textAlign = align; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, px, py); };

export function drawAttract(x, n, scores) {
    x.fillStyle = n === 0 ? '#101a33' : '#07061c'; x.fillRect(0, 0, W, H);
    if (n === 0) {
        x.fillStyle = '#2a2c30'; x.fillRect(48, 0, 160, H);
        x.fillStyle = '#ffd23f'; for (let i = 0; i < 6; i++) { x.fillRect(86, i * 36 + 6, 4, 18); x.fillRect(126, i * 36 + 6, 4, 18); x.fillRect(166, i * 36 + 6, 4, 18); }
        car(x, 108, 132, '#29d8ff'); car(x, 148, 60, '#ff5a3a');
    } else {
        x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) x.fillRect((i * 67) % W, (i * 131) % H, 1, 1);
        ship(x, 128, 150); for (let i = 0; i < 5; i++) drone(x, 48 + i * 40, 40 + (i % 2) * 14, i);
    }
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, 0, W, 46); x.fillRect(0, 96, W, 96);
    text(x, ARCADE[n].title.toUpperCase(), 128, 24, 22, n === 0 ? '#ffd23f' : '#7dfcff');
    text(x, 'HIGH SCORES', 128, 108, 11, '#f4f1e8');
    for (let i = 0; i < 3; i++) text(x, `${i + 1}.  ${String(scores[i] || 0).padStart(6, '0')}`, 128, 124 + i * 13, 11, i === 0 ? '#ffd23f' : '#c8ccd2');
    text(x, 'INSERT COIN: E', 128, 176, 12, '#4dff9a');
}
function car(x, cx, cy, col) { x.fillStyle = '#101114'; x.fillRect(cx - 9, cy - 11, 18, 5); x.fillRect(cx - 9, cy + 6, 18, 5); x.fillStyle = col; x.fillRect(cx - 7, cy - 13, 14, 26); x.fillStyle = '#9fc4d8'; x.fillRect(cx - 5, cy - 6, 10, 5); x.fillRect(cx - 5, cy + 4, 10, 3); }
function ship(x, cx, cy) { x.fillStyle = '#7dfcff'; x.beginPath(); x.moveTo(cx, cy - 10); x.lineTo(cx + 9, cy + 8); x.lineTo(cx, cy + 4); x.lineTo(cx - 9, cy + 8); x.closePath(); x.fill(); x.fillStyle = '#ff5a3a'; x.fillRect(cx - 2, cy + 6, 4, 4); }
function drone(x, cx, cy, k) { x.fillStyle = CARS[k % 5]; x.fillRect(cx - 8, cy - 4, 16, 8); x.fillRect(cx - 4, cy - 7, 8, 14); x.fillStyle = '#07061c'; x.fillRect(cx - 3, cy - 2, 2, 3); x.fillRect(cx + 1, cy - 2, 2, 3); }

// ---------------------------------------------------------------------- Dockside Dash
class Dash {
    constructor(seed) {
        this.rnd = lcg(seed); this.x = 128; this.v = 130; this.t = 0; this.score = 0; this.lives = 3; this.safe = 1; this.over = false; this.off = 0; this.spawn = 0.6; this.crate = 2.5; this.hit = 0; this.n = 0;
        this.cars = Array.from({ length: 9 }, () => ({ on: false, x: 0, y: 0, v: 0, c: 0, crate: false }));
    }
    step(dt, inp) {
        if (this.over) return;
        this.t += dt;
        this.v = Math.min(330, Math.max(90, this.v + (inp.moveY * 90 + 5) * dt));
        this.x = Math.max(58, Math.min(198, this.x + inp.moveX * 120 * dt));
        this.off = (this.off + this.v * dt) % 36;
        this.score += this.v * dt * 0.1;
        if (this.safe > 0) this.safe -= dt;
        if (this.hit > 0) this.hit -= dt;
        this.spawn -= dt * (this.v / 150); this.crate -= dt;
        if (this.spawn <= 0) { this.spawn = Math.max(0.32, 0.85 - this.t * 0.008); this.put(false); }
        if (this.crate <= 0) { this.crate = 3 + this.rnd() * 2; this.put(true); }
        for (let i = 0; i < this.cars.length; i++) {
            const c = this.cars[i];
            if (!c.on) continue;
            c.y += (this.v - c.v) * dt;
            if (c.y > H + 20) { c.on = false; continue; }
            if (Math.abs(c.x - this.x) < (c.crate ? 13 : 14) && Math.abs(c.y - 150) < (c.crate ? 16 : 24)) {
                c.on = false;
                if (c.crate) this.score += 50;
                else if (this.safe <= 0) { this.lives--; this.safe = 1.6; this.hit = 0.4; this.v = 100; if (this.lives <= 0) this.over = true; }
            }
        }
    }
    // a car (or a crate to take) comes on at the top, in one of the four lanes
    put(crate) {
        let c = null;
        for (let i = 0; i < this.cars.length && !c; i++) if (!this.cars[i].on) c = this.cars[i];
        if (!c) return;
        c.on = true; c.crate = crate; c.y = -20;
        // (anywhere across the road, and every third car straight at the player: no safe place to sit)
        c.x = !crate && this.n++ % 3 === 2 ? this.x : 62 + this.rnd() * 132; c.v = crate ? 0 : 40 + this.rnd() * 60; c.c = Math.floor(this.rnd() * 6);
    }
    draw(x) {
        x.fillStyle = '#16335f'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#5a4a36'; x.fillRect(40, 0, 8, H); x.fillRect(208, 0, 8, H);
        x.fillStyle = this.hit > 0 ? '#5a2a2a' : '#2a2c30'; x.fillRect(48, 0, 160, H);
        x.fillStyle = '#e0b030';
        for (let y = -36 + this.off; y < H; y += 36) { x.fillRect(86, y, 4, 18); x.fillRect(126, y, 4, 18); x.fillRect(166, y, 4, 18); }
        // the quay: bollards and crates going by on both sides
        x.fillStyle = '#c8ccd2'; for (let y = -36 + this.off; y < H; y += 72) { x.fillRect(22, y, 8, 8); x.fillRect(226, y + 30, 8, 8); }
        for (const c of this.cars) { if (!c.on) continue; if (c.crate) { x.fillStyle = '#b08a58'; x.fillRect(c.x - 8, c.y - 8, 16, 16); x.fillStyle = '#ffd23f'; x.fillRect(c.x - 2, c.y - 8, 4, 16); } else car(x, c.x, c.y, CARS[c.c]); }
        if (this.safe <= 0 || Math.floor(this.t * 12) % 2) car(x, this.x, 150, '#29d8ff');
        x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, 0, W, 14);
        text(x, `SCORE ${String(Math.floor(this.score)).padStart(6, '0')}`, 4, 8, 10, '#f4f1e8', 'left');
        text(x, `${Math.round(this.v * 0.6)} KM/H`, 128, 8, 10, '#ffd23f');
        text(x, 'CARS ' + '#'.repeat(Math.max(0, this.lives)), W - 4, 8, 10, '#4dff9a', 'right');
    }
}

// ---------------------------------------------------------------------- Star Courier
class Courier {
    constructor(seed) {
        this.rnd = lcg(seed); this.x = 128; this.t = 0; this.score = 0; this.lives = 3; this.safe = 1; this.over = false; this.wave = 0; this.cool = 0; this.hit = 0;
        this.shots = Array.from({ length: 6 }, () => ({ on: false, x: 0, y: 0 }));
        this.dr = Array.from({ length: 14 }, () => ({ on: false, x: 0, y: 0, ph: 0, k: 0, boom: 0 }));
        this.stars = Array.from({ length: 36 }, (_, i) => ({ x: (i * 67) % W, y: (i * 131) % H, v: 12 + (i % 4) * 14 }));
        this.launch();
    }
    launch() {
        const n = Math.min(14, 6 + this.wave * 2);
        for (let i = 0; i < n; i++) { const d = this.dr[i]; d.on = true; d.boom = 0; d.x = 30 + (i % 7) * 32; d.y = -12 - Math.floor(i / 7) * 24; d.ph = this.rnd() * 6; d.k = i; }
        this.left = n;
    }
    step(dt, inp) {
        if (this.over) return;
        this.t += dt;
        this.x = Math.max(12, Math.min(W - 12, this.x + inp.moveX * 140 * dt));
        if (this.safe > 0) this.safe -= dt;
        if (this.hit > 0) this.hit -= dt;
        for (const s of this.stars) { s.y += s.v * dt; if (s.y > H) { s.y = 0; s.x = (s.x * 7 + 31) % W; } }
        this.cool -= dt;
        if (inp.hold && this.cool <= 0) { let s = null; for (let i = 0; i < this.shots.length && !s; i++) if (!this.shots[i].on) s = this.shots[i]; if (s) { s.on = true; s.x = this.x; s.y = 160; this.cool = 0.2; } }
        for (const s of this.shots) { if (!s.on) continue; s.y -= 270 * dt; if (s.y < -6) s.on = false; }
        const fall = 13 + this.wave * 3.5;
        for (const d of this.dr) {
            if (d.boom > 0) { d.boom -= dt; continue; }
            if (!d.on) continue;
            d.y += fall * dt; d.ph += dt * (1.6 + this.wave * 0.15);
            const dx = d.x + Math.sin(d.ph) * 16;
            for (const s of this.shots) if (s.on && Math.abs(s.x - dx) < 10 && Math.abs(s.y - d.y) < 9) { s.on = false; d.on = false; d.boom = 0.25; d.bx = dx; this.left--; this.score += 10 * (this.wave + 1); break; }
            if (!d.on) continue;
            const touch = Math.abs(dx - this.x) < 15 && Math.abs(d.y - 172) < 13;
            if (d.y > H - 6 || touch) {
                d.on = false; this.left--;
                if (this.safe <= 0 || !touch) { this.lives--; this.safe = 1.5; this.hit = 0.4; if (this.lives <= 0) this.over = true; }
            }
        }
        if (this.left <= 0 && !this.over) { this.wave++; this.score += 50; this.launch(); }
    }
    draw(x) {
        x.fillStyle = this.hit > 0 ? '#3a0a14' : '#07061c'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#f4f1e8'; for (const s of this.stars) x.fillRect(s.x, s.y, 1, s.v > 30 ? 2 : 1);
        for (const d of this.dr) {
            if (d.boom > 0) { x.fillStyle = '#ffd23f'; const r = (0.25 - d.boom) * 60; x.fillRect(d.bx - r, d.y - 1, r * 2, 2); x.fillRect(d.bx - 1, d.y - r, 2, r * 2); continue; }
            if (d.on) drone(x, d.x + Math.sin(d.ph) * 16, d.y, d.k);
        }
        x.fillStyle = '#4dff9a'; for (const s of this.shots) if (s.on) x.fillRect(s.x - 1, s.y - 5, 2, 8);
        if (this.safe <= 0 || Math.floor(this.t * 12) % 2) ship(x, this.x, 172);
        x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, 0, W, 14);
        text(x, `SCORE ${String(Math.floor(this.score)).padStart(6, '0')}`, 4, 8, 10, '#f4f1e8', 'left');
        text(x, `WAVE ${this.wave + 1}`, 128, 8, 10, '#ffd23f');
        text(x, 'SHIPS ' + '#'.repeat(Math.max(0, this.lives)), W - 4, 8, 10, '#4dff9a', 'right');
    }
}

// ---------------------------------------------------------------------- at the cabinet
export class ArcadePlay {
    constructor(V, R, it) { this.V = V; this.R = R; this.it = it; this.n = it.n; this.name = 'arcade'; }
    enter() {
        const V = this.V, it = this.it;
        this.scr = this.n === 0 ? V.scr.cabA : V.scr.cabB;
        this.g = this.n === 0 ? new Dash(41 + (V.hi(0).length + 1) * 7) : new Courier(53 + (V.hi(1).length + 1) * 11);
        this.endT = 0; this.paid = false;
        const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
        V.game.player.place(it.x + fx * 0.85, it.y, it.z + fz * 0.85, it.rot + Math.PI);
    }
    update(dt, inp) {
        const G = this.g, x = this.scr.ctx;
        const au = this.V.game.audio, sc0 = G.score, l0 = G.lives;
        if (!G.over) { const n = Math.max(1, Math.min(4, Math.ceil(dt / 0.034))); for (let k = 0; k < n && !G.over; k++) G.step(dt / n, inp); G.draw(x); }      // (small steps, so a slow frame does not carry a car through another)
        else {
            if (this.endT === 0) {
                G.draw(x);
                x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, 70, W, 52);
                text(x, 'GAME OVER', 128, 88, 22, '#ff5a3a'); text(x, `SCORE ${Math.floor(G.score)}`, 128, 110, 12, '#f4f1e8');
                this.V.hudT = 0;
            }
            this.endT += dt;
            if (this.endT > 2.2 || (this.endT > 0.6 && (inp.e || inp.click || inp.space))) { this.finish(); return; }
        }
        // the cabinet's sounds: a blip for points, a low buzz for a life
        if (au && au.ok) {
            if (G.lives < l0) au.tone(110, 0.08, 0.35, 'sawtooth', -40);
            else if (G.score - sc0 >= 10) au.tone(G.score - sc0 >= 50 ? 1320 : 880, 0.04, 0.08, 'square');
        }
        this.scr.changed();
    }
    finish() {
        const V = this.V, s = this.R.site, sc = Math.floor(this.g.score);
        const top = V.addHi(this.n, sc), rec = V.map.record(s, sc);
        const pay = V.win(s, Math.min(40, Math.round(sc / 50)), 'arcade');
        this.paid = true;
        V.quit(`${ARCADE[this.n].title}: ${sc} points${top ? ', the high score' : ''}${pay ? `  (tickets swapped for $${pay})` : ''}${rec ? '  (your best here)' : ''}`);
    }
    camera(cam) {
        const m = this.scr.mesh.position, it = this.it, fx = Math.sin(it.rot), fz = Math.cos(it.rot);
        cam.up.set(0, 1, 0); cam.position.set(m.x + fx * 0.58, m.y + 0.06, m.z + fz * 0.58); cam.lookAt(m);
    }
    hud() {
        const G = this.g;
        this.V.hud(ARCADE[this.n].title, `Score <b>${Math.floor(G.score)}</b> &middot; ${this.n === 0 ? 'cars' : 'ships'} left ${Math.max(0, G.lives)}${this.V.hi(this.n).length ? ` &middot; high score ${this.V.hi(this.n)[0]}` : ''}`,
            this.n === 0 ? 'A, D: steer   W, S: faster, slower   Miss the cars, take the crates   X: stop' : 'A, D: move   Hold Space or the mouse button: fire   X: stop');
    }
    exit() { drawAttract(this.scr.ctx, this.n, this.V.hi(this.n)); this.scr.changed(); }
}
