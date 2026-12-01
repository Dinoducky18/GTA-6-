// The decoders the build embedded in the page (web/vendor/CODECS.md): the official Basis
// Universal transcoder, Google's Draco decoder and the meshoptimizer decoder. They run in
// one Web Worker made from a Blob (nothing is fetched), started the first time something
// asks for it; a build without compressed assets has no codec blocks and every question
// here answers "no".
//
//   hasCodec('basis' | 'draco' | 'meshopt')
//   transcodeKtx2(bytes, basisFormat, { skipLevels, maxLevels })   -> { width, height, levels: [{ data, width, height }], alpha, uastc }
//   decodeDraco(bytes, { POSITION: id, ... }, { POSITION: 'Float32Array', ... })  -> { index, attributes: { name: { array, itemSize } } }
//   decodeMeshopt(source, count, stride, mode, filter)             -> Uint8Array
//
// The blocks are <script type="application/octet-stream" id="nh-codec-<file>"> (base64),
// listed in <script type="application/json" id="nh-codecs">.

let listed;     // undefined: not looked yet
function list() {
    if (listed !== undefined) return listed;
    listed = {};
    try {
        const el = typeof document !== 'undefined' && document.getElementById('nh-codecs');
        if (el) listed = JSON.parse(el.textContent) || {};
    } catch (e) { listed = {}; }
    return listed;
}
export function hasCodec(name) { return !!list()[name]; }

function blockBytes(file) {
    const el = document.getElementById(`nh-codec-${file}`);
    if (!el) throw new Error(`codec file ${file} is not in this build`);
    const text = el.textContent;
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
    const bin = atob(text), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

// What the worker runs. The vendor scripts are evaluated as they are (each defines one
// global: BASIS, DracoDecoderModule, MeshoptDecoder).
const WORKER = /* js */`
let basis = null, draco = null, meshopt = null;
const TYPES = { Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array };
function dracoType(d, T) { return T === Float32Array ? d.DT_FLOAT32 : T === Int8Array ? d.DT_INT8 : T === Int16Array ? d.DT_INT16 : T === Int32Array ? d.DT_INT32 : T === Uint8Array ? d.DT_UINT8 : T === Uint16Array ? d.DT_UINT16 : d.DT_UINT32; }
self.onmessage = async (e) => {
    const m = e.data;
    try {
        if (m.type === 'init') {
            (0, eval)(m.js);
            if (m.lib === 'basis') { basis = await self.BASIS({ wasmBinary: m.wasm }); basis.initializeBasis(); }
            else if (m.lib === 'draco') draco = await self.DracoDecoderModule({ wasmBinary: m.wasm });
            else if (m.lib === 'meshopt') { meshopt = self.MeshoptDecoder; await meshopt.ready; }
            self.postMessage({ id: m.id });
        } else if (m.type === 'ktx2') {
            const f = new basis.KTX2File(new Uint8Array(m.bytes));
            try {
                if (!f.isValid()) throw new Error('not a KTX2 file the Basis transcoder can read');
                const total = f.getLevels(), alpha = !!f.getHasAlpha(), uastc = !!f.isUASTC();
                const w0 = f.getWidth(), h0 = f.getHeight(), layers = Math.max(1, f.getLayers());
                if (!f.startTranscoding()) throw new Error('the Basis transcoder could not start');
                const first = Math.min(total - 1, m.skipLevels || 0), last = Math.min(total, first + (m.maxLevels || total));
                const levels = [], transfer = [];
                for (let l = first; l < last; l++) {
                    const w = Math.max(1, w0 >> l), h = Math.max(1, h0 >> l);
                    const size = f.getImageTranscodedSizeInBytes(l, 0, 0, m.format);
                    const data = new Uint8Array(size * layers);
                    for (let layer = 0; layer < layers; layer++) {
                        const dst = layers === 1 ? data : new Uint8Array(size);
                        if (!f.transcodeImage(dst, l, layer, 0, m.format, 0, -1, -1)) throw new Error('the Basis transcoder failed at level ' + l);
                        if (layers > 1) data.set(dst, layer * size);
                    }
                    levels.push({ data, width: w, height: h });
                    transfer.push(data.buffer);
                }
                self.postMessage({ id: m.id, result: { width: levels[0].width, height: levels[0].height, layers, levels, alpha, uastc } }, transfer);
            } finally { f.close(); f.delete(); }
        } else if (m.type === 'draco') {
            const decoder = new draco.Decoder(), buffer = new draco.DecoderBuffer();
            let geo = null;
            try {
                buffer.Init(new Int8Array(m.bytes), m.bytes.byteLength);
                const type = decoder.GetEncodedGeometryType(buffer);
                let status;
                if (type === draco.TRIANGULAR_MESH) { geo = new draco.Mesh(); status = decoder.DecodeBufferToMesh(buffer, geo); }
                else if (type === draco.POINT_CLOUD) { geo = new draco.PointCloud(); status = decoder.DecodeBufferToPointCloud(buffer, geo); }
                else throw new Error('Draco: unknown geometry type');
                if (!status.ok() || geo.ptr === 0) throw new Error('Draco: ' + status.error_msg());
                const out = { index: null, attributes: {} }, transfer = [], points = geo.num_points();
                for (const name in m.ids) {
                    const att = decoder.GetAttributeByUniqueId(geo, m.ids[name]);
                    const T = TYPES[m.types[name]] || Float32Array, n = att.num_components(), count = points * n, bytes = count * T.BYTES_PER_ELEMENT;
                    const ptr = draco._malloc(bytes);
                    decoder.GetAttributeDataArrayForAllPoints(geo, att, dracoType(draco, T), bytes, ptr);
                    const array = new T(draco.HEAPF32.buffer, ptr, count).slice();
                    draco._free(ptr);
                    out.attributes[name] = { array, itemSize: n };
                    transfer.push(array.buffer);
                }
                if (type === draco.TRIANGULAR_MESH) {
                    const count = geo.num_faces() * 3, ptr = draco._malloc(count * 4);
                    decoder.GetTrianglesUInt32Array(geo, count * 4, ptr);
                    out.index = new Uint32Array(draco.HEAPF32.buffer, ptr, count).slice();
                    draco._free(ptr);
                    transfer.push(out.index.buffer);
                }
                self.postMessage({ id: m.id, result: out }, transfer);
            } finally { if (geo) draco.destroy(geo); draco.destroy(decoder); draco.destroy(buffer); }
        } else if (m.type === 'meshopt') {
            const target = new Uint8Array(m.count * m.stride);
            meshopt.decodeGltfBuffer(target, m.count, m.stride, new Uint8Array(m.bytes), m.mode, m.filter);
            self.postMessage({ id: m.id, result: target }, [target.buffer]);
        }
    } catch (err) {
        self.postMessage({ id: m.id, error: String(err && err.message || err) });
    }
};`;

const FILES = { basis: ['basis_transcoder.js', 'basis_transcoder.wasm'], draco: ['draco_wasm_wrapper.js', 'draco_decoder.wasm'], meshopt: ['meshopt_decoder.js', null] };
let worker = null, serial = 0;
const pending = new Map(), ready = {};

function post(msg, transfer) {
    if (!worker) {
        const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
        worker = new Worker(url);
        worker.onmessage = (e) => {
            const p = pending.get(e.data.id);
            if (!p) return;
            pending.delete(e.data.id);
            if (e.data.error) p.fail(new Error(e.data.error)); else p.ok(e.data.result);
        };
        worker.onerror = (e) => { for (const p of pending.values()) p.fail(new Error(`codec worker: ${e.message || 'failed'}`)); pending.clear(); };
    }
    return new Promise((ok, fail) => { const id = ++serial; pending.set(id, { ok, fail }); worker.postMessage({ ...msg, id }, transfer || []); });
}

// Starts a decoder in the worker (once).
function use(lib) {
    if (ready[lib]) return ready[lib];
    if (!hasCodec(lib)) return (ready[lib] = Promise.reject(new Error(`this build has no ${lib} decoder`)));
    const [jsFile, wasmFile] = FILES[lib];
    const js = new TextDecoder().decode(blockBytes(jsFile));
    const wasm = wasmFile ? blockBytes(wasmFile).buffer : null;
    return (ready[lib] = post({ type: 'init', lib, js, wasm }, wasm ? [wasm] : []));
}

const buf = (bytes) => (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer.slice(0) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

export async function transcodeKtx2(bytes, format, opts = {}) {
    await use('basis');
    const b = buf(bytes);
    return post({ type: 'ktx2', bytes: b, format, skipLevels: opts.skipLevels || 0, maxLevels: opts.maxLevels || 0 }, [b]);
}
export async function decodeDraco(bytes, ids, types) {
    await use('draco');
    const b = buf(bytes);
    return post({ type: 'draco', bytes: b, ids, types }, [b]);
}
export async function decodeMeshopt(bytes, count, stride, mode = 'ATTRIBUTES', filter = 'NONE') {
    await use('meshopt');
    const b = buf(bytes);
    return post({ type: 'meshopt', bytes: b, count, stride, mode, filter }, [b]);
}

// Stops the worker and frees the decoders (after loading: they are not needed in play).
// (HD edition: kept, the textures and models of the HD pack are transcoded in it while the game runs)
export function closeCodecs() {
    if (typeof window !== 'undefined' && window.__NH_EDITION === 'hd') return;
    if (worker) { worker.terminate(); worker = null; }
    for (const k of Object.keys(ready)) delete ready[k];
    pending.clear();
}
