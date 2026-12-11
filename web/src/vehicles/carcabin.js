// The inside and the underside of a car. The cabin is seen through the glass, from the
// driver's eyes and over the shoulder: seats, a dashboard with instruments, a steering
// wheel on its column, a console with the gear lever and the handbrake, pedals, door
// cards, a mirror, belts; trimmed by class. It also says where things are (model.points:
// the handles and locks, the column, the ignition, the diagnostic port ...), for the code
// that animates getting in, driving and stealing.
//
// A few pieces are made as geometries of their own (ctx.moving) so that the car can move
// them: the steering wheel, the needles, the column cover and the panel under the dash
// (which come away in a theft).

import * as THREE from 'three';
import { part, merge, box, cyl } from '../core/geom.js';
import { LAMPK, code, TRIM, CHROME, RUBBER, CLOTH, PLASTIC, GLOSSBLK, STEEL, LEATHER, tube, Bucket } from './carkit.js';
import { dialRect } from './cardecals.js';
import { MINI } from '../core/edition.js';
import { interiorOf, interiorParts, interiorWheel } from './carinterior.js';

// (round 20) a unit block with rounded edges and smooth normals: seat cushions, backs, head rests
let CUSHION = null;
function cushion() {
    if (CUSHION) return CUSHION;
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position, n = g.attributes.normal, r = 0.24, lim = 0.5 - r;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const ix = Math.max(-lim, Math.min(lim, x)), iy = Math.max(-lim, Math.min(lim, y)), iz = Math.max(-lim, Math.min(lim, z));
        let dx = x - ix, dy = y - iy, dz = z - iz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        p.setXYZ(i, ix + dx * r, iy + dy * r, iz + dz * r); n.setXYZ(i, dx, dy, dz);
    }
    CUSHION = g;
    return g;
}

// trim by class: seat colour and material, dashboard, carpet
const TRIMS = {
    cloth: { seat: 0x3c3e44, mat: CLOTH, dash: 0x17181a, carpet: 0x101012, accent: 0x55585e },
    work: { seat: 0x2c2e31, mat: [0, 0.7, 0, 0], dash: 0x1e1f21, carpet: 0x141414, accent: 0x3a3c3e },
    leather: { seat: 0x1a1a1c, mat: LEATHER, dash: 0x131315, carpet: 0x0c0c0e, accent: 0xb8bcc0 },
    tan: { seat: 0x8a6240, mat: LEATHER, dash: 0x1a1512, carpet: 0x1c1612, accent: 0xb8bcc0 },
    cream: { seat: 0xcdbb9c, mat: LEATHER, dash: 0x1c1a18, carpet: 0x2a2620, accent: 0x8a6240 },
    red: { seat: 0x7a1414, mat: LEATHER, dash: 0x121214, carpet: 0x0c0c0e, accent: 0xb01818 },
    sport: { seat: 0x141416, mat: [0, 0.75, 0, code(LAMPK.WEAVE)], dash: 0x101012, carpet: 0x0a0a0c, accent: 0xb01818 },
    vinyl: { seat: 0x6a2a20, mat: [0, 0.45, 0, 0], dash: 0x2a2420, carpet: 0x1a1614, accent: 0xc8ccd0 },
    white: { seat: 0xe4e4e0, mat: LEATHER, dash: 0x141416, carpet: 0x18181a, accent: 0x9a9da2 },
};
export function trimOf(P) {
    if (P.trim) return TRIMS[P.trim] || TRIMS.cloth;
    const y = P.year || 2018;
    if (P.tier === 'Commercial') return TRIMS.work;
    if (P.tier === 'Supercar') return P.price > 100000 ? TRIMS.tan : TRIMS.sport;
    if (P.tier === 'Classic') return y < 1975 ? TRIMS.vinyl : TRIMS.cloth;
    if (P.tier === 'Luxury') return P.ev ? TRIMS.white : P.price > 30000 ? TRIMS.cream : TRIMS.leather;
    return P.cls === 'muscle' ? TRIMS.leather : TRIMS.cloth;
}

const V3 = (x, y, z) => ({ x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3) });

export function addCabin(ctx) {
    const { P, S, full } = ctx, { xMid, cowlX } = S;
    const floorY = S.sill + 0.08;
    const lowRoof = P.H < 1.4;
    const seatX = P.seatX ?? cowlX + (P.style === 'van' || P.style === 'bus' ? 0.75 : lowRoof ? 1.05 : 0.98);
    const seatY = floorY + (P.H > 1.7 ? 0.42 : lowRoof ? 0.2 : 0.28) + 0.02;
    const cabW = S.half(seatX) - 0.1;
    const seatLat = Math.min(0.42, cabW * 0.55);
    ctx.seatX = seatX; ctx.seatY = seatY; ctx.seatLat = seatLat;
    const swX = seatX - 0.5, swY = seatY + 0.36, tilt = 0.42, swR = P.tier === 'Commercial' && P.H > 2 ? 0.21 : 0.18;
    ctx.steer = { x: seatLat, y: swY, z: xMid - swX, r: swR, tilt };
    const zOf = (x) => xMid - x;
    const year = P.year || 2018, sec = P.securityLevel || 3, old = year < 1990, modern = year >= 2012;
    const T = trimOf(P);
    const I = full && !MINI ? interiorOf(P) : null;      // (round 28) the car's own dashboard and controls (carinterior.js)
    const cabEnd = Math.min(S.cabEnd, S.rax + 0.2);
    const beltY = S.belt(cowlX + 0.3);
    const dashY = Math.min(beltY - 0.05, S.top(cowlX + 0.3) - 0.2);     // the top of the dashboard
    const dashX = cowlX + 0.42;                                          // its edge towards the seats
    // the half width inside the body at (x, y)
    const wAt = (x, y) => { const l = ctx.latAt(x, y); return (l > 0.15 ? l : S.half(x)) - 0.045; };
    // ---------------------------------------------------------------- where things are (the car's own frame)
    const pts = ctx.points;
    const grip = (phi) => V3(seatLat - Math.sin(phi) * swR, swY + Math.cos(phi) * swR * Math.cos(tilt), zOf(swX) + Math.cos(phi) * swR * Math.sin(tilt) - 0.02);
    const colTop = [seatLat, swY - 0.03, zOf(swX - 0.07)];               // the cover on the column, behind the wheel
    const ignX = seatLat - (swR + 0.02);                                  // towards the middle of the car
    pts.frame = 'x to the left, y up from the road, z forwards from midway between the axles (car.group is car.cg above this origin)';
    pts.seats = [V3(seatLat, seatY, zOf(seatX)), V3(-seatLat, seatY, zOf(seatX))];
    pts.eye = V3(seatLat, seatY + 0.62, zOf(seatX) + 0.08);
    pts.wheel = { centre: V3(seatLat, swY, zOf(swX)), r: swR, tilt, gripL: grip(-1.15), gripR: grip(1.15) };
    pts.column = V3(colTop[0], colTop[1], colTop[2]);
    pts.ignition = sec <= 2 ? V3(ignX + 0.07, swY - 0.05, zOf(swX - 0.09)) : null;       // a key cylinder on the column
    pts.startButton = sec >= 3 ? V3(ignX - 0.02, dashY - 0.1, zOf(dashX) - 0.005) : null; // a button on the dash beside the wheel
    pts.port = V3(seatLat + 0.16, dashY - 0.3, zOf(dashX - 0.1));                         // the diagnostic port under the dash
    pts.kneePanel = V3(seatLat, dashY - 0.26, zOf(dashX - 0.02));
    pts.gearLever = V3(0, floorY + 0.3, zOf(seatX - 0.32));
    pts.handbrake = V3(modern && sec >= 3 ? 0.06 : 0, floorY + (modern && sec >= 3 ? 0.27 : 0.25), zOf(seatX - (modern && sec >= 3 ? 0.18 : 0.05)));
    pts.pedals = { throttle: V3(seatLat - 0.13, floorY + 0.12, zOf(seatX - 0.84)), brake: V3(seatLat + 0.02, floorY + 0.14, zOf(seatX - 0.82)) };
    pts.sillY = +(S.sill + 0.09).toFixed(3);
    pts.roofY = +S.top(seatX).toFixed(3);
    // (round 28) where loose things may stand (carclutter.js): the two cup holders, the top of the dash
    pts.cups = [V3(0.045, floorY + 0.235, zOf(seatX - 0.08)), V3(-0.045, floorY + 0.235, zOf(seatX - 0.08))];
    pts.dashTop = V3(Math.min(0.5, cabW * 0.7), dashY + 0.005, zOf(cowlX + 0.22));
    pts.year = year; pts.securityLevel = sec; pts.keyed = sec <= 2; pts.handbrakeKind = modern && sec >= 3 ? 'switch' : 'lever';
    if (!full) return;
    const t = ctx.bk('shell').rest;
    const parts = [];
    const SEAT = P.interior ?? T.seat, SM = T.mat, DASH = T.dash;
    // ---------------------------------------------------------------- floor, firewall, back of the cabin
    parts.push(box(cabW * 2 + 0.06, 0.03, cabEnd - cowlX + 0.3, T.carpet, 0, floorY, zOf((cowlX + cabEnd) / 2 - 0.1), CLOTH));
    parts.push(box(0.22, 0.14, cabEnd - cowlX - 0.2, T.carpet, 0, floorY + 0.07, zOf((cowlX + cabEnd) / 2), CLOTH));      // the tunnel
    {
        const fy = Math.min(beltY, S.top(cowlX - 0.1) - 0.06), by = Math.min(S.belt(cabEnd), S.top(cabEnd + 0.04) - 0.06);
        parts.push(box(2 * wAt(cowlX - 0.1, fy - 0.03), fy - floorY - 0.02, 0.04, 0x0a0a0c, 0, (fy + floorY) / 2 - 0.01, zOf(cowlX - 0.1), CLOTH));
        parts.push(box(2 * wAt(cabEnd + 0.04, by - 0.03), by - floorY - 0.02, 0.04, 0x0a0a0c, 0, (by + floorY) / 2, zOf(cabEnd + 0.04), CLOTH));
        if (!S.twoBox && P.boot === 'lid') parts.push(box(2 * wAt(cabEnd - 0.16, by - 0.04), 0.03, 0.4, T.carpet, 0, by - 0.04, zOf(cabEnd - 0.16), CLOTH));     // parcel shelf
    }
    // ---------------------------------------------------------------- dashboard
    const dw = 2 * Math.min(cabW + 0.05, wAt(cowlX + 0.2, dashY - 0.02), wAt(dashX, dashY - 0.2));
    parts.push(box(dw, 0.07, 0.5, DASH, 0, dashY - 0.03, zOf(cowlX + 0.17), PLASTIC, 0.07));                // the top pad
    parts.push(box(dw, 0.22, 0.1, DASH, 0, dashY - 0.15, zOf(dashX - 0.04), PLASTIC, -0.18));               // the face
    parts.push(box(dw * 0.96, 0.012, 0.012, T.accent, 0, dashY - 0.075, zOf(dashX) - 0.012, old ? CHROME : PLASTIC));   // a trim line
    // vents
    if (!I || I.vents === 'square') for (const lat of [cabW - 0.08, -cabW + 0.08, 0.13, -0.13]) parts.push(box(0.13, 0.06, 0.01, 0x050506, lat, dashY - 0.11, zOf(dashX) - 0.022, [0, 0.5, 0.2, code(LAMPK.GRILLE, 0)], -0.18));
    // the binnacle over the dials and the cluster
    const bz = zOf(dashX - 0.04), by = dashY + 0.045;
    const binnacle = !I || I.cluster === 'dials2' || I.cluster === 'screen' || I.cluster === 'dials5';
    if (binnacle) parts.push(box(0.4, 0.035, 0.2, DASH, seatLat, by + 0.055, bz + 0.02, PLASTIC, 0.1));
    if (binnacle) for (const sx of [-0.2, 0.2]) parts.push(box(0.02, 0.11, 0.18, DASH, seatLat + sx, by + 0.005, bz + 0.02, PLASTIC));
    if (!I || I.cluster === 'dials2') {
        // the cluster's face: two large dials and two small ones, lettered from the decal texture
        const b = new Bucket();
        const face = (cx, cy, r, i) => {
            const d = dialRect(i), z = bz - 0.035, k = 0.12;
            b.quad([cx - r, cy - r, z - k * r, d[0], d[1]], [cx - r, cy + r, z + k * r, d[0], d[3]], [cx + r, cy + r, z + k * r, d[2], d[3]], [cx + r, cy - r, z - k * r, d[2], d[1]], [1, 1, 1], [0, 0.5, 0, code(LAMPK.DIAL)]);
        };
        face(seatLat + 0.085, by, 0.058, 0); face(seatLat - 0.085, by, 0.058, 1);
        if (!P.ev) { face(seatLat, by + 0.028, 0.026, 2); face(seatLat, by - 0.03, 0.026, 3); }
        parts.push(box(0.38, 0.13, 0.01, 0x060607, seatLat, by, bz - 0.01, PLASTIC));
        parts.push(b.geometry());
        ctx.dials = { speed: [seatLat + 0.085, by, bz - 0.042], revs: [seatLat - 0.085, by, bz - 0.042], fuel: [seatLat, by + 0.028, bz - 0.042], r: 0.05 };
    }
    // the centre: a screen on a modern car, a radio and heater slides on an old one
    if (I) { /* the car's own screen, or none (carinterior.js) */ } else if (modern) {
        const w = P.ev ? 0.36 : 0.26, h = P.ev ? 0.22 : 0.15;
        parts.push(box(w + 0.02, h + 0.02, 0.02, 0x050506, 0, dashY + (P.ev ? 0.04 : -0.02), zOf(dashX) - 0.03, GLOSSBLK, -0.2));
        // the screen glows its own colour (uv 0: the shader then letters nothing on it)
        const scr = box(w, h, 0.004, 0x1c3046, 0, dashY + (P.ev ? 0.04 : -0.02), zOf(dashX) - 0.042, [0, 0.1, 0.2, LAMPK.DIAL], -0.2);
        if (scr.attributes.uv) scr.attributes.uv.array.fill(0);
        parts.push(scr);
    } else {
        parts.push(box(0.2, 0.06, 0.012, 0x0a0a0c, 0, dashY - 0.12, zOf(dashX) - 0.03, GLOSSBLK, -0.18));
        for (const sx of [-0.07, 0.07]) parts.push(cyl(0.012, 0.02, old ? 0xc8ccd0 : 0x1a1a1c, sx, dashY - 0.12, zOf(dashX) - 0.04, old ? CHROME : PLASTIC, 8, Math.PI / 2));
    }
    parts.push(box(0.26, 0.26, 0.1, DASH, 0, dashY - 0.3, zOf(dashX - 0.03), PLASTIC, -0.25));                    // the stack below
    for (const sx of [-0.07, 0, 0.07]) parts.push(cyl(0.016, 0.02, 0x1a1a1c, sx, dashY - 0.25, zOf(dashX) - 0.045, PLASTIC, 8, Math.PI / 2));
    parts.push(box(0.36, 0.14, 0.02, DASH, -seatLat, dashY - 0.2, zOf(dashX) - 0.012, PLASTIC, -0.18));           // the glove box
    parts.push(box(0.05, 0.012, 0.012, T.accent, -seatLat, dashY - 0.15, zOf(dashX) - 0.03, PLASTIC));
    // ---------------------------------------------------------------- console, gear lever, handbrake
    parts.push(box(0.2, 0.2, 0.95, DASH, 0, floorY + 0.13, zOf(seatX - 0.14), PLASTIC));
    parts.push(box(0.17, 0.05, 0.3, SEAT, 0, floorY + 0.26, zOf(seatX + 0.1), SM));                                // the armrest
    {
        const g = pts.gearLever;
        if (I) { /* the car's own selector (carinterior.js) */ } else if (P.ev || (modern && sec >= 3 && P.cls !== 'muscle' && P.cls !== 'super')) parts.push(box(0.045, 0.05, 0.08, 0x0a0a0c, g.x, g.y - 0.03, g.z, GLOSSBLK));       // a stubby selector
        else {
            parts.push(tube([[g.x, floorY + 0.2, g.z + 0.02], [g.x, g.y - 0.01, g.z]], 0.008, 5, 0xb0b4b8, CHROME));
            parts.push(part(new THREE.SphereGeometry(0.022, 8, 6), old ? 0x101012 : 0x1a1a1c, g.x, g.y, g.z, 0, 0, 0, old ? GLOSSBLK : LEATHER));
            parts.push(box(0.09, 0.02, 0.11, 0x0a0a0c, g.x, floorY + 0.235, g.z + 0.01, LEATHER));              // the gaiter
        }
        const h = pts.handbrake;
        if (pts.handbrakeKind === 'lever') {
            parts.push(tube([[h.x + 0.06, floorY + 0.2, h.z - 0.14], [h.x + 0.06, h.y, h.z + 0.02]], 0.012, 5, 0x141416, PLASTIC));
            parts.push(cyl(0.016, 0.07, 0x0a0a0c, h.x + 0.06, h.y + 0.012, h.z + 0.05, RUBBER, 6, Math.PI / 2.3));
            h.x += 0.06;
        } else parts.push(box(0.03, 0.012, 0.03, 0x1a1a1c, h.x, h.y - 0.03, h.z, PLASTIC));
    }
    // ---------------------------------------------------------------- the column: a shaft, wires, a key cylinder or a button
    parts.push(tube([[seatLat, swY - 0.02, zOf(swX - 0.02)], [seatLat, swY - 0.17, zOf(swX - 0.36)]], 0.02, 6, 0x2a2c30, STEEL));
    // what is under the cover: the loom (red, yellow, blue, green, black) and the lock barrel's wires
    {
        const cols = [0xc81e1e, 0xe0c020, 0x2050c8, 0x209040, 0x101010, 0xe8e8e8];
        cols.forEach((c, i) => {
            const o = (i - 2.5) * 0.007;
            parts.push(tube([[seatLat + o, swY - 0.055, zOf(swX - 0.05)], [seatLat + o * 1.6, swY - 0.1, zOf(swX - 0.17)], [seatLat + 0.05 + o, swY - 0.2, zOf(swX - 0.3)]], 0.0028, 3, c, [0, 0.5, 0, 0]));
        });
        parts.push(box(0.03, 0.02, 0.035, 0xe8e8e0, seatLat + 0.03, swY - 0.11, zOf(swX - 0.2), PLASTIC));      // a connector block
    }
    if (pts.ignition) {
        const i = pts.ignition;
        parts.push(cyl(0.017, 0.03, 0xb8bcc0, i.x, i.y, i.z, CHROME, 8, 0, 0, Math.PI / 2 - 0.3));
        parts.push(box(0.004, 0.012, 0.004, 0x050505, i.x - 0.016, i.y - 0.004, i.z, RUBBER));                  // the key slot
    }
    if (pts.startButton) {
        const b = pts.startButton;
        parts.push(cyl(0.02, 0.012, 0x101012, b.x, b.y, b.z - 0.004, GLOSSBLK, 12, Math.PI / 2 - 0.18));
        parts.push(cyl(0.014, 0.014, 0xd03020, b.x, b.y, b.z - 0.007, [0, 0.3, 0.2, LAMPK.DIAL], 10, Math.PI / 2 - 0.18));
    }
    // the diagnostic port: a small trapezoid socket under the dash, left of the column (cars since the mid nineties)
    if (year >= 1996) parts.push(box(0.045, 0.018, 0.02, 0x1a1a1e, pts.port.x, pts.port.y, pts.port.z, PLASTIC));
    else pts.port = null;
    // stalks
    for (const sx of [1, -1]) parts.push(tube([[seatLat + sx * 0.03, swY - 0.035, zOf(swX - 0.06)], [seatLat + sx * 0.15, swY - 0.02, zOf(swX - 0.05)]], 0.006, 4, 0x0c0c0e, PLASTIC));
    // ---------------------------------------------------------------- pedals
    {
        const pd = (p, w, h) => { parts.push(box(w, h, 0.012, 0x0a0a0c, p.x, p.y, p.z, RUBBER, 0.5)); parts.push(tube([[p.x, p.y + 0.02, p.z + 0.01], [p.x, p.y + 0.2, p.z + 0.1]], 0.006, 4, 0x2a2c30, STEEL)); };
        pd(pts.pedals.throttle, 0.05, 0.11); pd(pts.pedals.brake, modern && !P.manual ? 0.11 : 0.06, 0.07);
        if (P.manual || (old && P.manual !== false)) { pts.pedals.clutch = V3(seatLat + 0.14, floorY + 0.14, zOf(seatX - 0.82)); pd(pts.pedals.clutch, 0.06, 0.07); }
    }
    // ---------------------------------------------------------------- seats
    // (round 20) cushions, backs, bolsters and head rests are padded (rounded) blocks, not boxes
    // They go after the shading baked for the body (the shell's tail: carao.js); in their old place a smaller block,
    // hidden inside the pad, keeps the vertices the bake was made for.
    const pads = [];
    const pad = (w, h, d, c, x, y, z, m, rx = 0) => {
        if (MINI || !full) return box(w, h, d, c, x, y, z, m, rx);
        pads.push(part(cushion(), c, x, y, z, rx, 0, 0, m, w, h, d));
        return box(w * 0.76, h * 0.76, d * 0.76, c, x, y, z, m, rx);
    };
    const seat = (lat, x, wide = 0.5, bench = false) => {
        // the back and head rest are as tall as the roof behind them allows
        const k = Math.max(0.45, Math.min(1, (S.top(x + 0.38) - 0.1 - seatY) / 0.78));
        const lean = 0.3 + (1 - k) * 0.5;
        parts.push(pad(wide, 0.13, 0.5, SEAT, lat, seatY - 0.07, zOf(x - 0.06), SM, 0.08));
        parts.push(pad(wide, 0.6 * k, 0.12, SEAT, lat, seatY + 0.3 * k, zOf(x + 0.26 + (1 - k) * 0.12), SM, lean));
        if (!bench) {
            // bolsters either side of the cushion and of the back
            for (const sx of [1, -1]) {
                parts.push(pad(0.07, 0.08, 0.44, SEAT, lat + sx * (wide / 2 - 0.03), seatY - 0.02, zOf(x - 0.06), SM, 0.08));
                parts.push(pad(0.07, 0.5 * k, 0.13, SEAT, lat + sx * (wide / 2 - 0.03), seatY + 0.28 * k, zOf(x + 0.235 + (1 - k) * 0.12), SM, lean));
            }
            parts.push(pad(0.25, 0.16 * k, 0.09, SEAT, lat, seatY + 0.69 * k, zOf(x + 0.385 + (1 - k) * 0.2), SM, lean * 0.6));
            for (const sx of [0.06, -0.06]) parts.push(cyl(0.006, 0.1, 0xb0b4b8, lat + sx, seatY + 0.6 * k, zOf(x + 0.36 + (1 - k) * 0.18), CHROME, 4, lean * 0.6));
            parts.push(box(wide + 0.04, 0.05, 0.4, 0x0c0c0e, lat, seatY - 0.16, zOf(x - 0.06), PLASTIC));           // the runners' cover
        } else for (const sx of [0.3, -0.3]) if (wide > 0.9) parts.push(pad(0.22, 0.13 * k, 0.08, SEAT, lat + sx * (wide / 1.2), seatY + 0.66 * k, zOf(x + 0.37 + (1 - k) * 0.2), SM, lean * 0.6));
    };
    seat(seatLat, seatX); seat(-seatLat, seatX);
    const rows = P.style === 'bus' ? 7 : P.seatRows ?? ((P.doors === 4 || P.style === 'saloon' || P.style === 'hatch' || P.style === 'suv') && cabEnd - seatX > 1.25 ? 1 : 0);
    for (let r = 1; r <= rows; r++) {
        const x = seatX + (P.style === 'bus' ? r * 1.0 : 0.9 * r);
        if (x > cabEnd - 0.35) break;
        if (P.style === 'bus') { const bw = Math.min(0.8, cabW - 0.3), bl = cabW - bw / 2 - 0.04; seat(bl, x, bw, true); seat(-bl, x, bw, true); } else seat(0, x, cabW * 1.9, true);
        pts.seats.push(V3(seatLat, seatY, zOf(x)), V3(-seatLat, seatY, zOf(x)));
    }
    // belts: from the pillar by the shoulder down to the buckle
    for (const sx of [1, -1]) {
        const lat = sx * seatLat;
        parts.push(box(0.045, 0.004, 0.62, 0x1a1a1c, lat + sx * 0.19, seatY + 0.3, zOf(seatX + 0.2), CLOTH, 1.25, 0, 0));
        parts.push(box(0.03, 0.06, 0.02, 0xb01818, lat - sx * 0.25, seatY - 0.02, zOf(seatX + 0.12), PLASTIC));      // the buckle
    }
    // the mirror at the top of the windscreen, and sun visors
    {
        const mx = S.roofX0 - 0.1, my = S.top(mx) - P.crown - 0.07;
        parts.push(box(0.2, 0.055, 0.02, 0x0a0a0c, 0, my, zOf(mx + 0.03), PLASTIC));
        parts.push(box(0.185, 0.042, 0.004, 0xbfc8d0, 0, my, zOf(mx + 0.043), [0, 0.03, 1, 0]));
        parts.push(cyl(0.006, 0.07, 0x0a0a0c, 0, my + 0.04, zOf(mx + 0.01), PLASTIC, 4));
    }
    t.geo(merge(parts));
    if (pads.length) { const sb = ctx.bk('shell'); (sb.tail || (sb.tail = new Bucket(ctx.warp))).geo(merge(pads)); }
    if (I) {
        const sb = ctx.bk('shell');
        (sb.tail || (sb.tail = new Bucket(ctx.warp))).geo(interiorParts(I, { P, zOf, seatLat, seatX, seatY, swX, swY, swR, dashX, dashY, cabW, floorY, DASH, SEAT, SM, dw, roofY: S.top(seatX) - P.crown }));
    }
    // ---------------------------------------------------------------- door cards
    for (let di = 0; di < S.doors.length; di++) for (const s of [1, -1]) {
        const name = (di === 0 ? 'doorF' : 'doorR') + (s > 0 ? 'L' : 'R');
        if (!ctx.B[name]) continue;
        const d = S.doors[di], xm = (d.x0 + d.x1) / 2, len = d.x1 - d.x0;
        const y = S.belt(xm) - 0.2;
        // (round 27) inside the skin over the card's whole height and length: a shoulder that turns in under the glass, or a
        // crease, must not leave the upper panel standing out through it
        let lat = ctx.latAt(xm, y) - 0.05;
        for (const fx of [d.x0 + 0.08, xm, d.x1 - 0.08]) for (const fy of [y, y + 0.1, y + 0.17]) { const l = ctx.latAt(fx, fy); if (l > 0) lat = Math.min(lat, l - 0.04); }
        const g = [];
        g.push(box(0.035, 0.05, len * 0.62, DASH, s * (lat - 0.02), y - 0.03, zOf(xm + 0.05), PLASTIC));                  // armrest
        g.push(box(0.014, 0.16, len * 0.7, SEAT, s * (lat + 0.012), y + 0.09, zOf(xm), SM));                             // the trimmed upper panel
        g.push(box(0.03, 0.1, len * 0.5, 0x0c0c0e, s * (lat - 0.005), S.sill + 0.22, zOf(xm - 0.05), PLASTIC));          // the pocket
        g.push(box(0.014, 0.022, 0.09, old ? 0xc8ccd0 : 0x9a9da2, s * (lat + 0.0), y + 0.07, zOf(d.x0 + len * 0.3), CHROME));  // the inner handle
        g.push(cyl(0.05, 0.008, 0x050506, s * (lat + 0.01), S.sill + 0.3, zOf(d.x0 + 0.2), [0, 0.5, 0.2, code(LAMPK.GRILLE, 5)], 10, 0, 0, Math.PI / 2));   // a speaker
        if (old) g.push(tube([[s * (lat - 0.01), y - 0.1, zOf(xm - 0.1)], [s * (lat - 0.04), y - 0.1, zOf(xm - 0.1)], [s * (lat - 0.045), y - 0.14, zOf(xm - 0.08)]], 0.006, 4, 0xc8ccd0, CHROME));  // the window winder
        else g.push(box(0.012, 0.012, 0.1, 0x050506, s * (lat - 0.035), y - 0.003, zOf(d.x0 + len * 0.42), GLOSSBLK));     // window switches
        ctx.bk(name).rest.geo(merge(g));
    }
    // ---------------------------------------------------------------- the pieces the car moves
    const mv = ctx.moving = {};
    {
        // steering wheel: rim, hub and spokes, in its own plane (x right-to-left, y up the rim, z along the column)
        const g = [];
        const rim = new THREE.TorusGeometry(swR, 0.016, 7, 24);
        g.push(part(rim, old ? 0x1a1410 : 0x0c0c0e, 0, 0, 0, 0, 0, 0, old ? [0, 0.3, 0.1, 0] : LEATHER));
        g.push(cyl(old ? 0.03 : 0.055, 0.03, old ? 0xc8ccd0 : DASH, 0, 0, -0.012, old ? CHROME : PLASTIC, 12, Math.PI / 2));
        const spokes = old ? [Math.PI / 2, -Math.PI / 2, Math.PI] : P.cls === 'super' || P.cls === 'muscle' ? [Math.PI / 2, -Math.PI / 2, Math.PI] : [Math.PI / 2 + 0.3, -Math.PI / 2 - 0.3, Math.PI];
        for (const a of spokes) g.push(box(old ? 0.014 : 0.035, swR, 0.012, old ? 0xc8ccd0 : DASH, -Math.sin(a) * swR / 2, Math.cos(a) * swR / 2, -0.008, old ? CHROME : PLASTIC, 0, 0, a));
        mv.steer = { geometry: I ? interiorWheel(I, swR, DASH) : merge(g), at: [seatLat, swY, zOf(swX)], rot: [tilt, 0, 0] };
        // needles
        const needle = (len) => merge([box(0.004, len, 0.003, 0xe03020, 0, len / 2 - 0.006, 0, [0, 0.4, 0, LAMPK.DIAL]), cyl(0.008, 0.006, 0x101012, 0, 0, 0, PLASTIC, 8, Math.PI / 2)]);
        // (round 28: a car whose instruments are a screen, or that has none, has no needles)
        const D = ctx.dials;
        if (D) {
            mv.speed = { geometry: needle(0.046), at: D.speed, rot: [-0.12, 0, 0], sweep: [2.356, -2.356] };
            mv.revs = { geometry: needle(0.046), at: D.revs, rot: [-0.12, 0, 0], sweep: [2.356, -2.356] };
            if (!P.ev) mv.fuel = { geometry: needle(0.02), at: D.fuel, rot: [-0.12, 0, 0], sweep: [2.356, -2.356] };
        }
        // the cover on the column and the panel under the dash: both come away in a theft
        mv.columnCover = { geometry: merge([box(0.1, 0.085, 0.24, DASH, 0, 0, 0, PLASTIC, -0.42), box(0.105, 0.004, 0.24, 0x050506, 0, -0.002, 0, PLASTIC, -0.42)]), at: [seatLat, swY - 0.075, zOf(swX - 0.17)], rot: [0, 0, 0] };
        mv.kneePanel = { geometry: merge([box(0.5, 0.2, 0.02, DASH, 0, 0, 0, PLASTIC), box(0.3, 0.012, 0.024, 0x050506, 0, -0.07, 0, PLASTIC)]), at: [pts.kneePanel.x, pts.kneePanel.y, pts.kneePanel.z], rot: [-0.3, 0, 0] };
    }
}

// ------------------------------------------------------------------ the underside
export function addUnderside(ctx) {
    const { P, S } = ctx, { xMid, L } = S;
    const t = ctx.bk('shell').rest;
    const zOf = (x) => xMid - x;
    const y = S.sill + 0.015, parts = [];
    const front = P.engine !== 'rear', drive = P.phys ? P.phys.drive : 'F';
    const hw = P.track / 2 - P.tw / 2 - 0.06;
    // the floor pan between the arches, the engine bay's undertray, the boot floor
    parts.push(box(hw * 2 + 0.3, 0.02, S.rax - S.fax - S.archR * 2, 0x0d0d0f, 0, y + 0.02, zOf((S.fax + S.rax) / 2), RUBBER));
    parts.push(box(hw * 2, 0.02, S.fax + S.archR - 0.1, 0x0b0b0d, 0, y + 0.03, zOf((S.fax + S.archR + 0.1) / 2), RUBBER));
    parts.push(box(hw * 2, 0.02, L - S.rax + S.archR - 0.1, 0x0b0b0d, 0, y + 0.04, zOf((S.rax - S.archR + L - 0.1) / 2), RUBBER));
    // sills' inner rails and cross members
    for (const s of [1, -1]) parts.push(box(0.08, 0.05, S.rax - S.fax, 0x1a1a1c, s * (hw + 0.02), y, zOf((S.fax + S.rax) / 2), STEEL));
    for (const x of [S.fax + S.archR + 0.15, (S.fax + S.rax) / 2, S.rax - S.archR - 0.15]) parts.push(box(hw * 2, 0.04, 0.08, 0x1a1a1c, 0, y, zOf(x), STEEL));
    // engine sump and gearbox, or a battery tray
    const ex = front ? S.fax + 0.05 : S.rax - 0.05;
    if (P.ev) parts.push(box(hw * 1.7, 0.05, (S.rax - S.fax) * 0.72, 0x202226, 0, y - 0.01, zOf((S.fax + S.rax) / 2), [0, 0.5, 0.6, 0]));
    else {
        parts.push(box(0.36, 0.14, 0.42, 0x3a3c40, 0.05, y + 0.01, zOf(ex), [0, 0.45, 0.8, 0]));
        parts.push(cyl(0.012, 0.02, 0xb0b4b8, 0.05, y - 0.065, zOf(ex + 0.1), STEEL, 6));
        const gx = front ? ex + 0.5 : ex - 0.5;
        parts.push(cyl(0.13, 0.5, 0x4a4c50, drive === 'F' && front ? 0.28 : 0, y + 0.06, zOf(drive === 'F' && front ? ex : gx), [0, 0.5, 0.8, 0], 8, Math.PI / 2, 0, drive === 'F' && front ? Math.PI / 2 : 0, 0.09));
        // propeller shaft and rear axle
        if (front && drive !== 'F') {
            parts.push(tube([[0, y + 0.07, zOf(gx + 0.25)], [0, y + 0.08, zOf(S.rax - 0.15)]], 0.03, 6, 0x5a5c60, STEEL));
            parts.push(part(new THREE.SphereGeometry(0.13, 8, 6), 0x3a3c40, 0, P.wr, zOf(S.rax), 0, 0, 0, [0, 0.5, 0.8, 0], 1, 1, 1.15));
        }
        // exhaust: manifold pipe, catalyst, a middle box, the back box, to the tips
        const side = (P.exhaust && P.exhaust.length ? Math.sign(P.exhaust[0]) || 1 : 1) * 0.22;
        if (front) {
            const path = [[0.12, y + 0.08, zOf(ex + 0.25)], [side, y + 0.03, zOf(ex + 0.7)], [side, y + 0.03, zOf(S.rax - 0.5)], [side * 1.2, y + 0.09, zOf(S.rax)], [side * 1.4, y + 0.04, zOf(L - 0.45)]];
            parts.push(tube(path, 0.026, 6, 0x6a5a4a, [0, 0.6, 0.7, 0]));
            parts.push(cyl(0.06, 0.3, 0x7a6a58, side, y + 0.03, zOf(ex + 1.0), [0, 0.5, 0.8, 0], 8, Math.PI / 2));
            parts.push(cyl(0.075, 0.45, 0x5a5c60, side, y + 0.03, zOf((S.fax + S.rax) / 2 + 0.3), [0, 0.5, 0.8, 0], 8, Math.PI / 2));
        }
        const bx = L - 0.42;
        parts.push(cyl(0.09, Math.min(0.7, P.W * 0.4), 0x5a5c60, 0, y + 0.06, zOf(bx), [0, 0.5, 0.8, 0], 10, 0, 0, Math.PI / 2));
        // fuel tank ahead of the rear axle
        parts.push(box(hw * 1.3, 0.1, 0.5, 0x18181a, 0, y + 0.03, zOf(S.rax - S.archR - 0.35), PLASTIC));
    }
    // subframes at each axle, anti-roll bar at the front
    for (const ax of [S.fax, S.rax]) {
        parts.push(box(hw * 1.7, 0.05, 0.1, 0x202226, 0, P.wr - 0.1, zOf(ax + 0.16), STEEL));
        parts.push(box(hw * 1.7, 0.05, 0.1, 0x202226, 0, P.wr - 0.1, zOf(ax - 0.16), STEEL));
    }
    parts.push(tube([[-hw, P.wr - 0.06, zOf(S.fax - 0.05)], [-hw * 0.8, P.wr - 0.02, zOf(S.fax - 0.28)], [hw * 0.8, P.wr - 0.02, zOf(S.fax - 0.28)], [hw, P.wr - 0.06, zOf(S.fax - 0.05)]], 0.011, 5, 0x2a2c30, STEEL));
    t.geo(merge(parts));
    void TRIM;
}
