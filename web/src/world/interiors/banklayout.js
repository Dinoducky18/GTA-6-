// The insides of the banks (world/interiors/banks.js builds and runs them): three layouts,
// a small branch, a mid-size bank and the big central bank, each with the same rooms in
// the same order from the street door inwards, so the crew, the police and the staff find
// their way in all of them:
//
//   the street door (glass, double) -> the public lobby (queue ropes, writing desks, a bench)
//   -> the teller counter with bandit glass and a staff gate -> the tellers' side
//   -> the staff corridor -> the security room (camera monitors) and the stairwell
//   -> down the stairs to the lower hall -> the round vault door -> the vault
//      (deposit boxes, cash cages, gold in the central bank)
//   beside the lobby: a loans office and, behind it, the manager's office (the keycard)
//
// Coordinates are the layout's own: u along the street wall (the street door at u = ud),
// v inwards from the inside face of that wall, y up from the ground floor (the lower level
// is 3.6 m down). banks.js turns them into the world (the building's walls are axis
// aligned, so every box stays a box).
//
//   makeLayout(kind, ud, finish) -> { kind, W, D, ud, rooms, walls, parts, doors, nav, stair, spots, ... }
//   LAYOUTS[kind] -> { W, Ld } (width along the street, lobby depth; the depth is Ld + 8.4)

export const LAYOUTS = {
    branch: { W: 15, Ld: 6, tellers: 3, cages: 2, gold: 0, boxes: 4 },
    mid: { W: 18, Ld: 8, tellers: 4, cages: 3, gold: 0, boxes: 6 },
    central: { W: 24, Ld: 11, tellers: 6, cages: 4, gold: 6, boxes: 8 },
};
export const LOW = -3.6;              // the lower level's floor
const CEIL = 3.4, LOWCEIL = -0.45, WT = 0.16, DOOR_H = 2.2;
export const depthOf = (kind) => LAYOUTS[kind].Ld + 8.4;

// The finishes (by the bank's name): floor, walls, wood, trim, the counter's front.
export const FINISHES = [
    { name: 'marble', floor: 0xd9d2c3, floor2: 0xb8ad98, wall: 0xe8e2d4, wood: 0x5a3a22, trim: 0xb08d45, counter: 0x3b2a1e, carpet: 0x7a2630 },
    { name: 'slate', floor: 0x4a4e55, floor2: 0x383b41, wall: 0xcfd3d6, wood: 0x2e2a28, trim: 0x9aa3ab, counter: 0x22262c, carpet: 0x1f3550 },
    { name: 'terrazzo', floor: 0xc9c2b5, floor2: 0x9a8f80, wall: 0xf1ede4, wood: 0x8a6342, trim: 0x2f6d5a, counter: 0x6b4a30, carpet: 0x2f5a4a },
];

// A wall along u at v (from u0 to u1) with gaps [[a, b], ...] (door openings, full door height;
// above each a lintel to the ceiling). One rectangle per solid piece.
function wallU(out, v, u0, u1, gaps, y0, y1, kind = 'wall') {
    let a = u0;
    for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) {
        if (g0 > a) out.push({ u0: a, u1: g0, v0: v - WT / 2, v1: v + WT / 2, y0, y1, kind });
        out.push({ u0: g0, u1: g1, v0: v - WT / 2, v1: v + WT / 2, y0: y0 + DOOR_H, y1, kind, lintel: true });
        a = g1;
    }
    if (u1 > a) out.push({ u0: a, u1, v0: v - WT / 2, v1: v + WT / 2, y0, y1, kind });
}
function wallV(out, u, v0, v1, gaps, y0, y1, kind = 'wall') {
    let a = v0;
    for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) {
        if (g0 > a) out.push({ u0: u - WT / 2, u1: u + WT / 2, v0: a, v1: g0, y0, y1, kind });
        out.push({ u0: u - WT / 2, u1: u + WT / 2, v0: g0, v1: g1, y0: y0 + DOOR_H, y1, kind, lintel: true });
        a = g1;
    }
    if (v1 > a) out.push({ u0: u - WT / 2, u1: u + WT / 2, v0: a, v1, y0, y1, kind });
}

export function makeLayout(kind, ud, F) {
    const L = LAYOUTS[kind] || LAYOUTS.branch;
    const W = L.W, Ld = L.Ld;
    const uL = -W / 2, uR = W / 2, uO = uL + 4.4;
    const vC = Ld, vB = vC + 3, vR = vB + 1.8, D = vR + 3.6;
    // the stairs: down along -u at the back, from the stairwell's door end
    const sTop = uR - 1.9, sBot = sTop - 5.4, sv0 = D - 1.75, sv1 = D - 0.25;
    const uS = sBot - 0.4;                              // the stairwell's side wall (the security room beyond)
    const uH = sBot - 1.3, uVw = uH - 0.9;              // the lower hall's end wall (the vault wall), its far face
    const vDoor = D - 2.6;                              // the vault door's middle
    const walls = [], parts = [], doors = [];
    const P = (u, v, y, w, h, d, color, mat, o = {}) => { parts.push({ u, v, y, w, h, d, color, mat: mat || [0, 0.75, 0, 0], ...o }); };
    const solid = (u, v, y, w, h, d, color, mat, o = {}) => P(u, v, y, w, h, d, color, mat, { collide: true, ...o });
    ud = Math.max(uO + 1.0, Math.min(uR - 1.0, ud));

    // ---------------------------------------------------------------- the ground floor
    // outer walls (the lining inside the building's own walls), the street door at ud
    wallU(walls, 0, uL, uR, [[ud - 0.95, ud + 0.95]], 0, CEIL);
    wallU(walls, D, uL, uR, [], 0, CEIL);
    wallV(walls, uL, 0, D, [], 0, CEIL);
    wallV(walls, uR, 0, D, [], 0, CEIL);
    // the office strip: loans office (door into the lobby), the manager's office (door to the tellers' side)
    const vOf = Math.max(1.2, vC * 0.6);
    wallV(walls, uO, 0, vB, [[vOf - 0.5, vOf + 0.5], [vC + 1.0, vC + 2.0]], 0, CEIL);
    wallU(walls, vC, uL, uO, [], 0, CEIL);
    // the teller counter (to 1.1 m) with bandit glass to 2.4 m and a header above; the staff gate at its end
    const gate0 = uR - 1.45, gate1 = uR - 0.4;
    walls.push({ u0: uO, u1: gate0, v0: vC - 0.35, v1: vC + 0.35, y0: 0, y1: 1.1, kind: 'counter' });
    walls.push({ u0: gate1, u1: uR, v0: vC - 0.35, v1: vC + 0.35, y0: 0, y1: 1.1, kind: 'counter' });
    walls.push({ u0: uO, u1: gate0, v0: vC - 0.03, v1: vC + 0.03, y0: 1.1, y1: 2.4, kind: 'glass' });
    walls.push({ u0: uO, u1: uR, v0: vC - 0.12, v1: vC + 0.12, y0: 2.4, y1: CEIL, kind: 'wall', lintel: true });
    // the tellers' back wall (a door to the corridor), the corridor's back wall (security door, stairwell opening)
    const uCd = (uO + uR) / 2;
    wallU(walls, vB, uO, uR, [[uCd - 0.5, uCd + 0.5]], 0, CEIL);
    wallU(walls, vB, uL, uO, [], 0, CEIL);
    const uSec = uL + 1.4;
    wallU(walls, vR, uL, uR, [[uSec - 0.5, uSec + 0.5], [sTop - 0.5, uR - 0.1]], 0, CEIL);
    wallV(walls, uS, vR, D, [], 0, CEIL);
    // a rail round the stairs' opening (the drop to the lower level)
    walls.push({ u0: sBot - 0.05, u1: sTop - 0.4, v0: sv0 - 0.08, v1: sv0 - 0.02, y0: 0, y1: 1.0, kind: 'rail' });
    walls.push({ u0: sBot - 0.4, u1: sBot - 0.3, v0: sv0, v1: sv1 + 0.2, y0: 0, y1: 1.0, kind: 'rail' });
    // doors (leaves): the street door, the offices, the gate, the corridor, the security room
    doors.push({ id: 'street', u: ud, v: 0, along: 'u', w: 1.9, double: true, glass: true, lock: 'none', lvl: 0 });
    doors.push({ id: 'loans', u: uO, v: vOf, along: 'v', w: 1.0, lock: 'none', lvl: 0 });
    doors.push({ id: 'manager', u: uO, v: vC + 1.5, along: 'v', w: 1.0, lock: 'staff', lvl: 0 });
    doors.push({ id: 'gate', u: (gate0 + gate1) / 2, v: vC, along: 'u', w: gate1 - gate0, low: true, lock: 'staff', lvl: 0 });
    doors.push({ id: 'corridor', u: uCd, v: vB, along: 'u', w: 1.0, lock: 'staff', lvl: 0 });
    doors.push({ id: 'security', u: uSec, v: vR, along: 'u', w: 1.0, lock: 'staff', lvl: 0 });

    // floors and ceilings (the stairs' opening left out of the ground floor)
    const fl = (u0, u1, v0, v1, y, c) => P((u0 + u1) / 2, (v0 + v1) / 2, y - 0.05, u1 - u0, 0.1, v1 - v0, c, [0, 0.35, 0, 0]);
    fl(uL, uR, 0, sv0, 0, F.floor);
    fl(uL, sBot - 0.3, sv0, D, 0, F.floor);
    fl(uO + 0.6, uR - 0.6, 0.6, vC - 1.0, 0.012, F.floor2);          // the lobby's inlay
    const ceil = (u0, u1, v0, v1, y) => P((u0 + u1) / 2, (v0 + v1) / 2, y + 0.05, u1 - u0, 0.1, v1 - v0, 0xf4f2ee, [0, 0.9, 0, 0]);
    ceil(uL, uR, 0, D, CEIL);
    // ceiling lights (they glow at night), a camera in each corner of the lobby
    for (let u = uO + 1.5; u < uR - 0.5; u += 3) for (let v = 1.5; v < vC; v += 3) P(u, v, CEIL - 0.02, 1.2, 0.04, 0.6, 0xfff6e0, [0, 0.4, 0, 1]);
    for (const [u, v] of [[uL + 2.2, vC * 0.5], [uL + 2.2, vC + 1.5], [uCd, vB + 0.9], [uL + 3, vR + 1.8], [sTop - 2, vR + 0.9]]) P(u, v, CEIL - 0.02, 1.0, 0.04, 0.5, 0xfff6e0, [0, 0.4, 0, 1]);
    const cams = [[uO + 0.4, 0.4], [uR - 0.4, 0.4], [uR - 0.4, vC - 0.6], [uCd, vB + 0.3], [uR - 0.6, D - 0.5, LOWCEIL - 0.3 - 0.1]];
    for (const [u, v, y] of cams) { P(u, v, (y ?? CEIL) - 0.25, 0.14, 0.12, 0.26, 0x2a2d31, [0, 0.4, 0.5, 0]); P(u, v, (y ?? CEIL) - 0.25, 0.05, 0.05, 0.28, 0xff2020, [0, 0.3, 0, 1]); }
    // skirting and a band of trim round the lobby
    P((uO + uR) / 2, 0.09, 2.6, uR - uO, 0.06, 0.02, F.trim, [0, 0.4, 0.6, 0], { skip: true });

    // the lobby: queue ropes (posts and ropes, a double line), writing desks, a bench, plants
    const qu0 = uO + 1.0, qu1 = Math.min(gate0 - 1.0, qu0 + 5.5);
    for (const v of [vC - 1.6, vC - 2.8]) {
        for (let u = qu0; u <= qu1 + 0.01; u += (qu1 - qu0) / 3) { solid(u, v, 0.48, 0.07, 0.96, 0.07, F.trim, [0, 0.3, 0.9, 0], { r: 0.12 }); P(u, v, 0.03, 0.32, 0.06, 0.32, F.trim, [0, 0.3, 0.9, 0]); }
        P((qu0 + qu1) / 2, v, 0.9, qu1 - qu0, 0.04, 0.04, F.carpet, [0, 0.8, 0, 0]);
    }
    const desks = [];
    for (const u of [qu1 + 1.6, uR - 1.2]) if (u < uR - 0.8 && u > qu1 + 0.8) { solid(u, 1.6, 0.55, 1.2, 1.1, 0.6, F.wood, [0, 0.5, 0, 0]); P(u, 1.6, 1.12, 1.25, 0.04, 0.65, F.trim, [0, 0.3, 0.6, 0]); desks.push([u, 1.6]); }
    solid(uO + 0.45, 1.6, 0.23, 0.5, 0.46, 2.2, F.wood, [0, 0.6, 0, 0]);                                   // the bench
    P(uO + 0.2, 1.6, 0.6, 0.1, 0.5, 2.2, F.wood, [0, 0.6, 0, 0]);
    for (const [u, v] of [[uO + 0.5, 0.5], [uR - 0.5, 0.5]]) { solid(u, v, 0.3, 0.5, 0.6, 0.5, 0x6b5a48, [0, 0.9, 0, 0], { r: 0.3 }); P(u, v, 0.95, 0.7, 0.8, 0.7, 0x3d6b3a, [0, 0.9, 0, 0]); }
    P((uO + uR) / 2, 0.02, vC * 0.45, Math.min(5, uR - uO - 2), 0.015, 2.2, F.carpet, [0, 0.95, 0, 0]);   // a rug
    // the bank's logo on the wall behind the tellers (a panel, a gilt band)
    P(uCd, 2.0, vB - 0.1, 3.2, 1.0, 0.04, F.counter, [0, 0.5, 0, 0]);
    P(uCd, 2.0, vB - 0.13, 2.6, 0.22, 0.02, F.trim, [0, 0.25, 0.9, 0.3]);
    // the counter's top and front, the teller stations (screens, chairs), the gate's posts
    P((uO + gate0) / 2, 1.12, vC, gate0 - uO, 0.05, 0.8, F.trim, [0, 0.3, 0.5, 0]);
    P((uO + gate0) / 2, 0.55, vC - 0.36, gate0 - uO, 1.0, 0.02, F.counter, [0, 0.5, 0, 0]);
    const tellers = [];
    const nT = L.tellers, span = gate0 - uO - 1.0;
    for (let k = 0; k < nT; k++) {
        const u = uO + 0.5 + span * (k + 0.5) / nT;
        tellers.push([u, vC + 0.85]);
        P(u, 1.32, vC + 0.15, 0.45, 0.3, 0.04, 0x15181c, [0, 0.3, 0.2, 0]); P(u, 1.32, vC + 0.13, 0.4, 0.25, 0.01, 0x5aa0d8, [0, 0.2, 0, 0.8]);
        P(u, 0.25, vC + 1.25, 0.45, 0.5, 0.45, 0x2b2f35, [0, 0.7, 0, 0]);
        P(u, 0.75, vC + 0.25, 0.3, 0.02, 0.3, F.trim, [0, 0.3, 0.9, 0]);            // the slot under the glass
    }
    // the loans office: a desk, two chairs, a cabinet
    solid(uL + 2.2, vOf, 0.38, 1.6, 0.76, 0.8, F.wood, [0, 0.5, 0, 0]);
    P(uL + 2.2, vOf + 0.75, 0.25, 0.5, 0.5, 0.5, 0x2b2f35); P(uL + 2.2, vOf - 0.75, 0.25, 0.5, 0.5, 0.5, 0x2b2f35);
    solid(uL + 0.35, vOf + 1.4, 0.9, 0.5, 1.8, 0.9, 0x6c7178, [0, 0.4, 0.7, 0]);
    // the manager's office: a big desk with the keycard on it, a chair, a safe-looking cabinet, a picture
    const mU = uL + 2.0, mV = vC + 1.4;
    solid(mU, mV, 0.38, 1.9, 0.76, 0.9, F.wood, [0, 0.45, 0, 0]);
    P(mU - 0.95, mV, 0.3, 0.55, 0.6, 0.55, 0x1e1f22);
    P(uL + 0.3, vC + 2.4, 0.6, 0.5, 1.2, 0.8, 0x5c6168, [0, 0.35, 0.8, 0], { collide: true });
    P(uL + 0.1, mV, 1.7, 0.03, 0.7, 1.0, 0x8a6a40, [0, 0.6, 0, 0]);
    const keycard = [mU + 0.4, mV - 0.1, 0.78];
    // the corridor: lockers; the security room: a desk with the camera monitors, a chair, a rack
    for (let u = uO + 0.5; u < uCd - 0.8; u += 0.5) P(u, vB + 0.35, 0.9, 0.46, 1.8, 0.45, 0x6f7a84, [0, 0.4, 0.6, 0]);
    solid(uO + 1.5, vB + 0.35, 0.9, uCd - 0.8 - uO - 0.5, 1.8, 0.45, 0x6f7a84, [0, 0.4, 0.6, 0], { skip: true });
    const secU = (uL + uS) / 2;
    solid(secU, D - 0.6, 0.38, Math.min(3.2, uS - uL - 1), 0.76, 0.8, 0x3a3e44, [0, 0.4, 0.4, 0]);
    const monitors = [];
    for (let k = 0; k < 6; k++) {
        const u = secU + ((k % 3) - 1) * 0.75, y = 1.05 + Math.floor(k / 3) * 0.5;
        P(u, D - 0.75, y, 0.7, 0.45, 0.06, 0x101215, [0, 0.3, 0.3, 0]);
        P(u, D - 0.79, y, 0.62, 0.38, 0.01, [0x3e7fb0, 0x4a8a5a, 0x7a7f86, 0x3e7fb0, 0x8a7a4a, 0x4a6a8a][k], [0, 0.2, 0, 0.9]);
        monitors.push([u, D - 0.79, y]);
    }
    P(secU, D - 1.4, 0.3, 0.55, 0.6, 0.55, 0x1e1f22);
    solid(uL + 0.35, vR + 1.0, 1.0, 0.6, 2.0, 0.6, 0x2b2f35, [0, 0.5, 0.5, 0]);

    // ---------------------------------------------------------------- the stairs and the lower level
    const nSteps = 21, rise = -LOW / nSteps, run = (sTop - sBot) / nSteps;
    for (let k = 0; k < nSteps; k++) {
        const u = sTop - (k + 0.5) * run, top = -rise * (k + 1);
        P(u, (sv0 + sv1) / 2, top - 0.08, run + 0.02, 0.16, sv1 - sv0, F.floor2, [0, 0.5, 0, 0]);
    }
    P((sTop + sBot) / 2, (sv0 + sv1) / 2, LOW / 2 - 0.35, sTop - sBot, 0.12, sv1 - sv0, 0x8a8a86, [0, 0.9, 0, 0], { rotZ: Math.atan2(-LOW, sTop - sBot) });
    // the lower hall (from the foot of the stairs to the vault wall), the vault behind its round door
    const hv0 = D - 5.4;
    wallU(walls, hv0, uH, uR, [], LOW, LOWCEIL);
    wallU(walls, D, uL, uR, [], LOW, LOWCEIL);
    wallV(walls, uR, hv0, D, [], LOW, LOWCEIL);
    // (the stairs come down inside the hall; the stairwell above has its own floor-to-floor wall)
    // the vault wall, 0.9 m thick, with the round opening (2 m wide, to 2.4 m)
    const vw0 = vDoor - 1.05, vw1 = vDoor + 1.05;
    walls.push({ u0: uVw, u1: uH, v0: hv0, v1: vw0, y0: LOW, y1: LOWCEIL, kind: 'steel' });
    walls.push({ u0: uVw, u1: uH, v0: vw1, v1: D, y0: LOW, y1: LOWCEIL, kind: 'steel' });
    walls.push({ u0: uVw, u1: uH, v0: vw0, v1: vw1, y0: LOW + 2.4, y1: LOWCEIL, kind: 'steel', lintel: true });
    // the vault room
    const vu0 = Math.max(uL + 0.3, uVw - 7.5), vv0 = D - 8.2;
    wallU(walls, vv0, vu0, uVw, [], LOW, LOWCEIL, 'steel');
    wallV(walls, vu0, vv0, D, [], LOW, LOWCEIL, 'steel');
    fl(uH, uR, hv0, D, LOW, F.floor2);
    fl(vu0, uVw, vv0, D, LOW, 0x8e9196);
    ceil(vu0, uR, Math.min(vv0, hv0), D, LOWCEIL);
    for (const [u, v] of [[(uH + uR) / 2, D - 2.5], [(vu0 + uVw) / 2, D - 2.0], [(vu0 + uVw) / 2, D - 6.0]]) P(u, v, LOWCEIL - 0.02, 1.4, 0.04, 0.5, 0xeef4ff, [0, 0.4, 0, 1]);
    // the hall: a guard's desk; the door's frame (a thick steel ring round the opening)
    solid(uR - 0.8, hv0 + 1.4, LOW + 0.38, 0.8, 0.76, 1.4, 0x3a3e44, [0, 0.4, 0.4, 0]);
    P(uH + 0.02, vDoor, LOW + 1.25, 0.06, 2.7, 2.6, 0x8d939a, [0, 0.25, 0.95, 0]);
    // deposit boxes: walls of small steel doors (the back wall and the far side), cash cages, gold
    const boxes = [];
    const bw = 0.32, bh = 0.24;
    for (const side of [0, 1]) {
        const n = side ? Math.floor((D - vv0 - 0.6) / bw) : Math.floor((uVw - vu0 - 0.4) / bw);
        const rows = Math.min(L.boxes + 2, 9);
        for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
            const y = LOW + 0.3 + j * (bh + 0.02) + bh / 2;
            if (side === 0) { const u = vu0 + 0.3 + (i + 0.5) * bw; P(u, D - 0.2, y, bw - 0.02, bh, 0.06, 0xa9adb3, [0, 0.3, 0.9, 0]); if ((i + j) % 3 === 0) P(u + 0.1, D - 0.24, y, 0.04, 0.04, 0.02, 0xd4b060, [0, 0.2, 1, 0]); }
            else { const v = vv0 + 0.3 + (i + 0.5) * bw; P(vu0 + 0.2, v, y, 0.06, bh, bw - 0.02, 0xa9adb3, [0, 0.3, 0.9, 0]); if ((i + j) % 3 === 0) P(vu0 + 0.24, v + 0.1, y, 0.02, 0.04, 0.04, 0xd4b060, [0, 0.2, 1, 0]); }
        }
        if (side === 0) solid((vu0 + uVw) / 2, D - 0.2, LOW + 1.2, uVw - vu0 - 0.4, 2.4, 0.3, 0x9da1a7, [0, 0.4, 0.8, 0], { skip: true });
        else solid(vu0 + 0.2, (vv0 + D) / 2, LOW + 1.2, 0.3, 2.4, D - vv0 - 0.6, 0x9da1a7, [0, 0.4, 0.8, 0], { skip: true });
    }
    boxes.push([(vu0 + uVw) / 2, D - 0.6], [vu0 + 0.6, (vv0 + D) / 2]);
    const cages = [];
    const cw = Math.min(1.6, (uVw - vu0 - 1.4) / 2);
    for (let k = 0; k < L.cages; k++) {
        const cu = vu0 + 1.1 + (k % 2) * (cw + 0.6) + cw / 2, cv = vv0 + 1.2 + Math.floor(k / 2) * 2.2 + 0.7;
        if (cu + cw / 2 > uVw - 0.3 || cv > D - 1.2) continue;
        cages.push([cu, cv]);
        // the cage: corner posts, a top frame and mesh walls (see-through: thin bars), the cash on a pallet inside
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(cu + a * cw / 2, cv + b * 0.6, LOW + 1.0, 0.05, 2.0, 0.05, 0x55595e, [0, 0.4, 0.9, 0]);
        for (let s = -cw / 2; s <= cw / 2 + 0.01; s += cw / 8) { P(cu + s, cv - 0.6, LOW + 1.0, 0.012, 2.0, 0.012, 0x6a6e73, [0, 0.4, 0.9, 0]); P(cu + s, cv + 0.6, LOW + 1.0, 0.012, 2.0, 0.012, 0x6a6e73, [0, 0.4, 0.9, 0]); }
        P(cu, cv, LOW + 2.0, cw, 0.04, 1.2, 0x55595e, [0, 0.4, 0.9, 0]);
        P(cu, cv, LOW + 0.08, cw * 0.8, 0.14, 0.9, 0x8a6a40, [0, 0.8, 0, 0]);
        for (let s = 0; s < 3; s++) P(cu, cv, LOW + 0.3 + s * 0.2, cw * 0.72, 0.18, 0.8, s % 2 ? 0x5d7a4a : 0x6b8a55, [0, 0.85, 0, 0]);
        solid(cu, cv, LOW + 1.0, cw, 2.0, 1.2, 0, null, { skip: true, r: 0 });
    }
    const gold = [];
    for (let k = 0; k < L.gold; k++) {
        const gu = uVw - 0.9 - (k % 3) * 0.8, gv = vv0 + 0.8 + Math.floor(k / 3) * 0.9;
        gold.push([gu, gv]);
        P(gu, gv, LOW + 0.4, 0.6, 0.8, 0.6, 0x2b2f35, [0, 0.5, 0.5, 0], { collide: true });
        for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) P(gu - 0.2 + i * 0.2, gv + (j % 2 ? 0.08 : -0.08), LOW + 0.85 + Math.floor(j / 2) * 0.07, 0.18, 0.06, 0.09, 0xe0b040, [0, 0.25, 1, 0.15]);
    }
    doors.push({ id: 'vault', u: uH - 0.45, v: vDoor, along: 'v', w: 2.1, vault: true, lock: 'vault', lvl: -1 });

    // ---------------------------------------------------------------- rooms and the ways between them
    const rooms = [
        { id: 'lobby', u0: uO, u1: uR, v0: 0, v1: vC - 0.35, lvl: 0 },
        { id: 'loans', u0: uL, u1: uO, v0: 0, v1: vC, lvl: 0 },
        { id: 'tellers', u0: uO, u1: uR, v0: vC + 0.35, v1: vB, lvl: 0 },
        { id: 'manager', u0: uL, u1: uO, v0: vC, v1: vB, lvl: 0 },
        { id: 'corridor', u0: uL, u1: uR, v0: vB, v1: vR, lvl: 0 },
        { id: 'security', u0: uL, u1: uS, v0: vR, v1: D, lvl: 0 },
        { id: 'stairs', u0: uS, u1: uR, v0: vR, v1: D, lvl: 0 },
        { id: 'hall', u0: uH, u1: uR, v0: hv0, v1: D, lvl: -1 },
        { id: 'vault', u0: vu0, u1: uVw, v0: vv0, v1: D, lvl: -1 },
    ];
    const nav = [
        { a: 'out', b: 'lobby', pts: [[ud, -2.6, 0], [ud, -1.3, 0], [ud, 1.0, 0]], door: 'street' },
        { a: 'lobby', b: 'loans', pts: [[uO + 0.8, vOf, 0], [uO - 0.8, vOf, 0]], door: 'loans' },
        { a: 'lobby', b: 'tellers', pts: [[(gate0 + gate1) / 2, vC - 0.9, 0], [(gate0 + gate1) / 2, vC + 0.9, 0]], door: 'gate' },
        { a: 'tellers', b: 'manager', pts: [[uO + 0.8, vC + 1.5, 0], [uO - 0.8, vC + 1.5, 0]], door: 'manager' },
        { a: 'tellers', b: 'corridor', pts: [[uCd, vB - 0.8, 0], [uCd, vB + 0.8, 0]], door: 'corridor' },
        { a: 'corridor', b: 'security', pts: [[uSec, vR - 0.7, 0], [uSec, vR + 0.8, 0]], door: 'security' },
        { a: 'corridor', b: 'stairs', pts: [[(sTop + uR) / 2, vR - 0.7, 0], [(sTop + uR) / 2, (sv0 + sv1) / 2, 0]] },
        { a: 'stairs', b: 'hall', pts: [[sTop + 0.3, (sv0 + sv1) / 2, 0], [sTop - 0.4, (sv0 + sv1) / 2, -0.3], [sBot - 0.5, (sv0 + sv1) / 2, LOW], [sBot - 0.6, sv0 - 1.0, LOW]] },
        { a: 'hall', b: 'vault', pts: [[uH + 0.9, vDoor, LOW], [uVw - 0.9, vDoor, LOW]], door: 'vault' },
    ];
    const gs = ud + 2.4 < uR - 0.4 ? 1 : -1;             // (the guard stands on the side of the door with room for him)
    const spots = {
        lobby: [(uO + uR) / 2 + 0.6, vC * 0.45, 0],
        counter: [(uO + gate0) / 2, vC + 0.9, 0],
        guard: [ud + gs * 1.6, 1.2, 0],
        guards: [[ud + gs * 2.2, 1.4, 0], [uR - 1.0, vC - 1.2, 0], [uO + 1.6, vC - 1.0, 0], [(gate0 + gate1) / 2, vC + 1.3, 0], [uR - 1.0, hv0 + 0.8, LOW]],          // (in the open lobby and just behind the gate: never behind the glass)
        vault: [uH + 1.2, vDoor, LOW],            // the hacker's place before the round door
        bags: [uH + 1.9, vDoor + 0.2, LOW],       // where the bags are filled (the cash is carried out to the hall)
        manager: [mU - 0.95, mV, 0], keycard, monitors, desks, tellers, boxes, cages, gold,
        hide: [[uO + 0.9, vC - 0.7, 0], [qu1 + 1.6, 2.4, 0], [uR - 0.6, vC - 0.8, 0], [uO + 0.6, 2.9, 0], [uL + 2.2, vOf + 1.0, 0]],
        customers: [[qu0 + 0.3, vC - 2.2, 0], [qu0 + 1.2, vC - 2.2, 0], [qu0 + 2.2, vC - 2.2, 0], [desks[0] ? desks[0][0] : uR - 1.5, 2.3, 0], [uO + 0.6, 1.2, 0], [uL + 2.2, vOf - 0.75, 0], [qu0 + 3.2, vC - 1.0, 0]],
        exit: [ud, -2.5, 0],
        cover: [[(qu0 + qu1) / 2, vC - 1.1], [(qu0 + qu1) / 2, vC - 3.3], [uO + 0.9, 1.6], [uR - 0.6, 0.9], [uO + 1.6, vC - 0.6], [gate0 - 1.0, vC - 0.6], ...desks.map((d) => [d[0], d[1] - 0.6])],
    };
    return { kind, W, D, Ld, ud, uL, uR, uO, vC, vB, vR, CEIL, LOW, LOWCEIL, stair: { u0: sTop, u1: sBot, v0: sv0, v1: sv1 }, hall: { u0: uH, u1: uR, v0: hv0, v1: D }, vaultRoom: { u0: vu0, u1: uVw, v0: vv0, v1: D }, lowSpan: { u0: uVw - 0.05, u1: uH + 0.05, v0: vw0, v1: vw1 }, rooms, walls, parts, doors, nav, spots, finish: F };
}
