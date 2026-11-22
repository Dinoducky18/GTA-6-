// The engine voice (audio/dsp.js) as a WebAudio source. It runs in an AudioWorklet whose
// code is handed over as a data: URL (a Blob URL as the second try), so that it works
// from file:// with nothing else to fetch. Where there is no AudioWorklet (old Safari)
// or it will not load, the same voice runs on the main thread in a ScriptProcessorNode. Both take the same three parameters, and both can be
// automated ahead of time: rpm, load (0..1) and ignition (0 off, 1 on with the starter,
// 2 on and already running).

import { engineDSP } from './dsp.js';

const DEFAULTS = { rpm: 800, load: 0, ignition: 0 };
const NAMES = ['rpm', 'load', 'ignition'];

function workletSource() {
    return `const EngineVoice = (${engineDSP.toString()})();
class NHEngine extends AudioWorkletProcessor {
    static get parameterDescriptors() {
        return [
            { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 30000, automationRate: 'k-rate' },
            { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
            { name: 'ignition', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
        ];
    }
    constructor(options) {
        super();
        const o = options.processorOptions;
        this.voice = new EngineVoice(sampleRate, o.cfg, o.seed);
        this.port.onmessage = (e) => {
            if (e.data && e.data.cfg) this.voice.setType(e.data.cfg);
            if (e.data && e.data.ping) this.port.postMessage({ pong: e.data.ping });
        };
    }
    process(inputs, outputs, p) {
        const out = outputs[0][0];
        if (out) this.voice.process(out, 0, out.length, p.rpm[0], p.load[0], p.ignition[0]);
        return true;
    }
}
registerProcessor('nh-engine', NHEngine);`;
}

const modules = new WeakMap();      // context -> promise that the worklet module is loaded
function loadModule(ctx) {
    let p = modules.get(ctx);
    if (!p) {
        // A page opened from file:// has no origin of its own, and Chromium then refuses a
        // worklet module from a Blob URL ("blob:null/..."); a data: URL carries the same
        // text and loads there. The Blob URL is the second try, for browsers that are
        // the other way round.
        const src = workletSource();
        p = ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(src)).catch(() => {
            const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
            return ctx.audioWorklet.addModule(url).then(() => { URL.revokeObjectURL(url); });
        });
        modules.set(ctx, p);
    }
    return p;
}

export class EngineSynth {
    // cfg: an entry of ENGINES (dsp.js) with idle and redline filled in.
    constructor(ctx, cfg, seed = 1) {
        this.ctx = ctx;
        this.cfg = cfg;
        this.seed = seed;
        this.out = ctx.createGain();
        this.mode = 'starting';       // then 'worklet', 'script' or 'none'
        this.params = null;
        this.voice = null;
        this.pings = 0;
        this.ready = this.start();
    }

    async start() {
        const ctx = this.ctx;
        if (!EngineSynth.noWorklet && ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
            try {
                await loadModule(ctx);
                const node = new AudioWorkletNode(ctx, 'nh-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { cfg: this.cfg, seed: this.seed } });
                this.params = {};
                for (const n of NAMES) this.params[n] = node.parameters.get(n);
                node.connect(this.out);
                this.node = node;
                this.mode = 'worklet';
                return;
            } catch (e) { this.workletError = String(e && e.message || e); /* fall through to the main-thread voice */ }
        }
        this.fallback();
    }

    // The same voice on the main thread. Its parameters arrive as constant signals on
    // the processor's three input channels, so they are AudioParams like the worklet's.
    fallback() {
        const ctx = this.ctx;
        if (!ctx.createScriptProcessor || !ctx.createConstantSource) { this.mode = 'none'; return; }
        const Voice = engineDSP();
        const voice = this.voice = new Voice(ctx.sampleRate, this.cfg, this.seed);
        const sp = ctx.createScriptProcessor(1024, 3, 1);
        const merge = ctx.createChannelMerger(3);
        this.params = {};
        NAMES.forEach((n, i) => {
            const c = ctx.createConstantSource();
            c.offset.value = DEFAULTS[n];
            c.connect(merge, 0, i);
            c.start();
            this.params[n] = c.offset;
        });
        merge.connect(sp);
        sp.onaudioprocess = (e) => {
            const ib = e.inputBuffer, out = e.outputBuffer.getChannelData(0);
            const r = ib.getChannelData(0), l = ib.getChannelData(1), g = ib.getChannelData(2);
            for (let o = 0; o < out.length; o += 128) voice.process(out, o, Math.min(128, out.length - o), r[o], l[o], g[o]);
        };
        sp.connect(this.out);
        this.node = sp;
        this.mode = 'script';
    }

    // Resolves once the worklet has taken in everything sent so far. Rendering to a
    // file waits for this: offline, the samples would otherwise be computed before the
    // message with the engine type arrives.
    sync() {
        if (this.mode !== 'worklet') return Promise.resolve();
        return new Promise((resolve) => {
            const id = ++this.pings, port = this.node.port;
            const heard = (e) => { if (e.data && e.data.pong === id) { port.removeEventListener('message', heard); resolve(); } };
            port.addEventListener('message', heard);
            port.start();
            port.postMessage({ ping: id });
        });
    }

    setType(cfg) {
        this.cfg = cfg;
        if (this.mode === 'worklet') this.node.port.postMessage({ cfg });
        else if (this.voice) this.voice.setType(cfg);
    }
}
// set to true to try the main-thread voice where an AudioWorklet exists (the tests do)
EngineSynth.noWorklet = false;
