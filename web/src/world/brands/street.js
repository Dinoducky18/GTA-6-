// (round 30, details) The brands in the street: what the city's own street furniture carries (the newspaper boxes'
// front pages, the ice chests' labels, the bus stops' posters, the billboards' faces, a bin's overflow, a café table's
// cups), litter along the kerbs (cans, cups, fast-food bags, crisp packets), a petrol station's price board and pump
// toppers, vending machines and store-door stickers by the shops, bay markings in car parks.
//
// One layer for the whole city: it listens to the city's blocks as they come into full detail (city.listeners), works
// out its things by rule (the same every time), and draws each kind of thing as one instanced mesh with the brand
// texture, only within a radius of the camera (small things near, billboards far). An overlay item is the street
// prop itself, so a newspaper box knocked over takes its front pages with it.
//
// Not in Mini (world/world.js): there the labels are in stores and cars only.

import * as THREE from 'three';
import { merge, hintedMaterial } from '../../core/geom.js';
import { NearField, makeInstanced, chunkData } from '../nearfield.js';
import { PROP } from '../lots.js';
import { ROAD_BY_ID } from '../plan.js';
import { Rng } from '../../core/rng.js';
import { MINI, EDITION } from '../../core/edition.js';
import { brandTexture, PRODUCTS as P } from './atlas.js';
import * as K from './kit.js';

const GLOW = [0, 0.5, 0, 0.55];
// (each kind seen is one draw call: six billboards and four bus-stop posters in turn, not all the texture holds)
const LIGHT = EDITION === 'light';
const BILLBOARDS = LIGHT ? ['bb_coke', 'bb_mcd', 'bb_doritos'] : ['bb_coke', 'bb_mcd', 'bb_doritos', 'bb_redbull', 'bb_cfa', 'bb_lottery'];
const BUSADS = LIGHT ? ['bs_coke', 'bs_lays'] : ['bs_sprite', 'bs_dunkin', 'bs_coke', 'bs_lays'];
const glowPanel = (id, w, h, x, y, z, ry = 0, d = 0.01) => { const g = K.panel(id, w, h, x, y, z, ry, d)[0]; const a = g.attributes.aMat.array; for (let i = 0; i < a.length; i += 4) a[i + 3] = GLOW[3]; return g; };

// ------------------------------------------------------------------ the kinds: [geometry parts(), radius (m), mini?]
const KINDS = {
    // the city's newspaper box pair (world/props.js NEWSBOX): a front page in each window
    newsbox: [() => [glowPanel('usatoday', 0.34, 0.25, -0.27, 0.615, 0.229), glowPanel('herald', 0.34, 0.25, 0.27, 0.615, 0.229)], 70, true],
    // the ice chest (ICECHEST): its label over the blue band
    icechest: [() => [K.panel('icechest', 1.1, 0.42, 0, 0.42, 0.357)[0]], 80, true],
    // the bus stop's poster, both faces
    ...Object.fromEntries(BUSADS.map((id) => [id, [() => [glowPanel(id, 1.0, 1.62, 1.1, 0.5, -0.545), glowPanel(id, 1.0, 1.62, 1.1, 0.5, -0.685, Math.PI)], 160, true]])),
    // the billboard's face
    ...Object.fromEntries(BILLBOARDS.map((id) => [id, [() => [glowPanel(id, 9.2, 3.4, 0, 5.8, 0.215, 0, 0.02)], 600, true]])),
    // a bin full to the top: a cup, a bag, a can, a crisp packet sticking out; a can beside it
    binfull: [() => [...K.sodaCup('mcd_cup', 0.08, 0.88, 0.02, 0.3), ...K.ffBag('bk_bag', -0.1, 0.84, -0.05, 0.9, 0.7), ...K.can('coke', 0.12, 0.9, -0.12, 1.2), K.lbox(0.18, 0.24, 0.03, 'doritos', -0.05, 0.86, 0.12, { rx: -0.5, ry: 0.4, bag: true }), ...K.cup('starbucks_cup', -0.14, 0.88, -0.1, 0.2), ...K.canDown('pepsi', 0.4, 0, 0.25, 0.8)], 60, false],
    // the café table's things: two coffees, a newspaper, a bag
    cafe: [() => [...K.cup('starbucks_cup', -0.14, 0.755, 0.08, 0.4), ...K.cup('dunkin_cup', 0.16, 0.755, -0.05, -0.3), ...K.sheet('wsj', 0.28, 0.36, 0.02, 0.757, 0.12, 0.5), ...K.ffBag('subway_bag', 0.1, 0.755, 0.18, 1.2, 0.6)], 60, false],
    // litter on the pavement by the kerb: a few bits a metre or two apart (turned every which way, so no two look alike)
    litter: [() => [...K.canDown('coke', 0, 0, 0, 0.4), ...K.flatBag('doritos', 0.9, 0, 0.5, 2.0, 0.8), ...K.sheet('rx_receipt', 0.07, 0.14, -0.7, 0, -0.3, 1.0), ...K.cupDown('mcd_cup', -1.6, 0, 0.9, 1.2), ...K.flatBar('snickers', 1.7, 0, -0.6, 0.3)], 45, false],
    // a vending machine pair by a shop's wall (Coca-Cola and Pepsi), a snack machine
    vendpair: [() => [K.pbox(0.95, 1.85, 0.78, 0x23262b, -0.5, 0.925, 0), glowPanel('vend_coke', 0.93, 1.83, -0.5, 0.01, 0.392), K.pbox(0.95, 1.85, 0.78, 0x23262b, 0.5, 0.925, 0), glowPanel('vend_pepsi', 0.93, 1.83, 0.5, 0.01, 0.392)], 110, true],
    vendsnack: [() => [K.pbox(0.95, 1.85, 0.78, 0x23262b, 0, 0.925, 0), glowPanel('vend_snack', 0.93, 1.83, 0, 0.01, 0.392)], 110, true],
    // behind the shops: a dumpster with its lid up, bin bags beside it, a pallet and crates
    backyard: [() => {
        const out = [], M = [0, 0.6, 0.2, 0], BAG = 0x1a1c1e;
        out.push(K.pbox(1.9, 1.15, 1.1, 0x2a5a3a, 0, 0.6, 0, M), K.pbox(2.0, 0.08, 1.2, 0x23502f, 0, 1.2, -0.1, M, -0.35), K.panel('dumpster', 1.0, 0.5, 0, 0.4, 0.556)[0]);
        for (const [x, z] of [[-0.6, 0.15], [0.6, -0.15]]) out.push(K.pbox(0.08, 0.15, 0.08, 0x1a1a1a, x, 0.075, z + 0.5, M));
        for (const [x, z, sc] of [[1.25, 0.6, 1], [1.55, 0.2, 0.85], [1.3, -0.25, 0.9], [-1.3, 0.55, 0.8]]) out.push(K.pcyl(0.26 * sc, 0.5 * sc, BAG, x, 0.25 * sc, z, [0, 0.3, 0, 0], 7, 0, 0, 0, 0.18 * sc), K.pbox(0.08, 0.1, 0.08, BAG, x, 0.55 * sc, z, [0, 0.3, 0, 0]));
        for (let k = 0; k < 3; k++) out.push(K.pbox(1.2, 0.03, 0.14, 0xb89a6a, -2.4, 0.13, -0.45 + k * 0.45), K.pbox(0.1, 0.1, 1.0, 0xa08458, -2.4 + (k - 1) * 0.55, 0.05, 0));
        out.push(K.pbox(0.5, 0.3, 0.4, 0xb08a58, -2.5, 0.31, 0.1), K.pbox(0.5, 0.3, 0.4, 0xb08a58, -2.3, 0.61, 0.05, [0, 0.7, 0, 0], 0, 0.3, 0), K.pbox(0.4, 0.25, 0.3, 0x1d4f9e, -3.3, 0.125, 0.4, [0, 0.5, 0, 0]));
        return out;
    }, 70, false],
    // flyers stapled to a lamp post (three, round the pole)
    poleflyers: [() => [K.panel('fl_band', 0.16, 0.24, 0, 1.45, 0.13, 0, 0.003)[0], K.panel('fl_rent', 0.16, 0.24, 0.12, 1.62, 0.05, 1.4, 0.003)[0], K.panel('fl_lost', 0.16, 0.24, -0.12, 1.3, 0.04, -1.3, 0.003)[0], K.panel('fl_lessons', 0.14, 0.2, 0, 1.75, -0.13, Math.PI, 0.003)[0]], 40, false],
    // a cash machine by a shop's wall, and a hand truck with cases of soda by the vending machines
    atm: [() => [K.pbox(0.7, 1.5, 0.55, 0x3a3d40, 0, 0.75, 0, [0, 0.4, 0.5, 0]), K.pbox(0.62, 0.3, 0.3, 0x2a2c30, 0, 1.2, 0.3, [0, 0.4, 0.5, 0], -0.3), glowPanel('st_atm', 0.5, 0.36, 0, 1.25, 0.285), K.pbox(0.3, 0.22, 0.02, 0x0a1a2a, 0, 1.31, 0.42, [0, 0.1, 0, 0.6], -0.6), K.pbox(0.22, 0.05, 0.12, 0x9aa2aa, 0, 1.05, 0.34, [0, 0.3, 0.7, 0])], 80, false],
    handtruck: [() => {
        const out = [], R = 0x9aa2aa, M = [0, 0.35, 0.8, 0];
        out.push(K.pbox(0.04, 1.2, 0.04, R, -0.22, 0.6, -0.1, M, -0.1), K.pbox(0.04, 1.2, 0.04, R, 0.22, 0.6, -0.1, M, -0.1), K.pbox(0.5, 0.03, 0.3, R, 0, 0.02, 0.1, M));
        out.push(K.pcyl(0.12, 0.06, 0x1a1a1a, -0.3, 0.12, -0.12, [0, 0.9, 0, 0], 10, 0, 0, Math.PI / 2), K.pcyl(0.12, 0.06, 0x1a1a1a, 0.3, 0.12, -0.12, [0, 0.9, 0, 0], 10, 0, 0, Math.PI / 2));
        for (let k = 0; k < 4; k++) { const id = k % 2 ? 'case_pepsi' : 'case_coke'; out.push(K.lbox(0.42, 0.13, 0.28, id, 0, 0.04 + k * 0.135, 0.1, {})); }
        return out;
    }, 70, false],
    // stickers on a real store's glass beside its door (stores.js tells the layer where the door is)
    door_conv: [() => [['st_open24', -1.15, 1.45], ['st_ebt', -1.15, 1.2], ['st_atm', 1.15, 1.45], ['st_lotto', 1.15, 1.2], ['st_cards', 1.15, 0.95], ['st_beer', -1.15, 0.95]].map(([id, x, y]) => K.panel(id, 0.22, 0.22, x, y, 0.03, 0, 0.004)[0]), 50, true],
    door_food: [() => [['st_open24', -1.15, 1.4], ['st_cards', 1.15, 1.4], ['st_nosmoke', 1.15, 1.12], ['st_coffee', -1.15, 1.12]].map(([id, x, y]) => K.panel(id, 0.22, 0.22, x, y, 0.03, 0, 0.004)[0]), 50, true],
    door_shop: [() => [['st_cards', 1.15, 1.4], ['st_nosmoke', 1.15, 1.12], ['st_hc', -1.15, 1.3]].map(([id, x, y]) => K.panel(id, 0.22, 0.22, x, y, 0.03, 0, 0.004)[0]), 50, true],
    // a trolley corral in a car park: a rail frame, its sign, three trolleys nested in it
    corral: [() => {
        const M = [0, 0.35, 0.8, 0], R = 0x9aa2aa, out = [];
        for (const x of [-0.75, 0.75]) { out.push(K.pbox(0.05, 0.05, 4.0, R, x, 0.9, 0, M), K.pbox(0.05, 0.05, 4.0, R, x, 0.5, 0, M)); for (const z of [-1.95, 0, 1.95]) out.push(K.pbox(0.06, 0.95, 0.06, R, x, 0.475, z, M)); }
        out.push(K.pbox(1.5, 0.05, 0.05, R, 0, 0.9, -1.95, M), K.pbox(0.06, 1.8, 0.06, R, 0, 0.9, -2.0, M));
        out.push(K.lbox(0.7, 0.35, 0.02, 'pk_pickup', 0, 1.6, -2.0, { back: true }));
        for (let k = 0; k < 3; k++) { const z = -1.2 + k * 0.32, C = 0xc8102e; out.push(K.pbox(0.55, 0.42, 0.85, C, 0, 0.75, z, [0, 0.5, 0.3, 0]), K.pbox(0.5, 0.03, 0.8, 0x3a3d40, 0, 0.18, z, M), K.pbox(0.55, 0.05, 0.05, 0x2a2c30, 0, 1.02, z - 0.45, M)); }
        return out;
    }, 90, false],
};
// petrol: per brand a price board (on the station's pole, both faces) and a pump topper (both faces)
const FUELS = ['shell', 'chevron', 'bp', 'exxon', 'marathon'];
for (const f of FUELS) {
    KINDS[`fb_${f}`] = [() => [glowPanel(`fb_${f}`, 2.0, 3.3, 0, 3.1, 0.2, 0, 0.04), glowPanel(`fb_${f}`, 2.0, 3.3, 0, 3.1, -0.2, Math.PI, 0.04), K.pbox(2.1, 3.4, 0.36, 0x3a3d40, 0, 4.75, 0)], 350, true];
    KINDS[`fp_${f}`] = [() => [K.pbox(0.1, 2.0, 0.1, 0x9aa2aa, 0, 1.0, 0), glowPanel(`fp_${f}`, 0.8, 1.2, 0, 2.0, 0.04), glowPanel(`fp_${f}`, 0.8, 1.2, 0, 2.0, -0.04, Math.PI)], 160, true];
    // the canopy's fascia in the brand's colours on all four edges (made one metre long: the instance is stretched to the canopy's length;
    // the ends are 8 m, the canopy's depth, and stand at x = +-0.5 before the stretch)
    KINDS[`fc_${f}`] = [() => [
        glowPanel(`fc_${f}`, 0.5, 0.62, -0.25, 4.72, 4.06, 0, 0.02), glowPanel(`fc_${f}`, 0.5, 0.62, 0.25, 4.72, 4.06, 0, 0.02),
        glowPanel(`fc_${f}`, 0.5, 0.62, -0.25, 4.72, -4.06, Math.PI, 0.02), glowPanel(`fc_${f}`, 0.5, 0.62, 0.25, 4.72, -4.06, Math.PI, 0.02),
        glowPanel(`fc_${f}`, 8.1, 0.62, 0.506, 4.72, 0, Math.PI / 2, 0.02), glowPanel(`fc_${f}`, 8.1, 0.62, -0.506, 4.72, 0, -Math.PI / 2, 0.02)], 350, true];
}

// ------------------------------------------------------------------ the layer
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const matOf = (b, m) => m.compose(_p.set(b.x, b.y, b.z), _q.setFromAxisAngle(UP, b.rot || 0), _s.set(b.sx || 1, 1, 1));
const hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };

export class StreetBrands {
    constructor(city, plan, scene, opts = {}) {
        this.city = city; this.plan = plan; this.scene = scene;
        this.mat = hintedMaterial({ map: brandTexture() });
        this.mat.name = 'brands';
        if (city.materials && city.materials.night) city.materials.night.push(this.mat);
        this.fields = new Map();
        this.chunks = new Map();        // key -> [kind names with items]
        this.lite = opts.lite ?? MINI;
        this.cap = opts.cap || (this.lite ? 160 : 320);
        this.t = 0; this.turn = 0;
        this.listener = { add: (ch) => this.addChunk(ch), remove: (ch) => this.removeChunk(ch) };
        if (city.listeners) city.listeners.push(this.listener);
        if (city.live) for (const ch of city.live.values()) this.addChunk(ch);
    }
    field(kind) {
        let f = this.fields.get(kind);
        if (f) return f;
        const K0 = KINDS[kind];
        if (!K0 || (this.lite && !K0[2])) return null;
        const geo = merge(K0[0]());
        const big = K0[1] > 300;
        const mesh = makeInstanced(geo, this.mat, big ? 48 : this.cap);
        mesh.name = `brands:${kind}`;
        mesh.castShadow = false; mesh.receiveShadow = true;
        f = new NearField(mesh, { radius: this.lite ? Math.min(K0[1], big ? 400 : K0[1] * 0.6) : K0[1] });
        this.scene.add(mesh);
        this.fields.set(kind, f);
        return f;
    }

    // ---- a block's things, by rule
    addChunk(ch) {
        if (!ch || this.chunks.has(ch.key) || ch.key === 'static') return;
        const by = new Map(), put = (kind, it) => { let L = by.get(kind); if (!L) by.set(kind, L = []); L.push(it); };
        const rng = new Rng((424243 + (typeof ch.key === 'number' ? ch.key * 7919 : String(ch.key).length * 131)) >>> 0);
        for (const p of ch.props || []) {
            const h = hash(p.x, p.z);
            if (p.type === PROP.NEWSBOX) put('newsbox', p);
            else if (p.type === PROP.ICECHEST) put('icechest', p);
            else if (p.type === PROP.BUSSTOP) put(BUSADS[Math.floor(h * BUSADS.length)], p);
            else if (p.type === PROP.BILLBOARD) put(BILLBOARDS[Math.floor(h * BILLBOARDS.length)], p);
            else if (p.type === PROP.BIN && h < 0.55) put('binfull', p);
            else if (p.type === PROP.CAFESET) put('cafe', p);
            // flyers on lamp posts and utility poles, one in three
            if ((p.type === PROP.LAMP || p.type === PROP.UPOLE) && !p.small && hash(p.x, p.z, 13) < 0.33) put('poleflyers', { x: p.x, y: p.y, z: p.z, rot: hash(p.x, p.z, 14) * 6.28 });
            // litter where people stop: by bins, benches and bus stops, a few steps away
            if ((p.type === PROP.BIN || p.type === PROP.BENCH || p.type === PROP.BUSSTOP) && hash(p.x, p.z, 3) < 0.45) {
                const a = (p.rot || 0) + (hash(p.x, p.z, 5) - 0.5) * 2, d = 1.2 + hash(p.x, p.z, 6) * 1.5;
                put('litter', { x: p.x + Math.sin(a) * d, y: p.y + 0.005, z: p.z + Math.cos(a) * d, rot: hash(p.x, p.z, 7) * 6.28 });
            }
            // vending machines by a shop's wall where its own street furniture stands (a newspaper box, an ice chest)
            if ((p.type === PROP.ICECHEST || p.type === PROP.NEWSBOX) && hash(p.x, p.z, 9) < 0.5) {
                const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), off = p.type === PROP.ICECHEST ? 1.9 : 1.6;
                const vs = hash(p.x, p.z, 11) < 0.5 ? 1 : -1, c2 = Math.cos(p.rot || 0), s2 = Math.sin(p.rot || 0);
                if (hash(p.x, p.z, 15) < 0.5) put('handtruck', { x: p.x + c2 * (off + 1.3) * vs + Math.sin(p.rot || 0) * 0.6, y: p.y, z: p.z - s2 * (off + 1.3) * vs + Math.cos(p.rot || 0) * 0.6, rot: (p.rot || 0) + 0.4 });
                else put('atm', { x: p.x - c2 * off * vs, y: p.y, z: p.z + s2 * off * vs, rot: p.rot || 0 });
                put(hash(p.x, p.z, 10) < 0.7 ? 'vendpair' : 'vendsnack', { x: p.x + c * off * (hash(p.x, p.z, 11) < 0.5 ? 1 : -1), y: p.y, z: p.z - s * off * (hash(p.x, p.z, 11) < 0.5 ? 1 : -1), rot: p.rot || 0 });
            }
        }
        // litter along the kerbs of the block's streets: a few bits a hundred metres
        for (const e of ch.edges || []) {
            const cls = ROAD_BY_ID[e.cls];
            if (!(e.len > 20) || !cls || !(cls.walk > 0)) continue;
            const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
            if (!A || !B) continue;
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, half = cls.width / 2;
            for (let s = rng.float(10, 40); s < e.len - 10; s += rng.float(30, 90)) {
                const side = rng.sign(), o = half + cls.walk * rng.float(0.08, 0.3), t = s / e.len;
                const y = (this.plan.edgeHeight ? this.plan.edgeHeight(e, t) : 0) + 0.01;
                put('litter', { x: A.x + dx * s - dz * o * side, y, z: A.z + dz * s + dx * o * side, rot: rng.float(0, 6.28) });
            }
        }
        // petrol stations (world/lots_county.js puts their brand, pole and pumps in brandSpots)
        for (const b of ch.brandSpots || []) {
            if (b.kind !== 'fuel') continue;
            const f = FUELS.includes(b.brand) ? b.brand : FUELS[Math.floor(hash(b.x, b.z) * FUELS.length)];
            if (b.pole) put(`fb_${f}`, b.pole);
            for (const q of b.pumps || []) put(`fp_${f}`, q);
            if (b.canopy) put(`fc_${f}`, b.canopy);
        }
        // behind the shops: the side of a shop building away from its street gets a dumpster, bags, pallets and crates
        for (const b of ch.boxes || []) {
            if (!(b.flags & 1) || !(b.w > 8 && b.d > 8) || hash(b.x, b.z, 31) > 0.6 || !this.plan.nearestRoad) continue;
            const r = this.plan.nearestRoad(b.x, b.z, 80);
            if (!r) continue;
            let ux = b.x - r.x, uz = b.z - r.z;
            if (Math.abs(ux) > Math.abs(uz)) { ux = Math.sign(ux); uz = 0; } else { uz = Math.sign(uz); ux = 0; }
            const half = ux ? b.w / 2 : b.d / 2, along = (hash(b.x, b.z, 32) - 0.5) * (ux ? b.d : b.w) * 0.5;
            const x = b.x + ux * (half + 1.0) + uz * along, z = b.z + uz * (half + 1.0) + ux * along;
            const y = this.plan.heightAt ? this.plan.heightAt(x, z) : (b.y0 || 0);
            put('backyard', { x, y, z, rot: Math.atan2(ux, uz) });
        }
        // car parks big enough for a supermarket: a trolley corral in the middle of one side
        for (const pd of ch.pads || []) {
            if (pd.layer !== 'parking') continue;
            const w = pd.x1 - pd.x0, d = pd.z1 - pd.z0;
            if (w * d < 600 || hash(pd.x0, pd.z0, 21) > 0.6) continue;
            const x = (pd.x0 + pd.x1) / 2 + (w > d ? w * 0.18 : 0), z = (pd.z0 + pd.z1) / 2 + (w > d ? 0 : d * 0.18);
            const y = this.plan.heightAt ? this.plan.heightAt(x, z) : 0;
            put('corral', { x, y: y + 0.02, z, rot: w > d ? 0 : Math.PI / 2 });
        }
        const kinds = [];
        for (const [kind, items] of by) {
            const f = this.field(kind);
            if (!f) continue;
            let cx = 0, cz = 0;
            for (const it of items) { cx += it.x; cz += it.z; }
            cx /= items.length; cz /= items.length;
            let rad = 0;
            for (const it of items) rad = Math.max(rad, Math.hypot(it.x - cx, it.z - cz));
            f.add(ch.key, chunkData(items, matOf, null, cx, cz, rad + 2));
            kinds.push(kind);
        }
        this.chunks.set(ch.key, kinds);
    }
    removeChunk(ch) {
        const kinds = this.chunks.get(ch.key);
        if (!kinds) return;
        for (const k of kinds) { const f = this.fields.get(k); if (f) f.remove(ch.key); }
        this.chunks.delete(ch.key);
    }

    // a real store's door (game/stores.js, once its building is known): the stickers on the glass beside it, by the kind of store
    storeDoor(s, kind) {
        const d = s && s.place && s.place.door;
        if (!d || this.doors?.has(s.id)) return;
        (this.doors || (this.doors = new Set())).add(s.id);
        const k = kind === 'convenience' || kind === 'fuel' || kind === 'pharmacy' || kind === 'grocery' ? 'door_conv' : kind === 'food' || kind === 'coffee' ? 'door_food' : 'door_shop';
        const f = this.field(k);
        if (!f) return;
        const y = s.y != null ? s.y - 0.1 : 0;
        const it = { x: d.x, y, z: d.z, rot: Math.atan2(d.nx, d.nz) };
        f.add(`door:${s.id}`, chunkData([it], matOf, null, it.x, it.z, 2));
        f.dirty = true; f.wait = 99;
    }

    // a few fields a frame; every second each is looked at again (a prop knocked over takes its overlay with it)
    update(cam, dt = 0.016) {
        if (!cam) return;
        this.t += dt;
        const all = [...this.fields.values()];
        if (!all.length) return;
        if (this.t > 1) { this.t = 0; for (const f of all) if (f.mesh.count) { f.dirty = true; f.wait = 99; } }
        for (let k = 0; k < 3; k++) { const f = all[this.turn++ % all.length]; f.update(cam.x, cam.z); }
    }
    stats() { let n = 0, draws = 0; for (const f of this.fields.values()) { n += f.mesh.count; if (f.mesh.visible) draws++; } return { items: n, draws, kinds: this.fields.size }; }
    dispose() {
        const L = this.city.listeners; if (L) { const i = L.indexOf(this.listener); if (i >= 0) L.splice(i, 1); }
        for (const f of this.fields.values()) { this.scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.dispose(); }
        this.fields.clear(); this.chunks.clear();
    }
}
