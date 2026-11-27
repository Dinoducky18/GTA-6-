// The GPU time readout (render/gputime.js) against a fake WebGL2 context: no browser needed.
//   node web/test/gputime.test.mjs
// Checks: nothing is made where the extension is missing; a query is read only LAG frames after its
// frame and never stalls (an unfinished query is left); a disturbed (disjoint) result is thrown away;
// the figures follow the results; no query is created again once enough exist.
import { GpuTimer, LAG } from '../src/render/gputime.js';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };

// a context whose queries finish `latency` frames after they end
function fakeGl({ ext = true, latency = 4, disjointAt = -1, ms = 8 } = {}) {
    const gl = { frame: 0, created: 0, deleted: 0, active: null, reads: 0, asked: 0, QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, ended: 0 };
    const E = { TIME_ELAPSED_EXT: 10, GPU_DISJOINT_EXT: 11 };
    gl.getExtension = (n) => (ext && n === 'EXT_disjoint_timer_query_webgl2' ? E : null);
    gl.createQuery = () => { gl.created++; return { endedAt: -1, id: gl.created }; };
    gl.deleteQuery = () => { gl.deleted++; };
    gl.beginQuery = (t, q) => { if (gl.active) throw new Error('nested query'); gl.active = q; };
    gl.endQuery = (t, ) => { gl.active.endedAt = gl.frame; gl.active = null; gl.ended++; };
    gl.getQueryParameter = (q, p) => {
        gl.asked++;
        if (p === gl.QUERY_RESULT_AVAILABLE) return q.endedAt >= 0 && gl.frame - q.endedAt >= latency;
        if (q.endedAt < 0 || gl.frame - q.endedAt < latency) throw new Error('read a result that was not ready: the page would wait');
        gl.reads++; return ms * 1e6;
    };
    gl.getParameter = (p) => (p === E.GPU_DISJOINT_EXT ? gl.frame === disjointAt : 0);
    return gl;
}
function run(gl, n) { const t = new GpuTimer(gl); for (let i = 0; i < n; i++) { gl.frame = i; t.begin(); t.end(); } return t; }

{   // no extension: nothing made, nothing shown
    const gl = fakeGl({ ext: false });
    const t = run(gl, 20);
    check(!t.ok && gl.created === 0 && t.ms === -1 && t.stats().n === 0, 'no extension: no query made, no figure');
}
{   // normal: results arrive, late, never early
    const gl = fakeGl({ latency: 4, ms: 8 });
    const t = run(gl, 60);
    check(t.ok && t.samples > 40, `results taken (${t.samples})`);
    check(Math.abs(t.ms - 8) < 0.01 && Math.abs(t.stats().mean - 8) < 0.01 && t.stats().n === t.samples, 'the figure follows the results');
    check(gl.created <= 8, `queries are reused: ${gl.created} made for 60 frames`);
    check(LAG >= 3, 'a result is read at least three frames late');
}
{   // a slow chip: queries pile up, no more than 12 in flight, and nothing is read early
    const gl = fakeGl({ latency: 30 });
    const t = run(gl, 100);
    check(gl.created <= 13, `queries in flight are limited: ${gl.created}`);
    check(t.samples > 0, 'results still come once the chip catches up');
}
{   // disjoint: that result is thrown away
    const gl = fakeGl({ latency: 4, disjointAt: 20 });
    const t = run(gl, 40);
    check(t.dropped >= 1, `a disjoint result was dropped (${t.dropped})`);
}
{   // the 95th percentile follows a long tail
    const gl = fakeGl({ latency: 4 });
    const t = new GpuTimer(gl);
    for (let i = 0; i < 200; i++) t.add(i % 20 === 0 ? 40 : 10);
    const s = t.stats();
    check(s.p95 >= 10 && s.max === 40 && s.mean > 10 && s.mean < 14, `mean ${s.mean.toFixed(2)} p95 ${s.p95} max ${s.max}`);
    t.reset();
    check(t.ms === -1 && t.stats().n === 0, 'reset forgets');
}
{   // switched off: nothing is begun
    const gl = fakeGl();
    const t = new GpuTimer(gl); t.enabled = false;
    for (let i = 0; i < 10; i++) { gl.frame = i; t.begin(); t.end(); }
    check(gl.created === 0, 'switched off: no query');
}
if (failed) { console.error(`[gputime] FAILED (${failed})`); process.exit(1); }
console.log('[gputime] passed: absent extension, late reads, no stall, disjoint dropped, figures, reuse');
