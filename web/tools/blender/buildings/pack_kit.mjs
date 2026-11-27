// Makes the building kit's .glb small: colours and material numbers as 8-bit numbers,
// normals as 8-bit numbers (glTF's KHR_mesh_quantization, which three.js's GLTFLoader
// reads), indices as 16-bit numbers. Positions stay 32-bit floats. Run after make_kit.py:
//   node web/tools/blender/buildings/pack_kit.mjs [in.glb] [out.glb]
// (both default to web/models/buildings/kit.glb).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const def = path.join(here, '..', '..', '..', 'models', 'buildings', 'kit.glb');
const inFile = process.argv[2] || def, outFile = process.argv[3] || inFile;
const buf = fs.readFileSync(inFile);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb');
let off = 12, json = null, bin = null;
while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
}
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function read(ai) {
    const a = json.accessors[ai], bv = json.bufferViews[a.bufferView], n = SIZE[a.type], T = CT[a.componentType];
    const stride = bv.byteStride || n * T.BYTES_PER_ELEMENT, base = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Float64Array(a.count * n);
    const dv = new DataView(bin.buffer, bin.byteOffset);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
        const o = base + i * stride + k * T.BYTES_PER_ELEMENT;
        out[i * n + k] = T === Float32Array ? dv.getFloat32(o, true) : T === Uint16Array ? dv.getUint16(o, true) : T === Uint32Array ? dv.getUint32(o, true) : T === Uint8Array ? dv.getUint8(o) : T === Int8Array ? dv.getInt8(o) : dv.getInt16(o, true);
    }
    return { data: out, count: a.count, n, min: a.min, max: a.max };
}
const parts = [];
let size = 0;
const views = [], accs = [];
function push(typed, target, n, ctype, count, extra = {}) {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (size % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); size += pad; }
    const stride = n === 3 && typed.BYTES_PER_ELEMENT === 1 ? 4 : undefined;
    let b = bytes;
    if (stride) {
        // 8-bit vec3: padded to 4 bytes a vertex (glTF wants vertex strides in fours)
        b = Buffer.alloc(count * 4);
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) b[i * 4 + k] = bytes[i * 3 + k];
    }
    views.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...(target ? { target } : {}), ...(stride ? { byteStride: 4 } : {}) });
    parts.push(b); size += b.length;
    accs.push({ bufferView: views.length - 1, componentType: ctype, count, type: ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][n], ...extra });
    return accs.length - 1;
}
const memo = new Map();
const posXf = new Map();      // mesh -> the translation and scale its positions need
for (const m of json.meshes) for (const p of m.primitives) {
    const attrs = {};
    // (POSITION first: the normals are stored for its scale)
    const order = Object.entries(p.attributes).sort((a, b) => (a[0] === 'POSITION' ? -1 : b[0] === 'POSITION' ? 1 : 0));
    for (const [name, ai] of order) {
        const key = name + ':' + ai;
        if (memo.has(key)) { attrs[name] = memo.get(key); continue; }
        const r = read(ai);
        let id;
        if (name === 'POSITION') {
            // 16-bit numbers over the piece's own bounds; the node's translation and scale put it back
            const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
            for (let i = 0; i < r.count; i++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], r.data[i * 3 + k]); max[k] = Math.max(max[k], r.data[i * 3 + k]); }
            const c = [0, 1, 2].map((k) => (min[k] + max[k]) / 2), h = [0, 1, 2].map((k) => Math.max(1e-4, (max[k] - min[k]) / 2));
            const q = new Int16Array(r.count * 4);
            for (let i = 0; i < r.count; i++) for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round((r.data[i * 3 + k] - c[k]) / h[k] * 32767);
            id = push(q, 34962, 4, 5122, r.count, { normalized: true, min: [-32767, -32767, -32767], max: [32767, 32767, 32767] });
            accs[id].type = 'VEC3';
            views[accs[id].bufferView].byteStride = 8;
            posXf.set(m, { c, h });
        } else if (name === 'NORMAL') {
            // stored as they must be before the node's scale (the normal matrix divides by it): times the scale, of length one
            const t = posXf.get(m), h = t ? t.h : [1, 1, 1];
            const q = new Int8Array(r.count * 3);
            for (let i = 0; i < r.count; i++) {
                const x = r.data[i * 3] * h[0], y = r.data[i * 3 + 1] * h[1], z = r.data[i * 3 + 2] * h[2], l = Math.hypot(x, y, z) || 1;
                q[i * 3] = Math.round(x / l * 127); q[i * 3 + 1] = Math.round(y / l * 127); q[i * 3 + 2] = Math.round(z / l * 127);
            }
            id = push(q, 34962, 3, 5120, r.count, { normalized: true });
        } else if (name.startsWith('COLOR_')) {
            const q = new Uint8Array(r.count * r.n);
            for (let i = 0; i < r.count * r.n; i++) q[i] = Math.max(0, Math.min(255, Math.round(r.data[i] * 255)));
            id = push(q, 34962, r.n, 5121, r.count, { normalized: true });
        } else continue;        // (no texture coordinates are used)
        attrs[name] = id; memo.set(key, id);
    }
    p.attributes = attrs;
    if (p.indices !== undefined) {
        const r = read(p.indices);
        const big = r.count && Math.max(...r.data) > 65535;
        p.indices = push(big ? new Uint32Array(r.data) : new Uint16Array(r.data), 34963, 1, big ? 5125 : 5123, r.count);
    }
}
// the nodes of each mesh carry the translation and scale of its 16-bit positions (one primitive a mesh, one node a mesh, no transform before)
for (const node of json.nodes || []) {
    if (node.mesh === undefined) continue;
    const t = posXf.get(json.meshes[node.mesh]);
    if (!t) continue;
    if (node.matrix || node.rotation || (node.scale && node.scale.some((v) => v !== 1)) || (node.translation && node.translation.some((v) => v !== 0))) throw new Error(`node ${node.name} has its own transform: not handled`);
    node.translation = t.c; node.scale = t.h.map((v) => v / 32767 * 32767);
}
json.accessors = accs; json.bufferViews = views;
json.buffers = [{ byteLength: size }];
json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'KHR_mesh_quantization'])];
json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'KHR_mesh_quantization'])];
const binBuf = Buffer.concat(parts, size);
let js = Buffer.from(JSON.stringify(json), 'utf8');
if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
const binPad = binBuf.length % 4 ? Buffer.concat([binBuf, Buffer.alloc(4 - (binBuf.length % 4))]) : binBuf;
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
fs.writeFileSync(outFile, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(binPad.length, 0x004e4942), binPad]));
console.log(`${path.basename(outFile)}: ${buf.length} -> ${fs.statSync(outFile).size} bytes`);
