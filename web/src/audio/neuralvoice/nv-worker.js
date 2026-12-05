// The neural voices' worker (round 22). NOT a module of the game's bundle: this file, with the text front end
// (front.js) written before it, is put in the voices folder beside the page (web/tools/voices/worker_source.mjs,
// used by fetch_voices.mjs and web/build.mjs) and started from there as a Worker, so that neither the speech model
// nor the dictionary is ever on the game's own thread, and the page itself needs no new permission (the desktop
// app's page has no 'unsafe-eval'; a worker file of the app's own address may compile WebAssembly).
//
//   -> { type: 'init', base, manifest }          load ONNX Runtime Web (WebAssembly, on the processor), the model, the
//                                                voices, the dictionary
//   <- { type: 'ready', ms, threads, words } | { type: 'failed', error }
//   -> { type: 'synth', id, text, accent, a, b, w, speed }      text: speakable; voice a mixed with voice b by w (0..1)
//   <- { type: 'audio', id, pcm: Int16Array, env: Uint8Array, sr, secs, ms, ps }   env: mouth openness, 50 values a second
//      | { type: 'error', id, error }
/* global nvSetLexicon, nvPhonemes, nvTokens */
const NV_API = 1, NV_ENV_HZ = 50;
let nvOrt = null, nvSession = null, nvVoices = null, nvRows = 0, nvDim = 0, nvSR = 24000, nvBusy = Promise.resolve(), nvVocab = null, nvEnd = 10, nvWords = 0;

function nvHalfToFloat(u16) {
    const out = new Float32Array(u16.length);
    for (let i = 0; i < u16.length; i++) {
        const h = u16[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
        out[i] = e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * Math.pow(2, e - 15);
    }
    return out;
}
async function nvBytes(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }

async function nvInit(m) {
    const t0 = performance.now(), base = m.base, man = m.manifest;
    if (!man || man.api !== NV_API) throw new Error('the voices folder is of another version');
    importScripts(base + 'ort.wasm.min.js');
    nvOrt = self.ort;
    const threads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
    nvOrt.env.wasm.wasmPaths = base;
    nvOrt.env.wasm.numThreads = threads;
    nvOrt.env.wasm.proxy = false;
    nvOrt.env.logLevel = 'error';
    // (round 23: the data files may be elsewhere than the code: the optional HD pack, audio/neuralvoice/index.js)
    const data = m.data || base;
    const [model, vb, lex] = await Promise.all([nvBytes(data + 'nv-model.onnx'), nvBytes(data + 'nv-voices.bin'), fetch(data + 'nv-lexicon.json').then((r) => { if (!r.ok) throw new Error('the dictionary is missing'); return r.json(); })]);
    nvSetLexicon(lex.words); nvWords = Object.keys(lex.words).length;
    nvVocab = man.vocab; nvEnd = man.endToken || 10;
    nvRows = man.rows; nvDim = man.dim; nvSR = man.sampleRate || 24000;
    if (vb.byteLength !== man.voices.length * nvRows * nvDim * 2) throw new Error('the voices file has the wrong size');
    nvVoices = nvHalfToFloat(new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1));
    nvSession = await nvOrt.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    // (the first run of a session is slow: it is made here, on a few silent symbols, not on the first line)
    await nvRun(Int32Array.from([0, 16, 4, 10, 0]), 0, 0, 0, 1);
    return { ms: performance.now() - t0, threads, words: nvWords };
}

async function nvRun(tokens, a, b, w, speed) {
    const n = tokens.length, row = Math.min(n - 1, nvRows - 1);
    const ids = new BigInt64Array(n);
    for (let i = 0; i < n; i++) ids[i] = BigInt(tokens[i]);
    const style = new Float32Array(nvDim), oa = (a * nvRows + row) * nvDim, ob = (b * nvRows + row) * nvDim;
    for (let i = 0; i < nvDim; i++) style[i] = nvVoices[oa + i] * (1 - w) + nvVoices[ob + i] * w;
    const T = nvOrt.Tensor;
    const out = await nvSession.run({ input_ids: new T('int64', ids, [1, n]), style: new T('float32', style, [1, nvDim]), speed: new T('float32', Float32Array.of(speed), [1]) });
    const wav = out.waveform.data, dur = out.durations.data;
    // (as the model's own code does: the long pause before the first sound and the end mark's frames are cut)
    let total = 0;
    for (let i = 0; i < dur.length; i++) total += Number(dur[i]);
    const spf = Math.max(1, Math.round(wav.length / Math.max(1, total)));
    const lead = Math.max(0, Number(dur[0]) - 1) * spf, trail = Math.max(0, Number(dur[dur.length - 1]) - 1) * spf;
    const from = lead + trail + spf < wav.length ? lead : 0, to = lead + trail + spf < wav.length ? wav.length - trail : wav.length;
    const len = to - from, pcm = new Int16Array(len), fade = Math.min(120, len >> 3);
    for (let i = 0; i < len; i++) {
        let v = wav[from + i];
        if (i < fade) v *= i / fade; else if (i >= len - fade) v *= (len - 1 - i) / fade;
        pcm[i] = v > 1 ? 32767 : v < -1 ? -32767 : Math.round(v * 32767);
    }
    // the mouth: loudness in windows of 1/50 s, as a share of the line's loudest window, with a soft knee
    const win = Math.round(nvSR / NV_ENV_HZ), ne = Math.ceil(len / win), rms = new Float32Array(ne);
    let top = 1e-6;
    for (let k = 0; k < ne; k++) {
        let s = 0; const e = Math.min(len, (k + 1) * win);
        for (let i = k * win; i < e; i++) { const v = pcm[i] / 32768; s += v * v; }
        rms[k] = Math.sqrt(s / Math.max(1, e - k * win));
        if (rms[k] > top) top = rms[k];
    }
    const env = new Uint8Array(ne);
    for (let k = 0; k < ne; k++) {
        const x = rms[k] / top, sm = k > 0 && k < ne - 1 ? (rms[k - 1] / top + 2 * x + rms[k + 1] / top) * 0.25 : x;
        env[k] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.max(0, sm - 0.04) / 0.96, 0.6))));
    }
    return { pcm, env, secs: len / nvSR };
}

self.onmessage = (e) => {
    const m = e.data || {};
    if (m.type === 'init') {
        nvBusy = nvBusy.then(() => nvInit(m)).then((r) => self.postMessage({ type: 'ready', api: NV_API, ms: r.ms, threads: r.threads, words: r.words }), (err) => self.postMessage({ type: 'failed', error: String((err && err.message) || err) }));
    } else if (m.type === 'synth') {
        nvBusy = nvBusy.then(async () => {
            const t0 = performance.now();
            try {
                if (!nvSession) throw new Error('not ready');
                const ps = nvPhonemes(String(m.text), m.accent || null), tokens = nvTokens(ps, nvVocab, nvEnd);
                if (tokens.length < 4 || tokens.length > nvRows) throw new Error('nothing to say, or too long');
                const r = await nvRun(tokens, m.a | 0, m.b | 0, +m.w || 0, +m.speed || 1);
                self.postMessage({ type: 'audio', id: m.id, pcm: r.pcm, env: r.env, sr: nvSR, secs: r.secs, ms: performance.now() - t0, ps }, [r.pcm.buffer, r.env.buffer]);
            } catch (err) { self.postMessage({ type: 'error', id: m.id, error: String((err && err.message) || err) }); }
        });
    }
};
