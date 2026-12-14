// SBS - Sandbox Simulator: the optional signalling server for multiplayer (round 30, the design's option (b)).
//
// NOT DEPLOYED, and the game does not use it: the game's multiplayer works without any server (players copy and paste
// two codes). This script is here for Phase 2, when the owner may want players to type a short room code instead.
// docs/reports/DESIGN-sbs-r30-multiplayer.md (3.0, 4.2, 5.0, 6.5) and server/README.md explain it.
//
// What it does: it passes the same invite and answer codes the players would otherwise copy by hand, between the
// host's game and a joiner's game, through a WebSocket. Once the two games are connected (WebRTC, directly to each
// other) the joiner leaves the server; the game data never goes through it.
//
// What it does not do (business rules 5.1 to 5.7): no list of rooms (a room is found only by its code), no matching
// of strangers, no chat, no accounts, nothing written to disk, no logs of addresses or codes.
//
//   node server/signal.mjs [--port 8787] [--host 127.0.0.1]
//
// Put it behind an HTTPS reverse proxy (a free certificate) so the games connect with wss://. Node.js 18 or newer;
// Node's own modules only (no npm packages).
//
// Connecting: wss://<address>/sbs?host=1 (the host: a room is made at once) or wss://<address>/sbs?room=KQ7-42M (a
// joiner), the same as the Cloudflare Worker (server/cloudflare/); the old form, /sbs and then {op:'host'} or
// {op:'join', room}, also works. GET /turn answers {iceServers: []}: this server has no relay.
//
// The messages (JSON text frames, at most 4 KB):
//   host game  -> {op:'host'}                         <- {op:'room', room:'KQ7-42M'}
//   joiner     -> {op:'join', room}                   <- {op:'wait'}            (host is asked for an invite)
//   host       <- {op:'want', jid}                    -> {op:'invite', jid, code}
//   joiner     <- {op:'invite', code}                 -> {op:'answer', code}
//   host       <- {op:'answer', jid, code}            (the host's game pastes it for itself)
//   either     <- {op:'error', why}                   why: 'room' (no such room), 'full', 'busy', 'bad', 'rate'
// A room ends when the host's connection closes, after 3 hours, or after 30 minutes with nothing happening.

import http from 'node:http';
import crypto from 'node:crypto';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', process.env.PORT || 8787));
const HOST = arg('host', process.env.HOST || '127.0.0.1');
const MAX_FRAME = 4096;            // bytes in one message
const MAX_ROOM = 8;                // players, the host included (the game's own limit)
const ROOM_LIFE = 3 * 3600e3, ROOM_IDLE = 30 * 60e3;
const PER_IP_ROOMS = 3;            // rooms one address may host at once
const RATE = 20;                   // messages per 10 s per connection
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // no 0/O, 1/I/L
const CODE_RE = /^SBS\d+-[IAia]z?-[A-Za-z0-9_-]{8,3000}$/;

const rooms = new Map();           // room code -> { host, joiners: Map(jid -> socket), born, touched, ip }
let nextJid = 1;

function roomCode() {
    for (;;) {
        const b = crypto.randomBytes(6);
        let c = '';
        for (let i = 0; i < 6; i++) c += ALPHABET[b[i] % ALPHABET.length];
        c = `${c.slice(0, 3)}-${c.slice(3)}`;
        if (!rooms.has(c)) return c;
    }
}

// ---------------------------------------------------------------- the WebSocket protocol (RFC 6455), the small part needed
function accept(req, socket) {
    const key = req.headers['sec-websocket-key'];
    if (!key || req.headers.upgrade?.toLowerCase() !== 'websocket') { socket.destroy(); return null; }
    const hash = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${hash}\r\n\r\n`);
    socket.setNoDelay(true);
    const ws = { socket, buf: Buffer.alloc(0), closed: false, room: null, jid: 0, role: null, ip: req.socket.remoteAddress || '', rate: 0, rateT: Date.now() };
    socket.on('data', (d) => read(ws, d));
    socket.on('close', () => gone(ws));
    socket.on('error', () => gone(ws));
    return ws;
}
function frame(op, payload) {
    const n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
    return Buffer.concat([head, payload]);
}
function send(ws, obj) { if (!ws.closed) ws.socket.write(frame(1, Buffer.from(JSON.stringify(obj)))); }
function close(ws) { if (ws.closed) return; try { ws.socket.write(frame(8, Buffer.alloc(0))); } catch (e) { /* gone */ } ws.socket.end(); gone(ws); }
function read(ws, d) {
    ws.buf = Buffer.concat([ws.buf, d]);
    if (ws.buf.length > MAX_FRAME * 2) return close(ws);
    for (;;) {
        const b = ws.buf;
        if (b.length < 2) return;
        const op = b[0] & 15, masked = b[1] & 128;
        let n = b[1] & 127, at = 2;
        if (!(b[0] & 128) || !masked) return close(ws);      // (no fragments; a client must mask)
        if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); at = 4; } else if (n === 127) return close(ws);
        if (n > MAX_FRAME) return close(ws);
        if (b.length < at + 4 + n) return;
        const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + n));
        for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
        ws.buf = b.subarray(at + 4 + n);
        if (op === 8) return close(ws);
        if (op === 9) { ws.socket.write(frame(10, data)); continue; }
        if (op !== 1) continue;
        let m = null;
        try { m = JSON.parse(data.toString('utf8')); } catch (e) { m = null; }
        handle(ws, m);
    }
}

// ---------------------------------------------------------------- rooms
function handle(ws, m) {
    const now = Date.now();
    if (now - ws.rateT > 10000) { ws.rateT = now; ws.rate = 0; }
    if (++ws.rate > RATE) { send(ws, { op: 'error', why: 'rate' }); return close(ws); }
    if (!m || typeof m !== 'object' || typeof m.op !== 'string') return send(ws, { op: 'error', why: 'bad' });
    const R = ws.room ? rooms.get(ws.room) : null;
    if (R) R.touched = now;
    if (m.op === 'host' && !ws.role) {
        let mine = 0;
        for (const r of rooms.values()) if (r.ip === ws.ip) mine++;
        if (mine >= PER_IP_ROOMS) return send(ws, { op: 'error', why: 'busy' });
        const code = roomCode();
        rooms.set(code, { host: ws, joiners: new Map(), born: now, touched: now, ip: ws.ip });
        ws.room = code; ws.role = 'host';
        return send(ws, { op: 'room', room: code });
    }
    if (m.op === 'join' && !ws.role) {
        const code = typeof m.room === 'string' ? m.room.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
        const r = rooms.get(`${code.slice(0, 3)}-${code.slice(3)}`);
        if (!r) return send(ws, { op: 'error', why: 'room' });
        if (r.joiners.size + 1 >= MAX_ROOM) return send(ws, { op: 'error', why: 'full' });
        ws.room = `${code.slice(0, 3)}-${code.slice(3)}`; ws.role = 'join'; ws.jid = nextJid++;
        r.joiners.set(ws.jid, ws); r.touched = now;
        send(ws, { op: 'wait' });
        return send(r.host, { op: 'want', jid: ws.jid });
    }
    if (m.op === 'invite' && ws.role === 'host' && R) {
        const j = R.joiners.get(m.jid);
        if (!j || typeof m.code !== 'string' || !CODE_RE.test(m.code)) return send(ws, { op: 'error', why: 'bad' });
        return send(j, { op: 'invite', code: m.code });
    }
    if (m.op === 'answer' && ws.role === 'join' && R) {
        if (typeof m.code !== 'string' || !CODE_RE.test(m.code)) return send(ws, { op: 'error', why: 'bad' });
        return send(R.host, { op: 'answer', jid: ws.jid, code: m.code });
    }
    send(ws, { op: 'error', why: 'bad' });
}
function gone(ws) {
    if (ws.closed) return;
    ws.closed = true;
    const r = ws.room ? rooms.get(ws.room) : null;
    if (!r) return;
    if (ws.role === 'host') { rooms.delete(ws.room); for (const j of r.joiners.values()) { send(j, { op: 'error', why: 'room' }); close(j); } }
    else r.joiners.delete(ws.jid);
}
setInterval(() => {
    const now = Date.now();
    for (const [code, r] of rooms) if (now - r.born > ROOM_LIFE || now - r.touched > ROOM_IDLE) { rooms.delete(code); close(r.host); for (const j of r.joiners.values()) close(j); }
}, 60e3).unref();

// ---------------------------------------------------------------- the server
const server = http.createServer((req, res) => {
    // over plain HTTP: the relay list (none here: no TURN) and a health check only
    if (req.url === '/turn') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); res.end('{"iceServers":[]}'); return; }
    res.writeHead(req.url === '/health' ? 200 : 404, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    res.end(req.url === '/health' ? `ok ${rooms.size}\n` : 'not found\n');
});
server.on('upgrade', (req, socket) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname !== '/sbs') { socket.destroy(); return; }
    const ws = accept(req, socket);
    if (!ws) return;
    if (u.searchParams.get('host') === '1') handle(ws, { op: 'host' });
    else if (u.searchParams.get('room')) handle(ws, { op: 'join', room: u.searchParams.get('room') });
});
server.listen(PORT, HOST, () => console.log(`SBS signalling server on ws://${HOST}:${PORT}/sbs (put HTTPS in front of it for wss://)`));
export { server, rooms };
