// The music-file tag reader (web/src/audio/tags.js) against files built here byte by byte:
// ID3v2.3 (Latin-1), ID3v2.4 (UTF-8 and UTF-16), ID3v2.2, ID3v1, MP4 (moov > udta > meta >
// ilst), FLAC Vorbis comments, a file with no tags (the file's name), and rubbish.
//
//   node web/test/tags.test.mjs
import { readTags, fromName } from '../src/audio/tags.js';

let failed = 0, n = 0;
const check = (ok, what) => { n++; if (!ok) { failed++; console.error(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const bytes = (...parts) => { const out = []; for (const p of parts) { if (typeof p === 'string') for (const c of p) out.push(c.charCodeAt(0) & 255); else out.push(...p); } return Uint8Array.from(out); };
const be32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const ss = (v) => [(v >> 21) & 127, (v >> 14) & 127, (v >> 7) & 127, v & 127];
const enc8 = (s) => Array.from(new TextEncoder().encode(s));
const enc16 = (s) => { const o = [0xff, 0xfe]; for (const c of s) { const k = c.charCodeAt(0); o.push(k & 255, k >> 8); } return o; };

function id3(ver, frames) {
    const body = [];
    for (const [id, data] of frames) {
        if (ver === 2) body.push(...bytes(id), (data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255, ...data);
        else body.push(...bytes(id), ...(ver === 4 ? ss(data.length) : be32(data.length)), 0, 0, ...data);
    }
    body.push(...new Array(32).fill(0));                       // padding
    return bytes('ID3', [ver, 0, 0], ss(body.length), body, new Array(400).fill(0x55));
}
// 2.3, Latin-1
let t = readTags(id3(3, [['TIT2', [0, ...bytes('Harbour Lights')]], ['TPE1', [0, ...bytes('The Test Band')]]]), 'x.mp3');
check(t.title === 'Harbour Lights' && t.artist === 'The Test Band' && t.from === 'id3v2', `ID3v2.3 Latin-1: ${JSON.stringify(t)}`);
// 2.4, UTF-8 and a syncsafe size
t = readTags(id3(4, [['TPE1', [3, ...enc8('Zoë & Café')]], ['TIT2', [3, ...enc8('Smörgås')]]]), 'x.mp3');
check(t.title === 'Smörgås' && t.artist === 'Zoë & Café', `ID3v2.4 UTF-8: ${JSON.stringify(t)}`);
// 2.3, UTF-16 with a byte-order mark
t = readTags(id3(3, [['TIT2', [1, ...enc16('Night Drive'), 0, 0]], ['TPE1', [1, ...enc16('DJ Example'), 0, 0]]]), 'x.mp3');
check(t.title === 'Night Drive' && t.artist === 'DJ Example', `ID3v2.3 UTF-16: ${JSON.stringify(t)}`);
// 2.2: three-letter frames
t = readTags(id3(2, [['TT2', [0, ...bytes('Old Tag')]], ['TP1', [0, ...bytes('Old Artist')]]]), 'x.mp3');
check(t.title === 'Old Tag' && t.artist === 'Old Artist', `ID3v2.2: ${JSON.stringify(t)}`);
// only the title: the artist from the name
t = readTags(id3(3, [['TIT2', [0, ...bytes('Just a Title')]]]), 'Some Artist - whatever.mp3');
check(t.title === 'Just a Title' && t.artist === 'Some Artist', `ID3v2 title only, artist from the name: ${JSON.stringify(t)}`);
// ID3v1 at the end
const pad = (s, l) => { const a = bytes(s); const o = new Array(l).fill(0); for (let i = 0; i < Math.min(l, a.length); i++) o[i] = a[i]; return o; };
t = readTags(bytes(new Array(3000).fill(0xff), 'TAG', pad('Tail Title', 30), pad('Tail Artist', 30), new Array(65).fill(0)), 'y.mp3');
check(t.title === 'Tail Title' && t.artist === 'Tail Artist' && t.from === 'id3v1', `ID3v1: ${JSON.stringify(t)}`);
// MP4
const atom = (type, ...kids) => { const body = [].concat(...kids); return [...be32(body.length + 8), ...bytes(type), ...body]; };
const item = (type, s) => atom(type, atom('data', [0, 0, 0, 1, 0, 0, 0, 0], enc8(s)));
const mp4 = Uint8Array.from([...atom('ftyp', bytes('M4A '), [0, 0, 0, 0]), ...atom('mdat', new Array(500).fill(7)),
    ...atom('moov', atom('mvhd', new Array(100).fill(0)), atom('udta', atom('meta', [0, 0, 0, 0], atom('hdlr', new Array(25).fill(0)), atom('ilst', item('\xa9nam', 'Coastal Song'), item('\xa9ART', 'Four Friends')))))]);
t = readTags(mp4, 'z.m4a');
check(t.title === 'Coastal Song' && t.artist === 'Four Friends' && t.from === 'mp4', `MP4: ${JSON.stringify(t)}`);
// FLAC
const le = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const vc = (...kv) => { const o = [...le(4), ...bytes('test'), ...le(kv.length)]; for (const s of kv) { const e = enc8(s); o.push(...le(e.length), ...e); } return o; };
const com = vc('ARTIST=Flac Person', 'title=Lossless Tune');
const flac = bytes('fLaC', [0, 0, 0, 34], new Array(34).fill(0), [0x84, (com.length >> 16) & 255, (com.length >> 8) & 255, com.length & 255], com);
t = readTags(flac, 'w.flac');
check(t.title === 'Lossless Tune' && t.artist === 'Flac Person' && t.from === 'vorbis', `FLAC: ${JSON.stringify(t)}`);
// WAV: LIST INFO, and an "id3 " chunk
const le16 = (v) => [v & 255, (v >> 8) & 255];
const sub = (id, str) => { const e = [...enc8(str), 0]; if (e.length & 1) e.push(0); return [...bytes(id), ...le(e.length), ...e]; };
const info = [...bytes('INFO'), ...sub('INAM', 'Wave Title'), ...sub('IART', 'Wave Artist')];
const fmt = [...bytes('fmt '), ...le(16), ...le16(1), ...le16(1), ...le(8000), ...le(16000), ...le16(2), ...le16(16)];
const dat = [...bytes('data'), ...le(100), ...new Array(100).fill(0)];
const riffOf = (...chunks) => { const body = [...bytes('WAVE'), ...[].concat(...chunks)]; return Uint8Array.from([...bytes('RIFF'), ...le(body.length), ...body]); };
t = readTags(riffOf(fmt, dat, [...bytes('LIST'), ...le(info.length), ...info]), 'w.wav');
check(t.title === 'Wave Title' && t.artist === 'Wave Artist' && t.from === 'riff', `WAV LIST INFO: ${JSON.stringify(t)}`);
const tag = Array.from(id3(3, [['TIT2', [0, ...bytes('Chunk Title')]], ['TPE1', [0, ...bytes('Chunk Artist')]]]).slice(0, 80));
t = readTags(riffOf(fmt, dat, [...bytes('id3 '), ...le(tag.length), ...tag]), 'w.wav');
check(t.title === 'Chunk Title' && t.artist === 'Chunk Artist', `WAV "id3 " chunk: ${JSON.stringify(t)}`);
// no tags: the name
t = readTags(new Uint8Array(1000), '03 - Artist Name - Song Name.wav');
check(t.title === 'Song Name' && t.artist === 'Artist Name' && t.from === 'name', `no tags, "03 - Artist Name - Song Name.wav": ${JSON.stringify(t)}`);
t = readTags(new Uint8Array(0), 'tone_440.wav');
check(t.title === 'tone 440' && t.artist === '', `no tags, a plain name: ${JSON.stringify(t)}`);
// rubbish: a header that claims to be huge, frames with impossible sizes
t = readTags(bytes('ID3', [3, 0, 0], [127, 127, 127, 127], 'TIT2', [255, 255, 255, 255, 0, 0], 'zzz'), 'Bad - File.mp3');
check(t.title === 'File' && t.artist === 'Bad', `a broken ID3 header falls back to the name: ${JSON.stringify(t)}`);
t = readTags(bytes([0, 0, 0, 8], 'ftyp', [0, 0, 0, 0], [0, 0, 0, 3]), 'odd.m4a');
check(t.title === 'odd', `a broken MP4 falls back to the name: ${JSON.stringify(t)}`);
check(fromName('track.mp3').title === 'track', 'fromName keeps a plain name');

console.log(`\n${n - failed} of ${n} checks passed`);
process.exit(failed ? 1 : 0);
