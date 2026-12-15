// Round 31: the pack container (src/assets/pack_format.js), the node writer/reader (web/tools/packs/packio.mjs), the
// game's browser-side checks (src/assets/packs.js, on node's Blob), the desktop app's loader and IPC
// (desktop/packs.js, with stand-ins for Electron), the desktop build's staging list, the pack tool, and that the
// Round 24-30 packs still load. No browser.
//
//   node web/test/packs.test.mjs [--big]       --big: the streamed-read test on a 384 MB synthetic pack (default 96 MB)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PACK, PACK_CAPS, PACK_KINDS, checkHeader, headerLength, packFileName, packEditionOf, pathAllowed, sniff, makeHeader } from '../src/assets/pack_format.js';
import { writePack, openPack, planPack } from '../tools/packs/packio.mjs';
import { buildPacks, fitUnderCap } from '../tools/packs/build_packs.mjs';
import { readHeader, checkFiles, packInstall } from '../src/assets/packs.js';
import { LOOK } from '../src/assets/lookpack_format.js';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(here), ROOT = path.dirname(WEB);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-test-'));
let fails = 0, n = 0;
const ok = (c, what) => { n++; console.log(`[packs.test] ${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) fails++; };
const throwsCode = async (fn, code, what) => {
    try { await fn(); ok(false, `${what}: accepted`); } catch (e) { ok(e.sbspack && (!code || e.code === code), `${what}: refused [${e.code}] ("${String(e.message).slice(0, 130)}")`); }
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const blobOf = (f) => new Blob([fs.readFileSync(f)]);
const json = (o) => Buffer.from(JSON.stringify(o));

// ---------------------------------------------------------------- 1. the table and the names
ok(PACK_CAPS.full.hd === 395000000 && PACK_CAPS.light.content === 23000000 && PACK_CAPS.mini.mp === 8000000, 'caps: Full 395,000,000, Light 23,000,000, Mini 8,000,000 bytes per pack');
ok(LOOK.CAP === PACK_CAPS.light.content, 'the older Light pack reads its cap from the same table (LOOK.CAP)');
ok(packFileName('hd', 'full') === 'SBS-HD-Pack-Full.sbspk' && packFileName('opt', 'mini') === 'SBS-Optimization-Pack-Mini.sbspk', `file names: ${packFileName('content', 'light')}, ${packFileName('mp', 'full')}`);
ok(packEditionOf('hd') === 'full' && packEditionOf('light') === 'light' && packEditionOf('mini') === 'mini' && packEditionOf('lite') === 'light', 'the HD and Full games read Full packs; Light, Mini their own');
ok(['city/chicago.bin.gz', 'tex/brick_4k.ktx2', 'look/a/x_col.webp', 'mp/quick.json'].every(pathAllowed), 'data names are allowed');
ok(!['../x.json', 'a/../b.json', '/abs.json', 'C:/x.json', 'a\\b.json', 'code/x.js', 'x/y.html', 'w/m.wasm', 's/a.svg', 'a/.hidden.json', 'Tex/a.webp', ''].some(pathAllowed), 'names refused: "..", absolute, drive, backslash, scripts, pages, WebAssembly, SVG, hidden, upper-case folder, empty');

// ---------------------------------------------------------------- 2. round trip
const srcDir = path.join(tmp, 'src');
fs.mkdirSync(srcDir);
const gz = path.join(WEB, 'models', 'cities', 'chicago.bin.gz');
const items = [
    { path: 'city/chicago.bin.gz', file: gz },
    { path: 'opt/table.json', bytes: json({ a: [1, 2, 3] }) },
    { path: 'opt/raw.bin', bytes: crypto.randomBytes(5000) },
];
const lightOpt = path.join(tmp, 'light-content.sbspk');
const w = writePack(lightOpt, { kind: 'content', edition: 'light', build: 'test' }, items);
const p = openPack(lightOpt, { kind: 'content', edition: 'light' });
ok(p.header.kind === 'content' && p.header.edition === 'light' && p.header.game === PACK.GAME && p.header.build === 'test' && p.index.files.length === 3 && w.size === fs.statSync(lightOpt).size, `round trip: written ${w.size} bytes, header ${w.header} bytes, 3 files, kind/edition/game/build read back`);
ok(p.read('city/chicago.bin.gz').equals(fs.readFileSync(gz)) && p.read('opt/table.json').equals(items[1].bytes) && p.read('opt/raw.bin').equals(items[2].bytes), 'every file reads back byte for byte, by offset');
ok(p.verify().ok, 'the whole pack verifies');
await throwsCode(() => p.read('opt/missing.json'), 'unlisted', 'a file not in the index');
p.close();
const again = path.join(tmp, 'again.sbspk');
writePack(again, { kind: 'content', edition: 'light', build: 'test' }, items);
ok(sha(fs.readFileSync(again)) === sha(fs.readFileSync(lightOpt)), 'the same input gives the same pack, byte for byte (no dates in it)');
// the game's browser-side reader on the same file (node's Blob and crypto.subtle)
{
    const h = await readHeader(blobOf(lightOpt), { edition: 'light' });
    await checkFiles(blobOf(lightOpt), h.layout);
    ok(h.header.id === w.id && h.layout.get('opt/raw.bin').bytes === 5000, 'the game\'s reader (src/assets/packs.js) checks the header and every file');
}

// ---------------------------------------------------------------- 3. tampered, unlisted, wrong edition, newer, over the cap
const tampered = path.join(tmp, 'tampered.sbspk');
{ const b = fs.readFileSync(lightOpt); b[b.length - 100] ^= 0x5a; fs.writeFileSync(tampered, b); }
{
    const t = openPack(tampered);
    await throwsCode(() => t.read('opt/raw.bin'), 'hash', 'a changed byte in a file: that file');
    ok(!t.verify().ok, 'a changed byte: the whole-pack check fails');
    ok(t.read('opt/table.json').length > 0, '... and the untouched files still read (each file is checked on its own)');
    t.close();
    const h = await readHeader(blobOf(tampered), {});
    await throwsCode(() => checkFiles(blobOf(tampered), h.layout), 'hash', 'a changed byte, the game\'s install check');
}
const rewrite = (src, out, fn, fixHash = true) => {
    const b = fs.readFileSync(src);
    const nh = b.readUInt32LE(8);
    const h = JSON.parse(b.subarray(12, 12 + nh).toString('utf8'));
    fn(h);
    if (fixHash) { h.indexHash = sha(json(h.index)); h.id = h.indexHash.slice(0, 16); }
    const hb = json(h), head = Buffer.alloc(12);
    head.write(PACK.MAGIC, 0, 'latin1'); head.writeUInt32LE(hb.length, 8);
    fs.writeFileSync(out, Buffer.concat([head, hb, b.subarray(12 + nh)]));
    return out;
};
await throwsCode(() => openPack(rewrite(lightOpt, path.join(tmp, 'ixhash.sbspk'), (h) => { h.index.files[1].bytes += 0; h.index.files[0].sha256 = '0'.repeat(64); }, false)), null, 'the index changed without its hash');
await throwsCode(() => openPack(rewrite(lightOpt, path.join(tmp, 'js.sbspk'), (h) => { h.index.files[1].path = 'opt/table.js'; })), 'path', 'a script listed in a pack (index re-hashed)');
await throwsCode(() => openPack(rewrite(lightOpt, path.join(tmp, 'dots.sbspk'), (h) => { h.index.files[1].path = 'opt/../../evil.json'; })), 'path', 'a ".." name (index re-hashed)');
await throwsCode(() => openPack(rewrite(lightOpt, path.join(tmp, 'newer.sbspk'), (h) => { h.game = PACK.GAME + 1; })), 'newer', 'a pack made for a newer game');
await throwsCode(() => openPack(rewrite(lightOpt, path.join(tmp, 'newfmt.sbspk'), (h) => { h.version = PACK.VERSION + 1; })), 'newer', 'a pack in a newer format');
await throwsCode(() => openPack(lightOpt, { edition: 'mini' }), 'edition', 'a Light pack in the Mini edition');
await throwsCode(() => openPack(lightOpt, { kind: 'hd' }), 'kind', 'a Content pack where the HD pack is expected');
{
    const b = fs.readFileSync(lightOpt);
    fs.writeFileSync(path.join(tmp, 'long.sbspk'), Buffer.concat([b, Buffer.from('extra')]));
    fs.writeFileSync(path.join(tmp, 'short.sbspk'), b.subarray(0, b.length - 1));
}
await throwsCode(() => openPack(path.join(tmp, 'long.sbspk')), null, 'bytes added after the last file');
await throwsCode(() => openPack(path.join(tmp, 'short.sbspk')), null, 'a pack cut short');
// over the cap: a Mini pack is at most 8,000,000 bytes (random bytes: test-only, never shipped)
const big = crypto.randomBytes(4100000);
await throwsCode(() => writePack(path.join(tmp, 'mini-over.sbspk'), { kind: 'hd', edition: 'mini', build: 'test' }, [{ path: 'tex/a.bin', bytes: big }, { path: 'tex/b.bin', bytes: big }]), 'cap', 'the tool will not write a Mini pack over 8 MB');
{
    // the same files written as a Light pack, then relabelled Mini (index re-hashed): the reader refuses it by the cap
    writePack(path.join(tmp, 'l-big.sbspk'), { kind: 'hd', edition: 'light', build: 'test' }, [{ path: 'tex/a.bin', bytes: big }, { path: 'tex/b.bin', bytes: big }]);
    await throwsCode(() => openPack(rewrite(path.join(tmp, 'l-big.sbspk'), path.join(tmp, 'm-big.sbspk'), (h) => { h.edition = 'mini'; })), 'cap', 'a pack over its cap (8.2 MB labelled Mini)');
    await throwsCode(() => readHeader(blobOf(path.join(tmp, 'm-big.sbspk'))), 'cap', 'the game\'s reader refuses it too');
}
await throwsCode(() => headerLength(Buffer.from('NOTAPACK\0\0\0\0'), 100), 'not-pack', 'a file that is not a pack');

// ---------------------------------------------------------------- 4. streamed reading of a large pack (synthetic, test-only)
{
    const BIG = process.argv.includes('--big');
    const per = 24000000, count = BIG ? 16 : 4;
    const dir = path.join(tmp, 'big');
    fs.mkdirSync(dir);
    const list = [];
    for (let i = 0; i < count; i++) {
        const f = path.join(dir, `part${i}.bin`);
        const fd = fs.openSync(f, 'w');
        const chunk = Buffer.alloc(1000000);
        for (let k = 0; k < per / 1000000; k++) { chunk.fill((i * 31 + k) & 255); chunk.writeUInt32LE(k, 0); fs.writeSync(fd, chunk); }
        fs.closeSync(fd);
        list.push({ path: `tex/part${i}.bin`, file: f });
    }
    const bigPack = path.join(tmp, 'big.sbspk');
    if (global.gc) global.gc();
    const rss0 = process.memoryUsage().rss;
    const t0 = Date.now();
    const r = writePack(bigPack, { kind: 'hd', edition: 'full', build: 'test' }, list);
    const rssW = process.memoryUsage().rss;
    for (const it of list) fs.rmSync(it.file);
    const bp = openPack(bigPack, { edition: 'full', kind: 'hd' });
    const mid = bp.read(`tex/part${count >> 1}.bin`);
    const rssR = process.memoryUsage().rss;
    const v = bp.verify();
    const rssV = process.memoryUsage().rss;
    bp.close();
    const grow = Math.max(rssW, rssR, rssV) - rss0;
    ok(r.size > per * count && mid.length === per && v.ok, `a ${(r.size / 1e6).toFixed(0)} MB pack written, one 24 MB file read by its offset, every file verified (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    ok(grow < 24000000 + 64 * 1048576, `memory grew by ${(grow / 1e6).toFixed(0)} MB at most (one file and the 1 MB pieces; the pack itself is never read whole)`);
    // the desktop app reads it the same way
    const dp = require('../../desktop/packs.js');
    const info = await dp.openPackFile(bigPack, { edition: 'full' });
    const b = await dp.readPackFile(info, 'tex/part0.bin');
    ok(b.length === per && (await dp.verifyPack(info)).ok, 'the desktop app opens it, reads one file and verifies it in 1 MB pieces');
    fs.rmSync(bigPack);
}

// ---------------------------------------------------------------- 5. the Round 24-30 packs still load
{
    const lp = await import('../tools/lookpack.mjs');
    const { checkPack } = await import('../src/assets/lookpack.js');
    const old = path.join(tmp, 'SBS-Content-Pack.sbscontent');
    const r = lp.writeContentPack(old, { parts: ['cities'] });
    const c = await checkPack(new Uint8Array(fs.readFileSync(old)));
    ok(c.header.kind === 'content' && c.index.cities.length === r.cities.length && r.cities.length >= 5, `a Round 24-30 Content pack (.sbscontent, ${r.cities.length} cities) still passes the older loader's checks`);
    ok(sniff(fs.readFileSync(old).subarray(0, 12)) === 'look', '... and is recognised as an older pack (sent to the older loader)');
    // "Choose file…" hands an older pack to the older loader
    let handed = 0;
    const res = await packInstall(blobOf(old), null, async () => { handed++; return { ok: true, kind: 'content' }; });
    ok(res.ok && res.old && handed === 1, '"Choose file…" passes an older Light pack to the older loader');
    // an older desktop HD pack (version 2, two small KTX2 textures)
    const hd = require('../../desktop/hdpack.js');
    const { writeHdPack } = await import('../tools/hdpack.mjs');
    const tdir = path.join(tmp, 'tex');
    fs.mkdirSync(tdir);
    const ktx = (seed) => { const b = Buffer.alloc(400); Buffer.from([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]).copy(b); b[300] = seed; return b; };
    fs.writeFileSync(path.join(tdir, 'brick_col.ktx2'), ktx(1));
    const hdFile = path.join(tmp, 'old.sbshdpack');
    const w2 = writeHdPack(hdFile, [{ id: 'brick', use: 'brick', cls: 'hero', col: 2048, nor: 0, ar: 0 }], (id, k) => path.join(tdir, `${id}_${k}.ktx2`));
    const v2 = hd.verifyPackFile(hdFile);
    ok(v2.ok && w2.files === 1, `a Round 22-30 desktop HD pack (.sbshdpack) still passes the older loader's checks (${JSON.stringify(v2).slice(0, 80)})`);
    ok(sniff(fs.readFileSync(hdFile).subarray(0, 12)) === 'hd', '... and is recognised as one');
    const res2 = await packInstall(blobOf(hdFile));
    ok(!res2.ok && /desktop app/.test(res2.error), `in the browser it is refused with the reason ("${res2.error.slice(0, 90)}")`);
}

// ---------------------------------------------------------------- 6. the desktop app: finding packs, the IPC calls
{
    const dp = require('../../desktop/packs.js');
    const exeDir = path.join(tmp, 'exe'), user = path.join(tmp, 'user');
    fs.mkdirSync(exeDir); fs.mkdirSync(user);
    const fullHd = path.join(exeDir, packFileName('hd', 'full'));
    writePack(fullHd, { kind: 'hd', edition: 'full', build: 'test' }, [{ path: 'hdpack/index.json', bytes: json({ format: 'sbs-hd-pack' }) }, { path: 'tex/a.bin', bytes: crypto.randomBytes(3000) }]);
    fs.copyFileSync(lightOpt, path.join(exeDir, 'SBS-Content-Pack-Light.sbspk'));         // another edition's pack beside the .exe
    fs.writeFileSync(path.join(exeDir, 'junk.sbspk'), 'not a pack at all');
    const handlers = {};
    const ipcMain = { handle: (name, fn) => { handlers[name] = fn; } };
    let fromApp = true, edition = 'hd', picked = null;
    const api = dp.install(ipcMain, { app: { getPath: () => user }, fromApp: () => fromApp, editionOf: () => edition, dialog: null, getWindow: () => null, pick: () => picked, exeDir });
    ok(['sbs:packs-list', 'sbs:packs-file', 'sbs:packs-verify', 'sbs:packs-choose', 'sbs:packs-remove'].every((k) => handlers[k]) && Object.keys(handlers).length === 5, 'exactly five calls');
    const L = await handlers['sbs:packs-list']({});
    const hdRow = L.packs.find((x) => x.kind === 'hd');
    ok(hdRow && hdRow.where === 'next to the game' && hdRow.files === 2 && !JSON.stringify(L).includes(tmp), `the HD game finds the Full HD pack next to the .exe; no file-system path is given to the page`);
    ok(L.notes.some((t) => /junk\.sbspk/.test(t)) && L.notes.some((t) => /Light edition/.test(t)), `notes name the bad file and the other edition's pack (${L.notes.length} notes)`);
    const cRow = L.packs.find((x) => x.kind === 'content');
    ok(cRow && cRow.problem && /Light edition/.test(cRow.problem), `the Content pack row says why it is not used ("${cRow && cRow.problem}")`);
    const f1 = await handlers['sbs:packs-file']({}, 'hd', 'tex/a.bin');
    ok(f1 instanceof Uint8Array && f1.length === 3000, 'a listed file is read through the IPC call');
    ok(await handlers['sbs:packs-file']({}, 'hd', '../../etc/passwd') === null && await handlers['sbs:packs-file']({}, 'hd', fullHd) === null && await handlers['sbs:packs-file']({}, 'content', 'city/chicago.bin.gz') === null, 'an unlisted name, a file-system path and another edition\'s pack give nothing');
    fromApp = false;
    ok(await handlers['sbs:packs-list']({}) === null && await handlers['sbs:packs-file']({}, 'hd', 'tex/a.bin') === null && await handlers['sbs:packs-choose']({}) === null, 'a page that is not the game page gets nothing');
    fromApp = true;
    const served = await api.serveHd('index.json');
    ok(served && JSON.parse(served.toString()).format === 'sbs-hd-pack' && await api.serveHd('../tex/a.bin') === null, 'the HD game\'s older pack address is served from the new HD pack (hdpack/ only)');
    // Light game: choose a pack (checked, copied into the app's folder), then remove that copy
    edition = 'light';
    picked = path.join(tmp, 'l-big.sbspk');
    const ch = await handlers['sbs:packs-choose']({});
    const copy = path.join(user, 'packs', packFileName('hd', 'light'));
    ok(ch.ok && ch.kind === 'hd' && fs.existsSync(copy), 'Choose file: a Light HD pack is checked and copied into the app\'s own folder');
    picked = tampered;
    const ch2 = await handlers['sbs:packs-choose']({});
    ok(!ch2.ok && /hash|damaged/.test(ch2.error), `a damaged pack is refused ("${ch2.error}")`);
    picked = fullHd;
    const ch3 = await handlers['sbs:packs-choose']({});
    ok(!ch3.ok && ch3.code === 'edition', `a Full pack chosen in the Light game is refused ("${ch3.error.slice(0, 100)}")`);
    const L2 = await handlers['sbs:packs-list']({});
    ok(L2.packs.some((x) => x.kind === 'hd' && x.removable && x.where === 'the app\'s own folder'), 'the Light game now lists its HD pack from the app\'s folder');
    const V = await handlers['sbs:packs-verify']({});
    ok(V.packs.every((x) => x.ok), `"Check all files" passes (${V.packs.length} packs)`);
    const rm = await handlers['sbs:packs-remove']({}, 'hd');
    ok(rm.ok && !fs.existsSync(copy) && fs.existsSync(fullHd), 'Remove deletes only the app\'s own copy, never a file next to the .exe');
    ok((await handlers['sbs:packs-remove']({}, '../x')).ok === false, 'Remove of an unknown kind is refused');
    // a pack changed on disk after the start: the file read is refused
    edition = 'hd';
    await handlers['sbs:packs-list']({});
    { const b = fs.readFileSync(fullHd); b[b.length - 10] ^= 1; fs.writeFileSync(fullHd, b); }
    ok(await handlers['sbs:packs-file']({}, 'hd', 'tex/a.bin') === null, 'a file damaged after the start is not served');
}

// ---------------------------------------------------------------- 7. the desktop build stages every module (asarcheck)
{
    const ba = await import('../../desktop/build-app.mjs');
    const missing = [];
    for (const f of ba.APP_FILES) {
        const src = fs.readFileSync(path.join(ROOT, 'desktop', f), 'utf8');
        for (const m of ba.stagedNeeds(src)) if (m !== './test-hooks.js' && !ba.APP_FILES.includes(m.slice(2)) && !(m.slice(2) in ba.APP_SHARED)) missing.push(`${f} -> ${m}`);
    }
    ok(ba.APP_FILES.includes('packs.js') && 'pack_format.mjs' in ba.APP_SHARED && !missing.length, `every module the app's scripts load is staged${missing.length ? `: missing ${missing.join(', ')}` : ''}`);
    ok(ba.stagedNeeds(fs.readFileSync(path.join(ROOT, 'desktop', 'packs.js'), 'utf8')).includes('./pack_format.mjs'), 'the staging check sees packs.js\'s ES module');
    // the staged layout itself: packs.js beside pack_format.mjs, loaded the way the app loads it
    const stage = path.join(tmp, 'stage');
    fs.mkdirSync(stage);
    for (const f of ba.APP_FILES) fs.copyFileSync(path.join(ROOT, 'desktop', f), path.join(stage, f));
    for (const [to, from] of Object.entries(ba.APP_SHARED)) fs.copyFileSync(from, path.join(stage, to));
    const staged = require(path.join(stage, 'packs.js'));
    const P = await staged.format();
    ok(P.PACK.MAGIC === PACK.MAGIC && P.PACK_CAPS.full.hd === 395000000, 'the staged packs.js loads the staged pack_format.mjs');
}

// ---------------------------------------------------------------- 8. the pack tool
{
    const cdir = path.join(tmp, 'collectors');
    fs.mkdirSync(cdir);
    fs.writeFileSync(path.join(cdir, 'opt.mjs'), `export async function collect({ edition, cap }) { return [{ path: 'opt/a.json', bytes: Buffer.from(JSON.stringify({ edition, cap })) }, { path: 'opt/b.bin', bytes: Buffer.alloc(3000000, 7) }, { path: 'opt/c.bin', bytes: Buffer.alloc(100, 1) }, { path: 'opt/x.js', bytes: Buffer.from('1') }]; }`);
    fs.writeFileSync(path.join(cdir, 'mp.mjs'), 'export async function collect() { return []; }');
    const logs = [];
    const r = await buildPacks({ edition: 'mini', kinds: ['content', 'opt', 'mp'], outDir: path.join(tmp, 'out'), collectorsDir: cdir, build: 'test', cap: 2000000, log: (m) => logs.push(m) });
    const o = r.find((x) => x.kind === 'opt');
    ok(r.find((x) => x.kind === 'content').skipped === 'no collector' && logs.some((m) => /no collector/.test(m)), 'a missing collector is skipped with a clear message');
    ok(r.find((x) => x.kind === 'mp').skipped === 'nothing collected', 'a collector with nothing gives no pack');
    ok(o.file && o.files === 2 && o.left.some((x) => x.path === 'opt/b.bin' && /cap/.test(x.why)) && o.left.some((x) => x.path === 'opt/x.js'), `items over the cap and non-data names are left out and named; the rest is written (${o.size} bytes)`);
    ok(path.basename(o.file) === 'SBS-Optimization-Pack-Mini.sbspk' && openPack(o.file, { edition: 'mini', kind: 'opt' }).verify().ok, 'the written pack passes every check');
    // the real example collectors, end to end (Light)
    const real = await buildPacks({ edition: 'light', outDir: path.join(tmp, 'real'), build: 'test', log: () => {} });
    const made = real.filter((x) => x.file);
    ok(made.length === 4 && made.every((x) => openPack(x.file, { edition: 'light' }).verify().ok && x.size <= PACK_CAPS.light[x.kind]), `the four example collectors build four Light packs: ${made.map((x) => `${x.kind} ${(x.size / 1e6).toFixed(2)} MB`).join(', ')}`);
    const content = openPack(made.find((x) => x.kind === 'content').file);
    // (integration: the Content pack's regions are under city/ too: count the nine older cities, lookpack_format.js CONTENT_CITIES)
    const { CONTENT_CITIES } = await import('../src/assets/lookpack_format.js');
    ok(CONTENT_CITIES.length === 9 && CONTENT_CITIES.every((c) => content.layout.has(`city/${c}.bin.gz`)), 'the Light Content pack carries the nine other cities (as the older pack did)');
    const hdp = openPack(made.find((x) => x.kind === 'hd').file);
    const lix = JSON.parse(hdp.read('look/index.json').toString());
    // (with the HD originals present the pack is the Round 31 'sbs-hd-look' kind; without them, the older Look pack's)
    if (lix.format === 'sbs-hd-look') {
        const listed = Object.values(lix.files || {}).flat().filter((f) => typeof f === 'string');
        ok(Object.keys(lix.textures || {}).length > 0 && [...hdp.layout.keys()].filter((p) => /^look\/tex\//.test(p)).length > 0, `the Light HD pack carries the Round 31 HD look (${Object.keys(lix.textures || {}).length} texture sets${listed.length ? `, ${listed.length} files listed` : ''})`);
    } else ok(Array.isArray(lix.sets) && lix.cars.length > 0 && lix.cars.every((c) => hdp.layout.has(`look/ao/${c}.ao`)), `the Light HD pack carries the older Look pack's index and files (${lix.sets.length} texture sets, ${lix.cars.length} car shadings here)`);
    ok(fitUnderCap([{ path: 'a/b.json', bytes: Buffer.from('{}') }], 10).keep.length === 0, 'nothing is kept when even the header does not fit');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `[packs.test] FAILED ${fails} of ${n}` : `[packs.test] passed ${n} checks`);
process.exit(fails ? 1 : 0);
