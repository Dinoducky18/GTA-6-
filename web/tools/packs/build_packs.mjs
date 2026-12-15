// Round 31: the pack tool. Builds the optional packs of one edition from their collectors.
//
//   node web/build.mjs --packs --edition full|light|mini [--kind content,hd,opt,mp] [--out <folder>]
//   node web/tools/packs/build_packs.mjs (same flags)
//   node web/tools/packs/build_packs.mjs --info <pack file>       what is in a pack (header only)
//   node web/tools/packs/build_packs.mjs --verify <pack file>     every check the game makes, every file against its SHA-256
//
// For each kind it imports web/tools/packs/<kind>.mjs and calls `collect({ edition, cap })`, which returns
// [{ path, file }] or [{ path, bytes }] (best-value items first). A missing collector is skipped with a message. The tool
// then keeps items in that order while they fit under the kind's cap for the edition (pack_format.js PACK_CAPS: the one
// table), and writes web/dist/packs/<edition>/SBS-<Kind>-Pack-<Edition>.sbspk. Nothing is ever added to reach a size: an
// item that does not fit is left out and named; a pack's real size is reported as it is. A collector that returns nothing
// gives no pack (and says so).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PACK, PACK_KINDS, PACK_EDITIONS, PACK_INFO, packCap, packFileName, pathAllowed, editionWord } from '../../src/assets/pack_format.js';
import { writePack, openPack } from './packio.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, '..', '..');
const ROOT = path.dirname(WEB);
const HEADER_ROOM = (n) => 4096 + n * 160;      // the header's size, estimated generously (a file's entry is about 110 bytes)
const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;

function buildId() {
    try { return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || 'local'; } catch (e) { return 'local'; }
}
const sizeOf = (it) => (it.bytes ? it.bytes.length || it.bytes.byteLength : fs.statSync(it.file).size);

// Keeps items, in order, while the pack stays under the cap. Returns { keep, left: [{ path, bytes, why }] }.
export function fitUnderCap(items, cap) {
    const keep = [], left = [];
    let total = 0;
    const seen = new Set();
    for (const it of items) {
        if (!it || typeof it.path !== 'string' || !pathAllowed(it.path)) { left.push({ path: String(it && it.path), bytes: 0, why: 'not a name a pack may hold (data files only)' }); continue; }
        if (seen.has(it.path.toLowerCase())) { left.push({ path: it.path, bytes: 0, why: 'listed twice' }); continue; }
        const b = sizeOf(it);
        if (b < 1 || b > PACK.MAX_FILE) { left.push({ path: it.path, bytes: b, why: `size outside 1 byte to ${PACK.MAX_FILE / 1048576} MB` }); continue; }
        if (12 + HEADER_ROOM(keep.length + 1) + total + b > cap) { left.push({ path: it.path, bytes: b, why: 'does not fit under the cap' }); continue; }
        seen.add(it.path.toLowerCase());
        keep.push(it); total += b;
    }
    return { keep, left };
}

// Builds the packs. opts: { edition, kinds?, outDir?, build?, collectorsDir?, cap? (tests: a lower cap), log? }.
// Returns [{ kind, file?, size?, files?, skipped?, left }].
export async function buildPacks(opts) {
    const { edition } = opts;
    const log = opts.log || ((m) => console.log(m));
    if (!PACK_EDITIONS.includes(edition)) throw new Error(`--edition must be one of ${PACK_EDITIONS.join(', ')}`);
    const kinds = opts.kinds && opts.kinds.length ? opts.kinds : PACK_KINDS;
    for (const k of kinds) if (!PACK_KINDS.includes(k)) throw new Error(`unknown pack kind "${k}" (${PACK_KINDS.join(', ')})`);
    const outDir = opts.outDir || path.join(WEB, 'dist', 'packs', edition);
    const cdir = opts.collectorsDir || HERE;
    const build = opts.build || buildId();
    const out = [];
    for (const kind of kinds) {
        const cap = Math.min(packCap(edition, kind), opts.cap || Infinity);
        const cfile = path.join(cdir, `${kind}.mjs`);
        if (!fs.existsSync(cfile)) { log(`${PACK_INFO[kind].name} (${editionWord(edition)}): no collector (web/tools/packs/${kind}.mjs is not there yet): skipped`); out.push({ kind, skipped: 'no collector' }); continue; }
        const mod = await import(pathToFileURL(cfile).href);
        if (typeof mod.collect !== 'function') { log(`${PACK_INFO[kind].name} (${editionWord(edition)}): ${kind}.mjs has no collect(): skipped`); out.push({ kind, skipped: 'no collect()' }); continue; }
        let items;
        try { items = await mod.collect({ edition, cap }); } catch (e) { log(`${PACK_INFO[kind].name} (${editionWord(edition)}): the collector failed: ${e.message}: skipped`); out.push({ kind, skipped: `collector failed: ${e.message}` }); continue; }
        if (!Array.isArray(items) || !items.length) { log(`${PACK_INFO[kind].name} (${editionWord(edition)}): the collector found nothing to pack: no pack written`); out.push({ kind, skipped: 'nothing collected' }); continue; }
        const { keep, left } = fitUnderCap(items, cap);
        for (const l of left) log(`  left out: ${l.path}${l.bytes ? ` (${mb(l.bytes)})` : ''}: ${l.why}`);
        if (!keep.length) { out.push({ kind, skipped: 'nothing fits', left }); continue; }
        const file = path.join(outDir, packFileName(kind, edition));
        const title = typeof mod.TITLE === 'string' ? mod.TITLE.slice(0, 200) : undefined;
        const r = writePack(file, { kind, edition, build, title }, keep, { cap });
        log(`${PACK_INFO[kind].name} (${editionWord(edition)}): ${r.files} files, ${r.size} bytes (${mb(r.size)} of ${mb(cap)}, ${(100 * r.size / cap).toFixed(1)} %), id ${r.id} -> ${path.relative(process.cwd(), file)}`);
        out.push({ kind, file, size: r.size, files: r.files, id: r.id, cap, left });
    }
    return out;
}

// node web/tools/packs/build_packs.mjs ...
export async function cli(argv = process.argv.slice(2)) {
    const opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
    if (opt('--info') || opt('--verify')) {
        const f = opt('--info') || opt('--verify');
        const p = openPack(f);
        try {
            const h = p.header;
            console.log(`${PACK_INFO[h.kind].name}, ${editionWord(h.edition)} edition, made for round ${h.game}, build ${h.build}, id ${h.id}: ${p.index.files.length} files, ${p.size} bytes`);
            if (argv.includes('--verify')) { const v = p.verify(); console.log(v.ok ? 'every file passed its check' : `FAILED: ${v.error}`); if (!v.ok) process.exitCode = 1; }
        } finally { p.close(); }
        return;
    }
    const edition = opt('--edition');
    if (!edition) { console.error('usage: node web/build.mjs --packs --edition full|light|mini [--kind content,hd,opt,mp] [--out <folder>]'); process.exitCode = 2; return; }
    const kinds = (opt('--kind') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const r = await buildPacks({ edition, kinds, outDir: opt('--out') ? path.resolve(opt('--out')) : undefined });
    const made = r.filter((x) => x.file);
    console.log(`packs for ${editionWord(edition)}: ${made.length} written${r.length - made.length ? `, ${r.length - made.length} skipped (${r.filter((x) => !x.file).map((x) => `${x.kind}: ${x.skipped}`).join('; ')})` : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli().catch((e) => { console.error('packs: FAILED:', e.message); process.exit(1); });
