// The real stores: Walmart, Target, Publix, Best Buy, The Home Depot, Apple, AutoZone,
// CVS, Walgreens, 7-Eleven, Wawa, McDonald's, Chick-fil-A, Taco Bell, Starbucks and the
// petrol stations' shops (data/chains.js says what each is and sells; storesites.js where
// they are). Names as plain lettering only, never a logo.
//
//   game.stores.sites                [{ id, chain, name, x, z, county, district, place }]
//   game.stores.open(site)           the store's menu (its catalogue, by aisle)
//   game.stores.openCounter(o, kind) the counter of an open building (world/interiors):
//                                    true when it is a chain's, and its menu is open
//   game.stores.chainOf(o)           the chain of an open building (or null)
//   game.stores.chainAt(x, z)        the chain of the store nearest a point within 60 m
//   game.stores.buy(chainId, itemId) buys one thing (what the menu's buttons do)
//   game.stores.openChain(name, opts)  a chain's menu by any spelling of its name ('walmart',
//                                    '7-eleven', 'Target', 'nike', 'Foot Locker' ...): for the shops of
//                                    other pieces of the map (a point of interest's chain field); clothes
//                                    brands open the clothes screen with that brand's things
//
// Each store is a ring at a door: E opens its menu. When the buildings round it are known
// the nearest that suits becomes the store (game/places.js set: the chain's name over the
// door in its colours, the room a shop, a restaurant or a petrol station's shop inside),
// and the ring moves to the door; its counter opens the same menu. A building with an
// ordinary shop or cafe and no chain of its own takes a chain too (the corner shops and the
// cafes of the town have real names): the robbery shop's name if the crimes chose it, else
// one by its id.
//
// For the building pieces: the building a store takes gets `chain` (the chain's id) and
// `chainBand` (its colour, hex) on its record (world.content.boxes entry, interiors'
// reg.rec(id)), and reg.special.get(id).chain: read it to paint or dress the store.
//
// Cost: nothing is built per frame; the near list and the rings are worked out twice a
// second (one instanced mesh, one draw call when a ring is in sight, the same program as
// the clothes shops' rings); the menu is HTML, made only while it is open.

import * as THREE from 'three';
import { CHAINS, PHONES, STORE_CATS, CORNER, BY_SIGN, chainByName } from '../data/chains.js';
import { STORES as CLOTHES_STORES, sells, storeByName } from '../data/clothing_brands.js';
import { planStoreSites } from './storesites.js';
import { btn } from './panel.js';
import { SIGN_NAMES } from '../world/lots.js';
import { logoFor, logoCanvas, logoDataURL, logosOn } from '../data/logos.js';
import { ICONS } from '../ui/maps.js';
import { goodOf } from './shop/goods.js';
import { BAG_MAX } from './shop/inventory.js';      // (integration: the bag's own size, 8 in Mini)

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RING_R = 160, MAXR = 8;
const _m = new THREE.Matrix4(), _c = new THREE.Color();
const BY_NAME = new Map(Object.values(CHAINS).map((c) => [c.name.toLowerCase(), c]));

export class Stores {
    constructor(game) {
        this.game = game;
        this.perfName = 'stores';
        this.sites = [];
        this.near = []; this.nearT = 0; this.bindT = 0; this.phoneT = 0;
        this.bought = 0;
        this.phoneShown = null;
        try { this.place(); } catch (e) { console.warn('stores: the stores could not be placed', e); }
    }

    // ------------------------------------------------------------------ the stores in the world
    place() {
        const g = this.game, act = g.activities, W = g.world, existing = [];
        if (act) { for (const m of act.markers) existing.push(m); if (act.map) for (const s of act.map.sites) existing.push(s); }
        if (g.bodyshop) for (const s of g.bodyshop.shops) existing.push(s);
        if (g.style) for (const s of g.style.sites) existing.push(s);
        this.sites = planStoreSites(W.plan, { existing });
        for (const s of this.sites) {
            const C = CHAINS[s.chain], cat = STORE_CATS[C.cat];
            s.r = 1.7; s.y = W.groundAt(s.x, s.z) + 0.1;
            s.hex = parseInt(C.bg === '#ffffff' || C.bg === '#f5f5f7' ? C.fg.slice(1) : C.bg.slice(1), 16);
            // (the kind is the map kind's, so the phone's Maps list keeps one row per kind: the nearest store, the nearest corner shop ...)
            s.blip = { x: s.x, z: s.z, color: cat.color, size: s.big ? 4.5 : 3.6, cat: 'store_' + C.cat, label: s.name, kind: cat.kind };
            // (round 30, shopping: nothing is sold at the door any more; the door is walked through, game/shop/shopping.js)
            s.hint = `${C.name} (${C.what}): walk in through the door`;
            s.hintDrive = `${C.name}: get out and walk in`;
            if (g.parked) g.parked.clearAround(s.x, s.z, 3);
        }
        if (g.ui && g.ui.mapCategory) for (const [k, c] of Object.entries(STORE_CATS)) g.ui.mapCategory('store_' + k, { name: c.name, kind: c.kind, color: c.color, icon: c.icon });
        this.logoBlips();
        // the "Brand logos" setting (on by default; off: lettering only): signs change at the next start, menus and blips at once
        if (g.ui && g.ui.addSettings) g.ui.addSettings(({ row, toggle }) => { if (g.settings.logos === undefined) g.settings.logos = true; row('Brand logos', toggle('logos'), 'The stores\' and brands\' marks on signs, menus, the maps and the clothes screen. Off: names in lettering only (signs change at the next start).'); });
        // rings at the doors near by: one instanced mesh (the clothes shops' ring and material kind)
        if (!act || !act.ringGeo) return;
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.9 });
        this.rings = new THREE.InstancedMesh(act.ringGeo, ringMat, MAXR);
        this.rings.count = 0; this.rings.frustumCulled = false; this.rings.visible = false;
        this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.rings.name = 'stores: door rings';
        for (let i = 0; i < MAXR; i++) this.rings.setColorAt(i, _c.set(0xffffff));
        g.scene.add(this.rings);
    }
    blips(out) { if ((this.game.settings.logos !== false) !== this.logoState) this.logoBlips(); for (const s of this.sites) out.push(s.blip); }
    // The brand's mark in the blips of the stores and the brand clothes shops (ui/maps.js ICONS: drawn in a box of -1 to 1).
    logoBlips() {
        const g = this.game, on = g.settings ? g.settings.logos !== false : true;
        this.logoState = on;
        globalThis.__SBS_LOGOS = on;
        const reg = (name) => { const L = logoFor(name); if (!L || !ICONS) return null; const key = 'logo_' + L.id; if (!ICONS[key]) ICONS[key] = (c) => { c.save(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 1.25, 0, 7); c.fill(); L.draw(c, -0.95, -0.95, 1.9); c.restore(); }; return key; };
        for (const s of this.sites) { const k = on ? reg(s.chain) : null; s.blip.icon = k || undefined; }
        if (g.style) for (const s of g.style.sites) if (s.store && s.blip) { const k = on ? reg(s.store) : null; s.blip.icon = k || undefined; }
    }
    siteById(id) { return this.sites.find((s) => s.id === id) || null; }
    counts() {
        const by = {};
        for (const s of this.sites) by[s.chain] = (by[s.chain] || 0) + 1;
        return { n: this.sites.length, by, chains: Object.keys(by).length, items: Object.values(CHAINS).reduce((a, c) => a + c.items.length, 0) };
    }

    refresh(P) {
        const g = this.game, on = g.state === 'playing' && !(g.activities && g.activities.current);
        let nr = 0;
        this.near.length = 0;
        for (const s of this.sites) {
            const dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz;
            if (d2 > 400 * 400) { if (s.noPlace) { s.noPlace = false; s.tries = 0; } continue; }
            if (d2 < 90 * 90) this.near.push(s);
            if (on && this.rings && d2 < RING_R * RING_R && nr < MAXR) { _m.makeScale(s.r, s.r, s.r); _m.setPosition(s.x, s.y + 0.15, s.z); this.rings.setMatrixAt(nr, _m); this.rings.setColorAt(nr, _c.setHex(s.hex)); nr++; }
        }
        if (!this.rings) return;
        this.rings.count = nr; this.rings.visible = nr > 0;
        if (nr) { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; }
    }

    // A store whose buildings have arrived takes the nearest that suits (big stores the
    // big buildings, a shop front first; not somebody's home, not a place another system has).
    bind(s) {
        const g = this.game, I = g.interiors, P = g.places;
        if (s.place || s.noPlace || !I || !P || !I.reg || !I.reg.ready) return;
        const reg = I.reg, C = CHAINS[s.chain], want = s.big ? 900 : C.cat === 'fastfood' ? 180 : 260;
        let best = -1, bs = 1e9;
        for (const id of reg.near(s.x, s.z, s.big ? 110 : 70, [])) {
            if (reg.special.has(id) || P.taken.has(id) || id === g.progress.home) continue;
            const b = reg.rec(id), area = b.w * b.d;
            if (Math.min(b.w, b.d) < 7 || area < 55 || area > (s.big ? 4000 : 1500) || b.h - (b.bury || 0) > 60) continue;
            const d = reg.dist(id, s.x, s.z);
            if (d > (s.big ? 90 : 55)) continue;
            if (g.style && g.style.crimeHas && g.crimes && g.crimes.places && g.style.crimeHas(g.crimes.places, b)) continue;
            const score = d + Math.abs(area - want) * (s.big ? 0.03 : 0.05) + ((b.flags & 1) ? 0 : 30);
            if (score < bs) { bs = score; best = id; }
        }
        if (best < 0) { s.tries = (s.tries || 0) + 1; if (s.tries > 12) s.noPlace = true; return; }
        const p = P.set(best, C.use, C.name, { store: s.id, chain: C.id, sign: { text: C.name, bg: C.bg, color: C.fg, scale: s.big ? 1.9 : 1.4, logo: logosOn() ? logoCanvas(C.id, 128) : null } });
        if (!p) { s.noPlace = true; return; }
        // (the hook for the building pieces: the chain on the building's record)
        const b = reg.rec(best);
        if (b) { b.chain = C.id; b.chainBand = C.band; }
        s.place = p;
        s.x = p.x; s.z = p.z; s.y = g.world.groundAt(s.x, s.z) + 0.1;
        s.blip.x = s.x; s.blip.z = s.z;
        this.nearT = 0;
        if (g.parked) g.parked.clearAround(s.x, s.z, 3);
        if (g.world && g.world.brands) g.world.brands.storeDoor(s, C.kind);      // (round 30: the stickers on its door's glass)
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        const g = game || this.game, P = g.playerPos();
        this.nearT -= dt;
        if (this.nearT <= 0) { this.nearT = 0.5; this.refresh(P); }
        this.bindT -= dt;
        if (this.bindT <= 0) { this.bindT = 1; for (const s of this.near) if (!s.place && !s.noPlace) { try { this.bind(s); } catch (e) { s.noPlace = true; console.warn('stores: no building for', s.name, e); } break; } }
        this.phoneT -= dt;
        if (this.phoneT <= 0) { this.phoneT = 1; if ((g.progress && g.progress.phoneModel || null) !== this.phoneShown) this.applyPhone(); }
        if (g.state !== 'playing' || (g.activities && g.activities.current)) return;
        for (let k = 0; k < this.near.length; k++) {
            const s = this.near[k];
            if (Math.abs(P.x - s.x) > s.r + 1 || Math.abs(P.z - s.z) > s.r + 1 || Math.abs(P.y - s.y) > 5) continue;
            if (Math.hypot(P.x - s.x, P.z - s.z) > s.r + 0.8) continue;
            if (g.mode !== 'foot') { g.ui.hint(s.hintDrive); break; }
            if (g.crimes && (g.crimes.action || g.crimes.freeze)) break;
            g.ui.hint(s.noPlace ? `${CHAINS[s.chain].name}: closed for a refit` : s.place ? s.hint : `${CHAINS[s.chain].name}: opening up, a moment`);
            if (g.input.consume('start')) g.ui.message(s.place ? 'Walk in: the shelves, the fridges and the till are inside' : 'Nothing is sold here on the pavement: walk in when the door opens', 2.5);
            break;
        }
    }

    // ------------------------------------------------------------------ which chain a building is
    chainOf(o) {
        if (!o || !o.B) return null;
        const sp = o.B.special;
        if (sp && sp.chain) return CHAINS[sp.chain] || chainByName(sp.chain);
        // (a building another piece of the map named: its record's chain or brand field)
        const rec = this.game.interiors && this.game.interiors.reg && this.game.interiors.reg.rec ? this.game.interiors.reg.rec(o.id) : null;
        const named = rec && (rec.chain || rec.brand);
        if (named) { const c = chainByName(named); if (c) return c; }
        if (sp && sp.kind !== 'shop' && sp.kind !== 'restaurant' && sp.kind !== 'petrol') return null;
        const use = o.B.tenant || (sp && sp.kind);
        const list = CORNER[use];
        if (!list) return null;
        // the robbery shop the crimes chose keeps its name
        const C = this.game.crimes && this.game.crimes.places, b = o.B;
        if (C && C.stores) for (const p of C.stores) if (p && p.box && Math.abs(p.box.x - b.x) < 1 && Math.abs(p.box.z - b.z) < 1) { const c = BY_NAME.get(String(p.name).toLowerCase()); if (c) return c; }
        // a chain's sign close to the building's front
        const near = this.signNear(b);
        if (near && near.use === use) return near;
        return CHAINS[list[Math.abs(Math.floor((o.id | 0) * 2654435761 / 4294967296)) % list.length]];
    }
    // (the chain whose sign stands within the building's footprint and a few metres, among the chunks in full detail)
    signNear(b) {
        const city = this.game.world && this.game.world.city;
        if (!city || !city.live) return null;
        const names = SIGN_NAMES;
        const hw = b.w / 2 + 4, hd = b.d / 2 + 4;
        for (const ch of city.live.values()) {
            if (!ch.signs || Math.abs(ch.cx - b.x) > (ch.rad || 400) + 50 || Math.abs(ch.cz - b.z) > (ch.rad || 400) + 50) continue;
            for (const sg of ch.signs) if (Math.abs(sg.x - b.x) < hw && Math.abs(sg.z - b.z) < hd) { const c = BY_SIGN.get(names[sg.idx]); if (c) return c; }
        }
        return null;
    }
    // The signs within r metres of a point among the chunks in full detail: [{ name, x, y, z, rot }] (tests, other systems).
    signsNear(x, z, r) {
        const out = [], city = this.game.world && this.game.world.city;
        if (!city || !city.live) return out;
        for (const ch of city.live.values()) for (const sg of ch.signs || []) if (Math.abs(sg.x - x) < r && Math.abs(sg.z - z) < r) out.push({ name: SIGN_NAMES[sg.idx], x: sg.x, y: sg.y, z: sg.z, rot: sg.rot });
        return out;
    }
    chainAt(x, z) {
        let best = null, bd = 60 * 60;
        for (const s of this.sites) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
        return best ? best.chain : null;
    }
    // E at the counter of an open building (world/interiors/interact.js menu()).
    openCounter(o, kind) {
        if (kind === 'vending' || kind === 'drinks') return false;
        const C = this.chainOf(o);
        if (!C) {
            const rec = this.game.interiors && this.game.interiors.reg && this.game.interiors.reg.rec ? this.game.interiors.reg.rec(o.id) : null;
            const named = rec && (rec.chain || rec.brand);
            return named ? this.openChain(named, { counter: true }) : false;
        }
        const sp = o.B.special, site = sp && sp.store ? this.siteById(sp.store) : null;
        return this.open(site || { chain: C.id, name: C.name, counter: true });
    }

    // A chain's menu by its name; a clothes brand's store opens the clothes screen.
    openChain(name, opts = {}) {
        const C = chainByName(name);
        if (C) return this.open({ chain: C.id, name: opts.name || C.name, counter: !!opts.counter, id: opts.id || null });
        const st = storeByName(name), S = this.game.style;
        if (!st || !S) return false;
        return S.open({ id: opts.id || `brand_${st.id}`, kind: 'clothes', band: st.bands[0] || 1, name: opts.name || st.name, brand: st.name, store: st.id, blurb: st.blurb, sells: (x) => sells(st, x) });
    }

    // ------------------------------------------------------------------ the menu
    open(site) {
        const g = this.game, C = CHAINS[site.chain];
        if (!C || g.state !== 'playing' || !g.panel) return false;
        // (round 30, shopping: the catalogue is a list to read inside the shop; buying is done at the shelves and the till)
        if (!this.insideOf(C)) { g.ui.message(`Walk into ${C.name}: take what you want from the shelves to the till`, 3); return false; }
        if (g.police && g.police.seen && g.police.wanted > 0 && !site.counter) { g.ui.message('Not with the police on your heels', 2.5); return false; }
        const Lo = () => g.loadouts[g.who];
        this.site = site;
        const ok = g.panel.open({
            title: C.name,
            wide: C.items.length > 9,
            render: () => {
                const L = Lo();
                const url = g.settings.logos !== false ? logoDataURL(C.id, 96) : null;
                let h = `${url ? `<img class="storelogo" alt="" src="${url}" style="float:right;width:3.2rem;height:3.2rem;background:#fff;border-radius:0.5rem;padding:0.2rem;margin:0 0 0.3rem 0.6rem">` : ''}<p class="small">${esc(C.blurb)}</p><p>Health <b>${Math.round(L.health)}</b> / 100${L.armour ? ` &nbsp; Armour <b>${Math.round(L.armour)}</b>` : ''}</p>`;
                const aisles = [];
                for (const it of C.items) if (!aisles.includes(it.aisle)) aisles.push(it.aisle);
                for (const a of aisles) {
                    h += `<div class="group"><h3>${esc(a)}</h3><div class="opts">`;
                    C.items.forEach((it, i) => { if (it.aisle === a) h += btn('storebuy', i, `${esc(it.name)} <small>${esc(this.effect(it))}</small>`, it.price, g.money, false, `data-item="${esc(it.id)}"`); });
                    h += '</div></div>';
                }
                return h;
            },
            act: (d) => {
                if (d.do !== 'storebuy') return;
                const it = C.items[Number(d.v)];
                if (it) g.ui.message(`${it.name}: take it from the shelf (or ask at the counter) and pay at the till`, 3);
            },
        });
        if (ok) this.lastOpen = { chain: C.id, title: C.name, site: site.id || null };
        return ok;
    }
    effect(it) {
        if (it.heal) return it.heal >= 100 ? 'full health' : `+${it.heal} health`;
        if (it.armour) return `+${it.armour} armour`;
        if (it.tool) return 'into your hands';
        if (it.wear) return 'to the wardrobe';
        if (it.phone) return 'your new phone';
        if (it.car === 'repair') return 'your car repaired';
        if (it.car === 'wash') return 'your car cleaned';
        if (it.clothes) return 'try on, buy, wear';
        return '';
    }
    // (round 30) the open building the player is in, if it is this chain's
    insideOf(C) {
        const I = this.game.interiors, ins = I && I.inside;
        if (!ins) return false;
        const c = this.chainOf(ins.o);
        return !!(c && (!C || c.id === C.id));
    }
    buy(chainId, itemId, opts = {}) {
        const C = CHAINS[chainId], it = C && C.items.find((x) => x.id === itemId);
        return C && it ? this.buyItem(C, it, opts) : false;
    }
    // One thing bought; what it does. Returns 'closed' when the menu was closed for another screen.
    // (round 30, shopping) Only the till buys (opts.till: game/shop/shopping.js, after the scan); opts.pay(price) takes
    // the money (default: the panel's pay), opts.quiet no message. Food and drink go into the bag, to be had later.
    buyItem(C, it, opts = {}) {
        const g = this.game, L = g.loadouts[g.who], P = g.panel, say = (t, s = 2.5) => { if (!opts.quiet) g.ui.message(t, s); };
        if (!opts.till) { g.ui.message(`${it.name}: take it to the till inside ${C.name}`, 2.5); return false; }
        const pay = opts.pay || ((p) => P.pay(p));
        const SH = g.shopping;
        if (it.clothes) {
            const st = CLOTHES_STORES[it.clothes], S = g.style;
            if (!st || !S) return false;
            P.close();
            const site = { id: `${C.id}_aisle`, kind: 'clothes', band: st.bands[0] || 0, name: `${C.name}: the clothing aisle`, brand: C.name, blurb: st.blurb, sells: (x) => sells(st, x) };
            S.open(site);
            return 'closed';
        }
        if (it.heal && SH) {
            // into the bag (game/shop/inventory.js), eaten later with its animation
            if (SH.bag.count >= BAG_MAX) { g.ui.message(`Your bag is full: ${it.name} stays on the counter`, 2.5); return false; }
            if (!pay(it.price)) return false;
            this.bought++;
            SH.bag.add(goodOf(it, C.id));
            say(`${it.name}: in your bag (H to have it)`, 2);
            return true;
        }
        if (it.heal && L.health >= 100 && it.heal < 100 && !(g.body && g.body.hungry())) { say('You are not hungry: health is full'); return false; }
        if (it.tool && L.has(it.tool) && it.tool !== 'jerrycan' && it.tool !== 'spraycan') { say('You have one already'); return false; }
        if (it.wear && g.style && g.style.cur.owned.has(it.wear)) { say('That is in your wardrobe already'); return false; }
        if (it.phone && g.progress.phoneModel === it.phone) { say('That is the phone you have'); return false; }
        let car = null;
        if (it.car) { car = g.vehicle || g.lastVehicle || g.ownCar; if (!car) { say('No car of yours near: bring one'); return false; } }
        if (!pay(it.price)) return false;
        this.bought++;
        if (it.heal) { L.health = Math.min(100, L.health + it.heal); g.progress.eaten = (g.progress.eaten || 0) + 1; if (g.body) g.body.eat(it.name, { heal: it.heal }); say(`${it.name}: ${it.heal >= 100 ? 'full health' : `+${it.heal} health`}`, 2); }
        else if (it.armour) { L.armour = Math.min(100, (L.armour || 0) + it.armour); say(`${it.name}: +${it.armour} armour`); }
        else if (it.tool) {
            if (L.has(it.tool)) { const inv = L.inv[it.tool]; if (inv) inv.mag = it.tool === 'jerrycan' || it.tool === 'spraycan' ? 100 : inv.mag; }
            else { L.give(it.tool, 0); if (g.weapons && g.weapons.equip) g.weapons.equip(it.tool, true); }
            say(`${it.name}: in your hands (tools: key -, melee: key 0)`, 3);
        } else if (it.wear) {
            if (g.style) { g.style.cur.owned.add(it.wear); g.style.changed(); }
            say(`${it.name}: it hangs in your wardrobe now`, 3);
        } else if (it.phone) {
            g.progress.phoneModel = it.phone;
            this.applyPhone();
            say(`${PHONES[it.phone].name}: your new phone (T)`, 3);
        } else if (it.car === 'repair') { if (car.repair) car.repair(); say('Bodywork repaired: the car is like new', 3); }
        else if (it.car === 'wash') { if ('dirt' in car) car.dirt = 0; say('Washed and waxed', 2); }
        else say(it.note || `${it.name}: bought`, 2);
        if (g.autosaveSoon) g.autosaveSoon('shop');
        return true;
    }

    // ------------------------------------------------------------------ the phone's look
    applyPhone() {
        const g = this.game, id = (g.progress && g.progress.phoneModel) || null, P = id ? PHONES[id] : null;
        this.phoneShown = id;
        const el = typeof document !== 'undefined' ? document.getElementById('ph-body') : null;
        if (!el) return;
        if (!P) { el.style.background = ''; el.style.borderColor = ''; el.dataset.model = ''; return; }
        el.style.background = `linear-gradient(160deg, ${P.shell} 0%, ${P.shell} 8%, #0d0b22 62%)`;
        el.style.borderColor = P.edge;
        el.dataset.model = id;
    }
}

export function installStores(game) {
    const s = new Stores(game);
    game.stores = s;
    game.systems.push(s);
    return s;
}
