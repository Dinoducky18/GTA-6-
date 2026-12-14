// Motorbikes, built by code: frame, tank, seat, fairing, forks with their yokes,
// swingarm and shock, engine with its cylinders, radiator, exhaust, chain, bars, pegs,
// mirrors and lamps. A bike is one line in BIKE_LIST: a style (sport, naked, cruiser,
// scooter, adventure, dirt) and the numbers that differ from the style.
//
// Origin on the road under the middle of the bike, +z forwards. Paint mask as for cars.

import * as THREE from 'three';
import { part, merge, box, cyl } from '../core/geom.js';

const PAINT = [1, 0.25, 0.5, 0], TRIM = [0, 0.6, 0.2, 0], CHROME = [0, 0.12, 1, 0], RUBBER = [0, 0.9, 0, 0], ALU = [0, 0.35, 0.85, 0], SEAT = [0, 0.8, 0, 0];
const HEAD = [0, 0.1, 0.5, 1], TAIL = [0, 0.2, 0.2, 2], GLASS = [0, 0.05, 0.6, 7];

const STYLES = {
    sport: { wb: 1.44, rF: 0.3, rR: 0.31, wF: 0.12, wR: 0.19, rake: 0.42, seatH: 0.83, seatZ: -0.3, headH: 0.98, barW: 0.3, barY: 0.94, barZ: 0.42, pegY: 0.42, pegZ: -0.22, fairing: 'full', rim: 'split', lean: 0.7 },
    naked: { wb: 1.42, rF: 0.3, rR: 0.31, wF: 0.12, wR: 0.18, rake: 0.44, seatH: 0.81, seatZ: -0.22, headH: 1.0, barW: 0.37, barY: 1.07, barZ: 0.3, pegY: 0.36, pegZ: -0.1, fairing: 'none', rim: 'five', lean: 0.3 },
    cruiser: { wb: 1.66, rF: 0.33, rR: 0.32, wF: 0.14, wR: 0.22, rake: 0.56, seatH: 0.68, seatZ: -0.36, headH: 0.98, barW: 0.42, barY: 1.06, barZ: 0.1, pegY: 0.3, pegZ: 0.28, fairing: 'none', rim: 'dish', lean: -0.1 },
    scooter: { wb: 1.3, rF: 0.22, rR: 0.22, wF: 0.11, wR: 0.12, rake: 0.42, seatH: 0.78, seatZ: -0.32, headH: 1.02, barW: 0.33, barY: 1.06, barZ: 0.22, pegY: 0.3, pegZ: 0.12, fairing: 'shield', rim: 'classic', lean: 0.0 },
    adventure: { wb: 1.56, rF: 0.35, rR: 0.33, wF: 0.1, wR: 0.16, rake: 0.47, seatH: 0.88, seatZ: -0.24, headH: 1.12, barW: 0.42, barY: 1.2, barZ: 0.26, pegY: 0.38, pegZ: -0.08, fairing: 'beak', rim: 'mesh', lean: 0.1 },
    dirt: { wb: 1.48, rF: 0.36, rR: 0.33, wF: 0.085, wR: 0.12, rake: 0.47, seatH: 0.95, seatZ: -0.2, headH: 1.16, barW: 0.4, barY: 1.2, barZ: 0.22, pegY: 0.42, pegZ: -0.1, fairing: 'plate', rim: 'mesh', lean: 0.15 },
};

// name: [style, paint, accent, power W, mass kg, top speed m/s, grip, overrides]
export const BIKE_LIST = {
    'Ducati Panigale V4': ['sport', 0xc8102e, 0xffffff, 160000, 270, 82, 1.15, {}],
    'Kawasaki Ninja H2': ['sport', 0x1a1a1a, 0x36d14a, 170000, 290, 85, 1.1, { rimColor: 0x36d14a }],
    'BMW S 1000 RR': ['sport', 0xf2f2f2, 0x1d4fd8, 155000, 275, 83, 1.12, {}],
    'Yamaha YZF-R1': ['sport', 0x1838b0, 0xd8dade, 147000, 280, 82, 1.12, { rimColor: 0x1838b0 }],
    'Suzuki Hayabusa': ['sport', 0x3a3d42, 0xd87018, 140000, 345, 83, 1.05, { wb: 1.5, seatH: 0.8, bulk: 1.15 }],
    'Yamaha MT-07': ['naked', 0x2a5a8a, 0x1a1a1a, 54000, 265, 58, 1.05, {}],
    'Triumph Bonneville T120': ['naked', 0x1c3a2a, 0xe8e0d0, 59000, 315, 52, 0.98, { classic: true, rim: 'mesh', seatH: 0.79, headH: 0.98 }],
    'Harley-Davidson Fat Boy': ['cruiser', 0x1a1a1c, 0xc8ccd0, 69000, 400, 50, 0.92, {}],
    'Indian Chief': ['cruiser', 0x7a1418, 0xe8dcc0, 66000, 390, 50, 0.92, { skirts: true }],
    'Vespa Primavera': ['scooter', 0x8ac8c0, 0xf2f2ee, 8000, 210, 26, 0.9, {}],
    'Honda Africa Twin': ['adventure', 0xc81e1e, 0xf2f2f2, 75000, 310, 56, 1.0, { rimColor: 0xc9a227 }],
    'BMW R 1250 GS': ['adventure', 0xe8e8ea, 0x1d4fd8, 100000, 330, 58, 1.0, { boxer: true, panniers: true }],
    'KTM 450 EXC-F': ['dirt', 0xf26a10, 0x1a1a1a, 46000, 185, 44, 0.95, { rimColor: 0x1a1a1a }],
    'Honda CRF450R': ['dirt', 0xd01818, 0xf2f2f2, 45000, 190, 44, 0.95, { rimColor: 0x1a1a1a }],
};

// (round 29) a bike's id for a model file: bike_<name, lower case, anything else _> (web/assets/cars/bike_<id>.glb)
export const bikeId = (name) => 'bike_' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const cache = new Map();
export function bikeSpec(name) {
    const e = BIKE_LIST[name] || BIKE_LIST['Ducati Panigale V4'];
    return { ...STYLES[e[0]], style: e[0], paint: e[1], accent: e[2], power: e[3], mass: e[4], top: e[5], grip: e[6], ...e[7] };
}

// Returns { geometry, front: { z, r, w }, rear: { z, r, w }, seat, bars, pegs, rim, rimColor }.
export function buildBike(name) {
    if (cache.has(name)) return cache.get(name);
    const S = bikeSpec(name);
    const p = [];
    const W = 0xffffff, acc = S.accent, k = S.bulk || 1;
    const zF = S.wb / 2 + 0.02, zR = -S.wb / 2 + 0.02;
    const sph = (sx, sy, sz, col, x, y, z, mat, rx = 0) => p.push(part(new THREE.SphereGeometry(0.5, 12, 8), col, x, y, z, rx, 0, 0, mat, sx, sy, sz));
    // a tube between two points
    const tube = (a, b, r, col, mat, seg = 8) => {
        const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
        const g = new THREE.CylinderGeometry(r, r, len, seg);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        g.applyQuaternion(q);
        p.push(part(g, col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 0, 0, mat));
    };
    // ---- front end: forks from the axle up to the yokes at the steering head
    const headZ = zF - (S.headH - S.rF) * Math.tan(S.rake), head = [0, S.headH, headZ];
    const forkW = S.wF / 2 + 0.05;
    for (const s of [1, -1]) {
        const mid = [s * forkW, S.rF + (S.headH - S.rF) * 0.45, zF - (S.headH - S.rF) * 0.45 * Math.tan(S.rake)];
        tube([s * forkW, S.rF, zF], mid, 0.03, S.style === 'sport' ? 0xc9a227 : 0x8a8d92, ALU);
        tube(mid, [s * forkW, S.headH, headZ], 0.024, 0xd8dade, CHROME);
        // brake disc and caliper
        if (S.style !== 'scooter') { p.push(cyl(S.rF * 0.52, 0.008, 0x9a9da2, s * (S.wF / 2 + 0.02), S.rF, zF, ALU, 16, 0, 0, Math.PI / 2)); p.push(box(0.035, 0.09, 0.06, S.style === 'sport' ? 0xc9a227 : 0x2a2a2c, s * (S.wF / 2 + 0.035), S.rF + S.rF * 0.36, zF - S.rF * 0.36, TRIM)); }
    }
    p.push(box(forkW * 2 + 0.07, 0.035, 0.09, 0x2a2a2c, 0, S.headH, headZ, ALU, -S.rake), box(forkW * 2 + 0.07, 0.035, 0.09, 0x2a2a2c, 0, S.headH - 0.2, headZ + 0.2 * Math.tan(S.rake), ALU, -S.rake));
    // front mudguard: a strip of an arc over the tyre
    const guard = (zc, r, a0, a1, wd, col, mat, yc) => {
        const n = 7;
        for (let i = 0; i < n; i++) {
            const a = a0 + (a1 - a0) * (i + 0.5) / n, len = r * (a1 - a0) / n * 1.1;
            p.push(box(wd, 0.014, len, col, 0, yc + Math.cos(a) * r, zc + Math.sin(a) * r, mat, a));
        }
    };
    if (S.fairing === 'beak' || S.style === 'dirt') p.push(box(S.wF + 0.07, 0.03, 0.62, W, 0, S.rF * 2 + 0.2, zF + 0.05, PAINT, 0.12));
    else guard(zF, S.rF + 0.03, S.style === 'cruiser' || S.skirts ? -1.3 : -0.5, 1.0, S.wF + (S.skirts ? 0.12 : 0.05), W, PAINT, S.rF);
    // ---- frame and engine
    const pivot = [0, S.rR + 0.1, zR + S.rR + 0.24];
    const eng = [0, S.style === 'scooter' ? 0.3 : 0.42, (pivot[2] + headZ) / 2 - 0.02];
    if (S.style !== 'scooter') {
        for (const s of [1, -1]) {
            tube([s * 0.1, S.headH - 0.1, headZ - 0.04], [s * 0.15 * k, pivot[1] + 0.12, pivot[2] + 0.05], 0.03, S.style === 'sport' ? 0x9a9da2 : 0x1a1a1c, ALU);
            tube([s * 0.12, pivot[1] + 0.2, pivot[2]], [s * 0.1, S.seatH - 0.06, zR + 0.12], 0.018, 0x1a1a1c, TRIM);
            tube([s * 0.1, S.headH - 0.24, headZ + 0.02], [s * 0.13, eng[1] - 0.14, eng[2] + 0.2], 0.018, 0x1a1a1c, TRIM);
        }
        // crankcase, cylinders with fins, clutch cover, sump
        p.push(box(0.3 * k, 0.24, 0.4, 0x3a3c40, 0, eng[1], eng[2], ALU));
        p.push(cyl(0.11, 0.05, 0x55585c, -0.16 * k, eng[1] - 0.02, eng[2] - 0.08, ALU, 12, 0, 0, Math.PI / 2));
        const cylinder = (rx, z0, s = 0) => {
            for (let i = 0; i < 5; i++) {
                const d = 0.13 + i * 0.045;
                p.push(box(0.2 + (i % 2) * 0.03, 0.03, 0.16 + (i % 2) * 0.03, 0x4a4d52, s * d, eng[1] + (s ? 0.02 : d * Math.cos(rx)), z0 + (s ? 0 : d * Math.sin(rx)), ALU, s ? 0 : rx, 0, s ? Math.PI / 2 : 0));
            }
        };
        if (S.boxer) { cylinder(0, eng[2] + 0.05, 1); cylinder(0, eng[2] + 0.05, -1); }
        else if (S.style === 'cruiser' || name.startsWith('Ducati')) { cylinder(0.42, eng[2] + 0.04); cylinder(-0.42, eng[2] - 0.04); }
        else cylinder(0.3, eng[2] + 0.06);
        if (S.style === 'sport' || S.style === 'adventure' || name.includes('MT-07')) p.push(box(0.3, 0.26, 0.03, 0x1a1a1c, 0, eng[1] + 0.2, eng[2] + 0.36, TRIM, -0.3));
    } else {
        // scooter: floor, leg shield, body under the seat with the engine beside the wheel
        p.push(box(0.36, 0.05, 0.5, W, 0, 0.3, 0.12, PAINT));
        p.push(box(0.4, 0.62, 0.06, W, 0, 0.66, headZ - 0.1, PAINT, -S.rake));
        sph(0.42, 0.44, 0.9, W, 0, 0.52, zR + 0.18, PAINT);
        p.push(box(0.14, 0.2, 0.36, 0x3a3c40, -0.14, S.rR, zR + 0.12, ALU));
    }
    // ---- swingarm, shock, chain
    if (S.style !== 'scooter') {
        for (const s of [1, -1]) tube([s * (S.wR / 2 + 0.035), pivot[1], pivot[2]], [s * (S.wR / 2 + 0.035), S.rR, zR], 0.028, S.style === 'sport' ? 0x9a9da2 : 0x2a2a2c, ALU, 6);
        tube([0, pivot[1] + 0.05, pivot[2] - 0.08], [0, S.seatH - 0.14, pivot[2] - 0.2], 0.03, acc === 0xffffff ? 0xc8a020 : acc, [0, 0.4, 0.5, 0]);
        tube([S.wR / 2 + 0.06, pivot[1] + 0.05, pivot[2] + 0.1], [S.wR / 2 + 0.06, S.rR + 0.02, zR], 0.012, 0x2a2a2c, TRIM, 5);
        p.push(cyl(S.rR * 0.45, 0.012, 0x7a7d82, S.wR / 2 + 0.06, S.rR, zR, ALU, 16, 0, 0, Math.PI / 2));
        p.push(cyl(S.rR * 0.5, 0.008, 0x9a9da2, -(S.wR / 2 + 0.02), S.rR, zR, ALU, 16, 0, 0, Math.PI / 2));
    }
    // ---- tank, seat, tail
    const tankZ = (headZ + S.seatZ) / 2 + 0.1, tankY = S.seatH + (S.style === 'cruiser' ? 0.14 : 0.1);
    if (S.style !== 'scooter') {
        sph(0.34 * k, S.style === 'dirt' ? 0.2 : 0.27, S.style === 'cruiser' ? 0.6 : 0.5, W, 0, tankY, tankZ, PAINT, S.style === 'sport' ? 0.12 : 0.04);
        if (S.style !== 'dirt') p.push(cyl(0.035, 0.012, 0xc8ccd0, 0, tankY + 0.135, tankZ + 0.05, CHROME, 10));
        if (acc !== W) for (const s of [1, -1]) p.push(box(0.012, 0.07, 0.3, acc, s * 0.168 * k, tankY, tankZ, [0, 0.4, 0.2, 0]));
    }
    const seatLen = S.style === 'cruiser' ? 0.46 : S.style === 'dirt' ? 0.7 : 0.44;
    p.push(part(new THREE.SphereGeometry(0.5, 10, 6), 0x141414, 0, S.seatH - 0.02, S.seatZ - 0.02, 0, 0, 0, SEAT, 0.3 * k, 0.12, seatLen));
    const tailZ = S.seatZ - seatLen / 2 - 0.16;
    if (S.style === 'sport' || S.style === 'naked') {
        sph(0.22, 0.13, 0.46, W, 0, S.seatH + 0.02, tailZ + 0.04, PAINT, -0.2);
        p.push(box(0.16, 0.035, 0.03, 0xff2010, 0, S.seatH + 0.06, tailZ - 0.24, TAIL));
        p.push(part(new THREE.SphereGeometry(0.5, 8, 5), 0x141414, 0, S.seatH + 0.09, tailZ + 0.06, 0, 0, 0, SEAT, 0.2, 0.07, 0.24));
    } else if (S.style === 'cruiser' || S.style === 'scooter') {
        guard(zR, S.rR + 0.035, -1.5, 0.6, S.wR + (S.skirts ? 0.14 : 0.07), W, PAINT, S.rR);
        p.push(box(0.1, 0.05, 0.03, 0xff2010, 0, S.rR + 0.2, zR - S.rR - 0.05, TAIL));
        if (S.style === 'cruiser') p.push(part(new THREE.SphereGeometry(0.5, 8, 5), 0x141414, 0, S.seatH + 0.02, S.seatZ - 0.34, 0, 0, 0, SEAT, 0.24, 0.08, 0.26));
    } else {
        p.push(box(0.2, 0.04, 0.6, W, 0, S.seatH + 0.02, tailZ - 0.06, PAINT, -0.16));
        p.push(box(0.12, 0.04, 0.03, 0xff2010, 0, S.seatH + 0.06, tailZ - 0.36, TAIL));
        if (S.panniers) for (const s of [1, -1]) p.push(box(0.2, 0.3, 0.4, 0x9a9da2, s * 0.3, S.seatH - 0.14, tailZ, ALU));
    }
    // ---- fairing, screen, headlamps
    const lampY = S.headH - 0.08, lampZ = headZ + 0.2;
    if (S.fairing === 'full') {
        sph(0.36 * k, 0.3, 0.5, W, 0, S.headH - 0.12, headZ + 0.16, PAINT, 0.45);          // nose
        for (const s of [1, -1]) {
            // side panels: an upper one from the nose back to the tank, a lower one over the engine
            p.push(box(0.03, 0.3, 0.62, W, s * 0.17 * k, S.headH - 0.24, headZ - 0.08, PAINT, -0.5, s * 0.1));
            p.push(box(0.03, 0.36, 0.66, W, s * 0.165 * k, eng[1] + 0.03, eng[2] + 0.1, PAINT, 0.12));
            p.push(box(0.012, 0.07, 0.42, acc, s * 0.184 * k, eng[1] + 0.1, eng[2] + 0.1, [0, 0.4, 0.2, 0], 0.12));
            p.push(box(0.11, 0.035, 0.03, 0xfff4e0, s * 0.08, S.headH - 0.16, headZ + 0.385, HEAD, 0.25, s * -0.3));
            p.push(part(new THREE.SphereGeometry(0.5, 8, 5), 0x16161a, s * 0.27, S.headH + 0.1, headZ + 0.2, 0, 0, 0, TRIM, 0.12, 0.07, 0.04));       // mirrors
            tube([s * 0.15, S.headH + 0.03, headZ + 0.22], [s * 0.25, S.headH + 0.09, headZ + 0.2], 0.008, 0x1a1a1c, TRIM, 4);
        }
        p.push(part(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x30404c, 0, S.headH + 0.0, headZ + 0.12, -0.55, 0, 0, GLASS, 0.26, 0.3, 0.36));      // screen
        p.push(box(0.3 * k, 0.08, 0.5, W, 0, eng[1] - 0.17, eng[2] + 0.05, PAINT));        // belly pan
    } else {
        if (S.fairing === 'shield') { p.push(cyl(0.07, 0.05, 0xfff4e0, 0, 0.98, headZ + 0.02, HEAD, 12, Math.PI / 2 - S.rake)); sph(0.3, 0.14, 0.2, W, 0, S.barY - 0.04, S.barZ + 0.02, PAINT); }
        else if (S.fairing === 'plate') { p.push(box(0.24, 0.26, 0.02, 0xf2f2f2, 0, S.headH - 0.04, headZ + 0.1, [0, 0.5, 0, 0], -S.rake)); p.push(box(0.1, 0.06, 0.02, 0xfff4e0, 0, S.headH - 0.06, headZ + 0.115, HEAD, -S.rake)); }
        else if (S.fairing === 'beak') {
            sph(0.3, 0.3, 0.42, W, 0, lampY, lampZ - 0.06, PAINT, 0.3);
            for (const s of [1, -1]) p.push(box(0.1, 0.06, 0.03, 0xfff4e0, s * 0.07, lampY, lampZ + 0.14, HEAD));
            p.push(box(0.3, 0.36, 0.015, 0x30404c, 0, S.headH + 0.2, headZ + 0.04, GLASS, -0.5));
        } else {
            p.push(cyl(S.style === 'cruiser' ? 0.1 : 0.085, 0.1, 0xc8ccd0, 0, lampY, lampZ, CHROME, 14, Math.PI / 2));
            p.push(cyl(S.style === 'cruiser' ? 0.088 : 0.075, 0.02, 0xfff4e0, 0, lampY, lampZ + 0.05, HEAD, 14, Math.PI / 2));
            if (S.classic || S.style === 'cruiser') for (const s of [1, -1]) p.push(cyl(0.04, 0.05, 0x1a1a1c, s * 0.055, S.headH + 0.06, headZ + 0.03, TRIM, 10, -S.rake));
        }
        for (const s of [1, -1]) {
            tube([s * (S.barW - 0.1), S.barY + 0.01, S.barZ], [s * (S.barW - 0.04), S.barY + 0.16, S.barZ - 0.03], 0.008, 0x1a1a1c, TRIM, 4);
            p.push(part(new THREE.SphereGeometry(0.5, 8, 5), 0xbfc8d0, s * (S.barW - 0.03), S.barY + 0.2, S.barZ - 0.03, 0, 0, 0, CHROME, 0.11, 0.07, 0.02));
        }
    }
    // ---- bars, grips, pegs
    const barCol = S.style === 'cruiser' || S.classic ? 0xc8ccd0 : 0x1a1a1c, barMat = S.style === 'cruiser' || S.classic ? CHROME : TRIM;
    if (S.fairing === 'full') for (const s of [1, -1]) tube([s * 0.09, S.headH, headZ], [s * S.barW, S.barY, S.barZ], 0.013, 0x1a1a1c, TRIM, 5);
    else {
        for (const s of [1, -1]) { tube([s * 0.07, S.headH, headZ], [s * 0.13, S.barY, S.barZ + 0.03], 0.013, barCol, barMat, 5); tube([s * 0.13, S.barY, S.barZ + 0.03], [s * S.barW, S.barY, S.barZ], 0.013, barCol, barMat, 5); }
        tube([-0.13, S.barY, S.barZ + 0.03], [0.13, S.barY, S.barZ + 0.03], 0.013, barCol, barMat, 5);
    }
    for (const s of [1, -1]) {
        tube([s * (S.barW - 0.02), S.barY, S.barZ], [s * (S.barW + 0.1), S.barY, S.barZ - 0.01], 0.018, 0x0c0c0e, RUBBER, 6);
        tube([s * 0.1, S.pegY, S.pegZ], [s * 0.2, S.pegY, S.pegZ], 0.014, 0x9a9da2, ALU, 5);
    }
    // ---- exhaust
    if (S.style === 'cruiser') {
        for (const dy of [0, 0.09]) { tube([-0.16, eng[1] + 0.12, eng[2] + 0.1 - dy], [-0.2, 0.3 + dy, eng[2] - 0.1], 0.03, 0xd8dade, CHROME); tube([-0.2, 0.3 + dy, eng[2] - 0.1], [-0.22, 0.32 + dy, zR - 0.1], 0.042, 0xd8dade, CHROME, 10); }
    } else if (S.style !== 'scooter') {
        tube([-0.1, eng[1] + 0.1, eng[2] + 0.22], [-0.12, eng[1] - 0.16, eng[2] + 0.1], 0.026, 0x8a7a5a, ALU);
        tube([-0.12, eng[1] - 0.16, eng[2] + 0.1], [-0.15, eng[1] - 0.12, pivot[2]], 0.028, 0x8a7a5a, ALU);
        const up = S.style === 'sport' ? 0.22 : S.style === 'dirt' || S.style === 'adventure' ? 0.36 : 0.1;
        tube([-0.15, eng[1] - 0.12, pivot[2]], [-0.19, eng[1] + up, zR + 0.08], 0.055, S.style === 'sport' ? 0x2a2a2c : 0xc8ccd0, S.style === 'sport' ? [0, 0.35, 0.8, 0] : CHROME, 10);
    } else tube([-0.16, 0.24, zR + 0.4], [-0.18, 0.26, zR - 0.1], 0.045, 0x2a2a2c, [0, 0.4, 0.7, 0], 8);
    const geometry = merge(p.filter((g) => g.attributes.position.count > 0));
    const out = {
        geometry, spec: S,
        front: { z: zF, r: S.rF, w: S.wF }, rear: { z: zR, r: S.rR, w: S.wR },
        seat: { x: 0, y: S.seatH, z: S.seatZ }, bars: [S.barW + 0.04, S.barY, S.barZ], pegs: [0.17, S.pegY + 0.02, S.pegZ], bike: true, lean: S.lean,
        rim: S.rim, rimColor: S.rimColor ?? (S.style === 'cruiser' ? 0xc8ccd0 : 0x1c1c1e),
    };
    cache.set(name, out);
    return out;
}
