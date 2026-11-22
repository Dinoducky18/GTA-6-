// Seeded random numbers and noise. Same seed, same island.

export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class Rng {
    constructor(seed) { this.next = mulberry32(seed); }
    float(a = 0, b = 1) { return a + (b - a) * this.next(); }
    int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
    pick(arr) { return arr[Math.floor(this.next() * arr.length) % arr.length]; }
    chance(p) { return this.next() < p; }
    sign() { return this.next() < 0.5 ? -1 : 1; }
}

// Integer hash of up to three ints and a seed, as a float in [0, 1).
export function hash3(x, y, z, seed = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
export function hash2(x, y, seed = 0) { return hash3(x, y, 0, seed); }

// Classic gradient noise with a seeded permutation table per seed.
const permCache = new Map();
const permSmall = new Array(1024).fill(null);     // seeds 0..1023: no Map lookup in the inner loops
function permFor(seed) {
    const small = seed >= 0 && seed < 1024 && (seed | 0) === seed;
    let p = small ? permSmall[seed] : permCache.get(seed);
    if (p) return p;
    const r = mulberry32((seed * 7919 + 13) >>> 0);
    const a = new Uint8Array(256);
    for (let i = 0; i < 256; i++) a[i] = i;
    for (let i = 255; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) p[i] = a[i & 255];
    if (small) permSmall[seed] = p; else permCache.set(seed, p);
    return p;
}
const GX = new Float32Array(16), GY = new Float32Array(16);
for (let i = 0; i < 16; i++) { GX[i] = Math.cos(i * Math.PI / 8); GY[i] = Math.sin(i * Math.PI / 8); }

// Gradient noise in two dimensions, roughly in [-1, 1].
export function noise2(x, y, seed = 0) {
    const p = permFor(seed);
    const xf0 = Math.floor(x), yf0 = Math.floor(y);
    const xi = xf0 & 255, yi = yf0 & 255;
    const xf = x - xf0, yf = y - yf0;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const g00 = p[p[xi] + yi] & 15, g10 = p[p[xi + 1] + yi] & 15;
    const g01 = p[p[xi] + yi + 1] & 15, g11 = p[p[xi + 1] + yi + 1] & 15;
    const n00 = GX[g00] * xf + GY[g00] * yf;
    const n10 = GX[g10] * (xf - 1) + GY[g10] * yf;
    const n01 = GX[g01] * xf + GY[g01] * (yf - 1);
    const n11 = GX[g11] * (xf - 1) + GY[g11] * (yf - 1);
    const nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
    return (nx0 + (nx1 - nx0) * v) * 1.41;
}

export function fbm2(x, y, octaves = 4, seed = 0, lac = 2.0, gain = 0.5) {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let i = 0; i < octaves; i++) {
        sum += amp * noise2(x * f, y * f, seed + i * 31);
        norm += amp;
        amp *= gain;
        f *= lac;
    }
    return sum / norm;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};
export const damp = (current, target, rate, dt) => target + (current - target) * Math.exp(-rate * dt);
export function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}
