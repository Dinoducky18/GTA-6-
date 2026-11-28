// Makes a glb that Blender exported smaller: positions as 16-bit integers (KHR_mesh_quantization,
// the node's scale turns them back into decimetres), normals as bytes, texture coordinates as
// 16-bit, and the custom fitting attributes as 16-bit (_REFS whole numbers, _BARY 0..1, _OFF
// -1..1 times the mesh's extras.offScale). three.js's GLTFLoader reads such a file as it is; the
// game reads it in web/src/game/humanpack.js.
//   node web/tools/blender/people/quantize_glb.mjs web/models/people/shoes.glb
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
const jlen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
const binStart = 20 + jlen + 8;
const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jlen));
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const read = (ai) => {
    const a = json.accessors[ai], bv = json.bufferViews[a.bufferView], T = COMP[a.componentType], n = a.count * SIZE[a.type];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + n * T.BYTES_PER_ELEMENT));
};
const parts = [];
let at = 0;
const views = [], accessors = [];
const addView = (arr, target) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    views.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target ? { target } : {}) });
    parts.push(b); at += b.length;
    const pad = (4 - (at & 3)) & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; }
    return views.length - 1;
};
const addAcc = (arr, type, ct, extra = {}, target = 34962) => { accessors.push({ bufferView: addView(arr, target), componentType: ct, count: arr.length / SIZE[type], type, ...extra }); return accessors.length - 1; };
const q16 = (v, s) => Math.max(-32767, Math.min(32767, Math.round(v / s * 32767)));
// keep the images as they are
for (const im of json.images || []) {
    const bv = json.bufferViews[im.bufferView];
    im.bufferView = addView(new Uint8Array(bin.buffer, bin.byteOffset + (bv.byteOffset || 0), bv.byteLength));
}
for (const mesh of json.meshes) {
    const node = json.nodes.find((n) => n.mesh === json.meshes.indexOf(mesh));
    for (const p of mesh.primitives) {
        const A = p.attributes, out = {};
        const pos = read(A.POSITION);
        let S = 0; for (const v of pos) S = Math.max(S, Math.abs(v));
        S = Math.ceil(S * 100) / 100;
        const P = new Int16Array(pos.length); for (let i = 0; i < pos.length; i++) P[i] = q16(pos[i], S);
        // (min/max of the quantised values, as the specification wants for POSITION)
        const mn = [32767, 32767, 32767], mx = [-32767, -32767, -32767];
        for (let i = 0; i < P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
        out.POSITION = addAcc(P, 'VEC3', 5122, { normalized: true, min: mn, max: mx });
        node.scale = [S, S, S];
        if (A.NORMAL !== undefined) {
            const nr = read(A.NORMAL), N = new Int8Array(Math.ceil(nr.length / 3) * 4);
            for (let i = 0, j = 0; i < nr.length; i += 3, j += 4) for (let k = 0; k < 3; k++) N[j + k] = Math.round(nr[i + k] * 127);
            accessors.push({ bufferView: addView(N, 34962), componentType: 5120, count: nr.length / 3, type: 'VEC3', normalized: true });
            views[views.length - 1].byteStride = 4;
            out.NORMAL = accessors.length - 1;
        }
        const uv = read(A.TEXCOORD_0), U = new Uint16Array(uv.length);
        for (let i = 0; i < uv.length; i++) U[i] = Math.max(0, Math.min(65535, Math.round(uv[i] * 65535)));
        out.TEXCOORD_0 = addAcc(U, 'VEC2', 5123, { normalized: true });
        if (A._REFS !== undefined) {
            const r = read(A._REFS); out._REFS = addAcc(Uint16Array.from(r, (v) => Math.round(v)), 'VEC3', 5123);
            const b = read(A._BARY); out._BARY = addAcc(Uint16Array.from(b, (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)))), 'VEC3', 5123, { normalized: true });
            const o = read(A._OFF); let os = 0; for (const v of o) os = Math.max(os, Math.abs(v)); os = Math.ceil(os * 1000) / 1000 || 1;
            out._OFF = addAcc(Int16Array.from(o, (v) => q16(v, os)), 'VEC3', 5122, { normalized: true });
            mesh.extras = { ...(mesh.extras || {}), offScale: os };
        }
        const idx = read(p.indices);
        p.indices = addAcc(idx.length && Math.max(...idx) < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx), 'SCALAR', idx.length && Math.max(...idx) < 65536 ? 5123 : 5125, {}, 34963);
        p.attributes = out;
    }
}
json.bufferViews = views; json.accessors = accessors;
json.buffers = [{ byteLength: at }];
json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'KHR_mesh_quantization'])];
json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'KHR_mesh_quantization'])];
const jb = Buffer.from(JSON.stringify(json), 'utf8'), jpad = Buffer.alloc((4 - (jb.length & 3)) & 3, 0x20);
const bb = Buffer.concat(parts);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jb.length + jpad.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(bb.length, 0); bh.writeUInt32LE(0x004e4942, 4);
const outBuf = Buffer.concat([head, jh, jb, jpad, bh, bb]);
outBuf.writeUInt32LE(outBuf.length, 8);
fs.writeFileSync(file, outBuf);
console.log(`${file}: ${buf.length} -> ${outBuf.length} bytes`);
