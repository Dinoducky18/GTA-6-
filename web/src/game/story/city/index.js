// A story in each new city (round 22): five missions for the city's own four, written for its places.
//
// Miami's campaign ("Last Light" and the chapters after it) is Miami's and is not touched or offered here.
// A city's story is data (./newyork.js, ./atlanta.js, ./losangeles.js, ./lasvegas.js) put into the missions
// system the way the chapters after "Last Light" were (story/index.js), with no change to the missions' code:
//   - the story's people join the cast (missions/cast.js CAST), under ids that start with the city's prefix
//   - its five missions join game.missions.defs with their markers; the city's one act (missions.js makes it:
//     side jobs and heists) takes them as its story, in order, and the story's name
//   - the phone: the people who give the missions are contacts (ring one: what is next, and the way there),
//     and a "Story" app lists the five, what is next, resume from a checkpoint, replay
//   - a save at every checkpoint; game.cityStory.resume() carries on from it after a load
//   - the pause menu's mission list shows the five under the story's name, and its end once it is told
//   - the end: one of the story's endings by the choice made in the last mission; kept in the missions' save
//     (state.ending = 'city_<key>') and told to whoever listens (missions.on('ending'): the traveller record)
// Every place is a rule of missions/where.js (a kind of district, a kind of place, a landmark by id, the map's
// own spots, the water): never a coordinate.
//
//   game.cityStory.missions()   [{ id, name, n, done, locked, why, next }]
//   game.cityStory.next()       { id, from, text } the next thing to do, or null when the story is told
//   game.cityStory.finished()   the ending's key, or null

import * as THREE from 'three';
import { CAST, PLAYERS } from '../../missions/cast.js';
import { STEPS } from '../../missions/steps.js';
import { ACTS, ENDINGS } from '../../missions/campaign.js';
import { CITY, CITYMAP } from '../../../core/city.js';
import { C1_STEPS, C1_CSS } from '../steps_c1.js';
import { CITY_STEPS } from './steps.js';
import { row, line, head, dist as fmtDist } from '../../phone/kit.js';
import NEWYORK from './newyork.js';
import ATLANTA from './atlanta.js';
import LOSANGELES from './losangeles.js';
import LASVEGAS from './lasvegas.js';
import HOUSTON from './houston.js';
import CHICAGO from './chicago.js';
import SANFRANCISCO from './sanfrancisco.js';
import NEWORLEANS from './neworleans.js';
import SEATTLE from './seattle.js';

export const CITY_STORIES = { newyork: NEWYORK, atlanta: ATLANTA, losangeles: LOSANGELES, lasvegas: LASVEGAS, houston: HOUSTON, chicago: CHICAGO, sanfrancisco: SANFRANCISCO, neworleans: NEWORLEANS, seattle: SEATTLE };

const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6M9 11h5"/></svg>';
const compact = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, y: Number.isFinite(p.y) ? Math.round(p.y * 10) / 10 : undefined, yaw: Number.isFinite(p.yaw) ? +p.yaw.toFixed(3) : 0, water: p.water || undefined } : null);

export class CityStory {
    constructor(game, S) {
        this.game = game;
        this.S = S;
        const M = this.M = game.missions;
        this.ids = S.missions.map((d) => d.id);
        this.resuming = false;
        // ---- the people, the steps
        for (const k of Object.keys(S.cast)) if (!CAST[k]) CAST[k] = S.cast[k];
        if (!STEPS.call) STEPS.call = C1_STEPS.call;
        for (const k of Object.keys(CITY_STEPS)) if (!STEPS[k]) STEPS[k] = CITY_STEPS[k];
        for (const k of Object.keys(S.endings)) ENDINGS[`city_${k}`] = S.endings[k];
        // ---- the missions, and the city's act
        S.missions.forEach((d, n) => M.defs.set(d.id, { county: 0, kind: 'story', ...d, group: 'mission', cityStory: n + 1 }));
        const act = ACTS[0];
        if (act) { act.story = this.ids.slice(); act.name = S.title; act.blurb = S.blurb; }
        this.addMarkers();
        // a checkpoint of the story: kept, and the game saved
        const begin = M.beginStep.bind(M);
        M.beginStep = (i) => {
            begin(i);
            const m = M.current;
            if (!m || !m.def.cityStory || this.resuming || !m.o || !m.o.def.checkpoint) return;
            this.checkpoint(m, i);
        };
        M.on('done', (e) => this.done(e));
        // the screens name the four by the Miami names of their places ("Only Dez takes this job"): in a city they
        // are the city's own. Only what is shown is changed, after it is made; no id and no voice changes.
        const R = game.roster;
        const names = R ? R.chars.map((c) => c.def.short || c.name) : null;
        if (names) {
            const fix = this.fixNames = (t) => (typeof t === 'string' ? t.replace(/\b(Mara|Dez|Lena|Tomas)\b/g, (n) => names[PLAYERS.indexOf(n)] || n) : t);
            const why = M.why.bind(M);
            M.why = (def) => fix(why(def));
            const Sc = M.screens;
            if (Sc && Sc.renderList) { const render = Sc.renderList.bind(Sc); Sc.renderList = () => { render(); const el = document.getElementById('mlistbody'); if (el) { const h = el.innerHTML, f = fix(h); if (f !== h) el.innerHTML = f; } }; }
        }
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.loaded(cont); };
        this.hookPhone();
        injectStyle();
    }
    get st() { const s = this.M.state; if (!s.cs || typeof s.cs !== 'object') s.cs = {}; return s.cs; }

    // ------------------------------------------------------------------ markers on the land and the maps
    addMarkers() {
        const M = this.M;
        if (!M.markers || !M.group) return;
        const ref = M.markers.find((m) => m.def.kind !== 'heist') || M.markers[0];
        const ringGeo = ref ? ref.ring.geometry : new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2);
        const beamGeo = ref ? ref.beam.geometry : new THREE.CylinderGeometry(1, 1, 60, 20, 1, true).translate(0, 30, 0);
        const mat = ref ? ref.ring.material : new THREE.MeshBasicMaterial({ color: 0xff3d9a });
        const beam = ref ? ref.beam.material : mat;
        for (const id of this.ids) {
            if (M.markers.some((m) => m.def.id === id)) continue;
            const ring = new THREE.Mesh(ringGeo, mat); ring.scale.setScalar(2.4);
            const b = new THREE.Mesh(beamGeo, beam); b.scale.set(1.3, 1, 1.3);
            ring.visible = false; b.visible = false;
            M.group.add(ring); M.group.add(b);
            M.markers.push({ def: M.defs.get(id), ring, beam: b, x: 0, z: 0, y: 0, shown: false, r: 2.6 });
        }
        M.refreshMarkers();
    }

    // ------------------------------------------------------------------ the missions' events
    done(e) {
        const g = this.game, M = this.M, def = M.defs.get(e.id);
        if (!def || !def.cityStory) return;
        const s = this.st;
        if (s.resume && s.resume.id === e.id) delete s.resume;
        if (e.id === this.ids[this.ids.length - 1]) {
            const S = this.S, v = M.state.flags[S.endingFlag];
            const key = S.endings[v] ? v : Object.keys(S.endings)[0];
            const end = S.endings[key];
            const first = !s.ending;
            s.ending = key; M.state.ending = `city_${key}`;
            const res = M.lastResult;
            if (res && res.id === e.id) { res.lines = [`Ending: ${end.name}. ${end.text}`, ...(res.lines || [])]; if (M.screens.endShown) M.screens.result(res); }
            if (g.ui && g.ui.big) g.ui.big(end.name.toUpperCase(), 4);
            if (first) M.emit('ending', { key: `city_${key}`, city: CITY, story: S.title, ...end });
        }
        const nx = this.next();
        if (nx && g.phone && g.phone.notify && e.first) g.phone.notify({ from: nx.from, text: nx.text });
        if (g.autosaveSoon) g.autosaveSoon('story');
    }
    loaded(cont) {
        const g = this.game, M = this.M;
        // (a save from before the story has no ending; one with it shows it in the list)
        if (this.st.ending && this.S.endings[this.st.ending]) M.state.ending = `city_${this.st.ending}`;
        const r = cont ? this.resumable() : null;
        if (r && g.ui && g.ui.toast) g.ui.toast(`${r.name}: saved at a checkpoint. Phone, Story: Resume`, { kind: 'mission', key: 'csresume', secs: 6 });
        else if (!cont) { const nx = this.next(); if (nx && g.phone && g.phone.notify) { try { g.phone.notify({ from: nx.from, text: nx.text }); } catch (e) { /* only a message */ } } }
    }

    // ------------------------------------------------------------------ checkpoints, save and resume
    checkpoint(m, i) {
        const g = this.game, P = g.playerPos();
        const pts = {};
        for (const k of Object.keys(m.points)) { const c = compact(m.points[k]); if (c) pts[k] = c; }
        this.st.resume = { id: m.def.id, i, pts, prev: compact(m.prev), pos: { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 }, who: g.who, replay: !!m.replay };
        if (g.autosaveSoon) g.autosaveSoon('story');
    }
    resumable() {
        const r = this.st.resume, M = this.M;
        if (!r || typeof r !== 'object' || !M.defs.get(r.id) || !Number.isInteger(r.i)) return null;
        if (M.isDone(r.id) && !r.replay) return null;
        return { id: r.id, i: r.i, name: M.defs.get(r.id).name };
    }
    resume() {
        const g = this.game, M = this.M, r = this.resumable();
        if (!r) return false;
        const R = this.st.resume;
        if (M.current) M.abort();
        if (g.roster && Number.isInteger(R.who) && R.who !== g.who && R.who >= 0 && R.who < 4) { g.noSwitch = null; try { g.switchCharacter(R.who); } catch (e) { /* stays who it is */ } }
        this.resuming = true;
        let ok = false;
        try {
            ok = M.start(r.id, { force: true, replay: !!R.replay });
            const m = M.current;
            if (ok && m) {
                if (m.o) M.endStep(m.o);
                m.o = null;
                for (const k of Object.keys(R.pts || {})) m.points[k] = { ...R.pts[k] };
                if (R.prev) m.prev = { ...R.prev };
                if (m.giverExtra) m.giverExtra.gone = true;
                if (R.pos && g.mode !== 'drive') g.player.place(R.pos.x, g.world.groundAt(R.pos.x, R.pos.z, 300), R.pos.z, 0);
                M.beginStep(Math.min(r.i, M.stepsOf(m).length - 1));
            }
        } finally { this.resuming = false; }
        if (ok && g.ui && g.ui.toast) g.ui.toast(`${r.name}: back at the checkpoint`, { kind: 'mission', key: 'mission', secs: 3 });
        return ok;
    }
    replay(id) {
        const g = this.game, M = this.M;
        if (!M.isDone(id)) return false;
        if (g.phone && g.phone.isOpen && g.phone.hide) g.phone.hide();
        return M.start(id, { replay: true });
    }

    // ------------------------------------------------------------------ what the phone and the tests ask
    finished() { const k = this.st.ending; return k && this.S.endings[k] ? k : null; }
    missions() {
        const M = this.M, nx = this.next();
        return this.ids.map((id, n) => { const def = M.defs.get(id), why = M.locked(def); return { id, name: def.name, n: n + 1, done: !!M.state.done[id], locked: !!why, why, next: !!(nx && nx.id === id) }; });
    }
    whoName(i) { const R = this.game.roster; return R && R.chars[i] ? R.chars[i].def.short || R.chars[i].name : PLAYERS[i]; }
    next() {
        const M = this.M;
        for (const id of this.ids) {
            if (M.state.done[id]) continue;
            const d = M.defs.get(id);
            return { id, from: CAST[d.giver] ? CAST[d.giver].name : 'Someone', text: `${d.name}${d.who ? ` (for ${d.who.map((i) => this.whoName(i)).join(' or ')})` : ''}. ${d.blurb}` };
        }
        return null;
    }
    way(def) {
        const g = this.game, p = this.M.startOf(def);
        if (!p) return false;
        g.nav.setWaypoint(p.x, p.z, def.name, { quiet: true });
        if (g.ui && g.ui.toast) g.ui.toast(`Route set: *${def.name}*`, { kind: 'nav', key: 'nav', secs: 2.5 });
        return true;
    }
    hookPhone() {
        const g = this.game, ph = g.phone, M = this.M;
        if (!ph || !ph.addApp) return;
        ph.addApp({ id: 'story', name: 'Story', icon: BOOK, open: (s) => this.screen(s), badge: () => (this.resumable() ? 1 : 0) });
        // the people who give the missions: ring one, and they say what they have for whom, and the way is set
        const givers = [...new Set(this.S.missions.map((d) => d.giver))];
        for (const k of givers) {
            const c = CAST[k];
            if (!c || !ph.addContact) continue;
            ph.addContact({ id: k, name: c.name, role: c.role, call: () => {
                const mine = this.S.missions.filter((d) => d.giver === k);
                const d = mine.find((x) => !M.state.done[x.id]);
                let text;
                if (!d) text = c.bye || 'Nothing for you today. You did right by me.';
                else {
                    const def = M.defs.get(d.id), why = M.locked(def);
                    if (why) text = `Not yet. ${why}.`;
                    else { text = `${d.ring || d.blurb}`; M.offer(d.id, c.name); this.way(def); }
                }
                g.ui.subtitle(text, Math.min(8, 2 + text.length * 0.06), c.name);
                ph.said = text;
            } });
        }
    }
    screen(s) {
        const g = this.game, M = this.M, P = g.playerPos(), S = this.S;
        const r = this.resumable();
        const fin = this.finished();
        head(s, fin ? `${S.title}: ended (${S.endings[fin].name})` : S.title);
        line(s, fin ? S.endings[fin].text : S.blurb, 'ph-text');
        if (r) row(s, { title: `Resume: ${r.name}`, sub: 'from the last checkpoint', icon: '>', pick: () => { if (g.phone.isOpen && g.phone.hide) g.phone.hide(); this.resume(); } }).dataset.act = 'resume';
        const nx = this.next();
        if (nx) line(s, `Next: ${nx.text}`);
        for (const c of this.missions()) {
            const def = M.defs.get(c.id), p = M.startOf(def);
            const sub = c.done ? 'done: choose to replay' : c.locked ? c.why : `${c.next ? 'next · ' : ''}${CAST[def.giver] ? CAST[def.giver].name : ''}${def.who ? ` · for ${def.who.map((i) => this.whoName(i)).join(' or ')}` : ''}`;
            const rr = row(s, { title: c.name, sub, right: !c.done && !c.locked && p ? fmtDist(Math.hypot(p.x - P.x, p.z - P.z)) : c.done ? 'replay' : '', icon: String(c.n), off: c.locked && !c.done, pick: () => (c.done ? this.replay(c.id) : this.way(def)) });
            rr.dataset.mission = c.id;
        }
        return null;
    }
}

let styled = false;
function injectStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.textContent = C1_CSS;
    document.head.appendChild(s);
}

// Give a city its story (after the missions and the phone). Miami: nothing.
export function installCityStory(game) {
    if (!CITYMAP || !game.missions) return null;
    const S = CITY_STORIES[CITY];
    if (!S) return null;
    // (in a city the screens name the four by their own names: "for Rosa", not the Miami name in that place)
    const R = game.roster;
    const cs = game.cityStory = new CityStory(game, S);
    if (R) cs.names = R.chars.map((c) => c.def.short || c.name);
    return cs;
}
