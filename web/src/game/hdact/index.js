// sbs-hd-activities: things to do, for the Full and Light editions (and the desktop HD
// edition, which runs Full's code). The Mini edition leaves all of it out (game.js).
//
//   side jobs      the courier shift (courier.js) and the street-racing ladder (ladder.js)
//                  are new, started at their own markers (sites.js, a data table new areas
//                  add to); the taxi, tow, paramedic and fire shifts are jobs.js's, which
//                  this hooks for a summary screen at the end of every shift, the totals
//                  and the achievements
//   customs        two more tabs at the body shops: Performance (with nitrous and its HUD
//                  gauge) and Wheels and tint (customs.js)
//   income         rent from homes with upgrades, inspections, the Landlord app (income.js)
//   the phone      "Side Jobs" (every job: records, how it pays, the way to the nearest
//                  start) and "Landlord"
//   achievements   fourteen more and their statistics rows (achieve.js addAchievements)
//
// Kept in game.progress.sidejobs (rides in every save):
//   { v, courier: { lv, n, parcels, fragile, best, earned, shifts }, race: { rung, wins, losses, earned, best: [] },
//     parts: { engine, turbo, ... }, jobs: { tow: { earned, shifts, best } ... }, upgrades, partsFitted, nitrousFitted, nosSecs, nosUses, levels: { job: 1 } }
//
// For other code: game.sidejobs.courier.start(site), .ladder.start(site), .sites,
// .summary({ title, rows, earned, secs }), .st; game.customs; game.income.

import { DISTRICTS, ROAD } from '../../world/plan.js';
import { placeJobSites, JOB_SITES, addJobSites } from './sites.js';
import { Courier, courierRound, COURIER } from './courier.js';
import { Ladder, RIVALS, REMATCH } from './ladder.js';
import { Customs, CUSTOMS_CSS, PERF, NOS } from './customs.js';
import { Income, HOME_UPS, rentRate, INSPECT } from './income.js';
import { addAchievements, addStats, achFmt } from '../achieve.js';
import { row, line, head, dist, money as pmoney } from '../phone/kit.js';
import { APP_META, GLYPH } from '../phone/icons.js';
import { usd, rate } from '../prices.js';

// the two apps' tiles on the home screen (our own drawings)
const gl = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
GLYPH.briefcase = gl('<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5h6v2"/><path d="M3.5 12.5h17"/>');
GLYPH.keyring = gl('<circle cx="8" cy="12" r="3.6"/><path d="M11.5 12h9M17 12v3M20 12v2.5"/>');
APP_META.sidejobs = ['Side Jobs', 'briefcase', '#ffc837', '#d98a00'];
APP_META.landlord = ['Landlord', 'keyring', '#00abeb', '#051a53'];

export { JOB_SITES, addJobSites, RIVALS, PERF, HOME_UPS };
const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PART_NAMES = { engine: 'engine', turbo: 'turbo', brakes: 'brake', tyres: 'tyre', suspension: 'suspension', nitrous: 'nitrous' };
// the five jobs the "all trades" achievement wants, and the job each base kind is
const TRADES = ['taxi', 'courier', 'tow', 'ambulance', 'fire'];
const JOB_LABEL = { taxi: 'Taxi driver', courier: 'Delivery courier', tow: 'Tow truck', ambulance: 'Paramedic', fire: 'Firefighter', ladder: 'Street-racing ladder' };
const K_COURIER = { cat: 'courier', icon: 'parcel', color: '#c8ff6a', name: 'Courier depot', kind: 'side job: courier shift (any car or van)' };
const K_LADDER = { cat: 'streetrace', icon: 'chequer', color: '#ff3d9a', name: 'Street-racing meet', kind: 'side job: race the next rival on the ladder' };

export function installHdActivities(game) {
    if (game.sidejobs || !game.activities || !game.activities.map) return null;
    const H = new SideJobs(game);
    game.sidejobs = H;
    game.systems.push(H);
    return H;
}

export class SideJobs {
    constructor(game) {
        this.game = game;
        this.perfName = 'sidejobs';
        this.act = game.activities;
        this._prog = null;
        this.css();
        this.mapKinds();
        this.sites = placeJobSites(this.act, DISTRICTS, ROAD);
        this.markers = [];
        for (const s of this.sites) this.addMarker(s);
        this.courier = new Courier(this);
        this.ladder = new Ladder(this);
        this.customs = game.customs = new Customs(this);
        this.income = game.income = new Income(this);
        this.secT = 0; this.phoneDone = false;
        this.card = null; this.cardT = 0;
        this.hookJobs();
        this.hookCrash();
        this.hookEnd();
        this.achievements();
    }

    // ------------------------------------------------------------------ kept
    get st() {
        const g = this.game, p = g.progress || (g.progress = {});
        let s = p.sidejobs;
        if (!s || typeof s !== 'object' || Array.isArray(s)) s = p.sidejobs = {};
        if (this._prog !== p) { this._prog = p; this.clean(s); }
        return s;
    }
    clean(s) {
        const n = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? v : d);
        const c = s.courier && typeof s.courier === 'object' ? s.courier : {};
        s.courier = { lv: n(c.lv), n: n(c.n), parcels: n(c.parcels), fragile: n(c.fragile), best: n(c.best), earned: n(c.earned), shifts: n(c.shifts) };
        const r = s.race && typeof s.race === 'object' ? s.race : {};
        s.race = { rung: Math.min(RIVALS.length, Math.round(n(r.rung))), wins: n(r.wins), losses: n(r.losses), earned: n(r.earned), best: Array.isArray(r.best) ? r.best.slice(0, RIVALS.length).map((x) => n(x)) : [] };
        const pa = s.parts && typeof s.parts === 'object' ? s.parts : {};
        s.parts = {}; for (const p of PERF) s.parts[p.key] = Math.min(9, Math.round(n(pa[p.key])));
        const j = s.jobs && typeof s.jobs === 'object' ? s.jobs : {};
        s.jobs = {};
        for (const k of Object.keys(j)) if (/^[a-z]{2,12}$/.test(k) && j[k] && typeof j[k] === 'object') s.jobs[k] = { earned: n(j[k].earned), shifts: n(j[k].shifts), best: n(j[k].best), tips: n(j[k].tips) };
        const lv = s.levels && typeof s.levels === 'object' ? s.levels : {};
        s.levels = {}; for (const k of TRADES) if (lv[k]) s.levels[k] = 1;
        for (const k of ['upgrades', 'partsFitted', 'nitrousFitted', 'nosSecs', 'nosUses']) s[k] = n(s[k]);
        s.v = 1;
    }
    partName(k) { return PART_NAMES[k] || k; }
    levelDone(job) { this.st.levels[job] = 1; }
    jobRec(job) { const J = this.st.jobs; return J[job] || (J[job] = { earned: 0, shifts: 0, best: 0, tips: 0 }); }
    earnedAll() {
        const s = this.st;
        let e = s.courier.earned + s.race.earned;
        for (const k in s.jobs) e += s.jobs[k].earned;
        return e;
    }

    // ------------------------------------------------------------------ starting and ending
    canStart() {
        const g = this.game, M = g.missions, C = g.crimes;
        return g.state === 'playing' && !this.act.current && !(M && M.current) && !(g.range && g.range.active) && !(C && C.busy && (C.busy() || C.freeze));
    }
    endJob(c, msg) { if (this.act.current === c) this.act.endActivity(msg); }
    notify(from, text) { const ph = this.game.phone; if (ph && ph.notify) { try { ph.notify({ from, text, quiet: true }); } catch (e) { /* the phone's */ } } }
    addMarker(s) {
        const A = this.act, courier = s.job === 'courier';
        const m = A.addMarker(courier ? 'courier' : 'streetrace', s.x, s.z, 4.5, {
            name: s.name, color: courier ? 0xc8ff6a : 0xff3d9a, kindInfo: courier ? K_COURIER : K_LADDER, site: s,
            hintDrive: courier ? `E: ${s.name}: courier shift` : '',
            onStart: () => (courier ? this.courier.start(s) : this.ladder.start(s)),
        });
        s.marker = m;
        this.markers.push(m);
        if (this.game.parked) this.game.parked.clearAround(s.x, s.z, 6);
        return m;
    }

    // The summary card at the end of a shift or a race: what was done and earned. It stays
    // nine seconds, or until X or a click.
    summary(o) {
        if (typeof document === 'undefined') return;
        const g = this.game;
        let el = this.card;
        if (!el) {
            el = this.card = document.createElement('div');
            el.id = 'jobsummary'; el.className = 'jobsummary hidden';
            el.addEventListener('click', () => this.hideCard());
            (document.getElementById('hud') || document.body).appendChild(el);
        }
        let h = `<div class="js-head"><b>${esc(o.title)}</b><span>${o.secs ? `${Math.floor(o.secs / 60)} min ${Math.round(o.secs % 60)} s` : ''}</span></div><div class="js-pay">${money(o.earned || 0)}</div><table>`;
        for (const [k, v] of o.rows || []) h += `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`;
        el.innerHTML = `${h}</table><div class="js-foot">click to close</div>`;
        el.dataset.job = o.job || '';
        el.classList.remove('hidden');
        this.cardT = 9;
        this.lastSummary = o;
        if (g.audio && g.audio.cash && o.earned > 0) { try { g.audio.cash(); } catch (e) { /* no sound */ } }
    }
    hideCard() { if (this.card) this.card.classList.add('hidden'); this.cardT = 0; }

    // jobs.js's shifts: totals per job, the taxi's tips and the summary when one ends
    hookJobs() {
        const J = this.game.jobs, self = this;
        if (!J || J._hdWrap) return;
        J._hdWrap = true;
        const level = J.levelDone.bind(J);
        J.levelDone = (c, pay, text) => {
            const r = level(c, pay, text);
            const m = /tip of \$(\d+)/.exec(text || '');
            if (m) c.tips = (c.tips || 0) + Number(m[1]);
            if (TRADES.includes(c.job)) self.levelDone(c.job);
            return r;
        };
        const end = J.endShift.bind(J);
        J.endShift = (c) => {
            end(c);
            try {
                const rec = self.jobRec(c.job);
                rec.earned += c.earned || 0; rec.shifts++; rec.best = Math.max(rec.best, c.earned || 0); rec.tips += c.tips || 0;
                const R = J.rec(c.job), name = (J.JOBS[c.job] && J.JOBS[c.job].title) || c.job;
                const rows = [['Levels done', String(c.done || 0)], ['Calls answered', String(c.calls || 0)]];
                if (c.job === 'taxi') rows.push(['Tips', money(c.tips || 0)]);
                rows.push(['Best level in a shift', String(R.lv || 0)], ['Best shift', money(R.best || 0)], ['All shifts', money(rec.earned)]);
                self.summary({ title: `${name[0]}${name.slice(1).toLowerCase()} shift`, job: c.job, earned: c.earned || 0, secs: c.time || 0, rows });
            } catch (e) { console.warn('sidejobs summary', e); }
        };
    }
    // the activities' own taxi shift at a rank (any car) gets a summary too
    hookEnd() {
        const A = this.act, self = this;
        if (A._hdWrap) return;
        A._hdWrap = true;
        const end = A.endActivity.bind(A);
        A.endActivity = (msg) => {
            const c = A.current;
            end(msg);
            if (c && c.kind === 'taxi' && !c.run) {
                const rec = self.jobRec('taxi');
                rec.earned += c.earned || 0; rec.shifts++; rec.best = Math.max(rec.best, c.earned || 0);
                if ((c.fares || 0) > 0) self.levelDone('taxi');
                self.summary({ title: 'Taxi shift', job: 'taxi', earned: c.earned || 0, secs: 0, rows: [['Fares', String(c.fares || 0)], ['All taxi shifts', money(rec.earned)]] });
            }
        };
    }
    // crashes reach the activity that wants them (the courier's fragile parcels)
    hookCrash() {
        const g = this.game, self = this;
        if (typeof g.onCrash !== 'function' || g._hdCrash) return;
        g._hdCrash = true;
        const oc = g.onCrash.bind(g);
        g.onCrash = (car, impact, px, py, pz) => {
            oc(car, impact, px, py, pz);
            const c = self.act.current;
            if (c && c.onCrashHit && car === c.car && car === g.vehicle && g.realTime - (self.crashAt || -9) > 0.6) { self.crashAt = g.realTime; c.onCrashHit(impact); }
        };
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game;
        this.customs.update(dt);
        if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0 || (g.input.edges && g.input.edges.has('cancel') && !this.act.current)) this.hideCard(); }
        // the meet's key says which rival is next
        if (!this.act.current && this.act.inMarker && this.act.inMarker.site && this.act.inMarker.site.job === 'ladder' && g.mode === 'drive') {
            const s = this.act.inMarker.site;
            const t = this.ladder.hintFor(s);
            if (s.marker.hintDrive !== t) s.marker.hintDrive = t;
        }
        this.secT -= dt;
        if (this.secT > 0) return;
        this.secT = 1;
        if (g.state === 'playing') {
            try { this.income.second(); } catch (e) { console.warn('income', e); }
            for (const s of this.income.homes()) this.income.rec(s);
        }
        if (g.phone && !this.phoneDone) { this.phoneDone = true; this.phoneApps(g.phone); }
    }

    // ------------------------------------------------------------------ the maps
    mapKinds() {
        const ui = this.game.ui;
        if (!ui || !ui.mapCategory) return;
        ui.mapCategory('courier', { name: 'Courier depots', kind: K_COURIER.kind, color: K_COURIER.color, icon: 'parcel', draw: (c) => {
            c.beginPath(); c.moveTo(0, -0.9); c.lineTo(0.85, -0.45); c.lineTo(0.85, 0.5); c.lineTo(0, 0.95); c.lineTo(-0.85, 0.5); c.lineTo(-0.85, -0.45); c.closePath(); c.fill();
        } });
        ui.mapCategory('streetrace', { name: 'Street-racing meets', kind: K_LADDER.kind, color: K_LADDER.color, icon: 'chequer', draw: (c) => {
            c.fillRect(-0.85, -0.85, 0.2, 1.7);
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) c.fillRect(-0.6 + i * 0.48, -0.85 + j * 0.4, 0.48, 0.4);
            c.beginPath(); c.rect(-0.6, -0.85, 1.44, 1.2); c.lineWidth = 0.1; c.strokeStyle = c.fillStyle; c.stroke();
        } });
    }

    // ------------------------------------------------------------------ the phone
    nearestStart(job) {
        const g = this.game, P = g.playerPos();
        let best = null, bd = 1e18;
        const take = (x, z, name) => { const d = (x - P.x) ** 2 + (z - P.z) ** 2; if (d < bd) { bd = d; best = { x, z, name, d: Math.sqrt(d) }; } };
        if (job === 'courier' || job === 'ladder') { for (const s of this.sites) if (s.job === job) take(s.x, s.z, s.name); }
        else {
            const J = g.jobs;
            if (J && J.slots) for (const sl of J.slots) if (sl.job === job) take(sl.x, sl.z, sl.name || JOB_LABEL[job]);
            if (job === 'taxi') for (const m of this.act.markers) if (m.type === 'taxi' && !m.fare && !m.hidden) take(m.x, m.z, m.name || 'Taxi rank');
        }
        return best;
    }
    jobLine(job) {
        const s = this.st, J = this.game.jobs;
        if (job === 'courier') return `best level ${s.courier.lv}, ${s.courier.parcels} parcels, ${money(s.courier.earned)}`;
        if (job === 'ladder') return `${Math.min(s.race.rung, RIVALS.length)} of ${RIVALS.length} rivals beaten, ${money(s.race.earned)}`;
        const r = J && J.rec ? J.rec(job) : { lv: 0 };
        return `best level ${r.lv || 0}, ${money(this.jobRec(job).earned)} earned`;
    }
    phoneApps(ph) {
        if (!ph.addApp) return;
        const self = this;
        const way = (job) => {
            const n = self.nearestStart(job);
            if (!n) { self.game.ui.message('None found yet', 2); return; }
            self.game.nav.setWaypoint(n.x, n.z, n.name);
            self.game.ui.message(`The way to ${n.name} is on your map`, 2.5);
        };
        const HOW = {
            taxi: ['Take a taxi at a rank (or any car at a rank\'s marker), E. Pick up the fare at the kerb, drive smoothly to where they say.', 'Fare by distance, a tip for a smooth and quick ride; +12 % pay a level, the clock tightens.'],
            courier: ['Any car or van at a courier depot, E. A round of parcels for kerbs round the town; stop beside each drop.', `A parcel: ${money(usd('job', 60))} + ${Math.round(rate('job', 12))} cents a metre, fragile ones x 1.6 but they lose value in crashes; ${money(rate('job', 4))} a second to spare; +10 % a level, more parcels and more fragile ones.`],
            tow: ['Take the wrecker at a tow yard, E. Back up to the broken-down car, E hooks it, take it to the yard, E sets it down.', `Distance and time left, less ${money(rate('job', 600))} for each unit of damage on the way.`],
            ambulance: ['Take an ambulance at a hospital or paramedic station, E. Reach the patient, then the hospital before their health runs out (the siren is on).', 'Pay grows with the health left at the hospital.'],
            fire: ['Take the fire engine at a fire station, E. Hold the fire button to aim the water cannon with the camera; put the fire out before it spreads.', 'Pay by the fire and the time it took; fifteen burning spots end the shift.'],
            ladder: ['Drive to a street-racing meet, E. Race the next rival along the roads; first to the last gate wins.', `A purse of ${money(RIVALS[0].purse)} to ${money(RIVALS[RIVALS.length - 1].purse)} and a car part (a free upgrade level, fitted at a body shop). Rematches with the champion: 40 %.`],
        };
        ph.addApp({ id: 'sidejobs', name: 'Side Jobs', icon: 'briefcase', open: (el) => {
            head(el, `Side jobs: ${money(self.earnedAll())} earned`);
            for (const job of ['taxi', 'courier', 'tow', 'ambulance', 'fire', 'ladder']) {
                const n = self.nearestStart(job);
                const r = row(el, { title: JOB_LABEL[job], sub: self.jobLine(job), right: n ? dist(n.d) : '', pick: () => ph.push(JOB_LABEL[job], (s) => {
                    line(s, HOW[job][0], 'ph-text');
                    line(s, HOW[job][1], 'ph-note');
                    line(s, self.jobLine(job), 'ph-note');
                    if (job === 'ladder') {
                        head(s, 'The ladder');
                        RIVALS.forEach((R, i) => { const beat = i < self.st.race.rung; row(s, { title: `${i + 1}. ${R.name}`, sub: `${R.car}, ${money(R.purse)}, a ${PART_NAMES[R.part]} part`, right: beat ? 'beaten' : i === self.st.race.rung ? 'next' : '', cls: beat ? 'done' : '' }); });
                    }
                    if (job === 'courier') {
                        head(s, 'Levels');
                        for (const L of [1, 3, 5, 8]) { const R = courierRound(L); line(s, `Level ${L}: ${R.n} parcels, ${R.fragile} fragile, drops up to ${R.rMax} m, pay x ${R.payK.toFixed(1)}`, 'ph-note'); }
                    }
                    row(s, { title: 'Show the way', sub: 'to the nearest start', pick: () => way(job) }).dataset.act = 'way';
                    return null;
                }) });
                r.dataset.job = job;
            }
            const parts = PERF.filter((p) => self.st.parts[p.key] > 0).map((p) => `${p.name} x${self.st.parts[p.key]}`);
            if (parts.length) line(el, `Parts to fit at a body shop: ${parts.join(', ')}`, 'ph-note');
            return null;
        } });
        ph.addApp({ id: 'landlord', name: 'Landlord', icon: 'house', badge: () => (self.income.st.pend ? 1 : 0), open: (el) => self.landlordScreen(el, ph) });
    }
    landlordScreen(el, ph) {
        const I = this.income, g = this.game, P = g.property, t = I.totals(), st = I.st;
        head(el, `${money(t.day)} a game day`);
        const sum = line(el, `${t.homes} home${t.homes === 1 ? '' : 's'} let (${money(t.rentDay)} a day), ${t.biz} business${t.biz === 1 ? '' : 'es'} (${money(t.bizDay)} a day). Waiting: ${money(t.now)}. Collected so far: ${money(t.collected)}.`, 'ph-note');
        sum.dataset.act = 'totals';
        row(el, { title: 'Collect everything', sub: `${money(t.now)} waiting in rent boxes and safes`, pick: () => { const r = I.collectAll(); g.ui.message(r === true || typeof r === 'object' ? `Collected ${money(r.sum)} from ${r.n} place${r.n === 1 ? '' : 's'}` : r, 3); ph.render(); } }).dataset.act = 'collectall';
        if (st.pend && P) {
            const s = P.byId.get(st.pend.id);
            if (s) {
                const left = Math.max(0, st.pend.due - P.clock);
                row(el, { title: `Inspection at ${s.name}`, sub: `be there within ${Math.ceil(left * 30)} s of play; pass chance ${Math.round(I.passChance(s) * 100)} %`, right: dist(Math.hypot(g.playerPos().x - s.x, g.playerPos().z - s.z)), pick: () => g.nav.setWaypoint(s.x, s.z, `Inspection: ${s.name}`) }).dataset.act = 'inspection';
                row(el, { title: 'Pay a consultant', sub: 'they show the inspector round: it passes', right: money(I.consultantCost()), pick: () => { const r = I.payConsultant(); if (r !== true) g.ui.message(r, 2.5); ph.render(); } }).dataset.act = 'consultant';
            }
        }
        const R = g.business && g.business.raids && g.business.raids.cur;
        if (R && R.site) row(el, { title: `Under attack: ${R.site.name}`, sub: 'get there and fight them off', pick: () => g.nav.setWaypoint(R.site.x, R.site.z, R.site.name) }).dataset.act = 'raid';
        const homes = I.homes().filter((s) => I.mine(s));
        if (homes.length) head(el, 'Homes let');
        for (const s of homes) {
            const r = I.rec(s);
            row(el, { title: s.name, sub: `${money(I.rate(s))} a day, ${HOME_UPS.filter((u) => r.up[u.key]).length} of ${HOME_UPS.length} upgrades`, right: money(I.rent(s)), pick: () => ph.push(s.name, (sc) => this.homeScreen(sc, s, ph)) }).dataset.home = s.id;
        }
        const B = g.business, bizs = B && B.mine ? B.mine() : [];
        if (bizs.length) head(el, 'Businesses');
        for (const s of bizs) {
            const i = B.info(s.id);
            if (!i) continue;
            row(el, { title: s.name, sub: `${money(i.day)} a day, upgrades ${i.upgrades.reduce((a, u) => a + u.level, 0)} of ${i.upgrades.length * 3}`, right: money(i.cash), pick: () => ph.push(s.name, (sc) => this.bizScreen(sc, s, ph)) }).dataset.biz = s.id;
        }
        if (!homes.length && !bizs.length) line(el, 'You own nothing yet. Homes and businesses are for sale on the map (the For sale boards) and in Zillow.', 'ph-note');
        if (st.log.length) { head(el, 'Lately'); for (const e of st.log.slice(0, 8)) line(el, `${e.text}${e.d ? ` (${e.d > 0 ? '+' : '-'}${money(Math.abs(e.d))})` : ''}`, 'ph-note'); }
        return { tick: () => { const t2 = I.totals(); sum.textContent = `${t2.homes} home${t2.homes === 1 ? '' : 's'} let (${money(t2.rentDay)} a day), ${t2.biz} business${t2.biz === 1 ? '' : 'es'} (${money(t2.bizDay)} a day). Waiting: ${money(t2.now)}. Collected so far: ${money(t2.collected)}.`; } };
    }
    homeScreen(el, s, ph) {
        const I = this.income, g = this.game, r = I.rec(s);
        line(el, `${money(I.rate(s))} a game day in rent; the box holds ${money(I.cap(s))}. In it now: ${money(I.rent(s))}. Collected so far: ${money(r.n)}.`, 'ph-note');
        row(el, { title: 'Collect the rent', right: money(I.rent(s)), pick: () => { const x = I.collectRent(s.id); g.ui.message(x === true ? 'Rent collected' : x, 2); ph.render(); } }).dataset.act = 'collect';
        for (const u of HOME_UPS) {
            const cost = Math.round(s.price * u.cost);
            row(el, { title: u.name, sub: u.what, right: r.up[u.key] ? 'done' : money(cost), off: !!r.up[u.key], cls: r.up[u.key] ? 'done' : '', pick: () => { const x = I.upgradeHome(s.id, u.key); g.ui.message(x === true ? `${u.name}: done` : x, 2.5); ph.render(); } }).dataset.up = u.key;
        }
        line(el, `Inspection pass chance here: ${Math.round(I.passChance(s) * 100)} %`, 'ph-note');
        row(el, { title: 'Show the way', pick: () => g.nav.setWaypoint(s.x, s.z, s.name) });
        return null;
    }
    bizScreen(el, s, ph) {
        const g = this.game, B = g.business, i = B.info(s.id);
        line(el, `${money(i.day)} a game day; in the safe ${money(i.cash)} of ${money(i.cap)}. Raids fought off: ${i.raids.won}, lost: ${i.raids.lost}.`, 'ph-note');
        row(el, { title: 'Collect the safe', right: money(i.cash), pick: () => { const m0 = g.money, x = g.property.collect(s.id); if (x === true) this.income.st.tot.biz += g.money - m0; g.ui.message(x === true ? 'Collected' : x, 2); ph.render(); } }).dataset.act = 'collect';
        for (const u of i.upgrades) row(el, { title: `${u.name} ${'●'.repeat(u.level)}${'○'.repeat(3 - u.level)}`, sub: u.level < 3 ? u.next : u.what, right: u.level < 3 ? money(u.cost) : 'done', off: u.level >= 3, pick: () => { const x = B.upgrade(s.id, u.key); g.ui.message(x === true ? `${u.name}: done` : x, 2.5); ph.render(); } }).dataset.up = u.key;
        line(el, `Inspection pass chance here: ${Math.round(this.income.passChance(s) * 100)} %`, 'ph-note');
        row(el, { title: 'Show the way', pick: () => g.nav.setWaypoint(s.x, s.z, s.name) });
        return null;
    }

    // ------------------------------------------------------------------ achievements and statistics
    achievements() {
        const S = (A) => A.game.sidejobs && A.game.sidejobs.st;
        const I = (A) => A.game.income && A.game.income.st;
        addAchievements([
            { id: 'courier1', name: 'Signed For', desc: 'Deliver a parcel on a courier shift', get: (A) => S(A).courier.parcels, goal: 1 },
            { id: 'courier50', name: 'Rain or Shine', desc: 'Deliver 50 parcels', get: (A) => S(A).courier.parcels, goal: 50 },
            { id: 'fragile10', name: 'Handle With Care', desc: 'Deliver 10 fragile parcels without a scratch', get: (A) => S(A).courier.fragile, goal: 10 },
            { id: 'ladder1', name: 'Off the Line', desc: 'Beat your first street-racing rival', get: (A) => S(A).race.rung, goal: 1 },
            { id: 'ladder8', name: 'King of the Streets', desc: `Beat all ${RIVALS.length} rivals on the street-racing ladder`, get: (A) => S(A).race.rung, goal: RIVALS.length },
            { id: 'trades', name: 'Jack of All Trades', desc: 'Finish a level as taxi driver, courier, tow truck, paramedic and firefighter', get: (A) => TRADES.filter((k) => S(A).levels[k]).length, goal: TRADES.length },
            { id: 'gig50k', name: 'Hard Graft', desc: 'Earn $50,000 from side jobs', get: (A) => A.game.sidejobs.earnedAll(), goal: 50000, fmt: achFmt.money },
            { id: 'nitro', name: 'Bottled Lightning', desc: 'Fit nitrous to a car', get: (A) => S(A).nitrousFitted, goal: 1 },
            { id: 'tuned10', name: 'Built, Not Bought', desc: 'Buy 10 performance upgrades at body shops', get: (A) => S(A).upgrades, goal: 10 },
            { id: 'parts3', name: 'Spoils of the Street', desc: 'Fit 3 parts won in street races', get: (A) => S(A).partsFitted, goal: 3 },
            { id: 'rent1', name: 'Rent Day', desc: 'Collect rent from a home', get: (A) => I(A).tot.rent, goal: 1, fmt: achFmt.money },
            { id: 'income100k', name: 'Passive Income', desc: 'Collect $100,000 from rent and business safes', get: (A) => I(A).tot.rent + I(A).tot.biz, goal: 100000, fmt: achFmt.money },
            { id: 'inspect3', name: 'Clean Bill of Health', desc: 'Pass 3 inspections', get: (A) => I(A).tot.pass, goal: 3 },
            { id: 'defend3', name: 'Not on My Watch', desc: 'Fight off 3 raids on your businesses', get: (A) => A.game.income.raidsWon(), goal: 3 },
        ]);
        addStats((A, out) => {
            const s = S(A), i = I(A);
            out.push({ id: 'sidejobs', name: 'Earned from side jobs', value: achFmt.money(A.game.sidejobs.earnedAll()) });
            out.push({ id: 'parcels', name: 'Parcels delivered', value: achFmt.n(s.courier.parcels) });
            out.push({ id: 'rivals', name: 'Street-racing rivals beaten', value: `${Math.min(s.race.rung, RIVALS.length)} of ${RIVALS.length}` });
            out.push({ id: 'racewins', name: 'Street races won', value: achFmt.n(s.race.wins) });
            out.push({ id: 'nos', name: 'Nitrous used', value: `${Math.round(s.nosSecs)} s` });
            out.push({ id: 'rent', name: 'Rent collected', value: achFmt.money(i.tot.rent) });
            out.push({ id: 'inspections', name: 'Inspections passed / failed', value: `${i.tot.pass} / ${i.tot.fail}` });
        });
    }

    css() {
        if (typeof document === 'undefined' || document.getElementById('hdact-css')) return;
        const st = document.createElement('style');
        st.id = 'hdact-css';
        st.textContent = CUSTOMS_CSS + `
.jobsummary { position: absolute; top: 14%; left: 50%; transform: translateX(-50%); min-width: 18rem; max-width: 26rem; padding: 0.9rem 1.1rem; border-radius: 0.8rem;
  background: rgba(5, 26, 83, 0.92); border: 1px solid #00abeb; color: #fff; font: 0.9rem/1.35 system-ui, sans-serif; pointer-events: auto; cursor: pointer; z-index: 6; box-shadow: 0 0.5rem 2rem rgba(0, 0, 0, 0.45); }
.jobsummary.hidden { display: none; }
.jobsummary .js-head { display: flex; justify-content: space-between; gap: 1rem; color: #00abeb; text-transform: uppercase; letter-spacing: 0.04em; font-size: 0.8rem; }
.jobsummary .js-pay { font-size: 2rem; font-weight: 800; color: #ffc837; margin: 0.2rem 0 0.4rem; }
.jobsummary table { width: 100%; border-collapse: collapse; }
.jobsummary td { padding: 0.15rem 0; border-bottom: 1px solid rgba(0, 171, 235, 0.2); }
.jobsummary td + td { text-align: right; }
.jobsummary .js-foot { margin-top: 0.4rem; font-size: 0.72rem; opacity: 0.6; text-align: right; }
@media (max-width: 600px) { .jobsummary { min-width: 0; width: calc(100% - 2rem); } }
`;
        document.head.appendChild(st);
    }
}
void COURIER; void NOS; void rentRate; void INSPECT; void REMATCH; void pmoney;
