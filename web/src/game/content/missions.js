// The Content pack's missions (round 31): story chains, side jobs, races, odd jobs and heist set-ups for every city
// and region, as data (missions/<city>.json in the pack, checked by ./validate.js), run by the game's own missions
// system with no change to it, the way the city stories are (story/city/index.js):
//   - the pack's people join the cast (missions/cast.js CAST) under ids that start with cp_
//   - the missions join game.missions.defs as side jobs (kind 'side', pack: true), with their markers; a chain's
//     missions wait for the one before (needs)
//   - the pay is a tier, worked out by ./pay.js from the game's own side jobs (never a sum written in the pack)
//   - the phone: a "Jobs+" app (every chain and job, what is next, the way there, replay), and the people who give
//     them are contacts (ring one: what they have, and the way is set)
//   - the subtitles and voices are the missions' own (missions.say: the speech system, the subtitle with it)
//
//   game.contentMissions.ids          every pack mission id here
//   game.contentMissions.chains()     [{ title, blurb, missions: [{ id, name, done, locked, why }] }]
//   game.contentMissions.next()       the next open mission, or null
import * as THREE from 'three';
import { CAST, PLAYERS } from '../missions/cast.js';
import { rosterLook } from '../humanroster.js';
import { tierPay, tierRep } from './pay.js';
import { row, line, head, dist as fmtDist } from '../phone/kit.js';

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M12 11v4M10 13h4"/></svg>';
const KIND_NAME = { story: 'Story', side: 'Side job', race: 'Race', job: 'Odd job', setup: 'Set-up' };

export class ContentMissions {
    constructor(game, data) {
        this.game = game;
        this.data = data;
        const M = this.M = game.missions;
        // ---- the people (an id of the roster the game lacks in this edition: an office worker instead)
        for (const [k, c] of Object.entries(data.cast)) if (!CAST[k]) CAST[k] = { ...c, roster: rosterLook(c.roster).id ? c.roster : 'office_05' };
        // ---- the chains: each mission of a chain waits for the one before
        const before = new Map();
        for (const ch of data.chains || []) ch.missions.forEach((id, n) => { if (n > 0) before.set(id, ch.missions[n - 1]); });
        this.ids = [];
        for (const d of data.missions) {
            if (M.defs.has(d.id)) continue;
            const needs = [...(d.needs || [])];
            if (before.has(d.id) && !needs.includes(before.get(d.id))) needs.push(before.get(d.id));
            M.defs.set(d.id, { county: 0, ...d, kind: 'side', packKind: d.kind, pack: true, group: 'mission', needs, reward: { money: tierPay(d.reward.tier), rep: d.reward.rep ?? tierRep(d.reward.tier) } });
            this.ids.push(d.id);
        }
        // (a city's one act lists its side jobs: the pack's join them, so the act's screens count them)
        this.addMarkers();
        this.hookPhone();
    }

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

    // ------------------------------------------------------------------ what the phone and the tests ask
    info(id) {
        const M = this.M, def = M.defs.get(id), why = M.locked(def);
        return { id, name: def.name, kind: def.packKind, done: !!M.state.done[id], locked: !!why, why };
    }
    chains() {
        const inChain = new Set();
        const out = (this.data.chains || []).map((c) => { for (const id of c.missions) inChain.add(id); return { title: c.title, blurb: c.blurb || '', missions: c.missions.filter((id) => this.M.defs.get(id)).map((id) => this.info(id)) }; });
        const rest = this.ids.filter((id) => !inChain.has(id));
        if (rest.length) out.push({ title: 'Odd jobs and races', blurb: 'Whenever you like, in any order.', missions: rest.map((id) => this.info(id)) });
        return out;
    }
    next() {
        for (const id of this.ids) { const i = this.info(id); if (!i.done && !i.locked) { const d = this.M.defs.get(id); return { id, from: CAST[d.giver] ? CAST[d.giver].name : 'Someone', text: `${d.name}. ${d.blurb || ''}` }; } }
        return null;
    }
    whoName(i) { const R = this.game.roster; return R && R.chars[i] ? R.chars[i].def.short || R.chars[i].name : PLAYERS[i]; }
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
        ph.addApp({ id: 'contentjobs', name: 'Jobs+', icon: ICON, open: (s) => this.screen(s) });
        const givers = [...new Set(this.data.missions.map((d) => d.giver))];
        for (const k of givers) {
            const c = CAST[k];
            if (!c || !ph.addContact) continue;
            ph.addContact({ id: k, name: c.name, role: c.role, call: () => {
                const d = this.data.missions.filter((x) => x.giver === k).find((x) => !M.state.done[x.id] && !M.locked(M.defs.get(x.id)));
                let text;
                if (!d) text = c.bye || 'Nothing for you right now. I will call.';
                else { text = d.ring || d.blurb; M.offer(d.id, c.name); this.way(M.defs.get(d.id)); }
                g.ui.subtitle(text, Math.min(8, 2 + text.length * 0.06), c.name);
                ph.said = text;
            } });
        }
    }
    screen(s) {
        const g = this.game, M = this.M, P = g.playerPos();
        head(s, 'Jobs+');
        line(s, 'Stories, side jobs and races from the Content pack.', 'ph-text');
        for (const ch of this.chains()) {
            line(s, ch.title, 'ph-head');
            ch.missions.forEach((c, n) => {
                const def = M.defs.get(c.id), p = M.startOf(def);
                const sub = c.done ? 'done: choose to replay' : c.locked ? c.why : `${KIND_NAME[c.kind] || 'Job'} · ${CAST[def.giver] ? CAST[def.giver].name : ''}${def.who ? ` · for ${def.who.map((i) => this.whoName(i)).join(' or ')}` : ''}`;
                const r = row(s, { title: c.name, sub, right: !c.done && !c.locked && p ? fmtDist(Math.hypot(p.x - P.x, p.z - P.z)) : c.done ? 'replay' : '', icon: String(n + 1), off: c.locked && !c.done,
                    pick: () => { if (c.done) { if (g.phone.isOpen && g.phone.hide) g.phone.hide(); M.start(c.id, { replay: true }); } else this.way(def); } });
                r.dataset.mission = c.id;
            });
        }
        return null;
    }
}
