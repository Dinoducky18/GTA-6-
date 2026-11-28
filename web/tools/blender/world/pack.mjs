// Makes a .glb written by Blender small for embedding: positions as 16-bit integers
// (KHR_mesh_quantization, the node's translation and scale give the metres back),
// normals as 8-bit, the baked occlusion colour as 8-bit RGB, indices as they are.
// Nothing else changes (names, materials, extras).
//
//   node web/tools/blender/world/pack.mjs in.glb out.glb

import fs from 'node:fs';

const [, , inFile, outFile] = process.argv;
if (!inFile || !outFile) { console.error('usage: node pack.mjs in.glb out.glb'); process.exit(2); }
const src = fs.readFileSync(inFile);
const jlen = src.readUInt32LE(12);
const json = JSON.parse(src.subarray(20, 20 + jlen).toString('utf8'));
const binStart = 20 + jlen + 8;
const bin = src.subarray(binStart, binStart + src.readUInt32LE(20 + jlen));
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function read(i) {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = COMP[a.componentType], n = N[a.type];
    const off = (v.byteOffset || 0) + (a.byteOffset || 0);
    const stride = v.byteStride || n * T.BYTES_PER_ELEMENT;
    const out = new Float32Array(a.count * n);
    const dv = new DataView(bin.buffer, bin.byteOffset);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
        const o = off + k * stride + c * T.BYTES_PER_ELEMENT;
        let x;
        switch (a.componentType) {
            case 5126: x = dv.getFloat32(o, true); break;
            case 5123: x = dv.getUint16(o, true); if (a.normalized) x /= 65535; break;
            case 5121: x = dv.getUint8(o); if (a.normalized) x /= 255; break;
            case 5125: x = dv.getUint32(o, true); break;
            default: throw new Error('component ' + a.componentType);
        }
        out[k * n + c] = x;
    }
    return out;
}

const chunks = [];
let length = 0;
const views = [], accessors = [];
function addView(typed, target) {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (length % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(bytes); length += bytes.length;
    return views.length - 1;
}
function addAccessor(def, typed, target) {
    accessors.push({ ...def, bufferView: addView(typed, target) });
    return accessors.length - 1;
}

for (const mesh of json.meshes) {
    const prims = mesh.primitives.map((p) => ({ p, pos: read(p.attributes.POSITION), nor: p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null, col: p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null, colN: p.attributes.COLOR_0 !== undefined ? N[json.accessors[p.attributes.COLOR_0].type] : 0, idx: read(p.indices) }));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const { pos } of prims) for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
    const c = lo.map((l, k) => (l + hi[k]) / 2), h = lo.map((l, k) => Math.max(1e-4, (hi[k] - l) / 2));
    mesh._dequant = { translation: c, scale: h };
    mesh.primitives = prims.map(({ p, pos, nor, col, colN, idx }) => {
        const n = pos.length / 3;
        const q = new Int16Array(n * 4);          // (4 per vertex: attribute alignment)
        const qmin = [32767, 32767, 32767], qmax = [-32767, -32767, -32767];
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
            const v = Math.max(-32767, Math.min(32767, Math.round((pos[i * 3 + k] - c[k]) / h[k] * 32767)));
            q[i * 4 + k] = v; qmin[k] = Math.min(qmin[k], v / 32767); qmax[k] = Math.max(qmax[k], v / 32767);
        }
        const attributes = {};
        attributes.POSITION = addAccessor({ componentType: 5122, normalized: true, count: n, type: 'VEC3', min: qmin, max: qmax, byteStride: undefined }, q, 34962);
        views[views.length - 1].byteStride = 8;
        if (nor) {
            const qn = new Int8Array(n * 4);
            for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) qn[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, nor[i * 3 + k])) * 127);
            attributes.NORMAL = addAccessor({ componentType: 5120, normalized: true, count: n, type: 'VEC3' }, qn, 34962);
            views[views.length - 1].byteStride = 4;
        }
        if (col) {
            const qc = new Uint8Array(n * 4);
            for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) qc[i * 4 + k] = Math.round(Math.max(0, Math.min(1, col[i * colN + k])) * 255); qc[i * 4 + 3] = 255; }
            attributes.COLOR_0 = addAccessor({ componentType: 5121, normalized: true, count: n, type: 'VEC4' }, qc, 34962);
            views[views.length - 1].byteStride = 4;
        }
        const ii = n < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx);
        const indices = addAccessor({ componentType: n < 65536 ? 5123 : 5125, count: ii.length, type: 'SCALAR' }, ii, 34963);
        const out = { attributes, indices, mode: p.mode ?? 4 };
        if (p.material !== undefined) out.material = p.material;
        return out;
    });
}
for (const a of accessors) delete a.byteStride;
for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    const d = json.meshes[node.mesh]._dequant;
    if (node.matrix || node.rotation || (node.scale && node.scale.some((s) => s !== 1))) throw new Error(`node ${node.name}: transforms must be applied before export`);
    const t = node.translation || [0, 0, 0];
    node.translation = d.translation.map((v, k) => v + t[k]);
    node.scale = d.scale;
}
for (const m of json.meshes) delete m._dequant;
json.accessors = accessors;
json.bufferViews = views;
json.buffers = [{ byteLength: length }];
json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'KHR_mesh_quantization'])];
json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'KHR_mesh_quantization'])];
delete json.images; delete json.textures; delete json.samplers;

const jbuf = Buffer.from(JSON.stringify(json));
const jpad = Buffer.alloc((4 - (jbuf.length % 4)) % 4, 0x20);
const bbuf = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
const bpad = Buffer.alloc((4 - (bbuf.length % 4)) % 4);
const total = 12 + 8 + jbuf.length + jpad.length + 8 + bbuf.length + bpad.length;
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jbuf.length + jpad.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(bbuf.length + bpad.length, 0); bh.writeUInt32LE(0x004E4942, 4);
fs.writeFileSync(outFile, Buffer.concat([head, jh, jbuf, jpad, bh, bbuf, bpad]));
console.log(`${outFile}: ${(src.length / 1024).toFixed(0)} KB -> ${(total / 1024).toFixed(0)} KB`);
