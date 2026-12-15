// SBS - Sandbox Simulator (round 26): walking and running cycles from the CMU Graphics Lab Motion Capture Database.
//
//   node web/tools/mocap_cmu.mjs            fetch the listed trials (once, into web/tools/mocap/cache/, not committed),
//                                           turn each into the game's pose numbers and write web/src/game/mocap_data.js
//   node web/tools/mocap_cmu.mjs --report   the same, and print what was measured for every cycle
//   (round 31) node web/tools/mocap_cmu.mjs --trials <list.json> --json <out.json>
//                                           the same cycles for another list of trials ([[trial, kind], ...]), written as
//                                           JSON rows (the Content pack's extra walks: web/tools/mocap_clips.mjs); the
//                                           functions below are exported for that tool too, and nothing runs on import
//
// Licence: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding
// from NSF EIA-0196217." The CMU database may be used freely for any purpose, commercial or not (its own terms, see
// mocap.cs.cmu.edu/faqs.php); the credit above is kept in mocap_data.js and the report.
//
// What is made. Every trial is a person walking or running in a straight line (ASF skeleton + AMC frames at 120 a
// second). The skeleton is posed frame by frame (forward kinematics), and each frame is turned into the angles of the
// game's figure (figure.js, the P vector): the pelvis's tilt and its offsets, the spine and the head as rotations
// (relative to the calibrated upright pose), hips, knees, ankles, shoulders and elbows from where the joints are
// (so the axes of the two skeletons never have to agree). The trial is cut into gait cycles at the left heel strike,
// the middle cycles are averaged over one cycle and kept as a short Fourier series per channel (8 harmonics), which
// smooths the markers' noise and is tiny (a cycle is 30 x 17 numbers). Lengths are kept in leg lengths
// (thigh + shin), so any figure can use them. The game blends the cycles by speed and adds the person's own style.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from '../vendor/three.module.min.js';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
export const CACHE = path.join(TOOLS, 'mocap', 'cache');
const OUT = path.join(TOOLS, '..', 'src', 'game', 'mocap_data.js');
const REPORT = process.argv.includes('--report');
const argOf = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const SLOW_KNEE = argOf('--slow-knee') !== null ? Number(argOf('--slow-knee')) : null;

// [trial, kind]: kind 'walk' | 'run'. Several people for each, so that the game can give people different walks.
let TRIALS = [
    ['07_04', 'walk'], ['08_04', 'walk'], ['16_33', 'walk'],                   // slow walks
    ['07_01', 'walk'], ['08_01', 'walk'], ['16_15', 'walk'], ['16_21', 'walk'], ['16_22', 'walk'], ['16_31', 'walk'], ['16_32', 'walk'], ['16_47', 'walk'], ['16_58', 'walk'],
    ['35_01', 'walk'], ['35_02', 'walk'], ['35_03', 'walk'], ['35_04', 'walk'], ['35_05', 'walk'], ['35_06', 'walk'],      // walks
    ['07_12', 'walk'],                                                           // a brisk walk
    ['02_01', 'walk'], ['02_02', 'walk'], ['02_03', 'run'], ['39_01', 'walk'], ['39_02', 'walk'], ['39_03', 'walk'], ['39_04', 'walk'], ['39_05', 'walk'], ['69_01', 'walk'], ['69_02', 'walk'], ['69_03', 'walk'],
    ['16_35', 'run'], ['16_36', 'run'], ['16_45', 'run'], ['16_46', 'run'], ['16_56', 'run'],      // jogs
    ['35_17', 'run'], ['35_18', 'run'], ['35_19', 'run'], ['35_20', 'run'], ['35_21', 'run'], ['35_22', 'run'], ['35_23', 'run'], ['35_24', 'run'], ['35_25', 'run'], ['35_26', 'run'],
    ['16_55', 'run'],      // runs (subject 09's runs bend the knees backwards in the data: not used)
];
const N = 64, K = 8;
// the channels kept, by their names in figure.js's P
export const CH = ['X', 'Y', 'Z', 'PITCH', 'ROLL', 'YAW', 'SP', 'SY', 'SR', 'HP', 'HY', 'HR', 'LSP', 'LSR', 'LST', 'LE', 'RSP', 'RSR', 'RST', 'RE', 'LHP', 'LHR', 'LHT', 'LK', 'LA', 'RHP', 'RHR', 'RHT', 'RK', 'RA'];

export async function fetchOnce(name) {
    const f = path.join(CACHE, name);
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
    const s = name.split(/[_.]/)[0];
    const url = `http://mocap.cs.cmu.edu/subjects/${s}/${name}`;
    const r = await fetch(url, { headers: { 'user-agent': 'mocap-fetch/1.0' } });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const t = await r.text();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(f, t);
    return t;
}

// ------------------------------------------------------------------ ASF / AMC
export function parseASF(text) {
    const lines = text.split(/\r?\n/);
    const bones = { root: { name: 'root', dir: [0, 0, 0], len: 0, axis: [0, 0, 0], dof: ['rx', 'ry', 'rz'] } };
    let unit = 1, i = 0;
    const children = {};
    for (; i < lines.length; i++) {
        const l = lines[i].trim();
        if (l.startsWith('length')) unit = 1 / parseFloat(l.split(/\s+/)[1]);
        if (l === 'begin' && lines[i - 1] && !/hierarchy/.test(lines[i - 1])) {
            const b = { dof: [], axis: [0, 0, 0], dir: [0, 0, 0], len: 0 };
            for (i++; lines[i].trim() !== 'end'; i++) {
                const w = lines[i].trim().split(/\s+/);
                if (w[0] === 'name') b.name = w[1];
                else if (w[0] === 'direction') b.dir = w.slice(1, 4).map(Number);
                else if (w[0] === 'length') b.len = Number(w[1]);
                else if (w[0] === 'axis') b.axis = w.slice(1, 4).map(Number);
                else if (w[0] === 'dof') b.dof = w.slice(1);
            }
            bones[b.name] = b;
        }
        if (/^:hierarchy/.test(l)) {
            for (i += 2; lines[i].trim() !== 'end'; i++) { const w = lines[i].trim().split(/\s+/); children[w[0]] = w.slice(1); }
        }
    }
    const scale = unit * 0.0254;      // ASF lengths are inches times `length`
    for (const b of Object.values(bones)) {
        b.len *= scale;
        b.C = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...b.axis.map((a) => a * Math.PI / 180), 'ZYX'));
        b.Ci = b.C.clone().invert();
        b.d = new THREE.Vector3(...b.dir);
    }
    for (const [p, cs] of Object.entries(children)) for (const c of cs) bones[c].parent = p;
    const order = ['root'];
    for (let k = 0; k < order.length; k++) for (const c of children[order[k]] || []) order.push(c);
    return { bones, order, scale };
}
export function parseAMC(text, scale) {
    const frames = [];
    let cur = null;
    for (const raw of text.split(/\r?\n/)) {
        const l = raw.trim();
        if (!l || l[0] === '#' || l[0] === ':') continue;
        if (/^\d+$/.test(l)) { cur = {}; frames.push(cur); continue; }
        const w = l.split(/\s+/);
        cur[w[0]] = w.slice(1).map(Number);
    }
    for (const f of frames) if (f.root) for (let k = 0; k < 3; k++) f.root[k] *= scale;
    return frames;
}
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
// every bone's global rotation (Matrix4), and where it starts and ends
export function pose(asf, fr) {
    const out = {};
    for (const name of asf.order) {
        const b = asf.bones[name], v = fr[name] || [];
        const r = { x: 0, y: 0, z: 0 };
        let vals = v;
        if (name === 'root') vals = v.slice(3);
        const dof = name === 'root' ? ['rx', 'ry', 'rz'] : b.dof;
        dof.forEach((d, k) => { r[d[1]] = (vals[k] || 0) * Math.PI / 180; });
        const M = new THREE.Matrix4().makeRotationFromEuler(_e.set(r.x, r.y, r.z, 'ZYX'));
        const L = new THREE.Matrix4().multiplyMatrices(b.C, M).multiply(b.Ci);
        const R = name === 'root' ? L : new THREE.Matrix4().multiplyMatrices(out[b.parent].R, L);
        const start = name === 'root' ? new THREE.Vector3(v[0] || 0, v[1] || 0, v[2] || 0) : out[b.parent].end.clone();
        const end = start.clone().addScaledVector(b.d.clone().applyMatrix4(_m.extractRotation(R)), b.len);
        out[name] = { R, start, end };
    }
    return out;
}

// ------------------------------------------------------------------ to the game's angles
const qOf = (m) => new THREE.Quaternion().setFromRotationMatrix(m);
const frameQ = (X, Y, Z) => qOf(new THREE.Matrix4().makeBasis(X, Y, Z));
// a bone frame whose -Y is `down` and whose Z leans to `zHint` (made perpendicular)
function boneFrame(down, zHint, zFallback) {
    const Y = down.clone().negate().normalize();
    const zp = zHint.clone().addScaledVector(Y, -zHint.dot(Y));
    const zf = zFallback.clone().addScaledVector(Y, -zFallback.dot(Y)).normalize();
    const w = Math.min(1, zp.length() / 0.2);
    const Z = zp.normalize().multiplyScalar(w).addScaledVector(zf, 1 - w).normalize();
    const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
    Z.crossVectors(X, Y).normalize();
    return frameQ(X, Y, Z);
}
const eul = (q, order) => new THREE.Euler().setFromQuaternion(q, order);
export function angles(asf, p, heading, restAnk) {
    const H = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -heading);
    const Qp = qOf(p.root.R).premultiply(H), Qc = qOf(p.thorax.R).premultiply(H), Qh = qOf(p.head.R).premultiply(H);
    const o = {};
    const ep = eul(Qp, 'YXZ'); o.PITCH = ep.x; o.YAW = ep.y; o.ROLL = ep.z;
    const es = eul(Qp.clone().invert().multiply(Qc), 'YXZ'); o.SP = es.x; o.SY = es.y; o.SR = es.z;
    const eh = eul(Qc.clone().invert().multiply(Qh), 'YXZ'); o.HP = eh.x; o.HY = eh.y; o.HR = eh.z;
    const V = (v) => v.clone().applyQuaternion(H);
    const fwdP = new THREE.Vector3(0, 0, 1).applyQuaternion(Qp), fwdC = new THREE.Vector3(0, 0, 1).applyQuaternion(Qc);
    for (const [S, t] of [['L', 1], ['R', -1]]) {
        const s = S.toLowerCase();
        // leg
        const hip = V(p[s + 'femur'].start), knee = V(p[s + 'femur'].end), ank = V(p[s + 'tibia'].end), ball = V(p[s + 'foot'].end);
        const d = knee.clone().sub(hip).normalize(), sh = ank.clone().sub(knee).normalize();
        const Qt = boneFrame(d, sh.clone().negate(), fwdP);
        const lt = eul(Qp.clone().invert().multiply(Qt), 'YZX');
        o[S + 'HP'] = -lt.x; o[S + 'HT'] = lt.y * t; o[S + 'HR'] = lt.z * t;
        const kn = Math.acos(Math.max(-1, Math.min(1, d.dot(sh))));
        o[S + 'K'] = kn;
        const Qs = Qt.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kn));
        const fl = ball.clone().sub(ank).normalize().applyQuaternion(Qs.clone().invert());
        o[S + 'A'] = Math.atan2(-fl.y, fl.z) - restAnk[S];
        // arm
        const shd = V(p[s + 'humerus'].start), elb = V(p[s + 'humerus'].end), wr = V(p[s + 'radius'].end);
        const du = elb.clone().sub(shd).normalize(), df = wr.clone().sub(elb).normalize();
        const Qu = boneFrame(du, df, fwdC);
        const lu = eul(Qc.clone().invert().multiply(Qu), 'YZX');
        o[S + 'SP'] = -lu.x; o[S + 'ST'] = lu.y * t; o[S + 'SR'] = lu.z * t;
        o[S + 'E'] = Math.acos(Math.max(-1, Math.min(1, du.dot(df))));
    }
    return o;
}
// the ankle's angle against the shin in the calibrated pose (the game's 0 is the foot square to the shin)
export function restAnkles(asf) {
    const p = pose(asf, {}), out = {};
    for (const S of ['L', 'R']) {
        const s = S.toLowerCase(), knee = p[s + 'femur'].end, ank = p[s + 'tibia'].end, ball = p[s + 'foot'].end;
        const sh = ank.clone().sub(knee).normalize();
        const Qf = boneFrame(sh, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
        const fl = ball.clone().sub(ank).normalize().applyQuaternion(Qf.invert());
        out[S] = Math.atan2(-fl.y, fl.z);
    }
    return out;
}

// ------------------------------------------------------------------ one trial
function trial(asf, frames, name, kind) {
    const B = asf.bones, leg = B.lfemur.len + B.ltibia.len;
    const poses = frames.map((f) => pose(asf, f));
    const n = poses.length, fps = 120;
    const mid = poses.map((p) => p.lfemur.start.clone().add(p.rfemur.start).multiplyScalar(0.5));
    // the ground: the soles' lowest points over the trial
    const lowL = poses.map((p) => Math.min(p.lfoot.end.y, p.ltoes.end.y)), lowR = poses.map((p) => Math.min(p.rfoot.end.y, p.rtoes.end.y));
    const sorted = [...lowL, ...lowR].sort((a, b) => a - b), ground = sorted[Math.floor(sorted.length * 0.03)];
    const ankH = (S, i) => poses[i][S + 'tibia'].end.y - ground;
    const ankStance = { l: Math.min(...poses.map((_, i) => ankH('l', i))), r: Math.min(...poses.map((_, i) => ankH('r', i))) };
    // heading of the whole trial (a straight line)
    const disp = mid[n - 1].clone().sub(mid[0]);
    const heading0 = Math.atan2(disp.x, disp.z);
    const fwdOf = (S) => (i) => new THREE.Vector3(Math.sin(heading0), 0, Math.cos(heading0)).dot(poses[i][S + 'tibia'].end.clone().sub(mid[i]));
    // heel strikes: the ankle furthest forward of the pelvis, then down to the ground
    const strikesOf = (S) => {
        const fwd = fwdOf(S), out = [];
        for (let i = 8; i < n - 8; i++) {
            let mx = true;
            for (let j = -8; j <= 8; j++) if (fwd(i + j) > fwd(i)) { mx = false; break; }
            if (!mx || fwd(i) < 0.05) continue;
            let k = i;
            while (k < n - 1 && k < i + 40 && ankH(S, k) > ankStance[S] + 0.025) k++;
            if (!out.length || k - out[out.length - 1] > 30) out.push(k);
        }
        return out;
    };
    const sL = strikesOf('l'), sR = strikesOf('r');
    // the cycles (left strike to left strike), without the first and last of a long trial (speeding up, slowing
    // down). A trial too short for a whole cycle (a run crosses the capture area in a second) gives half of one, from
    // the left strike to the right, and the other half is the same mirrored (the right leg doing what the left did)
    let use = [];
    for (let c = 0; c < sL.length - 1; c++) use.push({ a: sL[c], b: sL[c + 1], half: false });
    if (use.length > 3) use = use.slice(1, -1);
    if (!use.length) for (const a of sL) { const r = sR.find((x) => x > a + 20 && x < a + 150); if (r) { use.push({ a, b: r, half: true }); break; } }
    if (!use.length) return null;
    const restAnk = restAnkles(asf);
    const acc = Object.fromEntries(CH.map((c) => [c, new Float64Array(N + 1)]));
    const MIRROR_NEG = { X: 1, ROLL: 1, YAW: 1, SY: 1, SR: 1, HY: 1, HR: 1 };
    const mate = (c) => (c[0] === 'L' ? 'R' + c.slice(1) : c[0] === 'R' && c !== 'ROLL' ? 'L' + c.slice(1) : c);
    let speed = 0, dur = 0, stance = 0;
    for (const { a, b, half } of use) {
        const d = mid[b].clone().sub(mid[a]); d.y = 0;
        const hd = Math.atan2(d.x, d.z), len = d.length(), T = (b - a) / fps;
        speed += len / T; dur += T * (half ? 2 : 1);
        const fz = new THREE.Vector3(Math.sin(hd), 0, Math.cos(hd));
        // (x: to the person's left is +x in the game, which faces +z: left = up x forward)
        const left = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fz);
        let on = 0;
        for (let s = 0; s <= N; s++) {
            const U = s / N, mir = half && U >= 0.5 && s < N, u = half ? (s === N ? 1 : (U * 2) % 1) : U;
            const fi = a + u * (b - a), i0 = Math.floor(fi), w = fi - i0, i1 = Math.min(n - 1, i0 + 1);
            const o0 = angles(asf, poses[i0], hd, restAnk), o1 = angles(asf, poses[i1], hd, restAnk);
            for (const c of CH) if (o0[c] !== undefined) { const src = mir ? mate(c) : c, v = o0[src] + (o1[src] - o0[src]) * w; acc[c][s] += mir && MIRROR_NEG[c] ? -v : v; }
            const m = mid[i0].clone().lerp(mid[i1], w), rel = m.clone().sub(mid[a]);
            const along = rel.dot(fz) - len * u;
            acc.X[s] += rel.dot(left) / leg * (mir ? -1 : 1);
            acc.Z[s] += along / leg;
            acc.Y[s] += (m.y - ground - (B.lfemur.len + B.ltibia.len + ankStance.l)) / leg;
            // (on the ground: the ankle or the ball of the foot all but still)
            const S = mir ? 'r' : 'l';
            if (s < N && i0 > 0 && i0 < n - 1) {
                const hv = (q) => Math.hypot(q(i0 + 1).x - q(i0 - 1).x, q(i0 + 1).z - q(i0 - 1).z) * fps / 2;
                if (Math.min(hv((i) => poses[i][S + 'tibia'].end), hv((i) => poses[i][S + 'foot'].end)) < Math.max(0.3, 0.22 * len / T * (half ? 1 : 1))) on++;
            }
        }
        stance += on / N;
    }
    const k = use.length;
    for (const c of CH) for (let s = 0; s <= N; s++) acc[c][s] /= k;
    // (the cycle must close: what is left between its end and its start is spread over it)
    for (const c of CH) { const dv = acc[c][N] - acc[c][0]; for (let s = 0; s <= N; s++) acc[c][s] -= dv * s / N; }
    // a walk in a straight line has no average sideways offset, turn or lean to one side: those are the capture's
    // (the subject's calibration, a glance), taken out; the head's pitch too (the game turns the head itself)
    for (const c of ['X', 'Z', 'YAW', 'ROLL', 'SY', 'SR', 'HY', 'HR', 'HP']) { let m = 0; for (let s = 0; s < N; s++) m += acc[c][s]; m /= N; for (let s = 0; s <= N; s++) acc[c][s] -= m; }
    speed /= k; dur /= k; stance /= k;
    const kmin = Math.min(...acc.LK.slice(0, N), ...acc.RK.slice(0, N)), kmax = Math.min(Math.max(...acc.LK), Math.max(...acc.RK));
    const hipR = Math.max(...acc.LHP) - Math.min(...acc.LHP);
    if (hipR > 1.3) { console.log(`${name}: hip swings ${(hipR * 57.3).toFixed(0)} degrees (a bad join), left out`); return null; }
    // (round 31: a slow walk bends the knee less; --slow-knee <rad> lets slow cycles, under 0.9 leg lengths a second,
    // through from that bend: the Content pack's slow walks. The game's own list is made without it)
    const kneeMin = SLOW_KNEE !== null && speed / leg < 0.9 ? SLOW_KNEE : 0.75;
    if (kmin < -0.05 || kmax < kneeMin) { console.log(`${name}: knee from ${(kmin * 57.3).toFixed(0)} to ${(kmax * 57.3).toFixed(0)} degrees, left out`); return null; }
    return { name, kind, subject: name.split('_')[0], speed: speed / leg, stride: speed * dur / leg, dur, stance, acc, leg, cycles: k, half: use[0].half };
}

// Fourier series of a channel sampled N times over one cycle
export function fourier(v) {
    const out = [v.reduce((a, b) => a + b, 0) / N];
    for (let h = 1; h <= K; h++) {
        let a = 0, b = 0;
        for (let s = 0; s < N; s++) { const ph = 2 * Math.PI * h * s / N; a += v[s] * Math.cos(ph); b += v[s] * Math.sin(ph); }
        out.push(2 * a / N, 2 * b / N);
    }
    return out;
}
function evalF(c, u) { let v = c[0]; for (let h = 1; h <= K; h++) { const ph = 2 * Math.PI * h * u; v += c[2 * h - 1] * Math.cos(ph) + c[2 * h] * Math.sin(ph); } return v; }

// ------------------------------------------------------------------ main
async function main() {
const trialsFile = argOf('--trials'), jsonOut = argOf('--json');
if (trialsFile) TRIALS = JSON.parse(fs.readFileSync(trialsFile, 'utf8'));
const SUBJECTS = [...new Set(TRIALS.map((t) => t[0].split('_')[0]))];
const asfs = {};
for (const s of SUBJECTS) asfs[s] = parseASF(await fetchOnce(`${s}.asf`));
const clips = [];
for (const [t, kind] of TRIALS) {
    const s = t.split('_')[0], asf = asfs[s];
    const fr = parseAMC(await fetchOnce(`${t}.amc`), asf.scale);
    let c = null;
    try { c = trial(asf, fr, t, kind); } catch (e) { console.log(`${t}: ${e.message}, left out`); continue; }
    if (!c) { console.log(`${t}: too few cycles, left out`); continue; }
    clips.push(c);
}
// The knee never quite straightens in these captures (about 12 to 20 degrees bent at its straightest in a walk, where
// a person is at about 5): a marker offset of each subject's calibration. Each subject's knees are straightened by
// what his walks show, the ankle given the same back (the foot stays as it was against the ground), the pelvis
// raised by what the straighter stance leg adds
const off = {};
for (const c of clips) if (c.kind === 'walk') (off[c.subject] ||= []).push(Math.min(...c.acc.LK.slice(0, N)), Math.min(...c.acc.RK.slice(0, N)));
for (const c of clips) {
    const o = off[c.subject] ? off[c.subject].sort((x, y) => x - y)[Math.floor(off[c.subject].length / 2)] - 5 * Math.PI / 180 : 0;
    if (o <= 0) continue;
    c.kneeOff = o;
    for (let s = 0; s <= N; s++) {
        const kl = c.acc.LK[s], kr = c.acc.RK[s], ks = Math.min(kl, kr);
        c.acc.LK[s] = Math.max(0.02, kl - o); c.acc.RK[s] = Math.max(0.02, kr - o);
        c.acc.LA[s] += kl - c.acc.LK[s]; c.acc.RA[s] += kr - c.acc.RK[s];
        c.acc.Y[s] += (Math.cos(Math.max(0.02, ks - o) / 2) - Math.cos(ks / 2)) * 0.98;
    }
}
// a cycle the 8 harmonics cannot follow (a marker that jumped) is left out
for (let i = clips.length - 1; i >= 0; i--) {
    const c = clips[i];
    let e = 0, ech = '';
    for (const ch of CH) { const co = fourier(c.acc[ch]); for (let s = 0; s < N; s++) { const d = Math.abs(evalF(co, s / N) - c.acc[ch][s]); if (d > e) { e = d; ech = ch; } } }
    if (e > 0.14) { console.log(`${c.name}: ${ech} jumps (${(e * 57.3).toFixed(0)} degrees from the smooth cycle), left out`); clips.splice(i, 1); }
}
clips.sort((a, b) => a.speed - b.speed);
// at most three walks and three runs of each person (the slowest, the middle one, the fastest): the others add little
// but bytes
{
    const keep = new Set();
    const groups = new Map();
    for (const c of clips) { const k = c.subject + c.kind; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
    for (const g of groups.values()) { keep.add(g[0]); keep.add(g[g.length - 1]); keep.add(g[Math.floor(g.length / 2)]); }
    for (let i = clips.length - 1; i >= 0; i--) if (!keep.has(clips[i])) clips.splice(i, 1);
}
// quantised to 1/2000 of a radian (or of a leg length): the error is far below what can be seen
const Q = 2000;
let maxErr = 0, errCh = '';
const rows = clips.map((c) => {
    const coef = CH.map((ch) => fourier(c.acc[ch]).map((x) => Math.round(x * Q)));
    CH.forEach((ch, j) => { for (let s = 0; s < N; s++) { const e0 = maxErr; maxErr = Math.max(maxErr, Math.abs(evalF(coef[j].map((x) => x / Q), s / N) - c.acc[ch][s]) ); if (maxErr > e0) errCh = c.name + ' ' + ch; } });
    return { n: c.name, k: c.kind, v: +c.speed.toFixed(4), st: +c.stride.toFixed(4), on: +c.stance.toFixed(3), c: coef };
});
if (REPORT) {
    console.log('trial  kind  half speed(leg/s) m/s@0.86  stride(leg) cycle(s) stance  cycles  knee max  hip range  elbow');
    for (const c of clips) {
        const kmax = Math.max(...c.acc.LK) * 180 / Math.PI, hr = (Math.max(...c.acc.LHP) - Math.min(...c.acc.LHP)) * 180 / Math.PI, el = c.acc.LE.reduce((a, b) => a + b, 0) / N * 180 / Math.PI;
        console.log(`${c.name}  ${c.kind}  ${c.half ? 'h' : '-'}  knee-${((c.kneeOff || 0) * 57.3).toFixed(0)}  ${c.speed.toFixed(2)}  ${(c.speed * 0.86).toFixed(2)}  ${c.stride.toFixed(2)}  ${c.dur.toFixed(2)}  ${c.stance.toFixed(2)}  ${c.cycles}  ${kmax.toFixed(0)}  ${hr.toFixed(0)}  ${el.toFixed(0)}`);
    }
    console.log(`largest reconstruction error ${(maxErr * 180 / Math.PI).toFixed(2)} degrees (or ${(maxErr * 86).toFixed(2)} cm), ${errCh}`);
}
if (jsonOut) { fs.writeFileSync(jsonOut, JSON.stringify({ CH, K, Q, rows })); console.log(`wrote ${jsonOut}: ${rows.length} cycles`); return; }
const body = `// Generated by web/tools/mocap_cmu.mjs (round 26). Do not edit by hand.
// Walking and running cycles from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu). The data used in
// this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
// Free to use for any purpose. Trials: ${clips.map((c) => c.name).join(', ')}.
// Each cycle starts at the left heel strike. v: speed and st: stride (two steps) in leg lengths (thigh + shin) a second
// and per cycle; on: the share of the cycle a foot is on the ground; c: for each channel (CH, names of figure.js's P)
// a Fourier series (mean, then cos and sin of 1..${K} turns a cycle), in 1/${Q} of a radian or of a leg length.
export const MOCAP_CH = ${JSON.stringify(CH)};
export const MOCAP_K = ${K};
export const MOCAP_Q = ${Q};
export const MOCAP_CLIPS = [
${rows.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}
];
`;
fs.writeFileSync(OUT, body);
console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${clips.length} cycles, ${body.length} bytes`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
