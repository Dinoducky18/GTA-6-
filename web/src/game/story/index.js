// Wave C, piece 1: the chapters after "Last Light" and the final heist, put into the
// missions system (game.story). Nothing of the missions' own code is changed: this adds
//   - the people of the new chapters to the cast (missions/cast.js CAST)
//   - the step kinds call, slowmo, heli, ending (story/steps_c1.js) to missions/steps.js STEPS
//   - Acts 5 and 6 (story/chapters_c1.js) to missions/campaign.js ACTS, and their endings
//   - the missions themselves to game.missions.defs, with their markers
//   - a chapter opens once the crew heist before it is done; the final heist once a prep
//     job has opened a way in, and starting it opens its board (finale/board.js)
//   - a save at every checkpoint of a chapter, and game.story.resume() to carry on from it
//     after a load (the phone's Story app offers it)
//   - the phone's Story app: the chapters, what is next, resume, and replay of any mission done
//
//   game.story.chapters()     [{ id, name, chapter, done, locked, why, next }]
//   game.story.resume()       start the saved chapter again from its checkpoint
//   game.story.resumable()    the saved checkpoint { id, i, name } or null
//   game.story.replay(id)     play a mission that is done again
// Saved inside the missions' save (state.c1), so it needs no save field of its own.

import * as THREE from 'three';
import { CAST, PLAYERS } from '../missions/cast.js';
import { STEPS } from '../missions/steps.js';
import { ACTS, ENDINGS } from '../missions/campaign.js';
import { C1_CAST, C1_ACTS, CHAPTERS, PREP, FINALE, CHAPTER_HEIST, C1_ENDINGS, C1_IDS, RESERVE } from './chapters_c1.js';
import { C1_STEPS, C1_CSS } from './steps_c1.js';
import { installFinale, PLANS } from '../finale/index.js';
import { row, line, head, dist as fmtDist } from '../phone/kit.js';

const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6M9 11h5"/></svg>';
const compact = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, y: Number.isFinite(p.y) ? Math.round(p.y * 10) / 10 : undefined, yaw: Number.isFinite(p.yaw) ? +p.yaw.toFixed(3) : 0, water: p.water || undefined } : null);

export class Story {
    constructor(game) {
        this.game = game;
        const M = this.M = game.missions;
        this.resuming = false;
        // ---- the cast, the steps, the acts, the endings
        for (const k of Object.keys(C1_CAST)) if (!CAST[k]) CAST[k] = C1_CAST[k];
        for (const k of Object.keys(C1_STEPS)) if (!STEPS[k]) STEPS[k] = C1_STEPS[k];
        for (const a of C1_ACTS) if (!ACTS.some((x) => x.n === a.n)) ACTS.push(a);
        for (const k of Object.keys(C1_ENDINGS)) ENDINGS[`c1_${k}`] = C1_ENDINGS[k];
        // ---- the missions
        for (const d of [...CHAPTERS, ...PREP, FINALE]) {
            const def = { ...d, group: 'mission', c1: true };
            if (CHAPTER_HEIST[d.id]) def.needs = [...(d.needs || []), CHAPTER_HEIST[d.id]];
            M.defs.set(d.id, def);
        }
        this.addMarkers();
        this.finale = installFinale(game);
        // ---- the rules the missions do not know
        const locked = M.locked.bind(M);
        M.locked = (def) => {
            const r = locked(def);
            if (r || !def) return r;
            if (def.id === FINALE.id && !PLANS.some((p) => M.isDone(p.prep))) return 'First: a prep job (each opens a way in)';
            return null;
        };
        // the final heist starts from its board (the marker, the list, the phone)
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            if (id === FINALE.id && !opts.board) {
                if (!opts.force) { if (this.finale) this.finale.board(); return false; }
                const f = M.state.flags, p = this.finale ? this.finale.plan : {};
                f.fplan = p.plan || f.fplan || 'tunnel'; f.fesc = p.esc || f.fesc || 'car';
            }
            return start(id, opts);
        };
        // a checkpoint of a chapter: kept, and the game saved
        const begin = M.beginStep.bind(M);
        M.beginStep = (i) => {
            begin(i);
            const m = M.current;
            if (!m || !m.def.c1 || this.resuming || !m.o || !m.o.def.checkpoint) return;
            this.checkpoint(m, i);
        };
        M.on('started', (e) => this.started(e));
        M.on('done', (e) => this.done(e));
        // a new game or a loaded one: say if a chapter can be carried on
        const onStart = game.onStart;
        game.onStart = (cont) => { if (onStart) onStart(cont); this.loaded(cont); };
        // the missions' list: the story's state while Acts 5 and 6 are under way
        const S = M.screens;
        if (S && S.renderList) {
            const render = S.renderList.bind(S);
            S.renderList = () => {
                const st = M.state, e = st.ending;
                if (e && !String(e).startsWith('c1_') && M.isDone('last_light')) st.ending = null;
                try { render(); } finally { st.ending = e; }
            };
        }
        this.hookPhone();
        injectStyle();
    }
    get st() { const s = this.M.state; if (!s.c1 || typeof s.c1 !== 'object') s.c1 = {}; return s.c1; }

    // ------------------------------------------------------------------ markers on the land and the maps
    addMarkers() {
        const M = this.M;
        if (!M.markers || !M.group) return;
        const ref = M.markers.find((m) => m.def.kind === 'story') || M.markers[0];
        const ringGeo = ref ? ref.ring.geometry : new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2);
        const beamGeo = ref ? ref.beam.geometry : new THREE.CylinderGeometry(1, 1, 60, 20, 1, true).translate(0, 30, 0);
        const mat = ref ? ref.ring.material : new THREE.MeshBasicMaterial({ color: 0xff3d9a });
        const beam = ref ? ref.beam.material : mat;
        for (const id of C1_IDS) {
            if (M.markers.some((m) => m.def.id === id)) continue;
            const d = M.defs.get(id);
            const ring = new THREE.Mesh(ringGeo, mat); ring.scale.setScalar(2.4);
            const b = new THREE.Mesh(beamGeo, beam); b.scale.set(1.3, 1, 1.3);
            ring.visible = false; b.visible = false;
            M.group.add(ring); M.group.add(b);
            M.markers.push({ def: d, ring, beam: b, x: 0, z: 0, y: 0, shown: false, r: 2.6 });
        }
        M.refreshMarkers();
    }

    // ------------------------------------------------------------------ the missions' events
    started(e) {
        const g = this.game, M = this.M, m = M.current, def = m && m.def;
        if (!def || !def.c1) return;
        // the final heist's vault: a point the steps go back to (stage 2, the escape's start)
        if (def.id === FINALE.id) {
            const t = M.place(def.target || RESERVE, m, { i: 'target' }, true);
            m.points.target = t || m.points.start;
        }
        // Tomas comes back (after the "Last Light" ending: he was not lost after all)
        if (def.id === 'c1_marked' && Array.isArray(M.state.lost) && M.state.lost.includes(3)) M.state.flags.c1_tomas = 'back';
        if (def.tip && g.ui && g.ui.toast) g.ui.toast(`Tip: ${def.tip}`, { kind: 'mission', key: 'c1tip', secs: 6 });
    }
    done(e) {
        const g = this.game, M = this.M, def = M.defs.get(e.id);
        if (!def || !def.c1) return;
        const s = this.st;
        if (s.resume && s.resume.id === e.id) delete s.resume;
        if (e.id === 'c1_marked' && M.state.flags.c1_tomas === 'back') M.state.lost = null;
        if (e.id === FINALE.id && this.finale) {
            const r = this.finale.reward(e);
            const res = M.lastResult;
            if (res && res.id === e.id) { const home = this.st.home; res.lines = [...(res.lines || []).map((l) => (home && /^A property is (yours|waiting for you): home$/.test(l) ? `A home is yours: ${home}` : l)), ...r.lines]; if (M.screens.endShown) M.screens.result(res); }
            if (g.ui && g.ui.big) g.ui.big(r.end.name.toUpperCase(), 4);
            M.emit('ending', { key: `c1_${r.end.key}`, ...r.end });
        }
        // what is next, on the phone
        const nx = this.next();
        if (nx && g.phone && g.phone.notify && e.first) g.phone.notify({ from: nx.from, text: nx.text });
        if (g.autosaveSoon) g.autosaveSoon('chapter');
    }
    loaded(cont) {
        const r = cont ? this.resumable() : null;
        if (r && this.game.ui && this.game.ui.toast) this.game.ui.toast(`${r.name}: saved at a checkpoint. Phone, Story: Resume`, { kind: 'mission', key: 'c1resume', secs: 6 });
    }

    // ------------------------------------------------------------------ checkpoints, save and resume
    checkpoint(m, i) {
        const g = this.game, P = g.playerPos();
        const pts = {};
        for (const k of Object.keys(m.points)) { const c = compact(m.points[k]); if (c) pts[k] = c; }
        this.st.resume = { id: m.def.id, i, pts, prev: compact(m.prev), pos: { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 }, who: g.who, replay: !!m.replay, at: Math.round(g.playTime || 0) };
        if (g.autosaveSoon) g.autosaveSoon('chapter');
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
            ok = M.start(r.id, { force: true, board: true, replay: !!R.replay });
            const m = M.current;
            if (ok && m) {
                if (m.o) M.endStep(m.o);
                m.o = null;
                for (const k of Object.keys(R.pts || {})) m.points[k] = { ...R.pts[k] };
                if (R.prev) m.prev = { ...R.prev };
                if (m.giverExtra) m.giverExtra.gone = true;
                if (R.pos && g.mode !== 'drive') g.player.place(R.pos.x, g.world.groundAt(R.pos.x, R.pos.z, 300), R.pos.z, 0);
                const steps = M.stepsOf(m);
                M.beginStep(Math.min(r.i, steps.length - 1));
            }
        } finally { this.resuming = false; }
        if (ok && g.ui && g.ui.toast) g.ui.toast(`${r.name}: back at the checkpoint`, { kind: 'mission', key: 'mission', secs: 3 });
        return ok;
    }
    replay(id) {
        const g = this.game, M = this.M;
        if (!M.isDone(id)) return false;
        if (g.phone && g.phone.isOpen && g.phone.hide) g.phone.hide();
        if (id === FINALE.id) { if (this.finale) this.finale.board(); return true; }
        return M.start(id, { replay: true });
    }

    // ------------------------------------------------------------------ what the phone shows
    chapters() {
        const M = this.M, nx = this.next();
        return [...CHAPTERS, ...PREP, FINALE].map((d) => {
            const def = M.defs.get(d.id), why = M.locked(def);
            return { id: d.id, name: d.name, chapter: d.chapter || null, kind: d.finale ? 'finale' : d.chapter ? 'chapter' : 'prep', done: M.isDone(d.id), locked: !!why, why, next: !!(nx && nx.id === d.id) };
        });
    }
    // The next thing to do in the story: a chapter, the crew heist before it, a prep job, the board.
    next() {
        const M = this.M;
        if (!M.isDone('last_light')) return { id: 'last_light', from: 'Hester Quill', text: 'The story so far ends at the port: Last Light (Act 4) comes first.' };
        for (const d of CHAPTERS) {
            if (M.isDone(d.id)) continue;
            const h = CHAPTER_HEIST[d.id];
            if (h && !M.isDone(h)) { const hd = M.defs.get(h); return { id: h, from: 'Your crew', text: `Next: the crew heist ${hd ? hd.name.replace('The Four: ', '') : h} (call the crew in from the Crew app). ${d.name} follows it.` }; }
            return { id: d.id, from: CAST[d.giver] ? CAST[d.giver].name : 'Someone', text: `Next: ${d.name}. ${d.blurb}` };
        }
        if (!M.isDone(FINALE.id)) {
            if (!PLANS.some((p) => M.isDone(p.prep))) return { id: 'fp_tunnel', from: 'Ines Achterberg', text: 'Prep jobs are open: each one opens a way into the Meridian Reserve. Do at least one, then come to the board.' };
            return { id: FINALE.id, from: 'Ines Achterberg', text: 'The board is ready at the laundrette: choose the plan and do the Meridian Job.' };
        }
        return null;
    }
    hookPhone() {
        const g = this.game, ph = g.phone;
        if (!ph || !ph.addApp) return;
        ph.addApp({ id: 'story', name: 'Story', icon: BOOK, open: (s) => this.screen(s), badge: () => (this.resumable() ? 1 : 0) });
    }
    screen(s) {
        const g = this.game, M = this.M, P = g.playerPos();
        const r = this.resumable();
        const fin = this.st.ending ? C1_ENDINGS[this.st.ending] : null;
        head(s, fin ? `The story: ended (${fin.name})` : 'The story: Afterlight');
        if (r) row(s, { title: `Resume: ${r.name}`, sub: 'from the last checkpoint', icon: '>', pick: () => { if (ph(g)) g.phone.hide(); this.resume(); } }).dataset.act = 'resume';
        const nx = this.next();
        if (nx) line(s, nx.text);
        const way = (def) => {
            const p = M.startOf(def);
            if (!p) return;
            g.nav.setWaypoint(p.x, p.z, def.name, { quiet: true });
            if (g.ui && g.ui.toast) g.ui.toast(`Route set: *${def.name}*`, { kind: 'nav', key: 'nav', secs: 2.5 });
        };
        for (const c of this.chapters()) {
            if (c.kind === 'prep' && c.locked && !c.done) continue;
            const def = M.defs.get(c.id), p = M.startOf(def);
            const sub = c.done ? 'done: choose to replay' : c.locked ? c.why : `${c.next ? 'next · ' : ''}${CAST[def.giver] ? CAST[def.giver].name : ''}${def.who ? ` · for ${def.who.map((i) => PLAYERS[i]).join(' or ')}` : ''}`;
            const rr = row(s, { title: c.name, sub, right: !c.done && !c.locked && p ? fmtDist(Math.hypot(p.x - P.x, p.z - P.z)) : c.done ? 'replay' : '', icon: c.kind === 'finale' ? '$' : c.kind === 'prep' ? 'P' : String(c.chapter), off: c.locked && !c.done,
                pick: () => (c.done ? this.replay(c.id) : way(def)) });
            rr.dataset.mission = c.id;
        }
        // every other mission that is done can be replayed from here too
        const done = M.list().filter((d) => d.done && !C1_IDS.includes(d.id) && (d.kind === 'story' || d.kind === 'side' || d.kind === 'setup'));
        if (done.length) {
            head(s, 'Replay a mission');
            for (const d of done) row(s, { title: d.name, sub: `${d.kind === 'story' ? 'Story' : d.kind === 'setup' ? 'Set-up' : 'Side job'} · ${d.giver}`, right: 'replay', pick: () => this.replay(d.id) }).dataset.mission = d.id;
        }
        return null;
    }
}
const ph = (g) => g.phone && g.phone.isOpen && g.phone.hide;

let styled = false;
function injectStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.textContent = C1_CSS;
    document.head.appendChild(s);
}

export function installStory(game) {
    if (!game.missions) return null;
    const S = new Story(game);
    game.story = S;
    return S;
}
