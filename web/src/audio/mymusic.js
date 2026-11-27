// My Music: the player's own music files, played on a radio station of their own ("My
// Music", the last station: in the car with , and . like the others, and in the phone's
// Spotify app on foot through earphones).
//
// Adding: the phone's "Add songs" opens the browser's file picker (audio files, several at
// once; "Add a folder" where the browser can pick folders). Each file's title and artist come
// from its tags (tags.js, our own small parser), else from its name. The files are kept in the
// browser's IndexedDB ("sbs-mymusic", the store "songs": the file itself and its title and
// artist), so they are still there the next time the game is opened. Nothing of them is ever
// written into the game's file, the saved game or the repository: they stay in this browser.
// Where the browser refuses to store them (a private window, storage switched off, the disk
// full) the songs play for this session only and the app says so.
//
// Playing: one <audio> element, its sound taken into the game's audio graph
// (createMediaElementSource) and fed into the radio's bus: so the car radio's speakers, the
// little room, the ducking under speech and the DJ, the chase music, the venues' muffling and
// the Music volume all apply as to the other stations. It plays only while the station is
// heard (in a car, or with earphones in) and pauses otherwise; it picks up where it was, in
// whichever car and with whichever character. At the end of a song the next one plays (in
// order, or shuffled). A file the browser cannot play is skipped with a note.
//
// Cost: nothing per frame while another station or no radio plays; while it plays, one check
// a frame of a number (no allocation). Decoding is the browser's media pipeline, streamed: a
// song is never held whole in memory as samples.

import { readTags } from './tags.js';

const DB = 'sbs-mymusic', STORE = 'songs', BIG = 64 * 1024 * 1024, EDGE = 2 * 1024 * 1024;
const AUDIO_EXT = /\.(mp3|m4a|mp4|aac|wav|wave|ogg|oga|opus|flac|webm|weba)$/i;

function idbOpen() {
    return new Promise((resolve, reject) => {
        let req;
        try { req = indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('indexedDB refused'));
        req.onblocked = () => reject(new Error('indexedDB blocked'));
    });
}
const tx = (db, mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
    let out;
    try { out = fn(s); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : out);
    t.onerror = () => reject(t.error || new Error('transaction failed'));
    t.onabort = () => reject(t.error || new Error('transaction aborted'));
});

// The bytes a tag can be in: the whole file when it is not huge, else its first and last
// two megabytes (ID3v2 at the start, ID3v1 at the end; a big MP4 may then go untitled).
async function tagBytes(file) {
    const ab = (b) => (b.arrayBuffer ? b.arrayBuffer() : new Response(b).arrayBuffer());
    if (file.size <= BIG) return new Uint8Array(await ab(file));
    const head = new Uint8Array(await ab(file.slice(0, EDGE))), tail = new Uint8Array(await ab(file.slice(file.size - EDGE)));
    const out = new Uint8Array(head.length + tail.length); out.set(head); out.set(tail, head.length);
    return out;
}

export class MyMusic {
    constructor(A, radio) {
        this.A = A; this.radio = radio;
        this.songs = [];              // [{ id, title, artist, name, size, added }] (no file data)
        this.session = new Map();     // id -> Blob: songs kept for this session only (storage refused)
        this.db = null;
        this.stored = null;           // true: kept in the browser; false: this session only; null: not known yet
        this.note = '';               // what the app says about storage
        this.cur = -1;                // index into songs of the song loaded
        this.wantPlay = true;         // paused by the player's own choice: false
        this.shuffle = false;
        this.order = [];              // the play order (indices) when shuffled
        this.el = null; this.node = null; this.url = '';
        this.heardAt = -1;            // the audio clock when the station was last sequenced
        this.listeners = new Set();
        this.ready = this.load();
        this.errors = 0;
        this.failed = [];             // [{ name, why }] files of the last add that could not be read
        this.only = null;             // an artist: next, previous and shuffle stay within their songs
    }

    // ------------------------------------------------------------------ storage
    async load() {
        if (typeof indexedDB === 'undefined') { this.refused('no IndexedDB'); return; }
        try {
            this.db = await idbOpen();
            const all = await tx(this.db, 'readonly', (s) => s.getAll());
            this.songs = (all || []).map((r) => ({ id: r.id, title: r.title, artist: r.artist, name: r.name, size: r.size, added: r.added })).sort((a, b) => a.added - b.added || a.id - b.id);
            this.stored = true;
            this.note = '';
        } catch (e) { this.refused(e && e.message); }
        this.changed();
    }
    refused(why) {
        this.db = null; this.stored = false;
        this.note = 'This browser will not keep your songs (a private window, or storage switched off): they play for this session only.';
        this.why = String(why || '');
    }
    onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    changed() { for (const f of this.listeners) { try { f(); } catch (e) { console.warn(e); } } }

    // Add files (a FileList or an array of File). Resolves with how many were added.
    async add(files) {
        await this.ready;
        const all = Array.from(files || []).filter(Boolean);
        this.failed = [];
        const list = [];
        for (const f of all) {
            if (!(/^audio\//.test(f.type || '') || AUDIO_EXT.test(f.name || ''))) { if (!/^\./.test(f.name || '') && !/\.(jpe?g|png|gif|txt|nfo|m3u8?|cue|log|ini|db)$/i.test(f.name || '')) this.failed.push({ name: f.name, why: 'not an audio file' }); continue; }
            // (can this browser play it? a quick look at its first bytes by the media pipeline)
            const ok = await this.probe(f);
            if (ok !== true) { this.failed.push({ name: f.name, why: ok }); continue; }
            list.push(f);
        }
        if (!list.length) { this.changed(); return 0; }
        if (this.db && navigator.storage && navigator.storage.persist && !this.askedPersist) { this.askedPersist = true; navigator.storage.persist().catch(() => {}); }
        let n = 0;
        for (const f of list) {
            let tags;
            try { tags = readTags(await tagBytes(f), f.name); } catch (e) { tags = readTags(new Uint8Array(0), f.name); }
            const rec = { title: tags.title, artist: tags.artist, name: String(f.name || '').slice(0, 200), size: f.size | 0, type: f.type || '', added: Date.now() + n };
            let id = null;
            if (this.db) {
                try { id = await tx(this.db, 'readwrite', (s) => s.add({ ...rec, blob: f })); } catch (e) {
                    // (full, or refused now: this one and the rest for the session only)
                    this.refused(e && e.message); id = null;
                }
            }
            if (id === null || id === undefined) { id = `s${Date.now().toString(36)}${n}`; this.session.set(id, f); }
            this.songs.push({ id, ...rec });
            n++;
        }
        this.order = [];
        this.added = (this.added || 0) + n;
        this.changed();
        return n;
    }
    // Whether this browser can decode a file: its metadata loaded in a spare element (a few
    // milliseconds; 6 s at most). Resolves true or the reason.
    probe(f) {
        if (typeof Audio === 'undefined' || typeof URL === 'undefined') return Promise.resolve(true);
        return new Promise((resolve) => {
            const a = new Audio(), u = URL.createObjectURL(f);
            let done = false;
            const end = (v) => { if (done) return; done = true; clearTimeout(t); a.removeAttribute('src'); try { a.load(); } catch (e) { /* */ } URL.revokeObjectURL(u); resolve(v); };
            const t = setTimeout(() => end('this browser took too long to read it'), 6000);
            a.preload = 'metadata';
            a.addEventListener('loadedmetadata', () => end(true), { once: true });
            a.addEventListener('error', () => end('this browser cannot play this kind of file, or it is damaged'), { once: true });
            a.src = u;
        });
    }
    // Files and folders dropped on the game's window (a DataTransfer): every audio file inside, folders read through.
    async fromDrop(dt) {
        const out = [], entries = [];
        if (dt.items) for (const it of dt.items) { const e = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null; if (e) entries.push(e); else if (it.kind === 'file') { const f = it.getAsFile(); if (f) out.push(f); } }
        else for (const f of dt.files || []) out.push(f);
        const walk = async (e, depth) => {
            if (depth > 6 || out.length > 2000) return;
            if (e.isFile) { await new Promise((res) => e.file((f) => { out.push(f); res(); }, () => res())); return; }
            if (e.isDirectory) {
                const r = e.createReader();
                for (;;) {
                    const batch = await new Promise((res) => r.readEntries(res, () => res([])));
                    if (!batch.length) break;
                    for (const c of batch) await walk(c, depth + 1);
                }
            }
        };
        for (const e of entries) await walk(e, 0);
        return this.add(out);
    }
    // the artists (from the tags), with their songs' indices, A to Z
    artists() {
        const m = new Map();
        this.songs.forEach((s, i) => { const a = s.artist || 'Unknown artist'; if (!m.has(a)) m.set(a, []); m.get(a).push(i); });
        return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, idx]) => ({ name, idx }));
    }
    // play only one artist, shuffled (null: every song again)
    async playArtist(name) {
        this.only = name; this.shuffle = true; this.order = [];
        const pool = this.pool();
        if (!pool.length) { this.only = null; return; }
        this.wantPlay = true;
        await this.loadSong(this.shuffled()[0]);
        if (this.heard()) this.resume();
        this.changed();
    }
    pool() { const out = []; this.songs.forEach((s, i) => { if (!this.only || (s.artist || 'Unknown artist') === this.only) out.push(i); }); return out; }
    async remove(id) {
        const i = this.songs.findIndex((s) => s.id === id);
        if (i < 0) return false;
        const playing = i === this.cur;
        if (this.session.has(id)) this.session.delete(id);
        else if (this.db) { try { await tx(this.db, 'readwrite', (s) => s.delete(id)); } catch (e) { console.warn('my music: not removed', e); } }
        this.songs.splice(i, 1);
        if (playing) { this.unload(); this.cur = -1; } else if (this.cur > i) this.cur--;
        this.order = [];
        this.changed();
        return true;
    }
    async blobOf(id) {
        if (this.session.has(id)) return this.session.get(id);
        if (!this.db) return null;
        const r = await tx(this.db, 'readonly', (s) => s.get(id));
        return r && r.blob ? r.blob : null;
    }

    // ------------------------------------------------------------------ playing
    // The element and its way into the graph, made the first time a song plays.
    wire() {
        if (this.el) return true;
        if (typeof Audio === 'undefined' || !this.A.ctx || !this.A.ctx.createMediaElementSource) return false;
        const el = this.el = new Audio();
        el.preload = 'auto';
        try { this.node = this.A.ctx.createMediaElementSource(el); this.node.connect(this.radio.mineIn); } catch (e) { console.warn('my music: no way into the graph', e); this.el = null; return false; }
        el.addEventListener('ended', () => this.next(true));
        el.addEventListener('error', () => { this.errors++; this.skipNote = `Could not play "${this.title()}": skipped`; if (this.songs.length > 1 && this.errors < this.songs.length) this.next(true); else this.changed(); });
        el.addEventListener('playing', () => { this.errors = 0; this.changed(); });
        el.addEventListener('pause', () => this.changed());
        return true;
    }
    unload() {
        if (this.el) { try { this.el.pause(); } catch (e) { /* */ } this.el.removeAttribute('src'); try { this.el.load(); } catch (e) { /* */ } }
        if (this.url) { URL.revokeObjectURL(this.url); this.url = ''; }
    }
    async loadSong(i) {
        if (!this.wire() || i < 0 || i >= this.songs.length) return false;
        const s = this.songs[i], tok = (this.tok = (this.tok || 0) + 1);
        const blob = await this.blobOf(s.id).catch(() => null);
        if (tok !== this.tok) return false;                 // (another song was asked for meanwhile)
        this.unload();
        this.cur = i;
        if (!blob) { this.skipNote = `"${s.title}" is no longer stored`; this.changed(); return false; }
        this.url = URL.createObjectURL(blob);
        this.el.src = this.url;
        this.loaded = (this.loaded || 0) + 1;
        this.changed();
        return true;
    }
    // Every frame the station is heard (radio.sequence): keep it playing.
    frame() {
        this.heardAt = this.A.now();
        if (!this.songs.length || !this.wantPlay) return;
        if (this.cur < 0 || this.cur >= this.songs.length) { if (!this.busy) { this.busy = true; this.loadSong(this.first()).finally(() => { this.busy = false; }); } return; }
        const el = this.el;
        if (el && el.paused && el.src && !this.busy && !el.ended) this.resume();
    }
    // The station is not heard any more (another station, out of the car, the pause menu).
    quiet() { if (this.el && !this.el.paused) { try { this.el.pause(); } catch (e) { /* */ } } }
    resume() {
        const el = this.el;
        if (!el || !el.src) return;
        this.busy = true;
        const p = el.play();
        if (p && p.then) p.then(() => { this.busy = false; this.blocked = false; }, (e) => { this.busy = false; this.blocked = String(e && e.name); this.wantPlay = this.blocked !== 'NotAllowedError' ? this.wantPlay : false; this.changed(); });
        else this.busy = false;
    }
    first() { if (!this.shuffle) return this.pool()[0] ?? 0; this.order = this.shuffled(); return this.order[0]; }
    shuffled() { const a = this.pool(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    nextIndex(step) {
        const n = this.songs.length;
        if (!n) return -1;
        const pool = this.pool(), m = pool.length;
        if (!m) return -1;
        if (!this.shuffle) { const k = pool.indexOf(this.cur); return pool[((k < 0 ? (step > 0 ? -1 : 0) : k) + step + m) % m]; }
        if (this.order.length !== m) this.order = this.shuffled();
        const k = this.order.indexOf(this.cur);
        return this.order[((k < 0 ? 0 : k + step) + m) % m];
    }
    // The player's buttons
    async play(i) { this.wantPlay = true; if (i === undefined || i === this.cur) { if (this.cur < 0) await this.loadSong(this.first()); if (this.heard()) this.resume(); } else { await this.loadSong(i); if (this.heard()) this.resume(); } this.changed(); }
    pause() { this.wantPlay = false; this.quiet(); this.changed(); }
    toggle() { if (this.playing) this.pause(); else this.play(); }
    async next(auto) { const i = this.nextIndex(1); if (i < 0) return; if (!auto) this.wantPlay = true; await this.loadSong(i); if (this.heard() && this.wantPlay) this.resume(); }
    async prev() { if (this.el && this.el.currentTime > 4) { this.el.currentTime = 0; return; } const i = this.nextIndex(-1); if (i < 0) return; this.wantPlay = true; await this.loadSong(i); if (this.heard()) this.resume(); }
    setShuffle(v) { this.shuffle = !!v; if (!v) this.only = null; this.order = []; this.changed(); }
    heard() { return this.A.now() - this.heardAt < 0.5; }

    get playing() { return !!this.el && !this.el.paused && !this.el.ended; }
    title() { const s = this.songs[this.cur]; return s ? s.title : ''; }
    // "Title - Artist" of the song loaded, or '' with nothing
    nowText() { const s = this.songs[this.cur]; return s ? (s.artist ? `${s.title} - ${s.artist}` : s.title) : ''; }
    position() { const el = this.el; return el ? { t: el.currentTime || 0, d: Number.isFinite(el.duration) ? el.duration : 0 } : { t: 0, d: 0 }; }
}
