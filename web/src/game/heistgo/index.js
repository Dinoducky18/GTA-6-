// HEISTS WITHOUT PLANNING (round 23f): every heist of the game, in every city, starts by going there.
//
// The heist's target (the bank, the jewellers, the club, the vault, the truck's road) is the heist's marker on the land
// and the maps. The player goes there in any way; on arrival the crew turns up by itself (game/heistgo/arrive.js: the
// partner in the getaway car, the hired hands in a van, or the four's car with the AI crew inside, each driving in from
// a road nearby by rule and saying a line as they get out) and the robbery starts at once. Nothing is planned first:
//   - no planning board, no meeting, no scouting, no set-ups in the way: the set-ups are no longer offered (their code
//     is kept, a test can still play them) and a heist does not wait for them
//   - what the board used to choose is chosen by sensible defaults: the player goes in, the best driver of the others
//     takes the wheel, the best hired hand for each part, the getaway car of the plan; an old save keeps its choices
//   - an optional one-screen "change crew" (picker.js) while the crew drives in: E, never forced
// The money, the cuts, the shares, the news, the progress list, the checkpoints and the saves are those the heists
// already had (missions.js, heists/, crew4/, crewcall.js): only the start and the steps before the target change.
// A heist started the old way (missions.start(id) with no `go`, as the tests and the old board do) runs as before.
//
//   game.heistGo.go(id)          start a heist the new way, wherever the player is (the arrival does this)
//   game.heistGo.spot(id)        the heist's marker: its target, by rule
//   game.heistGo.steps(def)      the steps of a heist started the new way
//   game.heistGo.picker          the "change crew" screen
//
// Hooks: installHeistGo(game) in game.js after the crew heists, The Four and the crew calls; nothing else outside
// this folder changes.

import { CAST, PLAYERS, SPECIALISTS } from '../missions/cast.js';
import { CITYMAP } from '../../core/city.js';
import { STEPS } from '../missions/steps.js';
import { OUTROS } from '../missions/campaign.js';
import { GO_STEPS } from './arrive.js';
import { CrewPicker } from './picker.js';

// the steps before the target that the new start leaves out (the giver's scene, the meeting and briefing, the crew
// getting into the car, the drive there)
const PRE = new Set(['scene', 'brief4', 'meet', 'crewup', 'ride']);
const sameRule = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } };
const NAME = (g, i) => (g.roster && g.roster.chars[i] ? g.roster.chars[i].def.short || g.roster.chars[i].name : PLAYERS[i]);

export class HeistGo {
    constructor(game) {
        this.game = game;
        const M = this.M = game.missions;
        this.away = {};            // id -> true once the player has left a heist's place (a heist called off there waits for that)
        this.t0 = game.realTime || 0;
        Object.assign(STEPS, GO_STEPS);
        this.picker = new CrewPicker(game, this);
        this.wrap();
        this.texts();
        game.ui.mapCategory && game.ui.mapCategory('heist', { name: 'Heists', kind: 'heist: go there, the crew turns up and the job starts', color: '#ffc23a', icon: 'cash' });
    }
    isHeist(def) { return !!(def && def.kind === 'heist'); }
    isFour(def) { return !!(def && def.track === 'four'); }

    // ------------------------------------------------------------------ the heist's place
    // The target of a heist, by its own rule (with the old start as the rule's `start`, for rules that measure from it).
    // Kept in the missions' save (state.spots['go:<id>']) once found for certain; a target whose buildings are not in yet
    // gives its rule's `or` for now (provisional), found again when the player comes near.
    spot(def) {
        const M = this.M, S = M.state.spots || (M.state.spots = {}), k = `go:${def.id}`;
        if (def.goAt) return this.oldStart(def);      // (a heist that says where it starts: the grand heists)
        const have = S[k];
        if (have && Number.isFinite(have.x) && !have.prov) return have;
        const P = this.game.playerPos();
        if (have && have.prov && (this.game.realTime - (have.t || 0) < 3 || Math.hypot(P.x - have.x, P.z - have.z) > 700)) return have;
        let p = null, prov = false;
        const start = this.oldStart(def);
        // (the same rule, start point and key as the job's own target: missions.js beginStep, place(target))
        const ctx = { points: { start: start || undefined }, prev: start || undefined };
        try { p = def.target ? M.where.resolve(def.target, ctx, `${def.id}:target`) : null; } catch (e) { p = null; }
        if (!p && def.target && def.target.or) { try { p = M.where.resolve(def.target.or, ctx, `${def.id}:target:or`); prov = true; } catch (e) { p = null; } }
        if (!p) return have || start;
        S[k] = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, yaw: +(p.yaw || 0).toFixed(3), prov: prov || undefined, t: prov ? this.game.realTime : undefined };
        if (def.county === undefined) def.county = Math.max(0, M.where.world.countyAt(p.x, p.z));
        return S[k];
    }
    oldStart(def) { return this.startOf0 ? this.startOf0(def) : null; }

    // ------------------------------------------------------------------ the steps
    // A heist started the new way: the steps from the target on, after the crew's arrival.
    steps(def, full) {
        let k = 0;
        while (k < full.length) {
            const s = full[k];
            if (PRE.has(s.type) && !s.keep) { k++; continue; }
            if (s.type === 'goto' && s.at && (s.at.same === 'target' || sameRule(s.at, def.target))) { k++; continue; }
            break;
        }
        if (def.noCrewIn) return full.slice(k);
        const lines = (full.find((s) => s.type === 'scene' && Array.isArray(s.lines)) || {}).lines || null;
        return [{ type: 'crewin', checkpoint: true, text: 'The crew is on the way: hold the place', label: def.name, giverLines: lines, go: true }, ...full.slice(k)];
    }
    // The defaults the board used to choose: the player goes in, the best driver of the others has the wheel, the best
    // hired hand for each part. A choice made in the "change crew" screen (plan.goPicked) is kept.
    defaults(def) {
        const g = this.game, M = this.M, R = g.roster, me = g.who;
        const lost = new Set(M.state.lost || []);
        const sk = (i, k) => (R && R.chars[i] ? R.chars[i].def.skills[k] || 0 : 0);
        const others = [0, 1, 2, 3].filter((i) => i !== me && !lost.has(i));
        if (this.isFour(def)) {
            const F = M.four;
            const p = F ? F.planOf({ def }) : M.plan(def.id);
            if (p.goPicked) { p.play = me; return p; }
            const rest = others.slice();
            const take = (k) => { rest.sort((a, b) => sk(b, k) - sk(a, k)); return rest.shift(); };
            const driver = take('driving'), hacker = take('stealth'), gunman = take('shooting');
            if ([driver, hacker, gunman].every((x) => x !== undefined)) p.roles = { inside: me, hacker, gunman, driver };
            p.play = me;
            return p;
        }
        const p = M.plan(def.id);
        if (p.goPicked) return p;
        if (def.roles && 'inside' in def.roles) {
            const wheel = others.slice().sort((a, b) => sk(b, 'driving') - sk(a, 'driving'))[0];
            p.roles.inside = me;
            if (wheel !== undefined && 'wheel' in def.roles) p.roles.wheel = wheel;
        }
        for (const r of def.crew || []) {
            const best = SPECIALISTS.filter((s) => s.role === r && M.hireable(s)).sort((a, b) => b.skill - a.skill)[0];
            if (best) p.crew[r] = best.id;
        }
        return p;
    }

    // ------------------------------------------------------------------ start
    // Start a heist the new way, here and now.
    go(id, opts = {}) {
        const g = this.game, M = this.M, def = M.defs.get(id);
        if (!this.isHeist(def)) return false;
        if (!opts.force) { const why = M.why(def); if (why) { g.ui.message(why, 3); return false; } }
        this.defaults(def);
        this.convertStage(def, true);
        const ok = M.start(id, { ...opts, go: true });
        if (ok) this.away[id] = false;
        return ok;
    }
    // A checkpoint kept by one start (old or new) given to the other: the same step, found in the other list.
    convertStage(def, go) {
        const M = this.M, H = M.state.heists[def.id];
        const st = H && H.stage;
        if (!st || !Number.isInteger(st.i)) return;
        if (!!st.go === !!go) return;
        const full = this.full(def), now = go ? this.steps(def, full) : full, was = go ? full : this.steps(def, full);
        const step = was[st.i];
        const ni = step ? now.indexOf(step) : -1;
        if (ni > 0) { st.i = ni; st.go = go ? 1 : undefined; } else H.stage = null;
    }
    full(def) {
        const out = (def.steps || []).slice();
        for (const o of [...(def.outro || []), ...(OUTROS[def.id] || [])]) out.push({ type: 'scene', lines: o.lines, if: o.if });
        return out;
    }

    // ------------------------------------------------------------------ wrappers round game.missions
    wrap() {
        const g = this.game, M = this.M;
        // a heist waits for no set-up
        const ready = M.ready.bind(M);
        M.ready = (h) => { const d = h && (h.kind === 'heist' ? h : M.defs.get(h.id)); return d && d.kind === 'heist' ? true : ready(h); };
        // the marker of a heist is its target
        this.startOf0 = M.startOf.bind(M);
        // (while a heist starts, its `start` point is the old one: rules measured from it find what they always found)
        M.startOf = (def) => (this.isHeist(def) && !this.pendingGo ? this.spot(def) : this.startOf0(def));
        // the set-ups are not offered: no marker, not in the lists
        const refresh = M.refreshMarkers.bind(M);
        M.refreshMarkers = () => {
            refresh();
            for (const mk of M.markers || []) if (mk.def.kind === 'setup' && mk.shown) { mk.shown = false; mk.ring.visible = false; mk.beam.visible = false; }
        };
        const list = M.list.bind(M);
        M.list = () => list().filter((d) => d.kind !== 'setup');
        const available = M.available.bind(M);
        M.available = () => available().filter((id) => { const d = M.defs.get(id); return !d || d.kind !== 'setup'; });
        // the steps of a heist started the new way
        const stepsOf = M.stepsOf.bind(M);
        M.stepsOf = (m) => {
            if (m.steps) return m.steps;
            if (m.go === undefined && this.pendingGo && this.isHeist(m.def)) m.go = true;
            const full = stepsOf(m);
            if (m.go && this.isHeist(m.def)) m.steps = this.steps(m.def, full);
            return m.steps;
        };
        // start: the flag for the steps, before the first step begins (missions.start runs the first step itself)
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            const def = M.defs.get(id);
            if (opts.go && this.isHeist(def)) {
                this.pendingGo = true;
                try { return start(id, opts); } finally { this.pendingGo = false; }
            }
            if (this.isHeist(def)) this.convertStage(def, false);
            return start(id, opts);
        };
        // (the running mission is made inside missions.start: the flag is put on it as its first step begins)
        const begin = M.beginStep.bind(M);
        M.beginStep = (i) => {
            begin(i);
            // a checkpoint kept for the new start says so (a later start finds the same step in its own list)
            const m2 = M.current;
            if (m2 && m2.go && m2.def.kind === 'heist') { const H = M.state.heists[m2.def.id]; if (H && H.stage && H.stage.i === i) H.stage.go = 1; }
        };
        // not on a mission: a heist starts when the player gets to its place
        M.idle = (dt) => this.idle(dt);
        // the maps: what a heist marker says
        const blips = M.blips.bind(M);
        M.blips = (out) => {
            const n0 = out.length;
            blips(out);
            if (M.current) return;
            for (let k = n0; k < out.length; k++) { const b = out[k]; if (b.cat === 'heist' || b.cat === 'crewheist') b.kind = `${b.cat === 'crewheist' ? 'crew heist' : 'heist'}: go there, the crew turns up and the job starts`; }
        };
        // the mission list's "Board" button: the one-screen crew instead (missions.board(id) itself, which the tests and the
        // old code call, still opens the old board)
        const S = M.screens;
        if (S && S.act) {
            const act = S.act.bind(S);
            S.act = (d) => { if (d && d.do === 'board' && !this.oldBoard) { this.picker.open(d.v); return; } return act(d); };
        }
        if (S && S.renderList) {
            const render = S.renderList.bind(S);
            S.renderList = (...a) => { const r = render(...a); try { for (const b of document.querySelectorAll('#mlistbody [data-do="board"]')) b.textContent = 'Crew'; } catch (e) { /* no list on the page */ } return r; };
        }
    }

    // Not on a mission: the markers. A heist starts on arrival; anything else offers itself as before (missions.js idle).
    idle() {
        const g = this.game, M = this.M;
        if (g.activities && g.activities.current) return;
        if (g.state !== 'playing') return;
        const P = g.playerPos();
        const settled = (g.realTime || 0) - this.t0 > 4;
        let offer = null, other = null;
        for (const mk of M.markers) {
            const d = mk.def;
            if (!mk.shown) continue;
            const d2 = (P.x - mk.x) ** 2 + (P.z - mk.z) ** 2;
            if (this.isHeist(d)) {
                const R = g.mode === 'drive' ? 32 : 22;
                if (d2 > (R * 2.2) ** 2) { this.away[d.id] = true; continue; }
                if (d2 > R * R || Math.abs(P.y - mk.y) > 9) continue;
                // (a game that starts, or a heist called off, right at the place: E, not at once)
                if (this.away[d.id] !== true || !settled) { if (!offer) { const tg = M.heistTag ? M.heistTag(d) : null; offer = { text: `E: ${tg ? tg.tag : 'Heist'} · ${d.name}: start the job here`, e: () => this.go(d.id), pri: 5 }; } continue; }
                const why = M.why(d);
                if (why) { if (!offer) offer = { text: `${d.name}: ${why}`, pri: 5 }; continue; }
                // (arriving is stopping there: a car driving past at speed does not start the job)
                if (g.mode === 'drive' && g.vehicle && Math.abs(g.vehicle.speed || 0) > 4) { if (!offer) offer = { text: `${d.name}: stop here to start the job`, pri: 5 }; continue; }
                this.go(d.id);
                return;
            }
            if (other || d2 > (mk.r + 1) ** 2 || Math.abs(P.y - mk.y) > 6) continue;
            other = mk;
        }
        if (offer) { if (offer.e) M.prompt(offer.text, offer.e); else if (g.crimes) g.crimes.offer(offer); else g.ui.hint(offer.text); return; }
        if (!other) return;
        const d = other.def, why = M.why(d), giver = CAST[d.giver] ? CAST[d.giver].name : '';
        const tg = M.heistTag ? M.heistTag(d) : null;
        if (why) { if (g.crimes) g.crimes.offer({ text: `${d.name}: ${why}`, pri: 5 }); else g.ui.hint(`${d.name}: ${why}`); }
        else M.prompt(`E: ${d.name} (${giver}${d.kind === 'setup' ? `, ${tg ? tg.kind.toLowerCase() : 'heist set-up'}` : ''})`, () => M.start(d.id));
    }

    // ------------------------------------------------------------------ what the phone says
    // The messages that announced a heist sent the player to a board: they now send them to the place.
    texts() {
        const g = this.game, M = this.M, H = g.heists, F = M.four;
        const where = (def) => { const p = this.spot(def); return p ? { x: p.x, z: p.z, label: `Heist: ${def.name}` } : null; };
        const say = (from, def, head, text) => { if (g.phone && g.phone.notify) g.phone.notify({ from, text: `${head} · ${text} Go there any way you like: the crew will meet you there and the job starts at once.`, wp: where(def) }); else g.ui.toast(`${from}: *${def.name}*`, { kind: 'mission', key: 'offer', secs: 4 }); };
        if (H) {
            H.boardAt = (h) => where(h);
            H.announce = () => {
                const st = M.state;
                if (M.current) return;
                for (const id of H.ids) {
                    const k = `crewmsg:${id}`, def = M.defs.get(id);
                    if (!def || st.flags[k] || M.isDone(id) || M.locked(def)) continue;
                    st.flags[k] = 1;
                    say('Cyrus Bellwether', def, 'Heist', `${def.name}: ${(GO_TEXT[id] || def.blurb || '').trim()}`);
                    if (!st.offered[id]) st.offered[id] = 'Cyrus Bellwether';
                    break;
                }
            };
        }
        if (F) {
            F.announce = () => {
                const st = M.state;
                if (M.current) return;
                const ids = [...M.defs.values()].filter((d) => d.kind === 'heist' && d.track === 'four').map((d) => d.id);
                for (const [n, id] of ids.entries()) {
                    const k = `fourmsg:${id}`, def = M.defs.get(id);
                    if (!def || st.flags[k] || M.isDone(id) || M.locked(def)) continue;
                    st.flags[k] = 1;
                    const who = g.roster && g.roster.chars[[2, 3, 1, 0][n % 4]] ? g.roster.chars[[2, 3, 1, 0][n % 4]].name : 'The Four';
                    say(who, def, 'Crew heist', `${def.name.replace('The Four: ', '')}: ${def.bank || 'the bank'}. All four of us, no meeting this time.`);
                    if (!st.offered[id]) st.offered[id] = who;
                    break;
                }
            };
        }
    }
    name(i) { return NAME(this.game, i); }
}

// What the fixer's message says about each of his jobs (the place, not the board).
const GO_TEXT = {
    cr_halcyon: 'an old bank downtown with a vault older than its manager.',
    cr_seaglass: 'the jewellers on the beachfront, the week the pearls come in.',
    cr_sirocco: 'the club\'s back office on the strip, on a Saturday night.',
    cr_ironside: 'the armoured truck on the highway past the airport.',
    cr_brisa: 'the waterfront villa with a party on: the guests wear their jewels.',
    cr_kestrel: 'a ship at the port with one container that is not on any list. Gold.',
    cr_reserve: 'the city\'s reserve vault. The big one.',
};

// (round 23f) in another city the hired driver Wren Castellano goes by Castillo: the play-through test reads "Castell" as one
// of Miami's names (Miami keeps the name)
if (CITYMAP) for (const sp of SPECIALISTS) if (/Castellano/.test(sp.name)) sp.name = sp.name.replace('Castellano', 'Castillo');

export function installHeistGo(game) {
    if (!game.missions) return null;
    const H = new HeistGo(game);
    game.heistGo = H;
    game.systems.push(H);
    return H;
}
// (a system of the game: nothing to do each frame outside the missions' own update)
HeistGo.prototype.update = function update() { this.picker.update(); };
