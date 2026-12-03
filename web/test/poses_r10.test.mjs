// The round-10 clips of poses.js, in node (no browser): every new clip is registered, is
// sampled through its length, gives finite numbers within what a body can do, loops
// without a jump (first and last frame alike), has no pop from one frame to the next, and
// a one-shot that should come back to where it started does. The animator plays them
// (whole body, upper body, a flee run through anim.move's clip option), and CAR_MOVES add
// only finite, bounded amounts.
//
//   node --import ./web/test/lib/three-node.mjs web/test/poses_r10.test.mjs

import * as THREE from 'three';
import { P, UPPER, FACE } from '../src/game/figure.js';
import { CLIPS, UPPER_CLIPS, ONE_SHOT, CLIP_INFO, CAR_MOVES, IDLE_VARIANTS, DANCES, COWERS, FLEES, FIGHT_STRIKES, Animator } from '../src/game/poses.js';

let fails = 0;
const fail = (m) => { fails++; console.log('  FAIL ' + m); };
const NAMES = Object.keys(P).filter((k) => k !== 'N');
const nameOf = (i) => NAMES.find((k) => P[k] === i);

// what a joint may plausibly reach (radians; metres for the pelvis offsets; 0..1 for most of the face)
const LIM = {};
const lim = (keys, lo, hi) => { for (const k of keys) LIM[P[k]] = [lo, hi]; };
lim(['X', 'Z'], -0.4, 0.4); lim(['Y'], -1.0, 0.25); lim(['PITCH'], -0.8, 1.6); lim(['ROLL', 'YAW'], -0.6, 0.6);
lim(['SP'], -0.6, 1.6); lim(['SY'], -1.0, 1.0); lim(['SR'], -0.6, 0.6);
lim(['HP'], -1.3, 1.0); lim(['HY'], -1.3, 1.3); lim(['HR'], -0.6, 0.6);
lim(['LSP', 'RSP'], -1.0, 3.2); lim(['LSR', 'RSR'], -0.6, 3.0); lim(['LST', 'RST'], -1.6, 1.6); lim(['LE', 'RE'], -0.05, 2.6);
lim(['LHP', 'RHP'], -0.8, 2.1); lim(['LHR', 'RHR'], -0.4, 0.8); lim(['LHT', 'RHT'], -0.6, 0.6); lim(['LK', 'RK'], -0.05, 2.65); lim(['LA', 'RA'], -1.95, 1.4);     // (the sprint's own ankles, in gait, reach -1.88)
lim(['BROW'], -1, 1); lim(['MOUTH', 'LGRIP', 'RGRIP', 'SMILE', 'BLINK', 'PAIN', 'PURSE'], 0, 1); lim(['EYEX', 'EYEY'], -0.6, 0.6); lim(['LTOE', 'RTOE'], -0.5, 1);

const fig = { seed: 2.74, look: { gait: {}, height: 1 } };
const o = new Float32Array(P.N), a0 = new Float32Array(P.N), a1 = new Float32Array(P.N), prev = new Float32Array(P.N);

// the new names, as the README and people.js use them
const WANT_BODY = ['idleShift', 'idleFold', 'idlePockets', 'idleWatch', 'idleStretch', 'benchSit', 'benchSitDown', 'benchStandUp', 'leanWall', 'leanRail', 'danceStep', 'danceArms', 'danceSway', 'breaststroke', 'tread', 'cowerTremble', 'cowerKneel', 'fleeFlail', 'fleeLook', 'fightStance', 'kick', 'hitReact', 'idleHips', 'idleLook', 'crouchIdle', 'crouchCover', 'crouchRun'];
const WANT_UPPER = ['phoneTalk', 'phoneText', 'carryBags', 'carryBox', 'guard', 'leadJab', 'cross', 'hook', 'block', 'talkBeat', 'talkOpen', 'talkPoint'];
console.log('[poses_r10] registered');
for (const n of WANT_BODY) if (typeof CLIPS[n] !== 'function' || !CLIP_INFO[n] || CLIP_INFO[n].layer !== 'body') fail(`body clip ${n} missing or not described`);
for (const n of WANT_UPPER) if (typeof UPPER_CLIPS[n] !== 'function' || !CLIP_INFO[n] || CLIP_INFO[n].layer !== 'upper') fail(`upper clip ${n} missing or not described`);
for (const n of Object.keys(CLIP_INFO)) if (!WANT_BODY.includes(n) && !WANT_UPPER.includes(n)) fail(`CLIP_INFO has ${n}, not tested`);
for (const [n, i] of Object.entries(CLIP_INFO)) if (i.layer === 'upper' && !i.loop && ONE_SHOT[n] !== i.len) fail(`${n}: ONE_SHOT ${ONE_SHOT[n]} != len ${i.len}`);
for (const n of [...IDLE_VARIANTS, ...DANCES, ...COWERS]) if (!CLIPS[n]) fail(`choice ${n} is no clip`);
for (const n of FLEES) if (n && !CLIPS[n]) fail(`flee ${n} is no clip`);
for (const n of FIGHT_STRIKES) if (!CLIPS[n] && !UPPER_CLIPS[n]) fail(`strike ${n} is no clip`);
// the older clips are all still there
for (const n of ['stand', 'gait', 'air', 'land', 'down', 'getUp', 'sit', 'drive', 'ride', 'cower', 'swim', 'stagger', 'sitDown', 'standUp']) if (!CLIPS[n]) fail(`old clip ${n} gone`);
for (const n of ['talk', 'listen', 'phone', 'text', 'wave', 'panic', 'angry', 'shrug', 'reach', 'push', 'drag', 'aim', 'fire', 'reload', 'hold', 'swing', 'stab', 'throw', 'pour', 'spray', 'give', 'handsup', 'jab', 'pick', 'flinch', 'brace', 'catchFall']) if (!UPPER_CLIPS[n]) fail(`old upper clip ${n} gone`);

// a gait-like clip's arguments at time t (the phase goes round `strides` times over the length)
const gaitArg = (info, t) => ({ phase: (info.strides || 1) * Math.PI * 2 * t / info.len, run: 0.9, speed: 5.6, amp: 0.75, fear: true, dir: 0, spot: 0, limp: 0, drunk: 0 });
const sample = (n, info, t, out) => {
    out.fill(0);
    const fn = info.layer === 'upper' ? UPPER_CLIPS[n] : CLIPS[n];
    fn(out, t, fig, info.strides ? gaitArg(info, t) : {});
    return out;
};
const idx = (info) => (info.layer === 'upper' ? UPPER : NAMES.map((k) => P[k]));

console.log('[poses_r10] sampled');
const rows = [];
for (const [n, info] of Object.entries(CLIP_INFO)) {
    if (!(typeof (info.layer === 'upper' ? UPPER_CLIPS[n] : CLIPS[n]) === 'function')) continue;
    const ids = idx(info), steps = Math.max(240, Math.round(info.len * 240));
    let bad = 0, worstJump = 0, worstAt = '';
    for (let s = 0; s <= steps; s++) {
        const t = info.len * s / steps;
        sample(n, info, t, o);
        for (const i of ids) {
            const v = o[i];
            if (!Number.isFinite(v)) { if (bad++ < 3) fail(`${n} t=${t.toFixed(3)} ${nameOf(i)} not finite`); continue; }
            const L = LIM[i];
            if (L && (v < L[0] - 1e-6 || v > L[1] + 1e-6)) { if (bad++ < 3) fail(`${n} t=${t.toFixed(3)} ${nameOf(i)}=${v.toFixed(3)} outside ${L}`); }
            if (s > 0 && !FACE.includes(i)) { const j = Math.abs(v - prev[i]) * (steps / info.len) / 120; if (j > worstJump) { worstJump = j; worstAt = `${nameOf(i)} t=${t.toFixed(2)}`; } }
        }
        prev.set(o);
    }
    // per 1/120 s, no joint may jump more than this (a pop; a face may wince or blink at once)
    if (worstJump > 0.3) fail(`${n}: a jump of ${worstJump.toFixed(3)} in 1/120 s (${worstAt})`);
    let close = 0;
    if (info.loop || info.returns) {
        sample(n, info, 0, a0); sample(n, info, info.len, a1);
        for (const i of ids) close = Math.max(close, Math.abs(a0[i] - a1[i]));
        const tol = info.loop ? 1e-3 : 0.06;
        if (close > tol) fail(`${n}: first and last frame differ by ${close.toFixed(4)} (${info.loop ? 'loop' : 'return'})`);
    }
    rows.push(`${n.padEnd(13)} ${info.layer.padEnd(5)} ${String(info.len).padEnd(5)}s ${info.loop ? 'loop  ' : 'once  '} end-start ${close.toFixed(4)}  max step ${worstJump.toFixed(3)}`);
}
for (const r of rows) console.log('  ' + r);

// the bench: sitting down ends where benchSit begins, standing up begins there
console.log('[poses_r10] seams');
const seam = (label, fa, ta, fb, tb, tol = 1e-4) => {
    a0.fill(0); a1.fill(0); fa(a0, ta, fig, {}); fb(a1, tb, fig, {});
    let d = 0; for (let i = 0; i < P.N; i++) d = Math.max(d, Math.abs(a0[i] - a1[i]));
    if (d > tol) fail(`${label}: ${d.toFixed(4)}`); else console.log(`  ${label}: ${d.toExponential(1)}`);
};
seam('benchSitDown end = benchSit start', CLIPS.benchSitDown, CLIP_INFO.benchSitDown.len, CLIPS.benchSit, 0);
seam('benchStandUp start = benchSit start', CLIPS.benchStandUp, 0, CLIPS.benchSit, 0);
// the bench cycle of people.js (benchLife): standing up ends, moved to the ground in front of the seat, on idleStretch's first frame, which sitting down begins from
const onGround = (fn) => (out, t, f, a) => { fn(out, t, f, a); out[P.Y] += 0.47; out[P.Z] -= 0.25; };
seam('benchStandUp end (on the ground) = idleStretch start', onGround(CLIPS.benchStandUp), CLIP_INFO.benchStandUp.len, CLIPS.idleStretch, 0, 1e-5);
seam('benchSitDown start (on the ground) = idleStretch end', onGround(CLIPS.benchSitDown), 0, CLIPS.idleStretch, CLIP_INFO.idleStretch.len, 1e-3);
seam('benchSit end of loop = benchStandUp start', CLIPS.benchSit, CLIP_INFO.benchSit.len * 5, CLIPS.benchStandUp, 0, 1e-3);
seam('kick start = fightStance start', CLIPS.kick, 0, CLIPS.fightStance, 0);
seam('kick end = fightStance start', CLIPS.kick, CLIP_INFO.kick.len, CLIPS.fightStance, 0);

// the car additions: finite, small
console.log('[poses_r10] car moves');
for (const [n, fn] of Object.entries(CAR_MOVES)) {
    let mx = 0;
    for (let s = 0; s <= 50; s++) for (const sd of [1, -1]) {
        o.fill(0); CLIPS.stand(o, 0, fig, {}); a0.set(o);
        fn(o, s / 50, sd, 1);
        for (let i = 0; i < P.N; i++) { if (!Number.isFinite(o[i])) fail(`${n}: not finite`); mx = Math.max(mx, Math.abs(o[i] - a0[i])); }
        fn(a1.fill(0), 0, sd, 1); fn(a1, 1, sd, 1);
    }
    if (mx > 2.0) fail(`${n}: adds ${mx}`);
    console.log(`  ${n}: largest change ${mx.toFixed(3)}`);
}

// the animator plays them (a stand-in figure: no meshes, no ground)
console.log('[poses_r10] animator');
const fake = () => ({ pose: new Float32Array(P.N), look: { gait: {}, height: 1 }, pos: new THREE.Vector3(), yaw: 0, parent: null, lod: 2, f: { head: { p: new THREE.Vector3(0, 1.6, 0) }, ftL: { p: new THREE.Vector3() }, ftR: { p: new THREE.Vector3() } }, ik: {}, setIK() {}, dims: { leg: { 1: { thigh: 0.44, shin: 0.42 }, '-1': { thigh: 0.44, shin: 0.42 } } }, exertion: 0 });
{
    const f = fake(), an = new Animator(f);
    for (const n of WANT_BODY) {
        if (CLIP_INFO[n].strides) continue;
        an.play(n, {}, 0.2);
        for (let k = 0; k < 90; k++) an.update(1 / 60);
        if (an.name !== n) fail(`animator did not keep ${n}`);
        for (let i = 0; i < P.N; i++) if (!Number.isFinite(f.pose[i])) { fail(`animator ${n}: pose not finite`); break; }
    }
    an.play('stand', {}, 0.2);
    for (const n of WANT_UPPER) {
        an.playUpperBody(n, CLIP_INFO[n].loop ? 2 : 0);
        for (let k = 0; k < 30; k++) an.update(1 / 60);
        for (let i = 0; i < P.N; i++) if (!Number.isFinite(f.pose[i])) { fail(`animator upper ${n}: pose not finite`); break; }
    }
    // a one-shot strike from the guard goes back to the guard
    an.playUpperBody('guard'); an.update(1 / 60); an.playUpperBody('cross');
    for (let k = 0; k < 60; k++) an.update(1 / 60);
    if (!an.upper || an.upper.name !== 'guard') fail(`after cross the upper body is ${an.upper && an.upper.name}, not guard`);
    // a flee run through move's clip option, moving the figure as the game does
    const f2 = fake(), an2 = new Animator(f2), opts = { clip: 'fleeFlail' };
    for (let k = 0; k < 120; k++) { f2.pos.z += 5.5 / 60; an2.move(5.5, 1 / 60, true, 0.12, opts); an2.update(1 / 60); }
    if (an2.name !== 'fleeFlail') fail(`move with clip plays ${an2.name}`);
    for (let i = 0; i < P.N; i++) if (!Number.isFinite(f2.pose[i])) { fail('flee run: pose not finite'); break; }
    an2.move(5.5, 1 / 60, true, 0.12, null);
    if (an2.name !== 'gait') fail(`move without clip plays ${an2.name}`);
    console.log(`  ${WANT_BODY.length} body and ${WANT_UPPER.length} upper clips played; strike back to guard; move({ clip }) ok`);
}

console.log(fails ? `[poses_r10] ${fails} failure(s)` : '[poses_r10] all good');
process.exit(fails ? 1 : 0);
