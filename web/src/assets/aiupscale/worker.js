// The AI texture enhancer's worker (round 20, "NPU"): a small super-resolution network makes a 2x sharper copy of
// a photographed surface, off the main thread, then the copy is packed as KTX2 (UASTC, all mip levels) so the game
// reads it exactly like a file of the HD pack. See aiupscale/index.js for who asks and REPORT-sbs-r20-npu.md.
//
// The network: SRVGGNetCompact (Real-ESRGAN, BSD-3-Clause), conv 3x3 3->64, PReLU, 32 x (conv 3x3 64->64, PReLU),
// conv 3x3 64->12, pixel shuffle 2, plus the input repeated 2x2. Its weights (aiupscale/weights.js) are the
// realesr-general-wdn-x4v3 weights folded to 2x and fine-tuned on CC0 surface photographs.
//
// Engines, in the order asked for (index.js): WebNN (the NPU, the graphics card or the CPU, whatever the browser
// gives for that device type), WebGL2 fragment shaders (any graphics card; an OffscreenCanvas of the worker's own,
// time-sliced so the game's frames keep the card), and a plain bicubic + sharpening fallback (no network).
//
// This function is turned into text (aiWorkerMain.toString()) and run as the worker: it may use nothing from outside.
export function aiWorkerMain() {
    'use strict';
    let NET = null;             // { layers: [{ o, c, w: Float32Array (o,c,3,3), b, a }], test }
    let eng = null;             // the engine: { name, device, run(tileF32, tin) -> Float32Array (tin,tin,12) | null, runRGB? }
    let enc = null, tr = null;  // Basis encoder and transcoder modules
    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
    // (round 22) Governed: the work is cut into pieces and each piece waits for a grant from the game's own frame
    // (aiupscale/governor.js decides on the main thread: title screen, paused, or standing with time to spare; never
    // while moving faster than walking pace). A grant carries a number of milliseconds (4 at most); a piece on the
    // graphics chip is sized from the measured speed of the pieces before it to take about 60 % of that, and every
    // piece reports how long it took. Not governed (the engine tests, the bench): no waiting, whole tiles at once.
    let governed = false;
    let grantMs = 0, grantKind = '', grantAt = -1e9, waiter = null, grantN = 1, grantLeft = 0, grantUntil = -1e9, lastPieceAt = -1e9;
    const chan = new MessageChannel();
    const yieldNow = () => new Promise((ok) => { chan.port1.onmessage = ok; chan.port2.postMessage(0); });      // (a turn of the event loop without a timer's 1 to 4 ms)
    // The next grant: resolves with its milliseconds. idleOnly: only a grant given on the title screen or in a pause
    // (the one-off steps that cannot be cut small: building an engine). A grant is good for 20 ms: the frame it was given for.
    function slot(idleOnly = false) {
        if (!governed) return Promise.resolve(1e9);
        return new Promise((ok) => {
            const take = () => {
                const t = now();
                if (grantLeft > 0 && t < grantUntil && (!idleOnly || grantKind === 'idle')) {
                    // (a grant for several pieces, given when the game's own frames come slowly on the title screen or in
                    // a pause: one piece every sixtieth of a second, no closer together)
                    const wait = 15 - (t - lastPieceAt);
                    if (wait > 0.5 && grantN > 1) { setTimeout(() => { if (!take()) waiter = take; }, wait); return true; }
                    grantLeft--; lastPieceAt = t; ok(grantMs); return true;
                }
                return false;
            };
            if (!take()) waiter = take;
        });
    }
    function onGrant(m) {
        grantMs = m.ms; grantKind = m.kind || ''; grantN = Math.max(1, Math.min(64, m.n | 0 || 1)); grantLeft = grantN; grantAt = now(); grantUntil = grantAt + 20 + (grantN - 1) * 17;
        if (waiter) { const w = waiter; waiter = null; if (!w()) waiter = w; }
    }
    const sliced = (ms, dev) => { if (governed) self.postMessage({ type: 'slice', ms, dev, t: performance.timeOrigin + now() }); };
    const now = () => performance.now();
    const log = [];

    // ------------------------------------------------------------------ weights
    // aiupscale/weights.js format: 'SRW1', u32 json length, json, padding to 4, float16 data
    function f16(h) {
        const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
        if (e === 0) return s * m * 5.960464477539063e-8;
        if (e === 31) return m ? NaN : s * Infinity;
        return s * (1 + m / 1024) * Math.pow(2, e - 15);
    }
    function parseWeights(buf) {
        const u8 = new Uint8Array(buf);
        if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'SRW1') throw new Error('not an SRW1 weights file');
        const n = new DataView(buf).getUint32(4, true);
        const meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + n)));
        let off = (8 + n + 3) & ~3;
        const h = new Uint16Array(buf, off, (buf.byteLength - off) >> 1);
        let k = 0;
        const take = (count) => { const a = new Float32Array(count); for (let i = 0; i < count; i++) a[i] = f16(h[k++]); return a; };
        const layers = meta.layers.map((L) => ({ o: L.o, c: L.c, w: take(L.o * L.c * 9), b: take(L.o), a: L.prelu ? take(L.o) : null }));
        const test = meta.test ? { size: meta.test.size, input: take(meta.test.size * meta.test.size * 3), output: take(meta.test.size * meta.test.size * 12) } : null;
        return { meta, layers, test };
    }

    // ------------------------------------------------------------------ WebNN
    // One graph for one tile size (tin x tin input, 'same' zero padding), NHWC or NCHW as the device prefers.
    async function webnnEngine(deviceType, tin) {
        if (typeof navigator === 'undefined' || !navigator.ml) throw new Error('no WebNN in this browser');
        const t0 = now();
        const ctx = await navigator.ml.createContext({ deviceType });
        const lim = ctx.opSupportLimits ? ctx.opSupportLimits() : {};
        const nhwc = lim.preferredInputLayout === 'nhwc';
        const f16ok = !!(lim.conv2d && lim.conv2d.input && lim.conv2d.input.dataTypes && lim.conv2d.input.dataTypes.includes('float16')) && typeof Float16Array === 'function';
        const dataType = (deviceType !== 'cpu' && f16ok) ? 'float16' : 'float32';
        const TA = dataType === 'float16' ? Float16Array : Float32Array;
        const desc = (shape) => ({ dataType, shape, dimensions: shape });
        const build = async (size) => {
            const b = new MLGraphBuilder(ctx);
            const x = b.input('x', desc(nhwc ? [1, size, size, 3] : [1, 3, size, size]));
            let h = x;
            for (const L of NET.layers) {
                let wd;
                if (nhwc) {          // OIHW -> OHWI
                    wd = new TA(L.o * L.c * 9);
                    for (let o = 0; o < L.o; o++) for (let c = 0; c < L.c; c++) for (let t = 0; t < 9; t++) wd[((o * 9) + t) * L.c + c] = L.w[(o * L.c + c) * 9 + t];
                } else wd = TA.from(L.w);
                const w = b.constant(desc(nhwc ? [L.o, 3, 3, L.c] : [L.o, L.c, 3, 3]), wd);
                const bias = b.constant(desc([L.o]), TA.from(L.b));
                h = b.conv2d(h, w, { padding: [1, 1, 1, 1], bias, inputLayout: nhwc ? 'nhwc' : 'nchw', filterLayout: nhwc ? 'ohwi' : 'oihw' });
                if (L.a) h = b.prelu(h, b.constant(desc(nhwc ? [L.o] : [L.o, 1, 1]), TA.from(L.a)));
            }
            const graph = await b.build({ out: h });
            const mk = (shape, w) => {
                const d = { ...desc(shape) };
                if (typeof MLTensorUsage !== 'undefined' && !('writable' in MLTensorUsage)) d.usage = w ? MLTensorUsage.WRITE : MLTensorUsage.READ;
                if (w) d.writable = true; else d.readable = true;
                return ctx.createTensor(d);
            };
            const tin_ = await mk(nhwc ? [1, size, size, 3] : [1, 3, size, size], true);
            const tout = await mk(nhwc ? [1, size, size, 12] : [1, 12, size, size], false);
            const inBuf = new TA(size * size * 3);
            return {
                size,
                async run(tile) {   // tile: Float32Array (size, size, 3) HWC; returns Float32Array (size, size, 12) HWC
                    if (nhwc) for (let i = 0; i < tile.length; i++) inBuf[i] = tile[i];
                    else for (let c = 0; c < 3; c++) for (let i = 0, n = size * size; i < n; i++) inBuf[c * n + i] = tile[i * 3 + c];
                    ctx.writeTensor(tin_, inBuf);
                    ctx.dispatch(graph, { x: tin_ }, { out: tout });
                    const r = new TA(await ctx.readTensor(tout));
                    const out = new Float32Array(size * size * 12);
                    if (nhwc) for (let i = 0; i < out.length; i++) out[i] = r[i];
                    else for (let c = 0; c < 12; c++) for (let i = 0, n = size * size; i < n; i++) out[i * 12 + c] = r[c * n + i];
                    return out;
                },
            };
        };
        const main = await build(tin);
        const small = NET.test ? await build(NET.test.size) : null;
        return { name: 'webnn', device: deviceType, dataType, layout: nhwc ? 'nhwc' : 'nchw', buildMs: Math.round(now() - t0), tin, run: main.run, test: small && small.run };
    }

    // ------------------------------------------------------------------ WebGL2
    // Feature maps: two RGBA16F array textures of 16 layers (64 channels) ping-ponged; every body layer is 4 draws
    // of 4 render targets (16 channels each). Weights: one RGBA32F texture, a row per (layer, group of 4 outputs).
    function glEngine(tin) {
        const t0 = now();
        if (typeof OffscreenCanvas !== 'function') throw new Error('no OffscreenCanvas in this worker');
        const cv = new OffscreenCanvas(1, 1);
        const gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
        if (!gl) throw new Error('no WebGL2 in this worker');
        if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float render targets (EXT_color_buffer_float)');
        if (gl.getParameter(gl.MAX_DRAW_BUFFERS) < 4) throw new Error('fewer than 4 draw buffers');
        const L = NET.layers, nl = L.length;
        const WCOL = 16 * 36 + 2;
        const rows = [];             // first row of each layer
        let nrows = 0;
        for (const l of L) { rows.push(nrows); nrows += Math.ceil(l.o / 4); }
        const wdata = new Float32Array(WCOL * nrows * 4);
        L.forEach((l, li) => {
            const inG = Math.ceil(l.c / 4), outG = Math.ceil(l.o / 4);
            for (let og = 0; og < outG; og++) {
                const row = rows[li] + og;
                for (let ig = 0; ig < inG; ig++) for (let t = 0; t < 9; t++) for (let j = 0; j < 4; j++) {
                    const ci = ig * 4 + j, col = (ig * 9 + t) * 4 + j;
                    for (let k = 0; k < 4; k++) {
                        const o = og * 4 + k;
                        wdata[(row * WCOL + col) * 4 + k] = (ci < l.c && o < l.o) ? l.w[(o * l.c + ci) * 9 + t] : 0;
                    }
                }
                for (let k = 0; k < 4; k++) {
                    const o = og * 4 + k;
                    wdata[(row * WCOL + inG * 36) * 4 + k] = o < l.o ? l.b[o] : 0;
                    wdata[(row * WCOL + inG * 36 + 1) * 4 + k] = (o < l.o && l.a) ? l.a[o] : 1;
                }
            }
        });
        const wtex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, wtex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WCOL, nrows);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WCOL, nrows, gl.RGBA, gl.FLOAT, wdata);
        const nearest = (target) => { gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
        nearest(gl.TEXTURE_2D);
        const arr = (layers) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, tin, tin, layers); nearest(gl.TEXTURE_2D_ARRAY); return t; };
        const A = arr(16), B = arr(16), IN = arr(1);
        const OUT = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, OUT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, tin * 2, tin * 2); nearest(gl.TEXTURE_2D);
        const VS = '#version 300 es\nvoid main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
        const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;\n' +
            'uniform sampler2DArray uSrc; uniform sampler2D uW; uniform int uRow; uniform int uInG; uniform ivec2 uSize;\n' +
            'vec4 src(ivec2 p, int g){ if (p.x < 0 || p.y < 0 || p.x >= uSize.x || p.y >= uSize.y) return vec4(0.0); return texelFetch(uSrc, ivec3(p, g), 0); }\n' +
            'mat4 wm(int c, int r){ return mat4(texelFetch(uW, ivec2(c, r), 0), texelFetch(uW, ivec2(c + 1, r), 0), texelFetch(uW, ivec2(c + 2, r), 0), texelFetch(uW, ivec2(c + 3, r), 0)); }\n';
        const FS_BODY = HEAD + 'uniform int uAct;\nlayout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; layout(location = 3) out vec4 o3;\n' +
            'vec4 act(vec4 v, int r){ vec4 a = texelFetch(uW, ivec2(uInG * 36 + 1, r), 0); return uAct == 1 ? max(v, 0.0) + a * min(v, 0.0) : v; }\n' +
            'void main(){ ivec2 p = ivec2(gl_FragCoord.xy);\n' +
            ' vec4 a0 = texelFetch(uW, ivec2(uInG * 36, uRow), 0), a1 = texelFetch(uW, ivec2(uInG * 36, uRow + 1), 0), a2 = texelFetch(uW, ivec2(uInG * 36, uRow + 2), 0), a3 = texelFetch(uW, ivec2(uInG * 36, uRow + 3), 0);\n' +
            ' for (int g = 0; g < uInG; g++) for (int t = 0; t < 9; t++) { vec4 v = src(p + ivec2(t - (t / 3) * 3 - 1, t / 3 - 1), g); int c = (g * 9 + t) * 4;\n' +
            '  a0 += wm(c, uRow) * v; a1 += wm(c, uRow + 1) * v; a2 += wm(c, uRow + 2) * v; a3 += wm(c, uRow + 3) * v; }\n' +
            ' o0 = act(a0, uRow); o1 = act(a1, uRow + 1); o2 = act(a2, uRow + 2); o3 = act(a3, uRow + 3); }';
        const FS_LAST = HEAD + 'uniform sampler2DArray uImg;\nout vec4 o;\n' +
            'void main(){ ivec2 q = ivec2(gl_FragCoord.xy); ivec2 p = q / 2; ivec2 s = q - p * 2; int sub = s.y * 2 + s.x;\n' +
            ' vec4 a0 = texelFetch(uW, ivec2(uInG * 36, uRow), 0), a1 = texelFetch(uW, ivec2(uInG * 36, uRow + 1), 0), a2 = texelFetch(uW, ivec2(uInG * 36, uRow + 2), 0);\n' +
            ' for (int g = 0; g < uInG; g++) for (int t = 0; t < 9; t++) { vec4 v = src(p + ivec2(t - (t / 3) * 3 - 1, t / 3 - 1), g); int c = (g * 9 + t) * 4;\n' +
            '  a0 += wm(c, uRow) * v; a1 += wm(c, uRow + 1) * v; a2 += wm(c, uRow + 2) * v; }\n' +
            ' vec3 base = texelFetch(uImg, ivec3(p, 0), 0).rgb;\n' +
            ' o = vec4(a0[sub] + base.r, a1[sub] + base.g, a2[sub] + base.b, 1.0); }';
        const prog = (fs) => {
            const p = gl.createProgram();
            for (const [type, text] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('a shader of the WebGL2 engine did not compile: ' + gl.getProgramInfoLog(p));
            const u = {};
            for (const n of ['uSrc', 'uW', 'uRow', 'uInG', 'uSize', 'uAct', 'uImg']) u[n] = gl.getUniformLocation(p, n);
            return { p, u };
        };
        const PB = prog(FS_BODY), PL = prog(FS_LAST);
        const fbo = gl.createFramebuffer();
        const vao = gl.createVertexArray();
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        const DB4 = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3];
        const outBuf = new Float32Array(tin * tin * 16);
        const fence = async () => {
            const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            for (;;) {
                const r = gl.clientWaitSync(f, 0, 0);
                if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break;
                if (r === gl.WAIT_FAILED) break;
                await yieldNow();
            }
            gl.deleteSync(f);
        };
        // A draw of `h` rows in pieces: rows(y, n) draws rows y .. y + n. perRow: how much work a row is (so one measured
        // speed serves every layer). Governed: each piece waits for its grant, is sized to about 60 % of it (single rows
        // until the chip's speed is known; slower pieces lower the estimate at once, faster ones raise it slowly), and is
        // timed to the moment the chip has finished it.
        let rate = 0;
        async function strips(w, h, perRow, rows) {
            if (!governed) { gl.disable(gl.SCISSOR_TEST); rows(); await fence(); return; }
            gl.enable(gl.SCISSOR_TEST);
            let y = 0;
            while (y < h) {
                const ms = Math.min(4, await slot());
                const n = rate > 0 ? Math.max(1, Math.min(h - y, Math.floor(rate * ms * 0.6 / perRow))) : 1;
                const t = now();
                gl.scissor(0, y, w, n);
                rows();
                await fence();
                const dt = Math.max(0.05, now() - t), r = n * perRow / dt;
                rate = rate > 0 ? (r < rate ? rate * 0.4 + r * 0.6 : rate * 0.85 + r * 0.15) : r * 0.5;
                sliced(dt, 'gpu');
                y += n;
            }
            gl.disable(gl.SCISSOR_TEST);
        }
        // One tile; size <= tin; returns RGB at 2x (size*2)^2*3, already with the input added (not clamped).
        async function runRGB(tile, size) {
            const rgba = new Float32Array(size * size * 4);
            for (let i = 0, j = 0; i < size * size; i++, j += 3) { rgba[i * 4] = tile[j]; rgba[i * 4 + 1] = tile[j + 1]; rgba[i * 4 + 2] = tile[j + 2]; }
            await slot();
            let tu = now();
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, IN);
            gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, size, size, 1, gl.RGBA, gl.FLOAT, rgba);
            if (governed) { await fence(); sliced(now() - tu, 'gpu'); }
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.bindVertexArray(vao);
            let src = IN, dst = A;
            for (let li = 0; li < nl - 1; li++) {
                const l = L[li];
                gl.useProgram(PB.p);
                gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, src);
                gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wtex);
                gl.uniform1i(PB.u.uSrc, 0); gl.uniform1i(PB.u.uW, 1); gl.uniform1i(PB.u.uInG, Math.ceil(l.c / 4)); gl.uniform2i(PB.u.uSize, size, size); gl.uniform1i(PB.u.uAct, l.a ? 1 : 0);
                gl.viewport(0, 0, size, size);
                for (let og = 0; og < Math.ceil(l.o / 4); og += 4) {
                    for (let k = 0; k < 4; k++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, DB4[k], dst, 0, og + k);
                    gl.drawBuffers(DB4);
                    gl.uniform1i(PB.u.uRow, rows[li] + og);
                    await strips(size, size, size * Math.ceil(l.c / 4), () => gl.drawArrays(gl.TRIANGLES, 0, 3));
                }
                src = dst; dst = dst === A ? B : A;
                if (this_.onPart) this_.onPart((li + 1) / nl);       // (how far this tile is: the progress line moves inside a tile too)
            }
            for (let k = 1; k < 4; k++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, DB4[k], null, 0, 0);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, OUT, 0);
            gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
            const l = L[nl - 1];
            gl.useProgram(PL.p);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, src);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wtex);
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, IN);
            gl.uniform1i(PL.u.uSrc, 0); gl.uniform1i(PL.u.uW, 1); gl.uniform1i(PL.u.uImg, 2); gl.uniform1i(PL.u.uInG, Math.ceil(l.c / 4)); gl.uniform2i(PL.u.uSize, size, size); gl.uniform1i(PL.u.uRow, rows[nl - 1]);
            gl.viewport(0, 0, size * 2, size * 2);
            await strips(size * 2, size * 2, size * 2 * Math.ceil(l.c / 4) * 0.2, () => gl.drawArrays(gl.TRIANGLES, 0, 3));
            const px = outBuf.subarray(0, size * size * 16);
            await slot();
            tu = now();
            gl.readPixels(0, 0, size * 2, size * 2, gl.RGBA, gl.FLOAT, px);
            sliced(now() - tu, 'gpu');
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            const out = new Float32Array(size * size * 12);
            for (let i = 0, n = size * size * 4; i < n; i++) { out[i * 3] = px[i * 4]; out[i * 3 + 1] = px[i * 4 + 1]; out[i * 3 + 2] = px[i * 4 + 2]; }
            return out;
        }
        const info = { vendor: '', renderer: '' };
        try { const d = gl.getExtension('WEBGL_debug_renderer_info'); if (d) { info.renderer = gl.getParameter(d.UNMASKED_RENDERER_WEBGL); } } catch (e) { /* hidden */ }
        const this_ = { name: 'webgl2', device: 'gpu', dataType: 'float16 maps, float32 sums', buildMs: Math.round(now() - t0), tin, runRGB, onPart: null, renderer: info.renderer, lose: () => { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
        return this_;
    }

    // From the 12-channel output (HWC) and the input tile: RGB at 2x of the central region.
    function shuffle(o12, tile, tin, m, cw, ch, out, ow, ox, oy) {
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
            const si = (y + m) * tin + (x + m);
            for (let c = 0; c < 3; c++) {
                const base = tile[si * 3 + c];
                for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
                    out[(((oy + y) * 2 + a) * ow + (ox + x) * 2 + b) * 3 + c] = o12[si * 12 + c * 4 + a * 2 + b] + base;
                }
            }
        }
    }

    // ------------------------------------------------------------------ the whole picture through the network
    // rgb: Float32Array (h, w, 3) in 0..1 (sRGB as stored). Tiles of `tile` px with a margin read round the
    // edge (wrap-around: the surfaces repeat, so there is no seam where a texture meets its own copy).
    async function superResolve(rgb, w, h, report) {
        const m = eng.margin, tin = eng.tin, T = tin - 2 * m;
        const ow = w * 2, out = new Float32Array(w * 2 * h * 2 * 3);
        const tile = new Float32Array(tin * tin * 3);
        const tilesX = Math.ceil(w / T), tilesY = Math.ceil(h / T), n = tilesX * tilesY;
        let k = 0;
        for (let ty = 0; ty < tilesY; ty++) for (let tx = 0; tx < tilesX; tx++) {
            const x0 = tx * T, y0 = ty * T, cw = Math.min(T, w - x0), ch = Math.min(T, h - y0);
            tile.fill(0);
            for (let y = 0; y < tin; y++) {
                const sy = (((y0 + y - m) % h) + h) % h;
                for (let x = 0; x < tin; x++) {
                    const sx = (((x0 + x - m) % w) + w) % w, si = (sy * w + sx) * 3, di = (y * tin + x) * 3;
                    tile[di] = rgb[si]; tile[di + 1] = rgb[si + 1]; tile[di + 2] = rgb[si + 2];
                }
            }
            const t1 = now();
            if (eng.runRGB) {
                eng.onPart = report ? (f) => report((k + f * 0.98) / n) : null;
                const o = await eng.runRGB(tile, tin);
                for (let y = 0; y < ch * 2; y++) for (let x = 0; x < cw * 2; x++) {
                    const si = ((y + 2 * m) * tin * 2 + (x + 2 * m)) * 3, di = ((y0 * 2 + y) * ow + x0 * 2 + x) * 3;
                    out[di] = o[si]; out[di + 1] = o[si + 1]; out[di + 2] = o[si + 2];
                }
            } else {
                // (a tile on the NPU or the processor is one piece: it cannot be cut, and it takes nothing from the frame)
                await slot();
                const o12 = await eng.run(tile);
                sliced(now() - t1, eng.device === 'gpu' ? 'gpu' : eng.device);
                shuffle(o12, tile, tin, m, cw, ch, out, ow, x0, y0);
            }
            k++;
            if (report) report(k / n);
        }
        return out;
    }

    // Box-down of the result must give the input again (no colour shift, no drift in brightness): the difference
    // is spread back with a smooth (bilinear, wrap-around) upsampling. Once is enough for this network.
    function backProject(up, lo, w, h, nc) {
        const ow = w * 2;
        const d = new Float32Array(w * h * nc);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < nc; c++) {
            const i = ((2 * y) * ow + 2 * x) * nc + c;
            d[(y * w + x) * nc + c] = (up[i] + up[i + nc] + up[i + ow * nc] + up[i + ow * nc + nc]) * 0.25 - lo[(y * w + x) * nc + c];
        }
        // bilinear 2x: output sample X maps to x = X/2 - 0.25 (weights 0.75/0.25 between neighbours)
        for (let Y = 0; Y < h * 2; Y++) {
            const yy = Y * 0.5 - 0.25, y0 = Math.floor(yy), fy = yy - y0, ya = ((y0 % h) + h) % h, yb = (ya + 1) % h;
            for (let X = 0; X < ow; X++) {
                const xx = X * 0.5 - 0.25, x0 = Math.floor(xx), fx = xx - x0, xa = ((x0 % w) + w) % w, xb = (xa + 1) % w;
                for (let c = 0; c < nc; c++) {
                    const v = (d[(ya * w + xa) * nc + c] * (1 - fx) + d[(ya * w + xb) * nc + c] * fx) * (1 - fy) + (d[(yb * w + xa) * nc + c] * (1 - fx) + d[(yb * w + xb) * nc + c] * fx) * fy;
                    up[(Y * ow + X) * nc + c] -= v;
                }
            }
        }
        return up;
    }

    // Catmull-Rom (bicubic) 2x with wrap-around, any number of channels (normal maps, occlusion + roughness,
    // and the no-network fallback for colour).
    function bicubic2x(src, w, h, nc) {
        const cr = (t) => [((-t + 2) * t - 1) * t / 2, (((3 * t - 5) * t) * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2];
        const W0 = cr(0.75), W1 = cr(0.25);    // even outputs sit 0.25 before a source sample, odd ones 0.25 after
        const ow = w * 2, oh = h * 2;
        const tmp = new Float32Array(ow * h * nc), out = new Float32Array(ow * oh * nc);
        for (let y = 0; y < h; y++) for (let X = 0; X < ow; X++) {
            const x = X >> 1, odd = X & 1, wt = odd ? W1 : W0, b = odd ? x - 1 : x - 2;
            for (let c = 0; c < nc; c++) {
                let s = 0;
                for (let k = 0; k < 4; k++) s += wt[k] * src[(y * w + ((((b + k) % w) + w) % w)) * nc + c];
                tmp[(y * ow + X) * nc + c] = s;
            }
        }
        for (let Y = 0; Y < oh; Y++) {
            const y = Y >> 1, odd = Y & 1, wt = odd ? W1 : W0, b = odd ? y - 1 : y - 2;
            for (let X = 0; X < ow; X++) for (let c = 0; c < nc; c++) {
                let s = 0;
                for (let k = 0; k < 4; k++) s += wt[k] * tmp[(((((b + k) % h) + h) % h) * ow + X) * nc + c];
                out[(Y * ow + X) * nc + c] = s;
            }
        }
        return out;
    }
    // The no-network fallback for colour: bicubic, then a gentle unsharp mask.
    function sharpen(img, w, h, nc, amount) {
        const out = new Float32Array(img.length);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const xa = (x + w - 1) % w, xb = (x + 1) % w, ya = (y + h - 1) % h, yb = (y + 1) % h;
            for (let c = 0; c < nc; c++) {
                const v = img[(y * w + x) * nc + c];
                const blur = (img[(ya * w + x) * nc + c] + img[(yb * w + x) * nc + c] + img[(y * w + xa) * nc + c] + img[(y * w + xb) * nc + c]) * 0.25;
                out[(y * w + x) * nc + c] = v + amount * (v - blur);
            }
        }
        return out;
    }

    // ------------------------------------------------------------------ pixels in and out
    async function decodeSource(src) {
        if (src.fmt === 'ktx2') {
            if (!tr) throw new Error('no Basis transcoder in the AI worker');
            const f = new tr.KTX2File(new Uint8Array(src.bytes));
            try {
                if (!f.isValid()) throw new Error('not a KTX2 file');
                const w = f.getWidth(), h = f.getHeight();
                if (!f.startTranscoding()) throw new Error('could not start the transcoder');
                const fmt = 13;   // cTFRGBA32
                const n = f.getImageTranscodedSizeInBytes(0, 0, 0, fmt), rgba = new Uint8Array(n);
                if (!f.transcodeImage(rgba, 0, 0, 0, fmt, 0, -1, -1)) throw new Error('transcoding to RGBA failed');
                return { w, h, rgba, xy: src.layout === 'xy' };
            } finally { f.close(); f.delete(); }
        }
        // a picture file (WebP, JPEG, PNG): decoded by the browser, no colour conversion
        const bmp = await createImageBitmap(new Blob([src.bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const cv = new OffscreenCanvas(bmp.width, bmp.height), c2 = cv.getContext('2d', { willReadFrequently: true });
        c2.globalCompositeOperation = 'copy';
        c2.drawImage(bmp, 0, 0);
        const rgba = new Uint8Array(c2.getImageData(0, 0, bmp.width, bmp.height).data.buffer);
        const r = { w: bmp.width, h: bmp.height, rgba, xy: false };
        bmp.close();
        return r;
    }
    function encodeKtx2(rgba, w, h, srgb) {
        const e = new enc.BasisEncoder();
        try {
            e.setCreateKTX2File(true);
            e.setTexType(enc.basis_texture_type.cBASISTexType2D.value);
            e.setPerceptual(srgb); e.setMipSRGB(srgb); e.setKTX2AndBasisSRGBTransferFunc(srgb);
            e.setMipGen(true); e.setYFlip(false);
            e.setFormatMode(enc.basis_tex_format.cUASTC_LDR_4x4.value);
            e.setPackUASTCFlags(0);
            e.setRDOUASTC(false);
            e.setKTX2UASTCSupercompression(true);
            if (!e.setSliceSourceImage(0, rgba, w, h, 0)) throw new Error('the encoder rejected the image');
            const buf = new Uint8Array(w * h * 6 + 65536);
            const n = e.encode(buf);
            if (!n) throw new Error('the encoder produced nothing');
            return buf.slice(0, n);
        } finally { e.delete(); }
    }

    // ------------------------------------------------------------------ one texture map
    // kind: 'col' (sRGB colour: the network), 'nor' (normal map x, y: bicubic, renormalised), 'ar' (occlusion and
    // roughness: bicubic). Returns the KTX2 bytes (encode) or the RGBA pixels (tests), at 2x.
    async function job(m) {
        const t = { decode: 0, sr: 0, encode: 0 };
        await slot();
        let t0 = now();
        const s = await decodeSource(m.src);
        const { w, h } = s;
        t.decode = now() - t0; t0 = now();
        const ow = w * 2, oh = h * 2, out = new Uint8Array(ow * oh * 4);
        let how = '';
        if (m.kind === 'col') {
            const lo = new Float32Array(w * h * 3);
            for (let i = 0, n = w * h; i < n; i++) { lo[i * 3] = s.rgba[i * 4] / 255; lo[i * 3 + 1] = s.rgba[i * 4 + 1] / 255; lo[i * 3 + 2] = s.rgba[i * 4 + 2] / 255; }
            let up;
            if (eng && m.method !== 'bicubic') {
                up = await superResolve(lo, w, h, (f) => self.postMessage({ type: 'progress', id: m.id, f }));
                how = eng.name + ':' + eng.device;
            } else { up = sharpen(bicubic2x(lo, w, h, 3), ow, oh, 3, 0.35); how = 'bicubic+sharpen'; }
            await slot();
            if (m.backProject !== false) backProject(up, lo, w, h, 3);
            for (let i = 0, n = ow * oh; i < n; i++) {
                out[i * 4] = Math.max(0, Math.min(255, Math.round(up[i * 3] * 255)));
                out[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(up[i * 3 + 1] * 255)));
                out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(up[i * 3 + 2] * 255)));
                out[i * 4 + 3] = 255;
            }
        } else {
            // two channels: from a KTX2 'xy' file red and alpha, from a picture red and green
            const lo = new Float32Array(w * h * 2);
            for (let i = 0, n = w * h; i < n; i++) { lo[i * 2] = s.rgba[i * 4] / 255; lo[i * 2 + 1] = s.rgba[i * 4 + (s.xy ? 3 : 1)] / 255; }
            await slot();
            const up = bicubic2x(lo, w, h, 2);
            how = 'bicubic';
            for (let i = 0, n = ow * oh; i < n; i++) {
                let a = up[i * 2], b = up[i * 2 + 1];
                if (m.kind === 'nor') {
                    // renormalise: x, y in -1..1 with x^2 + y^2 <= 1 (z is rebuilt by the shader)
                    let x = a * 2 - 1, y = b * 2 - 1;
                    const l2 = x * x + y * y;
                    if (l2 > 0.9999) { const k = 0.99995 / Math.sqrt(l2); x *= k; y *= k; }
                    a = x * 0.5 + 0.5; b = y * 0.5 + 0.5;
                    how = 'bicubic+renormalised';
                }
                const ra = Math.max(0, Math.min(255, Math.round(a * 255))), gb = Math.max(0, Math.min(255, Math.round(b * 255)));
                out[i * 4] = ra; out[i * 4 + 1] = ra; out[i * 4 + 2] = ra; out[i * 4 + 3] = gb;     // the 'xy' layout of the HD pack
            }
        }
        t.sr = now() - t0; t0 = now();
        if (m.encode === false) return { result: { w: ow, h: oh, rgba: out, how, t }, transfer: [out.buffer] };
        if (!enc) throw new Error('no Basis encoder in the AI worker');
        // (packing the result is one step on this background thread that cannot be cut or stopped: it is begun only on a grant)
        await slot();
        const bytes = encodeKtx2(out, ow, oh, m.kind === 'col');
        t.encode = now() - t0;
        return { result: { w: ow, h: oh, bytes, how, t }, transfer: [bytes.buffer] };
    }

    // Is the engine's output what the network should give? (a 16 px test picture and its expected output, made by
    // web/tools/aiupscale/makeweights.py with the reference implementation)
    async function selfTest(e) {
        if (!NET.test) return { ok: true, err: 0 };
        const T = NET.test, n = T.size;
        let o12;
        if (e.test) o12 = await e.test(T.input);
        else if (e.runRGB) {
            const rgb = await e.runRGB(T.input, n);
            o12 = new Float32Array(n * n * 12);
            for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++)
                o12[(y * n + x) * 12 + c * 4 + a * 2 + b] = rgb[((y * 2 + a) * n * 2 + x * 2 + b) * 3 + c] - T.input[(y * n + x) * 3 + c];
        } else return { ok: true, err: 0 };
        let err = 0;
        for (let i = 0; i < o12.length; i++) err = Math.max(err, Math.abs(o12[i] - T.output[i]) || (Number.isNaN(o12[i]) ? 9 : 0));
        return { ok: err < 0.03, err: +err.toFixed(4) };
    }

    async function init(m) {
        const t0 = now();
        NET = parseWeights(m.weights);
        if (m.basis && m.basis.tr) { (0, eval)(m.basis.tr.js); tr = await self.BASIS({ wasmBinary: m.basis.tr.wasm }); tr.initializeBasis(); }
        if (m.basis && m.basis.enc) { (0, eval)(m.basis.enc.js); enc = await self.BASIS({ wasmBinary: m.basis.enc.wasm }); enc.initializeBasis(); }
        governed = !!m.governed;
        const tried = [];
        for (const p of m.prefer || []) {
            // (building an engine compiles shaders or a graph: only on the title screen or in a pause)
            await slot(true);
            const t1 = now();
            try {
                let e;
                if (p.startsWith('webnn-')) { e = await webnnEngine(p.slice(6), m.tileNN + 2 * m.margin); }
                else if (p === 'webgl2') e = glEngine(m.tileGL + 2 * m.margin);
                else continue;
                e.margin = m.margin;
                const st = await selfTest(e);
                tried.push({ path: p, ok: st.ok, err: st.err, ms: Math.round(now() - t1), dataType: e.dataType, layout: e.layout, renderer: e.renderer });
                if (!st.ok) { if (e.lose) e.lose(); continue; }
                eng = e;
                break;
            } catch (err) {
                tried.push({ path: p, ok: false, error: String(err && err.message || err).slice(0, 200), ms: Math.round(now() - t1) });
            }
        }
        return { engine: eng ? eng.name : 'none', device: eng ? eng.device : 'none', dataType: eng ? eng.dataType : '', tried, ms: Math.round(now() - t0), encoder: !!enc, transcoder: !!tr, name: NET.meta.name };
    }

    self.onmessage = async (e) => {
        const m = e.data;
        try {
            if (m.type === 'init') self.postMessage({ id: m.id, result: await init(m) });
            else if (m.type === 'job') { const r = await job(m); self.postMessage({ id: m.id, result: r.result }, r.transfer); }
            else if (m.type === 'grant') onGrant(m);
            else if (m.type === 'duty') { /* (round 20's share of the device: the grants replace it) */ }
            else if (m.type === 'bench') {
                // n tiles of the engine's own size: milliseconds per tile, and per megapixel of input
                const tin = eng.tin, T = tin - 2 * eng.margin, tile = new Float32Array(tin * tin * 3).map(() => Math.random());
                const g0 = governed; governed = false;
                const t0 = now();
                for (let i = 0; i < (m.n || 2); i++) { if (eng.runRGB) await eng.runRGB(tile, tin); else await eng.run(tile); }
                const ms = (now() - t0) / (m.n || 2);
                governed = g0;
                self.postMessage({ id: m.id, result: { msPerTile: Math.round(ms), tile: T, tin, msPerMP: Math.round(ms * 1048576 / (T * T)) } });
            }
        } catch (err) {
            self.postMessage({ id: m.id, error: String(err && err.message || err) });
        }
    };
}
