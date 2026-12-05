// Round 23: the optional HD pack may carry the neural voices' data files (desktop/hdpack.js, web/tools/hdpack.mjs), so that
// a later .exe can leave them out. In node, no browser, no Electron:
//
//   node web/test/hdpack_voices.test.mjs
//
// A synthetic voices folder (nv.json listing its files' SHA-256, a model file that starts as an ONNX model, the voices, the
// dictionary, the licence records) is packed with two texture sets, and alone. Checked: install, status says voices, every
// file on disk as packed; the app's voice look-up (resolveVoice) answers the pack's copy for the five names and nothing for
// any other name or path trick, nor once the pack is removed or damaged; the licence records must come with the voices; a
// file that is not the one nv.json lists, a model that is not one, a JSON file that does not read, code (a .js or .wasm
// under voices/) are refused before anything is written; Verify finds a changed voice file; the texture side is unchanged.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { writeHdPack, HDPACK_VOICE_FILES } from '../tools/hdpack.mjs';

const require = createRequire(import.meta.url);
const core = require('../../desktop/hdpack.js');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } else console.log('ok   ' + msg); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdvoices-'));
const KTX2 = Buffer.from([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]);
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
const bytes = (n, head) => { const b = Buffer.alloc(n); if (head) head.copy(b); for (let i = head ? head.length : 0; i < n; i++) b[i] = rnd() & 255; return b; };

// textures
const SRC = path.join(T, 'tex'); fs.mkdirSync(SRC);
const SETS = [{ id: 'red_brick', use: 'brick', cls: 'hero', col: 2048, nor: 2048, ar: 0 }, { id: 'asphalt_02', use: 'asphaltOld', cls: 'hero2', col: 2048, nor: 0, ar: 0 }];
for (const t of SETS) for (const k of ['col', 'nor']) if (t[k]) fs.writeFileSync(path.join(SRC, `${t.id}_${k}.ktx2`), bytes(3000, KTX2));
const fileOf = (id, k) => path.join(SRC, `${id}_${k}.ktx2`);
// a voices folder as web/assets/voices/ is (data and code)
const mkVoices = (dir, o = {}) => {
    fs.mkdirSync(dir, { recursive: true });
    const model = o.model || bytes(4000, Buffer.from([0x08, 0x08, 0x12])), vb = bytes(2048), lex = Buffer.from(JSON.stringify({ words: { hello: 'həlˈoʊ' } }));
    fs.writeFileSync(path.join(dir, 'nv-model.onnx'), model);
    fs.writeFileSync(path.join(dir, 'nv-voices.bin'), vb);
    fs.writeFileSync(path.join(dir, 'nv-lexicon.json'), o.lex || lex);
    if (!o.noLicence) fs.writeFileSync(path.join(dir, 'LICENSES.md'), '# Licences\nKittenTTS 2 Nano: Apache-2.0\nONNX Runtime Web: MIT\n');
    fs.writeFileSync(path.join(dir, 'nv.json'), JSON.stringify({ api: 1, model: 'test', files: [{ name: 'nv-model.onnx', sha256: o.listedModel || sha(model) }, { name: 'nv-voices.bin', sha256: sha(vb) }] }));
    fs.writeFileSync(path.join(dir, 'nv-worker.js'), 'self.onmessage = () => {};');           // (code: never packed)
    fs.writeFileSync(path.join(dir, 'ort-wasm-simd-threaded.wasm'), bytes(500));
    return dir;
};
const VOX = mkVoices(path.join(T, 'voices'));

// ---- texture sets and the voices in one pack
const PACK = path.join(T, 'a.sbshdpack');
const w = writeHdPack(PACK, SETS, fileOf, VOX);
const info = core.packInfo(PACK);
const vfiles = info.index.files.filter((f) => f.path.startsWith('voices/')).map((f) => f.path.slice(7)).sort();
check(w.voices === 5 && vfiles.join() === HDPACK_VOICE_FILES.slice().sort().join(), `the writer: the five data files of the voices go in (${vfiles.join(', ')}), not the worker or the runtime`);
check(core.verifyPackFile(PACK).ok === true, 'verify (pack file): passes');
const DIR = path.join(T, 'userdata', 'hd-pack');
let st = await core.installPack(PACK, DIR);
check(st.ok && st.installed && st.voices === true && st.sets === 2 && st.verified, `install: installed with voices (${st.files} files)`);
for (const n of HDPACK_VOICE_FILES) check(fs.readFileSync(path.join(DIR, 'voices', n)).equals(fs.readFileSync(path.join(VOX, n))), `install: voices/${n} on disk as packed`);
check(core.resolve(DIR, '/assets/hdpack/tex/red_brick_col.ktx2') === path.join(DIR, 'tex', 'red_brick_col.ktx2'), 'the textures are served as before');
for (const n of HDPACK_VOICE_FILES) check(core.resolveVoice(DIR, n) === path.join(DIR, 'voices', n), `the app's voice look-up: ${n} from the pack`);
for (const bad of ['nv-worker.js', 'ort-wasm-simd-threaded.wasm', '../index.json', '..%2Findex.json', 'nv.json/..', '/etc/passwd', 'C:\\x', 'NV.JSON', 'voices/nv.json', '', null]) check(core.resolveVoice(DIR, bad) === null, `the app's voice look-up refuses ${JSON.stringify(bad)}`);
st = await core.verifyInstalled(DIR);
check(st.verified && !st.problem, 'verify (installed): passes');
// a changed voice file: Verify finds it; a changed size: the look-up stops
const victim = path.join(DIR, 'voices', 'nv-voices.bin'), good = fs.readFileSync(victim), flipped = Buffer.from(good);
flipped[100] ^= 1; fs.writeFileSync(victim, flipped);
st = await core.verifyInstalled(DIR);
check(!st.verified && /nv-voices\.bin/.test(st.problem), `a changed voice file: Verify fails (${st.problem})`);
fs.writeFileSync(victim, good.subarray(0, good.length - 5));
check(core.resolveVoice(DIR, 'nv-model.onnx') === null, 'a voice file of the wrong size: the pack\'s voices are not served');
fs.writeFileSync(victim, good);
core.removePack(DIR);
check(core.resolveVoice(DIR, 'nv.json') === null, 'removed: no voice from the pack');

// ---- the voices alone
const P2 = path.join(T, 'b.sbshdpack');
const w2 = writeHdPack(P2, [], fileOf, VOX);
st = await core.installPack(P2, DIR);
check(st.ok && st.sets === 0 && st.voices && w2.files === 5, 'a pack of the voices alone installs');
check(core.resolveVoice(DIR, 'nv-model.onnx') === path.join(DIR, 'voices', 'nv-model.onnx'), 'and serves them');

// ---- refused before anything is written
const before = fs.readdirSync(DIR).sort().join();
const refused = async (name, dir, re) => {
    const p = path.join(T, `${name}.sbshdpack`);
    let r;
    try { writeHdPack(p, SETS, fileOf, dir); r = await core.installPack(p, DIR); } catch (e) { r = { ok: false, error: e.message }; }
    check(!r.ok && re.test(r.error) && fs.readdirSync(DIR).sort().join() === before && core.resolveVoice(DIR, 'nv-model.onnx'), `refused: ${name} (${r.error}); the installed pack is untouched`);
};
await refused('no licence records', mkVoices(path.join(T, 'v1'), { noLicence: true }), /LICENSES\.md/);
await refused('a model that nv.json does not list', mkVoices(path.join(T, 'v2'), { listedModel: 'a'.repeat(64) }), /not the one its list/);
await refused('a model that is not one', mkVoices(path.join(T, 'v3'), { model: bytes(3000, Buffer.from([0x50, 0x4b])) }), /not an ONNX model/);
await refused('a dictionary that does not read', mkVoices(path.join(T, 'v4'), { lex: Buffer.from('{"words": ') }), /not JSON/);
// code under voices/, a voice file elsewhere: refused by the header check
const hdr = (files) => { const index = { sets: 0, bytes: files.reduce((n, f) => n + f.bytes, 0), textures: [], files }; const indexHash = sha(Buffer.from(JSON.stringify(index))); return { format: core.FORMAT, version: core.VERSION, id: indexHash.slice(0, 16), indexHash, index }; };
const f = (p) => ({ path: p, bytes: 1000, sha256: 'b'.repeat(64) });
for (const p of ['voices/nv-worker.js', 'voices/ort-wasm-simd-threaded.wasm', 'voices/../nv.json', 'tex/nv.json', 'nv.json', 'voices/sub/nv.json', 'voices\\nv.json']) {
    let msg = '';
    try { core.checkHeader(hdr([f(p)])); } catch (e) { msg = e.message; }
    check(/refused/.test(msg), `the header check refuses ${p}`);
}
let msg = '';
try { core.checkHeader(hdr([f('voices/nv.json'), f('voices/nv-model.onnx')])); } catch (e) { msg = e.message; }
check(/incomplete/.test(msg), `voices without all their files are refused (${msg})`);
// ---- the game's side (web/src/assets/hdpack.js): an unpacked pack with voices still gives its textures to the streamer
const ASSETS = path.join(T, 'assets'), BDIR = path.join(ASSETS, 'hdpack');
st = await core.installPack(PACK, BDIR);
globalThis.window = { __NH_EDITION: 'hd' };
globalThis.document = { getElementById: (id) => (id === 'nh-assets' ? { textContent: JSON.stringify({ files: [{ name: 'x', url: 'assets/core/x', bytes: 1 }], textures: [] }) } : null) };
globalThis.fetch = async (url) => {
    const fp = path.join(T, String(url));
    if (!String(url).startsWith('assets/') || !fs.existsSync(fp)) return { ok: false, status: 404 };
    const b = fs.readFileSync(fp);
    return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
const G = await import('../src/assets/hdpack.js');
check(st.ok && await G.hdPackInit() === true && G.HDPACK.on && G.hdPackTextures().length === 2 && G.hdPackHas('red_brick'), 'game: a pack with voices passes the page\'s index check and gives its two texture sets');
const vr = await G.hdPackVerify();
check(vr.verified === true, `game: Verify passes over the textures and the voices (${vr.problem || 'no problem'})`);
fs.rmSync(T, { recursive: true, force: true });
console.log(fails ? `hdpack voices: ${fails} FAILED` : 'hdpack voices: all passed');
process.exit(fails ? 1 : 0);
