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

// (round 31) The 'city' look: a grade that follows the city and the hour, like a film's colourist would grade each
// scene. Per city a small table of its light (CITY_GRADE: warmth, teal in the shadows, colour, contrast, lifted
// blacks); per hour a bucket (dawn, day, golden hour, dusk, night) that mixes in the light of that time. The table is
// built a few slices a frame (ColorLut.begin / step: never a whole 32^3 table in one frame) and only when the bucket or
// the city changes: about 5 times a game day.
export const CITY_GRADE = {
    miami: { warm: 0.035, teal: 0.025, sat: 1.10, con: 0.16, lift: 0.010 },
    newyork: { warm: -0.005, teal: 0.015, sat: 0.96, con: 0.20, lift: 0.015 },
    atlanta: { warm: 0.020, teal: 0.010, sat: 1.04, con: 0.14, lift: 0.012 },
    losangeles: { warm: 0.045, teal: 0.020, sat: 1.06, con: 0.12, lift: 0.020 },
    lasvegas: { warm: 0.030, teal: 0.030, sat: 1.16, con: 0.22, lift: 0.005 },
    houston: { warm: 0.030, teal: 0.008, sat: 1.02, con: 0.14, lift: 0.015 },
    chicago: { warm: -0.010, teal: 0.020, sat: 0.94, con: 0.20, lift: 0.012 },
    sanfrancisco: { warm: 0.005, teal: 0.025, sat: 0.98, con: 0.12, lift: 0.025 },
    neworleans: { warm: 0.040, teal: 0.015, sat: 1.08, con: 0.16, lift: 0.018 },
    seattle: { warm: -0.020, teal: 0.030, sat: 0.90, con: 0.12, lift: 0.025 },
};
// the hour's light: [warm, teal, sat, con] added to the city's
const HOUR_GRADE = { dawn: [0.015, 0.010, -0.04, -0.02], day: [0, 0, 0, 0], golden: [0.045, -0.005, 0.06, 0.03], dusk: [0.010, 0.030, -0.02, 0.02], night: [-0.025, 0.035, -0.10, 0.04] };
export function hourBucket(h) { return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 16.5 ? 'day' : h >= 16.5 && h < 19 ? 'golden' : h >= 19 && h < 21 ? 'dusk' : 'night'; }
export function cityLook(city, hour) { return `city:${CITY_GRADE[city] ? city : 'miami'}:${hourBucket(hour)}`; }
function cityApply(look, r, g, b, out) {
    const [, id, bucket] = look.split(':');
    const C = CITY_GRADE[id] || CITY_GRADE.miami, H = HOUR_GRADE[bucket] || HOUR_GRADE.day;
    const warm = C.warm + H[0], teal = C.teal + H[1], sat = C.sat + H[2], con = C.con + H[3];
    let l = luma(r, g, b);
    const sh = 1 - smooth(0, 0.45, l), hi = smooth(0.4, 1, l);
    r += warm * hi - teal * 0.6 * sh; g += warm * 0.35 * hi + teal * 0.3 * sh; b += -warm * hi + teal * sh;
    l = luma(r, g, b);
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    const S = (x) => { x = clamp01(x); return x + (x * x * (3 - 2 * x) - x) * con; };
    r = C.lift + (1 - C.lift) * S(r); g = C.lift + (1 - C.lift) * S(g); b = C.lift + (1 - C.lift) * S(b);
    out[0] = clamp01(r); out[1] = clamp01(g); out[2] = clamp01(b);
    return out;
}

// One colour through a look; out: a 3-array that is filled.
function apply(look, r, g, b, out) {
    if (look.charCodeAt(0) === 99 && look.startsWith('city:')) return cityApply(look, r, g, b, out);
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
    // (round 31) the same, a few slices a frame: begin(look), then step(n) every frame until it returns true; the table on
    // the graphics chip stays the old one until the new one is whole
    begin(look) {
        if (look === this.look || (this.pending && this.pending.look === look)) return false;
        this.pending = { look, bz: 0, data: this.pendingData || (this.pendingData = new Uint8Array(this.data.length)) };
        return true;
    }
    step(slices = 4) {
        const P = this.pending;
        if (!P) return true;
        const N = LUT_SIZE, d = P.data, c = this._c, k = 1 / (N - 1);
        const end = Math.min(N, P.bz + slices);
        for (let bz = P.bz; bz < end; bz++) {
            let i = bz * N * N * 4;
            for (let gy = 0; gy < N; gy++) for (let rx = 0; rx < N; rx++) {
                apply(P.look, rx * k, gy * k, bz * k, c);
                d[i++] = Math.round(c[0] * 255); d[i++] = Math.round(c[1] * 255); d[i++] = Math.round(c[2] * 255); d[i++] = 255;
            }
        }
        P.bz = end;
        if (end < N) return false;
        this.data.set(d); this.look = P.look; this.pending = null; this.texture.needsUpdate = true;
        return true;
    }

    get strength() { return this.look === 'natural' ? 0 : 1; }

    dispose() { this.texture.dispose(); }
}
