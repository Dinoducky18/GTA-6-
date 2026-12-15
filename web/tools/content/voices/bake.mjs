// The Content pack's voices (round 31): every spoken line of the pack's missions, said once in the voice the game gives
// its speaker, with the game's own speech model, and kept as a small Opus file the pack carries.
//
//   node web/tools/voices/fetch_voices.mjs                 (once: the model, web/assets/voices/, git-ignored)
//   node web/tools/content/voices/bake.mjs [--city <id>]   writes web/tools/content/voices/out/<city>/ (git-ignored)
//
// The same choices as the game, so a baked line is exactly the line the game would make itself:
//   - who speaks: a mission's people (their roster's sex), or the city's four (by their place: 0 and 2 women, 1 and 3
//     men); a line of 'me' is made for each of the four the mission allows
//   - the voice: src/audio/neuralvoice/voices.js nvVoiceFor(speaker, female, no age, city) (as missions.say asks)
//   - the sounds: src/audio/speechtext.js speakable(), src/audio/neuralvoice/front.js nvPhonemes() and nvTokens()
//   - the model run, the trimming and the fades: ./run_model.py (nv-worker.js nvRun's steps, in ONNX Runtime)
// Original voices only: the model's own built-in voices mixed by rule; nobody's voice is copied. Nothing goes on the network.
// Output per city: index.json [{ v: voice id, t: the line's text, f: clip name, s: seconds, o, n: its bytes in clips.bin }]
// and clips.bin (every clip, Opus in Ogg, 24 kHz mono, one after the other).
// The game plays one through src/audio/speech.js when a pack line in that voice is said (src/audio/baked.js).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, '..', '..', '..');
const SRC = (p) => pathToFileURL(path.join(WEB, 'src', p)).href;
const VOICES = path.join(WEB, 'assets', 'voices');
export const OUT = path.join(HERE, 'out');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const KBPS = 20;

// the lines to say, per city: [{ key, female, text, city }]
export async function linesOf(city) {
    const f = path.join(WEB, 'tools', 'content', 'missions', `${city}.mjs`);
    if (!fs.existsSync(f)) return [];
    const data = (await import(pathToFileURL(f).href)).default;
    const { rosterLook } = await import(SRC('game/humanroster.js'));
    const PLAYERS = ['Mara', 'Dez', 'Lena', 'Tomas'];
    const out = [];
    const add = (who, text, m) => {
        const as = who === 'me' ? (m.who && m.who.length ? m.who : [0, 1, 2, 3]) : [who];
        for (const w of as) {
            if (typeof w === 'number') out.push({ key: PLAYERS[w], female: w % 2 === 0, text });
            else if (data.cast[w]) out.push({ key: String(w), female: !!rosterLook(data.cast[w].roster).female, text });
        }
    };
    for (const m of data.missions) {
        for (const s of m.steps) if (s.type === 'scene') for (const [w, t] of s.lines) add(w, t, m);
        for (const o of m.outro || []) for (const [w, t] of o.lines) add(w, t, m);
    }
    return out;
}

async function bake(city) {
    const { nvVoiceFor } = await import(SRC('audio/neuralvoice/voices.js'));
    const { speakable } = await import(SRC('audio/speechtext.js'));
    const F = await import(SRC('audio/neuralvoice/front.js'));
    const man = JSON.parse(fs.readFileSync(path.join(VOICES, 'nv.json'), 'utf8'));
    const lex = JSON.parse(fs.readFileSync(path.join(VOICES, 'nv-lexicon.json'), 'utf8'));
    F.nvSetLexicon(lex.words || lex);
    const dir = path.join(OUT, city), raw = path.join(OUT, '.raw', city);
    fs.mkdirSync(dir, { recursive: true });
    const seen = new Map(), jobs = [];
    for (const L of await linesOf(city)) {
        const v = nvVoiceFor(L.key, L.female, undefined, city, false), key = `${v.id}|${L.text}`;
        if (seen.has(key)) continue;
        const name = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
        const ps = F.nvPhonemes(speakable(L.text), v.accent || null), ids = Array.from(F.nvTokens(ps, man.vocab, man.endToken || 10));
        if (ids.length < 4 || ids.length > man.rows) { console.warn(`  skipped (length ${ids.length}): ${L.text.slice(0, 60)}`); continue; }
        seen.set(key, { v: v.id, t: L.text, f: `${name}.ogg` });
        jobs.push({ name, ids, a: v.a, b: v.b, w: v.w, speed: v.speed });
    }
    const jf = path.join(OUT, '.raw', `${city}.jobs.json`);
    fs.mkdirSync(path.dirname(jf), { recursive: true });
    fs.writeFileSync(jf, JSON.stringify({ rows: man.rows, dim: man.dim, jobs }));
    console.log(`[voices ${city}] ${jobs.length} lines in ${new Set(jobs.map((j) => `${j.a}.${j.b}.${j.w}.${j.speed}`)).size} voices`);
    const r = spawnSync('python3', ['-I', path.join(HERE, 'run_model.py'), jf, path.join(VOICES, 'nv-model.onnx'), path.join(VOICES, 'nv-voices.bin'), raw], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('the model run failed');
    const index = [];
    for (const [, e] of seen) {
        const name = e.f.replace('.ogg', ''), src = path.join(raw, `${name}.raw`), dst = path.join(dir, e.f);
        if (!fs.existsSync(src)) continue;
        if (!fs.existsSync(dst)) {
            const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(man.sampleRate || 24000), '-ac', '1', '-i', src, '-c:a', 'libopus', '-b:a', `${KBPS}k`, '-application', 'voip', '-map_metadata', '-1', dst]);
            if (enc.status !== 0) { console.warn(`  could not encode ${name}`); continue; }
        }
        index.push({ ...e, s: +(fs.statSync(src).size / 2 / (man.sampleRate || 24000)).toFixed(2) });
    }
    // (the clips of a city in one file, clips.bin, each at its offset: a pack of a few big files installs far faster than one
    // of a thousand small ones, and the game reads one file per city)
    const parts = []; let off = 0;
    for (const e of index) { const b = fs.readFileSync(path.join(dir, e.f)); e.o = off; e.n = b.length; off += b.length; parts.push(b); }
    fs.writeFileSync(path.join(dir, 'clips.bin'), Buffer.concat(parts));
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ format: 2, city, model: man.model, kbps: KBPS, lines: index }));
    const bytes = fs.statSync(path.join(dir, 'clips.bin')).size + fs.statSync(path.join(dir, 'index.json')).size;
    console.log(`[voices ${city}] ${index.length} clips, ${(index.reduce((n, e) => n + e.s, 0) / 60).toFixed(1)} minutes, ${(bytes / 1e6).toFixed(2)} MB`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (!fs.existsSync(path.join(VOICES, 'nv-model.onnx'))) { console.error('the speech model is missing: node web/tools/voices/fetch_voices.mjs'); process.exit(2); }
    const only = arg('city', '');
    const cities = only ? [only] : fs.readdirSync(path.join(WEB, 'tools', 'content', 'missions')).filter((f) => f.endsWith('.mjs')).map((f) => f.replace('.mjs', ''));
    for (const c of cities) await bake(c);
}
