// What a body shop changes on the paint, as uniforms of the one car material (no new
// shader variant: the programs of the cars of their own carry this code, keyed as before
// by `instanced`, and a car without a look has all of it switched off by zeros; the
// instanced traffic does not carry it at all). Wraps and the gun finishes' patterns are
// layers of one texture array drawn at load (lookTexture). Also the patterns of the gun
// finishes (kind 23 in the car shader's code: a customised gun is drawn with a car material).
//
//   uLook     x two-tone (0 none, 1 roof, 2 bonnet, 3 lower body), y livery (0 none,
//             1..LIVERIES.length), z stripes (0 none, 1 racing, 2 pinstripe, 3 both,
//             4 centre), w carbon look (1)
//   uPaint2   the second colour of a two-tone
//   uLivA/B   the two colours of a livery; uStripeC the stripes'
//   uPearl    rgb: the shimmer colour of a pearl finish, w 1 when set
//   uBox      the body in its own frame: z of the tail, z of the nose, height, half width
//   uCut      y of the belt, y above which the roof colour starts, z of the scuttle,
//             y below which the lower body colour goes
//   uGrille   rgb, w: 0 factory, 1 coloured, 2 mesh in that colour, 3 blacked out
//   uHeadT    head lamp tint (rgb, w how much); uTailT smoked tail lamps (0..1)
//   uTrim     interior trim colour (rgb, w on)
//   uLivNum   the racing number of the "number" livery

import * as THREE from 'three';
import { usd } from '../game/prices.js';

// Liveries and wraps: all original patterns, drawn at load into layers of one texture
// array (lookTexture below), two layers each: seen from the side and from above.
export const LIVERIES = [
    { id: 'sweep', name: 'Side sweep', price: 1400 },
    { id: 'flames', name: 'Flames', price: 2200 },
    { id: 'woodland', name: 'Woodland camo', price: 1800 },
    { id: 'digital', name: 'Digital camo', price: 1800 },
    { id: 'shards', name: 'Shards', price: 1900 },
    { id: 'fade', name: 'Fade', price: 1200 },
    { id: 'chequer', name: 'Chequered tail', price: 1600 },
    { id: 'number', name: 'Race number', price: 1500 },
    { id: 'honeycomb', name: 'Honeycomb', price: 1700 },
    { id: 'splash', name: 'Paint splash', price: 1600 },
    { id: 'tiger', name: 'Tiger stripe', price: 1900 },
    { id: 'bands', name: 'Diagonal bands', price: 1500 },
    { id: 'surf', name: 'Surf', price: 1700 },
    { id: 'halftone', name: 'Halftone', price: 1600 },
];
for (const l of LIVERIES) l.price = usd('tuning', l.price);      // (round 31: 2026 dollars, prices.js: a printed wrap, x 'tuning')

// Gun finish patterns (kind 23, design = index, 15 plain; +16: engraving over it).
export const GUN_PATTERNS = ['woodland', 'desert', 'urban', 'digital', 'tiger', 'damascus', 'engraved', 'hex', 'gradient', 'splash', 'flames', 'marble'];
const GUN_LAYER = LIVERIES.length * 2, ENGRAVE_LAYER = GUN_LAYER + GUN_PATTERNS.length, DIGIT_LAYER = ENGRAVE_LAYER + 1, LAYERS = DIGIT_LAYER + 1;
const TW = 256, TH = 128;

// The uniforms every car program declares (the lamps and the grille read some of them).
export const LOOK_UNI = `
    uniform vec4 uLook; uniform vec3 uPaint2; uniform vec3 uLivA; uniform vec3 uLivB; uniform vec3 uStripeC;
    uniform vec4 uPearl; uniform vec4 uBox; uniform vec4 uCut; uniform vec4 uGrille; uniform vec4 uHeadT; uniform float uTailT; uniform vec4 uTrim; uniform float uLivNum;
    varying vec3 vObjN;`;

// What only the cars of their own (and customised guns) carry: never the instanced traffic.
export const LOOK_FUNCS = `
    uniform highp sampler2DArray uLookTex;
    float lkDigit(vec2 q, float d) {
        if (q.x < 0.0 || q.x > 0.58 || q.y < 0.0 || q.y > 1.0) return 0.0;
        float col = mod(d, 5.0), row = floor(d / 5.0 + 0.01);
        return texture(uLookTex, vec3((col + q.x / 0.58) / 5.0, (row + q.y) / 2.0, ${DIGIT_LAYER}.0)).r;
    }
    // a roundel with a one- or two-figure number, uv from its middle, r its radius
    vec3 lkRoundel(vec2 uv, float r, vec3 base) {
        float d = length(uv);
        if (d > r) return base;
        if (d > r * 0.9) return uLivB;
        vec2 p = uv / r;
        float n = floor(uLivNum + 0.5), tens = floor(n / 10.0 + 0.01), ones = n - tens * 10.0;
        float on = tens > 0.0 ? max(lkDigit(p - vec2(-0.6, -0.5), tens), lkDigit(p - vec2(0.02, -0.5), ones)) : lkDigit(p - vec2(-0.29, -0.5), ones);
        return mix(uLivA, uLivB, on);
    }
    vec3 carLivery(float id, vec3 P, vec3 N, vec3 base) {
        float s = clamp((P.z - uBox.x) / max(0.5, uBox.y - uBox.x), 0.0, 1.0);
        bool side = abs(N.x) > 0.55;
        if (id > 7.5 && id < 8.5) {
            float zc = (uBox.x + uBox.y) * 0.5, yc = (uCut.x + uCut.w) * 0.5;
            if (side) return lkRoundel(vec2(P.x > 0.0 ? zc - P.z : P.z - zc, P.y - yc), min(0.34, (uCut.x - uCut.w) * 0.62), base);
            if (P.z > uCut.z && N.y > 0.4) return lkRoundel(vec2(P.x, (uCut.z + uBox.y) * 0.5 - P.z), min(0.36, uBox.w * 0.45), base);
            return base;
        }
        vec2 uv = clamp(side ? vec2(s, P.y / max(0.5, uBox.z)) : vec2(s, 0.5 + 0.5 * P.x / max(0.3, uBox.w)), 0.004, 0.996);
        vec4 m = texture(uLookTex, vec3(uv, (id - 1.0) * 2.0 + (side ? 0.0 : 1.0)));
        return mix(mix(base, uLivA, m.r), uLivB, m.g);
    }
    // the patterns of the gun finishes, tiled over the gun (a tile is 17 by 8 cm)
    vec3 gunPattern(float d, vec3 P, vec3 N, vec3 base) {
        float pat = mod(d, 16.0);
        vec2 uv = (abs(N.y) > 0.6 ? P.zx : abs(N.z) > 0.6 ? P.xy : P.zy) * vec2(6.0, 12.0);
        vec3 c = base;
        if (pat > 7.5 && pat < 8.5) c = mix(base, base.brg * 0.9 + 0.1, smoothstep(-0.1, 0.45, P.z));
        else if (pat < 11.5) { vec4 t = texture(uLookTex, vec3(uv, ${GUN_LAYER}.0 + pat)); c = mix(base * t.rgb * 1.7, t.rgb, t.a); }
        if (d >= 16.0) c *= 1.0 - 0.6 * texture(uLookTex, vec3(uv * 1.5, ${ENGRAVE_LAYER}.0)).r;
        return c;
    }`;

// Runs inside the car shader's colour block, after the kinds (own cars only): col, paintMask,
// rough, metal, carKind, carDesign are known. Paint first, then the trim colour inside.
export const LOOK_PAINT = `
    if (carKind == 23.0) col = gunPattern(carDesign, vFlake, normalize(vObjN), col);
    if (paintMask > 0.5 && uLook.x + uLook.y + uLook.z + uLook.w > 0.0) {
        vec3 P = vFlake, N = normalize(vObjN);
        vec3 pc = vPaint;
        float tt = uLook.x;
        if (tt > 0.5 && tt < 1.5 && P.y > uCut.y) pc = uPaint2;
        else if (tt > 1.5 && tt < 2.5 && P.z > uCut.z && P.y > uCut.w && N.y > 0.3) pc = uPaint2;
        else if (tt > 2.5 && P.y < uCut.w) pc = uPaint2;
        if (uLook.w > 0.5) {
            // carbon look: a twill weave of dark fibre under the lacquer
            vec2 w = abs(N.x) > 0.6 ? P.zy : abs(N.z) > 0.6 ? P.xy : P.xz;
            vec2 cell = floor(w * 90.0);
            float tw = mod(cell.x + floor(cell.y / 2.0) * 2.0 + cell.y, 4.0) < 2.0 ? 1.0 : 0.0;
            float fib = 0.5 + 0.5 * sin((tw > 0.5 ? w.x : w.y) * 1800.0);
            pc = vec3(0.035, 0.037, 0.042) * (0.7 + 0.5 * tw + 0.25 * fib);
            rough = 0.28; metal = 0.25;
        }
        if (uLook.y > 0.5) pc = carLivery(uLook.y, P, N, pc);
        float st = uLook.z;
        if (st > 0.5) {
            bool sideF = abs(N.x) > 0.55;
            float ax = abs(P.x);
            bool racing = (st > 0.5 && st < 1.5) || (st > 2.5 && st < 3.5);
            if (racing && !sideF && ax > 0.05 && ax < 0.2) pc = uStripeC;
            if (st > 3.5 && !sideF && ax < 0.17) pc = uStripeC;
            if ((st > 1.5 && st < 3.5) && sideF && abs(P.y - (uCut.x - 0.05)) < 0.009 && P.z < uBox.y - 0.35 && P.z > uBox.x + 0.35) pc = uStripeC;
        }
        col = mix(col, diffuseColor.rgb * pc, paintMask);
    }
    if (uTrim.w > 0.5 && paintMask < 0.5 && carKind == 0.0 && vFlake.y < uCut.x + 0.3 && abs(vFlake.x) < uBox.w - 0.12
        && ((abs(vMat.y - 0.5) < 0.01 && abs(vMat.z - 0.05) < 0.01) || (abs(vMat.y - 0.95) < 0.01 && vMat.z < 0.01))) {
        col = uTrim.rgb * (0.55 + 0.6 * dot(diffuseColor.rgb, vec3(0.333)));
    }`;

// ------------------------------------------------------------------ the patterns, drawn once at load
function hash(x, y, s) { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
// value noise; px, py: the period in cells (0: none), so that a gun's pattern tiles
function noise(x, y, s, px = 0, py = 0) {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const w = (a, p) => (p ? ((a % p) + p) % p : a);
    const h = (a, b) => hash(w(a, px), w(b, py), s);
    const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, s, px = 0, py = 0) { return 0.55 * noise(x, y, s, px, py) + 0.3 * noise(x * 2, y * 2, s + 7, px * 2, py * 2) + 0.15 * noise(x * 4, y * 4, s + 3, px * 4, py * 4); }
function hexEdge(x, y) {
    const sx = 1, sy = 1.7320508;
    const ax = Math.floor(x / sx) + 0.5, ay = Math.floor(y / sy) + 0.5, bx = Math.floor((x - 0.5) / sx) + 0.5, by = Math.floor((y - 1) / sy) + 0.5;
    const h1x = x - ax * sx, h1y = y - ay * sy, h2x = x - (bx + 0.5) * sx, h2y = y - (by + 0.5) * sy;
    const [qx, qy] = h1x * h1x + h1y * h1y < h2x * h2x + h2y * h2y ? [Math.abs(h1x), Math.abs(h1y)] : [Math.abs(h2x), Math.abs(h2y)];
    return 0.5 - Math.max(qx * 0.5 + qy * sy * 0.5, qx);
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgbOf = (c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

// one livery's masks at u (tail to nose), v (side: up; top: right to left): [colour 1, colour 2]
function liveryAt(id, u, v, top) {
    const z = u * 4.6, y = top ? (v - 0.5) * 1.85 : v * 1.45, q = top ? 57 : 0;
    switch (id) {
        case 'sweep': { if (top) return [0, 0]; const d = v - (0.2 + 0.32 * u); return [Math.abs(d) < 0.065 ? 1 : 0, Math.abs(d - 0.115) < 0.022 ? 1 : 0]; }
        case 'flames': {
            const x = (1 - u) * 4.6, h = top ? Math.abs(y) : y, n = fbm(z * 2.2, h * 2.2 + q, 3);
            const e = 0.5 + 0.65 * (0.5 + 0.5 * Math.sin(h * 19 + n * 5)) + 0.5 * n;
            return [x < e ? 1 : 0, x < e - 0.38 ? 1 : 0];
        }
        case 'woodland': { const n = fbm(z * 1.7, y * 1.7 + q, 11); return [n > 0.48 ? 1 : 0, n > 0.6 ? 1 : 0]; }
        case 'digital': { const n = fbm(Math.floor(z * 11) / 11 * 1.9, Math.floor(y * 11) / 11 * 1.9 + q, 5); return [n > 0.47 ? 1 : 0, n > 0.6 ? 1 : 0]; }
        case 'shards': {
            const gx = z * 2.4, gy = y * 2.4, cx = Math.floor(gx), cy = Math.floor(gy), tri = gx - cx < gy - cy ? 1 : 0;
            const h = hash(cx * 3.1 + tri * 17, cy * 3.1 + q, 9), keep = 0.25 + 0.65 * u;
            return h < keep * 0.45 ? [1, 0] : h < keep * 0.7 ? [0, 1] : [0, 0];
        }
        case 'fade': { const k = sm(0.75, 0.15, u); return [k, k * sm(0.55, 0, u)]; }
        case 'chequer': {
            const cx = Math.floor(z / 0.16), cy = Math.floor(y / 0.16), c = (((cx + cy) % 2) + 2) % 2;
            return hash(cx, cy + q, 13) > (u - 0.08) * 2.6 ? (c ? [1, 0] : [0, 1]) : [0, 0];
        }
        case 'honeycomb': {
            const e = hexEdge(z * 3.6, y * 3.6 + q);
            return [e < 0.07 * (1.3 - u) ? 1 : 0, e > 0.36 && hash(Math.floor(z * 3.6), Math.floor(y * 3.6) + q, 2) > 0.2 + 0.8 * u ? 1 : 0];
        }
        case 'splash': { const n = fbm(z * 2.6, y * 2.6 + q, 21), n2 = fbm(z * 3.4, y * 3.4 + q, 23); return [n > 0.62 ? 1 : 0, n2 > 0.66 && n <= 0.62 ? 1 : 0]; }
        case 'tiger': { const w = Math.sin(z * 8 + fbm(z * 2.2, y * 2.2 + q, 31) * 6 + y * 1.5); return [w > 0.62 ? 1 : 0, w > 0.5 && w <= 0.62 ? 1 : 0]; }
        case 'bands': { const d = (((z + y * 0.8) * 1.3) % 1 + 1) % 1; return [d < 0.16 ? 1 : 0, d > 0.2 && d < 0.26 ? 1 : 0]; }
        case 'surf': {
            if (top) return [0, 0];
            const w1 = 0.3 + 0.07 * Math.sin(z * 4.2), w2 = 0.42 + 0.06 * Math.sin(z * 3.1 + 1.7);
            return [v < w1 ? 1 : 0, v < w2 && v > w2 - 0.06 ? 1 : 0];
        }
        case 'halftone': { const fx = (z / 0.07) % 1 - 0.5, fy = (Math.abs(y) / 0.07) % 1 - 0.5; return [Math.hypot(fx, fy) < 0.5 * sm(0.85, 0.05, u) ? 1 : 0, 0]; }
        default: return [0, 0];
    }
}
// one gun pattern at a (0..1 along the tile), b (0..1 up it): [r, g, b, a], a: how much the
// colour is the pattern's own (1) rather than the finish's colour shaded by it (0)
const GP = { woodland: [0x1f2117, 0x54402a, 0x4d5733, 0x807e55], desert: [0x735738, 0x998060, 0xc7b085], urban: [0x141414, 0x52545a, 0x8c8e93, 0xc6c8cc], digital: [0x212630, 0x454f5e, 0x73808f, 0x9da8b3] };
function gunAt(id, a, b) {
    const pal = (p, n, cuts) => { for (let i = 0; i < cuts.length; i++) if (n > cuts[i]) return [...rgbOf(p[i]), 1]; return [...rgbOf(p[p.length - 1]), 1]; };
    switch (id) {
        case 'woodland': return pal(GP.woodland, fbm(a * 4, b * 2, 41, 4, 2), [0.62, 0.52, 0.42]);
        case 'desert': return pal(GP.desert, fbm(a * 4, b * 2, 43, 4, 2), [0.6, 0.48]);
        case 'urban': return pal(GP.urban, fbm(a * 4, b * 2, 47, 4, 2), [0.62, 0.5, 0.4]);
        case 'digital': return pal(GP.digital, fbm(Math.floor(a * 40) / 40 * 4, Math.floor(b * 20) / 20 * 2, 53, 4, 2), [0.6, 0.5, 0.4]);
        case 'tiger': { const w = Math.sin(Math.PI * 2 * (a * 3 + b) + fbm(a * 4, b * 2, 59, 4, 2) * 6); return w > 0.45 ? [0.05, 0.04, 0.03, 1] : [0.85, 0.45, 0.08, 1]; }
        case 'damascus': { const v = ((fbm(a * 3, b * 6, 61, 3, 6) * 7 + b * 2) % 1 + 1) % 1; const k = (0.55 + 0.75 * sm(0, 0.5, v) * sm(1, 0.5, v)) / 1.7; return [k, k, k, 0]; }
        case 'engraved': { const e = Math.abs(Math.sin(Math.PI * 2 * a * 6 + Math.sin(Math.PI * 2 * b * 4) * 2.4 + noise(a * 16, b * 8, 67, 16, 8) * 2.5)); const k = (1 - 0.65 * sm(0.85, 0.98, e)) / 1.7; return [k, k, k, 0]; }
        case 'hex': { const e = hexEdge(a * 7, b * 4 * 1.7320508); const k = (e < 0.07 ? 0.25 : 0.9 + 0.2 * hash(Math.floor(a * 7), Math.floor(b * 7), 71)) / 1.7; return [k, k, k, 0]; }
        case 'splash': {
            const n = fbm(a * 5, b * 2.5, 73, 5, 2.5), n2 = fbm(a * 6, b * 3, 79, 6, 3);
            return n > 0.63 ? [1, 0.25, 0.6, 1] : n2 > 0.64 ? [0.1, 0.85, 0.85, 1] : n2 < 0.3 ? [1, 0.78, 0.2, 1] : [1 / 1.7, 1 / 1.7, 1 / 1.7, 0];
        }
        case 'flames': {
            const n = fbm(a * 4, b * 4, 83, 4, 4), e = 0.32 + 0.12 * Math.sin(Math.PI * 2 * b * 4 + n * 6) + 0.08 * n, x = a;
            return x < e - 0.12 ? [1, 0.85, 0.2, 1] : x < e ? [0.95, 0.3, 0.05, 1] : [1 / 1.7, 1 / 1.7, 1 / 1.7, 0];
        }
        case 'marble': { const v = Math.abs(fbm(a * 3, b * 1.5, 89, 3, 1.5) - 0.5); return v < 0.03 ? [0.92, 0.92, 0.92, 1] : [1 / 1.7, 1 / 1.7, 1 / 1.7, 0]; }
        default: return [1 / 1.7, 1 / 1.7, 1 / 1.7, 0];
    }
}

let lookTex = null;
// All the patterns in one texture array (256 x 128 a layer): liveries (side, top), gun
// patterns, engraving, the digits of the race numbers. Drawn once, on the main thread.
export function lookTexture() {
    if (lookTex) return lookTex;
    if (typeof document === 'undefined') return null;
    const data = new Uint8Array(TW * TH * 4 * LAYERS);
    const put = (layer, f, gun = false) => {
        let o = layer * TW * TH * 4;
        for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++, o += 4) {
            const c = f((i + 0.5) / TW, (j + 0.5) / TH);
            // (a pattern's own colours are given as seen: made linear like the rest of the shading)
            const lin = gun && (c[3] ?? 1) > 0.5 ? 2.2 : 1;
            data[o] = Math.pow(c[0], lin) * 255; data[o + 1] = Math.pow(c[1], lin) * 255; data[o + 2] = Math.pow(c[2] || 0, lin) * 255; data[o + 3] = (c[3] ?? 1) * 255;
        }
    };
    LIVERIES.forEach((l, k) => { if (l.id === 'number') return; put(k * 2, (u, v) => liveryAt(l.id, u, v, false)); put(k * 2 + 1, (u, v) => liveryAt(l.id, u, v, true)); });
    GUN_PATTERNS.forEach((p, k) => put(GUN_LAYER + k, (a, b) => gunAt(p, a, b), true));
    put(ENGRAVE_LAYER, (a, b) => { const e = Math.abs(Math.sin(Math.PI * 2 * a * 8 + Math.sin(Math.PI * 2 * b * 5) * 2 + noise(a * 24, b * 12, 97, 24, 12) * 3)); const k = sm(0.82, 0.97, e); return [k, k, k, 1]; });
    // digits: five a row, two rows, drawn with the canvas and turned the right way up
    const cv = document.createElement('canvas');
    cv.width = TW; cv.height = TH;
    const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#fff'; g.font = `900 ${TH * 0.48}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = 0; d < 10; d++) g.fillText(String(d), (d % 5 + 0.5) * TW / 5, (1 - (Math.floor(d / 5) + 0.5) / 2) * TH, TW / 5 - 4);
    const img = g.getImageData(0, 0, TW, TH).data;
    const o0 = DIGIT_LAYER * TW * TH * 4;
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const s = ((TH - 1 - j) * TW + i) * 4, o = o0 + (j * TW + i) * 4; data[o] = data[o + 1] = data[o + 2] = img[s]; data[o + 3] = 255; }
    const t = new THREE.DataArrayTexture(data, TW, TH, LAYERS);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    lookTex = t;
    return t;
}

// A car material with or without the body shop's paint code (the programs of both are
// compiled at load: prewarmCars). Instanced materials never carry it.
export function setLookOn(mat, on) {
    const has = !!(mat.defines && mat.defines.CAR_LOOK);
    if (has === !!on || mat.isInstancedCar) return;
    const d = { ...(mat.defines || {}) };
    if (on) d.CAR_LOOK = 1; else delete d.CAR_LOOK;
    mat.defines = d;
    mat.needsUpdate = true;
}

// The uniforms, added to a car material's own.
export function lookUniforms() {
    return {
        uLook: { value: new THREE.Vector4(0, 0, 0, 0) },
        uPaint2: { value: new THREE.Color(1, 1, 1) },
        uLivA: { value: new THREE.Color(1, 1, 1) },
        uLivB: { value: new THREE.Color(0, 0, 0) },
        uStripeC: { value: new THREE.Color(1, 1, 1) },
        uPearl: { value: new THREE.Vector4(0, 0, 0, 0) },
        uBox: { value: new THREE.Vector4(-2.3, 2.3, 1.45, 0.9) },
        uCut: { value: new THREE.Vector4(0.95, 1.1, 0.8, 0.45) },
        uGrille: { value: new THREE.Vector4(0, 0, 0, 0) },
        uHeadT: { value: new THREE.Vector4(1, 1, 1, 0) },
        uTailT: { value: 0 },
        uTrim: { value: new THREE.Vector4(0, 0, 0, 0) },
        uLivNum: { value: 7 },
        uLookTex: { value: lookTexture() },
    };
}

export const HEAD_TINTS = { clear: [1, 1, 1, 0], yellow: [1, 0.82, 0.35, 0.85], blue: [0.7, 0.85, 1, 0.8], smoked: [0.45, 0.45, 0.48, 0.9] };
const TWO = { none: 0, roof: 1, bonnet: 2, lower: 3 };
const STRIPES = { none: 0, racing: 1, pin: 2, both: 3, centre: 4 };
const GRILLE = { factory: 0, colour: 1, mesh: 2, black: 3 };

// Set a car material's look (null: factory). dims from lookDims(model).
export function setLook(mat, look, dims) {
    const u = mat.userData;
    if (!u.uLook) return;
    const L = look || {};
    const liv = LIVERIES.findIndex((x) => x.id === L.livery) + 1;
    u.uLook.value.set(TWO[L.twoTone] || 0, liv, STRIPES[L.stripes] || 0, u.finish === 'carbon' ? 1 : 0);
    u.uPaint2.value.setHex(L.paint2 ?? 0xf2f2f2);
    u.uLivA.value.setHex(L.livA ?? 0xffc837);
    u.uLivB.value.setHex(L.livB ?? 0x111111);
    u.uLivNum.value = L.livNum ?? 7;
    u.uStripeC.value.setHex(L.stripeCol ?? 0xf4f4f4);
    if (L.pearl !== undefined && L.pearl !== null) { const c = new THREE.Color(L.pearl); u.uPearl.value.set(c.r, c.g, c.b, 1); } else u.uPearl.value.set(0, 0, 0, 0);
    const g = new THREE.Color(L.grilleCol ?? 0x111111);
    u.uGrille.value.set(g.r, g.g, g.b, GRILLE[L.grille] || 0);
    const h = HEAD_TINTS[L.headTint] || HEAD_TINTS.clear;
    u.uHeadT.value.set(h[0], h[1], h[2], h[3]);
    u.uTailT.value = L.tailTint === 'smoked' ? 1 : L.tailTint === 'dark' ? 0.6 : 0;
    if (L.trim !== undefined && L.trim !== null) { const c = new THREE.Color(L.trim); u.uTrim.value.set(c.r, c.g, c.b, 1); } else u.uTrim.value.set(0, 0, 0, 0);
    if (dims) { u.uBox.value.fromArray(dims.box); u.uCut.value.fromArray(dims.cut); }
    // the paint code only where there is something for it to do
    const lk = u.uLook.value;
    setLookOn(mat, lk.x + lk.y + lk.z + lk.w > 0 || u.uTrim.value.w > 0);
}

// The body's measures the look needs, from a generated model (carbody.js).
export function lookDims(model) {
    const P = model && model.profile, S = model && model.shape;
    if (!P || !S) return null;
    const xm = S.xMid, mid = (S.roofX0 + S.roofX1) / 2;
    const belt = S.belt(mid), top = S.top(mid);
    return {
        box: [xm - S.L, xm, P.H, P.W / 2],
        cut: [belt, belt + (top - belt) * 0.32, xm - S.cowlX, S.sill + (belt - S.sill) * 0.42],
    };
}
