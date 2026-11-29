// The gun in the hands: reloads by kind of gun, drawing and holstering, the kick of each
// class, and how the player moves when hurt, falls, lands, wades and climbs over low walls.
//
// Reloads (the player: the gun is brought in to the chest and canted, and both hands are put
// by IK on the gun's own parts, which gunmesh.js reports in spec.reload; the magazine, shell
// or speedloader travels in the left hand; officers on foot do the same with the canned clips):
//   pistol    thumb the release, the left hand to the belt and back with a magazine, into the
//             grip, a slap, the slide racked over the top
//   revolver  the cylinder swung out, the muzzle up to dump the cases, a speedloader in, shut
//   rifle     (box magazines: rifles, carbines, sub-machine guns, battle rifles) the old one
//             out and dropped, a new one from the pouch, rocked in, the charging handle pulled
//   shotgun   shell by shell into the loading port under the gun (each shell is one reload
//             of weapons.js, so the hand goes once per shell), the pump racked at the end
//   bolt      the bolt up and back with the right hand, rounds pressed in, forward and down
//   belt      (machine guns) the feed cover up, the old box off, a new box on, the belt laid
//             in, the cover slapped shut, the handle pulled
// Each is laid out over the gun's own reload time (stats.reload), whatever it is.
//
// Hooks: people.js calls reloads.player() from gunHands (true: the hands are done here),
// reloads.officer() for an officer on foot, reloads.moveOpts() and reloads.override() for the
// player's walk. The clips are in UPPER_CLIPS (reloadHold, reload_pistol, reload_revolver,
// reload_rifle, reload_shotgun, reload_bolt, reload_mg, draw, holster) and CLIPS (fallFlail,
// landHard, wade, vault).

import * as THREE from 'three';
import { P, BODY } from './figure.js';
import { CLIPS, UPPER_CLIPS, ONE_SHOT } from './poses.js';
import { gunHand } from './characters.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { const t = c01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();

// the kind of reload a gun gets
export function reloadKind(stats, spec) {
    const r = spec && spec.reload, cls = stats && stats.cls;
    if (cls === 'revolver' || (r && r.kind === 'revolver')) return 'revolver';
    if (cls === 'pistol' || (r && r.kind === 'pistol')) return 'pistol';
    if (stats && stats.shells) return 'shotgun';
    if (r && r.kind === 'belt') return 'belt';
    if (r && r.kind === 'bolt') return 'bolt';
    if (cls === 'lmg') return 'belt';
    if (cls === 'sniper' && stats && stats.action === 'bolt') return 'bolt';
    return 'rifle';
}

// ------------------------------------------------------------------ the canned clips (officers, and anyone without IK)
// u: 0..1 of the reload; the time it takes is f.actLen (set by whoever plays it)
const U = (t, f, def) => c01(t / (f.actLen || def));
// a smooth path through key values: keys [[u, v], ...]
function path(keys, u) {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) { const a = keys[i], b = keys[i + 1]; if (u <= b[0]) return mix(a[1], b[1], ss((u - a[0]) / Math.max(1e-6, b[0] - a[0]))); }
    return keys[keys.length - 1][1];
}
// the gun brought in low to the chest, the head down to it
function hold(o) { o[P.RSP] = 0.95; o[P.RSR] = -0.05; o[P.RE] = 1.35; o[P.RST] = -0.3; o[P.LSP] = 0.8; o[P.LSR] = -0.15; o[P.LE] = 1.5; o[P.HP] = 0.45; o[P.SP] = 0.12; o[P.SY] = -0.08; o[P.RGRIP] = 0.9; o[P.BROW] = -0.2; }
function reloadHold(o) { hold(o); }
function reloadPistol(o, t, f) {
    const u = U(t, f, 1.5);
    hold(o);
    // the left hand: to the belt (shoulder back, elbow open) and back up under the grip, then over the top for the slide
    o[P.LSP] = path([[0, 0.8], [0.15, 0.1], [0.35, -0.25], [0.55, 0.75], [0.7, 0.85], [0.8, 1.05], [1, 0.8]], u);
    o[P.LE] = path([[0, 1.5], [0.15, 0.5], [0.35, 0.35], [0.55, 1.6], [0.7, 1.75], [0.8, 1.2], [0.9, 1.6], [1, 1.5]], u);
    o[P.LSR] = path([[0, -0.15], [0.3, 0.2], [0.55, -0.2], [1, -0.15]], u);
    o[P.HP] = path([[0, 0.45], [0.3, 0.6], [0.55, 0.5], [1, 0.4]], u);
    o[P.LGRIP] = path([[0, 0.3], [0.3, 0.9], [0.62, 0.9], [0.66, 0.2], [0.78, 0.9], [0.9, 0.9], [1, 0.4]], u);
}
function reloadRevolver(o, t, f) {
    const u = U(t, f, 2.2);
    hold(o);
    // muzzle up to dump the cases, then down again to load
    o[P.RSP] = path([[0, 0.95], [0.18, 1.3], [0.32, 1.3], [0.45, 0.85], [1, 0.95]], u);
    o[P.RE] = path([[0, 1.35], [0.18, 2.0], [0.32, 2.0], [0.45, 1.3], [1, 1.35]], u);
    o[P.LSP] = path([[0, 0.8], [0.32, 0.95], [0.45, 0.1], [0.55, -0.2], [0.68, 0.8], [1, 0.8]], u);
    o[P.LE] = path([[0, 1.5], [0.32, 1.7], [0.45, 0.5], [0.55, 0.35], [0.68, 1.6], [1, 1.5]], u);
    o[P.HP] = path([[0, 0.45], [0.2, 0.2], [0.4, 0.55], [1, 0.4]], u);
}
function reloadRifle(o, t, f) {
    const u = U(t, f, 2.4);
    hold(o);
    o[P.RSP] = 0.75; o[P.RE] = 1.0;
    // the old magazine out and down, a new one from the pouch, up into the well, then the handle
    o[P.LSP] = path([[0, 0.9], [0.12, 0.75], [0.22, 0.2], [0.38, -0.2], [0.55, 0.65], [0.66, 0.85], [0.78, 1.25], [0.88, 1.1], [1, 0.95]], u);
    o[P.LE] = path([[0, 0.9], [0.12, 1.3], [0.22, 0.6], [0.38, 0.4], [0.55, 1.2], [0.66, 1.35], [0.78, 1.75], [0.88, 2.0], [1, 0.9]], u);
    o[P.LSR] = path([[0, -0.3], [0.38, 0.15], [0.6, -0.3], [0.8, -0.45], [1, -0.3]], u);
    o[P.SP] = 0.15; o[P.HP] = path([[0, 0.35], [0.2, 0.55], [0.5, 0.6], [0.8, 0.3], [1, 0.2]], u);
}
function reloadShotgun(o, t, f) {
    const u = U(t, f, 0.6);
    hold(o);
    o[P.RSP] = 0.7; o[P.RE] = 1.05;
    // one shell: from the belt to the port under the gun, a push
    o[P.LSP] = path([[0, 0.7], [0.3, 0.05], [0.55, 0.05], [0.85, 0.75], [1, 0.7]], u);
    o[P.LE] = path([[0, 1.2], [0.3, 0.5], [0.55, 0.5], [0.85, 1.35], [1, 1.2]], u);
    o[P.LST] = path([[0, -0.6], [0.8, -1.0], [1, -0.6]], u);
}
function reloadBolt(o, t, f) {
    const u = U(t, f, 3);
    hold(o);
    o[P.LSP] = 0.95; o[P.LE] = 0.95; o[P.LSR] = -0.3;
    // the right hand off the grip to the bolt: up, back ... rounds in ... forward, down
    o[P.RSP] = path([[0, 0.95], [0.1, 1.05], [0.22, 0.85], [0.75, 0.85], [0.85, 1.05], [0.95, 0.95], [1, 0.95]], u);
    o[P.RE] = path([[0, 1.35], [0.1, 1.5], [0.22, 1.9], [0.75, 1.9], [0.85, 1.5], [1, 1.35]], u);
    o[P.LSP] = path([[0, 0.95], [0.25, 0.95], [0.35, 0.2], [0.45, 0.85], [0.55, 0.2], [0.65, 0.85], [1, 0.95]], u);
    o[P.HP] = 0.5;
}
function reloadMG(o, t, f) {
    const u = U(t, f, 5);
    hold(o);
    o[P.RSP] = 0.6; o[P.RE] = 0.95;
    o[P.LSP] = path([[0, 0.9], [0.08, 1.4], [0.15, 1.6], [0.25, 0.6], [0.35, -0.1], [0.5, 0.2], [0.62, 0.7], [0.72, 1.3], [0.8, 1.6], [0.86, 1.3], [0.93, 1.1], [1, 0.9]], u);
    o[P.LE] = path([[0, 0.9], [0.15, 1.2], [0.25, 1.0], [0.35, 0.4], [0.5, 0.6], [0.62, 1.1], [0.8, 1.0], [0.93, 1.6], [1, 0.9]], u);
    o[P.SP] = 0.2; o[P.HP] = 0.45;
}
// the gun out of its holster (a.long: off the back) and up; holster: the other way
function draw(o, t, f) {
    const u = U(t, f, 0.3), long = f.actLong;
    if (long) { o[P.RSP] = path([[0, 2.6], [0.5, 1.6], [1, 1.2]], u); o[P.RE] = path([[0, 1.6], [0.5, 1.2], [1, 0.6]], u); o[P.RSR] = path([[0, 0.4], [1, -0.1]], u); o[P.LSP] = path([[0, 0.2], [1, 1.2]], u); o[P.LE] = 0.6; }
    else { o[P.RSP] = path([[0, -0.15], [0.4, 0.3], [1, 1.25]], u); o[P.RE] = path([[0, 0.5], [0.4, 1.2], [1, 0.4]], u); o[P.RSR] = path([[0, 0.25], [1, -0.1]], u); o[P.LSP] = path([[0, 0.1], [1, 1.1]], u); o[P.LE] = path([[0, 0.3], [1, 0.6]], u); }
    o[P.RGRIP] = 0.9; o[P.HP] = 0.15 * (1 - u);
}
function holster(o, t, f) { draw(o, (f.actLen || 0.3) - t, f); }
Object.assign(UPPER_CLIPS, { reloadHold, reload_pistol: reloadPistol, reload_revolver: reloadRevolver, reload_rifle: reloadRifle, reload_shotgun: reloadShotgun, reload_bolt: reloadBolt, reload_mg: reloadMG, draw, holster });
Object.assign(ONE_SHOT, { draw: 0.3, holster: 0.3 });

// a long fall: arms and legs reaching, the body turning slowly
function fallFlail(o, t, f, a = {}) {
    o.fill(0);
    const w = sin(t * 7 + f.seed), w2 = sin(t * 5.3 + f.seed * 2);
    o[P.LSR] = 1.6 + 0.4 * w; o[P.RSR] = 1.5 - 0.4 * w; o[P.LSP] = 0.6 + 0.5 * w2; o[P.RSP] = 0.5 - 0.5 * w2; o[P.LE] = 0.6; o[P.RE] = 0.7;
    o[P.LHP] = 0.5 + 0.4 * w2; o[P.RHP] = 0.3 - 0.4 * w2; o[P.LK] = 0.8 + 0.3 * w; o[P.RK] = 0.5 - 0.2 * w; o[P.LA] = 0.3; o[P.RA] = 0.3;
    o[P.PITCH] = -0.2 + 0.1 * w2; o[P.SP] = -0.1; o[P.HP] = 0.3; o[P.MOUTH] = 0.9; o[P.BROW] = 1; o[P.BLINK] = 0.2;
    void a;
}
// a hard landing: the knees take it, a hand to the ground, up again
function landHard(o, t, f) {
    CLIPS.stand(o, t, f);
    const k = Math.exp(-t * 3.2) * (1 - Math.exp(-t * 40)) * 1.5;
    o[P.Y] -= 0.48 * Math.min(1, k); o[P.LHP] += 1.4 * k; o[P.RHP] += 1.2 * k; o[P.LK] += 2.0 * k; o[P.RK] += 1.8 * k; o[P.LA] -= 0.7 * k; o[P.RA] -= 0.7 * k;
    o[P.SP] += 0.6 * k; o[P.PITCH] += 0.25 * k; o[P.RSP] += 1.0 * k; o[P.RE] += 0.3 * k; o[P.LSR] += 0.5 * k; o[P.LSP] += 0.3 * k; o[P.HP] -= 0.3 * k; o[P.PAIN] = 0.6 * k;
}
// wading: the gait with high knees, the arms lifted out of the water
function wade(o, t, f, a = {}) {
    CLIPS.gait(o, t, f, a);
    const d = c01(a.depth || 0.5);
    o[P.LHP] += 0.35 * d; o[P.RHP] += 0.35 * d; o[P.LK] += 0.4 * d; o[P.RK] += 0.4 * d;
    o[P.LSR] += 0.55 * d; o[P.RSR] += 0.55 * d; o[P.LE] += 0.4 * d; o[P.RE] += 0.4 * d; o[P.SP] += 0.12 * d;
}
// over a low wall (a.u 0..1): a hand on it, the legs swung over to the side, down on the far side
function vault(o, t, f, a = {}) {
    o.fill(0);
    const u = c01(a.u ?? t / 0.7), up = sin(u * PI);
    o[P.Y] = 0.15 * up - 0.12; o[P.PITCH] = 0.35 * up; o[P.ROLL] = -0.35 * up; o[P.SP] = 0.4 * up;
    o[P.RSP] = path([[0, 0.3], [0.2, 1.3], [0.6, 0.6], [1, 0.2]], u); o[P.RE] = 0.3; o[P.RSR] = 0.2;          // the hand on the top
    o[P.LSR] = 0.9 * up; o[P.LE] = 0.4;
    o[P.LHP] = 1.3 * up; o[P.RHP] = 1.0 * up; o[P.LK] = 1.4 * up; o[P.RK] = 1.1 * up; o[P.LHR] = 0.5 * up; o[P.RHR] = 0.3 * up;
    o[P.HP] = -0.2 * up;
}
Object.assign(CLIPS, { fallFlail, landHard, wade, vault });

// ------------------------------------------------------------------ the player's reload, by IK on the gun
// The gun's grip (the right hand) relative to the player's feet and facing, for each kind at u:
// x left, y up (in body heights), z forward; down: the muzzle's angle below level; roll: the
// magazine turned to the left hand (+) or the cylinder out; turn: the muzzle across the body.
function gunPose(kind, u, out) {
    let down = 0.45, roll = 0.5, turn = 0.35, x = -0.1, y = 0.66, z = 0.33;
    if (kind === 'pistol') { down = path([[0, 0.5], [0.1, 0.65], [0.6, 0.6], [0.72, 0.3], [0.9, 0.35], [1, 0.4]], u); roll = path([[0, 0.2], [0.1, 0.6], [0.7, 0.55], [0.75, 0.0], [1, 0.1]], u); y = 0.68; z = 0.3; }
    else if (kind === 'revolver') { down = path([[0, 0.4], [0.12, 0.3], [0.2, -1.1], [0.35, -1.1], [0.45, 0.75], [0.85, 0.7], [1, 0.4]], u); roll = path([[0, 0.1], [0.12, -0.9], [0.85, -0.9], [1, 0.1]], u); y = path([[0, 0.68], [0.2, 0.74], [0.4, 0.66], [1, 0.68]], u); z = 0.28; }
    else if (kind === 'shotgun') { down = 0.3; roll = path([[0, 0.3], [0.2, 0.95], [0.8, 0.95], [1, 0.3]], u); turn = 0.4; y = 0.62; z = 0.3; x = -0.12; }
    else if (kind === 'bolt') { down = 0.3; roll = path([[0, 0.2], [0.1, -0.35], [0.9, -0.35], [1, 0.2]], u); turn = 0.3; y = 0.62; }
    else if (kind === 'belt') { down = 0.15; roll = 0.1; turn = 0.45; y = 0.56; z = 0.22; x = -0.14; }
    else { down = path([[0, 0.4], [0.1, 0.55], [0.7, 0.55], [0.78, 0.3], [1, 0.3]], u); roll = path([[0, 0.3], [0.1, 0.75], [0.7, 0.7], [0.78, -0.25], [0.9, -0.25], [1, 0.2]], u); y = 0.62; }
    out.x = x; out.y = y; out.z = z; out.down = down; out.roll = roll; out.turn = turn;
    return out;
}
// Where the left hand is at u: { at: 'gun' | 'body', x, y, z, carry } (gun: the gun's own frame
// in metres before GUN_SCALE; body: x left, y up in body heights, z forward). R: spec.reload.
const POUCH = { x: 0.16, y: 0.53, z: 0.12 }, DROP = { x: 0.2, y: 0.45, z: 0.3 };
function leftHand(kind, u, R, spec, out) {
    const at = (frame, p, carry = null) => { out.at = frame; out.x = p.x || 0; out.y = p.y; out.z = p.z; out.carry = carry; return out; };
    const sup = { x: 0, y: (spec.muzzle ? spec.muzzle.y : 0.04) - 0.035, z: spec.support || 0.2 };
    const lerpP = (a, b, k) => ({ x: mix(a.x || 0, b.x || 0, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
    const seg = (keys) => {
        // keys: [u, frame, point, carry]; between two keys of the same frame, a straight line; across frames, the nearer one
        let i = 0;
        while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
        const a = keys[i], b = keys[i + 1], k = ss((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
        if (a[1] === b[1]) return at(a[1], lerpP(a[2], b[2], k), k < 0.5 ? a[3] : b[3]);
        return k < 0.5 ? at(a[1], a[2], a[3]) : at(b[1], b[2], b[3]);
    };
    if (kind === 'pistol') {
        const mag = R && R.mag ? R.mag : { y: -0.1, z: -0.03 }, rack = R && R.rack ? R.rack : { y: 0.05, z: -0.04 };
        return seg([[0, 'gun', { y: -0.03, z: 0.0 }], [0.12, 'gun', { y: mag.y - 0.02, z: mag.z }], [0.2, 'body', DROP], [0.38, 'body', POUCH, 'mag'], [0.4, 'body', POUCH, 'mag'], [0.56, 'gun', { y: mag.y - 0.1, z: mag.z }, 'mag'],
            [0.64, 'gun', { y: mag.y - 0.01, z: mag.z }, 'mag'], [0.7, 'gun', { y: mag.y - 0.02, z: mag.z }], [0.76, 'gun', { x: 0.01, y: rack.y + 0.03, z: rack.z + 0.02 }], [0.86, 'gun', { x: 0.01, y: rack.y + 0.03, z: rack.z - 0.05 }],
            [0.92, 'gun', { y: -0.03, z: 0.0 }], [1, 'gun', { y: -0.03, z: 0.0 }]]);
    }
    if (kind === 'revolver') {
        const cyl = R && R.cyl ? R.cyl : { y: 0.03, z: 0.04 };
        return seg([[0, 'gun', { y: -0.03, z: 0.0 }], [0.1, 'gun', { x: 0.03, y: cyl.y, z: cyl.z }], [0.36, 'gun', { x: 0.04, y: cyl.y, z: cyl.z }], [0.46, 'body', POUCH, 'loader'], [0.52, 'body', POUCH, 'loader'],
            [0.68, 'gun', { x: 0.06, y: cyl.y, z: cyl.z - 0.04 }, 'loader'], [0.76, 'gun', { x: 0.035, y: cyl.y, z: cyl.z - 0.02 }, 'loader'], [0.86, 'gun', { x: 0.03, y: cyl.y, z: cyl.z }], [1, 'gun', { y: -0.03, z: 0.0 }]]);
    }
    if (kind === 'shotgun') {
        const port = R && R.port ? R.port : { y: 0.0, z: 0.1 };
        return seg([[0, 'gun', sup], [0.18, 'gun', sup], [0.35, 'body', POUCH, 'shell'], [0.45, 'body', POUCH, 'shell'], [0.7, 'gun', { y: port.y - 0.04, z: port.z + 0.04 }, 'shell'], [0.82, 'gun', { y: port.y, z: port.z - 0.02 }, 'shell'], [0.9, 'gun', { y: port.y - 0.02, z: port.z }], [1, 'gun', sup]]);
    }
    if (kind === 'bolt') {
        const port = R && R.port ? R.port : { y: 0.04, z: 0.06 };
        return seg([[0, 'gun', sup], [0.22, 'gun', sup], [0.32, 'body', POUCH, 'clip'], [0.38, 'body', POUCH, 'clip'], [0.52, 'gun', { x: 0.02, y: port.y + 0.07, z: port.z }, 'clip'], [0.66, 'gun', { x: 0.02, y: port.y + 0.03, z: port.z }, 'clip'], [0.74, 'gun', sup], [1, 'gun', sup]]);
    }
    if (kind === 'belt') {
        const cover = R && R.cover ? R.cover : { y: 0.09, z: 0.04 }, mag = R && R.mag ? R.mag : { y: -0.1, z: 0.08 };
        return seg([[0, 'gun', sup], [0.06, 'gun', { y: cover.y + 0.02, z: cover.z - 0.04 }], [0.14, 'gun', { y: cover.y + 0.1, z: cover.z - 0.06 }], [0.2, 'gun', { y: mag.y, z: mag.z }], [0.28, 'body', DROP],
            [0.42, 'body', POUCH, 'box'], [0.46, 'body', POUCH, 'box'], [0.58, 'gun', { y: mag.y, z: mag.z }, 'box'], [0.68, 'gun', { y: cover.y - 0.01, z: cover.z }], [0.76, 'gun', { y: cover.y + 0.12, z: cover.z - 0.06 }],
            [0.8, 'gun', { y: cover.y + 0.01, z: cover.z - 0.04 }], [0.86, 'gun', { x: 0.03, y: (R && R.charge ? R.charge.y : 0.05) + 0.02, z: (R && R.charge ? R.charge.z : 0) + 0.03 }], [0.93, 'gun', { x: 0.03, y: (R && R.charge ? R.charge.y : 0.05) + 0.02, z: (R && R.charge ? R.charge.z : 0) - 0.06 }], [1, 'gun', sup]]);
    }
    // a box magazine
    const mag = R && R.mag ? R.mag : { y: -0.12, z: 0.08, top: -0.02 }, ch = R && R.charge ? R.charge : { y: 0.06, z: -0.02 };
    const well = { y: mag.top !== undefined ? mag.top - 0.02 : mag.y + 0.08, z: mag.z };
    return seg([[0, 'gun', sup], [0.1, 'gun', { y: mag.y, z: mag.z }], [0.18, 'gun', { y: mag.y - 0.08, z: mag.z - 0.02 }], [0.24, 'body', DROP], [0.38, 'body', POUCH, 'mag'], [0.42, 'body', POUCH, 'mag'],
        [0.58, 'gun', { y: mag.y - 0.1, z: mag.z + 0.02 }, 'mag'], [0.68, 'gun', { y: mag.y, z: mag.z }, 'mag'], [0.72, 'gun', { y: mag.y - 0.01, z: mag.z }], [0.8, 'gun', { x: 0.025, y: ch.y + 0.02, z: ch.z + 0.02 }],
        [0.88, 'gun', { x: 0.025, y: ch.y + 0.02, z: ch.z - 0.07 }], [0.94, 'gun', sup], [1, 'gun', sup]]);
}
// the right hand: on the grip, or (bolt actions) on the bolt for the cycle
function rightHand(kind, u, R, out) {
    if (kind === 'bolt') {
        const b = R && R.charge ? R.charge : { y: 0.05, z: -0.04 };
        const on = u > 0.06 && u < 0.92;
        if (on) {
            const up = path([[0.06, 0], [0.12, 0.05], [0.8, 0.05], [0.88, 0]], u), back = path([[0.1, 0], [0.2, -0.1], [0.75, -0.1], [0.86, 0]], u);
            out.x = -0.05; out.y = b.y + up; out.z = b.z + back; out.on = true; return out;
        }
    }
    out.x = 0; out.y = 0; out.z = 0; out.on = false;
    return out;
}

// the kick of each class: muzzle rise (rad), push back (m), how fast it comes back, and the body's share
const KICK = {
    pistol: { rise: 0.32, back: 0.035, body: 0.6 }, revolver: { rise: 0.5, back: 0.05, body: 0.9 }, smg: { rise: 0.07, back: 0.02, body: 0.25 },
    rifle: { rise: 0.1, back: 0.035, body: 0.4 }, battle: { rise: 0.16, back: 0.05, body: 0.6 }, shotgun: { rise: 0.28, back: 0.08, body: 1.2 },
    sniper: { rise: 0.22, back: 0.07, body: 1.0 }, lmg: { rise: 0.06, back: 0.025, body: 0.35 },
};

export class Reloads {
    constructor(game) {
        this.game = game;
        const scene = game.scene;
        // what the left hand carries: a magazine, a shell, a speedloader, a belt box (one mesh each, made now)
        // (the gun's own material: the program is the gun's, so nothing new is compiled for these)
        const metal = game.weapons && game.weapons.gun ? game.weapons.gun.material : new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.45, metalness: 0.6 });
        const brass = metal;
        this.carry = {
            mag: new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.13, 0.055), metal),
            clip: new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.07), metal),
            loader: new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.028, 10), metal),
            box: new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.14), metal),
            shell: new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.068, 8), brass),
        };
        for (const m of Object.values(this.carry)) { m.frustumCulled = false; m.castShadow = true; m.scale.setScalar(1e-4); scene.add(m); }
        this.warm = 90;
        // the gun going back to its holster (the one in hand has already changed)
        this.ghost = null;
        this.holsterT = 0; this.drawT = 0; this.drawLen = 0.3;
        this.pose = { x: 0, y: 0, z: 0, down: 0, roll: 0, turn: 0 };
        this.lh = { at: 'gun', x: 0, y: 0, z: 0, carry: null }; this.rh = { x: 0, y: 0, z: 0, on: false };
        this.kick = 0; this.kickCls = 'rifle';
        this.vaultT = -1;
    }

    kind() { const W = this.game.weapons; return reloadKind(W.stats, W.spec); }
    // a point in the player's frame (x left, y up in body heights, z forward) to the world
    body(p, out) {
        const pl = this.game.player, h = this.game.people ? this.game.people.playerFig.look.height : 1;
        const c = Math.cos(pl.yaw), s = Math.sin(pl.yaw);
        return out.set(pl.pos.x + p.x * c + p.z * s, pl.pos.y + p.y * 1.75 * h, pl.pos.z - p.x * s + p.z * c);
    }

    // After weapons.place(): while reloading, drawing or holstering, the gun is where the hands want it.
    placeGun(W) {
        const g = this.game, pl = g.player;
        if (!W.placed || g.rig.mode === 1 || W.scopeOn) { this.kick = 0; return; }
        const gun = W.gun, st = W.stats;
        if (W.reloadT > 0 && W.reloadLen > 0) {
            this.reloadPose(W, 1 - W.reloadT / W.reloadLen, gun.position, gun.quaternion);
        } else if (W.switchT > 0 && this.drawT > 0) {
            // (the old gun is still on its way to the holster: the new one is not out yet)
            if (W.switchT > this.drawLen + 0.01) gun.visible = false;
            // drawn from the holster: from the hip (or off the back) up to where it would be held
            const u = 1 - Math.min(1, W.switchT / this.drawLen), long = st.two;
            this.body(long ? { x: -0.16, y: 0.8, z: -0.12 } : { x: -0.21, y: 0.53, z: 0.02 }, _v);
            _q.setFromEuler(_e.set(long ? -1.9 : 1.45, pl.yaw + (long ? 0.4 : 0), long ? 0.6 : 0, 'YXZ'));
            const k = ss(u);
            _v.lerp(gun.position, k); _q.slerp(gun.quaternion, k);
            gun.position.copy(_v); gun.quaternion.copy(_q);
        }
        // the kick: muzzle up and back, by class
        if (W.kickVis > 0 && !(W.reloadT > 0)) {
            const K = KICK[st.cls] || KICK.rifle, k = W.kickVis * W.kickVis;
            _v2.set(0, 0, -K.back * k).applyQuaternion(gun.quaternion);
            gun.position.add(_v2);
            gun.quaternion.multiply(_q.setFromAxisAngle(_v3.set(1, 0, 0), -K.rise * k));
        }
        gun.updateMatrixWorld(true);
    }

    // Where the gun is held at u of the reload: brought in from the aim and out to it again at either
    // end (so nothing jumps), canted to the left hand in between. pos and quat come in as the aim's.
    reloadPose(W, u, pos, quat) {
        const pl = this.game.player, p = gunPose(this.kind(), u, this.pose);
        const e = ss(u / 0.08) * ss((1 - u) / 0.08);
        this.body(p, _v);
        _q.setFromEuler(_e.set(p.down, pl.yaw + p.turn, p.roll, 'YXZ'));
        pos.lerp(_v, e);
        quat.slerp(_q, e);
    }

    // the holster: the old gun goes to the hip (or onto the back) in the right hand
    holster(oldGeo, oldMatrix, long) {
        const g = this.game;
        if (!this.ghost) { this.ghost = new THREE.Mesh(oldGeo, g.weapons.gun.material); this.ghost.frustumCulled = false; this.ghost.castShadow = true; g.scene.add(this.ghost); }
        this.ghost.geometry = oldGeo;
        oldMatrix.decompose(this.ghost.position, this.ghost.quaternion, this.ghost.scale);
        this.ghostFrom = { p: this.ghost.position.clone(), q: this.ghost.quaternion.clone() };
        this.ghostLong = long;
        this.ghost.visible = true;
        this.holsterT = 0.3;
    }

    // From people.gunHands while a gun is up: true if the hands are done here.
    player(fig, an, W, dt) {
        const g = this.game, pl = g.player;
        if (g.rig.mode === 1 || W.scopeOn || !W.placed) return false;
        const S = W.gunScale || 1, gun = W.gun;
        const reloading = W.reloadT > 0 && W.reloadLen > 0;
        const drawing = W.switchT > 0 && this.drawT > 0;
        if (!reloading && !drawing) { this.hideCarry(); return false; }
        // (the gun was put last frame where the player stood then)
        const corr = _v3.copy(pl.pos).sub(W.placePos);
        if (drawing) {
            fig.actLen = this.drawLen; fig.actLong = W.stats.two;
            if (!an.upper || an.upper.name !== 'draw') an.playUpperBody('draw', this.drawLen);
            fig.setIK('handR', _v.set(0, 0, 0).applyMatrix4(gun.matrixWorld).add(corr));
            fig.setIK('handL', null);
            this.hideCarry();
            return true;
        }
        const k = this.kind(), R = W.spec.reload || null;
        // (weapons.js places the gun after this, from the same reloadT: the hands go where it will be put
        // this frame, not where it was last frame)
        const u = 1 - W.reloadT / W.reloadLen;
        const M = this.gunM || (this.gunM = new THREE.Matrix4()), gp = this.gunP || (this.gunP = new THREE.Vector3()), gq = this.gunQ || (this.gunQ = new THREE.Quaternion());
        // the aim it starts from and goes back to: where weapons.place() holds the gun in the right hand
        const pitch = W.posePitch;
        gunHand(pitch, W.stats.two, _v3);
        const cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw);
        gp.set(pl.pos.x + _v3.x * cy + _v3.z * sy, pl.pos.y + _v3.y, pl.pos.z - _v3.x * sy + _v3.z * cy);
        gq.setFromEuler(_e.set(-pitch, pl.yaw, 0, 'YXZ'));
        this.reloadPose(W, u, gp, gq);
        M.compose(gp, gq, _v.set(1, 1, 1));
        if (!an.upper || an.upper.name !== 'reloadHold') an.playUpperBody('reloadHold');
        // the right hand: the grip, or the bolt
        rightHand(k, u, R, this.rh);
        _v.set(this.rh.x * S, this.rh.y * S, this.rh.z * S).applyMatrix4(M);
        fig.setIK('handR', _v);
        // the left hand: along its path; whatever it carries goes with it
        leftHand(k, u, R, W.spec, this.lh);
        const L = this.lh;
        if (L.at === 'gun') _v2.set(L.x * S, L.y * S, L.z * S).applyMatrix4(M);
        else this.body(L, _v2);
        fig.setIK('handL', _v2);
        this.showCarry(L.carry, _v2, gq);
        return true;
    }
    showCarry(what, at, q) {
        for (const [k, m] of Object.entries(this.carry)) {
            if (k !== what) { m.scale.setScalar(1e-4); continue; }
            m.position.copy(at); m.position.y -= k === 'box' ? 0.07 : k === 'mag' ? 0.05 : 0.01;
            m.quaternion.copy(q);
            m.scale.setScalar(1);
        }
    }
    hideCarry() { for (const m of Object.values(this.carry)) if (m.scale.x > 0.001) m.scale.setScalar(1e-4); }

    // An officer on foot: now and then he reloads his pistol (and stops firing while he does).
    officer(e, o, fig, an, dt) {
        if (o.lastFire !== undefined && o.fire > o.lastFire + 0.5) o.shots = (o.shots || 0) + 1;
        o.lastFire = o.fire;
        if (!(o.reloadT > 0) && (o.shots || 0) >= 6 + (o.slot % 4)) { o.reloadT = 1.6; o.shots = 0; }
        if (!(o.reloadT > 0)) return false;
        o.reloadT -= dt;
        o.fire = Math.max(o.fire, 0.6);
        fig.actLen = 1.6;
        an.move(o.cur || 0, dt);
        if (!an.upper || an.upper.name !== 'reload_pistol') an.playUpperBody('reload_pistol', 1.6);
        fig.setIK('handR', null); fig.setIK('handL', null);
        an.update(dt);
        this.game.people.sweat(fig, dt, 0.4);
        fig.solve(); fig.draw();
        return true;
    }

    // how the player walks: limping when badly hurt, wading through water (called each frame before the gait)
    moveOpts(pl) {
        const g = this.game, W = g.weapons, an = g.people && g.people.playerAnim;
        // wading: water between the knees and the chest; high steps and the arms up, laid over the gait
        const depth = g.world.waterLevelAt(pl.pos.x, pl.pos.z) - pl.pos.y;
        if (depth > 0.25 && !pl.swimming && an) {
            const w = this.wadeAdd || (this.wadeAdd = { fn: (o) => { o[P.LHP] += 0.35; o[P.RHP] += 0.35; o[P.LK] += 0.45; o[P.RK] += 0.45; o[P.LSR] += 0.55; o[P.RSR] += 0.55; o[P.LE] += 0.4; o[P.RE] += 0.4; o[P.SP] += 0.12; }, t: 0, secs: 0.4, w: 1 });
            w.t = 0; w.w = c01((depth - 0.25) / 0.6);
            if (!an.adds.includes(w)) an.adds.push(w);
            pl.speedMul = Math.min(W && W.stats && !W.stats.melee ? W.stats.move : 1, 0.6);
            this.wading = true;
        } else if (this.wading) { this.wading = false; pl.speedMul = W && W.stats ? (W.stats.melee ? 1 : W.stats.move) : 1; }
        if (!W || W.down) return null;
        const hurt = W.health < 40 ? c01((40 - W.health) / 30) : 0;
        if (hurt <= 0.05) return null;
        this.opts = this.opts || {};
        this.opts.limp = 0.35 + 0.55 * hurt;
        return this.opts;
    }
    // Before the player's gait: climbing over a low wall walked into. True while it goes on (the clip is played here).
    override(pl, an, dt) {
        const g = this.game, world = g.world;
        if (this.vaultT >= 0) {
            this.vaultT += dt;
            const V = this.vault, u = c01(this.vaultT / V.len);
            pl.pos.x = mix(V.x0, V.x1, u); pl.pos.z = mix(V.z0, V.z1, u);
            pl.pos.y = mix(V.y0, V.y1, u) + Math.sin(u * PI) * (V.top - Math.min(V.y0, V.y1) + 0.15) * 0.9;
            pl.vel.set(0, 0, 0);
            an.play('vault', { u }, 0.12);
            an.arg.u = u;
            if (u >= 1) this.vaultT = -1;
            return true;
        }
        const s = g.input.state;
        this.vaultCool = (this.vaultCool || 0) - dt;
        if (!pl.onGround || pl.swimming || !(s.moveY > 0.5) || pl.speed > 1.2 || this.vaultCool > 0) return false;
        const f = { x: Math.sin(pl.yaw), z: Math.cos(pl.yaw) }, cols = world.colliders, hit = this.hit || (this.hit = {});
        const knee = cols.rayHit(pl.pos.x, pl.pos.y + 0.5, pl.pos.z, f.x, 0, f.z, 0.7, hit);
        // (not the furniture or the walls inside a building: walking up to a shop's counter,
        // a table or a desk must not throw the player over it to the keeper's side)
        if (!hit.col || hit.col.parked || hit.col.tree || hit.col.furniture || hit.col.inner !== undefined) return false;
        const top = hit.col.y1;
        if (!(top > pl.pos.y + 0.45 && top < pl.pos.y + 1.15)) return false;
        // and the far side: a thin wall, ground to stand on
        const back = cols.rayHit(pl.pos.x + f.x * (knee + 1.6), pl.pos.y + 0.5, pl.pos.z + f.z * (knee + 1.6), -f.x, 0, -f.z, 1.6, hit);
        if (!hit.col) return false;
        const far = knee + 1.6 - back;
        const x1 = pl.pos.x + f.x * (far + 0.45), z1 = pl.pos.z + f.z * (far + 0.45), y1 = world.groundAt(x1, z1, top + 0.5);
        if (far - knee > 0.9 || Math.abs(y1 - pl.pos.y) > 0.8) return false;
        this.vault = { x0: pl.pos.x, z0: pl.pos.z, y0: pl.pos.y, x1, z1, y1, top, len: 0.75 };
        this.vaultT = 0; this.vaultCool = 1.2;
        return false;
    }

    // From people.js's hands hook, after gunHands: the right hand takes the old gun to its holster.
    hands(fig, an) {
        const g = this.game;
        if (!(this.holsterT > 0) || !this.ghost || g.mode !== 'foot') return;
        const u = 1 - Math.max(0, this.holsterT) / 0.3, long = this.ghostLong, pl = g.player;
        this.body(long ? { x: -0.16, y: 0.8, z: -0.12 } : { x: -0.21, y: 0.53, z: 0.02 }, _v);
        _q.setFromEuler(_e.set(long ? -1.9 : 1.45, pl.yaw + (long ? 0.4 : 0), long ? 0.6 : 0, 'YXZ'));
        const k = ss(u);
        this.ghost.position.copy(this.ghostFrom.p).lerp(_v, k);
        this.ghost.quaternion.copy(this.ghostFrom.q).slerp(_q, k);
        this.ghost.updateMatrixWorld(true);
        fig.actLen = 0.3; fig.actLong = long;
        if (!an.upper || an.upper.name !== 'holster') an.playUpperBody('holster', 0.3);
        fig.setIK('handR', _v2.set(0, 0, 0).applyMatrix4(this.ghost.matrixWorld));
        fig.setIK('handL', null);
    }

    update(dt) {
        if (this.warm > 0) this.warm--;
        if (this.holsterT > 0) { this.holsterT -= dt; if (this.holsterT <= 0 && this.ghost) this.ghost.visible = false; }
        if (this.drawT > 0) this.drawT -= dt;
    }
}

// ------------------------------------------------------------------ hooks into the game
export function installReloads(game) {
    const R = new Reloads(game);
    game.reloads = R;
    R.perfName = 'reloads';
    game.systems.push(R);
    const pp = game.people;
    if (pp) {
        pp.reloads = R;
        const prev = pp.handsHook;
        pp.handsHook = (fig, an) => { if (prev) prev(fig, an); R.hands(fig, an); };
    }
    const W = game.weapons;
    if (!W) return R;
    const place = W.place.bind(W);
    W.place = (armed) => { const r = place(armed); R.placeGun(W); return r; };
    // a gun changed: the old one to its holster, the new one drawn
    const equip = W.equip.bind(W);
    W.equip = (id, quiet) => {
        const had = W.placed && W.gun.visible && !W.stats.melee && game.mode === 'foot' && game.rig.mode !== 1 && W.gun.geometry;
        const geo = W.gun.geometry, long = W.stats.two;
        W.gun.updateMatrixWorld(true);
        const M = W.gun.matrixWorld.clone(), before = W.L.current;
        const r = equip(id, quiet);
        if (r && W.L.current !== before && game.mode === 'foot') {
            if (had && geo !== W.gun.geometry) R.holster(geo, M, long);
            if (W.gunDef && !W.stats.melee) {
                // drawn after the holster, if there was one
                R.drawLen = 0.3; R.drawT = (had ? 0.3 : 0) + 0.3;
                W.switchT = R.drawT;
            }
        }
        return r;
    };
    // the kick through the body as well as the gun: a shove back from the shoulders, a flinch of the head
    const fire = W.fire.bind(W);
    W.fire = (...a) => {
        const before = W.kickVis;
        const r = fire(...a);
        if (W.kickVis === 1 && before !== 1 && pp && game.mode === 'foot') {
            const K = KICK[W.stats.cls] || KICK.rifle, b = K.body;
            pp.playerAnim.addMotion((o, t) => {
                const k = Math.exp(-t * 16) * (1 - Math.exp(-t * 90)) * b;
                o[P.SP] -= 0.1 * k; o[P.SY] += 0.05 * k; o[P.HP] -= 0.08 * k; o[P.PITCH] -= 0.04 * k; o[P.BLINK] = Math.max(o[P.BLINK], 0.6 * k);
                o[P.RSR] += 0.05 * k; o[P.LSR] += 0.04 * k;
            }, 0.35);
        }
        return r;
    };
    return R;
}
