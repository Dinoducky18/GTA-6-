// AI texture enhancement (round 20, "NPU"): on the first start, and in the background while the game runs, the
// photographed surfaces the build stores at 1024 px are made 2x sharper by a small neural network (aiupscale/
// worker.js) on the NPU, the graphics card or the CPU, and kept, so that later starts read the sharp copies directly.
//
//   colour maps          the network (SRVGGNetCompact, fine-tuned on CC0 surface photographs), then a colour lock
//                        (box-down of the result == the original: no colour shift), wrap-around tiles (no seams)
//   normal maps          bicubic 2x, renormalised;  occlusion + roughness  bicubic 2x (no network: measured better)
//
// The results are KTX2 files (UASTC, every mip level), the same kind as the HD pack's, so they go on the graphics
// card through the HD pack's own fixed slots (assets/hdstream.js): no new texture memory beyond the slots, no new
// shader, one map per frame at most. Where they are kept:
//   desktop app     the user's app data folder (ai-cache/<version>/), written by the main process through one narrow,
//                   checked call (desktop/main.js sbs:ai-cache-*), read back as app://<edition>/ai-cache/... files
//   browser         IndexedDB where the page may use it (also from file:// in Chromium), else only for this session
// The version is the network's and the pipeline's; each file name carries a hash of its source file, so a game
// update that changes a texture makes a new copy of that texture only.
//
// window.__NH_AI (AI below) is the state for the tests and the progress line.

import { aiWorkerMain } from './worker.js';
import { AiGovernor, SLICE_MS } from './governor.js';
import { assetIndex, assetUrl, fetchBytes, setAssetTap } from '../store.js';
import { hasCodec } from '../codecs.js';
import { hdPackInit, hdPackHas } from '../hdpack.js';

export const AI_PIPELINE = 3;                 // bump when the output changes (invalidates every cache)
const TILE_NN = 256, TILE_GL = 192, MARGIN = 16;

export const AI = {
    on: false, reason: '', state: 'off', engine: '', device: '', npu: false, tried: [], dataType: '',
    total: 0, done: 0, failed: 0, cached: 0, current: '', version: '', cache: '', jobs: [], ready: new Set(),
    initMs: 0, ms: 0, perMap: {}, bench: null, errors: [], startedAt: 0, finishedAt: 0, captured: 0, capturedBytes: 0,
};
let worker = null, serial = 0, cache = null, settingsRef = null, onReady = [], stopped = false;
// (round 22) when the work may run: decided every frame of the game (aiFrame below, aiupscale/governor.js)
export const GOV = new AiGovernor();
let governedRun = false, mainWaiters = [];
// (the tests: window.__NH_AI_TEST = { max: maps to make this session, prefer: [paths], cache: 'memory' })
// (also localStorage 'sbs.aiTest', for the desktop app's tests, which cannot set a variable before the page runs)
const TEST = (() => { try { return (typeof window !== 'undefined' && (window.__NH_AI_TEST || JSON.parse(localStorage.getItem('sbs.aiTest') || 'null'))) || {}; } catch (e) { return {}; } })();
const pending = new Map();
const sources = new Map();        // asset name -> Blob (the full build: copies taken while the start reads them)

// ------------------------------------------------------------------ blocks in the page
function block(id) {
    const el = typeof document !== 'undefined' && document.getElementById(id);
    if (!el) return null;
    const text = el.textContent;
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
    const bin = atob(text), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
// The same for the background work: a few hundred kilobytes at a time, each piece in a frame that has been granted
// (decoding megabytes of base64 in one go held the game's own thread for tens of milliseconds).
async function blockSliced(id) {
    const el = typeof document !== 'undefined' && document.getElementById(id);
    if (!el) return null;
    const text = el.textContent, CH = 1 << 18;       // (a multiple of 4 characters: each piece decodes on its own)
    const out = new Uint8Array(Math.floor(text.length * 3 / 4));
    let n = 0;
    for (let i = 0; i < text.length; i += CH) {
        await mainSlot();
        const t0 = performance.now();
        const part = text.slice(i, i + CH);
        if (typeof Uint8Array.fromBase64 === 'function') { const b = Uint8Array.fromBase64(part); out.set(b, n); n += b.length; }
        else { const bin = atob(part); for (let k = 0; k < bin.length; k++) out[n++] = bin.charCodeAt(k); }
        GOV.sliceDone(performance.now() - t0, 'main');
    }
    return n === out.length ? out : out.slice(0, n);
}
// A frame in which the game's own thread may do a piece of this work (resolved by aiFrame; at once when not governed).
function mainSlot() { return governedRun ? new Promise((ok) => mainWaiters.push(ok)) : Promise.resolve(); }

// ------------------------------------------------------------------ the game's frame (round 22)
// Called once at the end of every frame (game/game.js): asks the governor whether this frame may carry a piece of the
// work, and hands the grant to one waiting piece on this thread or, if there is none, to the worker. At most one piece
// a frame, of at most SLICE_MS.
export function aiFrame(game, intervalMs, busyMs) {
    if (!governedRun) return;
    let speed = 0;
    const v = game.mode === 'drive' ? game.vehicle : null;
    if (v) speed = Math.abs(v.speed || 0);
    else if (game.player && game.player.vel) { const pv = game.player.vel; speed = Math.sqrt(pv.x * pv.x + pv.z * pv.z); }
    let gpu = -1;
    if (typeof game.fakeGpuMs === 'number' && game.fakeGpuMs >= 0) gpu = game.fakeGpuMs;
    else { const gt = game.post && game.post.pipeline && game.post.pipeline.gpuT; if (gt && gt.ok && gt.n > 0) gpu = gt.ring[(gt.at + gt.ring.length - 1) % gt.ring.length]; }
    const goal = game.tuner && game.tuner.goalFps ? game.tuner.goalFps(game) : game.settings && game.settings.fpsCap > 0 ? game.settings.fpsCap : 60;
    const ms = GOV.frame(game.state, speed, intervalMs, busyMs, gpu, 1000 / Math.max(10, goal), typeof document !== 'undefined' && !!document.hidden);
    // (on the title screen or in a pause the game's own frames may come slowly: a weak chip drawing the title's view.
    // The grant then covers the frame's whole time on the clock: one piece for every sixtieth of a second of it, which
    // the worker spaces out, so the work is never denser than a piece a frame at 60 frames a second)
    aiGrant(ms, GOV.kind === 'idle' ? Math.max(1, Math.min(64, Math.floor(intervalMs / 16.7))) : 1);
}
// (the tests call the governor themselves and hand its answer over here)
export function aiGrant(ms, pieces = 1) {
    if (!(ms > 0)) return;

    if (mainWaiters.length) { mainWaiters.shift()(); return; }
    if (worker) worker.postMessage({ type: 'grant', ms: Math.min(ms, SLICE_MS), kind: GOV.kind, n: pieces });
}
// May a finished AI texture set go on the graphics card in this frame? (assets/hdstream.js)
export function aiMayLoad() { return !governedRun || GOV.granted || AI.state !== 'running'; }

function codecList() { try { const el = document.getElementById('nh-codecs'); return el ? JSON.parse(el.textContent) || {} : {}; } catch (e) { return {}; } }
function aiMeta() { try { const el = document.getElementById('nh-ai'); return el ? JSON.parse(el.textContent) : null; } catch (e) { return null; } }
function hash8(bytes) {         // FNV-1a over the weights (their identity in the cache's version)
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i += 7) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
}

// ------------------------------------------------------------------ caches
function desktopCache(version) {
    const d = typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.aiCache;
    if (!d) return null;
    return {
        kind: 'desktop app data folder',
        list: async () => { const r = await d.list(version); if (r && r.names) { AI.cpu = r.cpu; AI.npuHint = r.npu; AI.cacheMB = Math.round(r.bytes / 1048576); return r.names; } return []; },
        get: async (name) => { try { const r = await fetch(`/ai-cache/${version}/${encodeURIComponent(name)}`); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } },
        put: (name, bytes) => d.put(version, name, bytes),
        prune: (keep) => d.prune(version, keep),
        clear: () => d.clear(),
    };
}
function idbCache(version) {
    if (typeof indexedDB === 'undefined') return null;
    let dbp = null;
    const db = () => dbp || (dbp = new Promise((ok, fail) => {
        let r;
        try { r = indexedDB.open('sbs-ai-textures', 1); } catch (e) { fail(e); return; }
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error || new Error('IndexedDB refused'));
        r.onblocked = () => fail(new Error('IndexedDB blocked'));
    }));
    const tx = async (mode, fn) => {
        const d = await db();
        return new Promise((ok, fail) => {
            const t = d.transaction('files', mode), st = t.objectStore('files');
            let out;
            Promise.resolve(fn(st)).then((v) => { out = v; });
            t.oncomplete = () => ok(out);
            t.onerror = () => fail(t.error);
            t.onabort = () => fail(t.error || new Error('aborted'));
        });
    };
    const req = (r) => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
    const pre = `${version}/`;
    return {
        kind: 'IndexedDB (this browser)',
        list: async () => (await tx('readonly', (st) => req(st.getAllKeys()))).filter((k) => typeof k === 'string' && k.startsWith(pre)).map((k) => k.slice(pre.length)),
        get: async (name) => { const v = await tx('readonly', (st) => req(st.get(pre + name))); return v ? new Uint8Array(v) : null; },
        put: async (name, bytes) => { await tx('readwrite', (st) => { st.put(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), pre + name); }); return true; },
        prune: async (keep) => {
            const ks = new Set(keep.map((k) => pre + k));
            await tx('readwrite', async (st) => { for (const k of await req(st.getAllKeys())) if (!ks.has(k)) st.delete(k); });
            return true;
        },
        clear: async () => { await tx('readwrite', (st) => { st.clear(); }); return true; },
        probe: async () => { await db(); return true; },
    };
}
function memoryCache() {
    const m = new Map();
    return { kind: 'this session only', list: async () => [...m.keys()], get: async (n) => (m.has(n) ? new Uint8Array(await m.get(n).arrayBuffer()) : null), put: async (n, b) => { m.set(n, new Blob([b])); return true; }, prune: async () => true, clear: async () => { m.clear(); return true; } };
}

// ------------------------------------------------------------------ planning (before the textures are read)
// Which maps of which sets get an AI copy. full: colour (High), + normal maps (Ultra); hd: colour, normal maps,
// occlusion + roughness. Light, Mini and the lower levels: none (their machines are weaker; their slots are none).
export function aiEligible(settings) {
    const ed = typeof window !== 'undefined' ? window.__NH_EDITION : '';
    if (settings && settings.aiTex === 'off') return 'switched off in Settings';
    if (ed !== 'full' && ed !== 'hd') return `not in the ${ed || 'this'} edition`;
    if (!['high', 'ultra', 'hd'].includes(settings && settings.quality)) return `quality ${settings && settings.quality}: AI textures need High or above`;
    if (!assetIndex()) return 'no textures in this build';
    if (!hasCodec('basis')) return 'no Basis transcoder in this build';
    const c = codecList();
    if (!c.aienc) return 'no texture encoder in this build';
    if (!document.getElementById('nh-ai-weights')) return 'no network weights in this build';
    return '';
}
export function aiMaps(settings) {
    const ed = window.__NH_EDITION;
    if (ed === 'hd') return { col: true, nor: true, ar: true };
    return { col: true, nor: settings.quality !== 'high', ar: false };
}

// Called by world/pbr/pbr.js before buildSurfaces: decides, opens the cache, and (full build) asks the asset store
// for a copy of each source file the start reads that has no AI copy yet.
export async function aiPlan(settings) {
    settingsRef = settings;
    if (typeof window !== 'undefined') window.__NH_AI = AI;
    // (round 22: an installed HD texture pack is looked for first: its sets need no AI copy. assets/hdpack.js)
    try { await hdPackInit(); } catch (e) { console.warn('HD texture pack:', e); }
    const why = aiEligible(settings);
    if (why) { AI.reason = why; AI.state = 'off'; return false; }
    // (round 26) the desktop launcher's "Build HD textures on this PC" (desktop/hdtex.js): off = none built or used,
    // paused = the ones built are used and no more are made, on = as before
    AI.launcher = await launcherMode();
    if (AI.launcher === 'off') { AI.reason = 'switched off in the launcher ("HD textures built on this PC")'; AI.state = 'off'; return false; }
    const ix = assetIndex();
    const wbytes = block('nh-ai-weights');
    const meta = aiMeta() || {};
    AI.version = `p${AI_PIPELINE}-${hash8(wbytes)}`;
    AI.weightsName = meta.name || '';
    const want = aiMaps(settings);
    const byName = ix.byName;
    const hashOf = (name) => { const f = byName.get(name); return f ? (f.h || String(f.bytes || 0)) : null; };
    const aisrc = meta.sources || {};      // HD: colour sources shipped for the AI (assets/aisrc/<id>_col.webp)
    // (HD edition: the sets its pack has real 2048 px files for need no AI copy)
    let real = new Set();
    try { const el = document.getElementById('nh-hdpack'); if (el) real = new Set((JSON.parse(el.textContent).textures || []).map((t) => t.id)); } catch (e) { real = new Set(); }
    AI.jobs = [];
    const kept = [];           // (copies made earlier for sets the HD texture pack now covers: kept for when it is removed)
    for (const s of ix.textures) {
        if (real.has(s.id)) continue;
        const list = [];
        if (want.col && s.res < 2048) {
            const src = aisrc[s.id] ? { name: aisrc[s.id].name, url: aisrc[s.id].url, fmt: 'image', h: aisrc[s.id].h } : { name: `${s.id}_col.ktx2`, fmt: 'ktx2', h: hashOf(`${s.id}_col.ktx2`) };
            if (src.h) list.push({ map: 'col', kind: 'col', size: s.res * 2, src });
        }
        if (want.nor && s.nor >= 1024 && byName.has(`${s.id}_nor.webp`)) list.push({ map: 'nor', kind: 'nor', size: s.nor * 2, src: { name: `${s.id}_nor.webp`, fmt: 'image', h: hashOf(`${s.id}_nor.webp`) } });
        if (want.ar && s.ar >= 512 && byName.has(`${s.id}_ar.webp`)) list.push({ map: 'ar', kind: 'ar', size: s.ar * 2, src: { name: `${s.id}_ar.webp`, fmt: 'image', h: hashOf(`${s.id}_ar.webp`) } });
        for (const j of list) { j.id = s.id; j.use = s.use; j.cls = s.cls; j.file = `${s.id}_${j.map}_${String(j.src.h).slice(0, 10)}.ktx2`; if (hdPackHas(s.id)) kept.push(j.file); else AI.jobs.push(j); }
    }
    AI.total = AI.jobs.length;
    if (!AI.total) { AI.reason = 'nothing to enhance'; return false; }
    cache = TEST.cache === 'memory' ? null : (desktopCache(AI.version) || idbCache(AI.version));
    let have = [];
    try { if (cache && cache.probe) await cache.probe(); have = cache ? await cache.list() : []; }
    catch (e) { AI.errors.push(`cache: ${e.message || e}`); cache = null; }
    if (!cache) { cache = memoryCache(); have = []; }
    AI.cache = cache.kind;
    const haveSet = new Set(have);
    for (const j of AI.jobs) if (haveSet.has(j.file)) { j.state = 'cached'; AI.ready.add(`${j.id}_${j.map}`); } else j.state = 'todo';
    AI.cached = AI.jobs.filter((j) => j.state === 'cached').length;
    AI.done = AI.cached;
    // what the cache holds that this version no longer wants goes (a game update)
    if (have.some((n) => !kept.includes(n) && !AI.jobs.find((j) => j.file === n))) cache.prune(AI.jobs.map((j) => j.file).concat(kept)).catch(() => {});
    // the full build: take copies of the sources the start reads (they leave the page once read)
    const need = new Set(AI.jobs.filter((j) => j.state === 'todo' && !j.src.url && !assetUrl(j.src.name)).map((j) => j.src.name));
    if (need.size) setAssetTap((name, bytes) => { if (need.has(name) && !sources.has(name)) { sources.set(name, new Blob([bytes])); AI.captured++; AI.capturedBytes += bytes.byteLength; } });
    AI.on = true;
    AI.state = AI.done >= AI.total ? 'done' : 'waiting';
    return true;
}
// (round 26) the launcher's choice: 'on' (also outside the desktop app), 'paused' or 'off'
async function launcherMode() {
    try {
        const d = typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.aiCache;
        const m = d && d.mode ? await d.mode() : 'on';
        return m === 'paused' || m === 'off' ? m : 'on';
    } catch (e) { return 'on'; }
}
// (round 26) how far the building is, for the launcher's line (two whole numbers and the seconds a map took here)
let lastReport = 0;
function reportProgress(force = false) {
    const d = typeof window !== 'undefined' && window.sbsDesktop && window.sbsDesktop.aiCache;
    if (!d || !d.progress) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (!force && now - lastReport < 10000) return;
    lastReport = now;
    const pm = Object.values(AI.perMap || {}), n = pm.reduce((a, m) => a + (m.n || 0), 0), per = n ? pm.reduce((a, m) => a + (m.ms || 0), 0) / n / 1000 : 0;
    d.progress(AI.done - AI.failed, AI.total, per).catch(() => {});
}
// After the start has read its textures: no more copies.
export function aiPlanDone() { setAssetTap(null); }

// For assets/hdstream.js: the AI texture sets as HD-pack entries (sizes after enhancement).
export function aiPackTextures(P) {
    if (!AI.on) return [];
    const out = [];
    const sets = new Map();
    for (const j of AI.jobs) (sets.get(j.id) || sets.set(j.id, []).get(j.id)).push(j);
    for (const s of assetIndex().textures) {
        const js = sets.get(s.id);
        if (!js || !js.find((j) => j.map === 'col') || !(s.use in P.surf.L)) continue;
        const nor = js.find((j) => j.map === 'nor'), ar = js.find((j) => j.map === 'ar');
        out.push({ use: s.use, id: s.id, cls: s.cls, col: s.res * 2, nor: nor ? nor.size : 0, ar: ar ? ar.size : 0, ai: true });
    }
    return out;
}
// A set is ready when every one of its planned maps has its AI copy.
export function aiSetReady(id) {
    for (const j of AI.jobs) if (j.id === id && !AI.ready.has(`${id}_${j.map}`)) return false;
    return true;
}
export async function aiBytes(id, map) {
    const j = AI.jobs.find((x) => x.id === id && x.map === map);
    if (!j || !cache) throw new Error(`no AI copy of ${id}_${map}`);
    const b = await cache.get(j.file);
    if (!b) throw new Error(`AI copy ${j.file} is missing from the cache`);
    return b;
}
export function aiOnReady(fn) { onReady.push(fn); }

// ------------------------------------------------------------------ the worker
function post(msg, transfer) {
    return new Promise((ok, fail) => { const id = ++serial; pending.set(id, { ok, fail }); worker.postMessage({ ...msg, id }, transfer || []); });
}
function startWorker() {
    const WORKER = `(${aiWorkerMain.toString()})();`;
    // (the desktop app's build swaps this line for its own worker loader with a CSP of its own: desktop/build-app.mjs)
    const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
        worker = new Worker(url);
    worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') { AI.jobFrac = m.f; return; }
        if (m.type === 'slice') { GOV.sliceDone(m.ms, m.dev); return; }
        const p = pending.get(m.id);
        if (!p) return;
        pending.delete(m.id);
        if (m.error) p.fail(new Error(m.error)); else p.ok(m.result);
    };
    worker.onerror = (e) => { for (const p of pending.values()) p.fail(new Error(`AI worker: ${e.message || 'failed'}`)); pending.clear(); };
}
// The order of the devices to try. The NPU first (it leaves the graphics card to the game), then the graphics card
// through WebNN or WebGL2, then the CPU through WebNN. (settings.aiDevice: 'auto' | 'npu' | 'gpu' | 'cpu' | 'basic')
export function aiPrefer(settings) {
    const d = (settings && settings.aiDevice) || 'auto';
    if (d === 'basic') return [];
    if (d === 'npu') return ['webnn-npu'];
    // (round 22: on the graphics card only through the game's own WebGL2 engine, whose work can be cut into pieces of a
    // few milliseconds; WebNN's graphics-card path runs a whole tile at a time and held the card for longer than a frame)
    if (d === 'gpu') return ['webgl2'];
    if (d === 'cpu') return ['webnn-cpu'];
    return ['webnn-npu', 'webgl2', 'webnn-cpu'];
}
export async function aiInitWorker(prefer, governed = false) {
    if (!worker) startWorker();
    governedRun = governed;
    const c = codecList();
    const basis = {};
    const get = governed ? blockSliced : async (id) => block(id);
    const txt = async (f) => new TextDecoder().decode(await get(`nh-codec-${f}`));
    if (c.basis) basis.tr = { js: await txt('basis_transcoder.js'), wasm: (await get('nh-codec-basis_transcoder.wasm')).buffer };
    if (c.aienc) basis.enc = { js: await txt('basis_encoder.js'), wasm: (await get('nh-codec-basis_encoder.wasm')).buffer };
    const weights = (await get('nh-ai-weights')).buffer;
    const transfer = [weights].concat(basis.tr ? [basis.tr.wasm] : [], basis.enc ? [basis.enc.wasm] : []);
    const r = await post({ type: 'init', weights, basis, prefer, tileNN: TEST.tile || TILE_NN, tileGL: TEST.tile || TILE_GL, margin: MARGIN, governed }, transfer);
    AI.engine = r.engine; AI.device = r.device; AI.tried = r.tried; AI.initMs = r.ms; AI.dataType = r.dataType;
    // (WebNN may hand out its CPU for deviceType 'npu' where there is no NPU driver: only a real NPU is named one,
    // which the browser does not tell; the desktop app knows the processor, see device note below)
    AI.npu = r.engine === 'webnn' && r.device === 'npu';
    return r;
}

// The device the work runs on, in words for the progress line and Settings.
export function aiDeviceWords() {
    if (AI.engine === 'webnn') return AI.device === 'npu' ? 'the NPU' : AI.device === 'gpu' ? 'the graphics card' : 'the processor';
    if (AI.engine === 'webgl2') return 'the graphics card';
    if (AI.engine === 'none') return 'the processor (no network: bicubic and sharpening)';
    return '';
}

// Starts the background work (after the world is up). Jobs run one at a time; the ones the HD slots want near the
// camera first.
export async function aiStart(needOrder) {
    if (!AI.on || stopped) return;
    reportProgress(true);
    if (AI.done >= AI.total) { AI.state = 'done'; return; }
    if (AI.launcher === 'paused') { AI.state = 'paused in the launcher'; return; }
    AI.state = 'starting'; AI.startedAt = performance.now();
    AI.state = 'running';
    try { await aiInitWorker(TEST.prefer || aiPrefer(settingsRef), TEST.ungoverned !== true); }
    catch (e) { AI.state = 'error'; AI.errors.push(String(e.message || e)); governedRun = false; return; }
    if (stopped) return;
    for (;;) {
        if (stopped) break;
        const todo = AI.jobs.filter((j) => j.state === 'todo');
        if (!todo.length) break;
        if (TEST.max !== undefined && (AI.madeNow || 0) >= TEST.max) { AI.state = 'test limit'; return; }
        const order = needOrder ? needOrder() : [];
        // (wanted near the camera first; else the most-seen classes first; colour before normal maps)
        const cls = { hero: 0, hero2: 0, std: 1, minor: 2, x: 3 };
        const rank = (j) => { const i = order.indexOf(j.use); return ((i < 0 ? 1000 : i) * 8 + (cls[j.cls] ?? 4)) * 4 + ({ col: 0, nor: 1, ar: 2 }[j.map] || 3); };
        todo.sort((a, b) => rank(a) - rank(b));
        await runJob(todo[0]);
        reportProgress();
    }
    reportProgress(true);
    AI.state = AI.failed ? 'done with errors' : 'done';
    AI.finishedAt = performance.now();
    AI.ms = Math.round(AI.finishedAt - AI.startedAt);
    if (worker) { worker.terminate(); worker = null; }
    governedRun = false;
}
async function sourceBytes(j) {
    if (j.src.url) return fetchBytes(j.src.url);
    const url = assetUrl(j.src.name);
    if (url) return fetchBytes(url);
    const b = sources.get(j.src.name);
    if (!b) throw new Error(`the source ${j.src.name} was not kept`);
    return new Uint8Array(await b.arrayBuffer());
}
async function runJob(j) {
    j.state = 'running'; AI.current = `${j.id}_${j.map}`; AI.jobFrac = 0;
    const t0 = performance.now();
    try {
        const bytes = await sourceBytes(j);
        const r = await post({ type: 'job', kind: j.kind, src: { bytes: bytes.buffer, fmt: j.src.fmt, layout: 'rgb' }, encode: true, method: AI.engine === 'none' ? 'bicubic' : 'net' }, [bytes.buffer]);
        if (r.w !== j.size) throw new Error(`${r.w} px, wanted ${j.size}`);
        // (handing the file to the cache copies it on this thread: in a granted frame, and timed)
        await mainSlot();
        const tp = performance.now();
        const put = cache.put(j.file, r.bytes);
        GOV.sliceDone(performance.now() - tp, 'main');
        await put;
        sources.delete(j.src.name);
        j.state = 'cached'; j.how = r.how; j.t = r.t; j.bytes = r.bytes.byteLength;
        const pm = AI.perMap[j.map] || (AI.perMap[j.map] = { n: 0, ms: 0, srMs: 0, encMs: 0 });
        pm.n++; pm.ms += performance.now() - t0; pm.srMs += r.t.sr; pm.encMs += r.t.encode;
        AI.ready.add(`${j.id}_${j.map}`);
        AI.done++; AI.madeNow = (AI.madeNow || 0) + 1;
        if (aiSetReady(j.id)) for (const fn of onReady) { try { fn(j.id); } catch (e) { /* a listener */ } }
    } catch (e) {
        j.state = 'failed'; AI.failed++; AI.done++;
        AI.errors.push(`${j.id}_${j.map}: ${e.message || e}`);
        console.warn(`AI texture ${j.id}_${j.map}: ${e.message || e}`);
    }
    AI.current = '';
}
// Settings: Off stops the work now (the copies made so far stay and are used next time if switched on again).
export function aiStop() { stopped = true; governedRun = false; if (worker) { worker.terminate(); worker = null; } for (const p of pending.values()) p.fail(new Error('stopped')); pending.clear(); for (const w of mainWaiters.splice(0)) w(); AI.state = 'stopped'; }
// Settings: Re-run: the copies go, and the work starts again now (they are made again from the sources; the full
// build keeps no sources after the start, so there it starts again at the next start of the game).
export async function aiRerun() {
    aiStop();
    try { if (cache) await cache.clear(); } catch (e) { AI.errors.push(`clear: ${e.message || e}`); }
    AI.ready.clear(); AI.done = 0; AI.failed = 0; AI.cached = 0;
    for (const j of AI.jobs) j.state = 'todo';
    stopped = false;
    const canNow = AI.jobs.every((j) => j.src.url || assetUrl(j.src.name) || sources.has(j.src.name));
    if (canNow) aiStart(); else AI.state = 'at the next start';
    return canNow;
}
// How far it is, and what it is doing or waiting for, in words (the progress line, Settings, the support report).
export function aiStatusLine() {
    if (!AI.on) return `off (${AI.reason || 'not in this build'})`;
    const made = AI.done - AI.failed, pctDone = Math.floor(aiProgress() * 100);
    if (AI.state === 'done' || AI.state === 'done with errors') return `ready: ${made} of ${AI.total} maps${AI.failed ? `, ${AI.failed} could not be made` : ''}`;
    if (AI.state === 'running') return `${pctDone} % (${made} of ${AI.total} maps). ${AI.engine ? GOV.words() : 'starting: ' + GOV.words()}`;
    return `${pctDone} % (${made} of ${AI.total} maps), ${AI.state}`;
}
// For "Copy a report for support": the state, the device, the governor's counts and the last errors. No file names of the user's.
export function aiReport() {
    const g = GOV.report();
    const lines = [
        `state: ${aiStatusLine()}`,
        `engine: ${AI.engine || 'none yet'}${AI.device ? ` on ${AI.device}` : ''}${AI.dataType ? ` (${AI.dataType})` : ''}; tried: ${(AI.tried || []).map((t) => `${t.path} ${t.ok ? 'ok' : 'no'}${t.error ? ` (${t.error})` : ''}`).join(', ') || 'nothing yet'}`,
        `kept in: ${AI.cache || 'nowhere yet'}; made this session: ${AI.madeNow || 0}; read from the cache: ${AI.cached}`,
        `governor: ${g.grants} frames carried work out of ${g.frames} (${g.idleGrants} on the title screen or paused, ${g.roomGrants} with time to spare); refused: ${g.refusedMoving} moving, ${g.refusedRoom} no room, ${g.refusedLate} after a late frame; late frames right after work: ${g.lateAfterGrant}`,
        `pieces of work: ${g.slices}, average ${g.sliceAvgMs} ms, longest on the graphics chip or the game's thread ${g.sliceMaxMs} ms, over ${SLICE_MS} ms: ${g.sliceOver}`,
    ];
    for (const e of AI.errors.slice(-5)) lines.push(`error: ${String(e).slice(0, 200)}`);
    return lines.join('\n');
}
if (typeof window !== 'undefined') window.__NH_AI_REPORT = aiReport;
export function aiProgress() { return AI.total ? (AI.done + (AI.state === 'running' && AI.current ? (AI.jobFrac || 0) * 0.8 : 0)) / AI.total : 1; }

// For the tests: run one picture through a path and get the pixels back (worker started on demand).
export async function aiTestRun(prefer, kind, bytes, fmt, opts = {}) {
    if (!worker) startWorker();
    const r0 = await aiInitWorker(prefer, false);
    const r = await post({ type: 'job', kind, src: { bytes: bytes.buffer, fmt, layout: opts.layout || 'rgb' }, encode: !!opts.encode, method: opts.method || 'net', backProject: opts.backProject }, [bytes.buffer]);
    if (opts.bench) r.bench = await post({ type: 'bench', n: opts.bench });
    r.init = r0;
    return r;
}
export function aiTestStop() { if (worker) { worker.terminate(); worker = null; } }
