// Where the time of a frame goes, and what the long frames were made of.
//
// The game loop calls lap(name, t) after each part; a frame's parts are kept as sums
// (for averages) and, when a frame is long, as that frame's own list (the "hitch log").
// report() turns it into text a player can copy from the pause menu and send.
//
//   const p = game.perf; let t = p.now();
//   ...; t = p.lap('traffic', t);
//
// Cost: a performance.now() per lap; no allocation except when a hitch is recorded.

const MAX_PARTS = 96;
const RING = 900;          // frames kept for the histogram (15 s at 60 fps)
const HITCHES = 40;

export class Perf {
    constructor() {
        this.names = [];
        this.index = new Map();
        this.cur = new Float64Array(MAX_PARTS);      // this frame, ms per part
        this.sum = new Float64Array(MAX_PARTS);      // all frames
        this.max = new Float64Array(MAX_PARTS);      // the worst single frame of each part
        this.over4 = new Uint32Array(MAX_PARTS);     // frames in which the part took over 4 ms (a quarter of a frame at 60 fps)
        this.over12 = new Uint32Array(MAX_PARTS);    // ... over 12 ms: that frame is late whatever else happens
        this.frames = 0;
        this.ring = new Float32Array(RING);          // frame intervals, ms
        this.ringAt = 0;
        this.hitches = [];
        this.heavy = [];             // the frames with the most script time, whatever the frame interval was (for the tests)
        this.notes = [];             // one-off events worth knowing about when reading a hitch (a save, a quality change)
        this.median = 16.7;
        this.sinceMedian = 0;
        this.start = 0;
        this.counters = null;        // what the renderer held last frame (programs, textures, geometries)
        this.pendingNote = '';
        this.enabled = true;
    }

    now() { return performance.now(); }

    id(name) {
        let i = this.index.get(name);
        if (i === undefined) {
            i = this.names.length;
            if (i >= MAX_PARTS) return MAX_PARTS - 1;
            this.names.push(name);
            this.index.set(name, i);
        }
        return i;
    }

    // Time since t goes to the part called name; returns the time now (the next part's t).
    lap(name, t) {
        const n = performance.now();
        this.cur[this.id(name)] += n - t;
        return n;
    }

    // Something that happened this frame and may explain a long one.
    note(text) { this.pendingNote = this.pendingNote ? this.pendingNote + ', ' + text : text; }

    // End of a frame: interval is the time since the previous frame started (what the
    // player feels), script the time spent in the game's own code this frame.
    frame(interval, script, renderer, playing) {
        const cur = this.cur, n = this.names.length;
        if (playing) {
            this.frames++;
            for (let i = 0; i < n; i++) { const c = cur[i]; this.sum[i] += c; if (c > this.max[i]) this.max[i] = c; if (c > 4) { this.over4[i]++; if (c > 12) this.over12[i]++; } }
            this.ring[this.ringAt] = interval; this.ringAt = (this.ringAt + 1) % RING;
            // the usual frame, re-estimated now and then from the ring
            if (++this.sinceMedian >= 120) { this.sinceMedian = 0; this.median = this.percentile(0.5); }
            // the heaviest frames by script time
            if (this.frames > 30 && (this.heavy.length < 20 || script > this.heavy[this.heavy.length - 1].script)) {
                const parts = [];
                for (let i = 0; i < n; i++) if (cur[i] > 0.3) parts.push([this.names[i], cur[i]]);
                parts.sort((a, b) => b[1] - a[1]);
                this.heavy.push({ frame: this.frames, at: performance.now() - this.start, script, interval, parts: parts.slice(0, 5), note: this.pendingNote });
                this.heavy.sort((a, b) => b.script - a.script);
                if (this.heavy.length > 20) this.heavy.length = 20;
            }
            const info = renderer && renderer.info;
            const c = info ? { programs: info.programs ? info.programs.length : 0, textures: info.memory.textures, geometries: info.memory.geometries } : null;
            const was = this.counters;
            // long: well over the usual frame, and over two frames at 60 fps
            if (this.frames > 30 && interval > Math.max(34, this.median * 2.2)) {
                const parts = [];
                for (let i = 0; i < n; i++) if (cur[i] > 0.5) parts.push([this.names[i], cur[i]]);
                parts.sort((a, b) => b[1] - a[1]);
                const h = {
                    frame: this.frames, at: performance.now() - this.start, interval, script, parts: parts.slice(0, 6),
                    newPrograms: c && was ? c.programs - was.programs : 0, newTextures: c && was ? c.textures - was.textures : 0, newGeometries: c && was ? c.geometries - was.geometries : 0,
                    note: this.pendingNote,
                };
                if (this.hitches.length >= HITCHES) {
                    // keep the worst ones
                    let least = 0;
                    for (let i = 1; i < this.hitches.length; i++) if (this.hitches[i].interval < this.hitches[least].interval) least = i;
                    if (this.hitches[least].interval < h.interval) this.hitches[least] = h;
                } else this.hitches.push(h);
            }
            this.counters = c;
        }
        this.pendingNote = '';
        cur.fill(0, 0, n);
    }

    percentile(p) {
        const n = Math.min(this.frames, RING);
        if (n < 5) return 16.7;
        const a = Array.from(this.ring.subarray(0, n)).sort((x, y) => x - y);
        return a[Math.min(n - 1, Math.floor(p * n))];
    }

    reset() {
        this.sum.fill(0); this.max.fill(0); this.over4.fill(0); this.over12.fill(0); this.frames = 0; this.ringAt = 0; this.hitches.length = 0; this.heavy.length = 0; this.sinceMedian = 0; this.counters = null;
        this.start = performance.now();
    }

    // Numbers for tests and tools.
    summary() {
        const n = this.names.length, f = Math.max(1, this.frames);
        const parts = [];
        for (let i = 0; i < n; i++) parts.push({ name: this.names[i], avg: this.sum[i] / f, max: this.max[i], over4: this.over4[i], over12: this.over12[i] });
        parts.sort((a, b) => b.avg - a.avg);
        return {
            frames: this.frames, p50: this.percentile(0.5), p95: this.percentile(0.95), p99: this.percentile(0.99), worst: this.percentile(1),
            parts, hitches: this.hitches.slice().sort((a, b) => b.interval - a.interval), heavy: this.heavy.slice(),
        };
    }

    // The same as text, for the pause menu's "Performance report".
    report(header = '') {
        const s = this.summary();
        const ms = (v) => v.toFixed(1);
        const lines = [];
        if (header) lines.push(header);
        lines.push(`Frames measured: ${s.frames}. Frame time: usual ${ms(s.p50)} ms (${(1000 / Math.max(0.1, s.p50)).toFixed(0)} fps), 95% under ${ms(s.p95)} ms, 99% under ${ms(s.p99)} ms, worst ${ms(s.worst)} ms.`);
        lines.push('Average script time per frame, by part (ms; in brackets the worst single frame, then the number of frames in which the part took over 4 ms and over 12 ms):');
        for (const p of s.parts.slice(0, 16)) if (p.avg > 0.02 || p.max > 2) lines.push(`  ${p.name}: ${p.avg.toFixed(2)} (${ms(p.max)}; ${p.over4}, ${p.over12})`);
        lines.push(`Long frames recorded: ${s.hitches.length}${s.hitches.length ? ' (the worst first)' : ''}`);
        for (const h of s.hitches.slice(0, 12)) {
            const extra = [];
            if (h.newPrograms > 0) extra.push(`${h.newPrograms} new shader program(s)`);
            if (h.newTextures > 0) extra.push(`${h.newTextures} new texture(s)`);
            if (h.newGeometries > 0) extra.push(`${h.newGeometries} new geometr${h.newGeometries === 1 ? 'y' : 'ies'}`);
            if (h.note) extra.push(h.note);
            lines.push(`  ${ms(h.interval)} ms at ${(h.at / 1000).toFixed(0)} s (script ${ms(h.script)} ms): ${h.parts.map((p) => `${p[0]} ${ms(p[1])}`).join(', ') || 'nothing in the game code'}${extra.length ? ' | ' + extra.join(', ') : ''}`);
        }
        return lines.join('\n');
    }
}
