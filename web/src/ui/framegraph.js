// The frame-time graph (round 20): Settings, Frame-time graph, or F3.
//
//   bars       the last 240 frames, one bar each, as tall as the frame was long (the scale fits twice the
//              target), coloured against the target frame time (1000 / the frame-rate cap): green on time,
//              yellow up to the late limit (the target and half a refresh), red late; a blue line at the target
//   figures    average frames a second, the 1 % low and the 0.1 % low (over the last 2048 frames, about half
//              a minute), the graphics chip's time where the browser measures it, the drawn share of the
//              picture (with dynamic resolution's factor)
//   breakdown  where the frame's time went, averaged over the last half second, from the game's own timing
//              hooks (core/perf.js laps): render, physics, AI, streaming, audio, and GC/other (the laps that are
//              none of these, and the time of a late frame that no hook accounts for: garbage collection, the
//              browser, the driver)
//
// Cost: nothing at all while hidden (the game asks one setting a frame; nothing is made until it is first
// shown). Shown: one 2D canvas of 340 x 144 CSS pixels; each frame writes two numbers into rings and redraws
// the bars as three filled paths; the figures and the breakdown are worked out and written twice a second.
// Nothing is allocated per frame (the text is made only at those two updates a second).

import { saveSettings } from '../core/settings.js';

const BARS = 240, LONG = 2048, CATS = 6;
const CAT_NAMES = ['render', 'physics', 'AI', 'streaming', 'audio', 'GC/other'];
const CAT_SHORT = ['render', 'physics', 'AI', 'streaming', 'audio', 'GC/other'];
const CAT_COLORS = ['#00abeb', '#ffc837', '#ff8bd0', '#9be36b', '#c9a7ff', '#cfd8ee'];
// a lap's name to its kind (core/perf.js names; the systems lap under their own names)
function kindOf(name) {
    const n = String(name);
    if (/^(draw|sky|water|reflection probe|landmarks and rain|vehicle visuals|hud|ui|camera)$/i.test(n)) return 0;
    if (/physics|soft body|car bodies|debris|ragdoll|player|controls|collide|weapons/i.test(n)) return 1;
    if (/people|traffic|police|animal|crowd|officer|gang|crew|wanted|ped|\bai\b|foes|encounter|drivers?/i.test(n)) return 2;
    if (/stream|instances|building kit|terrain|city other|interiors|lots|chunk/i.test(n)) return 3;
    if (/audio|sound|music|radio/i.test(n)) return 4;
    return 5;
}

export class FrameGraph {
    constructor(game) {
        this.game = game;
        this.shown = false;
        this.el = null;
        this.ring = new Float32Array(BARS); this.at = 0; this.n = 0;
        this.long = new Float32Array(LONG); this.lAt = 0; this.lN = 0;
        this.sorted = new Float32Array(LONG);
        this.kinds = new Int8Array(128).fill(-1); this.known = 0;
        this.acc = new Float64Array(CATS); this.accN = 0; this.accT = 0;
        this.avg = new Float64Array(CATS);
        this.fig = { fps: 0, low1: 0, low01: 0, gpu: -1, scale: 1, dyn: false };
        this.text = ['', '', '', ''];
        this.dirty = true;
    }

    // Settings, Frame-time graph and F3 are the same switch (kept with the settings)
    toggle() {
        const s = this.game.settings;
        s.perfGraph = !s.perfGraph;
        try { saveSettings(s); } catch (e) { /* only remembered for this session */ }
        if (!s.perfGraph) this.hide();
    }

    make() {
        if (this.el || typeof document === 'undefined') return;
        const c = document.createElement('canvas');
        c.id = 'framegraph';
        const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
        this.W = 340; this.H = 144; this.dpr = dpr;
        c.width = Math.round(this.W * dpr); c.height = Math.round(this.H * dpr);
        c.style.cssText = 'position:absolute;left:0.45rem;top:3.3rem;width:340px;height:144px;z-index:9;pointer-events:none;border-radius:0.35rem;background:rgba(5,26,83,0.78)';
        (document.getElementById('app') || document.body).appendChild(c);
        this.el = c;
        this.ctx = c.getContext('2d');
        this.ctx.scale(dpr, dpr);
    }
    hide() { if (this.el) this.el.style.display = 'none'; this.shown = false; }

    // One frame: its interval (ms) and the frame's laps (core/perf.js, before it clears them).
    frame(ms, perf, playing) {
        const s = this.game.settings;
        if (!s.perfGraph) { this.hide(); return; }
        if (!this.el) this.make();
        if (!this.el) return;
        if (!this.shown) { this.el.style.display = ''; this.shown = true; }
        if (!(ms > 0)) return;
        this.ring[this.at] = ms; this.at = (this.at + 1) % BARS; if (this.n < BARS) this.n++;
        this.long[this.lAt] = ms; this.lAt = (this.lAt + 1) % LONG; if (this.lN < LONG) this.lN++;
        // the breakdown: this frame's laps by kind
        if (perf) {
            const names = perf.names, cur = perf.cur, K = this.kinds;
            while (this.known < names.length && this.known < K.length) { K[this.known] = kindOf(names[this.known]); this.known++; }
            let tracked = 0;
            for (let i = 0; i < names.length && i < K.length; i++) { const v = cur[i]; if (v > 0) { this.acc[K[i]] += v; tracked += v; } }
            const budget = this.budget || 16.7;
            if (ms > budget && ms > tracked) this.acc[5] += ms - Math.max(budget, tracked);
        }
        this.accN++; this.accT += ms;
        if (this.accT >= 500) this.update();
        this.draw();
    }

    // twice a second: the figures and the text
    update() {
        const g = this.game, F = this.fig;
        for (let k = 0; k < CATS; k++) { this.avg[k] = this.acc[k] / Math.max(1, this.accN); this.acc[k] = 0; }
        this.accN = 0; this.accT = 0;
        const fps = g.tuner && g.tuner.goalFps ? g.tuner.goalFps(g) : g.settings.fpsCap > 0 ? g.settings.fpsCap : 60;
        this.budget = 1000 / Math.max(10, fps);
        const period = g.pacing && g.pacing.measured ? g.pacing.period : 16.7;
        this.late = this.budget + period * 0.5;
        const n = this.lN, a = this.sorted.subarray(0, n);
        let sum = 0;
        for (let i = 0; i < n; i++) { a[i] = this.long[i]; sum += a[i]; }
        a.sort();
        F.fps = n ? 1000 / (sum / n) : 0;
        F.low1 = n ? 1000 / a[Math.min(n - 1, Math.floor(n * 0.99))] : 0;
        F.low01 = n ? 1000 / a[Math.min(n - 1, Math.floor(n * 0.999))] : 0;
        const gt = g.post && g.post.pipeline && g.post.pipeline.gpuT;
        F.gpu = gt && gt.ok && gt.ms > 0 ? gt.ms : -1;
        const pl = g.post && g.post.pipeline;
        F.scale = pl ? pl.scale : 1;
        F.dyn = !!(g.dynRes && g.dynRes.on);
        this.text[0] = `${F.fps.toFixed(0)} fps avg  1% ${F.low1.toFixed(0)}  0.1% ${F.low01.toFixed(0)}  target ${fps.toFixed(0)}`;
        this.text[1] = `${F.gpu >= 0 ? `gpu ${F.gpu.toFixed(1)} ms  ` : ''}drawn ${Math.round(F.scale * 100)} %${F.dyn ? (g.dynRes.lock ? `  picture size ${Math.round(g.dynRes.scale * 100)} % (held 50-100 % for the slowest frames)` : ` (dynamic ${Math.round(g.dynRes.scale * 100)} %)`) : ''}`;
        // (under the frame counter when it is shown: its height changes with its lines)
        const fm = typeof document !== 'undefined' ? document.getElementById('fpsmeter') : null;
        const top = fm && !fm.classList.contains('hidden') && fm.offsetHeight ? fm.offsetTop + fm.offsetHeight + 6 : 6;
        if (top !== this.top) { this.top = top; this.el.style.top = `${top}px`; }
        const av = this.avg;
        this.text[2] = `${CAT_SHORT[0]} ${av[0].toFixed(1)}  ${CAT_SHORT[1]} ${av[1].toFixed(1)}  ${CAT_SHORT[2]} ${av[2].toFixed(1)} ms`;
        this.text[3] = `${CAT_SHORT[3]} ${av[3].toFixed(1)}  ${CAT_SHORT[4]} ${av[4].toFixed(1)}  ${CAT_SHORT[5]} ${av[5].toFixed(1)} ms`;
    }

    draw() {
        const x = this.ctx, W = this.W, H = this.H;
        const top = 52, gh = H - top - 4;           // the bars' area
        const budget = this.budget || 16.7, late = this.late || budget + 8.3;
        const max = budget * 2.2, k = gh / max, bw = W / BARS;
        x.clearRect(0, 0, W, H);
        // the bars in three colours, one path each
        for (let pass = 0; pass < 3; pass++) {
            x.beginPath();
            for (let j = 0; j < this.n; j++) {
                const i = (this.at - this.n + j + BARS) % BARS, v = this.ring[i];
                const c = v <= budget * 1.05 ? 0 : v <= late ? 1 : 2;
                if (c !== pass) continue;
                const h = Math.min(gh, v * k);
                x.rect((BARS - this.n + j) * bw, H - 4 - h, Math.max(1, bw - 0.2), h);
            }
            x.fillStyle = pass === 0 ? '#3ddc84' : pass === 1 ? '#ffc837' : '#ff5a6e';
            x.fill();
        }
        // the target
        const ty = H - 4 - budget * k;
        x.fillStyle = '#00abeb'; x.fillRect(0, ty, W, 1);
        // the text
        x.font = '600 9.5px ui-monospace, Menlo, Consolas, monospace';
        x.fillStyle = '#fff6ee'; x.fillText(this.text[0], 5, 12);
        x.fillStyle = '#cfd8ee'; x.fillText(this.text[1], 5, 24);
        x.fillStyle = '#9fb3dd'; x.fillText(this.text[2], 5, 36); x.fillText(this.text[3], 5, 48);
    }

    report() { return { shown: this.shown, frames: this.n, fps: +this.fig.fps.toFixed(1), low1: +this.fig.low1.toFixed(1), low01: +this.fig.low01.toFixed(1), parts: Array.from(this.avg, (v) => +v.toFixed(2)), names: CAT_NAMES.slice() }; }
}
