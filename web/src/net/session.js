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

import { Peer } from './peer.js';
import { PROTO, MAX_PLAYERS, COLOURS, cleanNick } from './protocol.js';

const OPEN_MS = 20000;          // a connection that has not opened by then has failed
const STALE_MS = 3000;          // "connection lost..." on the name tag
const DROP_MS = 10000;          // the player is taken out
const WORLD_MS = 2000;          // the host's clock and weather
const JUMP_M = 120;             // a position this far from the last one within a second is refused (not a plane)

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
        if (this.players.size >= MAX_PLAYERS) return { error: `This session is full (${MAX_PLAYERS} players).` };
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
        if (this.players.size + this.opening.size >= MAX_PLAYERS) return { error: `This session is full (${MAX_PLAYERS} players).` };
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
            if (peer.id === undefined || m[0] !== 's' || m[1] !== peer.id) return;
            const p = this.players.get(peer.id);
            if (!p) return;
            if (!this.plausible(p, m)) return;
            p.heard = performance.now();
            this.latest.set(p.id, m); this.fresh.add(p.id);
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
        const refuse = (why, extra) => { peer.send({ t: 'refuse', why, ...extra }); setTimeout(() => peer.close('refused'), 400); this.status(why === 'version' ? `A player with another version (${m.v}) tried to join: this game has version ${PROTO}.` : why === 'city' ? `A player in another city tried to join (they are in ${m.city}).` : 'The session is full.'); };
        if (m.v !== PROTO) return refuse('version', { v: PROTO });
        if (m.city !== this.city) return refuse('city', { city: this.city });
        if (this.players.size >= MAX_PLAYERS) return refuse('full');
        let id = 1;
        while (this.players.has(id)) id++;
        let nick = cleanNick(m.nick, `Player ${id + 1}`);
        const taken = new Set([...this.players.values()].map((p) => p.nick));
        if (taken.has(nick)) nick = `${nick.slice(0, 13)} ${id + 1}`;
        const p = { id, nick, col: COLOURS[id % COLOURS.length], ed: m.ed, car: null, peer, heard: performance.now() };
        peer.id = id;
        this.players.set(id, p);
        const w = this.getWorld ? this.getWorld() : { hour: 12, rate: 0, wx: 'clear' };
        peer.send({ t: 'welcome', you: id, players: [...this.players.values()].map(pub), city: this.city, hour: w.hour, rate: w.rate, wx: w.wx });
        for (const q of this.players.values()) if (q.id !== id && q.car) peer.send({ t: 'car', id: q.id, car: q.car });
        this.broadcast({ t: 'join', p: pub(p) }, id);
        this.emit('join', p);
        this.status(`${nick} joined.`);
    }

    hostLost(peer, why) {
        this.opening.delete(peer);
        if (this.pending && this.pending.peer === peer) { this.pending = null; this.status('That invite could not connect. Make a new invite and try again.'); return; }
        if (peer.id !== undefined && this.players.has(peer.id)) this.drop(peer.id, why === 'kicked' ? 'kicked' : 'lost');
    }

    drop(id, why) {
        const p = this.players.get(id);
        if (!p || id === this.me) return;
        this.players.delete(id); this.latest.delete(id); this.fresh.delete(id);
        if (p.peer) { p.peer.onclose = null; p.peer.close(why); }
        if (this.role === 'host') this.broadcast({ t: 'leave', id, why });
        this.emit('leave', p, why);
    }

    // ------------------------------------------------------------------ AI players (the host's own: game/aiplayers.js)
    // An AI player is a player of the session like any other, without a connection: the host's game moves it and its
    // states go out in the host's batches, so joiners see AI players exactly as they see people (with the AI mark).
    addBot(nick, col) {
        if (this.role !== 'host' || this.players.size >= MAX_PLAYERS) return null;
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

    kick(id) {
        const p = this.players.get(id);
        if (this.role !== 'host' || !p) return;
        if (p.ai) { this.drop(id, 'kicked'); return; }
        if (!p.peer) return;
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
        peer.onopen = () => { peer.send({ t: 'hello', v: PROTO, nick: cleanNick(this.nick), ed: this.ed, city: this.city, build: String(this.build || '').slice(0, 64) }); this.status('Connected: saying hello to the host...'); };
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
        peer.onopen = () => { peer.send({ t: 'hello', v: PROTO, nick: cleanNick(this.nick), ed: this.ed, city: this.city, build: String(this.build || '').slice(0, 64) }); this.status('Connected: saying hello to the host...'); };
        try { return { code: await peer.offer() }; } catch (e) { this.role = null; peer.onclose = null; peer.close('bad'); return { error: String(e.message || e) }; }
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
            const list = m[0] === 'B' ? m : null;
            if (list) { for (let i = 1; i < list.length; i++) this.joinState(list[i], now); } else this.joinState(m, now);
            return;
        }
        if (m.t === 'welcome') {
            if (this.me >= 0) return;
            this.me = m.you;
            this.players.clear();
            for (const p of m.players) this.players.set(p.id, { ...p, car: null, heard: now });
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
        else if (m.t === 'car' || m.t === 'ev' || m.t === 'ride') {
            if (m.id === this.me || !this.players.has(m.id)) return;
            if (m.t === 'car') this.players.get(m.id).car = m.car;
            this.emit(m.t, m.id, m.t === 'car' ? m.car : m.t === 'ride' ? m.car : m.k, m.n);
        }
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
        if (this.role === 'join') {
            const hp = this.hostPeer;
            if (this.me < 0) { if (now > this.openBy) this.end('noconnect'); return; }
            const s = this.getState ? this.getState() : null;
            if (s) { s[1] = this.me; hp.send(s, true); }
            if (now - hp.lastHeard > DROP_MS) return this.end('lost');
        } else if (this.role === 'host') {
            const s = this.getState ? this.getState() : null;
            if (s) { s[1] = 0; this.latest.set(0, s); this.fresh.add(0); }
            const bots = this.stepBots ? this.stepBots(1 / (this.hz || 15)) : null;
            if (bots) for (const b of bots) { const p = this.players.get(b[1]); if (!p || !p.ai) continue; p.heard = now; this.latest.set(b[1], b); this.fresh.add(b[1]); this.emit('state', b[1], b); }
            // each joiner gets everyone's fresh state but their own, in one message
            for (const p of this.players.values()) {
                if (!p.peer) continue;
                const B = ['B'];
                for (const id of this.fresh) if (id !== p.id) B.push(this.latest.get(id));
                if (B.length > 1) p.peer.send(JSON.stringify(B), true);
            }
            this.fresh.clear();
            if (now - this.worldT > WORLD_MS && this.getWorld) { this.worldT = now; const w = this.getWorld(); this.broadcast({ t: 'world', hour: w.hour, rate: w.rate, wx: w.wx }); }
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
