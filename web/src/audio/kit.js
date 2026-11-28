// The drum machine's sounds, made once in code (no samples, no recordings): kicks, snares,
// claps, hats, an 808 sub, risers and impacts, computed into Float32Arrays at start-up and
// played back as one-shot buffers. A hit is then a single buffer source and a gain, which is
// far cheaper (and more repeatable) than building a drum from oscillators and noise for every
// beat. The 808 is pitched by playbackRate, so a bass line and its slides are rate changes.
//
//   makeKit(sr)    every sound as { name: Float32Array }, at the sample rate asked for
//   KIT_ORDER      the names, in the order a loader may make them (one per call, so that no
//                  frame is held for more than a millisecond or two)
//   makeSound(sr, name)   one of them
//
// All noise comes from a seeded generator: the same samples every time.

import { rng32 } from './dsp.js';

const TAU = Math.PI * 2;
export const BASE808 = 55;              // the 808's own pitch in Hz (A1): playbackRate = hz / 55

// ---------------------------------------------------------------- small filters (in place)
function lp(x, fc, sr) { const a = 1 - Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } return x; }
function hp(x, fc, sr) { const a = Math.exp(-TAU * fc / sr); let y = 0, p = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; y = a * (y + v - p); p = v; x[i] = y; } return x; }
// RBJ band-pass (constant 0 dB peak gain)
function bp(x, fc, q, sr) {
    const w = TAU * fc / sr, al = Math.sin(w) / (2 * q), cs = Math.cos(w), b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
        const v = x[i], y = (b0 * v + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
}
function noise(n, r) { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = r() * 2 - 1; return x; }
function sat(x, k) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
function norm(x, peak = 0.9) {
    let m = 0;
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; }
    const k = m > 0 ? peak / m : 1;
    for (let i = 0; i < x.length; i++) x[i] *= k;
    return x;
}
// the last milliseconds fade out, so that a sound ends at zero
function tail(x, ms, sr) { const n = Math.min(x.length, Math.round(ms * 0.001 * sr)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; }
function add(a, b, k = 1, at = 0) { for (let i = 0; i < b.length && i + at < a.length; i++) a[i + at] += b[i] * k; return a; }

// A sine that falls in pitch: f0 -> f1 with time constant tf, amplitude decaying with tau.
function thump(n, sr, f0, f1, tf, tau, attack = 0.001) {
    const x = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / tf);
        ph += TAU * f / sr;
        x[i] = Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t / attack);
    }
    return x;
}

// ---------------------------------------------------------------- the sounds
const MAKERS = {
    // kicks: boom-bap (round, a little dusty), pop (tight and punchy), trap (short, the 808 does the rest), soft (a drum machine's), electro
    kickBoom(sr, r) {
        const n = Math.round(sr * 0.42), x = thump(n, sr, 130, 49, 0.028, 0.12, 0.0015);
        add(x, lp(noise(Math.round(sr * 0.006), r), 2500, sr), 0.5);
        return tail(norm(sat(lp(x, 4200, sr), 1.6)), 20, sr);
    },
    kickPop(sr, r) {
        const n = Math.round(sr * 0.34), x = thump(n, sr, 210, 46, 0.016, 0.085, 0.001);
        add(x, hp(noise(Math.round(sr * 0.004), r), 1500, sr), 0.55);
        return tail(norm(sat(x, 1.3)), 15, sr);
    },
    kickTrap(sr, r) {
        const n = Math.round(sr * 0.3), x = thump(n, sr, 150, 52, 0.02, 0.07, 0.001);
        add(x, lp(noise(Math.round(sr * 0.004), r), 3500, sr), 0.4);
        return tail(norm(sat(x, 1.8)), 15, sr);
    },
    kickSoft(sr, r) {
        const n = Math.round(sr * 0.32), x = thump(n, sr, 105, 56, 0.03, 0.09, 0.003);
        return tail(norm(lp(sat(x, 1.1), 1800, sr)), 15, sr);
    },
    // snares
    snareBoom(sr, r) {
        const n = Math.round(sr * 0.34), x = new Float32Array(n);
        const nz = bp(noise(n, r), 1850, 0.55, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] = nz[i] * Math.exp(-t / 0.07) * 1.3 + Math.sin(TAU * (178 - 25 * Math.min(1, t * 8)) * t) * Math.exp(-t / 0.045) * 0.7; }
        add(x, hp(noise(n, r), 5200, sr).map((v, i) => v * Math.exp(-i / sr / 0.03)), 0.35);
        return tail(norm(lp(sat(x, 2.1), 7000, sr)), 20, sr);
    },
    snarePop(sr, r) {
        const n = Math.round(sr * 0.32), x = new Float32Array(n);
        const nz = hp(noise(n, r), 1400, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] = nz[i] * Math.exp(-t / 0.085) + Math.sin(TAU * 215 * t) * Math.exp(-t / 0.04) * 0.8; }
        return tail(norm(sat(x, 1.4)), 20, sr);
    },
    // the 80s gated reverb: a big noisy burst that is cut off hard
    snareGate(sr, r) {
        const n = Math.round(sr * 0.34), x = new Float32Array(n), gate = Math.round(sr * 0.2);
        const nz = lp(hp(noise(n, r), 250, sr), 9500, sr);
        for (let i = 0; i < n; i++) {
            const t = i / sr, g = i < gate ? 1 : Math.max(0, 1 - (i - gate) / (sr * 0.012));
            x[i] = (nz[i] * (0.35 + 0.65 * Math.exp(-t / 0.05)) + Math.sin(TAU * (240 - 60 * Math.min(1, t * 10)) * t) * Math.exp(-t / 0.05)) * g * Math.min(1, t / 0.0008);
        }
        return norm(x);
    },
    clap(sr, r) {
        const n = Math.round(sr * 0.34), x = new Float32Array(n), nz = bp(noise(n, r), 1500, 1.1, sr);
        for (const [at, gn] of [[0, 1], [0.009, 0.9], [0.019, 0.85]]) {
            const o = Math.round(at * sr);
            for (let i = 0; i < Math.round(sr * 0.02); i++) x[o + i] += nz[(o + i) % n] * Math.exp(-i / sr / 0.004) * gn;
        }
        const o = Math.round(0.028 * sr);
        for (let i = 0; o + i < n; i++) x[o + i] += nz[(o + i) % n] * Math.exp(-i / sr / 0.075) * 0.75;
        return tail(norm(sat(x, 1.4)), 20, sr);
    },
    clapTrap(sr, r) {
        const n = Math.round(sr * 0.45), x = new Float32Array(n), nz = bp(noise(n, r), 2100, 0.9, sr);
        for (const [at, gn] of [[0, 1], [0.008, 0.8], [0.017, 0.9], [0.026, 0.7]]) {
            const o = Math.round(at * sr);
            for (let i = 0; i < Math.round(sr * 0.02); i++) x[o + i] += nz[(o + i) % n] * Math.exp(-i / sr / 0.005) * gn;
        }
        const o = Math.round(0.03 * sr);
        for (let i = 0; o + i < n; i++) x[o + i] += nz[(o + i) % n] * Math.exp(-i / sr / 0.11) * 0.7;
        return tail(norm(x), 20, sr);
    },
    rim(sr, r) {
        const n = Math.round(sr * 0.12), x = new Float32Array(n), nz = bp(noise(n, r), 3800, 2, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] = Math.sin(TAU * 1750 * t) * Math.exp(-t / 0.008) * 0.8 + Math.sin(TAU * 480 * t) * Math.exp(-t / 0.02) * 0.6 + nz[i] * Math.exp(-t / 0.006) * 0.5; }
        return tail(norm(x), 8, sr);
    },
    // hats: a few inharmonic squares and noise, high-passed
    hatClosed(sr, r) { return hat(sr, r, 0.09, 0.012, 7200); },
    hatOpen(sr, r) { return hat(sr, r, 0.5, 0.1, 6800); },
    hatSoft(sr, r) { const x = hat(sr, r, 0.08, 0.016, 6000); return lp(x, 9000, sr); },
    shaker(sr, r) {
        const n = Math.round(sr * 0.14), x = bp(noise(n, r), 6500, 0.9, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] *= Math.min(1, t / 0.012) * Math.exp(-t / 0.03); }
        return tail(norm(x), 10, sr);
    },
    tom(sr, r) { const n = Math.round(sr * 0.45), x = thump(n, sr, 190, 118, 0.05, 0.13, 0.001); add(x, bp(noise(n, r), 1100, 1.2, sr).map((v, i) => v * Math.exp(-i / sr / 0.01)), 0.3); return tail(norm(x), 15, sr); },
    crash(sr, r) {
        const n = Math.round(sr * 1.9), x = hp(noise(n, r), 4200, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] *= Math.min(1, t / 0.003) * (0.6 * Math.exp(-t / 0.12) + 0.4 * Math.exp(-t / 0.55)); }
        return tail(norm(x), 60, sr);
    },
    // the 808: a sine from a little above its pitch, long, driven so that its harmonics carry on small speakers
    sub808(sr, r) {
        const n = Math.round(sr * 2.2), x = thump(n, sr, BASE808 * 2.4, BASE808, 0.012, 0.85, 0.002);
        for (let i = 0; i < n; i++) x[i] += Math.sin(TAU * BASE808 * 2 * (i / sr)) * Math.exp(-i / sr / 0.25) * 0.08;
        return tail(norm(sat(x, 2.4)), 120, sr);
    },
    // the rage 808: the same long sine, driven hard into a fuzz (odd and even harmonics up to a few kHz), so
    // that the bass growls on small speakers; the top is rounded off so that it does not fizz
    rage808(sr, r) {
        const n = Math.round(sr * 2.0), x = thump(n, sr, BASE808 * 3, BASE808, 0.01, 0.9, 0.002);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] += 0.35 * Math.sin(TAU * BASE808 * 2 * t + 0.4) * Math.exp(-t / 1.2); }
        sat(x, 6);
        for (let i = 0; i < n; i++) x[i] = x[i] >= 0 ? x[i] : x[i] * 0.82;        // (a little asymmetry: even harmonics)
        return tail(norm(hp(lp(x, 2600, sr), 25, sr)), 120, sr);
    },
    // the rage kick: short and hard, clipped, with a click on top
    kickRage(sr, r) {
        const n = Math.round(sr * 0.26), x = thump(n, sr, 240, 50, 0.012, 0.06, 0.0008);
        add(x, hp(noise(Math.round(sr * 0.005), r), 2500, sr), 0.6);
        return tail(norm(sat(x, 3)), 12, sr);
    },
    // a bass drum for the 808's attack: a click, so that the note is heard on a small speaker
    click(sr, r) { const n = Math.round(sr * 0.02), x = hp(noise(n, r), 800, sr); for (let i = 0; i < n; i++) x[i] *= Math.exp(-i / sr / 0.003); return norm(x); },
    // 4 s of noise that rises (the filter and the level together)
    riser(sr, r) {
        const n = Math.round(sr * 4), x = new Float32Array(n), nz = noise(n, r), blk = 512;
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let s = 0; s < n; s += blk) {
            const u = s / n, fc = 300 * Math.pow(60, u), q = 1.6;
            const w = TAU * fc / sr, al = Math.sin(w) / (2 * q), cs = Math.cos(w), a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
            for (let i = s; i < Math.min(n, s + blk); i++) {
                const v = nz[i], y = (al * v - al * x2 - a1 * y1 - a2 * y2) / a0;
                x2 = x1; x1 = v; y2 = y1; y1 = y;
                x[i] = y * (0.04 + 0.96 * u * u);
            }
        }
        return norm(x);
    },
    // a drop: a falling sine, a thud, and a wash of noise that closes
    impact(sr, r) {
        const n = Math.round(sr * 2.2), x = thump(n, sr, 95, 32, 0.15, 0.5, 0.002), nz = lp(noise(n, r), 5000, sr);
        for (let i = 0; i < n; i++) { const t = i / sr; x[i] = x[i] * 0.9 + nz[i] * Math.exp(-t / 0.45) * 0.4; }
        return tail(norm(lp(x, 6000, sr)), 100, sr);
    },
    // vinyl: hiss and pops, 3 s, to be looped
    vinyl(sr, r) {
        const n = Math.round(sr * 3), x = hp(lp(noise(n, r), 7000, sr), 1500, sr);
        for (let i = 0; i < n; i++) x[i] *= 0.05;
        for (let k = 0; k < 26; k++) {
            const at = Math.floor(r() * (n - 400)), a = 0.15 + 0.85 * r() * r(), len = 40 + Math.floor(r() * 160), sg = r() < 0.5 ? -1 : 1;
            for (let i = 0; i < len; i++) x[at + i] += sg * a * (r() * 2 - 1) * Math.exp(-i / (len * 0.25));
        }
        const f = Math.round(sr * 0.03);
        for (let i = 0; i < f; i++) { x[i] *= i / f; x[n - 1 - i] *= i / f; }
        return norm(x, 0.7);
    },
};
function hat(sr, r, len, tau, fc) {
    const n = Math.round(sr * len), x = new Float32Array(n);
    for (const m of [1, 1.4471, 1.617, 1.9265, 2.5028, 2.6637]) {
        const f = 350 * m, per = sr / f;
        for (let i = 0; i < n; i++) x[i] += ((i / per) % 1 < 0.5 ? 1 : -1) * 0.2;
    }
    add(x, noise(n, r), 0.8);
    hp(x, fc, sr);
    for (let i = 0; i < n; i++) { const t = i / sr; x[i] *= Math.min(1, t / 0.0005) * Math.exp(-t / tau); }
    return tail(norm(x), 4, sr);
}

export const KIT_ORDER = Object.keys(MAKERS);
const cache = new Map();           // sample rate -> { name: Float32Array } (shared by every radio that asks)

export function makeSound(sr, name) {
    let set = cache.get(sr);
    if (!set) { set = {}; cache.set(sr, set); }
    if (!set[name]) {
        // a seed per sound, so that making them in another order makes the same samples
        let h = 7; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
        set[name] = MAKERS[name](sr, rng32(h));
    }
    return set[name];
}
export function makeKit(sr) { const o = {}; for (const k of KIT_ORDER) o[k] = makeSound(sr, k); return o; }
