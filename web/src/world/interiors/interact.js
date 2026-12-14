// Things to do indoors, each with something to show for it: sit down, sleep in a bed
// that is yours (or rented), open a fridge or a cupboard, switch the lights, turn the
// television on, buy food and drink at a counter, take a lift, empty a till, crack a
// safe. E does the thing in front of you; the line at the bottom of the screen says
// what E will do.
//
// A handler is { label(item, open) -> text or null, use(item, open) }. Other modules
// add their own (the gun store's racks, the dealer's cars) to game.interiors.handlers.

import { PROPS } from './props.js';
import { usageOf } from './floorplan.js';
import { btn } from '../../game/panel.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const FOOD = {
    buy: { title: 'At the counter', items: [['Sandwich', 6, 15], ['Chocolate bar', 2, 5], ['Bottle of water', 2, 6], ['Energy drink', 4, 10], ['First aid kit', 60, 100]] },
    fuelshop: { title: 'Petrol station shop', items: [['Coffee', 3, 8], ['Hot dog', 4, 12], ['Crisps', 2, 4], ['Energy drink', 4, 10], ['First aid kit', 60, 100]] },
    food: { title: 'Menu', items: [['Soup of the day', 7, 15], ['Burger and fries', 12, 30], ['Pasta', 14, 35], ['Steak', 28, 60], ['Coffee', 3, 6], ['Apple pie', 6, 12]] },
    drink: { title: 'At the bar', items: [['Lemonade', 3, 6], ['Coffee', 3, 6], ['Peanuts', 2, 4], ['Bar meal', 11, 28]] },
    drinks: { title: 'Cold drinks', items: [['Bottle of water', 2, 6], ['Cola', 2, 6], ['Orange juice', 3, 8], ['Energy drink', 4, 10]] },
    vending: { title: 'Vending machine', items: [['Cola', 2, 6], ['Bottle of water', 2, 6], ['Chocolate bar', 2, 5], ['Crisps', 2, 4]] },
};

export class Interact {
    constructor(interiors) {
        this.I = interiors;
        this.game = interiors.game;
        this.best = null;
        this.crack = null;        // a safe being worked on
        const H = interiors.handlers, g = this.game;
        const L = () => g.loadouts[g.who];
        const note = (t, s = 2.5) => g.ui.message(t, s);
        const swap = (it, a, b) => { it.t = it.t === a ? b : a; interiors.propsDirty = true; };

        H.sit = {
            label: (it) => (g.player.sitting ? null : it.t === 'toilet' ? 'E: sit down' : `E: sit ${it.t === 'sofa' || it.t === 'booth' || it.t === 'armchair' ? 'down' : 'on the ' + (it.t === 'stool' ? 'stool' : 'chair')}`),
            use: (it) => this.sit(it),
        };
        H.sleep = {
            label: (it, o) => (this.mayUse(it, o) ? 'E: sleep until morning (your health comes back)' : it.cell ? 'E: lie down in the cell' : it.rented ? `E: sleep (a room costs $80 at the desk downstairs)` : 'E: sleep (not your bed)'),
            use: (it, o) => this.sleep(it, o),
        };
        H.fridge = {
            label: (it) => (it.t === 'fridgeopen' ? 'E: shut the fridge' : 'E: open the fridge'),
            use: (it) => {
                swap(it, 'fridge', 'fridgeopen');
                if (it.t === 'fridgeopen') {
                    const day = Math.floor(g.playTime / (g.settings.dayMinutes * 60));
                    const hungry = !!(g.body && g.body.hungry());      // (round 30: hungry, a meal from the fridge even with full health: game/body.js)
                    if (it.ate !== day && (L().health < 100 || hungry)) { it.ate = day; L().health = Math.min(100, L().health + 12); if (g.body) g.body.eat('Leftovers from the fridge', { heal: 30 }); note('You help yourself to something from the fridge (+12 health)'); } else note(it.ate === day ? 'Nothing left that you fancy' : 'Milk, eggs, last night\'s dinner');
                }
            },
        };
        const cupboard = (shut, open, what) => ({
            label: (it) => (it.t === open ? `E: shut the ${what}` : `E: open the ${what}`),
            use: (it) => {
                swap(it, shut, open);
                if (it.t !== open) return;
                if (!it.looked) {
                    it.looked = true;
                    // now and then somebody has left money where they should not
                    const h = Math.abs(Math.sin(it.x * 12.9 + it.z * 78.2) * 43758.5) % 1;
                    if (h < 0.18) { const c = 5 + Math.floor(h * 400); g.money += c; if (g.audio) g.audio.cash(); note(`${money(c)} tucked away at the back. It is yours now.`); if (g.police && it.o && g.progress.home !== it.o.id) g.police.crime('theft', g.player.pos); return; }
                }
                note(what === 'wardrobe' ? 'Coats, shirts, a box of old shoes' : what === 'cabinet' ? 'Folders, forms and a stapler' : 'Plates, tins and cleaning things');
            },
        });
        H.cupboard = cupboard('counter', 'counteropen', 'cupboard');
        H.wardrobe = cupboard('wardrobe', 'wardrobeopen', 'wardrobe');
        H.cabinet = {
            label: (it) => (PROPS[it.t + 'open'] || it.t.endsWith('open') ? (it.t.endsWith('open') ? 'E: shut the drawer' : 'E: open the drawer') : 'E: look inside'),
            use: (it) => { if (it.t === 'cabinet' || it.t === 'cabinetopen') cupboard('cabinet', 'cabinetopen', 'cabinet').use(it); else note('Overalls, a helmet, a lunch box'); },
        };
        H.switch = {
            label: (it, o) => (interiors.lampOf(o, it.s) ? 'E: switch the lights off' : 'E: switch the lights on'),
            use: (it, o) => { o.lamp.set(it.s, !interiors.lampOf(o, it.s)); if (g.audio && g.audio.click) g.audio.click(); },
        };
        H.tv = {
            label: (it) => (it.t === 'tv' ? 'E: turn the television off' : 'E: turn the television on'),
            use: (it) => swap(it, 'tv', 'tvoff'),
        };
        for (const k of Object.keys(FOOD)) H[k] = { label: (it, o) => this.keeperGone(o) && k !== 'vending' && k !== 'drinks' ? null : `E: ${FOOD[k].title.toLowerCase()} (food and drink)`, use: (it, o) => this.menu(k, o) };
        H.heal = { label: () => `E: see a doctor (${money(Math.ceil(100 - L().health) * 3)})`, use: () => { const need = Math.ceil(100 - L().health); if (need <= 0) { note('"Nothing wrong with you that a night\'s sleep will not fix."'); return; } if (g.money < need * 3) { note(`Not enough money: that costs ${money(need * 3)}`); return; } g.money -= need * 3; L().health = 100; if (g.audio) g.audio.cash(); note('Patched up: full health'); } };
        H.rent = {
            label: (it, o) => (this.rented(o) ? 'E: your room is paid for (any bed upstairs)' : 'E: rent a room for the night ($80)'),
            use: (it, o) => {
                if (this.rented(o)) { note('Your room is paid for until tomorrow: take the stairs or the lift, any bed'); return; }
                if (g.money < 80) { note('Not enough money: a room costs $80'); return; }
                g.money -= 80; if (g.audio) g.audio.cash();
                g.progress.rent = { id: o.id, until: g.playTime + g.settings.dayMinutes * 60 };
                note('A room for the night: take the stairs or the lift, any bed upstairs', 4);
                g.save();
            },
        };
        H.atm = { label: () => 'E: cash machine', use: () => note(`Balance: ${money(g.money)}. (Cash machines only tell you what you have.)`, 3) };
        H.bank = { label: () => 'E: speak to the cashier', use: () => note('"Good afternoon. The vault is not open to the public."', 3) };
        H.lift = { label: () => 'E: call the lift', use: (it, o) => this.lift(o) };
        // (with the crime system in the game, it offers the tills and safes itself: crime/robbery.js)
        const theirs = () => !!(this.game.crimes && this.game.crimes.robbery);
        H.till = {
            label: (it) => (it.cash > 0 && !theirs() ? 'E: empty the till (that is robbery)' : null),
            use: (it) => this.rob(it, 'till'),
        };
        H.cash = { label: (it) => (it.cash > 0 ? 'E: take the money (that is robbery)' : null), use: (it) => this.rob(it, 'cash') };
        H.safe = {
            label: (it) => (theirs() ? null : it.opened ? (it.cash > 0 ? 'E: take what is in the safe' : null) : `E (hold): crack the safe${this.crack && this.crack.it === it ? ` ${Math.round(this.crack.t / this.crack.need * 100)} %` : ''}`),
            use: (it) => { if (it.opened) this.rob(it, 'safe'); },
            hold: (it, dt) => this.cracking(it, dt),
        };
        H.lock = { label: () => 'E: pick the lock (or kick the door in: left mouse with empty hands)', use: (d, o) => this.pick(d, o) };
        H.vault = {
            label: (it) => `E (hold): work on the strongroom door${this.crack && this.crack.it === it ? ` ${Math.round(this.crack.t / this.crack.need * 100)} %` : ' (or blow it open)'}`,
            use: () => {},
            hold: (it, dt) => this.cracking(it, dt, 14),
        };
    }

    keeperGone(o) { return !!(o.D && o.D.burnt.size); }
    rented(o) { const r = this.game.progress.rent; return !!(r && r.id === o.id && r.until > this.game.playTime); }
    mayUse(it, o) { const g = this.game; return it.cell || g.progress.home === o.id || (g.property && g.property.homeBuilding(o.id)) || (it.rented && (this.rented(o) || usageOf(o.B, 0) === 'hospital')); }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        const I = this.I, pl = game.player;
        if (game.mode !== 'foot' || game.state !== 'playing') { this.best = null; if (pl.sitting || pl.lying) this.stand(); return; }
        // (round 30: a shelf, a fridge, the till or a bite to eat has the player: game/shop/shopping.js)
        if (game.shopping && game.shopping.blocks()) { this.best = null; return; }
        if (pl.sitting || pl.lying) {
            // seated: stay put until a key says otherwise
            const s = game.input.state, sp = this.seat;
            pl.pos.set(sp.x, sp.y, sp.z); pl.vel.set(0, 0, 0); pl.yaw = sp.yaw; pl.onGround = true;
            game.ui.hint('E or a step: get up');
            if (game.input.consume('start') || Math.abs(s.moveX) + Math.abs(s.moveY) > 0.4 || s.jump > 0.5 || s.aim > 0.5) this.stand();
            return;
        }
        // what is in reach, nearest to where the player looks
        let best = null, bs = 1e9;
        const fx = Math.sin(game.rig.yaw), fz = Math.cos(game.rig.yaw);
        for (const o of I.list) {
            if (!o.near) continue;
            for (const F of o.floors.values()) {
                for (const it of F.uses) {
                    if (it.hidden || !it.use) continue;
                    const dy = pl.pos.y - (it.use === 'till' || it.use === 'cash' ? F.plan && it.y - 1 : it.y);
                    if (dy < -1.6 || dy > 1.6) continue;
                    const dx = it.x - pl.pos.x, dz = it.z - pl.pos.z, d = Math.hypot(dx, dz);
                    const size = PROPS[it.t] ? Math.max(PROPS[it.t].size[0], PROPS[it.t].size[1]) / 2 : 0.5;
                    const reach = Math.min(3.2, size + 1.15);
                    if (d > reach) continue;
                    const h = I.handlers[it.use];
                    if (!h) continue;
                    const facing = d > 0.3 ? (dx * fx + dz * fz) / d : 1;
                    if (facing < -0.2) continue;
                    const score = d - facing * 0.8 - (it.use === 'till' || it.use === 'safe' || it.use === 'car' ? 0.3 : 0);
                    if (score < bs) { const label = h.label(it, o); if (label) { bs = score; best = { it, o, h, label }; } }
                }
            }
        }
        // a locked door in front of the player
        for (const o of I.list) {
            if (!o.near) continue;
            const base = o.B.parts[0].g;
            for (const d of o.B.doors) {
                if (d.broken || Math.abs(pl.pos.y - (base + d.y0)) > 1.6) continue;
                const dx = d.x - pl.pos.x, dz = d.z - pl.pos.z, dist = Math.hypot(dx, dz);
                if (dist > 1.9 || (dist > 0.3 && (dx * fx + dz * fz) / dist < 0) || !I.locked(o, d)) continue;
                if (dist - 0.6 < bs) { bs = dist - 0.6; best = { it: d, o, h: I.handlers.lock, label: I.handlers.lock.label(d, o) }; }
            }
        }
        this.best = best;
        if (!best) { this.crack = null; return; }
        if (best.h.hold && game.input.down('KeyE')) best.h.hold(best.it, dt, best.o); else if (this.crack && this.crack.it === best.it) this.crack.t = Math.max(0, this.crack.t - dt * 2);
        // with the crime system in the game, one prompt line for everything: what is here is
        // offered there among its own offers (crime/crimes.js offer(); E runs the one shown)
        const C = game.crimes;
        // (a shop's counter, rack or bench comes before emptying the till beside it while the
        // player is not aiming a gun: E at a gun counter opens the shop; aiming, the till)
        if (C && C.offer && !C.action) {
            const b = best, u = b.it && b.it.use, crime = u === 'till' || u === 'cash' || u === 'safe' || b.h === I.handlers.lock;
            const armed = !!(game.weapons && game.weapons.gunDef && !game.weapons.stats.melee && game.weapons.aim > 0.5);   // (aiming a gun)
            C.offer({ pri: !crime && !armed ? 7 : 4, text: b.label, e: () => b.h.use(b.it, b.o) });
            return;
        }
        game.ui.hint(best.label);
        if (game.input.consume('start')) best.h.use(best.it, best.o);
    }

    // ------------------------------------------------------------------ the things themselves
    sit(it) {
        const g = this.game, pl = g.player;
        const def = PROPS[it.t];
        const h = def.sit || (it.t === 'sofa' || it.t === 'armchair' ? 0.47 : it.t === 'booth' ? 0.45 : 0.46);
        let x = it.x, z = it.z;
        if (it.t === 'booth') { x -= Math.sin(it.rot) * 0.62; z -= Math.cos(it.rot) * 0.62; }
        const yaw = it.t === 'booth' ? it.rot : it.rot;
        this.seat = { x: x + Math.sin(yaw) * 0.05, y: it.y + h, z: z + Math.cos(yaw) * 0.05, yaw, back: { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z } };
        pl.sitting = { recline: it.t === 'sofa' || it.t === 'armchair' ? 0.22 : 0.08, knee: 1.45, spread: 0.1 };
        if (g.weapons) g.weapons.hide();
    }
    stand() {
        const g = this.game, pl = g.player, sp = this.seat;
        if (sp) {
            // back where there is room to stand: in front of the seat, or where the player came from
            const fx = sp.x + Math.sin(sp.yaw) * 0.7, fz = sp.z + Math.cos(sp.yaw) * 0.7;
            const blocked = this.I.world.colliders.query(fx, fz, 0.5).some((c) => c.alive && c.y0 < sp.back.y + 1.2 && c.y1 > sp.back.y + 0.3 && Math.abs(c.x - fx) < c.hx + 0.3 && Math.abs(c.z - fz) < c.hz + 0.3);
            if (blocked) pl.pos.set(sp.back.x, sp.back.y, sp.back.z); else pl.pos.set(fx, sp.back.y, fz);
        }
        pl.sitting = null; pl.lying = false;
        this.seat = null;
        if (g.weapons && g.state === 'playing') g.weapons.refresh();
    }

    sleep(it, o) {
        const g = this.game, pl = g.player, Lo = g.loadouts[g.who];
        if (g.police && g.police.wanted > 0) { g.ui.message('No sleeping with the police after you', 2.5); return; }
        if (!this.mayUse(it, o)) {
            g.ui.message(it.rented ? 'The beds here are for guests: rent a room at the desk on the ground floor ($80)' : 'This is somebody else\'s bed. You can sleep at home (the green house on the map) or in a hotel room.', 4);
            return;
        }
        // lie down, the screen goes dark, morning comes
        this.seat = { x: it.x, y: it.y + (PROPS[it.t].size[2] || 0.6) + 0.05, z: it.z, yaw: it.rot, back: { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z } };
        pl.lying = true;
        if (g.weapons) g.weapons.hide();
        g.ui.fade(true);
        this.sleeping = true;
        setTimeout(() => {
            const before = g.hour;
            const hours = ((7 - before) + 24) % 24 || 24;
            g.hour = 7;
            g.playTime += hours * g.settings.dayMinutes * 60 / 24;
            Lo.health = 100;
            if (it.cell && g.police) g.police.wanted = 0;
            g.ui.fade(false);
            this.sleeping = false;
            g.ui.big('GOOD MORNING', 2.5);
            g.ui.message(`You slept ${Math.round(hours)} hours. Health restored.`, 4);
            g.progress.slept = (g.progress.slept || 0) + 1;
            g.save();
        }, 900);
    }

    menu(kind, o) {
        const g = this.game, M = FOOD[kind], Lo = g.loadouts[g.who];
        // (a chain's counter: its own menu, game/stores.js)
        if (o && g.stores && g.stores.openCounter(o, kind)) return;
        g.panel.open({
            title: M.title,
            render: () => `<p>Health <b>${Math.round(Lo.health)}</b> / 100</p><div class="opts">${M.items.map(([n, p, h], i) => btn('eat', i, `${n} <small>+${h} health</small>`, p, g.money)).join('')}</div>`,
            act: (d) => {
                const [n, p, h] = M.items[Number(d.v)];
                if (!g.panel.pay(p)) return;
                Lo.health = Math.min(100, Lo.health + h);
                g.progress.eaten = (g.progress.eaten || 0) + 1;
                if (g.body) g.body.eat(n, { heal: h });      // (round 30: what is eaten counts: game/body.js)
                g.ui.message(`${n}: +${h} health`, 2);
            },
        });
    }

    lift(o) {
        const g = this.game, B = o.B, n = B.storeys.length;
        const here = this.I.inside && this.I.inside.o === o ? this.I.inside.s : 0;
        const name = (s) => (s === 0 ? 'Ground' : s === n ? 'Roof' : `Floor ${s}`);
        g.panel.open({
            title: 'Lift',
            render: () => {
                let h = `<p>You are on: <b>${name(here)}</b>. Choose a floor.</p><div class="floors">`;
                const top = B.roofStair ? n : n - 1;
                for (let s = top; s >= 0; s--) h += btn('floor', s, name(s), 0, 1, s === here);
                return h + '</div>';
            },
            act: (d) => {
                const s = Number(d.v);
                g.panel.close();
                if (s === here) return 'closed';
                g.ui.fade(true);
                setTimeout(() => { this.I.toStorey(o, s); g.ui.fade(false); g.ui.message(name(s), 2); if (g.audio && g.audio.beep) g.audio.beep(1); }, 450);
                return 'closed';
            },
        });
    }

    // A locked door: three pins, each set by stopping the pick over the bright part of the bar.
    pick(d, o) {
        const g = this.game, I = this.I;
        let pins = 0, pos = 0, dir = 1, zone = 0.2 + Math.random() * 0.6, speed = 0.75;
        const tryPin = () => {
            if (Math.abs(pos - zone) < 0.095) {
                pins++; speed *= 1.3; zone = 0.15 + Math.random() * 0.7;
                if (g.audio) g.audio.click();
                if (pins >= 3) {
                    g.panel.close();
                    I.setDoor(o, d, { locked: false, open: 1 });
                    d.hold = 5;
                    g.ui.message('The lock is open', 2.5);
                    g.progress.picked = (g.progress.picked || 0) + 1;
                    I.crime('burglary', { what: 'lock', x: d.x, y: g.player.pos.y, z: d.z, building: o.id }, 'picked a lock');
                    return 'closed';
                }
            } else { pins = Math.max(0, pins - 1); if (g.audio) g.audio.beep(3); }
            return null;
        };
        g.panel.open({
            title: 'Picking the lock',
            render: () => `<p>Three pins. Press <b>Space</b> (or the button) while the pick is over the bright part of the bar. A slip loses a pin.</p><div class="pick"><i style="left:${((zone - 0.09) * 100).toFixed(1)}%;width:18%"></i><b id="pickmark"></b></div><p>Pins set: <b>${pins}</b> of 3</p><div class="opts">${btn('pin', 1, 'Set the pin', 0, 1)}</div>`,
            act: () => tryPin(),
            update: (dt) => {
                pos += dir * speed * dt;
                if (pos > 1) { pos = 1; dir = -1; } else if (pos < 0) { pos = 0; dir = 1; }
                const el = document.getElementById('pickmark');
                if (el) el.style.left = `${(pos * 100).toFixed(1)}%`;
                if (g.input.consume('space') || g.input.consume('start')) { if (tryPin() !== 'closed') g.panel.render(); }
            },
        });
        this.picking = { get pos() { return pos; }, get zone() { return zone; }, get pins() { return pins; }, tryPin };
    }

    // Money that is not yours. The crime rules belong to another module: if it has
    // registered itself (game.crimes.onTake) it decides what follows; otherwise taking
    // it is theft in front of whoever is there.
    rob(it, what) {
        const g = this.game;
        const api = it.api;
        if (!api) return;
        const got = api.take();
        if (got <= 0) return;
        g.money += got;
        if (g.audio) g.audio.cash();
        g.ui.message(`${money(got)} from the ${what === 'cash' ? 'table' : what}`, 3);
        g.progress.robbed = (g.progress.robbed || 0) + got;
        const ev = { what, amount: got, x: it.x, y: it.y, z: it.z, building: it.o ? it.o.id : -1 };
        if (g.crimes && g.crimes.onTake) g.crimes.onTake(ev);
        else this.I.crime(it.o && usageOf(it.o.B, it.s || 0) === 'bank' ? 'bankjob' : 'robbery', ev, what === 'cash' ? 'took the money in a strongroom' : `emptied a ${what}`);
    }

    cracking(it, dt, secs) {
        const need = secs || (it.hard ? 12 : 6);
        if (!this.crack || this.crack.it !== it) this.crack = { it, t: 0, need };
        this.crack.t += dt;
        if (this.crack.t < need) return;
        this.crack = null;
        this.openStrong(it);
    }
    // A safe or the strongroom door gives way (cracked, or blown open).
    openStrong(it) {
        const g = this.game;
        if (it.use === 'vault') {
            it.hidden = true; it.use = null;
            if (it.col) { this.I.world.colliders.remove(it.col); it.col = null; }
            this.I.propsDirty = true;
            g.ui.message('The strongroom door swings open', 3);
            this.I.crime('bankjob', { what: 'vault', x: it.x, y: it.y, z: it.z, building: it.o ? it.o.id : -1 }, 'opened a strongroom');
        } else if (it.api) { it.api.open(); g.ui.message('The safe is open', 2); }
    }
}
