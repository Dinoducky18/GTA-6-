// The Content pack's spoken lines (round 31): the pack missions' lines, made once in the speaker's own neural voice by
// web/tools/content/voices/bake.mjs and carried by the pack as Opus clips (voices/<city>/index.json and clips.bin).
// When a story line is said in a voice that has a baked clip of exactly that line, src/audio/speech.js plays the clip
// as it plays a neural line (the voice emitter, the subtitle with it, the mouth from its loudness), so the pack's
// lines are heard in their voices in every edition, even where the speech model itself is not there (Light, Mini).
// Data only: the clips are decoded by the browser's own audio decoder; nothing is run.
//
//   loadBaked()                     read this city's list from the pack (once; nothing without the pack)
//   bakedFor(voiceId, text, ctx)    { state: 'pending' | 'ready' | 'failed', pcm, env, sr, secs } or null
import { contentJSON, contentFile } from '../assets/content.js';
import { CITY } from '../core/city.js';

const ENV_HZ = 50, KEEP = 48;
const B = { index: new Map(), loading: null, made: new Map(), clips: null };
export const BAKED = { lines: 0, played: 0, failed: 0 };

export function loadBaked() {
    if (B.loading) return B.loading;
    B.loading = contentJSON(`voices/${CITY}/index.json`).then((ix) => {
        if (!ix || !Array.isArray(ix.lines)) return;
        for (const e of ix.lines) if (e && typeof e.v === 'string' && typeof e.t === 'string' && Number.isInteger(e.o) && Number.isInteger(e.n) && e.o >= 0 && e.n > 0) B.index.set(`${e.v}|${e.t}`, { o: e.o, n: e.n });
        BAKED.lines = B.index.size;
    }, () => { /* no pack: nothing */ });
    return B.loading;
}
export const bakedOn = () => B.index.size > 0;

// the clip of this line in this voice: decoded the first time it is asked for (while the line waits its turn)
export function bakedFor(voiceId, text, ctx) {
    const key = `${voiceId}|${text}`, f = B.index.get(key);
    if (!f || !ctx) return null;
    let e = B.made.get(key);
    if (e) { B.made.delete(key); B.made.set(key, e); return e; }
    e = { state: 'pending', pcm: null, env: null, sr: 24000, secs: 0, baked: true };
    B.made.set(key, e);
    if (B.made.size > KEEP) B.made.delete(B.made.keys().next().value);
    // (every clip of the city is in one file, clips.bin, read once)
    (B.clips || (B.clips = contentFile(`voices/${CITY}/clips.bin`))).then((u8) => {
        if (!u8 || f.o + f.n > u8.length) throw new Error('missing');
        const buf = u8.buffer.slice(u8.byteOffset + f.o, u8.byteOffset + f.o + f.n);
        return new Promise((ok, no) => { const p = ctx.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); });
    }).then((ab) => {
        const ch = ab.getChannelData(0), n = ch.length, pcm = new Int16Array(n);
        for (let i = 0; i < n; i++) { const v = ch[i]; pcm[i] = v > 1 ? 32767 : v < -1 ? -32767 : Math.round(v * 32767); }
        // the mouth: loudness in windows of 1/50 s, as the neural voices' own (neuralvoice/nv-worker.js)
        const win = Math.round(ab.sampleRate / ENV_HZ), ne = Math.ceil(n / win), rms = new Float32Array(ne);
        let top = 1e-6;
        for (let k = 0; k < ne; k++) { let s = 0; const end = Math.min(n, (k + 1) * win); for (let i = k * win; i < end; i++) s += ch[i] * ch[i]; rms[k] = Math.sqrt(s / Math.max(1, end - k * win)); if (rms[k] > top) top = rms[k]; }
        const env = new Uint8Array(ne);
        for (let k = 0; k < ne; k++) env[k] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.max(0, rms[k] / top - 0.04) / 0.96, 0.6))));
        Object.assign(e, { state: 'ready', pcm, env, sr: ab.sampleRate, secs: n / ab.sampleRate });
    }).catch(() => { e.state = 'failed'; BAKED.failed++; });
    return e;
}
