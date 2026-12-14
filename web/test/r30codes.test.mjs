// Round 30 (multiplayer): the invite and answer codes (web/src/net/codes.js) and the message checks
// (web/src/net/protocol.js), in Node without a browser.
//
//   node web/test/r30codes.test.mjs
import assert from 'node:assert/strict';
import { encode, decode, sdpFields } from '../src/net/codes.js';
import { PROTO, parse, cleanNick, nickOk } from '../src/net/protocol.js';

const OFFER = ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
    'm=application 47874 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    'a=candidate:559986916 1 udp 2113937151 2054e336-2c51-4de3-a0bd-e6dfef05a7fc.local 47874 typ host generation 0 network-cost 999',
    'a=candidate:49128482 1 udp 2113937151 192.0.2.2 45766 typ host generation 0 network-cost 999',
    'a=candidate:842163049 1 udp 1677729535 203.0.113.7 61000 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999',
    'a=candidate:1 1 tcp 1518280447 192.0.2.2 9 typ host tcptype active generation 0',
    'a=candidate:2 1 udp 2113939711 fe80::1:2ff:fe03:405 50000 typ host generation 0',
    'a=ice-ufrag:Wq3k', 'a=ice-pwd:qGq9Sd3PrQbTq+3QvRQ6p0Ux', 'a=ice-options:trickle',
    'a=fingerprint:sha-256 9F:2C:0A:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:01:02:03:04:05:06:07:08:09:0A:0B:0C:0D',
    'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');

let n = 0;
const ok = (name) => { n++; console.log(`  ok ${name}`); };

const code = await encode('offer', OFFER);
assert.match(code, new RegExp(`^SBS${PROTO}-I-[A-Za-z0-9_-]+$`));
assert.ok(code.length < 200, `short code (${code.length})`);
ok(`offer packed: ${code.length} characters`);
const back = await decode(code, 'offer');
assert.equal(back.kind, 'offer');
const f0 = sdpFields(OFFER), f1 = sdpFields(back.sdp);
assert.deepEqual(f1.cands, f0.cands.map((c) => (c.kind === 3 ? { ...c, addr: 'fe80:0:0:0:1:2ff:fe03:405' } : c)));      // (IPv6 comes back written out in full: the same address)
assert.equal(f1.ufrag, 'Wq3k'); assert.equal(f1.pwd, f0.pwd); assert.deepEqual(f1.fp, f0.fp); assert.equal(f1.setup, 'actpass');
assert.equal(f0.cands.length, 4);      // mDNS, IPv4, STUN, IPv6 (the TCP one left out)
ok('offer round trip: keys, fingerprint and the four UDP candidates');

const ans = await encode('answer', OFFER.replace('a=setup:actpass', 'a=setup:active'));
const ab = await decode(ans, 'answer');
assert.equal(sdpFields(ab.sdp).setup, 'active');
ok('answer round trip');

assert.equal((await decode(ans, 'offer')).why, 'kind');
assert.equal((await decode(code, 'answer')).why, 'kind');
ok('a code pasted in the wrong box is named');
assert.equal((await decode('hello there', 'offer')).why, 'bad');
assert.equal((await decode(code.slice(0, code.length - 9), 'offer')).why, 'bad');
ok('a cut or wrong code is refused');
const other = code.replace(`SBS${PROTO}-`, `SBS${PROTO + 1}-`);
const v = await decode(other, 'offer');
assert.equal(v.why, 'version'); assert.match(v.error, /version/);
ok('another version is refused with both version numbers');

// the fallback: something the packed form cannot hold (a second m-line)
const odd = OFFER.replace('a=mid:0', 'a=mid:0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:1');
const z = await encode('offer', odd);
assert.match(z, /^SBS\d+-iz-/);
assert.equal((await decode(z, 'offer')).sdp, odd);
ok(`fallback (whole description, deflated): ${z.length} characters`);

// message checks
assert.ok(parse(JSON.stringify(['s', 1, 100, 0, 1, 2, 3, 0.5, 2.1, 0, 1]), true));
assert.equal(parse(JSON.stringify(['s', 1, 100, 0, 1e9, 2, 3, 0.5, 2.1, 0, 1]), true), null);
assert.equal(parse(JSON.stringify(['s', 1, 100, 0, NaN, 2, 3, 0.5, 2.1, 0, 1]), true), null);
assert.ok(parse(JSON.stringify({ t: 'ev', id: 2, k: 'msg', n: 3 }), false));
assert.equal(parse(JSON.stringify({ t: 'ev', id: 2, k: 'msg', n: 99 }), false), null);
assert.equal(parse(JSON.stringify({ t: 'chat', text: 'hi' }), false), null);
assert.equal(parse('x'.repeat(20000), false), null);
ok('messages: wrong shapes, numbers off the map, unknown types and big messages are dropped');
assert.equal(cleanNick('  Ana<script>  '), 'Anascript');
assert.equal(cleanNick('a very long nickname indeed'), 'a very long nick');
assert.equal(cleanNick('f u c k'), 'Player');
assert.equal(cleanNick(''), 'Player');
assert.ok(nickOk('Diego') && nickOk('Sussex') && !nickOk('5h1t'));
ok('nicknames: letters, digits, spaces, 16 at most, blocked words refused');
console.log(`r30codes: ${n} passed`);
