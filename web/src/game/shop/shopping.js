// (round 30, shopping) Buying things with your own hands. Nothing is bought from outside a shop
// any more: you open the door (a hand on the handle, a push or a pull), walk the aisles, look
// at a shelf and reach for what you want (low, middle or high: a crouch, a reach, a stretch),
// open a fridge's glass door and take a drink, carry it in your hands or in a basket from the
// stack by the door, and take it to the till. The keeper scans each thing (a beep), you pay by
// card or in cash, take the receipt and the bag. A restaurant takes the order at the counter,
// you pay, wait, and take the food. A vending machine takes coins; the thing drops and you bend
// down for it. Walking out with something not paid for sets off the alarm: shoplifting.
// What was bought goes into the bag (inventory.js) and is eaten or drunk later: H (or RB) takes
// it out, it is opened (a packet torn, a can's tab cracked, a cap twisted, a wrapper peeled),
// eaten or drunk bite by bite, and the empty thing goes in a bin if one is near, or on the ground.
//
// For other modules:
//   game.shopping.busy             an action, a shelf or a counter has the player (the gun stays away)
//   game.shopping.cart             the things taken and not paid for: [{ good, mesh }]
//   game.shopping.bag              the bag (inventory.js); game.player.consume(item) eats
//   game.shopping.deliver(good)    a courier's delivery into the bag (phone/rides.js)
//   game.shopping.inStore()        the open building the player is in, if it is a shop
// Hold Space (A on a pad) or keep E held to hurry any of it; X (hold B) leaves a shelf or a
// counter, puts things back, or stops eating.
//
// Cost: nothing at all away from shops (one test of a flag a frame). Near one: the few meshes in
// the hands and on the shelf in front of the player, two IK targets, one additive pose layer.
// The Mini edition keeps the same rules with less of it (no queue, fewer litter, shorter shots).

import * as THREE from 'three';
import { MINI } from '../../core/edition.js';
import { CHAINS } from '../../data/chains.js';
import { goodsFor, counterGoods, goodOf, EDIBLE } from './goods.js';
import { itemMesh, basketMesh, bagMesh, receiptMesh, cardMesh, cashMesh, coinMesh, coolerDoorMesh, trayMesh } from './meshes.js';
import { Bag } from './inventory.js';
import { P } from '../figure.js';
import { pickLook } from '../humanroster.js';
import { PROP } from '../../world/lots.js';
import { usd } from '../prices.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _y = new THREE.Vector3(0, 1, 0);
const c01 = (x) => Math.max(0, Math.min(1, x)), ss = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const CARD_FROM = usd('retail', 10);      // (round 31: 2026 dollars, prices.js) from this much the keeper expects a card
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// the shelves you can take things from: shelf heights (m over the floor), how far in front of the
// prop's middle the goods stand, whether both faces are shelves, the room for a row of goods
const SHELF = {
    gondola: { lv: [0.17, 0.57, 1.0], z: 0.3, two: true, w: 2.0 }, shelf: { lv: [0.13, 0.58, 1.03, 1.43], z: 0.08, w: 1.7 },
    endcap: { lv: [0.17, 0.62, 1.07], z: 0.14, w: 0.8 }, candy: { lv: [0.3, 0.68, 1.06], z: 0.04, w: 0.5 }, magrack: { lv: [0.45, 0.85, 1.2], z: 0.02, w: 1.0 },
    techtable: { lv: [0.9], z: 0, w: 1.4, top: true },
};
const COOL = { cooler: { lv: [0.27, 0.67, 1.07, 1.47], z: 0.06, w: 1.0, door: [0.62, 1.62, 0.24] }, drinks: { lv: [0.38, 0.78, 1.18, 1.58], z: 0.2, w: 1.0, door: [0.58, 1.6, 0.3] }, freezer: { lv: [0.58], z: 0, w: 1.2, lid: true } };
const VEND = { lv: [1.4, 1.12, 0.84], z: 0.3, w: 0.5, x: -0.12, slot: [0.33, 1.05, 0.42], pad: [0.33, 1.25, 0.42], tray: [-0.12, 0.24, 0.36] };
const BROWSE_KINDS = new Set(Object.keys(SHELF));
// (integration: sbs-r30-details stocks the fittings by brand, gondola_chips, cooler_coke, candy_b, endcap_soda ...:
// each is read as its base kind here, so the shelves, fridges and racks can still be taken from)
const kindOf = (t) => { t = String(t || ''); return SHELF[t] || COOL[t] || PROPS_D[t] ? t : t.replace(/_[a-z0-9]+$/, ''); };
const SHOP_KINDS = new Set(['shop', 'petrol', 'restaurant']);
const LITTER_MAX = MINI ? 4 : 16, LITTER_SECS = MINI ? 90 : 300;
const BITES = { drink: 3, food: 4, health: 1 };
const OPEN_SECS = { tear: 0.9, tab: 0.6, cap: 0.8, unwrap: 1.0, lid: 0.5, box: 0.6, none: 0.4 };

export class Shopping {
    constructor(game) {
        this.game = game;
        this.perfName = 'shopping';
        this.bag = new Bag(game);
        this.act = null; this.choice = null; this.browsing = null;
        this.cart = []; this.cartStore = -1; this.cartChain = null; this.basket = null; this.carried = null;
        this.hold = { R: null, L: null };
        this.ikR = { p: new THREE.Vector3(), w: 0 }; this.ikL = { p: new THREE.Vector3(), w: 0 };
        this.crouch = 0; this.crouchV = 0; this.tip = 0; this.tipV = 0; this.mouth = 0; this.carryL = 0;
        this.lookP = new THREE.Vector3(); this.looking = false;
        this.shot = null; this.camW = 0; this.camFrom = new THREE.Vector3(); this.camAt = new THREE.Vector3();
        this.litter = [];
        this.door = null; this.doorOpen = null; this.doorUntil = 0;
        this.alarmT = 0; this.stats = { bought: 0, paid: 0, scanned: 0, stolen: 0, eaten: 0, vended: 0, doors: 0, shelves: 0, fridges: 0, littered: 0, binned: 0, queued: 0, orders: 0 };
        this.layer = { fn: (o) => this.pose(o), t: 0, secs: 1e12, w: 1 };
        this.prevAx = 0; this.eHeldT = 0;
        this.hook();
    }

    // ------------------------------------------------------------------ hooks into the other systems
    hook() {
        const g = this.game, I = g.interiors, pe = g.people;
        if (pe) { const prev = pe.handsHook; pe.handsHook = (fig, an) => { if (prev) prev(fig, an); this.hands(fig, an); }; }
        if (I && I.handlers) {
            const H = I.handlers, S = this;
            for (const k of ['buy', 'fuelshop', 'food', 'drink']) H[k] = { label: (it, o) => S.counterLabel(it, o, k), use: (it, o) => S.counter(it, o, k) };
            H.drinks = { label: (it) => `E: open the ${kindOf(it.t) === 'freezer' ? 'freezer' : 'fridge'} (cold drinks)`, use: (it, o) => S.browse(it, o, 'cool') };
            H.vending = { label: () => 'E: the vending machine (coins)', use: (it, o) => S.browse(it, o, 'vend') };
            H.browse = { label: (it, o) => S.shelfLabel(it, o), use: (it, o) => S.browse(it, o, 'shelf') };
            H.baskets = { label: () => (S.basket ? (S.cart.length ? null : 'E: put the basket back') : 'E: take a basket (for more than two things)'), use: (it) => S.basketTake(it) };
            // the shelves of a shop's room are shelves you can take things from
            I.onFurnish.push((o, s, plan, F) => this.tagShop(o, F));
            for (const o of I.list || []) for (const F of o.floors.values()) this.tagShop(o, F);
            // a shop's front door: the hand on the handle first (interiors.doors asks)
            I.doorGate = (o, d, dist, veh) => this.doorGate(o, d, dist, veh);
            // (the Mini edition opens only the shop at whose door the player stands: interiors.choose asks)
            I.miniOpen = (P) => this.miniShopAt(P);
        }
    }
    isShop(o) {
        const B = o && o.B, sp = B && B.special;
        if (!B) return false;
        if (sp && (SHOP_KINDS.has(sp.kind) || sp.chain)) return true;
        const g = this.game;
        return !!(g.stores && g.stores.chainOf && g.stores.chainOf(o));
    }
    tagShop(o, F) {
        if (!this.isShop(o)) return;
        for (const it of F.items) {
            if (it.use) continue;
            if (BROWSE_KINDS.has(kindOf(it.t))) { it.use = 'browse'; F.uses.push(it); } else if (it.t === 'baskets') { it.use = 'baskets'; F.uses.push(it); }
        }
    }
    inStore() { const I = this.game.interiors, ins = I && I.inside; return ins && this.isShop(ins.o) ? ins.o : null; }
    chainOf(o) { const S = this.game.stores; return S && S.chainOf ? S.chainOf(o) : null; }
    // (the Mini edition) the shop building whose door the player is at, to open just that one
    miniShopAt(P) {
        const g = this.game, S = g.stores;
        // (on foot only: driving past a shop opens nothing)
        if (!S || g.mode !== 'foot') { const ins = g.interiors.inside; return ins ? ins.o.id : -1; }
        let best = -1, bd = 26 * 26;
        for (const s of S.near || []) if (s.place) { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; best = s.place.id; } }
        const ins = this.game.interiors.inside;
        return best >= 0 ? best : ins ? ins.o.id : -1;
    }

    get busy() { return !!(this.act || this.choice || this.browsing); }
    get handsFull() { return this.busy || !!this.hold.R || !!this.hold.L; }
    blocks() { return this.busy; }

    // ------------------------------------------------------------------ the pose: crouch, stretch, the basket arm, the mouth
    pose(o) {
        const k = this.crouchV, t = this.tipV;
        if (k > 0.001) { o[P.Y] -= 0.36 * k; o[P.LHP] += 1.05 * k; o[P.RHP] += 0.95 * k; o[P.LK] += 1.75 * k; o[P.RK] += 1.6 * k; o[P.LA] -= 0.7 * k; o[P.RA] -= 0.62 * k; o[P.SP] += 0.42 * k; o[P.PITCH] += 0.1 * k; }
        if (t > 0.001) { o[P.Y] += 0.045 * t; o[P.LA] += 0.4 * t; o[P.RA] += 0.4 * t; o[P.SP] -= 0.06 * t; }
        if (this.carryL > 0.001) { o[P.LE] += 0.55 * this.carryL; o[P.LSR] += 0.12 * this.carryL; o[P.LSP] += 0.15 * this.carryL; }
        if (this.mouth > 0.001) { o[P.MOUTH] += this.mouth; o[P.BLINK] += 0.25 * this.mouth; }
    }
    hands(fig, an) {
        if (!an.adds.includes(this.layer)) an.adds.push(this.layer);
        if (this.ikR.w > 0.01) fig.setIK('handR', this.ikR.p, Math.min(1, this.ikR.w));
        if (this.ikL.w > 0.01) fig.setIK('handL', this.ikL.p, Math.min(1, this.ikL.w));
        if (this.looking) an.lookAt(this.lookP, 1);
    }

    // ------------------------------------------------------------------ the chooser at the bottom of the screen
    ui() {
        if (this.el || typeof document === 'undefined') return this.el;
        const el = document.createElement('div');
        el.id = 'shopui';
        Object.assign(el.style, { position: 'absolute', left: '50%', bottom: '13%', transform: 'translateX(-50%)', padding: '0.5rem 1rem', background: 'rgba(5,26,83,0.86)', color: '#fff', border: '2px solid #00ABEB', borderRadius: '0.6rem', font: '600 1rem/1.35 system-ui, sans-serif', textAlign: 'center', pointerEvents: 'none', zIndex: 30, maxWidth: '86vw', display: 'none' });
        (document.getElementById('hud') || document.body).appendChild(el);
        this.el = el;
        return el;
    }
    showChoice() {
        const el = this.ui(), c = this.choice || this.browsing;
        if (!el) return;
        if (!c || !c.items || !c.items.length) { el.style.display = 'none'; return; }
        const it = c.items[c.sel];
        const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
        el.innerHTML = `<div style="font-size:0.8rem;color:#FFC837;letter-spacing:0.04em">${esc(c.title)}</div><div style="font-size:1.15rem">&#9664;&nbsp; ${esc(it.label)}${it.price ? ` <b style="color:#FFC837">${money(it.price)}</b>` : ''} &nbsp;&#9654;</div>` +
            `<div style="font-size:0.78rem;opacity:0.85">${esc(it.sub || '')}${it.sub ? ' &middot; ' : ''}${c.sel + 1} of ${c.items.length} &middot; ${esc(c.keys || 'E: take   X: done')}</div>`;
        el.style.display = 'block';
        el.dataset.sel = it.id || '';
    }
    hideChoice() { if (this.el) this.el.style.display = 'none'; }
    stepSel(c, d) { if (!c || !c.items.length) return; c.sel = (c.sel + d + c.items.length) % c.items.length; if (this.game.audio && this.game.audio.click) this.game.audio.click(); if (c.onSel) c.onSel(c.sel); this.showChoice(); }
    readChoice(c) {
        const inp = this.game.input, s = inp.state;
        let d = 0;
        const ax = s.moveX;
        if (Math.abs(ax) > 0.6 && Math.abs(this.prevAx) <= 0.6) d = ax > 0 ? 1 : -1;
        this.prevAx = ax;
        if (inp.consume('weaponNext') || inp.consume('radioNext')) d = 1;
        if (inp.consume('weaponPrev') || inp.consume('radioPrev')) d = -1;
        if (d) this.stepSel(c, d);
        if (inp.consume('start')) return 'pick';
        if (inp.consume('cancel') || Math.abs(s.moveY) > 0.7) return 'back';
        return null;
    }

    // ------------------------------------------------------------------ the action engine
    // steps: [{ d: seconds, start(), on(u, dt), end(), wait() }]; Space or E held hurries them.
    run(name, steps, opts = {}) {
        if (this.act && this.act.opts.onAbort) this.act.opts.onAbort();
        this.act = { name, steps, i: 0, t: 0, opts };
        const s = steps[0];
        if (s && s.start) s.start();
    }
    speed() {
        const g = this.game, inp = g.input;
        const hurry = inp.state.jump > 0.5 || inp.down('Space') || this.eHeldT > 0.3;
        return hurry ? 3.2 : 1;
    }
    stepAct(dt) {
        const a = this.act;
        if (!a) return;
        let s = a.steps[a.i];
        a.t += dt * this.speed();
        const u = s.d > 0 ? c01(a.t / s.d) : 1;
        if (s.on) s.on(u, dt);
        if (u >= 1 && (!s.wait || s.wait())) {
            if (s.end) s.end();
            if (this.act !== a) return;       // (an end that started another action)
            a.i++; a.t = 0;
            if (a.i >= a.steps.length) { this.act = null; if (a.opts.done) a.opts.done(); return; }
            s = a.steps[a.i];
            if (s.start) s.start();
        }
    }
    abort() {
        const a = this.act;
        this.act = null;
        if (a && a.opts.onAbort) a.opts.onAbort();
        this.ikR.w = 0; this.ikL.w = 0; this.crouch = 0; this.tip = 0; this.shot = null; this.looking = false;
    }

    // ------------------------------------------------------------------ geometry of a prop
    frame(it, two) {
        const pl = this.game.player;
        let fx = Math.sin(it.rot || 0), fz = Math.cos(it.rot || 0);
        if (two && (pl.pos.x - it.x) * fx + (pl.pos.z - it.z) * fz < 0) { fx = -fx; fz = -fz; }
        return { fx, fz, rx: fz, rz: -fx, x: it.x, y: it.y, z: it.z };
    }
    at(F, side, up, fwd, out = new THREE.Vector3()) { return out.set(F.x + F.rx * side + F.fx * fwd, F.y + up, F.z + F.rz * side + F.fz * fwd); }
    // where the player stands in front of a prop, facing it
    standAt(F, dist) { return { x: F.x + F.fx * dist, z: F.z + F.fz * dist, yaw: Math.atan2(-F.fx, -F.fz) }; }
    approach(st, secs = 0.35) {
        const pl = this.game.player, from = { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw };
        const far = Math.hypot(st.x - from.x, st.z - from.z) > 1.2;      // (only a small step: never through the shelf)
        return { d: secs, on: (u) => { const k = ss(u); if (!far) { pl.pos.x = from.x + (st.x - from.x) * k; pl.pos.z = from.z + (st.z - from.z) * k; } pl.yaw = from.yaw + wrap(st.yaw - from.yaw) * k; pl.vel.set(0, pl.vel.y, 0); } };
    }
    // a close camera on a point: over the player's shoulder (side 1 right, -1 left), a little behind, looking at it
    closeUp(at, side = 1, dist = 1.35, up = 0.25) {
        const pl = this.game.player, hx = pl.pos.x, hz = pl.pos.z, hy = pl.pos.y + 1.5;
        let dx = at.x - hx, dz = at.z - hz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const rx = dz * side, rz = -dx * side, back = Math.max(0.45, dist * 0.6);
        const from = this.camFrom.set(hx + rx * 0.7 - dx * back, hy + up, hz + rz * 0.7 - dz * back);
        this.camAt.copy(at);
        this.shot = { from, at: this.camAt };
    }

    // a close camera from in front of the player, three quarters on (eating, drinking, opening)
    faceShot(at) {
        const pl = this.game.player, f = pl.yaw + 0.55;
        this.camFrom.set(pl.pos.x + Math.sin(f) * 1.15, pl.pos.y + 1.55, pl.pos.z + Math.cos(f) * 1.15);
        this.camAt.copy(at);
        this.shot = { from: this.camFrom, at: this.camAt };
    }
    // ------------------------------------------------------------------ the shelves, the fridges, the vending machines
    shelfLabel(it, o) {
        if (this.full()) return 'Your hands are full: take a basket by the door, or pay at the till';
        return `E: look at the ${kindOf(it.t) === 'candy' ? 'sweets by the till' : kindOf(it.t) === 'magrack' ? 'magazines and snacks' : kindOf(it.t) === 'techtable' ? 'phones on the table' : 'shelf'}`;
    }
    full() { return this.cart.length >= (this.basket ? (MINI ? 8 : 12) : 2); }
    goodsAt(o, kind, it) {
        const C = this.chainOf(o), sp = o.B.special;
        let list;
        if (kind === 'vend') list = counterGoods('vending');
        else if (kind === 'cool') list = C ? goodsFor(C, 'cooler') : counterGoods('drinks');
        else {
            list = C ? goodsFor(C, 'shelf') : counterGoods(sp && sp.kind === 'petrol' ? 'fuelshop' : 'buy').filter((x) => x.where === 'shelf');
            if (it && kindOf(it.t) === 'candy') list = list.filter((x) => x.kind === 'food');
            if (it && kindOf(it.t) === 'techtable') { const ph = list.filter((x) => x.kind === 'phone'); if (ph.length) list = ph; }
        }
        if (!list.length && kind === 'cool') list = counterGoods('drinks');
        if (!list.length && kind === 'shelf') list = counterGoods('buy').filter((x) => x.where === 'shelf');
        // each shelf a few of them, a different few by where it stands
        const n = MINI ? 4 : 6;
        if (list.length > n && it) { const h = Math.abs(Math.floor(it.x * 7.1 + it.z * 3.3)) % list.length; list = [...list.slice(h), ...list.slice(0, h)].slice(0, n); }
        return list;
    }
    browse(it, o, kind) {
        const g = this.game;
        if (this.busy) return;
        if (kind !== 'vend' && this.full()) { g.ui.message(this.basket ? 'The basket is full: pay for these first' : 'Your hands are full: take a basket by the door, or pay at the till', 3); return; }
        const def = kind === 'vend' ? VEND : kind === 'cool' ? COOL[kindOf(it.t)] || COOL.cooler : SHELF[kindOf(it.t)] || SHELF.shelf;
        const goods = this.goodsAt(o, kind, it);
        if (!goods.length) { g.ui.message('Nothing here you can take', 2); return; }
        const F = this.frame(it, def.two);
        // the goods, laid out on the shelves: rows by height, across the width
        const L = def.lv.length, cols = Math.ceil(goods.length / L), sp = Math.min(0.42, (def.w * 0.85) / Math.max(1, cols));
        const meshes = [], slots = [];
        goods.forEach((gd, i) => {
            const lv = def.lv[i % L], col = Math.floor(i / L);
            const side = (def.x || 0) + (col - (cols - 1) / 2) * sp + (L > 1 ? ((i % L) - (L - 1) / 2) * 0.04 : 0);
            const p = this.at(F, side, lv, def.z);
            const m = itemMesh(gd);
            m.position.copy(p); m.rotation.y = Math.atan2(F.fx, F.fz);
            if (gd.shape === 'bar' || gd.shape === 'wrap') m.rotation.y += Math.PI / 2;
            g.scene.add(m); meshes.push(m); slots.push({ p, lv, side });
        });
        const stand = this.standAt(F, (kind === 'vend' ? 0.4 : (PROPS_D[kindOf(it.t)] || 0.5) / 2) + 0.55);
        const b = this.browsing = {
            kind, it, o, F, def, goods, meshes, slots, sel: 0, title: kind === 'vend' ? 'Vending machine: coins' : kind === 'cool' ? 'The fridge' : 'On the shelf',
            keys: kind === 'vend' ? 'E: buy   X: done' : 'E: take   X: done', door: null,
            items: goods.map((gd, i) => ({ id: gd.id, label: gd.name, price: gd.price, sub: kind === 'vend' ? 'paid here' : ['low shelf', 'middle shelf', 'top shelf', 'top shelf'][Math.min(3, i % L === 0 ? 0 : i % L === L - 1 ? 2 : 1)] })),
            onSel: (i) => this.closeUp(slots[i].p, 1, 1.4, 0.1),
        };
        // the middle shelf first
        b.sel = Math.min(goods.length - 1, Math.floor(L / 2));
        if (kind !== 'vend') this.stats[kind === 'cool' ? 'fridges' : 'shelves']++;
        const steps = [this.approach(stand)];
        this.looking = true; this.lookP.copy(slots[b.sel].p);
        if (def.door) steps.push(...this.coolerOpen(b));
        this.run('browse', steps, { done: () => { b.onSel(b.sel); this.showChoice(); } });
        this.closeUp(slots[b.sel].p, 1, 1.5, 0.15);
        if (g.weapons) g.weapons.hide();
    }
    // the glass door of a fridge: the left hand to the handle, pulled open on its hinge
    coolerOpen(b) {
        const g = this.game, F = b.F, [w, h, y0] = b.def.door;
        const door = coolerDoorMesh(w, h);
        const hinge = this.at(F, -w / 2 - 0.02, y0, (PROPS_D[kindOf(b.it.t)] || 0.75) / 2 + 0.01);
        door.position.copy(hinge);
        g.scene.add(door);
        b.door = door;
        const handle = () => this.at(F, -w / 2 + (w - 0.06) * Math.cos(door.userData.a || 0), y0 + h * 0.42, (PROPS_D[kindOf(b.it.t)] || 0.75) / 2 + 0.04 + (w - 0.06) * Math.sin(door.userData.a || 0), _v2);
        const yaw0 = Math.atan2(F.fx, F.fz);
        const setA = (a) => { door.userData.a = a; door.rotation.y = yaw0 - a; };
        setA(0);
        return [
            { d: 0.35, on: (u) => { this.ikL.p.copy(handle()); this.ikL.w = ss(u); } },
            { d: 0.5, start: () => { if (g.audio) g.audio.tone(180, 0.05, 0.12, 'triangle', -40); }, on: (u) => { setA(ss(u) * 1.45); this.ikL.p.copy(handle()); this.ikL.w = 1 - ss((u - 0.6) / 0.4); } },
        ];
    }
    coolerClose(b) {
        const door = b.door;
        if (!door) return [];
        const g = this.game, F = b.F, yaw0 = Math.atan2(F.fx, F.fz), a0 = door.userData.a || 1.45;
        return [{ d: 0.4, on: (u) => { door.rotation.y = yaw0 - a0 * (1 - ss(u)); }, end: () => { g.scene.remove(door); if (g.audio) g.audio.tone(140, 0.07, 0.08, 'sine'); } }];
    }
    endBrowse(after) {
        const b = this.browsing;
        if (!b) return;
        this.browsing = null;
        this.hideChoice();
        const clear = () => { for (const m of b.meshes) if (m.parent === this.game.scene) this.game.scene.remove(m); };
        const steps = this.coolerClose(b);
        if (!steps.length) { clear(); this.shot = null; this.looking = false; if (after) after(); return; }
        this.run('close', steps, { done: () => { clear(); this.shot = null; this.looking = false; if (after) after(); } });
    }
    // E at a shelf: the hand to it (a crouch for the low shelf, a stretch for the top), the thing taken
    take(b, i) {
        const g = this.game, gd = b.goods[i], slot = b.slots[i], mesh = b.meshes[i];
        if (!mesh || mesh.userData.taken) return;
        if (b.kind === 'vend') return this.vend(b, i);
        if (this.full()) { g.ui.message(this.basket ? 'The basket is full: pay for these first' : 'Both hands are full: a basket by the door holds more', 3); return; }
        const low = slot.p.y - g.player.pos.y;
        const crouch = low < 0.45 ? 1 : low < 0.75 ? 0.45 : 0, tip = low > 1.3 ? 1 : 0;
        const grip = slot.p.clone().add(_v.set(b.F.fx * 0.06, 0.06, b.F.fz * 0.06));
        this.lookP.copy(slot.p); this.looking = true;
        this.closeUp(slot.p, 1, 1.4, low < 0.5 ? -0.2 : 0.15);
        const steps = [];
        // (two things in the hands, no basket: the first goes to the left hand)
        if (!this.basket && this.hold.R && !this.hold.L) steps.push(this.swapToLeft());
        steps.push(
            { d: 0.5, start: () => { this.crouch = crouch; this.tip = tip; }, on: (u) => { this.ikR.p.copy(grip); this.ikR.w = ss(u / 0.8); } },
            { d: 0.18, start: () => { mesh.userData.taken = true; this.hold.R = mesh; this.hold.Rgood = gd; if (g.audio) g.audio.tone(900 + Math.random() * 300, 0.03, 0.05, 'triangle'); } },
            { d: 0.4, start: () => { this.crouch = 0; this.tip = 0; }, on: (u) => { this.ikR.w = 1 - ss(u); } },
        );
        if (this.basket) steps.push(this.intoBasket());
        this.run('take', steps, { done: () => { this.addCart(gd, b.o); b.items[i].label = `(taken) ${gd.name}`; this.showChoice(); } });
        this.hideChoice();
    }
    swapToLeft() { return { d: 0.3, on: (u) => { const fig = this.fig(); if (!fig) return; this.ikL.p.copy(fig.f.gR.p); this.ikL.w = ss(u) * (1 - ss((u - 0.7) / 0.3)); }, end: () => { this.hold.L = this.hold.R; this.hold.Lgood = this.hold.Rgood; this.hold.R = null; this.hold.Rgood = null; this.ikL.w = 0; } }; }
    intoBasket() {
        return { d: 0.35, on: (u) => { const fig = this.fig(); if (!fig) return; this.ikR.p.copy(fig.f.gL.p).y -= 0.12; this.ikR.w = Math.sin(u * Math.PI); },
            end: () => { const m = this.hold.R; this.hold.R = null; this.hold.Rgood = null; this.ikR.w = 0; if (m && this.basket) this.putInBasket(m); } };
    }
    putInBasket(m) {
        const n = this.basket.userData.n = (this.basket.userData.n || 0) + 1;
        if (m.parent) m.parent.remove(m);
        m.position.set(((n - 1) % 3 - 1) * 0.12, 0.02 + Math.floor((n - 1) / 6) * 0.08, (Math.floor((n - 1) / 3) % 2 - 0.5) * 0.12);
        m.rotation.set(0, (n % 2) * 0.6, m.userData.h > 0.15 ? Math.PI / 2 : 0);
        if (m.userData.h > 0.15) m.position.y += 0.04;
        this.basket.add(m);
    }
    addCart(gd, o) {
        const C = this.chainOf(o);
        if (!this.cart.length) { this.cartStore = o.id; this.cartChain = C ? C.id : null; }
        this.cart.push({ good: gd, mesh: null, o });
        this.stats.bought++;
    }
    // the basket from the stack by the door: a bend, the handle into the left hand
    basketTake(it) {
        const g = this.game;
        if (this.busy) return;
        if (this.basket) {
            if (this.cart.length) { g.ui.message('Pay for what is in it first (or X to put it all back)', 3); return; }
            const p = new THREE.Vector3(it.x, it.y + 0.55, it.z);
            this.run('basket', [{ d: 0.45, start: () => { this.crouch = 0.5; }, on: (u) => { this.ikL.p.copy(p); this.ikL.w = ss(u); } }, { d: 0.3, start: () => { this.dropBasket(); this.crouch = 0; }, on: (u) => { this.ikL.w = 1 - ss(u); } }]);
            return;
        }
        if (this.hold.L) { g.ui.message('Put down what is in your left hand first: pay for it, or X to put it back', 3); return; }
        const p = new THREE.Vector3(it.x, it.y + 0.6, it.z);
        this.looking = true; this.lookP.copy(p);
        this.closeUp(p, -1, 1.3, 0.1);
        this.run('basket', [
            { d: 0.45, start: () => { this.crouch = 0.55; }, on: (u) => { this.ikL.p.copy(p); this.ikL.w = ss(u); } },
            { d: 0.15, start: () => { this.basket = basketMesh(); this.game.scene.add(this.basket); if (g.audio) g.audio.tone(320, 0.04, 0.08, 'square'); } },
            { d: 0.4, start: () => { this.crouch = 0; }, on: (u) => { this.ikL.w = 1 - ss(u); } },
        ], { done: () => { this.shot = null; this.looking = false; if (this.hold.R) this.run('take', [this.intoBasket()]); } });
    }
    dropBasket() { if (this.basket && this.basket.parent) this.basket.parent.remove(this.basket); this.basket = null; }
    // X with things taken and not paid for: put them all back (each where it came from, in the game's eyes)
    putBack() {
        const g = this.game;
        if (!this.cart.length && !this.basket) return false;
        this.run('putback', [{ d: 0.5, on: (u) => { this.crouch = 0.3 * Math.sin(u * Math.PI); } }], { done: () => { this.clearCart(); g.ui.message('You put it all back', 2); } });
        return true;
    }
    clearCart() {
        for (const k of ['R', 'L']) { const m = this.hold[k]; if (m && m.parent) m.parent.remove(m); this.hold[k] = null; this.hold[k + 'good'] = null; }
        for (const c of this.cart) if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh);
        this.dropBasket();
        this.cart = []; this.cartStore = -1; this.cartChain = null; this.carryL = 0;
    }

    // a vending machine: coins in, the button, the thunk, a bend down to the tray
    vend(b, i) {
        const g = this.game, gd = b.goods[i], slot = b.slots[i], mesh = b.meshes[i], F = b.F;
        if (g.money < gd.price) { g.ui.message(`Not enough coins: that costs ${money(gd.price)}`, 2.5); if (g.audio) g.audio.beep(3); return; }
        if (this.bag.count >= 12 && !this.hold.R) { g.ui.message('Your bag is full: eat or drink something first (H)', 3); return; }
        const coinP = this.at(F, VEND.slot[0], VEND.slot[1], VEND.slot[2]), padP = this.at(F, VEND.pad[0], VEND.pad[1], VEND.pad[2]), tray = this.at(F, VEND.tray[0], VEND.tray[1], VEND.tray[2]);
        const coin = coinMesh(); let from = null;
        this.hideChoice();
        this.run('vend', [
            { d: 0.45, start: () => { this.hold.R = coin; g.scene.add(coin); this.closeUp(coinP, 1, 1.2, 0); this.lookP.copy(coinP); }, on: (u) => { this.ikR.p.copy(coinP); this.ikR.w = ss(u); } },
            { d: 0.3, start: () => { g.money -= gd.price; if (g.audio) { g.audio.tone(2400, 0.04, 0.05, 'triangle'); g.audio.tone(1800, 0.03, 0.06, 'triangle'); } this.hold.R = null; g.scene.remove(coin); } },
            { d: 0.35, on: (u) => { this.ikR.p.copy(padP); this.ikR.w = 1; this.lookP.copy(padP); }, end: () => { if (g.audio) g.audio.beep(0); } },
            { d: 0.55, start: () => { this.ikR.w = 0.4; from = mesh.position.clone(); this.closeUp(tray, 1, 1.3, -0.25); this.lookP.copy(tray); }, on: (u) => { const k = u * u; mesh.position.lerpVectors(from, tray, k); mesh.rotation.x = u * 2.5; this.ikR.w = 0.4 * (1 - u); }, end: () => { if (g.audio) g.audio.tone(90, 0.12, 0.12, 'sine', -30); } },
            { d: 0.55, start: () => { this.crouch = 1.1; }, on: (u) => { this.ikR.p.copy(tray).y += 0.05; this.ikR.w = ss(u); } },
            { d: 0.15, start: () => { mesh.userData.taken = true; mesh.rotation.set(0, 0, 0); this.hold.R = mesh; this.hold.Rgood = gd; } },
            { d: 0.45, start: () => { this.crouch = 0; }, on: (u) => { this.ikR.w = 1 - ss(u); } },
            ...this.stowSteps(),
        ], { done: () => { this.stats.vended++; this.bag.add(gd); b.items[i].label = `(another) ${gd.name}`; this.restock(b, i); this.showChoice(); } });
    }
    restock(b, i) { const gd = b.goods[i], m = itemMesh(gd); m.position.copy(b.slots[i].p); m.rotation.y = Math.atan2(b.F.fx, b.F.fz); this.game.scene.add(m); b.meshes[i] = m; b.items[i].label = gd.name; }
    // the thing in the right hand goes into the bag at the hip
    stowSteps() {
        return [{ d: 0.4, on: (u) => { const pl = this.game.player, r = pl.yaw; this.ikR.p.set(pl.pos.x - Math.cos(r) * 0.3, pl.pos.y + 0.9, pl.pos.z + Math.sin(r) * 0.3); this.ikR.w = Math.sin(u * Math.PI); },
            end: () => { const m = this.hold.R; if (m && m.parent) m.parent.remove(m); this.hold.R = null; this.hold.Rgood = null; this.ikR.w = 0; if (this.game.audio) this.game.audio.tone(260, 0.03, 0.07, 'triangle'); } }];
    }

    // ------------------------------------------------------------------ the counter: orders, the till
    counterLabel(it, o, kind) {
        if (this.cart.length && this.cartStore === o.id) return `E: pay for ${this.cart.length === 1 ? 'it' : `the ${this.cart.length} things`} (${money(this.cartTotal())})`;
        const C = this.chainOf(o);
        const rest = (C && C.use === 'restaurant') || kind === 'food' || kind === 'drink';
        return rest ? `E: order at the counter${C ? ` of ${C.name}` : ''}` : 'E: the till (order hot food, pay)';
    }
    cartTotal() { let t = 0; for (const c of this.cart) t += c.good.price; return t; }
    counterGoods(o, kind) {
        const C = this.chainOf(o);
        if (C) return { C, list: [...goodsFor(C, 'counter'), ...goodsFor(C, 'service')] };
        return { C: null, list: counterGoods(kind).filter((x) => kind === 'food' || kind === 'drink' || x.where === 'counter') };
    }
    counter(it, o, kind) {
        const g = this.game;
        if (this.busy) return;
        if (this.cart.length && this.cartStore !== o.id) { g.ui.message('What you carry is from another shop: take it back there (or X to drop it)', 3); return; }
        const { C, list } = this.counterGoods(o, kind);
        const items = [];
        if (this.cart.length) items.push({ id: 'pay', label: `Pay for ${this.cart.length === 1 ? this.cart[0].good.name : `${this.cart.length} things`}`, price: this.cartTotal(), sub: g.money >= this.cartTotal() ? (this.cartTotal() < CARD_FROM ? 'cash' : 'card') : 'not enough money', pay: true });
        for (const gd of list) items.push({ id: gd.id, label: gd.kind === 'clothes' ? gd.name : `${C && C.use === 'restaurant' || kind === 'food' || kind === 'drink' ? 'Order' : 'Ask for'}: ${gd.name}`, price: gd.price, sub: gd.kind === 'service' ? 'done once paid' : gd.kind === 'clothes' ? 'walk through' : 'made for you', good: gd });
        if (!items.length) { g.ui.message('"Bring what you want to the till."', 2.5); return; }
        const F = this.frame(it, false);
        const stand = this.standAt(F, 0.35 + 0.55);
        const top = this.at(F, 0, 1.0, 0);
        this.looking = true; this.lookP.copy(this.keeperOf(o, it) ? this.keeperOf(o, it).fig.pos : top).y += 1.55;
        this.closeUp(top, -1, 1.6, 0.35);
        this.choice = { o, it, kind, C, F, items, sel: 0, title: C ? C.name : 'At the counter', keys: 'E: choose   X: done' };
        this.run('counter', [this.approach(stand)], { done: () => this.showChoice() });
        if (g.weapons) g.weapons.hide();
    }
    choose(c, item) {
        const g = this.game;
        if (item.pay) { this.choice = null; this.hideChoice(); this.checkout(c.o, c.it, c.kind); return; }
        const gd = item.good;
        if (gd.kind === 'clothes') {
            this.choice = null; this.hideChoice(); this.shot = null; this.looking = false;
            const st = g.style; if (st && g.stores) { g.stores.buyItem(CHAINS[c.C.id], gd.src, { till: true }); } else g.ui.message('The clothing aisle is closed today', 2.5);
            return;
        }
        if (this.cart.length >= (MINI ? 8 : 12)) { g.ui.message('That is a lot: pay for these first', 2.5); return; }
        this.addCart({ ...gd, made: true }, c.o);
        this.stats.orders++;
        if (g.audio) g.audio.click();
        g.ui.message(`"${gd.kind === 'service' ? 'Sure, once it is paid for.' : 'Coming right up.'}"`, 1.6);
        // the list again, with "Pay" first
        const pay = { id: 'pay', label: `Pay for ${this.cart.length === 1 ? this.cart[0].good.name : `${this.cart.length} things`}`, price: this.cartTotal(), sub: g.money >= this.cartTotal() ? (this.cartTotal() < CARD_FROM ? 'cash' : 'card') : 'not enough money', pay: true };
        if (c.items[0] && c.items[0].pay) c.items[0] = pay; else c.items.unshift(pay);
        c.sel = 0;
        this.showChoice();
    }
    keeperOf(o, it) {
        let best = null, bd = 9;
        for (const F of o.floors.values()) for (const a of F.actors) { const sp = a.spot; if (!sp || sp.role !== 'keeper') continue; const d = (sp.x - it.x) ** 2 + (sp.z - it.z) ** 2; if (d < bd) { bd = d; best = a; } }
        return best;
    }
    ctl(a, fn) {
        if (!a) return;
        if (!a.shopWrapped) { const orig = a.update; a.update = (dt, act) => { if (act.shopCtl) act.shopCtl(dt, act); else if (orig) orig(dt, act); }; a.shopWrapped = true; }
        a.shopCtl = fn;
        if (!fn) { a.fig.setIK('handR', null); a.fig.setIK('handL', null); a.anim.playUpperBody(null); }
    }
    // The till: a queue if someone is ahead, everything onto the counter, scanned, paid, the receipt and the bag.
    checkout(o, it, kind) {
        const g = this.game, F = this.frame(it, false), keeper = this.keeperOf(o, it);
        const C = this.chainOf(o), rest = (C && C.use === 'restaurant') || kind === 'food' || kind === 'drink';
        const top = F.y + 1.0, kp = keeper ? keeper.fig.pos : this.at(F, 0, 0, -0.78);
        const spot = (k) => this.at(F, -0.15 - (k % 6) * 0.14, 1.0, 0.12 + Math.floor(k / 6) * 0.12, new THREE.Vector3());
        const scanP = this.at(F, 0.3, 1.02, 0.0), packP = this.at(F, -0.95, 1.0, -0.05);
        const reader = this.at(F, 0.62, 1.08, 0.22);
        const total = this.cartTotal(), card = total >= CARD_FROM;
        const items = this.cart.slice();
        const steps = [];
        let kAnim = 0;
        const keeperDo = (fn) => this.ctl(keeper, fn);
        const keeperFace = (act, dt) => { act.anim.play('stand', {}, 0.3); const want = Math.atan2(g.player.pos.x - act.fig.pos.x, g.player.pos.z - act.fig.pos.z); act.fig.yaw += wrap(want - act.fig.yaw) * Math.min(1, dt * 5); };
        // someone ahead in the queue (not in the Mini edition): served, then off they go
        let q = null;
        if (!MINI && g.people && Math.random() < 0.5 && !rest) {
            steps.push({ d: 2.6, start: () => {
                q = g.people.actor(pickLook('ped'));
                q.fig.pos.copy(this.at(F, 0.05, 0, 0.78)); q.fig.pos.y = F.y; q.fig.yaw = Math.atan2(-F.fx, -F.fz);
                q.update = (dt, act) => { act.anim.play('stand', {}, 0.3); };
                this.stats.queued++;
                g.player.pos.x = F.x + F.fx * 1.95; g.player.pos.z = F.z + F.fz * 1.95;
                g.ui.message('Someone is being served: you wait your turn', 2.5);
                this.closeUp(q.fig.pos.clone().setY(F.y + 1.2), -1, 2.2, 0.4);
                keeperDo((dt, act) => { keeperFace(act, dt); act.anim.playUpperBody('give', 1); });
                q.anim.playUpperBody('give', 1);
            }, on: (u) => { if (u > 0.5 && !q.beeped) { q.beeped = true; if (g.audio) g.audio.beep(0); } } },
            { d: 1.6, start: () => { keeperDo(null); q.update = (dt, act) => { const d = Math.atan2(F.fx, F.fz); act.fig.yaw = d; act.fig.pos.x += F.fx * 1.3 * dt + F.rx * 0.6 * dt; act.fig.pos.z += F.fz * 1.3 * dt + F.rz * 0.6 * dt; act.anim.move(1.4, dt); }; },
                on: (u) => { const pl = g.player, st = this.standAt(F, 0.9); pl.pos.x += (st.x - pl.pos.x) * Math.min(1, u * 0.2); pl.pos.z += (st.z - pl.pos.z) * Math.min(1, u * 0.2); },
                end: () => { if (q) { g.people.release(q); q = null; } } });
        }
        // what is in the hands and the basket onto the counter
        const placed = [];
        items.forEach((c, k) => {
            if (c.good.made && !rest) return;      // (made at the counter: the keeper brings it)
            if (c.good.kind === 'service') return;
            const to = spot(k);
            steps.push({ d: 0.38, start: () => { this.closeUp(to, -1, 1.4, 0.2); this.lookP.copy(to); },
                on: (u) => { this.ikR.p.copy(to).y += 0.05; this.ikR.w = Math.sin(u * Math.PI) * 0.95 + 0.05; },
                end: () => { const m = this.meshOfCart(c); m.position.copy(to); m.rotation.set(0, Math.atan2(F.fx, F.fz) + (k % 2) * 0.4, 0); g.scene.add(m); c.mesh = m; placed.push(c); this.ikR.w = 0; } });
        });
        // in a shop, the hot food the keeper fetches first
        if (!rest) items.forEach((c, k) => {
            if (!c.good.made || c.good.kind === 'service') return;
            const to = spot(k);
            steps.push({ d: 1.1, start: () => { keeperDo((dt, act) => { act.anim.play('stand', {}, 0.3); act.fig.yaw += wrap(Math.atan2(-F.fx, -F.fz) + 0.6 - act.fig.yaw) * Math.min(1, dt * 6); act.anim.playUpperBody('reach', 0.3); }); },
                end: () => { const m = this.meshOfCart(c); m.position.copy(to); g.scene.add(m); c.mesh = m; placed.push(c); keeperDo((dt, act) => keeperFace(act, dt)); } });
        });
        // the scan: each thing past the scanner, a beep
        steps.push({ d: 0.01, start: () => { this.closeUp(scanP, -1, 1.7, 0.35); this.lookP.copy(scanP); this.ikR.w = 0; } });
        items.forEach((c) => {
            steps.push({ d: 0.5, start: () => { kAnim = 0; keeperDo((dt, act) => { keeperFace(act, dt); act.anim.playUpperBody('give', 0.6); if (c.mesh) act.fig.setIK('handR', c.mesh.position, 0.9); }); },
                on: (u) => { const m = c.mesh; if (!m) return; if (!m.userData.from) m.userData.from = m.position.clone(); if (u > 0.35) m.position.lerpVectors(m.userData.from, scanP, ss((u - 0.35) / 0.65)); if (u > 0.8 && !c.beeped) { c.beeped = true; this.stats.scanned++; if (g.audio) g.audio.beep(0); } },
                end: () => { if (c.mesh) { c.mesh.userData.from = null; c.mesh.position.lerp(packP, 0.85); } } });
        });
        // the money: enough, by card or in cash; or not enough
        steps.push({ d: 0.6, start: () => {
            keeperDo((dt, act) => keeperFace(act, dt));
            g.ui.message(`"That's ${money(total)}${card ? ', card or cash?' : '.'}"`, 2);
            if (g.money < total) return;
            const m = card ? cardMesh() : cashMesh(); this.hold.R = m; this.hold.Rgood = null; g.scene.add(m);
            this.closeUp(card ? reader : kp.clone().setY(top + 0.2), 1, 1.4, 0.2); this.lookP.copy(card ? reader : kp).y = top + 0.1;
        }, on: (u) => { if (g.money < total) return; this.ikR.p.copy(card ? reader : _v.copy(kp).lerp(this.at(F, 0, 1.15, 0), 0.6)); this.ikR.w = ss(u); } });
        steps.push({ d: card ? 0.9 : 0.7, start: () => {
            if (g.money < total) { if (g.audio) g.audio.beep(3); g.ui.message(card ? '"Sorry, the card is declined." Not enough money.' : '"That is not enough." Not enough money.', 3.5); return; }
            if (!card) keeperDo((dt, act) => { keeperFace(act, dt); act.fig.setIK('handR', this.ikR.p, 0.8); act.anim.playUpperBody('give', 0.5); });
        }, on: (u) => { if (g.money >= total && card && u > 0.6 && !this.beeped) { this.beeped = true; if (g.audio) g.audio.beep(1); } },
        end: () => {
            this.beeped = false;
            const m = this.hold.R; if (m && m.parent) m.parent.remove(m); this.hold.R = null;
            if (g.money < total) { this.ikR.w = 0; return; }
            this.pay(items, C);
            if (g.audio) g.audio.cash();
        } });
        // the receipt, then the bag (and in a restaurant the wait for the food)
        let rc = null, bagM = null;
        if (rest) steps.push({ d: 3.2, start: () => { if (!this.paidOk) return; this.ikR.w = 0; g.ui.message('"Your order will be right up."', 2.5); keeperDo((dt, act) => { act.anim.play('stand', {}, 0.3); act.fig.yaw += wrap(Math.atan2(-F.fx, -F.fz) - act.fig.yaw) * Math.min(1, dt * 4); act.anim.playUpperBody('pour', 1); }); this.closeUp(kp.clone().setY(top + 0.3), -1, 2.0, 0.4); this.lookP.copy(kp).y = top + 0.4; } });
        steps.push({ d: 0.7, start: () => {
            if (!this.paidOk) return;
            rc = receiptMesh(); rc.position.copy(this.at(F, 0.2, 1.1, -0.2)); g.scene.add(rc);
            keeperDo((dt, act) => { keeperFace(act, dt); act.anim.playUpperBody('give', 0.6); act.fig.setIK('handR', rc.position, 0.9); });
            this.closeUp(rc.position, 1, 1.3, 0.1);
        }, on: (u) => { if (!rc) return; rc.position.lerp(this.at(F, 0, 1.15, 0.25, _v), 0.08); this.ikR.p.copy(rc.position); this.ikR.w = ss(u); },
        end: () => { if (rc) { g.scene.remove(rc); rc = null; } this.ikR.w = 0; if (this.paidOk && g.audio) g.audio.tone(520, 0.03, 0.06, 'triangle'); } });
        steps.push({ d: 0.8, start: () => {
            if (!this.paidOk) return;
            const band = C ? C.band : 0x2a8a3a;
            bagM = rest ? trayMesh(band) : bagMesh(band);
            bagM.position.copy(packP); g.scene.add(bagM);
            if (rest) { const meal = itemMesh(items[0].good); meal.position.set(0, 0.02, 0); bagM.add(meal); }
            for (const c of items) if (c.mesh) { g.scene.remove(c.mesh); c.mesh = null; }
            keeperDo((dt, act) => { keeperFace(act, dt); act.anim.playUpperBody('give', 0.8); act.fig.setIK('handR', bagM.position, 0.9); act.fig.setIK('handL', bagM.position, 0.7); });
            this.dropBasket();
            this.closeUp(bagM.position, -1, 1.5, 0.2);
        }, on: (u) => { if (!bagM) return; bagM.position.lerp(this.at(F, -0.1, 1.0, 0.3, _v), 0.1); this.ikL.p.copy(bagM.position).y += rest ? 0.03 : 0.36; this.ikL.w = ss(u); },
        end: () => { keeperDo(null); this.ikL.w = 0; if (bagM) { this.carried = bagM; this.carriedT = 0; this.hold.L = null; } } });
        this.choice = null; this.hideChoice();
        this.paidOk = false;
        this.run('checkout', steps, {
            done: () => { this.shot = null; this.looking = false; if (!this.paidOk) { for (const c of items) if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh); this.clearCart(); g.ui.message('The keeper puts your things aside', 2.5); } },
            onAbort: () => { keeperDo(null); if (q) { g.people.release(q); q = null; } },
        });
    }
    meshOfCart(c) {
        // the mesh in a hand or the basket, or a new one
        for (const k of ['R', 'L']) if (this.hold[k + 'good'] === c.good && this.hold[k]) { const m = this.hold[k]; this.hold[k] = null; this.hold[k + 'good'] = null; if (m.parent) m.parent.remove(m); return m; }
        if (this.basket) for (const m of this.basket.children) if (m.userData.shape && !m.userData.used && m.name === 'shop: ' + c.good.name) { m.userData.used = true; this.basket.remove(m); return m; }
        return itemMesh(c.good);
    }
    // Paid: the money taken; tools, clothes and phones are yours at once (the store's own code), food and drink into the bag.
    pay(items, C) {
        const g = this.game, S = g.stores;
        let paid = 0;
        const take = (p) => { if (g.money < p) return false; g.money -= p; paid += p; return true; };
        for (const c of items) {
            const gd = c.good;
            // (a chain's item: the store's own code; a tool into the hands, a cap to the wardrobe, the new phone,
            // the car washed, food and drink into the bag; the hurricane may say sold out)
            if (C && gd.src && S && S.buyItem) { S.buyItem(C, gd.src, { till: true, pay: take, quiet: true }); continue; }
            if (!EDIBLE(gd)) continue;
            if (!take(gd.price)) continue;
            if (!this.bag.add(gd)) { g.ui.message(`Your bag is full: ${gd.name} stays on the counter`, 2.5); g.money += gd.price; paid -= gd.price; }
        }
        this.stats.paid += paid;
        this.paidOk = true;
        this.cart = []; this.cartStore = -1; this.cartChain = null;
        for (const k of ['R', 'L']) { const m = this.hold[k]; if (m && m.parent) m.parent.remove(m); this.hold[k] = null; this.hold[k + 'good'] = null; }
        g.ui.message(`Paid ${money(paid)}.${this.bag.count ? ` In your bag: ${this.bag.count} (H to eat or drink)` : ''}`, 3);
        if (g.autosaveSoon) g.autosaveSoon('shop');
    }

    // ------------------------------------------------------------------ out of the door without paying
    checkTheft(dt) {
        const g = this.game, I = g.interiors;
        if (!this.cart.length || this.cartStore < 0 || this.busy) return;
        const ins = I && I.inside;
        if (ins && ins.o.id === this.cartStore) { this.outT = 0; return; }
        const o = I && I.open.get(this.cartStore);
        // out of the building and a step from its door
        if (o && o.B.doors.length) { const d = o.B.doors[0], P = g.player.pos; if (Math.hypot(P.x - d.x, P.z - d.z) < 2.2) return; }
        this.outT = (this.outT || 0) + dt;
        if (this.outT < 0.2) return;
        // (an order at the counter not yet handed over is not taken: it is cancelled)
        const taken = this.cart.filter((c) => !c.good.made);
        if (!taken.length) { this.clearCart(); this.game.ui.message('You left before your order was ready: it is cancelled', 2.5); return; }
        this.cart = taken;
        this.shoplift(o);
    }
    shoplift(o) {
        const g = this.game, items = this.cart.slice(), C = this.cartChain ? CHAINS[this.cartChain] : null, P = g.player.pos;
        let worth = 0;
        for (const c of items) {
            worth += c.good.price;
            if (EDIBLE(c.good)) this.bag.add(c.good, { stolen: true });
            else if (C && c.good.src && g.stores) g.stores.buyItem(C, c.good.src, { till: true, pay: () => true, quiet: true });
        }
        this.stats.stolen += items.length;
        this.cart = []; this.cartStore = -1; this.cartChain = null;
        for (const k of ['R', 'L']) { const m = this.hold[k]; if (m && m.parent) m.parent.remove(m); this.hold[k] = null; this.hold[k + 'good'] = null; }
        this.dropBasket(); this.carryL = 0;
        this.alarmT = 2.4;
        g.ui.big('SHOPLIFTING', 2);
        g.ui.message(`"Hey! You didn't pay for that!" The alarm at the door goes off (${items.length} thing${items.length > 1 ? 's' : ''}, ${money(worth)})`, 4);
        const C2 = g.crimes;
        if (C2 && C2.report) { try { C2.report('shoplifting', { x: P.x, y: P.y, z: P.z }, { detail: `walked out of ${C ? C.name : 'a shop'} without paying`, immediate: true, how: 'the shop called it in' }); } catch (e) { if (g.police) g.police.crime('theft', P); } }
        else if (g.police) g.police.crime('theft', P);
        if (g.police && g.police.wanted < 1 && g.police.raise) g.police.raise(1, 1, P);
        this.lastTheft = { items: items.length, worth, chain: C ? C.id : null };
    }

    // ------------------------------------------------------------------ the shop's front door: a hand on the handle
    doorGate(o, d, dist, veh) {
        const g = this.game;
        if (veh || d.interior || d.kind === 'roller' || d.kind === 'slide' || g.mode !== 'foot' || !this.isShop(o)) return true;
        if (this.doorOpen === d && g.realTime < this.doorUntil) return true;
        if (d.open > 0.5) { this.doorOpen = d; this.doorUntil = g.realTime + 1.2; return true; }
        if (this.act || this.choice || this.browsing) return false;
        const pl = g.player, sp = Math.hypot(pl.vel.x, pl.vel.z);
        const toward = sp > 0.3 ? ((d.x - pl.pos.x) * pl.vel.x + (d.z - pl.pos.z) * pl.vel.z) / (dist * sp + 1e-6) : ((d.x - pl.pos.x) * Math.sin(pl.yaw) + (d.z - pl.pos.z) * Math.cos(pl.yaw)) / (dist + 1e-6);
        if (dist > 1.3 || toward < 0.35) return false;
        this.openDoor(o, d);
        return false;
    }
    openDoor(o, d) {
        const g = this.game, pl = g.player;
        const outside = (pl.pos.x - d.x) * d.nx + (pl.pos.z - d.z) * d.nz > 0;
        const base = o.B.parts[0].g + (d.y0 || 0);
        const hx = d.x + (d.tx || 0) * (d.a1 || 0.45) * 0.78, hz = d.z + (d.tz || 0) * (d.a1 || 0.45) * 0.78;
        const side = outside ? 1 : -1;
        const handle = new THREE.Vector3(hx + d.nx * 0.07 * side, base + 1.02, hz + d.nz * 0.07 * side);
        const stand = { x: d.x + d.nx * 0.62 * side + (d.tx || 0) * 0.12, z: d.z + d.nz * 0.62 * side + (d.tz || 0) * 0.12, yaw: Math.atan2(-d.nx * side, -d.nz * side) };
        this.looking = true; this.lookP.copy(handle);
        this.stats.doors++;
        if (g.weapons) g.weapons.hide();
        this.run('door', [
            this.approach(stand, 0.25),
            { d: 0.3, on: (u) => { this.ikR.p.copy(handle); this.ikR.w = ss(u); } },
            { d: 0.32, start: () => { this.doorOpen = d; this.doorUntil = g.realTime + 3; if (g.audio) g.audio.tone(outside ? 220 : 260, 0.05, 0.1, 'triangle'); if (g.people && g.people.playerAnim) g.people.playerAnim.playUpperBody('push'); },
                on: (u) => { this.ikR.p.copy(handle); this.ikR.p.x -= d.nx * side * 0.35 * ss(u) * (outside ? 1 : -0.6); this.ikR.p.z -= d.nz * side * 0.35 * ss(u) * (outside ? 1 : -0.6); this.ikR.w = 1 - ss((u - 0.5) / 0.5); } },
        ], { done: () => { this.looking = false; this.ikR.w = 0; } });
    }

    // ------------------------------------------------------------------ eating and drinking
    openBag() {
        const g = this.game, list = this.bag.list();
        if (!list.length) { g.ui.message('Nothing in your bag to eat or drink: buy something in a shop', 2.5); return; }
        if (list.length === 1) { this.eat(0); return; }
        const items = list.map((e, i) => ({ id: String(i), label: e.name + (e.opened ? ' (opened)' : ''), sub: e.kind === 'drink' ? 'drink' : e.kind === 'health' ? 'first aid' : `${Math.round(e.cal * e.left)} kcal`, idx: i }));
        this.choice = { bag: true, items, sel: 0, title: `Your bag (${list.length})`, keys: 'E: have it   X: close' };
        this.showChoice();
    }
    eat(i) {
        const g = this.game, e = this.bag.take(i);
        if (!e) return;
        const pl = g.player, m = itemMesh(e), type = e.kind === 'drink' ? 'drink' : e.kind === 'health' ? 'health' : 'food';
        g.scene.add(m);
        this.hold.R = m; this.hold.Rgood = e; this.eating = e;
        if (g.weapons) g.weapons.hide();
        const head = () => { const fig = this.fig(); return fig ? fig.headPos(_v2) : _v2.set(pl.pos.x, pl.pos.y + 1.6, pl.pos.z); };
        const fwd = () => _v.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
        const front = (dy = -0.25, df = 0.32, ds = 0) => { const h = head(); const f = fwd(); return new THREE.Vector3(h.x + f.x * df + Math.cos(pl.yaw) * ds, h.y + dy, h.z + f.z * df - Math.sin(pl.yaw) * ds); };
        const mouth = () => { const h = head(); const f = fwd(); return h.addScaledVector(f, 0.11).add(_v.set(0, -0.07, 0)); };
        const n = Math.max(1, Math.round((BITES[type] || 3) * Math.max(0.34, e.left)));
        const per = e.left / n;
        const steps = [];
        // out of the bag at the hip, up in front of the chest
        steps.push({ d: 0.4, start: () => { this.faceShot(front(-0.12)); }, on: (u) => { const r = pl.yaw; this.ikR.p.set(pl.pos.x - Math.cos(r) * 0.28, pl.pos.y + 0.92, pl.pos.z + Math.sin(r) * 0.28).lerp(front(), ss(u)); this.ikR.w = 1; } });
        // opened: the left hand at it
        if (!e.opened) steps.push(this.openSteps(e, m, front));
        for (let k = 0; k < n; k++) {
            steps.push({ d: type === 'drink' ? 0.45 : 0.4, start: () => { this.lookP.copy(front(-0.1)); }, on: (u) => { this.ikR.p.copy(front()).lerp(mouth(), ss(u)); this.ikL.w = 0; if (type === 'drink') m.userData.tilt = ss(u) * 1.6; } });
            steps.push({ d: type === 'drink' ? 0.55 : 0.5, start: () => { if (g.audio) { if (type === 'drink') g.audio.tone(320, 0.025, 0.35, 'sine', -60); else g.audio.tone(140 + Math.random() * 60, 0.04, 0.08, 'square'); } },
                on: (u) => { this.ikR.p.copy(mouth()); this.mouth = type === 'drink' ? 0.35 : 0.5 * Math.abs(Math.sin(u * Math.PI * 3)); },
                end: () => {
                    this.mouth = 0; e.left = Math.max(0, e.left - per);
                    pl.consume({ ...e, type, fraction: per, last: e.left <= 0.02 });
                    this.stats.eaten++;
                    const food = m.getObjectByName('food') || m.children[0];
                    if (type === 'food' && food) food.scale.x = Math.max(0.15, e.left);
                } });
            steps.push({ d: 0.35, on: (u) => { this.ikR.p.copy(mouth()).lerp(front(), ss(u)); m.userData.tilt = type === 'drink' ? 1.6 * (1 - ss(u)) : 0; } });
        }
        // the empty thing: in a bin if one is near, else on the ground
        steps.push(...this.trashSteps(m, e));
        this.run('eat', steps, {
            done: () => { this.eating = null; this.shot = null; this.looking = false; this.ikR.w = 0; this.ikL.w = 0; if (g.weapons) g.weapons.refresh(); },
            onAbort: () => {
                // stopped part way: back into the bag, opened
                this.mouth = 0; this.ikR.w = 0; this.ikL.w = 0;
                if (this.eating && this.eating.left > 0.02) { this.eating.opened = true; this.bag.putBack(this.eating); g.ui.message(`${this.eating.name}: back in the bag for later`, 2); }
                if (m.parent) m.parent.remove(m); this.hold.R = null; this.hold.Rgood = null; this.eating = null;
            },
        });
        this.looking = true;
    }
    // the opening, by what the thing is: both hands at it
    openSteps(e, m, front) {
        const g = this.game, d = OPEN_SECS[e.open] || 0.6, top = () => front().add(_v.set(0, (m.userData.h || 0.1) * 0.7, 0));
        const part = m.getObjectByName(e.open === 'tab' ? 'tab' : e.open === 'cap' ? 'cap' : e.open === 'unwrap' ? 'wrap' : 'top');
        const sound = () => { const A = g.audio; if (!A) return; if (e.open === 'tab') { A.tone(5200, 0.03, 0.18, 'sawtooth', -3000); A.tone(900, 0.04, 0.05, 'square'); } else if (e.open === 'tear') { A.tone(2600, 0.03, 0.25, 'sawtooth', -1500); } else if (e.open === 'cap') A.tone(1800, 0.03, 0.12, 'triangle', 600); else if (e.open === 'unwrap') A.tone(3100, 0.02, 0.3, 'sawtooth', -2200); else A.tone(400, 0.03, 0.08, 'triangle'); };
        return { d, start: () => { this.faceShot(top()); this.lookP.copy(top()); sound(); },
            on: (u) => {
                this.ikR.p.copy(front()); this.ikL.p.copy(top()); this.ikL.w = Math.sin(Math.min(1, u * 1.1) * Math.PI);
                if (!part) return;
                if (e.open === 'tab') part.rotation.x = -ss(u) * 1.4;
                else if (e.open === 'cap') { part.rotation.y = u * 9; part.position.y = (m.userData.h - 0.02) + ss((u - 0.6) / 0.4) * 0.04; }
                else if (e.open === 'tear') { part.position.x = ss(u) * 0.06; part.rotation.z = -ss(u) * 0.8; }
                else if (e.open === 'unwrap') { part.scale.x = 1 - ss(u) * 0.55; part.position.x = -ss(u) * 0.03; }
                else part.rotation.x = -ss(u) * 1.6;
            },
            end: () => { e.opened = true; if (part && (e.open === 'cap' || e.open === 'tear')) { part.visible = false; this.dropLitter(part.clone(), 0.4); } } };
    }
    trashSteps(m, e) {
        const g = this.game, pl = g.player, bin = this.binNear(3.2);
        if (bin) {
            const top = new THREE.Vector3(bin.x, bin.y1 + 0.05, bin.z);
            return [{ d: 0.5, start: () => { this.closeUp(top, 1, 1.6, 0.3); this.lookP.copy(top); }, on: (u) => { this.ikR.p.copy(top).lerp(pl.pos, 0.35).y = top.y + 0.2; this.ikR.w = ss(u); } },
                { d: 0.35, start: () => { this.hold.R = null; this.hold.Rgood = null; m.userData.fly = { from: m.position.clone(), to: top.clone(), t: 0 }; this.flying = m; this.stats.binned++; if (g.audio) g.audio.tone(200, 0.06, 0.12, 'square', -60); }, on: (u) => { this.ikR.w = 1 - ss(u); } }];
        }
        return [{ d: 0.45, start: () => { this.crouch = 0.35; }, on: (u) => { this.ikR.p.copy(pl.pos).add(_v.set(Math.sin(pl.yaw) * 0.3 - Math.cos(pl.yaw) * 0.2, 0.35, Math.cos(pl.yaw) * 0.3 + Math.sin(pl.yaw) * 0.2)); this.ikR.w = ss(u); } },
            { d: 0.3, start: () => { this.hold.R = null; this.hold.Rgood = null; this.crouch = 0; this.dropLitter(m, 0.45); this.stats.littered++; }, on: (u) => { this.ikR.w = 1 - ss(u); } }];
    }
    binNear(r) {
        const g = this.game, P = g.player.pos;
        let best = null, bd = r;
        for (const c of g.world.colliders.query(P.x, P.z, r)) { if (!c.alive || !c.prop || c.prop.type !== PROP.BIN) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }
        return best;
    }
    dropLitter(m, crush = 0.5) {
        const g = this.game, P = g.player.pos;
        if (m.parent) m.parent.remove(m);
        const a = Math.random() * 6.28;
        const x = P.x + Math.sin(g.player.yaw) * 0.35 + Math.cos(a) * 0.15, z = P.z + Math.cos(g.player.yaw) * 0.35 + Math.sin(a) * 0.15;
        m.position.set(x, g.world.groundAt(x, z, P.y + 0.5) + 0.01, z);
        m.rotation.set(Math.PI / 2, a, 0); m.scale.y *= crush;
        g.scene.add(m);
        this.litter.push({ m, t: LITTER_SECS });
        while (this.litter.length > LITTER_MAX) { const o = this.litter.shift(); if (o.m.parent) o.m.parent.remove(o.m); }
    }

    // ------------------------------------------------------------------ deliveries (the phone's food app)
    deliver(good) {
        const g = this.game;
        const ok = this.bag.add(good);
        if (!ok) return false;
        // the bag handed over: a hand out for it
        if (g.mode === 'foot' && !this.busy) {
            const pl = g.player, m = bagMesh(0xe2681c);
            g.scene.add(m);
            this.carried = m; this.carriedT = 0;
            this.run('deliver', [{ d: 0.5, on: (u) => { this.ikL.p.set(pl.pos.x + Math.sin(pl.yaw) * 0.45, pl.pos.y + 1.0, pl.pos.z + Math.cos(pl.yaw) * 0.45); this.ikL.w = Math.sin(u * Math.PI); } }]);
        }
        return true;
    }

    // ------------------------------------------------------------------ every frame
    fig() { const pe = this.game.people; return pe ? pe.playerFig : null; }
    update(dt, game) {
        const g = game || this.game, inp = g.input;
        if (g.state !== 'playing') { this.hideChoice(); return; }
        // the litter goes after a while; the alarm sounds
        if (this.litter.length) for (let i = this.litter.length - 1; i >= 0; i--) { const o = this.litter[i]; o.t -= dt; if (o.t <= 0) { if (o.m.parent) o.m.parent.remove(o.m); this.litter.splice(i, 1); } }
        if (this.alarmT > 0) { const before = this.alarmT; this.alarmT -= dt; if (g.audio && Math.floor(before * 4) !== Math.floor(this.alarmT * 4)) g.audio.tone(Math.floor(this.alarmT * 4) % 2 ? 1400 : 1000, 0.08, 0.22, 'square'); }
        if (this.flying) { const f = this.flying.userData.fly; f.t += dt / 0.4; this.flying.position.lerpVectors(f.from, f.to, Math.min(1, f.t)); this.flying.position.y += Math.sin(Math.min(1, f.t) * Math.PI) * 0.4; if (f.t >= 1) { if (this.flying.parent) this.flying.parent.remove(this.flying); this.flying = null; } }
        const idle = !this.act && !this.choice && !this.browsing && !this.hold.R && !this.hold.L && !this.basket && !this.carried && !this.cart.length && this.crouchV < 0.01 && this.camW < 0.01;
        // in a vehicle: nothing of this goes on
        if (g.mode !== 'foot') {
            if (this.act || this.choice || this.browsing) { this.endBrowse(); this.choice = null; this.hideChoice(); this.abort(); }
            if (this.carried) { if (this.carried.parent) this.carried.parent.remove(this.carried); this.carried = null; }
            g.player.still = false;
            if (!this.cart.length) return;
        }
        this.eHeldT = inp.down('KeyE') ? this.eHeldT + dt : 0;
        if (!idle) {
            this.stepAct(dt);
            // a shelf or a fridge open in front of the player
            const b = this.browsing;
            if (b && !this.act) {
                const r = this.readChoice(b);
                if (r === 'pick') this.take(b, b.sel);
                else if (r === 'back') this.endBrowse();
                g.ui.hint('');
            }
            const c = this.choice;
            if (c && !this.act) {
                const r = this.readChoice(c);
                if (r === 'pick') { const it = c.items[c.sel]; if (c.bag) { this.choice = null; this.hideChoice(); this.eat(it.idx); } else this.choose(c, it); }
                else if (r === 'back') { this.choice = null; this.hideChoice(); this.shot = null; this.looking = false; }
                g.ui.hint('');
            }
            // X stops eating, or puts back what was taken
            if (this.act && this.act.name === 'eat' && (inp.consume('cancel') || Math.hypot(inp.state.moveX, inp.state.moveY) > 0.6)) this.abort();
            else if (!this.act && !this.choice && !this.browsing && (this.cart.length || this.basket) && inp.consume('cancel')) this.putBack();
        }
        // H (or RB, with nothing else on offer): something from the bag
        if (g.mode === 'foot' && !this.busy && !g.weapons.down && g.player.knock <= 0) {
            // (H's press is the 'horn' edge of input.js, a car's key; on foot it is the bag's)
            if (inp.consume('horn') || (inp.pressed('act2') && !/\bG\b/.test(g.ui.hintText || ''))) { inp.consume('act2'); this.openBag(); }
        }
        this.checkTheft(dt);
        // the player stands still while an action has him
        g.player.still = !!(this.act && this.act.name !== 'deliver') || !!this.choice || !!this.browsing;
        // the pose settles toward what is wanted
        const k = Math.min(1, dt * 7);
        this.crouchV += (this.crouch - this.crouchV) * k; this.tipV += (this.tip - this.tipV) * k;
        this.carryL += ((this.basket || this.carried || this.hold.L ? 1 : 0) - this.carryL) * k;
        if (!this.act) { if (this.ikR.w > 0 && !this.browsing) this.ikR.w = Math.max(0, this.ikR.w - dt * 4); if (this.ikL.w > 0) this.ikL.w = Math.max(0, this.ikL.w - dt * 4); }
        // the carried bag goes into the backpack once outside, or after a while
        if (this.carried && !this.act) { this.carriedT += dt; if (this.carriedT > (this.inStore() ? 30 : 4)) { if (this.carried.parent) this.carried.parent.remove(this.carried); this.carried = null; } }
        this.place();
    }
    // the things in the hands follow the hands (the hands of the last solved pose)
    place() {
        const fig = this.fig(), pl = this.game.player;
        if (!fig || !fig.f || !fig.f.gR) return;
        const yaw = pl.yaw;
        const R = this.hold.R;
        if (R) { R.position.copy(fig.f.gR.p); R.position.y -= (R.userData.h || 0.1) * 0.45; R.rotation.set(-(R.userData.tilt || 0), yaw, 0, 'YXZ'); if (!R.parent) this.game.scene.add(R); }
        const L = this.hold.L;
        if (L) { L.position.copy(fig.f.gL.p); L.position.y -= (L.userData.h || 0.1) * 0.45; L.rotation.set(0, yaw, 0); if (!L.parent) this.game.scene.add(L); }
        const Bk = this.basket || this.carried;
        // (the bag being handed over at the till is placed by the till's steps)
        if (Bk && !(Bk === this.carried && this.act && this.act.name === 'checkout')) {
            const handle = Bk === this.basket ? 0.37 : Bk.name === 'shop: tray' ? 0.0 : 0.38;
            Bk.position.copy(fig.f.gL.p); Bk.position.y -= handle; Bk.rotation.set(0, yaw + Math.PI / 2, 0);
        }
    }
    // a close camera while something is being done (blended in and out; kept out of the walls)
    camera(cam, dt) {
        const want = this.shot && (this.act || this.choice || this.browsing) && this.game.rig.mode !== 1 ? 1 : 0;
        this.camW += (want - this.camW) * Math.min(1, dt * (want ? 4 : 3));
        if (this.camW < 0.005 || !this.shot) { if (!want && this.camW < 0.005) this.shot = null; return; }
        const s = this.shot, pl = this.game.player, C = this.game.world.colliders;
        const hx = pl.pos.x, hy = pl.pos.y + 1.45, hz = pl.pos.z;
        let f = 1;
        if (C && C.raycast) f = Math.min(1, C.raycast(hx, hy, hz, s.from.x, s.from.y, s.from.z, 0.2));
        _v.set(hx + (s.from.x - hx) * Math.max(0.15, f - 0.08), hy + (s.from.y - hy) * Math.max(0.15, f - 0.08), hz + (s.from.z - hz) * Math.max(0.15, f - 0.08));
        const w = ss(this.camW);
        cam.position.lerp(_v, w);
        _m.lookAt(cam.position, s.at, _y);
        _q.setFromRotationMatrix(_m);
        cam.quaternion.slerp(_q, w);
    }
    // (for the tests) what is going on
    snapshot() {
        return { act: this.act ? this.act.name : null, step: this.act ? this.act.i : -1, choice: !!this.choice, browsing: this.browsing ? this.browsing.kind : null, cart: this.cart.map((c) => c.good.id), basket: !!this.basket, bag: this.bag.list().map((e) => e.id), stats: { ...this.stats }, camW: +this.camW.toFixed(2), crouch: +this.crouchV.toFixed(2), ikR: +this.ikR.w.toFixed(2), ikL: +this.ikL.w.toFixed(2), still: !!this.game.player.still, theft: this.lastTheft || null };
    }
}
// how deep a prop is, front to back (for where to stand in front of it)
const PROPS_D = { gondola: 0.9, shelf: 0.5, endcap: 0.6, candy: 0.35, magrack: 0.4, techtable: 0.9, cooler: 0.75, drinks: 0.7, freezer: 0.85, vending: 0.8 };

export function installShopping(game) {
    const s = new Shopping(game);
    game.shopping = s;
    game.systems.push(s);
    return s;
}
export { goodOf };
