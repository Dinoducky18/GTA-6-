// The graphics chip's own time for a frame, read from the browser's timer queries
// (EXT_disjoint_timer_query_webgl2) where it has them.
//
// One query brackets the whole frame (everything Pipeline.render draws). Its result is not
// asked for until a few frames later (asking at once would make the page wait for the chip),
// at most two queries are read in a frame, and a query the chip has not finished is left
// alone. A result is thrown away when the browser says the timer was disturbed (the
// "disjoint" flag: a power change, the window moved to another chip), which is its own way
// of saying the number is not true. Where the extension is missing nothing is made and
// nothing is shown (`ok` is false, `ms` is -1).
//
// The figures: `ms` follows the frame (a slow average, about the last half second at 30 a
// second), `mean` and `p95` are over the last 240 results (about eight seconds at 30 a second).

export const LAG = 3;               // frames a query is left before it is asked for
const RING = 240;

export class GpuTimer {
    // gl: a WebGL2 context. Returns an object with ok === false when the extension is missing.
    constructor(gl) {
        this.gl = gl;
        this.ext = null;
        try { this.ext = gl && gl.getExtension ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null; } catch (e) { this.ext = null; }
        this.ok = !!this.ext;
        this.pending = [];          // { q, frame }
        this.free = [];             // queries made and not in use (never created again in play)
        this.open = null;
        this.frame = 0;
        this.ms = -1;               // the following figure, ms
        this.ring = new Float32Array(RING); this.n = 0; this.at = 0;
        this.samples = 0;           // results taken in all
        this.dropped = 0;           // results thrown away (disjoint)
        this.enabled = true;
        this._sorted = new Float32Array(RING);
        this._stat = { mean: -1, p95: -1, max: -1, n: 0, at: -1 };
    }

    // The frame starts: open its query.
    begin() {
        if (!this.ok || !this.enabled || this.open) return;
        if (this.pending.length >= 12) return;              // the chip is far behind: no more until it catches up
        const gl = this.gl;
        const q = this.free.pop() || gl.createQuery();
        gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
        this.open = q;
    }

    // The frame is drawn: close the query and read the ones that are old enough.
    end() {
        if (!this.ok) return;
        const gl = this.gl;
        if (this.open) {
            gl.endQuery(this.ext.TIME_ELAPSED_EXT);
            this.pending.push({ q: this.open, frame: this.frame });
            this.open = null;
        }
        this.frame++;
        let reads = 0;
        while (this.pending.length && reads < 2 && this.frame - this.pending[0].frame >= LAG) {
            const e = this.pending[0];
            if (!gl.getQueryParameter(e.q, gl.QUERY_RESULT_AVAILABLE)) break;
            this.pending.shift();
            reads++;
            const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
            if (disjoint) { this.dropped++; this.free.push(e.q); continue; }
            const v = gl.getQueryParameter(e.q, gl.QUERY_RESULT) / 1e6;
            this.free.push(e.q);
            if (!(v >= 0) || v > 1000) { this.dropped++; continue; }
            this.add(v);
        }
    }

    add(v) {
        this.samples++;
        this.ms = this.ms < 0 ? v : this.ms * 0.85 + v * 0.15;
        this.ring[this.at] = v; this.at = (this.at + 1) % RING; if (this.n < RING) this.n++;
        this._stat.at = -1;
    }

    // { mean, p95, max, n } of the last results, ms (-1 when there are none). Sorts when asked
    // (the frame counter asks twice a second).
    stats() {
        const S = this._stat;
        if (S.at === this.samples) return S;
        const n = this.n;
        if (!n) { S.mean = S.p95 = S.max = -1; S.n = 0; S.at = this.samples; return S; }
        const a = this._sorted.subarray(0, n);
        let sum = 0;
        for (let i = 0; i < n; i++) { a[i] = this.ring[i]; sum += a[i]; }
        a.sort();
        S.mean = sum / n; S.p95 = a[Math.min(n - 1, Math.floor(n * 0.95))]; S.max = a[n - 1]; S.n = n; S.at = this.samples;
        return S;
    }

    // Forget what was measured (the picture was changed: another size, another quality).
    reset() { this.n = 0; this.at = 0; this.ms = -1; this._stat.at = -1; }

    dispose() {
        if (!this.ok) return;
        const gl = this.gl;
        for (const e of this.pending) gl.deleteQuery(e.q);
        for (const q of this.free) gl.deleteQuery(q);
        if (this.open) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); gl.deleteQuery(this.open); }
        this.pending.length = 0; this.free.length = 0; this.open = null;
    }
}
