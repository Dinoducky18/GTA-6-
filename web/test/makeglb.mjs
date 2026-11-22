// Writes a small car-shaped GLB for trying the model-file path (src/vehicles/carglb.js):
// a body (material "body"), a cabin of dark glass, and four wheels named wheel_fl,
// wheel_fr, wheel_rl, wheel_rr. It is deliberately the wrong size (centimetres) and off
// centre, so the loader's scaling and placing are exercised.
//
//   node web/test/makeglb.mjs [out.glb]         default web/test/fixtures/testcar.glb
//
// To see it in the game: copy it to web/assets/cars/<id>.glb, build, open #studio.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(here, 'fixtures', 'testcar.glb');

function box(w, h, d) {
    const p = [], n = [], idx = [];
    const face = (nx, ny, nz, ux, uy, uz, vx, vy, vz) => {
        const b = p.length / 3;
        for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            p.push((nx + ux * s + vx * t) * w / 2, (ny + uy * s + vy * t) * h / 2, (nz + uz * s + vz * t) * d / 2);
            n.push(nx, ny, nz);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    face(1, 0, 0, 0, 0, -1, 0, 1, 0); face(-1, 0, 0, 0, 0, 1, 0, 1, 0);
    face(0, 1, 0, 1, 0, 0, 0, 0, -1); face(0, -1, 0, 1, 0, 0, 0, 0, 1);
    face(0, 0, 1, 1, 0, 0, 0, 1, 0); face(0, 0, -1, -1, 0, 0, 0, 1, 0);
    return { p, n, idx };
}
function wheel(r, w, seg = 20) {
    const p = [], n = [], idx = [];
    for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        p.push(-w / 2, c * r, s * r, w / 2, c * r, s * r); n.push(0, c, s, 0, c, s);
        if (i < seg) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    for (const sx of [-1, 1]) {
        const c0 = p.length / 3;
        p.push(sx * w / 2, 0, 0); n.push(sx, 0, 0);
        for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; p.push(sx * w / 2, Math.cos(a) * r, Math.sin(a) * r); n.push(sx, 0, 0); }
        for (let i = 0; i < seg; i++) idx.push(c0, sx > 0 ? c0 + 1 + i : c0 + 2 + i, sx > 0 ? c0 + 2 + i : c0 + 1 + i);
    }
    return { p, n, idx };
}

const meshes = [box(180, 60, 440), box(150, 50, 200), wheel(33, 22)];
const chunks = [], views = [], accessors = [];
let offset = 0;
const add = (typed, target) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    chunks.push(buf, Buffer.alloc(pad));
    offset += buf.length + pad;
    return views.length - 1;
};
const prims = meshes.map((m) => {
    const pos = new Float32Array(m.p), nor = new Float32Array(m.n), idx = new Uint16Array(m.idx);
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    const a0 = accessors.push({ bufferView: add(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx }) - 1;
    const a1 = accessors.push({ bufferView: add(nor, 34962), componentType: 5126, count: nor.length / 3, type: 'VEC3' }) - 1;
    const a2 = accessors.push({ bufferView: add(idx, 34963), componentType: 5123, count: idx.length, type: 'SCALAR' }) - 1;
    return { attributes: { POSITION: a0, NORMAL: a1 }, indices: a2 };
});
const X = 500, Z = -300;     // off centre on purpose
const node = (name, mesh, x, y, z) => ({ name, mesh, translation: [X + x, y, Z + z] });
const json = {
    asset: { version: '2.0', generator: 'neon-harbor test model' },
    scene: 0, scenes: [{ nodes: [0, 1, 2, 3, 4, 5] }],
    nodes: [node('body_shell', 0, 0, 63, 0), node('cabin', 1, 0, 118, -20), node('wheel_fl', 2, 82, 33, 135), node('wheel_fr', 2, -82, 33, 135), node('wheel_rl', 2, 82, 33, -135), node('wheel_rr', 2, -82, 33, -135)],
    meshes: [{ primitives: [{ ...prims[0], material: 0 }] }, { primitives: [{ ...prims[1], material: 1 }] }, { primitives: [{ ...prims[2], material: 2 }] }],
    materials: [
        { name: 'body', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.1, 0.1, 1], metallicFactor: 0.6, roughnessFactor: 0.3 } },
        { name: 'glass', pbrMetallicRoughness: { baseColorFactor: [0.1, 0.14, 0.18, 0.5], metallicFactor: 0, roughnessFactor: 0.05 }, alphaMode: 'BLEND' },
        { name: 'rubber', pbrMetallicRoughness: { baseColorFactor: [0.05, 0.05, 0.05, 1], metallicFactor: 0, roughnessFactor: 0.9 } },
    ],
    buffers: [{ byteLength: offset }], bufferViews: views, accessors,
};
let jb = Buffer.from(JSON.stringify(json));
jb = Buffer.concat([jb, Buffer.alloc((4 - (jb.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(chunks);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(jb.length, 0); h1.writeUInt32LE(0x4e4f534a, 4);
const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([head, h1, jb, h2, bin]));
console.log(`wrote ${out}: ${12 + 16 + jb.length + bin.length} bytes`);
