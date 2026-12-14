// The Look pack's format, checks and merge rules, in node (round 24): no browser.
//   node web/test/lookpack.test.mjs [pack]      (default web/dist/SBS-Look-Pack.sbslook; built if missing)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LOOK, CONTENT_CITIES, headerLength, checkHeader, sha256Hex } from '../src/assets/lookpack_format.js';
import { checkPack, mergeIndex } from '../src/assets/lookpack.js';
import { writeLookPack, verifyLookPack, TIER_SIZES, writeContentPack } from '../tools/lookpack.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(here);
const packFile = path.resolve(process.argv[2] || path.join(WEB, 'dist', LOOK.FILE));
if (!fs.existsSync(packFile)) writeLookPack(packFile);
let fails = 0;
const ok = (c, what) => { console.log(`[lookpack.test] ${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) fails++; };
const refused = async (buf, re, what) => {
    try { await checkPack(new Uint8Array(buf)); ok(false, `${what}: accepted`); } catch (e) { ok(e.lookpack && re.test(e.message), `${what}: refused ("${e.message.slice(0, 110)}")`); }
};

const buf = fs.readFileSync(packFile);
ok(buf.length <= LOOK.CAP, `the pack is ${buf.length} bytes, under the cap of ${LOOK.CAP}`);
const v = verifyLookPack(packFile);
ok(!!v.index, 'the builder\'s verify passes');
const c = await checkPack(new Uint8Array(buf));
ok(c.files.size === c.index.files.length, `the game's check passes: ${c.files.size} files`);
// the same input files give the same pack
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lookpack-test-'));
const again = writeLookPack(path.join(tmp, 'again.sbslook'));
ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(tmp, 'again.sbslook'))).digest('hex') === crypto.createHash('sha256').update(buf).digest('hex'), `built twice, the same bytes (id ${again.id})`);

// tampering
const n = headerLength(buf.subarray(0, 12), buf.length);
const header = JSON.parse(buf.subarray(12, 12 + n).toString('utf8'));
const rebuild = (h, data = buf.subarray(12 + n)) => { const hb = Buffer.from(JSON.stringify(h)); const head = Buffer.alloc(12); head.write(LOOK.MAGIC, 0, 'latin1'); head.writeUInt32LE(hb.length, 8); return Buffer.concat([head, hb, data]); };
const rehash = (h) => { h.indexHash = crypto.createHash('sha256').update(JSON.stringify(h.index)).digest('hex'); h.id = h.indexHash.slice(0, 16); return h; };
{ const b = Buffer.from(buf); b[b.length - 100] ^= 1; await refused(b, /damaged or altered/, 'one byte of a file changed'); }
{ const b = Buffer.from(buf); b[12 + 40] ^= 1; await refused(b, /header|index|hash|not/, 'one byte of the header changed'); }
await refused(buf.subarray(0, buf.length - 10), /not as long/, 'cut short');
await refused(Buffer.concat([buf, Buffer.from('extra')]), /not as long/, 'added to');
await refused(Buffer.from('SBSHDPK1' + 'x'.repeat(100)), /desktop HD texture pack/, 'the desktop HD pack');
await refused(Buffer.from('hello, not a pack at all'), /not an SBS Look or Content pack/, 'a text file');
{ const h = structuredClone(header); h.index.files[0].path = '../../evil.webp'; await refused(rebuild(rehash(h)), /file name refused/, 'a path with ".."'); }
{ const h = structuredClone(header); h.index.files[0].path = 'a/evil.js'; await refused(rebuild(rehash(h)), /file name refused/, 'a script file'); }
{ const h = structuredClone(header); h.index.files[0].sha256 = 'f'.repeat(64); await refused(rebuild(rehash(h)), /damaged or altered/, 'a wrong SHA-256 in a re-hashed index'); }
{ const h = structuredClone(header); h.index.sets[0].use = 'x'.repeat(50); await refused(rebuild(h), /does not match its hash/, 'an index changed without its hash'); }
{ const h = structuredClone(header); const f = h.index.files.find((x) => x.path.startsWith('ao/')); h.index.cars = h.index.cars.filter((id) => `ao/${id}.ao` !== f.path); await refused(rebuild(rehash(h)), /belongs to nothing/, 'a file that belongs to nothing'); }
{ const h = structuredClone(header); h.version = 2; await refused(rebuild(h), /version/, 'a later version'); }
{ const h = structuredClone(header); h.kind = 'toString'; await refused(rebuild(h), /kind/, 'an unknown kind'); }
// the Content pack: same layout, checks and store
{
    const cfile = path.join(tmp, LOOK.CONTENT_FILE), cr = writeContentPack(cfile);
    const cb = fs.readFileSync(cfile), cc = await checkPack(new Uint8Array(cb));
    ok(cb.length <= LOOK.CAP && cc.header.kind === 'content' && cc.index.cities.length === CONTENT_CITIES.length && cc.index.people.includes('people.bin'), `Content pack: ${cb.length} bytes, cities ${cc.index.cities.join(', ')}, ${cc.index.people.length} people files`);
    const cn = headerLength(cb.subarray(0, 12), cb.length), ch = JSON.parse(cb.subarray(12, 12 + cn).toString('utf8'));
    const crebuild = (h2) => { const hb = Buffer.from(JSON.stringify(h2)); const head = Buffer.alloc(12); head.write(LOOK.MAGIC, 0, 'latin1'); head.writeUInt32LE(hb.length, 8); return Buffer.concat([head, hb, cb.subarray(12 + cn)]); };
    { const h2 = structuredClone(ch); h2.index.files[0].path = 'city/../x.bin.gz'; await refused(crebuild(rehash(h2)), /file name refused/, 'Content pack: a path trick'); }
    { const h2 = structuredClone(ch); h2.index.cities[0] = 'miami'; await refused(crebuild(rehash(h2)), /city entry is bad/, 'Content pack: a city it may not carry'); }
    { const h2 = structuredClone(ch); h2.kind = 'look'; await refused(crebuild(rehash(h2)), /index is missing/, 'Content pack: claims to be a Look pack'); }
    { const b2 = Buffer.from(cb); b2[b2.length - 50] ^= 1; await refused(b2, /damaged or altered/, 'Content pack: one byte changed'); }
    ok(!!cr.id, 'Content pack written by the builder');
}
ok(sha256Hex(new Uint8Array(0)) === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'the plain SHA-256 is right');

// merging (store.js's index shape)
const TIERS = [
    { col: 256, hero: 512, nor: 0, ar: 0 }, { col: 512, hero: 512, nor: 256, ar: 256 },
    { col: 512, hero: 1024, nor: 512, ar: 256 }, { col: 1024, hero: 2048, nor: 1024, ar: 512 },
];
{
    const src = fs.readFileSync(path.join(WEB, 'src', 'assets', 'textures.js'), 'utf8');
    const rows = [...src.matchAll(/\{ name: '[^']*', col: (\d+), hero: (\d+), nor: (\d+), ar: (\d+),/g)].map((m) => ({ col: +m[1], hero: +m[2], nor: +m[3], ar: +m[4] }));
    ok(JSON.stringify(rows) === JSON.stringify(TIER_SIZES) && JSON.stringify(rows) === JSON.stringify(TIERS), 'the builder\'s tier sizes are the game\'s (textures.js TEXTURE_TIERS)');
}
const light = JSON.parse(fs.readFileSync(path.join(WEB, 'assets', 'small', 'index.json'), 'utf8'));
light.files = light.files.map((f, i) => ({ name: f.name, id: `nha${i}`, bytes: f.bytes }));
const grouping = (ix) => { const big = Math.max(...ix.textures.map((s) => s.res)); return ix.textures.filter((s) => s.res === big).map((s) => s.id).sort().join(','); };
for (let t = 0; t < 4; t++) {
    const r = mergeIndex(light, c.index, c.files, t, TIERS[t], 'light');
    const ix = r.index, names = new Set(ix.files.map((f) => f.name));
    const missing = ix.textures.flatMap((s) => ['col', ...(s.nor ? ['nor'] : []), ...(s.ar ? ['ar'] : [])].map((k) => `${s.id}_${k}.webp`)).filter((x) => !names.has(x));
    ok(!missing.length && ix.textures.every((s) => s.nor && s.ar), `Light tier ${t}: ${ix.textures.length} sets, every map present (${r.report.added} added, ${r.report.sharper} sharper, ${r.report.models} props)`);
    if (t < 3) ok(grouping(ix) === grouping(light), `Light tier ${t}: the largest group is Light's own (${grouping(ix).split(',').length} sets)`);
    else ok(r.report.sharper > 0 && grouping(ix) === grouping(light), `Light at Ultra: ${r.report.sharper} sets sharper, the largest group still Light's own`);
    // the arrays: never bigger than Light's own at this tier, but the most-seen surfaces' at Ultra
    const size = (x, f, k) => Math.max(0, ...x.textures.filter(f).map((q) => q[k]));
    const bl = Math.max(...light.textures.map((q) => q.res)), bm = Math.max(...ix.textures.map((q) => q.res));
    const caps = (x, b) => [Math.min(TIERS[t].col, Math.max(size(x, (q) => q.res !== b, 'res'), 256)), TIERS[t].nor ? Math.min(TIERS[t].nor, size(x, () => true, 'nor')) : 0, TIERS[t].ar ? Math.min(TIERS[t].ar, size(x, () => true, 'ar')) : 0];
    ok(JSON.stringify(caps(ix, bm)) === JSON.stringify(caps(light, bl)) && (t < 3 ? Math.min(TIERS[t].hero, bm) === Math.min(TIERS[t].hero, bl) : true), `Light tier ${t}: texture arrays no bigger than Light's own (${caps(ix, bm).join(', ')}; largest ${Math.min(TIERS[t].hero, bm)})`);
    if (t === 0) ok(r.report.sharper === 0, 'Light at Very low and Low: none of Light\'s own sets replaced');
}
const mini = mergeIndex(null, c.index, c.files, 0, TIERS[0], 'mini').index;
ok(mini.textures.length === c.index.sets.length && mini.models.length === c.index.models.length && mini.atlases.length > 0, `Mini: ${mini.textures.length} sets, ${mini.models.length} props, ${mini.atlases.length} sheets`);
const lightBig = Math.max(...light.textures.map((s) => s.res));
ok(grouping(mini) === light.textures.filter((s) => s.res === lightBig).map((s) => s.id).sort().join(','), 'Mini: drawn in the same groups as Light');
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `[lookpack.test] FAILED (${fails})` : '[lookpack.test] passed');
process.exit(fails ? 1 : 0);
