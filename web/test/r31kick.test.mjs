// Round 31 integration: a player the host removed stays out (multiplayer safety rule 5). Since round 31 a joiner who
// loses the connection comes back by itself with its token; a kick that arrives after the line closed looks like a lost
// connection, so the host must refuse that token. Fake connections (no WebRTC): the host's hello() and kick() only.
//   node --import ./web/test/lib/three-node.mjs web/test/r31kick.test.mjs
import { Session } from '../src/net/session.js';
import { PROTO } from '../src/net/protocol.js';

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31kick] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const fakePeer = () => ({ sent: [], closed: null, onclose: null, lastHeard: 0, send(m) { this.sent.push(typeof m === 'string' ? JSON.parse(m) : m); return true; }, close(why) { this.closed = why; } });
const S = new Session({ city: 'miami', nick: 'Host' });
S.role = 'host'; S.me = 0;
S.players.set(0, { id: 0, nick: 'Host', col: 0, peer: null });
const hello = (tok) => { const p = fakePeer(); S.hello(p, { t: 'hello', v: PROTO, nick: 'Kid', ed: 'full', city: 'miami', ...(tok ? { tok } : {}) }); return p; };

const a = hello();
const welcome = a.sent.find((m) => m.t === 'welcome');
check(!!welcome && welcome.tok && S.players.has(welcome.you), 'a player joins and gets a token', welcome && welcome.tok);
const tok = welcome.tok, id = welcome.you;

S.kick(id);
check(!S.players.has(id) && a.sent.some((m) => m.t === 'kick'), 'the host removes the player');

// the kick reached them late: their game thinks the line was lost and comes back with its token
const b = hello(tok);
const ref = b.sent.find((m) => m.t === 'refuse');
check(!!ref && ref.why === 'kicked', 'coming back with the removed token is refused as kicked', ref && ref.why);
check(S.players.size === 1 && !b.sent.some((m) => m.t === 'welcome'), 'the removed player is not let in again');

// a different player (new token) can still join
const c = hello();
check(c.sent.some((m) => m.t === 'welcome'), 'another player can still join');

// a lost (not kicked) player still comes back with the same number
const cw = c.sent.find((m) => m.t === 'welcome');
S.drop(cw.you, 'lost');
const d = hello(cw.tok);
const dw = d.sent.find((m) => m.t === 'welcome');
check(!!dw && dw.you === cw.you, 'a player who only lost the connection comes back with the same number');

console.log(fails ? `[r31kick] FAILED (${fails})` : '[r31kick] all passed');
process.exit(fails ? 1 : 0);
