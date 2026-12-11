// Round 28: what is under the bonnet (or the engine lid). Each car gets the engine of its real
// layout, built from simple pieces, at full detail only: seen when the bonnet is opened or torn
// off in a crash, and through the rear glass of a mid-engined car.
//
//   v8      a V8 lengthways (Camaro, Mustang, Challenger, Charger, the trucks): two banks with their rocker
//           covers, the intake between them, the throttle body, the air box, the radiator and fan
//   v6t     a twin-turbo V6 lengthways (GT-R): two turbos and the intercooler pipes
//   tv6/ti4 a V6 or a four across the bay (front-drive saloons and SUVs) under a plastic cover, the gearbox at the side
//   hybrid  as ti4 with the inverter and its orange cables (Prius)
//   mid8    a V8 ahead of the rear wheels, under the rear glass (Corvette C8)
//   flat6   a flat six behind the rear wheels (911): its fan housing and air boxes under the lid
//   ev      no engine: a carpeted front boot, the 12 V battery, the heating unit (Tesla); the motor sits at the axle
//
// The pieces go after the vertices the body's shading was baked for (the shell's tail, carao.js), so the baked
// tables still fit. They are part of the shell, so a crash folds them with the body (cage.js).
//
// A car's layout is ENGINE_OF[id], or worked out from its profile (power, drive, style, ev, engine: 'rear').

import * as THREE from 'three';
import { merge, box, cyl, part } from '../core/geom.js';
import { STEEL, PLASTIC, RUBBER, CHROME, GLOSSBLK, CLOTH, LAMPK, code, tube, Bucket } from './carkit.js';

export const ENGINE_OF = {
    muscle: 'v8', mustang: 'v8', challenger: 'v8', charger: 'v8', policecharger: 'v8', corvette: 'mid8', p911: 'flat6', gtr: 'v6t',
    police: 'tv6', civic: 'ti4', corolla: 'ti4', saloon: 'ti4', taxi: 'ti4', accord: 'ti4', crv: 'ti4', rav4: 'ti4', prius: 'hybrid',
    highlander: 'tv6', pilot: 'tv6', traverse: 'tv6', telluride: 'tv6', santafe: 'ti4', cherokee: 'ti4', forester: 'ti4', tucson: 'ti4', sportage: 'ti4', rogue: 'ti4', equinox: 'ti4', escape: 'ti4', cx5: 'ti4',
    yukon: 'v8', wagoneer: 'v8', tundra: 'v6t', sierra: 'v8', maverick: 'ti4', sentra: 'ti4',
    explorer: 'v6l', policesuv: 'v6l', tahoe: 'v8', policetahoe: 'v8', pickup: 'v8', f250: 'v8', silverado: 'v8', model3: 'ev', modely: 'ev', models: 'ev',
};
export function engineKind(P) {
    if (ENGINE_OF[P.id]) return ENGINE_OF[P.id];
    if (P.ev) return 'ev';
    if (P.engine === 'rear') return P.cls === 'super' && P.price < 60000 ? 'flat6' : 'mid8';
    const kW = P.phys ? P.phys.power / 1000 : 120, drive = P.phys ? P.phys.drive : 'F';
    if (kW > 250 || ((P.style === 'pickup' || P.style === 'suv') && kW > 220)) return 'v8';
    if (drive === 'F' || (drive === 'A' && kW < 220)) return kW > 170 ? 'tv6' : 'ti4';
    return kW > 170 ? 'v6l' : 'i4l';
}

// colours and finishes
const ALU = 0x8d9095, IRON = 0x3c3e42, BLACK = 0x141416, CAP = 0xd8c020, RES = 0xd8d4c8, HOSE = 0x0e0e10;
const METAL = [0, 0.42, 0.75, 0], CAST = [0, 0.6, 0.55, 0], FINS = [0, 0.5, 0.3, code(LAMPK.GRILLE, 0)];

export function addEngineBay(ctx) {
    const { P, S, full } = ctx;
    if (!full || P.style === 'bus' || P.style === 'truck' || P.style === 'van') return;
    const kind = engineKind(P), { xMid } = S;
    const zOf = (x) => xMid - x;
    const parts = [];
    // the bay: between the back of the face and the scuttle, the floor at the subframe, the roof under the bonnet
    const front = kind !== 'mid8' && kind !== 'flat6';
    const xa = front ? S.lipF + 0.14 : kind === 'mid8' ? S.cabEnd + 0.08 : S.rax + 0.05, xb = front ? S.cowlX - 0.1 : kind === 'mid8' ? S.rax + 0.35 : S.L - 0.32;
    const len = xb - xa, xc = (xa + xb) / 2;
    const roofAt = (x) => S.top(x) - 0.06;
    const lowY = P.wr - 0.06 + (P.style === 'pickup' || P.style === 'suv' ? 0.1 : 0);
    const topY = Math.min(roofAt(xa + len * 0.3), roofAt(xc), roofAt(xb - 0.1));
    const inner = Math.max(0.3, Math.min(S.half(xc) - 0.14, P.track / 2 - P.tw / 2 - 0.04));       // inside the wheel wells
    const H = Math.max(0.18, topY - lowY);
    // ------------------------------------------------------------ the bay itself: inner wings, strut towers, scuttle panel
    for (const s of [1, -1]) {
        parts.push(box(0.03, H * 0.75, len, 0x0c0c0e, s * (inner + 0.08), lowY + H * 0.45, zOf(xc), RUBBER));
        if (front) parts.push(cyl(0.075, 0.16, 0x1c1d20, s * (inner + 0.02), topY - 0.1, zOf(S.fax + 0.02), METAL, 10));
    }
    if (front) parts.push(box(inner * 2 + 0.1, 0.08, 0.14, 0x0e0e10, 0, topY - 0.05, zOf(xb + 0.04), PLASTIC));       // scuttle panel
    // ------------------------------------------------------------ the radiator, its fan, the slam panel (front engines)
    const radiator = () => {
        const rw = inner * 1.7, rh = Math.min(0.5, H * 0.85), rx = xa + 0.03;
        parts.push(box(rw, rh, 0.05, 0x26282b, 0, lowY + rh / 2 + 0.03, zOf(rx), FINS));
        parts.push(box(rw + 0.06, 0.04, 0.06, BLACK, 0, lowY + rh + 0.05, zOf(rx), PLASTIC));                            // slam panel
        parts.push(cyl(Math.min(0.2, rh * 0.42), 0.06, BLACK, 0, lowY + rh / 2 + 0.03, zOf(rx + 0.07), PLASTIC, 14, Math.PI / 2));   // fan shroud
        parts.push(tube([[inner * 0.5, lowY + rh * 0.8, zOf(rx + 0.04)], [inner * 0.35, lowY + rh * 0.85, zOf(rx + 0.25)], [0.1, topY - 0.16, zOf(rx + 0.38)]], 0.022, 6, HOSE, RUBBER));
        parts.push(cyl(0.025, 0.02, CAP, inner * 0.6, lowY + rh + 0.075, zOf(rx + 0.02), PLASTIC, 8));                  // the cap
    };
    // ------------------------------------------------------------ the things round every engine bay
    const ancillaries = (side) => {
        // battery by the scuttle on one side, brake fluid and washer bottle by the other
        const bx = xb - 0.22, s = side;
        parts.push(box(0.18, 0.18, 0.26, 0x18191b, s * (inner - 0.13), lowY + H * 0.55, zOf(bx), PLASTIC));
        parts.push(box(0.03, 0.02, 0.03, 0xc01818, s * (inner - 0.08), lowY + H * 0.55 + 0.1, zOf(bx - 0.09), PLASTIC));
        parts.push(box(0.03, 0.02, 0.03, BLACK, s * (inner - 0.18), lowY + H * 0.55 + 0.1, zOf(bx - 0.09), PLASTIC));
        parts.push(cyl(0.05, 0.12, RES, -s * (inner - 0.15), topY - 0.13, zOf(xb - 0.12), PLASTIC, 10));                // brake fluid
        parts.push(cyl(0.02, 0.02, CAP, -s * (inner - 0.15), topY - 0.06, zOf(xb - 0.12), PLASTIC, 8));
        parts.push(box(0.14, 0.14, 0.16, RES, -s * (inner - 0.1), topY - 0.16, zOf(xa + len * 0.3), PLASTIC));           // coolant
        parts.push(cyl(0.03, 0.02, CAP, -s * (inner - 0.1), topY - 0.08, zOf(xa + len * 0.3), PLASTIC, 8));
        parts.push(box(0.16, 0.1, 0.12, BLACK, s * (inner - 0.12), topY - 0.13, zOf(xa + len * 0.35), PLASTIC));        // fuse box
    };
    // ------------------------------------------------------------ a V engine lengthways
    const vee = (cx, l, w, turbos) => {
        const by = lowY + H * 0.28, bh = H * 0.42;
        parts.push(box(w * 0.7, bh, l, IRON, 0, by, zOf(cx), CAST));                                   // block
        for (const s of [1, -1]) {
            parts.push(box(w * 0.32, 0.07, l * 0.92, ALU, s * w * 0.33, by + bh * 0.55, zOf(cx), METAL, 0, 0, s * 0.55));     // heads
            parts.push(box(w * 0.26, 0.06, l * 0.86, BLACK, s * w * 0.36, by + bh * 0.62 + 0.04, zOf(cx), GLOSSBLK, 0, 0, s * 0.55));   // rocker covers
            for (let i = 0; i < 4; i++) parts.push(cyl(0.016, 0.05, 0x101012, s * w * 0.36, by + bh * 0.62 + 0.08, zOf(cx - l * 0.36 + i * l * 0.24), RUBBER, 6));   // coil packs
            // exhaust manifolds down the outside
            parts.push(tube([[s * w * 0.48, by + 0.02, zOf(cx - l * 0.35)], [s * w * 0.52, by - 0.03, zOf(cx)], [s * w * 0.5, by - 0.08, zOf(cx + l * 0.45)]], 0.026, 6, 0x6b5a4a, METAL));
        }
        const iy = Math.min(topY - 0.07, by + bh * 0.7 + 0.08);
        parts.push(box(w * 0.36, 0.11, l * 0.85, turbos ? ALU : BLACK, 0, iy, zOf(cx), turbos ? METAL : GLOSSBLK));         // intake manifold
        parts.push(box(w * 0.22, 0.012, l * 0.5, 0x2a2c30, 0, iy + 0.06, zOf(cx), CHROME));                                  // the maker's plate on it
        parts.push(cyl(0.05, 0.08, ALU, 0, iy, zOf(cx - l / 2 - 0.04), METAL, 12, Math.PI / 2));                             // throttle body
        // air box at the front corner and its pipe
        const ax = Math.max(xa + 0.2, cx - l / 2 - 0.25);
        parts.push(box(0.26, 0.14, 0.3, BLACK, inner * 0.62, iy - 0.02, zOf(ax), PLASTIC));
        parts.push(tube([[inner * 0.5, iy, zOf(ax + 0.12)], [inner * 0.25, iy + 0.01, zOf(cx - l / 2 - 0.14)], [0, iy, zOf(cx - l / 2 - 0.08)]], 0.045, 8, BLACK, RUBBER));
        if (turbos) for (const s of [1, -1]) {
            parts.push(part(new THREE.SphereGeometry(0.075, 10, 8), ALU, s * w * 0.55, by - 0.02, zOf(cx + l * 0.3), 0, 0, 0, METAL));
            parts.push(tube([[s * w * 0.55, by + 0.05, zOf(cx + l * 0.3)], [s * inner * 0.8, iy - 0.05, zOf(cx)], [s * inner * 0.7, lowY + 0.15, zOf(xa + 0.1)]], 0.035, 8, ALU, METAL));
        }
        // belts and pulleys at the front
        for (const [lx, ly, r] of [[0, by - bh * 0.25, 0.08], [0.12, by + bh * 0.2, 0.05], [-0.13, by + bh * 0.15, 0.055]]) parts.push(cyl(r, 0.03, 0x2a2b2e, lx, ly, zOf(cx - l / 2 - 0.02), METAL, 12, Math.PI / 2));
    };
    // ------------------------------------------------------------ an engine across the bay under a plastic cover
    const across = (cx, w, six, hybrid) => {
        const by = lowY + H * 0.32, bh = H * 0.48, l = 0.32;
        parts.push(box(w, bh, l, IRON, -0.08, by, zOf(cx), CAST));
        parts.push(box(w * 0.95, 0.08, l * 0.85, ALU, -0.08, by + bh / 2 + 0.03, zOf(cx + 0.02), METAL));       // head
        const cy = Math.min(topY - 0.05, by + bh / 2 + 0.1);
        parts.push(part(new THREE.BoxGeometry(1, 1, 1, 2, 1, 2), BLACK, -0.08, cy, zOf(cx), 0.08, 0, 0, GLOSSBLK, w * 0.92, 0.06, l * 0.95));   // the cover
        parts.push(box(w * 0.3, 0.01, l * 0.3, 0x3a3c40, -0.08, cy + 0.033, zOf(cx), CHROME, 0.08));             // its badge
        parts.push(cyl(0.12, 0.3, 0x44464a, -0.08 - w / 2 - 0.14, by - 0.02, zOf(cx + 0.02), CAST, 12, 0, 0, Math.PI / 2));   // the gearbox
        parts.push(box(0.24, 0.13, 0.28, BLACK, inner * 0.55, cy - 0.02, zOf(cx - 0.32), PLASTIC));                // air box
        parts.push(tube([[inner * 0.45, cy - 0.02, zOf(cx - 0.18)], [0.2, cy - 0.03, zOf(cx - 0.12)]], 0.04, 8, BLACK, RUBBER));
        if (six) parts.push(box(w * 0.85, 0.05, 0.08, ALU, -0.08, by + bh / 2 + 0.02, zOf(cx + l / 2 + 0.03), METAL));    // the rear bank
        if (hybrid) {
            parts.push(box(0.42, 0.16, 0.3, 0x2a2c30, inner * 0.35, cy - 0.01, zOf(cx + 0.3), METAL));              // inverter
            for (let i = 0; i < 3; i++) parts.push(tube([[inner * 0.2 + i * 0.03, cy - 0.06, zOf(cx + 0.18)], [0.05 + i * 0.03, by + 0.05, zOf(cx + 0.1)], [-0.1 + i * 0.03, by - 0.05, zOf(cx)]], 0.012, 6, 0xe86a10, RUBBER));
        }
        // the exhaust manifold at the back of the block, the belt end
        parts.push(box(w * 0.7, 0.07, 0.06, 0x6b5a4a, -0.08, by + 0.02, zOf(cx + l / 2 + 0.04), METAL));
        parts.push(cyl(0.07, 0.03, 0x2a2b2e, -0.08 + w / 2 + 0.02, by, zOf(cx), METAL, 12, 0, 0, Math.PI / 2));
    };
    // ------------------------------------------------------------ the layouts
    if (kind === 'ev') {
        // a carpeted front boot, the heating unit and the 12 V battery behind it
        const fx = xa + 0.05, fl = len * 0.62;
        parts.push(box(inner * 1.7, 0.02, fl, 0x111113, 0, lowY + 0.06, zOf(fx + fl / 2), CLOTH));
        for (const s of [1, -1]) parts.push(box(0.02, H * 0.6, fl, 0x111113, s * inner * 0.85, lowY + H * 0.33, zOf(fx + fl / 2), CLOTH));
        parts.push(box(inner * 1.7, H * 0.6, 0.02, 0x111113, 0, lowY + H * 0.33, zOf(fx), CLOTH));
        parts.push(box(inner * 1.7, H * 0.6, 0.02, 0x111113, 0, lowY + H * 0.33, zOf(fx + fl), CLOTH));
        parts.push(box(inner * 1.8, 0.1, len * 0.3, 0x1a1b1d, 0, topY - 0.1, zOf(xb - len * 0.15), PLASTIC));      // the cover behind the boot
        parts.push(box(0.2, 0.15, 0.14, 0x18191b, inner * 0.55, topY - 0.17, zOf(xb - 0.12), PLASTIC));
        radiator();
    } else if (kind === 'mid8') {
        // ahead of the rear wheels under the glass: the V8 with its red-and-black covers, the intakes either side
        vee(xc, Math.min(0.66, len * 0.8), Math.min(0.62, inner * 1.3), false);
        for (const s of [1, -1]) parts.push(box(0.08, 0.06, len * 0.7, 0xa01010, s * 0.2, lowY + H * 0.62, zOf(xc), GLOSSBLK, 0, 0, s * 0.5));
        parts.push(box(inner * 2, 0.02, len, 0x0c0c0e, 0, lowY + 0.02, zOf(xc), RUBBER));
    } else if (kind === 'flat6') {
        // behind the rear axle: the flat six, the fan housing on top, an air box each side
        const by = lowY + H * 0.3;
        parts.push(box(0.75, 0.28, 0.5, IRON, 0, by, zOf(xc), CAST));
        for (const s of [1, -1]) parts.push(box(0.12, 0.2, 0.46, ALU, s * 0.42, by, zOf(xc), METAL));
        parts.push(cyl(0.17, 0.12, BLACK, 0, by + 0.22, zOf(xc - 0.05), GLOSSBLK, 18, 0.1));
        for (const s of [1, -1]) parts.push(box(0.22, 0.1, 0.26, BLACK, s * 0.32, by + 0.2, zOf(xc + 0.12), PLASTIC));
        parts.push(box(0.5, 0.02, 0.3, 0x0a0a0c, 0, by + 0.27, zOf(xc + 0.2), FINS));
    } else {
        radiator();
        if (kind === 'v8') vee(xc + 0.08, Math.min(0.62, len * 0.55), Math.min(0.62, inner * 1.3), false);
        else if (kind === 'v6t') vee(xc + 0.08, Math.min(0.55, len * 0.5), Math.min(0.58, inner * 1.25), true);
        else if (kind === 'v6l' || kind === 'i4l') vee(xc + 0.06, Math.min(0.5, len * 0.48), Math.min(0.5, inner * 1.15), false);
        else across(xc + 0.02, Math.min(kind === 'tv6' ? 0.62 : 0.52, inner * 1.3), kind === 'tv6', kind === 'hybrid');
        ancillaries(1);
    }
    const sb = ctx.bk('shell');
    (sb.tail || (sb.tail = new Bucket(ctx.warp))).geo(merge(parts));
    ctx.engineKind = kind; ctx.points.engineKind = kind;
}
