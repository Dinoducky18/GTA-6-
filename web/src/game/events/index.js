// Street events: things that happen round the player without a mission (game.street).
//
// The director: every couple of seconds, if the setting allows it, nothing else is going on
// (no mission, heist, race, job, phone call, cut-scene, burglary, wanted level, building
// interior) and the gap since the last event has passed, it picks an event that fits the
// place (downtown city, the Miami quarter, the suburbs, the Keys, the Everglades, the rural
// county), the hour, the weather and whether the player is on foot or driving, and starts it
// 25 to 110 m away, where it can be seen: a blip on the maps, a short line on screen. At most
// one at a time (two with "Many"). Each event offers a choice (E or G, or simply walking or
// driving away) and ends with an outcome that pays, costs or changes the player's reputation.
// The events themselves are in kinds.js, the lines in lines.js.
//
// Reputation (-100 to 100, saved in game.progress.street): Hero from 25, Feared from -25,
// Neutral between. It changes what people do and say (thanks or flight), the shops (a hero
// gets a tenth back, a feared player a twentieth), the police (a hero is let off a speeding
// or car-theft report half the time; a feared player's car theft is reported even with no
// witness), the gangs (they back off from a feared player, gang up on a hero) and the feed
// (the town posts about what the player did). Shown in the phone's Street app, the Stats
// app and the pause screen.
//
//   game.street.force(kind)      start an event of that kind now, here (tests); the event or null
//   game.street.active           the events running
//   game.street.rep / .tier / .label()
//   game.street.addRep(d, why)
//   game.street.busy()           null, or why nothing may start now
//   game.street.cost             script time: { frames, ms, max, activeFrames, activeMs }
//
// Cost: with nothing running, update() is a timer; the choice is made once every two seconds
// at most. An event updates a handful of people and cars it made, nothing else.

import { DISTRICTS } from '../../world/plan.js';
import { inMiami } from '../../world/miami/consts.js';
import { weatherOf } from '../dialogue_ctx.js';
import { prebuild } from '../../vehicles/carprebuild.js';
import { KINDS, DEFS } from './kinds.js';
import { LINES, POSTS, HANDLES, pick, fill } from './lines.js';

// the setting: the gap between events, how many at once, the chance at each look
export const LEVELS = {
    off: { gap: Infinity, cap: 0, chance: 0, first: Infinity },
    few: { gap: 300, cap: 1, chance: 0.25, first: 300 },
    normal: { gap: 140, cap: 1, chance: 0.4, first: 150 },
    many: { gap: 55, cap: 2, chance: 0.6, first: 60 },
};
export const TIERS = { hero: 'Hero', neutral: 'Neutral', feared: 'Feared' };
const HERO = 25, FEARED = -25;
const FAR = 380;              // an event not taken up is dropped this far from the player

// The kind of place a spot is, as the events read it.
export function zoneOf(game, x, z) {
    if (inMiami(x, z)) return 'miami';
    let d = null;
    try { d = DISTRICTS[game.world.plan.districtNear(x, z)]; } catch (e) { d = null; }
    if (!d) return 'county';
    if (d.keys || d.county === 3) return 'keys';
    if (d.swamp) return 'glades';
    if (d.county === 0) return 'downtown';
    if (d.county === 1) return 'suburbs';
    return 'county';
}

export function installStreetEvents(game) {
    if (game.street || !game.jobs || !game.activities) return game.street || null;
    const S = game.street = new StreetEvents(game);
    game.systems.push(S);
    return S;
}

export class StreetEvents {
    constructor(game) {
        this.game = game;
        this.perfName = 'street events';
        this.active = [];
        this.history = [];            // the last outcomes (tests, the phone): { kind, result, rep }
        this.lookT = 3; this.gapUntil = 0; this.started = false;
        this.coolKind = {};           // kind -> realTime before which it is not picked again
        this.chatT = 20;
        this.cost = { frames: 0, ms: 0, max: 0, activeFrames: 0, activeMs: 0, activeMax: 0 };
        if (game.settings.streetEvents === undefined || !LEVELS[game.settings.streetEvents]) game.settings.streetEvents = 'normal';
        // the cars the events use, grown in the worker now and not when one is needed
        for (const k of ['saloon', 'hatch', 'muscle', 'mustang', 'boxtruck', 'ambulance', 'police']) { try { prebuild.want(k, 2); } catch (e) { /* grown on the road instead */ } }
        this.hookSettings();
        this.hookMap();
        this.hookShops();
        this.hookPolice();
        this.hookPause();
        this.hookPhone();
        const on = game.onStart;
        game.onStart = (cont) => { if (on) on(cont); this.started = true; this.clear(); this.gapUntil = game.realTime + this.level.first; };
    }

    // ------------------------------------------------------------------ what is kept
    get st() {
        const p = this.game.progress;
        let s = p.street;
        if (!s || typeof s !== 'object' || Array.isArray(s)) s = p.street = {};
        if (!Number.isFinite(s.rep)) s.rep = 0;
        s.rep = Math.max(-100, Math.min(100, s.rep));
        for (const k of ['helped', 'harmed', 'ignored']) if (!Number.isFinite(s[k])) s[k] = 0;
        if (!s.done || typeof s.done !== 'object' || Array.isArray(s.done)) s.done = {};
        if (!Array.isArray(s.log)) s.log = [];
        s.log = s.log.filter((e) => e && typeof e.t === 'string').slice(0, 12);
        return s;
    }
    get rep() { return this.st.rep; }
    get tier() { const r = this.rep; return r >= HERO ? 'hero' : r <= FEARED ? 'feared' : 'neutral'; }
    label() { return `${TIERS[this.tier]} (${this.rep > 0 ? '+' : ''}${Math.round(this.rep)})`; }
    addRep(d, why = '') {
        if (!d) return;
        const g = this.game, s = this.st, before = this.tier;
        s.rep = Math.max(-100, Math.min(100, s.rep + d));
        if (why) { s.log.unshift({ t: String(why).slice(0, 80), d: Math.round(d), h: +(g.hour || 0).toFixed(2) }); if (s.log.length > 12) s.log.length = 12; }
        const after = this.tier;
        if (g.ui && g.ui.toast) g.ui.toast(`Reputation ${d > 0 ? '+' : ''}${Math.round(d)}: *${TIERS[after]}*`, { kind: d > 0 ? 'good' : 'bad', icon: 'star', key: 'street-rep' });
        if (after !== before) {
            const text = after === 'hero' ? 'People are talking about you: the neighbourhood thinks you are one of the good ones. Shops knock a tenth off, the police go easier on small things.'
                : after === 'feared' ? 'Word is out: people cross the street when they see you. Shopkeepers are nervous, gangs keep their distance, the police watch you closely.'
                    : 'Your name is back to nobody in particular.';
            if (g.ui) g.ui.big(after === 'hero' ? 'HERO' : after === 'feared' ? 'FEARED' : 'NEUTRAL', 2.5);
            if (g.phone && g.phone.notify) { try { g.phone.notify({ from: 'Street', text }); } catch (e) { /* no phone */ } }
        }
    }
    get level() { return LEVELS[this.game.settings.streetEvents] || LEVELS.normal; }

    // ------------------------------------------------------------------ may one start?
    busy() {
        const g = this.game;
        if (g.state !== 'playing') return 'not playing';
        if (g.missions && g.missions.current) return 'mission';
        if (g.noSwitch) return 'mission';
        if (g.activities && g.activities.current) return 'activity';
        if (g.sidelife && g.sidelife.cur) return 'activity';
        if (g.phone && (g.phone.callT > 0 || (g.phone.svc && (g.phone.svc.riding || g.phone.svc.cab)))) return 'phone';      // (a call, or a cab booked on the phone)
        const C = g.crimes;
        if (C && ((C.busy && C.busy()) || C.freeze || (C.burglary && C.burglary.inside))) return 'crime';
        if (g.range && g.range.active) return 'range';
        if (g.interiors && g.interiors.inside) return 'inside';
        if (g.weapons && (g.weapons.down || g.weapons.health <= 0)) return 'down';
        if (g.police && g.police.wanted > 0) return 'wanted';
        if (g.people && g.people.seq && g.people.seq.active) return 'car door';
        return null;
    }
    // (what ends an event that is running: a mission, a race or a job starting, a cab ride from the phone, a new game)
    blocking() {
        const g = this.game;
        return g.state === 'playing' && ((g.missions && g.missions.current) || g.noSwitch || (g.activities && g.activities.current) || (g.range && g.range.active) || (g.phone && g.phone.svc && (g.phone.svc.riding || g.phone.svc.cab)));
    }
    // the player's situation, as the events' table reads it
    situation() {
        const g = this.game, P = g.playerPos(), v = g.mode === 'drive' ? g.vehicle : null;
        const mode = !v ? 'foot' : v.type === 'car' ? 'car' : v.type === 'boat' ? 'boat' : v.type === 'bike' ? 'bike' : 'other';
        const h = g.hour;
        return { P, mode, zone: zoneOf(g, P.x, P.z), night: h >= 20 || h < 5, day: h >= 7 && h < 19, weather: weatherOf(g), speed: v ? v.speed : 0 };
    }
    weightOf(def, sit) {
        if (!def.zones.includes(sit.zone) || !def.modes.includes(sit.mode)) return 0;
        let w = def.w;
        if (def.night) w *= sit.night ? def.night : 1;
        if (def.day) w *= sit.day ? def.day : 0.35;
        if (sit.weather === 'rain' || sit.weather === 'storm') w *= def.rain ?? 0.6;
        if (sit.weather === 'fog') w *= def.fog ?? 1;
        if (def.maxSpeed && sit.speed > def.maxSpeed) return 0;
        // (a feared player meets fewer people asking for help, more trouble)
        const t = this.tier;
        if (t === 'feared' && def.help) w *= 0.6;
        if (t === 'hero' && def.trouble) w *= 1.2;
        return w;
    }
    // Pick and start one (true if one started).
    tryStart() {
        const g = this.game, sit = this.situation(), now = g.realTime;
        const cand = [];
        let sum = 0;
        for (const k in DEFS) {
            if ((this.coolKind[k] || 0) > now || this.active.some((e) => e.kind === k)) continue;
            const w = this.weightOf(DEFS[k], sit);
            if (w > 0) { cand.push([k, w]); sum += w; }
        }
        for (let tries = 0; tries < 3 && cand.length; tries++) {
            let r = Math.random() * sum, i = 0;
            for (; i < cand.length - 1; i++) { r -= cand[i][1]; if (r <= 0) break; }
            const [k, w] = cand[i];
            cand.splice(i, 1); sum -= w;
            if (this.begin(k, sit)) return true;
            this.coolKind[k] = now + 20;
        }
        return false;
    }
    begin(kind, sit = this.situation()) {
        const K = KINDS[kind];
        if (!K) return null;
        const ev = new K(this, kind, DEFS[kind], sit);
        let ok = false;
        try { ok = ev.begin(); } catch (e) { console.warn('street event', kind, e); ok = false; }
        if (!ok) { this.lastWhy = `${kind}: ${ev.why || 'no room here'}`; try { ev.cleanup(); } catch (e) { /* nothing made */ } return null; }
        this.active.push(ev);
        this.coolKind[kind] = this.game.realTime + 240;
        const g = this.game;
        g.ui.message(ev.intro || DEFS[kind].title, 5);
        if (g.ui.toast) g.ui.toast(`${DEFS[kind].title}: ${DEFS[kind].blurb}`, { kind: 'mission', icon: 'warn', key: 'street-start', secs: 5 });
        // (a feared player: the people round it scatter)
        if (this.tier === 'feared' && g.peds && ev.x !== undefined) g.peds.forNear(ev.x, ev.z, 14, (p) => { if (!p.mission && !p.fair) g.peds.flee(p, g.playerPos().x, g.playerPos().z, 5); });
        return ev;
    }
    // Start an event of this kind now, near the player (tests and the debug key): the event, or null.
    force(kind) {
        if (this.active.length >= 2) this.clear();
        return this.begin(kind);
    }

    // ------------------------------------------------------------------ an event is over
    finish(ev, result, o = {}) {
        const g = this.game, i = this.active.indexOf(ev);
        if (i < 0) return;
        this.active.splice(i, 1);
        const s = this.st;
        if (result !== 'aborted') {
            s.done[ev.kind] = (s.done[ev.kind] || 0) + 1;
            if (o.side === 'good') s.helped++; else if (o.side === 'bad') s.harmed++; else if (result === 'ignored') s.ignored++;
        }
        if (o.pay) { g.money += Math.round(o.pay); if (g.audio && g.audio.cash) { try { g.audio.cash(); } catch (e) { /* no sound */ } } }
        if (o.cost) g.money = Math.max(0, g.money - Math.round(o.cost));
        if (o.rep) this.addRep(o.rep, o.why || `${DEFS[ev.kind].title.toLowerCase()}: ${result}`);
        if (o.big) g.ui.big(o.big, 2.5);
        if (o.msg) g.ui.message(o.pay ? `${o.msg}: +$${Math.round(o.pay)}` : o.cost ? `${o.msg}: -$${Math.round(o.cost)}` : o.msg, 5);
        if (o.post && result !== 'aborted') this.post(o.post, ev, o.postText);
        try { ev.cleanup(); } catch (e) { console.warn('street event cleanup', e); }
        this.history.push({ kind: ev.kind, result, rep: o.rep || 0, side: o.side || '' });
        if (this.history.length > 40) this.history.shift();
        this.gapUntil = g.realTime + (result === 'aborted' ? 30 : this.level.gap);
    }
    clear() { for (const ev of this.active.slice()) this.finish(ev, 'aborted'); }
    post(kind, ev, text) {
        const g = this.game, SO = g.social;
        if (!SO || !SO.post) return;
        if (kind === 'ignored' && Math.random() > 0.5) return;
        const place = g.world.districtName(ev.x ?? g.playerPos().x, ev.z ?? g.playerPos().z);
        try { SO.post({ user: pick(HANDLES), text: fill(text || pick(POSTS[kind] || POSTS.good), { place }), kind: 'town', topic: 'street' }); } catch (e) { /* the feed's own business */ }
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game, t0 = performance.now();
        const n = this.active.length;
        if (n) this.run(dt);
        else if (g.state === 'playing' && this.started) {
            this.lookT -= dt;
            if (this.lookT <= 0) {
                this.lookT = 2;
                const L = this.level;
                if (L.cap > this.active.length && g.realTime >= this.gapUntil && !this.busy() && Math.random() < L.chance) this.tryStart();
            }
        }
        this.chatter(dt);
        const ms = performance.now() - t0, C = this.cost;
        C.frames++; C.ms += ms; if (ms > C.max) C.max = ms;
        if (n) { C.activeFrames++; C.activeMs += ms; if (ms > C.activeMax) C.activeMax = ms; }
    }
    run(dt) {
        const g = this.game, P = g.playerPos();
        // (a second one may join while the first runs, with "Many")
        if (this.active.length < this.level.cap && g.realTime >= this.gapUntil) {
            this.lookT -= dt;
            if (this.lookT <= 0) { this.lookT = 2; if (!this.busy() && Math.random() < this.level.chance * 0.5) this.tryStart(); }
        }
        if (this.blocking()) { this.clear(); return; }
        let hinted = false;
        for (const ev of this.active.slice()) {
            ev.t += dt;
            const d = Math.hypot(P.x - ev.x, P.z - ev.z);
            ev.dist = d;
            // not taken up and left behind: nothing more is done for it
            if (ev.state === 'offer' && (d > FAR || ev.t > ev.limit)) { ev.ignore(); if (this.active.includes(ev)) this.finish(ev, 'ignored', { post: 'ignored', rep: ev.ignoreRep || 0, why: ev.ignoreWhy }); continue; }
            try { ev.step(dt); } catch (e) { console.warn('street event', ev.kind, e); this.finish(ev, 'aborted'); continue; }
            if (!this.active.includes(ev)) continue;
            // the choice, while near enough
            if (ev.state === 'offer' && !hinted && ev.canChoose(d)) {
                hinted = true;
                g.ui.hint(ev.offer());
                if (g.input.consume('start')) ev.choose(1);
                else if (ev.has2 && g.input.consume('act2')) ev.choose(2);
            } else if (ev.state !== 'offer' && !hinted && ev.prompt) {
                const p = ev.prompt();
                if (p) { hinted = true; g.ui.hint(p.text); if (p.e && g.input.consume('start')) p.e(); else if (p.g && g.input.consume('act2')) p.g(); }
            }
        }
        // the arrows over whoever an event is about (the jobs' own instanced arrows, after they drew theirs this frame)
        const M = g.jobs && g.jobs.marks;
        if (M && this.active.length) { for (const ev of this.active) ev.mark(M); M.end(); }
    }
    // Now and then on foot: someone near says thanks (a hero) or backs away (feared).
    chatter(dt) {
        const g = this.game;
        this.chatT -= dt;
        if (this.chatT > 0) return;
        this.chatT = 25 + Math.random() * 20;
        const t = this.tier;
        if (t === 'neutral' || g.mode !== 'foot' || g.state !== 'playing' || !g.peds || this.active.length) return;
        const P = g.playerPos();
        let best = null, bd = 100;
        for (const p of g.peds.list) {
            if (p.mission || p.fair || p.mode === 'dead' || p.mode === 'down' || p.mode === 'flee') continue;
            const d = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d < bd) { bd = d; best = p; }
        }
        if (!best) return;
        const J = g.jobs;
        if (t === 'hero') { J.say(pick(LINES.thanks), { female: !!(best.look && best.look.female), pitch: best.look && best.look.voice, actor: best, at: best, name: 'Passer-by' }); best.wave = 1; }
        else { J.say(pick(LINES.fear), { female: !!(best.look && best.look.female), pitch: best.look && best.look.voice, actor: best, at: best, name: 'Passer-by', emo: 'scared' }); g.peds.scare(P, 9); }
        this.chats = (this.chats || 0) + 1;
    }

    blips(out) {
        for (const ev of this.active) {
            const t = ev.target || ev;
            const b = ev.blip || (ev.blip = { size: 6, edge: true, cat: 'street', color: ev.def.color || '#ff9f43' });
            b.x = t.x; b.z = t.z; b.label = ev.def.title; b.kind = ev.state === 'offer' ? ev.def.blurb : ev.what || ev.def.blurb;
            out.push(b);
        }
    }

    // ------------------------------------------------------------------ hooks into other pieces
    hookSettings() {
        const g = this.game;
        if (!g.ui || !g.ui.addSettings) return;
        g.ui.addSettings(({ section, row, select }) => {
            section('Game');
            row('Street events', select('streetEvents', ['off', 'few', 'normal', 'many'], ['Off', 'Few', 'Normal', 'Many']),
                'Things that happen round you without a mission: a robbery, a crash, a chase, someone asking for a ride. Few: one every five minutes or so; Many: one a minute, two at a time. Off: none (the encounter places of the map still work).');
        });
    }
    hookMap() {
        const g = this.game;
        if (g.ui && g.ui.mapCategory) g.ui.mapCategory('street', { name: 'Street events', kind: 'something happening in the street', color: '#ff9f43', icon: 'flag' });
    }
    // the shops: a hero gets a tenth back, a feared player a twentieth (the cashier is nervous)
    hookShops() {
        const g = this.game, ST = g.stores;
        if (!ST || !ST.buyItem) return;
        const buy = ST.buyItem.bind(ST);
        ST.buyItem = (C, it, opts) => {
            const m0 = g.money, r = buy(C, it, opts);      // (round 30: opts.till, the till's payment: game/shop/shopping.js)
            const spent = m0 - g.money, t = this.tier, k = t === 'hero' ? 0.1 : t === 'feared' ? 0.05 : 0;
            if (r && r !== 'closed' && spent > 0 && k) {
                const back = Math.max(1, Math.round(spent * k));
                g.money += back; this.discounts = (this.discounts || 0) + back;
                g.ui.message(t === 'hero' ? `The cashier knows what you did for the neighbourhood: $${back} off` : `The cashier will not meet your eye and knocks $${back} off`, 3);
            }
            return r;
        };
    }
    // the police: a hero is let off small things half the time; a feared player's car theft is always reported
    hookPolice() {
        const g = this.game, pol = g.police;
        if (!pol || !pol.crime) return;
        const crime = pol.crime.bind(pol);
        pol.crime = (type, pos) => {
            const t = this.tier;
            if (t === 'hero' && (type === 'speeding' || type === 'theft') && pol.wanted === 0 && Math.random() < 0.5) { this.letOff = (this.letOff || 0) + 1; return; }
            if (t === 'feared' && type === 'theft' && pol.wanted === 0) { pol.raise(1, 1, pos); return; }
            return crime(type, pos);
        };
    }
    // the pause screen: a chip with the reputation (after the game's own)
    hookPause() {
        const g = this.game, draw = g.drawPauseMap.bind(g);
        g.drawPauseMap = () => {
            draw();
            const el = typeof document !== 'undefined' && document.getElementById('pausestats');
            if (el) { const c = document.createElement('span'); c.className = 'chip'; c.innerHTML = `Reputation <b>${TIERS[this.tier]}</b>`; el.appendChild(c); }
        };
    }
    // the phone: a Street app (the reputation, what it does, the last deeds)
    hookPhone() {
        const g = this.game, ph = g.phone;
        if (!ph || !ph.addApp) return;
        const icon = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" fill="#ffc837"/><path d="M12 6l1.6 3.4 3.7.4-2.8 2.5.8 3.7L12 14.2 8.7 16l.8-3.7-2.8-2.5 3.7-.4z" fill="#051a53"/></svg>';
        ph.addApp({
            id: 'street', name: 'Street', icon,
            open: (el) => {
                const s = this.st, t = this.tier, doc = el.ownerDocument;
                const mk = (tag, cls, text, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent.appendChild(e); return e; };
                const kv = (parent, k, v) => { const r = mk('div', 'ph-kv', undefined, parent); mk('span', null, k, r); mk('b', null, String(v), r); };
                const b = mk('div', 'ph-item ph-block', undefined, el);
                mk('div', 'ph-head', 'Reputation', b);
                kv(b, 'Standing', this.label());
                const bar = mk('div', null, undefined, b);
                bar.style.cssText = 'height:8px;border-radius:4px;margin:6px 0;background:linear-gradient(90deg,#c0392b,#888 50%,#00abeb)';
                const pin = mk('div', null, undefined, bar);
                pin.style.cssText = `position:relative;left:calc(${(s.rep + 100) / 2}% - 3px);width:6px;height:12px;top:-2px;background:#ffc837;border-radius:2px`;
                kv(b, 'Helped', s.helped); kv(b, 'Harmed', s.harmed); kv(b, 'Walked past', s.ignored);
                mk('div', 'ph-note', t === 'hero' ? 'People thank you in the street, shops knock 10% off, the police let small things go half the time, gangs come for you.'
                    : t === 'feared' ? 'People back away, shopkeepers knock 5% off out of nerves, the police report every car you take, gangs keep their distance.'
                        : 'Help people and you become a Hero (from +25); harm them and you become Feared (from -25).', b);
                const l = mk('div', 'ph-item ph-block', undefined, el);
                mk('div', 'ph-head', 'Lately', l);
                if (!s.log.length) mk('div', 'ph-note', 'Nothing yet. Things happen in the street: a blip and a line on screen say where.', l);
                for (const e of s.log.slice(0, 8)) kv(l, e.t, `${e.d > 0 ? '+' : ''}${e.d}`);
                return null;
            },
        });
    }
}
