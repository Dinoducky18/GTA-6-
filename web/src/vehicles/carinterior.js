// Round 28: each reworked car's own cabin. carcabin.js builds every car's seats, floor, column, pedals and
// door cards; a car listed here also gets the dashboard, instruments, centre screen, vents, gear selector and
// steering wheel of the real one, as published photographs of it show them:
//
//   dash      'flat' (a plain long dash) | 'twincowl' (a hump over each front seat: Camaro, Mustang) | 'wrap' (the
//             dash wraps round the driver, a tall spine between the seats: Corvette, GT-R) | 'tall' (a truck's high
//             square dash) | 'slab' (one thin horizontal slab, nothing on it: Tesla) | 'retro' (a long dash angled to
//             the driver: Challenger, Charger)
//   cluster   'dials2' | 'dials5' (five round dials: 911) | 'screen' (a digital panel) | 'top' (a small panel far
//             forward under the windscreen: Prius) | 'none' (Tesla: speed on the centre screen)
//   screen    [width, height, how]: 'float' stands above the dash top, 'inset' set into it, 'tilt' angled to the driver
//   vents     'round' (round turbine vents) | 'strip' (a mesh strip right across: Honda) | 'slot' (one thin slot right
//             across: Tesla) | 'square'
//   shifter   'tbar' | 'stick' | 'pistol' | 'rotary' | 'column' | 'stalk' (none on the console) | 'push' (buttons) | 'shortstick'
//   wheel     'round' | 'flat' (flat-bottomed) | 'squircle' (Corvette) | 'two' (two spokes: Tesla) | 'truck' (four spokes, big hub)
//   seats     'sport' (deep bolsters) | 'comfort' | 'police' (a cage behind them, a laptop on the console, a radio)
//   accent    a colour for the trim lines (red stitching, chrome, wood)
//
// The pieces go in the shell's tail (after the vertices the baked shading was made for, carao.js).

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { LAMPK, code, CHROME, RUBBER, PLASTIC, GLOSSBLK, STEEL, LEATHER, CLOTH, tube } from './carkit.js';

export const INTERIOR = {
    muscle: { dash: 'twincowl', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'round', shifter: 'tbar', wheel: 'flat', seats: 'sport', accent: 0x9a9da2 },
    mustang: { dash: 'twincowl', cluster: 'screen', screen: [0.2, 0.12, 'inset'], vents: 'round', shifter: 'tbar', wheel: 'flat', seats: 'sport', accent: 0xb8bcc0, toggles: true },
    challenger: { dash: 'retro', cluster: 'dials2', screen: [0.22, 0.13, 'tilt'], vents: 'square', shifter: 'pistol', wheel: 'flat', seats: 'sport', accent: 0x8a8d92 },
    charger: { dash: 'retro', cluster: 'dials2', screen: [0.22, 0.13, 'tilt'], vents: 'square', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    policecharger: { dash: 'retro', cluster: 'dials2', screen: [0.22, 0.13, 'tilt'], vents: 'square', shifter: 'column', wheel: 'round', seats: 'police', accent: 0x5a5d62 },
    corvette: { dash: 'wrap', cluster: 'screen', screen: [0.2, 0.12, 'tilt'], vents: 'round', shifter: 'push', wheel: 'squircle', seats: 'sport', accent: 0xb01818, spine: true },
    police: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'square', shifter: 'column', wheel: 'round', seats: 'police', accent: 0x5a5d62 },
    policesuv: { dash: 'tall', cluster: 'dials2', screen: [0.22, 0.13, 'inset'], vents: 'square', shifter: 'column', wheel: 'round', seats: 'police', accent: 0x5a5d62 },
    policetahoe: { dash: 'tall', cluster: 'dials2', screen: [0.24, 0.14, 'inset'], vents: 'square', shifter: 'column', wheel: 'truck', seats: 'police', accent: 0x5a5d62 },
    explorer: { dash: 'tall', cluster: 'screen', screen: [0.24, 0.15, 'float'], vents: 'square', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    tahoe: { dash: 'tall', cluster: 'screen', screen: [0.26, 0.16, 'inset'], vents: 'square', shifter: 'push', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    civic: { dash: 'flat', cluster: 'screen', screen: [0.23, 0.14, 'float'], vents: 'strip', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    accord: { dash: 'flat', cluster: 'screen', screen: [0.3, 0.17, 'float'], vents: 'strip', shifter: 'push', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    crv: { dash: 'flat', cluster: 'screen', screen: [0.23, 0.14, 'float'], vents: 'strip', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    corolla: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.13, 'float'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    saloon: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.13, 'inset'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x9a9da2, swoop: true },
    taxi: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.13, 'inset'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x9a9da2, swoop: true },
    rav4: { dash: 'tall', cluster: 'screen', screen: [0.2, 0.13, 'float'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    pickup: { dash: 'tall', cluster: 'screen', screen: [0.3, 0.18, 'inset'], vents: 'square', shifter: 'rotary', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    f250: { dash: 'tall', cluster: 'dials2', screen: [0.22, 0.13, 'inset'], vents: 'square', shifter: 'column', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    silverado: { dash: 'tall', cluster: 'dials2', screen: [0.22, 0.13, 'inset'], vents: 'square', shifter: 'column', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    model3: { dash: 'slab', cluster: 'none', screen: [0.38, 0.24, 'float'], vents: 'slot', shifter: 'stalk', wheel: 'two', seats: 'comfort', accent: 0x8a6a48 },
    prius: { dash: 'flat', cluster: 'top', screen: [0.3, 0.17, 'float'], vents: 'square', shifter: 'shortstick', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    p911: { dash: 'flat', cluster: 'dials5', screen: [0.25, 0.11, 'inset'], vents: 'square', shifter: 'shortstick', wheel: 'round', seats: 'sport', accent: 0x9a9da2 },
    gtr: { dash: 'wrap', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'round', shifter: 'stick', wheel: 'round', seats: 'sport', accent: 0xb01818 },
    // (round 28) the common models added
    highlander: { dash: 'tall', cluster: 'dials2', screen: [0.25, 0.15, 'float'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    pilot: { dash: 'tall', cluster: 'screen', screen: [0.23, 0.14, 'float'], vents: 'strip', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    traverse: { dash: 'tall', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    telluride: { dash: 'tall', cluster: 'screen', screen: [0.3, 0.13, 'inset'], vents: 'strip', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x8a6a48 },
    yukon: { dash: 'tall', cluster: 'screen', screen: [0.26, 0.16, 'inset'], vents: 'square', shifter: 'push', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    wagoneer: { dash: 'tall', cluster: 'screen', screen: [0.3, 0.17, 'inset'], vents: 'strip', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x8a6a48 },
    santafe: { dash: 'tall', cluster: 'screen', screen: [0.25, 0.14, 'float'], vents: 'square', shifter: 'push', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    cherokee: { dash: 'tall', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'round', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    forester: { dash: 'tall', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    tucson: { dash: 'flat', cluster: 'screen', screen: [0.25, 0.13, 'inset'], vents: 'strip', shifter: 'push', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    sportage: { dash: 'flat', cluster: 'screen', screen: [0.3, 0.12, 'float'], vents: 'strip', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x6a6d72 },
    rogue: { dash: 'flat', cluster: 'screen', screen: [0.23, 0.14, 'float'], vents: 'square', shifter: 'stick', wheel: 'flat', seats: 'comfort', accent: 0x8a6a48 },
    equinox: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.12, 'inset'], vents: 'square', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    escape: { dash: 'flat', cluster: 'screen', screen: [0.2, 0.12, 'float'], vents: 'square', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0x8a8d92 },
    cx5: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.12, 'float'], vents: 'strip', shifter: 'stick', wheel: 'round', seats: 'comfort', accent: 0x9a9da2 },
    tundra: { dash: 'tall', cluster: 'screen', screen: [0.34, 0.19, 'inset'], vents: 'square', shifter: 'stick', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    sierra: { dash: 'tall', cluster: 'dials2', screen: [0.22, 0.13, 'inset'], vents: 'square', shifter: 'column', wheel: 'truck', seats: 'comfort', accent: 0x8a8d92 },
    maverick: { dash: 'flat', cluster: 'screen', screen: [0.2, 0.12, 'float'], vents: 'square', shifter: 'rotary', wheel: 'round', seats: 'comfort', accent: 0xe86a10 },
    sentra: { dash: 'flat', cluster: 'dials2', screen: [0.2, 0.12, 'float'], vents: 'round', shifter: 'stick', wheel: 'flat', seats: 'comfort', accent: 0x8a8d92 },
};
export function interiorOf(P) { return INTERIOR[P.id] || null; }

const VENT = [0, 0.5, 0.2, code(LAMPK.GRILLE, 0)];
// a glowing panel (a screen): uv 0 so the shader letters nothing on it
const glow = (g) => { if (g.attributes.uv) g.attributes.uv.array.fill(0); return g; };
const DIALM = [0, 0.5, 0, LAMPK.DIAL];

// The car's own dashboard and controls. e: carcabin.js's measurements (seat, wheel, dash, cabin width, colours).
export function interiorParts(I, e) {
    const { P, zOf, seatLat, seatX, seatY, swX, swY, swR, dashX, dashY, cabW, floorY, DASH, SEAT, SM, dw } = e;
    const g = [];
    const acc = I.accent ?? 0x9a9da2;
    const zD = zOf(dashX);
    // ------------------------------------------------------------ the dash's shape
    if (I.dash === 'twincowl') {
        for (const lat of [seatLat, -seatLat]) {
            g.push(part(new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, -Math.PI / 2, Math.PI), DASH, lat, dashY + 0.01, zD + 0.12, Math.PI / 2, 0, 0, PLASTIC, 0.24, 0.28, 0.07));
            g.push(box(0.46, 0.01, 0.012, acc, lat, dashY - 0.07, zD - 0.008, CHROME, -0.18));
        }
    } else if (I.dash === 'wrap') {
        // the dash sweeps round the driver, a tall spine (a wall of buttons on the Corvette) between the seats
        g.push(box(0.09, 0.26, 0.55, DASH, seatLat - 0.33, dashY - 0.12, zD - 0.18, PLASTIC, 0, 0.35, 0));
        g.push(box(0.16, 0.3, 0.75, DASH, 0, floorY + 0.36, zOf(seatX - 0.2), PLASTIC, 0.12));
        if (I.spine) for (let i = 0; i < 14; i++) g.push(box(0.03, 0.012, 0.02, 0x2a2c30, 0.07, floorY + 0.3 + i * 0.02, zOf(seatX - 0.25 - i * 0.025), [0, 0.3, 0.3, LAMPK.DIAL], 0.12));
        g.push(box(0.012, 0.012, 0.5, acc, seatLat - 0.28, dashY - 0.02, zD - 0.16, LEATHER, 0, 0.35, 0));
    } else if (I.dash === 'tall') {
        g.push(box(dw, 0.12, 0.16, DASH, 0, dashY - 0.32, zD - 0.06, PLASTIC));
        g.push(box(dw * 0.9, 0.016, 0.02, acc, 0, dashY - 0.06, zD - 0.02, CHROME));
        for (const s of [1, -1]) g.push(box(0.12, 0.09, 0.08, 0x141416, s * 0.28, dashY - 0.36, zD - 0.12, PLASTIC));      // cup holders' bins
    } else if (I.dash === 'slab') {
        // one thin slab right across, with a strip of wood along it and the air slot under it
        g.push(box(dw, 0.035, 0.18, acc, 0, dashY - 0.09, zD - 0.03, [0, 0.55, 0.15, 0]));
    } else if (I.dash === 'retro') {
        g.push(box(dw * 0.55, 0.2, 0.12, DASH, -dw * 0.2, dashY - 0.14, zD - 0.02, PLASTIC, -0.2, -0.18, 0));
        g.push(box(dw * 0.9, 0.012, 0.012, acc, 0, dashY - 0.07, zD - 0.03, CHROME));
    } else g.push(box(dw * 0.94, 0.012, 0.012, acc, 0, dashY - 0.05, zD - 0.02, CHROME));
    if (I.swoop) g.push(tube([[0.17, dashY - 0.03, zD - 0.035], [0.06, dashY - 0.19, zD - 0.055], [-0.1, dashY - 0.31, zD - 0.075]], 0.006, 5, 0x3a3c40, PLASTIC));      // the Camry's swoop down the centre
    // ------------------------------------------------------------ the instruments
    const by = dashY + 0.045, bz = zOf(dashX - 0.04);
    if (I.cluster === 'screen') g.push(glow(box(0.32, 0.12, 0.006, 0x14243a, seatLat, by, bz - 0.04, DIALM)));
    else if (I.cluster === 'dials5') {
        for (let i = -2; i <= 2; i++) {
            const r = i === 0 ? 0.062 : 0.045, x = seatLat - i * 0.105, y = by + (Math.abs(i) === 2 ? -0.012 : 0);
            g.push(cyl(r + 0.006, 0.02, 0x0c0c0e, x, y, bz - 0.03, PLASTIC, 18, Math.PI / 2 - 0.12));
            g.push(cyl(r, 0.004, 0x0a0a0c, x, y, bz - 0.042, DIALM, 18, Math.PI / 2 - 0.12));
        }
    } else if (I.cluster === 'top') g.push(glow(box(0.22, 0.07, 0.01, 0x14243a, seatLat - 0.03, dashY + 0.07, zOf(dashX - 0.32), DIALM, -0.6)));
    // ------------------------------------------------------------ the centre screen
    if (I.screen) {
        const [w, h, how] = I.screen;
        const y = how === 'float' ? dashY + h / 2 + 0.02 : dashY - 0.03 - (how === 'inset' ? 0.04 : 0);
        const ry = how === 'tilt' ? 0.18 : 0, z = zD - (how === 'float' ? 0.02 : 0.035);
        g.push(box(w + 0.016, h + 0.016, 0.02, 0x050506, how === 'tilt' ? 0.06 : 0, y, z + 0.008, GLOSSBLK, -0.12, ry, 0));
        const scr = box(w, h, 0.004, 0x1c3046, how === 'tilt' ? 0.06 : 0, y, z - 0.004, [0, 0.1, 0.2, LAMPK.DIAL], -0.12, ry, 0);
        if (scr.attributes.uv) scr.attributes.uv.array.fill(0);
        g.push(scr);
        if (how === 'float') g.push(box(0.05, 0.05, 0.04, 0x0a0a0c, 0, dashY, z + 0.03, PLASTIC));
    }
    if (I.toggles) for (let i = 0; i < 6; i++) g.push(box(0.012, 0.03, 0.012, 0xc8ccd0, -0.075 + i * 0.03, dashY - 0.25, zD - 0.06, CHROME, -0.5));
    // ------------------------------------------------------------ vents
    const vy = dashY - 0.11, vz = zD - 0.03;
    if (I.vents === 'round') for (const lat of [0.09, -0.09, cabW - 0.09, -cabW + 0.09]) {
        g.push(cyl(0.045, 0.03, 0x0c0c0e, lat, vy - (Math.abs(lat) < 0.2 ? 0.14 : 0), vz, PLASTIC, 16, Math.PI / 2 - 0.15));
        g.push(cyl(0.038, 0.004, 0x050506, lat, vy - (Math.abs(lat) < 0.2 ? 0.14 : 0), vz - 0.016, VENT, 16, Math.PI / 2 - 0.15));
        g.push(cyl(0.046, 0.008, acc, lat, vy - (Math.abs(lat) < 0.2 ? 0.14 : 0), vz - 0.012, CHROME, 16, Math.PI / 2 - 0.15, 0, 0, 0.042));
    } else if (I.vents === 'strip') g.push(box(dw * 0.9, 0.045, 0.01, 0x08080a, 0, vy + 0.01, vz - 0.01, [0, 0.5, 0.2, code(LAMPK.GRILLE, 3)], -0.15));
    else if (I.vents === 'slot') g.push(box(dw * 0.95, 0.014, 0.01, 0x050506, 0, dashY - 0.12, zD - 0.04, VENT));
    // ------------------------------------------------------------ the gear selector
    const gz = zOf(seatX - 0.32), gy = floorY + 0.3;
    const sh = I.shifter;
    if (sh === 'tbar' || sh === 'pistol') {
        g.push(box(0.05, 0.09, 0.08, 0x0c0c0e, 0, gy + 0.03, gz, LEATHER, 0.2));
        g.push(box(sh === 'tbar' ? 0.11 : 0.04, 0.03, 0.05, 0x0c0c0e, 0, gy + 0.08, gz + 0.01, LEATHER, sh === 'pistol' ? -0.7 : 0.2));
        g.push(box(0.012, 0.012, 0.04, acc, 0, gy + 0.1, gz + 0.01, CHROME));
        g.push(box(0.12, 0.01, 0.2, 0x08080a, 0, gy - 0.025, gz, GLOSSBLK));
    } else if (sh === 'stick' || sh === 'shortstick') {
        const h = sh === 'shortstick' ? 0.06 : 0.12;
        g.push(box(0.035, h, 0.05, 0x0c0c0e, 0, gy - 0.02 + h / 2, gz, LEATHER, 0.15));
        g.push(box(0.11, 0.01, 0.18, 0x08080a, 0, gy - 0.025, gz, GLOSSBLK));
    } else if (sh === 'rotary') {
        g.push(cyl(0.04, 0.035, 0x1a1a1c, 0, gy - 0.005, gz, CHROME, 16));
        g.push(cyl(0.032, 0.006, acc, 0, gy + 0.015, gz, CHROME, 16));
    } else if (sh === 'push') for (let i = 0; i < 4; i++) g.push(box(0.03, 0.012, 0.03, 0x1a1a1c, -0.05 + i * 0.034, dashY - 0.24, zD - 0.07, [0, 0.3, 0.3, LAMPK.DIAL], -0.5));
    else if (sh === 'column') g.push(tube([[seatLat - 0.04, swY - 0.06, zOf(swX - 0.08)], [seatLat - 0.2, swY - 0.04, zOf(swX - 0.03)]], 0.008, 5, 0x1a1a1c, PLASTIC));
    // cup holders in the console
    for (const s of [1, -1]) g.push(cyl(0.038, 0.01, 0x050506, s * 0.045, floorY + 0.235, zOf(seatX - 0.08), RUBBER, 12));
    // ------------------------------------------------------------ seats
    if (I.seats === 'sport') for (const lat of [seatLat, -seatLat]) for (const s of [1, -1]) {
        g.push(part(new THREE.SphereGeometry(1, 10, 8), SEAT, lat + s * 0.23, seatY + 0.22, zOf(seatX + 0.25), 0.3, 0, 0, SM, 0.05, 0.28, 0.08));
        g.push(part(new THREE.SphereGeometry(1, 10, 8), SEAT, lat + s * 0.22, seatY - 0.02, zOf(seatX - 0.05), 0, 0, 0, SM, 0.05, 0.06, 0.22));
    }
    if (I.seats === 'police') {
        // the cage behind the front seats, the laptop on its stand, the radio and its handset
        const px = seatX + 0.48, ty = Math.min(e.roofY - 0.12, seatY + 0.9);
        g.push(box(cabW * 2, ty - floorY - 0.1, 0.02, 0x0c0c0e, 0, (ty + floorY) / 2 + 0.05, zOf(px), [0, 0.5, 0.4, code(LAMPK.GRILLE, 1)]));
        g.push(box(cabW * 2, 0.03, 0.03, 0x2a2c30, 0, ty, zOf(px), STEEL));
        g.push(tube([[0, floorY + 0.25, zOf(seatX - 0.35)], [0.04, floorY + 0.5, zOf(seatX - 0.4)], [0.1, floorY + 0.62, zOf(seatX - 0.32)]], 0.015, 6, 0x2a2c30, STEEL));
        g.push(box(0.33, 0.02, 0.24, 0x1a1b1d, 0.1, floorY + 0.64, zOf(seatX - 0.32), PLASTIC, 0.2));
        g.push(glow(box(0.31, 0.21, 0.012, 0x14243a, 0.1, floorY + 0.75, zOf(seatX - 0.44), [0, 0.1, 0.2, LAMPK.DIAL], -0.3)));
        g.push(box(0.2, 0.06, 0.16, 0x18191b, -0.05, dashY - 0.38, zD - 0.1, PLASTIC));
        g.push(box(0.04, 0.08, 0.025, 0x0a0a0c, -0.12, dashY - 0.3, zD - 0.17, RUBBER));
    }
    return merge(g);
}

// The car's own steering wheel (in its own plane: x right-to-left, y up the rim, z along the column).
export function interiorWheel(I, swR, DASH) {
    const g = [];
    const w = I.wheel, rimT = w === 'truck' ? 0.017 : 0.019;
    if (w === 'flat' || w === 'squircle') {
        // a rim of points round a rounded square, or a circle cut flat at the bottom
        const pts = [];
        for (let i = 0; i <= 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            let x = Math.sin(a) * swR, y = Math.cos(a) * swR;
            if (w === 'flat') y = Math.max(y, -swR * 0.78);
            else { const k = 3.2, c = Math.cos(a), s = Math.sin(a); const r = swR / Math.pow(Math.abs(c) ** k + Math.abs(s) ** k, 1 / k); x = s * r * 1.05; y = c * r * 0.9; }
            pts.push([x, y, 0]);
        }
        g.push(tube(pts, rimT, 7, 0x0c0c0e, LEATHER, false));
    } else g.push(part(new THREE.TorusGeometry(swR, rimT, 8, 28), 0x0c0c0e, 0, 0, 0, 0, 0, 0, LEATHER));
    g.push(cyl(w === 'truck' ? 0.07 : 0.058, 0.035, DASH, 0, 0, -0.012, PLASTIC, 16, Math.PI / 2));     // the hub (the airbag)
    g.push(box(0.03, 0.02, 0.004, 0xb8bcc0, 0, 0.005, -0.032, CHROME));                                  // the badge
    const spokes = w === 'two' ? [Math.PI / 2, -Math.PI / 2] : w === 'truck' ? [Math.PI / 2 + 0.35, -Math.PI / 2 - 0.35, Math.PI / 2 - 0.25, -Math.PI / 2 + 0.25] : [Math.PI / 2, -Math.PI / 2, Math.PI];
    for (const a of spokes) g.push(box(0.045, swR * 0.85, 0.014, DASH, -Math.sin(a) * swR * 0.47, Math.cos(a) * swR * 0.47, -0.01, PLASTIC, 0, 0, a));
    // buttons on the spokes either side
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) g.push(box(0.012, 0.012, 0.006, 0x2a2c30, s * (0.06 + i * 0.016), 0.006, -0.02, PLASTIC));
    return merge(g);
}
void CLOTH;
