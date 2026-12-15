// Poses and the animator. Every movement is a small function that fills a pose (the
// joint angles of figure.js) for a moment in time. The animator plays them in layers:
// a whole-body clip (walking, sitting, falling), an upper-body action over it (a phone
// call, an aim), the face, and additive motion on top (breathing, leaning into a start
// or a turn, a flinch). It cross-fades from one clip to the next, keeps the stride in
// step with the ground really covered, plants the feet on the ground under them
// (kerbs, steps, slopes) so they do not slide, turns head and eyes to what the person
// looks at, and reports events as they happen (anim.on('footstep', cb)).
//
// A clip is  function name(o, t, f, a)  : o the pose to fill (Float32Array of P.N), t the
// seconds since the clip began, f the figure (f.seed, f.look), a its argument. Whole-body
// clips fill everything (begin with o.fill(0)); upper-body clips write only what they use.

import * as THREE from 'three';
import { P, UPPER, FACE, BODY } from './figure.js';
import { MOCAP_ON, mocapFamily, mocapGait, mocapStep } from './mocapgait.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI, TAU = Math.PI * 2;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { const t = c01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (a) => a - TAU * Math.floor((a + PI) / TAU);
// a smooth bump: 1 at `at`, 0 from `half` away (u and at in turns of a cycle)
const bump = (u, at, half) => { let d = u - at; d -= Math.round(d); d = Math.abs(d) / half; return d >= 1 ? 0 : 0.5 + 0.5 * cos(d * PI); };

function stand(o, t, f) {
    o.fill(0);
    const g = f.look.gait || {};
    const br = sin(t * 1.35 + f.seed);                                    // breath
    // weight from foot to foot, resting on each a while. (round 25) Not a slow swing: someone standing holds a stance for
    // a few seconds (a time of its own each time), then shifts in about a second, now and then to both feet; a faint
    // sway stays on top
    const wu = t * 0.15 + f.seed * 7.3, wn = Math.floor(wu), wf = wu - wn;
    const lvl = (k) => { const x = Math.sin(k * 12.9898 + f.seed * 78.233) * 43758.5453, r = x - Math.floor(x); return (k & 1 ? -1 : 1) * (r < 0.18 ? 0.1 : 0.55 + 0.45 * r); };
    const wa = lvl(wn), wb = lvl(wn + 1), wk = ss((wf - 0.8) / 0.2);
    const w = Math.max(-1, Math.min(1, wa + (wb - wa) * wk + sin(t * 0.83 + f.seed * 5) * 0.06)), sh = w * (1.6 - 0.6 * w * w);
    const st = g.stoop || 0;
    o[P.SP] = 0.03 + st + br * 0.016; o[P.Y] = -0.012 - br * 0.003 - Math.abs(sh) * 0.006;
    o[P.X] = sh * 0.03; o[P.ROLL] = sh * 0.045; o[P.SR] = -sh * 0.06; o[P.YAW] = sh * 0.03; o[P.SY] = -sh * 0.03;
    o[P.LHR] = 0.045 - sh * 0.04; o[P.RHR] = 0.045 + sh * 0.04;
    // the leg without the weight relaxes at the knee
    o[P.LK] = 0.05 + Math.max(0, -sh) * 0.22; o[P.RK] = 0.05 + Math.max(0, sh) * 0.22;
    o[P.LHP] = o[P.LK] * 0.52; o[P.RHP] = o[P.RK] * 0.52; o[P.LA] = -o[P.LK] * 0.48; o[P.RA] = -o[P.RK] * 0.48;
    o[P.LHT] = 0.1; o[P.RHT] = 0.1;
    o[P.LSR] = 0.07 + br * 0.012; o[P.RSR] = 0.07 + br * 0.012; o[P.LE] = 0.2 + sh * 0.03; o[P.RE] = 0.2 - sh * 0.03; o[P.LSP] = -0.02 + st * 0.4; o[P.RSP] = -0.02 + st * 0.4;
    o[P.LST] = -0.12; o[P.RST] = -0.12;
    o[P.HP] = -st * 0.7 + sin(t * 0.13 + f.seed) * 0.03; o[P.HR] = sh * 0.02;
}

// Walking and running. a.phase runs PI a step (the left heel lands at phase PI / 2),
// a.run 0 (a stroll) to 1 (a sprint), a.speed in m/s, a.amp the swing of the hips for the
// step being taken, a.dir the way of travel against the facing (0 ahead, PI back, +-PI/2
// sideways), a.spot 1 for the shuffle of someone turning where he stands, a.limp 0..1.
function gait(o, t, f, a) {
    o.fill(0);
    const g = f.look.gait || {}, r = c01(a.run || 0), k = a.spot ? 0.5 : c01((a.speed ?? 1.4) / 0.9);
    const dir = a.dir || 0, cd = cos(dir), sd = sin(dir), back = cd < -0.3 ? 1 : 0;
    const amp = (a.amp ?? mix(0.42, 0.8, r)) * (a.spot ? 0.28 : 1);
    const S = mix(0.62, 0.4, r);                                           // the share of a stride a foot is on the ground
    const lean = (mix(0.035 + (g.lean || 0), 0.26, r) * (1 - back) - back * 0.03) * (a.spot ? 0.2 : 1), stoop = g.stoop || 0;
    const c = a.phase - PI / 2;                                            // the left leg's cycle: 0 as its heel lands
    const limp = a.limp || 0;
    o[P.PITCH] = lean * 0.55;
    const leg = (i, cl, sg) => {
        const u = cl / TAU - Math.floor(cl / TAU), lim = sg > 0 ? 1 - limp * 0.55 : 1;
        // hip: forward at the heel strike, back at the toe-off; knee: gives as the weight comes on, folds for the swing
        const hip = amp * lim * cos(cl) * cd + lean * 0.5 + r * 0.24 + bump(u, 0.78, 0.2) * r * 0.5;
        const knee = mix(0.07, 0.24, r) + bump(u, 0.11, 0.12) * mix(0.2, 0.5, r) * k + bump(u, mix(0.73, 0.68, r), mix(0.24, 0.3, r)) * mix(1.08, 1.95, r) * k * lim * (a.spot ? 0.5 : 1);
        // the foot against the ground: heel first, flat, the heel peels off, toes push, then carried level
        let foot;
        if (u < 0.1) foot = mix(mix(-0.3, 0.12, r), 0, ss(u / 0.1));
        else if (u < S - 0.22) foot = 0;
        else if (u < S) foot = mix(0, mix(0.8, 1.0, r), ss((u - S + 0.22) / 0.22));
        else if (u < S + 0.16) foot = mix(mix(0.8, 1.0, r), 0.3, ss((u - S) / 0.16));
        else foot = mix(0.3, mix(-0.3, 0.12, r), ss((u - S - 0.16) / (1 - S - 0.16)));
        foot *= k * (1 - back) * (a.spot ? 0.4 : 1);
        o[i] = hip; o[i + 3] = knee; o[i + 4] = foot - o[P.PITCH] + hip - knee;
        o[i + 1] = 0.035 + (g.width || 0) * 0.03 + sg * amp * sd * cos(cl) * 0.9;      // sideways steps open and close the legs
        o[i + 2] = 0.1;
    };
    leg(P.LHP, c, 1); leg(P.RHP, c + PI, -1);
    // pelvis: lowest with both feet down (walking) or mid-stance (running), over the standing leg, turned with the stride
    const c0 = mix(0, 1.15, r), bob = mix(0.034, 0.075, r) * (g.bounce ?? 1) * k;
    o[P.Y] = -0.014 - bob * (0.5 + 0.5 * cos(2 * (c - c0))) - r * 0.03 - limp * 0.03 * Math.max(0, sin(c));
    const sway = (g.sway ?? 1) * k * (1 - r * 0.45);
    o[P.X] = sin(c + 0.25) * 0.024 * sway + limp * 0.03 * sin(c);
    o[P.ROLL] = sin(c + 0.2) * 0.055 * sway; o[P.SR] = -o[P.ROLL] * 0.85 - limp * 0.1 * Math.max(0, sin(c));
    const tw = cos(c) * mix(0.075, 0.15, r) * k * cd;
    o[P.YAW] = -tw; o[P.SY] = tw * 2.1 * mix(0.8, 1.15, r);
    o[P.SP] = lean * 0.45 + stoop + 0.02 + limp * 0.12; o[P.HP] = -lean * 0.75 - stoop * 0.6; o[P.HY] = -tw * 0.9; o[P.HR] = -o[P.ROLL] * 0.2;
    // arms swing against the legs from the shoulder, the elbow giving on the way forward; folded when running
    const arm = mix(0.36 * (g.arms ?? 1), 0.85, r) * k * (a.spot ? 0.3 : 1), el = mix(0.24, 1.48, r);
    const al = -cos(c + 0.25) * arm * cd, ar = cos(c + 0.25) * arm * cd;
    o[P.LSP] = al * (al > 0 ? 1 : 0.75) - r * 0.12 + stoop * 0.4; o[P.RSP] = ar * (ar > 0 ? 1 : 0.75) - r * 0.12 + stoop * 0.4;
    o[P.LE] = el + Math.max(0, al) * mix(0.9, 0.45, r); o[P.RE] = el + Math.max(0, ar) * mix(0.9, 0.45, r);
    o[P.LSR] = 0.07 + r * 0.07; o[P.RSR] = 0.07 + r * 0.07; o[P.LST] = -0.2 - r * 0.25; o[P.RST] = -0.2 - r * 0.25;
    // (round 26) walking and running forwards are the captured cycles (mocapgait.js), blended in as the way of travel
    // comes round to ahead; sideways and backwards steps, the shuffle of a turn on the spot and a limp stay drawn by rule
    const mw = MOCAP_ON && f.mocap !== false ? mocapWeight(a) : 0;
    if (mw > 0) mocapGait(o, f, a, f.gaitFam || (f.gaitFam = mocapFamily(f.seed || 0)), legOf(f), mw);
    o[P.LGRIP] = r * 0.55; o[P.RGRIP] = r * 0.55;
    o[P.MOUTH] = r * 0.3; o[P.BROW] = a.fear ? 0.9 : 0;
    if (a.fear) { o[P.MOUTH] = 0.8; o[P.LSR] += 0.25; o[P.RSR] += 0.25; }
    if (a.drunk) { const d = a.drunk; o[P.X] += sin(t * 1.1 + f.seed) * 0.06 * d; o[P.SR] += sin(t * 0.9 + f.seed * 2) * 0.16 * d; o[P.HR] += sin(t * 0.7) * 0.14 * d; o[P.SP] += 0.1 * d; o[P.HP] += 0.12 * d; }
}

// (round 26) how much of a gait is the captured one: all of it walking or running ahead, none on the spot, sideways or
// backwards, less with a limp
const PLANT = [0.02, 0.045, 0.22];      // (round 31: held to 22 cm, was 12: a foot let go while still down glided back) (round 28) a captured foot is down below these heights over its lowest (m): to put down, to lift; and lifts when it would
// be held more than the third (m) from where the capture has it (a held foot bends the knees)
function mocapWeight(a) { return a.spot ? 0 : c01((cos(a.dir || 0) - 0.55) / 0.35) * (1 - 0.7 * c01(a.limp || 0)); }
const legOf = (f) => (f.dims && f.dims.leg ? f.dims.leg[1].thigh + f.dims.leg[1].shin : 0) || 0.86 * (f.look.height || 1);

// in the air: a.vy the vertical speed (rising, the legs trail and the arms reach; falling, the feet look for the ground)
function air(o, t, f, a) {
    o.fill(0);
    const up = c01((a.vy || 0) / 4 + 0.5), k = ss(t * 6);
    o[P.LHP] = mix(0.75, 0.45, up) * k; o[P.RHP] = mix(0.35, -0.1, up) * k; o[P.LK] = mix(0.85, 1.25, up) * k; o[P.RK] = mix(0.5, 0.7, up) * k;
    o[P.LA] = mix(-0.25, 0.45, up); o[P.RA] = mix(-0.2, 0.5, up);
    o[P.LSR] = mix(0.75, 0.35, up); o[P.RSR] = mix(0.75, 0.35, up); o[P.LSP] = mix(0.25, 1.1, up) * k; o[P.RSP] = mix(0.3, 0.8, up) * k; o[P.LE] = 0.55; o[P.RE] = 0.7;
    o[P.SP] = mix(0.2, 0.06, up); o[P.PITCH] = mix(0.1, -0.02, up); o[P.HP] = mix(-0.1, 0.1, up); o[P.MOUTH] = 0.25; o[P.BROW] = 0.3;
}
// the knees take the landing: a.v how hard (m/s), then up again
function land(o, t, f, a = {}) {
    stand(o, t, f);
    const hard = c01(((a.v ?? 6) - 2) / 8) * 0.8 + 0.4, k = Math.exp(-t * 6.5) * (1 - Math.exp(-t * 40)) * 1.25 * hard;
    o[P.Y] -= 0.3 * k; o[P.LHP] += 1.0 * k; o[P.RHP] += 0.9 * k; o[P.LK] += 1.6 * k; o[P.RK] += 1.5 * k; o[P.LA] -= 0.6 * k; o[P.RA] -= 0.6 * k; o[P.SP] += 0.45 * k; o[P.PITCH] += 0.12 * k;
    o[P.LSR] += 0.35 * k; o[P.RSR] += 0.35 * k; o[P.LSP] += 0.6 * k; o[P.RSP] += 0.6 * k; o[P.LE] += 0.5 * k; o[P.RE] += 0.5 * k; o[P.HP] -= 0.25 * k;
}

// lying on the back (k 0 standing, 1 flat), with the flail of the fall on the way down
function down(o, t, f, a) {
    o.fill(0);
    const k = c01(a.k), e = ss(k), fl = sin(k * PI) * (a.spin ?? 1);
    const side = a.side || 0;
    o[P.PITCH] = -1.52 * e - fl * 0.5; o[P.ROLL] = side * 1.2 * e + fl * 0.6 * (f.seed % 2 ? 1 : -1);
    o[P.Y] = -(BODY.hip * f.look.height - 0.13) * e + fl * 0.25;
    o[P.Z] = -0.35 * e;
    o[P.LSR] = 0.9 * e + fl; o[P.RSR] = 0.7 * e + fl; o[P.LSP] = 0.3 * e + fl * 1.2; o[P.RSP] = -0.2 * e + fl; o[P.LE] = 0.5; o[P.RE] = 0.9;
    o[P.LHP] = 0.25 * e + fl * 0.9; o[P.RHP] = -0.05 * e + fl * 0.4; o[P.LK] = 0.6 * e + fl; o[P.RK] = 0.15 * e + fl * 0.6; o[P.LHR] = 0.2 * e; o[P.RHR] = 0.15 * e;
    o[P.HP] = -0.2 * e + fl * 0.4; o[P.HY] = 0.4 * e;
    o[P.MOUTH] = k < 1 ? 1 : 0.2; o[P.BROW] = k < 1 ? 1 : -0.3; o[P.BLINK] = k >= 1 ? 1 : 0; o[P.PAIN] = k < 1 ? 0.6 : 0;
}
// from flat on the back to standing: roll to sit, a knee under, push up (a.u 0..1)
function getUp(o, t, f, a) {
    const u = c01(a.u), H = BODY.hip * f.look.height;
    o.fill(0);
    const k1 = ss(u / 0.4), k2 = ss((u - 0.35) / 0.35), k3 = ss((u - 0.65) / 0.35);
    o[P.PITCH] = -1.52 * (1 - k1) + 0.5 * k2 * (1 - k3);
    o[P.Y] = mix(mix(-(H - 0.13), -(H - 0.2), k1), mix(-0.42, -0.01, k3), k2);
    o[P.Z] = -0.35 * (1 - k2);
    o[P.SP] = 0.9 * k1 * (1 - k2) + 0.5 * k2 * (1 - k3);
    o[P.LHP] = mix(0.25, 1.5, k1) * (1 - k3) + 0.05; o[P.RHP] = mix(0, 1.2, k1) * (1 - k2) + mix(0, 0.5, k2) * (1 - k3);
    o[P.LK] = mix(0.6, 1.9, k1) * (1 - k3) + 0.06; o[P.RK] = mix(0.15, 1.5, k1) * (1 - k2) + 2.0 * k2 * (1 - k3) + 0.06;
    o[P.LA] = -0.5 * k2 * (1 - k3); o[P.RA] = 0.5 * k2 * (1 - k3);
    o[P.LSP] = -0.7 * k1 * (1 - k2) + 0.5 * k2 * (1 - k3); o[P.RSP] = -0.7 * k1 * (1 - k2) + 0.2 * k2 * (1 - k3);
    o[P.LSR] = 0.9 * (1 - k1) + 0.3 * k1 * (1 - k3) + 0.09; o[P.RSR] = 0.7 * (1 - k1) + 0.3 * k1 * (1 - k3) + 0.09;
    o[P.LE] = 0.5 * (1 - k3) + 0.16; o[P.RE] = 0.5 * (1 - k3) + 0.16;
    o[P.HP] = 0.25 * k1 * (1 - k3); o[P.BROW] = -0.5 * (1 - k3); o[P.MOUTH] = 0.25 * (1 - k3); o[P.PAIN] = 0.5 * (1 - k3);
}

// seated: a.recline leans the back, a.spread parts the knees (a bench 0.1, a bike 0.5)
function sit(o, t, f, a = {}) {
    o.fill(0);
    const rec = a.recline ?? 0.12, br = sin(t * 1.4 + f.seed);
    o[P.Y] = -BODY.hip * f.look.height + 0.1;
    o[P.PITCH] = -rec; o[P.SP] = rec * 0.35 + br * 0.014; o[P.HP] = rec * 0.55;
    const knee = a.knee ?? 1.35, hip = a.hip ?? 1.42;
    o[P.LHP] = hip - rec; o[P.RHP] = hip - rec; o[P.LK] = knee; o[P.RK] = knee; o[P.LA] = a.ankle ?? -0.1; o[P.RA] = a.ankle ?? -0.1;
    o[P.LHR] = a.spread ?? 0.12; o[P.RHR] = a.spread ?? 0.12;
    o[P.LSP] = 0.35; o[P.RSP] = 0.35; o[P.LE] = 0.9; o[P.RE] = 0.9; o[P.LSR] = 0.1; o[P.RSR] = 0.1; o[P.LST] = -0.25; o[P.RST] = -0.25;
    o[P.HY] = sin(t * 0.3 + f.seed) * 0.2 * (a.calm ?? 1);
}
// at the wheel: arms out to it (the hands themselves are placed by IK), eyes into the bend
function drive(o, t, f, a = {}) {
    sit(o, t, f, { recline: a.recline ?? 0.22, knee: 1.05, hip: 1.25, spread: 0.14, ankle: 0.25, calm: 0 });
    const st = a.steer || 0, lat = a.lat || 0;
    o[P.LSP] = 1.0; o[P.RSP] = 1.0; o[P.LE] = 0.7; o[P.RE] = 0.7; o[P.LSR] = 0.15; o[P.RSR] = 0.15;
    o[P.SR] = -lat * 0.22; o[P.ROLL] = -lat * 0.1; o[P.HR] = lat * 0.14;
    o[P.HY] = st * 0.75 + (a.look || 0); o[P.SY] = st * 0.15;
    o[P.SP] += (a.brake || 0) * 0.16; o[P.HP] -= (a.brake || 0) * 0.1;
    o[P.RK] = 1.05 - (a.throttle || 0) * 0.14; o[P.RA] = 0.25 - (a.throttle || 0) * 0.3;
    o[P.LGRIP] = 0.85; o[P.RGRIP] = 0.85;
}
// astride a motorbike
function ride(o, t, f, a = {}) {
    sit(o, t, f, { recline: -0.55, knee: 1.75, hip: 1.25, spread: 0.36, ankle: 0.5, calm: 0 });
    o[P.SP] = 0.25; o[P.HP] = -0.75; o[P.LSP] = 1.1; o[P.RSP] = 1.1; o[P.LE] = 0.5; o[P.RE] = 0.5;
    o[P.SR] = (a.lean || 0) * -0.3; o[P.HR] = (a.lean || 0) * 0.5; o[P.HY] = (a.steer || 0) * 0.5;
    const d = c01(a.footDown || 0);       // a foot to the road when stopped
    o[P.LHP] = mix(o[P.LHP], 0.35, d); o[P.LK] = mix(o[P.LK], 0.35, d); o[P.LHR] = mix(o[P.LHR], 0.55, d); o[P.LA] = mix(o[P.LA], 0, d);
    o[P.LGRIP] = 0.9; o[P.RGRIP] = 0.9;
}
function cower(o, t, f) {
    o.fill(0);
    const sh = sin(t * 17) * 0.02;
    o[P.Y] = -0.4; o[P.PITCH] = 0.35; o[P.SP] = 0.75 + sh; o[P.HP] = 0.4;
    o[P.LHP] = 1.3; o[P.RHP] = 1.3; o[P.LK] = 2.1; o[P.RK] = 2.1; o[P.LA] = -0.75; o[P.RA] = -0.75;
    o[P.LSP] = 2.5 + sh; o[P.RSP] = 2.5 - sh; o[P.LSR] = 0.4; o[P.RSR] = 0.4; o[P.LE] = 2.2; o[P.RE] = 2.2;
    o[P.BROW] = 1; o[P.MOUTH] = 0.5; o[P.BLINK] = 0.8; o[P.PAIN] = 0.3;
}
// a crawl: the arms reach and pull in turn, the body rolls with them, the legs flutter
function swim(o, t, f) {
    o.fill(0);
    const c = t * 3.0 + f.seed, s = sin(c), k = cos(c);
    o[P.PITCH] = 1.25; o[P.Y] = -0.22; o[P.HP] = -0.95; o[P.ROLL] = s * 0.3; o[P.SR] = -s * 0.15; o[P.HY] = Math.max(0, s) * 0.5;
    o[P.LSP] = 1.9 + s * 1.2; o[P.RSP] = 1.9 - s * 1.2; o[P.LSR] = 0.35 + Math.max(0, k) * 0.5; o[P.RSR] = 0.35 + Math.max(0, -k) * 0.5; o[P.LE] = 0.25 + Math.max(0, -k) * 0.9; o[P.RE] = 0.25 + Math.max(0, k) * 0.9;
    const kick = sin(c * 2.3);
    o[P.LHP] = kick * 0.3; o[P.RHP] = -kick * 0.3; o[P.LK] = 0.25 + Math.max(0, -kick) * 0.35; o[P.RK] = 0.25 + Math.max(0, kick) * 0.35; o[P.LA] = 0.85; o[P.RA] = 0.85;
    o[P.MOUTH] = Math.max(0, s) * 0.6;
}

// ------------------------------------------------------------------ upper-body actions (laid over whatever the legs do)
function talk(o, t, f) {
    const g = sin(t * 2.3 + f.seed), g2 = sin(t * 3.7 + f.seed * 1.7);
    o[P.RSP] = 0.55 + g * 0.2; o[P.RE] = 1.5 + g2 * 0.35; o[P.RSR] = 0.2 + g2 * 0.1; o[P.RST] = -0.4;
    o[P.LSP] = 0.1; o[P.LE] = 0.5 + Math.max(0, g) * 0.6; o[P.LSR] = 0.1;
    o[P.HP] = sin(t * 2.9 + f.seed) * 0.08; o[P.HY] = sin(t * 0.6) * 0.12; o[P.SP] = 0.04; o[P.SY] = g * 0.05;
    // syllables: the jaw opens and shuts, the lips round now and then
    const syl = Math.max(0, sin(t * 11 + f.seed) * sin(t * 2.1 + 1)), rnd = Math.max(0, sin(t * 4.3 + f.seed * 3));
    o[P.MOUTH] = 0.12 + 0.5 * syl; o[P.PURSE] = 0.5 * rnd * (1 - syl); o[P.SMILE] = 0.15 + 0.2 * Math.max(0, sin(t * 0.7 + f.seed)); o[P.BROW] = 0.25 * g;
}
function listen(o, t, f) {
    o[P.LSP] = 0.5; o[P.LE] = 1.9; o[P.LSR] = -0.25; o[P.LST] = -0.5; o[P.RSP] = 0.5; o[P.RE] = 1.75; o[P.RSR] = -0.2; o[P.RST] = -0.5;     // arms folded
    o[P.HP] = Math.max(0, sin(t * 1.9 + f.seed)) * 0.12; o[P.HY] = sin(t * 0.5 + f.seed) * 0.1; o[P.SP] = 0.02; o[P.SMILE] = 0.12;
}
function phone(o, t, f) {
    o[P.RSP] = 0.75; o[P.RSR] = 0.55; o[P.RE] = 2.45; o[P.RST] = -0.6; o[P.HR] = -0.14; o[P.HY] = -0.12 + sin(t * 0.4) * 0.1;
    o[P.LSP] = -0.02; o[P.LE] = 0.2; o[P.LSR] = 0.1; o[P.SP] = 0.03; o[P.RGRIP] = 0.6;
    o[P.MOUTH] = 0.12 + 0.4 * Math.max(0, sin(t * 10) * sin(t * 1.3 + f.seed)); o[P.PURSE] = 0.3 * Math.max(0, sin(t * 3.1 + f.seed));
}
function text(o, t, f) {
    o[P.RSP] = 0.5; o[P.RE] = 1.75; o[P.RSR] = -0.1; o[P.RST] = -0.5; o[P.LSP] = 0.5; o[P.LE] = 1.7; o[P.LSR] = -0.1; o[P.LST] = -0.5;
    o[P.HP] = 0.55 + sin(t * 0.7 + f.seed) * 0.03; o[P.SP] = 0.12; o[P.LGRIP] = 0.45; o[P.RGRIP] = 0.45 + 0.15 * sin(t * 9);
}
function wave(o, t) {
    o[P.RSP] = 0.2; o[P.RSR] = 2.5 + sin(t * 9) * 0.25; o[P.RE] = 0.5 + sin(t * 9 + 1) * 0.3; o[P.LSR] = 0.1; o[P.LE] = 0.2;
    o[P.HP] = -0.1; o[P.MOUTH] = 0.4; o[P.BROW] = 0.5; o[P.SP] = 0.02; o[P.SMILE] = 0.7;
}
function panic(o, t, f) {
    const s = sin(t * 12 + f.seed);
    o[P.LSR] = 2.3 + s * 0.3; o[P.RSR] = 2.3 - s * 0.3; o[P.LE] = 0.7 - s * 0.3; o[P.RE] = 0.7 + s * 0.3; o[P.LSP] = 0.3; o[P.RSP] = 0.3;
    o[P.HP] = -0.15; o[P.MOUTH] = 1; o[P.BROW] = 1; o[P.SP] = 0.15;
}
// a shaken fist: what a driver thinks of being honked at, or thrown out of his car
function angry(o, t) {
    const s = sin(t * 11);
    o[P.RSP] = 1.5 + s * 0.12; o[P.RSR] = 0.35; o[P.RE] = 1.5 + s * 0.3; o[P.LSR] = 0.3; o[P.LE] = 0.9; o[P.LSP] = 0.2;
    o[P.SP] = 0.12; o[P.HP] = -0.05; o[P.BROW] = -1; o[P.MOUTH] = 0.5 + 0.3 * sin(t * 7); o[P.RGRIP] = 1; o[P.LGRIP] = 0.8;
}
function shrug(o, t) {
    const k = sin(c01(t / 1.2) * PI);
    o[P.LSR] = 0.5 * k + 0.1; o[P.RSR] = 0.5 * k + 0.1; o[P.LE] = 1.5 * k + 0.2; o[P.RE] = 1.5 * k + 0.2; o[P.LST] = 0.9 * k; o[P.RST] = 0.9 * k; o[P.HR] = 0.2 * k; o[P.BROW] = 0.6 * k;
}
// the right hand out in front (a door handle, a shop door); IK finishes the reach
function reach(o) { o[P.RSP] = 1.1; o[P.RE] = 0.5; o[P.RSR] = 0.05; o[P.SP] = 0.1; o[P.SY] = -0.15; o[P.LSR] = 0.12; o[P.LE] = 0.25; o[P.HP] = 0.12; }
function push(o, t) { const k = sin(c01(t / 0.7) * PI); o[P.RSP] = 1.25; o[P.RE] = 1.0 - k * 0.9; o[P.LSP] = 1.25; o[P.LE] = 1.0 - k * 0.9; o[P.SP] = 0.1 + k * 0.15; }
// both hands on something ahead and a heave backwards (dragging a driver out)
function drag(o, t) { const k = ss(t / 0.5); o[P.RSP] = 1.2 - k * 0.5; o[P.LSP] = 1.2 - k * 0.5; o[P.RE] = 0.4 + k * 1.0; o[P.LE] = 0.4 + k * 1.0; o[P.SP] = 0.35 - k * 0.5; o[P.BROW] = -0.8; o[P.MOUTH] = 0.4; o[P.LGRIP] = 1; o[P.RGRIP] = 1; }
// for whoever adds weapons: a two-handed aim, the kick of a shot, a reload
function aim(o, t) { o[P.RSP] = 1.5; o[P.RSR] = -0.12; o[P.RE] = 0.12; o[P.LSP] = 1.38; o[P.LSR] = -0.42; o[P.LE] = 0.5; o[P.SY] = -0.18; o[P.HY] = 0.16; o[P.SP] = 0.06 + sin(t * 1.3) * 0.006; o[P.BROW] = -0.5; o[P.RGRIP] = 0.9; o[P.LGRIP] = 0.75; }
function fire(o, t) { aim(o, t); const k = Math.exp(-t * 14); o[P.RSP] += 0.32 * k; o[P.RE] += 0.4 * k; o[P.LSP] += 0.25 * k; o[P.SP] -= 0.07 * k; o[P.HP] = -0.05 * k; o[P.MOUTH] = 0.2 * k; o[P.BLINK] = k; }
function reload(o, t) { aim(o, t); const k = sin(c01(t / 1.4) * PI); o[P.RSP] = 1.5 - 0.7 * k; o[P.RE] = 0.12 + 1.3 * k; o[P.LSP] = 1.38 - 0.9 * k; o[P.LE] = 0.5 + 1.2 * k; o[P.HP] = 0.3 * k; }

// what is carried in the right hand (a bat, a knife, a bottle): held up, ready
function hold(o, t) { o[P.RSP] = 0.3; o[P.RE] = 1.35; o[P.RSR] = 0.12; o[P.LSR] = 0.1; o[P.LE] = 0.25; o[P.SP] = 0.04 + sin(t * 1.3) * 0.006; }
// a blow with it: back over the shoulder, down and across, and up again
function swing(o, t) {
    const w = ss(t / 0.15), h = ss((t - 0.15) / 0.11), r = ss((t - 0.33) / 0.2);
    o[P.RSP] = mix(mix(mix(0.3, 2.75, w), 0.75, h), 0.3, r); o[P.RE] = mix(mix(mix(1.35, 1.9, w), 0.2, h), 1.35, r);
    o[P.RSR] = mix(mix(mix(0.12, 0.55, w), -0.45, h), 0.12, r); o[P.RST] = mix(mix(0, -0.3, w), 0.4, h) * (1 - r);
    o[P.SY] = mix(mix(0, -0.5, w), 0.65, h) * (1 - r); o[P.SP] = 0.06 + 0.26 * h * (1 - r); o[P.SR] = -0.12 * h * (1 - r);
    o[P.LSR] = 0.3; o[P.LE] = 0.8; o[P.LSP] = 0.3 * w * (1 - r); o[P.HY] = 0.2 * (1 - h) * w; o[P.BROW] = -0.9; o[P.MOUTH] = 0.5 * h * (1 - r);
}
// a thrust with a blade
function stab(o, t) {
    const w = ss(t / 0.09), h = ss((t - 0.09) / 0.07), r = ss((t - 0.2) / 0.16);
    o[P.RSP] = mix(mix(mix(0.3, 0.1, w), 1.3, h), 0.3, r); o[P.RE] = mix(mix(mix(1.35, 1.9, w), 0.15, h), 1.35, r); o[P.RSR] = 0.1;
    o[P.SY] = mix(mix(0, -0.35, w), 0.45, h) * (1 - r); o[P.SP] = 0.06 + 0.2 * h * (1 - r); o[P.LSR] = 0.25; o[P.LE] = 0.9; o[P.BROW] = -0.9;
}
// an overarm throw (a bottle)
function throwIt(o, t) {
    const w = ss(t / 0.2), h = ss((t - 0.2) / 0.12), r = ss((t - 0.4) / 0.2);
    o[P.RSP] = mix(mix(mix(0.3, 2.9, w), 1.2, h), 0.3, r); o[P.RE] = mix(mix(mix(1.35, 2.0, w), 0.15, h), 1.35, r); o[P.RSR] = mix(0.12, 0.4, w) * (1 - h);
    o[P.SY] = mix(mix(0, -0.6, w), 0.5, h) * (1 - r); o[P.SP] = mix(-0.12 * w, 0.3, h) * (1 - r) + 0.04; o[P.LSP] = 1.1 * w * (1 - h); o[P.LE] = 0.4; o[P.LSR] = 0.2; o[P.BROW] = -0.6;
}
// pouring from a can held low in front; spraying a wall; a hand held out with a wallet
function pour(o, t) { o[P.RSP] = 0.75 + sin(t * 3) * 0.05; o[P.RE] = 0.35; o[P.RSR] = 0.1; o[P.RST] = 0.9; o[P.SP] = 0.32; o[P.HP] = 0.3; o[P.LSR] = 0.2; o[P.LE] = 0.5; }
function spray(o, t) { o[P.RSP] = 1.3 + sin(t * 5.1) * 0.22; o[P.RSR] = sin(t * 3.7) * 0.25; o[P.RE] = 0.4; o[P.SP] = 0.06; o[P.LSR] = 0.12; o[P.LE] = 0.3; o[P.HP] = -0.05; }
function give(o, t) { const k = sin(c01(t / 1.2) * PI); o[P.RSP] = 0.2 + 1.0 * k; o[P.RE] = 1.2 - 0.7 * k; o[P.RSR] = 0.1; o[P.LSR] = 0.6 * k + 0.1; o[P.LE] = 0.6; o[P.HP] = 0.2 * k; o[P.BROW] = 0.8; o[P.MOUTH] = 0.3; }
// both hands up: a shop keeper with a gun pointed at him, someone giving himself up
function handsup(o, t, f) { const s = sin(t * 9 + f.seed) * 0.03; o[P.LSR] = 2.45 + s; o[P.RSR] = 2.45 - s; o[P.LE] = 0.95; o[P.RE] = 0.95; o[P.LSP] = 0.15; o[P.RSP] = 0.15; o[P.HP] = -0.04; o[P.BROW] = 1; o[P.MOUTH] = 0.45; o[P.SP] = 0.03; }
// bent to a lock with a pick in each hand
function pick(o, t) { const j = sin(t * 13) * 0.03; o[P.SP] = 0.5; o[P.HP] = 0.25; o[P.RSP] = 0.95 + j; o[P.RE] = 0.95; o[P.RSR] = -0.1; o[P.RST] = -0.4; o[P.LSP] = 0.85 - j; o[P.LE] = 1.1; o[P.LSR] = -0.1; o[P.LST] = 0.4; o[P.BROW] = -0.4; }
// a fist to the face (someone who fights back)
function jab(o, t) { const k = sin(c01(t / 0.4) * PI); o[P.RSP] = 1.35; o[P.RE] = 1.7 - 1.55 * k; o[P.RSR] = 0.05; o[P.LSP] = 1.1; o[P.LE] = 1.9; o[P.LSR] = 0.1; o[P.SY] = 0.35 * k; o[P.SP] = 0.1 + 0.1 * k; o[P.BROW] = -1; o[P.MOUTH] = 0.3; }

export const CLIPS = { stand, gait, air, land, down, getUp, sit, drive, ride, cower, swim };
export const UPPER_CLIPS = { talk, listen, phone, text, wave, panic, angry, shrug, reach, push, drag, aim, fire, reload, hold, swing, stab, throw: throwIt, pour, spray, give, handsup, jab, pick };
export const ONE_SHOT = { shrug: 1.2, push: 0.7, fire: 0.35, reload: 1.4, swing: 0.55, stab: 0.38, throw: 0.62, give: 1.2, jab: 0.4 };

// ------------------------------------------------------------------ more of them (added with the human figures)
// hit and reeling: a.k how badly (0..1), a.side which way the blow came from
function stagger(o, t, f, a = {}) {
    gait(o, t, f, { phase: t * 7 + f.seed, run: 0, speed: 0.7, amp: 0.3, limp: 0.6 });
    const k = c01(a.k ?? 0.7), w = sin(t * 5.3 + f.seed), sd = a.side || (f.seed % 2 ? 1 : -1);
    o[P.SP] += 0.45 * k + w * 0.1; o[P.SR] += sd * 0.3 * k + w * 0.12; o[P.PITCH] += 0.12 * k; o[P.Y] -= 0.09 * k; o[P.X] += w * 0.05;
    o[P.RSP] = 0.9; o[P.RE] = 1.9; o[P.RSR] = -0.35; o[P.RST] = -0.6;      // a hand to the wound
    o[P.LSR] = 0.7 + w * 0.3; o[P.LSP] = 0.3; o[P.LE] = 0.6;
    o[P.HP] = 0.35; o[P.PAIN] = 1; o[P.MOUTH] = 0.45; o[P.BROW] = -0.6;
}
// from standing to seated (a.u 0..1) and back: the hips go back and down, the trunk leans to balance
function sitDown(o, t, f, a = {}) {
    const u = ss(a.u ?? c01(t / 0.9)), s = _tmp;
    stand(o, t, f); sit(s, t, f, a);
    for (let i = 0; i < P.N; i++) o[i] = o[i] + (s[i] - o[i]) * u;
    const b = sin(u * PI);
    o[P.SP] += b * 0.55; o[P.Z] -= b * 0.05; o[P.LSP] += b * 0.4; o[P.RSP] += b * 0.4; o[P.HP] -= b * 0.3;
}
function standUp(o, t, f, a = {}) { sitDown(o, t, f, { ...a, u: 1 - (a.u ?? c01(t / 0.9)) }); }
const _tmp = new Float32Array(P.N);
Object.assign(CLIPS, { stagger, sitDown, standUp });
// a start at a bang or a blow: shoulders up, head down and away, eyes shut
function flinch(o, t) { const k = Math.exp(-t * 5) * (1 - Math.exp(-t * 60)); o[P.LSR] = 0.2 + 0.5 * k; o[P.RSR] = 0.2 + 0.5 * k; o[P.LSP] = 0.9 * k; o[P.RSP] = 1.1 * k; o[P.LE] = 0.3 + 1.6 * k; o[P.RE] = 0.3 + 1.7 * k; o[P.SP] = 0.3 * k; o[P.HP] = 0.35 * k; o[P.HY] = 0.4 * k; o[P.BLINK] = c01(k * 2); o[P.BROW] = -0.5 * k; o[P.MOUTH] = 0.3 * k; }
// both hands thrown forward against something (a dashboard in a crash): IK places them
function brace(o, t) { const k = c01(t * 8); o[P.LSP] = 1.35 * k; o[P.RSP] = 1.35 * k; o[P.LE] = 0.5; o[P.RE] = 0.5; o[P.SP] = 0.2 * k; o[P.HP] = 0.2 * k; o[P.BLINK] = 0.7; o[P.BROW] = 0.6; o[P.MOUTH] = 0.5; }
// arms out to break a fall
function catchFall(o, t) { const k = c01(t * 7); o[P.LSP] = 1.5 * k; o[P.RSP] = 1.5 * k; o[P.LSR] = 0.4; o[P.RSR] = 0.4; o[P.LE] = 0.5; o[P.RE] = 0.5; o[P.BROW] = 1; o[P.MOUTH] = 0.8; }
Object.assign(UPPER_CLIPS, { flinch, brace, catchFall });
Object.assign(ONE_SHOT, { flinch: 0.7 });

// faces (the face layer): what they do with brows, eyes and mouth
export const FACE_CLIPS = {
    neutral(o) { o[P.SMILE] = 0.04; },
    smile(o, t) { o[P.SMILE] = 0.75 + 0.1 * sin(t * 1.3); o[P.BROW] = 0.15; o[P.MOUTH] = 0.1; },
    anger(o) { o[P.BROW] = -1; o[P.PAIN] = 0.25; o[P.MOUTH] = 0.12; o[P.PURSE] = 0.2; },
    fear(o, t) { o[P.BROW] = 1; o[P.MOUTH] = 0.55 + 0.1 * sin(t * 9); },
    pain(o, t) { o[P.PAIN] = 1; o[P.BROW] = -0.5; o[P.MOUTH] = 0.35 + 0.1 * sin(t * 6); o[P.BLINK] = 0.6; },
    talk(o, t, f) { const syl = Math.max(0, sin(t * 11 + f.seed) * sin(t * 2.1 + 1)); o[P.MOUTH] = 0.1 + 0.5 * syl; o[P.PURSE] = 0.5 * Math.max(0, sin(t * 4.3 + f.seed * 3)) * (1 - syl); o[P.SMILE] = 0.1; o[P.BROW] = 0.2 * sin(t * 1.7); },
};

// ------------------------------------------------------------------ events
// Moments on a clip's timeline: [seconds, type, data]. Reported once as the clip passes them.
// Other code may add its own:  CLIP_EVENTS.myclip = [[0.3, 'glassbreak']]
export const CLIP_EVENTS = {
    land: [[0, 'land']],
    push: [[0.3, 'handcontact', { hand: 'both' }]],
    fire: [[0, 'shot']],
    reload: [[0.45, 'magout'], [1.0, 'magin']],
    getUp: [],
};
// everyone's events in one place (the sound code listens here):  ANIM_EVENTS.on('footstep', cb)
// cb(data, anim): footstep { foot: 'L' | 'R', x, y, z, speed, run, surface }
export const ANIM_EVENTS = {
    map: new Map(),
    on(type, cb) { if (!this.map.has(type)) this.map.set(type, new Set()); this.map.get(type).add(cb); return () => this.off(type, cb); },
    off(type, cb) { const s = this.map.get(type); if (s) s.delete(cb); },
    emit(type, data, anim) { const s = this.map.get(type); if (s) for (const cb of s) cb(data, anim); },
    // hooks the game sets: the ground under a point, and what it is made of
    ground: null,          // (x, z, yNear) => y
    surface: null,         // (x, z) => 'pavement' | 'asphalt' | 'grass' | ...
};

const PLANTED = { stand: 1, gait: 1, land: 1, stagger: 1 };
// (round 10) clips that turn the head as fully as standing does, and clips that are the gait with more on top
const HEAD_FREE = {}, GAIT_LIKE = {};
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

let seeds = 1;
export class Animator {
    constructor(fig) {
        this.fig = fig;
        fig.seed = seeds++ * 1.37;
        this.name = 'stand'; this.arg = {}; this.t = 0;
        this.from = new Float32Array(P.N); this.cur = new Float32Array(P.N); this.up = new Float32Array(P.N); this.fc = new Float32Array(P.N);
        this.fade = 0; this.fadeLen = 0;
        this.upper = null; this.upperT = 0; this.upperW = 0; this.upperHold = 0;
        this.face = null; this.faceT = 0; this.faceW = 0; this.faceHold = 0;
        this.adds = [];                       // additive layers: { fn, w, t }
        this.phase = Math.random() * 6;
        this.listeners = null;
        // what the animator measures for itself: how the figure really moved
        this.lastPos = new THREE.Vector3(); this.lastYaw = 0; this.vel = 0; this.dirv = 0; this.yawRate = 0; this.acc = 0; this.lean = 0; this.bank = 0; this.moved = false;
        this.look = null; this.lookW = 0; this.hy = 0; this.hp = 0; this.ex = 0; this.ey = 0; this.glanceT = 1 + Math.random() * 4; this.gx = 0; this.gy = 0;
        this.fidgetT = 6 + Math.random() * 14;
        this.sacT = Math.random() * 1.5; this.sx = 0; this.sy = 0; this.sacK = 0;      // (round 25: small quick jumps of the eyes)
        this.plant = true;
        this.foot = { L: this.newFoot(), R: this.newFoot() };
        this.drop = 0; this.tilt = 0;
        this.stepPhase = 0;
        this.lastSpeed = 0; this.stopK = 0; this.stopV = 0; this.startK = 0; this.startV = 0;
        this.feetRan = false;
        this.strideK = 1;      // (round 31) the walk cycle's pace against the ground covered, learned from the planted foot (feet())
        this.upFrom = new Float32Array(P.N); this.upFade = 0;
    }
    newFoot() { return { lock: false, x: 0, z: 0, yaw: 0, w: 0, step: 0, sx: 0, sz: 0, t: new THREE.Vector3(), q: new THREE.Quaternion(), cx: 0, cz: 0, ct: -1, clo: 0 }; }

    // (round 31) Stride matching. A foot the walk cycle has on the ground should stay still in the world while the body
    // goes on over it. If the cycle's foot creeps forward during its stance, the cycle runs slower than the ground goes
    // by (backward: faster); the pace (strideK, used by move()) is put right a little every frame. Read from the feet as
    // the clip alone puts them: in feet() before they are pinned (people near the camera), else from the last frame's
    // pose (further off, where nothing pins them). This is what made feet slide 6 to 15 cm on main (people_motion).
    stride(time) {
        const fig = this.fig;
        if (this.name !== 'gait' || !(this.capW > 0.5) || this.arg.spot || !this.moved || this.vel < 0.4 || Math.abs(this.yawRate) > 0.6 || fig.parent) { this.foot.L.ct = -1; this.foot.R.ct = -1; return; }
        const by = fig.f.base.p.y, ux = Math.sin(fig.yaw + this.dirv), uz = Math.cos(fig.yaw + this.dirv);
        let sum = 0, n = 0;
        for (let k = 0; k < 2; k++) {
            const F = k ? this.foot.R : this.foot.L, ft = k ? fig.f.ftR : fig.f.ftL;
            const lift = ft.p.y - by - fig.dims.leg[k ? -1 : 1].ankle, dt = time - F.ct;
            F.clo = F.ct < 0 ? lift : Math.min(F.clo + Math.max(0, dt) * 0.06, lift);
            // (the middle of the stance only: the foot at its lowest and hardly moving; a heel still landing or a foot
            // rolling off its toes moves fast and is not what slides)
            if (F.ct >= 0 && dt > 0.004 && dt < 0.12 && lift < F.clo + 0.006) {
                const d = ((ft.p.x - F.cx) * ux + (ft.p.z - F.cz) * uz) / dt;
                if (Math.abs(d) < 0.45 * this.vel) { sum += d; n++; }
            }
            F.cx = ft.p.x; F.cz = ft.p.z; F.ct = time;
        }
        if (!n) return;
        const drift = sum / n, v = this.vel;          // (m/s the planted foot goes forward; the body's speed)
        let want = v / Math.max(0.3 * v, v - drift);
        want = want < 0.8 ? 0.8 : want > 1.3 ? 1.3 : want;
        this.strideK *= 1 + (want - 1) * 0.05;
        // (kept within a natural pace, 8 % either way: more and a 2 m/s walk became a scurry of 2.7 steps a second)
        this.strideK = this.strideK < 0.92 ? 0.92 : this.strideK > 1.08 ? 1.08 : this.strideK;
    }

    // anim.on('footstep', (data) => ...) for this figure's events; returns a function that stops it
    on(type, cb) { (this.listeners || (this.listeners = new Map())).set(cb, type); return () => this.listeners.delete(cb); }
    emit(type, data) {
        if (this.listeners) for (const [cb, ty] of this.listeners) if (ty === type) cb(data, this);
        ANIM_EVENTS.emit(type, data, this);
    }

    // Change what the whole body does. Same clip again: only its argument is renewed.
    play(name, arg = {}, fade = 0.22) {
        this.arg = arg;
        if (name === this.name) return;
        this.from.set(this.fig.pose);
        this.fade = this.fadeLen = fade;
        this.name = name; this.t = 0; this.evT = -1;
    }

    // An action for arms, spine and head over whatever else is going on. null stops it.
    // 'aim' | 'fire' | 'reload' are here for the weapons to use; one-shots end by themselves.
    playUpperBody(name, hold = 0) {
        if (name === (this.upper && this.upper.name) && !ONE_SHOT[name]) { this.upperHold = hold; return; }
        if (!name) { if (this.upper) { this.upper.after = null; this.upperHold = -1; } return; }      // (below zero: fading out)
        // (round 20) one action replacing another that still shows: cross-faded from the pose as it was, not cut
        if (this.upper && this.upperW > 0.05 && !ONE_SHOT[name]) { this.upFrom.set(this.fig.pose); this.upFade = 0.22; }
        this.upper = { name, fn: UPPER_CLIPS[name], after: ONE_SHOT[name] && this.upper && this.upperHold >= 0 ? (ONE_SHOT[this.upper.name] ? this.upper.after : this.upper.name) : null };
        this.upperT = 0; this.upperHold = hold || ONE_SHOT[name] || 0; this.upEvT = -1;
    }

    // The face alone: 'neutral' | 'smile' | 'anger' | 'fear' | 'pain' | 'talk' (FACE_CLIPS), or null.
    // It is laid over whatever the body clips do with the face.
    playFace(name, hold = 0) {
        if (!name) { if (this.face) this.faceHold = -1; return; }      // (below zero: fading out)
        if (!this.face || this.face.name !== name) { this.face = { name, fn: FACE_CLIPS[name] || FACE_CLIPS.neutral }; this.faceT = 0; }
        this.faceHold = hold;
    }
    // Motion added on top of everything for a moment: fn(o, t) fills offsets; it fades after `secs`.
    addMotion(fn, secs = 0.6, weight = 1) { this.adds.push({ fn, t: 0, secs, w: weight }); }
    // Where to look (a THREE.Vector3 in the world, kept by reference) or null; the head turns, the eyes lead.
    lookAt(target, weight = 1) { this.look = target || null; this.lookWant = target ? weight : 0; }

    // Walk or run at this ground speed (m/s): keeps the stride matched to it.
    // opts: { dir: way of travel against the facing, limp, drunk, clip (round 10: a clip run with the gait's
    // arguments in its place, 'fleeFlail' | 'fleeLook'; the default is the gait itself) }
    move(speed, dt, fear = false, fade = 0.2, opts = null) {
        const fig = this.fig, L = fig.look, g = L.gait || {};
        const turning = Math.abs(this.yawRate) > 0.9 && !fig.parent;
        // (round 20) a stop from a walk or a run settles with a small step-over; a start from standing pushes off
        if (speed < 0.15 && !turning) { this.strideK += (1 - this.strideK) * 0.02; if (this.lastSpeed > 0.9) { this.stopK = 1; this.stopV = Math.min(1, this.lastSpeed / 5); } this.lastSpeed = 0; this.play('stand', this.standArg || (this.standArg = {}), 0.3); return; }
        if (this.lastSpeed < 0.15 && speed > 0.5 && !(opts && opts.clip)) { this.startK = 1; this.startV = Math.min(1, speed / 5); }
        this.lastSpeed = speed;
        const spot = speed < 0.15;
        const run = c01((speed - 2.6) / 3.2);
        // a step: longer the faster one goes; running adds the flight between steps
        const leg = (fig.dims.leg[1].thigh + fig.dims.leg[1].shin) || 0.86 * L.height;
        let step = (spot ? 0.25 : mix(0.3 + 0.3 * Math.min(speed, 1.9), 0.85 + 0.18 * speed, run)) * (leg / 0.8) * (g.stride ?? 1) * (opts && opts.limp ? 0.75 : 1);
        // (round 26) a captured walk or run takes the steps of its capture at that speed (so the feet are not dragged)
        if (MOCAP_ON && !spot && fig.mocap !== false) {
            const dirW = opts && opts.dir !== undefined ? opts.dir : (this.moved && this.vel > 0.4 ? this.dirv : 0);
            const mw = mocapWeight({ dir: dirW, limp: opts ? opts.limp : 0 });
            // (round 28) the capture's own step, not scaled by the person's stride or cadence: the feet then travel exactly as
            // far as the body does in a stance (a scaled step was what slid the feet); the person's style is in the pose
            if (mw > 0) { step = mix(step, mocapStep(fig.gaitFam || (fig.gaitFam = mocapFamily(fig.seed || 0)), speed, leg) * (opts && opts.limp ? 0.75 : 1), mw); this.capW = mw; } else this.capW = 0;
        }
        // the ground really covered since the last frame drives the stride, so feet and travel agree
        const covered = spot ? Math.abs(this.yawRate) * 0.22 * dt : (this.moved && this.vel > 0.3 * speed && this.vel < 2 * speed + 0.5 ? this.vel : speed) * dt;
        const before = this.phase;
        this.phase += covered / step * PI * mix(g.cadence ?? 1, 1, this.capW || 0) * (spot ? 1 : this.strideK);
        const onGround = step * mix(1, 0.6, run);
        const amp = Math.asin(Math.min(0.95, onGround / (2 * leg)));
        const dir = opts && opts.dir !== undefined ? opts.dir : (this.moved && this.vel > 0.4 ? this.dirv : 0);
        // (one object for the gait's arguments, filled again each frame: every figure walks every frame)
        const ga = this.gaitArg || (this.gaitArg = { phase: 0, run: 0, speed: 0, fear: false, amp: 0, dir: 0, spot: 0, limp: 0, drunk: 0 });
        ga.phase = this.phase; ga.run = run; ga.speed = speed; ga.fear = fear; ga.amp = amp; ga.dir = dir; ga.spot = spot ? 1 : 0; ga.limp = opts ? opts.limp : 0; ga.drunk = opts ? opts.drunk : 0;
        this.play((opts && opts.clip) || 'gait', ga, fade);
        // a heel lands each time the phase passes a half turn
        const a0 = Math.floor((before - PI / 2) / PI), a1 = Math.floor((this.phase - PI / 2) / PI);
        if (a1 !== a0 && dt > 0) this.stepNow = { foot: (a1 & 1) === 0 ? 'L' : 'R', speed, run };
    }

    update(dt) {
        const fig = this.fig, cur = this.cur;
        if (!this.feetRan && fig.f.base) this.stride(this.t);      // (round 31: the last frame's pose, nothing pinned)
        this.feetRan = false;
        this.t += dt;
        this.measure(dt);
        const clip = CLIPS[this.name] || stand;
        clip(cur, this.t, fig, this.arg);
        if (this.fade > 0) {
            this.fade -= dt;
            const k = ss(1 - Math.max(0, this.fade) / this.fadeLen);
            for (let i = 0; i < P.N; i++) cur[i] = this.from[i] + (cur[i] - this.from[i]) * k;
        }
        this.timeline(this.name, this.t, 'evT');
        if (this.upper) {
            this.upperT += dt;
            let want = 1;
            if (this.upperHold > 0) {
                this.upperHold -= dt;
                if (this.upperHold <= 0) {
                    // its time is up: straight on to what it interrupted, or fade out (and stay fading)
                    const after = this.upper.after;
                    if (after) { this.upper = null; this.playUpperBody(after); } else this.upperHold = -1;
                }
            }
            if (this.upperHold < 0) want = 0;
            this.upperW += (want - this.upperW) * Math.min(1, dt * 9);
            if (want === 0 && this.upperW < 0.02) {
                const after = this.upper.after;
                this.upper = null; this.upperW = 0;
                if (after) this.playUpperBody(after);
            } else {
                const up = this.up; up.fill(0);
                this.upper.fn(up, this.upperT, fig);
                const w = this.upperW;
                for (const i of UPPER) cur[i] += (up[i] - cur[i]) * w;
                if (this.upFade > 0) { this.upFade -= dt; const k = ss(1 - Math.max(0, this.upFade) / 0.22); for (const i of UPPER) cur[i] = this.upFrom[i] + (cur[i] - this.upFrom[i]) * k; }
                this.timeline(this.upper.name, this.upperT, 'upEvT');
            }
        }
        // the face layer
        if (this.face) {
            this.faceT += dt;
            let want = 1;
            if (this.faceHold > 0) { this.faceHold -= dt; if (this.faceHold <= 0) this.faceHold = -1; }
            if (this.faceHold < 0) want = 0;
            this.faceW += (want - this.faceW) * Math.min(1, dt * 7);
            if (want === 0 && this.faceW < 0.02) { this.face = null; this.faceW = 0; } else {
                const fc = this.fc; fc.fill(0);
                this.face.fn(fc, this.faceT, fig);
                for (const i of FACE) if (i !== P.EYEX && i !== P.EYEY) cur[i] += (fc[i] - cur[i]) * this.faceW;
            }
        }
        this.additive(dt);
        this.gaze(dt);
        fig.pose.set(cur);
        if (this.stepNow) { this.footfall(this.stepNow); this.stepNow = null; }
        this.feet(dt);
    }

    // how the figure really moved since the last update (it is placed by other code)
    measure(dt) {
        const fig = this.fig;
        if (dt <= 0 || fig.parent) { this.moved = false; this.lastPos.copy(fig.pos); this.lastYaw = fig.yaw; this.yawRate = 0; this.acc = 0; return; }
        const dx = fig.pos.x - this.lastPos.x, dz = fig.pos.z - this.lastPos.z, d = Math.hypot(dx, dz);
        const v = d / dt, ok = d < 3;                    // (a jump of metres is a new place, not a stride)
        const acc = ok && this.moved ? (v - this.vel) / dt : 0;
        this.acc += (Math.max(-12, Math.min(12, acc)) - this.acc) * Math.min(1, dt * 6);
        this.vel = ok ? v : 0; this.moved = ok;
        if (v > 0.3) this.dirv = wrap(Math.atan2(dx, dz) - fig.yaw);
        const yr = ok ? wrap(fig.yaw - this.lastYaw) / dt : 0;
        this.yawRate += (Math.max(-8, Math.min(8, yr)) - this.yawRate) * Math.min(1, dt * 10);
        this.lastPos.copy(fig.pos); this.lastYaw = fig.yaw;
    }

    // breathing harder with effort, a lean into a start, a stop or a turn, passing jolts
    additive(dt) {
        const fig = this.fig, cur = this.cur;
        if (!fig.parent && PLANTED[this.name]) {
            this.lean += (Math.max(-0.22, Math.min(0.3, this.acc * 0.035)) - this.lean) * Math.min(1, dt * 5);
            this.bank += (Math.max(-0.22, Math.min(0.22, -this.yawRate * this.vel * 0.03)) - this.bank) * Math.min(1, dt * 5);
            cur[P.PITCH] += this.lean * 0.5; cur[P.SP] += this.lean * 0.6; cur[P.HP] -= this.lean * 0.5;
            cur[P.ROLL] += this.bank * 0.6; cur[P.SR] += this.bank * 0.5; cur[P.HR] -= this.bank * 0.4; cur[P.HY] += Math.max(-0.5, Math.min(0.5, this.yawRate * 0.12));
        }
        // (round 20) the settle after a stop (half a second: the body rocks forward over the feet and back, the
        // arms swing on) and the push at a start (a third of a second: a lean into the first step, the arms back)
        if (this.stopK > 0) {
            this.stopK = Math.max(0, this.stopK - dt / 0.55);
            const u = 1 - this.stopK, b = sin(u * PI) * (1 - u) * 2 * (0.4 + this.stopV);
            cur[P.PITCH] += 0.07 * b; cur[P.SP] += 0.06 * b; cur[P.HP] -= 0.05 * b; cur[P.Y] -= 0.025 * b;
            cur[P.LSP] += 0.22 * b; cur[P.RSP] += 0.18 * b; cur[P.LK] += 0.1 * b; cur[P.RK] += 0.1 * b;
        }
        if (this.startK > 0 && !fig.parent) {
            this.startK = Math.max(0, this.startK - dt / 0.35);
            const u = 1 - this.startK, b = sin(u * PI) * (0.5 + this.startV);
            cur[P.PITCH] += 0.06 * b; cur[P.SP] += 0.05 * b; cur[P.LSP] -= 0.12 * b; cur[P.RSP] -= 0.12 * b; cur[P.Y] -= 0.012 * b;
        }
        const ex = fig.exertion || 0;
        // (round 25) everyone breathes, whatever they are doing (standing about already does, in stand()): the chest
        // rises and the shoulders with it, a little, near the camera only
        if (this.name !== 'stand' && fig.lod <= 1 && ex <= 0.05) { const b = sin(this.t * 1.3 + (fig.seed || 0) * 3.1); cur[P.SP] += b * 0.012; cur[P.LSR] += b * 0.008; cur[P.RSR] += b * 0.008; }
        if (ex > 0.05) { const b = sin(this.t * (2.2 + ex * 5)); cur[P.SP] += b * 0.02 * ex; cur[P.LSR] += b * 0.02 * ex; cur[P.RSR] += b * 0.02 * ex; cur[P.MOUTH] = Math.max(cur[P.MOUTH], ex * 0.3 + b * 0.08 * ex); }
        for (let i = this.adds.length - 1; i >= 0; i--) {
            const a = this.adds[i]; a.t += dt;
            const w = a.w * (1 - ss((a.t - a.secs * 0.6) / (a.secs * 0.4)));
            if (a.t >= a.secs) { this.adds.splice(i, 1); continue; }
            const up = this.up; up.fill(0); a.fn(up, a.t, fig);
            for (let k = 0; k < P.N; k++) cur[k] += up[k] * w;
        }
        // now and then someone standing about scratches, looks at a hand, rolls the shoulders
        if (this.name === 'stand' && !this.upper && fig.lod <= 1 && !fig.parent) {
            this.fidgetT -= dt;
            if (this.fidgetT <= 0) {
                this.fidgetT = 7 + Math.random() * 16;
                // (round 31: six kinds, was three: a weight shift, a look over the shoulder and the hands rubbed together)
                const kind = Math.floor(Math.random() * 6), sd = Math.random() < 0.5 ? P.LSP : P.RSP, sg = sd === P.LSP ? 1 : -1;
                this.addMotion((o, t) => {
                    const k = sin(c01(t / 2.2) * PI) ** 0.7;
                    if (kind === 3) { o[P.X] = 0.035 * sg * k; o[P.ROLL] = -0.05 * sg * k; o[P.SR] = 0.04 * sg * k; o[P.HR] = 0.03 * sg * k; return; }      // the weight onto one leg
                    if (kind === 4) { o[P.HY] = 0.95 * sg * k; o[P.SY] = 0.3 * sg * k; o[P.YAW] = 0.12 * sg * k; return; }                                     // a look over the shoulder
                    if (kind === 5) { const r = sin(t * 9) * 0.12 * k; o[P.LSP] = 0.55 * k; o[P.RSP] = 0.55 * k; o[P.LE] = 1.5 * k + r; o[P.RE] = 1.5 * k - r; o[P.LST] = 0.5 * k; o[P.RST] = -0.5 * k; o[P.HP] = 0.18 * k; return; }      // the hands rubbed together
                    if (kind === 0) { o[sd] = 1.1 * k; o[sd + 1] = 0.5 * k; o[sd + 3] = 2.1 * k; o[P.HP] = 0.12 * k; o[P.HY] = (sd === P.LSP ? 0.2 : -0.2) * k; }            // a hand to the neck
                    else if (kind === 1) { o[sd] = 0.75 * k; o[sd + 3] = 1.35 * k; o[sd + 2] = (sd === P.LSP ? 0.8 : -0.8) * k; o[P.HP] = 0.4 * k; }                        // a look at the hand, or a watch
                    else { o[P.LSR] = 0.14 * k; o[P.RSR] = 0.14 * k; o[P.SP] = -0.08 * k; o[P.HP] = -0.15 * k; o[P.LSP] = -0.25 * k; o[P.RSP] = -0.25 * k; }              // shoulders back, a stretch
                }, 2.2);
            }
        }
    }

    // head and eyes to what the person looks at; with nothing to look at, glances about
    gaze(dt) {
        const fig = this.fig, cur = this.cur;
        let ty = 0, tp = 0;
        this.lookW += ((this.look ? this.lookWant ?? 1 : 0) - this.lookW) * Math.min(1, dt * 4);
        if (this.look && this.lookW > 0.01) {
            const hp = fig.f.head.p, dx = this.look.x - hp.x, dy = this.look.y - (hp.y + 0.1), dz = this.look.z - hp.z;
            let yaw = fig.yaw + cur[P.YAW] + cur[P.SY];
            if (fig.parent) { _v.set(0, 0, 1).applyQuaternion(fig.f.chest.q); yaw = Math.atan2(_v.x, _v.z); }
            ty = wrap(Math.atan2(dx, dz) - yaw); tp = Math.atan2(dy, Math.hypot(dx, dz));
            if (Math.abs(ty) > 2.2) { ty = 0; tp = 0; }      // behind: not without turning round
            ty *= this.lookW; tp *= this.lookW;
        } else if (fig.lod <= 1) {
            this.glanceT -= dt;
            if (this.glanceT <= 0) { this.glanceT = 1.2 + Math.random() * 4.5; this.gx = (Math.random() - 0.5) * (this.name === 'stand' ? 1.3 : 0.5); this.gy = (Math.random() - 0.6) * 0.3; }
            ty = this.gx * (1 - this.lookW); tp = this.gy * (1 - this.lookW);
        }
        // the eyes go first and furthest; the head follows with most of the turn
        const hy = Math.max(-1.15, Math.min(1.15, ty * 0.72)), hpp = Math.max(-0.55, Math.min(0.6, tp * 0.6));
        this.hy += (hy - this.hy) * Math.min(1, dt * 5); this.hp += (hpp - this.hp) * Math.min(1, dt * 5);
        // (round 25) the eyes never rest quite still: every half second to two and a half they jump a little (a saccade,
        // over in about 40 ms), more often while looking about than while looking at someone; near the camera only
        if (fig.lod === 0) {
            this.sacT -= dt;
            if (this.sacT <= 0) { this.sacT = (this.look ? 0.7 : 0.4) + Math.random() * 1.9; this.sx = (Math.random() - 0.5) * 0.09; this.sy = (Math.random() - 0.5) * 0.05; this.sacK = 0.06; }
        } else { this.sx = 0; this.sy = 0; }
        const fast = this.sacK > 0 ? 45 : 16;
        this.sacK = Math.max(0, this.sacK - dt);
        const ex = Math.max(-0.55, Math.min(0.55, ty - this.hy + this.sx)), ey = Math.max(-0.35, Math.min(0.35, tp - this.hp + this.sy));
        this.ex += (ex - this.ex) * Math.min(1, dt * fast); this.ey += (ey - this.ey) * Math.min(1, dt * fast);
        const body = PLANTED[this.name] || HEAD_FREE[this.name] || this.name === 'sit' || this.name === 'drive' ? 1 : 0.3;
        cur[P.HY] += this.hy * body; cur[P.HP] -= this.hp * body;
        cur[P.EYEX] += this.ex; cur[P.EYEY] += this.ey;
    }

    // events on a clip's timeline
    timeline(name, t, key) {
        const ev = CLIP_EVENTS[name];
        if (!ev || !ev.length) return;
        const last = this[key] ?? -1;
        for (const e of ev) if (e[0] > last && e[0] <= t) this.emit(e[1], e[2] || {});
        this[key] = t;
    }
    footfall(s) {
        const fig = this.fig, p = fig.f['ft' + s.foot].p;
        const x = fig.parent ? fig.pos.x : (p.x || fig.pos.x), z = fig.parent ? fig.pos.z : (p.z || fig.pos.z);
        this.emit('footstep', { foot: s.foot, x, y: fig.pos.y, z, speed: s.speed, run: s.run, surface: ANIM_EVENTS.surface ? ANIM_EVENTS.surface(x, z) : 'pavement' });
    }

    // Feet on the ground: each foot is set on the ground under it (a kerb, a step, a
    // slope) and turned to it; a foot that carries weight stays where it was put down
    // while the body moves on over it; the pelvis drops and tilts to let both reach.
    feet(dt) {
        const fig = this.fig, ground = ANIM_EVENTS.ground;
        const on = this.plant && ground && !fig.parent && PLANTED[this.name] && (fig.lod <= 1 || fig.hero) && dt > 0;
        for (let k = 0; k < 2; k++) {
            const S = k ? 'R' : 'L', name = k ? 'footR' : 'footL', ik = fig.ik[name];
            if (ik && !ik.auto) { this.foot[S].lock = false; this.foot[S].w = 0; if (on) continue; }      // someone else has this foot (a car's sill)
            if (!on && ik && ik.auto) fig.setIK(name, null);
        }
        if (!on) { this.drop = 0; this.tilt = 0; return; }
        const a = fig.pose;
        a[P.Y] += this.drop; a[P.ROLL] += this.tilt;
        const ownL = !(fig.ik.footL && !fig.ik.footL.auto), ownR = !(fig.ik.footR && !fig.ik.footR.auto);
        if (ownL) fig.ik.footL = null;
        if (ownR) fig.ik.footR = null;
        fig.solve();      // where the clip alone puts the feet
        this.stride(this.t); this.feetRan = true;      // (round 31: the pace learned from it, before the feet are pinned)
        const by = fig.f.base.p.y, gaitOn = this.name === 'gait' || GAIT_LIKE[this.name] === 1;
        // (round 28) a captured walk's or run's feet are down while the capture has them down (below)
        const capW = gaitOn && this.name === 'gait' && MOCAP_ON && fig.gaitFam && fig.mocap !== false ? mocapWeight(this.arg) : 0;
        const S0 = !gaitOn ? 1 : mix(0.62, 0.4, c01(this.arg.run || 0));
        let low = 0, hl = 0, hr = 0;
        for (let k = 0; k < 2; k++) {      // (no arrays or strings made: this runs for every figure every frame)
            const S = k ? 'R' : 'L', own = k ? ownR : ownL, sg = k ? -1 : 1;
            if (!own) continue;
            const F = this.foot[S], ft = k ? fig.f.ftR : fig.f.ftL, ankle = fig.dims.leg[sg].ankle;
            // is this foot carrying weight?
            let stance = true, u = 0;
            if (gaitOn) { const cl = this.arg.phase - PI / 2 + (sg > 0 ? 0 : PI); u = cl / TAU - Math.floor(cl / TAU); stance = u < S0 - 0.06 && !this.arg.spot ? true : this.arg.spot ? u < 0.5 : false; }
            // (round 28) a captured walk or run: the foot is down while the capture has it down (its ankle within a few cm of
            // the sole's height; it comes up again a little higher, so a foot rolling onto its toes does not flicker)
            if (capW > 0.5 && !this.arg.spot) {
                const lift0 = ft.p.y - by - ankle - this.drop;      // (the pelvis lowered for a slope is not the foot rising)
                // (measured against the lowest this foot has been lately: a run's foot lands with the ankle higher than a walk's)
                F.lo = F.lo === undefined ? lift0 : Math.min(F.lo + dt * 0.06, lift0);
                // (round 31) and the highest lately: a slow walk's foot hardly comes up, so the heights that mean "down" and
                // "lifting" are a share of its own swing (it was never seen to lift, was let go by distance and glided)
                F.hi = F.hi === undefined ? lift0 : Math.max(F.hi - dt * 0.12, lift0);
                const PL = globalThis.__NH_PLANT || PLANT, sw = Math.max(0.02, F.hi - F.lo);
                if (PL !== 'phase') stance = F.lock ? lift0 < F.lo + Math.min(PL[1], sw * 0.4) && (ft.p.x - F.x) ** 2 + (ft.p.z - F.z) ** 2 < PL[2] * PL[2] : lift0 < F.lo + Math.min(PL[0], sw * 0.2);
                if (F.lock) this.holdMax = Math.max(this.holdMax || 0, Math.hypot(ft.p.x - F.x, ft.p.z - F.z));      // (for the tests)
            }
            let x = ft.p.x, z = ft.p.z;
            if (stance && !F.lock) { F.lock = true; F.x = x; F.z = z; F.yaw = fig.yaw; F.w = 0; }
            if (!stance && F.lock) F.lock = false;
            // standing: a foot left too far behind the body, or turned too far from it, takes a step
            if (F.lock && !gaitOn) {
                const off = Math.hypot(F.x - x, F.z - z), turn = Math.abs(wrap(fig.yaw - F.yaw));
                const other = this.foot[S === 'L' ? 'R' : 'L'];
                if ((off > 0.16 || turn > 0.55) && F.step <= 0 && other.step <= 0) { F.step = 1; F.sx = F.x; F.sz = F.z; }
                if (F.step > 0) {
                    F.step -= dt / 0.28;
                    const k = ss(1 - Math.max(0, F.step));
                    F.x = F.sx + (x - F.sx) * k; F.z = F.sz + (z - F.sz) * k;
                    if (F.step <= 0) { F.x = x; F.z = z; F.yaw = fig.yaw; }
                }
            }
            F.w += ((F.lock ? 1 : 0) - F.w) * Math.min(1, dt * (F.lock ? 30 : 12));
            if (F.w > 0.01) { x += (F.x - x) * F.w; z += (F.z - z) * F.w; }
            // the ground there, and how it slopes
            let lift = Math.max(0, ft.p.y - by - ankle) + (F.step > 0 ? sin((1 - F.step) * PI) * 0.05 : 0);
            // (round 31) a foot swinging through is lifted clear of the ground: a slow walk's captured swing is damped so
            // far that the foot skimmed along the pavement (people_motion: 25 to 30 cm "slides" at 0.8 m/s)
            if (gaitOn && !F.lock && !this.arg.spot && this.vel > 0.3) { const sw = (u - S0) / (1 - S0); if (sw > 0 && sw < 1) { const c = 0.045 * Math.sqrt(sin(PI * sw)) * c01(this.vel / 0.6); if (c > lift) lift = c; } }
            const gy = ground(x, z, by + 0.6);
            const ty = gy + ankle + lift;
            if (sg > 0) hl = gy; else hr = gy;
            low = Math.min(low, ty - ft.p.y);
            if (Math.abs(ty - ft.p.y) < 0.004 && F.w < 0.01) continue;      // level ground, a free foot: nothing to do
            const gx = ground(x + 0.11, z, gy + 0.3) - ground(x - 0.11, z, gy + 0.3), gz = ground(x, z + 0.11, gy + 0.3) - ground(x, z - 0.11, gy + 0.3);
            _n.set(-gx / 0.22, 1, -gz / 0.22).normalize();
            if (_n.y < 0.75) _n.set(0, 1, 0);                             // a kerb's edge is not a slope
            F.q.copy(ft.q).premultiply(_q.setFromUnitVectors(_up, _n));
            if (F.w > 0.01) F.q.premultiply(_q2.setFromAxisAngle(_up, wrap(F.yaw - fig.yaw) * F.w));
            F.t.set(x, ty, z);
            fig.setIK(S === 'L' ? 'footL' : 'footR', F.t, 1, null, F.q);
            fig.ik[S === 'L' ? 'footL' : 'footR'].auto = true;
        }
        // the pelvis comes down to the lower foot and leans to the higher one
        this.drop += (Math.max(-0.3, low) - this.drop) * Math.min(1, dt * 10);
        this.tilt += (Math.max(-0.14, Math.min(0.14, (hl - hr) * 0.5)) - this.tilt) * Math.min(1, dt * 8);
        void _v2;
    }
}

// ================================================================== more clips (round 10)
// Idle variants, phone calls and texting, a bench (sit down, sit, stand up), leaning on a
// wall or a railing, three dances, carrying bags or a box, two more strokes in the water,
// cowering and fleeing, a fight (stance, guard, jab, cross, hook, kick, block, a blow
// taken), and getting into and out of very low and very tall vehicles (CAR_MOVES, laid
// over carseq.js's ducking). A looping clip is periodic in its length (CLIP_INFO: len in
// seconds, loop, layer), so it plays for minutes without a jump; a one-shot begins and
// ends on the pose it is played from (standing, the bench, the guard, the fight stance).
// people.js picks among them: IDLE_VARIANTS, DANCES, COWERS, FLEES, FIGHT_STRIKES.
// Nothing here allocates while playing (the keyframe tables are made once, here).

const cyc = (t, L) => TAU * t / L;                     // radians through a loop of L seconds
const frac = (v) => v - Math.floor(v);
// a window over a loop's 0..1: up at a, down at b, e the ease (0 at both ends of the loop)
const win = (u, a, b, e) => ss((u - a) / e) * (1 - ss((u - b) / e));
// keyframes [u0, v0, u1, v1, ...], eased from one to the next (u from 0 to 1)
const kf = (u, K) => { for (let i = 2; i < K.length; i += 2) if (u <= K[i]) { const a = K[i - 2]; return mix(K[i - 1], K[i + 1], ss((u - a) / (K[i] - a))); } return K[K.length - 1]; };
// soles level with the ground for the hips, knees and pelvis as they are (toe > 0: up on the toes)
const flatFeet = (o, toe = 0) => { o[P.LA] = o[P.LHP] - o[P.LK] - o[P.PITCH] + toe; o[P.RA] = o[P.RHP] - o[P.RK] - o[P.PITCH] + toe; };
const side = (f) => ((Math.floor(f.seed * 7) & 1) ? 1 : -1);      // a person's own side (folds the arms, looks back over)
const _tmp2 = new Float32Array(P.N);

// standing at rest as stand() does, but repeating exactly every L seconds (amt: how far the weight goes over)
let _br = 0, _sh = 0;
function rest(o, t, f, L, amt = 1) {
    o.fill(0);
    const g = f.look.gait || {}, w = cyc(t, L), st = g.stoop || 0;
    const br = sin(w * Math.max(1, Math.round(L / 4.6)) + f.seed);
    const s0 = sin(w + f.seed * 2), sh = s0 * (1.6 - 0.6 * s0 * s0) * amt;
    o[P.SP] = 0.03 + st + br * 0.016; o[P.Y] = -0.012 - br * 0.003 - Math.abs(sh) * 0.006;
    o[P.X] = sh * 0.03; o[P.ROLL] = sh * 0.045; o[P.SR] = -sh * 0.06; o[P.YAW] = sh * 0.03; o[P.SY] = -sh * 0.03;
    o[P.LHR] = 0.045 - sh * 0.04; o[P.RHR] = 0.045 + sh * 0.04;
    o[P.LK] = 0.05 + Math.max(0, -sh) * 0.22; o[P.RK] = 0.05 + Math.max(0, sh) * 0.22;
    o[P.LHP] = o[P.LK] * 0.52; o[P.RHP] = o[P.RK] * 0.52; o[P.LA] = -o[P.LK] * 0.48; o[P.RA] = -o[P.RK] * 0.48;
    o[P.LHT] = 0.1; o[P.RHT] = 0.1;
    o[P.LSR] = 0.07 + br * 0.012; o[P.RSR] = 0.07 + br * 0.012; o[P.LE] = 0.2 + sh * 0.03; o[P.RE] = 0.2 - sh * 0.03; o[P.LSP] = -0.02 + st * 0.4; o[P.RSP] = -0.02 + st * 0.4;
    o[P.LST] = -0.12; o[P.RST] = -0.12;
    o[P.HP] = -st * 0.7 + sin(w * 2 + f.seed) * 0.03; o[P.HR] = sh * 0.02;
    _br = br; _sh = sh;
}

// ------------------------------------------------------------------ idle variants (whole body, looping)
// the weight right over from one foot to the other, the hip out, the arms swinging after it
function idleShift(o, t, f) {
    const L = 6, w = cyc(t, L);
    rest(o, t, f, L, 1.5);
    o[P.X] += _sh * 0.015; o[P.SR] -= _sh * 0.03; o[P.HR] -= _sh * 0.05;
    o[P.LSP] += sin(w - 0.7 + f.seed * 2) * 0.05; o[P.RSP] -= sin(w - 0.7 + f.seed * 2) * 0.05;
    o[P.LSR] += Math.max(0, _sh) * 0.05; o[P.RSR] += Math.max(0, -_sh) * 0.05;
    o[P.HY] = sin(w + 1.3 + f.seed) * 0.18;
}
// arms folded across the chest (which arm on top is the person's own), the head going round slowly
function idleFold(o, t, f) {
    const L = 8, w = cyc(t, L), s = side(f);
    rest(o, t, f, L, 0.8);
    o[P.LSP] = 0.5 + _br * 0.02; o[P.LE] = s > 0 ? 1.9 : 1.78; o[P.LSR] = -0.25; o[P.LST] = -0.5;
    o[P.RSP] = 0.5 + _br * 0.02; o[P.RE] = s > 0 ? 1.76 : 1.9; o[P.RSR] = -0.2; o[P.RST] = -0.5;
    o[P.LGRIP] = 0.3; o[P.RGRIP] = 0.3;
    o[P.HY] = sin(w + f.seed) * 0.16; o[P.HP] += -0.05 + Math.max(0, sin(w * 2 + f.seed * 3)) * 0.06; o[P.SP] -= 0.02;
}
// hands in the front pockets, shoulders a little up, rocking from heels to toes now and then
function idlePockets(o, t, f) {
    const L = 7, w = cyc(t, L), u = frac(t / L), rk = win(u, 0.55, 0.85, 0.08) * sin(w * 6);
    rest(o, t, f, L, 0.8);
    o[P.LSP] = -0.16; o[P.RSP] = -0.16; o[P.LSR] = 0.2 + _br * 0.02; o[P.RSR] = 0.2 + _br * 0.02; o[P.LE] = 0.95; o[P.RE] = 0.95; o[P.LST] = -0.2; o[P.RST] = -0.2;
    o[P.LGRIP] = 0.25; o[P.RGRIP] = 0.25;
    o[P.PITCH] = rk * 0.025; o[P.LA] += rk * 0.08 - o[P.PITCH]; o[P.RA] += rk * 0.08 - o[P.PITCH];
    o[P.HP] += 0.05; o[P.HY] = sin(w + f.seed) * 0.25;
}
// a look at the watch on the left wrist, then about, a foot tapping
function idleWatch(o, t, f) {
    const L = 7, w = cyc(t, L), u = frac(t / L), k = win(u, 0.12, 0.42, 0.08), tap = win(u, 0.55, 0.9, 0.05);
    rest(o, t, f, L, 0.7);
    o[P.LSP] = -0.02 + 0.62 * k; o[P.LE] = 0.2 + 1.7 * k; o[P.LST] = -0.12 - 0.28 * k; o[P.LSR] = 0.07 + 0.08 * k;
    o[P.HP] += 0.42 * k; o[P.HY] = 0.15 * k + sin(w * 2 + f.seed) * 0.25 * (1 - k); o[P.SY] += 0.06 * k; o[P.SP] += 0.04 * k;
    o[P.RA] += Math.max(0, sin(w * 14)) * 0.14 * tap; o[P.BROW] = -0.2 * k;
}
// arms up and a stretch with a yawn, a bend to each side, then the neck rolled
function idleStretch(o, t, f) {
    const L = 8, w = cyc(t, L), u = frac(t / L), s = win(u, 0.1, 0.38, 0.1), nr = win(u, 0.58, 0.78, 0.06);
    rest(o, t, f, L, 0.6);
    o[P.LSR] += 2.5 * s; o[P.RSR] += 2.5 * s; o[P.LE] += 0.1 * s; o[P.RE] += 0.1 * s; o[P.LST] -= 0.18 * s; o[P.RST] -= 0.18 * s; o[P.LSP] += 0.22 * s; o[P.RSP] += 0.22 * s;
    o[P.LGRIP] = 0.4 * s; o[P.RGRIP] = 0.4 * s;
    o[P.SP] -= 0.2 * s; o[P.HP] -= 0.28 * s; o[P.PITCH] -= 0.04 * s; o[P.SR] += 0.16 * s * sin(w * 4);
    o[P.Y] += 0.015 * s; flatFeet(o, 0.12 * s);
    o[P.MOUTH] = 0.75 * s * bump(u, 0.24, 0.1); o[P.BLINK] = 0.85 * s;
    o[P.HR] += 0.28 * nr * sin(w * 10); o[P.HP] += 0.12 * nr * cos(w * 10);
}

// ------------------------------------------------------------------ phone (upper body, looping)
// a call: the phone at the ear, the free hand talking, the head nodding, the body turning a little
function phoneTalk(o, t, f) {
    const L = 6, w = cyc(t, L), g = sin(w * 3 + f.seed), g2 = sin(w * 5 + f.seed * 1.7);
    o[P.RSP] = 0.75; o[P.RSR] = 0.55; o[P.RE] = 2.45; o[P.RST] = -0.6; o[P.RGRIP] = 0.6;
    o[P.LSP] = 0.2 + 0.35 * Math.max(0, g); o[P.LE] = 0.45 + 0.75 * Math.max(0, g) + 0.12 * g2; o[P.LSR] = 0.12 + 0.08 * g2; o[P.LST] = 0.35 * Math.max(0, g) - 0.1; o[P.LGRIP] = 0.2;
    o[P.SP] = 0.04; o[P.SY] = sin(w + f.seed) * 0.1; o[P.SR] = -0.03;
    o[P.HR] = -0.16; o[P.HY] = sin(w + f.seed) * 0.18 - 0.1; o[P.HP] = sin(w * 4 + f.seed) * 0.05 + 0.04;
    o[P.MOUTH] = 0.1 + 0.42 * Math.max(0, sin(w * 10) * sin(w + 1)); o[P.PURSE] = 0.3 * Math.max(0, sin(w * 3 + f.seed)); o[P.BROW] = 0.25 * g; o[P.SMILE] = 0.1 + 0.2 * Math.max(0, sin(w + f.seed));
}
// texting: both hands at the phone, the head down, thumbs going, a glance up now and then
function phoneText(o, t, f) {
    const L = 5, w = cyc(t, L), u = frac(t / L), up = bump(u, 0.72, 0.09);
    o[P.RSP] = 0.52; o[P.RE] = 1.8; o[P.RSR] = -0.1; o[P.RST] = -0.5; o[P.LSP] = 0.52; o[P.LE] = 1.72; o[P.LSR] = -0.12; o[P.LST] = -0.5;
    o[P.RGRIP] = 0.45 + 0.15 * sin(w * 45); o[P.LGRIP] = 0.45 + 0.1 * sin(w * 38 + 1);
    o[P.SP] = 0.13 - 0.05 * up; o[P.HP] = 0.58 - 0.6 * up + sin(w * 2 + f.seed) * 0.03; o[P.HY] = up * sin(f.seed) * 0.3;
    o[P.SMILE] = 0.35 * bump(u, 0.35, 0.1); o[P.MOUTH] = 0.06;
}

// ------------------------------------------------------------------ carrying (upper body, looping)
// a shopping bag in each hand: arms straight and a little out from the bags, swaying with their weight
function carryBags(o, t, f) {
    const L = 1.2, w = cyc(t, L), s = sin(w + f.seed);
    o[P.LSP] = 0.02 + 0.07 * s; o[P.RSP] = 0.02 - 0.07 * s; o[P.LSR] = 0.24 + 0.02 * cos(w); o[P.RSR] = 0.24 - 0.02 * cos(w);
    o[P.LE] = 0.1; o[P.RE] = 0.1; o[P.LST] = -0.05; o[P.RST] = -0.05; o[P.LGRIP] = 1; o[P.RGRIP] = 1;
    o[P.SP] = 0.03; o[P.SY] = -0.03 * s; o[P.HP] = 0.02;
}
// a box held in front with both hands, leaning back against its weight, looking over it
function carryBox(o, t, f) {
    const L = 4, w = cyc(t, L), b = sin(w * 3 + f.seed);
    o[P.LSP] = 0.5 + 0.02 * b; o[P.RSP] = 0.5 + 0.02 * b; o[P.LE] = 1.2; o[P.RE] = 1.2; o[P.LSR] = 0.18; o[P.RSR] = 0.18; o[P.LST] = -0.1; o[P.RST] = -0.1;
    o[P.LGRIP] = 0.8; o[P.RGRIP] = 0.8;
    o[P.SP] = -0.07 + 0.01 * sin(w); o[P.SR] = 0.02 * sin(w); o[P.HP] = 0.12 + 0.03 * sin(w * 2); o[P.BROW] = -0.15; o[P.MOUTH] = 0.08;
}

// ------------------------------------------------------------------ a bench or a ledge (whole body)
// sitting a while: hands on the thighs, forward onto the elbows for a time, a foot out and tapping
function benchSit(o, t, f) {
    o.fill(0);
    const L = 10, w = cyc(t, L), u = frac(t / L), br = sin(w * 2 + f.seed), fw = win(u, 0.3, 0.62, 0.08), ft = win(u, 0.7, 0.95, 0.06);
    o[P.Y] = -BODY.hip * (f.look.height || 1) + 0.1; o[P.X] = sin(w + f.seed) * 0.012; o[P.ROLL] = sin(w + f.seed) * 0.03;
    o[P.PITCH] = -0.14 + fw * 0.2; o[P.SP] = 0.05 + br * 0.014 + fw * 0.4; o[P.SR] = -sin(w + f.seed) * 0.03;
    o[P.HP] = 0.08 - fw * 0.42 + sin(w * 3 + f.seed) * 0.03; o[P.HY] = sin(w * 2 + f.seed) * 0.25;
    o[P.LHP] = 1.42 + o[P.PITCH] - ft * 0.25; o[P.RHP] = 1.42 + o[P.PITCH]; o[P.LK] = 1.42 - ft * 0.4; o[P.RK] = 1.42; o[P.LHR] = 0.12; o[P.RHR] = 0.12;
    flatFeet(o); o[P.RA] += Math.max(0, sin(w * 25)) * 0.12 * ft;
    o[P.LSP] = 0.35 + fw * 0.35; o[P.RSP] = 0.35 + fw * 0.35; o[P.LE] = 0.9 + fw * 0.55; o[P.RE] = 0.9 + fw * 0.55;
    o[P.LSR] = 0.1; o[P.RSR] = 0.1; o[P.LST] = -0.25 - fw * 0.2; o[P.RST] = -0.25 - fw * 0.2; o[P.LGRIP] = 0.2 + fw * 0.3; o[P.RGRIP] = 0.2 + fw * 0.3;
}
// from standing in front of the seat (a.seatH: the seat over the feet, the figure placed at the
// seat as people.js places sitters) down onto it: a look back at it, the hands reaching back
function benchSitDown(o, t, f, a = {}) {
    const H = a.seatH ?? 0.47, u = ss(c01((t - 0.15) / 1.0)), g = sin(c01(t / 0.6) * PI), s = _tmp2;
    rest(o, 0, f, 8, 0.6); o[P.Y] -= H; o[P.Z] += 0.25;
    benchSit(s, 0, f);
    for (let i = 0; i < P.N; i++) o[i] += (s[i] - o[i]) * u;
    const b = sin(u * PI);
    o[P.SP] += 0.5 * b; o[P.Z] -= 0.04 * b; o[P.LSP] -= 0.55 * b; o[P.RSP] -= 0.55 * b; o[P.LSR] += 0.2 * b; o[P.RSR] += 0.2 * b; o[P.HP] -= 0.25 * b;
    o[P.HY] += 0.55 * g * side(f); o[P.SY] += 0.2 * g * side(f);
}
// up off the seat: forward over the feet, hands pushing on the knees, then up straight
function benchStandUp(o, t, f, a = {}) {
    const H = a.seatH ?? 0.47, u = ss(c01(t / 1.0)), s = _tmp2;
    benchSit(o, 0, f);
    rest(s, 0, f, 8, 0.6); s[P.Y] -= H; s[P.Z] += 0.25;
    for (let i = 0; i < P.N; i++) o[i] += (s[i] - o[i]) * u;
    const b = sin(u * PI);
    o[P.SP] += 0.6 * b; o[P.PITCH] += 0.12 * b; o[P.LSP] += 0.45 * b; o[P.RSP] += 0.45 * b; o[P.LE] += 0.2 * b; o[P.RE] += 0.2 * b; o[P.HP] -= 0.3 * b;
    o[P.LGRIP] += 0.4 * b; o[P.RGRIP] += 0.4 * b;
}

// ------------------------------------------------------------------ leaning (whole body, looping)
// back against a wall, one foot up flat on it behind, arms folded or in the pockets (the
// figure stands a quarter of a metre out from the wall, facing away from it)
function leanWall(o, t, f) {
    o.fill(0);
    const L = 9, w = cyc(t, L), br = sin(w * 2 + f.seed), s = side(f);
    o[P.PITCH] = -0.08; o[P.Z] = -0.05; o[P.Y] = -0.03 - br * 0.003; o[P.X] = sin(w + f.seed) * 0.01; o[P.ROLL] = 0.03;
    o[P.SP] = -0.05 + br * 0.014; o[P.SR] = -0.03;
    o[P.LHP] = 0.0; o[P.LK] = 0.1; o[P.LHR] = 0.06; o[P.LHT] = 0.1;
    o[P.RHP] = 0.52; o[P.RK] = 1.55 + sin(w * 2) * 0.03; o[P.RHR] = 0.1; o[P.RHT] = 0.25;
    flatFeet(o); o[P.RA] += 1.0;                                            // the raised sole against the wall
    if (s > 0) { o[P.LSP] = 0.5; o[P.LE] = 1.9; o[P.LSR] = -0.25; o[P.LST] = -0.5; o[P.RSP] = 0.5; o[P.RE] = 1.76; o[P.RSR] = -0.2; o[P.RST] = -0.5; }
    else { o[P.LSP] = -0.16; o[P.RSP] = -0.16; o[P.LSR] = 0.2; o[P.RSR] = 0.2; o[P.LE] = 0.95; o[P.RE] = 0.95; o[P.LST] = -0.2; o[P.RST] = -0.2; }
    o[P.LSP] += br * 0.015; o[P.RSP] += br * 0.015; o[P.LGRIP] = 0.3; o[P.RGRIP] = 0.3;
    o[P.HY] = sin(w + f.seed) * 0.35; o[P.HP] = 0.02 + sin(w * 3 + f.seed) * 0.04; o[P.HR] = 0.04;
}
// forearms on a railing in front (about chest height), one foot crossed behind the other
function leanRail(o, t, f) {
    o.fill(0);
    const L = 9, w = cyc(t, L), br = sin(w * 2 + f.seed), sh = sin(w + f.seed);
    o[P.PITCH] = 0.22; o[P.Y] = -0.03 - br * 0.003; o[P.X] = sh * 0.02; o[P.ROLL] = sh * 0.035; o[P.SR] = -sh * 0.05;
    o[P.SP] = 0.45 + br * 0.012; o[P.HP] = -0.45 + sin(w * 3 + f.seed) * 0.04; o[P.HY] = sin(w * 2 + f.seed) * 0.3;
    o[P.LHP] = 0.15; o[P.LK] = 0.05 + Math.max(0, -sh) * 0.1; o[P.LHR] = 0.05;
    o[P.RHP] = 0.2; o[P.RK] = 0.5; o[P.RHR] = -0.14; o[P.RHT] = -0.1;
    flatFeet(o); o[P.RA] += 0.7;                                            // the crossed foot on its toes
    o[P.LSP] = 1.05 + br * 0.01; o[P.RSP] = 1.05 + br * 0.01; o[P.LE] = 1.35; o[P.RE] = 1.35; o[P.LSR] = 0.25; o[P.RSR] = 0.25; o[P.LST] = -0.4; o[P.RST] = -0.4;
    o[P.LGRIP] = 0.3; o[P.RGRIP] = 0.35;
}

// ------------------------------------------------------------------ dancing (whole body, looping: 8 beats at 120 a minute)
const BEAT_L = 4;
// the club two-step: a step out to one side and the other foot brought in, knees on the beat, fists pumping
function danceStep(o, t, f) {
    o.fill(0);
    const w = cyc(t, BEAT_L), kb = 0.5 - 0.5 * cos(w * 8), s = sin(w * 2), p4 = sin(w * 4);
    o[P.X] = 0.06 * s; o[P.ROLL] = 0.07 * s; o[P.SR] = -0.1 * s; o[P.YAW] = 0.08 * sin(w * 2 + 0.6); o[P.SY] = 0.15 * p4;
    o[P.Y] = -0.03 - 0.035 * kb; o[P.PITCH] = 0.05;
    o[P.LK] = 0.18 + 0.18 * kb + 0.3 * Math.max(0, -s); o[P.RK] = 0.18 + 0.18 * kb + 0.3 * Math.max(0, s);
    o[P.LHP] = o[P.LK] * 0.52 + 0.05; o[P.RHP] = o[P.RK] * 0.52 + 0.05; o[P.LHR] = 0.08 + 0.06 * Math.max(0, s); o[P.RHR] = 0.08 + 0.06 * Math.max(0, -s);
    flatFeet(o); o[P.LA] += 0.25 * Math.max(0, -s); o[P.RA] += 0.25 * Math.max(0, s);
    o[P.LSP] = 0.4 + 0.22 * p4; o[P.RSP] = 0.4 - 0.22 * p4; o[P.LE] = 1.5; o[P.RE] = 1.5; o[P.LSR] = 0.2; o[P.RSR] = 0.2; o[P.LGRIP] = 0.7; o[P.RGRIP] = 0.7;
    o[P.SP] = 0.1 + 0.03 * kb; o[P.HP] = 0.05 + 0.08 * kb; o[P.HR] = -0.05 * s; o[P.SMILE] = 0.45; o[P.MOUTH] = 0.1;
}
// both arms up, hands going on the beat, chest up and looking up, a bounce in the knees
function danceArms(o, t, f) {
    o.fill(0);
    const w = cyc(t, BEAT_L), kb = 0.5 - 0.5 * cos(w * 8), s = sin(w * 2), p4 = sin(w * 4 + f.seed);
    o[P.X] = 0.03 * s; o[P.ROLL] = 0.05 * s; o[P.SR] = -0.06 * s; o[P.Y] = -0.03 - 0.05 * kb;
    o[P.LK] = 0.15 + 0.25 * kb; o[P.RK] = 0.15 + 0.25 * kb; o[P.LHP] = o[P.LK] * 0.52; o[P.RHP] = o[P.RK] * 0.52; o[P.LHR] = 0.1; o[P.RHR] = 0.1;
    flatFeet(o);
    o[P.LSR] = 2.4 + 0.2 * p4; o[P.RSR] = 2.4 - 0.2 * p4; o[P.LSP] = 0.3; o[P.RSP] = 0.3; o[P.LE] = 0.55 + 0.3 * Math.max(0, sin(w * 8)); o[P.RE] = 0.55 + 0.3 * Math.max(0, -sin(w * 8));
    o[P.LST] = 0.3 * sin(w * 8); o[P.RST] = -0.3 * sin(w * 8); o[P.LGRIP] = 0.3; o[P.RGRIP] = 0.3;
    o[P.SP] = -0.08 + 0.04 * kb; o[P.HP] = -0.18 + 0.1 * kb; o[P.HY] = 0.15 * sin(w + f.seed); o[P.MOUTH] = 0.35; o[P.SMILE] = 0.6; o[P.BROW] = 0.4;
}
// a slow sway of the hips round in a circle, the arms loose, the head tilting with it
function danceSway(o, t, f) {
    o.fill(0);
    const w = cyc(t, BEAT_L), s = sin(w * 2), c = cos(w * 2), kb = 0.5 - 0.5 * cos(w * 4);
    o[P.X] = 0.06 * s; o[P.Z] = 0.03 * c; o[P.ROLL] = 0.12 * s; o[P.SR] = -0.16 * s; o[P.YAW] = 0.1 * c; o[P.SY] = -0.08 * c; o[P.PITCH] = 0.04 * c;
    o[P.Y] = -0.03 - 0.02 * kb - 0.01 * Math.abs(s);
    o[P.LK] = 0.12 + 0.25 * Math.max(0, -s); o[P.RK] = 0.12 + 0.25 * Math.max(0, s); o[P.LHP] = o[P.LK] * 0.52; o[P.RHP] = o[P.RK] * 0.52;
    o[P.LHR] = 0.07 - 0.04 * s; o[P.RHR] = 0.07 + 0.04 * s; flatFeet(o);
    o[P.LSR] = 0.3 + 0.15 * s; o[P.RSR] = 0.3 - 0.15 * s; o[P.LSP] = 0.25 + 0.1 * c; o[P.RSP] = 0.25 - 0.1 * c; o[P.LE] = 0.8 + 0.2 * kb; o[P.RE] = 0.8 + 0.2 * kb;
    o[P.LGRIP] = 0.2; o[P.RGRIP] = 0.2;
    o[P.SP] = 0.03; o[P.HR] = 0.1 * sin(w * 2 + 0.5); o[P.HP] = 0.04; o[P.BLINK] = 0.3; o[P.SMILE] = 0.5;
}

// ------------------------------------------------------------------ in the water (whole body, looping)
// breaststroke: pull out and round, hands together under the chin, shoot forward, the frog kick, glide
const BR_LSP = [0, 2.9, 0.3, 2.1, 0.45, 1.4, 0.62, 2.9, 1, 2.9], BR_LSR = [0, 0.25, 0.3, 1.1, 0.45, 0.45, 0.62, 0.25, 1, 0.25], BR_LE = [0, 0.1, 0.3, 1.3, 0.45, 2.2, 0.62, 0.1, 1, 0.1];
const BR_HIP = [0, 0, 0.4, 0, 0.55, 0.75, 0.68, 0.05, 1, 0], BR_KNEE = [0, 0.1, 0.4, 0.2, 0.55, 2.0, 0.68, 0.1, 1, 0.1], BR_HR = [0, 0.05, 0.4, 0.12, 0.55, 0.35, 0.65, 0.45, 0.72, 0.05, 1, 0.05];
const BR_ANK = [0, 0.8, 0.4, 0.5, 0.55, -0.4, 0.68, 0.2, 0.75, 0.8, 1, 0.8], BR_HEAD = [0, -0.75, 0.3, -1.0, 0.45, -1.2, 0.62, -0.75, 1, -0.75];
function breaststroke(o, t, f) {
    o.fill(0);
    const u = frac(t / 1.5), b = bump(u, 0.42, 0.22);
    o[P.PITCH] = 1.2 - 0.25 * b; o[P.Y] = -0.22 + 0.07 * b; o[P.SP] = -0.1 * b; o[P.HP] = kf(u, BR_HEAD);
    o[P.LSP] = kf(u, BR_LSP); o[P.RSP] = o[P.LSP]; o[P.LSR] = kf(u, BR_LSR); o[P.RSR] = o[P.LSR]; o[P.LE] = kf(u, BR_LE); o[P.RE] = o[P.LE];
    o[P.LST] = -0.3 * b; o[P.RST] = -0.3 * b; o[P.LGRIP] = 0.15; o[P.RGRIP] = 0.15;
    o[P.LHP] = kf(u, BR_HIP); o[P.RHP] = o[P.LHP]; o[P.LK] = kf(u, BR_KNEE); o[P.RK] = o[P.LK]; o[P.LHR] = kf(u, BR_HR); o[P.RHR] = o[P.LHR]; o[P.LA] = kf(u, BR_ANK); o[P.RA] = o[P.LA];
    o[P.MOUTH] = 0.7 * b; o[P.BLINK] = 0.3 * (1 - b);
}
// treading water: upright, hands sculling out and in, the legs beating in turn, bobbing
function tread(o, t, f) {
    o.fill(0);
    const w = cyc(t, 2), s2 = sin(w * 2), c2 = cos(w * 2), c1 = cos(w + f.seed);
    o[P.PITCH] = 0.08; o[P.Y] = -0.04 + 0.025 * s2; o[P.SP] = 0.05; o[P.HP] = -0.15 + 0.03 * s2; o[P.HY] = 0.2 * sin(w + f.seed);
    o[P.LSP] = 0.5; o[P.RSP] = 0.5; o[P.LSR] = 0.75 + 0.3 * s2; o[P.RSR] = 0.75 + 0.3 * s2; o[P.LE] = 0.9; o[P.RE] = 0.9; o[P.LST] = 0.4 * c2; o[P.RST] = 0.4 * c2;
    o[P.LHP] = 0.6 + 0.25 * sin(w * 2); o[P.RHP] = 0.6 - 0.25 * sin(w * 2); o[P.LK] = 1.2 + 0.4 * c2; o[P.RK] = 1.2 - 0.4 * c2;
    o[P.LHR] = 0.35 + 0.15 * c2; o[P.RHR] = 0.35 - 0.15 * c2; o[P.LA] = 0.3; o[P.RA] = 0.3;
    o[P.MOUTH] = 0.15 + 0.1 * Math.max(0, c1); o[P.BROW] = 0.15;
}

// ------------------------------------------------------------------ cowering (whole body, looping)
// down low on the heels, arms over the head, shaking, rocking, a frightened look up now and then
function cowerTremble(o, t, f) {
    o.fill(0);
    const L = 3, w = cyc(t, L), u = frac(t / L), sh = sin(w * 51) * 0.6 + sin(w * 37 + 1) * 0.4, pk = win(u, 0.55, 0.8, 0.08), rk = sin(w * 2);
    o[P.Y] = -0.46; o[P.PITCH] = 0.38 + 0.04 * rk; o[P.Z] = 0.02 * rk; o[P.X] = 0.01 * sh;
    o[P.SP] = 0.8 + 0.02 * sh - 0.35 * pk; o[P.HP] = 0.45 - 0.55 * pk; o[P.HY] = 0.35 * pk * sin(w * 2 + f.seed);
    o[P.LHP] = 1.35 + 0.04 * rk; o[P.RHP] = 1.35 + 0.04 * rk; o[P.LK] = 2.2; o[P.RK] = 2.2; o[P.LHR] = 0.18; o[P.RHR] = 0.18; flatFeet(o, 0.25);
    o[P.LSP] = 2.5 + 0.03 * sh - 0.3 * pk; o[P.RSP] = 2.5 - 0.03 * sh - 0.3 * pk; o[P.LSR] = 0.45; o[P.RSR] = 0.45; o[P.LE] = 2.2 + 0.02 * sh; o[P.RE] = 2.2 - 0.02 * sh;
    o[P.LGRIP] = 0.6; o[P.RGRIP] = 0.6;
    o[P.BROW] = 1; o[P.MOUTH] = 0.45 + 0.15 * pk; o[P.BLINK] = 0.8 * (1 - pk); o[P.PAIN] = 0.35;
}
// on both knees, folded over them, hands clasped over the back of the head, trembling
function cowerKneel(o, t, f) {
    o.fill(0);
    const L = 2.4, w = cyc(t, L), sh = sin(w * 41) * 0.6 + sin(w * 29 + 2) * 0.4, br = sin(w * 3);
    const h = f.look.height || 1;
    o[P.Y] = -(BODY.hip - 0.27) * h + br * 0.006; o[P.PITCH] = 0.5; o[P.SP] = 0.85 + br * 0.03 + sh * 0.015; o[P.HP] = 0.45;
    o[P.LHP] = 1.65; o[P.RHP] = 1.65; o[P.LK] = 2.55; o[P.RK] = 2.55; o[P.LHR] = 0.1; o[P.RHR] = 0.1; flatFeet(o, 1.4);
    o[P.LSP] = 2.6 + sh * 0.03; o[P.RSP] = 2.6 - sh * 0.03; o[P.LSR] = 0.35; o[P.RSR] = 0.35; o[P.LE] = 2.35; o[P.RE] = 2.35; o[P.LST] = -0.3; o[P.RST] = -0.3;
    o[P.LGRIP] = 0.5; o[P.RGRIP] = 0.5;
    o[P.BROW] = 1; o[P.MOUTH] = 0.35 + 0.15 * Math.max(0, br); o[P.BLINK] = 1; o[P.PAIN] = 0.4;
}

// ------------------------------------------------------------------ fleeing (whole body over the gait: anim.move(.., { clip }))
// The same arguments as gait (the phase follows the ground covered), with the arms and head their own.
// arms flung up and about, head back, screaming
function fleeFlail(o, t, f, a) {
    gait(o, t, f, a);
    const c = a.phase || 0, s = sin(c), s2 = sin(c * 0.5 + f.seed);
    o[P.LSR] = 1.5 + 0.5 * s + 0.3 * s2; o[P.RSR] = 1.5 - 0.5 * s - 0.3 * s2; o[P.LSP] = 0.6 + 0.6 * sin(c + 1); o[P.RSP] = 0.6 - 0.6 * sin(c + 1);
    o[P.LE] = 0.8 + 0.5 * sin(c * 2 + 0.5); o[P.RE] = 0.8 - 0.5 * sin(c * 2 + 0.5); o[P.LST] = 0.3 * s; o[P.RST] = -0.3 * s; o[P.LGRIP] = 0.1; o[P.RGRIP] = 0.1;
    o[P.SP] = Math.min(o[P.SP], 0.12); o[P.HP] = -0.25 + 0.06 * sin(c * 2); o[P.HY] = 0.2 * s2;
    o[P.MOUTH] = 0.95; o[P.BROW] = 1;
}
// running flat out, looking back over the shoulder every fourth stride
function fleeLook(o, t, f, a) {
    gait(o, t, f, a);
    const c = a.phase || 0, k = win(frac(c / (TAU * 4)), 0.3, 0.55, 0.08), sd = side(f);
    o[P.SY] += 0.55 * k * sd; o[P.HY] += 1.0 * k * sd; o[P.HP] -= 0.1 * k; o[P.SP] -= 0.1 * k; o[P.YAW] += 0.1 * k * sd;
    if (sd > 0) { o[P.LSR] += 0.35 * k; o[P.LSP] = Math.max(-0.85, o[P.LSP] - 0.15 * k); } else { o[P.RSR] += 0.35 * k; o[P.RSP] = Math.max(-0.85, o[P.RSP] - 0.15 * k); }
    o[P.MOUTH] = Math.max(o[P.MOUTH], 0.6); o[P.BROW] = 1;
}

// ------------------------------------------------------------------ fighting
// the guard: left fist forward at the chin, right at the cheek, chin down, elbows in (w: the loop's radians)
function guardOf(o, w, f) {
    const s = sin(w * 2 + f.seed) * 0.04;
    o[P.LSP] = 1.15 + s; o[P.LE] = 2.0; o[P.LSR] = 0.15; o[P.LST] = -0.3; o[P.RSP] = 1.0 - s; o[P.RE] = 2.25; o[P.RSR] = 0.2; o[P.RST] = -0.3;
    o[P.LGRIP] = 1; o[P.RGRIP] = 1; o[P.SP] = 0.15 + s * 0.5; o[P.SY] = 0.12; o[P.HP] = 0.15; o[P.HY] = 0.18; o[P.BROW] = -0.6; o[P.MOUTH] = 0.05;
}
// on the balls of the feet, left foot ahead, the right side turned back, bouncing; the guard up
function fightStance(o, t, f) {
    o.fill(0);
    const L = 1.6, w = cyc(t, L), kb = 0.5 - 0.5 * cos(w * 4), sw = sin(w);
    o[P.YAW] = -0.3; o[P.Y] = -0.07 - 0.025 * kb; o[P.PITCH] = 0.06; o[P.X] = 0.02 * sw; o[P.ROLL] = 0.03 * sw;
    o[P.LHP] = 0.38 + 0.03 * kb; o[P.RHP] = -0.18 + 0.03 * kb; o[P.LK] = 0.35 + 0.1 * kb; o[P.RK] = 0.3 + 0.1 * kb; o[P.LHR] = 0.1; o[P.RHR] = 0.12; o[P.RHT] = 0.3;
    flatFeet(o, 0.12);
    guardOf(o, w, f);
}
function guard(o, t, f) { guardOf(o, cyc(t, 1.6), f); }
// strikes: from the guard and back to it (upper body, one-shots)
const GUARD0 = new Float32Array(P.N);
function strikeBase(o, f) { guardOf(GUARD0, 0, f); for (const i of UPPER) o[i] = GUARD0[i]; }
// the lead (left) hand straight out and back
function leadJab(o, t, f) {
    strikeBase(o, f);
    const k = t < 0.11 ? ss(t / 0.11) : 1 - ss((t - 0.11) / 0.24);
    o[P.LSP] += 0.3 * k; o[P.LE] -= 1.85 * k; o[P.LST] -= 0.1 * k; o[P.SY] -= 0.25 * k; o[P.HY] += 0.2 * k; o[P.SP] += 0.05 * k;
}
// the rear (right) hand straight across, the shoulder turned into it
function cross(o, t, f) {
    strikeBase(o, f);
    const k = t < 0.14 ? ss(t / 0.14) : 1 - ss((t - 0.14) / 0.31);
    o[P.RSP] += 0.45 * k; o[P.RE] -= 2.1 * k; o[P.RSR] -= 0.1 * k; o[P.SY] += 0.3 * k; o[P.HY] -= 0.3 * k; o[P.SP] += 0.1 * k; o[P.LE] += 0.2 * k;
    o[P.MOUTH] = 0.05 + 0.3 * k;
}
// a left hook: a little load to the right, then the elbow up and round with the body
function hook(o, t, f) {
    strikeBase(o, f);
    const w = ss(t / 0.12), h = ss((t - 0.12) / 0.15), r = ss((t - 0.3) / 0.25), k = h * (1 - r);
    o[P.SY] += 0.15 * w * (1 - h) - 0.6 * k; o[P.HY] += 0.3 * k;
    o[P.LSP] += 0.15 * k; o[P.LSR] += 1.2 * k; o[P.LE] -= 0.4 * k; o[P.LST] += 0.5 * k; o[P.SR] -= 0.12 * k; o[P.SP] += 0.06 * k;
    o[P.MOUTH] = 0.05 + 0.3 * k;
}
// both forearms up in front of the face, a flinch behind them
function block(o, t, f) {
    strikeBase(o, f);
    const k = ss(t / 0.08) * (1 - ss((t - 0.4) / 0.2));
    o[P.LSP] = mix(o[P.LSP], 1.45, k); o[P.RSP] = mix(o[P.RSP], 1.45, k); o[P.LE] = mix(o[P.LE], 2.45, k); o[P.RE] = mix(o[P.RE], 2.45, k);
    o[P.LSR] = mix(o[P.LSR], 0.28, k); o[P.RSR] = mix(o[P.RSR], 0.28, k); o[P.SP] += 0.15 * k; o[P.HP] += 0.2 * k; o[P.BLINK] = 0.6 * k; o[P.BROW] = mix(-0.6, 0.6, k);
}
// a front kick with the rear (right) leg from the stance: chamber, snap out, back, down (whole body)
const KICK_HIP = [0, 0, 0.25, 1.55, 0.44, 1.7, 0.68, 1.45, 1, 0], KICK_KNEE = [0, 0, 0.25, 1.6, 0.44, -0.05, 0.68, 1.5, 1, 0], KICK_LEAN = [0, 0, 0.25, -0.15, 0.44, -0.3, 0.68, -0.15, 1, 0];
function kick(o, t, f) {
    fightStance(o, 0, f);
    const u = c01(t / 0.8), lean = kf(u, KICK_LEAN), k = sin(u * PI);
    o[P.RHP] += kf(u, KICK_HIP); o[P.RK] = Math.max(0, o[P.RK] + kf(u, KICK_KNEE)); o[P.RA] += 0.5 * bump(u, 0.44, 0.15);
    o[P.PITCH] += lean; o[P.LHP] += lean; o[P.SP] += lean * 0.5; o[P.HP] -= lean * 0.6; o[P.YAW] += 0.25 * k;
    o[P.LK] -= 0.15 * k; o[P.LHP] -= 0.08 * k; o[P.LA] += 0.07 * k; o[P.RHT] = mix(0.3, -0.2, k); o[P.RHR] = mix(0.12, 0, k);      // the knee brought round to the front
    o[P.RSP] -= 0.6 * k; o[P.RE] -= 0.6 * k; o[P.RSR] += 0.2 * k; o[P.BROW] = -0.6 - 0.3 * k; o[P.MOUTH] = 0.05 + 0.3 * bump(u, 0.44, 0.15);
}
// a blow taken: the head snaps back and round, arms fly, a step back, back to the stance (whole body)
function hitReact(o, t, f, a = {}) {
    fightStance(o, 0, f);
    const p = (1 - Math.exp(-t * 22)) * Math.exp(-t * 5.5) * 1.5, sd = a.side || side(f);
    o[P.HP] -= 0.5 * p; o[P.HY] += 0.45 * p * sd; o[P.HR] += 0.2 * p * sd; o[P.SP] -= 0.3 * p; o[P.SR] += 0.15 * p * sd; o[P.SY] += 0.2 * p * sd;
    o[P.PITCH] -= 0.12 * p; o[P.LHP] -= 0.12 * p; o[P.RHP] -= 0.12 * p; o[P.Z] -= 0.09 * p; o[P.Y] -= 0.03 * p; o[P.RK] += 0.25 * p; o[P.RHP] += 0.2 * p;
    o[P.LSR] += 0.5 * p; o[P.RSR] += 0.5 * p; o[P.LE] -= 0.8 * p; o[P.RE] -= 0.8 * p; o[P.LSP] -= 0.4 * p; o[P.RSP] -= 0.4 * p;
    o[P.PAIN] = c01(p * 1.2); o[P.BLINK] = c01(p * 1.5); o[P.MOUTH] = 0.5 * p; o[P.BROW] = mix(-0.6, -1, c01(p));
}

// ------------------------------------------------------------------ in and out of the car: additions to carseq.js's steps
// CAR_MOVES.name(pose, u, s, k): u how far through the step (0..1), s the side of the car the door
// is on (+1 left), k how much of it (0..1: how low the roof, how high the sill). Added to the pose
// after the animator's update, as the sequence's own ducking is.
export const CAR_MOVES = {
    // a sports car: down deep under a low roof, knees bending, the head turned in under it
    inLow(o, u, s, k) { const b = sin(ss(u) * PI) * k; o[P.SP] += 0.35 * b; o[P.PITCH] += 0.12 * b; o[P.HP] += 0.3 * b; o[P.HR] -= s * 0.3 * b; o[P.SR] -= s * 0.15 * b; o[P.LK] += 0.35 * b; o[P.RK] += 0.35 * b; o[P.LHP] += 0.25 * b; o[P.RHP] += 0.25 * b; o[P.Y] -= 0.06 * b; },
    // out of one: head first, folded forward, the trunk turned out
    outLow(o, u, s, k) { const b = sin(ss(u) * PI) * k; o[P.SP] += 0.3 * b; o[P.HP] += 0.25 * b; o[P.HR] += s * 0.2 * b; o[P.SY] += s * 0.2 * b; },
    // a tall SUV or truck: the grab-handle arm up (carseq.js puts the hand on the pillar), a lift as the foot takes the sill
    inHigh(o, u, s, k) { const b = sin(c01(u * 1.4) * PI) * k, g = (1 - ss((u - 0.6) / 0.35)) * k, A = s > 0 ? P.LSP : P.RSP; o[A] = mix(o[A], 1.7, g); o[A + 1] = mix(o[A + 1], 0.35, g); o[A + 3] = mix(o[A + 3], 1.0, g); o[s > 0 ? P.LGRIP : P.RGRIP] = Math.max(o[s > 0 ? P.LGRIP : P.RGRIP], g); o[P.SP] += 0.12 * b; o[P.HP] -= 0.1 * b; o[P.SR] += s * 0.1 * b; },
    // down from one: the hand on the handle while the foot finds the sill, then the road
    outHigh(o, u, s, k) { const g = (1 - ss((u - 0.55) / 0.35)) * k, A = s > 0 ? P.LSP : P.RSP, b = sin(ss(u) * PI) * k; o[A] = mix(o[A], 1.6, g); o[A + 1] = mix(o[A + 1], 0.35, g); o[A + 3] = mix(o[A + 3], 1.1, g); o[s > 0 ? P.LGRIP : P.RGRIP] = Math.max(o[s > 0 ? P.LGRIP : P.RGRIP], g); o[P.SP] += 0.15 * b; o[P.HP] += 0.15 * b; },
};

// ================================================================== more clips (round 20)
// Two more idles (hands on the hips; a slow look round over each shoulder), crouching (on the
// haunches; in cover with the hands over the head and a peek now and then; running bent
// double with an arm over the head), and talking with the hands (beats on the stressed
// words, open palms, a point). Looping clips repeat exactly every CLIP_INFO len seconds.

// hands on the hips, elbows out, the head turning slowly
function idleHips(o, t, f) {
    const L = 7, w = cyc(t, L);
    rest(o, t, f, L, 1.1);
    o[P.LSP] = -0.32; o[P.RSP] = -0.32; o[P.LSR] = 0.85 + _br * 0.02; o[P.RSR] = 0.85 + _br * 0.02; o[P.LE] = 1.8; o[P.RE] = 1.8; o[P.LST] = -0.3; o[P.RST] = -0.3;
    o[P.LGRIP] = 0.15; o[P.RGRIP] = 0.15;
    o[P.HY] = sin(w + f.seed) * 0.22; o[P.SP] -= 0.025;
}
// a slow look round: the chest and head turn over one shoulder, back, then the other
function idleLook(o, t, f) {
    const L = 9, w = cyc(t, L), u = frac(t / L), a = win(u, 0.1, 0.34, 0.08) - win(u, 0.56, 0.8, 0.08);
    rest(o, t, f, L, 0.9);
    o[P.SY] += 0.3 * a; o[P.YAW] += 0.07 * a; o[P.HY] = 0.75 * a + sin(w * 3 + f.seed) * 0.04; o[P.HP] += 0.05 * Math.abs(a);
    o[P.LSP] += 0.06 * a; o[P.RSP] -= 0.06 * a; o[P.BROW] = 0.15 * Math.abs(a);
}
// down on the haunches, forearms on the knees, looking about
function crouchIdle(o, t, f) {
    o.fill(0);
    const L = 4, w = cyc(t, L), br = sin(w * 3 + f.seed), lk = sin(w + f.seed);
    o[P.Y] = -0.46 + br * 0.004; o[P.PITCH] = 0.3; o[P.SP] = 0.38 + br * 0.015; o[P.HP] = -0.28;
    o[P.LHP] = 1.42; o[P.RHP] = 1.32; o[P.LK] = 2.2; o[P.RK] = 2.1; o[P.LHR] = 0.2; o[P.RHR] = 0.16; o[P.LHT] = 0.15; o[P.RHT] = 0.15; flatFeet(o, 0.2);
    o[P.LSP] = 0.72; o[P.RSP] = 0.66; o[P.LE] = 0.95; o[P.RE] = 1.05; o[P.LSR] = 0.15; o[P.RSR] = 0.15; o[P.LGRIP] = 0.3; o[P.RGRIP] = 0.3;
    o[P.HY] = lk * 0.45; o[P.SY] = lk * 0.08;
}
// in cover: crouched low, hands over the head; once a loop the hands come down and the head comes up for a look
function crouchCover(o, t, f) {
    o.fill(0);
    const L = 5, w = cyc(t, L), u = frac(t / L), pk = win(u, 0.5, 0.72, 0.07), br = sin(w * 3), sd = side(f);
    o[P.Y] = -0.46 + 0.08 * pk + br * 0.004; o[P.PITCH] = 0.36 - 0.12 * pk; o[P.SP] = 0.6 - 0.28 * pk + br * 0.02; o[P.HP] = 0.32 - 0.5 * pk;
    o[P.HY] = sd * 0.85 * pk; o[P.SY] = sd * 0.22 * pk;
    o[P.LHP] = 1.38 - 0.12 * pk; o[P.RHP] = 1.38 - 0.12 * pk; o[P.LK] = 2.2 - 0.25 * pk; o[P.RK] = 2.2 - 0.25 * pk; o[P.LHR] = 0.2; o[P.RHR] = 0.2; flatFeet(o, 0.25);
    o[P.LSP] = 2.3 - 1.1 * pk; o[P.RSP] = 2.3 - 1.1 * pk; o[P.LSR] = 0.42; o[P.RSR] = 0.42; o[P.LE] = 2.1 - 0.7 * pk; o[P.RE] = 2.1 - 0.7 * pk; o[P.LGRIP] = 0.5; o[P.RGRIP] = 0.5;
    o[P.BROW] = 0.9; o[P.MOUTH] = 0.25 + 0.15 * pk; o[P.BLINK] = 0.5 * (1 - pk); o[P.PAIN] = 0.2;
}
// running bent double, an arm over the head (with the gait's arguments: anim.move(.., { clip: 'crouchRun' }))
function crouchRun(o, t, f, a) {
    gait(o, t, f, a);
    o[P.Y] -= 0.17; o[P.PITCH] += 0.24; o[P.LHP] += 0.32; o[P.RHP] += 0.32; o[P.LK] += 0.42; o[P.RK] += 0.42;
    o[P.LA] = Math.max(-1.85, o[P.LA] - 0.34); o[P.RA] = Math.max(-1.85, o[P.RA] - 0.34);       // (the soles kept as the gait set them against the ground)
    o[P.SP] += 0.3; o[P.HP] -= 0.3;
    const A = side(f) > 0 ? P.LSP : P.RSP;
    o[A] = 2.35; o[A + 1] = 0.35; o[A + 2] = 0; o[A + 3] = 1.95;
    o[P.MOUTH] = Math.max(o[P.MOUTH], 0.5); o[P.BROW] = 1;
}
// talking with the hands: the person's own hand beats on the stressed words, the palm turning up
function talkBeat(o, t, f) {
    const L = 3, w = cyc(t, L), b = Math.max(0, sin(w * 4 + f.seed)) ** 2, sd = side(f);
    const A = sd > 0 ? P.RSP : P.LSP, B = sd > 0 ? P.LSP : P.RSP;
    o[A] = 0.38 + 0.22 * b; o[A + 1] = 0.14; o[A + 2] = 0.45 + 0.3 * b; o[A + 3] = 1.4 - 0.3 * b;
    o[B] = 0.04; o[B + 1] = 0.08; o[B + 3] = 0.3;
    o[P.SP] = 0.04 + 0.03 * b; o[P.HP] = 0.06 * b; o[P.HY] = sin(w + f.seed) * 0.12;
    o[P.MOUTH] = 0.1 + 0.35 * Math.max(0, sin(w * 9 + f.seed)); o[P.BROW] = 0.3 * b;
}
// both palms open and out, a small shrug of the shoulders in the middle of the loop
function talkOpen(o, t, f) {
    const L = 4, w = cyc(t, L), u = frac(t / L), k = win(u, 0.2, 0.7, 0.12), sh = bump(u, 0.45, 0.12);
    o[P.LSP] = 0.2 + 0.3 * k; o[P.RSP] = 0.2 + 0.3 * k; o[P.LSR] = 0.12 + 0.25 * k; o[P.RSR] = 0.12 + 0.25 * k;
    o[P.LE] = 0.5 + 0.8 * k; o[P.RE] = 0.5 + 0.8 * k; o[P.LST] = 0.7 * k; o[P.RST] = 0.7 * k;
    o[P.SP] = 0.02 - 0.03 * sh; o[P.HR] = 0.12 * sh * side(f); o[P.HP] = -0.05 * sh + sin(w * 2 + f.seed) * 0.03;
    o[P.MOUTH] = 0.1 + 0.3 * Math.max(0, sin(w * 8 + f.seed)); o[P.BROW] = 0.6 * sh;
}
// a point with the person's own hand at what they talk about, then the hand back down
function talkPoint(o, t, f) {
    const L = 5, w = cyc(t, L), u = frac(t / L), k = win(u, 0.15, 0.5, 0.1), sd = side(f);
    const A = sd > 0 ? P.RSP : P.LSP, B = sd > 0 ? P.LSP : P.RSP;
    o[A] = 0.1 + 1.15 * k; o[A + 1] = 0.1 + 0.15 * k; o[A + 2] = -0.1; o[A + 3] = 0.35 + 0.2 * k; o[sd > 0 ? P.RGRIP : P.LGRIP] = 0.75 * k;
    o[B] = 0.02; o[B + 1] = 0.08; o[B + 3] = 0.3;
    o[P.SY] = -sd * 0.12 * k; o[P.HY] = -sd * 0.15 * k + sin(w + f.seed) * 0.08; o[P.SP] = 0.03;
    o[P.MOUTH] = 0.1 + 0.32 * Math.max(0, sin(w * 9 + f.seed)); o[P.BROW] = 0.4 * k;
}

// (round 20) Things worth a look: a shot, a bang, a crash. A small ring of the latest (people.js
// writes it from the game's hooks); a person standing within an event's reach turns the head to it
// for a few seconds, after a moment of their own. Fixed typed arrays: nothing is made.
export const INTEREST = { n: 8, i: 0, x: new Float32Array(8), y: new Float32Array(8), z: new Float32Array(8), r: new Float32Array(8), t: new Float64Array(8).fill(-1e9) };
export function noteInterest(x, y, z, r, now) {
    const I = INTEREST, k = I.i = (I.i + 1) % I.n;
    I.x[k] = x; I.y[k] = y; I.z[k] = z; I.r[k] = r; I.t[k] = now;
}
// the nearest event within its reach of (px, pz) that happened between `delay` and `age` seconds ago: into out, true
export function interestNear(px, pz, now, out, delay = 0, age = 4.5) {
    const I = INTEREST;
    let best = -1, bd = 1e18;
    for (let k = 0; k < I.n; k++) {
        const dt = now - I.t[k];
        if (dt < delay || dt > age) continue;
        const d = (I.x[k] - px) ** 2 + (I.z[k] - pz) ** 2;
        if (d < I.r[k] * I.r[k] && d < bd) { bd = d; best = k; }
    }
    if (best < 0) return false;
    out.set(I.x[best], I.y[best], I.z[best]);
    return true;
}

Object.assign(CLIPS, { idleHips, idleLook, crouchIdle, crouchCover, crouchRun });
Object.assign(UPPER_CLIPS, { talkBeat, talkOpen, talkPoint });
Object.assign(CLIPS, { idleShift, idleFold, idlePockets, idleWatch, idleStretch, benchSit, benchSitDown, benchStandUp, leanWall, leanRail, danceStep, danceArms, danceSway, breaststroke, tread, cowerTremble, cowerKneel, fleeFlail, fleeLook, fightStance, kick, hitReact });
Object.assign(UPPER_CLIPS, { phoneTalk, phoneText, carryBags, carryBox, guard, leadJab, cross, hook, block });
Object.assign(ONE_SHOT, { leadJab: 0.35, cross: 0.45, hook: 0.55, block: 0.6 });
// feet planted on the ground (kerbs, slopes) and the head free to look round, as when standing
Object.assign(PLANTED, { idleShift: 1, idleFold: 1, idlePockets: 1, idleWatch: 1, idleStretch: 1, leanRail: 1, fightStance: 1, fleeFlail: 1, fleeLook: 1 });
Object.assign(HEAD_FREE, { benchSit: 1, leanWall: 1, tread: 1, danceSway: 1 });
// run with the gait's own arguments (anim.move(speed, dt, fear, fade, { clip: 'fleeFlail' }))
Object.assign(GAIT_LIKE, { fleeFlail: 1, fleeLook: 1 });
// (round 20)
Object.assign(PLANTED, { idleHips: 1, idleLook: 1, crouchIdle: 1, crouchRun: 1 });
Object.assign(HEAD_FREE, { crouchCover: 1 });
Object.assign(GAIT_LIKE, { crouchRun: 1 });

// Length (seconds), whether it loops, and its layer ('body' | 'upper'), for each of the new clips.
// A gait-like clip loops over `strides` strides (its arg.phase going round 2 PI each).
export const CLIP_INFO = {
    idleShift: { len: 6, loop: true, layer: 'body' }, idleFold: { len: 8, loop: true, layer: 'body' }, idlePockets: { len: 7, loop: true, layer: 'body' },
    idleWatch: { len: 7, loop: true, layer: 'body' }, idleStretch: { len: 8, loop: true, layer: 'body' },
    phoneTalk: { len: 6, loop: true, layer: 'upper' }, phoneText: { len: 5, loop: true, layer: 'upper' },
    benchSit: { len: 10, loop: true, layer: 'body' }, benchSitDown: { len: 1.15, loop: false, layer: 'body' }, benchStandUp: { len: 1.0, loop: false, layer: 'body' },
    leanWall: { len: 9, loop: true, layer: 'body' }, leanRail: { len: 9, loop: true, layer: 'body' },
    danceStep: { len: BEAT_L, loop: true, layer: 'body' }, danceArms: { len: BEAT_L, loop: true, layer: 'body' }, danceSway: { len: BEAT_L, loop: true, layer: 'body' },
    carryBags: { len: 1.2, loop: true, layer: 'upper' }, carryBox: { len: 4, loop: true, layer: 'upper' },
    breaststroke: { len: 1.5, loop: true, layer: 'body' }, tread: { len: 2, loop: true, layer: 'body' },
    cowerTremble: { len: 3, loop: true, layer: 'body' }, cowerKneel: { len: 2.4, loop: true, layer: 'body' },
    fleeFlail: { len: 1.6, loop: true, layer: 'body', strides: 2 }, fleeLook: { len: 3.2, loop: true, layer: 'body', strides: 4 },
    fightStance: { len: 1.6, loop: true, layer: 'body' }, guard: { len: 1.6, loop: true, layer: 'upper' },
    leadJab: { len: 0.35, loop: false, layer: 'upper', returns: true }, cross: { len: 0.45, loop: false, layer: 'upper', returns: true },
    hook: { len: 0.55, loop: false, layer: 'upper', returns: true }, block: { len: 0.6, loop: false, layer: 'upper', returns: true },
    kick: { len: 0.8, loop: false, layer: 'body', returns: true }, hitReact: { len: 0.7, loop: false, layer: 'body', returns: true },
    // (round 20)
    idleHips: { len: 7, loop: true, layer: 'body' }, idleLook: { len: 9, loop: true, layer: 'body' },
    crouchIdle: { len: 4, loop: true, layer: 'body' }, crouchCover: { len: 5, loop: true, layer: 'body' }, crouchRun: { len: 1.6, loop: true, layer: 'body', strides: 2 },
    talkBeat: { len: 3, loop: true, layer: 'upper' }, talkOpen: { len: 4, loop: true, layer: 'upper' }, talkPoint: { len: 5, loop: true, layer: 'upper' },
};
// the choices people.js makes among them
// (round 31) Clips sampled from motion capture (the Content pack, game/mocappack.js): frames of the channels of
// mocap_data.js (MOCAP_CH: lengths in leg lengths, angles in radians) as 16-bit numbers in 1/Q. A whole-body clip
// ('body') fills the pose from the standing one and loops with a cross-fade of half a second (the feet are planted:
// PLANTED); an upper-body clip ('upper') writes the spine, arms and head only, loops too (a seated fidget) or, played
// with playUpperBody(name, its length), ends by itself. About 60 table look-ups a frame, nothing allocated.
const SAMPLED_UPPER = { SP: 1, SY: 1, SR: 1, HP: 1, HY: 1, HR: 1, LSP: 1, LSR: 1, LST: 1, LE: 1, RSP: 1, RSR: 1, RST: 1, RE: 1 };
export const SAMPLED_LEN = {};
export function registerSampled(name, src) {
    const nc = src.CH.length, idx = new Int16Array(nc), up = new Uint8Array(nc), len = new Uint8Array(nc);
    for (let j = 0; j < nc; j++) { const k = P[src.CH[j]]; if (k === undefined) return false; idx[j] = k; up[j] = SAMPLED_UPPER[src.CH[j]] ? 1 : 0; len[j] = j < 3 ? 1 : 0; }
    const tab = src.tab, n = src.frames, fps = src.fps, iq = 1 / src.Q, dur = n / fps, B = dur > 3 ? 0.5 : 0, L = dur - B;
    const upper = src.use === 'upper', iYaw = src.CH.indexOf('YAW');
    // the value of channel j at frame position x (in frames), the short way round for the pelvis's turn
    const at = (j, x) => {
        const i0 = Math.min(n - 1, Math.floor(x)), i1 = Math.min(n - 1, i0 + 1), w = x - i0, a = tab[i0 * nc + j], b = tab[i1 * nc + j];
        let d = b - a; if (j === iYaw) { const T = 2 * Math.PI * src.Q; d -= Math.round(d / T) * T; }
        return (a + d * w) * iq;
    };
    const fn = (o, t, f) => {
        if (!upper) stand(o, t, f);
        const leg = legOf(f);
        // (looped: the last half second fades into the first)
        const u = L > 0 ? t % L : Math.min(t, dur - 1e-3), x = u * fps, fade = B > 0 && t >= L && u < B ? u / B : 1;
        for (let j = 0; j < nc; j++) {
            if (upper && !up[j]) continue;
            let v = at(j, x);
            if (fade < 1) v = at(j, (u + L) * fps) * (1 - fade) + v * fade;
            o[idx[j]] = len[j] ? v * leg : v;
        }
    };
    if (upper) { UPPER_CLIPS[name] = fn; SAMPLED_LEN[name] = dur; } else { CLIPS[name] = fn; PLANTED[name] = 1; }
    return true;
}

export const IDLE_VARIANTS = ['idleShift', 'idleFold', 'idlePockets', 'idleWatch', 'idleStretch', 'idleHips', 'idleLook'];
export const DANCES = ['danceStep', 'danceArms', 'danceSway'];
export const COWERS = ['cower', 'cowerTremble', 'cowerKneel', 'crouchCover'];
export const FLEES = [null, 'fleeFlail', 'fleeLook', 'crouchRun'];            // null: the plain run
// (round 20) talking: the plain clip and three with the hands
export const TALKS = ['talk', 'talkBeat', 'talkOpen', 'talkPoint'];
export const FIGHT_STRIKES = ['jab', 'leadJab', 'cross', 'hook', 'kick'];
