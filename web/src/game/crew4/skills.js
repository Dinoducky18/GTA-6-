// CREW AI (round 12): the crew's skills and loyalty.
//
// Everyone who can do a crew heist (the four characters Mara, Dez, Lena and Tomas, and the
// hired hands called in from the phone) has four job skills and a loyalty:
//
//   driving    the getaway driver's speed, corner grip, braking and how fast it reacts (crew4/driver.js)
//   hacking    how long the vault takes the hacker (crew4/steps.js vault4)
//   shooting   the AI's aim: the chance a shot hits, and a head shot (crew4/squad.js)
//   stealth    the inside lead's part (the quiet way in); the player's stealth (game/skills.js)
//   loyalty    0..100: up with a success and a fair cut, down with a failure, being hurt
//              (went down or out on the job) or a low cut; under 25 they will not answer a
//              call for a crew heist (crewcall.js), from 80 they come back quicker when down
//
// A character's driving, shooting and stealth start from their own numbers (roster.js, grown
// by play in game/skills.js); hacking from HACK_START. A hired hand starts from their skill in
// their own part and 0.4 in the others. Jobs add to that: GROW (0.3) at most above the start,
// never past 1. A job done: +0.06 of GROW in the part played, +0.02 in each other skill used
// (shooting after a loud job); a job failed: +0.02 in the part (something is learned).
//
// The cut (the board's "Cut" choice, plan.cut): "even" (each the same share: fair) or "lead"
// (the player takes two shares: a low cut for the others).
//
// Saved in the save file under progress.crewSkills (the progress object is saved whole by
// game.js, so no save code changed). An old save without it: everyone at their start, loyalty
// at its start, nothing lost.
//
//   game.crewSkills.of(key)                 { driving, hacking, shooting, stealth, loyalty, jobs }
//   game.crewSkills.value(key, skill)       0..1
//   game.crewSkills.loyalty(key)            0..100
//   game.crewSkills.keyOf(mate)             'c0'..'c3' or 'h:<hand id>'
//   game.crewSkills.mateSkills(key)         the squad's `sk` (shooting, driving, stealth, strength, hacking)
//   game.crewSkills.record(m, pass)         a job's end: what changed (lines)
//   game.crewSkills.last                    the last job's changes [{ key, name, skill, before, after, loyalty, dl }]

import { PLAYERS } from '../missions/cast.js';
import { SPECIALISTS } from '../missions/cast.js';

export const CREW_SKILLS = ['driving', 'hacking', 'shooting', 'stealth'];
export const SKILL_LABEL = { driving: 'Driving', hacking: 'Hacking', shooting: 'Shooting', stealth: 'Stealth' };
export const ROLE_SKILL = { driver: 'driving', hacker: 'hacking', gunman: 'shooting', inside: 'stealth' };
const HACK_START = [0.35, 0.2, 0.3, 0.85];           // Mara, Dez, Lena, Tomas (Tomas fitted alarms for twenty years)
export const GROW = 0.3;
const LOYAL_START = { char: 60, hand: 50 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v) => Number.isFinite(v);

export class CrewSkills {
    constructor(game) {
        this.game = game;
        this.last = [];
    }
    // the save's part: { v: 1, p: { key: { xp: { skill: 0..1 }, loyalty, jobs, wins, fails, hurt, low } } }
    get store() {
        const P = this.game.progress || (this.game.progress = {});
        let s = P.crewSkills;
        if (!s || typeof s !== 'object' || !s.p || typeof s.p !== 'object') s = P.crewSkills = { v: 1, p: {} };
        return s;
    }
    rec(key, make = true) {
        const P = this.store.p;
        let r = P[key];
        if (!r || typeof r !== 'object') { if (!make) return null; r = P[key] = {}; }
        if (!r.xp || typeof r.xp !== 'object') r.xp = {};
        for (const k of Object.keys(r.xp)) if (!CREW_SKILLS.includes(k) || !num(r.xp[k])) delete r.xp[k];
        if (!num(r.loyalty)) r.loyalty = key[0] === 'c' ? LOYAL_START.char : LOYAL_START.hand;
        r.loyalty = clamp(r.loyalty, 0, 100);
        for (const k of ['jobs', 'wins', 'fails', 'hurt', 'low']) if (!num(r[k]) || r[k] < 0) r[k] = 0;
        return r;
    }
    hand(key) { return key && key.startsWith('h:') ? SPECIALISTS.find((s) => `h:${s.id}` === key) || null : null; }
    name(key) {
        if (key[0] === 'c') return PLAYERS[+key.slice(1)] || key;
        const h = this.hand(key);
        return h ? h.name.split(' ')[0] : key;
    }
    keyOf(m) { return m && m.hand ? `h:${m.hand}` : `c${m ? m.i : 0}`; }
    // where a skill starts (before any job)
    base(key, skill) {
        const g = this.game;
        if (key[0] === 'c') {
            const i = +key.slice(1);
            if (skill === 'hacking') return HACK_START[i] ?? 0.3;
            if (g.skills && g.skills.value) return g.skills.value(skill, i);
            const R = g.roster, d = R && R.chars[i] ? R.chars[i].def.skills : null;
            return d && num(d[skill]) ? d[skill] : 0.4;
        }
        const h = this.hand(key);
        if (!h) return 0.4;
        return ROLE_SKILL[h.role] === skill ? h.skill : 0.4;
    }
    xp(key, skill) { const r = this.rec(key, false); const x = r && r.xp[skill]; return num(x) ? clamp(x, 0, 1) : 0; }
    value(key, skill) { return Math.min(1, this.base(key, skill) + GROW * this.xp(key, skill)); }
    loyalty(key) { const r = this.rec(key, false); return r ? r.loyalty : key[0] === 'c' ? LOYAL_START.char : LOYAL_START.hand; }
    of(key) {
        const r = this.rec(key, false);
        const o = { key, name: this.name(key), loyalty: Math.round(this.loyalty(key)), jobs: r ? r.jobs : 0, wins: r ? r.wins : 0 };
        for (const s of CREW_SKILLS) o[s] = this.value(key, s);
        return o;
    }
    // the squad's numbers for a crew member (crew4/squad.js reads m.sk)
    mateSkills(key) {
        const g = this.game;
        let strength = 0.5;
        if (key[0] === 'c') { const i = +key.slice(1); strength = g.skills && g.skills.value ? g.skills.value('strength', i) : (g.roster && g.roster.chars[i] ? g.roster.chars[i].def.skills.strength : 0.5); }
        else { const h = this.hand(key); strength = h && h.role === 'gunman' ? 0.6 : 0.5; }
        return { shooting: this.value(key, 'shooting'), driving: this.value(key, 'driving'), stealth: this.value(key, 'stealth'), hacking: this.value(key, 'hacking'), strength, loyalty: this.loyalty(key) };
    }
    add(key, skill, amount) {
        if (!CREW_SKILLS.includes(skill) || !(amount > 0)) return 0;
        const r = this.rec(key);
        const before = this.value(key, skill);
        r.xp[skill] = Math.min(1, this.xp(key, skill) + amount);
        return this.value(key, skill) - before;
    }
    // A job's end: skills and loyalty for everyone on it (the player's own character too).
    // people: [{ key, role, down, out, share, fair }]; returns lines for the end screen.
    apply(people, pass, loud) {
        const out = [];
        this.last = [];
        for (const p of people) {
            const r = this.rec(p.key);
            const part = ROLE_SKILL[p.role] || 'stealth';
            const before = this.value(p.key, part);
            r.jobs++;
            if (pass) { r.wins++; this.add(p.key, part, 0.06); if (loud && part !== 'shooting') this.add(p.key, 'shooting', 0.02); if (p.role === 'driver' || p.drove) { /* the drive out */ } else if (part !== 'stealth') this.add(p.key, 'stealth', 0.01); }
            else { r.fails++; this.add(p.key, part, 0.02); }
            let dl = 0;
            const why = [];
            if (pass) { dl += 6; why.push('a job done'); } else { dl -= 8; why.push('a job failed'); }
            if (p.out) { dl -= 8; r.hurt++; why.push('hurt badly'); } else if (p.down) { dl -= 4; r.hurt++; why.push('went down'); }
            if (pass && p.share !== undefined && p.fair > 0) {
                const k = p.share / p.fair;
                if (k >= 0.95) { dl += 4; why.push('a fair cut'); } else if (k < 0.85) { dl -= 10; r.low++; why.push('a low cut'); }
            }
            const l0 = r.loyalty;
            r.loyalty = clamp(r.loyalty + dl, 0, 100);
            const after = this.value(p.key, part);
            const e = { key: p.key, name: this.name(p.key), role: p.role, skill: part, before: +before.toFixed(3), after: +after.toFixed(3), loyalty: Math.round(r.loyalty), dl: Math.round(r.loyalty - l0), why };
            this.last.push(e);
            if (!p.player) out.push(`${e.name}: ${SKILL_LABEL[part]} ${Math.round(before * 100)} → ${Math.round(after * 100)}, loyalty ${Math.round(l0)} → ${e.loyalty} (${why.join(', ')})`);
        }
        return out;
    }
    // A hostage (bank staff or customer) hurt on a job (owner decision, round 12). Not called yet: the
    // bank's people cannot be shot until world/interiors/banks.js puts them on the list bullets hit.
    // Every crew member on the job loses 5 loyalty; the police's heat (heat.js, the police session's
    // piece) gets 20 for the county, guarded since heat.js may not be in this build.
    hostageHurt(pos) {
        const g = this.game, F = g.four, S = F && F.squad;
        if (S && S.active) for (const mt of S.mates) { const r = this.rec(this.keyOf(mt)); r.loyalty = clamp(r.loyalty - 5, 0, 100); }
        try { g.heat?.add?.(pos && Number.isFinite(pos.x) ? { x: pos.x, z: pos.z } : g.playerPos(), 20, 'hostage'); } catch (e) { /* no heat in this build */ }
    }
    // From the job just ended (game.four): who was on it, their parts, who went down, the shares.
    record(m, pass) {
        const g = this.game, F = g.four;
        if (!F || !F.squad) return [];
        const S = F.squad, s = F.lastSplit && m && m.def && F.lastSplit.id === m.def.id ? F.lastSplit : null;
        const roles = S.roles || {};
        const people = [];
        const ways = s ? (s.ways || s.size || 4) : 4;
        const fair = s && s.take ? s.take / ways : 0;
        const roleOf = (i) => Object.keys(roles).find((r) => roles[r] === i) || 'gunman';
        // the player's own character: their part (or the parts nobody else has)
        people.push({ key: `c${g.who}`, role: roleOf(g.who), down: !!S.wasDown, out: false, share: s ? s.shares[g.who] : undefined, fair, player: true });
        for (const mt of S.mates) {
            const key = this.keyOf(mt);
            people.push({ key, role: mt.role || roleOf(mt.i), down: !!(mt.wentDown || mt.down), out: !!mt.out, share: s && s.shares ? s.shares[mt.i] : undefined, fair });
        }
        return this.apply(people, pass, !!(m && (m.wentLoud || m.approach === 'loud')));
    }
}

// The cut: "lead" gives the player two shares and the others one (a low cut for them).
// Called after the payout (and after crewcall.js's split for a called crew), it moves the
// money between the purses that the payout filled.
export function applyCut(game, m, res) {
    const F = game.four, s = F && F.lastSplit, R = game.roster;
    if (!s || !m || !m.def || s.id !== m.def.id) return res;
    const plan = F.planOf(m);
    if (plan.cut !== 'lead') return res;
    const ids = Object.keys(s.shares).map(Number).filter((i) => s.shares[i] > 0);
    if (ids.length < 2 || !ids.includes(game.who)) return res;
    const pot = ids.reduce((a, i) => a + s.shares[i], 0);
    const w = ids.length + 1, unit = Math.round(pot / w);
    const hands = (game.crewCall && game.crewCall.active && game.crewCall.active.hands) || {};
    for (const i of ids) {
        const want = i === game.who ? pot - unit * (ids.length - 1) : unit;
        const d = want - s.shares[i];
        if (i === game.who) game.money += d;
        else if (!hands[i] && R && R.chars[i]) R.chars[i].money += d;
        s.shares[i] = want;
    }
    s.cut = 'lead';
    if (plan.split) plan.split.shares = { ...s.shares };
    const lines = (res.lines || []).slice();
    lines.push(`You took the leader's cut: ${money(s.shares[game.who])}; the others ${money(unit)} each`);
    return { ...res, lines, mine: s.shares[game.who] };
}
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

// One line of bars for a person (the phone's Crew app and the board)
export function skillBars(o, esc) {
    const bar = (label, v) => `<span class="cskill" title="${label} ${Math.round(v * 100)}"><i>${label.slice(0, 3)}</i><b style="width:${Math.round(v * 100)}%"></b></span>`;
    return `<span class="cskills">${CREW_SKILLS.map((k) => bar(SKILL_LABEL[k], o[k])).join('')}<span class="cloyal${o.loyalty < 25 ? ' low' : o.loyalty >= 80 ? ' high' : ''}" title="Loyalty ${o.loyalty}">♥ ${o.loyalty}</span></span>${esc ? '' : ''}`;
}

let styled = false;
export function skillStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const st = document.createElement('style');
    st.textContent = `.cskills { display: inline-flex; gap: 4px; align-items: center; flex-wrap: wrap; margin-top: 2px; }
.cskill { position: relative; display: inline-block; width: 52px; height: 13px; background: rgba(5,26,83,0.55); border-radius: 3px; overflow: hidden; font-size: 9px; line-height: 13px; }
.cskill b { position: absolute; left: 0; top: 0; bottom: 0; background: #00abeb; opacity: 0.8; }
.cskill i { position: relative; z-index: 1; font-style: normal; padding-left: 3px; color: #fff; }
.cloyal { font-size: 10px; color: #ffc837; margin-left: 2px; }
.cloyal.low { color: #ff6a5a; } .cloyal.high { color: #7fe08a; }
.what .cskills, .ph-what .cskills { display: flex !important; flex-direction: row !important; }
.what .cskills > span, .ph-what .cskills > span { display: inline-block !important; }
.what .cskills .cskill { width: 70px; }`;
    document.head.appendChild(st);
}
