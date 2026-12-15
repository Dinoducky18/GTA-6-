// SBS r14 ACHIEVEMENTS: statistics and achievements.
//
// What it keeps (in the save, as game.progress.achieve, so it rides along with every save
// the game already writes; a save from before this piece simply has no such key and
// starts from nothing, with what the save shows of its progress counted at once):
//
//   s        the running numbers: metres walked, driven, flown and swum, top speed (m/s),
//            crashes, money earned and spent, police escapes (and five-star ones), the
//            highest wanted level and county heat, busts
//   shops    the ids of the shops visited (each counted once)
//   counties the counties set foot in (0..3)
//   u        the achievements unlocked: { id: seconds played when unlocked }
//
// Numbers the game already keeps are read, not copied: cars stolen (crimes' own stats),
// heists and crew jobs done and story chapters (missions' records), property owned,
// postcards and stunt jumps, time played. So an old save shows its true totals.
//
// Cost: the frame adds a few numbers (distance; no objects made). Four times a second it
// looks at speed, money and the wanted level; once a second it checks the achievements
// (one loop over 31 rows of plain functions). The screens are drawn only when opened.
//
//   game.achieve.stats()        [{ id, name, value }]   the statistics, formatted
//   game.achieve.rows()         [{ id, name, desc, done, cur, goal, text }]
//   game.achieve.unlocked(id)   true once earned
//   game.achieve.check(quiet)   unlocks what is due (quiet: no notifications)

import { ACTS } from './missions/campaign.js';
import { usd } from './prices.js';

const KM = 1000;
const fmtKm = (m) => `${(m / KM).toFixed(m < 10 * KM ? 2 : 1)} km`;
const fmtMoney = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const fmtN = (v) => String(Math.floor(v));
const fmtKmh = (ms) => `${Math.round(ms * 3.6)} km/h`;
const fmtTime = (s) => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

// The achievements. get(A) reads the number; goal is what unlocks it; fmt shows progress.
export const ACHIEVEMENTS = [
    { id: 'walk1', name: 'Stretch Your Legs', desc: 'Walk 1 km', get: (A) => A.s.walk, goal: 1 * KM, fmt: fmtKm },
    { id: 'walk42', name: 'Marathon Feet', desc: 'Walk 42 km in total', get: (A) => A.s.walk, goal: 42 * KM, fmt: fmtKm },
    { id: 'drive10', name: 'Sunday Drive', desc: 'Drive 10 km', get: (A) => A.s.drive, goal: 10 * KM, fmt: fmtKm },
    { id: 'drive100', name: 'Long Haul', desc: 'Drive 100 km in total', get: (A) => A.s.drive, goal: 100 * KM, fmt: fmtKm },
    { id: 'fly10', name: 'Up in the Clouds', desc: 'Fly 10 km in a plane or helicopter', get: (A) => A.s.fly, goal: 10 * KM, fmt: fmtKm },
    { id: 'swim500', name: 'Strong Stroke', desc: 'Swim 500 m', get: (A) => A.s.swim, goal: 500, fmt: fmtKm },
    { id: 'speed200', name: 'Redline', desc: 'Reach 200 km/h in any vehicle', get: (A) => A.s.top, goal: 200 / 3.6, fmt: fmtKmh },
    { id: 'steal1', name: 'Borrowed, Not Stolen', desc: 'Take a car that is not yours', get: (A) => A.stolen(), goal: 1, fmt: fmtN },
    { id: 'steal25', name: 'Lot Lizard', desc: 'Take 25 cars that are not yours', get: (A) => A.stolen(), goal: 25, fmt: fmtN },
    { id: 'crash10', name: 'Fender Bender', desc: 'Crash 10 times', get: (A) => A.s.crashes, goal: 10, fmt: fmtN },
    { id: 'crash100', name: 'Insurance Nightmare', desc: 'Crash 100 times', get: (A) => A.s.crashes, goal: 100, fmt: fmtN },
    // the money goals, in the same 2026 dollars as the rewards (ids kept for old saves) // (round 31: 2026 dollars, prices.js)
    { id: 'earn10k', name: 'Pocket Money', desc: `Earn ${fmtMoney(usd('reward', 10000))} in total`, get: (A) => A.s.earned, goal: usd('reward', 10000), fmt: fmtMoney },
    { id: 'earn1m', name: 'Seven Figures', desc: `Earn ${fmtMoney(usd('reward', 1000000))} in total`, get: (A) => A.s.earned, goal: usd('reward', 1000000), fmt: fmtMoney },
    { id: 'spend100k', name: 'Big Spender', desc: `Spend ${fmtMoney(usd('reward', 100000))} in total`, get: (A) => A.s.spent, goal: usd('reward', 100000), fmt: fmtMoney },
    { id: 'heist1', name: 'The First Score', desc: 'Finish a heist', get: (A) => A.d.heists, goal: 1, fmt: fmtN },
    { id: 'heist5', name: 'Career Criminal', desc: 'Finish 5 heists', get: (A) => A.d.heists, goal: 5, fmt: fmtN },
    { id: 'crew1', name: 'Team Player', desc: 'Finish a crew job', get: (A) => A.d.crew, goal: 1, fmt: fmtN },
    { id: 'mission10', name: 'Reliable Hire', desc: 'Finish 10 missions or jobs', get: (A) => A.d.missions, goal: 10, fmt: fmtN },
    { id: 'chapter1', name: 'Turning the Page', desc: 'Finish a story chapter', get: (A) => A.d.chapters, goal: 1, fmt: fmtN },
    { id: 'story', name: 'Credits Roll', desc: 'Finish the story (any ending)', get: (A) => A.d.ending, goal: 1, fmt: (v) => (v >= 1 ? 'done' : 'not yet') },
    { id: 'escape1', name: 'Slipped the Net', desc: 'Lose the police after they chase you', get: (A) => A.s.escapes, goal: 1, fmt: fmtN },
    { id: 'escape10', name: 'Hard to Pin Down', desc: 'Lose the police 10 times', get: (A) => A.s.escapes, goal: 10, fmt: fmtN },
    { id: 'stars5', name: 'Public Enemy', desc: 'Reach a five-star wanted level', get: (A) => A.s.maxStars, goal: 5, fmt: (v) => `${Math.floor(v)} stars` },
    { id: 'escape5star', name: 'Vanishing Act', desc: 'Lose the police after a five-star chase', get: (A) => A.s.escapes5, goal: 1, fmt: fmtN },
    { id: 'heat80', name: 'Feeling the Heat', desc: 'Push the heat in a county to 80 %', get: (A) => A.s.maxHeat, goal: 80, fmt: (v) => `${Math.round(v)} %` },
    { id: 'prop1', name: 'Keys to the Door', desc: 'Own a property', get: (A) => A.d.props, goal: 1, fmt: fmtN },
    { id: 'prop5', name: 'Landlord', desc: 'Own 5 properties', get: (A) => A.d.props, goal: 5, fmt: fmtN },
    { id: 'shop1', name: 'Window Shopper', desc: 'Visit a shop', get: (A) => A.shops.length, goal: 1, fmt: fmtN },
    { id: 'shop10', name: 'Retail Therapy', desc: 'Visit 10 different shops', get: (A) => A.shops.length, goal: 10, fmt: fmtN },
    { id: 'counties', name: 'Every Corner', desc: 'Set foot in every county (4)', get: (A) => A.countyCount(), goal: 4, fmt: fmtN },
    { id: 'hour1', name: 'Settling In', desc: 'Play for an hour', get: (A) => A.game.playTime || 0, goal: 3600, fmt: fmtTime },
    { id: 'stunt5', name: 'Airtime', desc: 'Land 5 stunt jumps', get: (A) => ((A.game.progress && A.game.progress.stunts) || []).length, goal: 5, fmt: fmtN },
];
const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
// (sbs-hd-activities) other pieces add their own achievements and statistics rows. Call
// before a save is loaded (at install), so that a loaded save keeps what they unlocked.
//   addAchievements([{ id, name, desc, get(A), goal, fmt }])   get(A): A.game is the game
//   addStats((A, out) => out.push({ id, name, value }))
const EXTRA_STATS = [];
export function addAchievements(list) {
    for (const a of list) { if (!a || !a.id || BY_ID.has(a.id)) continue; if (!a.fmt) a.fmt = fmtN; ACHIEVEMENTS.push(a); BY_ID.set(a.id, a); }
}
export function addStats(fn) { if (typeof fn === 'function') EXTRA_STATS.push(fn); }
export const achFmt = { km: fmtKm, money: fmtMoney, n: fmtN, kmh: fmtKmh, time: fmtTime };
// the running numbers kept in the save (all start at 0)
const KEYS = ['walk', 'drive', 'fly', 'swim', 'top', 'crashes', 'earned', 'spent', 'escapes', 'escapes5', 'maxStars', 'maxHeat', 'busts'];

export class Achieve {
    constructor(game) {
        this.game = game;
        this.perfName = 'achieve';
        this._prog = null;
        this.st0 = null;
        // derived numbers, read from other systems now and then (not every frame)
        this.d = { heists: 0, crew: 0, missions: 0, chapters: 0, ending: 0, props: 0 };
        this.t = 0; this.secT = 0; this.propT = 0;
        this.lastX = NaN; this.lastZ = NaN;
        this.lastMoney = null; this.lastWho = -1; this.lastStars = 0; this.chasePeak = 0;
        this.bustAt = -99; this.crashAt = -99;
        this.fresh = true;           // the first check after a start is quiet (an old save's progress)
        this.hook();
    }

    // ------------------------------------------------------------------ kept state
    get st() {
        const g = this.game, p = g.progress || (g.progress = {});
        let s = p.achieve;
        if (!s || typeof s !== 'object' || Array.isArray(s)) s = p.achieve = {};
        if (this._prog !== p) { this._prog = p; this.clean(s); }
        return s;
    }
    clean(s) {
        if (!s.s || typeof s.s !== 'object') s.s = {};
        for (const k of KEYS) if (!Number.isFinite(s.s[k]) || s.s[k] < 0) s.s[k] = 0;
        if (!Array.isArray(s.shops)) s.shops = [];
        s.shops = s.shops.filter((x) => typeof x === 'string').slice(0, 500);
        if (!Array.isArray(s.counties)) s.counties = [];
        s.counties = s.counties.filter((x) => Number.isInteger(x) && x >= 0 && x < 8);
        if (!s.u || typeof s.u !== 'object' || Array.isArray(s.u)) s.u = {};
        for (const k of Object.keys(s.u)) if (!BY_ID.has(k)) delete s.u[k];
        s.v = 1;
    }
    get s() { return this.st.s; }
    get shops() { return this.st.shops; }
    countyCount() { return this.st.counties.length; }
    stolen() { const C = this.game.crimes; let n = 0; if (C && Array.isArray(C.statsOf)) for (const x of C.statsOf) n += (x && x.cars) | 0; return n; }
    unlocked(id) { return !!this.st.u[id]; }

    // ------------------------------------------------------------------ hooks (each marked, each wraps and calls the original)
    hook() {
        const g = this.game, self = this;
        // ACHIEVE HOOK: a new game or a loaded one: fresh baselines, derived numbers again
        const onStart = g.onStart;
        g.onStart = (cont) => { if (onStart) onStart(cont); self.started(); };
        // ACHIEVE HOOK: crashes (game.onCrash is called by every car; only the player's counts)
        if (typeof g.onCrash === 'function' && !g._achWrap) {
            g._achWrap = true;
            const oc = g.onCrash.bind(g);
            g.onCrash = (car, impact, px, py, pz) => {
                oc(car, impact, px, py, pz);
                if (car === g.vehicle && impact > 4 && g.realTime - self.crashAt > 1) { self.crashAt = g.realTime; self.s.crashes++; }
            };
        }
        // ACHIEVE HOOK: busted (an arrest is not an escape; crimes' 'arrest' follows every bust, so it counts them)
        const Po = g.police;
        if (Po && Po.bust && !Po._achWrap) { Po._achWrap = true; const b = Po.bust.bind(Po); Po.bust = (...a) => { self.bustAt = g.realTime; if (!(g.crimes && g.crimes.on)) self.s.busts++; return b(...a); }; }
        if (g.crimes && g.crimes.on) g.crimes.on('arrest', () => { self.bustAt = g.realTime; self.s.busts++; });
        // ACHIEVE HOOK: waking in hospital clears the stars too (not an escape either)
        const Wp = g.weapons;
        if (Wp && Wp.wake && !Wp._achWrap) { Wp._achWrap = true; const w = Wp.wake.bind(Wp); Wp.wake = (...a) => { self.bustAt = g.realTime; return w(...a); }; }
        // ACHIEVE HOOK: missions, heists, crew jobs and the story (missions.js emits 'done')
        const M = g.missions;
        if (M && M.on) { M.on('done', () => self.derive()); M.on('ending', () => self.derive()); }
        // ACHIEVE HOOK: shops visited (the chain stores and the clothes shops)
        const visit = (id) => { if (!id) return; const l = self.shops; if (!l.includes(id)) { l.push(String(id)); self.secT = 1; } };
        const St = g.stores;
        if (St && St.open && !St._achWrap) { St._achWrap = true; const o = St.open.bind(St); St.open = (site, ...a) => { const r = o(site, ...a); if (r && site) visit(site.id || site.chain); return r; }; }
        const Sy = g.style;
        if (Sy && Sy.open && !Sy._achWrap) { Sy._achWrap = true; const o = Sy.open.bind(Sy); Sy.open = (shop, ...a) => { const r = o(shop, ...a); if (r !== false && shop) visit(shop.id || shop.store); return r; }; }
        // ACHIEVE HOOK: buying property (counted again at once rather than at the next look)
        const Pr = g.property;
        if (Pr && Pr.buy && !Pr._achWrap) { Pr._achWrap = true; const b = Pr.buy.bind(Pr); Pr.buy = (...a) => { const r = b(...a); self.propT = 0; return r; }; }
        // the screens: the pause menu and the phone's Stats app
        this.screen();
        this.phoneHook();
    }

    started() {
        const g = this.game;
        void this.st;
        this.lastX = NaN; this.lastZ = NaN;
        this.lastMoney = null; this.lastWho = g.who | 0;
        this.lastStars = g.police ? g.police.wanted | 0 : 0; this.chasePeak = this.lastStars;
        this.bustAt = -99;
        this.derive();
        this.propT = 0;
        this.fresh = true;
        this.secT = 0.5;
    }

    // Numbers read from other systems: after a mission, at a start, and now and then.
    derive() {
        const g = this.game, M = g.missions, d = this.d;
        d.heists = 0; d.crew = 0; d.missions = 0; d.chapters = 0; d.ending = 0;
        if (M && M.defs && M.state) {
            const done = M.state.done || {};
            const H = g.heists, F = M.four;
            for (const [id, def] of M.defs) {
                const r = done[id];
                const n = r && Number.isFinite(r.n) ? r.n : (r ? 1 : 0);
                if (!n) continue;
                d.missions += n;
                if (def.kind === 'heist') {
                    d.heists += n;
                    let crew = def.track === 'crew' || def.track === 'four';
                    try { if (!crew && H && H.isCrew) crew = H.isCrew(def); if (!crew && F && F.isFour) crew = F.isFour(def); } catch (e) { /* not that kind of def */ }
                    if (crew) d.crew += n;
                }
            }
            for (const a of ACTS) if (a.story && a.story.length && a.story.every((id) => M.isDone(id))) d.chapters++;
            if (M.state.ending) d.ending = 1;
        }
        this.secT = Math.min(this.secT, 0.2);
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game;
        if (g.state !== 'playing') return;
        const s = this.s;
        // distance: what the player moved since the last frame, by how
        const p = g.playerPos();
        if (p) {
            const x = p.x, z = p.z;
            if (this.lastX === this.lastX) {
                const dx = x - this.lastX, dz = z - this.lastZ, m = Math.sqrt(dx * dx + dz * dz);
                // (a jump of more than 150 m/s is a teleport: a respawn, a taxi ride, a load)
                if (m > 0.001 && m < Math.max(1.5, 150 * dt)) {
                    const v = g.vehicle;
                    if (g.mode === 'drive' && v) { if (v.type === 'plane' || v.type === 'heli') s.fly += m; else s.drive += m; }
                    else if (g.player && g.player.swimming) s.swim += m;
                    else s.walk += m;
                }
            }
            this.lastX = x; this.lastZ = z;
        }
        // four times a second: speed, money, the police
        this.t += dt;
        if (this.t >= 0.25) {
            this.t = 0;
            const v = g.vehicle;
            if (g.mode === 'drive' && v) { const sp = v.speed || 0; if (sp > s.top && sp < 140) s.top = sp; }
            const who = g.who | 0;
            if (this.lastMoney !== null && who === this.lastWho) {
                const dm = g.money - this.lastMoney;
                if (dm > 0) s.earned += dm; else if (dm < 0) s.spent -= dm;
            }
            this.lastMoney = g.money;
            const stars = g.police ? g.police.wanted | 0 : 0;
            if (who !== this.lastWho) { this.lastStars = stars; this.chasePeak = stars; }
            else {
                if (stars > s.maxStars) s.maxStars = stars;
                if (stars > this.chasePeak) this.chasePeak = stars;
                if (stars === 0 && this.lastStars > 0) {
                    const W = g.weapons, dead = W && (W.down || W.health <= 0);
                    if (!dead && g.realTime - this.bustAt > 4) { s.escapes++; if (this.chasePeak >= 5) s.escapes5++; }
                    this.chasePeak = 0;
                }
                this.lastStars = stars;
            }
            this.lastWho = who;
        }
        // once a second: the county, the heat, property, the achievements
        this.secT -= dt;
        if (this.secT <= 0) {
            this.secT = 1;
            const c = g.county;
            if (Number.isInteger(c) && c >= 0 && c < 8 && this.st.counties.indexOf(c) < 0) this.st.counties.push(c);
            const H = g.heat, hs = H && H.st && H.st.c;
            if (hs) for (let i = 0; i < hs.length; i++) if (hs[i] > s.maxHeat) s.maxHeat = hs[i];
            this.propT -= 1;
            if (this.propT <= 0) {
                this.propT = 10;
                const P = g.property;
                try { if (P && P.totals) this.d.props = P.totals().owned | 0; } catch (e) { /* not ready */ }
            }
            this.check(this.fresh);
            this.fresh = false;
        }
    }

    // Unlock what is due. quiet: no notification for each (the first look at a loaded
    // save: one line says how many its progress earned).
    check(quiet = false) {
        const u = this.st.u, g = this.game;
        let n = 0, last = null;
        for (let i = 0; i < ACHIEVEMENTS.length; i++) {
            const a = ACHIEVEMENTS[i];
            if (u[a.id]) continue;
            let v = 0;
            try { v = a.get(this); } catch (e) { v = 0; }
            if (!(v >= a.goal)) continue;
            u[a.id] = Math.max(1, Math.round(g.playTime || 0));
            n++; last = a;
            if (!quiet) this.announce(a);
        }
        if (quiet && n && g.ui && g.ui.toast) g.ui.toast(n === 1 ? `Achievement unlocked: *${last.name}*` : `*${n}* achievements unlocked by your progress so far`, { kind: 'good', icon: 'star', key: 'achieve-load', secs: 5 });
        if (n) this.game.autosaveSoon && this.game.autosaveSoon('achievement');
        return n;
    }
    announce(a) {
        const g = this.game;
        if (g.ui && g.ui.toast) g.ui.toast(`Achievement unlocked: *${a.name}* (${a.desc})`, { kind: 'good', icon: 'star', secs: 5.5 });
        if (g.audio && g.audio.cash) { try { g.audio.cash(); } catch (e) { /* no sound for it */ } }
    }

    // ------------------------------------------------------------------ shown
    stats() {
        const s = this.s, g = this.game, d = this.d;
        return [
            { id: 'walk', name: 'Distance walked', value: fmtKm(s.walk) },
            { id: 'drive', name: 'Distance driven', value: fmtKm(s.drive) },
            { id: 'fly', name: 'Distance flown', value: fmtKm(s.fly) },
            { id: 'swim', name: 'Distance swum', value: fmtKm(s.swim) },
            { id: 'top', name: 'Top speed', value: fmtKmh(s.top) },
            { id: 'stolen', name: 'Cars stolen', value: fmtN(this.stolen()) },
            { id: 'crashes', name: 'Crashes', value: fmtN(s.crashes) },
            { id: 'earned', name: 'Money earned', value: fmtMoney(s.earned) },
            { id: 'spent', name: 'Money spent', value: fmtMoney(s.spent) },
            { id: 'heists', name: 'Heists done', value: fmtN(d.heists) },
            { id: 'crew', name: 'Crew jobs done', value: fmtN(d.crew) },
            { id: 'missions', name: 'Missions and jobs done', value: fmtN(d.missions) },
            { id: 'chapters', name: 'Story chapters finished', value: `${d.chapters} of ${ACTS.length}` },
            { id: 'escapes', name: 'Police escapes', value: fmtN(s.escapes) },
            { id: 'busts', name: 'Times busted', value: fmtN(s.busts) },
            { id: 'maxStars', name: 'Highest wanted level', value: `${s.maxStars} star${s.maxStars === 1 ? '' : 's'}` },
            { id: 'maxHeat', name: 'Highest county heat', value: `${Math.round(s.maxHeat)} %` },
            { id: 'shops', name: 'Shops visited', value: fmtN(this.shops.length) },
            { id: 'counties', name: 'Counties visited', value: `${this.countyCount()} of 4` },
            { id: 'props', name: 'Property owned', value: fmtN(d.props) },
            { id: 'time', name: 'Time played', value: fmtTime(g.playTime || 0) },
        ].concat(this.extraStats());
    }
    extraStats() {
        const out = [];
        for (const fn of EXTRA_STATS) { try { fn(this, out); } catch (e) { /* that piece is not ready */ } }
        return out;
    }
    rows() {
        const u = this.st.u;
        return ACHIEVEMENTS.map((a) => {
            let v = 0;
            try { v = a.get(this); } catch (e) { v = 0; }
            const done = !!u[a.id];
            const cur = Math.min(v, a.goal);
            return { id: a.id, name: a.name, desc: a.desc, done, cur, goal: a.goal, k: done ? 1 : Math.max(0, Math.min(1, v / a.goal)), text: done ? 'Unlocked' : `${a.fmt(cur)} / ${a.fmt(a.goal)}` };
        });
    }
    count() { return Object.keys(this.st.u).length; }

    // The pause menu's "Achievements" button and its screen (made here, like missions' screens).
    screen() {
        if (typeof document === 'undefined') return;
        const g = this.game, ui = g.ui;
        if (!ui || !ui.screens) return;
        const host = document.getElementById('record') ? document.getElementById('record').parentNode : document.getElementById('app');
        if (!host) return;
        let el = document.getElementById('achieve');
        if (!el) {
            el = document.createElement('div');
            el.id = 'achieve'; el.className = 'screen panel hidden';
            el.innerHTML = '<div class="panelbox wide withfoot achbox"><h2 id="achtitle">Achievements</h2><div id="achbody" class="achbody"></div><div class="menu row sticky"><button data-act="back">Back</button></div></div>';
            host.appendChild(el);
            el.addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b && ui.handlers[b.dataset.act]) ui.handlers[b.dataset.act](b); });
        }
        if (!ui.screens.includes('achieve')) ui.screens.push('achieve');
        const pm = document.getElementById('pausemenu');
        if (pm && !pm.querySelector('[data-act="achieve"]')) {
            const b = document.createElement('button'); b.dataset.act = 'achieve'; b.textContent = 'Achievements';
            const after = pm.querySelector('[data-act="missions"]') || pm.querySelector('[data-act="record"]');
            if (after) after.after(b); else pm.appendChild(b);
        }
        ui.on('achieve', () => { ui.push('achieve'); this.render(); });
    }
    render() {
        const body = typeof document !== 'undefined' && document.getElementById('achbody');
        if (!body) return;
        const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const rows = this.rows(), n = rows.filter((r) => r.done).length;
        document.getElementById('achtitle').textContent = `Achievements ${n}/${rows.length}`;
        let h = '<h3>Statistics</h3><table class="achstats">';
        for (const r of this.stats()) h += `<tr data-stat="${r.id}"><td>${esc(r.name)}</td><td><b>${esc(r.value)}</b></td></tr>`;
        h += '</table><h3>Achievements</h3><div class="achgrid">';
        for (const r of rows) h += `<div class="ach ${r.done ? 'done' : 'locked'}" data-ach="${r.id}"><i class="ico-star"></i><div><b>${esc(r.name)}</b><span>${esc(r.desc)}</span><span class="achbar"><i style="width:${Math.round(r.k * 100)}%"></i></span><small>${esc(r.text)}</small></div></div>`;
        body.innerHTML = h + '</div>';
    }

    // The phone's Stats app gets two rows at the bottom: Achievements and Statistics.
    phoneHook() {
        const ph = this.game.phone;
        if (!ph || !ph.apps) return;
        const app = ph.apps.find((a) => a.id === 'stats');
        if (!app || app._achWrap) return;
        app._achWrap = true;
        const open = app.open, self = this;
        app.open = (s) => {
            // (after the app's own screen: "Save now" stays the first row)
            const r0 = open(s);
            const mk = (title, sub, fill) => {
                const r = document.createElement('div');
                r.className = 'ph-item ph-row';
                r.innerHTML = '<span class="ph-what"><b></b><span></span></span><span class="ph-right">&rsaquo;</span>';
                r.firstChild.firstChild.textContent = title; r.firstChild.lastChild.textContent = sub;
                r._pick = () => ph.push(title, fill);
                s.appendChild(r);
                return r;
            };
            mk('Achievements', `${self.count()} of ${ACHIEVEMENTS.length} unlocked`, (el) => { self.phoneList(el); return null; }).dataset.act = 'achievements';
            mk('Statistics', 'Distances, money, police and more', (el) => { self.phoneStats(el); return null; }).dataset.act = 'statistics';
            return r0;
        };
    }
    phoneStats(el) {
        for (const r of this.stats()) {
            const d = document.createElement('div'); d.className = 'ph-kv';
            const a = document.createElement('span'); a.textContent = r.name; const b = document.createElement('b'); b.textContent = r.value;
            d.appendChild(a); d.appendChild(b); el.appendChild(d);
        }
    }
    phoneList(el) {
        for (const r of this.rows()) {
            const d = document.createElement('div');
            d.className = `ph-item ph-row ach-ph ${r.done ? 'done' : 'locked'}`;
            d.dataset.ach = r.id;
            d.innerHTML = '<span class="ph-what"><b></b><span></span></span><span class="ph-right"></span>';
            d.firstChild.firstChild.textContent = `${r.done ? '★' : '☆'} ${r.name}`;
            d.firstChild.lastChild.textContent = r.desc;
            d.lastChild.textContent = r.done ? 'Unlocked' : `${Math.round(r.k * 100)} %`;
            el.appendChild(d);
        }
    }
}

export function installAchieve(game) {
    if (game.achieve) return game.achieve;
    const A = game.achieve = new Achieve(game);
    game.systems.push(A);
    return A;
}
