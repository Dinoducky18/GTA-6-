// The three short films of the cinemas, drawn by code on the screen's canvas (384 by
// 192) twelve times a second while one is showing: a title card, three scenes, the end.
// All three are made for this game.
//
//   FILMS[i]                 { title, kind, secs, draw(ctx, t, w, h) }
//   drawIdleScreen(ctx, cinema, titles)      what the screen shows between films

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const mix = (a, b, t) => rgb(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
function sky(x, w, h, top, bot) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, w, h); }
function card(x, w, h, big, small, col = '#f4f1e8') {
    x.fillStyle = '#050508'; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col;
    x.font = 'italic 700 30px serif'; x.fillText(big, w / 2, h / 2 - 8);
    x.font = '400 12px serif'; x.fillStyle = '#9aa3ad'; x.fillText(small, w / 2, h / 2 + 22);
}
function stars(x, w, h, n, a) { x.fillStyle = `rgba(255,255,255,${a})`; for (let i = 0; i < n; i++) x.fillRect(hash(i) * w, hash(i + 50) * h * 0.6, 1, 1); }
function rain(x, w, h, t, n, a) { x.strokeStyle = `rgba(170,200,255,${a})`; x.lineWidth = 1; x.beginPath(); for (let i = 0; i < n; i++) { const px = (hash(i) * w + t * 60) % w, py = (hash(i + 9) * h + t * 420 * (0.7 + hash(i + 3) * 0.6)) % h; x.moveTo(px, py); x.lineTo(px - 3, py + 9); } x.stroke(); }
// fade through black between scenes: 1 in the middle of a scene, 0 at its ends
const fade = (t, a, b) => Math.min(1, Math.min(t - a, b - t) / 0.7);
function dim(x, w, h, k) { if (k < 1) { x.fillStyle = `rgba(0,0,0,${(1 - Math.max(0, k)).toFixed(2)})`; x.fillRect(0, 0, w, h); } }

// ---------------------------------------------------------------------- The Last Lighthouse
function lighthouse(x, t, w, h) {
    if (t < 3) return card(x, w, h, 'The Last Lighthouse', 'a storm, a lamp, a small boat');
    if (t > 39) return card(x, w, h, 'The End', 'The Last Lighthouse');
    const sea = (y0, amp, sp, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, y0 + Math.sin(i * 0.05 + t * sp) * amp + Math.sin(i * 0.021 - t * sp * 0.6) * amp * 0.7); x.lineTo(w, h); x.fill(); };
    const tower = (bx, lit) => {
        x.fillStyle = '#1b1d24'; x.beginPath(); x.moveTo(bx - 40, 150); x.lineTo(bx - 14, 118); x.lineTo(bx + 30, 122); x.lineTo(bx + 50, 150); x.fill();
        x.fillStyle = '#e9e4d8'; x.beginPath(); x.moveTo(bx - 9, 120); x.lineTo(bx - 6, 58); x.lineTo(bx + 6, 58); x.lineTo(bx + 9, 120); x.fill();
        x.fillStyle = '#b0362c'; x.fillRect(bx - 8, 84, 16, 9); x.fillRect(bx - 7, 104, 14, 8);
        x.fillStyle = '#23262b'; x.fillRect(bx - 8, 50, 16, 9); x.fillRect(bx - 5, 44, 10, 6);
        x.fillStyle = lit ? '#ffe9a8' : '#555'; x.fillRect(bx - 4, 51, 8, 6);
    };
    if (t < 15) {
        // the lamp turning over a rising sea
        const k = (t - 3) / 12;
        sky(x, w, h, mix([20, 26, 60], [8, 8, 20], k), mix([70, 60, 90], [20, 22, 40], k));
        stars(x, w, h, 50, 0.7 * (1 - k));
        const a = t * 0.9, bx = 290;
        x.fillStyle = 'rgba(255,233,168,0.22)'; x.beginPath(); x.moveTo(bx, 54); x.lineTo(bx + Math.cos(a) * 420, 54 + Math.sin(a) * 60 - 20); x.lineTo(bx + Math.cos(a + 0.16) * 420, 54 + Math.sin(a + 0.16) * 60 + 20); x.fill();
        sea(132, 3 + k * 5, 1.2, '#16335f'); tower(bx, true); sea(150, 4 + k * 6, 1.7, '#0e2444'); sea(170, 5 + k * 6, 2.3, '#081830');
        dim(x, w, h, fade(t, 3, 15));
    } else if (t < 28) {
        // the boat in the storm
        const k = (t - 15) / 13, flash = hash(Math.floor(t * 3)) > 0.86;
        sky(x, w, h, flash ? '#8f97b8' : '#07080f', flash ? '#b9c2e0' : '#161a2c');
        const a = t * 0.9, bx = 330;
        x.fillStyle = 'rgba(255,233,168,0.2)'; x.beginPath(); x.moveTo(bx, 54); x.lineTo(bx - 420, 54 + Math.sin(a) * 70 - 24); x.lineTo(bx - 420, 54 + Math.sin(a) * 70 + 24); x.fill();
        sea(128, 9, 2.2, '#122a50'); tower(bx, true);
        const px = 30 + k * 220, py = 140 + Math.sin(px * 0.05 + t * 2.6) * 9, tilt = Math.cos(px * 0.05 + t * 2.6) * 0.3;
        x.save(); x.translate(px, py); x.rotate(tilt);
        x.fillStyle = '#5a3e26'; x.beginPath(); x.moveTo(-18, -4); x.lineTo(18, -4); x.lineTo(12, 5); x.lineTo(-12, 5); x.fill();
        x.fillStyle = '#e9e4d8'; x.beginPath(); x.moveTo(0, -30); x.lineTo(13, -6); x.lineTo(0, -6); x.fill(); x.fillRect(-1, -32, 2, 28);
        x.fillStyle = '#ffd23f'; x.fillRect(-9, -9, 3, 5);
        x.restore();
        sea(152, 11, 2.8, '#0b1e3c'); sea(174, 12, 3.4, '#06142a');
        rain(x, w, h, t, 90, 0.45);
        dim(x, w, h, fade(t, 15, 28));
    } else {
        // morning in the bay
        const k = (t - 28) / 11;
        sky(x, w, h, mix([40, 50, 90], [120, 170, 230], k), mix([200, 110, 80], [255, 220, 170], k));
        x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(120, 150 - k * 70, 16, 0, TAU); x.fill();
        sea(134, 2, 0.8, '#3a78b8'); tower(290, false);
        const px = 190 + k * 40, py = 141 + Math.sin(t * 1.2) * 1.5;
        x.fillStyle = '#5a3e26'; x.beginPath(); x.moveTo(px - 18, py - 4); x.lineTo(px + 18, py - 4); x.lineTo(px + 12, py + 5); x.lineTo(px - 12, py + 5); x.fill();
        x.fillStyle = '#e9e4d8'; x.beginPath(); x.moveTo(px, py - 30); x.lineTo(px + 13, py - 6); x.lineTo(px, py - 6); x.fill();
        sea(152, 2.5, 1.0, '#2c64a0'); sea(172, 3, 1.3, '#1f4f86');
        x.strokeStyle = '#f4f1e8'; x.lineWidth = 1.5; x.beginPath();
        for (let i = 0; i < 4; i++) { const gx = (60 + i * 70 + t * 14) % w, gy = 40 + i * 9 + Math.sin(t * 2 + i) * 4, f = Math.sin(t * 7 + i) * 3; x.moveTo(gx - 6, gy + f); x.lineTo(gx, gy); x.lineTo(gx + 6, gy + f); }
        x.stroke();
        dim(x, w, h, fade(t, 28, 39));
    }
}

// ---------------------------------------------------------------------- Gravel and Gold
function gravel(x, t, w, h) {
    if (t < 3) return card(x, w, h, 'Gravel and Gold', 'one old truck, one long road', '#ffd23f');
    if (t > 39) return card(x, w, h, 'The End', 'Gravel and Gold', '#ffd23f');
    const hills = (y0, sc, sp, col, amp) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 6) { const u = (i + t * sp) * sc; x.lineTo(i, y0 - Math.abs(Math.sin(u) + 0.5 * Math.sin(u * 2.7 + 1)) * amp); } x.lineTo(w, h); x.fill(); };
    const truck = (px, py, roll) => {
        x.fillStyle = '#8a3b32'; x.fillRect(px - 26, py - 16, 34, 12); x.fillRect(px + 8, py - 24, 16, 20); x.fillRect(px + 24, py - 12, 8, 8);
        x.fillStyle = '#9fc4d8'; x.fillRect(px + 11, py - 21, 10, 7);
        x.fillStyle = '#b08a58'; x.fillRect(px - 22, py - 22, 12, 6); x.fillRect(px - 8, py - 21, 9, 5);
        for (const wx of [px - 16, px + 18]) { x.fillStyle = '#141518'; x.beginPath(); x.arc(wx, py - 2, 6, 0, TAU); x.fill(); x.strokeStyle = '#9aa2aa'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(wx, py - 2); x.lineTo(wx + Math.cos(roll) * 5, py - 2 + Math.sin(roll) * 5); x.stroke(); }
    };
    if (t < 16) {
        // the road at sunset
        const k = (t - 3) / 13;
        sky(x, w, h, mix([60, 40, 110], [30, 20, 70], k), mix([255, 160, 70], [230, 90, 60], k));
        x.fillStyle = '#ffe08a'; x.beginPath(); x.arc(250, 96 + k * 22, 22, 0, TAU); x.fill();
        hills(128, 0.012, 14, '#7a3a3a', 46); hills(138, 0.03, 40, '#5a2a2e', 22);
        x.fillStyle = '#3a2416'; x.fillRect(0, 138, w, 54);
        x.fillStyle = '#6a5a48'; x.fillRect(0, 154, w, 22);
        x.fillStyle = '#e0b030'; for (let i = -1; i < 8; i++) x.fillRect(((i * 56 - t * 170) % (w + 56) + w + 56) % (w + 56) - 28, 164, 26, 2);
        truck(150, 160 + Math.sin(t * 9) * 0.8, t * 12);
        x.fillStyle = 'rgba(190,160,120,0.35)'; for (let i = 0; i < 6; i++) { const u = (t * 2 + i * 0.17) % 1; x.beginPath(); x.arc(120 - u * 70, 160 - u * 14, 4 + u * 10, 0, TAU); x.fill(); }
        dim(x, w, h, fade(t, 3, 16));
    } else if (t < 28) {
        // the camp fire
        sky(x, w, h, '#05060f', '#1a1630');
        stars(x, w, h, 90, 0.5 + 0.3 * Math.sin(t * 3));
        hills(150, 0.02, 0, '#15101c', 60);
        x.fillStyle = '#0d0a10'; x.fillRect(0, 150, w, 42);
        truck(270, 158, 0.6);
        const fx = 150, fl = 0.8 + 0.2 * Math.sin(t * 17) * Math.sin(t * 7.3);
        const g = x.createRadialGradient(fx, 152, 2, fx, 152, 90 * fl); g.addColorStop(0, 'rgba(255,170,60,0.55)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(fx - 100, 60, 200, 132);
        x.fillStyle = '#3a2416'; x.fillRect(fx - 14, 156, 28, 4);
        for (let i = 0; i < 5; i++) { const u = hash(Math.floor(t * 10) + i); x.fillStyle = i % 2 ? '#ffd23f' : '#ff7b29'; x.beginPath(); x.moveTo(fx - 10 + i * 5, 156); x.lineTo(fx - 8 + i * 5 + u * 4, 156 - 12 - u * 16 * fl); x.lineTo(fx - 5 + i * 5, 156); x.fill(); }
        // the driver by the fire
        x.fillStyle = '#1d1f24'; x.fillRect(fx - 44, 138, 9, 16); x.beginPath(); x.arc(fx - 39.5, 133, 5, 0, TAU); x.fill(); x.fillRect(fx - 50, 128, 21, 3);
        for (let i = 0; i < 4; i++) { const u = (t * 0.5 + i * 0.25) % 1; x.fillStyle = `rgba(255,200,90,${(1 - u).toFixed(2)})`; x.fillRect(fx - 6 + hash(i) * 12 + Math.sin(t + i) * 4, 140 - u * 70, 1.5, 1.5); }
        dim(x, w, h, fade(t, 16, 28));
    } else {
        // the valley of gold in the morning
        const k = (t - 28) / 11;
        sky(x, w, h, mix([70, 110, 190], [110, 170, 240], k), mix([255, 200, 150], [255, 240, 200], k));
        x.fillStyle = '#fff3c0'; x.beginPath(); x.arc(90, 70 - k * 20, 18, 0, TAU); x.fill();
        hills(120, 0.01, 6, '#8a6a4a', 50);
        x.fillStyle = '#d9a82a'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, 140); x.quadraticCurveTo(w / 2, 112, w, 136); x.lineTo(w, h); x.fill();
        for (let i = 0; i < 40; i++) { const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i * 1.7)); x.fillStyle = `rgba(255,245,170,${a.toFixed(2)})`; x.fillRect(hash(i) * w, 132 + hash(i + 20) * 56, 2, 2); }
        x.fillStyle = '#6a5a48'; x.beginPath(); x.moveTo(170, h); x.lineTo(210, h); x.lineTo(196, 128); x.lineTo(190, 128); x.fill();
        truck(lerp(120, 186, k), lerp(186, 150, k), t * 6 * (1 - k));
        dim(x, w, h, fade(t, 28, 39));
    }
}

// ---------------------------------------------------------------------- Neon Rain
function neon(x, t, w, h) {
    if (t < 3) return card(x, w, h, 'Neon Rain', 'a city that never dries', '#ff3fa4');
    if (t > 39) return card(x, w, h, 'The End', 'Neon Rain', '#ff3fa4');
    const COL = ['#ff3fa4', '#29d8ff', '#ffd23f', '#4dff9a', '#9a4dff'];
    const town = (y0, sp, dark, lit) => {
        for (let i = 0; i < 14; i++) {
            const bw = 22 + hash(i + sp) * 26, bx = ((i * 34 - t * sp) % (w + 60) + w + 60) % (w + 60) - 50, bh = 40 + hash(i * 3 + sp) * 80;
            x.fillStyle = dark; x.fillRect(bx, y0 - bh, bw, bh);
            if (lit) for (let r = 0; r < bh / 9 - 1; r++) for (let c = 0; c < bw / 7 - 1; c++) if (hash(i * 31 + r * 7 + c) > 0.55) { x.fillStyle = hash(i + r + c * 5) > 0.5 ? '#ffe9a8' : '#9fc4d8'; x.fillRect(bx + 3 + c * 7, y0 - bh + 4 + r * 9, 3, 4); }
        }
    };
    if (t < 15) {
        // the avenue of signs
        sky(x, w, h, '#0a0618', '#2a1040');
        town(150, 8, '#120a24', false); town(160, 22, '#1b1030', true);
        for (let i = 0; i < 6; i++) { const on = hash(i + Math.floor(t * 5) * 7) > 0.18, sx = ((i * 70 - t * 22) % (w + 80) + w + 80) % (w + 80) - 40; x.fillStyle = on ? COL[i % 5] : '#30243a'; x.fillRect(sx, 70 + (i % 3) * 16, 34, 9); x.fillRect(sx + 4, 82 + (i % 3) * 16, 5, 18); }
        x.fillStyle = '#0c0a14'; x.fillRect(0, 160, w, 32);
        for (let i = 0; i < 6; i++) { const sx = ((i * 70 - t * 22) % (w + 80) + w + 80) % (w + 80) - 40; x.fillStyle = COL[i % 5]; x.globalAlpha = 0.25; x.fillRect(sx, 164, 34, 22); x.globalAlpha = 1; }
        rain(x, w, h, t, 110, 0.4);
        dim(x, w, h, fade(t, 3, 15));
    } else if (t < 28) {
        // someone under an umbrella, a car going by
        sky(x, w, h, '#0c0820', '#30184a');
        town(150, 0, '#160e2a', true);
        x.fillStyle = '#ff3fa4'; x.fillRect(36, 74, 52, 12); x.fillStyle = '#29d8ff'; x.fillRect(290, 60, 40, 10); x.fillRect(304, 72, 6, 28);
        x.fillStyle = '#0c0a14'; x.fillRect(0, 150, w, 42);
        x.fillStyle = 'rgba(255,63,164,0.22)'; x.fillRect(36, 156, 52, 30); x.fillStyle = 'rgba(41,216,255,0.2)'; x.fillRect(290, 156, 40, 30);
        const px = 60 + (t - 15) * 16, st = Math.sin(t * 6) * 4;
        x.fillStyle = '#e9e4d8'; x.beginPath(); x.arc(px, 112, 16, Math.PI, 0); x.fill(); x.fillRect(px - 0.5, 112, 1, 16);
        x.fillStyle = '#1d1f24'; x.fillRect(px - 4, 122, 8, 18); x.beginPath(); x.arc(px, 119, 4, 0, TAU); x.fill();
        x.fillRect(px - 4, 140, 3, 12 + st * 0.3); x.fillRect(px + 1, 140, 3, 12 - st * 0.3);
        x.fillStyle = 'rgba(233,228,216,0.18)'; x.fillRect(px - 5, 154, 10, 24);
        const cx = w + 60 - ((t - 15) * 90) % (w + 160);
        x.fillStyle = '#23262b'; x.fillRect(cx - 30, 150, 60, 14); x.fillRect(cx - 18, 140, 34, 12);
        x.fillStyle = '#ffe9a8'; x.fillRect(cx - 32, 154, 4, 4); x.fillStyle = 'rgba(255,233,168,0.18)'; x.beginPath(); x.moveTo(cx - 32, 156); x.lineTo(cx - 110, 146); x.lineTo(cx - 110, 172); x.fill();
        x.fillStyle = '#c8102e'; x.fillRect(cx + 28, 154, 3, 4);
        rain(x, w, h, t, 120, 0.45);
        dim(x, w, h, fade(t, 15, 28));
    } else {
        // the roofs as the rain stops
        const k = (t - 28) / 11;
        sky(x, w, h, mix([12, 8, 32], [30, 40, 90], k), mix([48, 24, 74], [120, 110, 170], k));
        stars(x, w, h, 60, k * 0.8);
        x.fillStyle = '#f4f1e8'; x.beginPath(); x.arc(300, 46, 14, 0, TAU); x.fill(); x.fillStyle = mix([12, 8, 32], [30, 40, 90], k); x.beginPath(); x.arc(306, 42, 12, 0, TAU); x.fill();
        town(192, 0, '#0e0a1c', true);
        for (let i = 0; i < 6; i++) { const on = k < 0.25 + i * 0.12; x.fillStyle = on ? COL[i % 5] : '#221a30'; x.fillRect(20 + i * 62, 96 + (i % 3) * 14, 30, 8); }
        if (k < 0.7) rain(x, w, h, t, Math.round(110 * (1 - k / 0.7)), 0.4 * (1 - k / 0.7));
        dim(x, w, h, fade(t, 28, 39));
    }
}

export const FILMS = [
    { title: 'The Last Lighthouse', kind: 'a drama at sea', secs: 42, draw: lighthouse, tune: [0, 0, 3, 0, 7, 0, 3, 0, -2, 0, 3, 0, 5, 0, 3, null] },
    { title: 'Gravel and Gold', kind: 'a road film', secs: 42, draw: gravel, tune: [0, 4, 7, 4, 0, 4, 9, 7, 5, 9, 12, 9, 7, 4, 2, null] },
    { title: 'Neon Rain', kind: 'a city at night', secs: 42, draw: neon, tune: [0, null, 10, 7, null, 3, 5, null, 0, null, 12, 10, null, 7, 3, null] },
];

export function drawIdleScreen(x, cinema, titles) {
    const w = 384, h = 192;
    x.fillStyle = '#0a0a10'; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffc837'; x.font = '900 20px sans-serif'; x.fillText(String(cinema).toUpperCase(), w / 2, 34);
    x.fillStyle = '#9aa3ad'; x.font = '400 11px sans-serif'; x.fillText('NOW SHOWING', w / 2, 62);
    x.fillStyle = '#f4f1e8'; x.font = 'italic 700 17px serif';
    titles.forEach((t, i) => x.fillText(t, w / 2, 90 + i * 26));
    x.fillStyle = '#6d7278'; x.font = '400 10px sans-serif'; x.fillText('Tickets at the counter in the foyer', w / 2, 176);
}
