// Every texture in the game is painted here on canvases at start-up: facades, shop
// fronts, signs, road markings, paving, leaves, water ripples. Nothing is downloaded.

import * as THREE from 'three';
import { Rng } from '../core/rng.js';
import { FAC, FAC_INFO, FAC_LAYERS } from './styles.js';
import { SIGN_NAMES } from './lots.js';
import { HOTELS, FIRMS, signText } from '../data/brands.js';
import { chainColors } from '../data/chains.js';
import { logoFor, logosOn } from '../data/logos.js';

function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
}
const FONT = '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

// Adds per-pixel grain to the whole canvas.
function grain(ctx, w, h, amount, rng, mono = true) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const n = (rng.next() - 0.5) * amount;
        if (mono) { d[i] += n; d[i + 1] += n; d[i + 2] += n; }
        else { d[i] += n; d[i + 1] += (rng.next() - 0.5) * amount; d[i + 2] += (rng.next() - 0.5) * amount; }
    }
    ctx.putImageData(img, 0, 0);
}
// Soft blotches (dirt, stains, weathering).
function blotches(ctx, w, h, n, color, alpha, rng, rmin = 10, rmax = 60) {
    for (let i = 0; i < n; i++) {
        const x = rng.float(0, w), y = rng.float(0, h), r = rng.float(rmin, rmax);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color.replace('A', String(alpha)));
        g.addColorStop(1, color.replace('A', '0'));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
}
// Streaks of grime running down from window sills.
function streaks(ctx, w, h, n, rng) {
    for (let i = 0; i < n; i++) {
        const x = rng.float(0, w), y = rng.float(0, h), len = rng.float(20, 120);
        const g = ctx.createLinearGradient(x, y, x, y + len);
        g.addColorStop(0, 'rgba(30,25,20,0.18)');
        g.addColorStop(1, 'rgba(30,25,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, rng.float(2, 6), len);
    }
}

// Glass pane: dark with a soft sky gradient and a diagonal sheen; interior hints.
function glass(ctx, m, x, y, w, h, rng, tone = 0) {
    const tones = [['#3b5068', '#1c2836'], ['#3f6466', '#1b3032'], ['#5b5446', '#241f18'], ['#4c5a6a', '#20262e'], ['#55606b', '#262c33']];
    const [a, b] = tones[tone % tones.length];
    const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    // interior: curtains / blinds / dark rooms
    const k = rng.next();
    if (k < 0.3) { ctx.fillStyle = `rgba(${200 + rng.int(0, 40)},${180 + rng.int(0, 40)},${150 + rng.int(0, 30)},0.18)`; ctx.fillRect(x, y, w * rng.float(0.2, 0.5), h); }
    else if (k < 0.5) { ctx.fillStyle = 'rgba(230,230,220,0.12)'; for (let yy = y; yy < y + h * rng.float(0.3, 0.9); yy += 3) ctx.fillRect(x, yy, w, 1.5); }
    // sheen
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.moveTo(x + w * 0.2, y); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.1, y + h); ctx.lineTo(x - w * 0.25, y + h); ctx.fill();
    ctx.restore();
    if (m) { m.fillStyle = '#fff'; m.fillRect(x, y, w, h); }
}

function bricks(ctx, w, h, base, rng, bw = 22, bh = 9) {
    ctx.fillStyle = '#857a6c';
    ctx.fillRect(0, 0, w, h);
    const [r0, g0, b0] = base;
    for (let row = 0, y = 0; y < h; row++, y += bh) {
        const off = (row % 2) * bw * 0.5;
        for (let x = -off; x < w; x += bw) {
            const v = rng.float(-18, 18), hue = rng.float(-10, 10);
            ctx.fillStyle = `rgb(${r0 + v + hue},${g0 + v},${b0 + v - hue * 0.5})`;
            ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        }
    }
}

// --------------------------------------------------------------------- facades
function paintFacade(style, S, rng) {
    const c = canvas(S, S), m = canvas(S, S);
    const ctx = c.getContext('2d', { willReadFrequently: true }), mx = m.getContext('2d', { willReadFrequently: true });
    mx.fillStyle = '#000'; mx.fillRect(0, 0, S, S);
    const info = FAC_INFO[style];
    const bw = S / info.bays, fh = S / info.floors;
    const k = S / 512;
    switch (style) {
        case FAC.GLASS_BLUE:
        case FAC.GLASS_TEAL:
        case FAC.DARK_GOLD: {
            const tone = style === FAC.GLASS_BLUE ? 0 : style === FAC.GLASS_TEAL ? 1 : 2;
            for (let f = 0; f < info.floors; f++) for (let b = 0; b < info.bays; b++) {
                glass(ctx, mx, b * bw, f * fh, bw, fh, rng, tone);
            }
            // spandrels
            const sp = style === FAC.DARK_GOLD ? '#2a241c' : style === FAC.GLASS_TEAL ? '#20373a' : '#1e2a38';
            for (let f = 0; f < info.floors; f++) {
                ctx.fillStyle = sp; ctx.fillRect(0, f * fh + fh - 14 * k, S, 14 * k);
                mx.fillStyle = '#000'; mx.fillRect(0, f * fh + fh - 14 * k, S, 14 * k);
            }
            // mullions
            const mc = style === FAC.DARK_GOLD ? '#a07a3c' : '#c8d0d8';
            const mw = style === FAC.DARK_GOLD ? 9 * k : 4 * k;
            for (let b = 0; b <= info.bays * 2; b++) {
                const x = (b * bw) / 2 - mw / 2;
                const wide = b % 2 === 0;
                ctx.fillStyle = mc; ctx.fillRect(x, 0, wide ? mw : mw * 0.5, S);
                mx.fillStyle = '#000'; mx.fillRect(x, 0, wide ? mw : mw * 0.5, S);
            }
            for (let f = 0; f <= info.floors; f++) { ctx.fillStyle = mc; ctx.fillRect(0, f * fh - 2 * k, S, 3 * k); }
            break;
        }
        case FAC.OFFICE:
        case FAC.CONCRETE: {
            const base = style === FAC.OFFICE ? [196, 190, 178] : [168, 166, 160];
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            grain(ctx, S, S, 14, rng);
            for (let f = 0; f < info.floors; f++) for (let b = 0; b < info.bays; b++) {
                const x = b * bw, y = f * fh;
                if (style === FAC.OFFICE) {
                    glass(ctx, mx, x + bw * 0.12, y + fh * 0.18, bw * 0.76, fh * 0.56, rng, 3);
                    ctx.fillStyle = '#8f8a80'; ctx.fillRect(x + bw * 0.5 - 2 * k, y + fh * 0.18, 4 * k, fh * 0.56);
                    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + bw * 0.12, y + fh * 0.74, bw * 0.76, 4 * k);
                } else {
                    glass(ctx, mx, x + bw * 0.25, y + fh * 0.25, bw * 0.5, fh * 0.42, rng, 4);
                }
            }
            // panel joints
            ctx.fillStyle = 'rgba(60,55,50,0.35)';
            for (let f = 0; f <= info.floors; f++) ctx.fillRect(0, f * fh - k, S, 2 * k);
            for (let b = 0; b <= info.bays; b++) ctx.fillRect(b * bw - k, 0, 2 * k, S);
            streaks(ctx, S, S, 24, rng);
            break;
        }
        case FAC.BRICK_RED:
        case FAC.BRICK_BROWN:
        case FAC.HOUSE_BRICK:
        case FAC.FACTORY: {
            const base = style === FAC.BRICK_RED ? [138, 50, 34] : style === FAC.BRICK_BROWN ? [112, 76, 50] : style === FAC.HOUSE_BRICK ? [150, 86, 62] : [108, 52, 38];
            bricks(ctx, S, S, base, rng, 22 * k, 9 * k);
            for (let f = 0; f < info.floors; f++) for (let b = 0; b < info.bays; b++) {
                const x = b * bw, y = f * fh;
                if (style === FAC.FACTORY) {
                    const wx = x + bw * 0.12, wy = y + fh * 0.15, ww = bw * 0.76, wh = fh * 0.65;
                    ctx.fillStyle = '#3a3a38'; ctx.fillRect(wx - 4 * k, wy - 4 * k, ww + 8 * k, wh + 8 * k);
                    const nx = 4, ny = 5;
                    for (let a = 0; a < nx; a++) for (let c2 = 0; c2 < ny; c2++) {
                        glass(ctx, mx, wx + a * ww / nx + 2 * k, wy + c2 * wh / ny + 2 * k, ww / nx - 4 * k, wh / ny - 4 * k, rng, rng.int(3, 4));
                    }
                    ctx.fillStyle = '#7d6b5a'; ctx.fillRect(wx - 6 * k, wy + wh + 4 * k, ww + 12 * k, 8 * k);
                } else {
                    const wx = x + bw * 0.28, wy = y + fh * 0.2, ww = bw * 0.44, wh = fh * 0.58;
                    // lintel and sill
                    ctx.fillStyle = '#d8d0c0'; ctx.fillRect(wx - 6 * k, wy - 10 * k, ww + 12 * k, 10 * k);
                    ctx.fillRect(wx - 5 * k, wy + wh, ww + 10 * k, 7 * k);
                    if (style === FAC.BRICK_BROWN) {
                        ctx.fillStyle = '#d8d0c0';
                        ctx.beginPath(); ctx.arc(wx + ww / 2, wy, ww / 2 + 5 * k, Math.PI, 0); ctx.fill();
                    }
                    ctx.fillStyle = '#f2efe6'; ctx.fillRect(wx - 3 * k, wy - 3 * k, ww + 6 * k, wh + 6 * k);
                    glass(ctx, mx, wx, wy, ww, wh, rng, 4);
                    if (style === FAC.BRICK_BROWN) {
                        ctx.save(); ctx.beginPath(); ctx.arc(wx + ww / 2, wy, ww / 2, Math.PI, 0); ctx.clip();
                        glass(ctx, mx, wx, wy - ww / 2, ww, ww / 2, rng, 4); ctx.restore();
                    }
                    ctx.fillStyle = '#f2efe6';
                    ctx.fillRect(wx, wy + wh * 0.5 - 2 * k, ww, 4 * k); mx.fillStyle = '#000'; mx.fillRect(wx, wy + wh * 0.5 - 2 * k, ww, 4 * k);
                    ctx.fillRect(wx + ww / 2 - 1.5 * k, wy, 3 * k, wh); mx.fillRect(wx + ww / 2 - 1.5 * k, wy, 3 * k, wh);
                }
            }
            // a stone band per floor
            if (style !== FAC.FACTORY) { ctx.fillStyle = 'rgba(220,210,190,0.55)'; for (let f = 0; f < info.floors; f++) ctx.fillRect(0, f * fh + fh - 5 * k, S, 5 * k); }
            blotches(ctx, S, S, 10, 'rgba(40,30,20,A)', 0.12, rng, 20 * k, 90 * k);
            break;
        }
        case FAC.STRIP_MALL:
        case FAC.PETROL: {
            // a plain rendered wall (the shop fronts below are their own layers)
            const base = style === FAC.STRIP_MALL ? [226, 214, 188] : [238, 238, 234];
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            grain(ctx, S, S, 10, rng);
            ctx.fillStyle = 'rgba(0,0,0,0.1)'; for (let x = 0; x < S; x += bw) ctx.fillRect(x, 0, 2 * k, S);
            ctx.fillStyle = style === FAC.STRIP_MALL ? 'rgba(150,90,60,0.5)' : 'rgba(200,40,40,0.6)'; ctx.fillRect(0, S * 0.06, S, S * 0.05);
            streaks(ctx, S, S, 8, rng);
            break;
        }
        case FAC.BARN:
        case FAC.SILO:
        case FAC.FARM_SHED: {
            const base = style === FAC.BARN ? [140, 46, 36] : style === FAC.SILO ? [196, 200, 198] : [128, 148, 124];
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            // boards or ribs
            const rib = (style === FAC.BARN ? 14 : 10) * k;
            for (let x = 0; x < S; x += rib) {
                const g = ctx.createLinearGradient(x, 0, x + rib, 0);
                g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(0.5, 'rgba(0,0,0,0.0)'); g.addColorStop(1, 'rgba(0,0,0,0.24)');
                ctx.fillStyle = g; ctx.fillRect(x, 0, rib, S);
            }
            grain(ctx, S, S, 12, rng);
            if (style !== FAC.SILO) {
                // a big door in every other bay: white frame and cross braces on a barn, a roller door on a shed
                const dw = bw * 0.56, dh = S * 0.55, dx = (bw - dw) / 2, dy = S - dh;
                if (style === FAC.BARN) {
                    ctx.strokeStyle = '#f0ece2'; ctx.lineWidth = 7 * k;
                    ctx.strokeRect(dx, dy, dw, dh);
                    ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + dw, S); ctx.moveTo(dx + dw, dy); ctx.lineTo(dx, S); ctx.stroke();
                    ctx.fillStyle = '#f0ece2'; ctx.fillRect(0, 0, S, 8 * k);
                } else {
                    ctx.fillStyle = '#5d646a'; ctx.fillRect(dx, dy, dw, dh);
                    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = dy; y < S; y += 6 * k) ctx.fillRect(dx, y, dw, 1.5 * k);
                }
            }
            blotches(ctx, S, S, 12, 'rgba(90,60,40,A)', 0.12, rng, 10 * k, 50 * k);
            break;
        }
        case FAC.STUCCO:
        case FAC.HOTEL:
        case FAC.MODERN:
        case FAC.HOUSE:
        case FAC.RANCH:
        case FAC.WOOD: {
            const base = { [FAC.STUCCO]: [226, 212, 186], [FAC.HOTEL]: [238, 214, 206], [FAC.MODERN]: [234, 236, 236], [FAC.HOUSE]: [236, 232, 222], [FAC.RANCH]: [230, 226, 212], [FAC.WOOD]: [142, 98, 64] }[style];
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            if (style === FAC.HOUSE || style === FAC.RANCH) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < S; y += 8 * k) ctx.fillRect(0, y, S, 1.5 * k); }
            if (style === FAC.WOOD) { for (let y = 0; y < S; y += 18 * k) { ctx.fillStyle = `rgba(60,35,20,${0.25 + rng.float(0, 0.15)})`; ctx.fillRect(0, y, S, 3 * k); ctx.fillStyle = 'rgba(255,230,190,0.08)'; ctx.fillRect(0, y + 4 * k, S, 3 * k); } }
            grain(ctx, S, S, style === FAC.WOOD ? 22 : 10, rng);
            for (let f = 0; f < info.floors; f++) for (let b = 0; b < info.bays; b++) {
                const x = b * bw, y = f * fh;
                if (style === FAC.MODERN) {
                    glass(ctx, mx, x, y + fh * 0.22, bw, fh * 0.52, rng, 3);
                    ctx.fillStyle = '#f6f6f4'; ctx.fillRect(x, y + fh * 0.74, bw, fh * 0.1);
                    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x, y + fh * 0.84, bw, 3 * k);
                    ctx.fillStyle = '#dcdcdc'; ctx.fillRect(x + bw - 3 * k, y + fh * 0.22, 3 * k, fh * 0.52);
                } else if (style === FAC.HOTEL) {
                    glass(ctx, mx, x + bw * 0.15, y + fh * 0.12, bw * 0.7, fh * 0.66, rng, 0);
                    // balcony slab and rail
                    ctx.fillStyle = '#f8f4ee'; ctx.fillRect(x, y + fh * 0.78, bw, fh * 0.08);
                    ctx.fillStyle = 'rgba(40,60,70,0.55)'; ctx.fillRect(x, y + fh * 0.6, bw, 2 * k);
                    for (let r = 0; r < bw; r += 7 * k) ctx.fillRect(x + r, y + fh * 0.6, 1.5 * k, fh * 0.18);
                    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x, y + fh * 0.86, bw, 6 * k);
                } else {
                    const wx = x + bw * 0.3, wy = y + fh * 0.22, ww = bw * 0.4, wh = fh * 0.52;
                    ctx.fillStyle = style === FAC.WOOD ? '#5a3d28' : '#ffffff'; ctx.fillRect(wx - 4 * k, wy - 4 * k, ww + 8 * k, wh + 8 * k);
                    glass(ctx, mx, wx, wy, ww, wh, rng, 4);
                    ctx.fillStyle = style === FAC.WOOD ? '#5a3d28' : '#ffffff';
                    ctx.fillRect(wx + ww / 2 - 2 * k, wy, 4 * k, wh); mx.fillStyle = '#000'; mx.fillRect(wx + ww / 2 - 2 * k, wy, 4 * k, wh);
                    if (style === FAC.STUCCO || ((style === FAC.HOUSE || style === FAC.RANCH) && rng.chance(0.5))) {
                        const sc = rng.pick(['#3e6b4a', '#2f5a7a', '#7a4a2f', '#556b2f', '#38546e']);
                        ctx.fillStyle = sc;
                        ctx.fillRect(wx - ww * 0.42, wy - 2 * k, ww * 0.36, wh + 4 * k);
                        ctx.fillRect(wx + ww + ww * 0.06, wy - 2 * k, ww * 0.36, wh + 4 * k);
                        ctx.fillStyle = 'rgba(0,0,0,0.25)';
                        for (let s = wy; s < wy + wh; s += 6 * k) { ctx.fillRect(wx - ww * 0.42, s, ww * 0.36, 1.5 * k); ctx.fillRect(wx + ww * 1.06, s, ww * 0.36, 1.5 * k); }
                    }
                    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(wx - 5 * k, wy + wh + 4 * k, ww + 10 * k, 4 * k);
                }
            }
            if (style !== FAC.MODERN) blotches(ctx, S, S, 8, 'rgba(90,70,40,A)', 0.07, rng, 30 * k, 120 * k);
            streaks(ctx, S, S, 10, rng);
            break;
        }
        case FAC.DECO: {
            // pastel render, a white band at every floor, ribbon windows, a fluted pier between bays
            const base = rng.pick([[244, 204, 210], [204, 232, 222], [250, 228, 178], [206, 222, 242], [238, 236, 226]]);
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            grain(ctx, S, S, 8, rng);
            for (let f = 0; f < info.floors; f++) {
                const y = f * fh;
                ctx.fillStyle = '#fbfaf6'; ctx.fillRect(0, y + fh * 0.8, S, fh * 0.1);
                ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, y + fh * 0.9, S, 3 * k);
                for (let b = 0; b < info.bays; b++) {
                    const x = b * bw;
                    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + bw * 0.1, y + fh * 0.24, bw * 0.8, fh * 0.46);
                    glass(ctx, mx, x + bw * 0.13, y + fh * 0.27, bw * 0.74, fh * 0.4, rng, 2);
                    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + bw * 0.5 - 1.5 * k, y + fh * 0.27, 3 * k, fh * 0.4); mx.fillStyle = '#000'; mx.fillRect(x + bw * 0.5 - 1.5 * k, y + fh * 0.27, 3 * k, fh * 0.4);
                }
            }
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            for (let b = 0; b <= info.bays; b++) { ctx.fillRect(b * bw - 3 * k, 0, 2 * k, S); ctx.fillRect(b * bw + 1 * k, 0, 2 * k, S); }
            streaks(ctx, S, S, 6, rng);
            break;
        }
        case FAC.METAL_SHED:
        case FAC.HANGAR: {
            const base = style === FAC.METAL_SHED ? [124, 138, 146] : [150, 158, 162];
            ctx.fillStyle = `rgb(${base})`; ctx.fillRect(0, 0, S, S);
            const rib = 10 * k;
            for (let x = 0; x < S; x += rib) {
                const g = ctx.createLinearGradient(x, 0, x + rib, 0);
                g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(0,0,0,0.0)'); g.addColorStop(1, 'rgba(0,0,0,0.22)');
                ctx.fillStyle = g; ctx.fillRect(x, 0, rib, S);
            }
            grain(ctx, S, S, 10, rng);
            if (style === FAC.METAL_SHED) {
                // translucent strip high up, a roller door in each tile
                ctx.fillStyle = 'rgba(210,225,220,0.7)'; ctx.fillRect(0, fh * 0.1, S, fh * 0.14);
                mx.fillStyle = '#666'; mx.fillRect(0, fh * 0.1, S, fh * 0.14);
                const dx = S * 0.3, dw = S * 0.32;
                ctx.fillStyle = '#5d646a'; ctx.fillRect(dx, S * 0.48, dw, S * 0.52);
                ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = S * 0.48; y < S; y += 6 * k) ctx.fillRect(dx, y, dw, 1.5 * k);
                ctx.fillStyle = '#e2b13c'; ctx.fillRect(dx - 6 * k, S * 0.47, 6 * k, S * 0.53); ctx.fillRect(dx + dw, S * 0.47, 6 * k, S * 0.53);
            } else {
                ctx.fillStyle = '#6c757b'; ctx.fillRect(0, S * 0.25, S, S * 0.75);
                ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let x = 0; x < S; x += S / 8) ctx.fillRect(x, S * 0.25, 3 * k, S * 0.75);
                for (let x = 0; x < S; x += S / 16) glass(ctx, mx, x + 6 * k, S * 0.06, S / 16 - 12 * k, S * 0.1, rng, 3);
            }
            blotches(ctx, S, S, 12, 'rgba(110,70,40,A)', 0.12, rng, 10 * k, 50 * k);
            break;
        }
        case FAC.SHOP0: case FAC.SHOP1: case FAC.SHOP2: case FAC.SHOP3: {
            const v = style - FAC.SHOP0;
            const frame = ['#22262b', '#5a3a22', '#e8e4dc', '#24364a'][v];
            const fascia = ['#1d3d6b', '#7a1f1f', '#2f5d3a', '#222222'][v];
            ctx.fillStyle = frame; ctx.fillRect(0, 0, S, S);
            // fascia band
            ctx.fillStyle = fascia; ctx.fillRect(0, 0, S, S * 0.22);
            ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, S * 0.2, S, 4 * k);
            // awning (some)
            if (v === 1 || v === 2) {
                const cols = v === 1 ? ['#c8322d', '#f4efe6'] : ['#2e7d4f', '#f4efe6'];
                for (let x = 0; x < S; x += 32 * k) { ctx.fillStyle = cols[(x / (32 * k)) % 2 | 0]; ctx.fillRect(x, S * 0.22, 32 * k, S * 0.1); }
                ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, S * 0.32, S, 5 * k);
            }
            const top = S * (v === 1 || v === 2 ? 0.34 : 0.26);
            // windows and a door
            const door = rng.float(0.15, 0.75) * S;
            const panes = [[S * 0.03, door - S * 0.04], [door + S * 0.14, S * 0.97]];
            for (const [a, b] of panes) {
                if (b - a < 10) continue;
                glass(ctx, mx, a, top, b - a, S * 0.86 - top, rng, 3);
                // goods / interior light
                ctx.fillStyle = `rgba(${rng.int(150, 255)},${rng.int(120, 220)},${rng.int(80, 200)},0.22)`;
                for (let n = 0; n < 6; n++) ctx.fillRect(rng.float(a, b - 20 * k), rng.float(top + 30 * k, S * 0.8), rng.float(10, 30) * k, rng.float(10, 40) * k);
                ctx.fillStyle = frame;
                const mullion = (b - a) / Math.max(1, Math.round((b - a) / (110 * k)));
                for (let x = a + mullion; x < b - 5; x += mullion) { ctx.fillRect(x - 3 * k, top, 6 * k, S * 0.86 - top); mx.fillStyle = '#000'; mx.fillRect(x - 3 * k, top, 6 * k, S * 0.86 - top); }
            }
            glass(ctx, mx, door, top + S * 0.04, S * 0.1, S * 0.96 - top - S * 0.04, rng, 4);
            ctx.fillStyle = '#c8c8c8'; ctx.fillRect(door + S * 0.075, S * 0.62, 3 * k, S * 0.08);
            // stall riser
            ctx.fillStyle = '#3a3836'; ctx.fillRect(0, S * 0.86, S, S * 0.14);
            mx.fillStyle = '#000'; mx.fillRect(0, S * 0.86, S, S * 0.14);
            ctx.fillStyle = '#3a3836'; ctx.fillRect(door, S * 0.96, S * 0.1, S * 0.04);
            break;
        }
        case FAC.ROOF: {
            ctx.fillStyle = '#7d7a74'; ctx.fillRect(0, 0, S, S);
            grain(ctx, S, S, 40, rng);
            blotches(ctx, S, S, 18, 'rgba(40,38,34,A)', 0.2, rng, 20 * k, 80 * k);
            ctx.fillStyle = 'rgba(30,30,30,0.35)';
            for (let i = 0; i < 6; i++) ctx.fillRect(0, rng.float(0, S), S, 3 * k);
            for (let i = 0; i < 6; i++) ctx.fillRect(rng.float(0, S), 0, 3 * k, S);
            break;
        }
    }
    if (style !== FAC.ROOF && style < FAC.SHOP0) grain(ctx, S, S, 6, rng);
    // combine colour and mask
    const img = ctx.getImageData(0, 0, S, S), mk = mx.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] = mk.data[i];
    return img.data;
}

export function makeFacadeArray(size, renderer) {
    const rng = new Rng(4242);
    const S = size;
    const data = new Uint8Array(S * S * 4 * FAC_LAYERS);
    for (let l = 0; l < FAC_LAYERS; l++) data.set(paintFacade(l, S, rng), l * S * S * 4);
    const tex = new THREE.DataArrayTexture(data, S, S, FAC_LAYERS);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
}

// --------------------------------------------------------------------- signs
// (38 rows of 80 px: about the same 2048 x 3040 texture as 30 rows of 102 px, room for 152 signs:
// the shops and brands, the Everglades' and the Florida Keys' signs)
export const SIGN_COLS = 4, SIGN_ROWS = 38;
export function makeSignAtlas(scale = 1, aniso = 4) {
    const W = 2048 * scale, CH = Math.floor(80 * scale), H = CH * SIGN_ROWS, CW = W / SIGN_COLS;
    const c = canvas(W, H);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const palettes = [
        ['#0d3b66', '#ffffff'], ['#c1121f', '#ffffff'], ['#2a9d8f', '#ffffff'], ['#f4a261', '#1d1d1d'], ['#1d1d1d', '#ffc837'],
        ['#ffffff', '#c1121f'], ['#00509d', '#ffd500'], ['#3a5a40', '#f1faee'], ['#6a0572', '#ffffff'], ['#ffd166', '#222222'],
        ['#073b4c', '#06d6a0'], ['#ef476f', '#ffffff'], ['#222222', '#00abeb'], ['#e9edf2', '#0d3b66'],
    ];
    const hotelSet = new Set(HOTELS), firmSet = new Set(FIRMS), withLogos = logosOn();
    SIGN_NAMES.forEach((name, i) => {
        if (i >= SIGN_COLS * SIGN_ROWS) return;
        const cx = (i % SIGN_COLS) * CW, cy = Math.floor(i / SIGN_COLS) * CH;
        let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        // (a real store in its own colours, the same everywhere: data/chains.js; plain paint, no logo)
        const [bg, fg] = chainColors(name) || palettes[h % palettes.length];
        const shown = name;
        name = signText(name);
        const letters = hotelSet.has(shown);
        const pad = 6 * scale;
        if (!letters) {
            ctx.fillStyle = bg;
            ctx.fillRect(cx + pad, cy + pad, CW - pad * 2, CH - pad * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3 * scale;
            ctx.strokeRect(cx + pad + 4 * scale, cy + pad + 4 * scale, CW - pad * 2 - 8 * scale, CH - pad * 2 - 8 * scale);
        }
        // (the brand's mark on a white badge at the left, the name beside it: data/logos.js, the "Brand logos" setting)
        const logo = withLogos && !letters ? logoFor(shown) || logoFor(name) : null;
        let ox = 0;
        if (logo) {
            const b = CH - pad * 2 - 10 * scale, bx = cx + pad + 8 * scale, by = cy + pad + 5 * scale;
            ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by, b, b);
            logo.draw(ctx, bx + b * 0.08, by + b * 0.08, b * 0.84);
            ox = (b + 10 * scale) / 2;
        }
        let fs = CH * 0.56;
        ctx.font = `900 ${fs}px ${FONT}`;
        let tw = ctx.measureText(name).width;
        const maxW = CW - pad * 2 - 24 * scale - ox * 2;
        if (tw > maxW) { fs *= maxW / tw; ctx.font = `900 ${fs}px ${FONT}`; tw = ctx.measureText(name).width; }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (letters) {
            ctx.lineWidth = 5 * scale; ctx.strokeStyle = '#1a1a1a';
            ctx.strokeText(name, cx + CW / 2, cy + CH / 2 + 2);
            ctx.fillStyle = h % 2 ? '#ffffff' : '#ffe9a8';
            ctx.fillText(name, cx + CW / 2, cy + CH / 2 + 2);
        } else {
            ctx.fillStyle = fg;
            ctx.fillText(name, cx + CW / 2 + ox, cy + CH / 2 + 2);
            if (firmSet.has(shown)) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(cx + pad, cy + pad, CW - pad * 2, (CH - pad * 2) * 0.4); }
        }
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;      // (round 19: by quality, world/pbr/surfq.js signAniso; was 4)
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.userData = { cols: SIGN_COLS, rows: SIGN_ROWS };
    return tex;
}

// --------------------------------------------------------------------- roads
export const RL = { AVENUE: 0, STREET: 1, LANE: 2, RURAL: 3, ASPHALT: 4, CROSS: 5, WALK: 6, KERB: 7, RUNWAY: 8, PARKING: 9, COBBLE: 10, DECK: 11, HIGHWAY: 12, DIRT: 13 };
export const RL_LAYERS = 14;
// Metres covered by one repeat of each layer along v (and across u for the tiling ones).
export const RL_LEN = [12, 12, 12, 12, 8, 4, 4, 4, 60, 12, 4, 6, 12, 12];

function asphalt(ctx, S, rng, tone = 64) {
    ctx.fillStyle = `rgb(${tone},${tone},${tone + 2})`;
    ctx.fillRect(0, 0, S, S);
    grain(ctx, S, S, 34, rng);
    blotches(ctx, S, S, 30, 'rgba(20,20,22,A)', 0.18, rng, S * 0.02, S * 0.12);
    blotches(ctx, S, S, 12, 'rgba(120,120,118,A)', 0.07, rng, S * 0.02, S * 0.08);
    // cracks
    ctx.strokeStyle = 'rgba(25,25,25,0.4)'; ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
        ctx.beginPath(); let x = rng.float(0, S), y = rng.float(0, S); ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) { x += rng.float(-20, 20); y += rng.float(-20, 20); ctx.lineTo(x, y); }
        ctx.stroke();
    }
}

function paintRoadLayer(l, S, rng) {
    const c = canvas(S, S), ctx = c.getContext('2d', { willReadFrequently: true });
    const k = S / 512;
    const white = 'rgba(236,236,228,0.92)', yellow = 'rgba(240,190,40,0.95)';
    const across = (m, width) => (m / width) * S;   // metres across -> px
    const along = (m) => (m / 12) * S;
    if (l <= RL.RURAL || l === RL.HIGHWAY) {
        asphalt(ctx, S, rng, l === RL.RURAL ? 70 : l === RL.HIGHWAY ? 58 : 62);
        const cls = l === RL.HIGHWAY ? { w: 17, lanes: 2, laneW: 3.6, park: 0 } : [{ w: 18.4, lanes: 2, laneW: 3.4, park: 2.4 }, { w: 11.6, lanes: 1, laneW: 3.4, park: 2.4 }, { w: 6, lanes: 1, laneW: 3.0, park: 0 }, { w: 8, lanes: 1, laneW: 3.5, park: 0 }][l];
        // wear in the wheel tracks
        for (let s = -cls.lanes; s < cls.lanes; s++) {
            const lc = cls.w / 2 + (s + 0.5) * cls.laneW;
            for (const o of [-0.8, 0.8]) {
                const x = across(lc + o, cls.w);
                const g = ctx.createLinearGradient(x - 10 * k, 0, x + 10 * k, 0);
                g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(20,20,22,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = g; ctx.fillRect(x - 10 * k, 0, 20 * k, S);
            }
        }
        // centre line: double yellow (or dashed white on lanes)
        const cxp = S / 2;
        if (l === RL.LANE) {
            ctx.fillStyle = white;
            for (let v = 0; v < S; v += along(6)) ctx.fillRect(cxp - 3 * k, v, 6 * k, along(2.5));
        } else {
            ctx.fillStyle = yellow;
            ctx.fillRect(cxp - 9 * k, 0, 5 * k, S); ctx.fillRect(cxp + 4 * k, 0, 5 * k, S);
        }
        // lane dividers
        if (cls.lanes === 2) {
            ctx.fillStyle = white;
            for (const sgn of [-1, 1]) {
                const x = across(cls.w / 2 + sgn * cls.laneW, cls.w);
                for (let v = 0; v < S; v += along(12)) ctx.fillRect(x - 3 * k, v, 6 * k, along(3));
            }
        }
        // edge / parking lines
        ctx.fillStyle = white;
        const edge = cls.w / 2 - cls.lanes * cls.laneW;
        if (l === RL.RURAL) {
            ctx.fillRect(across(0.35, cls.w), 0, 5 * k, S); ctx.fillRect(across(cls.w - 0.35, cls.w) - 5 * k, 0, 5 * k, S);
        } else if (l === RL.HIGHWAY) {
            // a solid line between the lanes and the hard shoulder
            ctx.fillRect(across(edge, cls.w) - 3 * k, 0, 6 * k, S); ctx.fillRect(across(cls.w - edge, cls.w) - 3 * k, 0, 6 * k, S);
        } else if (cls.park > 0) {
            ctx.fillRect(across(edge, cls.w) - 2 * k, 0, 4 * k, S); ctx.fillRect(across(cls.w - edge, cls.w) - 2 * k, 0, 4 * k, S);
            for (let v = 0; v < S; v += along(6.4)) { ctx.fillRect(0, v, across(edge, cls.w), 3 * k); ctx.fillRect(across(cls.w - edge, cls.w), v, across(edge, cls.w), 3 * k); }
        }
        // gutters
        ctx.fillStyle = 'rgba(30,30,30,0.35)'; ctx.fillRect(0, 0, 6 * k, S); ctx.fillRect(S - 6 * k, 0, 6 * k, S);
        // manholes
        if (l !== RL.HIGHWAY && l !== RL.RURAL && rng.chance(0.7)) { ctx.fillStyle = 'rgba(40,40,40,0.8)'; ctx.beginPath(); ctx.arc(S * 0.62, S * 0.4, 14 * k, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(90,90,90,0.6)'; ctx.stroke(); }
    } else if (l === RL.ASPHALT || l === RL.PARKING) {
        asphalt(ctx, S, rng, 62);
        if (l === RL.PARKING) {
            ctx.fillStyle = white;
            for (let x = 0; x < S; x += S / 4) ctx.fillRect(x, 0, 4 * k, S * 0.42);
            for (let x = 0; x < S; x += S / 4) ctx.fillRect(x, S * 0.58, 4 * k, S * 0.42);
        }
    } else if (l === RL.CROSS) {
        asphalt(ctx, S, rng, 60);
        ctx.fillStyle = white;
        // zebra: stripes across u (the crossing runs along u, stripes are parallel to traffic)
        for (let x = 0; x < S; x += S / 8) ctx.fillRect(x + S / 32, S * 0.08, S / 16, S * 0.62);
        // stop line
        ctx.fillRect(0, S * 0.82, S, S * 0.07);
    } else if (l === RL.WALK) {
        ctx.fillStyle = '#a9a69f'; ctx.fillRect(0, 0, S, S);
        grain(ctx, S, S, 22, rng);
        const n = 4;
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
            const v = rng.float(-10, 10);
            ctx.fillStyle = `rgba(${170 + v},${166 + v},${158 + v},0.6)`;
            ctx.fillRect(a * S / n + 2 * k, b * S / n + 2 * k, S / n - 4 * k, S / n - 4 * k);
        }
        ctx.fillStyle = 'rgba(70,68,64,0.6)';
        for (let i = 0; i <= n; i++) { ctx.fillRect(i * S / n - k, 0, 2 * k, S); ctx.fillRect(0, i * S / n - k, S, 2 * k); }
        blotches(ctx, S, S, 8, 'rgba(60,55,50,A)', 0.12, rng, 10 * k, 40 * k);
    } else if (l === RL.KERB) {
        ctx.fillStyle = '#b8b5ae'; ctx.fillRect(0, 0, S, S);
        grain(ctx, S, S, 26, rng);
        ctx.fillStyle = 'rgba(60,60,60,0.5)';
        for (let v = 0; v < S; v += S / 4) ctx.fillRect(0, v, S, 2 * k);
    } else if (l === RL.RUNWAY) {
        asphalt(ctx, S, rng, 54);
        ctx.fillStyle = white;
        // centre dashes, side stripes (u across runway 46 m, v along 60 m)
        ctx.fillRect(S / 2 - 4 * k, 0, 8 * k, S * 0.5);
        ctx.fillRect(across(1.5, 46), 0, 6 * k, S); ctx.fillRect(across(44.5, 46) - 6 * k, 0, 6 * k, S);
        ctx.fillStyle = 'rgba(10,10,10,0.25)';
        for (let i = 0; i < 30; i++) ctx.fillRect(rng.float(S * 0.3, S * 0.7), rng.float(0, S), rng.float(20, 60) * k, rng.float(2, 5) * k);
    } else if (l === RL.COBBLE) {
        ctx.fillStyle = '#6e665c'; ctx.fillRect(0, 0, S, S);
        const st = 16 * k;
        for (let y = 0, row = 0; y < S; y += st, row++) for (let x = (row % 2) * st / 2 - st; x < S; x += st) {
            const v = rng.float(-22, 22);
            ctx.fillStyle = `rgb(${128 + v},${120 + v},${108 + v})`;
            ctx.beginPath(); ctx.ellipse(x + st / 2, y + st / 2, st * 0.44, st * 0.42, 0, 0, 7); ctx.fill();
        }
        grain(ctx, S, S, 16, rng);
    } else if (l === RL.DIRT) {
        // a farm track: packed earth, two wheel ruts, grass creeping in at the edges
        ctx.fillStyle = '#8a7252'; ctx.fillRect(0, 0, S, S);
        grain(ctx, S, S, 30, rng);
        blotches(ctx, S, S, 26, 'rgba(60,45,28,A)', 0.2, rng, S * 0.02, S * 0.1);
        blotches(ctx, S, S, 18, 'rgba(190,170,130,A)', 0.14, rng, S * 0.02, S * 0.08);
        for (const u of [0.3, 0.7]) {
            const g = ctx.createLinearGradient((u - 0.09) * S, 0, (u + 0.09) * S, 0);
            g.addColorStop(0, 'rgba(50,38,24,0)'); g.addColorStop(0.5, 'rgba(50,38,24,0.4)'); g.addColorStop(1, 'rgba(50,38,24,0)');
            ctx.fillStyle = g; ctx.fillRect((u - 0.09) * S, 0, 0.18 * S, S);
        }
        for (const [x0, x1] of [[0, 0.1 * S], [S, 0.9 * S]]) {
            const g = ctx.createLinearGradient(x0, 0, x1, 0);
            g.addColorStop(0, 'rgba(96,126,62,0.85)'); g.addColorStop(1, 'rgba(96,126,62,0)');
            ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, 0.1 * S, S);
        }
    } else if (l === RL.DECK) {
        ctx.fillStyle = '#7a5a3a'; ctx.fillRect(0, 0, S, S);
        for (let x = 0; x < S; x += S / 10) {
            const v = rng.float(-20, 20);
            ctx.fillStyle = `rgb(${130 + v},${96 + v},${62 + v})`;
            ctx.fillRect(x + 2 * k, 0, S / 10 - 4 * k, S);
        }
        grain(ctx, S, S, 24, rng);
    }
    return ctx.getImageData(0, 0, S, S).data;
}

export function makeRoadArray(size, renderer) {
    const rng = new Rng(777);
    const S = size;
    const data = new Uint8Array(S * S * 4 * RL_LAYERS);
    for (let l = 0; l < RL_LAYERS; l++) data.set(paintRoadLayer(l, S, rng), l * S * S * 4);
    const tex = new THREE.DataArrayTexture(data, S, S, RL_LAYERS);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
}

// --------------------------------------------------------------------- detail and nature
export function makeDetailTexture(size = 256) {
    // Grey-scale grain for terrain close up (r: fine, g: coarse, b: blades).
    const c = canvas(size, size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const rng = new Rng(99);
    const coarse = new Float32Array(size * size);
    for (let i = 0; i < coarse.length; i++) coarse[i] = rng.next();
    // blur the coarse layer a few times (wrapping)
    for (let pass = 0; pass < 4; pass++) {
        const t = new Float32Array(coarse.length);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            let s = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += coarse[((y + dy + size) % size) * size + ((x + dx + size) % size)];
            t[y * size + x] = s / 9;
        }
        coarse.set(t);
    }
    for (let i = 0; i < size * size; i++) {
        img.data[i * 4] = 128 + (rng.next() - 0.5) * 120;
        img.data[i * 4 + 1] = Math.max(0, Math.min(255, 128 + (coarse[i] - 0.5) * 900));
        img.data[i * 4 + 2] = rng.next() < 0.3 ? 200 : 90;
        img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    return tex;
}

// Leaf clusters for tree crowns: alpha-tested cards.
export function makeLeafTexture(kind = 'broad', size = 256) {
    const c = canvas(size, size), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const rng = new Rng(kind === 'broad' ? 5 : kind === 'pine' ? 6 : 7);
    if (kind === 'palm') {
        // one frond along v
        ctx.translate(size / 2, 0);
        ctx.strokeStyle = '#5a4a2a'; ctx.lineWidth = size * 0.02;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, size); ctx.stroke();
        for (let y = size * 0.04; y < size * 0.98; y += size * 0.022) {
            const len = size * 0.48 * Math.sin((y / size) * Math.PI * 0.95 + 0.1);
            for (const s of [-1, 1]) {
                const v = rng.float(-15, 15);
                ctx.strokeStyle = `rgb(${50 + v},${110 + v},${40 + v})`;
                ctx.lineWidth = size * 0.016;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(s * len * 0.6, y + len * 0.15, s * len, y + len * 0.45); ctx.stroke();
            }
        }
    } else {
        const n = kind === 'pine' ? 1300 : 900;
        for (let i = 0; i < n; i++) {
            const a = rng.float(0, Math.PI * 2), r = Math.sqrt(rng.next()) * size * 0.46;
            const x = size / 2 + Math.cos(a) * r, y = size / 2 + Math.sin(a) * r;
            const v = rng.float(-25, 25), lit = 1 - r / (size * 0.5) * 0.35;
            if (kind === 'pine') {
                ctx.strokeStyle = `rgb(${(28 + v) * lit},${(70 + v) * lit},${(38 + v * 0.5) * lit})`;
                ctx.lineWidth = size * 0.008;
                const ang = rng.float(0, Math.PI * 2), l = size * 0.04;
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l); ctx.stroke();
            } else {
                ctx.fillStyle = `rgb(${(58 + v) * lit},${(102 + v) * lit},${(40 + v * 0.6) * lit})`;
                ctx.beginPath();
                ctx.ellipse(x, y, size * 0.034, size * 0.02, rng.float(0, Math.PI), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // twigs
        ctx.strokeStyle = 'rgba(70,50,30,0.7)'; ctx.lineWidth = size * 0.006;
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(size / 2, size / 2); ctx.lineTo(size / 2 + rng.float(-size * 0.4, size * 0.4), size / 2 + rng.float(-size * 0.4, size * 0.4)); ctx.stroke(); }
    }
    return bledTexture(c);
}

// A texture from a canvas with transparent parts, its colour carried into the clear
// pixels so that filtering never mixes in black or white at the edges (no fringes or
// sparkles on alpha-tested foliage and lettering).
export function bledTexture(c) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const w = c.width, h = c.height;
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    if (n) { r /= n; g /= n; b /= n; }
    const out = new Uint8Array(d.length);
    for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        const k = a / 255;
        out[i] = d[i] * k + r * (1 - k);
        out[i + 1] = d[i + 1] * k + g * (1 - k);
        out[i + 2] = d[i + 2] * k + b * (1 - k);
        out[i + 3] = a;
    }
    const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
}

// Tiling ripple normals for the water (several octaves of moving sine noise baked).
export function makeWaterNormals(size = 256) {
    const c = canvas(size, size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const h = new Float32Array(size * size);
    const rng = new Rng(31);
    const waves = [];
    for (let i = 0; i < 28; i++) {
        const kx = rng.int(-9, 9), ky = rng.int(-9, 9);
        if (kx === 0 && ky === 0) continue;
        const amp = 1 / Math.pow(Math.hypot(kx, ky), 1.3);
        waves.push([kx, ky, amp, rng.float(0, 6.28)]);
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let s = 0;
        for (const [kx, ky, a, p] of waves) s += a * Math.sin(((kx * x + ky * y) / size) * Math.PI * 2 + p);
        h[y * size + x] = s;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)];
        const dy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
        const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1;
        const l = Math.hypot(nx, ny, nz);
        const i = (y * size + x) * 4;
        img.data[i] = (nx / l * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
        img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
}

// Soft round glow (lamp pools, halos, headlight spots).
export function makeGlowTexture(size = 128, falloff = 2.2) {
    const c = canvas(size, size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
        const r = Math.min(1, Math.hypot(dx, dy));
        const v = Math.pow(1 - r, falloff);
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = v * 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
}

// A texture with text (hillside sign letters, clock faces, small labels).
export function makeTextTexture(text, opts = {}) {
    const w = opts.w || 1024, h = opts.h || 256;
    const c = canvas(w, h), ctx = c.getContext('2d');
    if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, w, h); } else ctx.clearRect(0, 0, w, h);
    let fs = opts.size || h * 0.7;
    ctx.font = `${opts.weight || 900} ${fs}px ${FONT}`;
    const tw = ctx.measureText(text).width;
    if (tw > w * 0.94) { fs *= (w * 0.94) / tw; ctx.font = `${opts.weight || 900} ${fs}px ${FONT}`; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (opts.stroke) { ctx.lineWidth = opts.strokeW || 8; ctx.strokeStyle = opts.stroke; ctx.strokeText(text, w / 2, h / 2); }
    ctx.fillStyle = opts.color || '#fff';
    ctx.fillText(text, w / 2, h / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function makeClockFace(size = 256) {
    const c = canvas(size, size), ctx = c.getContext('2d');
    const r = size / 2;
    ctx.fillStyle = '#efe8d6'; ctx.beginPath(); ctx.arc(r, r, r * 0.96, 0, 7); ctx.fill();
    ctx.lineWidth = size * 0.04; ctx.strokeStyle = '#2a2a2a'; ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.font = `700 ${size * 0.11}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.fillText(numerals[i], r + Math.cos(a) * r * 0.74, r + Math.sin(a) * r * 0.74);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// Red and white bands for the smokestacks and the antenna.
export function makeBandTexture() {
    const c = canvas(8, 256), ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#e8e4dc' : '#b8322a'; ctx.fillRect(0, i * 32, 8, 32); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}
