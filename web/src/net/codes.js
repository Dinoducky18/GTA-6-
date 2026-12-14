// Round 30 (multiplayer): the invite and answer codes. A WebRTC connection starts with each side's "session
// description" (SDP): a page of text saying how to reach it (its network candidates), its keys (ICE user name and
// password) and the fingerprint of its encryption certificate. That page is 500 to 900 characters. Here it is made
// short enough to paste in a chat or read off a screen (about 110 to 160 characters):
//
//   SBS<proto>-<I|A>-<base64url of the packed fields>      I: an invite (the host's offer), A: an answer
//   SBS<proto>-<i|a>-<base64url of the whole SDP, deflated>   the fallback, when the description has something the
//                                                            packed form cannot hold (it still works, it is longer)
//
// The packed form keeps what a data-channel-only connection between two Chromium browsers needs and writes the rest
// back from a fixed template (sdpFrom). PROTO travels in the code, so a code from another version of the game is
// refused at once with a clear message (decode() returns { error }).
//
// Nothing here touches the network: it only turns text into text.

import { PROTO } from './protocol.js';

const SETUPS = ['actpass', 'active', 'passive'];

// ---------------------------------------------------------------- bytes <-> base64url
function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64(s) {
    const t = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t + '==='.slice((t.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

// ---------------------------------------------------------------- reading an SDP
// The fields of a data-channel description, or null when it holds anything the packed form cannot carry.
export function sdpFields(sdp) {
    const lines = String(sdp).split(/\r?\n/);
    const f = { ufrag: '', pwd: '', fp: null, setup: '', cands: [], mlines: 0 };
    for (const l of lines) {
        if (l.startsWith('m=')) { f.mlines++; if (!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel/.test(l)) return null; }
        else if (l.startsWith('a=ice-ufrag:')) f.ufrag = l.slice(12).trim();
        else if (l.startsWith('a=ice-pwd:')) f.pwd = l.slice(10).trim();
        else if (l.startsWith('a=fingerprint:')) {
            const m = /^a=fingerprint:sha-256 ((?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})$/.exec(l.trim());
            if (!m) return null;
            f.fp = m[1].split(':').map((h) => parseInt(h, 16));
        } else if (l.startsWith('a=setup:')) f.setup = l.slice(8).trim();
        else if (l.startsWith('a=candidate:')) {
            const c = cand(l);
            if (c) f.cands.push(c);
        }
    }
    if (f.mlines !== 1 || !f.ufrag || !f.pwd || !f.fp || SETUPS.indexOf(f.setup) < 0) return null;
    if (f.ufrag.length > 255 || f.pwd.length > 255 || !/^[\x21-\x7e]+$/.test(f.ufrag + f.pwd)) return null;
    // (the same address twice, from two network adapters, is kept once; at most 8 candidates)
    const seen = new Set();
    f.cands = f.cands.filter((c) => { const k = `${c.kind}|${c.addr}|${c.port}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
    return f;
}
// One candidate line: { kind: 0 host IPv4, 1 host mDNS name, 2 server-reflexive IPv4 (from STUN), 3 host IPv6, addr, port }
// UDP only (a data channel between two browsers uses UDP; TCP candidates are left out).
function cand(line) {
    const p = line.slice(12).trim().split(/\s+/);
    if (p.length < 8 || p[2].toLowerCase() !== 'udp' || p[6] !== 'typ') return null;
    const addr = p[4], port = Number(p[5]), typ = p[7];
    if (!(port > 0 && port < 65536)) return null;
    if (typ === 'host') {
        if (/^\d+\.\d+\.\d+\.\d+$/.test(addr)) return { kind: 0, addr, port };
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.local$/i.test(addr)) return { kind: 1, addr: addr.toLowerCase(), port };
        if (/^[0-9a-f:]+$/i.test(addr) && addr.includes(':')) return { kind: 3, addr, port };
        return null;
    }
    if (typ === 'srflx' && /^\d+\.\d+\.\d+\.\d+$/.test(addr)) return { kind: 2, addr, port };
    return null;
}
function ipv6Bytes(a) {
    const [head, tail] = a.split('::');
    const h = head ? head.split(':') : [], t = tail !== undefined ? (tail ? tail.split(':') : []) : null;
    const parts = t === null ? h : [...h, ...Array(8 - h.length - t.length).fill('0'), ...t];
    if (parts.length !== 8) return null;
    const out = [];
    for (const x of parts) { const v = parseInt(x || '0', 16); if (!(v >= 0 && v <= 0xffff)) return null; out.push(v >> 8, v & 255); }
    return out;
}
function ipv6Text(b) {
    const g = [];
    for (let i = 0; i < 16; i += 2) g.push(((b[i] << 8) | b[i + 1]).toString(16));
    return g.join(':');
}

// ---------------------------------------------------------------- packing
function pack(kind, f) {
    const out = [PROTO & 255, (kind === 'answer' ? 1 : 0) | (SETUPS.indexOf(f.setup) << 2)];
    const text = (s) => { out.push(s.length); for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
    text(f.ufrag); text(f.pwd);
    out.push(...f.fp);
    const cs = [];
    let n = 0;
    for (const c of f.cands) {
        let body = null;
        if (c.kind === 0 || c.kind === 2) body = c.addr.split('.').map(Number);
        else if (c.kind === 1) body = c.addr.slice(0, 36).replace(/-/g, '').match(/../g).map((h) => parseInt(h, 16));
        else if (c.kind === 3) body = ipv6Bytes(c.addr);
        if (!body) continue;
        cs.push(c.kind, ...body, c.port >> 8, c.port & 255);
        n++;
    }
    out.push(n, ...cs);
    return Uint8Array.from(out);
}
function unpack(bytes) {
    let i = 0;
    const need = (n) => { if (i + n > bytes.length) throw new Error('short'); };
    need(2);
    const proto = bytes[i++], b1 = bytes[i++];
    const kind = (b1 & 1) ? 'answer' : 'offer', setup = SETUPS[(b1 >> 2) & 3];
    if (!setup) throw new Error('setup');
    const text = () => { need(1); const n = bytes[i++]; need(n); let s = ''; for (let k = 0; k < n; k++) s += String.fromCharCode(bytes[i++]); return s; };
    const ufrag = text(), pwd = text();
    need(32);
    const fp = Array.from(bytes.slice(i, i + 32)); i += 32;
    need(1);
    const n = bytes[i++], cands = [];
    for (let c = 0; c < n; c++) {
        need(1);
        const k = bytes[i++];
        if (k === 0 || k === 2) { need(6); cands.push({ kind: k, addr: `${bytes[i]}.${bytes[i + 1]}.${bytes[i + 2]}.${bytes[i + 3]}`, port: (bytes[i + 4] << 8) | bytes[i + 5] }); i += 6; }
        else if (k === 1 || k === 3) {
            need(18);
            const b = bytes.slice(i, i + 16);
            let addr;
            if (k === 1) { const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); addr = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`; }
            else addr = ipv6Text(b);
            cands.push({ kind: k, addr, port: (bytes[i + 16] << 8) | bytes[i + 17] }); i += 18;
        } else throw new Error('candidate');
    }
    if (i !== bytes.length) throw new Error('long');
    if (!/^[\x21-\x7e]+$/.test(ufrag + pwd)) throw new Error('keys');
    return { proto, kind, f: { ufrag, pwd, fp, setup, cands } };
}

// The SDP written back from the packed fields (Chromium's own layout for a data channel).
export function sdpFrom(f) {
    const L = ['v=0', `o=- ${Math.floor(Math.random() * 1e15)} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0'];
    f.cands.forEach((c, n) => {
        const pri = (c.kind === 2 ? 1677729535 : 2122260223) - n * 256;
        const typ = c.kind === 2 ? `srflx raddr 0.0.0.0 rport 0` : 'host';
        L.push(`a=candidate:${1000 + n} 1 udp ${pri} ${c.addr} ${c.port} typ ${typ} generation 0`);
    });
    L.push(`a=ice-ufrag:${f.ufrag}`, `a=ice-pwd:${f.pwd}`, 'a=ice-options:trickle',
        `a=fingerprint:sha-256 ${f.fp.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':')}`,
        `a=setup:${f.setup}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144');
    return L.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- the fallback: the whole SDP, deflated
async function deflate(text) {
    const bytes = new TextEncoder().encode(text);
    if (typeof CompressionStream === 'undefined') return { bytes, z: false };
    const cs = new CompressionStream('deflate-raw');
    const out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
    return { bytes: out, z: true };
}
async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    return new TextDecoder().decode(await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer());
}

// ---------------------------------------------------------------- the codes
// kind 'offer' (an invite) or 'answer'; sdp: the local description once its candidates are gathered.
export async function encode(kind, sdp) {
    const f = sdpFields(sdp);
    const letter = kind === 'answer' ? 'A' : 'I';
    if (f) return `SBS${PROTO}-${letter}-${b64(pack(kind, f))}`;
    const d = await deflate(sdp);
    return `SBS${PROTO}-${letter.toLowerCase()}${d.z ? 'z' : ''}-${b64(d.bytes)}`;
}

// A pasted code: { kind, sdp } or { error: 'plain words for the player', why: 'bad' | 'version' | 'kind' }.
// expect: 'offer' (the Join box) or 'answer' (the host's box).
export async function decode(text, expect) {
    const s = String(text || '').replace(/\s+/g, '');
    const m = /^SBS(\d+)-([IAia])(z?)-([A-Za-z0-9_-]+)$/.exec(s);
    if (!m) return { why: 'bad', error: 'That is not an SBS invite code. Copy the whole code (it starts with SBS) and try again.' };
    const proto = Number(m[1]);
    if (proto !== PROTO) return { why: 'version', proto, error: `This code is from SBS multiplayer version ${proto}; this game has version ${PROTO}. Both players need the same version: update the older game.` };
    const kind = m[2].toUpperCase() === 'A' ? 'answer' : 'offer';
    if (expect && kind !== expect) return { why: 'kind', error: kind === 'answer' ? 'This is an answer code: paste it on the host\'s screen, under "Paste the answer code".' : 'This is an invite code: paste it in Join, on the other game.' };
    try {
        const bytes = unb64(m[4]);
        if (m[2] === 'I' || m[2] === 'A') {
            const u = unpack(bytes);
            if (u.proto !== PROTO || u.kind !== kind) throw new Error('mixed');
            return { kind, sdp: sdpFrom(u.f) };
        }
        const sdp = m[3] ? await inflate(bytes) : new TextDecoder().decode(bytes);
        if (!/^v=0\r?\n/.test(sdp) || sdp.length > 20000) throw new Error('sdp');
        return { kind, sdp };
    } catch (e) {
        return { why: 'bad', error: 'That code is not complete or has a mistake in it. Copy the whole code again and paste it here.' };
    }
}
