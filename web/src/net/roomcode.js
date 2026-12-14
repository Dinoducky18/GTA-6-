// Round 30 (multiplayer, owner's decision): short room codes with NO server of ours and NO account. A room code such
// as K7M-42Q is all the players share. Both games meet on free public WebTorrent "trackers" (net/tracker.js): the joiner
// leaves its invite there for the room, the host's game picks it up and leaves its answer, and the two games then
// connect straight to each other (WebRTC). The trackers only pass sealed envelopes along:
//
//   topic  the first 20 hex characters of SHA-256("sbs-room|<PROTO>|<code>"): where the two games meet; the code
//          itself is never sent
//   key    AES-GCM (256 bits) from the room code by PBKDF2 (SHA-256, 150,000 rounds, a salt of the game's own): every
//          invite and answer is sealed with it, the topic as extra data, so a tracker (or anyone else there) sees only
//          opaque bytes, and a sealed note for one room cannot be replayed into another
//   expiry each note carries the time it was sealed; one older than NOTE_TTL is ignored
//
// Honest limits: a room code has 30 bits; someone who watched a tracker and recorded a sealed note could try every
// code offline. What they would learn is a network address and a connection key for a session that is gone minutes
// later; they cannot join a session without its code (business rules 5.1 and 5.2). Uses the browser's own WebCrypto.

import { PROTO } from './protocol.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // no 0/O, 1/I/L
export const NOTE_TTL = 600000;                       // ms a sealed note stays good (10 min: two laptops' clocks may differ by a few)

export function makeRoomCode() {
    const b = crypto.getRandomValues(new Uint8Array(6));
    const s = Array.from(b, (x) => ABC[x % ABC.length]).join('');
    return `${s.slice(0, 3)}-${s.slice(3)}`;
}
// A room code as typed: 'K7M-42Q' or null
export function parseRoomCode(text) {
    const s = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length !== 6 || [...s].some((c) => !ABC.includes(c))) return null;
    return `${s.slice(0, 3)}-${s.slice(3)}`;
}

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '==='.slice((t.length + 3) % 4)); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

// The meeting place and the key of a room: { code, topic, key }
export async function roomKeys(code) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`sbs-room|${PROTO}|${code}`)));
    const topic = Array.from(h.slice(0, 10), (x) => x.toString(16).padStart(2, '0')).join('');
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`sbs-room-key|${PROTO}`), iterations: 150000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { code, topic, key };
}

// Seal a note { k: 'o' | 'a', c: an invite or answer code } for the room: a base64url string
export async function seal(room, note) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = enc.encode(JSON.stringify({ ...note, ts: Date.now() }));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(room.topic) }, room.key, body));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return b64(out);
}
// Open a sealed note: the note, or null (not for this room, tampered with, too old, or not a note at all)
export async function open(room, text) {
    try {
        if (typeof text !== 'string' || text.length > 8000) return null;
        const u = unb64(text);
        if (u.length < 30) return null;
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc.encode(room.topic) }, room.key, u.slice(12));
        const n = JSON.parse(dec.decode(pt));
        if (!n || (n.k !== 'o' && n.k !== 'a') || typeof n.c !== 'string' || n.c.length > 4000 || !Number.isFinite(n.ts)) return null;
        if (Math.abs(Date.now() - n.ts) > NOTE_TTL) return null;
        return n;
    } catch (e) { return null; }
}
