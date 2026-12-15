// Burglary. At the door of a house (any hour, but people are at home and awake by day)
// or of a shop after dark: pick the lock (quiet; needs lock picks, and a steady hand in
// the mini-game) or break the door in (noisy: people hear, alarms go; a crowbar makes
// less of it). Inside, search for valuables, a find at a time, as long as the nerves
// hold: the longer the search, the likelier someone wakes. What is taken goes to a
// fence (a marked back door among the sheds), who pays a good half of what it is worth.
//
// The buildings cannot be walked into yet, so "inside" is a search with a bar, the
// player out of sight; when another system makes them enterable, the same door, the
// same lock and the same record apply.

import { MiniGame } from './minigame.js';
import { zoneOfBox, ZONE } from './places.js';
import { usd, money } from '../game/prices.js';

// (round 31: 2026 dollars, prices.js) what the loot is worth to a fence, and the cash found: crime takings ('reward')
const $r = (l) => l.map(([n, v]) => [n, usd('reward', v)]);
const HOUSE_LOOT = $r([['Jewellery', 420], ['A laptop', 380], ['A television', 260], ['Cash from a drawer', 0], ['A watch', 180], ['Silver cutlery', 150], ['A games console', 220], ['A painting', 600], ['A camera', 240]]);
const SHOP_LOOT = $r([['The float from the till', 0], ['Cartons of cigarettes', 200], ['Phones from the display', 450], ['Bottles of spirits', 160], ['Power tools', 300], ['A box of watches', 520]]);
const BAG = 8;

export class Burglary {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.mini = new MiniGame(game);
        this.swagOf = [[]];
        this.inside = null;
        this.count = 0;
        this.scan = 0; this.at = null;
        const P = crimes.places;
        this.skip = new Set([...P.banks, ...P.fences, ...P.chops, ...P.homes.filter((h) => h)].map((p) => p.box.id));      // (by building id: the same building built again is another object)
        this.hintT = 0;
        for (const f of P.fences) this.adopt(f);
    }

    // A fence: a marker at the back door.
    adopt(f) {
        const game = this.game;
        this.skip.add(f.box.id);
        if (!game.activities || f.marker) return;
        const m = game.activities.addMarker('fence', f.x + f.out.x * 0.8, f.z + f.out.z * 0.8, 1.6, { name: f.name, foot: true });
        m.use = () => this.crimes.screen.open('fence', f);
        m.hintDrive = 'The fence: come on foot';
        f.marker = m; f.rate = 0.52 + 0.18 * ((Math.sin(f.x * 0.37 + f.z) + 1) / 2);
    }

    get swag() { return this.swagOf[this.game.who] || (this.swagOf[this.game.who] = []); }
    night() { const h = this.game.hour; return h >= 21 || h < 5.5; }
    value(list = this.swag) { let v = 0; for (const s of list) v += s[1]; return v; }

    // Can this building be broken into now, and what is it?
    target(b) {
        if (this.skip.has(b.id)) return null;
        const shop = !!(b.flags & 1), z = zoneOfBox(b);
        if (shop) return this.night() ? 'shop' : null;
        if (z === ZONE.RESIDENTIAL || z === ZONE.OLD) return 'house';
        return null;
    }

    update(dt, game) {
        const C = this.crimes, P = game.player.pos;
        this.mini.update(dt, game.input);
        if (this.picking && this.mini.active && game.people && game.people.playerAnim) game.people.playerAnim.playUpperBody('pick', 0.3);
        this.hintT -= dt;
        if (this.hintT <= 0) {
            this.hintT = 0.5;
            for (const f of C.places.fences) if (f.marker) { const n = this.swag.length; f.marker.hint = n ? `E: the fence (will give $${Math.round(this.value() * f.rate).toLocaleString('en-US')} for the ${n} thing${n > 1 ? 's' : ''} in the bag; sells tools for cars)` : 'E: the fence (buys what is stolen; sells tools for cars)'; }
        }
        if (this.inside) { this.updateInside(dt, game); return; }
        if (game.mode !== 'foot' || C.action || this.mini.active) return;
        // the door we are standing at
        this.scan -= dt;
        if (this.scan <= 0) {
            this.scan = 0.3;
            this.at = null;
            const w = C.places.wallNear(P.x, P.z, 2.4, (b) => !!this.target(b));
            if (w) { const d = C.places.door(w.box); if (d && Math.hypot(P.x - (d.x + d.out.x * 0.8), P.z - (d.z + d.out.z * 0.8)) < 2.3) this.at = { box: w.box, door: d, kind: this.target(w.box) }; }
        }
        const at = this.at;
        if (!at) return;
        const b = at.box;
        if (b.burgled !== undefined && C.now() - b.burgled < 36) { C.offer(this.doneOffer || (this.doneOffer = { pri: 1, text: 'This place has been turned over already' })); return; }
        // (a shop that is open for business is robbed, not burgled: robbery.js)
        const W = game.weapons, L = W.L;
        const picks = L.inv.lockpick ? L.inv.lockpick.mag : 0;
        const bar = !!W.stats.pry;
        // (the prompt is made once for this door and these tools, not once a frame)
        if (!at.offer || at.picks !== picks || at.bar !== bar) {
            const what = at.kind === 'shop' ? 'shop' : 'house';
            at.picks = picks; at.bar = bar;
            at.offer = {
                pri: 5,
                text: `${picks > 0 ? `E: pick the lock of this ${what}` : `Lock picks would open this ${what} quietly (hardware shops sell them)`}   ·   G: ${bar ? 'force the door with the crowbar' : 'kick the door in (noisy)'}`,
                e: picks > 0 ? () => this.pick(at) : null,
                g: () => this.force(at, bar),
            };
        }
        C.offer(at.offer);
    }

    began(at, quiet) {
        const C = this.crimes, P = this.game.player.pos;
        at.entry = C.report('burglary', P, { detail: `broke into a ${at.kind}`, range: quiet ? 15 : 36 });
    }

    pick(at) {
        const g = this.game, C = this.crimes, L = g.weapons.L;
        this.began(at, true);
        C.freeze = true;
        const stealth = g.roster ? g.roster.skill('stealth') : 0.3;
        let seen = 0;
        this.picking = at;
        this.mini.lock({
            pins: 3, width: 0.075 + 0.07 * stealth, auto: this.autoPick,
            picks: () => (L.inv.lockpick ? L.inv.lockpick.mag : 0),
            onBreak: () => { const it = L.inv.lockpick; if (it) { it.mag = Math.max(0, it.mag - 1); g.weapons.hudKey = ''; } g.ui.message('The pick snaps', 1.5); },
            onDone: (ok) => {
                C.freeze = false; this.picking = null;
                if (ok) this.enter(at, true); else g.ui.message(L.inv.lockpick && L.inv.lockpick.mag > 0 ? 'You leave the lock alone' : 'That was the last pick', 2);
            },
        });
        void seen;
    }

    force(at, bar) {
        const g = this.game, C = this.crimes;
        this.began(at, false);
        const pe = g.people;
        C.timed(bar ? 'Forcing the door' : 'Kicking the door in', bar ? 2.2 : 1.4, {
            still: true, freeze: true,
            tick: () => { if (pe && pe.playerAnim) pe.playerAnim.playUpperBody('push', 0.3); },
            done: () => {
                const P = g.player.pos;
                if (g.audio && g.audio.ok) { g.audio.at(at.door.x, P.y + 1, at.door.z).burst(0.7, 180, 0.3, 'lowpass', 0.7, 0, 'impact'); g.audio.at(at.door.x, P.y + 1, at.door.z).burst(0.4, 1400, 0.12, 'bandpass', 1, 0, 'impact'); }
                g.rig.addShake(0.3);
                // it is heard: more people look round
                C.witnesses(at.entry, P, { range: bar ? 24 : 40 });
                if (g.peds) g.peds.scare(P, bar ? 5 : 9);
                if (Math.random() < (at.kind === 'shop' ? 0.6 : 0.25) * (bar ? 0.5 : 1)) C.alarm(at.door.x, at.door.z, { entry: at.entry, call: 12, secs: 40 });
                this.enter(at, false);
            },
        });
    }

    // Through the door. From here it is a search.
    enter(at, quiet) {
        const g = this.game, C = this.crimes;
        at.box.burgled = C.now();
        this.inside = { ...at, quiet, found: 0, heat: 0, t: 0, busy: false, woke: false };
        // a room's sound: a shop is bigger and harder than a home
        if (g.audio && g.audio.setSpace) g.audio.setSpace({ kind: 'indoor', volume: at.kind === 'shop' ? 900 : 260, soft: at.kind === 'shop' ? 0.3 : 0.65 });
        this.count++;
        C.stats.burglaries = (C.stats.burglaries || 0) + 1;
        C.freeze = true;
        g.player.setVisible(false);
        g.ui.fade(true);
        this.fadeT = 0.45;
        g.ui.message(`Inside the ${at.kind}${quiet ? ', and nobody heard' : ''}. Search it; leave before someone comes`, 4);
    }

    updateInside(dt, game) {
        const C = this.crimes, s = this.inside;
        if (this.fadeT > 0) { this.fadeT -= dt; if (this.fadeT <= 0) game.ui.fade(false); }
        s.t += dt;
        C.freeze = true;
        const W = game.weapons;
        if ((W && W.down) || game.mode !== 'foot') { this.leave(); return; }
        if (s.busy) return;
        const full = this.swag.length >= BAG, done = s.found >= 5;
        const key = full ? -1 : done ? -2 : s.found * 2 + (s.woke ? 1 : 0);
        if (s.offerKey !== key) {
            s.offerKey = key;
            s.offer = full || done ? { pri: 9, text: `${full ? 'The bag is full' : 'There is nothing more worth taking'}   ·   E: leave`, e: () => this.leave() }
                : { pri: 9, text: `E: search on (${s.found} found${s.woke ? ', and someone is awake!' : ''})   ·   G: leave with what you have`, e: () => this.search(), g: () => this.leave() };
        }
        C.offer(s.offer);
        if (full || done) { if (this.autoSearch) this.leave(); return; }
        if (this.autoSearch) this.search();
    }

    search() {
        const g = this.game, C = this.crimes, s = this.inside;
        if (!s || s.busy) return;
        s.busy = true;
        C.timed(s.kind === 'shop' ? 'Searching the shop' : 'Searching the house', this.autoSearch ? 0.3 : 2.4, {
            freeze: true,
            cancel: () => { s.busy = false; },
            done: () => {
                s.busy = false;
                const table = s.kind === 'shop' ? SHOP_LOOT : HOUSE_LOOT;
                const it = table[Math.floor(Math.random() * table.length)];
                s.found++;
                if (it[1] === 0) {
                    const cash = usd('reward', 60 + Math.floor(Math.random() * 260));
                    g.money += cash; C.stats.takings = (C.stats.takings || 0) + cash;
                    if (g.audio) g.audio.cash();
                    g.ui.message(`${it[0]}: ${money(cash)}`, 2.2);
                } else if (Math.random() < 0.08) {
                    // now and then, something for the next job: a car thief's tool in a drawer
                    const tool = ['shim', 'driver', 'bypass'][Math.floor(Math.random() * 3)];
                    C.theft.give(tool);
                    g.ui.message(`In a drawer: a ${C.theft.toolName(tool).toLowerCase()} (for cars)`, 3);
                } else { this.swag.push([it[0], it[1]]); g.ui.message(`${it[0]} (worth about ${money(it[1])} to a fence)`, 2.2); }
                // does someone hear?
                const day = !this.night();
                const stealth = g.roster ? g.roster.skillMul('stealth', 0.5) : 1;
                const risk = (s.kind === 'shop' ? 0.1 : day ? 0.3 : 0.13) * (s.quiet ? 0.6 : 1.4) * stealth * (1 + s.found * 0.25);
                if (!s.woke && Math.random() < risk) {
                    s.woke = true;
                    if (s.kind === 'shop') C.alarm(s.door.x, s.door.z, { entry: s.entry, call: 8, secs: 40, text: 'A sensor trips: the alarm is ringing' });
                    else { g.ui.message('Someone in the house is awake and phoning the police: get out!', 4); C.alarm(s.door.x, s.door.z, { entry: s.entry, call: 7, secs: 12, silent: true, camera: true }); }
                }
            },
        });
    }

    leave() {
        const g = this.game, C = this.crimes, s = this.inside;
        if (!s) return;
        this.inside = null;
        if (this.game.audio && this.game.audio.setSpace) this.game.audio.setSpace(null);
        if (C.action) C.stopAction(false);
        C.freeze = false;
        g.player.setVisible(true);
        g.ui.fade(false);
        const n = this.swag.length;
        g.ui.message(n ? `Out again, with ${n} thing${n > 1 ? 's' : ''} in the bag worth about $${this.value().toLocaleString('en-US')}: a fence will buy them` : 'Out again', 3.5);
    }

    sell(f) {
        const g = this.game, C = this.crimes;
        if (g.police && g.police.wanted > 0) { g.ui.message('The fence will not open the door while the police are after you', 3); return; }
        const n = this.swag.length;
        if (!n) { g.ui.message('The fence: "Bring me something worth having."', 2.5); return; }
        const cash = Math.round(this.value() * f.rate);
        g.money += cash;
        C.stats.fenced = (C.stats.fenced || 0) + cash;
        C.stats.takings = (C.stats.takings || 0) + cash;
        this.swag.length = 0;
        this.sold = (this.sold || 0) + 1;
        if (g.audio) g.audio.cash();
        g.ui.message(`The fence takes the lot: $${cash.toLocaleString('en-US')}`, 3.5);
        const e = C.entry('fencing', g.player.pos, `sold ${n} stolen thing${n > 1 ? 's' : ''}`);
        e.note = 'nobody saw it';
    }

    // An arrest: what is in the bag is taken.
    confiscate() { const n = this.swag.length; this.swag.length = 0; return n; }

    blips() { /* the fences are markers (activities.js) */ }
    reset() { this.swagOf = [[]]; if (this.inside) this.leave(); this.mini.stop(false); this.count = 0; this.at = null; for (const b of this.crimes.places.boxes) b.burgled = undefined; }
    serialize() { return { swag: this.swagOf }; }
    load(s) { if (s && Array.isArray(s.swag)) this.swagOf = s.swag.map((l) => (Array.isArray(l) ? l.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])).slice(0, BAG) : [])); }
}
