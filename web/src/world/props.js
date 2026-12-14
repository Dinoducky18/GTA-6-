// Street furniture and trees, built from primitives. Local +Z faces the road.

import * as THREE from 'three';
import { part, merge, box, cyl, BOX } from '../core/geom.js';
import { PROP, TREE } from './lots.js';
import { Rng } from '../core/rng.js';
import { worldGeometry, worldExtras, worldLod } from './worldmodels.js';

const MET = [0, 0.45, 0.8, 0];
const PAINTED = [0, 0.5, 0.3, 0];
const ROUGH = [0, 0.9, 0, 0];
const GLOW = [0, 0.4, 0, 1.0];
const TINT = [1, 0.7, 0, 0];

// The kinds of street furniture that have a model made in Blender (world/worldmodels.js);
// without the models (a build that has none, the node tests) the box shapes below stay.
const MODEL_OF = {
    [PROP.LAMP]: 'lamp', [PROP.TLIGHT]: 'tlight', [PROP.BUSSTOP]: 'busstop', [PROP.PHONE]: 'phone', [PROP.BOLLARD]: 'bollard',
    [PROP.CONE]: 'cone', [PROP.BARRIER]: 'barrier', [PROP.MAILBOX]: 'mailbox', [PROP.HYDRANT]: 'hydrant', [PROP.BIN]: 'bin',
    [PROP.BENCH]: 'bench', [PROP.BILLBOARD]: 'billboard', [PROP.WINDSOCK]: 'windsock', [PROP.RLIGHT]: 'rlight',
};

export function propGeometry(type) {
    const model = MODEL_OF[type] && worldGeometry(MODEL_OF[type]);
    if (model) return model;
    const p = [];
    switch (type) {
        case PROP.LAMP: {
            p.push(cyl(0.12, 0.5, 0x3a3d40, 0, 0.25, 0, MET, 6));
            p.push(cyl(0.085, 7.6, 0x4a4e52, 0, 3.8, 0, MET, 6, 0, 0, 0, 0.06));
            p.push(box(0.08, 0.08, 2.0, 0x4a4e52, 0, 7.55, 1.0, MET));
            p.push(box(0.36, 0.16, 0.7, 0x3a3d40, 0, 7.5, 1.95, MET));
            p.push(box(0.3, 0.04, 0.6, 0xfff1c8, 0, 7.4, 1.95, GLOW));
            break;
        }
        case PROP.BENCH: {
            for (let k = 0; k < 3; k++) p.push(box(1.8, 0.04, 0.12, 0x8a5a32, 0, 0.45, -0.12 + k * 0.14, ROUGH));
            for (let k = 0; k < 2; k++) p.push(box(1.8, 0.12, 0.04, 0x8a5a32, 0, 0.62 + k * 0.16, -0.22, ROUGH, -0.15));
            for (const sx of [-0.8, 0.8]) { p.push(box(0.06, 0.45, 0.4, 0x2a2c2e, sx, 0.22, 0, MET)); p.push(box(0.06, 0.4, 0.05, 0x2a2c2e, sx, 0.65, -0.22, MET)); }
            break;
        }
        case PROP.BIN: {
            p.push(cyl(0.3, 0.85, 0x2f4a36, 0, 0.43, 0, PAINTED, 12));
            p.push(cyl(0.32, 0.08, 0x23382a, 0, 0.88, 0, PAINTED, 12));
            break;
        }
        case PROP.HYDRANT: {
            p.push(cyl(0.14, 0.6, 0xc0261f, 0, 0.3, 0, PAINTED, 10));
            p.push(cyl(0.17, 0.08, 0xc0261f, 0, 0.62, 0, PAINTED, 10));
            p.push(part(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xc0261f, 0, 0.64, 0, 0, 0, 0, PAINTED));
            p.push(cyl(0.06, 0.4, 0xd8d8d8, 0, 0.42, 0, MET, 8, 0, 0, Math.PI / 2));
            p.push(cyl(0.18, 0.06, 0xc0261f, 0, 0.03, 0, PAINTED, 10));
            break;
        }
        case PROP.BUSSTOP: {
            p.push(box(3.4, 0.08, 1.4, 0x2a3c55, 0, 2.5, 0, MET));
            for (const sx of [-1.6, 1.6]) p.push(box(0.08, 2.5, 0.08, 0x3a3d40, sx, 1.25, -0.6, MET));
            p.push(box(3.2, 2.0, 0.04, 0x9fc4d8, 0, 1.4, -0.65, [0, 0.05, 0.6, 0]));
            p.push(box(1.1, 1.8, 0.1, 0xf0f0f0, 1.1, 1.3, -0.62, [0, 0.4, 0, 0.6]));
            p.push(box(2.0, 0.06, 0.4, 0x6a6e72, -0.4, 0.5, -0.4, MET));
            p.push(box(0.6, 0.06, 0.06, 0xffc837, -1.5, 2.6, 0.7, PAINTED));
            break;
        }
        case PROP.MAILBOX: {
            p.push(box(0.5, 0.9, 0.45, 0x1f4f9f, 0, 0.75, 0, PAINTED));
            p.push(part(new THREE.CylinderGeometry(0.25, 0.25, 0.45, 12, 1, false, 0, Math.PI), 0x1f4f9f, 0, 1.2, 0, Math.PI / 2, 0, Math.PI / 2, PAINTED));
            for (const sx of [-0.2, 0.2]) p.push(box(0.06, 0.3, 0.06, 0x222222, sx, 0.15, 0, MET));
            break;
        }
        case PROP.UMBRELLA: {
            p.push(cyl(0.03, 2.4, 0xdddddd, 0, 1.2, 0, MET, 6));
            p.push(part(new THREE.ConeGeometry(1.4, 0.5, 10, 1, true), 0xffffff, 0, 2.3, 0, 0, 0, 0, TINT));
            p.push(part(new THREE.ConeGeometry(1.4, 0.5, 10, 1, true), 0xffffff, 0, 2.29, 0, Math.PI, 0, 0, TINT));
            p.push(box(0.7, 0.03, 1.8, 0xffffff, 1.0, 0.03, 0.4, TINT));
            break;
        }
        case PROP.LIFEGUARD: {
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.15, 2.2, 0.15, 0xe8e2d4, sx, 1.1, sz, ROUGH));
            p.push(box(2.6, 0.15, 2.6, 0xd8d0c0, 0, 2.25, 0, ROUGH));
            p.push(box(2.4, 1.6, 2.4, 0xe24a3a, 0, 3.1, 0, PAINTED));
            p.push(box(2.0, 0.9, 0.05, 0x3a5060, 0, 3.4, 1.22, [0, 0.1, 0.4, 0]));
            p.push(part(new THREE.ConeGeometry(2.1, 0.9, 4), 0xf2f2f2, 0, 4.35, 0, 0, Math.PI / 4, 0, ROUGH));
            p.push(box(1.0, 0.08, 3.0, 0xd8d0c0, 0, 1.1, 2.2, ROUGH, 0.75));
            break;
        }
        case PROP.BOLLARD: {
            p.push(cyl(0.08, 0.9, 0x7a5a3a, 0, 0.45, 0, ROUGH, 6));
            p.push(box(0.1, 0.12, 0.02, 0xffffff, 0, 0.75, 0.08, [0, 0.2, 0.5, 0.4]));
            break;
        }
        case PROP.CONE: {
            p.push(part(new THREE.ConeGeometry(0.2, 0.7, 10), 0xff6a1a, 0, 0.35, 0, 0, 0, 0, PAINTED));
            p.push(box(0.42, 0.04, 0.42, 0x222222, 0, 0.02, 0, ROUGH));
            break;
        }
        case PROP.BARRIER: {
            p.push(box(2.0, 0.25, 0.08, 0xf2f2f2, 0, 0.9, 0, PAINTED));
            p.push(box(2.0, 0.25, 0.09, 0xd8261f, 0, 0.6, 0, PAINTED));
            for (const sx of [-0.9, 0.9]) p.push(box(0.08, 1.0, 0.5, 0x555555, sx, 0.5, 0, MET));
            break;
        }
        case PROP.TLIGHT: {
            p.push(cyl(0.11, 6.2, 0x2a2d30, 0, 3.1, 0, MET, 10));
            p.push(box(0.1, 0.1, 4.2, 0x2a2d30, 0, 5.9, 2.1, MET));
            p.push(box(0.36, 1.0, 0.3, 0x1c1d1f, 0, 5.4, 4.0, MET));
            p.push(box(0.5, 1.15, 0.04, 0xffc837, 0, 5.4, 3.84, PAINTED));
            p.push(box(0.32, 0.9, 0.26, 0x1c1d1f, 0, 2.9, 0.22, MET));
            break;
        }
        case PROP.BILLBOARD: {
            for (const sx of [-3, 3]) p.push(box(0.3, 6.0, 0.3, 0x5a5e62, sx, 3.0, 0, MET));
            p.push(box(9.6, 3.8, 0.4, 0x3a3d40, 0, 7.5, 0.0, MET));
            p.push(box(9.2, 0.15, 0.8, 0x4a4e52, 0, 5.5, 0.3, MET));
            break;
        }
        case PROP.TURBINE: {
            // a wind turbine's rotor: the hub and three blades in the plane facing +Z
            p.push(part(new THREE.SphereGeometry(1.3, 12, 8), 0xf2f2f0, 0, 0, 0.6, 0, 0, 0, PAINTED));
            for (let k = 0; k < 3; k++) {
                const a = k * Math.PI * 2 / 3;
                p.push(box(1.6, 36, 0.35, 0xf4f4f2, Math.sin(a) * 18.6, Math.cos(a) * 18.6, 0.6, PAINTED, 0, 0, -a));
            }
            break;
        }
        case PROP.WINDSOCK: {
            p.push(cyl(0.06, 6.0, 0xd8d8d8, 0, 3.0, 0, MET, 6));
            p.push(part(new THREE.ConeGeometry(0.32, 2.6, 8, 1, true), 0xff6a1a, 1.6, 5.9, 0, 0, 0, Math.PI / 2, PAINTED));
            break;
        }
        case PROP.RLIGHT: {
            p.push(cyl(0.03, 0.32, 0x6a6e72, 0, 0.16, 0, MET, 5));
            p.push(part(new THREE.SphereGeometry(0.07, 6, 4), 0xfff1c8, 0, 0.36, 0, 0, 0, 0, GLOW));
            break;
        }
        // ---- (round 20) the roadside of the flat suburbs and the country (world/roadside.js)
        case PROP.UPOLE: {
            // a wooden utility pole: tapered, its cross-arm across the line (local Z), three insulators, a lower arm
            // for the cable, a brace; the wires are the separate WIRE spans
            const WOOD = 0x5b4733, WR = [0, 0.95, 0, 0];
            p.push(cyl(0.16, 10.6, WOOD, 0, 5.3, 0, WR, 7, 0, 0, 0, 0.115));
            p.push(box(0.11, 0.11, 2.3, 0x4e3d2b, 0, 9.62, 0, WR));
            for (const z of [-1.0, 0, 1.0]) p.push(cyl(0.05, 0.2, 0x9aa4a0, 0, 9.78, z, [0, 0.3, 0.1, 0], 6));
            p.push(box(0.06, 0.06, 0.9, 0x6a6e70, 0, 9.3, -0.45, MET, 0.55));
            p.push(box(0.08, 0.08, 0.7, 0x4e3d2b, 0, 6.95, 0, WR));
            p.push(cyl(0.06, 0.12, 0x2a2a2a, 0, 6.85, 0, ROUGH, 6));
            break;
        }
        case PROP.WIRE: return wireGeometry();
        case PROP.HSIGN: {
            // a green highway sign on two posts: white border, lines of white "text" and a route shield, an exit tab
            const G = 0x0d6b3c, W = 0xf2f4ee, SIGNM = [0, 0.55, 0.1, 0.05], POST = [0, 0.5, 0.75, 0];
            for (const sx of [-2.2, 2.2]) p.push(box(0.16, 6.1, 0.16, 0x8e9497, sx, 3.05, -0.12, POST));
            p.push(box(5.9, 2.7, 0.06, W, 0, 4.75, 0, SIGNM));
            p.push(box(5.7, 2.5, 0.08, G, 0, 4.75, 0.01, SIGNM));
            p.push(box(3.3, 0.34, 0.09, W, 0.55, 5.35, 0.02, SIGNM));
            p.push(box(2.5, 0.34, 0.09, W, 0.15, 4.7, 0.02, SIGNM));
            p.push(box(1.6, 0.26, 0.09, W, -0.3, 4.12, 0.02, SIGNM));
            p.push(box(0.8, 0.8, 0.09, W, -2.1, 5.0, 0.02, SIGNM));
            p.push(box(0.62, 0.36, 0.1, 0x1d3f8a, -2.1, 5.1, 0.03, SIGNM));
            p.push(box(1.5, 0.55, 0.08, G, 2.0, 6.35, 0.01, SIGNM));
            p.push(box(1.1, 0.24, 0.09, W, 2.0, 6.35, 0.02, SIGNM));
            p.push(box(5.9, 0.12, 0.3, 0x8e9497, 0, 3.4, -0.18, POST));
            break;
        }
        case PROP.PHONE: {
            p.push(box(0.9, 2.3, 0.9, 0x2a5aa0, 0, 1.15, 0, PAINTED));
            p.push(box(0.7, 1.6, 0.92, 0x9fc4d8, 0, 1.25, 0, [0, 0.05, 0.5, 0]));
            p.push(box(0.95, 0.2, 0.95, 0xf0f0f0, 0, 2.2, 0, [0, 0.4, 0, 0.8]));
            break;
        }
        default: shopProp(type, p);
    }
    return merge(p);
}

// (round 28, world) The shop fronts' street furniture (world/lots.js shopDress). Local +Z faces the road; y from the
// pavement. Plain boxes and cylinders, a few dozen triangles to a few hundred each, one instanced draw per kind.
const ICO = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
function shopProp(type, p) {
    switch (type) {
        case PROP.ASIGN: {
            // an A-frame board: two chalkboards leaning together in wooden frames, a few lines of chalk
            const a = 0.27, ca = Math.cos(a), sa = Math.sin(a);
            for (const sd of [1, -1]) {
                const th = -a * sd, zc = 0.17 * sd, nz = ca * sd, ny = sa;
                p.push(box(0.62, 0.98, 0.035, 0x6b4a2c, 0, 0.49, zc, ROUGH, th));
                p.push(box(0.52, 0.86, 0.04, 0x1b2620, 0, 0.5, zc + nz * 0.004, ROUGH, th));
                for (let k = 0; k < 4; k++) {
                    const dy = 0.3 - k * 0.15, w = [0.4, 0.3, 0.36, 0.22][k];
                    const col = k === 0 ? 0xffd27a : k === 2 ? 0xf4a0a0 : 0xeeeeea;
                    p.push(box(w, 0.05, 0.01, col, (k % 2) * 0.03, 0.5 + dy * ca + ny * 0.025, zc - dy * sa * sd + nz * 0.025, ROUGH, th));
                }
            }
            break;
        }
        case PROP.PLANTER: {
            // a concrete trough with a clipped shrub and a row of flowers
            p.push(box(1.2, 0.5, 0.5, 0x8a857c, 0, 0.25, 0, ROUGH));
            p.push(box(1.12, 0.04, 0.42, 0x3a2a1e, 0, 0.5, 0, ROUGH));
            for (let k = 0; k < 3; k++) p.push(part(ICO(0.26, 1), 0x2f6a32, -0.36 + k * 0.36, 0.72 + (k === 1 ? 0.08 : 0), 0, 0, k, 0, ROUGH, 1, 1.1, 0.8));
            const fl = [0xe8487a, 0xf6d23a, 0xf4f4f0, 0xd8402e];
            for (let k = 0; k < 6; k++) p.push(box(0.09, 0.09, 0.09, fl[k % 4], -0.48 + k * 0.19, 0.6, 0.19, ROUGH));
            break;
        }
        case PROP.NEWSBOX: {
            // two coin-operated newspaper boxes on a bar
            const cols = [0x1d4f9a, 0xc8241c];
            for (let k = 0; k < 2; k++) {
                const x = -0.27 + k * 0.54;
                p.push(box(0.46, 0.62, 0.4, cols[k], x, 0.62, 0, PAINTED));
                p.push(box(0.36, 0.26, 0.02, 0xd8dee4, x, 0.74, 0.205, [0, 0.1, 0.4, 0]));
                p.push(box(0.3, 0.06, 0.01, 0x202020, x, 0.74, 0.218, ROUGH));
                p.push(box(0.46, 0.04, 0.42, 0x202224, x, 0.94, 0, MET));
                p.push(box(0.05, 0.3, 0.05, 0x3a3d40, x, 0.15, 0, MET));
            }
            p.push(box(1.0, 0.04, 0.3, 0x3a3d40, 0, 0.3, 0, MET));
            break;
        }
        case PROP.BIKERACK: {
            // three steel hoops and a bike leaning in one (along the wall)
            for (let k = 0; k < 3; k++) {
                const x = -0.8 + k * 0.8;
                p.push(part(new THREE.TorusGeometry(0.36, 0.025, 4, 10, Math.PI), 0x9aa0a6, x, 0.5, 0, 0, Math.PI / 2, 0, MET));
                for (const dz of [-0.36, 0.36]) p.push(box(0.05, 0.5, 0.05, 0x9aa0a6, x, 0.25, dz, MET));
            }
            const bc = 0x1f6fb2, bx = 0.4;
            for (const dz of [-0.52, 0.52]) {
                p.push(part(new THREE.TorusGeometry(0.33, 0.03, 4, 14), 0x16171a, bx - 0.12, 0.35, dz, 0, Math.PI / 2, 0, ROUGH));
                p.push(cyl(0.02, 0.6, 0xb8bcc0, bx - 0.12, 0.35, dz, MET, 4, Math.PI / 2, 0, 0));
            }
            p.push(box(0.04, 0.04, 1.0, bc, bx - 0.12, 0.62, -0.02, PAINTED, 0.18));
            p.push(box(0.04, 0.04, 0.72, bc, bx - 0.12, 0.47, -0.2, PAINTED, -0.75));
            p.push(box(0.04, 0.5, 0.04, bc, bx - 0.12, 0.6, 0.2, PAINTED, 0.3));
            p.push(box(0.1, 0.04, 0.24, 0x1a1a1a, bx - 0.12, 0.86, 0.28, ROUGH));
            p.push(box(0.5, 0.03, 0.03, 0x2a2a2a, bx - 0.12, 0.95, -0.47, MET));
            p.push(box(0.04, 0.32, 0.04, bc, bx - 0.12, 0.8, -0.45, PAINTED, -0.3));
            break;
        }
        case PROP.CAFESET: {
            // a round bistro table, two chairs and a parasol
            p.push(cyl(0.36, 0.03, 0xe8e4dc, 0, 0.74, 0, PAINTED, 14));
            p.push(cyl(0.03, 0.72, 0x2a2c2e, 0, 0.37, 0, MET, 6));
            p.push(cyl(0.22, 0.03, 0x2a2c2e, 0, 0.02, 0, MET, 10));
            for (const sx of [-0.6, 0.6]) {
                const r = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
                p.push(box(0.4, 0.04, 0.4, 0x2a2c2e, sx, 0.45, 0, MET));
                p.push(box(0.04, 0.42, 0.4, 0x2a2c2e, sx + Math.sign(sx) * 0.19, 0.67, 0, MET));
                for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) p.push(box(0.03, 0.45, 0.03, 0x2a2c2e, sx + dx, 0.225, dz, MET));
                void r;
            }
            p.push(cyl(0.025, 2.2, 0xd8d8d8, 0, 1.1, 0, MET, 5));
            p.push(cyl(1.15, 0.32, 0x1f5a3a, 0, 2.15, 0, ROUGH, 8, 0, 0, 0, 0.04));
            p.push(cyl(1.16, 0.12, 0xf2eee4, 0, 1.95, 0, ROUGH, 8));
            break;
        }
        case PROP.PRODUCE: {
            // a stepped stand of crates: oranges, apples, limes, bananas, flowers in buckets
            p.push(box(1.5, 0.4, 0.8, 0x7a5432, 0, 0.2, 0, ROUGH));
            p.push(box(1.5, 0.35, 0.4, 0x7a5432, 0, 0.57, -0.2, ROUGH));
            const fruit = [0xf08a1a, 0xc8201c, 0x7cc23a, 0xf4d23a, 0xe8487a];
            for (let k = 0; k < 3; k++) {
                p.push(box(0.46, 0.08, 0.36, fruit[k], -0.5 + k * 0.5, 0.44, 0.2, ROUGH));
                p.push(box(0.46, 0.08, 0.36, fruit[(k + 3) % 5], -0.5 + k * 0.5, 0.79, -0.2, ROUGH));
                for (let j = 0; j < 3; j++) p.push(part(ICO(0.06, 0), fruit[k], -0.62 + k * 0.5 + j * 0.12, 0.52, 0.16 + (j % 2) * 0.1, 0, j, 0, ROUGH));
            }
            p.push(box(0.5, 0.25, 0.02, 0xf4f0e6, 0.4, 1.12, -0.38, ROUGH));
            p.push(box(0.03, 0.45, 0.03, 0x5a3a20, 0.4, 0.95, -0.38, ROUGH));
            break;
        }
        case PROP.ICECHEST: {
            // a white ice merchandiser with a blue band and frosted lid
            p.push(box(1.2, 0.95, 0.7, 0xf2f4f6, 0, 0.5, 0, PAINTED));
            p.push(box(1.21, 0.28, 0.71, 0x1e5fb4, 0, 0.62, 0, PAINTED));
            p.push(box(0.5, 0.12, 0.01, 0xf2f4f6, 0, 0.62, 0.356, ROUGH));
            p.push(box(1.16, 0.05, 0.66, 0xcfdde8, 0, 0.99, 0, [0, 0.2, 0.3, 0]));
            p.push(box(1.2, 0.03, 0.7, 0x404448, 0, 0.015, 0, MET));
            break;
        }
        case PROP.BARBERPOLE: {
            // a barber's pole on a wall bracket: red, white and blue bands under a glass cover, chrome caps
            const cols = [0xc8201c, 0xf4f4f0, 0x1d4f9a, 0xf4f4f0];
            for (let k = 0; k < 8; k++) p.push(cyl(0.075, 0.1, cols[k % 4], 0, 1.65 + k * 0.1, 0.16, PAINTED, 10, 0, 0, 0.35));
            p.push(cyl(0.1, 0.1, 0xd0d4d8, 0, 1.55, 0.16, MET, 10));
            p.push(cyl(0.1, 0.1, 0xd0d4d8, 0, 2.5, 0.16, MET, 10));
            p.push(part(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xd0d4d8, 0, 2.55, 0.16, 0, 0, 0, MET));
            p.push(box(0.06, 0.06, 0.16, 0x3a3d40, 0, 1.6, 0.06, MET));
            p.push(box(0.06, 0.06, 0.16, 0x3a3d40, 0, 2.45, 0.06, MET));
            break;
        }
        case PROP.TREEPIT: {
            // (round 30) an iron grate round a street tree: a frame, bars across, the dark soil showing between (flat on the pavement)
            p.push(box(1.3, 0.015, 1.3, 0x2a241e, 0, 0.008, 0, ROUGH));
            for (const [x, z, w, d] of [[0, 0.6, 1.3, 0.1], [0, -0.6, 1.3, 0.1], [0.6, 0, 0.1, 1.1], [-0.6, 0, 0.1, 1.1]]) p.push(box(w, 0.03, d, 0x3c3f42, x, 0.016, z, MET));
            for (let k = -2; k <= 2; k++) if (k !== 0) { p.push(box(0.05, 0.025, 1.1, 0x36393c, k * 0.2, 0.014, 0, MET)); }
            p.push(box(1.1, 0.025, 0.05, 0x36393c, 0, 0.015, 0.32, MET)); p.push(box(1.1, 0.025, 0.05, 0x36393c, 0, 0.015, -0.32, MET));
            break;
        }
        case PROP.METER: {
            // (round 30) a parking meter: a grey post, the head with its window, a coin slot, a dome
            p.push(cyl(0.035, 1.05, 0x5a5e62, 0, 0.525, 0, MET, 6));
            p.push(box(0.2, 0.34, 0.16, 0x3a4048, 0, 1.2, 0, PAINTED));
            p.push(box(0.14, 0.1, 0.01, 0xcfd8dc, 0, 1.27, 0.085, [0, 0.1, 0.3, 0.2]));
            p.push(box(0.03, 0.06, 0.01, 0x15171a, 0.04, 1.13, 0.085, ROUGH));
            p.push(part(new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a4048, 0, 1.37, 0, 0, 0, 0, PAINTED, 1, 0.7, 0.8));
            break;
        }
    }
}

// (round 20) A span of overhead wires from one utility pole to the next: unit length along +Z (the instance is
// scaled to the span's length and sheared to the next pole's height: world/city.js), three conductors on the cross-arm
// and a lower cable, each sagging in a catenary (a parabola is close enough at these spans), each a pair of crossed
// thin ribbons so it reads from any side. y is from the first pole's foot.
function wireGeometry() {
    const SEG = 10, pos = [], nor = [];
    const wires = [[-1.0, 9.86, 0.85], [0, 9.86, 0.8], [1.0, 9.86, 0.85], [0, 6.92, 0.65]];
    const w = 0.024;
    for (const [x0, y0, sag] of wires) {
        for (let i = 0; i < SEG; i++) {
            const t0 = i / SEG, t1 = (i + 1) / SEG;
            const ya = y0 - 4 * sag * t0 * (1 - t0), yb = y0 - 4 * sag * t1 * (1 - t1);
            // a vertical ribbon and a flat one
            for (const [ox, oy, nx, ny] of [[0, w, 1, 0], [w, 0, 0, 1]]) {
                const q = [[x0 - ox, ya - oy, t0], [x0 + ox, ya + oy, t0], [x0 + ox, yb + oy, t1], [x0 - ox, yb - oy, t1]];
                for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(nx * 0.4, 0.9, ny * 0.1); }
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return merge([part(g, 0x1b1c1d, 0, 0, 0, 0, 0, 0, [0, 0.55, 0.35, 0])]);
}

// A bus shelter whose glass has gone (game/glass.js), or null without the models.
export function shelterBareGeometry() { return worldGeometry('busstop_bare'); }

export function smallLampGeometry() {
    const model = worldGeometry('parklamp');
    if (model) return model;
    return merge([
        cyl(0.07, 4.0, 0x2a2c2e, 0, 2.0, 0, MET, 8),
        part(new THREE.SphereGeometry(0.28, 12, 8), 0xfff4d6, 0, 4.2, 0, 0, 0, 0, GLOW),
    ]);
}

// Collision and break-off figures for each prop type.
export const PROP_PHYS = {
    [PROP.LAMP]: { r: 0.18, h: 7.8, breakSpeed: 7, mass: 120, solid: true },
    [PROP.BENCH]: { r: 0.6, h: 0.9, breakSpeed: 1.5, mass: 60 },
    [PROP.BIN]: { r: 0.32, h: 0.9, breakSpeed: 0.8, mass: 15 },
    [PROP.HYDRANT]: { r: 0.2, h: 0.7, breakSpeed: 4, mass: 80, water: true },
    [PROP.BUSSTOP]: { r: 1.3, h: 2.6, breakSpeed: 9, mass: 300 },
    [PROP.MAILBOX]: { r: 0.32, h: 1.4, breakSpeed: 1.5, mass: 40 },
    [PROP.UMBRELLA]: { r: 0.2, h: 2.5, breakSpeed: 0.5, mass: 5 },
    [PROP.LIFEGUARD]: { r: 1.4, h: 4.5, breakSpeed: 99, mass: 2000 },
    [PROP.BOLLARD]: { r: 0.1, h: 0.9, breakSpeed: 1, mass: 10 },
    [PROP.CONE]: { r: 0.2, h: 0.7, breakSpeed: 0.2, mass: 3 },
    [PROP.BARRIER]: { r: 0.6, h: 1.0, breakSpeed: 0.5, mass: 20 },
    [PROP.BILLBOARD]: { r: 0.4, h: 9.5, breakSpeed: 99, mass: 3000 },
    [PROP.PHONE]: { r: 0.5, h: 2.3, breakSpeed: 3, mass: 150 },
    [PROP.TURBINE]: { r: 0.01, h: 0.01, breakSpeed: 99, mass: 9000 },
    [PROP.WINDSOCK]: { r: 0.12, h: 6.2, breakSpeed: 6, mass: 60 },
    [PROP.RLIGHT]: { r: 0.12, h: 0.45, breakSpeed: 0.6, mass: 4 },
    [PROP.UPOLE]: { r: 0.2, h: 10.6, breakSpeed: 14, mass: 700, solid: true },
    // (round 28) the shop fronts' street furniture
    [PROP.ASIGN]: { r: 0.32, h: 1.0, breakSpeed: 0.4, mass: 8 },
    [PROP.PLANTER]: { r: 0.55, h: 0.9, breakSpeed: 6, mass: 350 },
    [PROP.NEWSBOX]: { r: 0.5, h: 1.0, breakSpeed: 1.5, mass: 45 },
    [PROP.BIKERACK]: { r: 0.7, h: 1.0, breakSpeed: 3, mass: 50 },
    [PROP.CAFESET]: { r: 0.8, h: 1.0, breakSpeed: 0.6, mass: 25 },
    [PROP.PRODUCE]: { r: 0.7, h: 1.1, breakSpeed: 0.7, mass: 30 },
    [PROP.ICECHEST]: { r: 0.6, h: 1.0, breakSpeed: 2.5, mass: 90 },
    // (round 30) a parking meter (the tree-pit grate is flat: nothing to hit)
    [PROP.METER]: { r: 0.12, h: 1.45, breakSpeed: 2, mass: 25 },
};

// ---------------------------------------------------------------------- trees
// Near version: trunk with vertex colours, crown of alpha-tested leaf cards whose
// normals point out from the crown centre (soft, round shading).
function cardsOnEllipsoid(rng, n, cx, cy, cz, rx, ry, rz, size, droop = 0) {
    const pos = [], nor = [], uv = [], col = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
        const u = rng.next() * 2 - 1, a = rng.next() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        const dir = new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a));
        const rr = 0.55 + 0.45 * Math.cbrt(rng.next());
        const c = new THREE.Vector3(cx + dir.x * rx * rr, cy + dir.y * ry * rr, cz + dir.z * rz * rr);
        // card plane: random orientation, mostly facing outwards
        const nrm = dir.clone().add(new THREE.Vector3(rng.float(-0.6, 0.6), rng.float(-0.4, 0.6) - droop, rng.float(-0.6, 0.6))).normalize();
        let t1 = new THREE.Vector3().crossVectors(nrm, up);
        if (t1.lengthSq() < 0.01) t1.set(1, 0, 0);
        t1.normalize();
        const t2 = new THREE.Vector3().crossVectors(t1, nrm).normalize();
        const rot = rng.float(0, Math.PI * 2);
        const a1 = t1.clone().multiplyScalar(Math.cos(rot)).add(t2.clone().multiplyScalar(Math.sin(rot)));
        const a2 = new THREE.Vector3().crossVectors(nrm, a1);
        const h = size * rng.float(0.8, 1.2) / 2;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        const shade = 0.75 + 0.25 * (dir.y * 0.5 + 0.5) + rng.float(-0.08, 0.08);
        const idx = [0, 1, 2, 0, 2, 3];
        for (const k of idx) {
            const [sx, sy] = corners[k];
            const p = c.clone().addScaledVector(a1, sx * h).addScaledVector(a2, sy * h);
            pos.push(p.x, p.y, p.z);
            const nn = new THREE.Vector3(p.x - cx, (p.y - cy) * 0.7, p.z - cz).normalize();
            nor.push(nn.x, nn.y, nn.z);
            uv.push(sx * 0.5 + 0.5, sy * 0.5 + 0.5);
            col.push(shade, shade, shade);
        }
    }
    return { pos, nor, uv, col };
}

function toGeom({ pos, nor, uv, col }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return g;
}

function appendAll(a, b) { for (const k of Object.keys(a)) a[k].push(...b[k]); return a; }

// The leaf cards of a tree made in Blender: clumps at the ends of its limbs (the model's
// extras, see web/tools/blender/world/trees.py), as many cards in all as CARDS says for
// the level of detail (the detailed level a little more than the old crowns, the light one
// the same), the lower and inner clumps a little darker.
const CARDS = [{ [TREE.BROAD]: 92, [TREE.PINE]: 90, [TREE.CYPRESS]: 52 }, { [TREE.BROAD]: 78, [TREE.PINE]: 72, [TREE.CYPRESS]: 44 }];
function crownFromClusters(type, cl) {
    const lod = worldLod(), rng = new Rng(100 + type);
    const n = cl.length / 9;
    let weight = 0, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { weight += cl[i * 9 + 7]; y0 = Math.min(y0, cl[i * 9 + 1]); y1 = Math.max(y1, cl[i * 9 + 1]); }
    const total = CARDS[lod][type] || 80;
    const all = { pos: [], nor: [], uv: [], col: [] };
    let carry = 0;
    for (let i = 0; i < n; i++) {
        const c = cl.slice(i * 9, i * 9 + 9);
        const want = c[7] / weight * total + carry, k = Math.max(1, Math.round(want));
        carry = want - k;
        const part = cardsOnEllipsoid(rng, k, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[8]);
        const dark = 0.82 + 0.18 * (y1 > y0 ? (c[1] - y0) / (y1 - y0) : 1);
        for (let j = 0; j < part.col.length; j++) part.col[j] *= dark;
        appendAll(all, part);
    }
    return toGeom(all);
}

export function treeCrownNear(type) {
    const ex = worldExtras(`tree${type}`);
    if (ex && ex.clusters && ex.clusters.length >= 9) return crownFromClusters(type, ex.clusters);
    const rng = new Rng(100 + type);
    if (type === TREE.BROAD) {
        const all = cardsOnEllipsoid(rng, 46, 0, 5.6, 0, 2.9, 2.4, 2.9, 2.3);
        appendAll(all, cardsOnEllipsoid(rng, 16, 1.2, 4.6, 0.6, 1.6, 1.4, 1.6, 1.8));
        appendAll(all, cardsOnEllipsoid(rng, 16, -1.0, 6.4, -0.8, 1.6, 1.4, 1.6, 1.8));
        return toGeom(all);
    }
    if (type === TREE.CYPRESS) return toGeom(cardsOnEllipsoid(rng, 44, 0, 5.2, 0, 1.15, 4.0, 1.15, 1.5));
    // the Everglades (world/everglades/)
    if (type === TREE.MANGROVE) {
        const all = cardsOnEllipsoid(rng, 28, 0, 3.4, 0, 2.5, 1.35, 2.5, 2.0);
        appendAll(all, cardsOnEllipsoid(rng, 8, 1.1, 3.0, -0.8, 1.4, 0.9, 1.4, 1.6));
        return toGeom(all);
    }
    if (type === TREE.BALDCYPRESS) {
        // feathery, open, in tiers up a tall trunk
        const all = { pos: [], nor: [], uv: [], col: [] };
        for (let t = 0; t < 5; t++) {
            const y = 7.4 + t * 1.6, r = 2.3 - t * 0.28;
            appendAll(all, cardsOnEllipsoid(rng, 10, rng.float(-0.4, 0.4), y, rng.float(-0.4, 0.4), r, 0.6, r, 1.5, 0.3));
        }
        return toGeom(all);
    }
    if (type === TREE.LIVEOAK) {
        const all = cardsOnEllipsoid(rng, 56, 0, 5.4, 0, 5.2, 2.0, 4.8, 2.4);
        appendAll(all, cardsOnEllipsoid(rng, 18, 2.6, 4.8, 1.2, 2.4, 1.3, 2.2, 2.0));
        appendAll(all, cardsOnEllipsoid(rng, 18, -2.8, 5.0, -1.0, 2.4, 1.3, 2.2, 2.0));
        return toGeom(all);
    }
    if (type === TREE.PINE) {
        const all = { pos: [], nor: [], uv: [], col: [] };
        for (let t = 0; t < 6; t++) {
            const y = 3.2 + t * 1.55, r = 2.6 * (1 - t / 6.5) + 0.3;
            appendAll(all, cardsOnEllipsoid(rng, 12, 0, y, 0, r, 0.55, r, 1.9 * (1 - t / 9), 0.6));
        }
        return toGeom(all);
    }
    if (type === TREE.SABAL) {
        // a cabbage palm: a round head of short fan fronds every way, the lower ones hanging
        const pos = [], nor = [], uv = [], col = [];
        const top = new THREE.Vector3(0, 7.0, 0);
        for (let f = 0; f < 18; f++) {
            const a = f * 2.399 + rng.float(-0.2, 0.2), el = (f % 3 === 0 ? 0.9 : f % 3 === 1 ? 0.25 : -0.5) + rng.float(-0.2, 0.2);
            const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
            const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.75);
            const len = rng.float(1.8, 2.3);
            const p0 = top, p1 = top.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, -0.35, 0));
            const quad = [[p0, -0.2, 0], [p0, 0.2, 0], [p1, 1, 1], [p1, -1, 1]];
            for (const k of [0, 1, 2, 0, 2, 3]) {
                const [p, sd, v] = quad[k];
                const q = p.clone().addScaledVector(side, sd);
                pos.push(q.x, q.y, q.z); nor.push(dir.x * 0.5, 0.8, dir.z * 0.5); uv.push(sd * 0.5 + 0.5, v); col.push(0.9, 0.95, 0.85);
            }
        }
        return toGeom({ pos, nor, uv, col });
    }
    if (type === TREE.PALM) {
        // fronds: long drooping strips from the crown, made of two quads each
        const pos = [], nor = [], uv = [], col = [];
        const top = new THREE.Vector3(0.6, 8.2, 0);
        for (let f = 0; f < 11; f++) {
            const a = (f / 11) * Math.PI * 2 + rng.float(-0.2, 0.2);
            const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
            const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.55);
            const len = rng.float(3.2, 4.0);
            const pts = [0, 0.5, 1].map((t) => top.clone().addScaledVector(dir, t * len).add(new THREE.Vector3(0, 0.6 * t - 2.2 * t * t, 0)));
            for (let s = 0; s < 2; s++) {
                const p0 = pts[s], p1 = pts[s + 1];
                const quad = [[p0, -1, s / 2], [p0, 1, s / 2], [p1, 1, (s + 1) / 2], [p1, -1, (s + 1) / 2]];
                for (const k of [0, 1, 2, 0, 2, 3]) {
                    const [p, sd, v] = quad[k];
                    const q = p.clone().addScaledVector(side, sd);
                    pos.push(q.x, q.y, q.z); nor.push(0, 1, 0); uv.push(sd * 0.5 + 0.5, v); col.push(1, 1, 1);
                }
            }
        }
        return toGeom({ pos, nor, uv, col });
    }
    return null;
}

export function treeTrunk(type, far = false) {
    if (!far) { const model = worldGeometry(`tree${type}`); if (model) return model; }
    const bark = 0x5a4632, seg = far ? 3 : 8;
    const p = [];
    if (type === TREE.BROAD) {
        p.push(cyl(0.26, 4.6, bark, 0, 2.3, 0, ROUGH, seg, 0, 0, 0, 0.16));
        if (!far) {
            p.push(cyl(0.1, 2.2, bark, 0.6, 4.4, 0.2, ROUGH, 6, 0.2, 0, -0.7, 0.05));
            p.push(cyl(0.1, 2.0, bark, -0.5, 4.6, -0.3, ROUGH, 6, -0.3, 0, 0.6, 0.05));
        }
    } else if (type === TREE.CYPRESS) {
        p.push(cyl(0.2, 2.6, bark, 0, 1.3, 0, ROUGH, seg, 0, 0, 0, 0.14));
    } else if (type === TREE.PINE) {
        p.push(cyl(0.3, 12.5, 0x4e3a2a, 0, 6.25, 0, ROUGH, seg, 0, 0, 0, 0.08));
    } else if (type === TREE.PALM) {
        const n = far ? 3 : 7;
        for (let i = 0; i < n; i++) {
            const t0 = i / n, t1 = (i + 1) / n;
            const x0 = 0.6 * t0 * t0, x1 = 0.6 * t1 * t1;
            const y0 = 8.2 * t0, y1 = 8.2 * t1;
            const len = Math.hypot(x1 - x0, y1 - y0);
            p.push(cyl(0.22 - 0.06 * t0, len, i % 2 ? 0x8a7656 : 0x7a6648, (x0 + x1) / 2, (y0 + y1) / 2, 0, ROUGH, seg, 0, 0, -Math.atan2(x1 - x0, y1 - y0), 0.21 - 0.06 * t1));
        }
        if (far) {
            for (let f = 0; f < 6; f++) {
                const a = f / 6 * Math.PI * 2;
                p.push(box(3.4, 0.05, 0.9, 0x3f7a32, 0.6 + Math.cos(a) * 1.5, 7.9, Math.sin(a) * 1.5, ROUGH, 0, -a, -0.45));
            }
        }
    } else if (type === TREE.MANGROVE) {
        // red mangrove: a short trunk standing on arching stilt roots
        p.push(cyl(0.16, 2.2, 0x4a3a2c, 0, 2.5, 0, ROUGH, seg, 0, 0, 0, 0.11));
        const n = far ? 3 : 6;
        for (let k = 0; k < n; k++) {
            const a = k / n * Math.PI * 2 + 0.3, R = 1.5 + 0.5 * ((k * 7) % 3) / 2;
            const ca = Math.cos(a), sa = Math.sin(a);
            // up and out from the trunk, then down into the mud
            const x1 = ca * R * 0.55, z1 = sa * R * 0.55, y1 = 1.9, x2 = ca * R, z2 = sa * R;
            const l1 = Math.hypot(x1, 1.9 - 1.4, z1), l2 = Math.hypot(x2 - x1, y1 + 0.2, z2 - z1);
            p.push(part(new THREE.CylinderGeometry(0.05, 0.06, 1, far ? 3 : 4, 1, true), 0x5a4834, x1 / 2, (1.4 + y1) / 2, z1 / 2, 0, -a, -Math.atan2(R * 0.55, 0.5), ROUGH, 1, l1, 1));
            p.push(part(new THREE.CylinderGeometry(0.06, 0.07, 1, far ? 3 : 4, 1, true), 0x5a4834, (x1 + x2) / 2, (y1 - 0.2) / 2, (z1 + z2) / 2, 0, -a, Math.atan2(R * 0.45, y1 + 0.2), ROUGH, 1, l2, 1));
        }
        if (!far) for (let k = 0; k < 2; k++) { const a = k * 3.1; p.push(cyl(0.06, 1.6, 0x4a3a2c, Math.cos(a) * 0.6, 3.3, Math.sin(a) * 0.6, ROUGH, 5, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8)); }
    } else if (type === TREE.BALDCYPRESS) {
        // a flared, fluted base, a tall straight trunk, a few branches; knees round it in the water
        p.push(cyl(0.75, 2.2, 0x6a5a4a, 0, 1.1, 0, ROUGH, seg, 0, 0, 0, 0.32));
        p.push(cyl(0.32, 12.5, 0x7a6a58, 0, 8.4, 0, ROUGH, seg, 0, 0, 0, 0.12));
        if (!far) {
            for (let k = 0; k < 5; k++) { const a = k * 1.3; p.push(cyl(0.07, 2.6, 0x6a5a4a, Math.cos(a) * 1.1, 8 + k * 1.4, Math.sin(a) * 1.1, ROUGH, 5, Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3)); }
            for (let k = 0; k < 9; k++) { const a = k * 2.4 + 0.5, R = 1.4 + (k % 4) * 0.55, hk = 0.85 + (k % 3) * 0.25; p.push(cyl(0.13, hk, 0x7a6450, Math.cos(a) * R, hk / 2 - 0.4, Math.sin(a) * R, ROUGH, 6, 0, 0, 0, 0.04)); }
            mossOn(p, [[1.3, 8.6, 0.4], [-1.0, 9.6, 0.9], [0.4, 10.6, -1.2], [-0.6, 8.0, -0.9], [1.0, 11.4, 1.0], [-1.4, 10.0, 0.2]], 1.6);
        } else p.push(box(1.4, 3.5, 0.05, 0x8d957c, 0.6, 8.6, 0, ROUGH, 0, 0.5, 0));
    } else if (type === TREE.SABAL) {
        const n = far ? 3 : 7;
        for (let i = 0; i < n; i++) p.push(cyl(0.2, 7.0 / n, i % 2 ? 0x7e6e58 : 0x6e604c, 0, 7.0 * (i + 0.5) / n, 0, ROUGH, seg));
        if (far) for (let f = 0; f < 6; f++) { const a = f / 6 * Math.PI * 2; p.push(box(2.2, 0.05, 0.9, 0x4a7034, Math.cos(a) * 1.0, 7.0, Math.sin(a) * 1.0, ROUGH, 0, -a, f % 2 ? 0.4 : -0.3)); }
    } else if (type === TREE.LIVEOAK) {
        // a short thick trunk, great limbs out sideways, grey moss hanging from them
        p.push(cyl(0.5, 3.2, 0x4e4234, 0, 1.6, 0, ROUGH, seg, 0, 0, 0, 0.42));
        const limbs = far ? 2 : 5;
        for (let k = 0; k < limbs; k++) { const a = k / limbs * Math.PI * 2 + 0.4; p.push(cyl(0.24, 4.4, 0x4e4234, Math.cos(a) * 1.8, 3.9, Math.sin(a) * 1.8, ROUGH, far ? 4 : 7, Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15, 0.12)); }
        if (!far) mossOn(p, [[3.0, 4.6, 0.5], [-2.6, 4.8, 1.2], [1.0, 4.9, -2.8], [-1.5, 4.5, -2.2], [2.2, 4.4, 2.4], [-3.6, 4.3, -0.4], [0.2, 5.0, 3.2], [3.6, 4.2, -1.6]], 1.9);
        else p.push(box(4, 2.5, 0.05, 0x8d957c, 0, 3.6, 0, ROUGH, 0, 0.7, 0));
    } else if (type === TREE.CACTUS) {
        const g = 0x4f7a3a;
        p.push(cyl(0.32, 4.2, g, 0, 2.1, 0, ROUGH, 10));
        p.push(part(new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), g, 0, 4.2, 0, 0, 0, 0, ROUGH));
        p.push(cyl(0.2, 1.2, g, 0.6, 1.9, 0, ROUGH, 8, 0, 0, Math.PI / 2));
        p.push(cyl(0.2, 1.6, g, 1.1, 2.7, 0, ROUGH, 8));
        p.push(cyl(0.2, 1.0, g, -0.5, 2.6, 0, ROUGH, 8, 0, 0, Math.PI / 2));
        p.push(cyl(0.2, 1.2, g, -0.95, 3.2, 0, ROUGH, 8));
    }
    return merge(p);
}

// Spanish moss: grey-green strands hanging from branches (thin crossed strips that taper).
function mossOn(p, spots, len) {
    for (const [x, y, z] of spots) {
        for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * 0.28, l = len * (0.7 + 0.25 * ((k + Math.abs(x * 10)) % 3));
            const g = new THREE.PlaneGeometry(0.42, l, 1, 2);
            const pos = g.attributes.position;
            for (let i = 0; i < pos.count; i++) { const t = (pos.getY(i) + l / 2) / l; pos.setX(i, pos.getX(i) * (0.25 + 0.75 * t)); }
            p.push(part(g, k === 1 ? 0x9aa086 : 0x868f74, x + ox, y - l / 2, z, 0, k * 1.05 + x, 0, ROUGH));
        }
    }
}

// Far version of the crown: a single lumpy low-poly solid with vertex colours.
export function treeCrownFar(type) {
    const rng = new Rng(300 + type);
    const lump = (r, cx, cy, cz, sx, sy, sz, color) => {
        const g = new THREE.IcosahedronGeometry(r, 0);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const k = 0.9 + 0.2 * rng.next();
            pos.setXYZ(i, pos.getX(i) * k * sx + cx, pos.getY(i) * k * sy + cy, pos.getZ(i) * k * sz + cz);
        }
        g.computeVertexNormals();
        return part(g, color, 0, 0, 0, 0, 0, 0, ROUGH);
    };
    if (type === TREE.BROAD) return merge([lump(3.0, 0, 5.6, 0, 1, 0.85, 1, 0x47702f)]);
    if (type === TREE.CYPRESS) return merge([lump(1.3, 0, 5.2, 0, 1, 3.4, 1, 0x2f5228)]);
    if (type === TREE.MANGROVE) return merge([lump(2.4, 0, 3.4, 0, 1, 0.6, 1, 0x34582c)]);
    if (type === TREE.BALDCYPRESS) return merge([lump(2.0, 0, 10.4, 0, 1, 1.7, 1, 0x56703a)]);
    if (type === TREE.LIVEOAK) return merge([lump(4.6, 0, 5.4, 0, 1.1, 0.45, 1, 0x3c5a2c)]);
    if (type === TREE.PINE) {
        return merge([
            part(new THREE.ConeGeometry(2.7, 5.0, 6, 1, true), 0x2a4a2a, 0, 5.5, 0, 0, 0, 0, ROUGH),
            part(new THREE.ConeGeometry(1.8, 4.0, 6, 1, true), 0x2e4f2c, 0, 8.6, 0, 0, 0.5, 0, ROUGH),
        ]);
    }
    return null;
}

// Pretty containers for the docks.
export function containerGeometry() {
    const g = BOX.clone();
    g.translate(0, 0.5, 0);
    g.scale(12.2, 2.6, 2.44);
    return g;
}
