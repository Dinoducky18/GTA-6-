// Neural voices (round 22, "people": voices): the people of the game speak with a small neural speech model in
// place of the browser's own voices, where its files are beside the page.
//
//   the model     KittenTTS 2 Nano, English (Apache-2.0; 17 MB; ten voices), run by ONNX Runtime Web (MIT) as
//                 WebAssembly on the processor, in a worker of its own (nv-worker.js): never on the game's thread
//   the text      audio/neuralvoice/front.js: a dictionary and rules, no eSpeak (nothing here is GPL); it runs in the
//                 worker too (the build writes it into the worker's file), so this page carries only this file
//                 and the voice table
//   the voices    audio/neuralvoice/voices.js: by the speaker's key, sex, age and the city
//   where from    <page>/voices/: the desktop app's Full and HD editions (resources/voices/, desktop/main.js), a page
//                 served over http (web/dist/voices/). Made by `node web/tools/voices/fetch_voices.mjs`, put there
//                 by web/build.mjs. The Light and Mini editions, a page opened from a file, a build without the
//                 folder: the present voices, silently
//   the cache     a line a voice has said is kept (memory, 32 MB; and IndexedDB, 48 MB, across starts: in the desktop
//                 app that is the app's data folder), so the second time it is there at once
//   too slow      a computer that needs longer to make a line than the line lasts gets the present voices back
//
// audio/speech.js asks for a line's pieces as soon as the line is queued (request below) and plays them through
// the game's own sound graph when its turn comes; a piece that is not made in time is said by the present voice.
// window.__NH_NV (NV below) is the state for the tests and the Settings row.

import { nvVoiceFor } from './voices.js';
import { CITY } from '../../core/city.js';

const NV_API = 1;
const NV_MEM_MAX = 32 * 1048576, NV_DISK_MAX = 48 * 1048576, NV_QUEUE_MAX = 10;
const NV_SLOW_RTF = 1.15;          // a line that takes longer to make than this times its length: too slow

export const NV = {
    state: 'idle', reason: '', base: '', model: '', threads: 0, initMs: 0, cache: '',      // state: idle (not started) | loading | ready | off | failed
    stats: { requests: 0, made: 0, memHits: 0, diskHits: 0, dropped: 0, errors: 0, played: 0, fellBack: 0, madeMs: 0, madeSecs: 0, lastMs: 0, lastSecs: 0, memBytes: 0, diskBytes: 0 },
};
const nvTest = () => { try { return (typeof window !== 'undefined' && (window.__NH_NV_TEST || JSON.parse(window.localStorage.getItem('sbs.nvTest') || 'null'))) || {}; } catch (e) { return {}; } };

// Why the neural voices are not used here ('' when they may be).
export function nvEligible(settings) {
    if (typeof window === 'undefined' || typeof Worker === 'undefined' || typeof fetch === 'undefined') return 'no browser';
    const ed = window.__NH_EDITION;
    if (settings && settings.neuralVoice === 'off') return 'switched off in Settings';
    if (ed !== 'full' && ed !== 'hd' && ed !== 'lite') return `not in the ${ed || 'this'} edition`;
    const p = typeof location !== 'undefined' ? location.protocol : '';
    if (p !== 'http:' && p !== 'https:' && p !== 'app:') return 'this page was opened from a file: the voice files beside it cannot be read (the desktop app can)';
    // (a page built without the voice files does not go looking for them over http: a file that is not there is an error in the browser's console)
    if (p !== 'app:' && window.__NH_VOICES === 0) return 'this page was built without the voice files';
    return '';
}

// ---- the kept lines: IndexedDB, two stores (the sound, and a small list of what is there and when it was used)
function nvDisk(version) {
    if (typeof indexedDB === 'undefined') return null;
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((ok, fail) => {
        let r;
        try { r = indexedDB.open('sbs-neural-voices', 1); } catch (e) { fail(e); return; }
        r.onupgradeneeded = () => { r.result.createObjectStore('lines'); r.result.createObjectStore('index'); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error || new Error('IndexedDB refused'));
        r.onblocked = () => fail(new Error('IndexedDB blocked'));
    }));
    const req = (r) => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
    const index = new Map();         // key -> { b: bytes, t: last used }
    let total = 0;
    const D = {
        index,
        get bytes() { return total; },
        // the list; lines of another model version are thrown away
        async load() {
            const db = await open(), tx = db.transaction(['index', 'lines'], 'readwrite'), ix = tx.objectStore('index'), ln = tx.objectStore('lines');
            const keys = await req(ix.getAllKeys()), vals = await req(ix.getAll());
            for (let i = 0; i < keys.length; i++) {
                const k = String(keys[i]);
                if (!k.startsWith(version + '|') || !vals[i]) { ix.delete(keys[i]); ln.delete(keys[i]); continue; }
                index.set(k.slice(version.length + 1), vals[i]); total += vals[i].b || 0;
            }
        },
        async get(key) {
            const db = await open(), tx = db.transaction(['index', 'lines'], 'readwrite');
            const v = await req(tx.objectStore('lines').get(`${version}|${key}`));
            const m = index.get(key);
            if (v && m) { m.t = Date.now(); tx.objectStore('index').put(m, `${version}|${key}`); }
            return v || null;
        },
        async put(key, rec, bytes) {
            const db = await open(), tx = db.transaction(['index', 'lines'], 'readwrite'), ix = tx.objectStore('index'), ln = tx.objectStore('lines');
            const m = { b: bytes, t: Date.now() };
            if (index.has(key)) total -= index.get(key).b || 0;
            index.set(key, m); total += bytes;
            ln.put(rec, `${version}|${key}`); ix.put(m, `${version}|${key}`);
            // over the limit: the lines used longest ago go, down to four fifths of it
            if (total > NV_DISK_MAX) {
                const old = [...index].sort((a, b) => a[1].t - b[1].t);
                for (const [k, mm] of old) { if (total <= NV_DISK_MAX * 0.8) break; if (k === key) continue; index.delete(k); total -= mm.b || 0; ln.delete(`${version}|${k}`); ix.delete(`${version}|${k}`); }
            }
            await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = () => fail(tx.error); tx.onabort = () => fail(tx.error); });
        },
        async clear() { const db = await open(), tx = db.transaction(['index', 'lines'], 'readwrite'); tx.objectStore('index').clear(); tx.objectStore('lines').clear(); index.clear(); total = 0; },
    };
    return D;
}

export class NeuralVoice {
    // settings: the game's settings object, or a function that gives it (read when a line is asked for:
    // neuralVoice 'on' | 'off')
    constructor(settings) {
        this.getSettings = typeof settings === 'function' ? settings : () => settings || {};
        this.lines = new Map();          // key -> entry (memory, in order of use)
        this.jobs = [];                  // entries waiting for the worker, the most pressing first
        this.busy = null;                // the entry the first worker is making (round 23: each worker of the pool holds its own: w.job)
        this.worker = null;              // the first worker (round 23: this.pool holds every one, up to nvPoolSize())
        this.pool = [];
        this.lastBusy = 0;
        this.man = null;
        this.disk = null;
        this.seq = 0;
        this.slow = 0;
        this.started = false;
        if (typeof window !== 'undefined') window.__NH_NV = NV;
    }
    get settings() { return this.getSettings() || {}; }
    get ready() { return NV.state === 'ready' && this.settings.neuralVoice !== 'off'; }
    get loading() { return NV.state === 'loading'; }
    // nothing being made, nothing waiting
    get idle() { return !this.jobs.length && this.pool.every((p) => !p.job); }
    // is this piece made already (in memory, being made, or kept from an earlier start)?
    known(text, voice) { const key = `${voice.id}|${text}`; return this.lines.has(key) || !!(this.disk && this.disk.index.has(key)); }

    // Find the files and start the worker (once; called when the game first plays). Never throws: on any failure the
    // state says why and the present voices carry on.
    async start() {
        if (this.started) return NV.state === 'ready';
        this.started = true;
        const T = nvTest();
        const why = T.force ? '' : nvEligible(this.settings);
        if (why) { NV.state = 'off'; NV.reason = why; return false; }
        NV.state = 'loading';
        try {
            const base = T.base || new URL('voices/', location.href).href;
            NV.base = base;
            // (round 23: the voices' data files may come in the optional HD pack instead: the desktop app serves the pack's
            // copies under voices/ itself (desktop/main.js); the browser HD build has the pack unpacked beside the page)
            // (round 23: the voices' data files are looked for in the installed HD pack first: the desktop app serves the pack's
            // copies under voices/ itself (desktop/main.js); a browser HD build has the pack unpacked beside the page, and says
            // so in window.__NH_HDPACK.voices (assets/hdpack.js); else, or if that fails, voices/ beside the page)
            const HP = window.__NH_HDPACK, inPack = !T.base && location.protocol !== 'app:' && HP && HP.on && HP.voices;
            let data = inPack ? new URL('assets/hdpack/voices/', location.href).href : base, r = await fetch(data + 'nv.json', { cache: 'no-cache' });
            if (!r.ok && inPack) { data = base; r = await fetch(base + 'nv.json', { cache: 'no-cache' }); }
            if (!r.ok) { NV.state = 'off'; NV.reason = 'no voice files beside the page'; return false; }
            NV.data = data;
            const man = await r.json();
            if (!man || man.api !== NV_API || !man.vocab || !man.voices) throw new Error('the voice files are of another version');
            this.man = man;
            NV.model = `${man.model} (${man.weights})`;
            const version = `v${NV_API}-${man.weights}-${String((man.files.find((f) => f.name === 'nv-model.onnx') || {}).sha256 || '').slice(0, 8)}`;
            // the kept lines (a page that may not use IndexedDB keeps them for this session only)
            if (T.cache !== 'memory') {
                try { this.disk = nvDisk(version); if (this.disk) { await this.disk.load(); NV.stats.diskBytes = this.disk.bytes; } } catch (e) { this.disk = null; }
            }
            NV.cache = this.disk ? 'IndexedDB (kept between starts)' : 'this session only';
            this.worker = await this.startWorker(base, man, data);
            NV.state = 'ready'; NV.reason = '';
            NV.workers = 1;
            // (round 23) a second worker where the computer has the cores: a new line's first piece is no longer made behind
            // another line's longer piece (one thread each, as the first). It is started only once the first has been idle for
            // two seconds: loading a model takes a few seconds of a core, and the first lines of a game should not wait for it
            const more = nvPoolSize() - 1;
            if (more > 0) {
                this.lastBusy = performance.now();
                const tick = setInterval(() => {
                    if (NV.state !== 'ready' || !this.worker) { clearInterval(tick); return; }
                    if (!this.idle || performance.now() - this.lastBusy < 2000) return;
                    clearInterval(tick);
                    for (let k = 0; k < more; k++) this.startWorker(base, man, data).then((w) => { if (NV.state === 'ready' && this.worker) { NV.workers = this.pool.length; this.pump(); } else { try { w.terminate(); } catch (e) { /* gone */ } } }, () => { /* the first one carries on alone */ });
                }, 500);
            }
            return true;
        } catch (e) {
            this.fail(String((e && e.message) || e));
            return false;
        }
    }
    startWorker(base, man, data = base) {
        return new Promise((ok, fail) => {
            let done = false;
            const w = new Worker(base + 'nv-worker.js'), slot = { w, job: null };
            const timer = setTimeout(() => { if (!done) { done = true; fail(new Error('the voice worker did not start in time')); } }, 90000);
            w.onerror = (e) => { if (!done) { done = true; clearTimeout(timer); fail(new Error(e.message || 'the voice worker could not start')); } else this.fail(e.message || 'the voice worker stopped'); };
            w.onmessage = (e) => {
                const m = e.data || {};
                if (m.type === 'ready') { done = true; clearTimeout(timer); if (!this.pool.length) { NV.threads = m.threads; NV.initMs = Math.round(m.ms); NV.words = m.words; } if (NV.state === 'loading' || NV.state === 'ready') this.pool.push(slot); ok(w); }
                else if (m.type === 'failed') { done = true; clearTimeout(timer); fail(new Error(m.error)); }
                else if (m.type === 'audio') this.onAudio(m, slot);
                else if (m.type === 'error') this.onError(m, slot);
            };
            w.postMessage({ type: 'init', base, data, manifest: { api: man.api, rows: man.rows, dim: man.dim, sampleRate: man.sampleRate, voices: man.voices.map((v) => v.key), vocab: man.vocab, endToken: man.endToken } });
        });
    }
    fail(why) {
        NV.state = 'failed'; NV.reason = why;
        for (const p of this.pool) { try { p.w.terminate(); } catch (e) { /* gone */ } if (p.job) this.drop(p.job); p.job = null; }
        this.pool.length = 0; this.worker = null;
        for (const e of this.jobs) this.drop(e);
        this.jobs.length = 0;
        if (this.busy) { this.drop(this.busy); this.busy = null; }
    }
    drop(e) { if (e.state === 'pending') { e.state = 'failed'; this.lines.delete(e.key); NV.stats.dropped++; } }

    // The voice of a speaker here (the city this page plays). street: one of the townsfolk.
    voice(key, female, age, street) { return nvVoiceFor(key, female, age, CITY, street); }

    // Ask for a piece of a line in a voice. text: already speakable (numbers spelt out). pri: the more, the sooner.
    // Returns the entry: { state: 'pending' | 'ready' | 'failed', pcm (Int16Array), env (Uint8Array, 50 a second),
    // secs, sr, from: 'made' | 'memory' | 'kept' }, or null when the neural voices are not running.
    request(text, voice, pri = 0) {
        if (!this.ready || !text) return null;
        const S = NV.stats, key = `${voice.id}|${text}`;
        S.requests++;
        let e = this.lines.get(key);
        if (e) {
            this.lines.delete(key); this.lines.set(key, e);       // (used last: it goes to the end)
            if (e.state === 'ready') { S.memHits++; e.from = 'memory'; }
            else if (e.state === 'pending' && pri > e.pri) { e.pri = pri; this.sort(); }
            return e;
        }
        e = { key, text, voice, pri, state: 'pending', pcm: null, env: null, secs: 0, sr: this.man.sampleRate, from: '', asked: performance.now(), ms: 0, seq: this.seq++ };
        this.lines.set(key, e);
        if (this.disk && this.disk.index.has(key)) {
            // kept from an earlier start: read back (a few milliseconds); if it has gone, made again
            this.disk.get(key).then((rec) => {
                if (e.state !== 'pending') return;
                if (rec && rec.p && rec.e) { e.pcm = new Int16Array(rec.p); e.env = new Uint8Array(rec.e); e.secs = rec.s; e.sr = rec.r || e.sr; e.from = 'kept'; e.ms = performance.now() - e.asked; this.keep(e); S.diskHits++; }
                else this.enqueue(e);
            }, () => { if (e.state === 'pending') this.enqueue(e); });
            return e;
        }
        this.enqueue(e);
        return e;
    }
    sort() { this.jobs.sort((a, b) => b.pri - a.pri || a.seq - b.seq); }
    enqueue(e) {
        this.jobs.push(e); this.sort();
        while (this.jobs.length > NV_QUEUE_MAX) this.drop(this.jobs.pop());
        this.pump();
    }
    pump() {
        if (!this.worker) return;
        for (const p of this.pool) {
            if (p.job || !this.jobs.length) continue;
            const e = p.job = this.jobs.shift();
            if (p.w === this.worker) this.busy = e;
            e.sent = performance.now();
            p.w.postMessage({ type: 'synth', id: e.seq, text: e.text, accent: e.voice.accent, a: e.voice.a, b: e.voice.b, w: e.voice.w, speed: e.voice.speed });
        }
    }
    onAudio(m, slot) {
        const e = slot ? slot.job : this.busy, S = NV.stats;
        this.lastBusy = performance.now();
        if (slot) slot.job = null;
        if (!slot || slot.w === this.worker) this.busy = null;
        if (e && e.seq === m.id) {
            e.pcm = m.pcm; e.env = m.env; e.secs = m.secs; e.sr = m.sr; e.from = 'made'; e.ps = m.ps; e.ms = performance.now() - e.asked; e.madeMs = m.ms;
            S.made++; S.madeMs += m.ms; S.madeSecs += m.secs; S.lastMs = Math.round(m.ms); S.lastSecs = m.secs;
            this.keep(e);
            if (this.disk) {
                const rec = { p: e.pcm.buffer.slice(0), e: e.env.buffer.slice(0), s: e.secs, r: e.sr };
                this.disk.put(e.key, rec, e.pcm.byteLength + e.env.byteLength).then(() => { S.diskBytes = this.disk.bytes; }, () => { /* full or refused: memory only */ });
            }
            // a computer that cannot keep up (three lines running that took longer than they last): the present voices
            if (m.secs > 0.5) { this.slow = m.ms / 1000 > m.secs * NV_SLOW_RTF ? this.slow + 1 : 0; if (this.slow >= 3 && !nvTest().force) { this.fail('too slow on this computer'); NV.state = 'off'; return; } }
        }
        this.pump();
    }
    onError(m, slot) {
        const e = slot ? slot.job : this.busy;
        if (slot) slot.job = null;
        if (!slot || slot.w === this.worker) this.busy = null;
        NV.stats.errors++;
        if (e && e.seq === m.id && e.state === 'pending') { e.state = 'failed'; this.lines.delete(e.key); }
        this.pump();
    }
    // a made line into the memory cache; the ones used longest ago go when it is full
    keep(e) {
        const S = NV.stats;
        e.state = 'ready'; e.bytes = e.pcm.byteLength + e.env.byteLength;
        S.memBytes += e.bytes;
        if (S.memBytes > NV_MEM_MAX) {
            for (const [k, o] of this.lines) { if (S.memBytes <= NV_MEM_MAX * 0.8) break; if (o === e || o.state !== 'ready' || o.playing) continue; this.lines.delete(k); S.memBytes -= o.bytes || 0; }
        }
    }
    // (Settings, the tests) throw the kept lines away
    async clear() {
        for (const [k, o] of this.lines) if (o.state === 'ready' && !o.playing) this.lines.delete(k);
        NV.stats.memBytes = 0;
        if (this.disk) { try { await this.disk.clear(); } catch (e) { /* none */ } NV.stats.diskBytes = 0; }
    }
    dispose() { for (const p of this.pool) { try { p.w.terminate(); } catch (e) { /* gone */ } } this.pool.length = 0; this.worker = null; this.jobs.length = 0; this.busy = null; if (NV.state === 'ready' || NV.state === 'loading') NV.state = 'off'; }
}

// (round 23) How many voice workers: two where the computer has six cores or more (each runs on one; with fewer, the drawing and
// the game's own threads need them), else one; the tests'
// window.__NH_NV_TEST.workers (or localStorage sbs.nvTest) sets it.
export function nvPoolSize() {
    const T = nvTest();
    if (T.workers >= 1) return Math.min(3, T.workers | 0);
    const c = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    return c >= 6 ? 2 : 1;
}

// What the Settings row says of the neural voices now.
export function nvStatusWords() {
    const S = NV.stats;
    if (NV.state === 'ready') return `on: ${NV.model}, on the processor${S.made ? `; ${S.made} lines made so far, ${(S.madeMs / Math.max(0.001, S.madeSecs) / 10).toFixed(0)} % of their length to make` : ''}; lines kept in ${NV.cache}`;
    if (NV.state === 'loading') return 'starting';
    return `not in use (${NV.reason || 'not started'}): the present voices speak`;
}
