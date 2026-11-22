// Poses and the animator. Every movement is a small function that fills a pose (the
// joint angles of figure.js) for a moment in time; the animator cross-fades from one to
// the next, lays an upper-body action over the legs' business, and keeps the stride in
// step with the ground covered so feet do not slide.

import { P, UPPER, BODY } from './figure.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { const t = c01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function stand(o, t, f) {
    o.fill(0);
    const br = sin(t * 1.5 + f.seed), sh = sin(t * 0.37 + f.seed * 2);      // breath, weight shift
    o[P.SP] = 0.03 + br * 0.014; o[P.Y] = -0.012 - br * 0.003;
    o[P.X] = sh * 0.022; o[P.ROLL] = sh * 0.035; o[P.SR] = -sh * 0.05;
    o[P.LHR] = 0.04 - sh * 0.035; o[P.RHR] = 0.04 + sh * 0.035;
    o[P.LK] = 0.06 + Math.max(0, sh) * 0.1; o[P.RK] = 0.06 + Math.max(0, -sh) * 0.1;
    o[P.LHP] = o[P.LK] * 0.5; o[P.RHP] = o[P.RK] * 0.5; o[P.LA] = -o[P.LK] * 0.5; o[P.RA] = -o[P.RK] * 0.5;
    o[P.LSR] = 0.09 + br * 0.01; o[P.RSR] = 0.09 + br * 0.01; o[P.LE] = 0.16; o[P.RE] = 0.16; o[P.LSP] = -0.03; o[P.RSP] = -0.03;
    o[P.HY] = sin(t * 0.21 + f.seed * 3) * 0.22; o[P.HP] = sin(t * 0.13 + f.seed) * 0.05;
}

// walk and run: a.phase runs PI a step, a.run 0 (stroll) to 1 (sprint)
function gait(o, t, f, a) {
    o.fill(0);
    const g = f.look.gait, ph = a.phase, r = c01(a.run), s = sin(ph), c = cos(ph);
    const amp = mix(0.42, 0.95, r) * g.stride * c01(a.speed / 0.8);
    const kneeSwing = mix(0.95, 1.9, r), lean = mix(0.05 + g.lean, 0.3, r);
    // legs: the swinging leg folds at the knee, the standing leg is nearly straight
    const leg = (hp, k, an, sg) => {
        const sw = Math.max(0, cos(ph * 1 + (sg > 0 ? 0 : PI)) );     // 1 in mid swing for this leg
        o[hp] = sg * s * amp + lean * 0.6 + r * 0.2;
        o[k] = 0.1 + kneeSwing * Math.pow(sw, 1.3) * c01(a.speed / 0.6) + r * 0.25;
        o[an] = -0.12 * sg * s - o[k] * 0.22 + 0.1;
    };
    leg(P.LHP, P.LK, P.LA, 1); leg(P.RHP, P.RK, P.RA, -1);
    o[P.Y] = -0.018 - Math.abs(c) * mix(0.03, 0.075, r) * g.bounce - r * 0.03;
    o[P.PITCH] = lean; o[P.SP] = lean * 0.5 + 0.03;
    o[P.ROLL] = c * 0.035 * g.sway * (1 - r * 0.5); o[P.YAW] = s * mix(0.07, 0.16, r); o[P.SY] = -s * mix(0.16, 0.34, r); o[P.SR] = -c * 0.03 * g.sway;
    o[P.HY] = s * 0.07; o[P.HP] = -lean * 0.6;
    // arms swing against the legs; elbows fold as the pace rises
    const arm = mix(0.42 * g.arms, 0.95, r), el = mix(0.28, 1.5, r);
    o[P.LSP] = -s * arm - r * 0.1; o[P.RSP] = s * arm - r * 0.1;
    o[P.LE] = el + Math.max(0, -s) * 0.3 * (1 - r); o[P.RE] = el + Math.max(0, s) * 0.3 * (1 - r);
    o[P.LSR] = 0.08 + r * 0.08; o[P.RSR] = 0.08 + r * 0.08;
    o[P.MOUTH] = r * 0.35; o[P.BROW] = a.fear ? 0.9 : 0;
    if (a.fear) { o[P.MOUTH] = 0.8; o[P.LSR] += 0.25; o[P.RSR] += 0.25; }
}

function air(o, t, f, a) {
    o.fill(0);
    const up = a.vy > 0 ? 1 : 0, k = ss(t * 5);
    o[P.LHP] = 0.5 * k; o[P.RHP] = 0.25 * k; o[P.LK] = 0.9 * k; o[P.RK] = 0.55 * k; o[P.LA] = 0.3; o[P.RA] = 0.3;
    o[P.LSR] = 0.5 + 0.3 * up; o[P.RSR] = 0.5 + 0.3 * up; o[P.LSP] = 0.5 * up - 0.2; o[P.RSP] = 0.5 * up - 0.2; o[P.LE] = 0.5; o[P.RE] = 0.5;
    o[P.SP] = 0.12; o[P.MOUTH] = 0.3;
}
function land(o, t, f) {
    stand(o, t, f);
    const k = Math.exp(-t * 7);
    o[P.Y] -= 0.22 * k; o[P.LHP] += 0.8 * k; o[P.RHP] += 0.8 * k; o[P.LK] += 1.3 * k; o[P.RK] += 1.3 * k; o[P.LA] -= 0.5 * k; o[P.RA] -= 0.5 * k; o[P.SP] += 0.35 * k;
    o[P.LSR] += 0.4 * k; o[P.RSR] += 0.4 * k;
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
    o[P.MOUTH] = k < 1 ? 1 : 0.2; o[P.BROW] = k < 1 ? 1 : -0.3;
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
    o[P.HP] = 0.25 * k1 * (1 - k3); o[P.BROW] = -0.5 * (1 - k3); o[P.MOUTH] = 0.25 * (1 - k3);
}

// seated: a.recline leans the back, a.spread parts the knees (a bench 0.1, a bike 0.5)
function sit(o, t, f, a = {}) {
    o.fill(0);
    const rec = a.recline ?? 0.12, br = sin(t * 1.4 + f.seed);
    o[P.Y] = -BODY.hip * f.look.height + 0.1;
    o[P.PITCH] = -rec; o[P.SP] = rec * 0.35 + br * 0.012; o[P.HP] = rec * 0.55;
    const knee = a.knee ?? 1.35, hip = a.hip ?? 1.42;
    o[P.LHP] = hip - rec; o[P.RHP] = hip - rec; o[P.LK] = knee; o[P.RK] = knee; o[P.LA] = a.ankle ?? -0.1; o[P.RA] = a.ankle ?? -0.1;
    o[P.LHR] = a.spread ?? 0.12; o[P.RHR] = a.spread ?? 0.12;
    o[P.LSP] = 0.35; o[P.RSP] = 0.35; o[P.LE] = 0.9; o[P.RE] = 0.9; o[P.LSR] = 0.1; o[P.RSR] = 0.1;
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
}
// astride a motorbike
function ride(o, t, f, a = {}) {
    sit(o, t, f, { recline: -0.55, knee: 1.75, hip: 1.25, spread: 0.36, ankle: 0.5, calm: 0 });
    o[P.SP] = 0.25; o[P.HP] = -0.75; o[P.LSP] = 1.1; o[P.RSP] = 1.1; o[P.LE] = 0.5; o[P.RE] = 0.5;
    o[P.SR] = (a.lean || 0) * -0.3; o[P.HR] = (a.lean || 0) * 0.5; o[P.HY] = (a.steer || 0) * 0.5;
    const d = c01(a.footDown || 0);       // a foot to the road when stopped
    o[P.LHP] = mix(o[P.LHP], 0.35, d); o[P.LK] = mix(o[P.LK], 0.35, d); o[P.LHR] = mix(o[P.LHR], 0.55, d); o[P.LA] = mix(o[P.LA], 0, d);
}
function cower(o, t, f) {
    o.fill(0);
    const sh = sin(t * 17) * 0.02;
    o[P.Y] = -0.4; o[P.PITCH] = 0.35; o[P.SP] = 0.75 + sh; o[P.HP] = 0.4;
    o[P.LHP] = 1.3; o[P.RHP] = 1.3; o[P.LK] = 2.1; o[P.RK] = 2.1; o[P.LA] = -0.75; o[P.RA] = -0.75;
    o[P.LSP] = 2.5 + sh; o[P.RSP] = 2.5 - sh; o[P.LSR] = 0.4; o[P.RSR] = 0.4; o[P.LE] = 2.2; o[P.RE] = 2.2;
    o[P.BROW] = 1; o[P.MOUTH] = 0.5;
}
function swim(o, t, f) {
    o.fill(0);
    const s = sin(t * 3.2);
    o[P.PITCH] = 1.15; o[P.Y] = -0.2; o[P.HP] = -0.9;
    o[P.LSP] = 2.4 + s * 0.7; o[P.RSP] = 2.4 - s * 0.7; o[P.LSR] = 0.5 + s * 0.4; o[P.RSR] = 0.5 - s * 0.4; o[P.LE] = 0.3; o[P.RE] = 0.3;
    o[P.LHP] = s * 0.35; o[P.RHP] = -s * 0.35; o[P.LK] = 0.3 + s * 0.2; o[P.RK] = 0.3 - s * 0.2; o[P.LA] = 0.8; o[P.RA] = 0.8;
}

// ------------------------------------------------------------------ upper-body actions (laid over whatever the legs do)
function talk(o, t, f) {
    const g = sin(t * 2.3 + f.seed), g2 = sin(t * 3.7 + f.seed * 1.7);
    o[P.RSP] = 0.55 + g * 0.2; o[P.RE] = 1.5 + g2 * 0.35; o[P.RSR] = 0.2 + g2 * 0.1; o[P.RST] = -0.4;
    o[P.LSP] = 0.1; o[P.LE] = 0.5 + Math.max(0, g) * 0.6; o[P.LSR] = 0.1;
    o[P.HP] = sin(t * 2.9 + f.seed) * 0.08; o[P.HY] = sin(t * 0.6) * 0.12; o[P.SP] = 0.04; o[P.SY] = g * 0.05;
    o[P.MOUTH] = 0.25 + 0.3 * Math.max(0, sin(t * 9 + f.seed) * sin(t * 2.1)); o[P.BROW] = 0.2 * g;
}
function listen(o, t, f) {
    o[P.LSP] = 0.5; o[P.LE] = 1.9; o[P.LSR] = -0.25; o[P.LST] = 0.5; o[P.RSP] = 0.5; o[P.RE] = 1.75; o[P.RSR] = -0.2; o[P.RST] = -0.5;     // arms folded
    o[P.HP] = Math.max(0, sin(t * 1.9 + f.seed)) * 0.12; o[P.HY] = sin(t * 0.5 + f.seed) * 0.1; o[P.SP] = 0.02;
}
function phone(o, t, f) {
    o[P.RSP] = 0.75; o[P.RSR] = 0.55; o[P.RE] = 2.45; o[P.RST] = -0.6; o[P.HR] = -0.14; o[P.HY] = -0.12 + sin(t * 0.4) * 0.1;
    o[P.LSP] = -0.02; o[P.LE] = 0.2; o[P.LSR] = 0.1; o[P.SP] = 0.03;
    o[P.MOUTH] = 0.2 + 0.3 * Math.max(0, sin(t * 8) * sin(t * 1.3 + f.seed));
}
function text(o, t, f) {
    o[P.RSP] = 0.5; o[P.RE] = 1.75; o[P.RSR] = -0.1; o[P.RST] = -0.5; o[P.LSP] = 0.5; o[P.LE] = 1.7; o[P.LSR] = -0.1; o[P.LST] = 0.5;
    o[P.HP] = 0.55 + sin(t * 0.7 + f.seed) * 0.03; o[P.SP] = 0.12;
}
function wave(o, t) {
    o[P.RSP] = 0.2; o[P.RSR] = 2.5 + sin(t * 9) * 0.25; o[P.RE] = 0.5 + sin(t * 9 + 1) * 0.3; o[P.LSR] = 0.1; o[P.LE] = 0.2;
    o[P.HP] = -0.1; o[P.MOUTH] = 0.5; o[P.BROW] = 0.5; o[P.SP] = 0.02;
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
    o[P.SP] = 0.12; o[P.HP] = -0.05; o[P.BROW] = -1; o[P.MOUTH] = 0.5 + 0.3 * sin(t * 7);
}
function shrug(o, t) {
    const k = sin(c01(t / 1.2) * PI);
    o[P.LSR] = 0.5 * k + 0.1; o[P.RSR] = 0.5 * k + 0.1; o[P.LE] = 1.5 * k + 0.2; o[P.RE] = 1.5 * k + 0.2; o[P.LST] = 0.9 * k; o[P.RST] = -0.9 * k; o[P.HR] = 0.2 * k; o[P.BROW] = 0.6 * k;
}
// the right hand out in front (a door handle, a shop door); IK finishes the reach
function reach(o) { o[P.RSP] = 1.1; o[P.RE] = 0.5; o[P.RSR] = 0.05; o[P.SP] = 0.1; o[P.SY] = -0.15; o[P.LSR] = 0.12; o[P.LE] = 0.25; o[P.HP] = 0.12; }
function push(o, t) { const k = sin(c01(t / 0.7) * PI); o[P.RSP] = 1.25; o[P.RE] = 1.0 - k * 0.9; o[P.LSP] = 1.25; o[P.LE] = 1.0 - k * 0.9; o[P.SP] = 0.1 + k * 0.15; }
// both hands on something ahead and a heave backwards (dragging a driver out)
function drag(o, t) { const k = ss(t / 0.5); o[P.RSP] = 1.2 - k * 0.5; o[P.LSP] = 1.2 - k * 0.5; o[P.RE] = 0.4 + k * 1.0; o[P.LE] = 0.4 + k * 1.0; o[P.SP] = 0.35 - k * 0.5; o[P.BROW] = -0.8; o[P.MOUTH] = 0.4; }
// for whoever adds weapons: a two-handed aim, the kick of a shot, a reload
function aim(o, t) { o[P.RSP] = 1.5; o[P.RSR] = -0.12; o[P.RE] = 0.12; o[P.LSP] = 1.38; o[P.LSR] = -0.42; o[P.LE] = 0.5; o[P.SY] = -0.18; o[P.HY] = 0.16; o[P.SP] = 0.06 + sin(t * 1.3) * 0.006; o[P.BROW] = -0.5; }
function fire(o, t) { aim(o, t); const k = Math.exp(-t * 14); o[P.RSP] += 0.32 * k; o[P.RE] += 0.4 * k; o[P.LSP] += 0.25 * k; o[P.SP] -= 0.07 * k; o[P.HP] = -0.05 * k; o[P.MOUTH] = 0.2 * k; }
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
const ONE_SHOT = { shrug: 1.2, push: 0.7, fire: 0.35, reload: 1.4, swing: 0.55, stab: 0.38, throw: 0.62, give: 1.2, jab: 0.4 };

let seeds = 1;
export class Animator {
    constructor(fig) {
        this.fig = fig;
        fig.seed = seeds++ * 1.37;
        this.name = 'stand'; this.arg = {}; this.t = 0;
        this.from = new Float32Array(P.N); this.cur = new Float32Array(P.N); this.up = new Float32Array(P.N);
        this.fade = 0; this.fadeLen = 0;
        this.upper = null; this.upperT = 0; this.upperW = 0; this.upperHold = 0;
        this.phase = Math.random() * 6;
    }

    // Change what the whole body does. Same clip again: only its argument is renewed.
    play(name, arg = {}, fade = 0.22) {
        this.arg = arg;
        if (name === this.name) return;
        this.from.set(this.fig.pose);
        this.fade = this.fadeLen = fade;
        this.name = name; this.t = 0;
    }

    // An action for arms, spine and head over whatever else is going on. null stops it.
    // 'aim' | 'fire' | 'reload' are here for the weapons to use; one-shots end by themselves.
    playUpperBody(name, hold = 0) {
        if (name === (this.upper && this.upper.name) && !ONE_SHOT[name]) { this.upperHold = hold; return; }
        if (!name) { this.upper.after = null; this.upperHold = -1; return; }      // (below zero: fading out)
        this.upper = { name, fn: UPPER_CLIPS[name], after: ONE_SHOT[name] && this.upper && this.upperHold >= 0 ? (ONE_SHOT[this.upper.name] ? this.upper.after : this.upper.name) : null };
        this.upperT = 0; this.upperHold = hold || ONE_SHOT[name] || 0;
    }

    // Walk or run at this ground speed (m/s): keeps the stride matched to it.
    move(speed, dt, fear = false, fade = 0.2) {
        if (speed < 0.15) { this.play('stand', {}, 0.3); return; }
        const run = c01((speed - 2.6) / 3.2);
        const stride = mix(0.7, 1.35, run) * this.fig.look.height * this.fig.look.gait.stride;
        this.phase += (speed / stride) * PI * dt;
        this.play('gait', { phase: this.phase, run, speed, fear }, fade);
    }

    update(dt) {
        const fig = this.fig, cur = this.cur;
        this.t += dt;
        (CLIPS[this.name] || stand)(cur, this.t, fig, this.arg);
        if (this.fade > 0) {
            this.fade -= dt;
            const k = ss(1 - Math.max(0, this.fade) / this.fadeLen);
            for (let i = 0; i < P.N; i++) cur[i] = this.from[i] + (cur[i] - this.from[i]) * k;
        }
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
            }
        }
        fig.pose.set(cur);
    }
}
