// The decoders the build embedded in the page (web/vendor/CODECS.md): the official Basis
// Universal transcoder, Google's Draco decoder and the meshoptimizer decoder. They run in
// one Web Worker made from a Blob (nothing is fetched), started the first time something
// asks for it; a build without compressed assets has no codec blocks and every question
// here answers "no".
//
//   hasCodec('basis' | 'draco' | 'meshopt' | 'basis2')
//   (round 26) 'basis2': Basis Universal 2 (the v2_50 build the Full and HD editions embed for the AI enhancer, which
//   carries a transcoder too). transcodeKtx2 uses it by itself for a KTX2 file the older transcoder cannot read: XUASTC
//   LDR (the rebuilt HD texture pack's format, about half the bytes of UASTC for the same picture).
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
export function hasCodec(name) { const l = list(); return name === 'basis2' ? !!l.aienc : !!l[name]; }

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
let basis = null, basis2 = null, draco = null, meshopt = null;
const TYPES = { Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array };
function dracoType(d, T) { return T === Float32Array ? d.DT_FLOAT32 : T === Int8Array ? d.DT_INT8 : T === Int16Array ? d.DT_INT16 : T === Int32Array ? d.DT_INT32 : T === Uint8Array ? d.DT_UINT8 : T === Uint16Array ? d.DT_UINT16 : d.DT_UINT32; }
self.onmessage = async (e) => {
    const m = e.data;
    try {
        if (m.type === 'init') {
            if (m.lib !== 'basis2') (0, eval)(m.js);
            if (m.lib === 'basis') { basis = await self.BASIS({ wasmBinary: m.wasm }); basis.initializeBasis(); }
            else if (m.lib === 'basis2') { const B1 = self.BASIS; (0, eval)(m.js); basis2 = await self.BASIS({ wasmBinary: m.wasm }); basis2.initializeBasis(); if (B1) self.BASIS = B1; }
            else if (m.lib === 'draco') draco = await self.DracoDecoderModule({ wasmBinary: m.wasm });
            else if (m.lib === 'meshopt') { meshopt = self.MeshoptDecoder; await meshopt.ready; }
            self.postMessage({ id: m.id });
        } else if (m.type === 'ktx2') {
            const B = m.v2 ? basis2 : basis;
            if (!B) throw new Error('no Basis transcoder for this file');
            const f = new B.KTX2File(new Uint8Array(m.bytes));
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

const FILES = { basis: ['basis_transcoder.js', 'basis_transcoder.wasm'], basis2: ['basis_encoder.js', 'basis_encoder.wasm'], draco: ['draco_wasm_wrapper.js', 'draco_decoder.wasm'], meshopt: ['meshopt_decoder.js', null] };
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

// (round 26) Which transcoder a KTX2 file needs: its data format descriptor's colour model (ETC1S 163, UASTC 166: the
// older transcoder reads them; anything else Basis makes, XUASTC LDR among them, needs Basis Universal 2)
export function ktx2NeedsV2(bytes) {
    try {
        const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        if (u8.byteLength < 80) return false;
        const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), off = dv.getUint32(48, true);
        if (off + 12 > u8.byteLength) return false;
        const model = u8[off + 4 + 8];
        return model !== 163 && model !== 166 && model !== 0;
    } catch (e) { return false; }
}
export async function transcodeKtx2(bytes, format, opts = {}) {
    const v2 = !!opts.v2 || ktx2NeedsV2(bytes);
    await use(v2 ? 'basis2' : 'basis');
    const b = buf(bytes);
    return post({ type: 'ktx2', bytes: b, format, v2, skipLevels: opts.skipLevels || 0, maxLevels: opts.maxLevels || 0 }, [b]);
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

// ---------------------------------------------------------------- (round 26) the HD texture pack's pictures
// A set of the rebuilt pack is WebP (web/tools/hdpack_encode.mjs): its colour, and its normal map and occlusion + roughness
// as grey pictures with the two channels side by side. Here, in a worker of its own (so that the models' decoders never
// wait behind it), one picture becomes the GPU format of its slot with every mip level: the browser decodes the WebP
// (createImageBitmap, no colour conversion), a canvas brings it to the slot's size, and the Basis Universal 2 encoder the
// build already carries (the AI enhancer's, `aienc`) writes BC7 or BC5 directly (its DDS writer: about half a second for
// a 2048 px map with its mip levels); any other GPU format goes through UASTC and its transcoder. Nothing of this runs on
// the page's own thread: it gets the finished levels, as from transcodeKtx2.
const PACK_WORKER = /* js */`
let enc = null;
const canvasOf = (w, h) => { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return [c, x]; };
function ddsLevels(u8, n, size, mips) {
    // a DX10 DDS: 4 bytes of magic, a header of 124 bytes, the DX10 header of 20 bytes when its four-character code says so
    const dv = new DataView(u8.buffer, u8.byteOffset, n);
    let off = 4 + 124;
    if (dv.getUint32(84, true) === 0x30315844) off += 20;
    const levels = [];
    for (let l = 0, w = size; l < mips; l++, w = Math.max(1, w >> 1)) {
        const bytes = Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(w / 4)) * 16;
        if (off + bytes > n) throw new Error('the encoder wrote fewer mip levels than asked');
        levels.push({ data: u8.slice(off, off + bytes), width: w, height: w });
        off += bytes;
    }
    return levels;
}
self.onmessage = async (e) => {
    const m = e.data;
    try {
        if (m.type === 'init') {
            const B1 = self.BASIS; (0, eval)(m.js); enc = await self.BASIS({ wasmBinary: m.wasm }); enc.initializeBasis(); if (B1) self.BASIS = B1;
            self.postMessage({ id: m.id });
            return;
        }
        const t0 = performance.now();
        const bmp = await createImageBitmap(new Blob([m.bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const S = m.size, rgba = new Uint8Array(S * S * 4);
        if (m.kind === 'col') {
            const [, x] = canvasOf(S, S);
            x.drawImage(bmp, 0, 0, S, S);
            rgba.set(x.getImageData(0, 0, S, S).data);
            for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
        } else {
            // two grey halves: x | y (or occlusion | roughness)
            const hw = bmp.width >> 1, [, x] = canvasOf(S * 2, S);
            x.drawImage(bmp, 0, 0, hw, bmp.height, 0, 0, S, S);
            x.drawImage(bmp, hw, 0, bmp.width - hw, bmp.height, S, 0, S, S);
            const d = x.getImageData(0, 0, S * 2, S).data, rg = m.format === 'BC5';
            for (let y = 0, o = 0; y < S; y++) {
                const row = y * S * 2 * 4;
                for (let i = 0; i < S; i++, o += 4) {
                    const a = d[row + i * 4], b = d[row + (S + i) * 4];
                    if (rg) { rgba[o] = a; rgba[o + 1] = b; rgba[o + 2] = 0; rgba[o + 3] = 255; } else { rgba[o] = rgba[o + 1] = rgba[o + 2] = a; rgba[o + 3] = b; }
                }
            }
        }
        bmp.close();
        const tDecode = performance.now() - t0;
        const srgb = m.kind === 'col', mips = Math.log2(S) + 1;
        const E = new enc.BasisEncoder();
        let levels;
        try {
            E.setTexType(enc.basis_texture_type.cBASISTexType2D.value);
            E.setPerceptual(srgb); E.setMipSRGB(srgb); E.setKTX2AndBasisSRGBTransferFunc(srgb); E.setMipGen(true); E.setYFlip(false);
            if (m.format === 'BC7' || m.format === 'BC5') {
                E.setDDSFormat(m.format === 'BC7' ? 'bc7' : 'bc5');
                if (m.format === 'BC7') { E.setDDSBC7Encoder(0); E.setDDSBC7FLevel(1); }
                if (!E.setSliceSourceImage(0, rgba, S, S, 0)) throw new Error('the encoder rejected the picture');
                const out = new Uint8Array(S * S * 2 + 65536), n = E.encodeToDDS(out);
                if (!n) throw new Error('the encoder wrote nothing');
                levels = ddsLevels(out, n, S, mips);
            } else {
                // (another GPU format: UASTC, then the transcoder to it)
                E.setCreateKTX2File(true);
                E.setFormatMode(enc.basis_tex_format.cUASTC_LDR_4x4.value); E.setPackUASTCFlags(0); E.setRDOUASTC(false); E.setKTX2UASTCSupercompression(false);
                if (!E.setSliceSourceImage(0, rgba, S, S, 0)) throw new Error('the encoder rejected the picture');
                const out = new Uint8Array(S * S * 2 + 65536), n = E.encode(out);
                if (!n) throw new Error('the encoder wrote nothing');
                const f = new enc.KTX2File(out.subarray(0, n));
                try {
                    if (!f.startTranscoding()) throw new Error('the transcoder could not start');
                    levels = [];
                    for (let l = 0; l < f.getLevels(); l++) {
                        const w = Math.max(1, S >> l), size = f.getImageTranscodedSizeInBytes(l, 0, 0, m.basis), data = new Uint8Array(size);
                        if (!f.transcodeImage(data, l, 0, 0, m.basis, 0, -1, -1)) throw new Error('the transcoder failed at level ' + l);
                        levels.push({ data, width: w, height: w });
                    }
                } finally { f.close(); f.delete(); }
            }
        } finally { E.delete(); }
        self.postMessage({ id: m.id, result: { width: S, height: S, levels, decodeMs: tDecode, encodeMs: performance.now() - t0 - tDecode } }, levels.map((l) => l.data.buffer));
    } catch (err) {
        self.postMessage({ id: m.id, error: String(err && err.message || err) });
    }
};`;
let packWorker = null, packReady = null;
const packPending = new Map();
function packPost(msg, transfer) {
    if (!packWorker) {
        const url = URL.createObjectURL(new Blob([PACK_WORKER], { type: 'text/javascript' }));
        packWorker = new Worker(url);
        packWorker.onmessage = (e) => { const p = packPending.get(e.data.id); if (!p) return; packPending.delete(e.data.id); if (e.data.error) p.fail(new Error(e.data.error)); else p.ok(e.data.result); };
        packWorker.onerror = (e) => { for (const p of packPending.values()) p.fail(new Error(`picture worker: ${e.message || 'failed'}`)); packPending.clear(); };
    }
    return new Promise((ok, fail) => { const id = ++serial; packPending.set(id, { ok, fail }); packWorker.postMessage({ ...msg, id }, transfer || []); });
}
// Can this build turn the pack's WebP pictures into GPU textures? (the encoder is there, and the worker can decode WebP)
export function canEncodePackImages() { return hasCodec('basis2') && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined'; }
// bytes: a .webp of the pack; o: { kind: 'col' | 'xy', size (the slot's edge), format (the slot's GPU format name, as
// ktx2.js pickTarget names it), basis (its transcoder format, for the UASTC way) }. -> { width, height, levels }
// (round 26) Start the picture worker and its encoder now (the HD streamer calls it while the game is loading): the
// encoder's 4.5 MB of base64 is decoded on the page's thread once, which must not happen in the middle of play.
export function warmPackImages() { if (!packReady && canEncodePackImages()) encodePackImage(null).catch(() => {}); return packReady; }
export async function encodePackImage(bytes, o) {
    if (!packReady) {
        if (!hasCodec('basis2')) throw new Error('this build has no Basis Universal 2 encoder');
        const js = new TextDecoder().decode(blockBytes('basis_encoder.js'));
        const wasm = blockBytes('basis_encoder.wasm').buffer;
        packReady = packPost({ type: 'init', js, wasm }, [wasm]);
    }
    await packReady;
    if (!bytes) return null;
    const b = buf(bytes);
    return packPost({ type: 'image', bytes: b, kind: o.kind, size: o.size, format: o.format, basis: o.basis }, [b]);
}
