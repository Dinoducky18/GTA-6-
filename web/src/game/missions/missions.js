// Missions and heists: the system that runs them (game.missions).
//
// A mission is data (data.js): where it starts, who can take it, and a list of steps
// whose kinds are in steps.js. This file shows the start markers on the land and the
// maps, starts a mission when the player stands in a marker and presses E (or chooses it
// from the mission list), runs its steps one after the other with a route (game.nav) and
// a line on the HUD for each, checks what makes it fail (down, arrested, too many stars,
// a step's own failure), keeps checkpoints to retry from, pays out, and keeps what has
// been done in the saved game (game.progress.missions, saved with the rest of progress).
//
//   game.missions.start(id, { replay, approach })   game.missions.abort()   .retry()
//   game.missions.current        the running mission, or null
//   game.missions.list()         every mission and heist job with its state
//   game.missions.auto()         do the current step in the world (tests)
//   game.missions.board(id)      open a heist's planning board
//   game.missions.state          { done: { id: { n, best } }, rep, heists: { id: plan }, unlocked: [] }

import * as THREE from 'three';
import { MISSIONS, HEISTS } from './data.js';
import { STEPS } from './steps.js';
import { Where, hash } from './where.js';
import { MissionCars, Hostiles, Extras, Items } from './actors.js';
import { CAST, SPECIALISTS, specialist, PLAYERS } from './cast.js';
import { VEHICLE_META } from '../../vehicles/vehiclemeta.js';
import { MissionScreens } from './screens.js';
import { ACTS, ENDINGS, STORY_MISSIONS, OUTROS, TRUST_CHOICE } from './campaign.js';
import { rosterLook } from '../humanroster.js';
import { COUNTY_NAMES } from '../../data/miami.js';
import { MINI, MINI_MISSIONS, MINI_ACTS, MINI_TRUST_MISSION } from '../../core/edition.js';
import { CITYMAP, CITY_NAME } from '../../data/cities/index.js';
import { usd } from '../prices.js';

// sbs-mini: the Mini edition's shorter campaign (core/edition.js), the same array changed in place so that every
// reader of ACTS (screens.js, story/) sees it; and only its missions and heists are kept (in HEISTS too)
// (round 24: not in another city, which the Content pack can bring to Mini: there the city's own jobs and heists are offered)
if (MINI && !CITYMAP) {
    ACTS.splice(0, ACTS.length, ...MINI_ACTS);
    for (let i = HEISTS.length - 1; i >= 0; i--) if (!MINI_MISSIONS.has(HEISTS[i].id)) HEISTS.splice(i, 1);
}

// (round 21) Another city: the story "Last Light" is Miami's and stays there. The city has every side job and
// heist, in one act with no story missions; a job that waited for a story mission waits for nothing.
const CITY_STORY = new Set();
if (CITYMAP) {
    for (const a of ACTS) for (const id of a.story) CITY_STORY.add(id);
    for (const m of STORY_MISSIONS) CITY_STORY.add(m.id);
    for (const m of MISSIONS) if (m.kind === 'story') CITY_STORY.add(m.id);
    const side = MISSIONS.filter((m) => !CITY_STORY.has(m.id)).map((m) => m.id);
    ACTS.splice(0, ACTS.length, { n: 1, name: CITY_NAME, blurb: `${CITY_NAME} is open: side jobs for whoever asks, and the heists when the four are ready.`, story: [], side, heists: HEISTS.map((h) => h.id) });
}

// (round 22) Another city: a job that needs a place the city does not have is not offered there. The Everglades jobs and
// the others at the Miami land's own one-off places (the swamp dock, the airstrip in the sawgrass, the fish camp, the pier...)
// are Miami's; a job that is done by boat is offered only in a city with open water to sail on (at least a square
// kilometre of it on the map: New York has, Las Vegas has not). A heist whose set-up is left out goes with it.
const CITY_ONLY_MIAMI = /"landmark":"(swamp[a-z]*|druglab|fishcamp|tradingpost|pier)"|"spot":"airboats"/;
const CITY_BY_BOAT = /"boat":true|"spot":"boats"|"what":"boat"|"water":true/;
function cityLeavesOut(game) {
    const out = new Set();
    if (!CITYMAP) return out;
    let water = 0;
    try { const plan = game.world.plan, M = plan.miami; for (let z = M.z0 + 50; z < M.z0 + M.h; z += 100) for (let x = M.x0 + 50; x < M.x0 + M.w; x += 100) if (plan.heightAt(x, z) < -1.5) water++; } catch (e) { water = 0; }
    const lacks = (d) => { const t = JSON.stringify([d.at, d.steps]); return CITY_ONLY_MIAMI.test(t) || (water < 100 && CITY_BY_BOAT.test(t)); };
    for (const m of MISSIONS) if (lacks(m)) out.add(m.id);
    for (const h of HEISTS) if (lacks(h) || h.setups.some(lacks)) { out.add(h.id); for (const s of h.setups) out.add(s.id); }
    return out;
}

const _v = new THREE.Vector3();
const COUNTY = COUNTY_NAMES;      // (Miami-Dade, West Dade, South Dade: data/miami.js)
const DEFAULT_FAILS = ['dead', 'arrested'];

export class Missions {
    constructor(game) {
        this.game = game;
        this.where = new Where(game);
        this.cars = new MissionCars(game);
        this.hostiles = new Hostiles(game);
        this.extras = new Extras(game);
        this.items = new Items(game);
        this.current = null;
        this.defs = new Map();
        this.listeners = {};
        const leftOut = cityLeavesOut(game);
        if (leftOut.size && ACTS[0]) { ACTS[0].side = ACTS[0].side.filter((id) => !leftOut.has(id)); ACTS[0].heists = ACTS[0].heists.filter((id) => !leftOut.has(id)); }
        this.cityLeftOut = [...leftOut]; this.cityOut = leftOut;      // (nothing waits for a job that is not offered)
        for (let i = HEISTS.length - 1; i >= 0; i--) if (leftOut.has(HEISTS[i].id)) HEISTS.splice(i, 1);      // (every reader of HEISTS sees the same list)
        for (const d of [STORY_MISSIONS[0], ...MISSIONS, STORY_MISSIONS[1]]) {
            if (MINI && !CITYMAP && !MINI_MISSIONS.has(d.id)) continue;      // (the Mini edition: 30 % of them; round 24: a Content pack city, all of the city's)
            if (CITYMAP && (CITY_STORY.has(d.id) || leftOut.has(d.id))) continue;       // (round 21: Miami's story is not told in another city; round 22: nor a job that needs a place the city lacks)
            const def = { ...d, group: 'mission' };
            if (d.id === (MINI ? MINI_TRUST_MISSION : 'grain_truth')) def.steps = [...d.steps, TRUST_CHOICE];
            this.defs.set(d.id, def);
        }
        for (const h of HEISTS) {
            if (leftOut.has(h.id)) continue;
            for (const s of h.setups) this.defs.set(s.id, { ...s, kind: 'setup', heist: h.id, giver: h.giver, who: null, needs: h.needs, group: 'setup' });
            this.defs.set(h.id, { ...h, kind: 'heist', who: null, group: 'heist' });
        }
        this.makeMarkers();
        this.makeGate();
        this.screens = new MissionScreens(game, this);
        // what ends a mission from outside: an arrest
        if (game.crimes && game.crimes.on) game.crimes.on('arrest', () => { if (this.current) this.fail('You were arrested'); });
        // a new game or a loaded one: whatever was running is over
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.reset(); };
        this.reset();
        // a character the story has taken cannot be switched to (the "Last Light" ending)
        const R = game.roster;
        if (R && R.refusal) { const ref = R.refusal.bind(R); R.refusal = (i, phone = false) => (this.state.lost && this.state.lost.includes(i) && i !== game.who ? `${R.chars[i].name} did not come back from the port` : ref(i, phone)); }
    }

    // ------------------------------------------------------------------ progress
    get state() {
        const p = this.game.progress;
        let s = p.missions;
        if (!s || typeof s !== 'object') s = p.missions = {};
        if (!s.done || typeof s.done !== 'object') s.done = {};
        if (!Number.isFinite(s.rep)) s.rep = 0;
        if (!s.heists || typeof s.heists !== 'object') s.heists = {};
        if (!Array.isArray(s.unlocked)) s.unlocked = [];
        if (!s.flags || typeof s.flags !== 'object') s.flags = {};
        if (!s.offered || typeof s.offered !== 'object') s.offered = {};
        return s;
    }
    isDone(id) { return !!this.state.done[id] || (CITYMAP && (CITY_STORY.has(id) || this.cityOut.has(id))); }      // (round 21: in another city nothing waits for Miami's story)
    reset() {
        if (this.current) this.cleanup(true);
        this.current = null;
        this.game.noSwitch = null;
        void this.state;
        this.refreshMarkers();
    }
    // the plan of a heist (approach, who does what, who is hired, set-ups done)
    plan(id) {
        const H = this.state.heists;
        const h = HEISTS.find((x) => x.id === id);
        if (!H[id] || typeof H[id] !== 'object') H[id] = {};
        const p = H[id];
        if (p.approach !== 'quiet' && p.approach !== 'loud') p.approach = 'quiet';
        if (!p.roles || typeof p.roles !== 'object') p.roles = {};
        const keys = Object.keys(h.roles);
        keys.forEach((k, i) => { if (!(p.roles[k] >= 0 && p.roles[k] < 4)) p.roles[k] = [3, 0, 2, 1][i % 4]; });
        if (!p.crew || typeof p.crew !== 'object') p.crew = {};
        for (const r of h.crew) if (!specialist(p.crew[r]) || specialist(p.crew[r]).role !== r || !this.hireable(specialist(p.crew[r]))) p.crew[r] = SPECIALISTS.filter((s) => s.role === r && this.hireable(s)).sort((a, b) => a.cut - b.cut)[0].id;
        if (!Array.isArray(p.setups)) p.setups = [];
        p.setups = p.setups.filter((x) => h.setups.some((s) => s.id === x));
        return p;
    }
    hireable(s) { return !s.unlock || this.isDone(s.unlock) || (s.id === 'wren' ? this.isDone('gull_race') : true); }
    setupsNeeded(h, approach) { return h.setups.filter((s) => s.for === 'both' || s.for === approach); }
    ready(h) { const p = this.plan(h.id); return this.setupsNeeded(h, p.approach).every((s) => this.isDone(s.id)); }

    // Can this mission be started now? (null: yes, else why not)
    why(def) {
        const g = this.game;
        if (this.current) return 'A mission is under way';
        const lock = this.locked(def);
        if (lock) return lock;
        if (def.kind === 'heist' && !this.ready(def)) return 'The set-ups are not all done';
        if (def.who && !def.who.includes(g.who)) return `Only ${def.who.map((i) => PLAYERS[i]).join(' or ')} takes this job (hold Z to switch)`;
        if (g.activities && g.activities.current) return 'Finish the race or the shift first';
        if (g.police && g.police.wanted > 0) return 'Not with the police after you';
        return null;
    }
    // ------------------------------------------------------------------ the campaign (campaign.js)
    actOf(id) { const d = this.defs.get(id); const hid = d && d.heist ? d.heist : id; for (const a of ACTS) if (a.story.includes(hid) || a.side.includes(hid) || (a.heists || []).includes(hid)) return a.n; return 0; }
    // the act open now: the first whose story is not all done
    // (named so: a second act(list, m) below, the steps' actions, had taken the name act and left this one unreachable)
    currentAct() { for (const a of ACTS) if (!a.story.every((id) => this.isDone(id))) return a.n; return ACTS.length; }
    flag(k) { return this.state.flags[k]; }
    // Why a mission is not open yet (null: it is): its act, the story before it, its own
    // needs, a property it asks for.
    locked(def) {
        const id = def.heist || def.id, n = this.actOf(def.id);
        if (n > 1) { const prev = ACTS[n - 2]; if (!prev.story.every((s) => this.isDone(s))) return `Act ${n}, ${ACTS[n - 1].name}: after ${prev.name}`; }
        const A = ACTS[n - 1];
        if (A) {
            const k = A.story.indexOf(id);
            if (k > 0 && !this.isDone(A.story[k - 1])) return `First: ${this.defs.get(A.story[k - 1]).name}`;
            if (n === 1 && k < 0 && !this.isDone('prologue')) return 'First: Four Strangers';
        }
        if (id === 'last_light' && HEISTS.filter((h) => this.isDone(h.id)).length < 2) return 'First: two of the heists';
        if (def.needs && !def.needs.every((x) => this.isDone(x))) return `First: ${def.needs.filter((x) => !this.isDone(x)).map((x) => this.defs.get(x).name).join(', ')}`;
        const rq = def.requires;
        if (rq && rq.property && !this.hasProperty(rq.property)) return `Needs a property: ${rq.property}`;
        return null;
    }
    // properties and businesses are another part of the game: asked for if it is there
    hasProperty(id) { const P = this.game.properties; try { return !!(P && typeof P.owns === 'function' && P.owns(id)); } catch (e) { return false; } }
    giveProperty(id) {
        const P = this.game.properties;
        try { if (P && typeof P.give === 'function') { P.give(id, 'mission'); return true; } } catch (e) { /* not that kind of property system */ }
        const s = this.state; (s.propertyRewards || (s.propertyRewards = [])).push(id);
        return false;
    }

    // ------------------------------------------------------------------ for other systems (the phone)
    // on('done' | 'failed' | 'started' | 'offer' | 'ending', fn(info)): told when it happens.
    on(name, fn) { (this.listeners[name] || (this.listeners[name] = [])).push(fn); return fn; }
    off(name, fn) { const l = this.listeners[name]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
    emit(name, data) { const l = this.listeners[name]; if (l) for (const fn of l.slice()) { try { fn(data); } catch (e) { console.warn(e); } } }
    // Missions that could be started now (not done and open: act, story order, needs, property).
    available() { return [...this.defs.values()].filter((d) => !this.isDone(d.id) && !this.locked(d)).map((d) => d.id); }
    // Someone (a phone contact) offers a mission: a notification, and it is marked in the list.
    offer(id, from = '') {
        const d = this.defs.get(id);
        if (!d) return false;
        this.state.offered[id] = from || (CAST[d.giver] ? CAST[d.giver].name : 'someone');
        this.game.ui.toast(`${this.state.offered[id]}: *${d.name}*`, { kind: 'mission', key: 'offer', secs: 4 });
        this.emit('offer', { id, from: this.state.offered[id], name: d.name });
        this.refreshMarkers();
        return true;
    }
    info(id) { return this.list().find((d) => d.id === id) || null; }

    // every mission and job with what the screens show about it
    list() {
        return [...this.defs.values()].map((d) => ({ id: d.id, name: d.name, county: d.county, countyName: CITYMAP ? '' : COUNTY[d.county] || '',      /* (round 22: Miami's counties are not another city's) */ who: d.who, kind: d.kind, heist: d.heist || (d.kind === 'heist' ? d.id : null), giver: CAST[d.giver] ? CAST[d.giver].name : '', blurb: d.blurb || '', done: this.isDone(d.id), best: this.state.done[d.id] ? this.state.done[d.id].best : null, locked: !!this.locked(d), act: this.actOf(d.id), offered: this.state.offered[d.id] || null, start: this.startOf(d), why: this.why(d) }));
    }

    // ------------------------------------------------------------------ markers on the land and the maps
    startOf(def) {
        const S = this.state.spots || (this.state.spots = {});
        const k = def.id;
        if (S[k] && Number.isFinite(S[k].x)) { if (def.county === undefined) def.county = Math.max(0, this.where.world.countyAt(S[k].x, S[k].z)); return S[k]; }
        let p = null;
        try { p = this.where.resolve(def.at, { points: {} }, `start:${def.id}`); } catch (e) { p = null; }
        if (!p) return null;
        S[k] = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, yaw: +(p.yaw || 0).toFixed(3) };
        if (def.county === undefined) def.county = Math.max(0, this.where.world.countyAt(p.x, p.z));
        return S[k];
    }
    makeMarkers() {
        const g = this.game, A = g.activities;
        this.group = new THREE.Group(); this.group.name = 'missions:markers';
        if (A) A.group.add(this.group); else g.scene.add(this.group);
        const ringGeo = A ? A.ringGeo : new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2);
        const beamGeo = A ? A.beamGeo : new THREE.CylinderGeometry(1, 1, 60, 20, 1, true).translate(0, 30, 0);
        const mat = { mission: new THREE.MeshBasicMaterial({ color: 0xff3d9a, toneMapped: false, transparent: true, opacity: 0.9 }), heist: new THREE.MeshBasicMaterial({ color: 0xffc23a, toneMapped: false, transparent: true, opacity: 0.9 }) };
        const beam = { mission: A ? A.beamMaterial(0xff3d9a) : mat.mission, heist: A ? A.beamMaterial(0xffc23a) : mat.heist };
        this.markers = [];
        for (const d of this.defs.values()) {
            const k = d.kind === 'heist' ? 'heist' : 'mission';
            const ring = new THREE.Mesh(ringGeo, mat[k]); ring.scale.setScalar(2.4);
            const b = new THREE.Mesh(beamGeo, beam[k]); b.scale.set(1.3, 1, 1.3);
            ring.visible = false; b.visible = false;
            this.group.add(ring); this.group.add(b);
            this.markers.push({ def: d, ring, beam: b, x: 0, z: 0, y: 0, shown: false, r: 2.6 });
        }
        // the objective's own ring (a place to stand: a charge, a terminal, a safe of our own)
        this.objRings = [0, 1].map(() => { const r = new THREE.Mesh(ringGeo, mat.heist); r.scale.setScalar(1.2); r.visible = false; this.group.add(r); return r; });
        this.refreshT = 0;
    }
    refreshMarkers() {
        if (!this.markers) return;
        const g = this.game;
        for (const m of this.markers) {
            const d = m.def;
            const p = this.startOf(d);
            const locked = !!this.locked(d);
            const show = !!p && !this.current && !locked && !(d.kind !== 'heist' && this.isDone(d.id)) && !(d.kind === 'heist' && this.isDone(d.id));
            m.shown = show;
            if (p) { m.x = p.x; m.z = p.z; m.y = g.world.groundAt(p.x, p.z) + 0.1; m.ring.position.set(p.x, m.y + 0.15, p.z); m.beam.position.set(p.x, m.y, p.z); }
            m.ring.visible = show; m.beam.visible = show;
        }
    }
    ring(p, which) {
        if (!p) { if (which) which.visible = false; return null; }
        const r = this.objRings.find((x) => !x.visible);
        if (!r) return null;
        r.position.set(p.x, (p.y ?? this.game.world.groundAt(p.x, p.z, 300)) + 0.08, p.z); r.visible = true;
        return r;
    }
    makeGate() {
        const A = this.game.activities;
        this.gate = A ? A.makeGate(0.85) : new THREE.Group(); this.gate.visible = false;
        this.gate2 = A ? A.makeGate(0.4) : new THREE.Group(); this.gate2.visible = false;
        this.group.add(this.gate); this.group.add(this.gate2);
    }
    showGate(a, b) {
        this.gate.visible = !!a; this.gate2.visible = !!b;
        const w = this.game.world;
        if (a) { this.gate.position.set(a.x, w.groundAt(a.x, a.z), a.z); if (b) this.gate.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); }
        if (b) { this.gate2.position.set(b.x, w.groundAt(b.x, b.z), b.z); }
    }

    // ------------------------------------------------------------------ helpers for the steps
    v3() { return _v; }
    rosterOf(castId) { return CAST[castId] ? CAST[castId].roster : null; }
    // Resolve a step's place; points are remembered for later steps ({ same: 'prev' }).
    place(rule, m, o, look = false, suffix = '') {
        if (!rule) return null;
        const key = `${m.def.id}:${o.i}${suffix}`;
        if (m.cache[key]) return m.cache[key];
        const ctx = { points: m.points, prev: m.prev };
        let p = null;
        try { p = this.where.resolve(rule, ctx, key); } catch (e) { console.warn('missions: place', e); p = null; }
        let provisional = false;
        if (!p && rule.or) { try { p = this.where.resolve(rule.or, ctx, key + ':or'); provisional = true; } catch (e) { p = null; } }
        if (!p) return null;
        if (!provisional) m.cache[key] = p; else p.provisional = true;
        if (!suffix) { m.points[`s${o.i}`] = p; if (!look) m.prev = p; }
        return p;
    }
    route(p, label, r) {
        if (!p) return;
        const g = this.game;
        this.routed = { x: p.x, z: p.z, label: label || 'Objective', r: r || 12 };
        g.nav.setWaypoint(p.x, p.z, label || 'Objective', { objective: true, quiet: true, radius: Math.max(4, (r || 12) * 0.6), color: 0xffc23a });
    }
    // a moving objective: the route is set again once a second
    track(p, label) { const t = this.game.realTime; if (!this.trackT || t - this.trackT > 1 || !this.game.nav.objective) { this.trackT = t; this.route(p, label, 10); } }
    note(text) { if (this.current) this.current.note = text; }
    timer(secs) { if (this.current) this.current.timer = secs; }
    panelExtra(html) { if (this.current) this.current.extra = html; }
    // E for something on the prompt line (the crime system's one line of prompts)
    prompt(text, fn) {
        const g = this.game;
        this.pressFn = fn; this.pressT = g.realTime;
        if (g.crimes) g.crimes.offer({ text, e: fn, pri: 6 });
        else { g.ui.hint(text); if (g.input.consume('start')) fn(); }
    }
    skip() { const i = this.game.input; return i.consume('start') || i.consume('space'); }
    say(who, text, secs) {
        const g = this.game;
        let name = '';
        if (who === 'me') name = PLAYERS[g.who] ? (g.roster ? g.roster.chars[g.who].name : PLAYERS[g.who]) : '';
        else if (typeof who === 'number') name = g.roster && g.roster.chars[who] ? g.roster.chars[who].name : PLAYERS[who];
        else name = CAST[who] ? CAST[who].name : String(who);
        // (the subtitle is shown by the speech when there is one: it appears with the voice and goes with it; else here)
        const sp0 = g.audio && g.audio.ok ? g.audio.speech : null;
        if (!sp0) g.ui.subtitle(text, secs, name);
        // the one speaking talks with their hands and face; the player's figure too
        const m = this.current, ge = m && m.giverExtra;
        if (ge) ge.talking = who === m.def.giver ? secs : 0;
        const pa = g.people && g.people.playerAnim;
        const mine = who === 'me' || who === g.who;
        if (pa && g.mode === 'foot' && mine) { pa.playUpperBody('talk', secs); if (pa.playFace) pa.playFace('talk', secs); }
        // and says it aloud (audio/speech.js): each character with a voice of their own
        const sp = g.audio && g.audio.ok ? g.audio.speech : null;
        this.hush();
        if (sp) {
            let key = String(who), female, pitch;
            const pi = who === 'me' ? g.who : typeof who === 'number' ? who : -1;
            if (pi >= 0) { key = PLAYERS[pi] || key; const c = g.roster && g.roster.chars[pi]; female = c && c.def && c.def.look ? !!c.def.look.female : undefined; }
            else if (CAST[who]) { const look = rosterLook(CAST[who].roster); female = look.female; pitch = look.voice; }
            this.line = sp.say(text, { kind: 'story', who: key, female, pitch, name, sub: true });
            if (!this.line) g.ui.subtitle(text, secs, name);
        }
        // the camera frames whoever speaks (cinemaCam), the other one in the near shoulder
        if (this.cine) this.cine.speaker = mine ? 'player' : ge && who === m.def.giver && !ge.gone ? ge : null;
    }
    // Is the line just given still being said? (a scene waits for it, a few seconds at most)
    talking() {
        const sp = this.game.audio && this.game.audio.speech, busy = !!(this.line && sp && sp.busy(this.line));
        // (the speaker's hands and mouth keep going while the voice does)
        const who = this.cine && this.cine.speaker;
        if (busy && who && who !== 'player') who.talking = Math.max(who.talking || 0, 0.3);
        return busy;
    }
    hush() {
        const sp = this.game.audio && this.game.audio.speech, l = this.line;
        if (l && sp) { if (sp.talking === l) sp.stop('skip'); else { const i = sp.q.indexOf(l); if (i >= 0) sp.q.splice(i, 1); } }
        this.line = null;
    }
    flash() { const el = document.getElementById('mflash'); if (el) { el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); } }
    cinema(on, focus) {
        const g = this.game;
        document.getElementById('app').classList.toggle('cinema', !!on);
        if (on) {
            this.cine = { focus, a: Math.atan2(g.playerPos().x - focus.x, g.playerPos().z - focus.z) };
            if (g.crimes) g.crimes.freeze = true;
            // the player's car stands through the scene: its controls are the scene's until it
            // ends (the brake cinemaCam sets was overwritten by the keys the next frame, so a car
            // still rolling, or W still held, drove on while the camera was on the speakers)
            const v = g.mode === 'drive' ? g.vehicle : null;
            if (v && v.controls && !v.setControls) { v.setControls = () => { const c = v.controls; c.throttle = 0; c.brake = 0; c.steer = 0; c.handbrake = 1; }; this.cineCar = v; }
        } else {
            if (this.cineCar) { delete this.cineCar.setControls; this.cineCar = null; }
            if (this.cine && g.crimes) g.crimes.freeze = false;
            this.cine = null;
            if (!this.autoCam) g.debugCam = null;
        }
    }
    cinemaCam(f, t) {
        const g = this.game, c = this.cine;
        if (!c || !f) return;
        if (g.mode === 'drive' && g.vehicle) { const v = g.vehicle; v.controls.throttle = 0; v.controls.brake = 1; }
        const a = c.a + t * 0.12, r = 9, gy = g.world.groundAt(f.x, f.z, 500);
        let x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r, y = Math.max(gy, g.world.groundAt(x, z, 500)) + 3.2;
        let yaw = Math.atan2(f.x - x, f.z - z), pitch = Math.atan2(gy + 1.4 - y, r);
        // a line being said: over the listener's shoulder onto the speaker (the player and
        // the one who gives the job, when both stand there on foot); eased from where the
        // camera was, so that a change of speaker is a short move and not a jump
        const ge = this.current && this.current.giverExtra;
        let sp = c.speaker, P = g.playerPos();
        if (sp && ge && !ge.gone && g.mode === 'foot') {
            const S = sp === 'player' ? P : ge, Lr = sp === 'player' ? ge : P;
            const dx = S.x - Lr.x, dz = S.z - Lr.z, d = Math.hypot(dx, dz);
            if (d > 0.8 && d < 14) {
                const ux = dx / d, uz = dz / d, sy = g.world.groundAt(S.x, S.z, 500);
                const cx = Lr.x - ux * 1.9 + uz * 0.85, cz = Lr.z - uz * 1.9 - ux * 0.85;
                const cy = Math.max(g.world.groundAt(cx, cz, 500), g.world.groundAt(Lr.x, Lr.z, 500)) + 1.75;
                yaw = Math.atan2(S.x - cx, S.z - cz); pitch = Math.atan2(sy + 1.55 - cy, Math.hypot(S.x - cx, S.z - cz));
                x = cx; y = cy; z = cz;
            } else sp = null;
        } else sp = null;
        if (c.key !== sp) { c.key = sp; c.from = c.cur || null; c.shotT = t; }
        if (c.from) {
            const k = Math.min(1, (t - c.shotT) * 2.2), e = k * k * (3 - 2 * k), F = c.from;
            let dyw = yaw - F.yaw; dyw -= Math.round(dyw / 6.2832) * 6.2832;
            x = F.x + (x - F.x) * e; y = F.y + (y - F.y) * e; z = F.z + (z - F.z) * e;
            yaw = F.yaw + dyw * e; pitch = F.pitch + (pitch - F.pitch) * e;
            if (k >= 1) c.from = null;
        }
        c.cur = { x, y, z, yaw, pitch };
        g.debugCam = c.cur;
    }
    // How a skill shortens a job: 1 is the normal time.
    skillK(kind) {
        const g = this.game, m = this.current;
        const R = g.roster;
        const stealth = R ? R.skill('stealth') : 0.4;
        const hk = m && m.heist ? (specialist(m.heist.plan.crew.hacker) || { skill: 0 }).skill : 0;
        if (kind === 'hacker') return 1 - 0.45 * hk;
        if (kind === 'crack') return 1 - 0.4 * stealth - 0.15 * hk;
        return 1;
    }
    // Out of the vehicle at once (tests: the car has been stopped dead first).
    out() { const g = this.game, v = g.vehicle; if (g.mode !== 'drive' || !v) return; v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0); g.exitVehicle(); if (g.mode === 'drive') g.exitVehicle(true); g.player.knock = 0; }
    // A car of the player's to put somewhere (tests): the one he is in, his own, or the mission's.
    anyCar() { const g = this.game; return (this.current && this.current.car && g.vehicles.includes(this.current.car) ? this.current.car : null) || (g.ownCar && g.vehicles.includes(g.ownCar) ? g.ownCar : null); }
    // Does a car fit an order? (tier, era by year, security level: vehicles/vehiclemeta.js)
    fits(v, d) {
        const meta = v.meta || VEHICLE_META[v.kind] || null;
        if (!meta) return !d.tier && !d.minSec;
        if (d.tier && ![].concat(d.tier).includes(meta.tier)) return false;
        if (d.minSec && (meta.securityLevel || 0) < d.minSec) return false;
        if (d.maxYear && meta.year > d.maxYear) return false;
        return true;
    }
    orderText(d) { return [d.tier ? [].concat(d.tier).join(' or ') : 'any', d.minSec ? `with keyless start (security ${d.minSec}+)` : ''].filter(Boolean).join(' '); }
    kindFor(d) {
        const keys = Object.keys(VEHICLE_META).filter((k) => VEHICLE_META[k].kind === 'car');
        return keys.find((k) => this.fits({ kind: k, meta: VEHICLE_META[k] }, d)) || null;
    }
    // A character of the four waits at a point (for a switch).
    placeChar(i, p, pose = 'stand') {
        const R = this.game.roster;
        if (!R || i === this.game.who || !R.chars[i]) return;
        const c = R.chars[i], k = this.where.kerb(p.x, p.z, 'kerb', 200);
        const at = k ? { x: k.x - Math.cos(k.yaw) * 2.6, z: k.z + Math.sin(k.yaw) * 2.6, yaw: k.yaw + Math.PI / 2 } : { x: p.x, z: p.z, yaw: 0 };
        c.away = { x: at.x, z: at.z, yaw: at.yaw, pose, doing: 'waiting for you, as planned', onWay: false, drove: false, parked: true, veh: k ? { x: k.x + Math.sin(k.yaw) * 6, z: k.z + Math.cos(k.yaw) * 6, yaw: k.yaw, near: true } : null, t: this.game.playTime, hold: true };
        if (c.carObj && c.carObj !== this.game.vehicle && this.game.vehicles.includes(c.carObj)) { this.game.removeVehicle(c.carObj); c.carObj = null; }
        if (c.actor && this.game.people) { this.game.people.release(c.actor); c.actor = null; }
        c.shown = null;
        R.nearT = 0;
        if (this.current) (this.current.held || (this.current.held = [])).push(i);
    }
    // Cars that come after the player (an escape with pursuers).
    spawnChasers(p, n, kind) {
        const out = [];
        for (let k = 0; k < n; k++) {
            const s = this.where.kerb(p.x - 30 - k * 12, p.z + (k % 2) * 10, 'lane', 200) || p;
            const c = { car: null };
            this.cars.spawn({ kind, paint: 0x18181a, mode: 'follow', speed: 24, gap: 6 }, s.x, s.z, s.yaw || 0, (car) => { c.car = car; car.ai.lead = this.game.vehicle || null; car.ai.chasePlayer = true; });
            out.push(c);
        }
        return out;
    }
    // Rival cars on the grid of a race (they drive the gates).
    spawnRivals(start, n, gates) {
        const out = [];
        for (let k = 0; k < n; k++) {
            const s = this.where.kerb(start.x + 8 + k * 7, start.z, 'lane', 200) || start;
            const c = { car: null };
            this.cars.spawn({ kind: ['muscle', 'super', 'hatch'][k % 3], paint: [0xffd23a, 0x2ad8c8, 0xff4fa0][k % 3], mode: 'route', to: gates[gates.length - 1], speed: 20 + k * 2 }, s.x, s.z, s.yaw || 0, (car) => { c.car = car; });
            out.push(c);
        }
        return out;
    }
    // The gates of a race: along the roads from the start, a few legs of 300 to 600 m.
    raceGates(start, legs, key) {
        const plan = this.game.world.plan, net = this.game.net;
        const pts = [];
        let cur = net.nearestNode(start.x, start.z);
        const used = new Set([cur]);
        for (let l = 0; l < legs; l++) {
            const from = net.nodes[cur];
            const cands = net.nodes.filter((n) => { const d = Math.hypot(n.x - from.x, n.z - from.z); return d > 280 && d < 600 && !used.has(n.id); });
            cands.sort((a, b) => hash(key + l + a.id) - hash(key + l + b.id));
            let path = null, to = -1;
            for (let k = 0; k < Math.min(6, cands.length) && !path; k++) { const p = net.route(cur, cands[k].id, 2500); if (p && p.length > 2) { path = p; to = cands[k].id; } }
            if (!path) break;
            for (const id of path) { const n = net.nodes[id]; if (!pts.length || pts[pts.length - 1].id !== id) pts.push({ x: n.x, z: n.z, id }); }
            used.add(to); cur = to;
        }
        const out = []; let acc = 0, len = 0;
        for (let k = 1; k < pts.length; k++) {
            const d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
            acc += d; len += d;
            if (acc > 130 || k === pts.length - 1) { out.push({ x: pts[k].x, z: pts[k].z }); acc = 0; }
        }
        if (!out.length) { const k = this.where.kerb(start.x + 300, start.z, 'lane') || start; out.push({ x: k.x, z: k.z }); len = 300; }
        out.len = len;
        void plan;
        return out;
    }

    // ------------------------------------------------------------------ actions written into the steps
    act(list, m) {
        if (!list) return;
        const g = this.game, C = g.crimes, P = g.playerPos();
        for (const a of list) {
            const [k, x, y] = a;
            try {
                if (k === 'wanted' && C) C.setWanted(Math.max(x, g.police ? g.police.wanted : 0), y || 'Wanted', { desc: true, gun: x >= 3 });
                else if (k === 'clear' && C) C.clearWanted('', { quiet: true });
                else if (k === 'alarm' && C) C.alarm(P.x, P.z, { secs: 40, call: 3, camera: true, text: 'The alarm is ringing' });
                else if (k === 'loudAlarm' && m.approach === 'loud' && C) { C.alarm(P.x, P.z, { secs: 40, call: 2, camera: true }); C.setWanted(Math.max(3, g.police ? g.police.wanted : 0), 'Masks and hammers', { desc: true, gun: true }); }
                else if (k === 'outage' && g.disasters && g.disasters.outage) g.disasters.outage(P.x, P.z, x || 150, y || 60);
                else if (k === 'disaster' && g.disasters && g.disasters.trigger) { const at = m.prev || P; g.disasters.trigger(x, { x: at.x, z: at.z, warn: true }); m.disaster = x; }
                else if (k === 'roadblocks' && C && C.response) C.response.setRoadBlocks(x);
                else if (k === 'heli' && C && C.response) C.response.setHelicopter(x);
                else if (k === 'hour') g.hour = x;
                else if (k === 'money') g.money += x;
                else if (k === 'loot') m.loot = (m.loot || 0) + usd('reward', 1500) * x;          // (round 31: 2026 dollars, prices.js)
            } catch (e) { console.warn('missions: action', k, e); }
        }
    }

    // ------------------------------------------------------------------ starting, running, ending
    start(id, opts = {}) {
        const g = this.game, def = this.defs.get(id);
        if (!def) return false;
        if (!opts.force) { const why = this.why(def); if (why) { g.ui.message(why, 3); return false; } }
        if (this.current) this.cleanup(true);
        const heist = def.kind === 'heist' ? { def, plan: { ...this.plan(id) } } : null;
        const start = this.startOf(def) || { x: g.playerPos().x, z: g.playerPos().z };
        const P = g.playerPos();
        const m = this.current = {
            def, i: -1, o: null, t: 0, points: { start }, prev: start, cache: {}, note: '', timer: null, extra: '',
            approach: heist ? heist.plan.approach : null, heist, loot: 0, car: null,
            stats: { kills: 0, hurt: 0, maxStars: 0, retries: 0 }, fails: def.fails || DEFAULT_FAILS,
            cp: { i: 0, pos: { x: P.x, z: P.z, y: P.y }, inCar: g.mode === 'drive', who: g.who, money: g.money },
            replay: !!opts.replay, health: g.weapons ? g.weapons.health : 100,
        };
        if (heist) {
            m.points.target = null;
            m.roles = heist.plan.roles;
        }
        // the bodies of the cars this mission will use, grown ahead in the worker
        for (const s of def.steps || []) { if (s.car) this.cars.want(s.car); }
        g.noSwitch = 'Not during this mission';
        if (heist && def.id === 'glasshouse') this.state.flags.approach = heist.plan.approach;
        // whoever gives the job is there for the first words
        if ((def.steps || [])[0] && def.steps[0].type === 'scene' && CAST[def.giver]) {
            const k = this.where.kerb(start.x, start.z, 'kerb', 100);
            const gx = k ? k.x - Math.cos(k.yaw) * 2.2 : start.x + 1.5, gz = k ? k.z + Math.sin(k.yaw) * 2.2 : start.z + 1.5;
            m.giverExtra = this.extras.add(CAST[def.giver].roster, gx, gz, k ? k.yaw + Math.PI / 2 : 0, { act: 'listen' });
            m.points.giver = { x: gx, z: gz };
        }
        delete this.state.offered[id];
        this.emit('started', { id, name: def.name });
        if (def.hours) { const [a, b] = def.hours, h = g.hour; const inside = a < b ? h >= a && h < b : h >= a || h < b; if (!inside) { g.hour = a + 0.05; g.ui.message(`Later that day: ${String(a).padStart(2, '0')}:00`, 3); } }
        this.refreshMarkers();
        g.ui.big(def.name.toUpperCase(), 2.5);
        g.ui.toast(`Mission: *${def.name}*`, { kind: 'mission', key: 'mission', secs: 3 });
        if (g.audio) g.audio.beep(1);
        this.next();
        return true;
    }
    // the step list of a running mission (a heist's depends on its approach, which can change)
    stepsOf(m) {
        if (m.steps) return m.steps;
        const out = (m.def.steps || []).slice();
        // the short scene afterwards (campaign.js), each part only for the choices it names
        for (const o of [...(m.def.outro || []), ...(OUTROS[m.def.id] || [])]) out.push({ type: 'scene', lines: o.lines, if: o.if });
        m.steps = out;
        return out;
    }
    usable(m, s) {
        if (s.only && s.only !== m.approach) return false;
        if (s.if) for (const k of Object.keys(s.if)) if (this.state.flags[k] !== s.if[k]) return false;
        return true;
    }
    next() {
        const m = this.current;
        if (!m) return;
        if (m.o) this.endStep(m.o);
        const steps = this.stepsOf(m);
        let i = m.i + 1;
        while (i < steps.length && !this.usable(m, steps[i])) i++;
        if (i >= steps.length) { this.pass(); return; }
        this.beginStep(i);
    }
    beginStep(i) {
        const m = this.current, g = this.game, def = this.stepsOf(m)[i];
        m.i = i;
        const o = m.o = { def: { ...def }, i, t: 0 };
        if (m.giverExtra && def.type !== 'scene') m.giverExtra.gone = true;
        if (def.type === 'scene' && !def.at && m.giverExtra && !m.giverExtra.gone) o.def.at = { same: 'giver' };
        // a heist's target is found when it is first needed (a bank's building streams in)
        if (m.heist && !m.points.target) { const t = this.place(m.heist.def.target, m, { i: 'target' }, true); if (t) m.points.target = t; }
        if (def.type === 'switch' && def.role) o.def.to = m.roles ? m.roles[def.role] : g.who;
        if (def.checkpoint) { const P = g.playerPos(); m.cp = { i, pos: { x: P.x, z: P.z, y: P.y }, inCar: g.mode === 'drive', who: g.who, money: g.money, loot: m.loot, car: m.car }; }
        m.note = ''; m.timer = null; m.extra = '';
        g.noSwitch = def.type === 'switch' ? null : 'Not during this mission';
        if (def.type === 'switch' && g.police && g.police.wanted > 2 && g.crimes) g.crimes.setWanted(2, '', { quiet: true });
        this.act(def.onStart, m);
        const T = STEPS[def.type];
        try { if (T && T.start) T.start(this, m, o); } catch (e) { console.error('missions: step start', def.type, e); }
        if (def.text) g.ui.toast(def.text, { kind: 'mission', icon: 'flag', key: 'objective', secs: 4 });
    }
    endStep(o) {
        const m = this.current, T = STEPS[o.def.type];
        try { if (T && T.end) T.end(this, m, o); } catch (e) { console.error('missions: step end', e); }
        if (o.def.type === 'scene') this.cinema(false);
    }

    update(dt) {
        const g = this.game, m = this.current;
        if (g.input.consume('missions')) { this.screens.key(); return; }
        this.cars.update(dt);
        this.hostiles.update(dt);
        this.items.update(g.realTime);
        this.refreshT -= dt;
        if (this.refreshT <= 0) { this.refreshT = 2; if (!m) this.refreshMarkers(); }
        if (!m) { this.idle(dt); return; }
        m.t += dt;
        const o = m.o;
        if (!o) return;
        o.t += dt;
        // what makes a mission fail, whatever the step
        const W = g.weapons, pol = g.police;
        if (pol) m.stats.maxStars = Math.max(m.stats.maxStars, pol.wanted);
        if (W) { if (W.health < m.health) m.stats.hurt += m.health - W.health; m.health = W.health; }
        for (const f of m.fails) {
            if (f === 'dead' && W && W.down) { this.fail('You went down'); return; }
            if (f.startsWith('stars:') && pol && pol.wanted >= +f.slice(6)) { this.fail('The police got involved'); return; }
        }
        // a quiet heist that the police have heard of is a loud one now
        if (m.heist && m.approach === 'quiet' && pol && pol.wanted >= 2) { m.approach = 'loud'; m.wentLoud = true; g.ui.big('IT HAS GONE LOUD', 2.5); g.ui.message('The quiet way is gone: get the money and get out', 4); }
        // a heist's target may only be known now
        if (m.heist && (!m.points.target || m.points.target.provisional) && Math.floor(m.t) !== Math.floor(m.t - dt)) {
            m.cache[`${m.def.id}:target`] = null;
            const t = this.place(m.heist.def.target, m, { i: 'target' }, true);
            if (t && !t.provisional) { m.points.target = t; if (o.def.at && o.def.at.same === 'target') { m.cache[`${m.def.id}:${o.i}`] = null; o.p = t; this.route(t, this.routed ? this.routed.label : 'Objective', 12); } }
            else if (t && !m.points.target) m.points.target = t;
        }
        if (o.p && o.p.provisional && Math.floor(m.t / 3) !== Math.floor((m.t - dt) / 3)) {
            const key = `${m.def.id}:${o.i}`; m.cache[key] = null;
            const p = this.place(o.def.at, m, o);
            if (p && !p.provisional) { o.p = p; this.route(p, this.routed ? this.routed.label : 'Objective', 12); }
        }
        // the objective's route: put back if it was reached but the step is not done
        if (this.routed && !g.nav.objective && o.def.type !== 'scene' && ['goto', 'enter', 'pickup', 'deliver', 'plant', 'hack', 'crack', 'steal', 'photo'].includes(o.def.type) && Math.floor(m.t) !== Math.floor(m.t - dt)) {
            const P = g.playerPos();
            if (Math.hypot(P.x - this.routed.x, P.z - this.routed.z) > this.routed.r * 2) this.route(this.routed, this.routed.label, this.routed.r);
        }
        let res;
        const T = STEPS[o.def.type];
        m.note = ''; m.timer = null;
        // a place that could not be found yet (its buildings are still coming): try again
        if (o.def.at && !o.p && !['scene', 'switch', 'follow', 'chase', 'kill', 'escape'].includes(o.def.type) && Math.floor(m.t) !== Math.floor(m.t - dt)) { const p = this.place(o.def.at, m, o); if (p) { o.p = p; this.route(p, o.def.label || o.def.text, o.def.r || 8); } }
        try { res = T ? T.update(this, m, o, dt) : 'done'; } catch (e) { console.error('missions: step', o.def.type, e); res = 'done'; }
        this.hud(m, o);
        if (res === 'done') { this.act(o.def.onDone, m); if (this.current === m) this.next(); }
        else if (typeof res === 'string' && res.startsWith('fail')) this.fail(res.slice(5) || 'Mission failed');
    }

    hud(m, o) {
        const g = this.game;
        const t = m.timer !== null && m.timer !== undefined ? `<span class="mtime${m.timer < 15 ? ' low' : ''}">${fmtT(Math.max(0, m.timer))}</span>` : '';
        const text = o.def.type === 'scene' ? '' : esc(o.def.text || '');
        const note = m.note ? `<span class="mnote">${esc(m.note)}</span>` : '';
        const tag = m.heist ? `<span class="mtag">${m.approach === 'loud' ? 'LOUD' : 'QUIET'}</span>` : '';
        const html = `<div class="mhead">${tag}<b>${esc(m.def.name)}</b>${t}</div>${text ? `<div class="mobj">${text}</div>` : ''}${note}${m.extra || ''}`;
        g.ui.mission(html);
    }

    // Not on a mission: the markers offer theirs.
    idle() {
        const g = this.game;
        if (g.activities && g.activities.current) return;
        const P = g.playerPos();
        for (const mk of this.markers) {
            if (!mk.shown) continue;
            if ((P.x - mk.x) ** 2 + (P.z - mk.z) ** 2 > (mk.r + 1) ** 2 || Math.abs(P.y - mk.y) > 6) continue;
            const d = mk.def, why = this.why(d);
            const giver = CAST[d.giver] ? CAST[d.giver].name : '';
            // (CREW HEIST LABELS, game/crewcall.js: "Crew heist" or "Heist" in front)
            const tg = this.heistTag ? this.heistTag(d) : null;
            if (d.kind === 'heist') this.prompt(`E: ${tg ? `${tg.tag} · ` : ''}${d.name}: the planning board (${giver})`, () => this.board(d.id));
            else if (why) { if (g.crimes) g.crimes.offer({ text: `${d.name}: ${why}`, pri: 5 }); else g.ui.hint(`${d.name}: ${why}`); }
            else this.prompt(`E: ${d.name} (${giver}${d.kind === 'setup' ? `, ${tg ? tg.kind.toLowerCase() : 'heist set-up'}` : ''})`, () => this.start(d.id));
            break;
        }
    }

    // ------------------------------------------------------------------ the end
    pass() {
        const g = this.game, m = this.current;
        if (!m) return;
        const def = m.def, rec = this.state.done[def.id] || { n: 0, best: null };
        const first = rec.n === 0;
        rec.n++;
        if (rec.best === null || m.t < rec.best) rec.best = Math.round(m.t);
        this.state.done[def.id] = rec;
        const R = def.reward || {};
        let money = first ? R.money || 0 : Math.round((R.money || 0) * 0.35);
        let lines = [];
        if (m.heist) {
            const pay = this.payout(m);
            lines = pay.lines; money = pay.mine;
            this.state.rep += 30;
        } else {
            g.money += money;
            if (first) this.state.rep += R.rep || 0;
            if (first && R.tool && g.crimes && g.crimes.theft) { try { g.crimes.theft.give(R.tool); lines.push(`A ${R.tool === 'cloner' ? 'signal cloner' : R.tool} is yours`); } catch (e) { /* not that kind of game */ } }
            if (first && R.unlock === 'driver') lines.push('Wren Castellano will drive for your heists');
        }
        if (first && R.property) { const ok = this.giveProperty(R.property); lines.push(ok ? `A property is yours: ${R.property}` : `A property is waiting for you: ${R.property}`); }
        let ending = null;
        if (def.id === 'last_light') {
            const f = this.state.flags;
            const key = f.tomas === 'run' ? 'lastlight' : f.trust === 'odile' ? 'kingpins' : 'clean';
            ending = { key, ...ENDINGS[key] };
            this.state.ending = key;
            if (key === 'lastlight') this.state.lost = [3];
            lines.unshift(`Ending: ${ending.name}. ${ending.text}`);
        }
        if (def.kind === 'setup' && def.heist) { const p = this.plan(def.heist); if (!p.setups.includes(def.id)) p.setups.push(def.id); }
        const stats = { time: m.t, kills: this.hostiles.list.filter((h) => h.dead).length, hurt: Math.round(m.stats.hurt), stars: m.stats.maxStars, money, rep: first ? (m.heist ? 30 : R.rep || 0) : 0, best: rec.best, first, lines, retries: m.stats.retries };
        if (g.audio) g.audio.fanfare();
        this.cleanup(false);
        this.current = null;
        g.noSwitch = null;
        this.refreshMarkers();
        this.lastResult = { pass: true, id: def.id, name: def.name, ...stats };
        this.screens.result(this.lastResult);
        this.emit('done', { id: def.id, name: def.name, first, money, time: m.t });
        if (ending) { g.ui.big(ending.name.toUpperCase(), 4); this.emit('ending', ending); }
        g.autosaveSoon('mission');
    }
    // A heist's money: the take, the hired hands' cuts, whoever was lost, the rest split.
    payout(m) {
        const g = this.game, h = m.heist.def, plan = m.heist.plan;
        const approach = m.approach;
        let take = (h.base[approach] || h.base.quiet) * (m.wentLoud ? 0.85 : 1) + (m.loot || 0);
        const lines = [`Take: $${Math.round(take).toLocaleString('en-US')}${m.wentLoud ? ' (it went loud)' : ''}`];
        const seed = hash(h.id + Math.round(g.playTime));
        let cuts = 0, k = 0;
        const lost = [];
        for (const role of h.crew) {
            const s = specialist(plan.crew[role]);
            if (!s) continue;
            const risk = (approach === 'loud' ? 0.3 : 0.08) * (1 - s.skill) * (1 + Math.min(1, m.stats.hurt / 100));
            const r = hash(String(seed + k++));
            if (r < risk) { lost.push(s); take *= 0.85; lines.push(`${s.name} (${role}) did not make it out: their bag is lost`); }
        }
        for (const role of h.crew) {
            const s = specialist(plan.crew[role]);
            if (!s || lost.includes(s)) continue;
            const c = Math.round(take * s.cut);
            cuts += c;
            lines.push(`${s.name}, ${role}: ${Math.round(s.cut * 100)} % = $${c.toLocaleString('en-US')}`);
        }
        const rest = Math.max(0, take - cuts);
        const who = [...new Set(Object.values(plan.roles))];
        if (!who.includes(g.who)) who.push(g.who);
        const share = Math.round(rest / who.length);
        const R = g.roster;
        for (const i of who) {
            if (i === g.who) g.money += share;
            else if (R && R.chars[i]) R.chars[i].money += share;
            lines.push(`${PLAYERS[i]}'s share: $${share.toLocaleString('en-US')}`);
        }
        plan.lastTake = Math.round(take);
        const p = this.plan(h.id); p.lastTake = plan.lastTake; p.lost = lost.map((s) => s.id);
        return { lines, mine: share, take, lost };
    }
    fail(why) {
        const g = this.game, m = this.current;
        if (!m || m.failed) return;
        m.failed = true;
        if (g.audio) g.audio.beep(3);
        if (m.o) this.endStep(m.o);
        m.o = null;
        this.hideLive();
        g.noSwitch = null;
        this.lastResult = { pass: false, id: m.def.id, name: m.def.name, why, time: m.t, canRetry: true };
        g.ui.big('MISSION FAILED', 2.5);
        this.screens.result(this.lastResult);
        this.emit('failed', { id: m.def.id, name: m.def.name, why });
    }
    // the running mission's things off the screen (a failure waits for retry or quit)
    hideLive() {
        const g = this.game;
        g.nav.clear('objective'); this.routed = null;
        g.ui.mission(null);
        this.showGate(null);
        for (const r of this.objRings) r.visible = false;
        this.cinema(false);
        if (this.autoCam) { this.autoCam = false; g.debugCam = null; }
    }
    // Start again from the last checkpoint.
    retry() {
        const g = this.game, m = this.current;
        if (!m) return false;
        const cp = m.cp;
        this.clearWorld(m);
        m.failed = false; m.stats.retries++;
        if (g.crimes) g.crimes.clearWanted('', { quiet: true });
        if (g.weapons) { g.weapons.down = false; g.weapons.health = Math.max(g.weapons.health, 100); m.health = g.weapons.health; }
        if (cp.who !== g.who && g.roster) { g.noSwitch = null; g.roster.apply(cp.who); }
        if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); }
        if (cp.inCar) {
            const car = cp.car && g.vehicles.includes(cp.car) ? cp.car : g.ownCar && g.vehicles.includes(g.ownCar) ? g.ownCar : null;
            const k = this.where.kerb(cp.pos.x, cp.pos.z, 'lane', 200);
            if (car && k) { car.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw); car.vel.set(0, 0, 0); if (car.repair && car === g.ownCar) car.repair(); g.enterVehicle(car, true); }
            else g.player.place(cp.pos.x, g.world.groundAt(cp.pos.x, cp.pos.z, (cp.pos.y || 0) + 3), cp.pos.z, 0);
        } else g.player.place(cp.pos.x, g.world.groundAt(cp.pos.x, cp.pos.z, (cp.pos.y || 0) + 3), cp.pos.z, 0);
        m.loot = cp.loot || 0; m.car = cp.car || null;
        if (m.heist && m.wentLoud && m.heist.plan.approach === 'quiet') { m.approach = 'quiet'; m.wentLoud = false; }
        m.o = null;
        g.ui.toast('Back to the last checkpoint', { kind: 'mission', key: 'mission', secs: 2.5 });
        this.beginStep(cp.i);
        return true;
    }
    abort() {
        const g = this.game, m = this.current;
        if (!m) return;
        if (m.o && !m.failed) this.endStep(m.o);
        this.cleanup(true);
        this.current = null;
        g.noSwitch = null;
        g.ui.toast(`${m.def.name}: called off`, { kind: 'bad', key: 'mission', secs: 3 });
        this.refreshMarkers();
    }
    clearWorld(m) {
        const g = this.game;
        if (m && m.o && !m.failed) this.endStep(m.o);
        this.cars.clear();
        if (m && m.keepCars) m.keepCars.length = 0;
        this.hostiles.clear();
        this.extras.clear();
        this.items.clear();
        this.hideLive();
        if (m && m.held && g.roster) { for (const i of m.held) { const c = g.roster.chars[i]; if (c && c.away) c.away.hold = false; } m.held.length = 0; }
        if (g.crimes) { g.crimes.freeze = false; if (g.crimes.response) { try { g.crimes.response.setRoadBlocks('auto'); g.crimes.response.setHelicopter('auto'); } catch (e) { /* older crime code */ } } }
    }
    cleanup(silent) {
        const m = this.current;
        this.clearWorld(m);
        this.game.ui.mission(null);
        this.game.ui.subtitle('');
        void silent;
    }

    // ------------------------------------------------------------------ for the tests
    // E as the tests press it: what the prompt line offers now (another system's prompt of
    // a higher rank, such as a robbery at a bank's door, would otherwise take the key).
    press() { const fn = this.pressFn; if (fn && this.game.realTime - this.pressT < 0.5) { this.pressFn = null; fn(); return true; } this.game.input.edges.add('start'); return false; }
    // Do the current step in the world, as the player would.
    auto() {
        const m = this.current;
        if (!m || !m.o) return false;
        // (round 23f) a bar under way (a drill, a safe, a bag) is finished at once for the stand-in player: in a heavy city
        // the figure put by a vault wall was nudged a metre by the physics, which called the job off ("moved away") again
        // and again until the test's time ran out (the heists that "stopped at the safe")
        const C = this.game.crimes;
        if (C && C.action && !C.action.manual && C.stopAction && !(this.four && this.four.on && this.four.on())) { try { C.stopAction(true); } catch (e) { console.error('missions: auto bar', e); } return true; }
        const T = STEPS[m.o.def.type];
        // (round 23) the stand-in player of the test scripts keeps a running bar (a safe, a charge, the gas) going: in a city
        // half a second more of it each time it is asked, since its frames there are short and the scripts' limit is in
        // rounds; a bar that is cancelled is cancelled as before. A person playing is never asked this.
        const A = this.game.crimes && this.game.crimes.action;
        if (CITYMAP && A && !A.manual && A.dur > 0 && m.o.doing) A.t = Math.min(A.dur, A.t + 0.5);
        try { if (T && T.auto) T.auto(this, m, m.o); } catch (e) { console.error('missions: auto', e); }
        return true;
    }
    board(id) { this.screens.board(id); }

    // ------------------------------------------------------------------ maps
    blips(out) {
        const m = this.current;
        if (m) {
            const r = this.routed;
            if (r && m.o && m.o.def.type !== 'scene') out.push({ x: r.x, z: r.z, color: '#ffc23a', size: 6, edge: true, cat: 'objective', icon: 'flag', label: r.label, kind: `${m.def.name}: ${m.o.def.text || 'objective'}` });
            for (const h of this.hostiles.list) if (!h.dead && h.p) out.push({ x: h.p.x, z: h.p.z, color: '#ff4d4d', size: 3, cat: 'objective', icon: 'dot', label: 'Hostile', kind: 'armed: they shoot back' });
            for (const c of this.cars.list) { if (c === this.game.vehicle) continue; const p = c.group.position; out.push({ x: p.x, z: p.z, color: '#ff7a3d', size: 4.5, edge: true, cat: 'objective', icon: 'car', label: 'Mission car', kind: m.def.name }); }
            return;
        }
        for (const mk of this.markers) {
            if (!mk.shown) continue;
            const d = mk.def, heist = d.kind === 'heist';
            const giver = CAST[d.giver] ? CAST[d.giver].name : '';
            const who = d.who ? ` · for ${d.who.map((i) => PLAYERS[i]).join(' or ')}` : '';
            // (CREW HEIST LABELS, game/crewcall.js: a crew heist is sky blue with a crew icon, in a map category of its own)
            const tg = this.heistTag ? this.heistTag(d) : null;
            if (heist && tg) { out.push({ x: mk.x, z: mk.z, color: tg.color, size: 5, cat: tg.cat, icon: tg.icon, label: `${tg.tag}: ${d.name}`, kind: `${tg.kind.toLowerCase()}: ${giver}${who}${tg.crew ? ' · call your crew in (phone: Crew)' : ''}` }); continue; }
            out.push({ x: mk.x, z: mk.z, color: heist ? '#ffc23a' : d.kind === 'setup' ? '#ff9ecb' : '#ff3d9a', size: 5, cat: heist ? 'heist' : 'mission', icon: heist ? 'cash' : 'star', label: d.name, kind: `${heist ? 'heist' : d.kind === 'setup' ? (tg ? tg.kind.toLowerCase() : 'heist set-up') : d.kind === 'story' ? 'story mission' : 'side job'}: ${giver}${who}` });
        }
    }
    legend() { return `<span style="color:#ff3d9a">&#9679;</span> missions &nbsp; <span style="color:#ffc23a">&#9679;</span> heists &nbsp; ${this.heistTag ? '<span style="color:#00abeb">&#9679;</span> crew heists &nbsp; ' : ''}`; }      // (crew heists: game/crewcall.js)
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function fmtT(s) { const mm = Math.floor(s / 60), ss = Math.floor(s % 60); return `${mm}:${ss < 10 ? '0' : ''}${ss}`; }

// Give a game its missions (after the crimes and the cast: it uses both).
export function installMissions(game) {
    const ui = game.ui;
    if (ui && ui.mapCategory) {
        ui.mapCategory('heist', { name: 'Heists', kind: 'heist: a planning board', color: '#ffc23a', icon: 'cash', draw: (c) => { c.beginPath(); c.rect(-0.9, -0.5, 1.8, 1); c.moveTo(0.3, 0); c.arc(0, 0, 0.3, 0, 7); c.fill('evenodd'); } });
        ui.mapCategory('mission', { name: 'Missions', kind: 'mission', color: '#ff3d9a', icon: 'star' });
    }
    const M = new Missions(game);
    game.missions = M;
    game.systems.push(M);
    return M;
}
