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
    const w = sin(t * 0.31 + f.seed * 2), sh = w * (1.6 - 0.6 * w * w);   // weight from foot to foot, resting on each a while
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
    o[P.LGRIP] = r * 0.55; o[P.RGRIP] = r * 0.55;
    o[P.MOUTH] = r * 0.3; o[P.BROW] = a.fear ? 0.9 : 0;
    if (a.fear) { o[P.MOUTH] = 0.8; o[P.LSR] += 0.25; o[P.RSR] += 0.25; }
    if (a.drunk) { const d = a.drunk; o[P.X] += sin(t * 1.1 + f.seed) * 0.06 * d; o[P.SR] += sin(t * 0.9 + f.seed * 2) * 0.16 * d; o[P.HR] += sin(t * 0.7) * 0.14 * d; o[P.SP] += 0.1 * d; o[P.HP] += 0.12 * d; }
}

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
        this.plant = true;
        this.foot = { L: this.newFoot(), R: this.newFoot() };
        this.drop = 0; this.tilt = 0;
        this.stepPhase = 0;
    }
    newFoot() { return { lock: false, x: 0, z: 0, yaw: 0, w: 0, step: 0, sx: 0, sz: 0, t: new THREE.Vector3(), q: new THREE.Quaternion() }; }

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
    // opts: { dir: way of travel against the facing, limp, drunk }
    move(speed, dt, fear = false, fade = 0.2, opts = null) {
        const fig = this.fig, L = fig.look, g = L.gait || {};
        const turning = Math.abs(this.yawRate) > 0.9 && !fig.parent;
        if (speed < 0.15 && !turning) { this.play('stand', this.standArg || (this.standArg = {}), 0.3); return; }
        const spot = speed < 0.15;
        const run = c01((speed - 2.6) / 3.2);
        // a step: longer the faster one goes; running adds the flight between steps
        const leg = (fig.dims.leg[1].thigh + fig.dims.leg[1].shin) || 0.86 * L.height;
        const step = (spot ? 0.25 : mix(0.3 + 0.3 * Math.min(speed, 1.9), 0.85 + 0.18 * speed, run)) * (leg / 0.8) * (g.stride ?? 1) * (opts && opts.limp ? 0.75 : 1);
        // the ground really covered since the last frame drives the stride, so feet and travel agree
        const covered = spot ? Math.abs(this.yawRate) * 0.22 * dt : (this.moved && this.vel > 0.3 * speed && this.vel < 2 * speed + 0.5 ? this.vel : speed) * dt;
        const before = this.phase;
        this.phase += covered / step * PI * (g.cadence ?? 1);
        const onGround = step * mix(1, 0.6, run);
        const amp = Math.asin(Math.min(0.95, onGround / (2 * leg)));
        const dir = opts && opts.dir !== undefined ? opts.dir : (this.moved && this.vel > 0.4 ? this.dirv : 0);
        // (one object for the gait's arguments, filled again each frame: every figure walks every frame)
        const ga = this.gaitArg || (this.gaitArg = { phase: 0, run: 0, speed: 0, fear: false, amp: 0, dir: 0, spot: 0, limp: 0, drunk: 0 });
        ga.phase = this.phase; ga.run = run; ga.speed = speed; ga.fear = fear; ga.amp = amp; ga.dir = dir; ga.spot = spot ? 1 : 0; ga.limp = opts ? opts.limp : 0; ga.drunk = opts ? opts.drunk : 0;
        this.play('gait', ga, fade);
        // a heel lands each time the phase passes a half turn
        const a0 = Math.floor((before - PI / 2) / PI), a1 = Math.floor((this.phase - PI / 2) / PI);
        if (a1 !== a0 && dt > 0) this.stepNow = { foot: (a1 & 1) === 0 ? 'L' : 'R', speed, run };
    }

    update(dt) {
        const fig = this.fig, cur = this.cur;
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
        const ex = fig.exertion || 0;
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
                const kind = Math.floor(Math.random() * 3), sd = Math.random() < 0.5 ? P.LSP : P.RSP;
                this.addMotion((o, t) => {
                    const k = sin(c01(t / 2.2) * PI) ** 0.7;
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
        const ex = Math.max(-0.55, Math.min(0.55, ty - this.hy)), ey = Math.max(-0.35, Math.min(0.35, tp - this.hp));
        this.ex += (ex - this.ex) * Math.min(1, dt * 16); this.ey += (ey - this.ey) * Math.min(1, dt * 16);
        const body = PLANTED[this.name] || this.name === 'sit' || this.name === 'drive' ? 1 : 0.3;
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
        const by = fig.f.base.p.y, gaitOn = this.name === 'gait', S0 = gaitOn ? mix(0.62, 0.4, c01(this.arg.run || 0)) : 1;
        let low = 0, hl = 0, hr = 0;
        for (let k = 0; k < 2; k++) {      // (no arrays or strings made: this runs for every figure every frame)
            const S = k ? 'R' : 'L', own = k ? ownR : ownL, sg = k ? -1 : 1;
            if (!own) continue;
            const F = this.foot[S], ft = k ? fig.f.ftR : fig.f.ftL, ankle = fig.dims.leg[sg].ankle;
            // is this foot carrying weight?
            let stance = true, u = 0;
            if (gaitOn) { const cl = this.arg.phase - PI / 2 + (sg > 0 ? 0 : PI); u = cl / TAU - Math.floor(cl / TAU); stance = u < S0 - 0.06 && !this.arg.spot ? true : this.arg.spot ? u < 0.5 : false; }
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
            const gy = ground(x, z, by + 0.6), lift = Math.max(0, ft.p.y - by - ankle) + (F.step > 0 ? sin((1 - F.step) * PI) * 0.05 : 0);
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
