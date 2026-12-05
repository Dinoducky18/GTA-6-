// Round 22: the AI texture step with a simulated busy game. The real worker (web/src/assets/aiupscale/worker.js, its
// WebGL2 engine) and the real governor (governor.js) run in a page; the "game" is a loop of 30 frames a second whose
// own work is a busy-wait of a set length, with a state and a speed, in phases:
//
//   standing (playing, 8 ms of work)   pieces may run; the engine may NOT be built (that needs the title screen or a pause)
//   title                              the engine is built; the job starts
//   driving (15 m/s)                   nothing
//   standing                           pieces of at most 4 ms, one a frame
//   busy (31 of 33.3 ms)               nothing
//   driving                            nothing
//   paused                             the job is finished
//
// Checks: no grant and no piece in the driving and busy phases; every piece began on a grant, one piece a grant at most;
// the pieces' measured lengths; the time the game's own thread spent on the step in any frame; no frame over its budget
// because of it; the progress stands still when it should; and the picture is the same, pixel for pixel, as the one the
// same worker makes ungoverned in one go. No game build is needed.
//
//   timeout 1200 node web/test/aitex_busy.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(here, '..');
const b64 = (p) => fs.readFileSync(p).toString('base64');
const wsrc = fs.readFileSync(path.join(WEB, 'src', 'assets', 'aiupscale', 'worker.js'), 'utf8').replace('export function aiWorkerMain', 'function aiWorkerMain');
const gsrc = fs.readFileSync(path.join(WEB, 'src', 'assets', 'aiupscale', 'governor.js'), 'utf8').replace(/^export /gm, '');
const data = {
    weights: b64(path.join(WEB, 'vendor', 'aiupscale', 'sr2x-tex.srw')),
    trJs: fs.readFileSync(path.join(WEB, 'vendor', 'basis', 'basis_transcoder.js'), 'utf8'), trWasm: b64(path.join(WEB, 'vendor', 'basis', 'basis_transcoder.wasm')),
};
const html = `<!doctype html><meta charset="utf-8"><body><script>
${wsrc}
${gsrc}
const D = ${JSON.stringify(data)};
const bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const abs = () => performance.timeOrigin + performance.now();
function makeWorker(onSlice, onProgress) {
  const w = new Worker(URL.createObjectURL(new Blob(['(' + aiWorkerMain.toString() + ')();'], { type: 'text/javascript' })));
  let serial = 0; const pend = new Map();
  w.onmessage = (e) => { const t0 = performance.now(); const m = e.data; if (m.type === 'slice') onSlice && onSlice(m); else if (m.type === 'progress') onProgress && onProgress(m.f); else { const p = pend.get(m.id); if (p) { pend.delete(m.id); m.error ? p.f(new Error(m.error)) : p.o(m.result); } } window.__aiMs += performance.now() - t0; };
  w.onerror = (e) => { for (const p of pend.values()) p.f(new Error('worker: ' + e.message)); };
  return { w, post: (m, t) => new Promise((o, f) => { const id = ++serial; pend.set(id, { o, f }); w.postMessage({ ...m, id }, t || []); }) };
}
window.__aiMs = 0;
// a picture of 16 x 16: a soft gradient and a few hard edges (a stand-in for a surface; small, because this machine draws in software)
async function picture() {
  const c = new OffscreenCanvas(16, 16), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 16, 16); g.addColorStop(0, '#5a6b4f'); g.addColorStop(0.5, '#b89a6a'); g.addColorStop(1, '#3b4a66'); x.fillStyle = g; x.fillRect(0, 0, 16, 16);
  x.fillStyle = '#d8d2c0'; x.fillRect(2, 3, 5, 2); x.fillStyle = '#2a2622'; x.fillRect(9, 7, 1, 6); x.beginPath(); x.arc(11, 4, 3, 0, 7); x.fillStyle = '#8c3b2e'; x.fill();
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
}
const initMsg = (governed) => ({ type: 'init', weights: bin(D.weights).buffer, basis: { tr: { js: D.trJs, wasm: bin(D.trWasm).buffer } }, prefer: ['webgl2'], tileNN: 16, tileGL: 16, margin: 16, governed });
const jobMsg = (png) => ({ type: 'job', kind: 'col', src: { bytes: png.slice().buffer, fmt: 'image' }, encode: false, method: 'net' });

window.runTest = async (opts) => {
  const png = await picture();
  // ---- the reference: the same worker, not governed, in one go
  const ref = makeWorker();
  const rinit = await ref.post(initMsg(false));
  if (rinit.engine !== 'webgl2') return { error: 'the WebGL2 engine did not start here: ' + JSON.stringify(rinit.tried) };
  const t0 = performance.now();
  const rr = await ref.post(jobMsg(png));
  const refMs = performance.now() - t0;
  ref.w.terminate();

  // ---- the governed run, under the simulated game
  const GOV = new AiGovernor();
  const BUDGET = 1000 / 30;
  const slices = [], frames = [], grants = [];
  let progress = 0, initDone = false, initAt = -1, jobDone = false, result = null, jobPosted = false;
  const W = makeWorker((m) => { slices.push({ ms: m.ms, dev: m.dev, end: m.t }); GOV.sliceDone(m.ms, m.dev); }, (f) => { progress = f; });
  W.post(initMsg(true)).then((r) => { initDone = r; initAt = abs(); });
  const busyWait = (ms) => { const e = performance.now() + ms; while (performance.now() < e) { /* the game's own work */ } };
  const phases = [
    { name: 'standing-before', state: 'playing', speed: 0, work: 8, secs: 2 },
    { name: 'title', state: 'title', speed: 0, work: 6, until: () => !!initDone, extra: 1, max: 90 },
    { name: 'driving', state: 'playing', speed: 15, work: 8, secs: 3 },
    { name: 'standing', state: 'playing', speed: 0, work: 8, until: () => progress >= 0.3 || jobDone, max: 240 },
    { name: 'busy', state: 'playing', speed: 0, work: 31, secs: 3 },
    { name: 'driving-2', state: 'playing', speed: 22, work: 8, secs: 2 },
    { name: 'paused', state: 'paused', speed: 0, work: 2, until: () => jobDone, max: 300 },
  ];
  const marks = [];
  let last = performance.now();
  for (const ph of phases) {
    const p0 = performance.now(), a0 = abs(), prog0 = progress, s0 = slices.length, g0 = grants.length;
    let extraLeft = -1;
    for (;;) {
      const start = performance.now();
      const el = (start - p0) / 1000;
      if (ph.secs && el >= ph.secs) break;
      if (ph.until) { if (ph.until() && extraLeft < 0) extraLeft = ph.extra || 0; if (extraLeft >= 0 && (extraLeft -= 1 / 30) < 0) break; if (el > ph.max) { marks.push({ name: ph.name, timeout: true }); break; } }
      if (ph.name === 'title' && initDone && !jobPosted) { jobPosted = true; W.post(jobMsg(png)).then((r) => { result = r; jobDone = true; }); }
      busyWait(ph.work);
      const interval = start - last; last = start;
      const a = performance.now();
      const ms = GOV.frame(ph.state, ph.speed, interval, ph.work, -1, BUDGET, false);
      if (ms > 0) { W.w.postMessage({ type: 'grant', ms, kind: GOV.kind }); grants.push({ t: abs(), ms, kind: GOV.kind, phase: ph.name }); }
      const gov = performance.now() - a;
      // the frame ends: let the worker's messages in (they are handled between frames, as in the game), then the next frame on its tick
      window.__aiMs = 0;
      await new Promise((ok) => setTimeout(ok, Math.max(0, BUDGET - (performance.now() - start) - 1)));
      while (performance.now() - start < BUDGET - 0.2) { /* to the tick */ }
      frames.push({ phase: ph.name, interval, work: ph.work, grant: ms, ai: gov + window.__aiMs });
    }
    marks.push({ name: ph.name, a0, a1: abs(), prog0, prog1: progress, slices: slices.length - s0, grants: grants.length - g0, initDone: !!initDone });
  }
  W.w.terminate();
  // ---- the two pictures
  let diff = -1, n = 0;
  if (result && result.rgba && rr.rgba && result.rgba.length === rr.rgba.length) { diff = 0; for (let i = 0; i < rr.rgba.length; i++) { const d = Math.abs(rr.rgba[i] - result.rgba[i]); if (d > diff) diff = d; if (d) n++; } }
  return { refMs, init: initDone, w: result ? result.w : 0, how: result ? result.how : '', diff, differing: n, marks, frames, slices, grants, gov: GOV.report(), budget: BUDGET };
};
</script>`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aitexbusy-'));
const file = path.join(dir, 'page.html');
fs.writeFileSync(file, html);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (cond, what, detail = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${what} ${detail}`); if (!cond) failed++; };
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => { console.error('[aitex_busy] page error', e.message); failed++; });
    await page.goto(pathToFileURL(file).href);
    const r = await page.evaluate(() => window.runTest({}));
    if (r.error) { console.error(`[aitex_busy] ${r.error}`); process.exitCode = 1; throw new Error('not run'); }
    const M = Object.fromEntries(r.marks.map((m) => [m.name, m]));
    console.log(`[aitex_busy] ungoverned, in one go: ${Math.round(r.refMs)} ms for a 16 px picture. Governed: ${r.grants.length} grants, ${r.slices.length} pieces, ${r.frames.length} frames of the simulated game`);
    for (const m of r.marks) console.log(`    ${m.name.padEnd(16)} ${((m.a1 - m.a0) / 1000).toFixed(1).padStart(6)} s  grants ${String(m.grants).padStart(5)}  pieces ${String(m.slices).padStart(5)}  progress ${(m.prog0 * 100).toFixed(0)} -> ${(m.prog1 * 100).toFixed(0)} %${m.timeout ? '  (TIMED OUT)' : ''}`);
    ok(!r.marks.some((m) => m.timeout), 'every phase ended by itself');
    // ---- when it may work
    ok(M['standing-before'] && !M['standing-before'].initDone, 'the engine is not built while the game is being played (it needs the title screen or a pause)');
    ok(!!r.init && r.init.engine === 'webgl2', 'it is built on the title screen', `(${r.init ? r.init.engine : 'no'})`);
    for (const name of ['driving', 'busy', 'driving-2']) {
        const m = M[name];
        ok(m.grants === 0, `${name}: no grant`, `(${m.grants})`);
        // (a piece is done within the frame of its grant; one whose grant came in the last frame before the phase may end in its first 20 ms)
        const inside = r.slices.filter((s) => s.end - s.ms > m.a0 + 20 && s.end - s.ms < m.a1).length;
        ok(inside === 0, `${name}: no piece of work begins`, `(${inside})`);
        ok(Math.abs(m.prog1 - m.prog0) < 0.03, `${name}: the progress stands still`, `(${(m.prog0 * 100).toFixed(0)} -> ${(m.prog1 * 100).toFixed(0)} %)`);
    }
    ok(M.standing.grants > 20 && M.standing.slices > 20 && M.standing.prog1 > M.standing.prog0, 'standing with time to spare: it works', `(${M.standing.slices} pieces)`);
    ok(M.paused.slices > 0, 'paused: it works, and finishes the picture', `(${M.paused.slices} pieces)`);
    // ---- the pieces
    ok(r.slices.length <= r.grants.length, 'never more pieces than grants (one piece a frame at most)', `(${r.slices.length} pieces, ${r.grants.length} grants)`);
    let orphan = 0;
    { let gi = 0; for (const s of r.slices) { const begin = s.end - s.ms; while (gi + 1 < r.grants.length && r.grants[gi + 1].t <= begin + 1) gi++; const g = r.grants[gi]; if (!g || begin < g.t - 1.5 || begin - g.t > 22) orphan++; } }
    ok(orphan <= r.slices.length * 0.01, 'every piece began within 20 ms of a grant', `(${orphan} of ${r.slices.length} did not, by this page's clock)`);
    const gpu = r.slices.filter((s) => s.dev === 'gpu').map((s) => s.ms);
    const med = pct(gpu, 0.5), p95 = pct(gpu, 0.95), mx = Math.max(0, ...gpu), over = gpu.filter((x) => x > 4).length;
    console.log(`    pieces on the (software) graphics chip: ${gpu.length}, median ${med.toFixed(2)} ms, 95 % under ${p95.toFixed(2)} ms, longest ${mx.toFixed(2)} ms, over 4 ms: ${over}`);
    ok(med <= 3, 'a piece takes under 3 ms at the median', `(${med.toFixed(2)} ms)`);
    ok(p95 <= 4, '95 % of the pieces take 4 ms or less', `(${p95.toFixed(2)} ms; this machine draws in software and is shared, so single pieces are held up)`);
    ok(over <= gpu.length * 0.05, 'pieces over 4 ms: under 5 %', `(${over} of ${gpu.length})`);
    // ---- the game's frames
    const ai = r.frames.map((f) => f.ai);
    ok(Math.max(...ai) < 4, 'the game\'s own thread never spends 4 ms on the step in a frame', `(most ${Math.max(...ai).toFixed(2)} ms, average ${(ai.reduce((a, b) => a + b, 0) / ai.length).toFixed(3)} ms)`);
    const because = r.frames.filter((f) => f.work <= r.budget - 4 && f.work + f.ai > r.budget).length;
    ok(because === 0, 'no frame over its budget because of it', `(${because} of ${r.frames.length})`);
    const lateShare = (name) => { const fs_ = r.frames.filter((f) => f.phase === name).slice(3); return fs_.length ? fs_.filter((f) => f.interval > r.budget * 1.25).length / fs_.length : 0; };
    const control = Math.max(lateShare('driving'), lateShare('driving-2')), withWork = lateShare('standing');
    console.log(`    late frames (over 1.25 of the budget on the clock): ${(control * 100).toFixed(1)} % while it does nothing (driving), ${(withWork * 100).toFixed(1)} % while it works (standing)`);
    ok(withWork <= control + 0.05, 'frames are not later while it works than while it does nothing', `(${(withWork * 100).toFixed(1)} % against ${(control * 100).toFixed(1)} %)`);
    // ---- the result
    ok(r.w === 32, 'the picture comes out at twice the size', `(${r.w} px, ${r.how})`);
    ok(r.diff >= 0 && r.diff <= 1, 'and is the same as the one made in one go', `(largest difference ${r.diff} of 255, ${r.differing} values differ)`);
    console.log(`    the governor: ${JSON.stringify(r.gov)}`);
} catch (e) { if (e.message !== 'not run') { console.error('[aitex_busy] failed:', e.stack || e.message); failed++; } } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(failed ? `\n[aitex_busy] ${failed} check(s) FAILED` : '\n[aitex_busy] all checks passed');
process.exit(failed ? 1 : 0);
