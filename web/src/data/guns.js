// The gun catalogue: every weapon in the game is one entry here. A new gun is a few
// lines of data: what it is, its numbers, the shape of its mesh (see game/gunmesh.js for
// what the mesh parameters mean) and which attachment slots it takes. Makers' and model
// names are real and appear as lettering only.
//
//   cls     class (see CLASSES: which sector of the weapon wheel it lives in)
//   cal     calibre (see CALIBRES: guns of one calibre share ammunition)
//   dmg     damage per bullet (per pellet for shotguns: pel pellets)
//   rpm     rounds per minute;  modes: 'auto', 'burst' (three rounds), 'semi', 'pump', 'bolt'
//   mag     magazine sizes [standard, extended, drum] (the last two only if they exist)
//   rec     recoil, degrees of muzzle climb per shot
//   hip/aim spread in degrees from the hip and through the sights
//   rng     range in metres;  rl: reload in seconds (per shell for tube magazines: shells)
//   wt      weight in kg: heavier guns come up slower and slow the walk
//   $       price at Harbor Arms
//   slots   which attachments it takes: O optic, S stock, G hand grip, M magazine,
//           L laser, F light, B barrel (suppressor, compensator; shotguns: choke)
//   optics  the optics it takes, the first being what it leaves the factory with
//           (default by class)
//   mesh    parameters of the parametric mesh builder

import { usd, ammoBox } from '../game/prices.js';

export const CLASSES = [
    { id: 'hands', name: 'Unarmed', one: 'Unarmed' },
    { id: 'pistol', name: 'Pistols', one: 'Pistol' },
    { id: 'revolver', name: 'Revolvers', one: 'Revolver' },
    { id: 'smg', name: 'Submachine guns', one: 'Submachine gun' },
    { id: 'shotgun', name: 'Shotguns', one: 'Shotgun' },
    { id: 'rifle', name: 'Assault rifles', one: 'Assault rifle' },
    { id: 'battle', name: 'Battle rifles', one: 'Battle rifle' },
    { id: 'lmg', name: 'Machine guns', one: 'Machine gun' },
    { id: 'sniper', name: 'Sniper rifles', one: 'Sniper rifle' },
    // (not guns: what is swung, poured, thrown and sprayed. Keys 0 and -.)
    { id: 'melee', name: 'Melee', one: 'Melee weapon' },
    { id: 'tool', name: 'Tools', one: 'Tool', store: 'hardware' },
    // (no number key: the wheel and the mouse wheel reach them; N throws, I sets off: game/ordnance.js)
    { id: 'launcher', name: 'Launchers', one: 'Launcher' },
    { id: 'explosive', name: 'Explosives', one: 'Explosive' },
];

// name, rounds in a box, price of a box, the most that can be carried, how far a shot is heard (m)
export const CALIBRES = {
    '9mm': { name: '9x19 mm', pack: 50, price: 45, cap: 400, noise: 90 },
    '45acp': { name: '.45 ACP', pack: 40, price: 55, cap: 320, noise: 95 },
    '57mm': { name: '5.7x28 mm', pack: 50, price: 75, cap: 400, noise: 95 },
    '46mm': { name: '4.6x30 mm', pack: 40, price: 80, cap: 360, noise: 95 },
    '50ae': { name: '.50 AE', pack: 14, price: 70, cap: 84, noise: 130 },
    '357': { name: '.357 Magnum', pack: 24, price: 60, cap: 144, noise: 120 },
    '44': { name: '.44 Magnum', pack: 18, price: 65, cap: 108, noise: 130 },
    '500': { name: '.500 S&W Magnum', pack: 10, price: 80, cap: 60, noise: 150 },
    '12g': { name: '12 gauge', pack: 16, price: 70, cap: 96, noise: 150 },
    '556': { name: '5.56x45 mm', pack: 60, price: 110, cap: 480, noise: 150 },
    '545': { name: '5.45x39 mm', pack: 60, price: 100, cap: 480, noise: 150 },
    // (the minigun's belt: 100,000 rounds in the gun and as many again behind it, free; the owner's
    // choice for 1.0: .50 BMG rounds, at 50,000 a minute)
    'belt': { name: '.50 BMG belt', pack: 100000, price: 0, cap: 100000, noise: 260 },
    '762x39': { name: '7.62x39 mm', pack: 60, price: 120, cap: 480, noise: 160 },
    '762': { name: '7.62x51 mm', pack: 40, price: 140, cap: 400, noise: 180 },
    '762r': { name: '7.62x54 mm R', pack: 30, price: 130, cap: 300, noise: 185 },
    '338': { name: '.338 Lapua Magnum', pack: 10, price: 180, cap: 60, noise: 220 },
    '408': { name: '.408 CheyTac', pack: 7, price: 220, cap: 49, noise: 240 },
    '50bmg': { name: '.50 BMG', pack: 10, price: 300, cap: 50, noise: 260 },
    // what the melee weapons and the tools use up (nothing, or what is in them)
    none: { name: '', pack: 0, price: 0, cap: 0, noise: 1 },
    petrol: { name: 'petrol', pack: 0, price: 0, cap: 0, noise: 1 },
    paint: { name: 'paint', pack: 0, price: 0, cap: 0, noise: 1 },
    bottle: { name: 'petrol bombs', pack: 1, price: 45, cap: 5, noise: 1 },
    pick: { name: 'lock picks', pack: 0, price: 0, cap: 0, noise: 1 },
    // launchers' rounds (game/ordnance.js)
    pg7: { name: 'PG-7V rocket', pack: 1, price: 900, cap: 150, noise: 200 },
    hrocket: { name: 'homing rocket', pack: 1, price: 1500, cap: 150, noise: 200 },
    '40mm': { name: '40x46 mm grenade', pack: 6, price: 600, cap: 150, noise: 120 },
    // what is thrown and placed: one at a time, the count is all in the pocket (game/ordnance.js)
    frag: { name: 'M67 grenades', pack: 1, price: 150, cap: 150, noise: 1 },
    pipe: { name: 'pipe bombs', pack: 1, price: 60, cap: 10, noise: 1 },
    smoke: { name: 'smoke grenades', pack: 1, price: 80, cap: 150, noise: 1 },
    stun: { name: 'stun grenades', pack: 1, price: 120, cap: 150, noise: 1 },
    gas: { name: 'tear gas grenades', pack: 1, price: 100, cap: 150, noise: 1 },
    c4: { name: 'C-4 charges', pack: 1, price: 500, cap: 10, noise: 1 },
    sticky: { name: 'sticky bombs', pack: 1, price: 300, cap: 10, noise: 1 },
    mine: { name: 'proximity mines', pack: 1, price: 400, cap: 6, noise: 1 },
    satchel: { name: 'satchel charges', pack: 1, price: 800, cap: 4, noise: 1 },
};

export const GUNS = [
    // ---------------------------------------------------------------- pistols
    { id: 'glock17', maker: 'Glock', model: '17', cls: 'pistol', cal: '9mm', dmg: 26, rpm: 400, modes: ['semi'], mag: [17, 33], rec: 1.5, hip: 2.0, aim: 0.7, rng: 70, rl: 1.5, wt: 0.9, $: 450, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.19, c: 'kp' } },
    { id: 'glock18', maker: 'Glock', model: '18C', cls: 'pistol', cal: '9mm', dmg: 24, rpm: 1100, modes: ['auto', 'semi'], mag: [19, 33], rec: 1.7, hip: 2.6, aim: 1.1, rng: 60, rl: 1.6, wt: 0.95, $: 1400, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.19, c: 'kp', port: 1, sel: 1 } },
    { id: 'm9', maker: 'Beretta', model: '92FS', cls: 'pistol', cal: '9mm', dmg: 26, rpm: 380, modes: ['semi'], mag: [15, 20], rec: 1.4, hip: 2.0, aim: 0.65, rng: 72, rl: 1.6, wt: 1.0, $: 520, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.215, H: 0.026, open: 1, hm: 1, c: 'kk', ga: 0.24 } },
    { id: 'm1911', maker: 'Colt', model: 'M1911A1', cls: 'pistol', cal: '45acp', dmg: 37, rpm: 300, modes: ['semi'], mag: [7, 10], rec: 2.3, hip: 2.1, aim: 0.6, rng: 65, rl: 1.6, wt: 1.1, $: 600, slots: 'OMLB',
        mesh: { t: 'pistol', L: 0.21, H: 0.027, hm: 1, tail: 1, c: 'gw', ga: 0.3, gw: 0.044 } },
    { id: 'p226', maker: 'SIG Sauer', model: 'P226', cls: 'pistol', cal: '9mm', dmg: 27, rpm: 390, modes: ['semi'], mag: [15, 20], rec: 1.35, hip: 1.9, aim: 0.6, rng: 75, rl: 1.5, wt: 0.96, $: 650, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.196, H: 0.03, hm: 1, c: 'kk', ga: 0.26, step: 1 } },
    { id: 'usp45', maker: 'H&K', model: 'USP .45', cls: 'pistol', cal: '45acp', dmg: 35, rpm: 320, modes: ['semi'], mag: [12, 15], rec: 2.0, hip: 2.1, aim: 0.65, rng: 68, rl: 1.6, wt: 0.89, $: 700, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.2, H: 0.034, hm: 1, c: 'kp', ga: 0.22, bx: 0.02 } },
    { id: 'fiveseven', maker: 'FN', model: 'Five-seveN', cls: 'pistol', cal: '57mm', dmg: 24, rpm: 420, modes: ['semi'], mag: [20, 30], rec: 1.05, hip: 1.9, aim: 0.55, rng: 95, rl: 1.5, wt: 0.75, $: 900, slots: 'OMLFB',
        mesh: { t: 'pistol', L: 0.208, H: 0.03, c: 'pp', ga: 0.2, gl: 0.118, gw: 0.054 } },
    { id: 'deagle', maker: 'Magnum Research', model: 'Desert Eagle', cls: 'pistol', cal: '50ae', dmg: 58, rpm: 170, modes: ['semi'], mag: [7], rec: 4.3, hip: 2.6, aim: 0.6, rng: 90, rl: 1.9, wt: 2.0, $: 1800, slots: 'OLB',
        mesh: { t: 'pistol', L: 0.27, H: 0.04, de: 1, hm: 1, c: 'sk', ga: 0.26, gl: 0.125, gw: 0.058, w: 0.034 } },
    // ---------------------------------------------------------------- revolvers
    { id: 'python', maker: 'Colt', model: 'Python', cls: 'revolver', cal: '357', dmg: 48, rpm: 150, modes: ['semi'], mag: [6], rec: 3.4, hip: 2.2, aim: 0.5, rng: 85, rl: 2.6, wt: 1.2, $: 900, slots: 'OL',
        mesh: { t: 'revolver', bl: 0.152, rib: 1, lug: 1, c: 'kw' } },
    { id: 'gp100', maker: 'Ruger', model: 'GP100', cls: 'revolver', cal: '357', dmg: 46, rpm: 165, modes: ['semi'], mag: [6], rec: 3.0, hip: 2.3, aim: 0.6, rng: 75, rl: 2.6, wt: 1.1, $: 750, slots: 'OL',
        mesh: { t: 'revolver', bl: 0.102, lug: 1, c: 'sp' } },
    { id: 'sw29', maker: 'Smith & Wesson', model: 'Model 29', cls: 'revolver', cal: '44', dmg: 62, rpm: 120, modes: ['semi'], mag: [6], rec: 4.6, hip: 2.4, aim: 0.5, rng: 95, rl: 2.8, wt: 1.35, $: 1300, slots: 'OL',
        mesh: { t: 'revolver', bl: 0.165, cr: 0.024, c: 'kw' } },
    { id: 'sw500', maker: 'Smith & Wesson', model: 'Model 500', cls: 'revolver', cal: '500', dmg: 86, rpm: 80, modes: ['semi'], mag: [5], rec: 6.5, hip: 2.8, aim: 0.55, rng: 110, rl: 3.0, wt: 2.0, $: 2400, slots: 'OL',
        mesh: { t: 'revolver', bl: 0.213, cr: 0.028, cl: 0.056, lug: 1, comp: 1, c: 'sp' } },
    // ---------------------------------------------------------------- submachine guns
    { id: 'mp5', maker: 'H&K', model: 'MP5', cls: 'smg', cal: '9mm', dmg: 20, rpm: 800, modes: ['auto', 'burst', 'semi'], mag: [30, 40, 50], rec: 0.85, hip: 2.8, aim: 1.0, rng: 90, rl: 2.1, wt: 2.9, $: 1200, slots: 'OSGMLFB',
        mesh: { z1: 0.2, rh: 0.055, rw: 0.04, hg: [0.15, 's', 0.05], bl: 0.06, tp: 'tube', fs: 'h', rs: 'd', st: ['fixed', 0.23], mg: ['curve', 0.17, 0.115, 0.036], mz: 'n', c: 'kp' } },
    { id: 'uzi', maker: 'IMI', model: 'Uzi', cls: 'smg', cal: '9mm', dmg: 20, rpm: 600, modes: ['auto', 'semi'], mag: [32, 40], rec: 0.95, hip: 3.0, aim: 1.3, rng: 75, rl: 2.0, wt: 3.5, $: 900, slots: 'OSMLB',
        mesh: { z0: -0.13, z1: 0.17, rh: 0.07, rw: 0.044, hg: [0.0, 'n'], bl: 0.09, br: 0.011, ga: 0.06, gl: 0.11, mg: ['grip', 0.075], st: ['skel', 0.2], fs: 'p', rs: 'n', mz: 'n', lower: 0, c: 'kp',
            x: [[0.046, 0.03, 0.1, 0, 0.0, 0.1, 'f'], [0.02, 0.02, 0.03, 0, 0.078, 0.0, 'm']] } },
    { id: 'mac10', maker: 'Ingram', model: 'MAC-10', cls: 'smg', cal: '45acp', dmg: 24, rpm: 1100, modes: ['auto', 'semi'], mag: [30], rec: 1.6, hip: 4.2, aim: 2.2, rng: 50, rl: 1.9, wt: 2.8, $: 650, slots: 'OLB',
        mesh: { z0: -0.11, z1: 0.16, rh: 0.065, rw: 0.05, hg: [0.0, 'n'], bl: 0.035, br: 0.012, ga: 0.04, gl: 0.1, mg: ['grip', 0.11], st: ['wire', 0.16], fs: 'p', rs: 'n', mz: 'n', lower: 0, c: 'gk' } },
    { id: 'ump45', maker: 'H&K', model: 'UMP45', cls: 'smg', cal: '45acp', dmg: 27, rpm: 600, modes: ['auto', 'burst', 'semi'], mag: [25, 30], rec: 1.2, hip: 2.9, aim: 1.0, rng: 85, rl: 2.2, wt: 2.5, $: 1500, slots: 'OSGMLFB',
        mesh: { z1: 0.18, rh: 0.07, rw: 0.046, hg: [0.14, 'b', 0.062], bl: 0.05, tp: 'rail', fs: 'p', rs: 'n', st: ['fold', 0.24], mg: ['box', 0.16, 0.1, 0.04], mz: 'n', c: 'pp' } },
    { id: 'mp7', maker: 'H&K', model: 'MP7', cls: 'smg', cal: '46mm', dmg: 18, rpm: 950, modes: ['auto', 'semi'], mag: [30, 40], rec: 0.65, hip: 2.4, aim: 0.9, rng: 120, rl: 2.0, wt: 1.9, $: 2400, slots: 'OSMLFB',
        mesh: { z0: -0.12, z1: 0.14, rh: 0.07, rw: 0.042, hg: [0.07, 'b', 0.066], bl: 0.03, tp: 'rail', ga: 0.1, mg: ['grip', 0.06], st: ['skel', 0.16], fs: 'p', rs: 'n', mz: 'h', lower: 0, c: 'pp',
            x: [[0.026, 0.085, 0.03, 0, -0.05, 0.16, 'f', -0.1]] } },
    { id: 'p90', maker: 'FN', model: 'P90', cls: 'smg', cal: '57mm', dmg: 19, rpm: 900, modes: ['auto', 'semi'], mag: [50], rec: 0.7, hip: 2.4, aim: 1.0, rng: 110, rl: 2.5, wt: 2.8, $: 2200, slots: 'OLFB', optics: ['ring', 'reddot', 'holo'],
        mesh: { z0: -0.3, z1: 0.14, rh: 0.075, rw: 0.05, by: 0.05, hg: [0.0, 'n'], bl: 0.03, mg: ['top', 0.26, -0.1], st: ['bull'], gp: 'x', fs: 'n', rs: 'x', mz: 'h', lower: 0, tp: 'p90', c: 'pp', oz: 0.05,
            x: [[0.05, 0.085, 0.15, 0, -0.045, -0.225, 'f'], [0.046, 0.028, 0.22, 0, -0.085, -0.06, 'f'], [0.046, 0.075, 0.034, 0, -0.04, -0.005, 'f', 0.3], [0.046, 0.07, 0.034, 0, -0.045, 0.118, 'f', 0.25]] } },
    { id: 'vector', maker: 'KRISS', model: 'Vector', cls: 'smg', cal: '45acp', dmg: 26, rpm: 1200, modes: ['auto', 'burst', 'semi'], mag: [25, 30], rec: 0.55, hip: 2.6, aim: 0.95, rng: 80, rl: 2.2, wt: 2.7, $: 2600, slots: 'OSMLFB',
        mesh: { z1: 0.2, rh: 0.05, rw: 0.044, by: 0.05, hg: [0.0, 'n'], bl: 0.03, tp: 'rail', st: ['fold', 0.22], mg: ['box', 0.16, 0.115, 0.04], fs: 'n', rs: 'n', mz: 'n', c: 'pp',
            x: [[0.046, 0.12, 0.085, 0, -0.045, 0.125, 'm', -0.12], [0.04, 0.06, 0.09, 0, -0.01, 0.2, 'f']] } },
    // ---------------------------------------------------------------- shotguns
    { id: 'r870', maker: 'Remington', model: '870', cls: 'shotgun', cal: '12g', dmg: 13, pel: 8, rpm: 70, modes: ['pump'], mag: [6, 8], rec: 5.0, hip: 5.0, aim: 3.8, rng: 38, rl: 0.55, shells: 1, wt: 3.6, $: 1100, slots: 'OSMLFB',
        mesh: { z0: -0.08, z1: 0.12, rh: 0.06, hg: [0, 'n'], bl: 0.5, br: 0.011, tube: 0.36, pump: [0.27, 0.17], st: ['wood', 0.32], gp: 'w', fs: 'b', rs: 'x', mz: 'n', c: 'kw', lower: 0 } },
    { id: 'm590', maker: 'Mossberg', model: '590A1', cls: 'shotgun', cal: '12g', dmg: 13, pel: 8, rpm: 75, modes: ['pump'], mag: [8], rec: 4.8, hip: 5.2, aim: 4.0, rng: 36, rl: 0.5, shells: 1, wt: 3.3, $: 1250, slots: 'OSLFB',
        mesh: { z0: -0.08, z1: 0.12, rh: 0.06, hg: [0, 'n'], bl: 0.5, br: 0.011, tube: 0.49, pump: [0.26, 0.19], heat: 0.3, st: ['wood', 0.32], gp: 'w', fs: 'p', rs: 'p', mz: 'n', c: 'kp', lower: 0 } },
    { id: 'm4s90', maker: 'Benelli', model: 'M4 Super 90', cls: 'shotgun', cal: '12g', dmg: 13, pel: 8, rpm: 240, modes: ['semi'], mag: [7], rec: 4.2, hip: 4.6, aim: 3.4, rng: 40, rl: 0.5, shells: 1, wt: 3.8, $: 2400, slots: 'OSLFB',
        mesh: { z0: -0.08, z1: 0.13, rh: 0.06, hg: [0.2, 'f', 0.05], bl: 0.27, br: 0.011, tube: 0.4, tp: 'rail', st: ['tele', 0.27], fs: 'p', rs: 'p', mz: 'n', c: 'kp' } },
    { id: 'spas12', maker: 'Franchi', model: 'SPAS-12', cls: 'shotgun', cal: '12g', dmg: 14, pel: 8, rpm: 200, modes: ['semi', 'pump'], mag: [8], rec: 4.6, hip: 4.8, aim: 3.6, rng: 40, rl: 0.55, shells: 1, wt: 4.4, $: 2000, slots: 'OLFB',
        mesh: { z0: -0.08, z1: 0.14, rh: 0.065, hg: [0, 'n'], bl: 0.46, br: 0.011, tube: 0.44, pump: [0.3, 0.22], heat: 0.34, st: ['top', 0.3], fs: 'p', rs: 'p', mz: 'n', c: 'kp' } },
    { id: 'saiga12', maker: 'Kalashnikov', model: 'Saiga-12', cls: 'shotgun', cal: '12g', dmg: 13, pel: 8, rpm: 300, modes: ['semi'], mag: [8, 12, 20], rec: 4.4, hip: 5.0, aim: 3.8, rng: 36, rl: 2.5, wt: 3.6, $: 2800, slots: 'OSMLFB',
        mesh: { z1: 0.14, rh: 0.065, hg: [0.2, 'a', 0.05], bl: 0.22, br: 0.012, gas: 0.19, st: ['fixed', 0.26], mg: ['box', 0.17, 0.09, 0.07], fs: 'k', rs: 'l', mz: 'n', tp: 'cov', c: 'kp' } },
    { id: 'aa12', maker: 'MPS', model: 'AA-12', cls: 'shotgun', cal: '12g', dmg: 12, pel: 8, rpm: 300, modes: ['auto'], mag: [8, 20], rec: 2.6, hip: 5.2, aim: 4.2, rng: 34, rl: 3.0, wt: 5.2, $: 6500, slots: 'OLF',
        mesh: { z0: -0.36, z1: 0.3, rh: 0.1, rw: 0.06, by: 0.055, hg: [0, 'n'], bl: 0.2, br: 0.014, st: ['bull'], mg: ['box', 0.17, 0.1, 0.075], fs: 'p', rs: 'p', mz: 'n', tp: 'handle', lower: 0, c: 'kp' } },
    // ---------------------------------------------------------------- carbines and assault rifles
    { id: 'm4a1', maker: 'Colt', model: 'M4A1', cls: 'rifle', kind: 'Carbine', cal: '556', dmg: 32, rpm: 750, modes: ['auto', 'semi'], mag: [30, 40, 60], rec: 1.15, hip: 3.2, aim: 0.45, rng: 240, rl: 2.4, wt: 3.0, $: 2800, slots: 'OSGMLFB',
        mesh: { hg: [0.19, 'r', 0.058], bl: 0.2, tp: 'rail', fs: 'a', rs: 'c', st: ['tele', 0.25], mg: ['stanag', 0.16], mz: 'h', c: 'kp' } },
    { id: 'g36c', maker: 'H&K', model: 'G36C', cls: 'rifle', kind: 'Carbine', cal: '556', dmg: 31, rpm: 750, modes: ['auto', 'burst', 'semi'], mag: [30, 40, 100], rec: 1.2, hip: 3.0, aim: 0.55, rng: 200, rl: 2.4, wt: 2.8, $: 3000, slots: 'OSGMLFB',
        mesh: { z1: 0.17, rh: 0.068, hg: [0.15, 'b', 0.062], bl: 0.08, tp: 'g36', fs: 'n', rs: 'x', st: ['fold', 0.25], mg: ['stanag', 0.17, 0.1, 0.06, 'f'], mz: 'h', c: 'pp' } },
    { id: 'aks74u', maker: 'Kalashnikov', model: 'AKS-74U', cls: 'rifle', kind: 'Carbine', cal: '545', dmg: 30, rpm: 700, modes: ['auto', 'semi'], mag: [30, 45], rec: 1.5, hip: 3.3, aim: 0.8, rng: 160, rl: 2.5, wt: 2.7, $: 2200, slots: 'OSMLFB',
        mesh: { z1: 0.14, rh: 0.062, hg: [0.13, 'a', 0.05, 'w'], bl: 0.06, gas: 0.12, tp: 'cov', fs: 'k', rs: 'l', st: ['tri', 0.24], mg: ['curve', 0.19, 0.09, 0.05, 'r'], mz: 'k', c: 'kw' } },
    { id: 'ak47', maker: 'Kalashnikov', model: 'AK-47', cls: 'rifle', cal: '762x39', dmg: 40, rpm: 600, modes: ['auto', 'semi'], mag: [30, 40, 75], rec: 1.9, hip: 3.6, aim: 0.7, rng: 250, rl: 2.6, wt: 3.9, $: 2600, slots: 'OSGMLFB',
        mesh: { z1: 0.14, rh: 0.062, hg: [0.2, 'a', 0.05, 'w'], bl: 0.2, gas: 0.19, tp: 'cov', fs: 'k', rs: 'l', st: ['akw', 0.26], mg: ['curve', 0.21, 0.09, 0.055], mz: 's', gc: 'w', c: 'kw' } },
    { id: 'ak74m', maker: 'Kalashnikov', model: 'AK-74M', cls: 'rifle', cal: '545', dmg: 33, rpm: 650, modes: ['auto', 'semi'], mag: [30, 45], rec: 1.25, hip: 3.3, aim: 0.55, rng: 270, rl: 2.5, wt: 3.4, $: 2900, slots: 'OSGMLFB',
        mesh: { z1: 0.14, rh: 0.062, hg: [0.2, 'a', 0.05], bl: 0.2, gas: 0.19, tp: 'cov', fs: 'k', rs: 'l', st: ['fixed', 0.26], mg: ['curve', 0.19, 0.09, 0.05, 'r'], mz: 'k', c: 'kp' } },
    { id: 'm16a4', maker: 'Colt', model: 'M16A4', cls: 'rifle', cal: '556', dmg: 34, rpm: 800, modes: ['burst', 'semi'], mag: [30, 40, 60], rec: 1.05, hip: 3.4, aim: 0.35, rng: 320, rl: 2.4, wt: 3.4, $: 3000, slots: 'OSGMLFB',
        mesh: { hg: [0.3, 'r', 0.062], bl: 0.2, tp: 'carry', fs: 'a', rs: 'x', st: ['fixed', 0.27], mg: ['stanag', 0.16], mz: 'h', c: 'kp' } },
    { id: 'aug', maker: 'Steyr', model: 'AUG A1', cls: 'rifle', cal: '556', dmg: 33, rpm: 700, modes: ['auto', 'semi'], mag: [30, 42], rec: 1.1, hip: 2.9, aim: 0.45, rng: 280, rl: 2.6, wt: 3.6, $: 3400, slots: 'OMLFB', optics: ['aug15', 'reddot', 'holo', 'acog'],
        mesh: { z0: -0.36, z1: 0.14, rh: 0.07, rw: 0.046, hg: [0, 'n'], bl: 0.24, st: ['bull'], mg: ['stanag', 0.17, -0.2, 0.06, 'f'], tp: 'aug', fs: 'n', rs: 'x', mz: 'h', lower: 0, c: 'ko', oz: 0.03,
            x: [[0.046, 0.11, 0.2, 0, -0.045, -0.26, 'f'], [0.024, 0.1, 0.03, 0, -0.04, 0.2, 'f', -0.12], [0.02, 0.012, 0.13, 0, -0.07, 0.03, 'f']] } },
    { id: 'famas', maker: 'GIAT', model: 'FAMAS F1', cls: 'rifle', cal: '556', dmg: 32, rpm: 1000, modes: ['auto', 'burst', 'semi'], mag: [25, 30], rec: 1.35, hip: 3.0, aim: 0.55, rng: 260, rl: 2.6, wt: 3.6, $: 3300, slots: 'OMLFB',
        mesh: { z0: -0.36, z1: 0.2, rh: 0.075, rw: 0.046, hg: [0.1, 'b', 0.06], bl: 0.12, st: ['bull'], mg: ['box', 0.15, -0.2, 0.055], tp: 'fam', fs: 'n', rs: 'x', mz: 'h', lower: 0, bp: 0.18, c: 'kp', oz: 0.0,
            x: [[0.046, 0.085, 0.14, 0, -0.03, -0.29, 'f']] } },
    { id: 'tavor', maker: 'IWI', model: 'Tavor TAR-21', cls: 'rifle', cal: '556', dmg: 33, rpm: 800, modes: ['auto', 'semi'], mag: [30, 40], rec: 1.15, hip: 2.8, aim: 0.5, rng: 270, rl: 2.6, wt: 3.3, $: 3600, slots: 'OMLFB',
        mesh: { z0: -0.34, z1: 0.24, rh: 0.085, rw: 0.05, by: 0.05, hg: [0, 'n'], bl: 0.1, st: ['bull'], mg: ['stanag', 0.16, -0.2], tp: 'rail', fs: 'n', rs: 'x', mz: 'h', lower: 0, c: 'pp', oz: 0.0,
            x: [[0.05, 0.1, 0.13, 0, -0.05, -0.27, 'f'], [0.03, 0.012, 0.2, 0, -0.085, 0.07, 'f'], [0.03, 0.08, 0.02, 0, -0.045, 0.17, 'f', -0.3]] } },
    { id: 'scarl', maker: 'FN', model: 'SCAR-L', cls: 'rifle', cal: '556', dmg: 33, rpm: 625, modes: ['auto', 'semi'], mag: [30, 40, 60], rec: 0.95, hip: 3.1, aim: 0.4, rng: 300, rl: 2.4, wt: 3.3, $: 3800, slots: 'OSGMLFB',
        mesh: { z1: 0.16, rh: 0.07, hg: [0.2, 'q', 0.062], bl: 0.14, tp: 'rail', fs: 'f', rs: 'f', st: ['scar', 0.25], mg: ['stanag', 0.16, 0.09], mz: 'h', c: 'tt' } },
    // ---------------------------------------------------------------- battle and marksman rifles
    { id: 'fal', maker: 'FN', model: 'FAL', cls: 'battle', cal: '762', dmg: 50, rpm: 650, modes: ['auto', 'semi'], mag: [20, 30], rec: 2.6, hip: 3.8, aim: 0.45, rng: 380, rl: 2.7, wt: 4.3, $: 3600, slots: 'OSMLFB',
        mesh: { z1: 0.17, rh: 0.064, hg: [0.26, 'b', 0.05], bl: 0.26, gas: 0.25, fs: 'a', rs: 'p', st: ['fixed', 0.27], mg: ['box', 0.13, 0.11, 0.07], mz: 'c', hd: 0.1, c: 'kp' } },
    { id: 'g3', maker: 'H&K', model: 'G3A3', cls: 'battle', cal: '762', dmg: 50, rpm: 550, modes: ['auto', 'semi'], mag: [20, 30], rec: 2.5, hip: 3.9, aim: 0.42, rng: 400, rl: 2.7, wt: 4.4, $: 3500, slots: 'OSMLFB',
        mesh: { z1: 0.2, rh: 0.058, hg: [0.27, 's', 0.052, 'o'], bl: 0.17, tp: 'tube', fs: 'h', rs: 'd', st: ['fixed', 0.27, 'o'], mg: ['box', 0.13, 0.12, 0.068], mz: 'c', c: 'kp' } },
    { id: 'scarh', maker: 'FN', model: 'SCAR-H', cls: 'battle', cal: '762', dmg: 48, rpm: 600, modes: ['auto', 'semi'], mag: [20, 30], rec: 2.1, hip: 3.6, aim: 0.4, rng: 400, rl: 2.6, wt: 3.6, $: 4400, slots: 'OSGMLFB',
        mesh: { z1: 0.17, rh: 0.074, hg: [0.2, 'q', 0.064], bl: 0.2, tp: 'rail', fs: 'f', rs: 'f', st: ['scar', 0.25], mg: ['box', 0.14, 0.1, 0.07], mz: 'b', c: 'tt' } },
    { id: 'm14', maker: 'Springfield', model: 'M14', cls: 'battle', kind: 'Marksman rifle', cal: '762', dmg: 55, rpm: 300, modes: ['semi'], mag: [20], rec: 2.8, hip: 4.0, aim: 0.25, rng: 460, rl: 2.8, wt: 4.5, $: 3200, slots: 'OLB', optics: ['iron', 'reddot', 'acog', 'scope10'],
        mesh: { z0: -0.06, z1: 0.16, rh: 0.05, hg: [0.3, 'f', 0.05], bl: 0.26, gas: 0.2, gasY: -0.022, fs: 'p', rs: 'p', st: ['wood', 0.34], gp: 'w', mg: ['box', 0.12, 0.09, 0.07], mz: 'c', c: 'gw', lower: 0 } },
    { id: 'svd', maker: 'Kalashnikov', model: 'Dragunov SVD', cls: 'battle', kind: 'Marksman rifle', cal: '762r', dmg: 68, rpm: 240, modes: ['semi'], mag: [10], rec: 3.2, hip: 4.4, aim: 0.14, rng: 550, rl: 2.9, wt: 4.3, $: 4800, slots: 'OLB', optics: ['pso4', 'scope10'],
        mesh: { z1: 0.16, rh: 0.06, hg: [0.24, 'a', 0.046, 'w'], bl: 0.36, br: 0.008, gas: 0.22, tp: 'cov', fs: 'k', rs: 'l', st: ['thumb', 0.33], gp: 'n', mg: ['curve', 0.11, 0.09, 0.06], mz: 'c', c: 'kw', oz: 0.03 } },
    { id: 'sr25', maker: "Knight's Armament", model: 'SR-25', cls: 'battle', kind: 'Marksman rifle', cal: '762', dmg: 56, rpm: 320, modes: ['semi'], mag: [20], rec: 2.3, hip: 4.2, aim: 0.12, rng: 600, rl: 2.7, wt: 4.9, $: 5600, slots: 'OSGLFB', optics: ['scope10', 'acog', 'reddot'],
        mesh: { z1: 0.16, rh: 0.066, hg: [0.32, 'q', 0.056], bl: 0.2, br: 0.01, tp: 'rail', fs: 'n', rs: 'x', st: ['fixed', 0.27], mg: ['box', 0.13, 0.095, 0.068], mz: 'n', bp: 0.42, c: 'kp' } },
    // ---------------------------------------------------------------- machine guns
    { id: 'm249', maker: 'FN', model: 'M249 SAW', cls: 'lmg', cal: '556', dmg: 32, rpm: 850, modes: ['auto'], mag: [100, 200], rec: 1.0, hip: 4.6, aim: 0.7, rng: 330, rl: 5.2, wt: 7.5, $: 6200, slots: 'OGLF',
        mesh: { z0: -0.09, z1: 0.24, rh: 0.075, rw: 0.05, hg: [0.2, 'h', 0.06], bl: 0.26, br: 0.011, tp: 'lmg', fs: 'p', rs: 'p', st: ['skel', 0.24], mg: ['belt', 0.11, 0.15], mz: 'h', bp: 0.4, hd: 0.18, c: 'kp' } },
    { id: 'minigun', maker: 'General Electric', model: 'M134 Minigun', cls: 'lmg', cal: 'belt', dmg: 150, rpm: 50000, modes: ['auto'], mag: [100000], rec: 0.05, hip: 5.5, aim: 2.2, rng: 600, rl: 6.0, wt: 8, $: 0, slots: 'F',
        mesh: { z0: -0.12, z1: 0.1, rh: 0.09, rw: 0.08, by: 0.03, hg: [0.1, 'b', 0.07], bl: 0.42, br: 0.011, rot: 6, tp: 'none', fs: 'n', rs: 'n', st: ['fixed', 0.2], gp: 'p', mg: ['belt', 0.1, 0.14], mz: 'n', hd: 0.1, c: 'kp' } },
    { id: 'm240', maker: 'FN', model: 'M240B', cls: 'lmg', cal: '762', dmg: 50, rpm: 650, modes: ['auto'], mag: [100], rec: 1.5, hip: 5.2, aim: 0.65, rng: 450, rl: 6.0, wt: 12.5, $: 7800, slots: 'OLF',
        mesh: { z0: -0.1, z1: 0.3, rh: 0.085, rw: 0.054, by: 0.05, hg: [0.22, 'h', 0.062], bl: 0.36, br: 0.013, gas: 0.4, gasY: -0.03, tp: 'lmg', fs: 'p', rs: 'p', st: ['fixed', 0.26], mg: ['belt', 0.12, 0.17], mz: 'c', bp: 0.5, hd: 0.26, c: 'kp' } },
    { id: 'pkm', maker: 'Kalashnikov', model: 'PKM', cls: 'lmg', cal: '762r', dmg: 52, rpm: 650, modes: ['auto'], mag: [100], rec: 1.7, hip: 5.0, aim: 0.7, rng: 440, rl: 5.6, wt: 7.5, $: 6800, slots: 'OLF',
        mesh: { z0: -0.09, z1: 0.26, rh: 0.075, rw: 0.048, hg: [0, 'n'], bl: 0.6, br: 0.011, gas: 0.3, gasY: -0.026, tp: 'lmg', fs: 'k', rs: 'l', st: ['thumb', 0.28], mg: ['belt', 0.12, 0.16], mz: 'c', bp: 0.52, hd: 0.3, c: 'kw' } },
    { id: 'rpk', maker: 'Kalashnikov', model: 'RPK', cls: 'lmg', cal: '762x39', dmg: 40, rpm: 600, modes: ['auto', 'semi'], mag: [40, 75], rec: 1.5, hip: 4.0, aim: 0.6, rng: 300, rl: 2.9, wt: 4.8, $: 3900, slots: 'OMLFB',
        mesh: { z1: 0.14, rh: 0.062, hg: [0.2, 'a', 0.05, 'w'], bl: 0.36, gas: 0.19, tp: 'cov', fs: 'k', rs: 'l', st: ['club', 0.27], mg: ['curve', 0.27, 0.09, 0.055], mz: 'n', gc: 'w', bp: 0.6, c: 'kw' } },
    // ---------------------------------------------------------------- sniper rifles
    { id: 'm82', maker: 'Barrett', model: 'M82', cls: 'sniper', kind: 'Anti-materiel rifle', cal: '50bmg', dmg: 150, rpm: 90, modes: ['semi'], mag: [10], rec: 7.0, hip: 6.0, aim: 0.05, rng: 650, rl: 3.4, wt: 14, $: 9500, slots: 'OSLB',
        mesh: { z0: -0.12, z1: 0.38, rh: 0.08, rw: 0.06, by: 0.05, hg: [0, 'n'], bl: 0.5, br: 0.017, tp: 'rail', fs: 'n', rs: 'x', st: ['pad', 0.13], mg: ['box', 0.1, 0.1, 0.13], mz: 'B', bp: 0.42, flute: 1, c: 'kp', oz: 0.06 } },
    { id: 'r700', maker: 'Remington', model: '700', cls: 'sniper', cal: '762', dmg: 95, rpm: 45, modes: ['bolt'], mag: [5], rec: 4.0, hip: 5.0, aim: 0.04, rng: 600, rl: 3.0, wt: 5.4, $: 3800, slots: 'OSLB',
        mesh: { z0: -0.06, z1: 0.17, rh: 0.042, rw: 0.036, hg: [0.3, 'f', 0.046], bl: 0.3, br: 0.01, fs: 'n', rs: 'x', st: ['wood', 0.34], gp: 'w', mg: ['none'], mz: 'n', bolt: 0.0, c: 'kw', lower: 0, oz: 0.07 } },
    { id: 'awm', maker: 'Accuracy International', model: 'AWM', cls: 'sniper', cal: '338', dmg: 125, rpm: 40, modes: ['bolt'], mag: [5], rec: 5.2, hip: 5.4, aim: 0.03, rng: 650, rl: 3.2, wt: 6.9, $: 7200, slots: 'OLB',
        mesh: { z0: -0.06, z1: 0.2, rh: 0.05, rw: 0.04, hg: [0.28, 'f', 0.06, 'o'], bl: 0.36, br: 0.011, fs: 'n', rs: 'x', st: ['thumb', 0.34, 'o'], gp: 'n', mg: ['box', 0.06, 0.1, 0.09], mz: 'b', bolt: 0.02, bp: 0.42, c: 'ko', oz: 0.08 } },
    { id: 'm200', maker: 'CheyTac', model: 'M200 Intervention', cls: 'sniper', cal: '408', dmg: 140, rpm: 34, modes: ['bolt'], mag: [7], rec: 5.8, hip: 6.0, aim: 0.025, rng: 650, rl: 3.6, wt: 14, $: 11000, slots: 'OLB',
        mesh: { z0: -0.08, z1: 0.24, rh: 0.056, rw: 0.044, hg: [0.24, 'r', 0.05], bl: 0.42, br: 0.013, tp: 'rail', fs: 'n', rs: 'x', st: ['prec', 0.3], mg: ['box', 0.09, 0.1, 0.1], mz: 'b', bolt: 0.03, bp: 0.4, hd: 0.2, flute: 1, c: 'gp', oz: 0.08 } },
    { id: 'mosin', maker: 'Mosin-Nagant', model: 'M91/30', cls: 'sniper', cal: '762r', dmg: 90, rpm: 35, modes: ['bolt'], mag: [5], rec: 4.4, hip: 5.0, aim: 0.1, rng: 500, rl: 3.6, wt: 4.0, $: 900, slots: 'O', optics: ['iron', 'pu35'],
        mesh: { z0: -0.06, z1: 0.16, rh: 0.04, rw: 0.034, hg: [0.5, 'f', 0.044], bl: 0.2, br: 0.009, fs: 'p', rs: 'l', st: ['wood', 0.36], gp: 'w', mg: ['box', 0.03, 0.07, 0.06], mz: 'n', bolt: 0.0, c: 'gw', lower: 0, oz: 0.06 } },
    // ---------------------------------------------------------------- melee weapons
    //   melee: swung, not fired.  dmg a blow, rng the reach in metres, rpm blows a minute,
    //   swing: the upper-body clip (poses.js), cut: draws blood, pry: forces doors
    { id: 'bat', maker: '', model: 'Baseball bat', cls: 'melee', melee: true, swing: 'swing', cal: 'none', dmg: 34, rpm: 75, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 2.1, rl: 1, wt: 0.9, $: 60, slots: '',
        mesh: { t: 'bat' } },
    { id: 'knife', maker: '', model: 'Combat knife', cls: 'melee', melee: true, swing: 'stab', cut: true, cal: 'none', dmg: 46, rpm: 120, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 1.6, rl: 1, wt: 0.3, $: 90, slots: '',
        mesh: { t: 'knife' } },
    { id: 'crowbar', maker: '', model: 'Crowbar', cls: 'melee', melee: true, swing: 'swing', pry: true, cal: 'none', dmg: 30, rpm: 65, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 1.9, rl: 1, wt: 1.8, $: 35, slots: '',
        mesh: { t: 'crowbar' } },
    // ---------------------------------------------------------------- tools
    //   tool: what the left mouse button does with it (crime/tools.js); mag: how much is
    //   in it (petrol and paint in hundredths of a full can)
    { id: 'jerrycan', maker: '', model: 'Petrol can', cls: 'tool', melee: true, tool: 'pour', count: 'mag', cal: 'petrol', dmg: 1, rpm: 60, modes: ['auto'], mag: [100], rec: 0.1, hip: 1, aim: 1, rng: 1.5, rl: 1, wt: 2.5, $: 40, slots: '',
        mesh: { t: 'can' } },
    { id: 'lighter', maker: '', model: 'Lighter', cls: 'tool', melee: true, tool: 'light', cal: 'none', dmg: 1, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 1.8, rl: 1, wt: 0.1, $: 5, slots: '',
        mesh: { t: 'lighter' } },
    { id: 'molotov', maker: '', model: 'Petrol bomb', cls: 'tool', melee: true, tool: 'throw', count: 'both', cal: 'bottle', dmg: 40, rpm: 40, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 30, rl: 1, wt: 0.8, $: 45, slots: '',
        mesh: { t: 'bottle' } },
    { id: 'spraycan', maker: '', model: 'Spray can', cls: 'tool', melee: true, tool: 'spray', count: 'mag', cal: 'paint', dmg: 1, rpm: 60, modes: ['auto'], mag: [100], rec: 0.1, hip: 1, aim: 1, rng: 1.6, rl: 1, wt: 0.3, $: 15, slots: '',
        mesh: { t: 'spray' } },
    { id: 'lockpick', maker: '', model: 'Lock picks', cls: 'tool', melee: true, tool: 'pick', count: 'mag', cal: 'pick', dmg: 1, rpm: 60, modes: ['semi'], mag: [5], rec: 0.1, hip: 1, aim: 1, rng: 1.5, rl: 1, wt: 0.1, $: 80, slots: '',
        mesh: { t: 'picks' } },
    // ---------------------------------------------------------------- launchers
    //   launch: what leaves the tube (game/ordnance.js flies it and sets it off): 'rocket',
    //   'homing' (locks on to a vehicle or the helicopter held in the sights for a second),
    //   'grenade' (an arc, goes off where it lands)
    { id: 'rpg7', maker: 'Bazalt', model: 'RPG-7', cls: 'launcher', kind: 'Rocket launcher', launch: 'rocket', cal: 'pg7', dmg: 0, rpm: 30, modes: ['semi'], mag: [1], rec: 7, hip: 2.4, aim: 0.5, rng: 450, rl: 3.0, wt: 7, $: 6500, slots: '',
        mesh: { t: 'rpg' } },
    { id: 'homing', maker: '', model: 'Homing launcher', cls: 'launcher', kind: 'Homing launcher', launch: 'homing', cal: 'hrocket', dmg: 0, rpm: 30, modes: ['semi'], mag: [1], rec: 6, hip: 2.4, aim: 0.5, rng: 500, rl: 3.4, wt: 9, $: 12000, slots: '',
        mesh: { t: 'homing' } },
    { id: 'm32', maker: 'Milkor', model: 'M32 MGL', cls: 'launcher', kind: 'Grenade launcher', launch: 'grenade', cal: '40mm', dmg: 0, rpm: 140, modes: ['semi'], mag: [6], rec: 4.5, hip: 2.6, aim: 0.8, rng: 300, rl: 4.2, wt: 5.3, $: 7500, slots: '',
        mesh: { t: 'mgl' } },
    // ---------------------------------------------------------------- explosives
    //   ex: what it is (game/ordnance.js); thrown or placed with left mouse or N, one at a
    //   time; the count is the calibre's (all in the pocket). Bought one at a time.
    { id: 'm67', maker: '', model: 'M67 grenade', cls: 'explosive', melee: true, ex: 'frag', count: 'ex', cal: 'frag', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 40, rl: 1, wt: 0.4, $: 150, slots: '',
        mesh: { t: 'frag' } },
    { id: 'pipebomb', maker: '', model: 'Pipe bomb', cls: 'explosive', melee: true, ex: 'pipe', count: 'ex', cal: 'pipe', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 35, rl: 1, wt: 0.6, $: 60, slots: '',
        mesh: { t: 'pipe' } },
    { id: 'm18', maker: '', model: 'M18 smoke', cls: 'explosive', melee: true, ex: 'smoke', count: 'ex', cal: 'smoke', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 40, rl: 1, wt: 0.5, $: 80, slots: '',
        mesh: { t: 'can18' } },
    { id: 'm84', maker: '', model: 'M84 stun grenade', cls: 'explosive', melee: true, ex: 'flash', count: 'ex', cal: 'stun', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 40, rl: 1, wt: 0.4, $: 120, slots: '',
        mesh: { t: 'stun' } },
    { id: 'teargas', maker: '', model: 'CS tear gas', cls: 'explosive', melee: true, ex: 'gas', count: 'ex', cal: 'gas', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 40, rl: 1, wt: 0.5, $: 100, slots: '',
        mesh: { t: 'gascan' } },
    { id: 'c4', maker: '', model: 'C-4', cls: 'explosive', melee: true, ex: 'c4', count: 'ex', cal: 'c4', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 20, rl: 1, wt: 0.6, $: 500, slots: '',
        mesh: { t: 'c4' } },
    { id: 'sticky', maker: '', model: 'Sticky bomb', cls: 'explosive', melee: true, ex: 'sticky', count: 'ex', cal: 'sticky', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 20, rl: 1, wt: 0.4, $: 300, slots: '',
        mesh: { t: 'sticky' } },
    { id: 'proxmine', maker: '', model: 'Proximity mine', cls: 'explosive', melee: true, ex: 'mine', count: 'ex', cal: 'mine', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 3, rl: 1, wt: 1.2, $: 400, slots: '',
        mesh: { t: 'mine' } },
    { id: 'satchel', maker: '', model: 'Satchel charge', cls: 'explosive', melee: true, ex: 'satchel', count: 'ex', cal: 'satchel', dmg: 0, rpm: 60, modes: ['semi'], mag: [1], rec: 0.1, hip: 1, aim: 1, rng: 3, rl: 1, wt: 4, $: 800, slots: '',
        mesh: { t: 'satchel' } },
];
// (round 31) 2026 dollars, in one place (game/prices.js): a gun's `$` and an explosive's box are the US prices of about
// 2020 x the CPI to 2026; ammunition is priced per round at 2026 online retail.
for (const gun of GUNS) gun.$ = usd('retail', gun.$ || 0);
for (const [cal, c] of Object.entries(CALIBRES)) c.price = ammoBox(cal, c.pack, c.price);

// (round 15, the owner's decision for the Mini edition: one gun of each kind - the first of its class on the weapon
// wheel - and no minigun. The tools (petrol can, lighter, spray can, lock picks) stay: the crimes use them. Saves that
// hold a gun no longer in the list load without it: game/loadout.js load() drops what the catalogue does not know.)
export const MINI_GUN_CLASSES = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'lmg', 'launcher', 'explosive'];
if (typeof window !== 'undefined' && window.__NH_EDITION === 'mini') {
    const keep = new Set();
    for (const c of MINI_GUN_CLASSES) { const g = GUNS.find((x) => x.cls === c && x.id !== 'minigun'); if (g) keep.add(g.id); }
    for (let i = GUNS.length - 1; i >= 0; i--) if (GUNS[i].cls !== 'tool' && !keep.has(GUNS[i].id)) GUNS.splice(i, 1);
}

export const GUN_BY_ID = Object.create(null);
for (const g of GUNS) GUN_BY_ID[g.id] = g;

// The gun a new character starts with.
export const STARTER = 'glock17';
