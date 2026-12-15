// Armed robbery. A shop's keeper stands at the door of a shop-fronted building (the
// counter, until the buildings can be walked into); a bank has a teller there and a
// vault on a time lock. Point a gun at them and they put their hands up and fill a bag;
// keep the gun on them until it is full, pick the bag up, and get away. A silent alarm
// may have gone already; a keeper left standing phones as soon as the gun is off him.
//
// Inside a building made enterable by another system, tills and safes are emptied
// through that system's own objects: game.interiors.current.tills / .safes, each with
// take() (see tills() below). Without it everything happens at the door.
//
// For other systems (heists written as missions):
//   robbery.add({ x, z, out: {x, z}, kind: 'store' | 'bank' | any, name, dur, cash, hours: [from, to] })
//                           a place of your own to rob; returns the place
//   robbery.start(place, { gun, alarm, quiet })   the hold-up begins (the keeper, if there is one, puts his hands up)
//   robbery.end(place, how)  how: 'done' (the bag drops), 'ran' (the keeper bolts, the alarm rings), 'dead', 'off' (nothing)
//   robbery.stateOf(place)   'open' | 'held' | 'done' | 'closed';  place.t / place.dur: how far the bag or the time lock is
//   crimes.on('robbery:start' | 'robbery:end', ({ place, how, cash }) => ...)
//   place.manual = true      the place is not started by pointing a gun: only by start()

import { usd, money } from '../game/prices.js';

const HOURS = { store: [7, 23], bank: [9, 17] };
// (round 31: 2026 dollars, prices.js) the takings of a till, a bank and the bag: crime takings, x 'reward' where they are rolled
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export class Robbery {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.places = [];
        this.near = [];             // the places close enough to need watching every frame
        this.slow = 0;
        this.done = 0;
        // saved closing times of places not taken in yet (by key: see keyOf)
        this.pending = new Map();
        for (const s of [...crimes.places.stores, ...crimes.places.banks]) this.adopt(s);
        this.base = this.places.length;          // (the places there are from the start: an old save's list began with them)
    }
    // A place's name in a save: its building's id (the same each time the land there is
    // built), or where it is for a place with no building. Never its place in the list,
    // which depends on where the player has been.
    keyOf(s) { return s.box && s.box.id !== undefined ? 'b' + s.box.id : `${Math.round(s.x)},${Math.round(s.z)}`; }
    restore(s, until) {
        s.closedUntil = until;
        if (until > this.crimes.now()) s.state = 'done';
    }

    // A place joins the list: its state, and a marker at its door.
    adopt(s) {
        const game = this.game;
        if (this.places.includes(s)) return s;
        s.state = 'open'; s.keeper = null; s.closedUntil = -1; s.hold = 0; s.t = 0; s.lost = 0;
        if (!s.out) s.out = { x: 0, z: 1 };
        if (s.yaw === undefined) s.yaw = Math.atan2(s.out.x, s.out.z);
        if (s.y === undefined) s.y = game.world.groundAt(s.x, s.z, 500);
        if (game.activities && !s.noMarker) {
            const type = s.kind === 'bank' ? 'bank' : 'store';
            const m = game.activities.addMarker(type, s.x + s.out.x * 0.9, s.z + s.out.z * 0.9, 1.5, { name: s.name, foot: true });
            m.use = () => false;       // (nothing to open here: E is left to the crimes, a lock to pick at night)
            m.hintDrive = `${s.name}: get out and walk up`;
            s.marker = m;
        }
        if (game.parked) game.parked.clearAround(s.x + s.out.x * 3, s.z + s.out.z * 3, 2);
        this.places.push(s);
        // robbed in a saved game before the land here was built in this one
        const k = this.keyOf(s);
        if (this.pending.has(k)) { this.restore(s, this.pending.get(k)); this.pending.delete(k); }
        return s;
    }
    add(o) { return this.adopt({ kind: 'store', name: 'The place', ...o }); }
    stateOf(s) { return s.state === 'open' && !this.isOpen(s) ? 'closed' : s.state; }

    isOpen(s) {
        const h = this.game.hour, [a, b] = s.hours || HOURS[s.kind] || HOURS.store;
        return h >= a && h < b && this.crimes.now() >= s.closedUntil;
    }

    spawnKeeper(s) {
        const g = this.game, peds = g.peds;
        const nr = g.world.plan.nearestRoad(s.x, s.z, 90);
        if (!nr) return null;
        const p = peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        if (!p) return null;
        p.x = s.x; p.z = s.z; p.y = g.world.groundAt(s.x, s.z, s.y + 2); p.yaw = s.yaw;
        p.mode = 'idle'; p.idle = 1e9; p.keeper = s;
        p.lookExtra = s.kind === 'bank' ? { shirt: 0x24324f, pants: 0x1a1d24, sleeves: 1, shorts: false, hairStyle: 0 } : { shirt: 0xf0efe8, pants: 0x2a2f3a, sleeves: 0, shorts: false, hat: 0x2a7a4a, hairStyle: p.slot % 3 === 0 ? 3 : 0 };
        s.keeper = p;
        return p;
    }

    // The keeper goes back to the door when something has driven him from it.
    post(s, p, dt) {
        const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
        if (p.mode === 'flee' || p.mode === 'down' || p.mode === 'stagger' || p.mode === 'dead' || p.cower) return;
        if (d > 0.4) {
            p.mode = 'idle'; p.idle = 1e9;
            const sp = Math.min(1.6, d / Math.max(dt, 1e-3));
            p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; p.yaw = Math.atan2(dx, dz); p.cur = sp; p.phase += dt * 7;
            p.y = this.game.world.groundAt(p.x, p.z, p.y + 1);
        } else if (p.mode !== 'idle' || p.cur) { p.mode = 'idle'; p.idle = 1e9; p.cur = 0; p.yaw = s.yaw; }
    }

    // Twice a second, over every place: what the marker says, who needs a keeper, which
    // places are near enough to watch.
    survey(game) {
        const P = game.playerPos(), C = this.crimes, peds = game.peds;
        this.near.length = 0;
        for (const s of this.places) {
            const d = Math.hypot(P.x - s.x, P.z - s.z);
            if (d > 400 && !s.keeper) continue;
            const open = this.isOpen(s);
            let k = s.keeper;
            if (k && (!peds.list.includes(k) || k.mode === 'dead')) { if (k.mode === 'dead' && s.state === 'held') this.end(s, 'dead'); if (k.mode === 'dead') s.keeperDead = C.now(); k = s.keeper = null; }
            if (d > 130) continue;
            if (s.marker) {
                const hint = !open ? `${s.name}: closed${s.kind === 'store' ? ' (after dark the door can be picked or forced)' : ''}` : s.state === 'open' && !s.manual ? (s.kind === 'bank' ? `${s.name}: point a gun at the teller (the vault is on a time lock)` : `${s.name}: point a gun at the keeper to rob the till`) : s.name;
                if (s.marker.hint !== hint) s.marker.hint = hint;
            }
            if (s.state === 'done' && open) s.state = 'open';
            if (!k && open && s.state === 'open' && !s.noKeeper && !(s.keeperDead && C.now() - s.keeperDead < 12)) k = this.spawnKeeper(s);
            if (k && !open && s.state === 'open' && d > 40) { const i = peds.list.indexOf(k); if (i >= 0) peds.remove(i); s.keeper = null; k = null; }
            if (d < 34 || s.state === 'held') this.near.push(s);
        }
    }

    update(dt, game) {
        const C = this.crimes, W = game.weapons;
        this.slow -= dt;
        if (this.slow <= 0) { this.slow = 0.5; this.survey(game); }
        if (!this.near.length) { if (game.interiors) this.tills(game); return; }
        const P = game.playerPos();
        for (const s of this.near) {
            const k = s.keeper;
            if (!k) {
                // nobody at the till: it can be emptied by hand
                if (s.state === 'open' && s.keeperDead && !s.manual && game.mode === 'foot' && !C.action && (P.x - s.x) ** 2 + (P.z - s.z) ** 2 < 5.8) C.offer(s.grabOffer || (s.grabOffer = { pri: 5, text: 'E: empty the till', e: () => this.grab(s) }));
                if (s.state === 'held') this.hold(s, null, game.mode === 'foot' && W.armed() && (P.x - s.x) ** 2 + (P.z - s.z) ** 2 < 144, true, dt);
                continue;
            }
            if (k.mode === 'dead') continue;
            if (s.state === 'open' || s.state === 'done') this.post(s, k, dt);
            const gun = C.aimingAt(k.x, k.y, k.z, 10);
            const blade = !gun && game.mode === 'foot' && W.armed() && W.stats.melee && W.gunDef && !W.stats.tool && (P.x - k.x) ** 2 + (P.z - k.z) ** 2 < 9 && Math.cos(game.rig.yaw - Math.atan2(k.x - P.x, k.z - P.z)) > 0.7;
            const threat = gun || blade;
            if (s.state === 'open') {
                if (k.mode !== 'idle' || s.manual || !this.isOpen(s)) { s.hold = 0; continue; }
                s.hold = threat ? s.hold + dt : 0;
                if (s.hold > 0.45) this.start(s, { gun });
            } else if (s.state === 'held') {
                if (k.mode !== 'idle') { this.end(s, 'ran'); continue; }
                k.idle = 1e9;
                if (game.people) game.people.gesture(k, s.t < 1.1 || !threat ? 'handsup' : 'text', 0.5);
                this.hold(s, k, threat, gun, dt);
            }
        }
        if (game.interiors) this.tills(game);
    }

    // The bag fills (or the time lock runs down) while they are covered.
    hold(s, k, threat, gun, dt) {
        const g = this.game, C = this.crimes;
        if (threat) { s.t += dt * (gun ? 1 : 0.75); s.lost = 0; } else s.lost += dt;
        const left = Math.max(0, s.dur - s.t);
        C.bar(s.kind === 'bank' || s.lock ? `Time lock: ${Math.ceil(left)} s  ·  keep them covered` : `${s.name}: the bag is being filled`, s.t / s.dur);
        if (s.lost > 3.2) { this.end(s, 'ran'); return; }
        if (!threat && s.lost > 0.6 && C.time - (s.warn || -9) > 2.5) { s.warn = C.time; g.ui.message('Keep the gun on them!', 1.5); }
        if (s.t >= s.dur) this.end(s, 'done');
    }

    // The hold-up begins. o: { gun (false: a blade), alarm (true or false: force it), quiet }
    start(s, o = {}) {
        const g = this.game, C = this.crimes, k = s.keeper;
        if (s.state === 'held') return false;
        const gun = o.gun !== false;
        s.state = 'held'; s.t = 0; s.lost = 0;
        if (!(s.dur > 0)) s.dur = s.kind === 'bank' ? 30 : 7;
        const r = hash(s.x + C.day * 3.7, s.z);
        if (!s.fixedCash) s.cash = s.kind === 'bank' ? usd('reward', Math.round((14000 + r * 18000) / 100) * 100) : usd('reward', Math.round((320 + r * 900) / 10) * 10);
        if (k) k.cross = null;
        const at = k || s;
        s.entry = C.report(s.kind === 'bank' ? 'bankjob' : 'robbery', { x: at.x, y: at.y, z: at.z }, { detail: `held up ${s.name}${gun ? '' : ' with a blade'}`, victim: k, range: 32 });
        const alarm = o.alarm !== undefined ? o.alarm : s.kind === 'bank' ? true : hash(s.z + C.day, s.x) < 0.4;
        if (alarm) C.alarm(s.x, s.z, { entry: s.entry, call: s.kind === 'bank' ? 12 : 14, secs: s.kind === 'bank' ? 70 : 40, silent: true, camera: s.kind === 'bank' || hash(s.x, s.z + 7) < 0.5 });
        if (!o.quiet) g.ui.message(s.kind === 'bank' ? `${s.name}: the vault is on a time lock. Thirty seconds: keep them covered, the alarm has gone` : 'Keep the gun on the keeper while the bag is filled', s.kind === 'bank' ? 5 : 3.5);
        if (g.peds && k) { g.peds.scare(k, 10); k.mode = 'idle'; k.idle = 1e9; }      // (the keeper stays: scare() has just sent him running with the rest)
        if (!this.near.includes(s)) this.near.push(s);
        C.emit('robbery:start', { place: s });
        return true;
    }

    // The hold-up ends. how: 'done' (the bag drops), 'ran' (the keeper bolts and the alarm
    // rings), 'dead' (nobody is filling the bag), 'off' (called off, nothing happens)
    end(s, how = 'done') {
        const g = this.game, C = this.crimes, k = s.keeper;
        if (s.state !== 'held') return false;
        let cash = 0;
        if (how === 'done') {
            s.state = 'done';
            s.closedUntil = C.now() + (s.kind === 'bank' ? 48 : 20);
            this.done++;
            C.stats.robberies = (C.stats.robberies || 0) + 1;
            cash = s.cash;
            C.drop(s.x + s.out.x * 1.3, s.z + s.out.z * 1.3, cash, { what: `The takings of ${s.name}` });
            g.ui.message('The bag is full: take it and go', 3);
            g.ui.big(s.kind === 'bank' ? 'THE VAULT IS OPEN' : 'ROBBED', 2);
            // left standing, the keeper phones as soon as he dares
            if (k && k.mode !== 'dead') { C.street.cow(k, 4); if (s.entry && s.entry.status < 2) C.makeWitness(k, s.entry, k, true, true); }
            if (s.kind === 'bank') C.alarm(s.x, s.z, { entry: s.entry, call: 0, secs: 40, camera: true });
        } else if (how === 'ran') {
            s.state = 'done';
            s.closedUntil = C.now() + 12;
            if (k && k.mode === 'idle') g.peds.flee(k, g.player.pos.x, g.player.pos.z, 9);
            C.alarm(s.x, s.z, { entry: s.entry, call: 6, secs: 30, camera: s.kind === 'bank' });
            if (s.t > s.dur * 0.5) { cash = Math.round(s.cash * 0.35 / 10) * 10; C.drop(s.x + s.out.x * 1.3, s.z + s.out.z * 1.3, cash, { what: 'What was in the bag' }); g.ui.message('The keeper runs for it and drops the bag', 3); } else g.ui.message('The keeper runs for it and hits the alarm', 3);
        } else if (how === 'dead') {
            g.ui.message('Nobody is filling the bag now', 2.5);
            s.state = 'open'; s.closedUntil = -1; s.keeperDead = C.now();
        } else s.state = 'open';
        C.emit('robbery:end', { place: s, how, cash });
        return true;
    }

    // Emptying a till with nobody behind it.
    grab(s) {
        const g = this.game, C = this.crimes;
        C.timed('Emptying the till', 4.5, {
            still: true, freeze: true,
            done: () => {
                const r = hash(s.x + C.day * 3.7, s.z);
                const cash = usd('reward', s.kind === 'bank' ? 2500 + Math.round(r * 30) * 100 : Math.round((140 + r * 380) / 10) * 10);
                g.money += cash; if (g.audio) g.audio.cash();
                C.stats.takings = (C.stats.takings || 0) + cash;
                C.stats.robberies = (C.stats.robberies || 0) + 1;
                this.done++;
                s.state = 'done'; s.closedUntil = C.now() + 30; s.keeperDead = 0;
                g.ui.message(`The till of ${s.name}: ${money(cash)}`, 3);
                const e = C.report(s.kind === 'bank' ? 'bankjob' : 'robbery', g.player.pos, { detail: `emptied the till of ${s.name}` });
                if (s.kind === 'bank') C.alarm(s.x, s.z, { entry: e, call: 4, secs: 40, camera: true });
                C.emit('robbery:end', { place: s, how: 'grab', cash });
            },
        });
    }

    // Tills and safes inside a building (when another system has made it enterable):
    // each is expected to have a position (x, z or pos) and take(), which hands over
    // what is in it.
    tills(game) {
        const I = game.interiors;
        if (!I || game.mode !== 'foot') return;
        // (game.interiors.current() is a function: world/interiors/interiors.js)
        const cur = typeof I.current === 'function' ? I.current() : I.current || (typeof I.inside === 'function' ? I.inside() : null);
        if (!cur) return;
        const C = this.crimes, P = game.player.pos;
        const at = (o) => (o.pos || o.position || o);
        const offer = (o, safe) => {
            const q = at(o);
            if (!q || o.empty || o.taken || typeof o.take !== 'function') return;
            if ((q.x - P.x) ** 2 + (q.z - P.z) ** 2 > 3.2 || C.action) return;
            C.offer({ pri: 6, text: safe ? 'E: crack the safe' : 'E: empty the till', e: () => C.timed(safe ? 'Cracking the safe' : 'Emptying the till', safe ? 14 : 4, {
                still: true, freeze: true,
                done: () => {
                    let got = 0;
                    try { const r = o.take(); got = typeof r === 'number' ? r : r && typeof r === 'object' ? (r.cash || r.money || r.amount || 0) : 0; } catch (e) { got = 0; }
                    if (got > 0) { game.money += got; if (game.audio) game.audio.cash(); C.stats.takings = (C.stats.takings || 0) + got; game.ui.message(`$${Math.round(got).toLocaleString('en-US')}`, 2.5); }
                    const e = C.report(cur.kind === 'bank' || safe ? 'bankjob' : 'robbery', P, { detail: safe ? 'cracked a safe' : 'emptied a till' });
                    if (safe) C.alarm(P.x, P.z, { entry: e, call: 6, secs: 40, camera: true });
                    this.done++;
                },
            }) });
        };
        for (const t of cur.tills || []) offer(t, false);
        for (const t of cur.safes || []) offer(t, true);
    }

    blips() { /* the markers are on the map already (activities.js) */ }
    reset() { for (const s of this.places) { s.state = 'open'; s.closedUntil = -1; s.keeper = null; s.hold = 0; s.keeperDead = 0; } this.done = 0; this.near.length = 0; this.slow = 0; this.pending.clear(); }
    // { key: closedUntil } for the places that are shut (and those of the save that are not
    // taken in yet in this game).
    serialize() {
        const out = {}, now = this.crimes.now();
        for (const [k, v] of this.pending) if (v > now) out[k] = v;
        for (const s of this.places) if (s.closedUntil > -1) out[this.keyOf(s)] = Math.round(s.closedUntil * 10) / 10;
        return out;
    }
    load(a) {
        this.pending.clear();
        if (Array.isArray(a)) {
            // (an older save: by place in the list, which is only sure for the places there are from the start)
            this.places.slice(0, this.base).forEach((s, i) => { if (Number.isFinite(a[i]) && a[i] > -1) this.restore(s, a[i]); });
            return;
        }
        if (!a || typeof a !== 'object') return;
        const byKey = new Map(this.places.map((s) => [this.keyOf(s), s]));
        for (const [k, v] of Object.entries(a)) {
            if (!Number.isFinite(v)) continue;
            const s = byKey.get(k);
            if (s) this.restore(s, v); else this.pending.set(k, v);
        }
    }
}
