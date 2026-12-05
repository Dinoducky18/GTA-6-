// MOUTHS THAT MOVE WITH WHAT IS SAID (round 22). A spoken line is turned, once, when it starts, into a short track of
// mouth shapes over its length: how far the jaw is open, how far the lips are pushed forward (o, u, w, sh) and how
// far they are drawn wide (e, i, s), from the letters of the line. Lips close on m, b and p, the lower lip comes up
// on f and v, vowels open the mouth by their kind, commas and full stops are pauses with the mouth shut. The figure
// reads its track each frame (people.js) in place of the old up-and-down of a made-up syllable.
//
// It is a reading of the spelling, not of the sound: good enough to see m, o and e, and that the mouth stops when
// the voice does. Where the neural voice is in use its loudness over time (speech.mouthAt) scales the jaw as well.
//
// Nothing is made per frame: a track is LIP_N * 3 numbers, kept on the figure's record and filled again per line.

import { P } from './figure.js';

export const LIP_N = 96;
// letters to shapes: [jaw, purse, wide, how long it takes (a vowel is 1)]
const V = { a: [0.78, 0, 0.1, 1], e: [0.45, 0, 0.4, 0.9], i: [0.3, 0, 0.55, 0.8], o: [0.58, 0.65, 0, 1], u: [0.3, 0.9, 0, 0.9], y: [0.28, 0, 0.45, 0.7] };
const C = { m: [0, 0.1, 0, 0.7], b: [0, 0.1, 0, 0.55], p: [0, 0.1, 0, 0.55], f: [0.08, 0, 0.15, 0.6], v: [0.08, 0, 0.15, 0.6], w: [0.2, 0.85, 0, 0.6], r: [0.22, 0.4, 0, 0.55], l: [0.3, 0, 0.1, 0.5],
    s: [0.1, 0, 0.3, 0.6], z: [0.1, 0, 0.3, 0.6], t: [0.14, 0, 0.1, 0.45], d: [0.16, 0, 0.1, 0.45], n: [0.14, 0, 0.1, 0.5], k: [0.24, 0, 0, 0.5], g: [0.24, 0, 0, 0.5], h: [0.34, 0, 0, 0.4], j: [0.16, 0.5, 0, 0.6],
    c: [0.2, 0, 0.1, 0.5], q: [0.22, 0.6, 0, 0.5], x: [0.14, 0, 0.2, 0.6] };
const TWO = { oo: [0.28, 0.95, 0, 1.1], ou: [0.5, 0.75, 0, 1.1], ow: [0.55, 0.7, 0, 1.1], ee: [0.28, 0, 0.6, 1.1], ea: [0.32, 0, 0.5, 1.1], sh: [0.14, 0.55, 0, 0.7], ch: [0.14, 0.55, 0, 0.6], th: [0.16, 0, 0.1, 0.55], wh: [0.2, 0.8, 0, 0.6], ai: [0.6, 0, 0.3, 1.1], ay: [0.55, 0, 0.35, 1.1] };
const REST = [0.02, 0, 0, 0.5];
const _seq = new Float32Array(600 * 4);

// Fill `out` (LIP_N * 3: jaw, purse, wide) for a line of text. Returns out.
export function lipTrack(text, out) {
    const s = String(text || '').toLowerCase();
    let n = 0, total = 0;
    const put = (v, k = 1) => { if (n >= 600) return; _seq[n * 4] = v[0]; _seq[n * 4 + 1] = v[1]; _seq[n * 4 + 2] = v[2]; _seq[n * 4 + 3] = v[3] * k; total += v[3] * k; n++; };
    put(REST, 0.4);
    for (let i = 0; i < s.length; i++) {
        const ch = s[i], two = TWO[s.substr(i, 2)];
        if (two) { put(two); i++; continue; }
        if (V[ch]) put(V[ch]);
        else if (C[ch]) put(C[ch]);
        else if (ch === ' ' || ch === '-') put(REST, 0.35);
        else if (ch === ',' || ch === ';' || ch === ':') put(REST, 2.2);
        else if (ch === '.' || ch === '!' || ch === '?') put(REST, 3);
        else if (ch >= '0' && ch <= '9') put(V.e);
    }
    put(REST, 0.6);
    // onto the track's even steps, then smoothed a little (lips do not snap)
    let k = 0, acc = _seq[3];
    for (let j = 0; j < LIP_N; j++) {
        const t = (j + 0.5) / LIP_N * total;
        while (k < n - 1 && acc < t) { k++; acc += _seq[k * 4 + 3]; }
        out[j * 3] = _seq[k * 4]; out[j * 3 + 1] = _seq[k * 4 + 1]; out[j * 3 + 2] = _seq[k * 4 + 2];
    }
    // (short lines: each letter covers several steps and a pass of smoothing rounds the corners; long ones are already coarse)
    const passes = n < 40 ? 2 : 1;
    for (let p = 0; p < passes; p++) for (let c = 0; c < 3; c++) {
        let prev = out[c];
        for (let j = 1; j < LIP_N - 1; j++) { const cur = out[j * 3 + c]; out[j * 3 + c] = prev * 0.25 + cur * 0.5 + out[(j + 1) * 3 + c] * 0.25; prev = cur; }
    }
    return out;
}

// The mouth at u (0 .. 1 through the line) written into a pose; amp: how big the speaker talks (a shout 1.25, a whisper 0.6);
// loud: the voice's loudness now, 0 .. 1 (or -1: not known).
export function lipPose(track, u, pose, amp = 1, loud = -1) {
    if (!(u >= 0 && u < 1)) return;
    const x = u * LIP_N - 0.5, j = Math.max(0, Math.min(LIP_N - 2, Math.floor(x))), f = Math.max(0, Math.min(1, x - j));
    let jaw = track[j * 3] * (1 - f) + track[j * 3 + 3] * f;
    const purse = track[j * 3 + 1] * (1 - f) + track[j * 3 + 4] * f, wide = track[j * 3 + 2] * (1 - f) + track[j * 3 + 5] * f;
    if (loud >= 0) jaw *= 0.45 + 0.9 * loud;
    pose[P.MOUTH] = Math.min(1, jaw * amp);
    pose[P.PURSE] = purse;
    if (wide * 0.6 > pose[P.SMILE]) pose[P.SMILE] = wide * 0.6;
}
