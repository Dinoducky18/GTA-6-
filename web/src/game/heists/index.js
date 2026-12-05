// Crew heists: seven big jobs brought by Cyrus Bellwether, each planned on a board in a
// safehouse (approach, crew, getaway car and route), prepared with two or three set-ups
// (scouting photos, the switch car, a keycard or gear), played with two of the four at
// once, and ended with a getaway, a change of cars and the drop. They are heists of the
// missions system (missions/data.js HEISTS, with track: 'crew'); this file adds what they
// need on top of it, as small wrappers round game.missions:
//
//   - the steps of heists/steps.js, the fixer, the rival crew and more hired hands (crew.js)
//   - the places of sites.js (game.heistSites moves them)
//   - free switching between the two characters on the job at the steps marked `free`
//   - progress saved at every checkpoint of a crew job (resumed from there next time)
//   - the bags' weight: slower on foot and in the car while they are carried
//   - the split: the take by the bags carried, less mistakes, less each hand's cut, the rest
//     to the two characters
//   - the phone: Cyrus's messages when a job opens and when a set-up is done, the news
//     after a job (and game.social, if that piece is there)
//   - the planning board (board.js) for crew heists
//
//   game.heists.list()            the crew heists with their state
//   game.heists.plan(id)          a crew heist's plan (approach, roles, crew, getaway, path, photos, planted, gear, stage)

import * as THREE from 'three';
import { STEPS } from '../missions/steps.js';
import { PLAYERS, specialist } from '../missions/cast.js';
import { hash } from '../missions/where.js';
import { HEIST_STEPS } from './steps.js';
import { addCrew, FIXER_TEXTS, HAND_LINES } from './crew.js';
import { CREW_HEISTS, applySites } from './data.js';
import { installBoard } from './board.js';
import { miamify } from '../../data/miami.js';

const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

// ---------------------------------------------------------------------- pooled things to see
// Security cameras on their brackets and the fans of what a guard or a camera sees, made
// once while the game loads and lent out by the steps (a fixed number: nothing is made in
// play); a thumbnail of the view for the board's photos.
class HeistProps {
    constructor(game) {
        this.game = game;
        this.group = new THREE.Group(); this.group.name = 'heists:props';
        game.scene.add(this.group);
        const body = new THREE.BoxGeometry(0.22, 0.2, 0.42).translate(0, 0, 0.12);
        const lens = new THREE.BoxGeometry(0.12, 0.12, 0.06).translate(0, 0, 0.35);
        const arm = new THREE.BoxGeometry(0.06, 0.06, 0.3).translate(0, 0.08, -0.12);
        const mBody = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.3 });
        const mLens = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.3, metalness: 0.6, emissive: 0x801010 });
        this.cams = [];
        for (let i = 0; i < 8; i++) {
            const g = new THREE.Group();
            g.add(new THREE.Mesh(body, mBody), new THREE.Mesh(lens, mLens), new THREE.Mesh(arm, mBody));
            g.visible = false; g.userData.kind = 'cam';
            this.group.add(g); this.cams.push(g);
        }
        // a flat fan on the ground, its point at the watcher: one geometry (unit radius, half
        // angle 0.5), scaled to each watcher's reach and opening
        const fanGeo = new THREE.CircleGeometry(1, 14, Math.PI / 2 - 0.5, 1.0).rotateX(-Math.PI / 2);
        this.fans = [];
        for (let i = 0; i < 12; i++) {
            const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.22, depthWrite: false });
            const f = new THREE.Mesh(fanGeo, mat);
            f.visible = false; f.renderOrder = 2; f.userData.kind = 'fan';
            this.group.add(f); this.fans.push(f);
        }
        // (never hit by a ray: three.js tests hidden meshes too, and the aim and the bullets cast rays into the scene)
        this.group.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        this.thumbs = new Map();      // `${heist}:${k}` -> a small JPEG of the photo (not saved: the board draws an icon after a reload)
        // the programs these use, compiled now and not when the first job shows them
        try { for (const o of [...this.cams, ...this.fans]) o.visible = true; game.renderer.compile(this.group, game.camera); } catch (e) { /* compiled when first drawn */ }
        for (const o of [...this.cams, ...this.fans]) o.visible = false;
    }
    camera(x, y, z, yaw) {
        const c = this.cams.find((o) => !o.visible);
        if (!c) return null;
        c.position.set(x, y, z); c.rotation.set(0.35, yaw, 0); c.visible = true;
        return c;
    }
    aim(c, yaw) { if (c) c.rotation.y = yaw; }
    fan(range, half) {
        const f = this.fans.find((o) => !o.visible);
        if (!f) return null;
        f.scale.set(range * half / 0.5, 1, range); f.userData.range = range;
        f.visible = true;
        return f;
    }
    // (yaw: the way the watcher looks; s: 0 calm, 1 seeing the player)
    place(f, x, y, z, yaw, s) {
        if (!f) return;
        f.position.set(x, y, z); f.rotation.y = yaw;
        f.material.color.setRGB(1, 1 - 0.8 * s, 1 - 0.85 * s);
        f.material.opacity = 0.18 + 0.2 * s;
    }
    free(o) { if (o) o.visible = false; }
    hideAll() { for (const o of [...this.cams, ...this.fans]) o.visible = false; }
    // The view now as a small picture (the frame is drawn once more: the canvas keeps nothing).
    snap() {
        const g = this.game, cv = g.canvas || g.renderer.domElement;
        try {
            if (g.post && !g.post.failed) g.post.render(g.scene, g.camera, g.world.sky.night); else g.renderer.render(g.scene, g.camera);
            const c = this.scratch || (this.scratch = document.createElement('canvas'));
            c.width = 160; c.height = Math.max(1, Math.round(160 * cv.height / Math.max(1, cv.width)));
            c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height);
            return c.toDataURL('image/jpeg', 0.6);
        } catch (e) { return null; }
    }
}

// ---------------------------------------------------------------------- the system
export class Heists {
    constructor(game, M) {
        this.game = game; this.M = M;
        this.ids = CREW_HEISTS.map((h) => h.id);
        this.props = new HeistProps(game);
        M.heistProps = this.props;
        M.crewPlan = (id) => this.plan(id);
        this.msgT = 2;
        this.wrap();
        installBoard(game, M, this);
        M.on('done', (e) => this.onDone(e));
        M.on('failed', () => this.props.hideAll());
    }
    isCrew(def) { if (!def) return false; if (def.track === 'crew') return true; const h = def.heist && this.M.defs.get(def.heist); return !!(h && h.track === 'crew'); }
    def(id) { return CREW_HEISTS.find((h) => h.id === id) || null; }
    list() { return CREW_HEISTS.map((h) => ({ id: h.id, name: h.name, tier: h.tier, done: this.M.isDone(h.id), locked: !!this.M.locked(this.M.defs.get(h.id)), plan: this.plan(h.id) })); }

    // A crew heist's plan: the missions' own (approach, roles, crew, set-ups) and what the
    // crew board adds (getaway car, route, photos, the planted car, gear, the saved stage).
    plan(id) {
        const M = this.M, h = this.def(id);
        const p = M.plan(id);
        if (!h) return p;
        if (!h.getaway.includes(p.getaway)) p.getaway = h.getaway[0];
        if (!h.paths.some((x) => x.id === p.path)) p.path = h.paths[0].id;
        if (!Array.isArray(p.photos)) p.photos = [];
        p.photos = p.photos.filter((x) => x && Number.isFinite(x.x) && Number.isFinite(x.z) && typeof x.what === 'string');
        if (!Array.isArray(p.gear)) p.gear = [];
        if (p.planted && !(Number.isFinite(p.planted.x) && Number.isFinite(p.planted.z))) p.planted = null;
        if (p.stage && !(Number.isInteger(p.stage.i) && p.stage.i > 0)) p.stage = null;
        // the roles of a crew heist: two different people (the board's default puts Tomas inside, Mara at the wheel)
        return p;
    }

    // ------------------------------------------------------------------ the wrappers round game.missions
    wrap() {
        const g = this.game, M = this.M;
        // the steps
        Object.assign(STEPS, HEIST_STEPS);
        // Last Light waits for two of the story's heists, not the crew's
        const locked = M.locked.bind(M);
        M.locked = (def) => {
            const why = locked(def);
            if (why === 'First: two of the heists' || (def && def.id === 'last_light' && !why)) {
                const n = M.defs ? [...M.defs.values()].filter((d) => d.kind === 'heist' && d.track !== 'crew' && M.isDone(d.id)).length : 0;
                return n < 2 ? 'First: two of the heists' : why === 'First: two of the heists' ? null : why;
            }
            return why;
        };
        // a crew set-up knows where its target is from the start (its steps are placed round it)
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            const def = M.defs.get(id);
            const ok = start(id, opts);
            const m = M.current;
            if (!ok || !m || !this.isCrew(def)) return ok;
            if (def.kind === 'setup') {
                const h = M.defs.get(def.heist);
                const t = M.where.resolve(h.target, { points: m.points }, `${h.id}:target`) || (h.target.or && M.where.resolve(h.target.or, { points: m.points }, `${h.id}:target:or`));
                if (t) m.points.target = t;
            } else {
                m.bags = 0; m.mistakes = [];
                const p = this.plan(id);
                // the two on the job have lain low for it: no stars carried into it
                const R = g.roster;
                if (R) for (const i of new Set(Object.values(m.roles || {}))) if (i !== g.who && R.chars[i]) { R.chars[i].wanted = 0; R.chars[i].desc = null; }
                // picked up where the crew left off (a checkpoint of an earlier try, with the same approach)
                if (p.stage && p.stage.approach === m.approach && p.stage.i > 0 && !opts.fresh) {
                    const st = p.stage;
                    if (m.o) M.endStep(m.o);
                    m.o = null;
                    if (m.giverExtra) m.giverExtra.gone = true;
                    m.bags = st.bags || 0; m.loot = st.loot || 0;
                    if (st.out && m.approach === 'quiet') { m.quietOut = true; m.approach = 'escape'; }
                    if (!m.points.target) { const t = M.place(def.target, m, { i: 'target' }, true); if (t) m.points.target = t; }
                    g.ui.toast('Picked up from the last checkpoint', { kind: 'mission', key: 'mission', secs: 3 });
                    M.beginStep(Math.min(st.i, M.stepsOf(m).length - 1));
                }
            }
            return ok;
        };
        // each step of a crew job: free switching where it is marked, and the save at checkpoints
        const begin = M.beginStep.bind(M);
        M.beginStep = (i) => {
            begin(i);
            const m = M.current;
            if (!m || !m.o || !this.isCrew(m.def)) return;
            const d = m.o.def;
            this.nightlife(m);
            if (d.free && m.roles) {
                const pair = [m.roles.inside, m.roles.wheel];
                m.freeSwitch = pair;
                g.noSwitch = null;
                if (g.police && g.police.wanted > 2 && g.crimes) g.crimes.setWanted(2, '', { quiet: true });
                // the other of the two waits where the job needs them
                const other = pair.find((x) => x !== g.who && x !== d.to);
                const at = d.type === 'switch' ? null : m.points.target || m.prev;
                if (other !== undefined && at) M.placeChar(other, at);
            } else m.freeSwitch = null;
            if (d.checkpoint) {
                if (m.def.kind === 'heist') { const p = this.plan(m.def.id); p.stage = { i, approach: m.quietOut ? 'quiet' : m.approach, out: !!m.quietOut, bags: m.bags || 0, loot: Math.round(m.loot || 0) }; }
                g.autosaveSoon('heist');
            }
        };
        // the split of a crew heist
        const payout = M.payout.bind(M);
        M.payout = (m) => (this.isCrew(m.def) ? this.payout(m) : payout(m));
        // switching on a crew job: only between the two on it
        const R = g.roster;
        if (R && R.refusal) {
            const ref = R.refusal.bind(R);
            R.refusal = (i, phone) => {
                const m = M.current;
                if (m && m.freeSwitch && i !== g.who && !m.freeSwitch.includes(i) && !g.noSwitch) return `Only ${PLAYERS[m.freeSwitch[0]]} and ${PLAYERS[m.freeSwitch[1]]} are on this job`;
                return ref(i, phone);
            };
        }
        // a retry from a checkpoint before the getaway is quiet again
        const retry = M.retry.bind(M);
        M.retry = () => {
            const m = M.current;
            if (m && m.quietOut && m.cp && m.cp.i <= M.stepsOf(m).findIndex((x) => x.type === 'getaway')) { m.quietOut = false; m.approach = 'quiet'; }
            return retry();
        };
        // what a mission's end leaves behind
        const cleanup = M.cleanup.bind(M);
        M.cleanup = (silent) => { cleanup(silent); this.props.hideAll(); this.unweigh(); this.unhold(); };
        // the places: a crime place (a bank) is taken only within `reach` of its district
        // (else the nearest bank anywhere would do, however far)
        const W = M.where, resolve = W.resolve.bind(W);
        W.resolve = (rule, ctx, key) => {
            const p = resolve(rule, ctx, key);
            if (p && rule && rule.crime && rule.reach && rule.district) {
                const d = W.districts(rule)[0];
                if (d && Math.hypot(p.x - d.seed[0], p.z - d.seed[1]) > rule.reach) return null;
            }
            return p;
        };
        applySites(g, M);
    }

    // A job whose target is a club (the Sirocco): once the strip's buildings are in, the
    // target moves to the door of the nearest club or bar there (lots tagged as nightlife).
    nightlife(m) {
        const g = this.game, t = m.points.target;
        if (m.def.id !== 'cr_sirocco' || m.nl || !t || t.provisional || !g.world.nightlifeNear) return;
        const P = g.playerPos();
        if (Math.hypot(P.x - t.x, P.z - t.z) > 400) return;
        m.nl = true;
        const list = g.world.nightlifeNear(t.x, t.z, 260, []).filter((n) => n.kind === 'club' || n.kind === 'bar' || !n.kind);
        if (!list.length) return;
        list.sort((a, b) => (a.x - t.x) ** 2 + (a.z - t.z) ** 2 - ((b.x - t.x) ** 2 + (b.z - t.z) ** 2));
        const k = this.M.where.kerb(list[0].x, list[0].z, 'kerb', 120);
        if (k) { Object.assign(t, { x: k.x, z: k.z, y: k.y, yaw: k.yaw, edge: k.edge, t: k.t }); delete t.lot; delete t.lotX; delete t.lotZ; }
    }

    // ------------------------------------------------------------------ the money
    payout(m) {
        const g = this.game, M = this.M, h = m.heist.def, plan = this.plan(h.id);
        const approach = m.quietOut ? 'quiet' : m.approach;
        const base = (h.base[approach] || h.base.quiet) * (m.wentLoud ? 0.85 : 1);
        const total = m.bagsTotal || (h.bags ? h.bags.n : 1);
        const carried = Math.min(total, m.bags || 0);
        const bagK = total ? 0.25 + 0.75 * carried / total : 1;
        const mistakes = (m.mistakes || []).length;
        let take = base * bagK * (1 - 0.05 * mistakes) + (m.loot || 0);
        const lines = [`Take: ${money(take)} (${carried} of ${total} bags${m.wentLoud ? ', it went loud' : ''}${mistakes ? `, ${mistakes} mistake${mistakes > 1 ? 's' : ''}` : ''})`];
        const seed = hash(h.id + Math.round(g.playTime));
        let k = 0, cuts = 0;
        const lost = [];
        for (const role of h.crew) {
            const s = specialist(plan.crew[role]);
            if (!s) continue;
            const risk = (approach === 'loud' ? 0.25 : 0.06) * (1 - s.skill) * (1 + Math.min(1, m.stats.hurt / 100)) * (1 + 0.5 * mistakes);
            const r = M.autoLost !== undefined ? (M.autoLost === role ? 0 : 1) : hash(String(seed + k++));
            if (r < risk) { lost.push(s); take *= 0.88; lines.push(`${s.name} (${role}) was caught on the way out: their bag is gone`); }
        }
        const cutsBy = {};
        for (const role of h.crew) {
            const s = specialist(plan.crew[role]);
            if (!s || lost.includes(s)) continue;
            const c = Math.round(take * s.cut);
            cuts += c; cutsBy[role] = c;
            lines.push(`${s.name}, ${role}: ${Math.round(s.cut * 100)} % = ${money(c)}`);
        }
        const rest = Math.max(0, take - cuts);
        const who = [...new Set(Object.values(m.roles || plan.roles))];
        if (!who.includes(g.who)) who.push(g.who);
        const share = Math.round(rest / who.length);
        const R = g.roster, shares = {};
        for (const i of who) {
            if (i === g.who) g.money += share;
            else if (R && R.chars[i]) R.chars[i].money += share;
            shares[i] = share;
            lines.push(`${PLAYERS[i]}'s share: ${money(share)}`);
        }
        plan.lastTake = Math.round(take);
        plan.lost = lost.map((s) => s.id);
        plan.stage = null;
        plan.split = { take: Math.round(take), cuts: cutsBy, shares, bags: carried, total };
        this.lastSplit = { id: h.id, take: Math.round(take), cuts: cutsBy, shares, rest: Math.round(rest), bags: carried, total, lost: plan.lost, mistakes: m.mistakes || [] };
        // the hands say their piece on the way out
        const d = specialist(plan.crew.driver);
        if (d && !lost.includes(d)) M.say(d.id, (HAND_LINES[d.id] || {}).out || 'Done.', 3);
        return { lines, mine: share, take, lost };
    }

    // ------------------------------------------------------------------ a job or a set-up done
    onDone(e) {
        const g = this.game, M = this.M, def = M.defs.get(e.id);
        if (!def || !this.isCrew(def)) return;
        const ph = g.phone;
        if (def.kind === 'setup') {
            const h = M.defs.get(def.heist);
            const left = M.setupsNeeded(h, this.plan(h.id).approach).filter((s) => !M.isDone(s.id)).length;
            if (ph && ph.notify) ph.notify({ from: 'Cyrus Bellwether', text: left ? `${def.name.split(': ')[1]}: done. It is on the board. ${left} more before ${h.name}.` : `That is everything for ${h.name}. Come to the board when you are ready.`, wp: this.boardAt(h) });
            return;
        }
        if (!e.first && e.first !== undefined) { /* a replay: the news has told it already */ }
        const s = this.lastSplit && this.lastSplit.id === def.id ? this.lastSplit : null;
        const take = s ? s.take : 0;
        const head = miamify(NEWS[def.id]) || `${def.name}: robbery`;      // (round 23: in another city, its names)
        const text = `${head}. Police say the thieves took ${take ? `about ${money(Math.round(take / 10000) * 10000)}` : 'an unknown sum'} and changed cars before vanishing.`;
        if (ph && ph.notify) ph.notify({ from: 'City Newsdesk', text, kind: 'news' });
        this.news(def, text, take);
    }
    // the social piece (another part of the game) gets the story if it is there
    news(def, text, take) {
        const S = this.game.social;
        if (!S) return;
        const post = { kind: 'news', from: 'City Newsdesk', headline: miamify(NEWS[def.id]) || def.name, text, heist: def.id, take };
        try {
            if (typeof S.news === 'function') S.news(post);
            else if (typeof S.report === 'function') S.report(post);
            else if (typeof S.post === 'function') S.post({ user: 'citynewsdesk', kind: 'news', text: `BREAKING: ${post.headline}. ${text}`, likes: 900 });
        } catch (e) { console.warn('heists: social', e); }
    }
    boardAt(h) { const p = this.M.startOf(h); return p ? { x: p.x, z: p.z, label: `${h.name}: the board` } : null; }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game, M = this.M, m = M.current;
        // a race or a shift is not started half way through a crew job (its marker takes E too)
        const A = g.activities;
        if (m && A && A.current && this.isCrew(m.def) && typeof A.endActivity === 'function') { try { A.endActivity('Not now: you are on a job'); } catch (e) { /* their code */ } }
        // the target bank's own hold-up (crime/robbery.js: a gun or a blade at the teller) is
        // off while a crew job is on it: the job is the robbery (place.manual, put back after)
        const tp = m && this.isCrew(m.def) && m.points.target && m.points.target.place;
        if (tp && this.held !== tp) { this.unhold(); this.held = tp; this.heldWas = !!tp.manual; tp.manual = true; }
        else if (!tp && this.held) this.unhold();
        // the bags' weight
        if (m && m.bags > 0 && !m.dropped && this.isCrew(m.def)) this.weigh(m);
        else if (this.weighted || this.slowed) this.unweigh();
        // Cyrus's messages: a job that has opened
        this.msgT -= dt;
        if (this.msgT <= 0) { this.msgT = 3; this.announce(); }
    }
    weigh(m) {
        const g = this.game, kg = m.bags * (m.bagKg || 15);
        const pl = g.player, W = g.weapons;
        const k = Math.max(0.45, 1 - kg / 150);
        const own = W && W.stats ? (W.stats.melee ? 1 : W.stats.move) : 1;
        pl.speedMul = Math.min(own, k);
        this.slowed = true;
        const v = g.mode === 'drive' ? g.vehicle : null;
        if (v !== this.weighted) this.unweighCar();
        if (v && !v.setControls) {
            const kv = Math.max(0.6, 1 - kg / 450);
            v.setControls = (s) => { const c = v.controls; c.throttle = s.throttle * kv; c.brake = s.brake; c.steer = s.steer; c.handbrake = s.handbrake; };
            v.heistWeight = true;
            this.weighted = v;
        }
    }
    unhold() { if (this.held) { this.held.manual = this.heldWas; this.held = null; } }
    unweighCar() { const v = this.weighted; if (v && v.heistWeight) { delete v.setControls; delete v.heistWeight; } this.weighted = null; }
    unweigh() {
        this.unweighCar();
        if (this.slowed) { const W = this.game.weapons; this.game.player.speedMul = W && W.stats ? (W.stats.melee ? 1 : W.stats.move) : 1; this.slowed = false; }
    }
    announce() {
        const g = this.game, M = this.M, st = M.state;
        if (M.current) return;
        for (const h of CREW_HEISTS) {
            const k = `crewmsg:${h.id}`;
            if (st.flags[k] || M.isDone(h.id)) continue;
            const def = M.defs.get(h.id);
            if (M.locked(def)) continue;
            st.flags[k] = 1;
            const wp = this.boardAt(h);
            if (g.phone && g.phone.notify) g.phone.notify({ from: 'Cyrus Bellwether', text: `Heist · ${FIXER_TEXTS[h.id] || h.blurb}`, wp });      // (the kind of job in front: game/crewcall.js labels)
            else g.ui.toast(`Cyrus Bellwether: *${h.name}*`, { kind: 'mission', key: 'offer', secs: 4 });
            if (!st.offered[h.id]) st.offered[h.id] = 'Cyrus Bellwether';
            break;      // one at a time
        }
    }
}

// What the evening news says about each job.
const NEWS = {
    cr_halcyon: 'Masked crew empties the Halcyon Trust vault downtown',
    cr_seaglass: 'Pearls worth a fortune gone from Seaglass & Pearl on the beachfront',
    cr_sirocco: 'Club Sirocco\'s weekend takings stolen from its back office',
    cr_ironside: 'Ironside armoured truck stopped and emptied on the airport highway',
    cr_brisa: 'Guests\' jewels stolen during a party at Villa Brisa on Palm Isles',
    cr_kestrel: 'Gold taken from a container on the Kestrel Dawn at the Seaport',
    cr_reserve: 'The Central Reserve vault robbed: the biggest theft in the city\'s history',
};

export function installHeists(game) {
    const M = game.missions;
    if (!M) return null;
    addCrew();
    const H = new Heists(game, M);
    game.heists = H;
    game.systems.push(H);
    return H;
}
