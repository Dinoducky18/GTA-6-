// Measuring sound without ears: WAV files, levels, spectra, pitch. Used by
// web/test/audio.mjs (and handy from a node prompt).

import fs from 'node:fs';

export const dB = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

// 16-bit PCM WAV. channels: array of Float32Array of equal length.
export function writeWav(file, channels, sampleRate) {
    const nc = channels.length, n = channels[0].length;
    const buf = Buffer.alloc(44 + n * nc * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * nc * 2, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nc, 22);
    buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * nc * 2, 28); buf.writeUInt16LE(nc * 2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * nc * 2, 40);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
        const v = Math.max(-1, Math.min(1, channels[c][i]));
        buf.writeInt16LE(Math.round(v * 32767), o); o += 2;
    }
    fs.writeFileSync(file, buf);
}

export function mono(channels) {
    if (channels.length === 1) return channels[0];
    const n = channels[0].length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = 0.5 * (channels[0][i] + channels[1][i]);
    return out;
}

// Peak, RMS, DC offset, the largest step between neighbouring samples, and how far that
// step stands out from the ordinary ones (a click in a steady sound stands out a lot).
export function levels(x, from = 0, to = x.length) {
    let peak = 0, sum = 0, dc = 0, jump = 0, dsum = 0;
    for (let i = from; i < to; i++) {
        const v = x[i], a = v < 0 ? -v : v;
        if (a > peak) peak = a;
        sum += v * v; dc += v;
        if (i > from) { const d = Math.abs(v - x[i - 1]); if (d > jump) jump = d; dsum += d * d; }
    }
    const n = to - from;
    const rms = Math.sqrt(sum / n), drms = Math.sqrt(dsum / Math.max(1, n - 1));
    return { peak, peakDb: dB(peak), rms, rmsDb: dB(rms), dc: dc / n, jump, jumpRatio: drms > 0 ? jump / drms : 0, crest: rms > 0 ? peak / rms : 0 };
}

// In-place radix-2 FFT.
export function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
        const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
        for (let i = 0; i < n; i += len) {
            let cr = 1, ci = 0;
            for (let k = 0; k < len / 2; k++) {
                const a = i + k, b = a + len / 2;
                const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
                re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
                const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
            }
        }
    }
}

// Averaged power spectrum (Welch, Hann window, half overlap). Returns { power, hz }:
// power[k] is the mean squared amplitude in bin k, hz the width of a bin.
export function spectrum(x, sampleRate, size = 8192, from = 0, to = x.length) {
    const power = new Float64Array(size / 2 + 1);
    const win = new Float64Array(size);
    let wsum = 0;
    for (let i = 0; i < size; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size); wsum += win[i] * win[i]; }
    const re = new Float64Array(size), im = new Float64Array(size);
    let frames = 0;
    for (let s = from; s + size <= to; s += size >> 1) {
        for (let i = 0; i < size; i++) { re[i] = x[s + i] * win[i]; im[i] = 0; }
        fft(re, im);
        for (let k = 0; k <= size / 2; k++) power[k] += (re[k] * re[k] + im[k] * im[k]) / (wsum * size) * 2;
        frames++;
    }
    if (frames) for (let k = 0; k < power.length; k++) power[k] /= frames;
    return { power, hz: sampleRate / size, frames };
}

export function bandPower(sp, f0, f1) {
    const k0 = Math.max(0, Math.round(f0 / sp.hz)), k1 = Math.min(sp.power.length - 1, Math.round(f1 / sp.hz));
    let s = 0;
    for (let k = k0; k <= k1; k++) s += sp.power[k];
    return s;
}
export function totalPower(sp) { return bandPower(sp, 0, 1e9); }
export function centroid(sp, f0 = 20, f1 = 20000) {
    const k0 = Math.max(1, Math.round(f0 / sp.hz)), k1 = Math.min(sp.power.length - 1, Math.round(f1 / sp.hz));
    let a = 0, b = 0;
    for (let k = k0; k <= k1; k++) { a += sp.power[k] * k * sp.hz; b += sp.power[k]; }
    return b > 0 ? a / b : 0;
}
// The strongest bin between f0 and f1, refined by a parabola through its neighbours.
export function peakHz(sp, f0, f1) {
    const k0 = Math.max(1, Math.round(f0 / sp.hz)), k1 = Math.min(sp.power.length - 2, Math.round(f1 / sp.hz));
    let best = k0;
    for (let k = k0; k <= k1; k++) if (sp.power[k] > sp.power[best]) best = k;
    const a = Math.log(sp.power[best - 1] + 1e-30), b = Math.log(sp.power[best] + 1e-30), c = Math.log(sp.power[best + 1] + 1e-30);
    const d = (a - c) / (2 * (a - 2 * b + c) || 1);
    return { hz: (best + (Math.abs(d) < 1 ? d : 0)) * sp.hz, power: sp.power[best] };
}
// The share of the power between lo and hi that sits within +-tol of the multiples of f.
export function harmonicShare(sp, f, lo, hi, tol = 0.035) {
    let on = 0;
    const all = bandPower(sp, lo, hi);
    for (let h = Math.max(1, Math.ceil(lo / f)); h * f <= hi; h++) {
        const w = Math.max(sp.hz * 1.5, h * f * tol);
        on += bandPower(sp, Math.max(lo, h * f - w), Math.min(hi, h * f + w));
    }
    return all > 0 ? Math.min(1, on / all) : 0;
}
// Flatness of the spectrum between f0 and f1 in bands a third of an octave wide: the
// ratio of the weakest to the strongest band in dB (0 = perfectly even). Broadband noise
// scores a few dB; a tone scores 40 and more.
export function bandSpread(sp, f0, f1) {
    let lo = Infinity, hi = 0;
    for (let f = f0; f < f1; f *= 1.26) {
        const p = bandPower(sp, f, f * 1.26) / (f * 0.26);
        if (p < lo) lo = p;
        if (p > hi) hi = p;
    }
    return 10 * Math.log10(hi / (lo || 1e-30));
}

// The loudest frequency in each short frame between f0 and f1: [{ t, hz, power }].
export function pitchTrack(x, sampleRate, f0, f1, size = 2048, hop = 512) {
    const out = [];
    for (let s = 0; s + size <= x.length; s += hop) {
        const sp = spectrum(x, sampleRate, size, s, s + size);
        const p = peakHz(sp, f0, f1);
        out.push({ t: (s + size / 2) / sampleRate, hz: p.hz, power: p.power });
    }
    return out;
}

// RMS in windows of `win` seconds: Float64Array.
export function envelope(x, sampleRate, win = 0.02) {
    const w = Math.max(1, Math.round(win * sampleRate)), n = Math.floor(x.length / w), out = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < w; j++) { const v = x[i * w + j]; s += v * v; } out[i] = Math.sqrt(s / w); }
    return out;
}
// The strongest repetition rate of an envelope between bpm0 and bpm1 (autocorrelation).
export function tempo(env, envRate, bpm0, bpm1) {
    let mean = 0;
    for (const v of env) mean += v;
    mean /= env.length;
    let best = 0, bestLag = 0;
    const lag0 = Math.floor(envRate * 60 / bpm1), lag1 = Math.ceil(envRate * 60 / bpm0);
    for (let lag = lag0; lag <= lag1; lag++) {
        let s = 0;
        for (let i = 0; i + lag < env.length; i++) s += (env[i] - mean) * (env[i + lag] - mean);
        s /= env.length - lag;
        if (s > best) { best = s; bestLag = lag; }
    }
    return bestLag ? 60 * envRate / bestLag : 0;
}
