// The optional HD texture pack (round 22) without a browser and without Electron:
//   the writer (web/tools/hdpack.mjs, what web/build.mjs --hd-pack-file calls), the reader and its checks
//   (desktop/hdpack.js, the module desktop/main.js uses for the app's four calls), and the game's side
//   (web/src/assets/hdpack.js) against a stand-in for the page.
//
//   node web/test/hdpack.test.mjs
//
// A small synthetic pack is built the way the real one is (files with a KTX2 signature and made-up contents).
// Checked: the same input gives the same file byte for byte; install, status, verify, remove; one changed byte
// (in the pack file, in an installed file, in the header) is found; a damaged pack leaves the installed one
// untouched; path tricks ("..", absolute paths, drive letters, backslashes, other folders and extensions, the
// same name twice) and size tricks are refused before anything is written; the app's address check; the game
// reads the folder, refuses a changed file and verifies.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { writeHdPack, writePlaceholder, browserPackDir, HDPACK_EMPTY } from '../tools/hdpack.mjs';

const require = createRequire(import.meta.url);
const core = require('../../desktop/hdpack.js');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } else console.log('ok   ' + msg); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdpack-'));
const KTX2 = Buffer.from([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]);
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
const blob = (n) => { const b = Buffer.alloc(n); KTX2.copy(b); for (let i = 12; i < n; i++) b[i] = rnd() & 255; return b; };

// ---- a synthetic source folder, as web/assets/hd/tex/ is
const SRC = path.join(T, 'src');
fs.mkdirSync(SRC);
const SETS = [
    { id: 'red_brick', use: 'brick', cls: 'hero', col: 2048, nor: 2048, ar: 2048 },
    { id: 'white_stucco_02', use: 'stucco', cls: 'std', col: 2048, nor: 0, ar: 0 },
    { id: 'coral-gravel_1', use: 'coralGravel', cls: 'minor', col: 2048, nor: 2048, ar: 0 },
    { id: 'asphalt_02', use: 'asphaltOld', cls: 'hero2', col: 2048, nor: 2048, ar: 1024 },
];
for (const t of SETS) for (const k of ['col', 'nor', 'ar']) if (t[k]) fs.writeFileSync(path.join(SRC, `${t.id}_${k}.ktx2`), blob(3000 + (rnd() % 4000)));
const fileOf = (id, k) => path.join(SRC, `${id}_${k}.ktx2`);
const PACK = path.join(T, 'a.sbshdpack'), PACK2 = path.join(T, 'b.sbshdpack');
const w = writeHdPack(PACK, SETS, fileOf);
writeHdPack(PACK2, SETS.slice().reverse(), fileOf);
const packBytes = fs.readFileSync(PACK);
check(w.sets === 4 && w.files === 9 && w.size === packBytes.length, `the writer: 4 sets, 9 files, ${w.size} bytes`);
check(packBytes.equals(fs.readFileSync(PACK2)), 'the same input (in another order) gives the same pack, byte for byte');
check(packBytes.toString('latin1', 0, 8) === 'SBSHDPK1', 'the file starts with its signature');
const info = core.packInfo(PACK);
check(info.id === w.id && info.id === info.indexHash.slice(0, 16) && info.indexHash === sha(Buffer.from(JSON.stringify(info.index))), 'the header: id, and the hash over the index');
check(info.index.files.every((f) => /^tex\/[A-Za-z0-9_-]+_(col|nor|ar)\.ktx2$/.test(f.path) && f.sha256 === sha(fs.readFileSync(path.join(SRC, path.basename(f.path)))) && f.bytes === fs.statSync(path.join(SRC, path.basename(f.path))).size), 'the index: every file with its path, size and SHA-256');
check(core.verifyPackFile(PACK).ok === true, 'verify (pack file): passes');

// ---- install, status, verify
const DIR = path.join(T, 'userdata', 'hd-pack');
check(core.packStatus(DIR).installed === false, 'status before: not installed');
let st = await core.installPack(PACK, DIR);
check(st.ok && st.installed && st.id === w.id && st.sets === 4 && st.files === 9 && st.bytes === w.bytes && st.verified === true && !st.problem, 'install: installed, 4 sets, verified');
check(info.index.files.every((f) => fs.readFileSync(path.join(DIR, f.path)).equals(fs.readFileSync(path.join(SRC, path.basename(f.path))))), 'install: every file is on disk as it was packed');
check(!fs.existsSync(`${DIR}.part`), 'install: no half-unpacked folder is left');
st = await core.verifyInstalled(DIR);
check(st.verified === true && !st.problem, 'verify (installed): passes');

// ---- the app's address check (app://hd/assets/hdpack/...)
check(core.resolve(DIR, '/assets/hdpack/index.json') === path.join(DIR, 'index.json'), 'address: the index');
check(core.resolve(DIR, '/assets/hdpack/tex/red_brick_col.ktx2') === path.join(DIR, 'tex', 'red_brick_col.ktx2'), 'address: a texture file');
for (const bad of ['/assets/hdpack/installed.json', '/assets/hdpack/tex/../index.json', '/assets/hdpack/tex/..%2F..%2Fx_col.ktx2', '/assets/hdpack/../../sbs-desktop.json', '/assets/hdpack/tex/a/b_col.ktx2', '/assets/hdpack/tex/red_brick_col.ktx2/', '/assets/hdpack/tex/red_brick_col.exe', '/assets/hdpack/tex/..\\..\\x_col.ktx2', '/assets/hdpack/tex/nothere_col.ktx2', '/assets/hdpack/', '/hd-pack/index.json']) check(core.resolve(DIR, bad) === null, `address refused: ${bad}`);

// ---- one changed byte in an installed file: found by Verify; a changed size: found by the quick status
const victim = path.join(DIR, 'tex', 'red_brick_nor.ktx2');
const good = fs.readFileSync(victim), flipped = Buffer.from(good);
flipped[flipped.length >> 1] ^= 1;
fs.writeFileSync(victim, flipped);
check(core.packStatus(DIR).problem === '', 'a changed byte (same size): the quick status cannot see it');
st = await core.verifyInstalled(DIR);
check(st.verified === false && /red_brick_nor.*hash/.test(st.problem), `a changed byte: Verify fails (${st.problem})`);
check(core.packStatus(DIR).verified === false, 'a changed byte: the pack stays marked not verified');
fs.writeFileSync(victim, good.subarray(0, good.length - 1));
check(/wrong size/.test(core.packStatus(DIR).problem) && core.resolve(DIR, '/assets/hdpack/index.json') === null, 'a changed size: the status names it and the app stops serving the pack');
fs.rmSync(victim);
check(/missing/.test(core.packStatus(DIR).problem), 'a missing file: the status names it');
fs.writeFileSync(victim, good);
st = await core.verifyInstalled(DIR);
check(st.verified === true, 'the file put back: Verify passes again');

// ---- damaged pack files: refused, and the installed pack stays as it was
const before = fs.readFileSync(path.join(DIR, 'index.json'));
const tryPack = async (name, bytes, re) => {
    const f = path.join(T, 'bad.sbshdpack');
    fs.writeFileSync(f, bytes);
    const v = core.verifyPackFile(f), r = await core.installPack(f, DIR);
    const kept = fs.readFileSync(path.join(DIR, 'index.json')).equals(before) && !fs.existsSync(`${DIR}.part`) && r.installed && r.id === w.id;
    check(!v.ok && !r.ok && re.test(r.error) && kept, `${name}: refused (${r.error}); the installed pack is untouched`);
};
const hlen = packBytes.readUInt32LE(8), dataAt = 12 + hlen;
{ const b = Buffer.from(packBytes); b[dataAt + 2000] ^= 0x40; await tryPack('one changed byte in a file of the pack', b, /does not match its hash/); }
{ const b = Buffer.from(packBytes); b[packBytes.length - 1] ^= 1; await tryPack('the last byte changed', b, /does not match its hash/); }
{ const b = Buffer.from(packBytes); const at = b.indexOf('"bytes":', 12) + 8; b[at] = b[at] === 0x39 ? 0x38 : b[at] + 1; await tryPack('one changed digit in the header', b, /index does not match its hash/); }
await tryPack('cut short', packBytes.subarray(0, packBytes.length - 100), /not as long as its index says/);
await tryPack('bytes added at the end', Buffer.concat([packBytes, Buffer.from('extra')]), /not as long as its index says/);
await tryPack('not a pack at all', Buffer.concat([Buffer.from('PK\x03\x04'), blob(4000)]), /not an SBS HD texture pack/);
await tryPack('an empty file', Buffer.alloc(0), /too short/);
{ const b = Buffer.from(packBytes); b.writeUInt32LE(0x7fffffff, 8); await tryPack('a header length of 2 GB', b, /header length/); }

// ---- packs made on purpose, with a correct hash over a bad index
const craft = (files, textures, over = {}) => {
    const blobs = files.map((f) => f.data || blob(f.len || 2000));
    const fl = files.map((f, i) => ({ path: f.path, bytes: f.bytes !== undefined ? f.bytes : blobs[i].length, sha256: f.sha256 || sha(blobs[i]) }));
    const index = { sets: textures.length, bytes: fl.reduce((n, f) => n + (Number.isFinite(f.bytes) ? f.bytes : 0), 0), textures, files: fl, ...(over.index || {}) };
    const indexHash = sha(Buffer.from(JSON.stringify(index)));
    const header = Buffer.from(JSON.stringify({ format: 'sbs-hd-pack', version: 1, id: indexHash.slice(0, 16), indexHash, index, ...(over.header || {}) }));
    const head = Buffer.alloc(12); head.write('SBSHDPK1', 0, 'latin1'); head.writeUInt32LE(header.length, 8);
    return Buffer.concat([head, header, ...blobs]);
};
const tex = (id) => ({ id, use: 'brick', cls: 'std', col: 2048, nor: 0, ar: 0 });
const OUTSIDE = path.join(T, 'userdata');
const listOutside = () => fs.readdirSync(OUTSIDE).sort().join(',') + '|' + fs.readdirSync(T).sort().join(',');
const seenOutside = listOutside();
for (const p of ['../evil_col.ktx2', 'tex/../../evil_col.ktx2', 'tex/../evil_col.ktx2', '/etc/evil_col.ktx2', '/tmp/evil_col.ktx2', 'C:\\Users\\evil_col.ktx2', 'C:/Users/evil_col.ktx2', 'tex\\..\\..\\evil_col.ktx2', '..\\evil_col.ktx2', 'tex/sub/evil_col.ktx2', 'evil_col.ktx2', 'tex/evil_col.exe', 'tex/evil_col.ktx2.exe', 'tex/evil_col.KTX2 ', 'tex/evil.ktx2', 'tex/./evil_col.ktx2', 'tex//evil_col.ktx2', 'tex/evil_col.ktx2\u0000.txt', 'models/evil_col.ktx2', 'index.json', 'tex/%2e%2e/evil_col.ktx2']) {
    await tryPack(`path ${JSON.stringify(p)}`, craft([{ path: p }], [tex('evil')]), /file path refused/);
}
check(listOutside() === seenOutside && !fs.existsSync('/tmp/evil_col.ktx2') && !fs.existsSync(path.join(T, 'evil_col.ktx2')), 'path tricks: nothing was written anywhere outside the pack folder');
await tryPack('a path that is not text', craft([{ path: 7 }], [tex('evil')]), /no path/);
await tryPack('the same file twice', craft([{ path: 'tex/evil_col.ktx2' }, { path: 'tex/evil_col.ktx2' }], [tex('evil')]), /listed twice/);
await tryPack('two names differing only in case', craft([{ path: 'tex/evil_col.ktx2' }, { path: 'tex/EVIL_col.ktx2' }], [tex('evil'), tex('EVIL')]), /listed twice/);
await tryPack('a file of a set that is not listed', craft([{ path: 'tex/evil_col.ktx2' }, { path: 'tex/other_col.ktx2' }], [tex('evil')]), /belongs to no listed/);
await tryPack('a set without its colour file', craft([{ path: 'tex/evil_col.ktx2' }], [tex('evil'), tex('bare')]), /file is missing/);
await tryPack('a file that claims 3 GB', craft([{ path: 'tex/evil_col.ktx2', bytes: 3 * 1024 * 1048576 }], [tex('evil')]), /outside/);
await tryPack('a file that claims a negative size', craft([{ path: 'tex/evil_col.ktx2', bytes: -5 }], [tex('evil')]), /outside/);
await tryPack('a size that is not a whole number', craft([{ path: 'tex/evil_col.ktx2', bytes: 2000.5 }], [tex('evil')]), /outside/);
await tryPack('a size smaller than the file', craft([{ path: 'tex/evil_col.ktx2', bytes: 1000 }], [tex('evil')]), /not as long as its index says/);
await tryPack('a bad SHA-256 field', craft([{ path: 'tex/evil_col.ktx2', sha256: 'zz' }], [tex('evil')]), /no SHA-256/);
await tryPack('a file that is not a KTX2 texture', craft([{ path: 'tex/evil_col.ktx2', data: Buffer.concat([Buffer.from('MZ'), blob(3000)]) }], [tex('evil')]), /not a KTX2 texture/);
await tryPack('too many files', craft(Array.from({ length: core.MAX_FILES + 1 }, (_, i) => ({ path: `tex/s${i}_col.ktx2`, len: 300 })), Array.from({ length: core.MAX_FILES + 1 }, (_, i) => tex(`s${i}`))), /files \(1 to/);
await tryPack('no files', craft([], []), /files \(1 to/);
await tryPack('another version', craft([{ path: 'tex/evil_col.ktx2' }], [tex('evil')], { header: { version: 3 } }), /version 3.*newer than the game/);      // (round 26: versions 1 and 2 are read)
await tryPack('another format name', craft([{ path: 'tex/evil_col.ktx2' }], [tex('evil')], { header: { format: 'zip' } }), /not an SBS HD texture pack/);
await tryPack('a wrong pack id', craft([{ path: 'tex/evil_col.ktx2' }], [tex('evil')], { header: { id: '0123456789abcdef' } }), /pack id/);
await tryPack('a wrong total', craft([{ path: 'tex/evil_col.ktx2' }], [tex('evil')], { index: { bytes: 5 } }), /total size|not as long/);
await tryPack('a set with a bad name', craft([{ path: 'tex/evil_col.ktx2' }], [{ ...tex('evil'), use: '../x' }]), /bad name/);
await tryPack('a set with a bad size', craft([{ path: 'tex/evil_col.ktx2' }], [{ ...tex('evil'), col: 2047 }]), /bad size/);
st = await core.verifyInstalled(DIR);
check(st.verified === true && st.id === w.id, 'after all the refused packs: the installed pack still verifies');
// a second, different pack takes the place of the first
const PACK3 = path.join(T, 'c.sbshdpack');
const w3 = writeHdPack(PACK3, SETS.slice(0, 2), fileOf);
st = await core.installPack(PACK3, DIR);
check(st.ok && st.id === w3.id && w3.id !== w.id && st.sets === 2 && !fs.existsSync(path.join(DIR, 'tex', 'asphalt_02_col.ktx2')), 'another pack replaces the installed one (none of the old files stay)');

// ---- the game's side (web/src/assets/hdpack.js) with a stand-in for the page: the folder assets/hdpack/ beside it
const ASSETS = path.join(T, 'assets');
writePlaceholder(ASSETS);
check(fs.readFileSync(path.join(browserPackDir(ASSETS), 'index.json'), 'utf8') === HDPACK_EMPTY && core.packStatus(browserPackDir(ASSETS)).installed === false, 'browser folder: the build\'s empty placeholder reads as "not installed"');
let served = [];
globalThis.window = { __NH_EDITION: 'hd' };
globalThis.document = { getElementById: (id) => (id === 'nh-assets' ? { textContent: JSON.stringify({ files: [{ name: 'x', url: 'assets/core/x', bytes: 1 }], textures: [] }) } : null) };
globalThis.fetch = async (url) => {
    served.push(String(url));
    const f = path.join(T, String(url));
    if (!String(url).startsWith('assets/') || !fs.existsSync(f)) return { ok: false, status: 404 };
    const b = fs.readFileSync(f);
    return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
const G = await import('../src/assets/hdpack.js');
let shaOk = true;
for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 200000]) { const b = n ? blob(n + 12).subarray(12) : Buffer.alloc(0); if (G.hdPackSha256Plain(new Uint8Array(b)) !== sha(b)) shaOk = false; }
check(shaOk, 'the game\'s own SHA-256 (for pages without crypto.subtle) agrees with node\'s at ten lengths');
check(await G.hdPackInit() === false && G.HDPACK.on === false && G.hdPackTextures().length === 0 && served.length === 1, 'game: the placeholder means no pack (one request, no texture read)');
st = await core.installPack(PACK, browserPackDir(ASSETS));
served = [];
check(st.ok && await G.hdPackInit() === true && G.HDPACK.on && G.HDPACK.id === w.id && G.HDPACK.sets === 4 && G.HDPACK.bytes === w.bytes, 'game: an unpacked pack is found and its index passes');
check(served.length === 1 && served[0] === 'assets/hdpack/index.json', 'game: the start reads the index only');
const pt = G.hdPackTextures();
check(pt.length === 4 && pt.every((t) => t.pk === true) && pt.find((t) => t.use === 'asphaltOld').ar === 1024 && G.hdPackHas('red_brick') && !G.hdPackHas('nothing'), 'game: the pack\'s sets as entries for the streamer');
const got = await G.hdPackBytes('red_brick', 'col');
check(Buffer.from(got).equals(fs.readFileSync(fileOf('red_brick', 'col'))) && G.HDPACK.hashed === 1 && G.HDPACK.failed === 0, 'game: a file is handed to the streamer after its size and SHA-256 passed');
const bv = path.join(browserPackDir(ASSETS), 'tex', 'white_stucco_02_col.ktx2'), bgood = fs.readFileSync(bv), bflip = Buffer.from(bgood);
bflip[100] ^= 2; fs.writeFileSync(bv, bflip);
let threw = '';
try { await G.hdPackBytes('white_stucco_02', 'col'); } catch (e) { threw = e.message; }
check(/does not match its hash/.test(threw) && G.HDPACK.failed === 1, 'game: a file with one changed byte is refused');
let vr = await G.hdPackVerify();
check(vr.verified === false && /white_stucco_02_col.*hash/.test(vr.problem), 'game: Verify names the changed file');
fs.writeFileSync(bv, bgood.subarray(0, 500));
threw = '';
try { await G.hdPackBytes('white_stucco_02', 'col'); } catch (e) { threw = e.message; }
check(/wrong size/.test(threw), 'game: a file of the wrong size is refused');
fs.writeFileSync(bv, bgood);
vr = await G.hdPackVerify();
check(vr.verified === true && G.HDPACK.verified === true, 'game: Verify passes when the folder is whole');
// an index changed by hand fails its own hash
const ixf = path.join(browserPackDir(ASSETS), 'index.json'), ixgood = fs.readFileSync(ixf, 'utf8');
fs.writeFileSync(ixf, ixgood.replace('"cls":"hero"', '"cls":"std"'));
check(await G.hdPackInit() === false && /does not match its hash/.test(G.HDPACK.problem) && G.hdPackTextures().length === 0, 'game: a changed index is refused and the pack is not used');
{ const h = JSON.parse(ixgood); h.index.files[0].path = 'tex/../../x_col.ktx2'; h.indexHash = sha(Buffer.from(JSON.stringify(h.index))); h.id = h.indexHash.slice(0, 16); fs.writeFileSync(ixf, JSON.stringify(h)); }
check(await G.hdPackInit() === false && /file refused/.test(G.HDPACK.problem), 'game: an index with a path trick is refused even with a matching hash');
fs.writeFileSync(ixf, ixgood);
globalThis.window.__NH_EDITION = 'full';
check(await G.hdPackInit() === false, 'game: the Full edition does not look for a pack');
globalThis.window.__NH_EDITION = 'hd';
// the desktop bridge: the app's status decides; the page never passes a path
const calls = [];
globalThis.window.sbsDesktop = { hdPack: { status: async (...a) => { calls.push(['status', a.length]); return core.packStatus(browserPackDir(ASSETS)); }, verify: async (...a) => { calls.push(['verify', a.length]); return core.verifyInstalled(browserPackDir(ASSETS)); } } };
check(await G.hdPackInit() === true && G.HDPACK.verified === true, 'game in the app: the app\'s status says installed and verified');
vr = await G.hdPackVerify();
check(vr.verified === true && calls.length >= 2 && calls.every((c) => c[1] === 0), 'game in the app: Verify is the app\'s own; no call carries a file name');
fs.rmSync(bv);
served = [];
check(await G.hdPackInit() === false && /missing/.test(G.HDPACK.problem) && served.length === 0, 'game in the app: a pack with a problem is not used (and nothing is requested)');

// ---- remove
st = core.removePack(DIR);
check(st.installed === false && !fs.existsSync(DIR) && core.resolve(DIR, '/assets/hdpack/index.json') === null, 'remove: the folder is gone, status "not installed", nothing is served');
check((await core.verifyInstalled(DIR)).installed === false, 'verify after remove: not installed');

fs.rmSync(T, { recursive: true, force: true });
console.log(fails ? `hdpack: ${fails} FAILED` : 'hdpack: all passed');
process.exit(fails ? 1 : 0);
