// From the catalogue (data/guns.js) to a gun in the hand: which attachments each gun
// takes, what they do, and the numbers that follow from the parts fitted.

import { GUNS, GUN_BY_ID, CLASSES, CALIBRES } from '../data/guns.js';
import { usd } from './prices.js';

export const SLOT_NAMES = { optic: 'Optic', stock: 'Stock', grip: 'Hand grip', mag: 'Magazine', laser: 'Laser', light: 'Light', muzzle: 'Barrel' };
const SLOT_LETTER = { O: 'optic', S: 'stock', G: 'grip', M: 'mag', L: 'laser', F: 'light', B: 'muzzle' };
const OPTICS = {
    pistol: ['iron', 'reddot'], revolver: ['iron', 'reddot'], smg: ['iron', 'reddot', 'holo'], shotgun: ['iron', 'reddot', 'holo'],
    rifle: ['iron', 'reddot', 'holo', 'acog'], battle: ['iron', 'reddot', 'holo', 'acog'], lmg: ['iron', 'reddot', 'holo', 'acog'], sniper: ['scope10', 'acog'],
};

// What a part does: multipliers on the gun's own numbers.
export const PARTS = {
    optic: {
        iron: { name: 'Iron sights', price: 0, reticle: 'cross' },
        reddot: { name: 'Aimpoint red dot', price: 450, zoom: 1.4, aim: 0.85, ads: 0.92, reticle: 'dot' },
        holo: { name: 'EOTech holographic', price: 650, zoom: 1.6, aim: 0.78, hip: 0.95, reticle: 'ring' },
        acog: { name: 'Trijicon ACOG 4x', price: 1400, zoom: 4, aim: 0.5, ads: 1.3, reticle: 'chevron', scope: true },
        scope10: { name: 'Leupold Mark 4 10x', price: 1900, zoom: 10, aim: 0.6, ads: 1.4, reticle: 'mil', scope: true },
        pso4: { name: 'PSO-1 4x', price: 0, zoom: 4, reticle: 'chevron', scope: true },
        pu35: { name: 'PU 3.5x', price: 500, zoom: 3.5, aim: 0.4, ads: 1.25, reticle: 'mil', scope: true },
        aug15: { name: 'Built-in 1.5x optic', price: 0, zoom: 1.5, reticle: 'ring' },
        ring: { name: 'Built-in ring sight', price: 0, zoom: 1.3, reticle: 'ring' },
    },
    stock: {
        std: { name: 'Factory stock', price: 0 },
        magpul: { name: 'Magpul stock', price: 380, recoil: 0.8, aim: 0.9, hip: 0.94 },
    },
    grip: {
        none: { name: 'No hand grip', price: 0 },
        vertical: { name: 'Magpul RVG vertical grip', price: 220, recoil: 0.84, hip: 0.9 },
        angled: { name: 'Magpul AFG angled grip', price: 260, ads: 0.78, recoil: 0.93 },
    },
    mag: {
        std: { name: 'Standard magazine', price: 0 },
        ext: { name: 'Extended magazine', price: 300, reload: 1.1 },
        drum: { name: 'Drum magazine', price: 900, reload: 1.45, ads: 1.15 },
    },
    laser: {
        none: { name: 'No laser', price: 0 },
        laser: { name: 'Crimson Trace laser', price: 350, hip: 0.6 },
    },
    light: {
        none: { name: 'No light', price: 0 },
        light: { name: 'SureFire weapon light', price: 250 },
    },
    muzzle: {
        none: { name: 'Bare muzzle', price: 0 },
        suppressor: { name: 'SureFire suppressor', price: 800, noise: 0.25, range: 0.92, dmg: 0.95, recoil: 0.95, quiet: true },
        comp: { name: 'Compensator', price: 420, recoil: 0.72, noise: 1.1 },
        choke: { name: 'Full choke', price: 300, hip: 0.68, aim: 0.68, range: 1.25 },
    },
};
// (round 31) attachments: US prices of about 2020 x the CPI to 2026 (game/prices.js)
for (const slot of Object.values(PARTS)) for (const p of Object.values(slot)) p.price = usd('retail', p.price || 0);

export function gunOf(id) { return GUN_BY_ID[id] || null; }
export function gunName(gun) { return gun.maker ? `${gun.maker} ${gun.model}` : gun.model; }
export function className(gun) { return gun.kind || CLASSES.find((c) => c.id === gun.cls).one; }
export function classGuns(cls) { return GUNS.filter((g) => g.cls === cls); }

// The attachment slots a gun takes and the choices in each (the first is what it leaves
// the factory with). Worked out once per gun.
const slotCache = new Map();
export function slotsOf(gun) {
    let s = slotCache.get(gun.id);
    if (s) return s;
    s = {};
    for (const ch of gun.slots || '') {
        const slot = SLOT_LETTER[ch];
        if (slot === 'optic') s.optic = gun.optics || OPTICS[gun.cls];
        else if (slot === 'stock') s.stock = ['std', 'magpul'];
        else if (slot === 'grip') s.grip = ['none', 'vertical', 'angled'];
        else if (slot === 'mag') { if (gun.mag.length > 1) s.mag = gun.mag.length > 2 ? ['std', 'ext', 'drum'] : ['std', 'ext']; }
        else if (slot === 'laser') s.laser = ['none', 'laser'];
        else if (slot === 'light') s.light = ['none', 'light'];
        else if (slot === 'muzzle') s.muzzle = gun.cls === 'shotgun' ? ['none', 'choke', 'suppressor'] : gun.cls === 'sniper' ? ['none', 'suppressor'] : ['none', 'suppressor', 'comp'];
    }
    slotCache.set(gun.id, s);
    return s;
}

// The parts a gun leaves the factory with.
export function partsOf(gun) {
    const out = {}, s = slotsOf(gun);
    for (const k of Object.keys(s)) out[k] = s[k][0];
    return out;
}

export function magSize(gun, id) { return gun.mag[id === 'drum' ? 2 : id === 'ext' ? 1 : 0] || gun.mag[0]; }

export function partName(gun, slot, id) {
    if (slot === 'mag') {
        const n = magSize(gun, id);
        return id === 'std' ? `Standard (${n})` : id === 'ext' ? `Extended (${n})` : `Drum (${n})`;
    }
    if (slot === 'muzzle' && id === 'none' && gun.mesh && (gun.mesh.mz === 'B' || gun.mesh.mz === 'b')) return 'Muzzle brake';
    return PARTS[slot][id] ? PARTS[slot][id].name : id;
}
// Price of a part on this gun (the optic a gun comes with is free).
export function partPrice(gun, slot, id) {
    if (id === slotsOf(gun)[slot][0]) return 0;
    return PARTS[slot][id] ? PARTS[slot][id].price : 0;
}

const UNARMED = { melee: true, name: 'Unarmed', cls: 'hands', kind: 'Unarmed', range: 1.7, noise: 0, zoom: 1, reticle: 'none', two: false, wt: 0, modes: [] };

// The gun's numbers with these parts fitted. mode: which of its fire modes is selected.
export function statsOf(gun, att, mode = 0) {
    if (!gun) return UNARMED;
    const a = { ...partsOf(gun), ...(att || {}) };
    const cal = CALIBRES[gun.cal];
    const one = gun.cls === 'pistol' || gun.cls === 'revolver';
    const md = gun.modes[mode % gun.modes.length];
    const o = {
        id: gun.id, name: gunName(gun), cls: gun.cls, kind: className(gun), cal: gun.cal, two: !one,
        mode: md, modes: gun.modes, auto: md === 'auto', burst: md === 'burst' ? 3 : 0, action: md === 'pump' || md === 'bolt' ? md : null,
        shells: !!gun.shells, pellets: gun.pel || 1, rpm: md === 'pump' && gun.modes.length > 1 ? 70 : gun.rpm,
        dmg: gun.dmg, mag: magSize(gun, a.mag), reload: gun.rl, hip: gun.hip, aim: gun.aim, recoil: gun.rec, range: gun.rng,
        zoom: one ? 1.2 : 1.3, noise: cal.noise, wt: gun.wt, ads: 0.1 + gun.wt * 0.03, move: 1 - Math.max(0, gun.wt - 3) * 0.022,
        reticle: 'cross', scope: false, quiet: false, laser: a.laser === 'laser', light: a.light === 'light',
    };
    // a burst is steadier than a spray, single shots steadier still
    if (md === 'semi' && gun.modes[0] !== 'semi') { o.recoil *= 0.85; o.aim *= 0.9; }
    const s = slotsOf(gun);
    for (const slot of Object.keys(s)) {
        const p = PARTS[slot][a[slot]];
        if (!p) continue;
        if (p.dmg) o.dmg *= p.dmg;
        if (p.reload) o.reload *= p.reload;
        if (p.hip) o.hip *= p.hip;
        if (p.aim) o.aim *= p.aim;
        if (p.recoil) o.recoil *= p.recoil;
        if (p.range) o.range *= p.range;
        if (p.noise) o.noise *= p.noise;
        if (p.ads) o.ads *= p.ads;
        if (p.zoom) o.zoom = p.zoom;
        if (p.reticle) o.reticle = p.reticle;
        if (p.scope) o.scope = true;
        if (p.quiet) o.quiet = true;
    }
    // a bat, a knife, a petrol can: not fired but swung or used (crime/tools.js)
    if (gun.melee) {
        o.melee = true; o.two = false; o.zoom = 1; o.reticle = 'none'; o.move = 1; o.auto = false;
        o.tool = gun.tool || null; o.swing = gun.swing || null; o.cut = !!gun.cut; o.pry = !!gun.pry; o.count = gun.count || null; o.reach = gun.rng;
    }
    // thrown and placed explosives, launchers (game/ordnance.js)
    if (gun.ex) o.ex = gun.ex;
    if (gun.launch) { o.launch = gun.launch; o.reticle = 'ring'; }
    return o;
}

// How a shot sounds: one of the voices of audio/gun_audio.js.
export function voiceOf(gun) {
    if (gun.melee) return 'pistol';
    if (gun.cls === 'shotgun') return 'shotgun';
    if (gun.cls === 'sniper') return gun.dmg > 120 ? 'cannon' : 'sniper';
    if (gun.cls === 'revolver' || gun.cal === '50ae') return 'magnum';
    if (gun.cls === 'pistol') return 'pistol';
    if (gun.cls === 'smg') return 'smg';
    if (gun.cls === 'lmg' || gun.cls === 'battle') return 'heavy';
    return 'rifle';
}

// The bars of the gunsmith page, each 0 to 1 (longer is better).
export const BARS = [
    ['Damage', (s) => Math.min(1, Math.sqrt(s.dmg * s.pellets / 160))],
    ['Fire rate', (s) => Math.min(1, Math.sqrt(s.rpm / 1200))],
    ['Accuracy', (s) => Math.max(0.03, 1 - Math.sqrt(s.aim / 4.4))],
    ['Hip fire', (s) => Math.max(0.03, 1 - s.hip / 6.5)],
    ['Recoil control', (s) => Math.max(0.03, 1 - s.recoil / 7.5)],
    ['Range', (s) => Math.min(1, Math.sqrt(s.range / 650))],
    ['Magazine', (s) => Math.min(1, Math.sqrt(s.mag / 100))],
    ['Handling', (s) => Math.max(0.03, 1 - (s.ads - 0.1) / 0.5)],
    ['Quietness', (s) => Math.max(0.03, 1 - s.noise / 270)],
    ['Zoom', (s) => Math.min(1, Math.log2(s.zoom) / Math.log2(10) + 0.06)],
];
