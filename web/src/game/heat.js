// Police heat and investigations (round 12): the longer memory behind the wanted level.
//
// The wanted level is the chase of the moment and ends when the stars are lost. This adds
// two slower things on top of it (game.heat):
//
//   HEAT, per county (0 to 100). Crimes the police hear of, heists, bank jobs, street
//   events that went the wrong way and business raids fought out in the street add heat in
//   the county where they happened; it falls by itself over the game days (faster while the
//   player lies low). The county the player is in changes the police:
//       Calm (0-24)       as before
//       Watchful (25-49)  more patrol cars in the traffic, patrol cars come a little sooner
//       High (50-74)      more again; a checkpoint near the site of an open case; shop
//                         keepers are wary (less in the till, quicker to the alarm)
//       Lockdown (75+)    one more patrol car in a chase, they search longer
//
//   CASES. After a big job (a crew heist, a job of The Four, a story heist, a bank robbery)
//   the police open a case and build it from the evidence, a little every game hour:
//       witnesses   people near the job who saw it (scare them off with a gun, or bribe them)
//       cameras     the bank's or the shop's (a mask makes them worth far less; a quiet job
//                   that never set off an alarm leaves one camera at most; a hacker wipes them)
//       the car     the getaway car's plate was seen (repaint it at a body shop, change the
//                   plates at a chop shop, wreck it or leave it for good and it is gone)
//       items       what was left behind: shell casings, a glove, a dropped bag (walk back
//                   past the spot within two game hours to pick them up, or pay a cleaner)
//   Progress is shown on the phone (Heat app) and in the news. Lying low (no new heat and no
//   stars for six game hours) halves the pace. A lawyer knocks progress back once a case, a
//   detective can be bribed once a case. When every piece of evidence is gone the case goes
//   cold. When progress reaches 100 % there is a WARRANT: the police wait at one of the
//   played character's properties (the one nearest the job) for twelve game hours, two
//   patrol cars at the kerb. Come within 90 m and it is three stars; stay away and they
//   raid it: a business loses its safe and stock the way a lost business raid does
//   (business/raids.js penalty, connected, not copied), a home loses cash found in it. With
//   no property there is a bounty instead: for a game day any patrol car that sees the
//   player close up gives chase. An arrest closes every case past 40 % (charged).
//
// Saved inside game.progress.heat (the save already carries progress: no change to the save
// code). The witnesses' people, the getaway car and the parked patrol cars are not saved:
// they are looked up again or made again near the player.
//
//   game.heat.at(x, z)            heat of the county at that spot
//   game.heat.add(x, z, n, why)   add heat there
//   game.heat.add(county, n, why) add heat in a county (0..3); why 'hostage' also adds a victim witness
//   game.heat.cases()             the open cases ({ id, title, progress, evidence, ... })
//   game.heat.openCase(o)         open a case now (tests, other pieces): o as in openCase below
//   game.heat.act(caseId, what)   'witness' (bribe one), 'footage', 'cleaner', 'lawyer', 'detective'
//   game.heat.hours(h)            let h game hours pass for heat and cases (tests)
//   game.heat.warrant             null or { caseId, kind: 'stake' | 'bounty', site, until }
//
// Cost: update() samples once a second (no allocation when nothing is going on); a job being
// tracked looks at the people within 25 m once a second; the parked patrol cars exist only
// within 320 m of the player.

import { heatApp } from './phone/heatapp.js';
import { COUNTY_NAMES } from '../data/miami.js';
import { usd } from './prices.js';

// ---------------------------------------------------------------------- the numbers
export const TIERS = [
    { min: 0, name: 'Calm', color: '#4caf50', what: 'The police go about their usual business.' },
    { min: 25, name: 'Watchful', color: '#00abeb', what: 'More patrol cars on the roads; they answer a call a little sooner.' },
    { min: 50, name: 'High', color: '#ffc837', what: 'Patrols everywhere, checkpoints near open cases, wary shop keepers (less in the till, quicker to the alarm).' },
    { min: 75, name: 'Lockdown', color: '#ff3b30', what: 'One more patrol car in every chase, and they search longer before giving up.' },
];
export function tierOf(h) { let t = 0; for (let i = 0; i < TIERS.length; i++) if (h >= TIERS[i].min) t = i; return t; }

// heat in the county for an offence the police hear of (crime/law.js names)
export const CRIME_HEAT = {
    assault: 2, murder: 10, manslaughter: 6, wounding: 6, shots: 2, copattack: 12, arson: 5, explosion: 8,
    robbery: 8, bankjob: 20, burglary: 3, mugging: 3, pickpocket: 1, vandalism: 1, graffiti: 1, hitrun: 3,
    pedhit: 2, cartheft: 2, carjack: 3, joyriding: 1, ramming: 2, speeding: 0.5, evading: 3, fencing: 1,
};
export const K = {
    decayPerHour: 0.75,        // heat lost each game hour (18 a game day)
    lowKeyHours: 6,            // no new heat and no stars this long: lying low
    lowKeyDecay: 2,            // ... heat falls twice as fast
    lowKeyPace: 0.5,           // ... and cases build at half the pace
    heistHeat: 30, fourHeat: 35, loudHeat: 10, failedHeat: 10, bankHeat: 12,   // (the bank robbery's own offence adds 20 more)
    bizRaidHeat: 6, streetBadHeat: 4,
    // points a game hour that each piece of evidence adds to a case (100 completes it)
    pace: { witness: 0.35, camera: 0.45, car: 0.9, item: 0.3 },
    maskedCamera: 0.35,        // a camera that saw only a mask counts this much
    maxWitness: 4, maxCamera: 3, maxItem: 3,
    loudStart: 10,             // a loud job starts the case this far along
    // what lowering it costs (round 31: 2026 dollars, prices.js: balanced against what a big job pays, x 'reward')
    price: { witness: usd('reward', 1000), footage: usd('reward', 3000), cleaner: usd('reward', 1500), lawyer: usd('reward', 5000), detective: usd('reward', 8000) },
    raidCap: usd('reward', 20000),     // the most cash a raid on a home seizes
    lawyerCut: 30, detectiveCut: 15, detectiveHeat: 25,
    itemsHours: 2,             // dropped items can be picked up again this long
    witnessHours: 1,           // witnesses can be scared off this long after the job
    carGoneHours: 1,           // a getaway car left alone (or lost on a reload) this long is dumped
    arriveHours: 1,            // the police take this long to get to the property (nobody is caught the moment it is issued)
    stakeHours: 12, bountyHours: 24, stakeRange: 90, chargedAt: 40,
    arrestHeat: 30, raidHeat: 20,
    checkpointAt: 50, wary: 50, waryTill: 0.7, waryAlarm: 0.6,
    patrolShare: 0.05, patrolMore: 2,        // traffic police share: 5 % calm, up to 15 % at 100
    newsAt: [50, 80],
};

// Points a game hour that a case's evidence adds (before lying low).
export function paceOf(ev) {
    if (!ev) return 0;
    const P = K.pace;
    const cams = (ev.cameras || 0) * P.camera * (ev.masked ? K.maskedCamera : 1);
    return (ev.witnesses || 0) * P.witness + cams + (ev.car && !ev.car.gone ? P.car : 0) + (ev.items || 0) * P.item;
}
export function evidenceLeft(ev) { return !!ev && ((ev.witnesses || 0) > 0 || (ev.cameras || 0) > 0 || (ev.car && !ev.car.gone) || (ev.items || 0) > 0); }
export function describeEvidence(ev) {
    if (!ev) return '';
    const out = [];
    if (ev.witnesses) out.push(`${ev.witnesses} witness${ev.witnesses > 1 ? 'es' : ''}`);
    if (ev.cameras) out.push(`${ev.cameras} camera${ev.cameras > 1 ? 's' : ''}${ev.masked ? ' (masked)' : ''}`);
    if (ev.car && !ev.car.gone) out.push(/[A-Z]/.test(ev.car.plate) ? `the car (${ev.car.plate})` : `the car (${ev.car.name || "seen"})`);
    if (ev.items) out.push(`${ev.items} item${ev.items > 1 ? 's' : ''} left behind`);
    return out.length ? out.join(', ') : 'no evidence left';
}

const N = 4;                   // counties (world/plan.js COUNTIES)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function installHeat(game) {
    const H = new Heat(game);
    game.heat = H;
    game.systems.push(H);
    return H;
}

export class Heat {
    constructor(game) {
        this.game = game;
        this.perfName = 'heat';
        this.K = K; this.TIERS = TIERS;
        this.secT = 0.5;
        this.job = null;          // a big job being watched: { kind, title, site, peds, maxPeds, masked, car, shots, alarmCam, wentLoud }
        this.refs = new Map();    // case id -> { peds: [], car } (not saved)
        this.cops = [];           // parked patrol cars: { car, key, x, z }
        this.lastHour = game.hour;
        this._prog = null;
        this.hook();
    }

    // ------------------------------------------------------------------ what is kept (game.progress.heat)
    get st() {
        const g = this.game, p = g.progress || (g.progress = {});
        let s = p.heat;
        if (!s || typeof s !== 'object' || Array.isArray(s)) s = p.heat = {};
        if (this._prog !== p) { this._prog = p; this.fresh(s); }
        return s;
    }
    // (a new game or a save loaded: the kept state is checked, what is not kept is dropped)
    fresh(s) {
        if (!Array.isArray(s.c)) s.c = [];
        for (let i = 0; i < N; i++) s.c[i] = clamp(finite(s.c[i]), 0, 100);
        s.c.length = N;
        s.clock = Math.max(0, finite(s.clock));
        s.lastHeat = finite(s.lastHeat, -1e6);
        s.nextId = Math.max(1, finite(s.nextId, 1) | 0);
        if (!Array.isArray(s.cases)) s.cases = [];
        s.cases = s.cases.filter((c) => c && typeof c === 'object' && Number.isFinite(c.x) && Number.isFinite(c.z)).slice(-8);
        for (const c of s.cases) {
            c.progress = clamp(finite(c.progress), 0, 100);
            c.state = ['open', 'warrant', 'cold', 'raided', 'charged', 'caught'].includes(c.state) ? c.state : 'open';
            c.title = String(c.title || 'A robbery');
            const e = c.ev = c.ev && typeof c.ev === 'object' ? c.ev : {};
            e.witnesses = clamp(finite(e.witnesses) | 0, 0, K.maxWitness);
            e.cameras = clamp(finite(e.cameras) | 0, 0, K.maxCamera);
            e.items = clamp(finite(e.items) | 0, 0, K.maxItem);
            e.masked = !!e.masked;
            if (e.car && typeof e.car === 'object') { e.car = { plate: String(e.car.plate || ''), name: String(e.car.name || 'car'), paint: finite(e.car.paint) | 0, gone: !!e.car.gone, why: String(e.car.why || ''), lost: finite(e.car.lost, -1) }; } else e.car = null;
            c.used = c.used && typeof c.used === 'object' ? c.used : {};
            c.news = finite(c.news) | 0;
            c.opened = finite(c.opened, s.clock);
        }
        if (!Array.isArray(s.news)) s.news = [];
        s.news = s.news.filter((n) => n && typeof n.text === 'string').slice(0, 8);
        const w = s.warrant;
        s.warrant = w && typeof w === 'object' && Number.isFinite(w.until) && (w.kind === 'stake' || w.kind === 'bounty') ? w : null;
        s.tip = !!s.tip;
        // (what is not kept)
        this.lastHour = this.game.hour;
        this.clearCops();
        this.refs.clear();
        this.job = null;
    }
    get warrant() { return this.st.warrant; }
    get clock() { return this.st.clock; }

    // ------------------------------------------------------------------ heat
    county(x, z) { const w = this.game.world; let c = -1; try { c = w.countyAt(x, z); } catch (e) { c = -1; } return c >= 0 && c < N ? c : 0; }
    countyName(i) { return COUNTY_NAMES[i] || ['Meridian County', 'Brightwater County', 'Cedar Fork County', 'Monroe County'][i] || 'the county'; }
    at(x, z) { return this.st.c[this.county(x, z)]; }
    here() { const P = this.game.playerPos(); return this.at(P.x, P.z); }
    // add(x, z, n, why): heat at a spot. add(county, n, why): heat in county 0..3 (or a { x, z }
    // in place of the county), the form the crew AI calls for bank hostages hurt:
    // game.heat.add(county, amount, 'hostage'). 'hostage' also counts as evidence (below).
    add(x, z, n, why = '') {
        let i;
        if (typeof n === 'string' || n === undefined) {
            why = n || ''; n = z;
            if (x && typeof x === 'object' && Number.isFinite(x.x)) i = this.county(x.x, x.z);
            else i = Number.isInteger(x) && x >= 0 && x < N ? x : this.county(this.game.playerPos().x, this.game.playerPos().z);
        } else i = this.county(x, z);
        if (!(n > 0)) return 0;
        if (why === 'hostage') this.hostageHurt(i);
        const s = this.st, before = s.c[i];
        s.c[i] = clamp(before + n, 0, 100);
        s.lastHeat = s.clock;
        const t0 = tierOf(before), t1 = tierOf(s.c[i]);
        if (t1 > t0 && t1 >= 1) {
            const g = this.game;
            if (g.ui && g.ui.toast) g.ui.toast(`Heat in ${this.countyName(i)}: ${TIERS[t1].name}. ${TIERS[t1].what}`, { kind: 'wanted', key: 'heat', secs: 5 });
            this.newsLine(`${this.countyName(i)}: police step up patrols${why ? ` after ${why}` : ''}`);
        }
        this.lastWhy = why;
        return s.c[i];
    }
    // A hostage (bank staff or customer) hurt: a victim who will testify. During a job it adds a
    // witness and an item (blood, a casing) to the case it will open; after one, to the newest
    // open case in that county.
    hostageHurt(county) {
        if (this.job) { this.job.hostages = (this.job.hostages || 0) + 1; return; }
        const s = this.st;
        for (let k = s.cases.length - 1; k >= 0; k--) {
            const c = s.cases[k];
            if (c.state !== 'open' || c.county !== county) continue;
            c.ev.witnesses = Math.min(K.maxWitness, c.ev.witnesses + 1);
            c.ev.items = Math.min(K.maxItem, c.ev.items + 1);
            return;
        }
    }
    // Let h game hours pass: heat falls, cases build, warrants run out.
    hours(h) {
        if (!(h > 0)) return;
        const s = this.st, g = this.game;
        // (big steps, a sleep, a night in a cell: done in hour-long pieces so the rules apply in order)
        while (h > 1e-6) {
            const dh = Math.min(1, h); h -= dh;
            s.clock += dh;
            const wanted = g.police && g.police.wanted > 0;
            if (wanted) this.lastStars = s.clock;
            const low = this.lyingLow();
            for (let i = 0; i < N; i++) s.c[i] = Math.max(0, s.c[i] - K.decayPerHour * (low ? K.lowKeyDecay : 1) * dh);
            for (const c of s.cases) if (c.state === 'open') this.build(c, dh, low);
            const w = s.warrant;
            if (w && s.clock >= w.until) this.warrantEnds(w);
        }
    }
    lyingLow() { const s = this.st, g = this.game; return !(g.police && g.police.wanted > 0) && s.clock - s.lastHeat >= K.lowKeyHours && s.clock - finite(this.lastStars, -1e6) >= K.lowKeyHours; }

    // ------------------------------------------------------------------ cases
    cases() { return this.st.cases.filter((c) => c.state === 'open' || c.state === 'warrant'); }
    caseById(id) { return this.st.cases.find((c) => c.id === id) || null; }
    // o: { kind: 'heist' | 'four' | 'bank' | 'other', title, x, z, witnesses, cameras, masked,
    //      car: { plate, name, paint } | null, items, loud, peds (people who saw it), carRef }
    openCase(o) {
        const s = this.st, g = this.game;
        const ev = {
            witnesses: clamp(o.witnesses | 0, 0, K.maxWitness), cameras: clamp(o.cameras | 0, 0, K.maxCamera), masked: !!o.masked,
            items: clamp(o.items | 0, 0, K.maxItem), car: o.car ? { plate: String(o.car.plate || ''), name: String(o.car.name || 'car'), paint: o.car.paint | 0, gone: false, why: '', lost: -1 } : null,
        };
        const c = { id: s.nextId++, kind: o.kind || 'other', title: String(o.title || 'A robbery'), x: Math.round(o.x), z: Math.round(o.z), county: this.county(o.x, o.z), opened: s.clock, progress: o.loud ? K.loudStart : 0, state: 'open', ev, used: {}, news: 0 };
        s.cases.push(c);
        if (s.cases.length > 8) { const old = s.cases.findIndex((x) => x.state !== 'open' && x.state !== 'warrant'); s.cases.splice(old >= 0 ? old : 0, 1); }
        this.refs.set(c.id, { peds: (o.peds || []).slice(0, K.maxWitness), car: o.carRef || null });
        if (!evidenceLeft(ev)) { c.state = 'cold'; this.newsLine(`${c.title}: police have no leads`); return c; }
        if (!s.tip) {
            s.tip = true;
            if (g.ui && g.ui.message) g.ui.message('Tip: the police are building a case. Open Heat on the phone (T) to see the evidence and how to get rid of it: scare off or bribe witnesses, wear a mask, repaint or dump the car, lie low.', 9);
            if (g.phone && g.phone.notify) { try { this.send({ from: 'Heat', text: 'The police build a case after a big job: witnesses, cameras, the getaway car, what was left behind. When it reaches 100 % they come for you at one of your properties. Lower it: scare or bribe witnesses, masks, repaint or dump the car, lie low, a lawyer.', quiet: true }); } catch (e) { /* the phone's own business */ } }
        }
        // (after the tip: the newest message after a job is the news)
        this.newsLine(`${c.title}: police appeal for witnesses. Evidence: ${describeEvidence(ev)}.`, true);
        return c;
    }
    build(c, dh, low) {
        this.checkEvidence(c);
        if (c.state !== 'open') return;
        if (!evidenceLeft(c.ev)) { this.goCold(c); return; }
        c.progress = Math.min(100, c.progress + paceOf(c.ev) * (low ? K.lowKeyPace : 1) * dh);
        for (let k = 0; k < K.newsAt.length; k++) if (c.news <= k && c.progress >= K.newsAt[k]) { c.news = k + 1; this.newsLine(k === 0 ? `${c.title}: detectives say they are making progress` : `${c.title}: an arrest is expected soon`, true); }
        if (c.progress >= 100) this.issueWarrant(c);
    }
    goCold(c) { c.state = 'cold'; this.newsLine(`${c.title}: the case has gone cold`, true); this.say(`The case "${c.title}" has gone cold: no evidence left.`); }
    // The evidence that can go by itself: witnesses scared off, the car changed or left.
    checkEvidence(c) {
        const s = this.st, g = this.game, r = this.refs.get(c.id), ev = c.ev;
        if (r && r.peds.length && s.clock - c.opened <= K.witnessHours) {
            for (let i = r.peds.length - 1; i >= 0; i--) {
                const p = r.peds[i];
                if (p.mode === 'dead' || p.cowed) { r.peds.splice(i, 1); if (ev.witnesses > 0) { ev.witnesses--; this.say(p.mode === 'dead' ? 'A witness will not be talking.' : 'A witness was scared off: they will not talk.'); } }
            }
        }
        const car = ev.car;
        if (car && !car.gone) {
            const v = r && r.car;
            const alive = v && g.vehicles.includes(v);
            let why = '';
            if (alive) {
                const paint = v.material && v.material.userData && v.material.userData.uPaint ? v.material.userData.uPaint.value.getHex() : car.paint;
                if (v.wreck || v.fire || v.destroyed) why = 'wrecked';
                else if (v.plate != null && String(v.plate) !== car.plate) why = 'other plates';      // (a plate may be a number: the plate picture's index)
                else if (paint !== car.paint) why = 'repainted';
                else if (g.vehicle === v) car.lost = -1;
                else {
                    const P = g.playerPos(), p = v.group.position;
                    if (Math.hypot(P.x - p.x, P.z - p.z) > 400) { if (car.lost < 0) car.lost = s.clock; else if (s.clock - car.lost >= K.carGoneHours) why = 'dumped'; } else car.lost = -1;
                }
            } else {
                // (thrown away by the game far off, or not there after a reload: left for good)
                if (car.lost < 0) car.lost = s.clock;
                else if (s.clock - car.lost >= K.carGoneHours) why = 'dumped';
            }
            if (why) { car.gone = true; car.why = why; this.say(`The getaway car is no use to the police any more (${why}).`); }
        }
    }
    // The player gets rid of something (the phone's Heat app). Returns true or the reason not.
    act(id, what) {
        const g = this.game, c = this.caseById(id);
        if (!c || c.state !== 'open') return 'There is no open case';
        const price = K.price[what];
        if (!Number.isFinite(price)) return 'Not something that can be done';
        if (g.money < price) return `That costs ${money(price)}`;
        const ev = c.ev;
        let done = '';
        if (what === 'witness') { if (!ev.witnesses) return 'No witnesses left'; ev.witnesses--; const r = this.refs.get(c.id); if (r && r.peds.length) r.peds.pop(); done = 'A witness took the money and remembers nothing'; }
        else if (what === 'footage') { if (!ev.cameras) return 'No footage left'; ev.cameras = 0; done = 'A hacker wiped the camera footage'; }
        else if (what === 'cleaner') { if (!ev.items) return 'Nothing left behind'; ev.items = 0; done = 'A cleaner got rid of what was left behind'; }
        else if (what === 'lawyer') { if (c.used.lawyer) return 'The lawyer has done what they can'; c.used.lawyer = 1; c.progress = Math.max(0, c.progress - K.lawyerCut); done = `The lawyer got evidence thrown out: the case is back to ${Math.round(c.progress)} %`; }
        else if (what === 'detective') { if (c.used.detective) return 'The detective will not take money twice'; c.used.detective = 1; c.progress = Math.max(0, c.progress - K.detectiveCut); const s = this.st; s.c[c.county] = Math.max(0, s.c[c.county] - K.detectiveHeat); done = `A detective looks the other way: the case slows and heat in ${this.countyName(c.county)} drops`; }
        g.money -= price;
        if (g.ui && g.ui.message) g.ui.message(`${done} (${money(price)})`, 4);
        if (!evidenceLeft(ev)) this.goCold(c);
        if (g.autosaveSoon) g.autosaveSoon('heat');
        return true;
    }

    // ------------------------------------------------------------------ the warrant
    // The played character's property nearest to the job: { id, name, x, z, kx, kz, kyaw, type }
    propertyFor(c) {
        const P = this.game.property;
        if (!P || !P.sites) return null;
        let best = null, bd = Infinity;
        for (const s of P.sites) {
            const o = P.own[s.id];
            if (!o || o.w !== this.game.who) continue;
            const d = (s.x - c.x) ** 2 + (s.z - c.z) ** 2;
            if (d < bd) { bd = d; best = s; }
        }
        return best;
    }
    issueWarrant(c) {
        const s = this.st, g = this.game;
        if (s.warrant) { c.progress = 99.5; return; }        // (one warrant at a time: this one waits)
        c.state = 'warrant';
        const site = this.propertyFor(c);
        if (site) {
            s.warrant = { caseId: c.id, kind: 'stake', site: { id: site.id, name: site.name, x: site.x, z: site.z, kx: finite(site.kx, site.x), kz: finite(site.kz, site.z), kyaw: finite(site.kyaw), type: site.type }, from: s.clock + K.arriveHours, until: s.clock + K.arriveHours + K.stakeHours };
            this.newsLine(`${c.title}: police obtain a warrant`, true);
            this.say(`Warrant: the police will be at ${site.name} within the hour and wait there ${K.stakeHours} game hours. Stay away, or they raid it when they give up waiting.`, { x: site.x, z: site.z, label: `Police at ${site.name}` });
        } else {
            s.warrant = { caseId: c.id, kind: 'bounty', site: null, until: s.clock + K.bountyHours };
            this.newsLine(`${c.title}: a warrant is out; every patrol has your description`, true);
            this.say(`Warrant: every patrol car has your face for the next ${K.bountyHours} game hours. Keep away from them.`);
        }
        if (g.ui && g.ui.big) g.ui.big('WARRANT ISSUED', 2.5);
        if (g.audio && g.audio.alert) { try { g.audio.alert(); } catch (e) { /* no sound */ } }
    }
    // The stake-out is over without the player: the police raid the property.
    warrantEnds(w) {
        const s = this.st, g = this.game, c = this.caseById(w.caseId);
        s.warrant = null;
        this.clearCops('stake');
        if (!c) return;
        if (w.kind === 'bounty') { c.state = 'cold'; this.newsLine(`${c.title}: the search is called off`, true); this.say('The warrant has run out: the patrols stop looking for you.'); return; }
        c.state = 'raided';
        const P = g.property, site = P && P.byId ? P.byId.get(w.site.id) : null, o = site && P.own[site.id];
        let text;
        if (site && o && site.type === 'biz' && g.business && g.business.raids && g.business.raids.penalty) {
            // (the business's own loss of a raid: business/raids.js)
            const lost = g.business.raids.penalty(site, o);
            if (g.business.note) g.business.note(`${site.name}: police raid, ${money(lost)} seized and the stock`, -lost);
            text = `Police raided ${site.name}: ${money(lost)} seized from the safe and the stock taken as evidence.`;
        } else {
            const take = Math.min(K.raidCap, Math.round(Math.max(0, g.money) * 0.15));
            g.money -= take;
            text = `Police raided ${w.site.name}: ${money(take)} in cash seized.`;
        }
        s.c[c.county] = Math.max(0, s.c[c.county] - K.raidHeat);
        this.newsLine(`${c.title}: police raid ${w.site.name}`, true);
        this.say(text);
        if (g.autosaveSoon) g.autosaveSoon('heat');
    }
    // The player walked into the stake-out, or a patrol knew them from the bounty.
    caught(why, pos) {
        const s = this.st, g = this.game, w = s.warrant;
        if (!w) return;
        const c = this.caseById(w.caseId);
        s.warrant = null;
        if (c) c.state = 'caught';
        // (the waiting cars join the chase)
        for (let i = this.cops.length - 1; i >= 0; i--) {
            const k = this.cops[i];
            if (k.key !== 'stake') continue;
            this.cops.splice(i, 1);
            if (g.police && g.vehicles.includes(k.car)) { k.car.mission = false; g.police.addUnit(k.car); }
        }
        if (g.crimes && g.crimes.setWanted) g.crimes.setWanted(Math.max(3, g.police ? g.police.wanted : 0), why, { desc: true, pos });
        else if (g.police) g.police.raise(0, 3, pos);
    }

    // ------------------------------------------------------------------ parked patrol cars (stake-outs and checkpoints)
    parkCop(key, x, z, yaw) {
        const g = this.game;
        let built = true;
        try { const mod = g.police && g.police.prebuilt; built = mod ? mod() : true; } catch (e) { built = true; }
        if (!built) return null;
        let car = null;
        try { car = g.spawnCar('police', x, z, yaw, { paint: 0x111111, finish: 'gloss', tint: 0.6 }); } catch (e) { car = null; }
        if (!car) return null;
        car.mission = true;            // (game.cleanupVehicles leaves it: this removes it)
        car.npc = true; car.policeCar = true; car.lightsOn = true; car.siren = false;
        car.heatCop = key;
        const k = { car, key, x, z };
        this.cops.push(k);
        return k;
    }
    clearCops(key = null) {
        const g = this.game;
        for (let i = this.cops.length - 1; i >= 0; i--) {
            const k = this.cops[i];
            if (key && k.key !== key) continue;
            this.cops.splice(i, 1);
            if (g.vehicles && g.vehicles.includes(k.car) && g.vehicle !== k.car) { try { g.removeVehicle(k.car); } catch (e) { /* gone */ } }
        }
    }
    holdCops() {
        const g = this.game;
        for (let i = this.cops.length - 1; i >= 0; i--) {
            const k = this.cops[i];
            if (!g.vehicles.includes(k.car) || g.vehicle === k.car) { this.cops.splice(i, 1); continue; }
            const c = k.car.controls; c.throttle = 0; c.steer = 0;
            const fwd = k.car.forwardSpeed ? k.car.forwardSpeed() : k.car.speed;
            if (fwd > 0.8) { c.brake = 1; c.handbrake = 0; } else { c.brake = 0; c.handbrake = 1; }
        }
    }
    copsOf(key) { let n = 0; for (const k of this.cops) if (k.key === key) n++; return n; }

    // The stake-out: two patrol cars at the kerb of the property while the player is near.
    stakeout(P) {
        const w = this.st.warrant, g = this.game;
        if (!w || w.kind !== 'stake') { if (this.copsOf('stake')) this.clearCops('stake'); return; }
        const s = w.site, d = Math.hypot(P.x - s.x, P.z - s.z);
        if (this.st.clock < finite(w.from)) return;          // (on their way)
        if (d < 320 && !this.copsOf('stake')) {
            const fx = Math.sin(s.kyaw), fz = Math.cos(s.kyaw);
            this.parkCop('stake', s.kx - fx * 6, s.kz - fz * 6, s.kyaw);
            this.parkCop('stake', s.kx + fx * 7, s.kz + fz * 7, s.kyaw + Math.PI);
        } else if (d > 360 && this.copsOf('stake')) this.clearCops('stake');
        if (d < K.stakeRange && g.state === 'playing') this.caught(`The police were waiting at ${s.name}`, { x: s.x, y: g.world.groundAt(s.x, s.z), z: s.z });
    }
    // The bounty: a patrol car close by knows the player.
    bounty(P) {
        const w = this.st.warrant, g = this.game;
        if (!w || w.kind !== 'bounty' || !g.traffic || (g.police && g.police.wanted > 0)) return;
        for (const a of g.traffic.agents) if (a.kind === 'police' && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 35 * 35) { this.caught('A patrol knew you from the warrant', P); return; }
    }
    // A checkpoint on the road near an open case, while the county's heat is High.
    checkpoints(P) {
        const g = this.game, s = this.st;
        let want = null, wd = 1e18;
        for (const c of s.cases) {
            if (c.state !== 'open' || s.c[c.county] < K.checkpointAt) continue;
            const d = (c.x - P.x) ** 2 + (c.z - P.z) ** 2;
            if (d < 300 * 300 && d < wd) { wd = d; want = c; }
        }
        const have = this.cops.find((k) => k.key === 'check');
        if (have && (!want || have.caseId !== want.id || Math.hypot(have.x - P.x, have.z - P.z) > 340)) { this.clearCops('check'); return; }
        if (want && !have) {
            const spot = this.checkSpot(want);
            if (!spot) return;
            const k = this.parkCop('check', spot.x, spot.z, spot.yaw + Math.PI / 2);
            if (k) { k.caseId = want.id; k.waved = false; }
            return;
        }
        if (!have || !g.vehicles.includes(have.car)) return;
        const d = Math.hypot(have.x - P.x, have.z - P.z);
        if (d > 16 || (g.police && g.police.wanted > 0)) { if (d > 40) have.waved = false; return; }
        const c = this.caseById(have.caseId), v = g.mode === 'drive' ? g.vehicle : null;
        let why = '';
        if (v) {
            const car = c && c.ev.car, plate = g.crimes && g.crimes.carcrime ? g.crimes.carcrime.plate(v) : v.plate;
            if (car && !car.gone && String(plate) === car.plate) why = 'The checkpoint knew the getaway car';
            else if (v.stolen && v.theft && v.theft.status >= 2) why = 'The checkpoint knew the stolen car';
        } else if (g.style && g.style.cur && g.style.cur.worn && g.style.cur.worn.mask) why = 'A mask at a police checkpoint';
        if (why) {
            this.cops.splice(this.cops.indexOf(have), 1);
            have.car.mission = false;
            if (g.police) g.police.addUnit(have.car);
            if (g.crimes && g.crimes.setWanted) g.crimes.setWanted(Math.max(2, g.police ? g.police.wanted : 0), why, { desc: true });
        } else if (!have.waved) { have.waved = true; if (g.ui && g.ui.toast) g.ui.toast('Police checkpoint: they wave you through', { kind: 'info', key: 'heatcheck', secs: 3 }); }
    }
    checkSpot(c) {
        const g = this.game, plan = g.world.plan;
        for (let k = 0; k < 6; k++) {
            const a = k * 1.05 + (c.id % 5), r = 60 + (k % 3) * 30;
            let nr = null;
            try { nr = plan.nearestRoad(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 60); } catch (e) { nr = null; }
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t);
            if (s && Number.isFinite(s.x)) return s;
        }
        return null;
    }

    // ------------------------------------------------------------------ watching a big job
    beginJob(kind, title, site = null) {
        this.job = { kind, title, site: site ? { x: site.x, z: site.z } : null, peds: [], maxPeds: 0, masked: false, car: null, carNear: false, shots: 0, alarmCam: false, silenced: 0, t: 0 };
        return this.job;
    }
    sampleJob(P) {
        const j = this.job, g = this.game;
        if (!j) return;
        j.t++;
        const m = g.missions && g.missions.current;
        if (!j.site && m && m.points && m.points.target && Number.isFinite(m.points.target.x)) j.site = { x: m.points.target.x, z: m.points.target.z };
        if (m && m.wentLoud) j.wentLoud = true;
        const S = j.site;
        const near = S ? Math.hypot(P.x - S.x, P.z - S.z) < 90 : true;
        if (!near) return;
        if (g.style && g.style.cur && g.style.cur.worn && g.style.cur.worn.mask) j.masked = true;
        if (g.mode === 'drive' && g.vehicle && !g.vehicle.policeCar) { j.car = g.vehicle; j.carNear = true; }
        // (the people who can see the player now: the most at any moment are the witnesses)
        if (g.peds) {
            const seen = [];
            g.peds.forNear(P.x, P.z, 25, (p) => { if (p.mode !== 'dead' && !p.cowed && !p.gunman && seen.length < 8) seen.push(p); });
            if (seen.length > j.maxPeds) { j.maxPeds = seen.length; j.peds = seen.slice(0, K.maxWitness); }
        }
    }
    endJob(o = {}) {
        const j = this.job, g = this.game;
        this.job = null;
        if (!j) return null;
        const P = g.playerPos(), site = j.site || o.site || { x: P.x, z: P.z };
        const peds = j.peds.filter((p) => p.mode !== 'dead' && !p.cowed);
        const hurt = j.hostages || 0;          // (hostages hurt: victims who testify, and what they leave behind)
        const witnesses = Math.min(K.maxWitness, Math.max(0, Math.min(K.maxWitness, peds.length) - Math.min(j.silenced, 2)) + hurt);
        const loud = !!(o.loud || j.wentLoud);
        let cameras = j.kind === 'bank' || j.kind === 'four' ? 3 : 2;
        if (!loud && !j.alarmCam) cameras = Math.min(cameras, 1);        // (a quiet job: the crew had the cameras looped)
        const items = Math.min(K.maxItem, (j.shots > 0 ? 1 : 0) + (loud ? 1 : 0) + (o.mistakes > 0 ? 1 : 0) + (hurt > 0 ? 1 : 0));
        let car = null, carRef = null;
        const v = j.car && g.vehicles.includes(j.car) ? j.car : g.mode === 'drive' ? g.vehicle : null;
        if (v && (j.carNear || g.vehicle === v) && !v.policeCar) {
            carRef = v;
            const paint = v.material && v.material.userData && v.material.userData.uPaint ? v.material.userData.uPaint.value.getHex() : 0;
            car = { plate: g.crimes && g.crimes.carcrime ? g.crimes.carcrime.plate(v) : (v.plate || 'unknown'), name: v.name || v.kind || 'car', paint };
        }
        const heat = (j.kind === 'four' ? K.fourHeat : j.kind === 'bank' ? K.bankHeat : K.heistHeat) + (loud ? K.loudHeat : 0);
        this.add(site.x, site.z, heat, j.title);
        return this.openCase({ kind: j.kind, title: j.title, x: site.x, z: site.z, witnesses, cameras, masked: j.masked, items, car, carRef, loud, peds });
    }

    // ------------------------------------------------------------------ hooks into the other pieces
    hook() {
        const g = this.game, C = g.crimes, self = this;
        // crimes the police hear of (crime/crimes.js tell, and the police module's own)
        if (C) {
            const tell = C.tell.bind(C);
            C.tell = (entries, pos, o = {}) => {
                const fresh = entries.filter((e) => e && e.status < 2);
                tell(entries, pos, o);
                for (const e of fresh) if (e.status >= 2) self.add(pos.x, pos.z, CRIME_HEAT[e.type] || 1, (e.name || '').toLowerCase());
            };
            const fromPolice = C.fromPolice.bind(C);
            const MAP = { shots: 'shots', shootped: 'wounding', shootcop: 'copattack', theft: 'cartheft', carjack: 'carjack', ped: 'pedhit', cop: 'ramming', speeding: 'speeding' };
            C.fromPolice = (type, pos, known) => {
                const n = C.nextId;
                fromPolice(type, pos, known);
                if (known && C.nextId > n && MAP[type]) self.add(pos.x, pos.z, CRIME_HEAT[MAP[type]] || 1, '');
                if (self.job && (type === 'shots' || type === 'shootped' || type === 'shootcop')) self.job.shots++;
            };
            // a witness silenced during a job does not count
            const silence = C.silence.bind(C);
            C.silence = (p, why) => { if (self.job && p && p.witness) self.job.silenced++; silence(p, why); };
            // an alarm with a camera during a job; wary keepers phone sooner where the heat is high
            const alarm = C.alarm.bind(C);
            C.alarm = (x, z, o = {}) => {
                if (self.job && o.camera) self.job.alarmCam = true;
                if (self.at(x, z) >= K.wary && Number.isFinite(o.call) && o.call > 0) o = { ...o, call: o.call * K.waryAlarm };
                return alarm(x, z, o);
            };
            // bank robberies are big jobs; shop keepers are wary where the heat is high
            C.on('robbery:start', (d) => {
                const s = d && d.place;
                if (!s) return;
                if (s.kind === 'bank' && !self.job) self.beginJob('bank', `Bank robbery at ${s.name || 'a bank'}`, s);
                if (self.at(s.x, s.z) >= K.wary && !s.fixedCash && Number.isFinite(s.cash)) {
                    s.cash = Math.round(s.cash * K.waryTill / 10) * 10;
                    if (g.ui && g.ui.toast) g.ui.toast('The keeper is wary: the police have been round. Less in the till, quicker to the alarm.', { kind: 'wanted', key: 'heatwary', secs: 4 });
                }
            });
            C.on('robbery:end', (d) => {
                const s = d && d.place;
                if (!s || s.kind !== 'bank' || !self.job || self.job.kind !== 'bank') return;
                if (d.how === 'done' || d.how === 'grab' || d.how === 'ran') self.endJob({ site: s, loud: true });
                else self.job = null;
            });
            // an arrest: the police have what they wanted
            C.on('arrest', () => {
                const s = self.st, P = g.playerPos();
                const i = self.county(P.x, P.z);
                s.c[i] = Math.max(0, s.c[i] - K.arrestHeat);
                for (const c of s.cases) if ((c.state === 'open' && c.progress >= K.chargedAt) || c.state === 'warrant') { c.state = 'charged'; self.newsLine(`${c.title}: a suspect is charged`, true); }
                if (s.warrant) { s.warrant = null; self.clearCops('stake'); }
            });
        }
        // shots fired during a job (the police module's own gunfire check)
        if (g.police && g.police.shotsFired) {
            const shots = g.police.shotsFired.bind(g.police);
            g.police.shotsFired = (pos, noise) => { if (self.job) self.job.shots++; return shots(pos, noise); };
        }
        // heists: crew heists, The Four, story heists (all are missions with kind 'heist')
        const M = g.missions;
        if (M && M.on) {
            M.on('started', (e) => {
                const def = M.defs && M.defs.get(e.id);
                if (!def || def.kind !== 'heist') return;
                const four = /^f4_/.test(def.id) || (g.four && g.four.isFour && g.four.isFour(def));
                self.beginJob(four ? 'four' : 'heist', def.name || 'A heist', null);
            });
            M.on('done', (e) => {
                const def = M.defs && M.defs.get(e.id);
                if (!def || def.kind !== 'heist' || !self.job) return;
                const L = M.lastResult;
                self.endJob({ mistakes: L && L.lines ? L.lines.filter((l) => /mistake/.test(l)).length : 0 });
            });
            M.on('failed', (e) => {
                const def = M.defs && M.defs.get(e.id);
                if (!def || def.kind !== 'heist' || !self.job) return;
                const j = self.job, P = g.playerPos(), S = j.site || P;
                self.job = null;
                self.add(S.x, S.z, K.failedHeat, `a failed ${def.name || 'heist'}`);
            });
        }
        this.hookLater = 3;      // (the street events and the businesses are made after this piece: hooked a moment later)
    }
    hookOthers() {
        const g = this.game, self = this;
        // street events that went the bad way
        const S = g.street;
        if (S && S.finish && !S._heat) {
            S._heat = true;
            const finish = S.finish.bind(S);
            S.finish = (ev, result, o = {}) => {
                const P = ev && Number.isFinite(ev.x) ? ev : g.playerPos();
                if (o && o.side === 'bad' && result !== 'aborted') self.add(P.x, P.z, K.streetBadHeat, 'trouble in the street');
                return finish(ev, result, o);
            };
        }
        // a business raid fought out in the street
        const R = g.business && g.business.raids;
        if (R && !R._heat) {
            R._heat = true;
            for (const k of ['won', 'lost']) {
                const f = R[k].bind(R);
                R[k] = (c, why) => { if (c && c.site && c.arrived && c.type === 'gang') self.add(c.site.x, c.site.z, K.bizRaidHeat, `a shoot-out at ${c.site.name}`); return f(c, why); };
            }
        }
        // the phone's Heat app
        if (g.phone && g.phone.addApp && !this.appDone) { this.appDone = true; try { g.phone.addApp(heatApp(g, g.phone, this)); } catch (e) { console.warn('heat: the phone did not take the app', e); } }
        return !!(g.street || g.business) && this.appDone;
    }

    // ------------------------------------------------------------------ news and messages
    newsLine(text, toPhone = false) {
        const s = this.st, g = this.game;
        s.news.unshift({ text, day: Math.floor(s.clock / 24), hour: Math.round(g.hour) });
        if (s.news.length > 8) s.news.length = 8;
        if (!toPhone) return;
        this.send({ from: 'City Newsdesk', text, kind: 'news' });
        const S = g.social;
        if (S && typeof S.post === 'function') { try { S.post({ user: 'citynewsdesk', kind: 'news', text: `POLICE: ${text}`, likes: 300 }); } catch (e) { /* the feed's own business */ } }
    }
    say(text, wp = null) {
        const g = this.game;
        if (g.phone && g.phone.notify) { this.send({ from: 'Heat', text, wp }); return; }
        if (g.ui && g.ui.message) g.ui.message(text, 4);
    }
    // The phone's messages go out one at a time, a few seconds apart and after whatever the job
    // itself just sent (the heist's own news stays on top when it comes; no two toasts at once).
    send(m) { (this.outbox || (this.outbox = [])).push(m); if (!(this.sendT > 0)) this.sendT = 3; }
    flush(dt) {
        const g = this.game;
        if (!this.outbox || !this.outbox.length) return;
        this.sendT -= dt;
        if (this.sendT > 0) return;
        this.sendT = 3;
        const m = this.outbox.shift();
        if (g.phone && g.phone.notify) { try { g.phone.notify({ ...m, quiet: !!m.quiet || g.state !== 'playing' }); } catch (e) { /* the phone's own business */ } }
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game = this.game) {
        const g = game;
        if (this.hookLater > 0) { this.hookLater -= dt; if (this.hookLater <= 0 && !this.hookOthers()) this.hookLater = 2; }
        if (this.cops.length) this.holdCops();
        if (this.outbox && this.outbox.length) this.flush(dt);
        this.secT -= dt;
        if (this.secT > 0) return;
        this.secT = 1;
        const s = this.st;
        // the game clock: hours passed since the last look (a sleep, a night in a cell count)
        const h = g.hour, dh = ((h - this.lastHour) % 24 + 24) % 24;
        this.lastHour = h;
        if (g.state === 'playing' && dh > 0 && dh < 13) this.hours(dh);
        const P = g.playerPos();
        // what the heat here does to the police (ai/police.js, ai/traffic.js)
        // (Calm is as before: nothing changes under 25)
        const hh = s.c[this.county(P.x, P.z)], k = hh < TIERS[1].min ? 0 : hh / 100;
        if (g.police) g.police.heatK = k;
        if (g.traffic) g.traffic.policeShare = K.patrolShare * (1 + K.patrolMore * k);
        if (this.job) this.sampleJob(P);
        // dropped items picked up by walking back past the spot
        for (const c of s.cases) if (c.state === 'open' && c.ev.items > 0 && s.clock - c.opened <= K.itemsHours && g.mode === 'foot' && Math.hypot(P.x - c.x, P.z - c.z) < 25) { c.ev.items = 0; if (g.ui && g.ui.message) g.ui.message('You picked up what was left behind', 3); if (!evidenceLeft(c.ev)) this.goCold(c); }
        if (g.state !== 'playing') return;
        this.stakeout(P);
        this.bounty(P);
        this.checkpoints(P);
    }

    blips(out) {
        const w = this.st.warrant;
        if (w && w.kind === 'stake') out.push({ x: w.site.x, z: w.site.z, color: '#ff3b30', size: 6, edge: true, cat: 'police', label: `Police at ${w.site.name}`, kind: 'a warrant: the police are waiting here' });
        for (const k of this.cops) if (k.key === 'check') out.push({ x: k.x, z: k.z, color: '#3a7bff', size: 5, cat: 'police', label: 'Police checkpoint', kind: 'they check the cars going by' });
    }

    // For the phone and the tests: a summary of everything.
    info() {
        const s = this.st, P = this.game.playerPos(), here = this.county(P.x, P.z);
        return {
            here, counties: s.c.map((h, i) => ({ i, name: this.countyName(i), heat: Math.round(h), tier: tierOf(h), tierName: TIERS[tierOf(h)].name })),
            cases: s.cases.map((c) => ({ id: c.id, title: c.title, kind: c.kind, state: c.state, progress: Math.round(c.progress), pace: Math.round(paceOf(c.ev) * (this.lyingLow() ? K.lowKeyPace : 1) * 100) / 100, evidence: describeEvidence(c.ev), ev: c.ev, used: c.used, county: c.county, x: c.x, z: c.z })),
            warrant: s.warrant, news: s.news.slice(), low: this.lyingLow(), clock: s.clock,
        };
    }
}
