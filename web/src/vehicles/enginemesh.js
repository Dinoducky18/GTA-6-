// Round 30 (garage): a simple 3D model of an engine from its design (enginedesign.js): the block or
// the rotor housings, the heads and cam covers, the intake plenum, turbos and superchargers with their
// pipes, the intercooler, the exhaust manifolds, the belt drive. One merged mesh with vertex colours
// (a few hundred to a few thousand triangles), built when a design changes; lod 1 has fewer segments
// (in the car's bay, the Mini edition), lod 0 more (the engine stand).
//
//   buildEngineGeometry(design, res, lod) -> BufferGeometry (metres; x across, y up, z along the crankshaft,
//                                            the front (the belt end) at +z; the sump's bottom at y = 0)
//   engineMaterial()                     -> the one material every engine model shares

import * as THREE from 'three';
import { box, cyl, merge, part } from '../core/geom.js';
import { geometry as engGeo } from './enginedesign.js';

const ALU = 0xb9bec6, IRON = 0x5a5e66, BLACK = 0x1c1d21, RED = 0xb3121f, CARBON = 0x26282c, STEEL = 0x8c9198, COPPER = 0xb87333, BLUE = 0x00abeb, YELLOW = 0xffc837, HOT = 0x8a5a3a;
const M_MET = [0, 0.35, 0.85, 0], M_PAINT = [0, 0.45, 0.2, 0], M_RUB = [0, 0.9, 0, 0];
let MAT = null;
export function engineMaterial() {
    if (!MAT) MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 });
    return MAT;
}

// a torus (the scroll of a turbo or a supercharger's snail), placed and turned
function torus(R, r, color, x, y, z, rx, ry, rz, seg) {
    return part(new THREE.TorusGeometry(1, r / R, Math.max(4, seg >> 1), seg), color, x, y, z, rx, ry, rz, M_MET, R, R, R);
}
// a pipe from a to b (a cylinder turned to lie along the segment)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);
function pipe(out, a, b, r, color, seg) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    _d.subVectors(_b, _a); const len = _d.length(); if (len < 0.01) return;
    _q.setFromUnitVectors(_up, _d.normalize()); _e.setFromQuaternion(_q);
    out.push(cyl(r, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, M_MET, seg, _e.x, _e.y, _e.z));
}

export function buildEngineGeometry(d, res, lod = 0) {
    const P = [];
    const seg = lod ? 8 : 14;
    const dims = res && res.dims ? res.dims : { L: 0.7, W: 0.6, H: 0.6 };
    const L = dims.L, W = dims.W, H = dims.H;
    const zF = L / 2, zB = -L / 2;      // front (belt end), back (flywheel end)
    const blockCol = d.block === 'iron' ? IRON : ALU, coverCol = d.fuel === 'diesel' ? BLACK : (d.turbos || d.blowers) ? RED : d.layout === 'rotary' ? BLUE : BLACK;
    const g = engGeo(d);
    let topY = H * 0.75, sideX = W / 2, exhaust = [];      // where the heads end, and the exhaust ports [x, y, z]
    if (d.layout === 'electric') {
        const n = Math.max(1, d.motors || 1);
        for (let i = 0; i < n; i++) {
            const x = (i - (n - 1) / 2) * 0.42;
            P.push(cyl(0.17, 0.36, STEEL, x, 0.2, 0, M_MET, seg, Math.PI / 2, 0, 0));
            P.push(cyl(0.12, 0.38, COPPER, x, 0.2, 0, M_MET, seg, Math.PI / 2, 0, 0));
            P.push(box(0.3, 0.12, 0.3, BLACK, x, 0.44, -0.05, M_PAINT));      // inverter
            P.push(box(0.06, 0.04, 0.2, YELLOW, x + 0.08, 0.52, -0.05, M_PAINT));      // orange high-voltage cable (yellow here)
        }
        P.push(box(Math.max(0.5, n * 0.42), 0.08, 0.5, IRON, 0, 0.04, 0, M_MET));
        const geo = merge(P); shade(geo); return geo;
    }
    if (d.layout === 'rotary') {
        // rotor housings in a row along the eccentric shaft, side and intermediate plates between them
        const n = d.cyl, rr = (g.rotorR || 0.105) * 1.45, w = g.rotorW || 0.08, pitch = w + 0.05;
        const z0 = -(n - 1) / 2 * pitch;
        const cy = H / 2;
        for (let i = 0; i <= n; i++) P.push(box(rr * 2.25, rr * 2.1, 0.035, IRON, 0, cy, z0 - pitch / 2 + i * pitch, M_MET));
        for (let i = 0; i < n; i++) {
            P.push(part(new THREE.CylinderGeometry(1, 1, 1, seg), i % 2 ? ALU : 0xa8adb4, 0, cy, z0 + i * pitch, Math.PI / 2, 0, 0, M_MET, rr * 1.05, w, rr * 0.85));
            exhaust.push([-rr * 1.05, cy - rr * 0.1, z0 + i * pitch]);
            // peripheral intake ports up to the plenum
            pipe(P, [rr * 0.6, cy + rr * 0.55, z0 + i * pitch], [rr * 0.55, cy + rr * 1.35, z0 + i * pitch], 0.028, ALU, 6);
        }
        topY = cy + rr * 1.35; sideX = rr * 1.05;
        P.push(box(rr * 1.0, 0.11, n * pitch + 0.08, coverCol, rr * 0.45, topY + 0.05, 0, M_PAINT));      // the plenum
        P.push(box(rr * 2.1, 0.1, n * pitch + 0.1, IRON, 0, cy - rr * 1.05, 0, M_MET));      // the oil pan
        P.push(cyl(0.03, n * pitch + 0.3, STEEL, 0, cy, 0, M_MET, 8, Math.PI / 2, 0, 0));      // the eccentric shaft's ends
    } else if (d.layout === 'radial') {
        const n = d.cyl, R = W / 2;
        P.push(cyl(R * 0.32, 0.3, IRON, 0, R, 0, M_MET, seg, Math.PI / 2, 0, 0));
        for (let i = 0; i < n; i++) {
            const a = i / n * Math.PI * 2, cx = Math.sin(a) * R * 0.62, cy = R + Math.cos(a) * R * 0.62;
            P.push(cyl(g.bore * 0.75, R * 0.6, ALU, cx, cy, 0, M_MET, 8, 0, 0, -a));
            P.push(cyl(g.bore * 0.62, R * 0.18, BLACK, Math.sin(a) * R * 0.95, R + Math.cos(a) * R * 0.95, 0, M_PAINT, 8, 0, 0, -a));
            exhaust.push([Math.sin(a) * R * 0.95, R + Math.cos(a) * R * 0.95, -0.1]);
        }
        topY = 2 * R; sideX = R;
    } else {
        // banks of cylinders: inline one, V two at +-45 deg (or 60 for a V6/V12), flat two lying down, W four
        const banks = d.layout === 'V' ? 2 : d.layout === 'flat' ? 2 : d.layout === 'W' ? 4 : 1;
        const perBank = Math.ceil(d.cyl / banks);
        const pitch = g.bore * 1.22, len = perBank * pitch + 0.12;
        const deck = g.stroke * 1.6 + 0.12, head = 0.16;
        const crankY = Math.max(0.16, g.stroke * 1.1 + 0.1);
        // the crankcase and the sump
        const caseW = d.layout === 'flat' ? 0.28 : d.layout === 'inline' || d.layout === 'single' ? g.bore + 0.16 : 0.36;
        P.push(box(caseW, crankY, len + 0.06, d.fuel === 'diesel' ? IRON : blockCol, 0, crankY / 2, 0, M_MET));
        P.push(box(caseW * 0.9, 0.08, len * 0.85, IRON, 0, 0.04, -0.03, M_MET));
        const angles = d.layout === 'V' ? [-(d.cyl === 6 || d.cyl === 12 ? 30 : 45), d.cyl === 6 || d.cyl === 12 ? 30 : 45] : d.layout === 'flat' ? [-90, 90] : d.layout === 'W' ? [-58, -32, 32, 58] : [d.layout === 'inline' && d.cyl >= 5 ? 0 : 0];
        topY = 0;
        for (let bi = 0; bi < banks; bi++) {
            const a = angles[bi] * Math.PI / 180;
            const s = Math.sin(a), c = Math.cos(a);
            const zo = d.layout === 'V' || d.layout === 'flat' ? (bi % 2 ? 0.5 : -0.5) * pitch * 0.5 : 0;
            const ox = (y) => s * y, oy = (y) => crankY + c * y;
            // block: the barrels' part of the bank
            P.push(box(g.bore + 0.06, deck, len, blockCol, ox(deck / 2), oy(deck / 2), zo, M_MET, 0, 0, -a));
            // head and cam cover
            P.push(box(g.bore + 0.1, head, len + 0.02, blockCol, ox(deck + head / 2), oy(deck + head / 2), zo, M_MET, 0, 0, -a));
            P.push(box(g.bore + 0.02, 0.06, len - 0.04, coverCol, ox(deck + head + 0.03), oy(deck + head + 0.03), zo, M_PAINT, 0, 0, -a));
            if (!lod) for (let i = 0; i < perBank; i++) P.push(box(0.025, 0.012, 0.05, BLACK, ox(deck + head + 0.065) + c * 0.03, oy(deck + head + 0.065) - s * 0.03, zo - len / 2 + 0.06 + (i + 0.5) * pitch, M_RUB, 0, 0, -a));      // coil packs
            topY = Math.max(topY, oy(deck + head + 0.06));
            // exhaust ports: on the outer side of each bank (a V's hot vee for a V with turbos in it is not modelled)
            const out = banks === 1 ? -1 : Math.sign(s) || 1;
            for (let i = 0; i < perBank && bi * perBank + i < d.cyl; i++) {
                const z = zo - len / 2 + 0.06 + (i + 0.5) * pitch;
                const py = deck + head * 0.5;
                const px = ox(py) + out * c * (g.bore / 2 + 0.06), pyy = oy(py) - out * s * (g.bore / 2 + 0.06) * (banks === 1 ? 0 : 1);
                exhaust.push([px, pyy, z]);
            }
        }
        sideX = Math.max(...exhaust.map((e) => Math.abs(e[0])), caseW / 2);
        // the intake: a plenum on top (between the banks of a V), runners down to each port
        const plenY = d.layout === 'flat' ? crankY + 0.22 : topY + 0.06;
        if (d.layout !== 'flat') P.push(box(d.layout === 'inline' ? 0.14 : 0.22, 0.12, len * 0.8, (d.turbos || d.blowers) ? ALU : BLACK, d.layout === 'inline' ? g.bore * 0.75 : 0, plenY, 0, M_MET));
        else P.push(box(0.26, 0.1, len * 0.7, BLACK, 0, plenY, 0, M_PAINT));
        topY = Math.max(topY, plenY + 0.06);
        // flywheel and bell housing at the back
        P.push(cyl(Math.max(0.17, caseW * 0.65), 0.08, IRON, 0, crankY, -len / 2 - 0.05, M_MET, seg, Math.PI / 2, 0, 0));
    }
    // ---- the belt drive at the front: pulleys and a belt
    const front = zF - 0.02;
    P.push(cyl(0.085, 0.04, STEEL, 0, 0.2, front, M_MET, seg, Math.PI / 2, 0, 0));
    P.push(cyl(0.05, 0.04, STEEL, sideX * 0.6, 0.38, front, M_MET, seg, Math.PI / 2, 0, 0));
    P.push(cyl(0.045, 0.04, STEEL, -sideX * 0.6, 0.42, front, M_MET, seg, Math.PI / 2, 0, 0));
    P.push(box(0.03, 0.34, 0.03, BLACK, sideX * 0.3, 0.3, front + 0.02, M_RUB, 0, 0, 0.5));
    // ---- exhaust manifolds: from the ports to collectors at each side (or to the turbos)
    const nT = d.turbos | 0, nS = d.blowers | 0;
    const sides = [...new Set(exhaust.map((e) => Math.sign(e[0]) || -1))];
    const turboAt = [];
    for (let i = 0; i < nT; i++) {
        // turbos down each side, front to back, low beside the block
        const sd = sides.length > 1 ? (i % 2 ? 1 : -1) : sides[0];
        const k = sides.length > 1 ? Math.floor(i / 2) : i, per = sides.length > 1 ? Math.ceil(nT / 2) : nT;
        const z = zB + (k + 0.5) / per * L;
        turboAt.push([sd * (sideX + 0.16), Math.max(0.2, topY * 0.45), z]);
    }
    for (const e of exhaust) {
        const sd = Math.sign(e[0]) || -1;
        let to = null;
        if (turboAt.length) { let best = 1e9; for (const t of turboAt) if (Math.sign(t[0]) === sd || sides.length === 1) { const dd = Math.abs(t[2] - e[2]); if (dd < best) { best = dd; to = t; } } }
        const end = to ? [to[0] - sd * 0.06, to[1] + 0.04, to[2]] : [sd * (sideX + 0.12), Math.max(0.12, e[1] - 0.2), e[2] * 0.8 - 0.1];
        const mid = [e[0] + sd * 0.07, e[1] - 0.03, e[2]];
        pipe(P, e, mid, 0.024, to ? HOT : STEEL, 6);
        pipe(P, mid, end, 0.024, to ? HOT : STEEL, 6);
    }
    // ---- turbos: compressor and turbine scrolls, the centre section, piping up to the intercooler
    const icY = 0.12, icZ = zF + 0.18;
    if ((nT || nS) && d.intercooler) {
        P.push(box(Math.max(0.55, W * 0.95), 0.32, 0.06, STEEL, 0, icY + 0.16, icZ, M_MET));
        if (!lod) for (let i = 0; i < 6; i++) P.push(box(Math.max(0.55, W * 0.95) - 0.04, 0.01, 0.065, 0x6f747b, 0, icY + 0.03 + i * 0.05, icZ, M_MET));
    }
    for (const t of turboAt) {
        const sd = Math.sign(t[0]) || 1;
        const r = d.turboSize === 'small' ? 0.065 : d.turboSize === 'large' ? 0.095 : d.turboSize === 'huge' ? 0.115 : 0.08;
        P.push(torus(r, r * 0.45, HOT, t[0], t[1], t[2] - r * 0.6, 0, Math.PI / 2, 0, seg));      // turbine (hot side)
        P.push(torus(r * 1.05, r * 0.45, ALU, t[0], t[1], t[2] + r * 0.7, 0, Math.PI / 2, 0, seg));      // compressor
        P.push(cyl(r * 0.45, r * 1.2, STEEL, t[0], t[1], t[2], M_MET, 8, Math.PI / 2, 0, 0));
        // to the intercooler (or the plenum) and the downpipe
        if (d.intercooler) { pipe(P, [t[0], t[1] + r, t[2] + r], [t[0] * 0.8, icY + 0.3, icZ - 0.05], 0.035, ALU, 6); }
        else pipe(P, [t[0], t[1] + r, t[2] + r], [0, topY, t[2]], 0.035, ALU, 6);
        pipe(P, [t[0] + sd * 0.02, t[1] - r, t[2] - r], [t[0] + sd * 0.05, 0.02, t[2] - 0.25], 0.04, STEEL, 6);
    }
    if ((nT || nS) && d.intercooler) pipe(P, [0, icY + 0.32, icZ - 0.03], [0, topY + 0.02, zF - 0.1], 0.04, ALU, 6);
    // ---- superchargers: a Roots or screw blower on top, or centrifugal snails at the front, belt driven
    for (let i = 0; i < nS; i++) {
        if (d.blowerType === 'centrifugal') {
            const x = (i - (nS - 1) / 2) * 0.24, y = topY * 0.7;
            P.push(torus(0.08, 0.035, ALU, x, y, zF + 0.08, 0, 0, 0, seg));
            P.push(cyl(0.05, 0.1, STEEL, x, y, zF + 0.04, M_MET, 8, Math.PI / 2, 0, 0));
            pipe(P, [x, y + 0.08, zF + 0.08], [x * 0.5, topY + 0.02, zF - 0.05], 0.035, ALU, 6);
        } else {
            const bl = Math.min(0.55, L * 0.6 / Math.max(1, nS) + 0.1), z = (i - (nS - 1) / 2) * (bl + 0.04);
            const h = d.blowerType === 'screw' ? 0.16 : 0.2;
            P.push(box(0.26, h, bl, d.blowerType === 'screw' ? BLACK : ALU, 0, topY + h / 2 + 0.02, z, M_MET));
            if (!lod) for (let k = 0; k < 6; k++) P.push(box(0.27, 0.012, 0.02, ALU, 0, topY + h + 0.02, z - bl / 2 + 0.05 + k * (bl - 0.1) / 5, M_MET));
            // the scoop or the throttle body on top, the drive pulley at the front
            P.push(box(0.18, 0.08, 0.2, d.blowerType === 'screw' ? BLACK : 0x2a2c30, 0, topY + h + 0.07, z, M_PAINT));
            P.push(cyl(0.05, 0.04, STEEL, 0, topY + h / 2, z + bl / 2 + 0.03, M_MET, 8, Math.PI / 2, 0, 0));
        }
        topY += d.blowerType === 'centrifugal' ? 0 : 0.02;
    }
    // ---- nitrous: a blue bottle and a line to the plenum
    if (d.nitrous) { P.push(cyl(0.05, 0.42, BLUE, sideX + 0.22, 0.3, zB + 0.1, M_PAINT, 10)); pipe(P, [sideX + 0.22, 0.51, zB + 0.1], [0, topY, 0], 0.008, STEEL, 4); }
    // ---- hybrid: the motor between the engine and the gearbox
    if (d.hybrid) P.push(cyl(0.16, 0.12, COPPER, 0, 0.22, zB - 0.12, M_MET, seg, Math.PI / 2, 0, 0));
    // ---- an air filter (naturally aspirated) on the plenum
    if (!nT && !nS && d.layout !== 'radial') P.push(cyl(0.09, 0.07, d.fuel === 'diesel' ? BLACK : RED, 0, topY + 0.06, zF * 0.5, M_PAINT, seg));
    const geo = merge(P);
    shade(geo);
    return geo;
}

// light from above and the front baked into the vertex colours (the garage's lamps; the model also takes the scene's light)
function shade(geo) {
    const n = geo.attributes.normal.array, c = geo.attributes.color.array;
    for (let i = 0; i < c.length; i += 3) {
        const k = 0.72 + 0.28 * Math.max(0, n[i + 1] * 0.8 + n[i + 2] * 0.3 + n[i] * 0.1);
        c[i] *= k; c[i + 1] *= k; c[i + 2] *= k;
    }
}

// A whole engine model, ready to add to the scene: a mesh with the shared material, its size in metres.
export function buildEngineMesh(d, res, lod = 0) {
    const geo = buildEngineGeometry(d, res, lod);
    const m = new THREE.Mesh(geo, engineMaterial());
    m.name = 'engine model';
    m.castShadow = false; m.receiveShadow = false;
    geo.computeBoundingBox();
    m.userData.box = geo.boundingBox.clone();
    m.userData.tris = geo.attributes.position.count / 3;
    return m;
}
