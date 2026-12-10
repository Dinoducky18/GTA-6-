// The rebuilt HD texture pack (round 26, format version 2) without a browser and without Electron:
//   the writer (web/tools/hdpack.mjs), the app's reader and installer (desktop/hdpack.js) and the game's side
//   (web/src/assets/hdpack.js, web/src/world/expanse/) against a stand-in for the page.
//
//   node web/test/hdpack_v2.test.mjs
//
// Checked: a version 2 pack (WebP sets, the map data) is written, verified and installed; its files are served by the app's
// address check (and nothing else is); a version 1 pack (rounds 22-25) still installs and loads; each replaces the other
// cleanly (no file of the one before is left); a pack of an unknown version is refused with the reason in plain words;
// WebP, map and encoding tricks are refused before anything is written; the game reads a version 2 index, hands the WebP
// files to the streamer after their hash, and keeps the checked map data for the next start (and clears it when the pack
// is gone or its map data does not match).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { writeHdPack, writePlaceholder, browserPackDir } from '../tools/hdpack.mjs';
import { EXPANSE as XP_CONFIG } from '../tools/expanse.config.mjs';

const require = createRequire(import.meta.url);
const core = require('../../desktop/hdpack.js');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } else console.log('ok   ' + msg); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-hdpack2-'));
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
const KTX2 = Buffer.from([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]);
const ktx = (n) => { const b = Buffer.alloc(n); KTX2.copy(b); for (let i = 12; i < n; i++) b[i] = rnd() & 255; return b; };
const webp = (n) => { const b = Buffer.alloc(n); b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(n - 8, 4); b.write('WEBPVP8 ', 8, 'latin1'); for (let i = 16; i < n; i++) b[i] = rnd() & 255; return b; };

// ---- sources: two WebP sets, one UASTC set (a v2 pack may mix them), the map data
const SRC = path.join(T, 'src');
fs.mkdirSync(SRC);
const SETS2 = [
    { id: 'worn_asphalt', use: 'asphaltWorn', cls: 'x', col: 2048, nor: 2048, ar: 1024, enc: 'webp' },
    { id: 'clay_roof_tiles_02', use: 'rooftile', cls: 'std', col: 1024, nor: 0, ar: 1024, enc: 'webp' },
    { id: 'rough_concrete', use: 'kerb', cls: 'x', col: 2048, nor: 0, ar: 0, enc: 'uastc' },
];
const fileOf = (id, k) => path.join(SRC, `${id}_${k}.${SETS2.find((t) => t.id === id)?.enc === 'webp' ? 'webp' : 'ktx2'}`);
for (const t of SETS2) for (const k of ['col', 'nor', 'ar']) if (t[k]) fs.writeFileSync(fileOf(t.id, k), t.enc === 'webp' ? webp(3000 + (rnd() % 3000)) : ktx(3000 + (rnd() % 3000)));
const MAPF = path.join(SRC, 'expanse.json');
fs.writeFileSync(MAPF, JSON.stringify(XP_CONFIG));
const PACK2 = path.join(T, 'v2.sbshdpack');
const w2 = writeHdPack(PACK2, SETS2, fileOf, null, [{ name: 'expanse', from: MAPF }]);
const info2 = core.packInfo(PACK2);
check(w2.version === 2 && info2.version === 2 && w2.sets === 3 && w2.maps === 1 && w2.files === 7, `the writer: version 2, 3 sets, 1 map file, 7 files (${w2.files})`);
check(info2.index.textures.every((t) => t.enc === 'webp' || t.enc === 'uastc') && info2.index.files.some((f) => f.path === 'map/expanse.json') && info2.index.files.some((f) => f.path === 'tex/worn_asphalt_nor.webp'), 'the index: each set says how it is stored; the map file and the WebP files are listed');
check(core.verifyPackFile(PACK2).ok === true, 'verify (version 2 pack file): passes');

// ---- a version 1 pack, as rounds 22-25 wrote it (no enc, no map)
const SETS1 = [{ id: 'red_brick', use: 'brick', cls: 'hero', col: 2048, nor: 2048, ar: 2048 }, { id: 'yellow_brick', use: 'brickYellow', cls: 'minor', col: 2048, nor: 0, ar: 0 }];
const f1 = (id, k) => path.join(SRC, `v1_${id}_${k}.ktx2`);
for (const t of SETS1) for (const k of ['col', 'nor', 'ar']) if (t[k]) fs.writeFileSync(f1(t.id, k), ktx(2500 + (rnd() % 2000)));
const PACK1 = path.join(T, 'v1.sbshdpack');
const w1 = writeHdPack(PACK1, SETS1, f1);
check(w1.version === 1 && core.packInfo(PACK1).version === 1 && !JSON.stringify(core.packInfo(PACK1).index).includes('"enc"'), 'a pack without WebP or map data is still written as version 1, exactly as before');

// ---- install v1, then v2 over it, then v1 again: each replaces the other cleanly
const DIR = path.join(T, 'userdata', 'hd-pack');
let st = await core.installPack(PACK1, DIR);
check(st.ok && st.version === 1 && st.sets === 2 && st.verified && st.maps === 0, 'install a version 1 pack (rounds 22-25): installed, verified');
check(core.resolve(DIR, '/assets/hdpack/tex/red_brick_col.ktx2') !== null, 'the app serves the version 1 pack\'s files');
st = await core.installPack(PACK2, DIR);
check(st.ok && st.version === 2 && st.id === w2.id && st.sets === 3 && st.maps === 1 && st.verified, 'install the version 2 pack over it: installed, verified, with its map file');
check(!fs.existsSync(path.join(DIR, 'tex', 'red_brick_col.ktx2')) && fs.readdirSync(path.join(DIR, 'tex')).length === 6 && !fs.existsSync(`${DIR}.part`), 'none of the old pack\'s files are left; nothing half-unpacked');
check(core.resolve(DIR, '/assets/hdpack/map/expanse.json') === path.join(DIR, 'map', 'expanse.json') && core.resolve(DIR, '/assets/hdpack/tex/worn_asphalt_nor.webp') === path.join(DIR, 'tex', 'worn_asphalt_nor.webp'), 'the app serves the map file and the WebP files');
for (const bad of ['/assets/hdpack/map/../index.json', '/assets/hdpack/map/expanse.js', '/assets/hdpack/map/Expanse.json', '/assets/hdpack/map/a/b.json', '/assets/hdpack/map/', '/assets/hdpack/map/nothere.json', '/assets/hdpack/tex/worn_asphalt_nor.webp.exe', '/assets/hdpack/tex/..%2Fx_col.webp']) check(core.resolve(DIR, bad) === null, `address refused: ${bad}`);
st = await core.verifyInstalled(DIR);
check(st.verified === true && !st.problem, 'Verify (installed version 2 pack): passes');
st = await core.installPack(PACK1, DIR);
check(st.ok && st.version === 1 && !fs.existsSync(path.join(DIR, 'map')) && !fs.existsSync(path.join(DIR, 'tex', 'worn_asphalt_col.webp')), 'the version 1 pack again: its own files only (no map folder, no WebP left)');
st = await core.installPack(PACK2, DIR);
check(st.ok && st.version === 2, 'and the version 2 pack once more');

// ---- tricks, each refused before anything is written
const before = fs.readFileSync(path.join(DIR, 'index.json'));
const tryPack = async (name, bytes, re) => {
    const f = path.join(T, 'bad.sbshdpack');
    fs.writeFileSync(f, bytes);
    const v = core.verifyPackFile(f), r = await core.installPack(f, DIR);
    const kept = fs.readFileSync(path.join(DIR, 'index.json')).equals(before) && !fs.existsSync(`${DIR}.part`) && r.installed && r.id === w2.id;
    check(!v.ok && !r.ok && re.test(r.error || v.error) && kept, `${name}: refused (${r.error}); the installed pack is untouched`);
};
const craft = (files, textures, version = 2, over = {}) => {
    const blobs = files.map((f) => f.data);
    const fl = files.map((f, i) => ({ path: f.path, bytes: blobs[i].length, sha256: sha(blobs[i]) }));
    const index = { sets: textures.length, bytes: fl.reduce((n, f) => n + f.bytes, 0), textures, files: fl };
    const indexHash = sha(Buffer.from(JSON.stringify(index)));
    const header = Buffer.from(JSON.stringify({ format: 'sbs-hd-pack', version, id: indexHash.slice(0, 16), indexHash, index, ...over }));
    const head = Buffer.alloc(12); head.write('SBSHDPK1', 0, 'latin1'); head.writeUInt32LE(header.length, 8);
    return Buffer.concat([head, header, ...blobs]);
};
const set = (id, enc) => ({ id, use: 'brick', cls: 'std', col: 2048, nor: 0, ar: 0, enc });
const mapOk = Buffer.from(JSON.stringify(XP_CONFIG));
await tryPack('version 3 (newer than the game)', craft([{ path: 'tex/a_col.webp', data: webp(900) }], [set('a', 'webp')], 3), /version 3: this game reads versions 1 and 2 \(the pack is newer than the game/);
await tryPack('a WebP file in a version 1 pack', craft([{ path: 'tex/a_col.webp', data: webp(900) }], [{ id: 'a', use: 'brick', cls: 'std', col: 2048, nor: 0, ar: 0 }], 1), /not stored as its set says/);
await tryPack('an encoding named in a version 1 pack', craft([{ path: 'tex/a_col.ktx2', data: ktx(900) }], [set('a', 'uastc')], 1), /bad encoding/);
await tryPack('a map file in a version 1 pack', craft([{ path: 'tex/a_col.ktx2', data: ktx(900) }, { path: 'map/expanse.json', data: mapOk }], [{ id: 'a', use: 'brick', cls: 'std', col: 2048, nor: 0, ar: 0 }], 1), /file path refused/);
await tryPack('an unknown encoding', craft([{ path: 'tex/a_col.webp', data: webp(900) }], [set('a', 'jpeg')]), /bad encoding/);
await tryPack('a KTX2 file named .webp', craft([{ path: 'tex/a_col.webp', data: ktx(900) }], [set('a', 'webp')]), /not a WebP picture/);
await tryPack('a WebP whose length field lies', craft([{ path: 'tex/a_col.webp', data: (() => { const b = webp(900); b.writeUInt32LE(5000, 4); return b; })() }], [set('a', 'webp')]), /not a WebP picture/);
await tryPack('a .ktx2 file in a WebP set', craft([{ path: 'tex/a_col.ktx2', data: ktx(900) }], [set('a', 'webp')]), /not stored as its set says|file is missing/);
await tryPack('map data that is not JSON', craft([{ path: 'tex/a_col.webp', data: webp(900) }, { path: 'map/expanse.json', data: Buffer.from('{not json') }], [set('a', 'webp')]), /not JSON that reads/);
await tryPack('map data of another kind', craft([{ path: 'tex/a_col.webp', data: webp(900) }, { path: 'map/expanse.json', data: Buffer.from('{"format":"zip"}') }], [set('a', 'webp')]), /not map data of this game/);
await tryPack('a map file with code in its name', craft([{ path: 'tex/a_col.webp', data: webp(900) }, { path: 'map/expanse.js', data: mapOk }], [set('a', 'webp')]), /file path refused/);
for (const p of ['map/../evil.json', 'map/sub/evil.json', 'map/EVIL.json', '/map/evil.json', 'map\\evil.json', 'maps/evil.json']) await tryPack(`map path ${JSON.stringify(p)}`, craft([{ path: 'tex/a_col.webp', data: webp(900) }, { path: p, data: mapOk }], [set('a', 'webp')]), /file path refused/);
await tryPack('map data over 2 MB', craft([{ path: 'tex/a_col.webp', data: webp(900) }, { path: 'map/expanse.json', data: Buffer.from(JSON.stringify({ format: 'sbs-expanse', pad: 'x'.repeat(2 * 1048576) })) }], [set('a', 'webp')]), /outside/);
await tryPack('17 map files', craft([{ path: 'tex/a_col.webp', data: webp(900) }, ...Array.from({ length: 17 }, (_, i) => ({ path: `map/m${i}.json`, data: mapOk }))], [set('a', 'webp')]), /more than 16 map files/);
st = await core.verifyInstalled(DIR);
check(st.verified === true && st.id === w2.id, 'after all the refused packs: the installed version 2 pack still verifies');

// ---- the game's side
const ASSETS = path.join(T, 'assets');
writePlaceholder(ASSETS);
const store = new Map();
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
let served = [];
globalThis.window = { __NH_EDITION: 'hd', localStorage };
globalThis.document = { getElementById: (id) => (id === 'nh-assets' ? { textContent: JSON.stringify({ files: [{ name: 'x', url: 'assets/core/x', bytes: 1 }], textures: [] }) } : null) };
globalThis.fetch = async (url) => {
    served.push(String(url));
    const f = path.join(T, String(url));
    if (!String(url).startsWith('assets/') || !fs.existsSync(f)) return { ok: false, status: 404 };
    const b = fs.readFileSync(f);
    return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
const G = await import('../src/assets/hdpack.js');
const X = await import('../src/world/expanse/index.js');
store.set(X.EXPANSE_KEY, JSON.stringify({ pack: 'old', cities: { houston: XP_CONFIG.cities.houston } }));
check(await G.hdPackInit() === false && !store.has(X.EXPANSE_KEY), 'game, no pack: nothing is used, and the new land kept from an earlier pack is cleared for the next start');
st = await core.installPack(PACK2, browserPackDir(ASSETS));
served = [];
check(st.ok && await G.hdPackInit() === true && G.HDPACK.on && G.HDPACK.version === 2 && G.HDPACK.maps === 1 && G.HDPACK.sets === 3, 'game: the version 2 pack is found and its index passes');
const kept = JSON.parse(store.get(X.EXPANSE_KEY) || 'null');
check(!!kept && kept.pack === w2.id && Object.keys(kept.cities).length === Object.keys(XP_CONFIG.cities).length && kept.cities.houston.sides.s.add === Math.round(XP_CONFIG.cities.houston.s.add / 64) * 64, 'game: the map data is checked and kept for the next start (every city, the pack\'s id with it)');
check(served.filter((u) => u.includes('/tex/')).length === 0, 'game: the start reads the index and the map data only, no picture');
const pt = G.hdPackTextures();
check(pt.length === 3 && pt.filter((t) => t.enc === 'webp').length === 2 && pt.find((t) => t.id === 'rough_concrete').enc === 'uastc' && G.hdPackHas('worn_asphalt'), 'game: the pack\'s sets as entries for the streamer, each with its encoding');
const got = await G.hdPackBytes('worn_asphalt', 'nor');
check(Buffer.from(got).equals(fs.readFileSync(fileOf('worn_asphalt', 'nor'))) && G.HDPACK.failed === 0, 'game: a WebP file is handed to the streamer after its size and SHA-256 passed');
// the map data changed on disk (same size): not used, and cleared
const mf = path.join(browserPackDir(ASSETS), 'map', 'expanse.json'), mgood = fs.readFileSync(mf), mbad = Buffer.from(mgood);
mbad[20] = mbad[20] === 0x41 ? 0x42 : 0x41; fs.writeFileSync(mf, mbad);
await G.hdPackInit();
check(!store.has(X.EXPANSE_KEY), 'game: map data that does not match its hash is not used (and what was kept is cleared)');
fs.writeFileSync(mf, mgood);
await G.hdPackInit();
check(store.has(X.EXPANSE_KEY), 'game: put back, it is kept again');
// a version 1 pack in the folder: loads as before, and the new land goes
st = await core.installPack(PACK1, browserPackDir(ASSETS));
check(st.ok && await G.hdPackInit() === true && G.HDPACK.version === 1 && G.hdPackTextures().length === 2 && !store.has(X.EXPANSE_KEY), 'game: a version 1 pack (rounds 22-25) still loads; it has no map data, so the new land is cleared');
// a version 3 index: refused in plain words
{
    const ixf = path.join(browserPackDir(ASSETS), 'index.json'), h = JSON.parse(fs.readFileSync(ixf, 'utf8'));
    h.version = 3; fs.writeFileSync(ixf, JSON.stringify(h));
    check(await G.hdPackInit() === false && /version 3: this game reads versions 1 and 2/.test(G.HDPACK.problem), `game: a version 3 index is refused (${G.HDPACK.problem})`);
}

// ---- the world expanse's checks (world/expanse/index.js)
{
    const c = X.cleanExpanse(XP_CONFIG);
    check(!!c && Object.keys(c).length === 5 && Object.values(c).every((v) => v.sides.s && v.sides.s.parts.length >= 4), 'expanse: the shipped description passes the game\'s own checks (five cities, each growing south)');
    const bad = X.cleanCity({ s: { add: 99999, parts: [{ name: '<script>', kind: 'suburb', at: [0.5, 0.5] }, { name: 'Ok Town', kind: 'rocket', at: [0.5, 0.5] }, { name: 'Fine', kind: 'farm', at: [9, -3], color: 'red' }] }, n: { add: 2000, parts: [{ name: 'North', kind: 'farm', at: [0.5, 0.5] }] } });
    check(!!bad && bad.sides.s.add === 4032 && bad.sides.s.parts.length === 1 && bad.sides.s.parts[0].at[0] === 1 && bad.sides.s.parts[0].at[1] === 0 && bad.sides.s.parts[0].color === '#9aa880' && !bad.sides.n, 'expanse: out-of-range numbers are clamped, bad names, kinds and colours dropped, and only the south side may grow');
    check(X.cleanExpanse({ format: 'sbs-expanse', version: 2, cities: XP_CONFIG.cities }) === null && X.cleanExpanse(null) === null && X.cleanCity({ s: { add: 2000, parts: [] } }) === null, 'expanse: another version, nothing, or a side without parts is no description');
}

fs.rmSync(T, { recursive: true, force: true });
console.log(fails ? `hdpack v2: ${fails} failure(s)` : 'hdpack v2: all passed');
process.exit(fails ? 1 : 0);
