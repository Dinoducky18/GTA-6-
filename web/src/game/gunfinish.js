// Gun finishes: the frame, the slide (or upper receiver) and the furniture (grips,
// stocks, handguards) each in a solid finish or a pattern, engraving on the slide,
// coloured sights and the laser's colour. Sold on the gunsmith's "Finishes" page and at
// the body shops' gun bench. Kept with the gun's parts (Loadout: att.fin), so the save,
// the wheel, the HUD and the shop all see it.
//
// A gun with a finish is drawn with a car material (one that every game compiles at
// load): solid finishes are vertex colours and the material hints, patterns are the car
// shader's kind 23 (carlook.js gunPattern). No new shader.

import { gunHooks, COL } from './gunmesh.js';
import { carMaterial } from '../vehicles/carmaterial.js';
import { GUN_PATTERNS } from '../vehicles/carlook.js';
import { LAMPK, code } from '../vehicles/carkit.js';
import { usd } from './prices.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// id -> { name, col, m: [paint, roughness, metalness, code], tint (for the outline), price }
export const GUN_FINISHES = {};
const solid = (id, name, col, rough, metal, price) => { GUN_FINISHES[id] = { id, name, col, m: [0, rough, metal, 0], tint: hex(col), price, kind: 'solid' }; };
solid('black', 'Black', 0x18191c, 0.45, 0.5, 150);
solid('tan', 'Tan', 0xa08a64, 0.7, 0.05, 150);
solid('olive', 'Olive drab', 0x4f5a3a, 0.7, 0.05, 150);
solid('grey', 'Sniper grey', 0x5c6066, 0.5, 0.4, 150);
solid('white', 'Arctic white', 0xe6e4de, 0.5, 0.1, 250);
solid('stainless', 'Stainless', 0xb6babe, 0.28, 0.9, 400);
solid('gold', 'Gold', 0xd6aa3c, 0.2, 1.0, 1800);
solid('rosegold', 'Rose gold', 0xdc9c86, 0.22, 1.0, 1800);
solid('chrome', 'Chrome', 0xe2e6ea, 0.05, 1.0, 1200);
GUN_FINISHES.carbon = { id: 'carbon', name: 'Carbon fibre', col: 0x1c1e22, m: [0, 0.25, 0.3, code(LAMPK.WEAVE)], tint: '#2a2c30', price: 900, kind: 'solid' };
const PAT = {
    woodland: ['Woodland', 0x4c5638, 600, 0.7, 0.05], desert: ['Desert', 0xb09a70, 600, 0.7, 0.05], urban: ['Urban', 0x6a6d70, 600, 0.65, 0.1],
    digital: ['Digital', 0x4a5260, 700, 0.65, 0.1], tiger: ['Tiger stripe', 0xc0701a, 800, 0.6, 0.1], damascus: ['Damascus steel', 0x9aa0a6, 2400, 0.3, 0.9],
    engraved: ['Engraved', 0xb6babe, 2000, 0.28, 0.9], hex: ['Hex', 0x3a3d42, 700, 0.55, 0.3], gradient: ['Gradient', 0xff4fa3, 900, 0.35, 0.5],
    splash: ['Splash', 0x18191c, 800, 0.5, 0.2], flames: ['Flames', 0x18191c, 900, 0.4, 0.3], marble: ['Marble', 0x26292e, 1100, 0.2, 0.2],
};
for (const [id, [name, col, price, rough, metal]] of Object.entries(PAT)) {
    const i = GUN_PATTERNS.indexOf(id);
    GUN_FINISHES[id] = { id, name, col, m: [0, rough, metal, code(23, i)], tint: hex(col), price, kind: 'pattern', design: i };
}
export const SIGHTS = { factory: ['Factory', null, 0], green: ['Green', 0x2aff6a, 120], red: ['Red', 0xff2a1a, 120], orange: ['Orange', 0xff8a1a, 120], yellow: ['Yellow', 0xffe23a, 120], blue: ['Blue', 0x3a7aff, 120] };
export const LASERS = { red: ['Red', 0xff2418, 0], green: ['Green', 0x22ff55, 350], blue: ['Blue', 0x2a6aff, 450] };
export const ENGRAVE_PRICE = usd('retail', 1500);
// (round 31: 2026 dollars, prices.js) a gun's coatings, sights and lasers are gun work at about 2020 shop prices: x 'retail', once, here
for (const f of Object.values(GUN_FINISHES)) f.price = usd('retail', f.price);
for (const t of [SIGHTS, LASERS]) for (const v of Object.values(t)) v[2] = usd('retail', v[2]);
export const ZONES = [['slide', 'Slide / receiver'], ['frame', 'Frame'], ['furn', 'Furniture: grips, stock, handguard']];
export const FIN_NONE = { slide: 'factory', frame: 'factory', furn: 'factory', engrave: false, sight: 'factory', laser: 'red' };

// A finish as it may come from a save: anything unknown goes back to the factory's.
export function cleanFin(f) {
    if (!f || typeof f !== 'object') return null;
    const out = { ...FIN_NONE };
    for (const [z] of ZONES) if (GUN_FINISHES[f[z]]) out[z] = f[z];
    out.engrave = !!f.engrave;
    if (SIGHTS[f.sight]) out.sight = f.sight;
    if (LASERS[f.laser]) out.laser = f.laser;
    return isFactory(out) ? null : out;
}
export function isFactory(f) { return !f || (ZONES.every(([z]) => !f[z] || f[z] === 'factory') && !f.engrave && (!f.sight || f.sight === 'factory') && (!f.laser || f.laser === 'red')); }
export function finPrice(key, val) {
    if (key === 'engrave') return val ? ENGRAVE_PRICE : 0;
    if (key === 'sight') return SIGHTS[val] ? SIGHTS[val][2] : 0;
    if (key === 'laser') return LASERS[val] ? LASERS[val][2] : 0;
    return GUN_FINISHES[val] ? GUN_FINISHES[val].price : 0;
}

const M_GLOW_W = 1, M_GLASS_W = 0.12;

// Recolour a gun's parts (gunParts' list) by zone. Runs at the end of gunParts.
function applyFinish(gun, a, out) {
    const f = a.fin;
    if (isFactory(f)) return;
    const m = gun.mesh || {}, cc = m.c || (m.t === 'revolver' ? 'kw' : 'kp');
    const mc = COL[cc[0]][0], fc = COL[cc[1]][0];
    const t = m.t === 'pistol' ? 'pistol' : m.t === 'revolver' ? 'revolver' : 'long';
    // heights that part the zones
    let split;
    if (t === 'pistol') split = 0.025;
    else if (t === 'revolver') split = 0.03 - (m.cr || 0.022) - 0.004;
    else { const by = m.by ?? 0.045, rh = m.rh ?? 0.06; split = by + 0.02 - rh - 0.002; }
    const sightCol = SIGHTS[f.sight] && SIGHTS[f.sight][1];
    const laserCol = (LASERS[f.laser] || LASERS.red)[1];
    const near = (p, q) => q && Math.abs(p.z - q.z + 0.003) < 0.012 && Math.abs(p.y - q.y) < 0.012;
    for (const p of out.P) {
        const w = p.m[3];
        if (w === M_GLOW_W) {
            // glowing bits: the laser's lens, the dots and reticles of the sights
            if (near(p, out.laser)) p.col = laserCol; else if (sightCol) p.col = sightCol;
            p.m = [0, p.m[1], p.m[2], LAMPK.GLOW];
            continue;
        }
        if (w === M_GLASS_W) { p.m = [0, p.m[1], p.m[2], 0]; continue; }
        const poly = p.m[1] > 0.55 && p.m[2] < 0.1;        // polymer or wood
        let zone = null;
        if (t === 'pistol') {
            if (p.col === mc && !poly) zone = p.y >= split - 0.001 ? 'slide' : 'frame';
            else if (p.col === fc) zone = p.rx ? 'furn' : 'frame';
        } else if (t === 'revolver') {
            if (p.col === mc) zone = p.k === 'cz' ? 'slide' : 'frame';
            else if (p.col === fc) zone = 'furn';
        } else {
            if (p.col === mc && !poly) zone = p.y >= split ? 'slide' : 'frame';
            else if (poly && p.col !== 0x141414 && (p.col === fc || p.w > 0.026 || p.d > 0.05 || p.len > 0.05)) zone = 'furn';
        }
        if (!zone) continue;
        const id = f[zone];
        const fin = GUN_FINISHES[id];
        const engr = zone === 'slide' && f.engrave;
        if (!fin && !engr) continue;
        if (fin) { p.col = fin.col; p.m = fin.m.slice(); p.tint = fin.tint; }
        else p.m = p.m.slice();
        if (engr) {
            // the cut scrolls over whatever finish the slide has
            const design = fin && fin.kind === 'pattern' ? fin.design : 15;
            p.m[3] = code(23, design + 16);
            if (!fin) p.tint = '#c9cdd2';
        }
    }
    // a fibre-optic dot on iron sights
    const iron = !a.optic || a.optic === 'iron';
    if (sightCol && iron) {
        const P = out.P, G = [0, 0.3, 0, LAMPK.GLOW];
        if (t === 'pistol') {
            const H = m.H || 0.03, L = m.L || 0.19, top = 0.025 + H, zr = -0.06;
            P.push({ k: 'b', w: 0.005, h: 0.005, d: 0.004, x: 0, y: top + 0.007, z: zr + L - 0.008, col: sightCol, m: G, rx: 0 });
            for (const s of [1, -1]) P.push({ k: 'b', w: 0.004, h: 0.004, d: 0.004, x: s * 0.0065, y: top + 0.006, z: zr + 0.014, col: sightCol, m: G, rx: 0 });
        } else if (t === 'long') {
            const z1 = m.z1 ?? 0.14, hl = (m.hg || [0.19])[0], bl = m.bl ?? 0.2;
            const zf = m.fs === 'a' ? z1 + hl + 0.012 : m.fs === 'f' ? z1 + hl - 0.03 : z1 + hl + bl - 0.03;
            P.push({ k: 'b', w: 0.005, h: 0.005, d: 0.005, x: 0, y: out.sightY - 0.002, z: zf, col: sightCol, m: G, rx: 0 });
        }
    }
    out.fin = true;              // drawn with the finish material (gunMatFor)
    out.laserCol = laserCol;
}
gunHooks.finish = applyFinish;

// The material for a gun's mesh: the shared gun material, or for a gun with a finish a car
// material (the plain one every game compiles at load).
let finMat = null;
export function gunMatFor(spec, plain) {
    if (!spec || !spec.fin) return plain;
    if (!finMat) {
        finMat = carMaterial({ wear: false, look: true });
        finMat.userData.uNight.value = 1;          // the dots and the laser lens always glow
        finMat.userData.uPaint.value.setRGB(1, 1, 1);
    }
    return finMat;
}

// ------------------------------------------------------------------ the page (the gunsmith's and the gun bench's)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The finishes of a gun as they are now (never null).
export function finOf(it) { return { ...FIN_NONE, ...((it && it.att && it.att.fin) || {}) }; }
// The finish with one choice changed (d: { k, v }): what is tried on while pointing, and what is bought.
export function finWith(it, d) {
    const f = finOf(it);
    if (d.k === 'reset') return { ...FIN_NONE };
    f[d.k] = d.k === 'engrave' ? d.v === '1' || d.v === true : d.v;
    return f;
}

// One page of buttons: data-do="fin" data-k="<zone|engrave|sight|laser|reset>" data-v="<value>".
// btn(what, v, label, price, on, extra) is the shop's own button maker.
export function finishPage(it, btn, laserFitted) {
    const f = finOf(it);
    const b = (k, v, label, price, on, dot) => btn('fin', v, `${dot ? `<i class="fdot" style="--c:${dot}"></i>` : ''}${esc(label)}`, on ? 0 : price, on, `data-k="${k}"`);
    let h = '<div class="finpage">';
    for (const [z, zname] of ZONES) {
        h += `<div class="group"><h3>${zname}</h3><div class="opts finopts">${b(z, 'factory', 'Factory', 0, f[z] === 'factory')}`;
        for (const fin of Object.values(GUN_FINISHES)) h += b(z, fin.id, fin.name, fin.price, f[z] === fin.id, fin.tint);
        h += '</div></div>';
    }
    h += `<div class="group"><h3>Engraving</h3><div class="opts">${b('engrave', '0', 'None', 0, !f.engrave)}${b('engrave', '1', 'Scrollwork on the slide', ENGRAVE_PRICE, f.engrave)}</div></div>`;
    h += '<div class="group"><h3>Sights</h3><div class="opts finopts">';
    for (const [k, [name, col, price]] of Object.entries(SIGHTS)) h += b('sight', k, name, price, f.sight === k, col === null ? null : hex(col));
    h += '</div></div>';
    h += `<div class="group"><h3>Laser colour${laserFitted ? '' : ' <small>(fit a laser on the Gunsmith page to see it)</small>'}</h3><div class="opts finopts">`;
    for (const [k, [name, col, price]] of Object.entries(LASERS)) h += b('laser', k, name, price, f.laser === k, hex(col));
    h += '</div></div>';
    h += `<div class="opts">${btn('fin', 'reset', 'Back to the factory finish', 0, isFactory(f), 'data-k="reset"')}</div>`;
    return h + '</div>';
}

// Buy a choice (pay(price) -> bool takes the money). Returns true if it changed.
export function finishBuy(L, id, d, pay) {
    const it = L.inv[id];
    if (!it) return false;
    const was = finOf(it), next = finWith(it, d);
    if (JSON.stringify(was) === JSON.stringify(next)) return false;
    const price = d.k === 'reset' ? 0 : finPrice(d.k, next[d.k]);
    if (!pay(price)) return false;
    L.setFin(id, isFactory(next) ? null : next);
    return true;
}
