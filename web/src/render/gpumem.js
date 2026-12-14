// A ledger of everything the game puts on the graphics card.
//
// installGpuMem(renderer) wraps the few WebGL calls that allocate or free memory
// (texStorage*, texImage*, compressedTexImage*, generateMipmap, bufferData,
// renderbufferStorage*, and their delete calls). Every texture, buffer and renderbuffer
// is entered with its size in bytes when the driver is asked for it and struck out when
// gl.deleteTexture / gl.deleteBuffer / gl.deleteRenderbuffer is called (three.js calls
// those from dispose()). The draw calls themselves are not touched: the ledger costs
// nothing per frame.
//
//   game.gpuMem.report()      { total, budget, categories: { name: { bytes, count } }, ... }
//   game.gpuMem.text()        the same as lines, for the performance report
//   game.gpuMem.label(obj, 'world textures')   a three.js Texture or WebGLRenderTarget
//                             is listed under that name instead of "textures"
//   disposeObject(root)       geometry, materials and their textures of a whole subtree,
//                             together (three.js's dispose() is what calls gl.deleteBuffer,
//                             gl.deleteVertexArray and gl.deleteTexture)
//
// What it cannot see: memory the browser or the driver adds on top (the canvas's own
// buffers, padding, a second copy some drivers keep), so the figure is a floor, not a
// measurement of the process.

const GL = {
    TEXTURE_2D: 0x0DE1, TEXTURE_3D: 0x806F, TEXTURE_2D_ARRAY: 0x8C1A, TEXTURE_CUBE_MAP: 0x8513,
    BINDING_2D: 0x8069, BINDING_3D: 0x806A, BINDING_2D_ARRAY: 0x8C1D, BINDING_CUBE: 0x8514,
    ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893, ARRAY_BINDING: 0x8894, ELEMENT_BINDING: 0x8895,
    UNIFORM_BUFFER: 0x8A11, UNIFORM_BINDING: 0x8A28, RENDERBUFFER_BINDING: 0x8CA7,
};

// bytes per pixel of sized internal formats (three channels are stored as four)
const BPP = {
    0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C41: 4, 0x8C43: 4,                    // R8 RG8 RGB8 RGBA8 SRGB8 SRGB8_ALPHA8
    0x822D: 2, 0x822F: 4, 0x881B: 8, 0x881A: 8, 0x822E: 4, 0x8230: 8, 0x8815: 16, 0x8814: 16,  // R16F RG16F RGB16F RGBA16F R32F RG32F RGB32F RGBA32F
    0x8C3A: 4, 0x8C3D: 4, 0x8059: 4, 0x8056: 2, 0x8D62: 2, 0x8057: 2,                    // R11G11B10F RGB9_E5 RGB10_A2 RGBA4 RGB565 RGB5_A1
    0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8,                                // DEPTH16 DEPTH24 DEPTH32F DEPTH24_STENCIL8 DEPTH32F_STENCIL8
    0x8232: 1, 0x8234: 2, 0x8236: 4, 0x8231: 1, 0x8233: 2, 0x8235: 4, 0x8238: 2, 0x823A: 4, 0x823C: 8, 0x8D7C: 4, 0x8D70: 16,   // integer formats
    0x1908: 4, 0x1907: 4, 0x1909: 1, 0x190A: 2, 0x1906: 1, 0x1903: 1, 0x8227: 2, 0x1902: 4,  // unsized: RGBA RGB LUMINANCE LUMINANCE_ALPHA ALPHA RED RG DEPTH_COMPONENT
};
// compressed formats: [block width, block height, bytes per block]
const BLOCK = {
    0x83F0: [4, 4, 8], 0x83F1: [4, 4, 8], 0x83F2: [4, 4, 16], 0x83F3: [4, 4, 16],            // S3TC DXT1, DXT1A, DXT3, DXT5
    0x8C4C: [4, 4, 8], 0x8C4D: [4, 4, 8], 0x8C4E: [4, 4, 16], 0x8C4F: [4, 4, 16],            // sRGB S3TC
    0x8DBB: [4, 4, 8], 0x8DBC: [4, 4, 8], 0x8DBD: [4, 4, 16], 0x8DBE: [4, 4, 16],            // RGTC
    0x8E8C: [4, 4, 16], 0x8E8D: [4, 4, 16], 0x8E8E: [4, 4, 16], 0x8E8F: [4, 4, 16],          // BPTC (BC7, BC6H)
    0x9274: [4, 4, 8], 0x9275: [4, 4, 8], 0x9278: [4, 4, 16], 0x9279: [4, 4, 16], 0x9276: [4, 4, 8], 0x9277: [4, 4, 8],   // ETC2
    0x9270: [4, 4, 8], 0x9271: [4, 4, 8], 0x9272: [4, 4, 16], 0x9273: [4, 4, 16], 0x8D64: [4, 4, 8],                      // EAC, ETC1
};
// ASTC: 0x93B0.. (linear) and 0x93D0.. (sRGB), 16 bytes a block
const ASTC = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]];
function blockOf(fmt) {
    if (BLOCK[fmt]) return BLOCK[fmt];
    const i = fmt >= 0x93D0 ? fmt - 0x93D0 : fmt - 0x93B0;
    return i >= 0 && i < ASTC.length ? [ASTC[i][0], ASTC[i][1], 16] : null;
}
function levelBytes(fmt, w, h, d) {
    const b = blockOf(fmt);
    if (b) return Math.ceil(w / b[0]) * Math.ceil(h / b[1]) * b[2] * d;
    return w * h * d * (BPP[fmt] || 4);
}
function storageBytes(fmt, levels, w, h, d, shrinkDepth) {
    let total = 0;
    for (let l = 0; l < levels; l++) { total += levelBytes(fmt, Math.max(1, w >> l), Math.max(1, h >> l), shrinkDepth ? Math.max(1, d >> l) : d); }
    return total;
}

// MB of graphics memory each quality level may use (textures, buffers, render targets).
// (round 30) by edition: the photographic editions carry whole-island ground maps and photographed texture sets that the
// budgets of round 8 (set when every texture was painted small) did not foresee. The test build ('lite') and Mini keep
// the old figures. Light: its default textures are one tier smaller (core/settings.js LIGHT_TEX_TIER) and its Low holds
// about 290 MB of ground maps and geometry whatever the textures, hence 320. Full: the figures proposed in
// docs/reports/REPORT-sbs-r30-graphics.md, not yet measured with its assets here.
const BUDGETS = {
    base: { low: 256, medium: 448, high: 704, ultra: 1024, hd: 1792 },
    light: { low: 320, medium: 448, high: 704, ultra: 1024 },
    full: { low: 512, medium: 768, high: 1280, ultra: 1536, hd: 1792 },
};
const ED = (typeof window !== 'undefined' && window.__NH_EDITION) || 'full';
export const GPU_BUDGET_MB = BUDGETS[ED === 'light' ? 'light' : ED === 'full' || ED === 'hd' ? 'full' : 'base'];

export class GpuMem {
    constructor(renderer) {
        this.renderer = renderer;
        this.textures = new Map();          // WebGLTexture -> { bytes, kind, rt, levels }
        this.buffers = new Map();           // WebGLBuffer -> { bytes, kind }
        this.renderbuffers = new Map();     // WebGLRenderbuffer -> { bytes }
        this.labels = new WeakMap();        // three.js texture or render target -> category
        this.labelled = [];                 // WeakRefs of the labelled objects, for report()
        this.vaos = 0;
        this.created = { textures: 0, buffers: 0, renderbuffers: 0, vaos: 0 };
        this.deleted = { textures: 0, buffers: 0, renderbuffers: 0, vaos: 0 };
        this.peak = 0;
        this.quality = 'high';
        this.installed = false;
        // bytes sent to the graphics card (buffers and textures, new or updated) this frame,
        // the last frame, the most in one frame, and in all since the last reset: big
        // uploads in one frame are a driver stall on an integrated chip
        this.up = { now: 0, last: 0, max: 0, sum: 0, frames: 0, big: 0 };
    }

    // Called once a frame by the frame pipeline.
    endFrame() {
        const u = this.up;
        u.last = u.now; u.now = 0; u.frames++; u.sum += u.last;
        if (u.last > u.max) u.max = u.last;
        if (u.last > 1048576) u.big++;
    }
    resetUploads() { Object.assign(this.up, { now: 0, last: 0, max: 0, sum: 0, frames: 0, big: 0 }); }

    install() {
        const gl = this.renderer.getContext(), self = this;
        if (this.installed || !gl) return;
        this.installed = true;
        const wrap = (name, after) => {
            const orig = gl[name];
            if (typeof orig !== 'function') return;
            gl[name] = function (...a) { const r = orig.apply(gl, a); try { after(a, r); } catch (e) { /* the ledger never breaks drawing */ } return r; };
        };
        const texOf = (target) => {
            const b = target === GL.TEXTURE_2D ? GL.BINDING_2D : target === GL.TEXTURE_2D_ARRAY ? GL.BINDING_2D_ARRAY : target === GL.TEXTURE_3D ? GL.BINDING_3D : GL.BINDING_CUBE;
            return gl.getParameter(b);
        };
        const entry = (tex, kind) => {
            let e = self.textures.get(tex);
            if (!e) { e = { bytes: 0, kind, rt: false, levels: null, w: 0, h: 0 }; self.textures.set(tex, e); self.created.textures++; }
            return e;
        };
        const kindOf = (target) => (target === GL.TEXTURE_2D ? '2D' : target === GL.TEXTURE_2D_ARRAY ? 'array' : target === GL.TEXTURE_3D ? '3D' : 'cube');
        wrap('texStorage2D', ([target, levels, fmt, w, h]) => {
            const t = texOf(target); if (!t) return;
            const e = entry(t, kindOf(target));
            e.bytes = storageBytes(fmt, levels, w, h, 1, false) * (target === GL.TEXTURE_CUBE_MAP ? 6 : 1); e.levels = null; e.w = w; e.h = h; e.compressed = !!blockOf(fmt);
        });
        wrap('texStorage3D', ([target, levels, fmt, w, h, d]) => {
            const t = texOf(target); if (!t) return;
            const e = entry(t, kindOf(target));
            e.bytes = storageBytes(fmt, levels, w, h, d, target === GL.TEXTURE_3D); e.levels = null; e.w = w; e.h = h; e.compressed = !!blockOf(fmt);
        });
        // texImage*: one level (and one cube face) at a time; a level given again replaces itself
        const image = (target, level, bytes, w, h) => {
            const t = texOf(target); if (!t) return;
            const e = entry(t, kindOf(target));
            if (!e.levels) { e.levels = new Map(); e.bytes = 0; }
            const key = target * 64 + level;
            e.bytes += bytes - (e.levels.get(key) || 0);
            e.levels.set(key, bytes);
            if (level === 0) { e.w = w; e.h = h; }
        };
        // what goes up each frame (see endFrame)
        const up = this.up;
        const bytesOf = (d) => (d && typeof d === 'object' ? (d.byteLength || (d.width && d.height ? d.width * d.height * 4 : 0)) : 0);
        wrap('bufferSubData', (a) => { up.now += a.length >= 5 && a[4] ? a[4] * (a[2].BYTES_PER_ELEMENT || 1) : bytesOf(a[2]); });
        wrap('texSubImage2D', (a) => { up.now += a.length >= 9 ? a[4] * a[5] * 4 : bytesOf(a[6]); });
        wrap('texSubImage3D', (a) => { up.now += a[5] * a[6] * a[7] * 4; });
        wrap('compressedTexSubImage2D', (a) => { up.now += bytesOf(a[7]); });
        wrap('texImage3D', (a) => { up.now += bytesOf(a[9]) || a[3] * a[4] * a[5] * 4; });
        wrap('texImage2D', (a) => { up.now += a.length >= 9 ? (bytesOf(a[8]) || a[3] * a[4] * 4) : bytesOf(a[5]); });
        wrap('compressedTexImage2D', (a) => { up.now += bytesOf(a[6]); });
        wrap('bufferData', (a) => { up.now += typeof a[1] === 'number' ? 0 : bytesOf(a[1]); });
        wrap('texImage2D', (a) => {
            if (a.length >= 9) image(a[0], a[1], levelBytes(a[2], a[3], a[4], 1), a[3], a[4]);
            else { const s = a[5] || {}; const w = s.videoWidth || s.naturalWidth || s.width || 0, h = s.videoHeight || s.naturalHeight || s.height || 0; image(a[0], a[1], levelBytes(a[2], w, h, 1), w, h); }
        });
        wrap('texImage3D', (a) => image(a[0], a[1], levelBytes(a[2], a[3], a[4], a[5]), a[3], a[4]));
        wrap('compressedTexImage2D', (a) => { const e0 = blockOf(a[2]); image(a[0], a[1], e0 ? levelBytes(a[2], a[3], a[4], 1) : (a[6] && a[6].byteLength) || 0, a[3], a[4]); const t = texOf(a[0]); if (t) self.textures.get(t).compressed = true; });
        wrap('compressedTexImage3D', (a) => { image(a[0], a[1], levelBytes(a[2], a[3], a[4], a[5]), a[3], a[4]); const t = texOf(a[0]); if (t) self.textures.get(t).compressed = true; });
        wrap('generateMipmap', ([target]) => {
            const t = texOf(target), e = t && self.textures.get(t);
            if (!e || !e.levels || e.mips) return;      // storage already counts every level
            e.mips = true; e.bytes = Math.round(e.bytes * 4 / 3);
        });
        wrap('deleteTexture', ([t]) => { if (t && self.textures.delete(t)) self.deleted.textures++; });
        const mark = (a, i) => { const e = a[i] && self.textures.get(a[i]); if (e) e.rt = true; };
        wrap('framebufferTexture2D', (a) => mark(a, 3));
        wrap('framebufferTextureLayer', (a) => mark(a, 2));
        wrap('bufferData', ([target, data]) => {
            const b = gl.getParameter(target === GL.ARRAY_BUFFER ? GL.ARRAY_BINDING : target === GL.ELEMENT_ARRAY_BUFFER ? GL.ELEMENT_BINDING : target === GL.UNIFORM_BUFFER ? GL.UNIFORM_BINDING : GL.ARRAY_BINDING);
            if (!b) return;
            let e = self.buffers.get(b);
            if (!e) { e = { bytes: 0, kind: target === GL.ELEMENT_ARRAY_BUFFER ? 'index' : target === GL.ARRAY_BUFFER ? 'vertex' : 'other' }; self.buffers.set(b, e); self.created.buffers++; }
            e.bytes = typeof data === 'number' ? data : data ? data.byteLength : 0;
        });
        wrap('deleteBuffer', ([b]) => { if (b && self.buffers.delete(b)) self.deleted.buffers++; });
        const rb = (fmt, w, h, samples) => {
            const r = gl.getParameter(GL.RENDERBUFFER_BINDING); if (!r) return;
            if (!self.renderbuffers.has(r)) self.created.renderbuffers++;
            self.renderbuffers.set(r, { bytes: w * h * (BPP[fmt] || 4) * Math.max(1, samples) });
        };
        wrap('renderbufferStorage', ([, fmt, w, h]) => rb(fmt, w, h, 1));
        wrap('renderbufferStorageMultisample', ([, samples, fmt, w, h]) => rb(fmt, w, h, samples));
        wrap('deleteRenderbuffer', ([r]) => { if (r && self.renderbuffers.delete(r)) self.deleted.renderbuffers++; });
        wrap('createVertexArray', () => { self.vaos++; self.created.vaos++; });
        wrap('deleteVertexArray', ([v]) => { if (v) { self.vaos--; self.deleted.vaos++; } });
    }

    // Lists a three.js Texture or WebGLRenderTarget under a category of its own.
    label(obj, name) {
        if (!obj || typeof obj !== 'object') return obj;
        if (!this.labels.has(obj) && typeof WeakRef === 'function') this.labelled.push(new WeakRef(obj));
        this.labels.set(obj, name);
        return obj;
    }

    total() {
        let t = 0;
        for (const e of this.textures.values()) t += e.bytes;
        for (const e of this.buffers.values()) t += e.bytes;
        for (const e of this.renderbuffers.values()) t += e.bytes;
        if (t > this.peak) this.peak = t;
        return t;
    }

    report() {
        const cats = {};
        const add = (name, bytes) => { const c = cats[name] || (cats[name] = { bytes: 0, count: 0 }); c.bytes += bytes; c.count++; };
        // which GL textures carry a label
        const named = new Map(), props = this.renderer.properties;
        const live = [];
        for (const ref of this.labelled) {
            const o = ref.deref();
            if (!o) continue;
            live.push(ref);
            const name = this.labels.get(o);
            const texs = o.isWebGLRenderTarget ? [].concat(o.textures || o.texture, o.depthTexture || []) : [o];
            for (const t of texs) { const p = t && props.has(t) ? props.get(t) : null; if (p && p.__webglTexture) named.set(p.__webglTexture, name); }
        }
        this.labelled = live;
        for (const [t, e] of this.textures) add(named.get(t) || (e.rt ? 'render targets' : e.compressed ? 'textures (compressed)' : 'textures'), e.bytes);
        for (const e of this.buffers.values()) add(e.kind === 'index' ? 'index buffers' : e.kind === 'vertex' ? 'vertex buffers' : 'other buffers', e.bytes);
        for (const e of this.renderbuffers.values()) add('render buffers (depth, multisample)', e.bytes);
        const total = this.total();
        const budget = (GPU_BUDGET_MB[this.quality] || GPU_BUDGET_MB.high) * 1048576;
        const heap = typeof performance !== 'undefined' && performance.memory ? performance.memory.usedJSHeapSize : 0;
        return {
            total, peak: this.peak, budget, withinBudget: total <= budget, quality: this.quality, categories: cats,
            counts: { textures: this.textures.size, buffers: this.buffers.size, renderbuffers: this.renderbuffers.size, vertexArrays: this.vaos },
            created: { ...this.created }, deleted: { ...this.deleted }, jsHeap: heap,
        };
    }

    text() {
        const r = this.report(), mb = (b) => (b / 1048576).toFixed(1);
        const lines = [`Graphics memory (the game's own ledger): ${mb(r.total)} MB of a ${mb(r.budget)} MB budget for "${r.quality}"${r.withinBudget ? '' : ' (OVER)'}, peak ${mb(r.peak)} MB${r.jsHeap ? `; JavaScript heap ${mb(r.jsHeap)} MB` : ''}.`];
        for (const [name, c] of Object.entries(r.categories).sort((a, b) => b[1].bytes - a[1].bytes)) lines.push(`  ${name}: ${mb(c.bytes)} MB in ${c.count}`);
        const u = this.up;
        if (u.frames) lines.push(`  uploads to the graphics card: ${(u.sum / u.frames / 1024).toFixed(1)} KB a frame on average, at most ${mb(u.max)} MB in one frame, ${u.big} frame(s) over 1 MB (of ${u.frames})`);
        lines.push(`  freed so far: ${r.deleted.textures} textures, ${r.deleted.buffers} buffers, ${r.deleted.vaos} vertex arrays, ${r.deleted.renderbuffers} render buffers`);
        return lines.join('\n');
    }
}

export function installGpuMem(renderer) {
    if (renderer.gpuMem) return renderer.gpuMem;
    const m = new GpuMem(renderer);
    m.install();
    renderer.gpuMem = m;
    return m;
}

// Frees a whole subtree: every geometry, every material and every texture the materials
// hold (properties, uniforms and userData uniforms), once each. opts.keep: a Set of
// geometries, materials or textures that are shared and must stay; an object with
// userData.shared is kept too. Returns what was freed.
export function disposeObject(root, opts = {}) {
    const keep = opts.keep || null, done = new Set();
    const out = { geometries: 0, materials: 0, textures: 0 };
    const kept = (o) => !o || done.has(o) || (keep && keep.has(o)) || (o.userData && o.userData.shared);
    const tex = (t) => { if (t && t.isTexture && !kept(t)) { done.add(t); t.dispose(); out.textures++; } };
    const mat = (m) => {
        if (kept(m)) return;
        done.add(m);
        for (const k in m) tex(m[k]);
        const sets = [m.uniforms, m.userData, m.userData && m.userData.pbr];
        for (const u of sets) if (u) for (const k in u) { const v = u[k]; tex(v); if (v && typeof v === 'object') tex(v.value); }
        m.dispose(); out.materials++;
    };
    root.traverse((o) => {
        if (o.geometry && !kept(o.geometry)) { done.add(o.geometry); o.geometry.dispose(); out.geometries++; }
        if (o.material) for (const m of [].concat(o.material)) mat(m);
        if (o.isInstancedMesh && o.dispose) o.dispose();
        if (o.skeleton && o.skeleton.dispose) o.skeleton.dispose();
    });
    if (opts.remove !== false && root.parent) root.parent.remove(root);
    return out;
}
