// SBS - Sandbox Simulator: the neural voices' data (round 22, "people": voices).
//
//   node web/tools/voices/fetch_voices.mjs             downloads the speech model, its voices and the runtime from the
//                                                      addresses below, checks each file's SHA-256, converts, and
//                                                      writes web/assets/voices/ (git-ignored, about 35 MB)
//   node web/tools/voices/fetch_voices.mjs --lexicon   also makes web/vendor/voices/nv-lexicon.json again: the
//                                                      pronunciation dictionary reduced to the words the game's own
//                                                      files contain (committed; about 0.3 MB)
//   node web/tools/voices/fetch_voices.mjs --check     only says what is there
//   --int4                                             the 8.8 MB model in place of the 17.4 MB one (measured: see the
//                                                      report; the default is the int8 one)
//
// What is written to web/assets/voices/ (the game reads it from beside the page: src/audio/neuralvoice/):
//   nv.json                         the list: files, sizes, voices, the model's symbols
//   nv-model.onnx                   KittenTTS 2 Nano, English (Apache-2.0)
//   nv-voices.bin                   its ten English voice packs, float16 [10][510][256] (Apache-2.0)
//   nv-lexicon.json                 the pronunciation dictionary: every word of misaki's US dictionaries and of
//                                   CMUdict (about 190,000 words, 6 MB), so that a word the game gains later, or a
//                                   name a player types, is still said right; with --small only the committed one
//                                   of web/vendor/voices/ (the game's own words, 0.3 MB)
//   nv-worker.js                    the worker (src/audio/neuralvoice/front.js + nv-worker.js as one file)
//   ort.wasm.min.js, ort-wasm-simd-threaded.mjs, ort-wasm-simd-threaded.wasm     ONNX Runtime Web (MIT)
//   LICENSES.md                     every licence text and where each file came from
// Nothing here is under a copyleft licence; web/vendor/voices/README.md has the table.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { nvWorkerSource } from './worker_source.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(path.dirname(HERE));
const CACHE = path.join(HERE, '.cache');
const OUT = path.join(WEB, 'assets', 'voices');
const VENDOR = path.join(WEB, 'vendor', 'voices');
const SRC = path.join(WEB, 'src');
const flag = (f) => process.argv.includes(f);

const KITTEN = 'https://huggingface.co/KittenML/kitten-tts-2-nano/resolve/0843ae614780b04e4260c91b601e374c4b81250d/';
export const NV_SOURCES = [
    { name: 'kitten_tts_2_nano_en.onnx', url: KITTEN + 'kitten_tts_2_nano_en.onnx', sha256: '3a63a18b3f5cb1dbd99d7f53cb60fdb995e23a21e98d21f9f32d378668dab98e', what: 'KittenTTS 2 Nano, English, int8 weights', licence: 'Apache-2.0' },
    { name: 'kitten_tts_2_nano_en_int4.onnx', url: KITTEN + 'kitten_tts_2_nano_en_int4.onnx', sha256: 'f6a5c905c0cdc079c224dd569e934dd7aa1a3fd10b045624b34d3128779c21c2', what: 'KittenTTS 2 Nano, English, int4 weights', licence: 'Apache-2.0', only: 'int4' },
    { name: 'voices_en.npz', url: KITTEN + 'voices_en.npz', sha256: '8dd673489b0130f23dd32d8c8b7cd49cf454cad029eaa6f0cd8c0f386c374e3e', what: 'its ten English voice packs', licence: 'Apache-2.0' },
    { name: 'vocab.json', url: KITTEN + 'vocab.json', sha256: 'f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046', what: 'its phoneme symbols', licence: 'Apache-2.0' },
    { name: 'config.json', url: KITTEN + 'config.json', sha256: '165db76ea801f743b41ab922bdb50d0fcd40ea2b03db1dd0c9c3ce240cf73db7', what: 'its description (the voices)', licence: 'Apache-2.0' },
    { name: 'cmu_misaki_us.json', url: KITTEN + 'g2p/cmu_misaki_us.json', sha256: 'ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04', what: 'CMUdict in the model\'s phoneme alphabet', licence: 'Apache-2.0 (from CMUdict, BSD-2-Clause)', only: 'big' },
    { name: 'misaki-0.9.4.whl', url: 'https://files.pythonhosted.org/packages/82/ec/0ee4110ddb54278b8f21c40a140370ae8f687036c4edf578316602697c56/misaki-0.9.4-py3-none-any.whl', sha256: '90e2eeb169786c014c429e5058d2ea6bcd02d651f2a24450ba6c9ffc0f8da15a', what: 'misaki 0.9.4: its US English dictionaries (us_gold.json, us_silver.json)', licence: 'Apache-2.0', only: 'big' },
    { name: 'onnxruntime-web-1.31.1.tgz', url: 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz', sha256: 'bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c', what: 'ONNX Runtime Web 1.31.1', licence: 'MIT' },
];
const ORT_FILES = ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];
// The ten voices: what the model's own list says of each (sex, and the age the description suggests).
const VOICE_INFO = {
    eleanor: { female: true, age: 'adult' }, martha: { female: true, age: 'elder' }, serena: { female: true, age: 'young' }, iris: { female: true, age: 'adult' },
    grace: { female: true, age: 'young' }, edith: { female: true, age: 'elder' }, otis: { female: false, age: 'elder' }, vincent: { female: false, age: 'adult' },
    max: { female: false, age: 'young' }, danny: { female: false, age: 'young' },
};

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
async function download(s) {
    const file = path.join(CACHE, s.name);
    if (fs.existsSync(file) && sha256(fs.readFileSync(file)) === s.sha256) return file;
    fs.mkdirSync(CACHE, { recursive: true });
    console.log(`downloading ${s.url}`);
    let buf = null;
    try { const r = await fetch(s.url, { headers: { 'User-Agent': 'voices-fetch' } }); if (!r.ok) throw new Error(String(r.status)); buf = Buffer.from(await r.arrayBuffer()); } catch (e) {
        // (behind a proxy node's own fetch may not get out: curl reads the proxy settings)
        const r = spawnSync('curl', ['-sSL', '--fail', '-o', file + '.part', s.url], { stdio: 'inherit' });
        if (r.status !== 0) throw new Error(`could not download ${s.url}`);
        buf = fs.readFileSync(file + '.part'); fs.rmSync(file + '.part', { force: true });
    }
    const got = sha256(buf);
    if (got !== s.sha256) throw new Error(`${s.name}: SHA-256 is ${got}, expected ${s.sha256}: not used`);
    fs.writeFileSync(file, buf);
    return file;
}

// ---- small readers: zip (npz, wheel), npy, tar.gz
function unzip(buf) {
    const out = new Map();
    let e = buf.length - 22;
    while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip file');
    const n = buf.readUInt16LE(e + 10);
    let p = buf.readUInt32LE(e + 16);
    for (let i = 0; i < n; i++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: bad directory');
        const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
        const name = buf.toString('utf8', p + 46, p + 46 + nl);
        const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28), start = off + 30 + lnl + lel;
        const raw = buf.subarray(start, start + csize);
        out.set(name, () => (method === 0 ? raw : zlib.inflateRawSync(raw)));
        p += 46 + nl + el + cl;
    }
    return out;
}
function npy(buf) {
    if (buf.toString('latin1', 1, 6) !== 'NUMPY') throw new Error('not an npy file');
    const major = buf[6], hl = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8), h0 = major === 1 ? 10 : 12;
    const header = buf.toString('latin1', h0, h0 + hl);
    const shape = /'shape':\s*\(([^)]*)\)/.exec(header)[1].split(',').map((s) => s.trim()).filter(Boolean).map(Number);
    const descr = /'descr':\s*'([^']+)'/.exec(header)[1];
    if (descr !== '<f4') throw new Error(`npy: ${descr} not handled`);
    const data = new Float32Array(buf.buffer.slice(buf.byteOffset + h0 + hl, buf.byteOffset + buf.length));
    return { shape, data };
}
function untar(gz, wanted) {
    const buf = zlib.gunzipSync(gz), out = new Map();
    for (let p = 0; p + 512 <= buf.length;) {
        const name = buf.toString('utf8', p, p + 100).replace(/\0.*$/, '');
        if (!name) break;
        const size = parseInt(buf.toString('latin1', p + 124, p + 136).replace(/\0.*$/, '').trim(), 8) || 0;
        const base = path.posix.basename(name);
        if (wanted.includes(base) && /\/dist\//.test(name)) out.set(base, buf.subarray(p + 512, p + 512 + size));
        p += 512 + Math.ceil(size / 512) * 512;
    }
    return out;
}
// float32 -> float16 bits (round to nearest)
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function toHalf(v) {
    f32[0] = v;
    const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112;
    let m = x & 0x7fffff;
    if (e <= 0) { if (e < -10) return s; m = (m | 0x800000) >> (1 - e); return s | ((m + 0x1000) >> 13); }
    if (e >= 31) return s | 0x7c00;
    return (s | (e << 10) | (m >> 13)) + ((m & 0x1000) ? 1 : 0);
}

// ---- the dictionary: misaki's gold and silver US dictionaries, then CMUdict, for the words the game's files hold
function gameWords() {
    const words = new Set();
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html)$/.test(e.name)) for (const w of fs.readFileSync(p, 'utf8').match(/[A-Za-z]+(?:'[A-Za-z]+)*/g) || []) words.add(w); } };
    walk(SRC);
    // (the words numbers and letters are spelt with, and a few everyday ones a typed name or place may need)
    for (const w of 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth twentieth thirtieth fortieth fiftieth sixtieth seventieth eightieth ninetieth hundredth thousandth point oh dollar dollars cent cents percent o\'clock and plus equals at number kilometres kilometers miles hour metres meters kilos centimetres seconds mister missus miss doctor saint versus okay minus'.split(' ')) words.add(w);
    return words;
}
function dictionaries(files) {
    const whl = unzip(fs.readFileSync(files['misaki-0.9.4.whl']));
    return { gold: JSON.parse(whl.get('misaki/data/us_gold.json')().toString('utf8')), silver: JSON.parse(whl.get('misaki/data/us_silver.json')().toString('utf8')), cmu: JSON.parse(fs.readFileSync(files['cmu_misaki_us.json'], 'utf8')) };
}
const def = (v) => (v && typeof v === 'object' ? v.DEFAULT : v) || null;
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const ABOUT = 'SBS neural voices: pronunciations (misaki phoneme alphabet). Made by web/tools/voices/fetch_voices.mjs from misaki 0.9.4 us_gold.json and us_silver.json (Apache-2.0) and the KittenTTS 2 Nano cmu_misaki_us.json (Apache-2.0; from CMUdict, BSD-2-Clause). See web/vendor/voices/README.md.';
// every word of the three dictionaries (gold first, then silver, then CMUdict), keys in small letters
function fullLexicon(files) {
    const { gold, silver, cmu } = dictionaries(files);
    const lex = {};
    const take = (d) => { for (const k of Object.keys(d)) { const ps = def(d[k]), lw = k.toLowerCase(); if (!ps || lw.length < 2 || lw.length > 28 || !/^[a-z][a-z']*$/.test(lw)) continue; if (lex[lw] === undefined || k === lw && d === gold) lex[lw] = ps; } };
    take(gold);
    const g = { ...lex };
    take(silver); take(cmu);
    for (const k of Object.keys(g)) lex[k] = g[k];
    for (let c = 65; c <= 90; c++) { const L = String.fromCharCode(c), ps = def(gold[L]); if (ps) lex[L] = ps; }
    return Buffer.from(JSON.stringify({ about: ABOUT + ' All words.', version: 1, words: lex }));
}
function makeLexicon(files) {
    const { gold, silver, cmu } = dictionaries(files);
    const lex = {}, from = { gold: 0, silver: 0, cmu: 0 };
    const add = (w) => {
        const lw = w.toLowerCase();
        if (lex[lw] !== undefined) return;
        let ps = def(gold[lw]) || def(gold[cap(lw)]), src = 'gold';
        if (!ps) { ps = def(silver[lw]) || def(silver[cap(lw)]); src = 'silver'; }
        if (!ps) { ps = cmu[lw]; src = 'cmu'; }
        if (!ps || lw.length > 24) return;
        lex[lw] = ps; from[src]++;
    };
    const all = gameWords();
    for (const w of all) if (w.length > 1) add(w);
    // (a word no dictionary has that is two words written as one, "Brightwater", "keycard": its halves are kept, the
    // front end joins them; only for words written as words, not the code's own camelCase names)
    const has = (w) => !!(def(gold[w]) || def(gold[cap(w)]) || def(silver[w]) || def(silver[cap(w)]) || cmu[w]);
    for (const w of all) {
        const lw = w.toLowerCase();
        if (lex[lw] !== undefined || lw.length < 6 || !/^[A-Z]?[a-z]+$/.test(w)) continue;
        let best = 0;
        for (let k = lw.length - 3; k >= 3; k--) if (has(lw.slice(0, k)) && has(lw.slice(k)) && Math.min(k, lw.length - k) > Math.min(best, lw.length - best)) best = k;
        if (best) { add(lw.slice(0, best)); add(lw.slice(best)); }
    }
    // (the letters, as the dictionary says them when they are spelt out: keys in capitals)
    for (let c = 65; c <= 90; c++) { const L = String.fromCharCode(c), ps = def(gold[L]); if (ps) lex[L] = ps; }
    const sorted = {};
    for (const k of Object.keys(lex).sort()) sorted[k] = lex[k];
    const body = { about: ABOUT + ' Only the words the game\'s own files contain.', version: 1, words: sorted };
    fs.mkdirSync(VENDOR, { recursive: true });
    const file = path.join(VENDOR, 'nv-lexicon.json');
    fs.writeFileSync(file, JSON.stringify(body).replace('"words":{', '"words":{\n').replace(/","/g, '",\n"') + '\n');
    console.log(`wrote ${path.relative(process.cwd(), file)}: ${Object.keys(sorted).length} words (${from.gold} gold, ${from.silver} silver, ${from.cmu} CMUdict), ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

function licences() {
    const vendor = path.join(VENDOR, 'README.md');
    let text = fs.existsSync(vendor) ? fs.readFileSync(vendor, 'utf8') : '';
    for (const f of ['LICENSE-Apache-2.0.txt', 'LICENSE-CMUdict.txt', 'LICENSE-onnxruntime.txt']) { const p = path.join(VENDOR, f); if (fs.existsSync(p)) text += `\n\n---\n\n## ${f}\n\n\`\`\`\n${fs.readFileSync(p, 'utf8')}\n\`\`\`\n`; }
    return text;
}

export async function nvFetch() {
    if (flag('--check')) {
        const m = path.join(OUT, 'nv.json');
        if (!fs.existsSync(m)) { console.log('web/assets/voices/: not there (run node web/tools/voices/fetch_voices.mjs)'); return false; }
        const j = JSON.parse(fs.readFileSync(m, 'utf8'));
        let total = 0;
        for (const f of j.files) { const p = path.join(OUT, f.name); const ok = fs.existsSync(p) && fs.statSync(p).size === f.bytes; total += f.bytes; console.log(`${ok ? 'ok     ' : 'MISSING'} ${f.name} ${(f.bytes / 1048576).toFixed(2)} MB`); }
        console.log(`total ${(total / 1048576).toFixed(1)} MB`);
        return true;
    }
    const int4 = flag('--int4'), lexicon = flag('--lexicon'), small = flag('--small');
    const files = {};
    for (const s of NV_SOURCES) {
        if (s.only === 'int4' && !int4) continue;
        if (s.only === 'big' && small && !lexicon) continue;
        if (s.name === 'kitten_tts_2_nano_en.onnx' && int4) continue;
        files[s.name] = await download(s);
    }
    if (lexicon) makeLexicon(files);
    fs.mkdirSync(OUT, { recursive: true });
    const put = (name, data) => { fs.writeFileSync(path.join(OUT, name), data); return { name, bytes: data.length, sha256: sha256(data) }; };
    const list = [];
    // the model
    list.push(put('nv-model.onnx', fs.readFileSync(files[int4 ? 'kitten_tts_2_nano_en_int4.onnx' : 'kitten_tts_2_nano_en.onnx'])));
    // the voices: [voice][tokens 0..509][256] float32 -> one float16 block, in the order of the model's own list
    const cfg = JSON.parse(fs.readFileSync(files['config.json'], 'utf8'));
    const npz = unzip(fs.readFileSync(files['voices_en.npz']));
    const voices = [];
    let rows = 0, dim = 0, half = null;
    cfg.voices.en.forEach((v, i) => {
        const a = npy(npz.get(`${v.key}.npy`)());
        if (!half) { rows = a.shape[0]; dim = a.shape[1]; half = new Uint16Array(cfg.voices.en.length * rows * dim); }
        if (a.shape[0] !== rows || a.shape[1] !== dim) throw new Error(`voice ${v.key}: shape ${a.shape}`);
        for (let k = 0; k < a.data.length; k++) half[i * rows * dim + k] = toHalf(a.data[k]);
        const info = VOICE_INFO[v.key] || { female: /female/i.test(v.description), age: 'adult' };
        voices.push({ key: v.key, female: info.female, age: info.age, about: v.description });
    });
    list.push(put('nv-voices.bin', Buffer.from(half.buffer)));
    // the dictionary, the worker
    list.push(put('nv-lexicon.json', small ? fs.readFileSync(path.join(VENDOR, 'nv-lexicon.json')) : fullLexicon(files)));
    list.push(put('nv-worker.js', Buffer.from(nvWorkerSource())));
    // the runtime
    const tar = untar(fs.readFileSync(files['onnxruntime-web-1.31.1.tgz']), ORT_FILES);
    for (const f of ORT_FILES) { if (!tar.has(f)) throw new Error(`onnxruntime-web: ${f} not in the package`); list.push(put(f, tar.get(f))); }
    list.push(put('LICENSES.md', Buffer.from(licences())));
    const vocab = JSON.parse(fs.readFileSync(files['vocab.json'], 'utf8'));
    const manifest = {
        api: 1, model: 'KittenTTS 2 Nano (English)', weights: int4 ? 'int4' : 'int8', sampleRate: cfg.sample_rate || 24000, endToken: 10,
        rows, dim, voices, vocab, files: list, runtime: 'onnxruntime-web 1.31.1',
    };
    fs.writeFileSync(path.join(OUT, 'nv.json'), JSON.stringify(manifest));
    const total = list.reduce((a, f) => a + f.bytes, 0) + fs.statSync(path.join(OUT, 'nv.json')).size;
    console.log(`wrote web/assets/voices/: ${list.length + 1} files, ${(total / 1048576).toFixed(1)} MB`);
    for (const f of list) console.log(`  ${f.name.padEnd(30)} ${(f.bytes / 1048576).toFixed(2)} MB`);
    return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) nvFetch().catch((e) => { console.error('fetch_voices failed:', e.message); process.exit(1); });
