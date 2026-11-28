// Lettering for the cars, in one shared texture (2048 x 1024): number plates with
// invented registrations, the makers' and models' names as plain script for boot lids,
// tailgates and plate frames (names only, never a logo), instrument faces and the
// writing on a tyre's sidewall. The layout is worked out here without a canvas, so the
// body generator can run where there is none (a worker); the painting is paintDecals().

import { PROFILES } from './carprofiles.js';
import { PLATE } from '../data/miami.js';

export const ATLAS_W = 2048;
export const ATLAS_H = 1024;
export const PLATE_COLS = 8;
export const PLATE_ROWS = 4;
const PLATE_W = 256, PLATE_H = 64;
const NAME_W = 256, NAME_H = 24, NAME_Y = 256, NAME_COLS = 8, NAME_ROWS = 26;
const MISC_Y = 896;

// every name that is written on a car: models first, then makers
const NAMES = [];
const index = new Map();
// (round 10) the 208 cells of the name block were full before the round (twelve names, among them
// SCHOOL BUS and TRANSIT, were silently left out); 24 more cells sit in the free corner of the misc
// strip below it (x 512.., y 928..1024, beside the dials and under the tyre writing), same size.
const EXTRA_COLS = 6, EXTRA_ROWS = 4, EXTRA_X = 512, EXTRA_Y = MISC_Y + 32;
const NAME_CAP = NAME_COLS * NAME_ROWS + EXTRA_COLS * EXTRA_ROWS;
function nameCell(i) {
    if (i < NAME_COLS * NAME_ROWS) return [(i % NAME_COLS) * NAME_W, NAME_Y + Math.floor(i / NAME_COLS) * NAME_H];
    const j = i - NAME_COLS * NAME_ROWS;
    return [EXTRA_X + (j % EXTRA_COLS) * NAME_W, EXTRA_Y + Math.floor(j / EXTRA_COLS) * NAME_H];
}
let dropped = 0;
function addName(t) { const k = t.toUpperCase(); if (index.has(k)) return; if (NAMES.length < NAME_CAP) { index.set(k, NAMES.length); NAMES.push(t); } else dropped++; }
for (const p of Object.values(PROFILES)) addName(p.script || p.model);
for (const p of Object.values(PROFILES)) addName(p.make);
for (const t of ['POLICE', 'TAXI', 'AMBULANCE', 'FIRE', 'TURBO', 'GT', 'V8', '4x4', 'HYBRID', 'SPORT', 'DIESEL', 'PORT MERIDIAN', 'SCHOOL BUS', 'TRANSIT']) addName(t);
if (dropped) console.warn(`cardecals: ${dropped} car names do not fit the lettering texture and are not written`);

// uv rectangle [u0, v0, u1, v1] (v up, as textures are sampled with flipY) of a name
// how wide a name is drawn in its cell (pixels): the same sum wherever it is asked, so
// that the generator knows the lettering's proportions without a canvas to measure on
const nameW = (t) => Math.min(NAME_W - 6, Math.round(10 + 11.5 * String(t).length));
export function nameRect(text) {
    const i = index.get(String(text).toUpperCase());
    if (i === undefined) return null;
    const [x, y] = nameCell(i), w = nameW(NAMES[i]);
    const r = [(x + 2) / ATLAS_W, 1 - (y + NAME_H - 1) / ATLAS_H, (x + 4 + w) / ATLAS_W, 1 - (y + 1) / ATLAS_H];
    r.aspect = (w + 2) / (NAME_H - 2);
    return r;
}
// the first plate; the shader moves it by whole plates to give each car its own
export const PLATE_RECT = [1 / ATLAS_W, 1 - (PLATE_H - 1) / ATLAS_H, (PLATE_W - 1) / ATLAS_W, 1 - 1 / ATLAS_H];
export const PLATE_STEP = [PLATE_W / ATLAS_W, PLATE_H / ATLAS_H];
// instrument faces: 0 speedometer, 1 rev counter, 2 fuel, 3 temperature
export function dialRect(i) { const x = i * 128; return [x / ATLAS_W, 1 - (MISC_Y + 128) / ATLAS_H, (x + 128) / ATLAS_W, 1 - MISC_Y / ATLAS_H]; }
// the writing round a tyre's sidewall (a strip: u along it)
export const TYRE_RECT = [512 / ATLAS_W, 1 - (MISC_Y + 32) / ATLAS_H, 1, 1 - MISC_Y / ATLAS_H];

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Paints the texture's canvas (main thread only).
export function paintDecals(canvas) {
    canvas.width = ATLAS_W; canvas.height = ATLAS_H;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, ATLAS_W, ATLAS_H);
    const rnd = rng(4711);
    const LET = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    // plates: white, yellow now and then, a blue band of the island's name, dark characters
    for (let i = 0; i < PLATE_COLS * PLATE_ROWS; i++) {
        const x = (i % PLATE_COLS) * PLATE_W, y = Math.floor(i / PLATE_COLS) * PLATE_H;
        g.fillStyle = i % 7 === 3 ? '#f2d21c' : '#f4f4ef'; g.fillRect(x, y, PLATE_W, PLATE_H);
        g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.strokeRect(x + 3.5, y + 3.5, PLATE_W - 7, PLATE_H - 7);
        // (Florida plates: the state's name in green over the number, lettering only: data/miami.js PLATE)
        g.fillStyle = PLATE.text; g.font = 'bold 11px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(PLATE.top, x + PLATE_W / 2, y + 12);
        let t = '';
        for (let k = 0; k < 3; k++) t += LET[Math.floor(rnd() * LET.length)];
        t += ' ';
        for (let k = 0; k < 4; k++) t += Math.floor(rnd() * 10);
        g.fillStyle = PLATE.text; g.font = 'bold 40px Arial, Helvetica, sans-serif';
        g.fillText(t, x + PLATE_W / 2, y + 38, PLATE_W - 24);
        g.font = 'bold 8px Arial, Helvetica, sans-serif'; g.fillText(PLATE.foot, x + PLATE_W / 2, y + PLATE_H - 9);
    }
    // names: white on nothing (the shader gives them their metal)
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    NAMES.forEach((t, i) => {
        const [x, y] = nameCell(i);
        g.font = 'italic bold 20px Georgia, "Times New Roman", serif';
        // drawn to fill exactly the width the generator counts on
        const w = nameW(t), real = Math.max(1, g.measureText(t).width);
        g.save(); g.translate(x + 3, y + NAME_H / 2 + 1); g.scale(w / real, 1); g.textAlign = 'left'; g.fillText(t, 0, 0); g.restore();
    });
    // instrument faces
    const dial = (i, max, step, label, red) => {
        const cx = i * 128 + 64, cy = MISC_Y + 64, R = 58;
        g.fillStyle = '#0c0d10'; g.beginPath(); g.arc(cx, cy, 63, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3a3d44'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 62, 0, Math.PI * 2); g.stroke();
        const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
        const n = Math.round(max / step);
        for (let k = 0; k <= n * 2; k++) {
            const a = a0 + (a1 - a0) * (k / (n * 2)), big = k % 2 === 0;
            g.strokeStyle = red && k / (n * 2) > red ? '#e0281c' : '#e8e8e8'; g.lineWidth = big ? 2.5 : 1.2;
            g.beginPath(); g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * (R - (big ? 9 : 5)), cy + Math.sin(a) * (R - (big ? 9 : 5))); g.stroke();
            if (big && (n <= 9 || k % 4 === 0)) {
                g.fillStyle = '#e8e8e8'; g.font = 'bold 10px Arial, Helvetica, sans-serif';
                g.fillText(String(Math.round(k / 2 * step)), cx + Math.cos(a) * (R - 19), cy + Math.sin(a) * (R - 19));
            }
        }
        g.fillStyle = '#9aa0a8'; g.font = '9px Arial, Helvetica, sans-serif'; g.fillText(label, cx, cy + 26);
    };
    dial(0, 260, 20, 'km/h', 0);
    dial(1, 8, 1, 'x1000 r/min', 0.8);
    dial(2, 4, 1, 'FUEL', 0);
    dial(3, 4, 1, 'TEMP', 0.8);
    // tyre sidewall
    g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial, Helvetica, sans-serif'; g.textAlign = 'left';
    const txt = 'MERIDIAN  RADIAL  GT      225/45 R17  94W      TUBELESS      MERIDIAN  RADIAL  GT      M+S      ';
    g.fillText(txt, 516, MISC_Y + 17, ATLAS_W - 520);
    return canvas;
}
