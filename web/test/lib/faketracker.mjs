// A small WebTorrent-style tracker for the tests (round 30, web/test/r30tracker.mjs): a WebSocket server on 127.0.0.1
// that passes offers and answers between the peers announcing the same info_hash, as the public trackers do. It keeps
// every offer and answer it carried (log), so a test can check they were sealed. Node built-ins only.
import http from 'node:http';
import crypto from 'node:crypto';

export function fakeTracker() {
    const swarms = new Map(), log = [];
    const frame = (s) => { const p = Buffer.from(s), n = p.length; const h = n < 126 ? Buffer.from([0x81, n]) : Buffer.from([0x81, 126, n >> 8, n & 255]); return Buffer.concat([h, p]); };
    const server = http.createServer((q, r) => { r.writeHead(404); r.end(); });
    server.on('upgrade', (req, sock) => {
        const key = req.headers['sec-websocket-key'];
        sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
        const me = { sock, ids: new Set() };
        let buf = Buffer.alloc(0);
        const send = (o) => { try { sock.write(frame(JSON.stringify(o))); } catch (e) { /* gone */ } };
        me.send = send;
        sock.on('data', (d) => {
            buf = Buffer.concat([buf, d]);
            for (;;) {
                if (buf.length < 2) return;
                const op = buf[0] & 15; let n = buf[1] & 127, at = 2;
                if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
                if (buf.length < at + 4 + n) return;
                const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n));
                for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
                buf = buf.subarray(at + 4 + n);
                if (op === 8) { sock.end(); return; }
                if (op !== 1) continue;
                let m; try { m = JSON.parse(data.toString()); } catch (e) { continue; }
                if (m.action !== 'announce' || typeof m.info_hash !== 'string') continue;
                let sw = swarms.get(m.info_hash); if (!sw) swarms.set(m.info_hash, sw = new Map());
                sw.set(m.peer_id, me); me.ids.add(`${m.info_hash}|${m.peer_id}`);
                if (m.answer && m.to_peer_id) { log.push({ kind: 'answer', sdp: m.answer.sdp }); const to = sw.get(m.to_peer_id); if (to) to.send({ action: 'announce', info_hash: m.info_hash, peer_id: m.peer_id, answer: m.answer, offer_id: m.offer_id }); continue; }
                send({ action: 'announce', info_hash: m.info_hash, interval: 120, complete: 0, incomplete: sw.size });
                if (Array.isArray(m.offers)) {
                    const others = [...sw.entries()].filter(([id]) => id !== m.peer_id).slice(0, m.numwant || 10);
                    m.offers.forEach((o, i) => { log.push({ kind: 'offer', sdp: o.offer && o.offer.sdp }); const t = others[i % Math.max(1, others.length)]; if (t) t[1].send({ action: 'announce', info_hash: m.info_hash, peer_id: m.peer_id, offer: o.offer, offer_id: o.offer_id }); });
                }
            }
        });
        sock.on('close', () => { for (const k of me.ids) { const [h, id] = k.split('|'); const sw = swarms.get(h); if (sw && sw.get(id) === me) sw.delete(id); } });
        sock.on('error', () => {});
    });
    return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ url: `ws://127.0.0.1:${server.address().port}`, log, close: () => server.close() })));
}
