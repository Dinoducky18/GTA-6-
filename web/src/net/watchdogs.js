// Round 31 (multiplayer): watchdogs. Twenty small checks, each with ONE job, that look after a session while it runs.
// Each one: notices one kind of trouble, fixes it itself where that is safe (and only then), and writes one plain line
// in the log ("[mp watch] <name>: <what>"). No two do the same job.
//
// They run off the frame: on the session's own tick (net/session.js, 10-15 times a second, a timer, not the drawing),
// staggered (each has its own interval and its own offset, so they rarely fall on the same tick) and within a time
// budget per tick (BUDGET_MS; Mini less): a watchdog that would go over waits for the next tick. Their cost is measured
// (Watch.stats) and reported.
//
// They see the session through a small context (game/multiplayer.js watchContext() makes it), so each can be tested on
// its own in node with a fake context (web/test/r31watch.test.mjs):
//   ctx.S          the Session (net/session.js)
//   ctx.remotes    Map id -> the game's friend (track, s, has, car, outfit ...)
//   ctx.now        performance.now()
//   ctx.mp         the game side: hidden(R), resetTrack(R), removeRemote(id), unride(), newRoomCode(), stopRejoin(),
//                  restartRoom(), worldState() -> { hour, wantHour, wx, wantWx }, fixWorld(), inWorld(x, z),
//                  outfits (count), emotes (list of clip names), clipOk(name), endMode(), kick(id), status(text)
// A watchdog returns nothing when all is well, or { note, fixed } (fixed: true when it changed something).

import { QUICK, EMOTES, cleanNick, nickOk } from './protocol.js';

export const BUDGET_MS = 0.6;          // per tick, all watchdogs together (Mini: 0.3)

// The tables that must never change in a running game (preset messages only: business rule 5.3)
const PRESET_SIG = QUICK.join('|') + '#' + EMOTES.map((e) => e[0]).join('|');

export const DOGS = [
    // 1 -------------------------------------------------------------------------------------------------------------
    {
        name: 'update rate', job: 'the host\'s updates arrive often enough (joiner)', every: 2000, roles: ['join'],
        run(ctx, st) {
            const S = ctx.S, din = S.din;
            if (!din) return;
            const got = din.got, dt = st.t ? (ctx.now - st.t) / 1000 : 0;
            const rate = st.t && dt > 0 ? (got - st.got) / dt : -1;
            st.got = got; st.t = ctx.now;
            if (rate < 0) return;
            const want = (S.hz || 15) * 0.3;
            const slow = rate < want;
            // fix: friends shown further back while updates are thin (a bigger buffer, no jumps), normal again after
            if (slow !== !!st.slow) {
                st.slow = slow;
                for (const R of ctx.remotes.values()) if (R.track) R.track.floor = slow ? 250 : 0;
                return { note: slow ? `only ${rate.toFixed(1)} updates a second from the host: friends shown a little further back` : `updates back to ${rate.toFixed(1)} a second`, fixed: true };
            }
        },
    },
    // 2 -------------------------------------------------------------------------------------------------------------
    {
        name: 'line', job: 'loss and jitter spikes: send less while the line is bad (joiner)', every: 1500, roles: ['join'],
        run(ctx, st) {
            const S = ctx.S, c = S.clock;
            if (!c.ok) return;
            const bad = c.loss > 0.1 || c.jitter > 120, good = c.loss < 0.04 && c.jitter < 60;
            const want = bad ? 2 : good ? 1 : S.sendEvery || 1;
            if (want !== (S.sendEvery || 1)) {
                S.sendEvery = want;
                return { note: want === 2 ? `line poor (${Math.round(c.loss * 100)} % lost, jitter ${Math.round(c.jitter)} ms): sending half as often` : 'line better: sending at the full rate again', fixed: true };
            }
        },
    },
    // 3 -------------------------------------------------------------------------------------------------------------
    {
        name: 'clock drift', job: 'the session clock stays steady (joiner)', every: 3000, roles: ['join'],
        run(ctx, st) {
            const c = ctx.S.clock;
            if (!c.ok) return;
            const prev = st.off;
            st.off = c.offset;
            if (prev === undefined) return;
            // a jump of more than 80 ms in 3 s that a change of the round trip does not explain: start the clock again
            if (Math.abs(c.offset - prev) > 80 + c.rtt * 0.25) {
                c.samples.length = 0; c.ok = false;
                return { note: `the host's clock moved ${Math.round(c.offset - prev)} ms: measuring it again`, fixed: true };
            }
        },
    },
    // 4 -------------------------------------------------------------------------------------------------------------
    {
        name: 'snaps', job: 'friends do not keep jumping: more buffer for one that does', every: 5000,
        run(ctx, st) {
            const notes = [];
            for (const [id, R] of ctx.remotes) {
                const T = R.track;
                if (!T || !T.stats) continue;
                const k = `c${id}`, n = T.stats.corrections + T.stats.teleports, prev = st[k] ?? n;
                st[k] = n;
                const perMin = (n - prev) * 12;
                if (perMin > 20 && (T.floor || 0) < 400) { T.floor = Math.min(400, (T.floor || 0) + 60); notes.push(`${R.nick || id}: ${perMin} corrections a minute, buffer +60 ms`); }
            }
            if (notes.length) return { note: notes.join('; '), fixed: true };
        },
    },
    // 5 -------------------------------------------------------------------------------------------------------------
    {
        name: 'world sync', job: 'time of day and weather match the host\'s (joiner)', every: 4000, roles: ['join'],
        run(ctx) {
            const w = ctx.mp.worldState();
            if (!w || w.wantHour === undefined) return;
            let d = Math.abs(w.hour - w.wantHour); d = Math.min(d, 24 - d);
            if (d > 0.1 || (w.wantWx && w.wx !== w.wantWx)) { ctx.mp.fixWorld(); return { note: `out of step with the host (${d.toFixed(2)} h${w.wantWx && w.wx !== w.wantWx ? `, weather ${w.wx} not ${w.wantWx}` : ''}): set again`, fixed: true }; }
        },
    },
    // 6 -------------------------------------------------------------------------------------------------------------
    {
        name: 'position desync', job: 'a friend drawn far from their latest news is put back on it', every: 2500,
        run(ctx, st) {
            const notes = [];
            for (const [id, R] of ctx.remotes) {
                const L = R.track && R.track.list, s = R.s;
                if (!L || !L.length || !R.has || s.mode === 2) { st[id] = 0; continue; }
                const last = L[L.length - 1];
                if (last.mode === 2 || ctx.now - (last.arr || 0) > 1500) { st[id] = 0; continue; }
                const d = Math.hypot(s.x - last.x, s.z - last.z);
                // (far behind for two checks in a row while news is fresh: the drawing is stuck, not just delayed)
                st[id] = d > 40 ? (st[id] || 0) + 1 : 0;
                if (st[id] >= 2) { ctx.mp.resetTrack(R); st[id] = 0; notes.push(`${R.nick || id} was drawn ${d.toFixed(0)} m from their latest place`); }
            }
            if (notes.length) return { note: `${notes.join('; ')}: drawn afresh`, fixed: true };
        },
    },
    // 7 -------------------------------------------------------------------------------------------------------------
    {
        name: 'slots', job: 'the player list is whole: no doubles, not over the limit, the lobby only of players in', every: 3000,
        run(ctx) {
            const S = ctx.S, notes = [];
            let fixed = false;
            for (const id of [...S.lobby.keys()]) if (!S.players.has(id)) { S.lobby.delete(id); fixed = true; notes.push(`lobby line of a player gone (${id}) removed`); }
            const nicks = new Map();
            for (const p of S.players.values()) { if (nicks.has(p.nick)) notes.push(`two players named ${p.nick}`); nicks.set(p.nick, p.id); }
            if (S.me >= 0 && !S.players.has(S.me)) notes.push('this player is missing from the list');
            if (S.players.size > S.max) notes.push(`${S.players.size} players over the limit of ${S.max}`);
            if (S.role === 'host' && S.players.size > S.max) {
                // (the newest beyond the limit goes: the host's own and the earliest stay)
                const extra = [...S.players.keys()].filter((id) => id !== S.me).sort((a, b) => b - a).slice(0, S.players.size - S.max);
                for (const id of extra) ctx.mp.kick(id);
                fixed = true;
            }
            if (notes.length) return { note: notes.join('; '), fixed };
        },
    },
    // 8 -------------------------------------------------------------------------------------------------------------
    {
        name: 'zombies', job: 'no figure or car left on screen for a player who is gone', every: 3000,
        run(ctx) {
            const gone = [...ctx.remotes.keys()].filter((id) => !ctx.S.players.has(id));
            for (const id of gone) ctx.mp.removeRemote(id);
            if (gone.length) return { note: `${gone.length} figure(s) of players no longer in the session removed`, fixed: true };
        },
    },
    // 9 -------------------------------------------------------------------------------------------------------------
    {
        name: 'heartbeat', job: 'a connection that is closed is not kept as a player (host)', every: 2000, roles: ['host'],
        run(ctx) {
            const S = ctx.S, notes = [];
            for (const p of [...S.players.values()]) {
                if (!p.peer || p.id === S.me) continue;
                if (p.peer.closed) { S.drop(p.id, 'lost'); notes.push(`${p.nick}: connection closed, taken out`); }
                else if (ctx.now - p.peer.lastHeard > 5000) notes.push(`${p.nick}: silent for ${((ctx.now - p.peer.lastHeard) / 1000).toFixed(0)} s`);
            }
            if (notes.length) return { note: notes.join('; '), fixed: notes.some((n) => /taken out/.test(n)) };
        },
    },
    // 10 ------------------------------------------------------------------------------------------------------------
    {
        name: 'reconnect loop', job: 'a line that keeps dropping is not retried for ever', every: 4000,
        run(ctx, st) {
            const n = ctx.mp.rejoins();          // reconnects started in the last 5 minutes
            if (n >= 4 && ctx.mp.rejoining()) { ctx.mp.stopRejoin('The connection keeps dropping: reconnecting stopped. Join again with the room code when the line is better.'); return { note: `${n} reconnects in 5 minutes: stopped`, fixed: true }; }
            if (n >= 3 && !st.warned) { st.warned = true; return { note: `${n} reconnects in 5 minutes` }; }
        },
    },
    // 11 ------------------------------------------------------------------------------------------------------------
    {
        name: 'new host', job: 'after taking over as host, the room code really works', every: 5000, roles: ['host'],
        run(ctx) {
            if (!ctx.mp.migrated()) return;
            if (!ctx.mp.roomOpen()) { ctx.mp.restartRoom(); return { note: 'the room code was not open after taking over: opened again', fixed: true }; }
        },
    },
    // 12 ------------------------------------------------------------------------------------------------------------
    {
        name: 'bandwidth', job: 'each joiner\'s updates stay within the budget (host)', every: 2000, roles: ['host'],
        run(ctx, st) {
            const S = ctx.S, notes = [];
            const cap = S.bwCap || 16000;          // bytes a second per joiner (Mini host: 6000)
            for (const p of S.players.values()) {
                if (!p.peer || !p.dout) continue;
                const k = `b${p.id}`, prev = st[k] || { bytes: p.bytes || 0, t: ctx.now };
                const rate = ctx.now > prev.t ? ((p.bytes || 0) - prev.bytes) / ((ctx.now - prev.t) / 1000) : 0;
                st[k] = { bytes: p.bytes || 0, t: ctx.now };
                const base = S.budget || 40;
                if (rate > cap && p.dout.budget > 8) { p.dout.budget = Math.max(8, Math.floor(p.dout.budget * 0.7)); notes.push(`${p.nick}: ${(rate / 1000).toFixed(1)} KB/s, at most ${p.dout.budget} things an update`); }
                else if (rate < cap * 0.5 && p.dout.budget < base) p.dout.budget = Math.min(base, p.dout.budget + 4);
            }
            if (notes.length) return { note: notes.join('; '), fixed: true };
        },
    },
    // 13 ------------------------------------------------------------------------------------------------------------
    {
        name: 'bad messages', job: 'broken, oversized or flooding messages: counted, and a flooding player removed (host)', every: 5000,
        run(ctx, st) {
            const S = ctx.S, notes = [];
            const peers = S.role === 'host' ? [...S.players.values()].filter((p) => p.peer).map((p) => [p, p.peer]) : S.hostPeer ? [[S.players.get(0) || { nick: 'host', id: 0 }, S.hostPeer]] : [];
            for (const [p, peer] of peers) {
                const k = `d${p.id}`, n = peer.dropped - (st[k] ?? peer.dropped);
                st[k] = peer.dropped;
                if (n > 300 && S.role === 'host') { ctx.mp.kick(p.id); notes.push(`${p.nick}: ${n} bad messages in 5 s, removed`); }
                else if (n > 50) notes.push(`${p.nick}: ${n} bad messages dropped in 5 s`);
            }
            if (notes.length) return { note: notes.join('; '), fixed: notes.some((x) => /removed/.test(x)) };
        },
    },
    // 14 ------------------------------------------------------------------------------------------------------------
    {
        name: 'presets only', job: 'quick messages and emotes stay the preset ones; nicknames stay clean', every: 6000,
        run(ctx) {
            const notes = [];
            if (QUICK.join('|') + '#' + EMOTES.map((e) => e[0]).join('|') !== PRESET_SIG) notes.push('the preset messages were changed: the game must be reloaded');
            for (const p of ctx.S.players.values()) {
                if (cleanNick(p.nick, '') !== p.nick || !nickOk(p.nick)) { const was = p.nick; p.nick = cleanNick(p.nick, `Player ${p.id + 1}`); notes.push(`a nickname that broke the rules (${was.length} characters) shown as ${p.nick}`); }
            }
            if (notes.length) return { note: notes.join('; '), fixed: true };
        },
    },
    // 15 ------------------------------------------------------------------------------------------------------------
    {
        name: 'removed stay out', job: 'a player the host removed cannot come back (host)', every: 2000, roles: ['host'],
        run(ctx, st) {
            const S = ctx.S, notes = [];
            for (const p of [...S.players.values()]) if (p.tok && S.kicked && S.kicked.has(p.tok)) { ctx.mp.kick(p.id); notes.push(`${p.nick} had been removed: removed again`); }
            // after the host removes a person, the room code is changed once, so the code they know no longer works
            const k = S.kickCount || 0;
            if (k > (st.k || 0)) { st.k = k; if (ctx.mp.hasRoom()) { ctx.mp.newRoomCode(); notes.push('a player was removed: new room code made (players in the session stay)'); } }
            if (notes.length) return { note: notes.join('; '), fixed: true };
        },
    },
    // 16 ------------------------------------------------------------------------------------------------------------
    {
        name: 'bounds', job: 'nobody is drawn off the map, under the ground or at a broken place', every: 1500,
        run(ctx, st) {
            const notes = [];
            for (const [id, R] of ctx.remotes) {
                const s = R.s;
                if (!R.track || !R.track.list || !R.track.list.length || s.mode === 2 || s.x === undefined) continue;
                const bad = !Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.y) || s.y < -60 || !ctx.mp.inWorld(s.x, s.z);
                if (bad !== !!st[id]) { st[id] = bad; ctx.mp.hidden(R, bad); notes.push(bad ? `${R.nick || id} reported a place off the map: hidden until back` : `${R.nick || id} back on the map`); }
            }
            if (notes.length) return { note: notes.join('; '), fixed: true };
        },
    },
    // 17 ------------------------------------------------------------------------------------------------------------
    {
        name: 'race state', job: 'a race or job never hangs: ended when its time is long past', every: 5000,
        run(ctx) {
            const S = ctx.S, M = S.mode || {}, now = S.hostNow(ctx.now);
            if (S.role === 'host') {
                if (M.m === 'race' && (M.state === 'count' || M.state === 'on') && M.at !== undefined && now > M.at + (M.limit || 15 * 60000)) { ctx.mp.endMode(); return { note: 'a race still open 15 minutes after its start: ended', fixed: true }; }
                if (M.m === 'coop' && M.state === 'on' && M.until !== undefined && now > M.until + 15000) { ctx.mp.endMode(); return { note: 'a co-op job past its time: ended', fixed: true }; }
            } else if (ctx.mp.modeLeft && ctx.mp.modeLeft()) return { note: 'this game still ran a mode the host had ended: ended here too', fixed: true };
        },
    },
    // 18 ------------------------------------------------------------------------------------------------------------
    {
        name: 'pack data', job: 'outfits and emotes in use are ones this game has', every: 6000,
        run(ctx) {
            const notes = [];
            for (const [id, R] of ctx.remotes) if (R.outfit >= 0 && R.outfit >= ctx.mp.outfits) { R.outfit = -1; notes.push(`${R.nick || id}: an outfit this game does not have, session colour shown`); }
            const mine = ctx.S.lobby.get(ctx.S.me);
            if (mine && mine.outfit > 0 && mine.outfit >= ctx.mp.outfits) { ctx.mp.resetOutfit(); notes.push('your outfit is not in this game\'s pack: reset'); }
            for (const c of ctx.mp.emotes) if (!ctx.mp.clipOk(c)) notes.push(`emote clip ${c} missing`);
            if (notes.length) return { note: notes.join('; '), fixed: notes.some((n) => !/missing/.test(n)) };
        },
    },
    // 19 ------------------------------------------------------------------------------------------------------------
    {
        name: 'seats', job: 'nobody rides in a car that is not being driven, or two at once', every: 1500,
        run(ctx, st) {
            const ride = ctx.mp.ride();
            if (!ride) { st.bad = 0; return; }
            const R = ctx.remotes.get(ride.id);
            const ok = R && R.car && R.has && R.s.mode === 1;
            st.bad = ok ? 0 : (st.bad || 0) + 1;
            if (st.bad >= 2) { ctx.mp.unride(); st.bad = 0; return { note: 'riding in a friend\'s car that is no longer driven: out of it', fixed: true }; }
        },
    },
    // 20 ------------------------------------------------------------------------------------------------------------
    {
        name: 'host load', job: 'a host whose game is slow sends less (host)', every: 2000, roles: ['host'],
        run(ctx, st) {
            const S = ctx.S, iv = S.tickLate;           // the smoothed lateness of the host's tick (ms)
            if (iv === undefined) return;
            const slow = iv > 1000 / (S.hz || 15), ok = iv < 300 / (S.hz || 15);
            if (slow && !st.slow) { st.slow = true; S.trafficCap = 8; return { note: `the host's game is slow (ticks ${iv.toFixed(0)} ms late): fewer shared traffic cars`, fixed: true }; }
            if (ok && st.slow) { st.slow = false; S.trafficCap = 0; return { note: 'the host\'s game keeps up again: shared traffic back to normal', fixed: true }; }
        },
    },
];

// The runner: one per session
export class Watch {
    constructor(ctx, o = {}) {
        this.ctx = ctx;
        this.budget = o.budget || BUDGET_MS;
        this.dogs = DOGS.map((d, i) => ({ d, st: {}, next: 0, off: (i * 97) % d.every, runs: 0, ms: 0, fixes: 0, notes: 0 }));
        this.log = [];
        this.stats = { ticks: 0, ms: 0, max: 0, deferred: 0 };
        this.quiet = !!o.quiet;
    }
    // One network tick: the watchdogs that are due, as long as the budget lasts
    step(now) {
        const ctx = this.ctx, S = ctx.S, role = S.role;
        ctx.now = now;
        const t0 = performance.now();
        let used = 0;
        for (const w of this.dogs) {
            if (!w.next) w.next = now + w.off;
            if (now < w.next) continue;
            if (w.d.roles && !w.d.roles.includes(role)) { w.next = now + w.d.every; continue; }
            if (used > this.budget) { this.stats.deferred++; break; }
            const a = performance.now();
            let r;
            try { r = w.d.run(ctx, w.st); } catch (e) { r = { note: `failed: ${e.message}` }; }
            const ms = performance.now() - a;
            used += ms; w.ms += ms; w.runs++;
            w.next = now + w.d.every;
            if (r && r.note) this.note(w, r, now);
        }
        const ms = performance.now() - t0;
        this.stats.ticks++; this.stats.ms += ms; if (ms > this.stats.max) this.stats.max = ms;
    }
    note(w, r, now) {
        w.notes++; if (r.fixed) w.fixes++;
        const line = `[mp watch] ${w.d.name}: ${r.note}`;
        this.log.push({ t: now, name: w.d.name, note: r.note, fixed: !!r.fixed });
        if (this.log.length > 60) this.log.shift();
        if (!this.quiet) console.info(line);
    }
    report() { return this.dogs.map((w) => ({ name: w.d.name, job: w.d.job, every: w.d.every, runs: w.runs, avgMs: w.runs ? w.ms / w.runs : 0, notes: w.notes, fixes: w.fixes })); }
}
