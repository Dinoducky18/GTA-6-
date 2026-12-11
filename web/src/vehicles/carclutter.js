// Round 28: the things people leave in their cars. A car at full detail (near the player) gets a few small
// things on the passenger seat, in the footwells, in the cup holders, on the back seat and on the dash: crisp
// packets, cans and bottles of soda, coffee cups, a phone, papers, sunglasses, a paper bag. Which, how many and
// where differs from car to car.
//
// Light: the pieces are a few hundred triangles at most, built once per model for a handful of variations (each car
// takes a copy of one, so a crash can bend it); one extra draw call for a car near the player, none for any other.
//
//   clutterGeometry(model, variant)   the merged pieces of one variation (null when the cabin has no seats)
//   CLUTTER_VARIANTS                  how many variations a model has

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { PLASTIC, GLOSSBLK, CHROME, CLOTH, RUBBER } from './carkit.js';

export const CLUTTER_VARIANTS = 6;
const cache = new Map();
const FOIL = [0, 0.28, 0.75, 0], CAN = [0, 0.25, 0.85, 0], PAPER = [0, 0.85, 0, 0];
const rnd = (seed) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; }; };

// the pieces, each standing on y = 0 at its own origin
const ITEMS = {
    can: (r, x, y, z, ry, lie) => { const c = [0xc81e1e, 0x1e4fc8, 0xd8dade, 0x18a040, 0xe0a020][Math.floor(r() * 5)]; return lie ? [cyl(0.033, 0.122, c, x, y + 0.033, z, CAN, 10, Math.PI / 2, ry, 0)] : [cyl(0.033, 0.122, c, x, y + 0.061, z, CAN, 10), cyl(0.028, 0.004, 0xb8bcc0, x, y + 0.124, z, CHROME, 10)]; },
    bottle: (r, x, y, z, ry, lie) => {
        const c = [0x2f6fb0, 0x6a2a14, 0xcfd8dc, 0x2a8a40][Math.floor(r() * 4)];
        if (lie) return [cyl(0.034, 0.2, c, x, y + 0.034, z, GLOSSBLK, 10, Math.PI / 2, ry, 0), cyl(0.015, 0.05, 0xe8e8e8, x + Math.sin(ry) * 0.12, y + 0.034, z + Math.cos(ry) * 0.12, PLASTIC, 8, Math.PI / 2, ry, 0)];
        return [cyl(0.034, 0.17, c, x, y + 0.085, z, GLOSSBLK, 10), cyl(0.016, 0.06, c, x, y + 0.2, z, GLOSSBLK, 8, 0, 0, 0, 0.012), cyl(0.014, 0.018, 0xe8e8e8, x, y + 0.235, z, PLASTIC, 8)];
    },
    coffee: (r, x, y, z) => [cyl(0.03, 0.14, r() < 0.5 ? 0xf2f0ea : 0x6a4a30, x, y + 0.07, z, PAPER, 12, 0, 0, 0, 0.042), cyl(0.044, 0.016, 0x141416, x, y + 0.148, z, PLASTIC, 12), box(0.09, 0.03, 0.004, 0x2a6a3a, x, y + 0.08, z + 0.04, PAPER)],
    chips: (r, x, y, z, ry) => { const c = [0xe8c020, 0xc81e1e, 0x2050c8, 0x18a040, 0xe86a10][Math.floor(r() * 5)]; return [part(new THREE.SphereGeometry(1, 10, 6), c, x, y + 0.025, z, 0, ry, (r() - 0.5) * 0.3, FOIL, 0.1, 0.028, 0.15), box(0.2, 0.006, 0.02, c, x - Math.sin(ry) * 0.14, y + 0.02, z - Math.cos(ry) * 0.14, FOIL, 0, ry, 0)]; },
    phone: (r, x, y, z, ry) => [box(0.075, 0.008, 0.155, 0x0c0c0e, x, y + 0.004, z, GLOSSBLK, 0, ry, 0), box(0.068, 0.001, 0.145, 0x1a2a3a, x, y + 0.0085, z, GLOSSBLK, 0, ry, 0)],
    papers: (r, x, y, z, ry) => [box(0.21, 0.003, 0.297, 0xf4f4f0, x, y + 0.0015, z, PAPER, 0, ry, 0), box(0.21, 0.003, 0.297, 0xeeeef6, x + 0.03, y + 0.0045, z + 0.02, PAPER, 0, ry + 0.25, 0)],
    shades: (r, x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [box(0.05, 0.035, 0.008, 0x0a0a0c, x + c * 0.03, y + 0.018, z - s * 0.03, GLOSSBLK, 0, ry, 0), box(0.05, 0.035, 0.008, 0x0a0a0c, x - c * 0.03, y + 0.018, z + s * 0.03, GLOSSBLK, 0, ry, 0), box(0.012, 0.006, 0.006, 0x0a0a0c, x, y + 0.028, z, PLASTIC, 0, ry, 0)]; },
    bag: (r, x, y, z, ry) => [box(0.18, 0.24, 0.11, 0xa07a4a, x, y + 0.12, z, PAPER, 0, ry, (r() - 0.5) * 0.2), box(0.18, 0.03, 0.11, 0x8a6a40, x, y + 0.245, z, PAPER, 0.4, ry, 0)],
    wrapper: (r, x, y, z, ry) => [box(0.12, 0.004, 0.09, r() < 0.5 ? 0xe8e8e0 : 0xd0a020, x, y + 0.002, z, FOIL, 0, ry, 0.08)],
};
const ON_SEAT = ['chips', 'phone', 'papers', 'bag', 'can', 'wrapper', 'chips'];
const ON_FLOOR = ['can', 'bottle', 'chips', 'wrapper', 'papers', 'bag', 'bottle'];
const IN_CUP = ['coffee', 'can', 'bottle', 'coffee'];

export function clutterGeometry(model, variant) {
    const key = model.id + ':' + variant;
    if (cache.has(key)) return cache.get(key);
    const pts = model.points || {}, seats = pts.seats || [];
    if (seats.length < 2 || !model.profile || model.profile.style === 'bus') { cache.set(key, null); return null; }
    const r = rnd(0x9e3779b1 ^ (variant * 7919 + model.id.length * 131 + model.id.charCodeAt(0)));
    const g = [];
    const pick = (list) => list[Math.floor(r() * list.length)];
    const put = (name, x, y, z, lie = false) => g.push(...ITEMS[name](r, x, y, z, (r() - 0.5) * 2.4, lie));
    const drv = seats[0], pas = seats[1], floorY = (pts.sillY ?? drv.y - 0.3) + 0.012;
    const seatTop = drv.y + 0.002, jitter = () => (r() - 0.5) * 0.12;
    const n = 2 + Math.floor(r() * 5);         // two to six things
    const slots = ['seat', 'pfloor', 'cup', 'cup2', 'rear', 'rfloor', 'dfloor', 'dash'].sort(() => r() - 0.5).slice(0, n);
    for (const s of slots) {
        if (s === 'seat') put(pick(ON_SEAT), pas.x + jitter(), seatTop, pas.z + jitter());
        else if (s === 'pfloor') put(pick(ON_FLOOR), pas.x + jitter(), floorY, pas.z + 0.5 + jitter() * 0.8, true);
        else if (s === 'dfloor') put(pick(['wrapper', 'papers', 'can']), drv.x + 0.12, floorY, drv.z + 0.45, true);
        else if ((s === 'cup' || s === 'cup2') && pts.cups) { const c = pts.cups[s === 'cup' ? 0 : 1]; put(pick(IN_CUP), c.x, c.y - 0.05, c.z); }
        else if ((s === 'rear' || s === 'rfloor') && seats.length > 2) { const q = seats[2 + Math.floor(r() * (seats.length - 2))]; put(s === 'rear' ? pick(ON_SEAT) : pick(ON_FLOOR), q.x * r() + jitter(), s === 'rear' ? q.y : floorY, q.z + (s === 'rear' ? 0 : 0.45), s !== 'rear'); }
        else if (s === 'dash' && pts.dashTop) put(pick(['shades', 'papers', 'phone']), pts.dashTop.x * (r() - 0.5), pts.dashTop.y, pts.dashTop.z);
    }
    const geo = g.length ? merge(g) : null;
    cache.set(key, geo);
    return geo;
}
void CLOTH; void RUBBER;
