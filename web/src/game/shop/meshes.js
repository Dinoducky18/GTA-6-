// (round 30, shopping) The small things of a shop as meshes: what is on sale (a packet of
// crisps, a can, a bottle, a bar, a sandwich, a cup, a box, a meal in a paper bag), a basket,
// a shopping bag, a receipt, a card, coins, a fridge's glass door. Every geometry is made once
// and shared; materials are one per colour. Nothing is made until a shop is used, and the
// meshes are few (what is in the hands, in the basket, on the shelf in front of the player,
// litter on the ground): no instancing is worth it.

import * as THREE from 'three';

const GEO = new Map(), MAT = new Map();
const geo = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); GEO.set(k, g); } return g; };
export function mat(color, o = {}) {
    const k = color + (o.glass ? 'g' : '') + (o.rough ?? '') + (o.metal ?? '');
    let m = MAT.get(k);
    if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0, transparent: !!o.glass, opacity: o.glass ? 0.35 : 1, depthWrite: !o.glass });
        MAT.set(k, m);
    }
    return m;
}
const box = (w, h, d, y = h / 2) => geo(`b${w},${h},${d},${y}`, () => new THREE.BoxGeometry(w, h, d).translate(0, y, 0));
const cyl = (rt, rb, h, y = h / 2, n = 10) => geo(`c${rt},${rb},${h},${y},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n).translate(0, y, 0));
const add = (g, geom, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geom, m); me.position.set(x, y, z); me.castShadow = false; me.receiveShadow = false; g.add(me); return me; };

// The thing itself: a group standing on its base, its parts named (cap, tab, wrap, top) for the opening.
// Its height is in g.userData.h (where the mouth or the top is).
export function itemMesh(good) {
    const g = new THREE.Group(), c = good.color, white = mat(0xf2f2f2), silver = mat(0xc8ccd0, { metal: 0.8, rough: 0.3 });
    g.name = 'shop: ' + good.name;
    let h = 0.12;
    switch (good.shape) {
        case 'bag': { const b = add(g, box(0.17, 0.24, 0.06), mat(c, { rough: 0.35, metal: 0.4 })); b.name = 'body'; const t = add(g, box(0.17, 0.03, 0.065, 0.015), mat(c, { rough: 0.35, metal: 0.4 }), 0, 0.24); t.name = 'top'; h = 0.26; break; }
        case 'can': { add(g, cyl(0.033, 0.033, 0.122), mat(c, { metal: 0.6, rough: 0.35 })); add(g, cyl(0.03, 0.03, 0.006, 0.003), silver, 0, 0.122); const t = add(g, box(0.02, 0.003, 0.012), silver, 0, 0.128, 0.008); t.name = 'tab'; h = 0.13; break; }
        case 'bottle': { add(g, cyl(0.034, 0.036, 0.16), mat(c, { glass: true })); add(g, cyl(0.013, 0.03, 0.04, 0.02), mat(c, { glass: true }), 0, 0.16); add(g, cyl(0.035, 0.035, 0.06, 0.03), white, 0, 0.05); const cap = add(g, cyl(0.015, 0.015, 0.02, 0.01), mat(0x2a6ad8), 0, 0.2); cap.name = 'cap'; h = 0.22; break; }
        case 'carton': { add(g, box(0.07, 0.19, 0.07), mat(c)); add(g, box(0.07, 0.03, 0.04, 0.015), mat(c), 0, 0.19); const cap = add(g, cyl(0.012, 0.012, 0.015, 0.008), white, 0.02, 0.2); cap.name = 'cap'; h = 0.22; break; }
        case 'bar': { const w = add(g, box(0.13, 0.028, 0.035), mat(c, { rough: 0.3, metal: 0.3 })); w.name = 'wrap'; add(g, box(0.12, 0.022, 0.03), mat(0x4a2a14), 0, 0.003).name = 'food'; h = 0.03; break; }
        case 'wrap': { const w = add(g, box(0.16, 0.06, 0.08), mat(0xf4f0e8, { rough: 0.8 })); w.name = 'wrap'; add(g, box(0.006, 0.062, 0.082), mat(c), 0, 0); add(g, box(0.15, 0.05, 0.07), mat(c), 0, 0.005).name = 'food'; h = 0.06; break; }
        case 'cup': { add(g, cyl(0.045, 0.034, 0.15), mat(c === 0x6a4428 || c === 0x3a2414 ? 0xf4f0e8 : c)); add(g, cyl(0.046, 0.046, 0.03, 0.015), mat(0x2a6a3a), 0, 0.06); const lid = add(g, cyl(0.047, 0.047, 0.012, 0.006), white, 0, 0.15); lid.name = 'cap'; add(g, cyl(0.004, 0.004, 0.08, 0.04, 6), mat(0xe8233a), 0.01, 0.15).name = 'straw'; h = 0.17; break; }
        case 'tub': { add(g, cyl(0.07, 0.06, 0.07), mat(0xf2f2f2)); const lid = add(g, cyl(0.072, 0.072, 0.01, 0.005), mat(c, { glass: true }), 0, 0.07); lid.name = 'cap'; add(g, cyl(0.065, 0.065, 0.02, 0.01), mat(c), 0, 0.05).name = 'food'; h = 0.08; break; }
        case 'meal': { add(g, box(0.2, 0.24, 0.12), mat(0xb08a58, { rough: 0.9 })); add(g, box(0.202, 0.04, 0.122, 0.02), mat(c), 0, 0.12); const t = add(g, box(0.2, 0.03, 0.12, 0.015), mat(0xb08a58, { rough: 0.9 }), 0, 0.24); t.name = 'top'; h = 0.26; break; }
        default: { add(g, box(0.14, 0.1, 0.07), mat(c)); add(g, box(0.141, 0.02, 0.071, 0.01), white, 0, 0.06); const t = add(g, box(0.14, 0.006, 0.07, 0.003), mat(c), 0, 0.1); t.name = 'top'; h = 0.1; }
    }
    g.userData.h = h; g.userData.shape = good.shape;
    return g;
}

// A shop's wire basket (red plastic), its handle at the top: items go in at y 0.03 .. 0.2.
export function basketMesh() {
    const g = new THREE.Group(), red = mat(0xc8201c, { rough: 0.5 }), k = mat(0x141518);
    add(g, box(0.42, 0.015, 0.3), red, 0, 0);
    add(g, box(0.42, 0.2, 0.012), red, 0, 0, 0.144); add(g, box(0.42, 0.2, 0.012), red, 0, 0, -0.144);
    add(g, box(0.012, 0.2, 0.3), red, 0.204, 0); add(g, box(0.012, 0.2, 0.3), red, -0.204, 0);
    add(g, box(0.02, 0.18, 0.02), k, 0, 0.2, 0.0);
    add(g, box(0.38, 0.02, 0.02), k, 0, 0.37);
    g.name = 'shop: basket';
    return g;
}
// The shopping bag the keeper hands over (brown paper, the shop's colour band), its handle at the top.
export function bagMesh(band = 0x2a8a3a) {
    const g = new THREE.Group(), p = mat(0xb08a58, { rough: 0.95 });
    add(g, box(0.28, 0.32, 0.16), p, 0, 0);
    add(g, box(0.282, 0.05, 0.162, 0.025), mat(band), 0, 0.14);
    add(g, box(0.02, 0.07, 0.02), p, -0.06, 0.32); add(g, box(0.02, 0.07, 0.02), p, 0.06, 0.32); add(g, box(0.14, 0.02, 0.02), p, 0, 0.38);
    g.name = 'shop: bag';
    return g;
}
export function receiptMesh() { const g = new THREE.Group(); add(g, box(0.06, 0.16, 0.002), mat(0xfbfbf6, { rough: 0.9 })); g.name = 'shop: receipt'; return g; }
export function cardMesh() { const g = new THREE.Group(); add(g, box(0.085, 0.054, 0.003, 0.027), mat(0x1a4ab0, { metal: 0.3, rough: 0.3 })); add(g, box(0.014, 0.011, 0.0035, 0.03), mat(0xe0c060, { metal: 0.8, rough: 0.3 }), -0.025); g.name = 'shop: card'; return g; }
export function cashMesh() { const g = new THREE.Group(); add(g, box(0.15, 0.065, 0.004, 0.033), mat(0x6a9a5a, { rough: 0.9 })); g.name = 'shop: notes'; return g; }
export function coinMesh() { const g = new THREE.Group(); add(g, cyl(0.012, 0.012, 0.003, 0.0015, 8), mat(0xd8c070, { metal: 0.9, rough: 0.3 })); g.name = 'shop: coin'; return g; }
// A fridge's glass door, hinged at its left edge (x 0): opens by turning the group about y.
export function coolerDoorMesh(w = 0.62, h = 1.7) {
    const g = new THREE.Group(), frame = mat(0x141518, { metal: 0.4 }), glass = mat(0xcfeaff, { glass: true });
    add(g, box(w, h, 0.012), glass, w / 2, 0);
    add(g, box(0.03, h, 0.03), frame, 0.015, 0); add(g, box(0.03, h, 0.03), frame, w - 0.015, 0);
    add(g, box(w, 0.03, 0.03), frame, w / 2, 0); add(g, box(w, 0.03, 0.03), frame, w / 2, h - 0.03);
    add(g, box(0.025, 0.4, 0.04), mat(0xcfd4d8, { metal: 0.8, rough: 0.3 }), w - 0.06, h * 0.42, 0.03);
    g.name = 'shop: fridge door';
    return g;
}
// A tray of food from a restaurant counter (a meal on it).
export function trayMesh(band = 0xda291c) {
    const g = new THREE.Group();
    add(g, box(0.42, 0.02, 0.3), mat(band, { rough: 0.4 }));
    add(g, box(0.4, 0.004, 0.28, 0.002), mat(0xf4f0e8, { rough: 0.9 }), 0, 0.02);
    g.name = 'shop: tray';
    return g;
}
export function disposeAll() { for (const g of GEO.values()) g.dispose(); GEO.clear(); for (const m of MAT.values()) m.dispose(); MAT.clear(); }
