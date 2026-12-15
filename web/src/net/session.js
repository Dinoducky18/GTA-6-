// Round 30 (multiplayer): a session of 2 to 8 players. One game is the host; every joiner connects to the host only
// (a star), and the host passes each player's news on to the others. The host decides who is in (the version, the city,
// at most 8), gives each player a number (0 is the host) and a colour, sends its clock and weather every 2 s, and may
// remove a player. Each player's game reports its own position (the design's 6.9: the host drops impossible jumps).
//
// This file knows nothing of the game: game/multiplayer.js gives it
//   getState()  -> the 's' array of this player (net/protocol.js), or null
//   getWorld()  -> { hour, rate, wx } (the host only)
//   stepBots(dt) -> the 's' arrays of the AI players this host runs (game/aiplayers.js), or null
// and listens to onEvent(type, a, b):
//   'welcome'            this game is in (joiner)
//   'join'   p           a player came in      'leave'  p, why   a player went ('left', 'lost', 'kicked')
//   'state'  id, m       a player's state      'car'    id, car  what they drive now (null: on foot)
//   'ev'     id, k, n    a quick message, emote or horn          'ride'   id, car   a player rides in car's driver's car (-1: out)
//   'world'  m           the host's clock and weather            'stale'  id, on    a player has not been heard for 3 s
//   'ended'  why         this game is out of the session ('host', 'kicked', 'lost', 'version', 'city', 'full', 'left')
//   'status' text        something to show on the Multiplayer screen
//
// Nothing runs until host() or join() is called; leave() stops every timer and closes every connection.
//
// Round 31 (version 2):
//   the host's updates     one 'D' message per joiner per tick: only what changed since an update the joiner confirmed,
//                          nearest first (net/delta.js), with the shared traffic cars near that joiner (getTraffic())
//   one clock              joiners ping the host twice a second (net/clock.js): hostNow() is the host's clock everywhere,
//                          the round trip and the loss feed the connection-quality bars (net/quality.js)
//   lag compensation       the host keeps two seconds of every player's positions on its own clock (net/lagcomp.js)
//   reconnecting           the welcome gives each joiner a token; a joiner who comes back within 2 minutes with it gets
//                          their number and colour back ('rejoin')
//   the lobby and modes    'lob' (ready, car, outfit), 'mode' (the host's: free roam, a race, a co-op job), 'cp' (a race
//                          checkpoint passed, at host time), 'res' (the host's standings), 'jobp' (co-op progress), 'fix'
//                          (the host puts a player's car somewhere: the race grid); game/mpmodes.js runs them
// More events: 'traffic' id, m, look (a shared traffic car), 'tgone' id, 'lob' l, 'mode' o, 'cp' m, 'res' m, 'jobp' m,
// 'fix' m, 'rejoin' p.

import { Peer } from './peer.js';
import { PROTO, MAX_PLAYERS, COLOURS, cleanNick, checkState as checkStateQ, checkCarState } from './protocol.js';
import { Clock } from './clock.js';
import { History } from './lagcomp.js';
import { DeltaOut, DeltaIn, quantize, dequantize } from './delta.js';

const OPEN_MS = 20000;          // a connection that has not opened by then has failed
const STALE_MS = 3000;          // "connection lost..." on the name tag
const DROP_MS = 10000;          // the player is taken out
const WORLD_MS = 2000;          // the host's clock and weather
const JUMP_M = 120;             // a position this far from the last one within a second is refused (not a plane)
const PING_MS = 500;            // (round 31) a joiner's ping to the host
const TOKEN_MS = 120000;        // (round 31) a lost player's place is kept this long for them to come back
const TRAFFIC_R = 180;          // (round 31) shared traffic cars within this of a joiner are sent to them
const token = () => { const a = 'abcdefghijkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(16)); return Array.from(b, (x) => a[x % a.length]).join(''); };

export class Session {
    // o: { nick, ed, city, build, iceServers, hz, getState, getWorld, onEvent }
    constructor(o) {
        Object.assign(this, o);
        this.role = null;
        this.me = -1;
        this.players = new Map();      // id -> { id, nick, col, ed, car, peer (host side), heard, stale, last }
        this.pending = null;           // the host's invite waiting for its answer: { peer, t }
        this.hostPeer = null;          // the joiner's connection
        this.timer = 0; this.worldT = 0;
        this.fresh = new Set();        // (host) players whose state came in since the last batch
        this.latest = new Map();       // (host) id -> their newest 's' array
        this.ended = false;
        this.opening = new Set();      // (host) connections that opened and have not said hello yet
        // (round 31)
        this.clock = new Clock();      // (joiner) the host's clock
        this.hist = new History();     // (host) every player's recent positions on the host's clock
        this.din = null;               // (joiner) the host's updates, decoded
        this.tokens = new Map();       // (host) token -> { id, col, until } of players who lost their connection
        this.lobby = new Map();        // id -> { id, ready, car, outfit }
        this.mode = { m: 'free', state: 'on' };
        this.tok = '';                 // (joiner) this player's token, for coming back
        this.room = '';                // the room code, when there is one (given to joiners: a new host uses it)
        this.pingT = 0; this.acked = -1;
        this.budget = this.budget || 40;
        this.max = Math.min(MAX_PLAYERS, this.max || MAX_PLAYERS);      // (round 31: a Mini host takes fewer players)
        this.trafficR = this.trafficR || TRAFFIC_R;
        this.netStats = { dBytes: 0, dMsgs: 0, fullEst: 0 };
        // (round 31, the watchdogs: net/watchdogs.js)
        this.sendEvery = 1;            // (joiner) send this player's state every n-th tick ('line')
        this.ticks = 0;
        this.tickLate = undefined;     // smoothed lateness of the tick (ms) ('host load')
        this.kicked = new Set();       // (host) tokens of players the host removed ('removed stay out')
        this.kickCount = 0;
        this.trafficCap = 0;           // (host) at most this many shared traffic cars (0: no limit) ('host load')
    }

    // The host's clock (ms) at our time `now`
    hostNow(now = performance.now()) { return this.role === 'host' ? now : this.clock.hostNow(now); }
    // How the line to the host is (joiner) or to player id (host): { rtt, jitter, loss, stale }
    line(id) {
        const now = performance.now();
        if (this.role === 'join') { const hp = this.hostPeer; return { rtt: this.clock.rtt, jitter: this.clock.jitter, loss: this.clock.loss, stale: hp ? now - hp.lastHeard : 0 }; }
        const p = this.players.get(id);
        if (!p || !p.peer) return null;
        return { rtt: p.rtt || 0, jitter: p.jit || 0, loss: p.loss || 0, stale: now - p.peer.lastHeard };
    }

    emit(type, a, b, c) { if (this.onEvent) try { this.onEvent(type, a, b, c); } catch (e) { console.error('[multiplayer]', e); } }
    status(t) { this.emit('status', t); }
    get count() { return this.players.size; }
    get active() { return !!this.role && !this.ended; }

    start() {
        const ms = Math.round(1000 / (this.hz || 15));
        this.timer = setInterval(() => this.tick(), ms);
    }

    // ------------------------------------------------------------------ host
    host() {
        this.role = 'host'; this.me = 0;
        this.players.set(0, { id: 0, nick: cleanNick(this.nick), col: COLOURS[0], ed: this.ed, car: null, heard: performance.now() });
        this.start();
    }

    // An invite code for one joiner (a new invite replaces one that was not answered).
    async invite() {
        if (this.role !== 'host') throw new Error('not hosting');
        if (this.pending) { this.pending.peer.onclose = null; this.pending.peer.close('replaced'); this.pending = null; }
        if (this.players.size >= this.max) return { error: `This session is full (${this.max} players).` };
        const peer = new Peer(this.iceServers);
        const pend = this.pending = { peer, t: 0 };
        peer.onmessage = (m, fast) => this.hostGot(peer, m, fast);
        peer.onclose = (why) => this.hostLost(peer, why);
        peer.onopen = () => { if (this.pending === pend) this.pending = null; this.opening.add(peer); peer.helloBy = performance.now() + 8000; this.status('Connected: waiting for the other game to say hello...'); };
        try { return { code: await peer.offer() }; } catch (e) { this.pending = null; return { error: String(e.message || e) }; }
    }

    // The joiner's answer code for the waiting invite.
    async answer(code) {
        const pend = this.pending;
        if (!pend) return { error: 'Make an invite first ("Invite a player"), then paste the answer made from it.' };
        const err = await pend.peer.accept(code);
        if (err) return err;
        pend.t = performance.now();
        this.status('Connecting...');
        return {};
    }

    // (room codes, net/tracker.js) A joiner's own invite arrived: answer it. The joiner made the offer here, so the host's
    // game answers; everything after (hello, welcome) is the same. Returns { code } (the answer) or { error }.
    async acceptOffer(code) {
        if (this.role !== 'host') return { error: 'not hosting' };
        if (this.players.size + this.opening.size >= this.max) return { error: `This session is full (${this.max} players).` };
        const peer = new Peer(this.iceServers);
        peer.onmessage = (m, fast) => this.hostGot(peer, m, fast);
        peer.onclose = (why) => this.hostLost(peer, why);
        peer.helloBy = performance.now() + OPEN_MS + 8000;
        this.opening.add(peer);
        peer.onopen = () => { peer.helloBy = performance.now() + 8000; this.status('Connected: waiting for the other game to say hello...'); };
        let r;
        try { r = await peer.answer(code); } catch (e) { r = { error: String(e.message || e) }; }
        if (r.error) { this.opening.delete(peer); peer.onclose = null; peer.close('bad'); }
        return r;
    }

    hostGot(peer, m, fast) {
        if (fast) {
            if (peer.id === undefined) return;
            const p = this.players.get(peer.id);
            if (!p) return;
            const now = performance.now();
            if (m[0] === 'P') {
                // (round 31) a ping: answered at once with the host's clock; it carries how the joiner's line is
                peer.send(['Q', m[1], m[2], Math.round(now * 10) / 10], true);
                if (p.rtt) p.jit = (p.jit || 0) + (Math.abs(m[3] - p.rtt) - (p.jit || 0)) / 8;
                p.rtt = m[3]; p.loss = m[4] / 1000; p.delay = m[5];
                return;
            }
            if (m[0] === 'A') { if (p.dout) p.dout.ack(m[1]); return; }
            if (m[0] !== 's' || m[1] !== peer.id) return;
            if (!this.plausible(p, m)) return;
            p.heard = now;
            this.latest.set(p.id, m); this.fresh.add(p.id);
            // (lag compensation: where the player was, on the host's clock: it left the player half a round trip ago)
            if (m[3] !== 2) this.hist.add(p.id, now - (p.rtt || 0) / 2, m[4], m[5], m[6]);
            this.emit('state', p.id, m);
            return;
        }
        if (m.t === 'hello') return this.hello(peer, m);
        if (peer.id === undefined) return;      // (nothing else before hello)
        const p = this.players.get(peer.id);
        if (!p) return;
        p.heard = performance.now();
        if (m.t === 'car' || m.t === 'ev' || m.t === 'ride') {
            if (m.id !== p.id) return;
            if (m.t === 'ride' && m.car >= 0 && (!this.players.has(m.car) || m.car === p.id)) return;
            if (m.t === 'car') p.car = m.car;
            this.broadcast(m, p.id);
            this.emit(m.t, m.id, m.t === 'car' ? m.car : m.t === 'ride' ? m.car : m.k, m.n);
        } else if (m.t === 'lob') {
            if (m.l.id !== p.id) return;
            this.lobby.set(p.id, m.l);
            this.broadcast(m, p.id);
            this.emit('lob', m.l);
        } else if (m.t === 'cp' || m.t === 'jobp') {
            if (m.id !== p.id) return;
            if (m.t === 'jobp') this.broadcast(m, p.id);
            this.emit(m.t, m);
        } else if (m.t === 'bye') this.drop(p.id, 'left');
    }

    // (design 6.9) a position that jumped too far, too fast, is dropped
    plausible(p, m) {
        const L = p.last;
        p.last = m;
        if (!L || m[3] === 2 || L[3] === 2) return true;
        const dt = (m[2] - L[2]) / 1000;
        if (!(dt > 0)) return false;
        const d = Math.hypot(m[4] - L[4], m[6] - L[6]);
        if (d > JUMP_M && dt < 1 && !(p.car && (p.car.type === 'plane' || p.car.type === 'heli'))) { p.last = L; return false; }
        return true;
    }

    hello(peer, m) {
        if (peer.id !== undefined) return;
        this.opening.delete(peer);
        const refuse = (why, extra) => { peer.send({ t: 'refuse', why, ...extra }); setTimeout(() => peer.close('refused'), 400); this.status(why === 'version' ? `A player with another version (${m.v}) tried to join: this game has version ${PROTO}.` : why === 'city' ? `A player in another city tried to join (they are in ${m.city}).` : why === 'kicked' ? 'A player you removed tried to join again: refused.' : 'The session is full.'); };
        // A removed player stays out. Their kick can arrive after the connection closed (a slow line), which their game
        // reads as a lost connection and tries to come back with its token: refused here, which ends it as 'kicked'.
        if (m.tok && this.kicked.has(m.tok)) return refuse('kicked');
        if (m.v !== PROTO) return refuse('version', { v: PROTO });
        if (m.city !== this.city) return refuse('city', { city: this.city });
        if (this.players.size >= this.max) return refuse('full');
        // (round 31) a player coming back with their token gets their number and colour back
        const back = m.tok && this.tokens.get(m.tok);
        let id = 1;
        if (back && !this.players.has(back.id) && back.until > performance.now()) id = back.id;
        else while (this.players.has(id)) id++;
        if (back) this.tokens.delete(m.tok);
        let nick = cleanNick(m.nick, `Player ${id + 1}`);
        const taken = new Set([...this.players.values()].map((p) => p.nick));
        if (taken.has(nick)) nick = `${nick.slice(0, 13)} ${id + 1}`;
        const p = { id, nick, col: back ? back.col : COLOURS[id % COLOURS.length], ed: m.ed, car: null, peer, heard: performance.now(), tok: back && id === back.id ? m.tok : token() };
        p.dout = new DeltaOut(this.budget);
        peer.id = id;
        this.players.set(id, p);
        const w = this.getWorld ? this.getWorld() : { hour: 12, rate: 0, wx: 'clear' };
        // (round 31: join in progress) everything a newcomer needs: players, cars, the clock, the weather, the room code (for
        // a new host if this one leaves), the lobby and the mode now running
        peer.send({ t: 'welcome', you: id, players: [...this.players.values()].map(pub), city: this.city, hour: w.hour, rate: w.rate, wx: w.wx,
            tok: p.tok, room: this.room || '', mode: this.mode, lobby: [...this.lobby.values()], ht: Math.round(performance.now()) });
        for (const q of this.players.values()) if (q.id !== id && q.car) peer.send({ t: 'car', id: q.id, car: q.car });
        this.broadcast({ t: 'join', p: pub(p) }, id);
        this.emit('join', p);
        if (back && id === back.id) this.emit('rejoin', p);
        this.status(back && id === back.id ? `${nick} is back.` : `${nick} joined.`);
    }

    hostLost(peer, why) {
        this.opening.delete(peer);
        if (this.pending && this.pending.peer === peer) { this.pending = null; this.status('That invite could not connect. Make a new invite and try again.'); return; }
        if (peer.id !== undefined && this.players.has(peer.id)) this.drop(peer.id, why === 'kicked' ? 'kicked' : 'lost');
    }

    drop(id, why) {
        const p = this.players.get(id);
        if (!p || id === this.me) return;
        this.players.delete(id); this.latest.delete(id); this.fresh.delete(id); this.lobby.delete(id); this.hist.drop(id);
        // (round 31) a lost connection: the place is kept a while for the player to come back
        if (why === 'lost' && p.tok && this.role === 'host') this.tokens.set(p.tok, { id, col: p.col, until: performance.now() + TOKEN_MS });
        if (p.peer) { p.peer.onclose = null; p.peer.close(why); }
        if (this.role === 'host') this.broadcast({ t: 'leave', id, why });
        this.emit('leave', p, why);
    }

    // ------------------------------------------------------------------ AI players (the host's own: game/aiplayers.js)
    // An AI player is a player of the session like any other, without a connection: the host's game moves it and its
    // states go out in the host's batches, so joiners see AI players exactly as they see people (with the AI mark).
    addBot(nick, col) {
        if (this.role !== 'host' || this.players.size >= this.max) return null;
        let id = 1;
        while (this.players.has(id)) id++;
        const p = { id, nick: cleanNick(nick, `AI ${id + 1}`), col: col ?? COLOURS[id % COLOURS.length], ed: 'ai', ai: true, car: null, peer: null, heard: performance.now() };
        this.players.set(id, p);
        this.broadcast({ t: 'join', p: pub(p) });
        this.emit('join', p);
        return p;
    }
    removeBot(id) { const p = this.players.get(id); if (p && p.ai) this.drop(id, 'left'); }
    // What an AI player does (a quick message, an emote, the horn, its car): to everyone, and to this game
    botEvent(m) {
        const p = this.players.get(m.id);
        if (!p || !p.ai) return;
        if (m.t === 'car') p.car = m.car;
        this.broadcast(m);
        this.emit(m.t, m.id, m.t === 'car' ? m.car : m.t === 'ride' ? m.car : m.k, m.n);
    }

    // ------------------------------------------------------------------ (round 31) the lobby, modes, races, corrections
    // This player's lobby line (ready, car, outfit): to everyone
    setLobby(l) {
        if (!this.active || this.me < 0) return;
        l.id = this.me;
        this.lobby.set(this.me, l);
        if (this.role === 'host') this.broadcast({ t: 'lob', l }); else if (this.hostPeer) this.hostPeer.send({ t: 'lob', l });
    }
    // (host) the mode: to everyone
    setMode(o) { if (this.role !== 'host') return; this.mode = o; this.broadcast({ t: 'mode', o }); }
    // (host) standings: to everyone
    sendResults(r, final) { if (this.role === 'host') this.broadcast({ t: 'res', r, final: !!final }); }
    // (host) put player id's car somewhere (the race grid): { x, y, z, yaw, why }
    sendFix(id, f) { const p = this.players.get(id); if (this.role === 'host' && p && p.peer) p.peer.send({ t: 'fix', ...f }); }
    // (joiner or host) a race checkpoint passed (i), at host time `at`
    claim(m) {
        if (!this.active || this.me < 0) return;
        m.id = this.me;
        if (this.role === 'host') this.emit(m.t, m); else if (this.hostPeer) this.hostPeer.send(m);
        if (m.t === 'jobp' && this.role === 'host') this.broadcast(m);
    }

    kick(id) {
        const p = this.players.get(id);
        if (this.role !== 'host' || !p) return;
        if (p.ai) { this.drop(id, 'kicked'); return; }
        if (!p.peer) return;
        if (p.tok) this.kicked.add(p.tok);
        this.kickCount++;
        p.peer.send({ t: 'kick' });
        const peer = p.peer;
        p.peer = null;
        setTimeout(() => { peer.onclose = null; peer.close('kicked'); }, 300);
        this.drop(id, 'kicked');
    }

    broadcast(m, except = -1, fast = false) {
        const s = JSON.stringify(m);
        for (const p of this.players.values()) if (p.peer && p.id !== except) p.peer.send(s, fast);
    }

    // ------------------------------------------------------------------ joiner
    async join(code) {
        this.role = 'join';
        const peer = this.hostPeer = new Peer(this.iceServers);
        peer.onmessage = (m, fast) => this.joinGot(m, fast);
        peer.onclose = (why) => this.end(this.me < 0 && why === 'lost' ? 'noconnect' : 'lost');
        peer.onopen = () => this.sayHello(peer);
        let r;
        try { r = await peer.answer(code); } catch (e) { r = { error: String(e.message || e) }; }
        if (r.error) { this.role = null; peer.onclose = null; peer.close('bad'); return r; }
        this.openBy = performance.now() + OPEN_MS;
        this.start();
        return r;
    }

    // (room codes) The joiner makes the offer: its invite code for the host's game. Then joinAnswer() with the answer.
    async joinOffer() {
        this.role = 'join';
        const peer = this.hostPeer = new Peer(this.iceServers);
        peer.onmessage = (m, fast) => this.joinGot(m, fast);
        peer.onclose = (why) => this.end(this.me < 0 && why === 'lost' ? 'noconnect' : 'lost');
        peer.onopen = () => this.sayHello(peer);
        try { return { code: await peer.offer() }; } catch (e) { this.role = null; peer.onclose = null; peer.close('bad'); return { error: String(e.message || e) }; }
    }
    sayHello(peer) {
        const h = { t: 'hello', v: PROTO, nick: cleanNick(this.nick), ed: this.ed, city: this.city, build: String(this.build || '').slice(0, 64) };
        if (this.tok) h.tok = this.tok;
        peer.send(h);
        this.status('Connected: saying hello to the host...');
    }
    async joinAnswer(code) {
        const err = await this.hostPeer.accept(code);
        if (err) return err;
        this.openBy = performance.now() + OPEN_MS;
        this.start();
        return {};
    }

    joinGot(m, fast) {
        const now = performance.now();
        if (fast) {
            if (this.me < 0) return;
            if (m[0] === 'Q') { this.clock.pong(m[1], m[3], now); return; }
            if (m[0] === 'D') return this.joinDelta(m, now);
            const list = m[0] === 'B' ? m : null;
            if (list) { for (let i = 1; i < list.length; i++) this.joinState(list[i], now); } else if (m[0] === 's') this.joinState(m, now);
            return;
        }
        if (m.t === 'welcome') {
            if (this.me >= 0) return;
            this.me = m.you;
            this.players.clear();
            for (const p of m.players) this.players.set(p.id, { ...p, car: null, heard: now });
            this.tok = m.tok || this.tok; this.room = m.room || this.room;
            if (m.mode) this.mode = m.mode;
            this.lobby.clear();
            if (m.lobby) for (const l of m.lobby) this.lobby.set(l.id, l);
            this.din = new DeltaIn();
            this.emit('welcome', m);
            return;
        }
        if (m.t === 'refuse') return this.end(m.why, m);
        if (this.me < 0) return;
        if (m.t === 'join') { if (!this.players.has(m.p.id) && m.p.id !== this.me) { const p = { ...m.p, car: null, heard: now }; this.players.set(p.id, p); this.emit('join', p); } }
        else if (m.t === 'leave') { const p = this.players.get(m.id); if (p && m.id !== this.me) { this.players.delete(m.id); this.emit('leave', p, m.why); } }
        else if (m.t === 'kick') this.end('kicked');
        else if (m.t === 'bye') this.end('host');
        else if (m.t === 'world') this.emit('world', m);
        else if (m.t === 'lob') { this.lobby.set(m.l.id, m.l); this.emit('lob', m.l); }
        else if (m.t === 'mode') { this.mode = m.o; this.emit('mode', m.o); }
        else if (m.t === 'res' || m.t === 'fix' || m.t === 'jobp') this.emit(m.t, m);
        else if (m.t === 'car' || m.t === 'ev' || m.t === 'ride') {
            if (m.id === this.me || !this.players.has(m.id)) return;
            if (m.t === 'car') this.players.get(m.id).car = m.car;
            this.emit(m.t, m.id, m.t === 'car' ? m.car : m.t === 'ride' ? m.car : m.k, m.n);
        }
    }
    // (round 31) the host's update: players' states and shared traffic cars
    joinDelta(m, now) {
        const r = this.din.decode(m);
        if (!r) return;
        this.netStats.dBytes += this.lastLen || 0; this.netStats.dMsgs++;
        for (const [id, q, look] of r.rows) {
            const s = dequantize(id, q);
            if (id < 256) { if (checkStateQ(s)) this.joinState(s, now); }
            else if (checkCarState(s)) this.emit('traffic', id, s, look);
        }
        for (const id of r.gone) if (id >= 256) this.emit('tgone', id);
    }
    joinState(s, now) {
        if (s[1] === this.me) return;
        const p = this.players.get(s[1]);
        if (!p) return;
        p.heard = now;
        this.emit('state', p.id, s);
    }

    // ------------------------------------------------------------------ both
    // What this player does (the game calls these): sent to the host, who passes it on; or from the host to everyone.
    sendEvent(m) {
        if (!this.active || this.me < 0) return;
        m.id = this.me;
        if (m.t === 'car') { const p = this.players.get(this.me); if (p) p.car = m.car; }
        if (this.role === 'host') this.broadcast(m); else if (this.hostPeer) this.hostPeer.send(m);
    }

    tick() {
        if (this.ended) return;
        const now = performance.now();
        // (how late the timer fires: a host whose game is busy ticks late)
        if (this.lastTick) { const late = Math.max(0, now - this.lastTick - 1000 / (this.hz || 15)); this.tickLate = this.tickLate === undefined ? late : this.tickLate + (late - this.tickLate) * 0.1; }
        this.lastTick = now; this.ticks++;
        if (this.onTick) { try { this.onTick(now); } catch (e) { console.error('[multiplayer] watch', e); } }
        if (this.ended) return;
        if (this.role === 'join') {
            const hp = this.hostPeer;
            if (this.me < 0) { if (now > this.openBy) this.end('noconnect'); return; }
            const s = this.getState ? this.getState() : null;
            if (s && this.ticks % (this.sendEvery || 1) === 0) { s[1] = this.me; hp.send(s, true); }
            // (round 31) which update this game has (the host builds on it), and the clock
            if (this.din && this.din.latest >= 0) hp.send(['A', this.din.latest], true);
            if (now - this.pingT >= PING_MS) {
                this.pingT = now;
                const seq = this.clock.ping(now);
                hp.send(['P', seq, Math.round(now * 10) / 10, Math.round(this.clock.rtt), Math.round(this.clock.loss * 1000), Math.round(this.viewDelay || 0)], true);
            }
            if (now - hp.lastHeard > DROP_MS) return this.end('lost');
        } else if (this.role === 'host') {
            const s = this.getState ? this.getState() : null;
            if (s) { s[1] = 0; this.latest.set(0, s); this.fresh.add(0); if (s[3] !== 2) this.hist.add(0, now, s[4], s[5], s[6]); }
            const bots = this.stepBots ? this.stepBots(1 / (this.hz || 15)) : null;
            if (bots) for (const b of bots) { const p = this.players.get(b[1]); if (!p || !p.ai) continue; p.heard = now; this.latest.set(b[1], b); this.fresh.add(b[1]); if (b[3] !== 2) this.hist.add(b[1], now, b[4], b[5], b[6]); this.emit('state', b[1], b); }
            this.sendUpdates(now);
            this.fresh.clear();
            if (now - this.worldT > WORLD_MS && this.getWorld) { this.worldT = now; const w = this.getWorld(); this.broadcast({ t: 'world', hour: w.hour, rate: w.rate, wx: w.wx, ht: Math.round(now), room: this.room || '' }); }
            for (const [k, v] of this.tokens) if (v.until < now) this.tokens.delete(k);
            // a pending invite that was answered but never opened
            const pend = this.pending;
            if (pend && pend.t && now - pend.t > OPEN_MS) { this.pending = null; pend.peer.onclose = null; pend.peer.close('timeout'); this.status('Could not connect. You may be on different networks, or the network blocks direct connections (common on school Wi-Fi). Try the same Wi-Fi, check that "Internet connection help" is on in both games, and make a new invite.'); }
            for (const p of [...this.players.values()]) if (p.peer && now - p.peer.lastHeard > DROP_MS) this.drop(p.id, 'lost');
            for (const peer of [...this.opening]) if (now > peer.helloBy) { this.opening.delete(peer); peer.close('timeout'); }
        }
        // "connection lost..." after 3 s without news
        for (const p of this.players.values()) {
            if (p.id === this.me) continue;
            const stale = now - p.heard > STALE_MS;
            if (stale !== !!p.stale) { p.stale = stale; this.emit('stale', p.id, stale); }
        }
    }
    // (round 31, host) each joiner's update: everyone's latest state but their own and the shared traffic near them, as
    // differences from what they confirmed, nearest first (net/delta.js)
    sendUpdates(now) {
        const rows = this._rows || (this._rows = new Map());
        rows.clear();
        for (const [id, m] of this.latest) {
            const q = quantize(m);
            if (!q) continue;
            const at = this.posOf(id);
            rows.set(id, { q, x: at ? at.x : 0, z: at ? at.z : 0, player: true });
        }
        let cars = null;
        let anyNear = false;
        for (const p of this.players.values()) if (p.peer) anyNear = true;
        if (anyNear && this.getTraffic) cars = this.getTraffic();
        if (cars && this.trafficCap > 0 && cars.length > this.trafficCap) cars = cars.slice(0, this.trafficCap);
        if (cars) for (const c of cars) rows.set(c.id, { q: c.q, look: c.look, x: c.x, z: c.z, player: false });
        const interest = this._int || (this._int = new Set());
        const R2 = this.trafficR * this.trafficR;
        for (const p of this.players.values()) {
            if (!p.peer || !p.dout) continue;
            const at = this.posOf(p.id);
            interest.clear();
            for (const [id, r] of rows) {
                if (id === p.id) continue;
                if (r.player) interest.add(id);
                else if (at && (r.x - at.x) ** 2 + (r.z - at.z) ** 2 < R2 && this.shareTo(p, at)) interest.add(id);
            }
            const msg = p.dout.encode(rows, at, interest);
            if (!msg) continue;
            const txt = JSON.stringify(msg);
            if (p.peer.send(txt, true)) { this.netStats.dBytes += txt.length; this.netStats.dMsgs++; p.bytes = (p.bytes || 0) + txt.length; }
        }
    }
    // where player id is (a passenger: where their driver is), from their latest state
    posOf(id, depth = 0) {
        const m = this.latest.get(id);
        if (!m) return null;
        if (m[3] === 2) return depth < 2 ? this.posOf(m[4], depth + 1) : null;
        return { x: m[4], z: m[6] };
    }
    // (shared traffic) a joiner gets the host's traffic only near the host, where the host's game has traffic at all
    shareTo(p, at) {
        const h = this.posOf(0);
        return !!h && (at.x - h.x) ** 2 + (at.z - h.z) ** 2 < (this.shareR || 260) ** 2;
    }

    leave(why = 'left') {
        if (this.ended) return;
        if (this.role === 'host') this.broadcast({ t: 'bye' });
        else if (this.hostPeer) this.hostPeer.send({ t: 'bye' });
        // (a moment for the goodbye to go out before the connections close)
        const peers = [...this.players.values()].map((p) => p.peer).filter(Boolean);
        if (this.hostPeer) peers.push(this.hostPeer);
        if (this.pending) peers.push(this.pending.peer);
        for (const peer of this.opening) peers.push(peer);
        for (const peer of peers) peer.onclose = null;
        setTimeout(() => { for (const peer of peers) peer.close('left'); }, 250);
        this.end(why);
    }

    end(why, m) {
        if (this.ended) return;
        this.ended = true;
        clearInterval(this.timer); this.timer = 0;
        if (this.hostPeer) { this.hostPeer.onclose = null; if (why !== 'left') this.hostPeer.close(why); }
        if (why !== 'left') for (const p of this.players.values()) if (p.peer) { p.peer.onclose = null; p.peer.close(why); }
        if (this.pending && why !== 'left') { this.pending.peer.onclose = null; this.pending.peer.close(why); }
        if (why !== 'left') for (const peer of this.opening) { peer.onclose = null; peer.close(why); }
        this.emit('ended', why, m);
    }
}

const pub = (p) => (p.ai ? { id: p.id, nick: p.nick, col: p.col, ed: p.ed, ai: true } : { id: p.id, nick: p.nick, col: p.col, ed: p.ed });
