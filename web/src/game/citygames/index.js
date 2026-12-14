// City activities and collectables (round 22): what each new city has to do that is its own.
//
// This file is the shared part: a small frame for a city's activities, on top of the game's own activities
// (game/activities.js: its markers, its one running activity, its route and gates), and the city's set of
// collectables (./sights.js). A city's activities are in its own folder, ./<city>/index.js, which exports
//   export default function install(CG, game) { CG.add({ ... }); CG.add({ ... }); }
// and is called once when the game stands, only in that city. Miami: nothing here runs.
//
// An activity is a plain object:
//   { id          unique, starts with the city's prefix ('ny_cab')
//     name, blurb the marker's and the list's words
//     kind        'drive' (started from a vehicle), 'foot' (on foot), 'any'
//     at          where its marker stands: a rule of missions/where.js ({ landmark, district, spot, crime ... }),
//                 or a function (game) => { x, z } | null (asked again every two seconds until it answers).
//                 Never a coordinate written in code.
//     color       the marker's colour (a number), r its radius
//     locked()    optional: null, or why it cannot be started now ("Win $5,000 at the tables first")
//     start(run, CG)        set it up; return false to refuse (say why with CG.game.ui.message)
//     update(run, dt, CG)   every frame: return 'done' when it is over and passed (set run.result first),
//                           'fail:<why>' when it has failed; else nothing. Use CG.route(p, label) for the way
//                           (every frame), CG.gate(p, next) for a gate, run.timer (seconds, shown big) and
//                           run.note (a line under it). Allocate nothing here.
//     end(run, CG)          tidy what start() put in the world (always called, passed or failed or called off)
//     auto(run, CG)         for the tests: do in the world what a player would (CG.tp(p) moves the player or
//                           the vehicle to a point), so that update() sees it done
//   }
// run = { def, t (seconds since the start), s (the activity's own state: an object made in start()), timer,
//         note, result }. run.result = { score, unit ('s', '$', 'pts'), low (true: a lower score is better),
//         pay (dollars), medal ('GOLD' | 'SILVER' | 'BRONZE' | null), text } is kept as the activity's record:
//         game.progress.citygames[id] = { n (times passed), best, medal }, saved with the city's game.
// CG.medal(value, [gold, silver, bronze], low) gives the medal for a value.
// In-game money only: an activity pays into game.money and takes stakes from it; nothing leaves the game.

import { CITY, CITYMAP } from '../../core/city.js';
import { CITY_NAME } from '../../data/cities/index.js';
import { Sights } from './sights.js';
import { row, line, head, dist as fmtDist } from '../phone/kit.js';
import NEWYORK from './newyork/index.js';
import ATLANTA from './atlanta/index.js';
import LOSANGELES from './losangeles/index.js';
import LASVEGAS from './lasvegas/index.js';
import HOUSTON from './houston/index.js';
import CHICAGO from './chicago/index.js';
import SANFRANCISCO from './sanfrancisco/index.js';
import NEWORLEANS from './neworleans/index.js';
import SEATTLE from './seattle/index.js';

const CITY_GAMES = { newyork: NEWYORK, atlanta: ATLANTA, losangeles: LOSANGELES, lasvegas: LASVEGAS, houston: HOUSTON, chicago: CHICAGO, sanfrancisco: SANFRANCISCO, neworleans: NEWORLEANS, seattle: SEATTLE };
const RANK = { GOLD: 3, SILVER: 2, BRONZE: 1 };
const GUIDE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11z"/><circle cx="12" cy="10" r="2.600"/></svg>';
export const fmtTime = (s) => { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return `${m}:${ss < 10 ? '0' : ''}${ss}`; };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export class CityGames {
    constructor(game) {
        this.game = game;
        this.A = game.activities;
        this.where = game.missions ? game.missions.where : null;
        this.defs = []; this.byId = new Map(); this.waiting = [];
        this.run = null; this.t = 0; this.html = ''; this.lastHud = '';
        // (the one object the game's activities hold while one of ours runs)
        this.cur = { kind: 'citygame', id: '', update: (dt) => this.step(dt), onEnd: () => this.ended(), blips: (out) => this.blips(out) };
        this.blip = { x: 0, z: 0, color: '#00abeb', size: 6, edge: true, cat: 'objective', label: 'Objective', kind: 'activity' };
        this.target = null; this.targetLabel = '';
        this.listeners = [];
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('citygame', { name: `${CITY_NAME}: things to do`, kind: 'activity of this city', color: '#00abeb', icon: 'flag' });
    }
    // ------------------------------------------------------------------ records (saved with the city's game)
    get prog() { const p = this.game.progress; if (!p.citygames || typeof p.citygames !== 'object') p.citygames = {}; return p.citygames; }
    rec(id) { const p = this.prog; if (!p[id] || typeof p[id] !== 'object') p[id] = { n: 0, best: null, medal: null }; return p[id]; }
    medal(v, marks, low = true) { for (let i = 0; i < 3; i++) if (low ? v <= marks[i] : v >= marks[i]) return ['GOLD', 'SILVER', 'BRONZE'][i]; return null; }
    on(fn) { this.listeners.push(fn); }

    // ------------------------------------------------------------------ registering
    add(def) {
        if (!def || !def.id || this.byId.has(def.id)) return null;
        this.defs.push(def); this.byId.set(def.id, def);
        if (!this.placeDef(def)) this.waiting.push(def);
        return def;
    }
    place(rule, key, ctx) { try { return typeof rule === 'function' ? rule(this.game, this) : this.where.resolve(rule, ctx || { points: {} }, key); } catch (e) { return null; } }
    placeDef(def) {
        const A = this.A, p = this.place(def.at, `cg:${def.id}`);
        if (!p || !A || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
        def.p = { x: p.x, z: p.z, yaw: p.yaw || 0 };
        const start = () => { this.start(def.id); };
        const info = { cat: 'citygame', icon: def.icon || 'flag', color: '#00abeb', name: def.name, kind: `activity: ${def.blurb || def.name}` };
        const data = { name: def.name, color: def.color ?? 0x00abeb, kindInfo: info, cg: def, hintDrive: `E: ${def.name}`, onWater: !!def.onWater };      // (round 30: an activity started from a boat has its ring on the water)
        if (def.kind === 'drive') data.onStart = start; else { data.use = start; data.hint = `E: ${def.name}`; data.foot = def.kind === 'foot'; }
        def.marker = A.addMarker('other', p.x, p.z, def.r || 3, data);
        return true;
    }

    // ------------------------------------------------------------------ starting and ending
    why(def) {
        const g = this.game;
        if (!def) return 'No such activity';
        if (this.run || (this.A && this.A.current)) return 'Finish what you are doing first';
        if (g.missions && g.missions.current) return 'A mission is under way';
        if (g.police && g.police.wanted > 0) return 'Not with the police after you';
        if (def.kind === 'drive' && !(g.mode === 'drive' && g.vehicle)) return 'Bring a vehicle here';
        if (def.kind === 'foot' && g.mode !== 'foot') return 'On foot for this one';
        const lock = def.locked ? def.locked(this) : null;
        return lock || null;
    }
    start(id, opts = {}) {
        const g = this.game, def = this.byId.get(id);
        const why = opts.force && def && !this.run && !(this.A && this.A.current) ? null : this.why(def);
        if (why) { g.ui.message(why, 3); return false; }
        const run = this.run = { def, t: 0, s: null, timer: null, note: '', result: null };
        let ok = true;
        try { ok = def.start(run, this) !== false; } catch (e) { console.warn(`city activity ${id}:`, e && (e.stack || e.message)); ok = false; }
        if (!ok) { this.run = null; try { if (def.end) def.end(run, this); } catch (e) { /* nothing to tidy */ } return false; }
        this.cur.id = id;
        this.A.current = this.cur;
        this.A.setMarkersVisible(false);
        this.lastHud = '';
        g.ui.big(def.name.toUpperCase(), 2);
        if (g.audio) g.audio.beep(1);
        return true;
    }
    // (called by the game's activities every frame while ours is the running one)
    step(dt) {
        const g = this.game, run = this.run;
        if (!run) { this.A.endActivity(); return; }
        run.t += dt; run.timer = null; run.note = ''; this.target = null;
        let res;
        try { res = run.def.update(run, dt, this); } catch (e) { console.warn(`city activity ${run.def.id}:`, e && (e.stack || e.message)); res = 'fail:Something went wrong'; }
        if (this.run !== run) return;
        if (res === 'done') { this.finish(); return; }
        if (typeof res === 'string' && res.startsWith('fail')) { this.fail(res.slice(5) || 'Failed'); return; }
        // the panel in the corner: remade only when its words change
        const key = run.timer === null ? run.note : `${Math.ceil(run.timer)}|${run.note}`;
        if (key !== this.lastHud) {
            this.lastHud = key;
            g.ui.mission(`${run.def.name}${run.timer !== null ? `<br><span style="font-size:28px${run.timer < 10 && !run.up ? ';color:#ffc837' : ''}">${fmtTime(Math.max(0, run.timer))}</span>` : ''}${run.note ? `<br><span style="font-size:14px">${run.note}</span>` : ''}`);
        }
    }
    finish() {
        const g = this.game, run = this.run;
        if (!run) return;
        const def = run.def, R = run.result || {}, rec = this.rec(def.id);
        rec.n++;
        const low = R.low !== false;
        let record = false;
        if (Number.isFinite(R.score) && (rec.best === null || (low ? R.score < rec.best : R.score > rec.best))) { rec.best = Math.round(R.score * 100) / 100; record = true; }
        if (R.medal && (RANK[R.medal] || 0) > (RANK[rec.medal] || 0)) rec.medal = R.medal;
        if (R.pay) g.money += R.pay;
        this.last = { id: def.id, pass: true, score: R.score, pay: R.pay || 0, medal: R.medal || null, record, text: R.text || '' };
        g.ui.big(R.medal ? `${R.medal}!` : 'DONE', 3);
        g.ui.message(`${def.name}: ${R.text || 'done'}${record && rec.n > 1 ? ' (new best)' : ''}${R.pay ? `  +${money(R.pay)}` : ''}`, 6);
        if (g.audio && g.audio.fanfare) g.audio.fanfare();
        this.A.endActivity();
        for (const fn of this.listeners) { try { fn(this.last); } catch (e) { console.warn(e); } }
        g.autosaveSoon('citygame');
    }
    fail(why) {
        const g = this.game, run = this.run;
        if (!run) return;
        this.last = { id: run.def.id, pass: false, why };
        g.ui.big('FAILED', 2);
        if (g.audio) g.audio.beep(3);
        this.A.endActivity(`${run.def.name}: ${why}`);
    }
    quit() { if (this.run) this.fail('called off'); }
    // (from the game's activities, however ours ended)
    ended() {
        const run = this.run;
        this.run = null; this.target = null;
        if (run && run.def.end) { try { run.def.end(run, this); } catch (e) { console.warn(e); } }
    }

    // ------------------------------------------------------------------ helpers for the activities
    // the way to a point (call it every frame while it is the objective)
    route(p, label) { if (!p) return; this.target = p; this.targetLabel = label || 'Objective'; this.A.gpsTarget = p; this.A.gpsLabel = this.targetLabel; }
    // a gate across the road at p, turned toward next (and a fainter one at next)
    gate(p, next, from) {
        const A = this.A, w = this.game.world;
        A.checkpointMesh.visible = !!p; A.nextGate.visible = !!(p && next);
        if (p) { A.checkpointMesh.position.set(p.x, p.y ?? w.groundAt(p.x, p.z), p.z); const f = from || this.game.playerPos(); A.checkpointMesh.rotation.y = Math.atan2(p.x - f.x, p.z - f.z); if (A.checkpointMesh.userData.mat) A.checkpointMesh.userData.mat.color.setHex(next ? 0x00abeb : 0x7dff9a); }
        if (p && next) { A.nextGate.position.set(next.x, next.y ?? w.groundAt(next.x, next.z), next.z); A.nextGate.rotation.y = Math.atan2(next.x - p.x, next.z - p.z); }
    }
    // the kerb (or the lane) of the street nearest a point: { x, z, y, yaw } or null
    kerb(x, z, mode = 'kerb', reach = 600) { return this.where.kerb(x, z, mode, reach); }
    near(p, r) { const P = this.game.playerPos(); return (P.x - p.x) ** 2 + (P.z - p.z) ** 2 < r * r; }
    // put the player (the vehicle, when driving) at a point: the tests' auto()
    tp(p) {
        const g = this.game, w = g.world;
        if (g.mode === 'drive' && g.vehicle) { const v = g.vehicle, k = this.where.kerb(p.x, p.z, 'lane', 60); const q = k && Math.hypot(k.x - p.x, k.z - p.z) < 6 ? k : p; v.place(q.x, w.groundAt(q.x, q.z), q.z, q.yaw || 0); v.vel.set(0, 0, 0); }
        else { g.player.place(p.x, w.groundAt(p.x, p.z, (p.y ?? 0) + 300), p.z, 0); g.player.vel.set(0, 0, 0); }
    }
    auto() { const run = this.run; if (!run || !run.def.auto) return false; try { run.def.auto(run, this); } catch (e) { console.warn('city activity auto:', e && e.message); } return true; }

    // ------------------------------------------------------------------ what the phone, the maps and the tests ask
    list() { return this.defs.map((d) => { const r = this.prog[d.id] || {}; return { id: d.id, name: d.name, kind: d.kind, blurb: d.blurb || '', placed: !!d.p, x: d.p ? d.p.x : null, z: d.p ? d.p.z : null, n: r.n || 0, best: r.best ?? null, medal: r.medal || null, locked: d.locked ? d.locked(this) : null, unit: d.unit || '' }; }); }
    blips(out) { const t = this.target; if (!t) return; const b = this.blip; b.x = t.x; b.z = t.z; b.label = this.targetLabel; b.kind = this.run ? this.run.def.name : 'activity'; out.push(b); }
    // (every frame) markers whose place was not known yet; E in a vehicle at an 'any' marker
    update(dt) {
        const g = this.game, A = this.A;
        this.t -= dt;
        if (this.t <= 0) { this.t = 2; if (this.waiting.length) this.waiting = this.waiting.filter((d) => !this.placeDef(d)); }
        if (g.state !== 'playing' || !A || A.current) return;
        const m = A.inMarker;
        if (!m || !m.cg) return;
        const def = m.cg;
        if (def.kind === 'drive' && g.mode !== 'drive') g.ui.hint(`${def.name}: bring a vehicle here`);
        else if (def.kind === 'any' && g.mode === 'drive' && g.input.consume('start')) this.start(def.id);
    }
    hookPhone() {
        const g = this.game, ph = g.phone;
        if (!ph || !ph.addApp) return;
        ph.addApp({ id: 'cityguide', name: 'City Guide', icon: GUIDE, open: (s) => this.screen(s), badge: () => 0 });
    }
    screen(s) {
        const g = this.game, P = g.playerPos(), S = this.sights;
        head(s, `${CITY_NAME}: things to do`);
        for (const a of this.list()) {
            const best = a.best === null ? '' : a.unit === 's' ? fmtTime(a.best) : a.unit === '$' ? money(a.best) : `${a.best}${a.unit ? ` ${a.unit}` : ''}`;
            const rr = row(s, { title: a.name, sub: a.locked ? a.locked : `${a.blurb}${a.n ? ` · done ${a.n}${best ? `, best ${best}` : ''}${a.medal ? `, ${a.medal.toLowerCase()}` : ''}` : ''}`, right: a.placed ? fmtDist(Math.hypot(a.x - P.x, a.z - P.z)) : '', icon: a.medal ? a.medal.charAt(0) : '>', off: !a.placed,
                pick: () => { if (!a.placed) return; g.nav.setWaypoint(a.x, a.z, a.name, { quiet: true }); g.ui.toast(`Route set: *${a.name}*`, { kind: 'nav', key: 'nav', secs: 2.5 }); } });
            rr.dataset.activity = a.id;
        }
        if (S) S.screen(s);
        line(s, 'In-game money only.', 'ph-note');
        return null;
    }
}

// Give a city its activities and its collectables (after the activities, the missions and the phone). Miami: nothing.
export function installCityGames(game) {
    if (!CITYMAP || !game.activities || !game.missions) return null;
    const CG = game.cityGames = new CityGames(game);
    CG.perfName = 'citygames';
    try { CG.sights = new Sights(game, CG); } catch (e) { console.warn('city sights:', e && (e.stack || e.message)); }
    const fn = CITY_GAMES[CITY];
    if (fn) { try { fn(CG, game); } catch (e) { console.warn('city activities:', e && (e.stack || e.message)); } }
    CG.hookPhone();
    game.systems.push(CG);
    if (CG.sights) { CG.sights.perfName = 'sights'; game.systems.push(CG.sights); }
    return CG;
}
