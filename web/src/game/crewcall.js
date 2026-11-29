// Crew heists: their own label, and calling people in.
//
// Two kinds of heist used to look alike on the map and in the menus:
//   - "Heist": the jobs of the missions (the story's) and Cyrus Bellwether's chain (heists/):
//     a planning board, two of the four on the job, hired hands. Gold, a cash icon.
//   - "Crew heist": the bank jobs of "The Four" (crew4/), where the player calls the crew in.
//     Sky blue, an icon of three people, its own legend entry, map category, list tab, phone
//     section, marker colour, marker text and notification.
// heistTag(def, M) says which a mission is; missions.js, the phone and the notifications ask it.
//
// Calling people in (the phone's Crew app, or a character's page in Contacts): the other three
// characters and the hired hands of the heists' boards (missions/cast.js SPECIALISTS) can be
// asked to join a crew heist. Each answers with a line of their own and either comes (an ETA
// counts down; on arrival they wait at the board) or says no with a reason: busy at that hour,
// hurt from the last job, wanted by the police, already in the crew, or the crew is full / has
// someone for that part. A crew heist runs with 2, 3 or 4 people (the player and those who
// came); the take is split by the number of people. Nobody called: the usual four, as before.
//
//   game.crewCall.job()               the crew heist the calls are for (the board open, else the next one)
//   game.crewCall.call(key, id?)      ring someone: 'c0'..'c3' (a character) or 'h:<hand id>'
//   game.crewCall.crew(id)            [{ key, name, role, status, eta, reason }] of that job
//   game.crewCall.size(id)            how many people would do the job now (2..4)
//   game.crewCall.clear(id)           back to the usual four
// Saved inside the missions' save (the job's plan: plan.call), so it needs no save field of its own.
//
// The AI crew itself (crew4/squad.js) is unchanged: one line there leaves out whoever is not on
// the job (squad.absent), the parts are given to those who came, and a hired hand takes the
// place (and the AI) of a character who is not coming, with the hand's own name and skill.

import { PLAYERS, SPECIALISTS } from './missions/cast.js';
import { rosterLook } from './humanroster.js';
import { row, line, head, dist as fmtDist } from './phone/kit.js';
import { applyCut, skillBars, skillStyle } from './crew4/skills.js';          // CREW AI (round 12): skills and loyalty

// what a character says when their loyalty is too low to come (under 25)
const LOW_LOYALTY = ['Not this time. Last job I did all the driving and got the crumbs.', 'I carried the bags and you carried the money. Find someone else.', 'I do not work for people who short their crew. Call me when you have changed.', 'The last one went badly for me. I need to trust you again first.'];
// one person's skill bars and loyalty under a row of the phone (crew4/skills.js)
function addBars(game, r, key) {
    const C = game.crewSkills;
    if (!C || !r || !r.tEl || typeof document === 'undefined') return;
    skillStyle();
    const b = document.createElement('span');
    b.className = 'ph-skills';
    b.innerHTML = skillBars(C.of(key));
    r.tEl.parentNode.appendChild(b);
}

export const CREW_COLOR = '#00abeb';      // sky blue (the crew heists)
export const HEIST_COLOR = '#ffc23a';     // gold (every other heist)
const ROLE_NAME = { inside: 'inside lead', hacker: 'hacker', gunman: 'gunman', driver: 'driver' };
const ROLE_ORDER = ['driver', 'hacker', 'gunman', 'inside'];
const SKILL = { inside: 'strength', hacker: 'stealth', gunman: 'shooting', driver: 'driving' };
const CHAR_IDS = ['mara', 'dez', 'lena', 'tomas'];
const fmtEta = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---------------------------------------------------------------------- the label
// def: a mission definition (a heist or a set-up). Returns null for missions that are not heists.
export function heistTag(def, M) {
    if (!def) return null;
    const parent = def.heist && M && M.defs ? M.defs.get(def.heist) : null;
    const h = def.kind === 'heist' ? def : parent;
    if (!h || (def.kind !== 'heist' && def.kind !== 'setup')) return null;
    const crew = h.track === 'four';
    return {
        crew, setup: def.kind === 'setup',
        tag: crew ? 'Crew heist' : 'Heist',
        kind: def.kind === 'setup' ? (crew ? 'Crew heist set-up' : 'Heist set-up') : (crew ? 'Crew heist' : 'Heist'),
        color: crew ? CREW_COLOR : HEIST_COLOR,
        cat: crew ? 'crewheist' : 'heist',
        icon: crew ? 'crew' : 'cash',
    };
}
// the map's icon of a crew heist: three heads and shoulders
function drawCrew(c) {
    c.beginPath();
    for (const [x, y, r] of [[-0.55, -0.15, 0.24], [0.55, -0.15, 0.24], [0, -0.3, 0.3]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }
    c.moveTo(-0.95, 0.75); c.quadraticCurveTo(-0.55, 0.05, -0.15, 0.75);
    c.moveTo(0.15, 0.75); c.quadraticCurveTo(0.55, 0.05, 0.95, 0.75);
    c.moveTo(-0.5, 0.8); c.quadraticCurveTo(0, -0.05, 0.5, 0.8);
    c.fill();
}

// ---------------------------------------------------------------------- what people say
// When each character is busy (the hour of the day) and what they say then; their yes and no.
const CHAR_LINES = {
    mara: { busy: [6, 8, 'I am opening the garage, the delivery is due. After eight I am yours.'], yes: 'I will bring the car round. Give me a few minutes.', wanted: 'Not with a patrol car behind me. Let me lose them first.', hurt: 'My ribs still remember the last one. Ask me tomorrow.', already: 'I am already in. See you at the board.' },
    dez: { busy: [13, 15, 'It is my sister\'s birthday lunch. If I leave now she will never forgive me.'], yes: 'On my way. Do not start the briefing without me.', wanted: 'Police are on me right now. Call me when I am clean.', hurt: 'Doctor says a week. I say three days. Try me then.', already: 'You already asked me. I said yes. I meant it.' },
    lena: { busy: [19, 21, 'I am at a dinner I cannot leave without questions. Later.'], yes: 'Fine. I will be there, and I will want to see the plan.', wanted: 'I have police looking for me. Bringing them to the board is a bad idea.', hurt: 'I am still patched up from the last job. Not yet.', already: 'I am on the list already. Read it.' },
    tomas: { busy: [1, 3, 'It is the middle of the night. I am asleep. Call me in the morning.'], yes: 'I am coming. Keep the coffee warm.', wanted: 'Not now, the police know my face tonight.', hurt: 'Still limping from the last one. Give it a day.', already: 'Already in, friend. I will see you there.' },
};
const HAND_YES = 'I am in. Tell me where.';
const handBusy = (k) => [(3 + k * 5) % 24, (5 + k * 5) % 24];
const inWindow = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);

// ---------------------------------------------------------------------- the calls
export class CrewCall {
    constructor(game) {
        this.game = game;
        this.M = game.missions;
        this.F = game.four;
        this.lastAnswer = null;      // { key, ok, reason, text } (the tests read it)
        this.calls = 0;
        this.labels();
        this.hookFour();
        this.hookPhone();
    }

    // ------------------------------------------------------------------ the job and its crew
    fourIds() { return this.M ? [...this.M.defs.values()].filter((d) => d.kind === 'heist' && d.track === 'four').map((d) => d.id) : []; }
    // The crew heist the calls are for: the one whose board is open, else the next one not done and
    // not locked, else the first.
    job() {
        const M = this.M;
        if (!M) return null;
        const S = M.screens;
        if (S && S.heist && S.heist.track === 'four') return S.heist;
        const ids = this.fourIds();
        for (const id of ids) { const d = M.defs.get(id); if (!M.isDone(id) && !M.locked(d)) return d; }
        for (const id of ids) { const d = M.defs.get(id); if (!M.locked(d)) return d; }
        return ids.length ? M.defs.get(ids[0]) : null;
    }
    rec(id, make = true) {
        const p = this.M.plan(id);
        if (!p.call && !make) return null;
        if (!p.call || !Array.isArray(p.call.members)) p.call = { members: [], hurt: {} };
        if (!p.call.hurt || typeof p.call.hurt !== 'object') p.call.hurt = {};
        // (an entry from a broken save is dropped)
        p.call.members = p.call.members.filter((x) => x && typeof x.key === 'string' && ROLE_NAME[x.role] && (x.status === 'coming' || x.status === 'here'));
        return p.call;
    }
    // people asked: one member record each
    who(key) {
        const g = this.game, R = g.roster;
        if (key[0] === 'c') { const i = +key.slice(1); const c = R && R.chars[i]; return { key, char: true, i, id: CHAR_IDS[i], name: c ? c.name : PLAYERS[i], short: PLAYERS[i], female: !!(c && c.def.look && c.def.look.female) }; }
        const h = SPECIALISTS.find((s) => `h:${s.id}` === key);
        return h ? { key, char: false, id: h.id, hand: h, name: h.name, short: h.name.split(' ')[0], role: h.role } : null;
    }
    crew(id) {
        const r = this.rec(id, false);
        if (!r) return [];
        return r.members.map((m) => { const w = this.who(m.key); return { key: m.key, name: w ? w.name : m.key, role: m.role, status: m.status, eta: m.eta || 0, slot: m.slot }; });
    }
    called(id) { const r = this.rec(id, false); return !!(r && r.members.length); }
    size(id) { const r = this.rec(id, false); return r && r.members.length ? 1 + r.members.filter((m) => m.status === 'here').length : 4; }
    clear(id) { const p = this.M.plan(id); if (p.call) p.call.members = []; this.refresh(); }

    // ------------------------------------------------------------------ ringing someone
    call(key, id) {
        const g = this.game, def = id ? this.M.defs.get(id) : this.job();
        if (!def) return this.answer(key, false, 'none', 'There is no crew heist to call anyone for yet.');
        const w = this.who(key);
        if (!w) return this.answer(key, false, 'unknown', 'Nobody answers.');
        const r = this.rec(def.id);
        this.calls++;
        if (g.phone && g.phone.ring) g.phone.ring(w.name, 3);
        const lines = w.char ? CHAR_LINES[w.id] : null;
        const hour = g.hour || 0;
        const R = g.roster;
        // the reasons for a no, in order
        if (w.char && w.i === g.who) return this.answer(key, false, 'you', 'You cannot call yourself.');
        if (r.members.some((m) => m.key === key)) return this.answer(key, false, 'already', lines ? lines.already : 'I am already on it. See you there.', w);
        if (w.char) {
            const lost = this.M.state && this.M.state.lost;
            if (lost && lost.includes(w.i)) return this.answer(key, false, 'gone', 'The number you have called is no longer in service.', w);
            const c = R && R.chars[w.i];
            if (c && c.wanted > 0) return this.answer(key, false, 'wanted', lines.wanted, w);
            if ((r.hurt[key] || 0) > (g.playTime || 0)) return this.answer(key, false, 'hurt', lines.hurt, w);
            if (inWindow(hour, lines.busy[0], lines.busy[1])) return this.answer(key, false, 'busy', lines.busy[2], w);
            if (g.crewSkills && g.crewSkills.loyalty(key) < 25) return this.answer(key, false, 'loyalty', LOW_LOYALTY[w.i] || 'Not after the last job. Ask me again when you have made it right.', w);          // (CREW AI round 12)
        } else {
            const k = SPECIALISTS.indexOf(w.hand), [a, b] = handBusy(k);
            if ((r.hurt[key] || 0) > (g.playTime || 0)) return this.answer(key, false, 'hurt', 'Still healing from the last job. Find someone else.', w);
            if (inWindow(hour, a, b)) return this.answer(key, false, 'busy', `I am on another job until ${String(b).padStart(2, '0')}:00. Sorry.`, w);
            if (g.crewSkills && g.crewSkills.loyalty(key) < 25) return this.answer(key, false, 'loyalty', 'You short-changed me last time. Find someone who does not know you.', w);          // (CREW AI round 12)
        }
        if (r.members.length >= 3) return this.answer(key, false, 'full', 'You have four already. Any more and we will not fit in the car.', w);
        // the part: a hand's own; a character's best that is still free
        const free = ROLE_ORDER.filter((x) => !r.members.some((m) => m.role === x));
        let role;
        if (!w.char) {
            if (!free.includes(w.role)) return this.answer(key, false, 'role', `You have a ${ROLE_NAME[w.role]} already. Call me when you need one.`, w);
            role = w.role;
        } else {
            const sk = R && R.chars[w.i] ? R.chars[w.i].def.skills : {};
            role = free.slice().sort((x, y) => (sk[SKILL[y]] || 0) - (sk[SKILL[x]] || 0))[0];
        }
        // how long to get there: from where they are to the board, by car
        const at = this.M.startOf(def) || g.playerPos();
        let from = null;
        if (w.char && R && R.chars[w.i] && R.chars[w.i].away) from = R.chars[w.i].away;
        const d = from ? Math.hypot(from.x - at.x, from.z - at.z) : 600 + (w.char ? 0 : 400);
        const eta = Math.round(Math.max(20, Math.min(150, 15 + d / 14)));
        r.members.push({ key, role, status: 'coming', eta });
        if (g.autosaveSoon) g.autosaveSoon('crew');
        return this.answer(key, true, 'yes', `${lines ? lines.yes : HAND_YES} (${ROLE_NAME[role]}, here in ${fmtEta(eta)})`, w, role, eta);
    }
    answer(key, ok, reason, text, w, role, eta) {
        const g = this.game;
        this.lastAnswer = { key, ok, reason, text, role: role || null, eta: eta || 0 };
        if (w && g.ui && g.ui.subtitle) {
            const secs = Math.min(7, 2 + text.length * 0.05);
            g.ui.subtitle(text, secs, w.name);
            const sp = g.audio && g.audio.ok ? g.audio.speech : null;
            if (sp && sp.say) { try { sp.say(text.replace(/ \(.*\)$/, ''), { kind: 'mission', who: w.char ? PLAYERS[w.i] : w.id, female: !!w.female, name: w.name, sub: false }); } catch (e) { /* the subtitle says it */ } }
            if (g.phone) g.phone.callT = Math.max(g.phone.callT || 0, secs);
        }
        if (ok && g.ui && g.ui.toast) g.ui.toast(`${w.short} is coming: ${ROLE_NAME[role]}, ${fmtEta(eta)}`, { kind: 'good', key: 'crewcall', secs: 4 });
        this.refresh();
        return this.lastAnswer;
    }
    refresh() { const ph = this.game.phone; if (ph && ph.isOpen && ph.view && ph.view.app === 'crew' && ph.render) ph.render(); }

    // ------------------------------------------------------------------ every frame: the ETAs
    update(dt) {
        const M = this.M, g = this.game;
        if (!M) return;
        this.tickT = (this.tickT || 0) + dt;
        if (this.tickT < 0.5) return;
        const step = this.tickT; this.tickT = 0;
        for (const id of this.fourIds()) {
            const r = this.rec(id, false);
            if (!r) continue;
            for (const m of r.members) {
                if (m.status !== 'coming') continue;
                m.eta = Math.max(0, (m.eta || 0) - step);
                if (m.eta > 0) continue;
                m.status = 'here';
                const w = this.who(m.key), def = M.defs.get(id), at = M.startOf(def);
                // a character waits at the board (their own day is held meanwhile)
                const R = g.roster;
                if (w && w.char && R && R.chars[w.i] && at && w.i !== g.who && !(this.F && this.F.squad && this.F.squad.active)) {
                    const c = R.chars[w.i];
                    const k = r.members.indexOf(m);
                    if (c.actor && g.people) { g.people.release(c.actor); c.actor = null; }
                    c.away = { x: at.x + 2.5 * Math.cos(k * 2.1), z: at.z + 2.5 * Math.sin(k * 2.1), yaw: 0, pose: 'stand', doing: 'waiting at the board for the crew heist', onWay: false, drove: false, parked: true, veh: null, t: g.playTime, hold: true };
                    c.shown = null;
                }
                if (g.ui && g.ui.toast && w) g.ui.toast(`Crew heist: ${w.short} is at the board (${ROLE_NAME[m.role]})`, { kind: 'good', key: 'crewcall', secs: 4 });
                this.refresh();
            }
        }
    }

    // ------------------------------------------------------------------ the job with the crew that came
    // The parts for the squad (crew4/squad.js begin): each part to the slot (character index)
    // of the one doing it. With two, the one who came drives and the player does the rest; with
    // three, an AI drives and the player takes the part nobody has.
    plan(id) {
        const g = this.game, r = this.rec(id, false);
        if (!r || !r.members.length) return null;
        const here = r.members.filter((m) => m.status === 'here' && m.key !== `c${g.who}`);
        const usedChars = new Set([g.who]);
        for (const m of here) if (m.key[0] === 'c') usedChars.add(+m.key.slice(1));
        const freeSlots = [0, 1, 2, 3].filter((i) => !usedChars.has(i));
        const mates = [];
        for (const m of here) {
            const slot = m.key[0] === 'c' ? +m.key.slice(1) : freeSlots.shift();
            if (slot === undefined) continue;
            mates.push({ key: m.key, slot, role: m.role });
        }
        const roles = {};
        for (const mt of mates) roles[mt.role] = mt.slot;
        if (!('driver' in roles) && mates.length) {
            // an AI drives: the gunman, else the inside lead, else whoever came
            const pick = mates.find((x) => x.role === 'gunman') || mates.find((x) => x.role === 'inside') || mates[0];
            delete roles[pick.role]; pick.role = 'driver'; roles.driver = pick.slot;
        }
        for (const k of ['inside', 'hacker', 'gunman', 'driver']) if (!(k in roles)) roles[k] = g.who;
        const absent = new Set([0, 1, 2, 3].filter((i) => i !== g.who && !mates.some((x) => x.slot === i)));
        const hands = {};
        for (const mt of mates) if (mt.key[0] === 'h') hands[mt.slot] = this.who(mt.key);
        return { roles, absent, hands, mates, size: 1 + mates.length, left: r.members.filter((m) => m.status === 'coming').map((m) => this.who(m.key)) };
    }

    hookFour() {
        const F = this.F, g = this.game, M = this.M;
        if (!F || !M) return;
        const S = F.squad;
        // the squad forms from those who came (nobody called: the usual four)
        const begin = S.begin.bind(S);
        S.begin = (roles, o) => {
            const m = M.current, id = m && m.def ? m.def.id : null;
            const pl = id ? this.plan(id) : null;
            this.active = pl;
            S.absent = pl ? pl.absent : null;
            const mates = begin(pl ? pl.roles : roles, o);
            S.absent = null;
            if (pl) {
                // a hired hand in a character's place: the hand's name, skill and look
                for (const mt of S.mates) {
                    const h = pl.hands[mt.i];
                    if (!h) continue;
                    const sk = h.hand.skill;
                    mt.name = h.name; mt.hand = h.id;
                    mt.sk = g.crewSkills ? g.crewSkills.mateSkills(`h:${h.id}`) : { shooting: h.role === 'gunman' ? sk : 0.5, driving: h.role === 'driver' ? sk : 0.45, stealth: h.role === 'hacker' ? sk : 0.45, hacking: h.role === 'hacker' ? sk : 0.4, strength: h.role === 'gunman' ? 0.6 : 0.5 };          // (CREW AI round 12: grown with jobs)
                    if (h.hand.roster && g.people && mt.actor) { try { const a = g.people.actor(rosterLook(h.hand.roster)); a.update = mt.actor.update; g.people.release(mt.actor); mt.actor = a; } catch (e) { /* keeps the figure it has */ } }
                }
                if (pl.left.length && g.ui) g.ui.message(`${pl.left.map((w) => w.short).join(' and ')} did not get here in time: the job starts without them`, 4);
            }
            return mates;
        };
        // a called crew with nobody at the board yet: the job waits for them (two people at least)
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            const def = M.defs.get(id);
            if (def && def.kind === 'heist' && def.track === 'four' && this.called(id)) {
                const pl = this.plan(id);
                if (!pl || pl.size < 2) {
                    const r = this.rec(id, false), next = r ? r.members.slice().sort((a, b) => (a.eta || 0) - (b.eta || 0))[0] : null;
                    const why = `Wait for your crew: nobody is at the board yet${next ? ` (${this.who(next.key).short} in ${fmtEta(next.eta)})` : ''}`;
                    if (g.ui) g.ui.message(why, 4);
                    this.waitWhy = why;
                    return false;
                }
            }
            this.waitWhy = null;
            return start(id, opts);
        };
        // the split: by the number of people on the job
        const payout = F.payout.bind(F);
        F.payout = (m) => {
            const pl = this.active;
            let res = payout(m);
            if (pl) res = this.split(m, pl, res);
            // CREW AI (round 12): the cut chosen on the board, then skills and loyalty from the job (crew4/skills.js)
            res = applyCut(g, m, res);
            if (g.crewSkills) { try { const more = g.crewSkills.record(m, true); if (more.length) res = { ...res, lines: [...(res.lines || []), ...more] }; } catch (e) { console.warn('crew skills', e); } }
            return res;
        };
        // switching on the job: not to someone who is not on it, nor to a hired hand
        const R = g.roster;
        if (R && R.refusal) {
            const ref = R.refusal.bind(R);
            R.refusal = (i, phone) => {
                const pl = this.active;
                if (pl && F.on() && F.squad.active && i !== g.who) {
                    if (pl.absent.has(i)) return `${PLAYERS[i]} is not on this job`;
                    if (pl.hands[i]) return `${pl.hands[i].name} is a hired hand: you can only switch to the four`;
                }
                return ref(i, phone);
            };
        }
        // after the job: the crew list is spent (those who came go home), the hurt rest a while
        M.on('done', (e) => { const d = M.defs.get(e.id); if (d && d.track === 'four' && d.kind === 'heist') this.after(e.id, true); });
        M.on('failed', () => { const m = M.current; if (m && m.def && m.def.track === 'four' && m.def.kind === 'heist' && g.crewSkills && F.squad.active) { try { g.crewSkills.record(m, false); } catch (e) { console.warn('crew skills', e); } } if (this.active && m) this.after(m.def.id, false); });          // (CREW AI round 12: a failed job costs loyalty)
        // the board says who is coming (the crew screen of the board: added under the job)
        const Sc = M.screens;
        if (Sc && Sc.renderBoard) {
            const render = Sc.renderBoard.bind(Sc);
            Sc.renderBoard = () => { const r = render(); if (Sc.heist && Sc.heist.track === 'four') this.boardNote(Sc.heist); return r; };
        }
    }
    // The four-way split redone for the people who came: the take divided by their number,
    // each character's share paid to them; a hired hand leaves with theirs.
    split(m, pl, res) {
        const g = this.game, F = this.F, S = F.squad, R = g.roster, s = F.lastSplit;
        if (!s) return res;
        const take = s.take, n = pl.size, share = Math.round(take / n);
        // undo the four shares paid by the four-way payout
        for (const [i, v] of Object.entries(s.shares)) { const k = +i; if (!v) continue; if (k === g.who) g.money -= v; else if (R && R.chars[k]) R.chars[k].money -= v; }
        const shares = {}, lines = [`Take: $${take.toLocaleString('en-US')} split ${n} ways`];
        const pay = (i, who, isHand) => {
            const mt = S.mateOf(i);
            if (i !== g.who && mt && mt.out) { lines.push(`${who} did not make it out: the share is lost`); shares[i] = 0; return; }
            if (!isHand) { if (i === g.who) g.money += share; else if (R && R.chars[i]) R.chars[i].money += share; }
            shares[i] = share;
            lines.push(`${who}'s share: $${share.toLocaleString('en-US')}${isHand ? ' (a hired hand: paid and gone)' : ''}`);
        };
        pay(g.who, PLAYERS[g.who], false);
        for (const mt of pl.mates) { const h = pl.hands[mt.slot]; pay(mt.slot, h ? h.name : PLAYERS[mt.slot], !!h); }
        s.shares = shares; s.size = n; s.ways = n;
        const plan = this.M.plan(F.def(m).id);
        plan.split = { take, shares, bags: s.bags, total: s.total, ways: n };
        return { ...res, lines: [res.lines[0], ...lines.slice(1)], mine: share };
    }
    after(id, done) {
        const r = this.rec(id, false), F = this.F, g = this.game;
        if (r) {
            const pl = this.active;
            // whoever went down and out on the job is hurt for ten minutes of play
            if (pl && F && F.squad) for (const mt of pl.mates) { const sm = F.squad.mateOf(mt.slot); if (sm && sm.out) r.hurt[mt.key] = (g.playTime || 0) + 600; }
            if (done) r.members = [];
        }
        this.active = null;
    }
    boardNote(h) {
        if (typeof document === 'undefined') return;
        const body = document.getElementById('hbbody');
        const side = body && body.querySelector('.cside');
        if (!side) return;
        const crew = this.crew(h.id), g = this.game;
        const n = this.size(h.id);
        const take = (h.base && h.base[this.M.plan(h.id).approach]) || 0;
        let s = `<div class="hsec crewcall"><h3><span class="crewtag">CREW HEIST</span> Your crew: ${crew.length && n < 2 ? 'on the way' : `${n} of 4`}</h3>`;
        if (!crew.length) s += '<p class="note">Nobody called: the usual four. Call people in from the phone (T, then Crew) to choose who comes: 2, 3 or 4 people, the take split between them.</p>';
        else {
            s += `<div class="list"><div class="item"><div class="what"><b>${esc(PLAYERS[g.who])} (you)</b><span>the parts nobody else has</span></div></div>`;
            for (const c of crew) s += `<div class="item${c.status === 'here' ? '' : ' mlocked'}"><div class="what"><b>${esc(c.name)}</b><span>${ROLE_NAME[c.role]} · ${c.status === 'here' ? 'here' : `on the way, ${fmtEta(c.eta)}`}</span></div></div>`;
            s += '</div><p class="note">Only those already here start the job. Call more from the phone\'s Crew app.</p>';
        }
        s += '</div>';
        side.insertAdjacentHTML('afterbegin', s);
        const chip = body.querySelector('.hsum .chip.money');
        if (chip && take) chip.innerHTML = `Each of ${n} <b>$${Math.round(take / n).toLocaleString('en-US')}</b>`;
    }

    // ------------------------------------------------------------------ the labels
    labels() {
        const g = this.game, M = this.M, ui = g.ui;
        if (ui && ui.mapCategory) {
            ui.mapCategory('heist', { name: 'Heists', kind: 'heist: a planning board, two of you and hired hands', color: HEIST_COLOR, icon: 'cash' });
            ui.mapCategory('crewheist', { name: 'Crew heists', kind: 'crew heist: call your crew in (phone: Crew)', color: CREW_COLOR, icon: 'crew', draw: drawCrew });
        }
        if (!M) return;
        M.heistTag = (def) => heistTag(def, M);
        // the markers of the crew heists: sky blue rings and beams (missions.js made them gold)
        if (M.markers) {
            const A = g.activities;
            let ring = null, beam = null;
            for (const mk of M.markers) {
                const t = heistTag(mk.def, M);
                if (!t || !t.crew) continue;
                if (!ring) { ring = mk.ring.material.clone(); ring.color.set(CREW_COLOR); beam = A && A.beamMaterial ? A.beamMaterial(0x00abeb) : ring; }
                mk.ring.material = ring; mk.beam.material = beam;
            }
        }
        // (the mission list's tab and names: missions/screens.js asks M.heistTag)
        injectStyle();
    }

    // ------------------------------------------------------------------ the phone
    hookPhone() {
        const g = this.game, ph = g.phone;
        if (!ph || !ph.addApp) return;
        ph.addApp({ id: 'crew', name: 'Crew', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="8" r="2.5"/><circle cx="17" cy="8" r="2.5"/><circle cx="12" cy="6.5" r="3"/><path d="M2.5 19c.5-3 2.3-5 4.5-5M21.5 19c-.5-3-2.3-5-4.5-5M6.5 20c.6-3.6 2.8-6 5.5-6s4.9 2.4 5.5 6"/></svg>', open: (s) => this.crewScreen(s) });
        // the Jobs app: the heists first, each under its own heading
        const jobs = ph.apps.find((a) => a.id === 'jobs');
        if (jobs) {
            const open = jobs.open;
            jobs.open = (s, p) => { this.jobsHeists(s); return open(s, p); };
        }
    }
    crewScreen(s) {
        const g = this.game, M = this.M, def = this.job();
        if (!def) { line(s, 'No crew heist yet: they open after the prologue.'); return null; }
        const crew = this.crew(def.id), n = this.size(def.id);
        head(s, `Crew heist · ${def.name.replace('The Four: ', '')}`);
        line(s, !crew.length ? 'Nobody called yet: the usual four go. Call people below to choose your crew.' : n < 2 ? 'Waiting for your crew: the job starts when at least one of them is at the board.' : `${n} of 4 here · the take split ${n} ways`);
        addBars(g, row(s, { title: `${PLAYERS[g.who]} (you)`, sub: 'the parts nobody else has', icon: PLAYERS[g.who].charAt(0) }), `c${g.who}`);
        s.lastChild.dataset.crew = 'you';
        for (const c of crew) { const rr = row(s, { title: c.name, sub: `${ROLE_NAME[c.role]} · ${c.status === 'here' ? 'at the board' : 'on the way'}`, right: c.status === 'here' ? 'here' : fmtEta(c.eta), icon: c.name.charAt(0) }); rr.dataset.crew = c.key; addBars(g, rr, c.key); }
        const at = M.startOf(def);
        if (at) row(s, { title: 'Set the waypoint to the board', sub: fmtDist(Math.hypot(at.x - g.playerPos().x, at.z - g.playerPos().z)), icon: 'map', pick: () => g.nav.setWaypoint(at.x, at.z, `${def.name}: the board`) }).dataset.act = 'way';
        head(s, 'Call the others');
        const R = g.roster;
        for (let i = 0; i < 4; i++) {
            if (i === g.who) continue;
            const key = `c${i}`, inIt = crew.find((c) => c.key === key);
            const rr = row(s, { title: R ? R.chars[i].name : PLAYERS[i], sub: inIt ? `in the crew: ${ROLE_NAME[inIt.role]}` : 'ask them to join', icon: PLAYERS[i].charAt(0), pick: () => this.call(key, def.id) });
            rr.dataset.call = key; addBars(g, rr, key);
        }
        head(s, 'Hired crew');
        for (const h of SPECIALISTS) {
            const key = `h:${h.id}`, inIt = crew.find((c) => c.key === key);
            const rr = row(s, { title: h.name, sub: inIt ? `in the crew: ${ROLE_NAME[inIt.role]}` : `${ROLE_NAME[h.role]}`, icon: h.name.charAt(0), pick: () => this.call(key, def.id) });
            rr.dataset.call = key; addBars(g, rr, key);
        }
        if (crew.length) row(s, { title: 'Send everyone home', sub: 'back to the usual four', icon: 'x', pick: () => this.clear(def.id) }).dataset.act = 'clear';
        if (this.lastAnswer) line(s, `Last call: ${this.lastAnswer.text}`);
        return null;
    }
    jobsHeists(s) {
        const g = this.game, M = this.M;
        if (!M) return;
        const P = g.playerPos(), out = { crew: [], solo: [] };
        for (const d of M.defs.values()) {
            if (d.kind !== 'heist' || M.isDone(d.id) || M.locked(d)) continue;
            const p = M.startOf(d), t = heistTag(d, M);
            if (!p || !t) continue;
            (t.crew ? out.crew : out.solo).push({ d, p, dd: Math.hypot(p.x - P.x, p.z - P.z) });
        }
        const list = (title, arr, crew) => {
            if (!arr.length) return;
            head(s, title);
            for (const e of arr.sort((a, b) => a.dd - b.dd)) {
                const r = row(s, { title: e.d.name.replace('The Four: ', ''), sub: crew ? `Crew heist · call your crew in (Crew app)` : `Heist · ${e.d.blurb ? e.d.blurb.slice(0, 48) : 'a planning board'}`, right: fmtDist(e.dd), pick: () => { g.nav.setWaypoint(e.p.x, e.p.z, `${crew ? 'Crew heist' : 'Heist'}: ${e.d.name}`); r.classList.add('done'); } });
                r.dataset.kind = crew ? 'crewheist' : 'heist';
            }
        };
        list('Crew heists', out.crew, true);
        list('Heists', out.solo, false);
        if (out.crew.length || out.solo.length) head(s, 'Jobs near you');
    }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let styled = false;
function injectStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.textContent = `.crewtag { display: inline-block; padding: 0 0.35em; border-radius: 3px; background: ${CREW_COLOR}; color: #051a53; font-weight: 700; font-size: 0.85em; letter-spacing: 0.04em; }
.crewtag.solo { background: ${HEIST_COLOR}; }
.hsec.crewcall { border-left: 3px solid ${CREW_COLOR}; padding-left: 0.6rem; }`;
    document.head.appendChild(s);
}

export function installCrewCall(game) {
    if (!game.missions) return null;
    const C = new CrewCall(game);
    game.crewCall = C;
    game.systems.push(C);
    return C;
}
