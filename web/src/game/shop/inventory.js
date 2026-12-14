// (round 30, shopping) What the player carries to eat and drink later: the pockets and the
// shopping bag. Bought things go in here (from the till, the vending machine, the restaurant
// counter, the delivery courier) and come out with the open-and-eat animation (shopping.js).
// Saved with the game (progress.bag) per character.
//
//   bag.list()                     [{ key, name, kind, shape, open, cal, heal, color, left, opened }]
//   bag.add(good, opts)            into the bag; false when it is full (BAG_MAX things)
//   bag.take(i) / bag.putBack(e)   out of the bag for eating, and back in (part eaten, opened)
//
// game.player.consume(item) is the one door for eating and drinking: it gives the health and
// tells whoever listens (the body: calories and fat) what was had:
//   game.player.consumeHooks.push((rec) => ...)
//   rec = { id, name, type: 'food' | 'drink' | 'health', calories, heal, fraction, shape }
// A whole sandwich eaten in four bites is four calls with fraction 0.25 each; the last has last: true.
// With the body system (game.body.eat(name, o), sbs-r30-body) the finished thing is also told to it, once.

import { MINI } from '../../core/edition.js';

export const BAG_MAX = MINI ? 8 : 12;
const FIELDS = ['key', 'id', 'name', 'kind', 'shape', 'open', 'cal', 'heal', 'color'];

export class Bag {
    constructor(game) {
        this.game = game;
        const pl = game.player;
        if (!pl.consumeHooks) pl.consumeHooks = [];
        pl.consume = (item) => this.consume(item);
    }
    get store() {
        const g = this.game, P = g.progress || (g.progress = {});
        const all = P.bag && typeof P.bag === 'object' && !Array.isArray(P.bag) ? P.bag : (P.bag = {});
        const k = String(g.who ?? 0);
        if (!Array.isArray(all[k])) all[k] = [];
        return all[k];
    }
    list() { return this.store; }
    get count() { return this.store.length; }
    add(good, opts = {}) {
        const s = this.store;
        if (s.length >= BAG_MAX) return false;
        const e = {};
        for (const f of FIELDS) e[f] = good[f];
        e.left = opts.left ?? 1; e.opened = !!opts.opened;
        if (opts.stolen) e.stolen = true;
        s.push(e);
        return true;
    }
    take(i) { const s = this.store; return i >= 0 && i < s.length ? s.splice(i, 1)[0] : null; }
    putBack(e) { if (e && e.left > 0.02) { this.store.push(e); return true; } return false; }

    // Some of a thing eaten or drunk: health now, and the record to whoever listens.
    consume(item) {
        const g = this.game, L = g.loadouts && g.loadouts[g.who];
        const fr = Math.max(0, Math.min(1, item.fraction ?? 1));
        const type = item.type || (item.kind === 'drink' ? 'drink' : item.kind === 'health' ? 'health' : 'food');
        const heal = (item.heal || 0) * fr;
        if (L && heal > 0) L.health = Math.min(100, L.health + heal);
        const rec = { id: item.id || item.key || '', name: item.name || '', type, calories: Math.round((item.cal ?? item.calories ?? 0) * fr), heal, fraction: fr, shape: item.shape || '' };
        if (g.progress && (fr >= 0.999 || item.last)) g.progress.eaten = (g.progress.eaten || 0) + 1;
        this.eatenCal = (this.eatenCal || 0) + rec.calories;
        for (const fn of g.player.consumeHooks) { try { fn(rec); } catch (e) { console.warn('consume hook', e); } }
        // (the body, sbs-r30-body game/body.js: what is eaten counts once, when the thing is finished)
        if (item.last && g.body && typeof g.body.eat === 'function' && type !== 'health') { try { g.body.eat(rec.name, { heal: item.heal || 0, kcal: item.cal || 0 }); } catch (e) { /* the body's own business */ } }
        if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent !== 'undefined') { try { window.dispatchEvent(new CustomEvent('sbs:consume', { detail: rec })); } catch (e) { /* no window events here */ } }
        return rec;
    }
}
