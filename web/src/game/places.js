// Which buildings are the special places: the gun stores, the car dealers, the police
// stations, the hospital and the player's home. They are chosen by rule from what the
// map offers, never by fixed coordinates, and as the map's buildings come in (a map
// that is generated while the player travels gets its places the same way):
//   - a place the map names with a kerb spot (content.spots.gunshops, .police,
//     .hospitals, and .dealers = [{ x, z, name, kind: 'economy' | 'premium' | 'trucks' }]
//     if a map has them) goes into the nearest building that suits, once the buildings
//     round the spot are there;
//   - car dealers the map does not name: the roomiest shop building by a street in
//     each square of 1.4 km, their kinds taking turns (so the first three are an
//     everyday dealer, a premium one, and trucks and motorbikes).
// Also here: the lettering over their doors and their dots on the maps.
//
//   game.places.list                 [{ kind, name, id, x, z, door }]
//   game.places.of(kind)             the same, one kind
//   game.places.onPlace              array of (place) => {} called when a place is found
//   game.places.home()               { id, x, z } of the player's home, or null

import { POLICE_NAME, CITY_NAME } from '../data/cities/index.js';
import * as THREE from 'three';
import { makeTextTexture } from '../world/textures.js';
import { SignAtlas } from './signatlas.js';     // (round 16: the boards in one texture)
import { styleName, classify, partStoreys } from '../world/interiors/layout.js';
import { signAniso } from '../world/pbr/surfq.js';     // (round 19)
import { box, merge } from '../core/geom.js';
import { MINI } from '../core/edition.js';
// (round 31) the kinds of place that get a shop front (game/stores.js chains: shop, petrol, restaurant ...; game/style.js;
// the gun stores, the dealers, the going-out places)
const SHOP_FRONT = /shop|store|petrol|restaurant|cafe|bar|clothes|barber|tattoo|dealer|gunstore|pharm|grocer|diner|bakery|club|arcade|bowling|cinema|gym/;
const shopFrontMat = { solid: null, glow: null };

export const DEALERS = [
    { kind: 'economy', name: 'Meridian Motors', sub: 'everyday cars' },
    { kind: 'premium', name: 'Prestige Auto Gallery', sub: 'premium and sports cars' },
    { kind: 'trucks', name: 'Harbor Trucks & Bikes', sub: 'trucks, vans and motorbikes' },
];
const SQUARE = 1400;

export class Places {
    constructor(game) {
        this.game = game;
        const reg = this.reg = game.interiors.reg;
        this.list = [];
        this.onPlace = [];
        this.taken = new Set();
        this.done = new Set();            // spots that have their building
        this.squares = new Map();         // square -> the best dealer candidate seen in it { id, score }
        this.dealt = new Set();           // squares that have their dealer
        this.signs = new THREE.Group();
        this.signs.name = 'places:signs';
        game.scene.add(this.signs);
        this.timer = 0;
        this.nDealers = 0;
        reg.onAdd.push((e) => this.consider(e));
        reg.onRemove.push((id) => this.forget(id));
    }

    // A building has come into the map: could it be a dealer?
    consider(e) {
        const b = e.b, area = b.w * b.d;
        const n = styleName(b.style);
        if (!((b.flags & 1) || /MALL|STRIP|DEALER/.test(n)) || Math.min(b.w, b.d) < 15 || area < 300 || area > 2600) return;
        const key = Math.floor(b.x / SQUARE) * 4096 + Math.floor(b.z / SQUARE);
        if (this.dealt.has(key)) return;
        const score = (b.h - b.bury < 20 ? 0 : 60) + Math.abs(area - 900) * 0.03;
        const cur = this.squares.get(key);
        if (!cur || score < cur.score) this.squares.set(key, { id: e.id, score, key });
    }
    forget(id) {
        const i = this.list.findIndex((p) => p.id === id);
        if (i < 0) return;
        const p = this.list[i];
        this.list.splice(i, 1);
        if (p.front) { this.signs.remove(p.front); for (const ch of p.front.children) ch.geometry.dispose(); }
        if (p.sign) {
            this.signs.remove(p.sign); p.sign.geometry.dispose();
            if (p.sign.userData.slot >= 0) this.atlas.remove(p.sign.userData.slot); else { p.sign.material.map.dispose(); p.sign.material.dispose(); }
        }
        this.taken.delete(id);
        if (p.spot) this.done.delete(p.spot);
        if (p.square !== undefined) this.dealt.delete(p.square);
        this.reg.special.delete(id);
    }

    // The building nearest a spot that suits: size between lo and hi (m2), shop fronts preferred.
    nearest(x, z, lo, hi, want, reach = 140) {
        const reg = this.reg;
        let best = -1, bs = 1e9;
        for (const id of reg.near(x, z, reach, [])) {
            if (this.taken.has(id)) continue;
            const b = reg.rec(id), area = b.w * b.d;
            if (Math.min(b.w, b.d) < 7.5 || area < lo || area > hi) continue;
            const d = reg.dist(id, x, z);
            if (d > reach) continue;
            const score = d + Math.abs(area - want) * 0.06 + ((b.flags & 1) ? 0 : 25) + (b.h - b.bury > 30 ? 20 : 0);
            if (score < bs) { bs = score; best = id; }
        }
        return best;
    }

    set(id, kind, name, extra = {}) {
        if (id < 0) return null;
        const I = this.game.interiors, reg = this.reg;
        this.taken.add(id);
        reg.special.set(id, { kind, name, ...extra });
        reg.cache.delete(id);
        const o = I.open.get(id);
        if (o) I.close(o);                 // (opened as an ordinary building a moment ago: again, as what it is)
        const inf = I.info(id);
        if (!inf) return null;
        const d = inf.doors[0];
        const p = { kind, name, id, x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4, door: d, ...extra };
        if (kind === 'gunstore' || kind === 'dealer' || extra.sign) {
            // lettering over the door (extra.sign: { text, bg, color } for the shops of other systems)
            const sg = extra.sign || {}, text = (sg.text || name).toUpperCase();
            const tex = makeTextTexture(text, { w: 1024, h: 128, bg: sg.bg || (kind === 'gunstore' ? '#051A53' : '#F4F8FF'), color: sg.color || (kind === 'gunstore' ? '#FFC837' : '#051A53'), size: text.length > 18 ? 62 : 78 });
            // (a brand's mark at each end of the board, when another system gives one: sg.logo, a canvas)
            if (sg.logo && tex.image && tex.image.getContext) { const c2 = tex.image.getContext('2d'); for (const x of [8, 1024 - 120]) { c2.fillStyle = '#ffffff'; c2.fillRect(x, 8, 112, 112); c2.drawImage(sg.logo, x + 8, 16, 96, 96); } tex.needsUpdate = true; }
            const w = Math.min(9, (0.42 * text.length + 1.2) * (sg.scale || 1));      // (sg.scale: the big stores' signs are bigger, game/stores.js)
            // (round 16) into the shared atlas: one texture and one material for every board (game/signatlas.js)
            if (!this.atlas && typeof document !== 'undefined') { this.atlas = new SignAtlas(this.game.renderer); this.atlas.tex.anisotropy = signAniso(this.game.quality && this.game.quality.name, this.game.renderer); }      // (round 19: sharper at an angle)
            const slot = this.atlas && tex.image ? this.atlas.add(tex.image) : -1;
            const geo = new THREE.PlaneGeometry(w, w / 8);
            let mat;
            if (slot >= 0) { this.atlas.mapUv(geo, slot); mat = this.atlas.mat; tex.dispose(); } else mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
            const m = new THREE.Mesh(geo, mat);
            m.userData.slot = slot;
            m.position.set(d.x + d.nx * 0.22, inf.ground + (sg.scale ? 3.75 : 3.05), d.z + d.nz * 0.22);      // (a bigger board above the awnings)
            m.rotation.y = Math.atan2(d.nx, d.nz);
            this.signs.add(m);
            p.sign = m;
        }
        // (round 31, hd look: "the shops look bland") a fuller shop front: a striped awning in the shop's colour over the
        // door, a lit sign box standing out from the wall, lamps either side of the door (lit at night). Not in Mini.
        if (!MINI && SHOP_FRONT.test(kind) && typeof document !== 'undefined') p.front = this.shopFront(d, inf.ground, (extra.sign && extra.sign.bg) || extra.band || (kind === 'gunstore' ? '#051A53' : null), (extra.sign && extra.sign.color) || null);
        this.list.push(p);
        for (const fn of this.onPlace) fn(p);
        return p;
    }
    shopFront(d, ground, bg, fg) {
        const col = (v, dflt) => (typeof v === 'number' ? v : typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v) ? parseInt(v.replace('#', ''), 16) : dflt);
        const c = col(bg, 0x00abeb), c2 = col(fg, 0xffffff);
        const lit = (k) => { const r = ((k >> 16) & 255) / 255, g = ((k >> 8) & 255) / 255, b = (k & 255) / 255, m = Math.max(r, g, b, 0.01), f = Math.min(1, 0.85 / m); return (Math.round(r * f * 255) << 16) | (Math.round(g * f * 255) << 8) | Math.round(b * f * 255); };
        const W = 4.4, m = [0, 0.8, 0, 0], P = [], G = [];
        // the awning: a sloped canopy with stripes, its valance, two arms to the wall
        P.push(box(W, 0.05, 1.45, c, 0, 2.62, 0.68, m, 0.3, 0, 0));
        for (let i = 0; i < 6; i++) P.push(box(W / 12, 0.02, 1.46, 0xf4f4f0, -W / 2 + W / 12 * (2 * i + 1.5), 2.655, 0.68, m, 0.3, 0, 0));
        P.push(box(W, 0.26, 0.03, c, 0, 2.27, 1.38, m), box(W, 0.04, 0.035, 0xf4f4f0, 0, 2.27, 1.39, m));
        for (const sx of [-1, 1]) P.push(box(0.04, 0.04, 1.5, 0x23262b, sx * (W / 2 - 0.1), 2.52, 0.7, m, 0.62, 0, 0));
        // lamps either side of the door: a dark housing, a warm glow
        for (const sx of [-1, 1]) { P.push(box(0.18, 0.3, 0.14, 0x23262b, sx * (W / 2 + 0.35), 2.05, 0.07, m)); G.push(box(0.12, 0.18, 0.02, 0xfff0c8, sx * (W / 2 + 0.35), 2.08, 0.15, m)); }
        // the sign box standing out from the wall on a bracket: the shop's colour, a white border, lit
        const sx = W / 2 + 1.0;
        P.push(box(0.05, 0.05, 1.25, 0x23262b, sx, 3.95, 0.62, m), box(0.05, 0.05, 1.25, 0x23262b, sx, 3.15, 0.62, m));
        G.push(box(0.16, 0.86, 1.06, lit(c), sx, 3.12, 0.72, m), box(0.17, 0.12, 0.8, c2, sx, 3.5, 0.72, m), box(0.17, 0.08, 0.6, c2, sx, 3.32, 0.72, m));
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(merge(P), shopFrontMat.solid || (shopFrontMat.solid = new THREE.MeshLambertMaterial({ vertexColors: true }))));
        grp.add(new THREE.Mesh(merge(G), shopFrontMat.glow || (shopFrontMat.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))));
        grp.position.set(d.x, ground, d.z);
        grp.rotation.y = Math.atan2(d.nx, d.nz);
        grp.name = 'places: shop front';
        this.signs.add(grp);
        return grp;
    }

    // Now and then: give the spots and the squares whose buildings have arrived their places.
    update(dt, game) {
        this.timer -= dt;
        if (this.timer > 0) return;
        this.timer = 1;
        const reg = this.reg;
        if (!reg.ready) return;
        const spots = game.world.content.spots || {};
        const each = (list, kind, lo, hi, want, dflt, extra) => {
            for (const s of list || []) {
                if (this.done.has(s)) continue;
                const id = this.nearest(s.x, s.z, lo, hi, want);
                if (id < 0) continue;
                this.done.add(s);
                this.set(id, kind, s.name || dflt, { spot: s, ...(extra ? extra(s) : {}) });
            }
        };
        each(spots.gunshops, 'gunstore', 70, 2200, 260, 'Harbor Arms');
        each(spots.police, 'police', 120, 4000, 500, `${POLICE_NAME} station`);
        each(spots.hospitals, 'hospital', 200, 6000, 900, 'Hospital');
        // (a map built as the player goes: three dealer spots chosen by rule from its lots, which
        // are known before their buildings are; the building is picked when they arrive)
        if (!spots.dealers && !this.lotDealers && game.world.lotsNear && game.state === 'playing') this.lotDealers = this.dealerLots(game);
        const given = spots.dealers || this.lotDealers || [];
        if (given.length) each(given, 'dealer', 250, 4000, 800, 'Car dealer', (s) => { const D = DEALERS.find((d) => d.kind === s.kind) || DEALERS[this.nDealers++ % 3]; return { dealer: D.kind, sub: D.sub, name: s.name || D.name }; });
        else {
            const keys = Array.from(this.squares.keys()).filter((k) => !this.dealt.has(k)).sort((a, b) => a - b);
            for (const k of keys) {
                const c = this.squares.get(k);
                if (this.taken.has(c.id) || !reg.byId.has(c.id)) { this.squares.delete(k); continue; }
                // by a street?
                const b = reg.rec(c.id);
                const nr = game.world.plan.nearestRoad(b.x, b.z, 90);
                if (!nr || nr.dist > Math.max(b.w, b.d) / 2 + 18) { this.squares.delete(k); continue; }
                const D = DEALERS[this.nDealers++ % 3];
                this.dealt.add(k);
                this.set(c.id, 'dealer', D.name, { dealer: D.kind, sub: D.sub, square: k });
            }
        }
        // the player's home, once the buildings round the start are known
        const g = game;
        if (g.state === 'playing' && (g.progress.home === undefined || g.progress.home < 0 || !reg.byId.has(g.progress.home)) && g.ownCar) {
            const P = g.ownCar.group.position;
            g.progress.home = this.pickHome(P.x, P.z);
        }
    }

    of(kind) { return this.list.filter((p) => p.kind === kind); }

    // Three dealer spots by rule (never by coordinates): lots on a street, in town for the
    // everyday and the premium dealer, among works and yards for trucks and bikes (or in
    // town where there are none), the nearest to the player that are at least 120 m away
    // and 350 m from each other.
    dealerLots(game, at = null) {
        const W = game.world, P = at || game.playerPos(), out = [];
        const onStreet = (l) => !l.place && l.w * l.d > 500 && Object.values(l.roads).some((r) => r);
        const want = [['economy', (l) => l.zone === 'suburb' || l.zone === 'centre' || l.zone === 'old town'], ['premium', (l) => l.zone === 'centre' || l.zone === 'residential' || l.zone === 'old town'], ['trucks', (l) => l.zone === 'industrial']];
        for (const [kind, pred] of want) {
            let lots = W.lotsNear(P.x, P.z, 2600, (l) => onStreet(l) && pred(l), 600);
            if (!lots.length) lots = W.lotsNear(P.x, P.z, 2600, onStreet, 600);
            const l = lots.find((c) => Math.hypot(c.x - P.x, c.z - P.z) > 120 && out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 350));
            if (l) out.push({ x: l.x, z: l.z, kind, name: (DEALERS.find((d) => d.kind === kind) || DEALERS[0]).name });
        }
        return out;
    }

    // The player's home: the flats or the house nearest a point.
    pickHome(x, z) {
        const reg = this.reg;
        let best = -1, bd = 1e9;
        for (const id of reg.near(x, z, 260, [])) {
            if (reg.special.has(id)) continue;
            const b = reg.rec(id);
            if (b.h - b.bury > 45) continue;
            const d = reg.dist(id, x, z);
            if (d >= bd) continue;
            // (by the record alone: nothing is worked out for the buildings that are not chosen)
            const cls = classify(b, partStoreys(b).length);
            if (cls !== 'flats' && cls !== 'house' && cls !== 'cabin') continue;
            bd = d; best = id;
        }
        return best;
    }
    home() {
        const id = this.game.progress.home;
        if (id === undefined || id < 0) return null;
        const inf = this.game.interiors.info(id);
        return inf ? { id, x: inf.doors[0].x + inf.doors[0].nx * 1.4, z: inf.doors[0].z + inf.doors[0].nz * 1.4 } : null;
    }

    // On the minimap and the big map: the car dealers (in the map's "Dealers" kind) and
    // the player's home (gun stores are given by gunshop.js).
    blips(out) {
        for (const p of this.list) if (p.kind === 'dealer') out.push({ x: p.x, z: p.z, cat: 'dealer', icon: 'car', size: 4.5, label: p.name, kind: `car dealer: ${p.sub}` });
        // (a dealer whose building has not been built yet: its spot)
        for (const s of this.lotDealers || []) if (!this.done.has(s)) { const D = DEALERS.find((d) => d.kind === s.kind); out.push({ x: s.x, z: s.z, cat: 'dealer', icon: 'car', size: 4.5, label: s.name, kind: `car dealer: ${D ? D.sub : ''}` }); }
        const h = this.home();
        if (h) out.push({ x: h.x, z: h.z, cat: 'property', icon: 'house', size: 4, label: 'Your home', kind: 'your home: sleep here' });
    }
}
