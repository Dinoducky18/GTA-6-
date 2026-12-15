// Round 31 (multiplayer): the lobby and the session's modes, made from the game's own activities.
//
//   lobby      each player says Ready, chooses a car (one of this edition's own cars) and an outfit (the multiplayer
//              pack's list; without the pack, the player's session colour); the host chooses the mode and starts it
//   free roam  as before: everyone does what they like
//   race       one of the game's own street races (game/activities.js: the same checkpoints in every edition of a
//              city). The host puts everyone on a grid behind the start line, one behind the other, and sets the moment
//              of GO on the host's clock (net/clock.js): every screen counts down to the same moment. Each game reports
//              every checkpoint it passes with the host's time; the host checks the claim against where that player
//              really was at that moment (lag compensation, net/lagcomp.js) and keeps the standings, which everyone sees.
//              A player more than GRID_FIX_M from their grid place when the countdown begins is put back by the host
//              (a 'fix', smoothed on that player's screen: server reconciliation)
//   co-op job  a taxi shift for everyone (the game's own taxi job, game/jobs.js), the fares pooled: the team wins when
//              the fares together reach the goal before the time runs out
//
// Joining in progress: a newcomer is told the mode in the welcome; a race already counting down or running is watched
// (the next one is theirs), a co-op job is joined at once. AI players are not in races or jobs (they keep roaming).
// Nothing here runs outside a session.

import { SPECS } from '../vehicles/carmodels.js';
import { MINI, MINI_TRAFFIC_KINDS } from '../core/edition.js';

const COUNT_MS = 6000;          // from the start to GO
const GRID_GAP = 9;             // metres between grid places
const GRID_FIX_M = 6;           // further than this from the grid place: put back by the host
const CP_REACH = 16;            // a checkpoint claim is good within this of the gate (the gate's radius is 9; a margin for the line)
const COOP_MS = 6 * 60000;      // a co-op job's time
const WAIT_MS = 1500;           // the longest a claim waits for the player's positions to come in
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;

// The cars a player may choose in the lobby: those this edition has (Mini: its four shared models)
export function carChoices() {
    const want = MINI ? MINI_TRAFFIC_KINDS : ['saloon', 'hatch', 'coupe', 'muscle', 'sports', 'super', 'suv', 'pickup', 'van', 'taxi'];
    return want.filter((k) => SPECS[k] && (SPECS[k].type === undefined || SPECS[k].type === 'car'));
}

export class Modes {
    constructor(mp) {
        this.mp = mp;
        this.game = mp.game;
        this.race = null;          // { race, at, grid, mySlot, sent, watching }
        this.coop = null;          // { until, goal, fares: Map }
        this.stand = new Map();    // (host) id -> { idx, fin }
        this.results = null;       // the latest standings [[id, finishSecs | -1, checkpoints]]
        this.fixing = null;        // a correction being eased in: { x, y, z, yaw, t }
        this.lastFares = 0;
        this.box = null;
    }
    get S() { return this.mp.session; }
    hostNow() { return this.S ? this.S.hostNow(performance.now()) : performance.now(); }

    // ------------------------------------------------------------------ the lobby (my line)
    my() {
        const S = this.S;
        return (S && S.lobby.get(S.me)) || { id: S ? S.me : 0, ready: false, car: this.mp.settings().mpCar || carChoices()[0] || 'saloon', outfit: this.mp.settings().mpOutfit | 0 };
    }
    setMine(patch) {
        const l = { ...this.my(), ...patch };
        const s = this.mp.settings();
        if (patch.car) s.mpCar = patch.car;
        if (patch.outfit !== undefined) s.mpOutfit = patch.outfit;
        this.S.setLobby({ id: this.S.me, ready: !!l.ready, car: String(l.car).slice(0, 32), outfit: l.outfit | 0 });
        this.mp.onOutfit && this.mp.onOutfit(this.S.me, l.outfit | 0);
    }
    allReady() {
        const S = this.S;
        for (const p of S.players.values()) if (!p.ai && !(S.lobby.get(p.id) || {}).ready) return false;
        return true;
    }

    // The races on offer: the game's own (ids 0-99) and the pack's circuits for this city (ids 100 and up)
    raceList() {
        const own = (this.game.activities && this.game.activities.races) || [];
        const km = (r) => `${r.name} (${(r.len / 1000).toFixed(1)} km)`;
        return [...own.map((r) => ({ id: r.id, name: r.name })), ...this.mp.pack.races.map((r, i) => ({ id: 100 + i, name: km(r) })), ...this.mp.pack.racesMini.map((r, i) => ({ id: 300 + i, name: `${km(r)}, all editions` }))];
    }
    // A race by id, as game/activities.js runs it; a pack circuit is made into one here, and checked against the roads
    // (its start within 25 m of a street, every checkpoint within 30 m): null when it does not fit this game's map
    raceById(id) {
        const g = this.game, act = g.activities;
        if (id < 100) return act && act.races ? act.races.find((r) => r.id === id) || null : null;
        this.packRaces = this.packRaces || new Map();
        if (this.packRaces.has(id)) return this.packRaces.get(id);
        const c = id >= 300 ? this.mp.pack.racesMini[id - 300] : this.mp.pack.races[id - 100];
        let race = null;
        if (c) {
            const plan = g.world.plan, nr = plan.nearestRoad(c.start[0], c.start[1], 25);
            const near = (x, z) => !!plan.nearestRoad(x, z, 30);
            if (nr && c.cp.every(([x, z], i) => i % 4 !== 0 || near(x, z))) {
                const cps = c.cp.map(([x, z]) => ({ x, z, y: g.world.groundAt(x, z) }));
                race = { id, name: c.name, start: { edge: nr.edge, t: nr.t, x: c.start[0], z: c.start[1], yaw: c.start[2] }, checkpoints: cps, length: c.len, par: Math.round(c.len / 21), pack: true };
            }
        }
        this.packRaces.set(id, race);
        return race;
    }

    // ------------------------------------------------------------------ the host starts a mode
    start(m, raceId) {
        const S = this.S, g = this.game;
        if (!S || S.role !== 'host') return;
        this.stand.clear(); this.results = null;
        if (m === 'free') { S.setMode({ m: 'free', state: 'on' }); this.onMode(S.mode); return; }
        if (m === 'race') {
            const act = g.activities;
            const race = this.raceById(raceId) || (act && act.races && act.races[0]);
            if (!race) { this.mp.status('This city has no race here.', true); return; }
            const s = race.pack ? { x: race.start.x, z: race.start.z, yaw: race.start.yaw } : g.laneSpot(race.start.edge, race.start.t);
            const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
            const grid = [];
            let k = 0;
            for (const p of S.players.values()) {
                if (p.ai) continue;
                grid.push([p.id, Math.round((s.x - fx * GRID_GAP * k) * 100) / 100, Math.round((s.z - fz * GRID_GAP * k) * 100) / 100, Math.round(s.yaw * 1000) / 1000]);
                this.stand.set(p.id, { idx: 0, fin: -1 });
                k++;
            }
            const o = { m: 'race', state: 'count', race: race.id, at: Math.round(this.hostNow() + COUNT_MS), grid };
            S.setMode(o);
            this.onMode(o);
            // (reconciliation) a moment into the countdown, anyone not on their grid place is put back
            setTimeout(() => this.checkGrid(o), 2500);
            return;
        }
        if (m === 'coop') {
            let n = 0;
            for (const p of S.players.values()) if (!p.ai) n++;
            const at = Math.round(this.hostNow());
            const o = { m: 'coop', state: 'on', at, until: at + COOP_MS, goal: Math.max(2, 2 * n) };
            S.setMode(o);
            this.onMode(o);
        }
    }
    checkGrid(o) {
        const S = this.S;
        if (!S || S.mode !== o || S.role !== 'host') return;
        for (const [id, x, z, yaw] of o.grid) {
            const at = S.posOf(id);
            if (!at) continue;
            if (Math.hypot(at.x - x, at.z - z) > GRID_FIX_M) {
                const y = this.game.world.groundAt(x, z);
                if (id === S.me) this.onFix({ x, y, z, yaw, why: 'grid' });
                else S.sendFix(id, { x, y, z, yaw, why: 'grid' });
                this.fixesSent = (this.fixesSent || 0) + 1;
            }
        }
    }

    // ------------------------------------------------------------------ every game: the mode the host set
    onMode(o) {
        const g = this.game, act = g.activities;
        if (o.m !== 'race' && this.race) this.endRace(true);
        if (o.m !== 'coop' && this.coop) this.endCoop();
        if (o.m === 'race' && o.state === 'count') {
            const S = this.S, slot = o.grid.find((s) => s[0] === S.me);
            const race = this.raceById(o.race);
            // (a circuit this game does not have, or that does not fit its map: watched)
            if (!race) { this.race = { race: { name: 'a race', checkpoints: [] }, at: o.at, grid: o.grid, slot: null, cpSent: -1, watching: true }; g.ui.toast('A race is on that this edition does not have: watching', { kind: 'info', secs: 4 }); return; }
            this.race = { race, at: o.at, grid: o.grid, slot, cpSent: -1, watching: !slot };
            if (!slot) { g.ui.toast(`A race (${race.name}) is on: you join the next one`, { kind: 'info', secs: 4 }); return; }
            // into the chosen car on the grid
            // (with the pack: the car in its grid place's team colours)
            const L = this.mp.pack.liveries, k = o.grid.indexOf(slot);
            const car = this.carFor(slot, L.length ? L[k % L.length].paint : undefined);
            if (!car) return;
            if (act.current) act.endActivity();
            act.startRace(race);
            car.place(slot[1], g.world.groundAt(slot[1], slot[2]), slot[2], slot[3]);
            car.vel.set(0, 0, 0);
            if (act.current && act.current.kind === 'race') act.current.mp = true;
            g.ui.toast(`Race: ${race.name}. GO in ${Math.ceil((o.at - this.hostNow()) / 1000)} s`, { kind: 'good', secs: 3 });
        } else if (o.m === 'race' && o.state === 'done') {
            this.endRace(false);
        } else if (o.m === 'coop' && o.state === 'on') {
            this.coop = { until: o.until, goal: o.goal, fares: new Map() };
            this.lastFares = 0;
            this.needJob = true;      // (started in update(), when the game is being played: a shift cannot start from a menu)
            g.ui.toast(`Co-op taxi job: ${o.goal} fares together in ${Math.round((o.until - o.at) / 60000)} minutes`, { kind: 'good', secs: 4 });
        } else if (o.m === 'coop' && o.state === 'done') {
            const ok = o.goal !== undefined && this.teamFares() >= o.goal;
            g.ui.big(ok ? 'TEAM WINS!' : 'TIME UP', 3);
            this.endCoop();
        }
        this.mp.refreshSoon();
    }

    // The co-op taxi shift (the game's own, game/jobs.js), in a car that can take fares
    startJob() {
        const g = this.game, act = g.activities;
        if (!act || !this.coop) return;
        let v = g.mode === 'drive' ? g.vehicle : null;
        if (!v || v.type !== 'car') v = this.carFor(null);
        if (!v) return;
        if (act.current) act.endActivity();
        act.startTaxi();
        this.jobStarted = !!act.current;
    }

    // This player in their lobby car (spawned beside them if they are not in it): the car, or null
    carFor(slot, paint) {
        const g = this.game, kind = this.my().car;
        const v = g.mode === 'drive' ? g.vehicle : null;
        if (v && v.type === 'car' && (v.kind === kind || !SPECS[kind]) && paint === undefined) return v;
        if (!SPECS[kind]) return v;
        const P = g.playerPos();
        const x = slot ? slot[1] : P.x + 3, z = slot ? slot[2] : P.z, yaw = slot ? slot[3] : (g.player ? g.player.yaw : 0);
        let car;
        try { car = g.spawnCar(SPECS[kind] ? kind : (v && v.kind) || 'saloon', x, z, yaw, { paint: paint !== undefined ? paint : this.mp.myColour ? this.mp.myColour() : undefined }); } catch (e) { console.warn('[multiplayer] car', kind, e); return v; }
        if (g.mode === 'drive' && g.vehicle) { try { g.exitVehicle(); } catch (e) { /* already out */ } }
        g.enterVehicle(car, true);
        return car;
    }

    // ------------------------------------------------------------------ each frame
    update(dt) {
        const S = this.S, g = this.game;
        if (!S || !S.active) return;
        // (the finish: activities ends the race in the frame of the last gate, so it is caught as it happens)
        const A = g.activities;
        if (A && !A.mpWrapped) {
            A.mpWrapped = true;
            const prev = A.onRaceFinished;
            A.onRaceFinished = (race, medal, t) => { if (prev) prev(race, medal, t); this.finished(race); };
        }
        if (this.fixing) this.easeFix(dt);
        if (S.role === 'host') this.judgeClaims();
        if (this.needJob && g.state === 'playing') { this.needJob = false; this.startJob(); }
        const R = this.race, act = g.activities;
        if (R && !R.watching) {
            const c = act && act.current;
            const now = this.hostNow();
            if (c && c.kind === 'race' && c.race === R.race) {
                // the countdown and the race clock follow the host's clock (updateRace adds dt after this)
                c.time = (now - R.at) / 1000 - dt;
                // each checkpoint passed: told to the host with the host's time
                if (c.idx - 1 > R.cpSent) { R.cpSent = c.idx - 1; S.claim({ t: 'cp', i: R.cpSent, at: Math.round(now) }); }
            }
        }
        // co-op: my fares, to everyone
        if (this.coop) {
            const c = act && act.current;
            const n = c ? (c.done ?? c.fares ?? 0) : this.lastFares;
            if (n !== this.lastFares) { this.lastFares = n; S.claim({ t: 'jobp', n }); this.coop.fares.set(S.me, n); }
            if (S.role === 'host') {
                const team = this.teamFares(), now = this.hostNow();
                if (team >= this.coop.goal || now > this.coop.until) { const o = { ...S.mode, state: 'done' }; S.setMode(o); this.onMode(o); }
            }
        }
        this.hud();
    }
    finished(race) {
        const R = this.race, S = this.S;
        if (!R || R.watching || race !== R.race || !S) return;
        const n = race.checkpoints.length;
        // (any gate passed in the same frame as the finish, then the finish)
        for (let i = R.cpSent + 1; i < n; i++) { R.cpSent = i; S.claim({ t: 'cp', i, at: Math.round(this.hostNow()) }); }
    }
    teamFares() { let n = 0; if (this.coop) for (const v of this.coop.fares.values()) n += v; return n; }

    // ------------------------------------------------------------------ the host: checkpoint claims and standings
    // A claim is judged once the host has that player's position for the moment claimed (their states come a little
    // after their claims), or after WAIT_MS with what it has
    onClaim(m) {
        const S = this.S;
        if (m.t === 'jobp') { if (this.coop) this.coop.fares.set(m.id, m.n); return; }
        if (S.role !== 'host' || !this.race || m.t !== 'cp') return;
        (this.pending || (this.pending = [])).push({ m, got: performance.now() });
        this.judgeClaims();
    }
    judgeClaims() {
        const S = this.S, P = this.pending;
        if (!P || !P.length || !S) return;
        const now = performance.now();
        for (let i = 0; i < P.length; i++) {
            const c = P[i];
            if (S.hist.newest(c.m.id) < c.m.at && now - c.got < WAIT_MS) continue;
            P.splice(i--, 1);
            this.judge(c.m, c.got);
        }
    }
    // (got: the host's time when the claim came in: how far back it reaches is measured from then)
    judge(m, got) {
        const S = this.S;
        if (!this.race) return;
        const st = this.stand.get(m.id), race = this.race.race;
        if (!st || m.i !== st.idx || m.i >= race.checkpoints.length) { this.refused = (this.refused || 0) + 1; return; }
        const cp = race.checkpoints[m.i];
        // lag compensation: where was the player at the moment claimed?
        const r = S.hist.check(m.id, m.at, cp.x, cp.z, CP_REACH, got);
        if (!r.ok) { this.refused = (this.refused || 0) + 1; this.lastRefusal = r; return; }
        st.idx = m.i + 1;
        if (st.idx >= race.checkpoints.length) st.fin = Math.max(0, (m.at - this.race.at) / 1000);
        this.accepted = (this.accepted || 0) + 1;
        this.publish();
    }
    publish() {
        const S = this.S;
        const r = [...this.stand.entries()].map(([id, s]) => [id, s.fin >= 0 ? Math.round(s.fin * 100) / 100 : -1, s.idx]);
        r.sort((a, b) => (a[1] >= 0 ? a[1] : 1e9) - (b[1] >= 0 ? b[1] : 1e9) || b[2] - a[2]);
        const final = r.every((x) => x[1] >= 0);
        S.sendResults(r, final);
        this.onResults({ r, final });
        if (final) { const o = { ...S.mode, state: 'done' }; S.setMode(o); this.onMode(o); }
    }
    onResults(m) { this.results = m.r; if (m.final && this.race) this.race.final = true; }

    // ------------------------------------------------------------------ a correction from the host (reconciliation)
    onFix(m) {
        const g = this.game, v = g.mode === 'drive' ? g.vehicle : null;
        if (!v) { if (g.player) g.player.place(m.x, m.y, m.z, m.yaw); return; }
        const p = v.group.position, d = Math.hypot(p.x - m.x, p.z - m.z);
        this.fixesGot = (this.fixesGot || 0) + 1;
        // a short way: eased over a third of a second (no jump on the screen); a long way: at once
        if (d < 25) this.fixing = { x: m.x, y: m.y, z: m.z, yaw: m.yaw, t: 0, from: { x: p.x, y: p.y, z: p.z, yaw: v.yaw || 0 } };
        else { v.place(m.x, m.y, m.z, m.yaw); v.vel.set(0, 0, 0); }
    }
    easeFix(dt) {
        const g = this.game, v = g.mode === 'drive' ? g.vehicle : null, F = this.fixing;
        if (!v) { this.fixing = null; return; }
        F.t = Math.min(1, F.t + dt / 0.33);
        const k = F.t * F.t * (3 - 2 * F.t), a = F.from;
        let dy = F.yaw - a.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        const x = a.x + (F.x - a.x) * k, z = a.z + (F.z - a.z) * k;
        v.place(x, g.world.groundAt(x, z, a.y + 2), z, a.yaw + dy * k);
        v.vel.set(0, 0, 0);
        if (F.t >= 1) this.fixing = null;
    }

    endRace(quiet) {
        const act = this.game.activities, c = act && act.current;
        if (c && c.kind === 'race' && this.race && c.race === this.race.race && !quiet) { /* finished by itself */ }
        else if (c && c.kind === 'race' && quiet) act.endActivity('Race ended by the host');
        this.race = null;
    }
    endCoop() {
        const act = this.game.activities, c = act && act.current;
        if (c && (c.kind === 'taxi' || (c.kind === 'shift' && c.job === 'taxi'))) act.endActivity(`Co-op job over: ${this.teamFares()} fares together`);
        this.coop = null;
    }

    // ------------------------------------------------------------------ the standings box
    hud() {
        const R = this.race, C = this.coop, mp = this.mp;
        let html = '';
        if (R && this.results) {
            html = `<b>${R.race.name}</b>`;
            this.results.forEach((r, i) => { const n = mp.nickOf(r[0]); html += `<div>${i + 1}. ${esc(n)} ${r[1] >= 0 ? fmt(r[1]) : `${r[2]}/${R.race.checkpoints.length}`}</div>`; });
        } else if (R) html = `<b>${R.race.name}</b><div>${R.watching ? 'watching' : `${R.grid.length} on the grid`}</div>`;
        else if (C) {
            const left = Math.max(0, (C.until - this.hostNow()) / 1000);
            html = `<b>Co-op taxi job</b><div>Fares together ${this.teamFares()} / ${C.goal}</div><div>${fmt(left).slice(0, -2)} left</div>`;
        }
        if (html === this.lastHtml) return;
        this.lastHtml = html;
        if (!this.box) {
            if (!html) return;
            this.box = document.createElement('div'); this.box.id = 'mpstand';
            (document.getElementById('hud') || document.getElementById('app')).appendChild(this.box);
        }
        this.box.innerHTML = html;
        this.box.style.display = html ? '' : 'none';
    }
    stop() { this.race = null; this.coop = null; this.results = null; this.fixing = null; if (this.box) { this.box.remove(); this.box = null; } this.lastHtml = ''; }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
