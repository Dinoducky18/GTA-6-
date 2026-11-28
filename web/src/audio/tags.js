// The title and artist written inside a music file, read by a small parser of our own
// (no library): ID3v2.2, 2.3 and 2.4 (MP3), ID3v1 (the last 128 bytes of an old MP3),
// MP4 / M4A atoms (moov > udta > meta > ilst: the "nam" and "ART" items), FLAC and Ogg
// Vorbis comments (TITLE=, ARTIST=), WAV (RIFF LIST INFO: INAM, IART; or an "id3 " chunk). Whatever is not found comes from the file's name:
// "Artist - Title.mp3", else the name itself as the title.
//
//   readTags(bytes: Uint8Array, fileName) -> { title, artist, from: 'id3v2' | 'id3v1' | 'mp4' | 'vorbis' | 'riff' | 'name' }
//
// Only the beginning and the end of a file are needed (mymusic.js hands over at most the
// first and last few megabytes); nothing here touches the network or the page.

const latin1 = (b, s, e) => { let o = ''; for (let i = s; i < e; i++) o += String.fromCharCode(b[i]); return o; };
const utf8 = (b, s, e) => { try { return new TextDecoder('utf-8').decode(b.subarray(s, e)); } catch (x) { return latin1(b, s, e); } };
function utf16(b, s, e, be) {
    let o = '';
    for (let i = s; i + 1 < e; i += 2) {
        const c = be ? (b[i] << 8) | b[i + 1] : b[i] | (b[i + 1] << 8);
        if (c === 0) break;
        o += String.fromCharCode(c);
    }
    return o;
}
const clean = (s) => String(s || '').replace(/\0+$/g, '').replace(/[\0-\x1f]/g, ' ').trim().slice(0, 120);
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const syncsafe = (b, i) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);

// An ID3 text frame's body: an encoding byte, then the text.
function id3Text(b, s, e) {
    if (e <= s) return '';
    const enc = b[s];
    if (enc === 0) return clean(latin1(b, s + 1, e));
    if (enc === 3) return clean(utf8(b, s + 1, e));
    if (enc === 1) {                       // UTF-16 with a byte-order mark
        const be = b[s + 1] === 0xfe && b[s + 2] === 0xff, bom = (b[s + 1] === 0xff && b[s + 2] === 0xfe) || be;
        return clean(utf16(b, s + (bom ? 3 : 1), e, be));
    }
    if (enc === 2) return clean(utf16(b, s + 1, e, true));
    return clean(latin1(b, s + 1, e));
}

function readId3v2(b) {
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;   // "ID3"
    const ver = b[3], flags = b[5], size = syncsafe(b, 6), end = Math.min(b.length, 10 + size);
    let p = 10;
    if (flags & 0x40 && ver >= 3) p += ver === 4 ? syncsafe(b, 10) : u32(b, 10) + 4;   // an extended header
    const out = {};
    const want = ver === 2 ? { TT2: 'title', TP1: 'artist' } : { TIT2: 'title', TPE1: 'artist' };
    const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
    for (let guard = 0; p + hdr <= end && guard < 2000; guard++) {
        if (b[p] === 0) break;                                       // the padding
        const id = latin1(b, p, p + idLen);
        let len;
        if (ver === 2) len = (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5];
        else if (ver === 4) len = syncsafe(b, p + 4);
        else len = u32(b, p + 4);
        if (!(len > 0) || p + hdr + len > end + 1) break;
        if (want[id] && !out[want[id]]) out[want[id]] = id3Text(b, p + hdr, Math.min(end, p + hdr + len));
        p += hdr + len;
    }
    return out.title || out.artist ? out : null;
}

function readId3v1(b) {
    const n = b.length;
    if (n < 128) return null;
    const s = n - 128;
    if (b[s] !== 0x54 || b[s + 1] !== 0x41 || b[s + 2] !== 0x47) return null;          // "TAG"
    const title = clean(latin1(b, s + 3, s + 33)), artist = clean(latin1(b, s + 33, s + 63));
    return title || artist ? { title, artist } : null;
}

// MP4: walk the atoms down to ilst. Each item (\xa9nam, \xa9ART, aART) holds a "data" atom:
// 8 bytes of type and locale, then the text in UTF-8.
function readMp4(b) {
    if (b.length < 12 || latin1(b, 4, 8) !== 'ftyp') return null;
    const out = {};
    const walk = (s, e, depth) => {
        let p = s;
        for (let guard = 0; p + 8 <= e && guard < 4000; guard++) {
            let len = u32(b, p);
            const type = latin1(b, p + 4, p + 8);
            let hdr = 8;
            if (len === 1 && p + 16 <= e) { len = u32(b, p + 12) + u32(b, p + 8) * 4294967296; hdr = 16; }
            else if (len === 0) len = e - p;
            if (len < hdr) return;
            const end = Math.min(e, p + len);
            if (type === 'moov' || type === 'udta' || type === 'ilst' || type === 'trak') walk(p + hdr, end, depth + 1);
            else if (type === 'meta') walk(p + hdr + 4, end, depth + 1);              // (a full atom: four bytes of version and flags)
            else if (depth > 0 && (type === '\xa9nam' || type === '\xa9ART' || type === 'aART')) {
                const q = p + hdr;
                if (q + 16 <= end && latin1(b, q + 4, q + 8) === 'data') {
                    const dl = Math.min(end, q + u32(b, q));
                    const v = clean(utf8(b, q + 16, dl));
                    if (type === '\xa9nam' && !out.title) out.title = v;
                    if (type === '\xa9ART' && !out.artist) out.artist = v;
                    if (type === 'aART' && !out.artist) out.artist = v;
                }
            }
            p += len;
        }
    };
    walk(0, b.length, 0);
    return out.title || out.artist ? out : null;
}

// Vorbis comments (FLAC's VORBIS_COMMENT block, Ogg Vorbis and Opus headers): little-endian
// lengths, "KEY=value" in UTF-8. Found by looking for the vendor string's block.
function readVorbis(b) {
    const isFlac = b.length > 4 && latin1(b, 0, 4) === 'fLaC', isOgg = b.length > 4 && latin1(b, 0, 4) === 'OggS';
    if (!isFlac && !isOgg) return null;
    const le = (i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | ((b[i + 3] << 24) >>> 0);
    const parse = (p, e) => {
        const out = {};
        const vlen = le(p); p += 4 + vlen;
        if (p + 4 > e) return out;
        const n = Math.min(le(p), 500); p += 4;
        for (let k = 0; k < n && p + 4 <= e; k++) {
            const l = le(p); p += 4;
            if (l < 0 || p + l > e) break;
            const s = utf8(b, p, p + l), i = s.indexOf('=');
            if (i > 0) {
                const key = s.slice(0, i).toUpperCase(), v = clean(s.slice(i + 1));
                if (key === 'TITLE' && !out.title) out.title = v;
                if (key === 'ARTIST' && !out.artist) out.artist = v;
            }
            p += l;
        }
        return out;
    };
    if (isFlac) {
        let p = 4;
        for (let guard = 0; p + 4 <= b.length && guard < 64; guard++) {
            const last = b[p] & 0x80, type = b[p] & 0x7f, len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
            if (type === 4) { const o = parse(p + 4, Math.min(b.length, p + 4 + len)); return o.title || o.artist ? o : null; }
            p += 4 + len;
            if (last) break;
        }
        return null;
    }
    // Ogg: the comment header begins "\x03vorbis" or "OpusTags"
    for (let i = 0; i + 8 < Math.min(b.length, 1 << 20); i++) {
        if ((b[i] === 3 && latin1(b, i + 1, i + 7) === 'vorbis') || latin1(b, i, i + 8) === 'OpusTags') {
            const o = parse(i + (b[i] === 3 ? 7 : 8), b.length);
            return o.title || o.artist ? o : null;
        }
    }
    return null;
}

// WAV: RIFF chunks; LIST/INFO holds INAM (title) and IART (artist), an "id3 " chunk an ID3v2 tag.
function readRiff(b) {
    if (b.length < 12 || latin1(b, 0, 4) !== 'RIFF' || latin1(b, 8, 12) !== 'WAVE') return null;
    const le = (i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | ((b[i + 3] << 24) >>> 0);
    const out = {};
    let p = 12;
    for (let guard = 0; p + 8 <= b.length && guard < 1000; guard++) {
        const id = latin1(b, p, p + 4), len = le(p + 4), s = p + 8, e = Math.min(b.length, s + len);
        if (id === 'LIST' && latin1(b, s, s + 4) === 'INFO') {
            let q = s + 4;
            while (q + 8 <= e) {
                const sid = latin1(b, q, q + 4), sl = le(q + 4), v = clean(utf8(b, q + 8, Math.min(e, q + 8 + sl)));
                if (sid === 'INAM' && !out.title) out.title = v;
                if (sid === 'IART' && !out.artist) out.artist = v;
                q += 8 + sl + (sl & 1);
            }
        } else if (id === 'id3 ' || id === 'ID3 ') {
            const t = readId3v2(b.subarray(s, e));
            if (t) { if (t.title) out.title = t.title; if (t.artist) out.artist = t.artist; }
        }
        p = s + len + (len & 1);
    }
    return out.title || out.artist ? out : null;
}

// "Artist - Title.mp3" -> both; "01 Title.mp3" -> the title without the track number.
export function fromName(name) {
    let s = String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
    s = s.replace(/^\d{1,3}[\s.-]+/, '');
    const m = /^(.+?)\s+[-–]\s+(.+)$/.exec(s);
    if (m) return { artist: clean(m[1]), title: clean(m[2]) };
    return { artist: '', title: clean(s) || 'Untitled' };
}

export function readTags(bytes, fileName) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    let t = null, from = 'name';
    try {
        if ((t = readId3v2(b))) from = 'id3v2';
        else if ((t = readMp4(b))) from = 'mp4';
        else if ((t = readVorbis(b))) from = 'vorbis';
        else if ((t = readRiff(b))) from = 'riff';
        else if ((t = readId3v1(b))) from = 'id3v1';
    } catch (e) { t = null; from = 'name'; }
    const n = fromName(fileName);
    if (!t) return { title: n.title, artist: n.artist, from: 'name' };
    return { title: t.title || n.title, artist: t.artist || n.artist, from };
}
