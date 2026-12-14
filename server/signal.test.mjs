// The optional signalling server (server/signal.mjs), tested with Node's own WebSocket client (Node 22+):
// a host gets a room code, a joiner joins by it, the invite and answer codes pass between them, and the rules hold
// (no such room, a bad code, room ends with its host).
//
//   timeout 60 node server/signal.test.mjs
import assert from 'node:assert/strict';

process.argv.push('--port', '0');
const { server, rooms } = await import('./signal.mjs');
await new Promise((r) => server.listening ? r() : server.once('listening', r));
const url = `ws://127.0.0.1:${server.address().port}/sbs`;
if (typeof WebSocket === 'undefined') { console.log('signal: this Node has no WebSocket client (Node 22+ needed): skipped'); process.exit(0); }

const client = () => new Promise((res, rej) => {
    const ws = new WebSocket(url), inbox = [], waiters = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); const w = waiters.shift(); if (w) w(m); else inbox.push(m); };
    ws.onopen = () => res({ ws, send: (m) => ws.send(JSON.stringify(m)), next: () => new Promise((r) => { const m = inbox.shift(); if (m) r(m); else waiters.push(r); }) });
    ws.onerror = rej;
});
const INVITE = 'SBS1-I-AQAEMy9maxgzUVRmdGhpc2lzYWZha2Vjb2RlZm9ydGhldGVzdA';
const ANSWER = 'SBS1-A-AQAEMy9maxgzUVRmdGhpc2lzYWZha2Vjb2RlZm9ydGhldGVzdA';

const host = await client();
host.send({ op: 'host' });
const room = await host.next();
assert.equal(room.op, 'room'); assert.match(room.room, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
console.log(`  ok room code ${room.room}`);
const joiner = await client();
joiner.send({ op: 'join', room: room.room.toLowerCase().replace('-', ' ') });      // (typed in lower case, with a space)
assert.equal((await joiner.next()).op, 'wait');
const want = await host.next();
assert.equal(want.op, 'want');
host.send({ op: 'invite', jid: want.jid, code: INVITE });
assert.deepEqual(await joiner.next(), { op: 'invite', code: INVITE });
joiner.send({ op: 'answer', code: ANSWER });
assert.deepEqual(await host.next(), { op: 'answer', jid: want.jid, code: ANSWER });
console.log('  ok invite and answer passed between host and joiner');
joiner.send({ op: 'answer', code: 'hello <script>' });
assert.equal((await joiner.next()).why, 'bad');
console.log('  ok a message that is not a code is refused');
const stranger = await client();
stranger.send({ op: 'join', room: 'AAA-AAA' });
assert.equal((await stranger.next()).why, 'room');
stranger.send({ op: 'list' });
assert.equal((await stranger.next()).why, 'bad');
console.log('  ok no such room; no way to list rooms');
host.ws.close();
const end = await joiner.next();
assert.equal(end.why, 'room');
await new Promise((r) => setTimeout(r, 100));
assert.equal(rooms.size, 0);
console.log('  ok the room ends with its host');
stranger.ws.close(); joiner.ws.close();
server.close();
console.log('signal: passed');
process.exit(0);
