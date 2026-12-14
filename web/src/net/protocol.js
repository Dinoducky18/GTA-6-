// Round 30 (multiplayer): the messages two copies of the game send each other, the same in every edition
// (Mini, Light, Full, HD and the Windows app). docs/reports/DESIGN-sbs-r30-multiplayer.md describes the design.
//
// PROTO is the version of this message format. Two games with different PROTO values refuse to play together and
// say which version each has. Raise it whenever a message below changes shape.
//
// Two data channels per connection (net/peer.js):
//   'r'  reliable and ordered: hello, welcome, refuse, join, leave, kick, car, ev, ride, world, bye
//   'u'  fast: may drop or arrive out of order: the 's' state of a player, many times a second
//
// Every message is JSON. Nothing in a message is ever run as code, and every message is checked here on arrival
// (check()): an unknown type, a wrong shape, a number that is not finite or is off the map, or a string too long is
// dropped. Text a person typed is never sent: the nickname is filtered (cleanNick) and quick messages travel as
// numbers that each game turns into its own words (QUICK).

export const PROTO = 1;
export const MAX_PLAYERS = 8;            // the host and up to seven joiners (business rule 5.2)
export const MAX_BYTES = 16384;          // a bigger message is dropped
export const MAX_RATE = 60;              // messages a second from one connection; more are dropped
export const MAP_LIMIT = 60000;          // metres from the origin: positions further out are refused

// Preset quick messages (business rule 5.3): sent as their number only.
export const QUICK = ['Follow me!', 'Wait here', 'Nice driving!', 'Race you!', "Let's go", 'Thanks!', 'On my way', 'Help!'];
// Emotes, sent as their number: [name shown, the clip played on the figure, kind: 'upper' (arms) or 'body', seconds]
export const EMOTES = [['Wave', 'wave', 'upper', 2.2], ['Dance', 'danceStep', 'body', 5], ['Cheer', 'handsup', 'upper', 1.8]];
// Players' colours, by slot (the host is slot 0): their shirt and name tag
export const COLOURS = [0x00abeb, 0xffc837, 0xe8413c, 0x3ccf6e, 0xb25ce0, 0xff8a1f, 0xf2f2f2, 0x29d6c8];

// Words a nickname may not contain (a short list, checked on both ends; business rule 5.7; the full list is for the owner
// to settle: docs/reports/DESIGN-sbs-r30-multiplayer.md). Matched without spaces or
// digits standing in for letters, so "b a d" and "b4d" style tricks are caught.
const BLOCKED = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fag', 'slut', 'whore', 'rape', 'nazi', 'hitler', 'porn', 'cock', 'pussy', 'penis', 'vagina', 'retard'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };
export function nickOk(s) {
    const flat = String(s).toLowerCase().replace(/[0134578@$]/g, (c) => LEET[c]).replace(/[^a-z]/g, '');
    return !BLOCKED.some((w) => flat.includes(w));
}
// A nickname as it may be shown: letters, digits and single spaces, at most 16, never empty, never blocked.
export function cleanNick(s, fallback = 'Player') {
    let n = String(s == null ? '' : s).replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
    if (!n || !nickOk(n)) n = fallback;
    return n;
}

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const inMap = (v) => fin(v) && Math.abs(v) < MAP_LIMIT;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.length <= max;
const id = (v) => int(v, 0, 255);

// A car's look as it travels: { type, kind, paint, finish, rim, rimColor, tint } or null (on foot)
function carLook(c) {
    if (c === null) return true;
    if (!c || typeof c !== 'object') return false;
    return str(c.type, 12) && str(c.kind, 32) && (c.paint === undefined || int(c.paint, 0, 0xffffff)) && (c.finish === undefined || str(c.finish, 16))
        && (c.rim === undefined || str(c.rim, 16)) && (c.rimColor === undefined || int(c.rimColor, 0, 0xffffff)) && (c.tint === undefined || (fin(c.tint) && c.tint >= 0 && c.tint <= 1));
}
const player = (p) => p && typeof p === 'object' && id(p.id) && str(p.nick, 16) && int(p.col, 0, 0xffffff) && str(p.ed, 8) && (p.ai === undefined || p.ai === true);

// State on the fast channel (arrays, to keep them small):
//   foot       ['s', id, t, 0, x, y, z, yaw, speed, vy, flags]                     flags: 1 on the ground, 2 swimming, 4 knocked down
//   drive      ['s', id, t, 1, x, y, z, qx, qy, qz, qw, speed, steer, flags, damage]   flags: 1 lights, 2 braking, 4 horn
//   passenger  ['s', id, t, 2, driverId]
// t is the sender's own clock in milliseconds; each receiver works out its own offset (net/interp.js).
// The host sends everyone's latest state in one batch per tick: ['B', state, state, ...] (at most MAX_PLAYERS).
export function checkState(m) {
    if (!Array.isArray(m) || m[0] !== 's' || !id(m[1]) || !fin(m[2])) return false;
    const mode = m[3];
    if (mode === 0) return m.length === 11 && inMap(m[4]) && inMap(m[5]) && inMap(m[6]) && fin(m[7]) && fin(m[8]) && Math.abs(m[8]) < 200 && fin(m[9]) && int(m[10], 0, 255);
    if (mode === 1) return m.length === 15 && inMap(m[4]) && inMap(m[5]) && inMap(m[6]) && fin(m[7]) && fin(m[8]) && fin(m[9]) && fin(m[10]) && fin(m[11]) && Math.abs(m[11]) < 400 && fin(m[12]) && int(m[13], 0, 255) && fin(m[14]);
    if (mode === 2) return m.length === 5 && id(m[4]);
    return false;
}

export function checkBatch(m) {
    if (!Array.isArray(m) || m[0] !== 'B' || m.length < 2 || m.length > MAX_PLAYERS + 1) return false;
    for (let i = 1; i < m.length; i++) if (!checkState(m[i])) return false;
    return true;
}

// Messages on the reliable channel, by type: the shape each must have.
const SHAPES = {
    hello: (m) => int(m.v, 0, 1e6) && str(m.nick, 16) && str(m.ed, 8) && str(m.city, 24) && str(m.build, 64),
    welcome: (m) => id(m.you) && Array.isArray(m.players) && m.players.length <= MAX_PLAYERS && m.players.every(player) && str(m.city, 24) && fin(m.hour) && fin(m.rate) && str(m.wx, 16),
    refuse: (m) => str(m.why, 16) && (m.v === undefined || int(m.v, 0, 1e6)) && (m.city === undefined || str(m.city, 24)),
    join: (m) => player(m.p),
    leave: (m) => id(m.id) && str(m.why, 16),
    kick: () => true,
    bye: () => true,
    car: (m) => id(m.id) && carLook(m.car),
    ev: (m) => id(m.id) && (m.k === 'msg' ? int(m.n, 0, QUICK.length - 1) : m.k === 'emote' ? int(m.n, 0, EMOTES.length - 1) : m.k === 'horn' ? int(m.n, 0, 1) : false),
    ride: (m) => id(m.id) && (m.car === -1 || id(m.car)),
    world: (m) => fin(m.hour) && m.hour >= 0 && m.hour < 24.001 && fin(m.rate) && Math.abs(m.rate) < 1 && str(m.wx, 16),
    ping: (m) => fin(m.t),
    pong: (m) => fin(m.t),
};
export function checkReliable(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string' || !SHAPES[m.t]) return false;
    try { return !!SHAPES[m.t](m); } catch (e) { return false; }
}

// Parse a message off the wire: the object, or null when it must be dropped.
export function parse(data, fast) {
    if (typeof data !== 'string' || data.length > MAX_BYTES) return null;
    let m;
    try { m = JSON.parse(data); } catch (e) { return null; }
    if (fast) return checkState(m) || checkBatch(m) ? m : null;
    return checkReliable(m) ? m : null;
}

// Rounding for the wire: centimetres, thousandths
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
