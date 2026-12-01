// (round 19) Colour looks: Settings, Picture, Colour (Natural, Warm "Miami", Film, Vivid, Noir).
//
// Each look is a 3D table (32 x 32 x 32 colours, 128 KB) that the last pass of the frame reads once per pixel,
// after ACES tone mapping and the time-of-day grade (render/grade.js): the colour as the eye sees it goes in,
// the look's colour comes out (one trilinear texture read). Natural is the game's own picture: the table is
// not read at all (a branch on a uniform). The table is worked out here in JavaScript when the look is
// chosen (about 33,000 colours, a few milliseconds, into the same array every time: nothing new is
// allocated) and uploaded; the shader is the same for every look, so a change of look compiles nothing.
//
// What each look does (all of it on the display-referred colour, 0..1):
//   miami   warm, golden highlights and a little teal in the shadows; a touch more colour
//   film    a soft film curve: lifted blacks, a gentle shoulder, slightly less colour, warm middle tones
//   vivid   more colour where there is little (vibrance), a little more contrast
//   noir    black and white with deep blacks and a slightly cool paper tone

import * as THREE from 'three';

export const LUT_SIZE = 32;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// One colour through a look; out: a 3-array that is filled.
function apply(look, r, g, b, out) {
    let l = luma(r, g, b);
    if (look === 'miami') {
        // split toning: teal shadows, warm gold highlights; a little more saturation, a gentle S
        const sh = 1 - smooth(0, 0.5, l), hi = smooth(0.4, 1, l);
        r += -0.020 * sh + 0.055 * hi; g += 0.012 * sh + 0.018 * hi; b += 0.030 * sh - 0.050 * hi;
        l = luma(r, g, b);
        const s = 1.12;
        r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
        r = r + (r * r * (3 - 2 * r) - r) * 0.18; g = g + (g * g * (3 - 2 * g) - g) * 0.18; b = b + (b * b * (3 - 2 * b) - b) * 0.18;
    } else if (look === 'film') {
        // a film's curve on top of ACES: toe lifted, shoulder softened; less colour; warm middle, cool-green shadows
        const curve = (x) => { x = clamp01(x); const t = 0.035 + (1 - 0.035) * x; return t - 0.11 * t * (1 - t) * (t - 0.35) * 2.2 - 0.04 * smooth(0.75, 1, t); };
        r = curve(r); g = curve(g); b = curve(b);
        l = luma(r, g, b);
        const s = 0.88;
        r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
        const mid = smooth(0.15, 0.5, l) * (1 - smooth(0.6, 0.95, l)), sh = 1 - smooth(0, 0.3, l);
        r += 0.025 * mid - 0.006 * sh; g += 0.010 * mid + 0.006 * sh; b += -0.020 * mid + 0.004 * sh;
    } else if (look === 'vivid') {
        // vibrance: more where the colour is weak; a little more contrast round the middle
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 1e-4 ? (mx - mn) / mx : 0;
        const s = 1 + 0.42 * (1 - sat);
        r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
        r = r + (r * r * (3 - 2 * r) - r) * 0.22; g = g + (g * g * (3 - 2 * g) - g) * 0.22; b = b + (b * b * (3 - 2 * b) - b) * 0.22;
    } else if (look === 'noir') {
        // black and white through a red filter (skies darker, skin lighter), hard contrast, cool paper
        let y = clamp01(0.40 * r + 0.50 * g + 0.10 * b);
        y = clamp01((y - 0.04) / 0.92);
        y = y * y * (3 - 2 * y) * 0.7 + y * 0.3;
        y = Math.pow(y, 1.12);
        r = y * 0.985; g = y * 0.995; b = y * 1.02;
    }
    out[0] = clamp01(r); out[1] = clamp01(g); out[2] = clamp01(b);
    return out;
}

export class ColorLut {
    constructor() {
        const N = LUT_SIZE;
        this.data = new Uint8Array(N * N * N * 4);
        this.texture = new THREE.Data3DTexture(this.data, N, N, N);
        this.texture.format = THREE.RGBAFormat;
        this.texture.type = THREE.UnsignedByteType;
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.wrapS = this.texture.wrapT = this.texture.wrapR = THREE.ClampToEdgeWrapping;
        this.texture.unpackAlignment = 1;
        this.look = '';
        this._c = [0, 0, 0];
        this.set('natural');
    }

    // The look's table (for Natural the identity, which the shader then does not read). Returns true if it changed.
    set(look) {
        if (look === this.look) return false;
        this.look = look;
        const N = LUT_SIZE, d = this.data, c = this._c, k = 1 / (N - 1);
        let i = 0;
        for (let bz = 0; bz < N; bz++) for (let gy = 0; gy < N; gy++) for (let rx = 0; rx < N; rx++) {
            if (look === 'natural') { c[0] = rx * k; c[1] = gy * k; c[2] = bz * k; } else apply(look, rx * k, gy * k, bz * k, c);
            d[i++] = Math.round(c[0] * 255); d[i++] = Math.round(c[1] * 255); d[i++] = Math.round(c[2] * 255); d[i++] = 255;
        }
        this.texture.needsUpdate = true;
        return true;
    }

    // How much of the table the shader takes (0: Natural, not read)
    get strength() { return this.look === 'natural' ? 0 : 1; }

    dispose() { this.texture.dispose(); }
}
