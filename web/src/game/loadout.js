// What one character carries: guns with their attachments and loaded rounds, spare
// ammunition by calibre, the gun in hand, health and armour. Everything about a
// character's weapons lives in one of these (never in globals), so the game can hold
// several characters, each with their own, and switch between them.

import { GUNS, CALIBRES, CLASSES, STARTER } from '../data/guns.js';
import { gunOf, partsOf, slotsOf, magSize } from './weapondata.js';

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

export class Loadout {
    constructor(name = 'Player') {
        this.name = name;
        this.reset();
    }

    // A new character: the starter pistol, two boxes of ammunition, full health.
    reset() {
        this.inv = {};          // gun id -> { att: {slot: part}, have: {slot: [parts owned]}, mag, mode }
        this.ammo = {};         // calibre -> spare rounds
        this.pick = {};         // class -> the gun last used in it
        this.current = null;    // gun id in hand, null: unarmed
        this.health = 100;
        this.armour = 0;
        this.give(STARTER, 2);
        this.current = STARTER;
    }

    // Every gun in the catalogue that is not owned yet, with two boxes of its ammunition
    // (the owner's choice: the whole arsenal from the start of the game). Returns how many.
    giveAll(boxes = 2) {
        let n = 0;
        // (tools - petrol can, lighter, petrol bomb, spray can, lock picks - are not arms: they
        // are bought at hardware shops and petrol stations, crime/record.js)
        // (nor what is thrown and placed: bought one at a time at Harbor Arms, game/ordnance.js)
        for (const g of GUNS) if (g.cls !== 'tool' && g.cls !== 'explosive' && !this.inv[g.id] && this.give(g.id, boxes)) n++;
        // (the owner's choice for 1.0: 150 rockets, launcher grenades and hand grenades of each kind,
        // topped up on every start and load)
        for (const id of ['m67', 'm18', 'm84', 'teargas']) if (!this.inv[id] && this.give(id, 0)) n++;
        for (const cal of ['pg7', 'hrocket', '40mm', 'frag', 'smoke', 'stun', 'gas']) if ((this.ammo[cal] | 0) < 150) this.ammo[cal] = 150;
        return n;
    }

    has(id) { return !!this.inv[id]; }
    item(id = this.current) { return id ? this.inv[id] : null; }
    count() { return Object.keys(this.inv).length; }
    // The guns owned in a class, in catalogue order.
    owned(cls) { return GUNS.filter((g) => g.cls === cls && this.inv[g.id]).map((g) => g.id); }
    // Every gun owned, class by class (null first: unarmed).
    all() {
        const out = [null];
        for (const c of CLASSES) for (const id of this.owned(c.id)) out.push(id);
        return out;
    }

    // A new gun with a full magazine and so many boxes of its ammunition.
    give(id, boxes = 2) {
        const gun = gunOf(id);
        if (!gun) return false;
        const have = {}, s = slotsOf(gun);
        for (const slot of Object.keys(s)) have[slot] = [s[slot][0]];
        this.inv[id] = { att: partsOf(gun), have, mag: gun.mag[0], mode: 0 };
        this.addAmmo(gun.cal, CALIBRES[gun.cal].pack * boxes);
        if (!this.pick[gun.cls]) this.pick[gun.cls] = id;
        return true;
    }
    ammoOf(gun) { return this.ammo[gun.cal] || 0; }
    addAmmo(cal, n) {
        const c = CALIBRES[cal];
        if (!c) return 0;
        const was = this.ammo[cal] || 0;
        this.ammo[cal] = Math.max(0, Math.min(c.cap, was + n));
        return this.ammo[cal] - was;
    }
    // Fit a part (buying it if it is new to this gun).
    setPart(id, slot, part) {
        const it = this.inv[id], gun = gunOf(id);
        if (!it || !gun || !slotsOf(gun)[slot] || !slotsOf(gun)[slot].includes(part)) return false;
        if (!it.have[slot].includes(part)) it.have[slot].push(part);
        it.att[slot] = part;
        const size = magSize(gun, it.att.mag);
        if (it.mag > size) { this.addAmmo(gun.cal, it.mag - size); it.mag = size; }
        return true;
    }

    // A gun's finishes (gunfinish.js: slide, frame, furniture, engraving, sights, laser); null: the factory's.
    setFin(id, fin) {
        const it = this.inv[id];
        if (!it) return false;
        it.att = { ...it.att };
        if (fin) it.att.fin = { ...fin }; else delete it.att.fin;
        return true;
    }

    serialize() {
        const inv = {};
        for (const id of Object.keys(this.inv)) { const it = this.inv[id]; inv[id] = { att: it.att, have: it.have, mag: it.mag, mode: it.mode }; }
        return { name: this.name, inv, ammo: this.ammo, pick: this.pick, current: this.current, health: Math.round(this.health), armour: Math.round(this.armour) };
    }

    // From a save. Anything the catalogue no longer knows is dropped; a save from
    // before there were guns (nothing to load) leaves the new character as it is.
    load(s) {
        if (!s || typeof s !== 'object' || !s.inv || typeof s.inv !== 'object') return this;
        this.inv = {}; this.ammo = {}; this.pick = {};
        if (typeof s.name === 'string') this.name = s.name;
        for (const gun of GUNS) {
            const it = s.inv[gun.id];
            if (!it || typeof it !== 'object') continue;
            const slots = slotsOf(gun), att = partsOf(gun), have = {};
            for (const slot of Object.keys(slots)) {
                have[slot] = [slots[slot][0]];
                const owned = it.have && Array.isArray(it.have[slot]) ? it.have[slot] : [];
                for (const p of owned) if (slots[slot].includes(p) && !have[slot].includes(p)) have[slot].push(p);
                if (it.att && have[slot].includes(it.att[slot])) att[slot] = it.att[slot];
            }
            // finishes from the gunsmith or a body shop (gunfinish.js reads them; what it does not know it ignores)
            const fin = it.att && it.att.fin;
            if (fin && typeof fin === 'object') {
                const f = {};
                for (const k of ['slide', 'frame', 'furn', 'sight', 'laser']) if (typeof fin[k] === 'string' && fin[k].length < 24) f[k] = fin[k];
                f.engrave = !!fin.engrave;
                att.fin = f;
            }
            this.inv[gun.id] = { att, have, mag: clampInt(it.mag, 0, magSize(gun, att.mag)), mode: clampInt(it.mode, 0, gun.modes.length - 1) };
        }
        if (s.ammo && typeof s.ammo === 'object') for (const cal of Object.keys(CALIBRES)) if (s.ammo[cal]) this.ammo[cal] = clampInt(s.ammo[cal], 0, CALIBRES[cal].cap);
        if (s.pick && typeof s.pick === 'object') for (const c of CLASSES) if (this.inv[s.pick[c.id]]) this.pick[c.id] = s.pick[c.id];
        for (const c of CLASSES) if (!this.pick[c.id]) { const o = this.owned(c.id); if (o.length) this.pick[c.id] = o[0]; }
        this.current = s.current && this.inv[s.current] ? s.current : null;
        if (Number.isFinite(s.health)) this.health = Math.max(1, Math.min(100, s.health));
        if (Number.isFinite(s.armour)) this.armour = Math.max(0, Math.min(100, s.armour));
        return this;
    }
}
