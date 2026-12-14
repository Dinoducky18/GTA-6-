// (round 30, details) The brand texture: every label, wrapper, cup, bag, newspaper, poster, sign and lorry side in
// the game's small things, painted in code (canvas shapes and lettering in the brands' colours; no image files) into
// one shared texture, so that a whole shelf of Doritos, Lay's and Coca-Cola is drawn with one texture and no extra
// draw calls.
//
// The layout is worked out without a canvas (cells packed in rows, in the order they are listed), so geometry can be
// built with the right texture coordinates before (or without) the painting. The texture is painted once, the first
// time it is asked for, at 2048 x 2048 (Full and HD), 1536 (Light) or 1024 (Mini); the layout is the same in all.
//
//   cell(id)            -> [u0, v0, u1, v1] the cell's rectangle in texture coordinates (v up), or the white cell
//   has(id)             -> whether the cell exists
//   WHITE_UV            -> [u, v] the middle of a plain white cell: a part with no label samples it (colour unchanged)
//   brandTexture()      -> the THREE.CanvasTexture (made and painted on first call)
//   PRODUCTS            -> lists of product ids by group (chips, soda, water, energy, beer, candy, gum, cereal, snacks,
//                          grocery, pharmacy, cups, ffbags, ffcups, papers, mags)
//   LIVERIES, BILLBOARDS, BUSADS, FUEL   -> the ids of lorry sides, billboards, bus-stop panels, petrol brands

import * as THREE from 'three';
import { EDITION } from '../../core/edition.js';
import { drawLogo } from '../../data/logos.js';

const S = 2048;           // the layout's size (logical pixels)
const PAD = 4;            // the margin round each cell, filled with the cell's edge colour (so mipmaps do not bleed)
export const ENTRIES = [];
const INDEX = new Map();

// ------------------------------------------------------------------ the layout
// add(id, w, h, bg, draw): a cell of w x h logical pixels, its background colour (also the margin's) and its painter
// (k: the cell is k times the painter's size: the big pictures are painted at three quarters, as they are seen from afar)
function add(id, w, h, bg, draw, k = 1) { if (!INDEX.has(id)) { INDEX.set(id, ENTRIES.length); ENTRIES.push({ id, w: Math.round(w * k), h: Math.round(h * k), pw: w, ph: h, k, bg, draw }); } }

// ------------------------------------------------------------------ painting helpers (ctx in the cell's pixels)
const TAU = Math.PI * 2;
const SANS = 'Arial Black, "Arial Bold", Arial, Helvetica, sans-serif';
const COND = 'Impact, "Arial Narrow", "Arial Black", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", Times, serif';
const SCRIPT = '"Brush Script MT", "Segoe Script", "Lucida Handwriting", Georgia, cursive';
function txt(c, t, x, y, size, col, o = {}) {
    const font = o.font || SANS, wt = o.weight || '900', it = o.italic ? 'italic ' : '';
    c.font = `${it}${wt} ${size}px ${font}`;
    c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
    const mw = o.max || 1e9, w = c.measureText(t).width;
    if (w > mw) c.font = `${it}${wt} ${size * mw / w}px ${font}`;
    if (o.stroke) { c.lineJoin = 'round'; c.strokeStyle = o.stroke; c.lineWidth = o.sw || size * 0.16; c.strokeText(t, x, y); }
    if (o.shadow) { c.fillStyle = o.shadow; c.fillText(t, x + size * 0.06, y + size * 0.06); }
    c.fillStyle = col; c.fillText(t, x, y);
}
function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
function circ(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function ell(c, x, y, rx, ry, col, rot = 0) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); }
function rrect(c, x, y, w, h, r, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); }
function grad(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / Math.max(1, stops.length - 1), s)); return g; }
function wave(c, w, y, amp, thick, col, phase = 0) {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, y);
    for (let x = 0; x <= w; x += 2) c.lineTo(x, y + Math.sin(x / w * TAU + phase) * amp);
    for (let x = w; x >= 0; x -= 2) c.lineTo(x, y + thick + Math.sin(x / w * TAU + phase + 0.5) * amp * 0.8);
    c.closePath(); c.fill();
}
function star(c, x, y, r, col, n = 5, inner = 0.45) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }
function logo(c, name, x, y, size) { try { return drawLogo(c, name, x, y, size); } catch (e) { return false; } }
// a shine down a bag or a bottle: lighter in the middle third
function sheen(c, w, h, a = 0.18) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.35, `rgba(255,255,255,${a * 0.8})`); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }
// a crimped edge at the top and bottom of a bag
function crimp(c, w, h, col) { c.fillStyle = col; for (const y of [0, h - 8]) { c.fillRect(0, y, w, 8); } c.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < w; x += 4) { c.fillRect(x, 0, 1.5, 8); c.fillRect(x, h - 8, 1.5, 8); } }
// a few chips / crisps / pieces in a window or on a bowl
function pieces(c, x, y, r, n, col, shape = 'tri', seed = 1) {
    let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) {
        const px = x + (rnd() - 0.5) * r * 2, py = y + (rnd() - 0.5) * r, a = rnd() * TAU, q = r * (0.28 + rnd() * 0.16);
        c.save(); c.translate(px, py); c.rotate(a); c.fillStyle = col; c.beginPath();
        if (shape === 'tri') { c.moveTo(0, -q); c.lineTo(q * 0.9, q * 0.6); c.lineTo(-q * 0.9, q * 0.6); }
        else if (shape === 'curl') { c.ellipse(0, 0, q * 1.2, q * 0.45, 0, 0, TAU); }
        else if (shape === 'ring') { c.arc(0, 0, q * 0.6, 0, TAU); c.arc(0, 0, q * 0.25, 0, TAU, true); }
        else c.ellipse(0, 0, q, q * 0.8, 0, 0, TAU);
        c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.stroke(); c.restore();
    }
}

// ------------------------------------------------------------------ the cells
add('white', 16, 16, '#ffffff', () => {});
add('grey', 16, 16, '#9a9ea4', () => {});
add('kraft', 16, 16, '#b98b56', () => {});

// ---- crisps and chips: bag fronts, 128 x 160
const BAG = (id, bg, draw) => add(id, 128, 160, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); sheen(c, w, h); });
BAG('doritos', '#c8102e', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#e0182f', '#a80d24']));
    c.fillStyle = '#111'; c.beginPath(); c.moveTo(w * 0.5, 22); c.lineTo(w * 0.94, 78); c.lineTo(w * 0.06, 78); c.closePath(); c.fill();
    c.strokeStyle = '#ff8a1a'; c.lineWidth = 3; c.stroke();
    txt(c, 'DORITOS', w / 2, 62, 24, '#fff', { italic: true, max: w * 0.8, stroke: '#111', sw: 3 });
    txt(c, 'NACHO CHEESE', w / 2, 92, 13, '#ffd200', { max: w * 0.86 });
    pieces(c, w / 2, 124, 38, 6, '#f39a1e', 'tri', 3); crimp(c, w, h, '#7a0a18');
});
BAG('doritos_cr', '#1555c0', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#2a6ae0', '#0f3f98']));
    c.fillStyle = '#111'; c.beginPath(); c.moveTo(w * 0.5, 22); c.lineTo(w * 0.94, 78); c.lineTo(w * 0.06, 78); c.closePath(); c.fill();
    c.strokeStyle = '#3ad0ff'; c.lineWidth = 3; c.stroke();
    txt(c, 'DORITOS', w / 2, 62, 24, '#fff', { italic: true, max: w * 0.8, stroke: '#111', sw: 3 });
    txt(c, 'COOL RANCH', w / 2, 92, 14, '#9fe8ff', { max: w * 0.86 });
    pieces(c, w / 2, 124, 38, 6, '#f5c24a', 'tri', 5); crimp(c, w, h, '#0b2c6a');
});
const laysMark = (c, w, y, r) => { circ(c, w / 2, y, r, '#ffd200'); circ(c, w / 2, y, r * 0.86, '#ffe14a'); c.fillStyle = '#e31b23'; c.beginPath(); c.moveTo(w / 2 - r * 1.25, y - r * 0.36); c.quadraticCurveTo(w / 2, y - r * 0.62, w / 2 + r * 1.25, y - r * 0.36); c.lineTo(w / 2 + r * 1.2, y + r * 0.34); c.quadraticCurveTo(w / 2, y + r * 0.1, w / 2 - r * 1.2, y + r * 0.34); c.closePath(); c.fill(); txt(c, "Lay's", w / 2, y - r * 0.12, r * 0.78, '#fff', { font: SERIF, weight: 'bold', italic: true, max: r * 2.2 }); };
BAG('lays', '#ffd200', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ffe03a', '#f6b800'])); laysMark(c, w, 52, 34); txt(c, 'CLASSIC', w / 2, 98, 14, '#c8102e', { max: w * 0.8 }); pieces(c, w / 2, 128, 36, 5, '#f2d27a', 'curl', 7); crimp(c, w, h, '#d99a00'); });
BAG('lays_sco', '#2f9a3e', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#3cb04a', '#227a30'])); laysMark(c, w, 52, 34); txt(c, 'SOUR CREAM', w / 2, 96, 12, '#fff', { max: w * 0.86 }); txt(c, '& ONION', w / 2, 110, 12, '#fff', { max: w * 0.8 }); pieces(c, w / 2, 134, 32, 4, '#f2d27a', 'curl', 9); crimp(c, w, h, '#1a5a24'); });
BAG('cheetos', '#f26c1e', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ff8a2a', '#e2561a']));
    txt(c, 'Cheetos', w / 2, 52, 30, '#ffd23a', { font: SANS, italic: true, max: w * 0.88, stroke: '#b8141c', sw: 5 });
    txt(c, 'CRUNCHY', w / 2, 84, 13, '#fff', { max: w * 0.8 });
    pieces(c, w / 2, 120, 38, 7, '#ff9a24', 'curl', 11); crimp(c, w, h, '#b8401a');
});
BAG('cheetos_fh', '#d6101a', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ef1d24', '#a80c14']));
    txt(c, 'Cheetos', w / 2, 50, 30, '#ffd23a', { italic: true, max: w * 0.88, stroke: '#600', sw: 5 });
    txt(c, "FLAMIN' HOT", w / 2, 84, 14, '#ffef5a', { max: w * 0.86, stroke: '#600', sw: 3 });
    pieces(c, w / 2, 122, 38, 7, '#e8241a', 'curl', 13); crimp(c, w, h, '#700');
});
BAG('ruffles', '#1d4f9e', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#2563c0', '#163c7a']));
    c.fillStyle = '#e31b23'; c.beginPath(); c.moveTo(8, 34); c.lineTo(w - 8, 28); c.lineTo(w - 12, 74); c.lineTo(12, 80); c.closePath(); c.fill();
    txt(c, 'Ruffles', w / 2, 54, 30, '#fff', { italic: true, max: w * 0.8, font: SERIF, weight: 'bold' });
    txt(c, 'ORIGINAL', w / 2, 98, 13, '#fff', { max: w * 0.8 });
    pieces(c, w / 2, 130, 34, 5, '#f2d27a', 'curl', 17); crimp(c, w, h, '#0f2a5a');
});
BAG('takis', '#5b2a86', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, ['#6e2fa8', '#3e1a62']));
    txt(c, 'Takis', w / 2, 50, 34, '#ffe23a', { italic: true, max: w * 0.86, stroke: '#d0101a', sw: 5 });
    txt(c, 'FUEGO', w / 2, 88, 18, '#ff3a1a', { max: w * 0.8, stroke: '#1a0a2a', sw: 3 });
    pieces(c, w / 2, 126, 36, 6, '#b8301a', 'curl', 19); crimp(c, w, h, '#2a0e44');
});
BAG('fritos', '#ffb81c', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ffc62e', '#f09a10']));
    ell(c, w / 2, 56, 52, 26, '#d6101a'); txt(c, 'Fritos', w / 2, 56, 30, '#ffe24a', { max: w * 0.76, font: SERIF, weight: 'bold' });
    txt(c, 'THE ORIGINAL', w / 2, 96, 12, '#7a1a0a', { max: w * 0.84 });
    pieces(c, w / 2, 128, 34, 7, '#d89a3a', 'curl', 23); crimp(c, w, h, '#b86a00');
});
BAG('goldfish', '#f58220', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ff9a30', '#e06a10']));
    rect(c, 0, 30, w, 40, '#1d4f9e'); txt(c, 'Goldfish', w / 2, 50, 26, '#fff', { max: w * 0.86, italic: true });
    for (let i = 0; i < 6; i++) { const x = 22 + (i % 3) * 40, y = 100 + Math.floor(i / 3) * 30; ell(c, x, y, 13, 7, '#ffb02a'); c.fillStyle = '#ffb02a'; c.beginPath(); c.moveTo(x + 10, y); c.lineTo(x + 19, y - 6); c.lineTo(x + 19, y + 6); c.fill(); }
    crimp(c, w, h, '#b85000');
});
// Pringles: a tube, its label wrapped round (128 x 96)
add('pringles', 128, 96, '#d0021b', (c, w, h) => {
    rect(c, 0, 0, w, h, '#d0021b');
    const x = w / 2; for (let i = 0; i < 4; i++) ell(c, x, 26 + i * 7, 22, 8, i % 2 ? '#f2c86a' : '#e8b850');
    txt(c, 'Pringles', x, 66, 20, '#fff', { max: w * 0.7, stroke: '#7a0010', sw: 3 }); txt(c, 'ORIGINAL', x, 84, 9, '#ffe6a0');
    rect(c, 0, 0, w, 4, '#900'); rect(c, 0, h - 4, w, 4, '#900');
});

// ---- soda, water, sports and energy drinks: the label wrapped round a can or bottle (128 x 64)
const WRAP = (id, bg, draw) => add(id, 128, 64, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); });
WRAP('coke', '#e41e2b', (c, w, h) => { wave(c, w, 44, 4, 6, '#fff', 0.4); txt(c, 'Coca-Cola', w / 2, 26, 26, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.78 }); txt(c, 'Coca-Cola', w / 2 - w, 26, 26, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.78 }); });
WRAP('dietcoke', '#c9ced3', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#b8bec4', '#e6e9ec', '#b8bec4'])); rect(c, w * 0.18, 0, 4, h, '#e41e2b'); txt(c, 'Diet', w / 2, 18, 14, '#111', { font: SERIF, weight: 'bold' }); txt(c, 'Coke', w / 2, 40, 26, '#e41e2b', { max: w * 0.6 }); });
WRAP('cokezero', '#111111', (c, w, h) => { txt(c, 'Coca-Cola', w / 2, 24, 24, '#e41e2b', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.78 }); txt(c, 'ZERO SUGAR', w / 2, 48, 12, '#fff', { max: w * 0.6 }); });
const globe = (c, x, y, r) => { circ(c, x, y, r, '#fff'); c.save(); c.beginPath(); c.arc(x, y, r * 0.9, 0, TAU); c.clip(); rect(c, x - r, y - r, r * 2, r * 0.9, '#e32934'); rect(c, x - r, y + r * 0.1, r * 2, r, '#004b93'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - r, y - r * 0.1); c.quadraticCurveTo(x, y + r * 0.5, x + r, y - r * 0.2); c.lineTo(x + r, y + r * 0.1); c.quadraticCurveTo(x, y + r * 0.6, x - r, y + r * 0.1); c.fill(); c.restore(); };
WRAP('pepsi', '#004b93', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#0a5ab0', '#00306a'])); globe(c, w * 0.3, h / 2, 18); txt(c, 'pepsi', w * 0.68, h / 2, 22, '#fff', { max: w * 0.46, font: SANS }); });
WRAP('dietpepsi', '#c9ced3', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#b8bec4', '#eef0f2', '#b8bec4'])); globe(c, w * 0.3, h / 2, 16); txt(c, 'diet', w * 0.68, h * 0.32, 12, '#004b93'); txt(c, 'pepsi', w * 0.68, h * 0.62, 18, '#004b93', { max: w * 0.46 }); });
WRAP('sprite', '#00a651', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#00b85a', '#007a3a'])); c.fillStyle = '#ffe600'; c.beginPath(); c.moveTo(0, 50); c.quadraticCurveTo(w / 2, 34, w, 54); c.lineTo(w, 60); c.quadraticCurveTo(w / 2, 42, 0, 58); c.fill(); txt(c, 'Sprite', w / 2, 26, 26, '#fff', { italic: true, max: w * 0.7, stroke: '#00552a', sw: 3 }); });
WRAP('drpepper', '#7a1c2e', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#8e2238', '#5a1020'])); txt(c, 'Dr Pepper', w / 2, h / 2, 22, '#fff', { max: w * 0.8, font: SERIF, weight: 'bold' }); rect(c, 0, 6, w, 2, '#c8a46a'); rect(c, 0, h - 8, w, 2, '#c8a46a'); });
WRAP('mtndew', '#1f7a2a', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#2aa03a', '#145a1e'])); txt(c, 'MTN', w / 2, 20, 18, '#fff', { stroke: '#e41e2b', sw: 3 }); txt(c, 'DEW', w / 2, 44, 24, '#fff', { stroke: '#e41e2b', sw: 3 }); });
WRAP('fanta', '#f57c00', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ff9a1a', '#e06400'])); c.fillStyle = '#3aa03a'; c.beginPath(); c.ellipse(w * 0.72, 14, 10, 5, -0.5, 0, TAU); c.fill(); txt(c, 'Fanta', w / 2, 34, 26, '#1e3a8a', { stroke: '#fff', sw: 4, max: w * 0.7 }); });
WRAP('dasani', '#e8f2fa', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ffffff', '#cfe4f4'])); rect(c, 0, h - 14, w, 14, '#0a6ab8'); txt(c, 'DASANI', w / 2, 26, 20, '#0a5aa8', { max: w * 0.7 }); txt(c, 'purified water', w / 2, h - 7, 8, '#fff', { weight: 'bold' }); });
WRAP('aquafina', '#1060b8', (c, w, h) => { rect(c, 0, 0, w, h, '#1060b8'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(w * 0.3, 30); c.lineTo(w * 0.42, 12); c.lineTo(w * 0.52, 26); c.lineTo(w * 0.6, 16); c.lineTo(w * 0.72, 30); c.fill(); txt(c, 'AQUAFINA', w / 2, 44, 17, '#fff', { max: w * 0.74 }); });
WRAP('gatorade', '#111111', (c, w, h) => { c.fillStyle = '#f26522'; c.beginPath(); c.moveTo(w * 0.5, 6); c.lineTo(w * 0.4, 34); c.lineTo(w * 0.5, 32); c.lineTo(w * 0.44, 58); c.lineTo(w * 0.62, 24); c.lineTo(w * 0.52, 26); c.lineTo(w * 0.6, 6); c.fill(); txt(c, 'GATORADE', w / 2, 48, 11, '#fff', { max: w * 0.6 }); txt(c, 'G', w * 0.2, h / 2, 24, '#f26522'); txt(c, 'G', w * 0.82, h / 2, 24, '#f26522'); });
WRAP('powerade', '#1a3c9a', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#2a5ad0', '#10286a'])); txt(c, 'POWERADE', w / 2, 30, 18, '#fff', { italic: true, max: w * 0.84 }); rect(c, 10, 44, w - 20, 3, '#5ad0ff'); });
WRAP('redbull', '#1b3d8f', (c, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) rect(c, i * 8, j * 8, 8, 8, '#c4ccd8'); rect(c, w * 0.5, 0, w * 0.5, h, '#1b3d8f'); circ(c, w * 0.74, 22, 9, '#ffcc00'); c.fillStyle = '#d6001c'; c.beginPath(); c.ellipse(w * 0.64, 28, 9, 5, -0.3, 0, TAU); c.ellipse(w * 0.84, 28, 9, 5, 0.3, 0, TAU); c.fill(); txt(c, 'Red Bull', w * 0.74, 48, 13, '#d6001c', { max: w * 0.46, stroke: '#fff', sw: 2 }); });
WRAP('monster', '#111111', (c, w, h) => { c.strokeStyle = '#7ad300'; c.lineWidth = 3; for (let k = 0; k < 3; k++) { c.beginPath(); const x0 = w * 0.36 + k * 10; c.moveTo(x0, 8); for (let y = 8; y < 50; y += 6) c.lineTo(x0 + ((y / 6) % 2 ? 3 : -3), y); c.stroke(); } txt(c, 'MONSTER', w / 2, 56, 10, '#fff', { max: w * 0.6 }); txt(c, 'ENERGY', w * 0.82, 30, 8, '#7ad300', { max: w * 0.3 }); });
WRAP('celsius', '#f4f4f4', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#ff5a7a', '#ffd24a', '#5ad0ff'])); rect(c, 0, 18, w, 26, '#fff'); txt(c, 'CELSIUS', w / 2, 31, 16, '#111', { max: w * 0.78 }); });
WRAP('budlight', '#1a4fa0', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#2a62c0', '#123a7a'])); txt(c, 'BUD', w / 2, 20, 18, '#fff'); txt(c, 'LIGHT', w / 2, 42, 18, '#fff'); rect(c, w * 0.2, 54, w * 0.6, 2, '#c8a46a'); });
WRAP('corona', '#f4efe0', (c, w, h) => { rect(c, 0, 0, w, h, '#f4efe0'); txt(c, 'Corona', w / 2, 26, 20, '#1d3c8a', { font: SERIF, weight: 'bold', max: w * 0.7 }); txt(c, 'Extra', w / 2, 46, 13, '#c8a020', { font: SCRIPT, weight: 'bold' }); });
WRAP('coors', '#cfd4da', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#b8bec6', '#eef1f4', '#b8bec6'])); c.fillStyle = '#4a8ad0'; c.beginPath(); c.moveTo(w * 0.25, 30); c.lineTo(w * 0.4, 10); c.lineTo(w * 0.5, 22); c.lineTo(w * 0.6, 8); c.lineTo(w * 0.75, 30); c.fill(); txt(c, 'Coors Light', w / 2, 46, 14, '#c8102e', { max: w * 0.8, font: SERIF, weight: 'bold' }); });
// cans of soup, ketchup and detergent wrapped round
WRAP('campbells', '#d6001c', (c, w, h) => { rect(c, 0, h / 2, w, h / 2, '#fff'); txt(c, "Campbell's", w / 2, 16, 15, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.8 }); txt(c, 'TOMATO', w / 2, 40, 11, '#d6001c'); txt(c, 'SOUP', w / 2, 54, 10, '#d6001c'); circ(c, w / 2, h / 2, 5, '#c8a020'); });
WRAP('heinz', '#c8102e', (c, w, h) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(w * 0.3, 8); c.lineTo(w * 0.7, 8); c.lineTo(w * 0.76, 30); c.lineTo(w * 0.5, 58); c.lineTo(w * 0.24, 30); c.closePath(); c.fill(); txt(c, 'HEINZ', w / 2, 24, 14, '#111', { max: w * 0.4 }); txt(c, 'KETCHUP', w / 2, 40, 8, '#c8102e'); });
WRAP('tide', '#f68b1f', (c, w, h) => { const x = w / 2, y = h / 2; circ(c, x, y, 26, '#f9d71c'); circ(c, x, y, 20, '#f68b1f'); circ(c, x, y, 14, '#1d4f9e'); txt(c, 'Tide', x, y, 16, '#fff', { max: 30 }); });
WRAP('starbucks_cup', '#ffffff', (c, w, h) => { if (!logo(c, 'starbucks', w / 2 - 20, h / 2 - 20, 40)) { circ(c, w / 2, h / 2, 20, '#00704a'); txt(c, 'STARBUCKS', w / 2, h / 2, 6, '#fff'); } rect(c, 0, h - 5, w, 5, '#e8e2d4'); });
WRAP('dunkin_cup', '#ffffff', (c, w, h) => { rect(c, 0, h - 14, w, 14, '#ff671f'); txt(c, "DUNKIN'", w / 2, 26, 18, '#ff671f', { max: w * 0.7 }); circ(c, w * 0.18, 26, 6, '#da1884'); circ(c, w * 0.82, 26, 6, '#da1884'); });
WRAP('mcd_cup', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, '#da291c'); c.strokeStyle = '#ffc72c'; c.lineWidth = 5; c.beginPath(); c.moveTo(w * 0.32, 52); c.bezierCurveTo(w * 0.34, 4, w * 0.48, 4, w * 0.5, 40); c.bezierCurveTo(w * 0.52, 4, w * 0.66, 4, w * 0.68, 52); c.stroke(); rect(c, 0, 0, w, 5, '#ffc72c'); });
WRAP('bk_cup', '#f5ebdc', (c, w, h) => { ell(c, w / 2, 22, 24, 10, '#f5a623'); ell(c, w / 2, 42, 24, 9, '#f5a623'); txt(c, 'BURGER KING', w / 2, 32, 9, '#d62300', { max: 46 }); rect(c, 0, h - 6, w, 6, '#502314'); });
WRAP('tb_cup', '#702082', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, ['#8a2aa0', '#4a1060'])); if (!logo(c, 'tacobell', w / 2 - 18, 6, 36)) circ(c, w / 2, 24, 14, '#fff'); txt(c, 'TACO BELL', w / 2, 54, 9, '#fff'); });
WRAP('cfa_cup', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 10, '#e51636'); rect(c, 0, h - 10, w, 10, '#e51636'); txt(c, 'Chick-fil-A', w / 2, h / 2, 16, '#e51636', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.8 }); });
WRAP('wendys_cup', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 8, '#e2203a'); rect(c, 0, h - 8, w, 8, '#1d4f9e'); txt(c, "Wendy's", w / 2, h / 2, 24, '#e2203a', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.8 }); });
WRAP('plaincup', '#f2efe8', (c, w, h) => { rect(c, 0, h - 14, w, 6, '#7a5030'); txt(c, 'HOT COFFEE', w / 2, 24, 11, '#7a5030'); });

// ---- candy bars and gum, wrappers (128 x 48)
const BAR = (id, bg, draw) => add(id, 128, 48, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(0, 4, w, 3); c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 3) { c.fillRect(0, y, 3, 1.5); c.fillRect(w - 3, y, 3, 1.5); } });
BAR('snickers', '#4a2c1a', (c, w, h) => txt(c, 'SNICKERS', w / 2, h / 2, 22, '#1c5aa8', { stroke: '#fff', sw: 4, max: w * 0.86 }));
BAR('mms', '#5a3018', (c, w, h) => { rect(c, 0, 0, w, h, '#ffd400'); circ(c, w * 0.22, h / 2, 12, '#3a2010'); txt(c, "m&m's", w * 0.58, h / 2, 20, '#fff', { stroke: '#5a3018', sw: 4, max: w * 0.6 }); circ(c, w * 0.15, 12, 6, '#d6001c'); circ(c, w * 0.28, 34, 6, '#1c5aa8'); });
BAR('reeses', '#f37021', (c, w, h) => txt(c, "REESE'S", w / 2, h / 2, 22, '#ffd400', { stroke: '#5a2a10', sw: 4, max: w * 0.86 }));
BAR('kitkat', '#d6001c', (c, w, h) => { ell(c, w / 2, h / 2, w * 0.36, h * 0.38, '#fff'); txt(c, 'KitKat', w / 2, h / 2, 20, '#d6001c', { max: w * 0.6 }); });
BAR('hersheys', '#3d2214', (c, w, h) => txt(c, "HERSHEY'S", w / 2, h / 2, 20, '#c8ccd2', { max: w * 0.86, font: SERIF, weight: 'bold' }));
BAR('skittles', '#c8102e', (c, w, h) => { const cols = ['#ff3a2a', '#ff9a1a', '#ffe02a', '#3ac83a', '#8a3ac8']; cols.forEach((k, i) => circ(c, 14 + i * 10, 38, 4, k)); txt(c, 'Skittles', w / 2 + 6, 20, 22, '#fff', { max: w * 0.7, stroke: '#600', sw: 3 }); });
BAR('twix', '#c8962a', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#e0b040', '#a87818'])); txt(c, 'TWIX', w / 2, h / 2, 26, '#d6001c', { stroke: '#fff', sw: 3 }); });
BAR('trident', '#1d6ad0', (c, w, h) => { rect(c, 0, 0, w * 0.3, h, '#fff'); txt(c, 'Trident', w * 0.64, h / 2, 18, '#fff', { max: w * 0.6 }); });
BAR('extra', '#1aa04a', (c, w, h) => { txt(c, 'Extra', w / 2, h / 2, 24, '#fff', { italic: true, max: w * 0.7 }); rect(c, 0, h - 8, w, 4, '#fff'); });
BAR('orbit', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 10, '#1d4f9e'); txt(c, 'Orbit', w / 2, h / 2 + 4, 22, '#1d4f9e', { max: w * 0.6 }); });

// ---- cereal and boxed snacks: box fronts (128 x 176)
const BOX = (id, bg, draw) => add(id, 128, 176, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); });
const bowl = (c, x, y, r, col, shape, seed) => { ell(c, x, y + r * 0.3, r * 1.2, r * 0.6, '#f4f4f4'); pieces(c, x, y - r * 0.05, r * 0.9, 9, col, shape, seed); ell(c, x, y + r * 0.42, r * 1.2, r * 0.36, '#e4e8ee'); };
BOX('cheerios', '#ffd400', (c, w, h) => { txt(c, 'Cheerios', w / 2, 34, 28, '#16264a', { max: w * 0.86 }); circ(c, w * 0.82, 64, 13, '#d6001c'); bowl(c, w / 2, 120, 34, '#c8902a', 'ring', 3); rect(c, 0, h - 14, w, 14, '#e8b800'); });
BOX('hncheerios', '#f3a11c', (c, w, h) => { txt(c, 'Honey Nut', w / 2, 22, 16, '#5a2a10', { max: w * 0.8 }); txt(c, 'Cheerios', w / 2, 44, 26, '#5a2a10', { max: w * 0.86 }); ell(c, w * 0.8, 80, 10, 8, '#ffd400'); bowl(c, w / 2, 126, 32, '#d8902a', 'ring', 4); });
BOX('frostedflakes', '#0065b3', (c, w, h) => { txt(c, 'Frosted', w / 2, 24, 22, '#fff', { max: w * 0.8 }); txt(c, 'Flakes', w / 2, 48, 26, '#fff', { max: w * 0.8 }); txt(c, 'FROSTED CORN FLAKES', w / 2, 70, 10, '#ffd400', { max: w * 0.9 }); bowl(c, w / 2, 126, 32, '#f2c04a', 'leaf', 5); });
BOX('frootloops', '#ff4f9a', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, ['#ff4f9a', '#ff8a2a', '#3aa0ff'])); txt(c, 'Froot', w / 2, 26, 24, '#fff', { stroke: '#7a1a8a', sw: 4 }); txt(c, 'Loops', w / 2, 52, 24, '#fff', { stroke: '#7a1a8a', sw: 4 }); const cols = ['#ff3a2a', '#ff9a1a', '#ffe02a', '#3ac83a', '#8a3ac8', '#3a8aff']; for (let i = 0; i < 12; i++) circ(c, 24 + (i % 4) * 26, 96 + Math.floor(i / 4) * 24, 9, cols[i % 6]); });
BOX('luckycharms', '#d6001c', (c, w, h) => { txt(c, 'Lucky', w / 2, 26, 24, '#ffd400', { stroke: '#004d2a', sw: 4 }); txt(c, 'Charms', w / 2, 54, 24, '#ffd400', { stroke: '#004d2a', sw: 4 }); star(c, 30, 92, 10, '#ffd400'); ell(c, 96, 96, 9, 11, '#3aa0ff'); circ(c, 64, 84, 7, '#ff6ab0'); bowl(c, w / 2, 136, 28, '#e8c88a', 'round', 6); });
BOX('capncrunch', '#ffd400', (c, w, h) => { rect(c, 0, 0, w, 64, '#1d4f9e'); txt(c, "Cap'n", w / 2, 22, 22, '#ffd400'); txt(c, 'Crunch', w / 2, 46, 24, '#fff', { stroke: '#d6001c', sw: 4 }); bowl(c, w / 2, 124, 32, '#f2b81a', 'round', 7); });
BOX('cheezit', '#d6001c', (c, w, h) => { txt(c, 'Cheez-It', w / 2, 30, 26, '#ffd400', { stroke: '#111', sw: 4, max: w * 0.9 }); for (let i = 0; i < 9; i++) { const x = 22 + (i % 3) * 34, y = 74 + Math.floor(i / 3) * 30; rect(c, x, y, 24, 24, '#f58220'); circ(c, x + 12, y + 12, 2, '#b8500a'); } });
BOX('ritz', '#d6001c', (c, w, h) => { rect(c, 0, 0, w, 26, '#1d4f9e'); ell(c, w / 2, 70, 44, 28, '#fff'); ell(c, w / 2, 70, 40, 24, '#d6001c'); txt(c, 'RITZ', w / 2, 70, 28, '#fff', { max: 70 }); circ(c, w / 2, 134, 26, '#e0a040'); circ(c, w / 2, 134, 22, '#f2c060'); });
BOX('oreo', '#0057a8', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#1a6ac0', '#003a7a'])); txt(c, 'OREO', w / 2, 40, 34, '#fff', { max: w * 0.86 }); for (let i = 0; i < 3; i++) { circ(c, 32 + i * 32, 110, 16, '#1a1210'); rect(c, 16 + i * 32, 106, 32, 6, '#f4f0e8'); } });
BOX('poptarts', '#1d6ad0', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#2a7ae0', '#c8d0dc'])); txt(c, 'Pop-Tarts', w / 2, 30, 22, '#fff', { stroke: '#d6001c', sw: 4, max: w * 0.9 }); rrect(c, 24, 70, 80, 64, 8, '#f2d29a'); rrect(c, 32, 78, 64, 48, 6, '#ff6ab0'); });
BOX('milk', '#ffffff', (c, w, h) => { rect(c, 0, 50, w, 40, '#1d6ad0'); txt(c, 'MILK', w / 2, 70, 28, '#fff'); txt(c, 'Whole · Vitamin D', w / 2, 104, 10, '#1d6ad0', { weight: 'bold' }); ell(c, w / 2, 140, 22, 14, '#f4f4f4'); circ(c, w / 2 - 8, 136, 5, '#111'); circ(c, w / 2 + 9, 142, 6, '#111'); });
BOX('oj', '#ff9a1a', (c, w, h) => { circ(c, w / 2, 96, 32, '#ffb02a'); circ(c, w / 2, 96, 26, '#ff8a10'); txt(c, 'Florida', w / 2, 24, 18, '#2a7a2a', { font: SCRIPT, weight: 'bold' }); txt(c, 'ORANGE JUICE', w / 2, 46, 12, '#fff', { max: w * 0.9 }); });
BOX('wonder', '#ffffff', (c, w, h) => { const cols = ['#e41e2b', '#ffd400', '#1d6ad0']; for (let i = 0; i < 8; i++) circ(c, 16 + (i % 4) * 32, 26 + Math.floor(i / 4) * 116, 12, cols[i % 3]); txt(c, 'Wonder', w / 2, 84, 30, '#1d4f9e', { stroke: '#fff', sw: 3, max: w * 0.9 }); txt(c, 'CLASSIC WHITE', w / 2, 110, 10, '#e41e2b'); });
BOX('bounty', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 40, '#1d6ad0'); txt(c, 'Bounty', w / 2, 22, 26, '#fff'); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) circ(c, 18 + i * 23, 62 + j * 22, 3, '#c8d8f0'); });
BOX('charmin', '#1d4f9e', (c, w, h) => { txt(c, 'Charmin', w / 2, 32, 26, '#fff', { font: SERIF, weight: 'bold' }); ell(c, w / 2, 104, 30, 34, '#e8f0fa'); circ(c, w / 2, 104, 10, '#c8d0dc'); });
// medicines and toiletries (small boxes)
BOX('tylenol', '#d6001c', (c, w, h) => { rect(c, 0, 70, w, 40, '#fff'); txt(c, 'TYLENOL', w / 2, 90, 22, '#d6001c', { max: w * 0.9 }); txt(c, 'Extra Strength', w / 2, 130, 12, '#fff'); });
BOX('advil', '#1d3c9a', (c, w, h) => { rect(c, 0, 50, w, 56, '#ffd400'); txt(c, 'Advil', w / 2, 78, 34, '#1d3c9a'); txt(c, 'Ibuprofen 200 mg', w / 2, 130, 11, '#fff', { weight: 'bold' }); });
BOX('bandaid', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 40, '#d6001c'); txt(c, 'BAND-AID', w / 2, 22, 20, '#fff', { max: w * 0.9 }); rrect(c, 18, 80, 92, 30, 14, '#e8b888'); rect(c, 50, 84, 28, 22, '#f4dcc0'); });
BOX('crest', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ffffff', '#d8e8f8'])); txt(c, 'Crest', w / 2, 60, 34, '#1d4f9e'); rect(c, 0, 100, w, 10, '#d6001c'); txt(c, 'CAVITY PROTECTION', w / 2, 128, 10, '#1d4f9e', { max: w * 0.9 }); });
BOX('pepto', '#ff9ac0', (c, w, h) => { txt(c, 'PEPTO', w / 2, 60, 28, '#fff', { stroke: '#d0407a', sw: 4 }); txt(c, 'BISMOL', w / 2, 92, 22, '#fff', { stroke: '#d0407a', sw: 4 }); });
// fast-food bags (128 x 160)
BAG('mcd_bag', '#b98b56', (c, w, h) => { rect(c, 0, 0, w, h, '#b98b56'); if (!logo(c, 'mcdonalds', w / 2 - 34, 34, 68)) { c.strokeStyle = '#ffc72c'; c.lineWidth = 8; c.beginPath(); c.moveTo(w * 0.28, 100); c.bezierCurveTo(w * 0.3, 30, w * 0.48, 30, w * 0.5, 80); c.bezierCurveTo(w * 0.52, 30, w * 0.7, 30, w * 0.72, 100); c.stroke(); } txt(c, 'OPEN 24 HOURS', w / 2, 128, 12, '#da291c', { italic: true, weight: 'bold' }); });
BAG('bk_bag', '#d6a86a', (c, w, h) => { rect(c, 0, 0, w, h, '#d6a86a'); ell(c, w / 2, 58, 44, 20, '#f5a623'); ell(c, w / 2, 102, 44, 18, '#f5a623'); txt(c, 'BURGER', w / 2, 74, 16, '#d62300'); txt(c, 'KING', w / 2, 90, 16, '#d62300'); });
BAG('tb_bag', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, '#f4f0f8'); if (!logo(c, 'tacobell', w / 2 - 34, 30, 68)) circ(c, w / 2, 64, 30, '#702082'); txt(c, 'TACO BELL', w / 2, 120, 16, '#702082'); });
BAG('cfa_bag', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, '#ffffff'); txt(c, 'Chick-fil-A', w / 2, 70, 24, '#e51636', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.86 }); rect(c, 0, h - 22, w, 8, '#e51636'); });
BAG('wendys_bag', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, '#ffffff'); rect(c, 0, 24, w, 10, '#e2203a'); txt(c, "Wendy's", w / 2, 76, 30, '#e2203a', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.86 }); txt(c, 'FRESH · NEVER FROZEN', w / 2, 112, 10, '#1d4f9e', { max: w * 0.9 }); rect(c, 0, h - 34, w, 10, '#1d4f9e'); });
BAG('subway_bag', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, h, '#f4f8f0'); txt(c, 'SUBWAY', w / 2, 74, 24, '#008c15', { max: w * 0.86 }); rect(c, 0, h - 30, w, 10, '#ffc600'); });
BAG('plainbag', '#b98b56', (c, w, h) => { rect(c, 0, 0, w, h, '#b98b56'); rect(c, 0, 0, w, 10, '#a07848'); });

// ---- newspapers and magazines (front pages 128 x 160, covers 96 x 128)
const PAPER = (id, name, font, col, sub) => add(id, 128, 160, '#f2f0ea', (c, w, h) => {
    rect(c, 0, 0, w, h, '#f2f0ea');
    if (id === 'usatoday') { circ(c, 22, 22, 14, '#009bff'); txt(c, 'USA TODAY', 76, 22, 16, '#111', { max: 84 }); }
    else txt(c, name, w / 2, 20, 18, col, { font, weight: 'bold', max: w * 0.94 });
    rect(c, 6, 34, w - 12, 1.5, '#111');
    txt(c, sub, w / 2, 48, 13, '#111', { font: SERIF, weight: 'bold', max: w * 0.9 });
    rect(c, 8, 60, 70, 52, '#8a96a4'); rect(c, 8, 60, 70, 30, '#a8b8c8');
    for (let i = 0; i < 9; i++) rect(c, 84, 62 + i * 6, 36, 2, '#888');
    for (let i = 0; i < 6; i++) { rect(c, 8, 118 + i * 6, 52, 2, '#888'); rect(c, 68, 118 + i * 6, 52, 2, '#888'); }
});
PAPER('usatoday', 'USA TODAY', SANS, '#111', 'STORM WATCH');
PAPER('wsj', 'THE WALL STREET JOURNAL.', SERIF, '#111', 'Markets Rally');
PAPER('nyt', 'The New York Times', '"Old English Text MT", "UnifrakturMaguntia", Georgia, serif', '#111', 'Senate Passes Bill');
PAPER('herald', 'Port Meridian Herald', SERIF, '#0b2a5a', 'HEAT WAVE HITS CITY');
const MAG = (id, name, col, bg) => add(id, 96, 128, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); ell(c, w / 2, 84, 26, 36, '#d8a888'); ell(c, w / 2, 58, 20, 22, '#e8b898'); ell(c, w / 2, 44, 22, 12, '#3a2414'); txt(c, name, w / 2, 16, 22, col, { max: w * 0.92 }); rect(c, 6, 104, 40, 4, '#fff'); rect(c, 6, 112, 30, 4, '#ffd400'); });
MAG('mag_people', 'People', '#e41e2b', '#f4ece4');
MAG('mag_time', 'TIME', '#e41e2b', '#2a3a4a');
MAG('mag_si', 'SPORTS ILLUSTRATED', '#fff', '#1d4f9e');
MAG('mag_cd', 'CAR and DRIVER', '#111', '#d8dee4');
MAG('mag_vogue', 'VOGUE', '#111', '#e8c8c8');

// ---- shelf furniture: price-tag strips, aisle headers, sale cards, posters
add('pricetags', 256, 24, '#f4f4f0', (c, w, h) => {
    rect(c, 0, 0, w, h, '#f4f4f0');
    const P = ['$1.99', '$2.49', '$4.29', '$3.79', '$0.99', '$5.49', '2/$5', '$2.99'];
    for (let i = 0; i < 8; i++) { const x = i * 32; const sale = i % 3 === 1; rect(c, x + 2, 2, 28, h - 4, sale ? '#ffe600' : '#ffffff'); rect(c, x + 2, h - 6, 28, 3, sale ? '#e41e2b' : '#1d6ad0'); txt(c, P[i], x + 16, 10, 10, '#111', { max: 26 }); }
});
const AISLE = [['1', 'CHIPS & SNACKS'], ['2', 'SODA · WATER · JUICE'], ['3', 'CANDY & GUM'], ['4', 'CEREAL & BREAKFAST'], ['5', 'HEALTH & BEAUTY'], ['6', 'HOUSEHOLD']];
AISLE.forEach(([n, t], i) => add(`aisle${i + 1}`, 256, 64, '#0b4a8a', (c, w, h) => { rect(c, 0, 0, w, h, '#0b4a8a'); rect(c, 0, 0, w, 6, '#ffd400'); circ(c, 30, h / 2 + 3, 20, '#fff'); txt(c, n, 30, h / 2 + 3, 24, '#0b4a8a'); txt(c, t, 150, h / 2 + 3, 20, '#fff', { max: 180 }); }));
const SALE = (id, bg, draw) => add(id, 128, 96, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); });
SALE('sale', '#e41e2b', (c, w, h) => { txt(c, 'SALE', w / 2, 36, 40, '#ffe600', { stroke: '#7a0010', sw: 4 }); txt(c, 'SAVE BIG', w / 2, 74, 16, '#fff'); });
SALE('sale2for5', '#ffe600', (c, w, h) => { txt(c, '2 for', w / 2, 24, 22, '#e41e2b'); txt(c, '$5', w / 2, 62, 48, '#e41e2b', { stroke: '#fff', sw: 3 }); });
SALE('bogo', '#e41e2b', (c, w, h) => { txt(c, 'BUY 1', w / 2, 24, 24, '#fff'); txt(c, 'GET 1', w / 2, 52, 24, '#ffe600'); txt(c, 'FREE', w / 2, 80, 22, '#fff'); });
SALE('price99', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 22, '#e41e2b'); txt(c, 'HOT PRICE', w / 2, 11, 14, '#fff'); txt(c, '99¢', w / 2, 60, 46, '#e41e2b'); });
SALE('new', '#1d6ad0', (c, w, h) => { star(c, w / 2, h / 2, 42, '#ffe600', 12, 0.78); txt(c, 'NEW!', w / 2, h / 2, 30, '#e41e2b'); });
SALE('cold', '#0a5ab8', (c, w, h) => { txt(c, 'ICE COLD', w / 2, 30, 24, '#fff', { max: w * 0.9 }); txt(c, 'DRINKS', w / 2, 66, 26, '#9fe0ff'); });
// posters, A4-ish (128 x 176) for walls, windows and doors
const POSTER = (id, bg, draw) => add(id, 128, 176, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); }, 0.75);
const bottle = (c, x, y, s, body, label, cap) => { c.fillStyle = body; c.beginPath(); c.moveTo(x - 6 * s, y); c.lineTo(x - 6 * s, y + 10 * s); c.quadraticCurveTo(x - 14 * s, y + 18 * s, x - 14 * s, y + 30 * s); c.lineTo(x - 14 * s, y + 70 * s); c.quadraticCurveTo(x - 14 * s, y + 76 * s, x - 8 * s, y + 76 * s); c.lineTo(x + 8 * s, y + 76 * s); c.quadraticCurveTo(x + 14 * s, y + 76 * s, x + 14 * s, y + 70 * s); c.lineTo(x + 14 * s, y + 30 * s); c.quadraticCurveTo(x + 14 * s, y + 18 * s, x + 6 * s, y + 10 * s); c.lineTo(x + 6 * s, y); c.closePath(); c.fill(); rect(c, x - 14 * s, y + 38 * s, 28 * s, 16 * s, label); rect(c, x - 7 * s, y - 5 * s, 14 * s, 6 * s, cap); };
POSTER('p_coke', '#e41e2b', (c, w, h) => { txt(c, 'Coca-Cola', w / 2, 30, 26, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.9 }); bottle(c, w / 2, 56, 1.2, '#3a1208', '#e41e2b', '#e41e2b'); txt(c, 'ICE COLD', w / 2, 162, 14, '#fff', { italic: true }); });
POSTER('p_pepsi', '#004b93', (c, w, h) => { globe(c, w / 2, 56, 30); txt(c, 'pepsi', w / 2, 112, 30, '#fff'); txt(c, 'ZERO SUGAR', w / 2, 146, 10, '#9fd0ff', { max: w * 0.9 }); });
POSTER('p_lottery', '#0b4a8a', (c, w, h) => { txt(c, 'FLORIDA', w / 2, 22, 18, '#fff'); txt(c, 'LOTTERY', w / 2, 44, 22, '#ffd400'); circ(c, w / 2, 96, 30, '#e41e2b'); txt(c, 'POWERBALL', w / 2, 96, 10, '#fff', { max: 56 }); txt(c, 'JACKPOT $412 MILLION', w / 2, 146, 10, '#fff', { max: w * 0.92 }); });
POSTER('p_megamillions', '#16264a', (c, w, h) => { star(c, w / 2, 64, 36, '#ffd400'); txt(c, 'MEGA', w / 2, 116, 24, '#ffd400'); txt(c, 'MILLIONS', w / 2, 140, 18, '#fff'); });
POSTER('p_monster', '#111111', (c, w, h) => { c.strokeStyle = '#7ad300'; c.lineWidth = 7; for (let k = 0; k < 3; k++) { c.beginPath(); const x0 = 40 + k * 22; c.moveTo(x0, 20); for (let y = 20; y < 120; y += 12) c.lineTo(x0 + ((y / 12) % 2 ? 6 : -6), y); c.stroke(); } txt(c, 'MONSTER', w / 2, 146, 20, '#fff'); });
POSTER('p_redbull', '#1b3d8f', (c, w, h) => { circ(c, w / 2, 60, 22, '#ffcc00'); ell(c, w / 2 - 20, 72, 22, 12, '#d6001c', -0.3); ell(c, w / 2 + 20, 72, 22, 12, '#d6001c', 0.3); txt(c, 'Red Bull', w / 2, 118, 26, '#fff'); txt(c, 'ENERGY DRINK', w / 2, 148, 11, '#ffcc00'); });
POSTER('p_doritos', '#111111', (c, w, h) => { c.fillStyle = '#e0182f'; c.beginPath(); c.moveTo(w / 2, 20); c.lineTo(w - 12, 120); c.lineTo(12, 120); c.closePath(); c.fill(); txt(c, 'DORITOS', w / 2, 92, 22, '#fff', { italic: true, max: w * 0.7 }); txt(c, 'NEW FLAVORS', w / 2, 150, 12, '#ff8a1a'); });
POSTER('p_gatorade', '#f26522', (c, w, h) => { c.fillStyle = '#111'; c.beginPath(); c.moveTo(70, 18); c.lineTo(46, 84); c.lineTo(66, 80); c.lineTo(52, 140); c.lineTo(92, 64); c.lineTo(72, 68); c.lineTo(90, 18); c.fill(); txt(c, 'GATORADE', w / 2, 160, 16, '#fff'); });
POSTER('p_dunkin', '#ff671f', (c, w, h) => { circ(c, w / 2, 70, 38, '#f2c08a'); circ(c, w / 2, 70, 30, '#da1884'); circ(c, w / 2, 70, 11, '#ff671f'); txt(c, "DUNKIN'", w / 2, 134, 24, '#fff'); });
POSTER('p_starbucks', '#00704a', (c, w, h) => { if (!logo(c, 'starbucks', w / 2 - 40, 20, 80)) circ(c, w / 2, 60, 40, '#fff'); txt(c, 'Pumpkin Spice', w / 2, 128, 15, '#fff', { max: w * 0.9 }); txt(c, 'IS BACK', w / 2, 150, 14, '#f2d29a'); });
POSTER('p_cfa', '#e51636', (c, w, h) => { txt(c, 'Chick-fil-A', w / 2, 40, 22, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.9 }); ell(c, w / 2, 100, 40, 24, '#e8a84a'); ell(c, w / 2, 92, 38, 10, '#f2c06a'); txt(c, 'CHICKEN SANDWICH', w / 2, 152, 11, '#fff'); });
POSTER('p_mcd', '#da291c', (c, w, h) => { if (!logo(c, 'mcdonalds', w / 2 - 36, 22, 72)) circ(c, w / 2, 58, 34, '#ffc72c'); txt(c, 'BIG MAC', w / 2, 120, 22, '#ffc72c'); txt(c, 'OPEN 24 HOURS', w / 2, 150, 13, '#fff', { italic: true }); });
POSTER('p_sprite', '#00a651', (c, w, h) => { txt(c, 'Sprite', w / 2, 44, 34, '#fff', { italic: true, stroke: '#00552a', sw: 4 }); bottle(c, w / 2, 68, 1.0, '#3ac86a', '#00a651', '#00a651'); txt(c, 'LEMON-LIME', w / 2, 160, 10, '#ffe600'); });
POSTER('p_lays', '#ffd200', (c, w, h) => { laysMark(c, w, 60, 44); txt(c, 'THE CLASSIC', w / 2, 124, 13, '#c8102e'); txt(c, 'POTATO CHIP', w / 2, 144, 13, '#c8102e'); });
POSTER('p_wendys', '#ffffff', (c, w, h) => { ell(c, w / 2, 70, 44, 14, '#d8a050'); rect(c, w / 2 - 44, 76, 88, 10, '#6a3a1a'); rect(c, w / 2 - 46, 86, 92, 6, '#3ac83a'); ell(c, w / 2, 96, 44, 10, '#d8a050'); txt(c, "Wendy's", w / 2, 128, 26, '#e2203a', { font: SCRIPT, weight: 'bold', italic: true }); txt(c, "DAVE'S SINGLE", w / 2, 156, 12, '#1d4f9e'); });
POSTER('p_powerade', '#1a3c9a', (c, w, h) => { txt(c, 'POWERADE', w / 2, 36, 18, '#fff', { italic: true }); bottle(c, w / 2, 58, 1.1, '#2a7ad0', '#111', '#111'); txt(c, 'SPORTS DRINK', w / 2, 160, 11, '#5ad0ff'); });
// door and window stickers (96 x 96)
const STICK = (id, bg, draw) => add(id, 96, 96, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); });
STICK('st_open24', '#d6001c', (c, w, h) => { txt(c, 'OPEN', w / 2, 30, 26, '#fff'); txt(c, '24', w / 2, 58, 24, '#ffe600'); txt(c, 'HOURS', w / 2, 82, 14, '#fff'); });
STICK('st_ebt', '#ffffff', (c, w, h) => { rect(c, 0, 0, w, 28, '#1d6ad0'); txt(c, 'WE ACCEPT', w / 2, 14, 12, '#fff'); txt(c, 'EBT', w / 2, 52, 26, '#1d6ad0'); txt(c, 'SNAP', w / 2, 80, 16, '#2a8a2a'); });
STICK('st_atm', '#1d4f9e', (c, w, h) => { txt(c, 'ATM', w / 2, 40, 32, '#fff'); txt(c, 'INSIDE', w / 2, 72, 16, '#ffd400'); });
STICK('st_lotto', '#0b4a8a', (c, w, h) => { txt(c, 'LOTTERY', w / 2, 30, 16, '#ffd400'); txt(c, 'SOLD', w / 2, 54, 18, '#fff'); txt(c, 'HERE', w / 2, 76, 18, '#fff'); });
STICK('st_beer', '#111111', (c, w, h) => { txt(c, 'ICE COLD', w / 2, 30, 16, '#9fe0ff'); txt(c, 'BEER', w / 2, 62, 28, '#ffd400'); });
STICK('st_cards', '#ffffff', (c, w, h) => { rrect(c, 6, 10, 40, 26, 4, '#1a1f71'); txt(c, 'VISA', 26, 23, 12, '#fff'); rrect(c, 50, 10, 40, 26, 4, '#222'); circ(c, 64, 23, 9, '#eb001b'); circ(c, 76, 23, 9, '#f79e1b'); rrect(c, 6, 44, 40, 26, 4, '#2e77bc'); txt(c, 'AMEX', 26, 57, 11, '#fff'); rrect(c, 50, 44, 40, 26, 4, '#f4f4f4'); txt(c, 'Pay', 70, 57, 12, '#111'); txt(c, 'CARDS ACCEPTED', w / 2, 84, 9, '#111'); });
STICK('st_nosmoke', '#ffffff', (c, w, h) => { circ(c, w / 2, h / 2, 40, '#d6001c'); circ(c, w / 2, h / 2, 33, '#fff'); rect(c, 22, 44, 52, 9, '#555'); c.save(); c.translate(w / 2, h / 2); c.rotate(-0.78); rect(c, -40, -4, 80, 8, '#d6001c'); c.restore(); });
STICK('st_ice', '#0a6ab8', (c, w, h) => { for (let i = 0; i < 6; i++) star(c, 12 + (i % 3) * 36, 12 + Math.floor(i / 3) * 72, 6, '#cfeaff', 6, 0.4); txt(c, 'ICE', w / 2, 48, 36, '#fff', { stroke: '#04305a', sw: 3 }); });
STICK('st_coffee', '#5a3018', (c, w, h) => { rrect(c, 30, 28, 36, 40, 4, '#f2efe8'); rect(c, 26, 26, 44, 6, '#222'); txt(c, 'FRESH', w / 2, 12, 12, '#f2d29a'); txt(c, 'COFFEE', w / 2, 82, 14, '#f2d29a'); });
STICK('st_hc', '#1d4f9e', (c, w, h) => { c.strokeStyle = '#fff'; c.lineWidth = 6; circ(c, 52, 22, 7, '#fff'); c.beginPath(); c.moveTo(50, 32); c.lineTo(48, 56); c.lineTo(68, 56); c.lineTo(76, 74); c.stroke(); c.beginPath(); c.arc(44, 62, 18, 0.6, 5.4); c.stroke(); });

// ---- machines and stands: a vending machine's front (128 x 256), an ice chest's front, the coffee station's sign
add('vend_coke', 128, 256, '#d6101e', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#c00a18', '#ea2030', '#c00a18']));
    txt(c, 'Coca-Cola', 56, 26, 22, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: 100 });
    rect(c, 8, 44, 88, 150, '#1a0a08'); bottle(c, 52, 66, 1.35, '#3a1208', '#e41e2b', '#e41e2b'); wave(c, 96, 172, 4, 6, '#fff', 0.4);
    rect(c, 100, 44, 22, 150, '#2a2c30'); for (let i = 0; i < 8; i++) rrect(c, 103, 50 + i * 16, 16, 12, 2, ['#e41e2b', '#c9ced3', '#111', '#00a651', '#f57c00', '#7a1c2e', '#1060b8', '#ffd400'][i]);
    rect(c, 104, 180, 14, 8, '#111'); rect(c, 8, 206, 112, 36, '#111'); rect(c, 12, 212, 104, 24, '#2a2c30'); txt(c, 'PUSH', w / 2, 224, 10, '#888');
    txt(c, 'ICE COLD', 50, 196, 9, '#fff', { italic: true });
});
add('vend_pepsi', 128, 256, '#004b93', (c, w, h) => {
    rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#00306a', '#0a5ab0', '#00306a']));
    globe(c, 28, 26, 16); txt(c, 'pepsi', 74, 26, 22, '#fff', { max: 60 });
    rect(c, 8, 48, 88, 146, '#04122a'); for (let i = 0; i < 3; i++) bottle(c, 26 + i * 26, 84, 0.7, '#1a0a08', '#004b93', '#004b93');
    rect(c, 100, 48, 22, 146, '#2a2c30'); for (let i = 0; i < 8; i++) rrect(c, 103, 54 + i * 16, 16, 12, 2, ['#004b93', '#c9ced3', '#1f7a2a', '#ffd400', '#f57c00', '#111', '#1060b8', '#e32934'][i]);
    rect(c, 8, 206, 112, 36, '#111'); rect(c, 12, 212, 104, 24, '#2a2c30'); txt(c, 'PUSH', w / 2, 224, 10, '#888');
});
add('vend_snack', 128, 256, '#2a2c30', (c, w, h) => {
    rect(c, 0, 0, w, h, '#2a2c30'); rect(c, 6, 10, 88, 190, '#0e1014');
    const it = ['doritos', 'lays', 'cheetos', 'snickers', 'reeses', 'kitkat', 'fritos', 'ruffles', 'mms', 'twix', 'takis', 'skittles'];
    const C = { doritos: '#c8102e', lays: '#ffd200', cheetos: '#f26c1e', snickers: '#4a2c1a', reeses: '#f37021', kitkat: '#d6001c', fritos: '#ffb81c', ruffles: '#1d4f9e', mms: '#ffd400', twix: '#c8962a', takis: '#5b2a86', skittles: '#c8102e' };
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const id = it[(r * 3 + k) % it.length]; rect(c, 10 + k * 28, 18 + r * 46, 24, 34, C[id]); rect(c, 10 + k * 28, 54 + r * 46, 26, 3, '#888'); txt(c, `${String.fromCharCode(65 + r)}${k + 1}`, 22 + k * 28, 61 + r * 46, 6, '#fff'); }
    rect(c, 98, 10, 24, 120, '#111'); rect(c, 102, 18, 16, 10, '#3aff7a'); for (let i = 0; i < 12; i++) rect(c, 102 + (i % 3) * 6, 40 + Math.floor(i / 3) * 10, 4, 6, '#888');
    rect(c, 6, 210, 116, 34, '#111'); txt(c, 'SNACKS', 108, 160, 8, '#ffd400', { max: 20 });
});
add('icechest', 256, 96, '#0a6ab8', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#1a8ae0', '#06498a'])); for (let i = 0; i < 10; i++) star(c, 14 + i * 26, 14, 6, '#cfeaff', 6, 0.4); txt(c, 'ICE', w / 2, 52, 44, '#fff', { stroke: '#04305a', sw: 5 }); txt(c, 'BAGGED ICE 10 LB · $3.49', w / 2, 84, 12, '#cfeaff'); });
add('coffeesign', 256, 64, '#3a2414', (c, w, h) => { rect(c, 0, 0, w, h, '#3a2414'); txt(c, 'FRESH BREWED COFFEE', w / 2, 22, 18, '#f2d29a', { max: w * 0.9 }); txt(c, 'ANY SIZE $1.29', w / 2, 46, 14, '#fff'); });
add('lottostand', 128, 128, '#0b4a8a', (c, w, h) => { rect(c, 0, 0, w, h, '#0b4a8a'); txt(c, 'FLORIDA LOTTERY', w / 2, 14, 12, '#ffd400', { max: w * 0.9 }); const cols = ['#e41e2b', '#ffd400', '#3ac83a', '#ff6ab0', '#3a8aff', '#f58220']; for (let i = 0; i < 12; i++) { const x = 8 + (i % 4) * 29, y = 28 + Math.floor(i / 4) * 32; rect(c, x, y, 26, 28, cols[i % 6]); rect(c, x + 3, y + 14, 20, 10, '#c8ccd2'); txt(c, `$${[1, 2, 5, 10, 20, 30][i % 6]}`, x + 13, y + 7, 8, '#fff'); } });
add('newsrack', 128, 64, '#c8102e', (c, w, h) => { rect(c, 0, 0, w, h, '#c8102e'); txt(c, 'NEWSPAPERS', w / 2, 20, 14, '#fff'); txt(c, 'MAGAZINES', w / 2, 44, 14, '#ffd400'); });

// ---- flyers stapled to poles (64 x 96) and the side of a case of soda (128 x 48)
const FLY = (id, bg, a, b, c2) => add(id, 64, 96, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); txt(c, a, w / 2, 16, 12, '#111', { max: w * 0.9 }); txt(c, b, w / 2, 40, 9, '#333', { max: w * 0.9, weight: 'bold' }); for (let i = 0; i < 4; i++) rect(c, 6, 54 + i * 6, w - 12, 2, '#777'); for (let i = 0; i < 6; i++) { rect(c, 4 + i * 10, h - 16, 7, 16, '#f4f4f0'); txt(c, c2, 7 + i * 10, h - 8, 5, '#111', { max: 14 }); } });
FLY('fl_band', '#ffe14a', 'LIVE MUSIC', 'FRI 9PM', '555');
FLY('fl_rent', '#ffffff', 'ROOM FOR RENT', '$650/mo', '555');
FLY('fl_lessons', '#9fe0ff', 'GUITAR', 'LESSONS', '555');
FLY('fl_lost', '#ffb0c8', 'LOST DOG', 'REWARD', '555');
add('case_coke', 128, 48, '#e41e2b', (c, w, h) => { rect(c, 0, 0, w, h, '#e41e2b'); txt(c, 'Coca-Cola', w / 2, h / 2, 22, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.8 }); txt(c, '24 CANS', w - 20, h - 8, 7, '#fff'); });
add('case_pepsi', 128, 48, '#004b93', (c, w, h) => { rect(c, 0, 0, w, h, '#004b93'); globe(c, 18, h / 2, 12); txt(c, 'pepsi', w / 2 + 12, h / 2, 22, '#fff', { max: w * 0.6 }); });
add('dumpster', 128, 64, '#2a5a3a', (c, w, h) => { rect(c, 0, 0, w, h, '#2a5a3a'); txt(c, 'WASTE PRO', w / 2, 20, 16, '#fff', { max: w * 0.8 }); txt(c, 'NO PARKING · 24 HR ACCESS', w / 2, 44, 7, '#ffe14a', { max: w * 0.9 }); });

// ---- the header over a row of drinks fridges (256 x 40)
const HEAD = (id, bg, draw) => add(id, 256, 40, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); });
HEAD('hd_coke', '#e41e2b', (c, w, h) => { wave(c, w, 30, 3, 5, '#fff', 0.3); txt(c, 'Coca-Cola', w / 2, 17, 24, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.6 }); });
HEAD('hd_pepsi', '#004b93', (c, w, h) => { globe(c, 30, h / 2, 15); txt(c, 'pepsi', w / 2 + 10, h / 2, 26, '#fff', { max: w * 0.6 }); });
HEAD('hd_energy', '#111111', (c, w, h) => { txt(c, 'ENERGY', w / 2, h / 2, 26, '#7ad300', { max: w * 0.7 }); });
HEAD('hd_beer', '#1a2a4a', (c, w, h) => { txt(c, 'ICE COLD BEER', w / 2, h / 2, 22, '#ffd400', { max: w * 0.8 }); });
HEAD('hd_water', '#0a6ab8', (c, w, h) => { txt(c, 'WATER · SPORTS DRINKS', w / 2, h / 2, 18, '#fff', { max: w * 0.9 }); });
HEAD('hd_dairy', '#ffffff', (c, w, h) => { rect(c, 0, h - 8, w, 8, '#1d6ad0'); txt(c, 'DAIRY · JUICE', w / 2, 16, 20, '#1d6ad0', { max: w * 0.9 }); });

// ---- lorry sides (512 x 224): the brand's livery
const SIDE = (id, bg, draw) => add(id, 512, 224, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); }, 0.75);
SIDE('lv_coke', '#e41e2b', (c, w, h) => { wave(c, w, 150, 12, 22, '#fff', 0.2); txt(c, 'Coca-Cola', w * 0.42, 82, 96, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.7 }); bottle(c, w * 0.86, 30, 2.2, '#3a1208', '#fff', '#e41e2b'); txt(c, 'ICE COLD', w * 0.3, 196, 24, '#fff', { italic: true }); });
SIDE('lv_pepsi', '#004b93', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, 0, ['#00306a', '#0a5ab0'])); globe(c, w * 0.2, h / 2, 74); txt(c, 'pepsi', w * 0.62, h / 2, 110, '#fff', { max: w * 0.5 }); rect(c, 0, h - 20, w, 8, '#e32934'); });
SIDE('lv_fritolay', '#ffd200', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, 0, h, ['#ffe03a', '#f6b800'])); txt(c, 'Frito·Lay', w * 0.3, 52, 56, '#d6001c', { max: w * 0.5, stroke: '#fff', sw: 6 }); laysMark(c, w * 0.34 * 2, 140, 48); const B = [['DORITOS', '#c8102e'], ['Cheetos', '#f26c1e'], ['Ruffles', '#1d4f9e'], ['Fritos', '#ffb81c'], ['Tostitos', '#2a8a3a']]; B.forEach(([t, k], i) => { rrect(c, 300 + (i % 2) * 104, 26 + Math.floor(i / 2) * 64, 96, 54, 8, k); txt(c, t, 348 + (i % 2) * 104, 53 + Math.floor(i / 2) * 64, 18, '#fff', { max: 86 }); }); });
SIDE('lv_fedex', '#ffffff', (c, w, h) => { rect(c, 0, h - 40, w, 40, '#4d148c'); txt(c, 'Fed', w * 0.36, 104, 120, '#4d148c', { align: 'right', font: 'Arial, Helvetica, sans-serif', weight: 'bold' }); txt(c, 'Ex', w * 0.36, 104, 120, '#ff6600', { align: 'left', font: 'Arial, Helvetica, sans-serif', weight: 'bold' }); txt(c, 'Ground', w * 0.78, 150, 30, '#4d148c', { weight: 'bold' }); });
SIDE('lv_ups', '#4a2c1a', (c, w, h) => { rect(c, 0, 0, w, h, '#4a2c1a'); c.fillStyle = '#ffb500'; c.beginPath(); c.moveTo(w * 0.42, 34); c.quadraticCurveTo(w * 0.5, 22, w * 0.58, 34); c.lineTo(w * 0.58, 130); c.quadraticCurveTo(w * 0.58, 180, w * 0.5, 196); c.quadraticCurveTo(w * 0.42, 180, w * 0.42, 130); c.closePath(); c.fill(); txt(c, 'ups', w / 2, 116, 52, '#4a2c1a', { font: 'Arial, Helvetica, sans-serif', weight: 'bold', max: 70 }); });
SIDE('lv_amazon', '#232f3e', (c, w, h) => { rect(c, 0, 0, w, h, '#1a4fa0'); txt(c, 'amazon', w / 2, 92, 96, '#fff', { font: 'Arial, Helvetica, sans-serif', weight: 'bold', max: w * 0.7 }); c.strokeStyle = '#ff9900'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.32, 132); c.quadraticCurveTo(w * 0.5, 168, w * 0.66, 128); c.stroke(); c.beginPath(); c.moveTo(w * 0.62, 122); c.lineTo(w * 0.67, 128); c.lineTo(w * 0.64, 138); c.stroke(); txt(c, 'prime', w / 2, 196, 30, '#9fd0ff', { italic: true }); });
SIDE('lv_publix', '#3f8f29', (c, w, h) => { if (!logo(c, 'publix', 24, 32, 160)) circ(c, 104, 112, 80, '#fff'); txt(c, 'Publix', w * 0.66, 100, 90, '#fff', { font: SERIF, weight: 'bold', max: w * 0.55 }); txt(c, 'Fresh groceries daily', w * 0.66, 170, 22, '#fff', { italic: true, max: w * 0.55 }); });

// ---- billboards (512 x 176) and bus-stop panels (160 x 256)
const BB = (id, bg, draw) => add(id, 512, 176, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); }, 0.75);
BB('bb_coke', '#e41e2b', (c, w, h) => { wave(c, w, 128, 10, 18, '#fff', 0.2); txt(c, 'Coca-Cola', w * 0.38, 70, 86, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.66 }); bottle(c, w * 0.85, 22, 1.8, '#3a1208', '#e41e2b', '#e41e2b'); });
BB('bb_mcd', '#da291c', (c, w, h) => { if (!logo(c, 'mcdonalds', 26, 22, 132)) circ(c, 92, 88, 60, '#ffc72c'); txt(c, 'OPEN 24 HOURS', w * 0.64, 70, 48, '#fff', { italic: true, weight: 'bold', max: w * 0.6 }); txt(c, 'NEXT EXIT · OPEN 24 HRS', w * 0.64, 130, 24, '#ffc72c'); });
BB('bb_pepsi', '#004b93', (c, w, h) => { globe(c, 90, h / 2, 64); txt(c, 'pepsi', w * 0.6, 76, 90, '#fff'); txt(c, 'ZERO SUGAR · MAX TASTE', w * 0.6, 140, 22, '#9fd0ff'); });
BB('bb_doritos', '#111111', (c, w, h) => { c.fillStyle = '#e0182f'; c.beginPath(); c.moveTo(90, 10); c.lineTo(170, 160); c.lineTo(10, 160); c.closePath(); c.fill(); txt(c, 'DORITOS', w * 0.62, 76, 70, '#fff', { italic: true, max: w * 0.6 }); txt(c, 'NEW FLAVORS', w * 0.62, 136, 28, '#ff8a1a'); });
BB('bb_starbucks', '#00704a', (c, w, h) => { if (!logo(c, 'starbucks', 24, 16, 144)) circ(c, 96, 88, 70, '#fff'); txt(c, 'Handcrafted coffee', w * 0.64, 70, 34, '#fff', { max: w * 0.6, font: SERIF, weight: 'bold' }); txt(c, 'Order ahead in the app', w * 0.64, 124, 22, '#d4e9e2'); });
BB('bb_gatorade', '#f26522', (c, w, h) => { c.fillStyle = '#111'; c.beginPath(); c.moveTo(110, 10); c.lineTo(70, 96); c.lineTo(100, 92); c.lineTo(78, 168); c.lineTo(150, 72); c.lineTo(118, 76); c.lineTo(150, 10); c.fill(); txt(c, 'GATORADE', w * 0.62, 72, 66, '#fff', { max: w * 0.6 }); txt(c, 'THIRST QUENCHER', w * 0.62, 134, 28, '#111'); });
BB('bb_redbull', '#1b3d8f', (c, w, h) => { circ(c, 110, 80, 40, '#ffcc00'); ell(c, 70, 100, 44, 22, '#d6001c', -0.3); ell(c, 150, 100, 44, 22, '#d6001c', 0.3); txt(c, 'Red Bull', w * 0.66, 72, 70, '#fff', { max: w * 0.56 }); txt(c, 'ENERGY DRINK', w * 0.66, 132, 24, '#ffcc00'); });
BB('bb_tacobell', '#702082', (c, w, h) => { rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, ['#8a2aa0', '#3a0a50'])); if (!logo(c, 'tacobell', 30, 20, 136)) circ(c, 96, 88, 60, '#fff'); txt(c, 'TACO TUESDAY', w * 0.64, 76, 70, '#fff', { max: w * 0.6 }); txt(c, 'Late night menu · drive-thru', w * 0.64, 134, 22, '#e0b0f0'); });
BB('bb_cfa', '#ffffff', (c, w, h) => { txt(c, 'Chick-fil-A', w * 0.4, 70, 74, '#e51636', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.7 }); txt(c, 'CHICKEN SANDWICH', w * 0.4, 136, 34, '#111', { max: w * 0.7 }); ell(c, w * 0.86, 100, 58, 26, '#e8a84a'); ell(c, w * 0.86, 88, 56, 14, '#f2c06a'); });
BB('bb_monster', '#111111', (c, w, h) => { c.strokeStyle = '#7ad300'; c.lineWidth = 12; for (let k = 0; k < 3; k++) { c.beginPath(); const x0 = 40 + k * 36; c.moveTo(x0, 16); for (let y = 16; y < 160; y += 16) c.lineTo(x0 + ((y / 16) % 2 ? 10 : -10), y); c.stroke(); } txt(c, 'MONSTER ENERGY', w * 0.64, 76, 54, '#fff', { max: w * 0.6 }); txt(c, 'ENERGY', w * 0.64, 132, 26, '#7ad300'); });
BB('bb_lottery', '#0b4a8a', (c, w, h) => { circ(c, 96, 88, 70, '#e41e2b'); txt(c, 'POWERBALL', 96, 88, 22, '#fff', { max: 120 }); txt(c, 'JACKPOT', w * 0.64, 50, 34, '#ffd400'); txt(c, '$412 MILLION', w * 0.64, 100, 58, '#fff', { max: w * 0.6 }); txt(c, 'FLORIDA LOTTERY', w * 0.64, 150, 22, '#ffd400'); });
BB('bb_amazon', '#232f3e', (c, w, h) => { txt(c, 'amazon', w * 0.42, 70, 90, '#fff', { font: 'Arial, Helvetica, sans-serif', weight: 'bold', max: w * 0.66 }); c.strokeStyle = '#ff9900'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.22, 112); c.quadraticCurveTo(w * 0.42, 146, w * 0.6, 108); c.stroke(); txt(c, 'Same-day delivery', w * 0.82, 130, 22, '#ff9900', { max: w * 0.3 }); });
const BUS = (id, bg, draw) => add(id, 160, 256, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); draw(c, w, h); }, 0.75);
BUS('bs_sprite', '#00a651', (c, w, h) => { txt(c, 'Sprite', w / 2, 40, 44, '#fff', { italic: true, stroke: '#00552a', sw: 5 }); bottle(c, w / 2, 80, 1.6, '#3ac86a', '#00a651', '#00a651'); txt(c, 'LEMON-LIME', w / 2, 232, 14, '#ffe600', { max: w * 0.9 }); });
BUS('bs_dunkin', '#ff671f', (c, w, h) => { circ(c, w / 2, 100, 56, '#f2c08a'); circ(c, w / 2, 100, 44, '#da1884'); circ(c, w / 2, 100, 16, '#ff671f'); txt(c, "DUNKIN'", w / 2, 200, 32, '#fff'); txt(c, 'Coffee & Donuts', w / 2, 234, 11, '#fff', { max: w * 0.92 }); });
BUS('bs_coke', '#e41e2b', (c, w, h) => { txt(c, 'Coca-Cola', w / 2, 40, 34, '#fff', { font: SCRIPT, weight: 'bold', italic: true, max: w * 0.9 }); bottle(c, w / 2, 76, 1.7, '#3a1208', '#e41e2b', '#e41e2b'); wave(c, w, 220, 6, 10, '#fff', 0.2); });
BUS('bs_lays', '#ffd200', (c, w, h) => { laysMark(c, w, 84, 60); txt(c, 'THE CLASSIC', w / 2, 180, 18, '#c8102e'); txt(c, 'POTATO CHIP', w / 2, 208, 18, '#c8102e'); });
BUS('bs_wendys', '#ffffff', (c, w, h) => { ell(c, w / 2, 80, 62, 20, '#d8a050'); rect(c, w / 2 - 62, 90, 124, 14, '#6a3a1a'); rect(c, w / 2 - 64, 104, 128, 8, '#3ac83a'); ell(c, w / 2, 120, 62, 14, '#d8a050'); txt(c, "Wendy's", w / 2, 196, 38, '#e2203a', { font: SCRIPT, weight: 'bold', italic: true }); txt(c, 'DRIVE-THRU OPEN LATE', w / 2, 234, 12, '#111', { max: w * 0.92 }); });
BUS('bs_powerade', '#1a3c9a', (c, w, h) => { txt(c, 'POWERADE', w / 2, 36, 26, '#fff', { italic: true }); bottle(c, w / 2, 70, 1.8, '#2a7ad0', '#111', '#111'); txt(c, 'SPORTS DRINK', w / 2, 230, 16, '#5ad0ff'); });

// ---- petrol: the price board (192 x 320), the pump's face (128 x 192), the canopy's band (512 x 64)
const FUELB = {
    shell: { bg: '#ffd500', fg: '#dd1d21', band: '#dd1d21', name: 'Shell', p: [3.29, 3.69, 3.99, 3.89] },
    chevron: { bg: '#0054a4', fg: '#ffffff', band: '#e2231a', name: 'Chevron', p: [3.19, 3.59, 3.89, 3.79] },
    bp: { bg: '#007f00', fg: '#ffffff', band: '#99cc00', name: 'bp', p: [3.15, 3.55, 3.85, 3.75] },
    exxon: { bg: '#ffffff', fg: '#ed1b2d', band: '#0a3a8a', name: 'Exxon', p: [3.25, 3.65, 3.95, 3.85] },
    marathon: { bg: '#1d3c8a', fg: '#ffffff', band: '#e4002b', name: 'MARATHON', p: [3.09, 3.49, 3.79, 3.69] },
};
const marathonMark = (c, x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); rect(c, 0, 0, 1, 1, '#ffffff'); c.fillStyle = '#e4002b'; c.beginPath(); c.moveTo(0.1, 0.9); c.lineTo(0.32, 0.12); c.lineTo(0.5, 0.6); c.lineTo(0.68, 0.12); c.lineTo(0.9, 0.9); c.lineTo(0.74, 0.9); c.lineTo(0.66, 0.5); c.lineTo(0.5, 0.9); c.lineTo(0.34, 0.5); c.lineTo(0.26, 0.9); c.closePath(); c.fill(); c.fillStyle = '#1d3c8a'; c.fillRect(0, 0, 1, 0.08); c.restore(); };
const fuelMark = (c, id, x, y, s) => { if (id === 'marathon') marathonMark(c, x, y, s); else if (!logo(c, id, x, y, s)) circ(c, x + s / 2, y + s / 2, s / 2, '#fff'); };
for (const [id, B] of Object.entries(FUELB)) {
    add(`fb_${id}`, 192, 320, B.bg, (c, w, h) => {
        rect(c, 0, 0, w, h, B.bg); rect(c, 0, 0, w, 8, B.band); fuelMark(c, id, w / 2 - 50, 16, 100); txt(c, B.name, w / 2, 134, 26, B.fg, { max: w * 0.9 });
        const L = [['REGULAR', '87'], ['PLUS', '89'], ['PREMIUM', '93'], ['DIESEL', '']];
        L.forEach(([n, o], i) => {
            const y = 152 + i * 40; rect(c, 6, y, w - 12, 36, '#111');
            txt(c, n, 44, y + 12, 10, '#fff', { max: 70 }); if (o) txt(c, o, 44, y + 27, 10, '#ffd400');
            const pr = B.p[i].toFixed(2); txt(c, pr, 136, y + 18, 26, i === 3 ? '#3aff7a' : '#ff3a2a', { font: COND, weight: 'normal', max: 92 }); txt(c, '9', 182, y + 10, 10, i === 3 ? '#3aff7a' : '#ff3a2a');
        });
    }, 0.75);
    add(`fp_${id}`, 128, 192, '#e8eaec', (c, w, h) => {
        rect(c, 0, 0, w, h, '#e8eaec'); rect(c, 0, 0, w, 44, B.bg); fuelMark(c, id, 8, 4, 36); txt(c, B.name, 82, 22, 16, B.fg, { max: 74 });
        rect(c, 10, 54, w - 20, 44, '#14181c'); txt(c, '$ 42.17', w / 2, 66, 14, '#9fffb0', { font: COND, weight: 'normal' }); txt(c, '12.817 GAL', w / 2, 86, 11, '#9fffb0', { font: COND, weight: 'normal' });
        const O = [['87', '#2a8a3a'], ['89', '#1d6ad0'], ['93', '#c8102e']]; O.forEach(([o, k], i) => { rrect(c, 10 + i * 38, 108, 32, 30, 4, k); txt(c, o, 26 + i * 38, 123, 14, '#fff'); });
        rect(c, 10, 148, w - 20, 34, '#c8ccd2'); rect(c, 16, 154, 30, 22, '#14181c'); for (let i = 0; i < 9; i++) rect(c, 56 + (i % 3) * 18, 152 + Math.floor(i / 3) * 10, 14, 7, '#555');
        txt(c, 'PAY AT PUMP', w / 2, 46 + 4, 7, '#111');
    });
    add(`fc_${id}`, 512, 64, B.bg, (c, w, h) => { rect(c, 0, 0, w, h, B.bg); rect(c, 0, h - 10, w, 10, B.band); fuelMark(c, id, 12, 4, 48); txt(c, B.name, w / 2, 28, 34, B.fg, { max: w * 0.6 }); fuelMark(c, id, w - 60, 4, 48); }, 0.5);
}
// the store's own sign over a door (one per chain the shop furniture knows), 256 x 64
const CHAINSIGN = { seveneleven: ['7-ELEVEN', '#ffffff', '#008061', '#f47321'], cvs: ['CVS pharmacy', '#ffffff', '#cc0000', '#cc0000'], walgreens: ['Walgreens', '#ffffff', '#e31837', '#e31837'], subway: ['SUBWAY', '#008c15', '#ffc600', '#ffc600'], starbucks: ['STARBUCKS', '#00704a', '#ffffff', '#ffffff'], mcdonalds: ["McDonald's", '#da291c', '#ffc72c', '#ffc72c'], wawa: ['Wawa', '#c41230', '#ffd400', '#ffd400'], dunkin: ["DUNKIN'", '#ffffff', '#ff671f', '#da1884'] };
for (const [id, [name, bg, fg, ac]] of Object.entries(CHAINSIGN)) add(`cs_${id}`, 256, 64, bg, (c, w, h) => { rect(c, 0, 0, w, h, bg); rect(c, 0, h - 6, w, 6, ac); logo(c, id, 6, 6, 52); txt(c, name, 156, h / 2, 30, fg, { max: 180 }); });
// parking: the accessible bay's symbol, the arrows and words painted on the ground (128 x 128, white on clear grey)
add('pk_access', 128, 128, '#1d4f9e', (c, w, h) => { rect(c, 0, 0, w, h, '#1d4f9e'); c.strokeStyle = '#fff'; c.lineWidth = 9; circ(c, 70, 24, 10, '#fff'); c.beginPath(); c.moveTo(66, 40); c.lineTo(62, 76); c.lineTo(92, 76); c.lineTo(102, 104); c.stroke(); c.beginPath(); c.arc(54, 84, 26, 0.6, 5.4); c.stroke(); });
add('pk_compact', 128, 64, '#55585c', (c, w, h) => { rect(c, 0, 0, w, h, '#55585c'); txt(c, 'COMPACT', w / 2, h / 2, 22, '#f2f2ee'); });
add('pk_pickup', 128, 64, '#55585c', (c, w, h) => { rect(c, 0, 0, w, h, '#55585c'); txt(c, 'PICKUP', w / 2, 22, 18, '#f2d21a'); txt(c, 'ONLY', w / 2, 46, 18, '#f2d21a'); });
add('rx_receipt', 64, 128, '#f8f8f4', (c, w, h) => { rect(c, 0, 0, w, h, '#f8f8f4'); txt(c, 'THANK YOU', w / 2, 10, 8, '#333'); for (let i = 0; i < 12; i++) { rect(c, 6, 22 + i * 7, 30, 2, '#666'); rect(c, 44, 22 + i * 7, 14, 2, '#666'); } rect(c, 6, 112, w - 12, 8, '#333'); });
add('ticket', 64, 128, '#ffe9a0', (c, w, h) => { rect(c, 0, 0, w, h, '#ffe9a0'); rect(c, 0, 0, w, 18, '#c8102e'); txt(c, 'PARKING', w / 2, 9, 10, '#fff'); txt(c, 'VIOLATION', w / 2, 28, 8, '#111'); for (let i = 0; i < 8; i++) rect(c, 6, 40 + i * 9, w - 12, 2, '#888'); txt(c, '$45', w / 2, 116, 14, '#c8102e'); });
add('freshener', 64, 96, '#2a8a3a', (c, w, h) => { c.fillStyle = '#2a8a3a'; c.beginPath(); c.moveTo(w / 2, 4); for (let i = 0; i < 6; i++) { c.lineTo(w / 2 + 8 + i * 4, 20 + i * 12); c.lineTo(w / 2 + 2 + i * 3, 22 + i * 12); } c.lineTo(w / 2 + 3, 92); c.lineTo(w / 2 - 3, 92); for (let i = 5; i >= 0; i--) { c.lineTo(w / 2 - 2 - i * 3, 22 + i * 12); c.lineTo(w / 2 - 8 - i * 4, 20 + i * 12); } c.closePath(); c.fill(); txt(c, 'Little Trees', w / 2, 60, 7, '#fff', { max: 30 }); });

// ---- the groups (callers pick from these)
export const PRODUCTS = {
    chips: ['doritos', 'doritos_cr', 'lays', 'lays_sco', 'cheetos', 'cheetos_fh', 'ruffles', 'takis', 'fritos'],
    tubes: ['pringles'],
    soda: ['coke', 'dietcoke', 'cokezero', 'pepsi', 'dietpepsi', 'sprite', 'drpepper', 'mtndew', 'fanta'],
    water: ['dasani', 'aquafina', 'gatorade', 'powerade'],
    energy: ['redbull', 'monster', 'celsius'],
    beer: ['budlight', 'corona', 'coors'],
    candy: ['snickers', 'mms', 'reeses', 'kitkat', 'hersheys', 'skittles', 'twix'],
    gum: ['trident', 'extra', 'orbit'],
    cereal: ['cheerios', 'hncheerios', 'frostedflakes', 'frootloops', 'luckycharms', 'capncrunch'],
    snacks: ['cheezit', 'ritz', 'oreo', 'poptarts', 'goldfish'],
    grocery: ['milk', 'oj', 'wonder', 'bounty', 'charmin', 'campbells', 'heinz', 'tide'],
    pharmacy: ['tylenol', 'advil', 'bandaid', 'crest', 'pepto'],
    cups: ['starbucks_cup', 'dunkin_cup', 'plaincup'],
    ffbags: ['mcd_bag', 'bk_bag', 'tb_bag', 'cfa_bag', 'wendys_bag', 'subway_bag'],
    ffcups: ['mcd_cup', 'bk_cup', 'tb_cup', 'cfa_cup', 'wendys_cup'],
    papers: ['usatoday', 'wsj', 'nyt', 'herald'],
    mags: ['mag_people', 'mag_time', 'mag_si', 'mag_cd', 'mag_vogue'],
    posters: ['p_coke', 'p_pepsi', 'p_lottery', 'p_megamillions', 'p_monster', 'p_redbull', 'p_doritos', 'p_gatorade', 'p_dunkin', 'p_starbucks', 'p_cfa', 'p_mcd', 'p_sprite', 'p_lays', 'p_wendys', 'p_powerade'],
    stickers: ['st_open24', 'st_ebt', 'st_atm', 'st_lotto', 'st_beer', 'st_cards', 'st_nosmoke', 'st_ice', 'st_coffee'],
    sale: ['sale', 'sale2for5', 'bogo', 'price99', 'new', 'cold'],
};
export const LIVERIES = ['lv_coke', 'lv_pepsi', 'lv_fritolay', 'lv_fedex', 'lv_ups', 'lv_amazon', 'lv_publix'];
export const BILLBOARDS = ['bb_coke', 'bb_mcd', 'bb_pepsi', 'bb_doritos', 'bb_starbucks', 'bb_gatorade', 'bb_redbull', 'bb_tacobell', 'bb_cfa', 'bb_monster', 'bb_lottery', 'bb_amazon'];
export const BUSADS = ['bs_sprite', 'bs_dunkin', 'bs_coke', 'bs_lays', 'bs_wendys', 'bs_powerade'];
export const FUEL = Object.keys(FUELB);
// a product's own colours (the colour of a bag's crimp, a can's lid, a bottle's liquid and cap; the side of a box)
export const TONE = {
    coke: [0x3a1208, 0xe41e2b], dietcoke: [0x3a1208, 0xc9ced3], cokezero: [0x3a1208, 0x111111], pepsi: [0x2a0e06, 0x004b93], dietpepsi: [0x2a0e06, 0xc9ced3], sprite: [0xd8f0d8, 0x00a651],
    drpepper: [0x3a0a10, 0x7a1c2e], mtndew: [0xc8e83a, 0x1f7a2a], fanta: [0xff8a10, 0xf57c00], dasani: [0xdcecf8, 0x0a6ab8], aquafina: [0xdcecf8, 0x1060b8], gatorade: [0xff9a2a, 0xf26522],
    powerade: [0x3a8ae0, 0x1a3c9a], corona: [0xf2d070, 0xf4efe0], heinz: [0xb8101a, 0xffffff], tide: [0xf68b1f, 0xf68b1f],
};

// ------------------------------------------------------------------ packing (rows, in the order listed)
const PLACE = new Map();
{
    let x = 0, y = 0, rowH = 0;
    for (const e of [...ENTRIES].sort((a, b) => b.h - a.h || b.w - a.w)) {
        const w = e.w + PAD * 2, h = e.h + PAD * 2;
        if (x + w > S) { x = 0; y += rowH; rowH = 0; }
        PLACE.set(e.id, [x + PAD, y + PAD]);
        x += w; rowH = Math.max(rowH, h);
    }
}
export const ATLAS_USED = (() => { let m = 0; for (const e of ENTRIES) { const p = PLACE.get(e.id); m = Math.max(m, p[1] + e.h + PAD); } return m; })();
const SH = Math.ceil(ATLAS_USED / 128) * 128;     // the texture's height: the rows in use (a little over 2048)

export function has(id) { return INDEX.has(id); }
// [u0, v0, u1, v1], v up (the canvas is uploaded flipped), inset half a texel of the smallest size
export function cell(id) {
    const e = ENTRIES[INDEX.get(id) ?? 0], p = PLACE.get(e.id), k = 1;
    return [(p[0] + k) / S, 1 - (p[1] + e.h - k) / SH, (p[0] + e.w - k) / S, 1 - (p[1] + k) / SH];
}
export const WHITE_UV = (() => { const c = cell('white'); return [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]; })();
export const CELL_COUNT = ENTRIES.length;

// ------------------------------------------------------------------ painting
let TEX = null;
export function atlasScale() { return EDITION === 'mini' ? 0.5 : EDITION === 'light' ? 0.75 : 1; }
export function paintAtlas(canvas, scale = atlasScale()) {
    const c = canvas.getContext('2d');
    canvas.width = Math.round(S * scale); canvas.height = Math.round(SH * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, S, SH);
    for (const e of ENTRIES) {
        const [x, y] = PLACE.get(e.id);
        c.save();
        c.fillStyle = e.bg; c.fillRect(x - PAD, y - PAD, e.w + PAD * 2, e.h + PAD * 2);
        c.translate(x, y);
        c.beginPath(); c.rect(0, 0, e.w, e.h); c.clip();
        if (e.k !== 1) c.scale(e.k, e.k);
        try { e.draw(c, e.pw, e.ph); } catch (err) { /* a cell that cannot be painted keeps its colour */ }
        c.restore();
    }
    return canvas;
}
export function brandTexture() {
    if (TEX) return TEX;
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!canvas) return null;
    paintAtlas(canvas);
    TEX = new THREE.CanvasTexture(canvas);
    TEX.colorSpace = THREE.SRGBColorSpace;
    // (one tap of filtering: labels are read up close, and the four-tap filter cost the store views a fifth of their time in
    // software drawing; HD keeps two)
    TEX.anisotropy = EDITION === 'hd' ? 2 : 1;
    TEX.generateMipmaps = true;
    TEX.minFilter = THREE.LinearMipmapLinearFilter;
    TEX.name = 'brand-atlas';
    return TEX;
}
