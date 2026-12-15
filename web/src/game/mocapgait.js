// Walking and running from motion capture (round 26). The cycles in mocap_data.js (made by web/tools/mocap_cmu.mjs from
// the CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, free for any use) are decoded once into tables of 64
// poses a cycle. A person walks with the cycles of one of the captured people (chosen by his seed, so two people side by
// side do not walk alike), blended by speed between the two nearest; faster than the fastest capture, the fastest is
// stretched (longer swing, more lean). The person's own style (arm swing, sway, bounce, stoop, lean, how wide the feet
// are) is laid over it. Lengths are in leg lengths (thigh + shin) and are scaled to the figure.
//
// Nothing is allocated per frame; a pose costs about 60 table look-ups.

import { MOCAP_CH, MOCAP_K, MOCAP_Q, MOCAP_CLIPS } from './mocap_data.js';
import { P } from './figure.js';

const TS = 64, NC = MOCAP_CH.length, TAU = Math.PI * 2;
const IDX = MOCAP_CH.map((n) => P[n]);
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// decoded clips: { v, st, on, kind, subj, tab: Float32Array(NC * (TS + 1)), mean: Float32Array(NC) }
// (round 31: K and Q given, for the Content pack's cycles, which carry their own)
function decode(c, K = MOCAP_K, Qn = MOCAP_Q) {
    const tab = new Float32Array(NC * (TS + 1)), mean = new Float32Array(NC);
    for (let j = 0; j < NC; j++) {
        const k = c.c[j];
        mean[j] = k[0] / Qn;
        for (let s = 0; s <= TS; s++) {
            let v = k[0];
            for (let h = 1; h <= K; h++) { const ph = TAU * h * s / TS; v += k[2 * h - 1] * Math.cos(ph) + k[2 * h] * Math.sin(ph); }
            tab[j * (TS + 1) + s] = v / Qn;
        }
    }
    return { v: c.v, st: c.st, on: c.on, kind: c.k, subj: c.n.split('_')[0], name: c.n, tab, mean };
}
const CLIPS = MOCAP_CLIPS.map((c) => decode(c));
// families: the cycles of one captured person, slowest first (every family has walks and runs: those without runs
// borrow the runs of all)
const ALLC = [], FAM = [];
function families() {
    ALLC.length = 0; FAM.length = 0;
    for (const c of CLIPS) ALLC.push(c);
    ALLC.sort((a, b) => a.v - b.v);
    const by = new Map();
    for (const c of ALLC) { if (!by.has(c.subj)) by.set(c.subj, []); by.get(c.subj).push(c); }
    const runs = ALLC.filter((c) => c.kind === 'run');
    for (const list of by.values()) {
        const walks = list.filter((c) => c.kind === 'walk');
        if (walks.length < 2) continue;
        const own = list.filter((c) => c.kind === 'run');
        const fam = (own.length ? walks.concat(own) : walks.concat(runs)).sort((a, b) => a.v - b.v);
        // a gap of speeds this person was not captured at is filled with the others' cycles there (a walk is never
        // blended straight into a run of someone else's)
        const fill = [];
        for (let i = 0; i < fam.length - 1; i++) if (fam[i + 1].v - fam[i].v > 0.45) for (const c of ALLC) if (c.v > fam[i].v + 0.15 && c.v < fam[i + 1].v - 0.15) fill.push(c);
        FAM.push(fam.concat(fill).sort((a, b) => a.v - b.v));
    }
    if (!FAM.length && ALLC.length) FAM.push(ALLC.slice());
    MOCAP_INFO.clips = CLIPS.length; MOCAP_INFO.families = FAM.length; MOCAP_INFO.names = CLIPS.map((c) => c.name);
}
export const MOCAP_INFO = { clips: 0, families: 0, names: [], packCycles: 0 };
families();
export const MOCAP_ON = FAM.length > 0;
// (round 31) more walking and running cycles from the Content pack (game/mocappack.js): slow walks, walks and jogs of
// more people. Added to the game's own and the families made again; a person made after this walks with the new ones
// too (someone already about keeps his family). Rows in the format of mocap_data.js, with their own K and Q.
export function addGaitRows(data) {
    if (!data || !Array.isArray(data.rows) || !data.rows.length) return 0;
    if (data.CH && data.CH.join(',') !== MOCAP_CH.join(',')) return 0;          // (another channel order: not ours)
    const have = new Set(CLIPS.map((c) => c.name));
    let n = 0;
    for (const r of data.rows) { if (have.has(r.n) || !r.c || r.c.length !== NC) continue; CLIPS.push(decode(r, data.K || MOCAP_K, data.Q || MOCAP_Q)); n++; }
    if (n) { families(); MOCAP_INFO.packCycles += n; }
    return n;
}

// which family a person walks with
export function mocapFamily(seed) { return FAM.length ? FAM[Math.abs(Math.floor(seed * 7.31)) % FAM.length] : null; }

// The two cycles to blend for a speed (leg lengths a second) and the weight of the second; out = [a, b, w, stretch]
const _pick = [null, null, 0, 0];
function pick(fam, v) {
    const n = fam.length;
    if (v <= fam[0].v) { _pick[0] = fam[0]; _pick[1] = fam[0]; _pick[2] = 0; _pick[3] = 0; return _pick; }
    if (v >= fam[n - 1].v) { _pick[0] = fam[n - 1]; _pick[1] = fam[n - 1]; _pick[2] = 0; _pick[3] = c01((v - fam[n - 1].v) / 3); return _pick; }
    let i = 1;
    while (fam[i].v < v) i++;
    const a = fam[i - 1], b = fam[i];
    _pick[0] = a; _pick[1] = b; _pick[2] = (v - a.v) / Math.max(1e-4, b.v - a.v); _pick[3] = 0;
    return _pick;
}
// Stride (one step, metres) for a ground speed (m/s) of a figure with legs `leg` long
export function mocapStep(fam, speed, leg) {
    const v = speed / leg, p = pick(fam, v), a = p[0], b = p[1], w = p[2];
    let st = a.st + (b.st - a.st) * w;
    if (p[3] > 0) st *= Math.pow(v / a.v, 0.55);      // faster than any capture: longer steps (and quicker ones)
    if (v < fam[0].v) st *= Math.pow(Math.max(0.2, v / fam[0].v), 0.5);      // slower than any: shorter
    return st * 0.5 * leg;
}

// Fill o (P.N numbers) with the pose at the gait's phase (a.phase: PI a step, the left heel lands at PI / 2) for the
// speed a.speed, blended into what o holds by weight wt. g: the person's style (look.gait), leg: thigh + shin (m).
const _o = new Float32Array(NC);
export function mocapGait(o, f, a, fam, leg, wt) {
    const g = f.look.gait || {}, v = (a.speed || 0) / leg;
    const p = pick(fam, Math.max(v, 0.05)), A = p[0], B = p[1], w = p[2], x = p[3];
    let u = (a.phase - Math.PI / 2) / TAU; u -= Math.floor(u);
    const fs = u * TS, s0 = Math.floor(fs), fr = fs - s0, s1 = s0 + 1;
    const ta = A.tab, tb = B.tab;
    // slower than the slowest capture: the swing is smaller (the cycle is the slowest walk's, damped towards its mean)
    const slow = v < fam[0].v ? Math.max(0.25, v / fam[0].v) : 1;
    const arms = g.arms ?? 1, sway = g.sway ?? 1, bounce = g.bounce ?? 1;
    for (let j = 0; j < NC; j++) {
        const r = j * (TS + 1);
        const va = ta[r + s0] + (ta[r + s1] - ta[r + s0]) * fr, vb = tb[r + s0] + (tb[r + s1] - tb[r + s0]) * fr;
        const mean = A.mean[j] + (B.mean[j] - A.mean[j]) * w;
        let val = va + (vb - va) * w, osc = (val - mean) * slow;
        const pi = IDX[j];
        // the person's style over the captured walk
        if (pi === P.LSP || pi === P.RSP || pi === P.LE || pi === P.RE) osc *= arms;
        else if (pi === P.ROLL || pi === P.X || pi === P.SR) osc *= sway;
        else if (pi === P.Y) osc *= bounce;
        // faster than any capture: the legs and arms swing further
        if (x > 0 && (pi === P.LHP || pi === P.RHP || pi === P.LK || pi === P.RK || pi === P.LSP || pi === P.RSP)) osc *= 1 + 0.35 * x;
        val = mean + osc;
        _o[j] = val;
    }
    // lengths to metres
    _o[0] *= leg; _o[1] *= leg; _o[2] *= leg;
    const stoop = g.stoop || 0, lean = (g.lean || 0) - 0.035;
    _o[MOCAP_CH.indexOf('SP')] += stoop + x * 0.12;
    _o[MOCAP_CH.indexOf('HP')] -= stoop * 0.6 + x * 0.08;
    _o[MOCAP_CH.indexOf('PITCH')] += lean * 0.55 + x * 0.1;
    // arms never into the hips: a little out at least
    const iLSR = MOCAP_CH.indexOf('LSR'), iRSR = MOCAP_CH.indexOf('RSR');
    if (_o[iLSR] < 0.06) _o[iLSR] = 0.06; if (_o[iRSR] < 0.06) _o[iRSR] = 0.06;
    const wd = (g.width || 0) * 0.03;
    _o[MOCAP_CH.indexOf('LHR')] += wd; _o[MOCAP_CH.indexOf('RHR')] += wd;
    if (wt >= 0.999) for (let j = 0; j < NC; j++) o[IDX[j]] = _o[j];
    else for (let j = 0; j < NC; j++) { const i = IDX[j]; o[i] += (_o[j] - o[i]) * wt; }
    return x;
}
