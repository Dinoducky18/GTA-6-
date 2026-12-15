// Round 31: writing and reading the pack container (src/assets/pack_format.js) in node, for the pack tool and the tests.
// Streamed both ways: a file going into a pack is hashed and copied in 1 MB pieces, and a reader reads one listed file at
// its offset. Neither ever holds a whole 395 MB pack in memory.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PACK, makeHeader, checkHeader, headerLength, packLayout, packCap, pathAllowed, checkContent, packError } from '../../src/assets/pack_format.js';

const CHUNK = 1048576;
const asBuf = (x) => (Buffer.isBuffer(x) ? x : ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : Buffer.from(x));
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// Hash and size of one item: { path, file } (a file on disk) or { path, bytes } (Buffer/Uint8Array).
function measure(it) {
    if (it.bytes) { const b = asBuf(it.bytes); return { size: b.length, sha256: sha256(b), head: b.subarray(0, 64), whole: b }; }
    const fd = fs.openSync(it.file, 'r');
    try {
        const h = crypto.createHash('sha256'), buf = Buffer.alloc(CHUNK);
        let at = 0, n, head = null, whole = null;
        const size = fs.fstatSync(fd).size;
        while ((n = fs.readSync(fd, buf, 0, CHUNK, at)) > 0) { if (!head) head = Buffer.from(buf.subarray(0, Math.min(n, 64))); h.update(buf.subarray(0, n)); at += n; }
        // (JSON and text files are small: checked whole; the others by their first bytes)
        if (/\.(json|txt|md|csv)$/i.test(it.path) && size <= 16 * 1048576) whole = fs.readFileSync(it.file);
        return { size, sha256: h.digest('hex'), head: head || Buffer.alloc(0), whole };
    } finally { fs.closeSync(fd); }
}

// The header a list of items would get, and its size in bytes (without writing anything).
export function planPack(meta, items) {
    const files = [];
    for (const it of items) {
        if (!pathAllowed(it.path)) throw packError(`${it.path}: not a name a pack may hold`);
        const m = measure(it);
        checkContent(it.path, m.whole || m.head);
        files.push({ path: it.path, bytes: m.size, sha256: m.sha256 });
    }
    const index = { bytes: files.reduce((n, f) => n + f.bytes, 0), files };
    const indexHash = sha256(Buffer.from(JSON.stringify(index), 'utf8'));
    const header = makeHeader(meta, index, indexHash);
    const hbuf = Buffer.from(JSON.stringify(header), 'utf8');
    return { header, hbuf, size: 12 + hbuf.length + index.bytes };
}

// Writes a pack. meta: { kind, edition, build?, title?, game? }; items: [{ path, file } | { path, bytes }] in the order
// they are to be stored. Refuses (throws) anything the game would refuse, including a pack over its cap
// (opts.cap only lowers it: the tests' small caps). Returns { id, size, files, bytes, header }.
export function writePack(outFile, meta, items, opts = {}) {
    const plan = planPack(meta, items);
    const { header, hbuf, size } = plan;
    checkHeader(header, header.indexHash, { kind: meta.kind, edition: meta.edition }, size, hbuf.length);
    const cap = Math.min(packCap(meta.edition, meta.kind), opts.cap || Infinity);
    if (size > cap) throw packError(`the pack would be ${size} bytes, over the cap of ${cap}`, 'cap');
    const head = Buffer.alloc(12);
    head.write(PACK.MAGIC, 0, 'latin1');
    head.writeUInt32LE(hbuf.length, 8);
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    const tmp = `${outFile}.part`;
    const fd = fs.openSync(tmp, 'w');
    try {
        fs.writeSync(fd, head); fs.writeSync(fd, hbuf);
        const buf = Buffer.alloc(CHUNK);
        items.forEach((it, i) => {
            const want = header.index.files[i];
            if (it.bytes) { fs.writeSync(fd, asBuf(it.bytes)); return; }
            const src = fs.openSync(it.file, 'r');
            try {
                const h = crypto.createHash('sha256');
                let at = 0, n;
                while ((n = fs.readSync(src, buf, 0, CHUNK, at)) > 0) { h.update(buf.subarray(0, n)); fs.writeSync(fd, buf, 0, n); at += n; }
                if (at !== want.bytes || h.digest('hex') !== want.sha256) throw packError(`${it.file} changed while the pack was written`);
            } finally { fs.closeSync(src); }
        });
    } catch (e) { fs.closeSync(fd); fs.rmSync(tmp, { force: true }); throw e; }
    fs.closeSync(fd);
    fs.renameSync(tmp, outFile);
    return { id: header.id, size, files: header.index.files.length, bytes: header.index.bytes, header: hbuf.length };
}

// Opens a pack file and checks its header (no listed file is read). want: { kind, edition } (optional).
// Returns { header, index, size, layout, read(path) -> Buffer (checked), verify() -> { ok, error? }, close() }.
export function openPack(file, want = {}) {
    const fd = fs.openSync(file, 'r');
    try {
        const size = fs.fstatSync(fd).size;
        const head = Buffer.alloc(12);
        fs.readSync(fd, head, 0, 12, 0);
        const n = headerLength(head, size);
        const raw = Buffer.alloc(n);
        fs.readSync(fd, raw, 0, n, 12);
        let header;
        try { header = JSON.parse(raw.toString('utf8')); } catch (e) { throw packError('the header cannot be read'); }
        const ixHash = header && header.index ? sha256(Buffer.from(JSON.stringify(header.index), 'utf8')) : '';
        const index = checkHeader(header, ixHash, want, size, n);
        const layout = packLayout(index, n);
        const read = (p) => {
            const e = layout.get(p);
            if (!e) throw packError(`${String(p).slice(0, 120)} is not in this pack`, 'unlisted');
            const b = Buffer.alloc(e.bytes);
            if (fs.readSync(fd, b, 0, e.bytes, e.offset) !== e.bytes) throw packError(`file ${p}: cut short`);
            if (sha256(b) !== e.sha256) throw packError(`file ${p} does not match its hash (the pack is damaged or was changed)`, 'hash');
            return b;
        };
        const verify = () => {
            const buf = Buffer.alloc(CHUNK);
            try {
                for (const [p, e] of layout) {
                    const h = crypto.createHash('sha256');
                    let done = 0, first = null;
                    while (done < e.bytes) {
                        const k = Math.min(CHUNK, e.bytes - done);
                        if (fs.readSync(fd, buf, 0, k, e.offset + done) !== k) throw packError(`file ${p}: cut short`);
                        if (!first) first = Buffer.from(buf.subarray(0, Math.min(k, 64)));
                        h.update(buf.subarray(0, k)); done += k;
                    }
                    if (h.digest('hex') !== e.sha256) throw packError(`file ${p} does not match its hash (the pack is damaged or was changed)`, 'hash');
                    checkContent(p, /\.(json|txt|md|csv)$/i.test(p) ? read(p) : first);
                }
                return { ok: true };
            } catch (e) { return { ok: false, error: e.message, code: e.code }; }
        };
        return { header, index, size, layout, read, verify, close: () => fs.closeSync(fd) };
    } catch (e) { fs.closeSync(fd); throw e; }
}
