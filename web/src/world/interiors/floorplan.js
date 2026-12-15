// What is on a storey: the rooms, the partition walls with their doorways, the
// furniture and the people, all from the building's record and a seed, so the same
// building is always furnished the same way. Nothing here knows where a building
// stands: the use of a storey follows from the building's class (layout.js), who has
// its shop front, and how big the floor is.
//
// planStorey(B, s, density) -> {
//   use, rooms: [{ x0, z0, x1, z1, role }], walls: [{ x0, z0, x1, z1 }],
//   items: [{ t, x, y, z, rot, tint, use, ... }], people: [{ x, z, yaw, pose, role, y }],
//   floorCol, wallCol }
// An item's front looks along (sin rot, cos rot).

import { Rng } from '../../core/rng.js';
import { PROPS } from './props.js';
import { WALL_T } from './layout.js';
import { CHAINS } from '../../data/chains.js';
import { MINI } from '../../core/edition.js';     // (round 28: what kind of shop a chain's building is)
import { F as PF } from '../../game/prices.js';
// (round 31) cash in tills, safes and on tables: the old amounts x the reward factor (2026 dollars, prices.js);
// the random draws are the same, so every building holds what it held, only in today's money
const CASH = (v) => Math.round(v * PF.reward);

const TINTS = [0x8a3b32, 0x2f5f8a, 0x3c7a4a, 0xb8862a, 0x6a4a8a, 0x4a4e58, 0xb86a3a, 0x2a7a7a, 0x9a9488, 0x7a2a4a];
const FLOORS = { wood: 0x9a7248, tile: 0xb9b4a8, carpet: 0x5a6672, concrete: 0x7c7a76, lino: 0xa8b0a4, dark: 0x4a3626, marble: 0xcfc8ba, plank: 0x7a5a3a };
const HALF = Math.PI / 2;

// What a storey is used for.
export function usageOf(B, s) {
    const sp = B.special ? B.special.kind : null;
    const cls = B.cls;
    if (s === 0) {
        if (sp) return sp;
        if (B.storeys[0].shop) return B.tenant || 'shop';
        if (cls === 'house' || cls === 'cabin') return 'home';
        if (cls === 'flats') return 'flat';
        if (cls === 'hotel') return 'lobby';
        if (cls === 'mall') return 'shop';
        if (cls === 'offices') return 'office';
        return cls;                      // warehouse, factory, hangar, barn, silo, parking, petrol
    }
    if (sp === 'hospital') return 'ward';
    if (sp === 'police') return s === 1 ? 'cells' : 'office';
    if (cls === 'house' || cls === 'cabin') return 'homeup';
    if (cls === 'flats') return 'flat';
    if (cls === 'hotel') return 'hotelrooms';
    if (cls === 'parking') return 'parking';
    return 'office';
}

const overlap = (a, b, pad = 0) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;

class Fit {
    constructor(rng, y, ceil, density) { this.rng = rng; this.y = y; this.ceil = ceil; this.density = density; this.blocked = []; this.items = []; this.people = []; }
    block(x0, z0, x1, z1) { this.blocked.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
    free(r, pad = 0.04) { for (const b of this.blocked) if (overlap(r, b, pad)) return false; return true; }
    opt(p) { return this.rng.next() < p * this.density; }
    tint() { return this.rng.pick(TINTS); }
    rectOf(type, x, z, rot) {
        const [w, d] = PROPS[type].size;
        const q = Math.abs(Math.sin(rot)) > 0.5;
        const hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
        return [x - hw, z - hd, x + hw, z + hd];
    }
    // put a thing at a place if nothing is in the way
    at(type, x, z, rot = 0, o = {}) {
        const r = this.rectOf(type, x, z, rot);
        const room = o.room;
        if (room && (r[0] < room.x0 - 0.01 || r[2] > room.x1 + 0.01 || r[1] < room.z0 - 0.01 || r[3] > room.z1 + 0.01)) return null;
        if (!o.force && !this.free(r, o.pad ?? 0.04)) return null;
        const it = { t: type, x, y: o.y ?? this.y, z, rot, tint: o.tint, use: o.use || null, solid: !!PROPS[type].solid && o.solid !== false, rect: r, h: PROPS[type].size[2] };
        if (o.data) Object.assign(it, o.data);
        this.items.push(it);
        if (!o.ghost) this.blocked.push(o.clear ? this.grow(r, rot, o.clear) : r);
        return it;
    }
    // the rectangle with room left in front of the thing
    grow(r, rot, c) {
        const fx = Math.sin(rot), fz = Math.cos(rot);
        return [r[0] + Math.min(0, fx * c), r[1] + Math.min(0, fz * c), r[2] + Math.max(0, fx * c), r[3] + Math.max(0, fz * c)];
    }
    // against a wall of the room, its back to the wall; sides: 0 north (z0), 1 east (x1), 2 south (z1), 3 west (x0)
    wall(room, type, o = {}) {
        const [w, d] = PROPS[type].size;
        const sides = o.sides || [0, 1, 2, 3];
        for (let tries = 0; tries < (o.tries || 14); tries++) {
            const side = sides[Math.floor(this.rng.next() * sides.length) % sides.length];
            const len = side === 0 || side === 2 ? room.x1 - room.x0 : room.z1 - room.z0;
            if (len < w + 0.2) continue;
            const t = o.t !== undefined && tries === 0 ? o.t : this.rng.next();
            const along = 0.1 + w / 2 + t * (len - w - 0.2);
            const g = (o.gap ?? 0.03) + d / 2;
            let x, z, rot;
            if (side === 0) { x = room.x0 + along; z = room.z0 + g; rot = 0; } else if (side === 2) { x = room.x0 + along; z = room.z1 - g; rot = Math.PI; } else if (side === 3) { x = room.x0 + g; z = room.z0 + along; rot = HALF; } else { x = room.x1 - g; z = room.z0 + along; rot = -HALF; }
            const it = this.at(type, x, z, rot, { ...o, room });
            if (it) { it.side = side; return it; }
        }
        return null;
    }
    // a row of things along one wall, touching
    row(room, types, side, o = {}) {
        let total = 0;
        for (const t of types) total += PROPS[t].size[0] + 0.02;
        const len = side === 0 || side === 2 ? room.x1 - room.x0 : room.z1 - room.z0;
        if (len < total + 0.3) return [];
        let a = 0.15 + this.rng.next() * (len - total - 0.3);
        const out = [];
        for (const t of types) {
            const [w, d] = PROPS[t].size;
            const g = 0.03 + d / 2, along = a + w / 2;
            let x, z, rot;
            if (side === 0) { x = room.x0 + along; z = room.z0 + g; rot = 0; } else if (side === 2) { x = room.x1 - along; z = room.z1 - g; rot = Math.PI; } else if (side === 3) { x = room.x0 + g; z = room.z1 - along; rot = HALF; } else { x = room.x1 - g; z = room.z0 + along; rot = -HALF; }
            const it = this.at(t, x, z, rot, { ...(o[t] || {}), room, clear: 0.6 });
            if (it) out.push(it);
            a += w + 0.02;
        }
        return out;
    }
    // a seat in front of a thing (a chair at a desk), facing it
    seat(type, it, dist, o = {}) {
        const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
        return this.at(type, it.x + fx * dist + (o.side || 0) * fz, it.z + fz * dist - (o.side || 0) * fx, it.rot + Math.PI, { use: 'sit', tint: o.tint ?? 0x3a3f48, room: o.room, pad: -0.2, ...o });
    }
    person(x, z, yaw, pose, role, y, extra) { this.people.push({ x, z, yaw, pose, role, y: y ?? this.y, ...(extra || {}) }); }
    // (round 31, hd look) the detail that makes a shop read as a real one, added after everything a room had before (so
    // nothing that stood there moves): a ceiling of lit panels, a mat inside each way in, the brand's lit sign on a wall,
    // a lit price board on the wall behind a counter. The Mini edition gets the sign and the board only (two draws).
    ceilGrid(room) {
        if (MINI) return;
        const nx = Math.max(1, Math.floor((room.x1 - room.x0) / 2.4)), nz = Math.max(1, Math.floor((room.z1 - room.z0) / 2.4));
        const ox = (room.x0 + room.x1) / 2 - (nx - 1) * 1.2, oz = (room.z0 + room.z1) / 2 - (nz - 1) * 1.2;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.items.push({ t: 'ceilpanel', x: ox + i * 2.4, y: this.ceil, z: oz + j * 2.4, rot: 0, rect: [0, 0, 0, 0], h: 0 });
    }
    doorMats(room, tint) {
        if (MINI) return;
        for (const d of this.doors || []) {
            const x = d.x - d.nx * 0.75, z = d.z - d.nz * 0.75;
            if (x < room.x0 || x > room.x1 || z < room.z0 || z > room.z1) continue;
            this.at('floormat', x, z, Math.atan2(d.nx, d.nz), { room, tint: tint ?? 0x051a53, force: true, ghost: true });
        }
    }
    // which wall of a room a door is in (the side numbers of wall() above), or -1
    doorSide(room) {
        for (const d of this.doors || []) {
            if (d.nz < -0.5 && Math.abs(d.z - room.z0) < 0.6) return 0;
            if (d.nz > 0.5 && Math.abs(d.z - room.z1) < 0.6) return 2;
            if (d.nx < -0.5 && Math.abs(d.x - room.x0) < 0.6) return 3;
            if (d.nx > 0.5 && Math.abs(d.x - room.x1) < 0.6) return 1;
        }
        return -1;
    }
    // the walls of a shop dressed all round: skirting, a band in its colour, a chrome line (not where a door is: a band is
    // left out where it would cross one)
    wallBands(room, tint) {
        if (MINI) return;
        const L = [room.x1 - room.x0, room.z1 - room.z0];
        for (const side of [0, 1, 2, 3]) {
            const len = side === 0 || side === 2 ? L[0] : L[1], n = Math.floor(len / 3.0), o = (len - n * 3.0) / 2;
            for (let i = 0; i < n; i++) {
                const a = o + 1.5 + i * 3.0;
                let x, z, rot;
                if (side === 0) { x = room.x0 + a; z = room.z0 + 0.03; rot = 0; } else if (side === 2) { x = room.x0 + a; z = room.z1 - 0.03; rot = Math.PI; } else if (side === 3) { x = room.x0 + 0.03; z = room.z0 + a; rot = HALF; } else { x = room.x1 - 0.03; z = room.z0 + a; rot = -HALF; }
                let door = false;
                for (const d of this.doors || []) if (Math.abs(d.x - x) < 2.6 && Math.abs(d.z - z) < 2.6) { door = true; break; }
                if (!door) this.items.push({ t: 'wallband', x, y: this.y, z, rot, tint, rect: [x, z, x, z], h: 0 });
            }
        }
    }
    brandSign(room, tint, sides) { return this.wall(room, 'wallsign', { tint, clear: 0.0, gap: 0.0, ghost: true, sides }); }
    // a lit price board on the wall behind a counter (a counter stands `gap` from its wall, its keeper between)
    priceBoard(cnt, tint, gap = 1.0) {
        if (!cnt) return null;
        const fx = Math.sin(cnt.rot), fz = Math.cos(cnt.rot), back = gap + PROPS[cnt.t].size[1] / 2 - 0.06;
        return this.at('priceboard', cnt.x - fx * back, cnt.z - fz * back, cnt.rot, { tint, force: true, ghost: true });
    }
    lamp(room, type = 'lamp') {
        const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2;
        if (type === 'lamp') { this.items.push({ t: 'lamp', x: cx, y: this.ceil, z: cz, rot: 0 }); return; }
        const nx = Math.max(1, Math.round((room.x1 - room.x0) / (7 / Math.max(0.5, this.density)))), nz = Math.max(1, Math.round((room.z1 - room.z0) / (5 / Math.max(0.5, this.density))));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.items.push({ t: 'striplamp', x: room.x0 + (i + 0.5) * (room.x1 - room.x0) / nx, y: this.ceil, z: room.z0 + (j + 0.5) * (room.z1 - room.z0) / nz, rot: 0 });
    }
}

// ------------------------------------------------------------------ rooms
function bsp(rect, target, minSide, rng, snapX, snapZ, walls, leaves, depth = 0) {
    const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    const area = w * d;
    const canX = w >= minSide * 2, canZ = d >= minSide * 2;
    if (depth > 9 || area <= target * (0.75 + rng.next() * 0.7) || (!canX && !canZ)) { leaves.push(rect); return; }
    const alongX = canX && (!canZ || w > d * (0.85 + rng.next() * 0.3));
    const lo = alongX ? rect.x0 : rect.z0, len = alongX ? w : d;
    let at = lo + len * (0.38 + rng.next() * 0.24);
    const snaps = alongX ? snapX : snapZ;
    let bs = 1.1, sn = at;
    for (const v of snaps) if (Math.abs(v - at) < bs && v - lo >= minSide && lo + len - v >= minSide) { bs = Math.abs(v - at); sn = v; }
    at = sn;
    const a = alongX ? { x0: rect.x0, x1: at, z0: rect.z0, z1: rect.z1 } : { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: at };
    const b = alongX ? { x0: at, x1: rect.x1, z0: rect.z0, z1: rect.z1 } : { x0: rect.x0, x1: rect.x1, z0: at, z1: rect.z1 };
    walls.push(alongX ? { x0: at, z0: rect.z0, x1: at, z1: rect.z1 } : { x0: rect.x0, z0: at, x1: rect.x1, z1: at });
    bsp(a, target, minSide, rng, snapX, snapZ, walls, leaves, depth + 1);
    bsp(b, target, minSide, rng, snapX, snapZ, walls, leaves, depth + 1);
}

// Cut a doorway into each partition and take away what lies inside the stair core.
function finishWalls(raw, keepOut, rng, F, gaps, gapW = 1.0) {
    const out = [];
    for (const w of raw) {
        const horiz = Math.abs(w.z1 - w.z0) < 1e-6;
        const lo = horiz ? Math.min(w.x0, w.x1) : Math.min(w.z0, w.z1), hi = horiz ? Math.max(w.x0, w.x1) : Math.max(w.z0, w.z1);
        const c = horiz ? w.z0 : w.x0;
        // the stretches of the wall outside the kept-clear rectangles
        let segs = [[lo, hi]];
        for (const k of keepOut) {
            const k0 = horiz ? k[0] : k[1], k1 = horiz ? k[2] : k[3], c0 = horiz ? k[1] : k[0], c1 = horiz ? k[3] : k[2];
            if (c < c0 - 0.05 || c > c1 + 0.05) continue;
            const next = [];
            for (const [a, b] of segs) {
                if (k1 <= a || k0 >= b) { next.push([a, b]); continue; }
                if (k0 - a > 0.25) next.push([a, k0]);
                if (b - k1 > 0.25) next.push([k1, b]);
            }
            segs = next;
        }
        if (!segs.length) continue;
        // the doorway goes into the longest stretch (a wall a gap already crosses needs none)
        const whole = segs.length === 1 && segs[0][0] === lo && segs[0][1] === hi;
        if (whole || w.needGap) {
            let li = 0;
            for (let i = 1; i < segs.length; i++) if (segs[i][1] - segs[i][0] > segs[li][1] - segs[li][0]) li = i;
            const [a, b] = segs[li];
            if (b - a > gapW + 0.5) {
                const g0 = a + 0.25 + rng.next() * (b - a - gapW - 0.5);
                segs.splice(li, 1, [a, g0], [g0 + gapW, b]);
                const gm = g0 + gapW / 2;
                if (horiz) F.block(gm - 0.7, c - 1.1, gm + 0.7, c + 1.1); else F.block(c - 1.1, gm - 0.7, c + 1.1, gm + 0.7);
                w.gap = horiz ? { x: gm, z: c, horiz, w: gapW, vault: !!w.vault } : { x: c, z: gm, horiz, w: gapW, vault: !!w.vault };
                gaps.push(w.gap);
            }
        }
        for (const [a, b] of segs) if (b - a > 0.05) out.push(horiz ? { x0: a, z0: c, x1: b, z1: c } : { x0: c, z0: a, x1: c, z1: b });
    }
    return out;
}

// ------------------------------------------------------------------ furniture by room
const R = {
    living(F, r) {
        const sofa = F.wall(r, 'sofa', { tint: F.tint(), use: 'sit', clear: 1.3 });
        if (sofa) {
            const fx = Math.sin(sofa.rot), fz = Math.cos(sofa.rot);
            F.at('coffee', sofa.x + fx * 1.15, sofa.z + fz * 1.15, sofa.rot, { room: r, pad: -0.5 });
            if (F.opt(0.8)) F.at('rug', sofa.x + fx * 1.2, sofa.z + fz * 1.2, sofa.rot, { room: r, tint: F.tint(), ghost: true, force: true, y: F.y + 0.014 });
            F.wall(r, 'tv', { sides: [(sofa.side + 2) % 4], use: 'tv', t: 0.5, clear: 0.5 }) || F.wall(r, 'tv', { use: 'tv', clear: 0.5 });
        }
        if (F.opt(0.8)) F.wall(r, 'bookshelf', { clear: 0.5 });
        if (F.opt(0.6)) F.wall(r, 'armchair', { tint: F.tint(), use: 'sit', clear: 0.6 });
        if (F.opt(0.6)) F.wall(r, 'plant');
        F.lamp(r);
        if (sofa && F.rng.next() < 0.55) F.person(sofa.x + Math.cos(sofa.rot) * 0.45, sofa.z - Math.sin(sofa.rot) * 0.45, sofa.rot, 'sit', 'resident', F.y + 0.47);
    },
    kitchen(F, r) {
        const side = F.rng.int(0, 3);
        const row = F.row(r, ['fridge', 'counter', 'stove', 'sink', 'counter2'], side, { fridge: { use: 'fridge' }, counter: { use: 'cupboard' }, counter2: { use: 'cupboard' } });
        if (!row.length) { F.wall(r, 'fridge', { use: 'fridge', clear: 0.7 }); F.wall(r, 'sink', { clear: 0.6 }); F.wall(r, 'stove', { clear: 0.6 }); }
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        const tb = F.at('table', cx, cz, 0, { room: r }) || F.at('round', cx, cz, 0, { room: r });
        if (tb) for (const [dx, dz, rot] of [[0, 0.75, Math.PI], [0, -0.75, 0], [0.95, 0, -HALF], [-0.95, 0, HALF]]) if (F.opt(0.9)) F.at('chair', tb.x + dx, tb.z + dz, rot, { room: r, use: 'sit', tint: 0x8a6238, pad: -0.3 });
        F.lamp(r);
        if (F.rng.next() < 0.35 && row.length) { const s = row[row.length - 1]; F.person(s.x + Math.sin(s.rot) * 0.75, s.z + Math.cos(s.rot) * 0.75, s.rot + Math.PI, 'stand', 'resident'); }
    },
    bedroom(F, r, o = {}) {
        const bed = F.wall(r, o.single ? 'single' : 'bed', { tint: F.tint(), use: 'sleep', clear: 0.5, gap: 0.0, data: { rented: !!o.hotel } });
        F.wall(r, 'wardrobe', { use: 'wardrobe', clear: 0.7 });
        if (F.opt(0.6)) { const d = F.wall(r, 'desk', { clear: 0.9 }); if (d) F.seat('chair', d, 0.62, { room: r }); }
        if (o.hotel) F.wall(r, 'tv', { use: 'tv', clear: 0.4 });
        if (F.opt(0.4)) F.wall(r, 'plant');
        if (bed && F.opt(0.5)) F.at('rug', bed.x + Math.sin(bed.rot) * 1.5, bed.z + Math.cos(bed.rot) * 1.5, bed.rot, { room: r, tint: F.tint(), ghost: true, force: true, y: F.y + 0.014 });
        F.lamp(r);
    },
    bath(F, r) {
        F.wall(r, 'toilet', { use: 'sit', clear: 0.5 }); F.wall(r, 'basin', { clear: 0.5, use: 'basin' }); F.wall(r, 'bath', { use: 'bath' });      // (round 30: a sink with a mirror to shave at, a bath with a shower: game/body.js)
        F.lamp(r);
    },
    openoffice(F, r) {
        // desks in facing pairs, a chair at each
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        const nx = Math.floor((w - 1.2) / 2.2), nz = Math.floor((d - 1.6) / 3.3);
        let k = 0;
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            if (!F.opt(0.92)) continue;
            const x = r.x0 + 0.6 + (i + 0.5) * (w - 1.2) / nx, z = r.z0 + 0.8 + (j + 0.5) * (d - 1.6) / nz;
            for (const sgn of [-1, 1]) {
                const dk = F.at('desk', x, z + sgn * 0.4, sgn > 0 ? 0 : Math.PI, { room: r, pad: -0.02 });
                if (!dk) continue;
                const ch = F.seat('officechair', dk, 0.7, { room: r });
                if (ch && (k++ % 3 === 0)) F.person(ch.x, ch.z, ch.rot, 'sit', 'worker', F.y + 0.48, { type: k % 2 });
            }
        }
        for (let i = 0; i < 3; i++) if (F.opt(0.7)) F.wall(r, 'cabinet', { use: 'cabinet', clear: 0.6 });
        if (F.opt(0.7)) F.wall(r, 'plant');
        if (F.opt(0.5)) F.wall(r, 'vend_coke', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    meeting(F, r) {
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, lx = r.x1 - r.x0 >= r.z1 - r.z0;
        const tb = F.at('meeting', cx, cz, lx ? 0 : HALF, { room: r });
        if (tb) for (let i = -1; i <= 1; i++) for (const sgn of [-1, 1]) {
            const x = lx ? cx + i * 0.8 : cx + sgn * 0.85, z = lx ? cz + sgn * 0.85 : cz + i * 0.8;
            F.at('officechair', x, z, lx ? (sgn > 0 ? Math.PI : 0) : (sgn > 0 ? -HALF : HALF), { room: r, use: 'sit', pad: -0.3 });
        }
        F.wall(r, 'screen', { ghost: true });
        if (F.opt(0.5)) F.wall(r, 'plant');
        F.lamp(r, 'striplamp');
    },
    manager(F, r) {
        const dk = F.wall(r, 'desk', { gap: 1.0, clear: 1.6 });
        if (dk) {
            F.at('officechair', dk.x - Math.sin(dk.rot) * 0.65, dk.z - Math.cos(dk.rot) * 0.65, dk.rot, { room: r, use: 'sit', pad: -0.3 });
            F.seat('chair', dk, 0.75, { room: r, side: -0.4 }); F.seat('chair', dk, 0.75, { room: r, side: 0.4 });
        }
        F.wall(r, 'cabinet', { use: 'cabinet', clear: 0.6 });
        if (F.rng.next() < 0.35) F.wall(r, 'safe', { use: 'safe', clear: 0.7, data: { cash: CASH(800 + F.rng.int(0, 2400)) } });
        if (F.opt(0.7)) F.wall(r, 'plant');
        if (F.opt(0.6)) F.wall(r, 'bookshelf', { clear: 0.5 });
        F.lamp(r);
    },
    kitchenette(F, r) {
        F.row(r, ['fridge', 'counter', 'sink'], F.rng.int(0, 3), { fridge: { use: 'fridge' }, counter: { use: 'cupboard' } });
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        const tb = F.at('round', cx, cz, 0, { room: r });
        if (tb) for (const [dx, dz, rot] of [[0, 0.72, Math.PI], [0, -0.72, 0]]) F.at('chair', tb.x + dx, tb.z + dz, rot, { room: r, use: 'sit', tint: 0x4a4e58, pad: -0.3 });
        F.wall(r, 'vend_pepsi', { use: 'vending', clear: 0.7 });
        F.lamp(r);
    },
    archive(F, r) {
        for (let i = 0; i < 6; i++) F.wall(r, i % 2 ? 'cabinet' : 'bookshelf', { use: i % 2 ? 'cabinet' : null, clear: 0.6 });
        F.lamp(r);
    },
    shop(F, r, o = {}) {
        // (round 28, world) a shop fitted out by its kind: convenience (and a petrol station's shop), grocery, pharmacy,
        // electronics (and phones), or a big box store; a wall of lit fridges, end caps, a coffee bar, a candy rack at
        // the till, magazines, baskets by the door, posters
        const kind = o.kind || 'convenience';
        if (!o.plain) return fitShop(F, r, o, kind);
        const cnt = F.wall(r, 'shopcounter', { tint: F.tint(), gap: 1.0, clear: 1.2, sides: o.counterSides });
        if (cnt) counterTill(F, cnt, o.buy || 'buy', 'keeper');
        // rows of shelving with aisles between
        const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d;
        const rows = Math.floor(((alongX ? d : w) - 2.6) / 2.6), per = Math.floor(((alongX ? w : d) - 3.0) / 2.5);
        for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
            if (!F.opt(0.95)) continue;
            const u = (alongX ? r.x0 : r.z0) + 1.5 + (i + 0.5) * ((alongX ? w : d) - 3.0) / per, v = (alongX ? r.z0 : r.x0) + 1.3 + (j + 0.5) * ((alongX ? d : w) - 2.6) / rows;
            F.at('gondola', alongX ? u : v, alongX ? v : u, alongX ? 0 : HALF, { room: r, tint: F.tint() });
        }
        for (let i = 0; i < 4 + rows; i++) if (F.opt(0.9)) F.wall(r, 'shelf', { tint: F.tint(), clear: 0.6 });
        F.wall(r, 'drinks', { use: 'drinks', clear: 0.8 });
        if (F.opt(0.6)) F.wall(r, 'vend_coke', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    store(F, r, o = {}) {
        if (o.safe !== false) F.wall(r, 'safe', { use: 'safe', clear: 0.7, data: { cash: CASH(1500 + F.rng.int(0, 5000)) } });
        for (let i = 0; i < 5; i++) if (F.opt(0.9)) F.wall(r, i % 2 ? 'crates' : 'shelf', { tint: F.tint(), clear: 0.5 });
        F.lamp(r);
    },
    dining(F, r, o = {}) {
        const rc = F.wall(r, 'bar', { gap: 1.0, clear: 1.1 });
        if (rc) counterTill(F, rc, 'food', 'keeper');
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        const nx = Math.floor((w - 1.5) / 2.6), nz = Math.floor((d - 1.5) / 2.6);
        let k = 0;
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            if (!F.opt(0.9)) continue;
            const x = r.x0 + 0.75 + (i + 0.5) * (w - 1.5) / nx, z = r.z0 + 0.75 + (j + 0.5) * (d - 1.5) / nz;
            const tb = F.at((i + j) % 2 ? 'round' : 'table', x, z, 0, { room: r, pad: 0.5 });
            if (!tb) continue;
            for (const [dx, dz, rot] of [[0, 0.75, Math.PI], [0, -0.75, 0]]) {
                const ch = F.at('chair', x + dx, z + dz, rot, { room: r, use: 'sit', tint: 0x7a3b2a, pad: -0.4 });
                if (ch && (k++ % 5 === 1)) F.person(ch.x, ch.z, ch.rot, 'sit', 'guest', F.y + 0.46);
            }
        }
        for (let i = 0; i < 2; i++) if (F.opt(0.7)) F.wall(r, 'plant');
        // (round 28, world) a cafe or a diner as one: a lit menu board, a glass case of pastries by the counter, a coffee
        // bar, booths along a wall, posters, plants, warm pendant lamps over the tables
        if (!o.plain) {
            F.wall(r, 'menuboard', { tint: o.band ?? F.tint(), clear: 0, gap: 0.0, ghost: true });
            if (rc) { const fx = Math.sin(rc.rot), fz = Math.cos(rc.rot); for (const sd of [1, -1]) if (F.at('pastrycase', rc.x + fz * 1.95 * sd, rc.z - fx * 1.95 * sd, rc.rot, { room: r })) break; }
            if (F.opt(0.8)) F.wall(r, 'coffeebar', { tint: o.band ?? F.tint(), clear: 0.9 });
            for (let i = 0; i < 2; i++) if (F.opt(0.6)) F.wall(r, 'booth', { tint: o.seat ?? 0x7a3b2a, clear: 0.2 });
            for (let i = 0; i < 3; i++) if (F.opt(0.8)) F.wall(r, 'poster', { tint: F.tint(), clear: 0.1, gap: 0.0, ghost: true });
            for (let i = 0; i < 2; i++) if (F.opt(0.7)) F.wall(r, 'plant');
            for (const it of F.items) if ((it.t === 'table' || it.t === 'round') && it.x >= r.x0 && it.x <= r.x1 && it.z >= r.z0 && it.z <= r.z1) F.items.push({ t: 'pendant', x: it.x, y: F.ceil, z: it.z, rot: 0, tint: o.lampTint ?? 0x1f4a3a });
            // (round 31) a drinks fountain beside the counter, the brand's lit sign, a mat at the door
            if (rc && !MINI) { const fx = Math.sin(rc.rot), fz = Math.cos(rc.rot); for (const sd of [-1, 1]) if (F.at('sodafountain', rc.x + fz * 2.1 * sd - fx * 0.4, rc.z - fx * 2.1 * sd - fz * 0.4, rc.rot, { room: r })) break; }
            F.brandSign(r, o.band ?? F.tint());
            F.doorMats(r, o.band);
        }
        F.lamp(r, 'striplamp');
    },
    galley(F, r) {
        F.row(r, ['stove', 'stove', 'counter', 'sink', 'fridge', 'fridge'], F.rng.int(0, 3), { fridge: { use: 'fridge' }, counter: { use: 'cupboard' } });
        F.wall(r, 'shelf', { clear: 0.5 }); F.wall(r, 'crates', { clear: 0.4 });
        F.lamp(r, 'striplamp');
    },
    bar(F, r) {
        const back = F.wall(r, 'bottles', { clear: 2.2 });
        if (back) {
            const fx = Math.sin(back.rot), fz = Math.cos(back.rot);
            const b = F.at('bar', back.x + fx * 1.45, back.z + fz * 1.45, back.rot, { room: r, force: true });
            if (b) {
                b.use = 'drink';
                F.items.push({ t: 'till', x: b.x - fz * 0.8, y: F.y + 1.12, z: b.z + fx * 0.8, rot: back.rot + Math.PI, use: 'till', cash: CASH(150 + F.rng.int(0, 500)) });
                F.person(back.x + fx * 0.72, back.z + fz * 0.72, back.rot, 'stand', 'keeper');
                for (let i = -1; i <= 1; i++) F.at('stool', b.x + fx * 0.72 + fz * i * 0.75, b.z + fz * 0.72 - fx * i * 0.75, back.rot + Math.PI, { room: r, use: 'sit', tint: 0x7a2a2a, pad: -0.3 });
            }
        }
        for (let i = 0; i < 4; i++) if (F.opt(0.9)) F.wall(r, 'booth', { tint: 0x6a2a2a, use: 'sit', clear: 0.3 });
        for (let i = 0; i < 3; i++) F.wall(r, 'neon', { tint: [0xff5a3a, 0x29d8ff, 0xffd23f][i], ghost: true, force: true, gap: 0.0, solid: false });
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        for (const [dx, dz] of [[-1.6, -1.2], [1.6, 1.2], [1.6, -1.2], [-1.6, 1.2]]) {
            if (!F.opt(0.8)) continue;
            const tb = F.at('round', cx + dx, cz + dz, 0, { room: r, pad: 0.4 });
            if (tb) { const ch = F.at('stool', tb.x, tb.z + 0.68, Math.PI, { room: r, use: 'sit', tint: 0x4a2a2a, pad: -0.4 }); if (ch && F.rng.next() < 0.4) F.person(ch.x, ch.z, ch.rot, 'sit', 'guest', F.y + 0.75); }
        }
        F.lamp(r);
    },
    club(F, r) {
        // a dance floor in the middle, the booth at one wall, the bar at another, neon everywhere
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        const fl = F.at('dancefloor', cx, cz, 0, { room: r, ghost: true, force: true, y: F.y + 0.014 });
        if (fl) F.block(cx - 2.2, cz - 2.2, cx + 2.2, cz + 2.2);
        const dj = F.wall(r, 'djbooth', { clear: 1.0 });
        if (dj) F.person(dj.x - Math.sin(dj.rot) * 0.7, dj.z - Math.cos(dj.rot) * 0.7, dj.rot, 'stand', 'worker');
        const back = F.wall(r, 'bottles', { clear: 2.2 });
        if (back) {
            const fx = Math.sin(back.rot), fz = Math.cos(back.rot);
            const b = F.at('bar', back.x + fx * 1.45, back.z + fz * 1.45, back.rot, { room: r, force: true });
            if (b) {
                b.use = 'drink';
                F.items.push({ t: 'till', x: b.x - fz * 0.8, y: F.y + 1.12, z: b.z + fx * 0.8, rot: back.rot + Math.PI, use: 'till', cash: CASH(400 + F.rng.int(0, 900)) });
                F.person(back.x + fx * 0.72, back.z + fz * 0.72, back.rot, 'stand', 'keeper');
                for (let i = -1; i <= 1; i++) F.at('stool', b.x + fx * 0.72 + fz * i * 0.75, b.z + fz * 0.72 - fx * i * 0.75, back.rot + Math.PI, { room: r, use: 'sit', tint: 0x2a2a34, pad: -0.3 });
            }
        }
        for (let i = 0; i < 4; i++) F.wall(r, 'speaker', { clear: 0.3 });
        for (let i = 0; i < 4; i++) if (F.opt(0.9)) F.wall(r, 'booth', { tint: 0x3a1a4a, use: 'sit', clear: 0.3 });
        const NEON = [0xff3fa4, 0x29d8ff, 0x9a4dff, 0xffd23f, 0x4dff9a];
        for (let i = 0; i < 8; i++) F.wall(r, 'neon', { tint: NEON[i % NEON.length], ghost: true, force: true, gap: 0.0, solid: false });
        // a few dancers
        for (let i = 0; i < 4; i++) if (F.rng.next() < 0.7) F.person(cx + (F.rng.next() - 0.5) * 3, cz + (F.rng.next() - 0.5) * 3, F.rng.next() * 6.28, 'dance', 'guest');
    },
    bankhall(F, r) {
        // counters across the hall with the staff behind them, cash machines by the wall
        const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d;
        const n = Math.max(1, Math.min(4, Math.floor(((alongX ? w : d) - 2) / 2.8)));
        const side = alongX ? (F.rng.next() < 0.5 ? 0 : 2) : (F.rng.next() < 0.5 ? 3 : 1);
        for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n;
            const cnt = F.wall(r, 'shopcounter', { sides: [side], t, tries: 1, gap: 1.2, clear: 1.4, tint: 0x1d3a60 });
            if (cnt) counterTill(F, cnt, 'bank', 'keeper', 900 + F.rng.int(0, 2500));
        }
        for (let i = 0; i < 2; i++) F.wall(r, 'atm', { tint: 0x1d3a60, use: 'atm', clear: 0.8 });
        F.wall(r, 'sofa', { tint: 0x2f5f8a, use: 'sit', clear: 0.8 });
        for (let i = 0; i < 2; i++) if (F.opt(0.8)) F.wall(r, 'plant');
        F.lamp(r, 'striplamp');
    },
    vault(F, r) {
        for (let i = 0; i < 4; i++) F.wall(r, 'safe', { use: 'safe', clear: 0.7, data: { cash: CASH(6000 + F.rng.int(0, 14000)), hard: true } });
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        const tb = F.at('table', cx, cz, 0, { room: r });
        if (tb) for (let i = -1; i <= 1; i++) F.items.push({ t: 'cash', x: tb.x + i * 0.45, y: F.y + 0.77, z: tb.z, rot: i * 0.3, use: 'cash', cash: CASH(2500 + F.rng.int(0, 4000)) });
        F.lamp(r, 'striplamp');
    },
    lobby(F, r) {
        const rc = F.wall(r, 'reception', { tint: 0x7a5a3a, gap: 1.1, clear: 1.3 });
        if (rc) { rc.use = 'rent'; F.person(rc.x - Math.sin(rc.rot) * 0.75, rc.z - Math.cos(rc.rot) * 0.75, rc.rot, 'stand', 'keeper'); }
        for (let i = 0; i < 3; i++) { const s = F.wall(r, i ? 'armchair' : 'sofa', { tint: 0x7a3b32, use: 'sit', clear: 1.0 }); if (s && i === 0 && F.rng.next() < 0.6) F.person(s.x, s.z, s.rot, 'sit', 'guest', F.y + 0.47); }
        for (let i = 0; i < 3; i++) if (F.opt(0.9)) F.wall(r, 'plant');
        F.wall(r, 'vend_pepsi', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    reception(F, r) {
        const rc = F.wall(r, 'reception', { tint: 0xe8eef0, gap: 1.1, clear: 1.3 });
        if (rc) { rc.use = 'heal'; F.person(rc.x - Math.sin(rc.rot) * 0.75, rc.z - Math.cos(rc.rot) * 0.75, rc.rot, 'stand', 'keeper', undefined, { look: { shirt: 0xe8f0f0, pants: 0x9ab8c0 } }); }
        for (let i = 0; i < 5; i++) { const c = F.wall(r, 'chair', { tint: 0x2f7a8a, use: 'sit', clear: 0.5 }); if (c && i % 3 === 0) F.person(c.x, c.z, c.rot, 'sit', 'guest', F.y + 0.46); }
        F.wall(r, 'vend_pepsi', { use: 'vending', clear: 0.7 });
        if (F.opt(0.8)) F.wall(r, 'plant');
        F.lamp(r, 'striplamp');
    },
    ward(F, r) {
        const n = Math.max(1, Math.floor((r.x1 - r.x0) * (r.z1 - r.z0) / 9));
        for (let i = 0; i < Math.min(8, n); i++) { const b = F.wall(r, 'hospbed', { use: 'sleep', clear: 0.6, gap: 0.05, data: { rented: true } }); if (b && i % 3 === 1) F.person(b.x, b.z, b.rot, 'lie', 'patient', F.y + 0.78); }
        F.wall(r, 'basin', { clear: 0.5 }); F.wall(r, 'cabinet', { use: 'cabinet', clear: 0.6 });
        F.lamp(r, 'striplamp');
    },
    policedesk(F, r) {
        const rc = F.wall(r, 'reception', { tint: 0x1c2a4a, gap: 1.1, clear: 1.3 });
        if (rc) F.person(rc.x - Math.sin(rc.rot) * 0.75, rc.z - Math.cos(rc.rot) * 0.75, rc.rot, 'stand', 'officer', undefined, { cop: true });
        for (let i = 0; i < 3; i++) F.wall(r, 'chair', { tint: 0x30343a, use: 'sit', clear: 0.5 });
        for (let i = 0; i < 3; i++) F.wall(r, 'locker', { use: 'cabinet', clear: 0.6 });
        for (let i = 0; i < 2; i++) { const d = F.wall(r, 'desk', { gap: 0.9, clear: 0.9 }); if (d) { const ch = F.at('officechair', d.x - Math.sin(d.rot) * 0.6, d.z - Math.cos(d.rot) * 0.6, d.rot, { room: r, use: 'sit', pad: -0.3 }); if (ch && i === 0) F.person(ch.x, ch.z, ch.rot, 'sit', 'officer', F.y + 0.48, { cop: true }); } }
        F.lamp(r, 'striplamp');
    },
    cell(F, r) {
        F.wall(r, 'single', { tint: 0x6a6e74, use: 'sleep', clear: 0.4, gap: 0.0, data: { cell: true } });
        F.wall(r, 'toilet', { use: 'sit', clear: 0.4 });
        F.lamp(r);
    },
    warehouse(F, r) {
        const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d, tall = F.ceil - F.y > 4.8;
        const rows = Math.floor(((alongX ? d : w) - 3) / 4.2), per = Math.floor(((alongX ? w : d) - 4) / 3.0);
        for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
            if (!F.opt(0.9)) continue;
            const u = (alongX ? r.x0 : r.z0) + 2 + (i + 0.5) * ((alongX ? w : d) - 4) / per, v = (alongX ? r.z0 : r.x0) + 1.5 + (j + 0.5) * ((alongX ? d : w) - 3) / rows;
            F.at(tall ? 'rack' : 'crates', alongX ? u : v, alongX ? v : u, alongX ? 0 : HALF, { room: r });
        }
        for (let i = 0; i < 8; i++) if (F.opt(0.9)) F.wall(r, ['crates', 'barrel', 'pallet', 'crates'][i % 4], { clear: 0.4 });
        const dk = F.wall(r, 'desk', { clear: 1.0 });
        if (dk) { const ch = F.seat('officechair', dk, 0.7, { room: r }); if (ch && F.rng.next() < 0.6) F.person(ch.x, ch.z, ch.rot, 'sit', 'worker', F.y + 0.48); }
        if (F.rng.next() < 0.4) F.wall(r, 'safe', { use: 'safe', clear: 0.7, data: { cash: CASH(1200 + F.rng.int(0, 4000)) } });
        F.wall(r, 'locker', { use: 'cabinet', clear: 0.6 });
        F.lamp(r, 'striplamp');
    },
    factory(F, r) {
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        const nx = Math.floor((w - 3) / 4.5), nz = Math.floor((d - 3) / 4);
        let k = 0;
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            if (!F.opt(0.9)) continue;
            const m = F.at('machine', r.x0 + 1.5 + (i + 0.5) * (w - 3) / nx, r.z0 + 1.5 + (j + 0.5) * (d - 3) / nz, (i + j) % 2 ? 0 : Math.PI, { room: r, pad: 0.6 });
            if (m && (k++ % 4 === 0)) F.person(m.x + Math.sin(m.rot) * 1.1, m.z + Math.cos(m.rot) * 1.1, m.rot + Math.PI, 'stand', 'worker');
        }
        for (let i = 0; i < 3; i++) F.wall(r, 'workbench', { clear: 0.8 });
        for (let i = 0; i < 6; i++) if (F.opt(0.9)) F.wall(r, ['barrel', 'crates', 'locker', 'gastank'][i % 4], { clear: 0.5, use: i % 4 === 2 ? 'cabinet' : null, data: i % 4 === 3 ? { explosive: 900 } : null });
        F.lamp(r, 'striplamp');
    },
    hangar(F, r) {
        for (let i = 0; i < 3; i++) F.wall(r, 'workbench', { clear: 0.8 });
        for (let i = 0; i < 10; i++) if (F.opt(0.9)) F.wall(r, ['tyres', 'barrel', 'crates', 'locker', 'gastank'][i % 5], { clear: 0.5, use: i % 5 === 3 ? 'cabinet' : null, data: i % 5 === 4 ? { explosive: 900 } : null });
        F.lamp(r, 'striplamp');
    },
    barn(F, r) {
        for (let i = 0; i < 12; i++) if (F.opt(0.95)) F.wall(r, ['hay', 'hay', 'crates', 'pallet', 'barrel'][i % 5], { clear: 0.3 });
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        F.at('tractorpart', cx, cz, F.rng.next() * 6.28, { room: r });
        F.wall(r, 'workbench', { clear: 0.8 });
        F.lamp(r);
    },
    silo(F, r) {
        for (let i = 0; i < 5; i++) F.wall(r, i % 2 ? 'barrel' : 'hay', { clear: 0.3 });
        F.lamp(r);
    },
    parking(F, r) {
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        const nx = Math.floor(w / 7), nz = Math.floor(d / 7);
        for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) F.at('column', r.x0 + i * w / nx, r.z0 + j * d / nz, 0, { room: r });
        // cars nose to the walls on two sides
        for (const side of [0, 2]) {
            const n = Math.floor((w - 2) / 2.9);
            for (let i = 0; i < n; i++) if (F.rng.next() < 0.5 * Math.max(0.5, F.density)) F.at('parkedcar', r.x0 + 1 + (i + 0.5) * (w - 2) / n, side === 0 ? r.z0 + 2.5 : r.z1 - 2.5, side === 0 ? Math.PI : 0, { room: r, tint: F.rng.pick([0xc8ccd2, 0x1d1f24, 0x7a0e12, 0x16335f, 0x9aa3ad, 0xf2f2f0, 0x2c4a2f]) });
        }
        F.lamp(r, 'striplamp');
    },
    gunshop(F, r) {
        const cnt = F.wall(r, 'shopcounter', { tint: 0x051a53, gap: 1.0, clear: 1.3 });
        if (cnt) { counterTill(F, cnt, 'guncounter', 'keeper', 600 + F.rng.int(0, 1200)); cnt.use = 'guncounter'; }
        const classes = ['rifle', 'shotgun', 'battle', 'sniper', 'lmg', 'smg', 'pistol', 'revolver'];
        let k = 0;
        for (let i = 0; i < 12 && k < classes.length; i++) { const g = F.wall(r, 'gunrack', { clear: 0.9, gap: 0.0 }); if (g) { g.use = 'gunrack'; g.cls = classes[k++]; g.solid = false; } }
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, alongX = r.x1 - r.x0 >= r.z1 - r.z0;
        for (let i = -1; i <= 1; i++) { const c = F.at('guncase', alongX ? cx + i * 2.6 : cx, alongX ? cz : cz + i * 2.6, alongX ? 0 : HALF, { room: r, pad: 0.7 }); if (c) { c.use = 'guncase'; c.n = i + 1; } }
        for (let i = 0; i < 2; i++) { const a = F.wall(r, 'ammo', { clear: 0.8 }); if (a) a.use = 'ammo'; }
        const lk = F.wall(r, 'locker', { clear: 0.8 }); if (lk) lk.use = 'armour';
        const rd = F.wall(r, 'liftdoor', { clear: 1.2, gap: 0.0, tint: 0xffc837 }); if (rd) rd.use = 'range';
        F.lamp(r, 'striplamp');
        // (round 31) target posters, the store's lit sign and a price board behind the counter, the ceiling, the mat
        for (let i = 0; i < 2; i++) F.wall(r, 'targetposter', { tint: 0xffc837, clear: 0.0, gap: 0.0, ghost: true });
        F.brandSign(r, 0x051a53); F.priceBoard(cnt, 0xffc837);
        F.ceilGrid(r); F.doorMats(r, 0x051a53); F.wallBands(r, 0x051a53);
        // the floor of a big store: islands of glass cases and racks of accessories, rows with aisles between
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        if (w > 9 && d > 9) {
            const nx = Math.floor((w - 5) / 3.6), nz = Math.floor((d - 5) / 3.4);
            for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
                if (!F.opt(MINI ? 0.4 : 0.85)) continue;
                const x = r.x0 + 2.5 + (i + 0.5) * (w - 5) / nx, z = r.z0 + 2.5 + (j + 0.5) * (d - 5) / nz;
                const g = F.at((i + j) % 3 === 2 ? 'gondola' : 'guncase', x, z, alongX ? 0 : HALF, { room: r, tint: 0x2a2c30, pad: 0.6 });
                if (g && g.t === 'guncase') { g.use = 'guncase'; g.n = (i + j) % 3; }
            }
        }
    },
    // clothes shops, barbers and tattoo parlours (game/style.js opens its screen from the
    // counter, the rails, the mirror and the chairs)
    clothesshop(F, r) {
        const cnt = F.wall(r, 'shopcounter', { tint: 0x2a0b3d, gap: 1.0, clear: 1.3 });
        if (cnt) counterTill(F, cnt, 'stylecounter', 'keeper', 200 + F.rng.int(0, 900));
        const m = F.wall(r, 'mirror', { clear: 1.1, gap: 0.0 }); if (m) { m.use = 'stylemirror'; m.solid = false; }
        const cats = ['tops', 'trousers', 'tops', 'hats', 'tops', 'trousers', 'tops', 'tops'];
        let k = 0;
        for (let i = 0; i < 14 && k < cats.length; i++) { const g = F.wall(r, 'clothesrail', { tint: F.tint(), clear: 0.9 }); if (g) { g.use = 'stylerail'; g.cat = cats[k++]; } }
        for (let i = 0; i < 2; i++) { const g = F.wall(r, 'shoeshelf', { clear: 0.8 }); if (g) { g.use = 'stylerail'; g.cat = 'shoes'; } }
        // tables of folded things down the middle
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, alongX = r.x1 - r.x0 >= r.z1 - r.z0;
        for (let i = -1; i <= 1; i++) { const g = F.at('gondola', alongX ? cx + i * 3.2 : cx, alongX ? cz : cz + i * 3.2, alongX ? 0 : HALF, { room: r, tint: F.tint(), pad: 0.8 }); if (g) { g.use = 'stylerail'; g.cat = 'tops'; } }
        if (F.opt(0.7)) F.wall(r, 'plant');
        F.lamp(r, 'striplamp');
        // (round 31) mannequins in the window (facing the street) and on the floor, tables of folded clothes, fitting rooms,
        // the brand's lit sign, the ceiling, the mat
        const ds = F.doorSide(r), brand = 0x2a0b3d;
        for (let i = 0; i < (MINI ? 1 : 3); i++) { const mq = F.wall(r, 'mannequin', { tint: F.tint(), clear: 0.3, sides: ds >= 0 && i < 2 ? [ds] : undefined }); if (mq && i < 2 && ds >= 0) mq.rot += Math.PI; }
        if (!MINI) {
            const pod = F.wall(r, 'winpodium', { tint: 0xffc837, clear: 0.3, sides: ds >= 0 ? [ds] : undefined }); void pod;
            for (let i = 0; i < 2; i++) F.at('foldtable', cx + (alongX ? (i ? 1 : -1) * 1.6 : 0.0), cz + (alongX ? 0.0 : (i ? 1 : -1) * 1.6), alongX ? 0 : HALF, { room: r, tint: F.tint(), pad: 0.7 });
            for (let i = 0; i < 2; i++) F.wall(r, 'fittingroom', { tint: [0x2a0b3d, 0x7a0e12][i], clear: 0.9 });
            for (let i = 0; i < 2; i++) F.wall(r, 'poster', { tint: F.tint(), clear: 0.1, gap: 0.0, ghost: true });
        }
        F.brandSign(r, brand);
        F.ceilGrid(r); F.doorMats(r, brand); F.wallBands(r, 0xffc837);
    },
    barbershop(F, r) {
        const cnt = F.wall(r, 'shopcounter', { tint: 0xb0121a, gap: 1.0, clear: 1.3 });
        if (cnt) counterTill(F, cnt, 'stylecounter', 'keeper', 60 + F.rng.int(0, 300));
        for (let i = 0; i < 3; i++) {
            const m = F.wall(r, 'mirror', { clear: 1.9, gap: 0.0, solid: false });
            if (!m) continue;
            m.use = 'stylechair';
            const ch = F.seat('barberchair', m, 0.95, { use: 'stylechair', tint: 0x8a1a1a, room: r }); void ch;
        }
        F.wall(r, 'sofa', { use: 'sit', tint: 0x2f5f8a, clear: 0.7 });
        if (F.opt(0.8)) F.wall(r, 'plant');
        F.wall(r, 'sink', { clear: 0.7 });
        F.lamp(r, 'striplamp');
        // (round 31) the wall of hair products, waiting chairs, posters, the lit sign, the ceiling, the mat
        for (let i = 0; i < (MINI ? 1 : 2); i++) F.wall(r, 'productshelf', { clear: 0.6 });
        if (!MINI) { for (let i = 0; i < 2; i++) F.wall(r, 'chair', { use: 'sit', tint: 0x2f5f8a, clear: 0.5 }); for (let i = 0; i < 2; i++) F.wall(r, 'poster', { tint: F.tint(), clear: 0.1, gap: 0.0, ghost: true }); }
        F.brandSign(r, 0xb0121a);
        F.ceilGrid(r); F.doorMats(r, 0xb0121a); F.wallBands(r, 0xb0121a);
    },
    tattooshop(F, r) {
        const cnt = F.wall(r, 'shopcounter', { tint: 0x1a1a1e, gap: 1.0, clear: 1.3 });
        if (cnt) counterTill(F, cnt, 'stylecounter', 'keeper', 100 + F.rng.int(0, 500));
        for (let i = 0; i < 2; i++) { const b = F.wall(r, 'tattoobed', { use: 'stylechair', tint: 0x1c1c20, clear: 0.9 }); if (b) F.seat('stool', b, 0, { use: 'sit', tint: 0x8a1c24, side: 0.75, room: r }); }
        for (let i = 0; i < 4; i++) { const f = F.wall(r, 'flashboard', { gap: 0.0, clear: 0.5, solid: false }); if (f) f.use = 'stylecounter'; }
        F.wall(r, 'sofa', { use: 'sit', tint: 0x4a4e58, clear: 0.7 });
        F.wall(r, 'workbench', { clear: 0.7 });
        F.lamp(r);
        // (round 31) the inks on a shelf, the lit sign, the mat
        if (!MINI) F.wall(r, 'productshelf', { clear: 0.6 });
        F.brandSign(r, 0x8a1c24); F.doorMats(r, 0x1a1a1e);
    },
    gunsmith(F, r) {
        for (let i = 0; i < 2; i++) { const b = F.wall(r, 'workbench', { clear: 0.9 }); if (b) b.use = 'gunsmith'; }
        F.wall(r, 'gunrack', { gap: 0.0, clear: 0.5, solid: false }); F.wall(r, 'ammo', { clear: 0.6, use: 'ammo' }); F.wall(r, 'target', {});
        F.lamp(r, 'striplamp');
    },
    showroom(F, r) {
        // cars on low plinths in rows, room to walk round each
        const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d;
        const L = alongX ? w : d, S = alongX ? d : w;
        const per = Math.max(1, Math.floor((L - 2.5) / 4.0)), rows = Math.max(1, Math.floor((S - 4.5) / 6.6));
        let n = 0;
        for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
            const u = (alongX ? r.x0 : r.z0) + 1.25 + (i + 0.5) * (L - 2.5) / per, v = (alongX ? r.z0 : r.x0) + 2.6 + (j + 0.5) * (S - 4.5) / rows;
            const p = F.at('plinth', alongX ? u : v, alongX ? v : u, alongX ? HALF : 0, { room: r, pad: 0.35 });
            if (p) { p.use = 'car'; p.slot = n++; }
        }
        const rc = F.wall(r, 'reception', { tint: 0x051a53, gap: 1.1, clear: 1.3 });
        if (rc) { rc.use = 'dealer'; F.person(rc.x - Math.sin(rc.rot) * 0.75, rc.z - Math.cos(rc.rot) * 0.75, rc.rot, 'stand', 'keeper', undefined, { look: { shirt: 0xf2f2f2, pants: 0x1d2a44, sleeves: 1 } }); }
        for (let i = 0; i < 2; i++) F.wall(r, i ? 'plant' : 'sofa', { tint: 0x30343a, use: i ? null : 'sit', clear: 0.8 });
        F.lamp(r, 'striplamp');
    },
};

// ------------------------------------------------------------------ the going-out places
// Bars, night clubs, gyms, bowling alleys, arcades and cinemas (game/venues.js gives a
// building its kind: B.special.venue). Their rooms are laid out from the way in, not
// by chance: u runs across the room, v into it from the wall with the first door.
function frameOf(r, B, long) {
    const d = B.doors[0] || { nx: 0, nz: 1, x: 0, z: 0 };
    let ix = -d.nx, iz = -d.nz;
    const w = r.x1 - r.x0, dp = r.z1 - r.z0;
    // (lanes run the long way of the hall, away from the end the door is nearer to)
    if (long && (Math.abs(ix) > 0.5) !== (w >= dp)) { if (w >= dp) { ix = d.x < (r.x0 + r.x1) / 2 ? 1 : -1; iz = 0; } else { iz = d.z < (r.z0 + r.z1) / 2 ? 1 : -1; ix = 0; } }
    const alongX = Math.abs(ix) > 0.5;
    const D = alongX ? w : dp, W = alongX ? dp : w;
    const rx = -iz, rz = ix;
    const ox = (r.x0 + r.x1) / 2 - ix * D / 2, oz = (r.z0 + r.z1) / 2 - iz * D / 2;
    return { W, D, hw: W / 2, ix, iz, rx, rz, x: (u, v) => ox + rx * u + ix * v, z: (u, v) => oz + rz * u + iz * v,
        in: Math.atan2(ix, iz), out: Math.atan2(-ix, -iz), right: Math.atan2(rx, rz), left: Math.atan2(-rx, -rz) };
}
// Is the outer wall nearest (x, z) plain wall for hw metres either side (no window, shop front or door)?
function solidWall(B, x, z, hw) {
    const p = B.parts[0], cells = B.faceCells0;
    if (!cells) return true;
    const dist = [z - p.z0, p.x1 - x, p.z1 - z, x - p.x0];
    let f = 0;
    for (let k = 1; k < 4; k++) if (dist[k] < dist[f]) f = k;
    const a = f === 0 ? x - p.x0 : f === 1 ? z - p.z0 : f === 2 ? p.x1 - x : p.z1 - z;
    for (const c of cells[f]) for (const op of c.ops) if (op.a0 < a + hw + 0.1 && op.a1 > a - hw - 0.1) return false;
    return true;
}
// a thing at (u, v); `must`: the first of the places that is free, else the first all the same
const vput = (F, f, r, type, u, v, rot, o = {}) => F.at(type, f.x(u, v), f.z(u, v), rot, { room: r, ...o });
function vmust(F, f, r, type, places, o = {}) {
    for (const [u, v, rot] of places) { const it = vput(F, f, r, type, u, v, rot, o); if (it) return it; }
    const [u, v, rot] = places[0];
    return vput(F, f, r, type, u, v, rot, { ...o, force: true });
}
// the counter with the bottles behind it, the keeper and three stools; returns the counter
function vcounter(F, f, r, places, tint, cash) {
    const back = vmust(F, f, r, 'bottles', places, { clear: 2.3 });
    if (!back) return null;
    const fx = Math.sin(back.rot), fz = Math.cos(back.rot);
    const b = F.at('bar', back.x + fx * 1.45, back.z + fz * 1.45, back.rot, { room: r, force: true });
    if (!b) return null;
    b.use = 'vdrink';
    F.items.push({ t: 'till', x: b.x - fz * 0.8, y: F.y + 1.12, z: b.z + fx * 0.8, rot: back.rot + Math.PI, use: 'till', cash: CASH(cash) });
    F.person(back.x + fx * 0.72, back.z + fz * 0.72, back.rot, 'stand', 'keeper', undefined, { look: { shirt: 0x1d1f24, pants: 0x1d1f24, sleeves: 1 } });
    for (let i = -1; i <= 1; i++) {
        const st = F.at('stool', b.x + fx * 0.72 + fz * i * 0.75, b.z + fz * 0.72 - fx * i * 0.75, back.rot + Math.PI, { room: r, use: 'sit', tint, pad: -0.3 });
        if (st && i === 0) F.person(st.x, st.z, st.rot, 'sit', 'guest', F.y + 0.75, { doing: 'drink' });
    }
    return b;
}
const NEONS = [0xff3fa4, 0x29d8ff, 0x9a4dff, 0xffd23f, 0x4dff9a, 0xff5a3a];
const V = {
    vbar(F, r, B) {
        const f = frameOf(r, B), hw = f.hw, D = f.D;
        vcounter(F, f, r, [[-hw * 0.35, D - 0.2, f.out], [hw * 0.35, D - 0.2, f.out]], 0x7a2a2a, 150 + F.rng.int(0, 500));
        // the dartboard on a side wall, the line 2.37 m in front of it, the way between kept clear
        // (on a stretch of wall without a window or a shop front, where there is one)
        const spots = [];
        for (const t of [0.42, 0.62, 0.25, 0.8]) spots.push([hw - 0.07, D * t, f.left], [-hw + 0.07, D * t, f.right]);
        for (const t of [0.6, -0.6, 0.85, -0.85]) spots.push([hw * t, D - 0.07, f.out]);
        const solid = spots.filter(([u, v]) => solidWall(B, f.x(u, v), f.z(u, v), 0.5));
        const db = vmust(F, f, r, 'dartboard', solid.length ? solid : spots, { solid: false, clear: 2.9 });
        if (db) {
            db.use = 'darts';
            const fx = Math.sin(db.rot), fz = Math.cos(db.rot);
            const line = F.at('oche', db.x + fx * 2.37, db.z + fz * 2.37, db.rot, { room: r, ghost: true, force: true, y: F.y + 0.01 });
            if (line) line.use = 'darts';        // (E at the line as well as at the board)
        }
        const pt = vmust(F, f, r, 'pooltable', [[-hw + 2.1, 3.5, f.in], [hw - 2.1, 3.5, f.in], [0, 3.6, f.in], [-hw + 2.1, D - 4.6, f.in]], { pad: 0.75 });
        if (pt) { pt.use = 'pool'; F.person(pt.x + f.rx * 1.25, pt.z + f.rz * 1.25, Math.atan2(-f.rx, -f.rz), 'stand', 'guest'); }
        for (const [u, v] of [[hw - 1.3, D - 1.5], [hw - 1.3, 1.5], [-hw + 1.3, 1.4], [0, D * 0.5], [-hw + 1.3, D - 1.6]]) {
            const tb = vput(F, f, r, 'round', u, v, 0, { pad: 0.45 });
            if (!tb) continue;
            for (const s of [-1, 1]) { const ch = F.at('stool', tb.x + s * 0.68, tb.z, s > 0 ? -HALF : HALF, { room: r, use: 'sit', tint: 0x4a2a2a, pad: -0.4 }); if (ch && s < 0 && F.rng.next() < 0.6) F.person(ch.x, ch.z, ch.rot, 'sit', 'guest', F.y + 0.75, { doing: 'drink' }); }
        }
        for (let i = 0; i < 2; i++) if (F.opt(0.9)) F.wall(r, 'booth', { tint: 0x6a2a2a, use: 'sit', clear: 0.3 });
        for (let i = 0; i < 3; i++) F.wall(r, 'neon', { tint: NEONS[i + 3], ghost: true, force: true, gap: 0.0, solid: false });
        F.lamp(r);
        F.wall(r, 'tv', { use: 'tv', clear: 0.5 });        // (the news on it: game/social/news.js)
    },
    vclub(F, r, B) {
        const f = frameOf(r, B), hw = f.hw, D = f.D;
        const cx = f.x(0, D / 2), cz = f.z(0, D / 2);
        const fl = F.at('dancefloor', cx, cz, 0, { room: r, ghost: true, force: true, y: F.y + 0.014 });
        if (fl) { fl.use = 'dance'; F.block(cx - 2.3, cz - 2.3, cx + 2.3, cz + 2.3); }
        const dj = vmust(F, f, r, 'djbooth', [[0, D - 1.25, f.out]], { clear: 0.6 });
        if (dj) { dj.use = 'dj'; F.person(dj.x - Math.sin(dj.rot) * 0.72, dj.z - Math.cos(dj.rot) * 0.72, dj.rot, 'stand', 'worker', undefined, { doing: 'dj', look: { shirt: 0x9a4dff, pants: 0x141518 } }); }
        for (const s of [-1, 1]) vput(F, f, r, 'speaker', s * 1.9, D - 0.4, f.out, {});
        vcounter(F, f, r, [[hw - 0.2, D * 0.32, f.left], [-hw + 0.2, D * 0.32, f.right]], 0x2a2a34, 400 + F.rng.int(0, 900));
        for (let i = 0; i < 4; i++) if (F.opt(0.95)) F.wall(r, 'booth', { tint: 0x3a1a4a, use: 'sit', clear: 0.3 });
        for (let i = 0; i < 8; i++) F.wall(r, 'neon', { tint: NEONS[i % 5], ghost: true, force: true, gap: 0.0, solid: false });
        for (let i = 0; i < 6; i++) F.person(cx + (F.rng.next() - 0.5) * 3.4, cz + (F.rng.next() - 0.5) * 3.4, F.rng.next() * 6.28, 'dance', 'guest');
    },
    vgym(F, r, B) {
        const f = frameOf(r, B), hw = f.hw, D = f.D;
        const n = Math.max(1, Math.min(4, Math.floor((f.W - 1.4) / 1.4)));
        for (let k = 0; k < n; k++) {
            const t = vput(F, f, r, 'treadmill', (k - (n - 1) / 2) * 1.4, D - 1.15, f.out, { force: k === 0 });
            if (t) { t.use = 'treadmill'; if (k === 1) F.person(t.x, t.z, f.in, 'stand', 'guest', F.y + 0.2, { doing: 'run' }); }
        }
        const nb = Math.max(1, Math.min(3, Math.floor((D - 5.2) / 2.5)));
        for (let k = 0; k < nb; k++) {
            const b = vput(F, f, r, 'weightbench', -hw + 1.7, 2.9 + k * 2.5, f.right, { tint: 0x23262b, force: k === 0, pad: 0.3 });
            if (b) { b.use = 'weights'; if (k === 1) F.person(b.x - f.rx * 0.15, b.z - f.rz * 0.15, f.right, 'lie', 'guest', F.y + 0.55, { doing: 'lift' }); }
        }
        for (let k = 0; k < nb; k++) {
            const b = vput(F, f, r, 'punchbag', hw - 1.6, 2.9 + k * 2.3, 0, { force: k === 0, pad: 0.7, solid: false });
            if (b) { b.use = 'punchbag'; b.rect = [b.x - 0.2, b.z - 0.2, b.x + 0.2, b.z + 0.2]; b.h = 2; b.solid = true; if (k === 1) F.person(b.x - f.rx * 0.75, b.z - f.rz * 0.75, f.right, 'stand', 'guest', undefined, { doing: 'punch' }); }
        }
        for (const [u, v] of [[0, D * 0.45], [0, D * 0.45 - 1.6]]) vput(F, f, r, 'gymmat', u, v, 0, { ghost: true, y: F.y + 0.012 });
        const dk = vput(F, f, r, 'reception', hw - 2.0, 1.1, f.in, { tint: 0x2f5f9a }) || vput(F, f, r, 'reception', -hw + 2.0, 1.1, f.in, { tint: 0x2f5f9a });
        if (dk) { dk.use = 'gymdesk'; F.person(dk.x - Math.sin(dk.rot) * 0.75, dk.z - Math.cos(dk.rot) * 0.75, dk.rot, 'stand', 'keeper', undefined, { look: { shirt: 0xe0b030, pants: 0x23262b, shorts: true } }); }
        F.wall(r, 'dumbbells', { clear: 0.8 });
        for (let i = 0; i < 2; i++) F.wall(r, 'locker', { use: 'cabinet', clear: 0.6 });
        F.wall(r, 'vend_pepsi', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    vbowl(F, r, B) {
        const f = frameOf(r, B, true), hw = f.hw, D = f.D;
        const n = Math.max(1, Math.min(6, Math.floor((f.W - 1.0) / 1.62)));
        const v0 = Math.max(0.3, Math.min(2.4, D - 11.9));        // where the approach begins
        for (let k = 0; k < n; k++) {
            const u = (k - (n - 1) / 2) * 1.62;
            const ap = vput(F, f, r, 'approach', u, v0 + 1.3, f.in, { ghost: true, force: true, y: F.y + 0.006 });
            const ln = vput(F, f, r, 'lane', u, v0 + 6.6, f.in, { force: true, solid: false, y: F.y + 0.006 });
            vput(F, f, r, 'pinsetter', u, v0 + 10.15, f.out, { force: true });
            const pins = vput(F, f, r, 'pinset', u, v0 + 9.7, f.in, { ghost: true, force: true, y: F.y + 0.036 });
            vput(F, f, r, 'scoreboard', u, v0 + 2.7, f.out, { ghost: true, force: true });
            if (ap) { ap.use = 'bowl'; ap.lane = k; ap.pins = pins; ap.ln = ln; ap.dir = [f.ix, f.iz]; ap.foul = [f.x(u, v0 + 2.6), f.z(u, v0 + 2.6)]; }
            if (k < n - 1 && k % 2 === 0) vput(F, f, r, 'ballreturn', u + 0.81, v0 + 1.5, f.in, { force: true });
            if (k === 2) F.person(f.x(u, v0 + 1.0), f.z(u, v0 + 1.0), f.in, 'stand', 'guest', undefined, { doing: 'bowl' });
        }
        if (n < 2) vput(F, f, r, 'ballreturn', 0.95, v0 + 1.5, f.in, {});
        // somewhere to sit behind the lanes, the desk by a wall
        for (let k = 0; k < n; k += 2) { const s = vput(F, f, r, 'sofa', (k - (n - 1) / 2) * 1.62 + 0.8, Math.max(0.6, v0 - 0.9), f.in, { tint: 0x7a3b32, use: 'sit', pad: 0.1 }); if (s && k === 2) F.person(s.x, s.z, s.rot, 'sit', 'guest', F.y + 0.47); }
        const cnt = F.wall(r, 'shopcounter', { tint: 0x7a3b32, gap: 1.0, clear: 1.2 });
        if (cnt) counterTill(F, cnt, 'buy', 'keeper');
        for (let i = 0; i < 3; i++) F.wall(r, 'neon', { tint: NEONS[i], ghost: true, force: true, gap: 0.0, solid: false });
        F.wall(r, 'vend_coke', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    varcade(F, r, B) {
        const f = frameOf(r, B), hw = f.hw, D = f.D;
        const TINT = [0x1d3a8a, 0x8a1d3a, 0x2a2a34, 0x3c7a4a, 0xb86a3a, 0x6a4a8a, 0x2a7a7a, 0x7a2a4a];
        let k = 0, folk = 0;
        const cab = (u, v, rot) => {
            const play = k < 2;
            const c = vput(F, f, r, 'arcadecab', u, v, rot, { tint: TINT[play ? k : 2 + (k % 6)], force: play, pad: play ? 0.04 : 0.12 });
            if (!c) return;
            if (play) { c.use = 'arcade'; c.n = k; } else {
                c.use = 'arcadebusy';
                F.items.push({ t: 'arcadescreen', x: c.x, y: F.y, z: c.z, rot, tint: NEONS[k % 6] });
                if (k % 3 === 0 && folk++ < 3) F.person(c.x + Math.sin(rot) * 0.72, c.z + Math.cos(rot) * 0.72, rot + Math.PI, 'stand', 'guest', undefined, { doing: 'play' });
            }
            k++;
        };
        const per = Math.max(2, Math.min(8, Math.floor((D - 3.2) / 1.05)));
        for (let i = 0; i < per; i++) { cab(-hw + 0.5, 2.3 + i * 1.05, f.right); }
        for (let i = 0; i < per; i++) { cab(hw - 0.5, 2.3 + i * 1.05, f.left); }
        if (f.W >= 8.6) for (let i = 0; i < per - 2; i++) { cab(-0.45, 3.4 + i * 1.05, f.left); cab(0.45, 3.4 + i * 1.05, f.right); }
        const cnt = vput(F, f, r, 'shopcounter', 0, D - 1.1, f.out, { tint: 0x9a4dff });
        if (cnt) counterTill(F, cnt, 'buy', 'keeper');
        for (let i = 0; i < 6; i++) F.wall(r, 'neon', { tint: NEONS[i], ghost: true, force: true, gap: 0.0, solid: false });
        F.lamp(r, 'striplamp');
    },
    vfoyer(F, r, B) {
        const cnt = F.wall(r, 'shopcounter', { tint: 0x7a0e12, gap: 1.0, clear: 1.3 });
        if (cnt) { counterTill(F, cnt, 'ticket', 'keeper'); cnt.use = 'ticket'; }
        const pc = F.wall(r, 'popcorn', { clear: 0.8 }); if (pc) pc.use = 'buy';
        for (let i = 0; i < 4; i++) F.wall(r, 'poster', { tint: [0x16335f, 0x7a2a4a, 0x2c4a2f, 0x8a5a1d][i], ghost: true, gap: 0.0, solid: false });
        const s = F.wall(r, 'sofa', { tint: 0x7a0e12, use: 'sit', clear: 0.8 });
        if (s && F.rng.next() < 0.7) F.person(s.x, s.z, s.rot, 'sit', 'guest', F.y + 0.47);
        for (let i = 0; i < 2; i++) F.wall(r, 'plant');
        F.wall(r, 'vend_coke', { use: 'vending', clear: 0.7 });
        F.lamp(r, 'striplamp');
    },
    vhall(F, r, B) {
        const f = frameOf(r, B), D = f.D;
        const sc = Math.max(0.5, Math.min(1.25, (f.W - 1.6) / 6.6));
        const scr = vput(F, f, r, 'cinemascreen', 0, D - 0.14, f.out, { force: true, solid: false, data: { sc } });
        if (scr) { scr.use = 'screen'; scr.wide = 6 * sc; }
        const n = Math.max(3, Math.min(12, Math.floor((f.W - 2.4) / 0.62))), rows = Math.max(1, Math.min(7, Math.floor((D - 6.2) / 1.15) + 1));
        let k = 0;
        for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
            const s = vput(F, f, r, 'cinemaseat', (i - (n - 1) / 2) * 0.62, 1.9 + j * 1.15, f.in, { tint: 0x8a1420, pad: -0.02 });
            if (!s) continue;
            s.use = 'cinemaseat';
            if (k++ % 9 === 4) F.person(s.x, s.z, s.rot, 'sit', 'guest', F.y + 0.46);
        }
        F.lamp(r);
    },
};
const VFRONT = {
    bar: [0, 'vbar', null, 'dark'], club: [0, 'vclub', null, 'dark'], gym: [0, 'vgym', null, 'lino'], bowling: [0, 'vbowl', null, 'wood'],
    arcade: [0, 'varcade', null, 'carpet'], cinema: [0.64, 'vfoyer', 'vhall', 'carpet'],
};

// A till on a counter, the keeper behind it, and what can be bought there.
// (round 28, world) What kind of shop a building is: its chain's kind when a real store took it (game/stores.js), a
// petrol station's shop, else by the building's seed (most are convenience stores).
function shopKind(B, use) {
    const sp = B.special, c = sp && sp.chain && CHAINS[sp.chain];
    if (c) return c.kind === 'fuel' ? 'convenience' : c.kind;
    if (use === 'petrol') return 'convenience';
    const r = ((B.seed || 0) * 917.31) % 1;
    return r < 0.5 ? 'convenience' : r < 0.66 ? 'pharmacy' : r < 0.82 ? 'grocery' : 'electronics';
}
function fitShop(F, r, o, kind) {
    const tech = kind === 'electronics' || kind === 'phones', pharm = kind === 'pharmacy', groc = kind === 'grocery' || kind === 'bigbox' || kind === 'tools' || kind === 'autoparts';
    const brand = o.band ?? F.tint();
    const cnt = F.wall(r, 'shopcounter', { tint: brand, gap: 1.0, clear: 1.2, sides: o.counterSides });
    if (cnt) {
        counterTill(F, cnt, o.buy || 'buy', 'keeper');
        // a candy rack and a magazine rack beside the till, facing the customers
        const fx = Math.sin(cnt.rot), fz = Math.cos(cnt.rot);
        for (const sd of [1, -1]) if (F.at(sd > 0 ? 'candy_b' : 'magrack_b', cnt.x + fz * 1.65 * sd + fx * 0.9, cnt.z - fx * 1.65 * sd + fz * 0.9, cnt.rot, { room: r, tint: brand })) break;
        // (round 30) a rack of crisps on clips at the other end of the counter, the lottery stand beside it
        if (!tech) F.at('chiprack', cnt.x - fz * 1.6 + fx * 0.75, cnt.z + fx * 1.6 + fz * 0.75, cnt.rot, { room: r });
        if (kind === 'convenience' || kind === 'pharmacy') F.at('lottostand', cnt.x - fz * 2.2 + fx * 0.75, cnt.z + fx * 2.2 + fz * 0.75, cnt.rot, { room: r });
    }
    // the back wall: lit fridges (the drinks), a whole row in a convenience store or a grocer's
    const nCool = tech ? 1 : pharm ? 2 : groc ? 4 : 3;
    // (round 30) each fridge stocked by brand: Coca-Cola's, Pepsi's, energy drinks, water, beer, dairy
    const COOL = pharm ? ['cooler_water', 'cooler_coke'] : groc ? ['cooler_dairy', 'cooler_coke', 'cooler_pepsi', 'cooler_water'] : ['cooler_coke', 'cooler_pepsi', 'cooler_energy', 'cooler_beer', 'cooler_water'];
    const c0 = F.rng.int(0, COOL.length);
    const coolers = [];
    for (let k = 0; k < nCool; k++) coolers.push(COOL[(c0 + k) % COOL.length]);
    const cuse = {}; for (const c of COOL) cuse[c] = { use: 'drinks', tint: brand };
    for (const side of [0, 2, 1, 3]) {
        if (cnt && cnt.side === side) continue;
        const got = F.row(r, coolers, side, cuse);
        if (got.length) break;
    }
    if (pharm) F.wall(r, 'rxcounter', { tint: brand, clear: 1.0 });
    if (tech) for (let k = 0; k < 2; k++) F.wall(r, 'tvwall', { clear: 0.8 });
    // the floor: aisles of shelving (display tables in an electronics shop), end caps with a sign at the row ends
    const w = r.x1 - r.x0, d = r.z1 - r.z0, alongX = w >= d;
    const rows = Math.floor(((alongX ? d : w) - 2.6) / (tech ? 2.4 : 2.6)), per = Math.floor(((alongX ? w : d) - 3.0) / (tech ? 2.6 : 2.5));
    // (round 30) the aisles by what the store sells: crisps, candy, cereal, drinks, groceries, the pharmacy's
    const AISLES = pharm ? ['gondola_pharmacy', 'gondola_candy', 'gondola_pharmacy', 'gondola_snacks', 'gondola_grocery'] : groc ? ['gondola_grocery', 'gondola_cereal', 'gondola_chips', 'gondola_drinks', 'gondola_snacks', 'gondola_candy']
        : ['gondola_chips', 'gondola_candy', 'gondola_snacks', 'gondola_drinks', 'gondola_cereal', 'gondola_grocery'];
    const a0 = F.rng.int(0, AISLES.length), ENDS = ['endcap_chips', 'endcap_soda', 'endcap_candy', 'endcap_cereal'];
    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < per; i++) {
            if (!F.opt(0.95)) continue;
            const u = (alongX ? r.x0 : r.z0) + 1.5 + (i + 0.5) * ((alongX ? w : d) - 3.0) / per, v = (alongX ? r.z0 : r.x0) + 1.3 + (j + 0.5) * ((alongX ? d : w) - 2.6) / rows;
            F.at(tech && (i + j) % 3 ? 'techtable' : AISLES[(j * per + i + a0) % AISLES.length], alongX ? u : v, alongX ? v : u, alongX ? 0 : HALF, { room: r, tint: F.tint() });
        }
        if (!tech && per > 0 && F.opt(0.8)) {
            const v = (alongX ? r.z0 : r.x0) + 1.3 + (j + 0.5) * ((alongX ? d : w) - 2.6) / rows, u = (alongX ? r.x0 : r.z0) + 1.5 - 0.1;
            const u2 = (alongX ? r.x0 : r.z0) + 1.5 + ((alongX ? w : d) - 3.0) + 0.1;
            F.at(ENDS[(j + a0) % ENDS.length], alongX ? u - 0.3 : v, alongX ? v : u - 0.3, alongX ? -HALF : Math.PI, { room: r, tint: brand });
            if (F.opt(0.6)) F.at(ENDS[(j + a0 + 2) % ENDS.length], alongX ? u2 + 0.3 : v, alongX ? v : u2 + 0.3, alongX ? HALF : 0, { room: r, tint: F.tint() });
        }
    }
    if (kind === 'convenience') { F.wall(r, 'coffeestation', { tint: brand, clear: 0.9 }); if (F.opt(0.8)) F.wall(r, 'freezer', { use: 'drinks', clear: 0.8 }); if (F.opt(0.7)) F.wall(r, 'icechest', { use: 'drinks', clear: 0.8 }); }
    if (groc && F.opt(0.8)) F.wall(r, 'freezer', { use: 'drinks', clear: 0.8 });
    const SH = pharm ? ['shelf_pharmacy', 'shelf_household'] : groc ? ['shelf_grocery', 'shelf_household', 'shelf_snacks'] : ['shelf_snacks', 'shelf_household', 'shelf_grocery'];
    for (let i = 0; i < (tech ? 2 : 3); i++) if (F.opt(0.9)) F.wall(r, tech ? 'shelf' : SH[(i + a0) % SH.length], { tint: F.tint(), clear: 0.6 });
    if (!tech && F.opt(0.7)) F.wall(r, 'magrack_b', { clear: 0.6 });
    if (!tech && F.opt(0.6)) F.wall(r, 'newsstand', { clear: 0.5 });
    for (let i = 0; i < (tech ? 1 : 2); i++) if (F.opt(0.6)) F.wall(r, ['vend_coke', 'vend_pepsi', 'vend_snack'][(i + a0) % 3], { use: 'vending', clear: 0.7 });
    F.wall(r, 'baskets', { clear: 0.3 });
    if (F.opt(0.8)) F.wall(r, ['posters_a', 'posters_b', 'posters_c'][a0 % 3], { clear: 0.1, gap: 0.0, ghost: true });
    for (let i = 0; i < 2; i++) if (F.opt(0.8)) F.wall(r, 'poster', { tint: i === 0 ? brand : F.tint(), clear: 0.1, gap: 0.0, ghost: true });
    F.lamp(r, 'striplamp');
    // (round 31) the brand's lit sign, a price board over the till, the ceiling, the mats; an electronics shop's window stands
    F.brandSign(r, brand);
    F.priceBoard(cnt, brand);
    F.ceilGrid(r); F.doorMats(r, brand); F.wallBands(r, brand);
    if (tech && !MINI) { const ds = F.doorSide(r); for (let i = 0; i < 2; i++) F.wall(r, 'winpodium', { tint: brand, clear: 0.4, sides: ds >= 0 ? [ds] : undefined }); }
}

function counterTill(F, cnt, buy, role, cash) {
    const fx = Math.sin(cnt.rot), fz = Math.cos(cnt.rot);
    const h = PROPS[cnt.t].size[2];
    F.items.push({ t: 'till', x: cnt.x + fz * 0.7, y: F.y + h + 0.01, z: cnt.z - fx * 0.7, rot: cnt.rot + Math.PI, use: 'till', cash: CASH(cash ?? 120 + F.rng.int(0, 600)) });
    cnt.use = buy;
    F.person(cnt.x - fx * 0.78, cnt.z - fz * 0.78, cnt.rot, 'stand', role);
}

const USE = {
    // [target room area, smallest side, roles by size (largest first, then cycled), floor, wall colour]
    home: [20, 2.7, ['living', 'kitchen', 'bath', 'bedroom'], 'wood'],
    homeup: [15, 2.6, ['bedroom', 'bedroom1', 'bath', 'bedroom1'], 'wood'],
    cabin: [30, 2.6, ['living', 'kitchen', 'bedroom'], 'plank'],
    flat: [19, 2.7, ['living', 'bedroom', 'kitchen', 'bath', 'bedroom1'], 'wood'],
    hotelrooms: [17, 3.0, ['hotelroom'], 'carpet'],
    office: [70, 3.0, ['openoffice', 'openoffice', 'meeting', 'manager', 'kitchenette', 'archive'], 'carpet'],
    ward: [34, 3.2, ['ward', 'ward', 'manager'], 'lino'],
    cells: [11, 2.4, ['cell'], 'concrete'],
};
const FRONT = {
    // [share of the depth at the back, role in front, role at the back, floor]
    shop: [0.22, 'shop', 'store', 'tile'], petrol: [0.2, 'shop', 'store', 'tile'], restaurant: [0.3, 'dining', 'galley', 'dark'], bar: [0.2, 'bar', 'store', 'dark'],
    club: [0.16, 'club', 'store', 'dark'], bank: [0.3, 'bankhall', 'vault', 'marble'], clinic: [0.45, 'reception', 'ward', 'lino'], hospital: [0.5, 'reception', 'ward', 'lino'], lobby: [0, 'lobby', null, 'marble'],
    police: [0.4, 'policedesk', 'manager', 'lino'], gunstore: [0.26, 'gunshop', 'gunsmith', 'concrete'], dealer: [0, 'showroom', null, 'marble'],
    // (game/style.js: the clothes shops, the barbers and the tattoo parlours)
    clothes: [0.18, 'clothesshop', 'store', 'wood'], barber: [0.16, 'barbershop', 'store', 'tile'], tattoo: [0.18, 'tattooshop', 'store', 'dark'],
    warehouse: [0, 'warehouse', null, 'concrete'], factory: [0, 'factory', null, 'concrete'], hangar: [0, 'hangar', null, 'concrete'], barn: [0, 'barn', null, 'plank'],
    silo: [0, 'silo', null, 'concrete'], parking: [0, 'parking', null, 'concrete'],
};

export function planStorey(B, s, density = 1) {
    const gen = planSteps(B, s, density);
    let r = gen.next();
    while (!r.done) r = gen.next();
    return r.value;
}
// The same a piece at a time: it yields after the rooms and walls are laid out and after
// the furniture of every few rooms, and returns the plan (an open building is furnished
// over a few frames: interiors.js steps()).
export function* planSteps(B, s, density = 1) {
    const st = B.storeys[s], p = B.parts[st.part];
    const rng = new Rng((B.seed + s * 7919) >>> 0);
    const use = usageOf(B, s);
    const n = B.storeys.length;
    const y = st.floor, ceil = (s + 1 < n ? B.storeys[s + 1].floor : B.top) - 0.28;
    const F = new Fit(rng, y, ceil, density);
    F.doors = s === 0 ? B.doors : [];
    const rect = { x0: p.x0 + WALL_T, x1: p.x1 - WALL_T, z0: p.z0 + WALL_T, z1: p.z1 - WALL_T };
    const plan = { use, rooms: [], walls: [], items: F.items, people: F.people, floorCol: FLOORS.concrete, wallCol: undefined, ceil };
    // kept clear: the stair core and its landings, the lift, the way in through each door
    const keepOut = [];
    const c = B.core;
    if (c) {
        keepOut.push([c.clear.x0 - 0.05, c.clear.z0 - 0.05, c.clear.x1 + 0.05, c.clear.z1 + 0.05]);
        F.block(c.clear.x0, c.clear.z0, c.clear.x1, c.clear.z1);
        if (c.lift) { const L = liftSpot(B); F.block(L.x - 1.2, L.z - 1.2, L.x + 1.2, L.z + 1.2); }
    }
    if (s === 0) for (const d of B.doors) {
        const hw = (d.a1 - d.a0) / 2 + 0.3, deep = d.kind === 'roller' || d.kind === 'slide' ? 6 : 1.7;
        const ax = d.x - d.tx * hw, az = d.z - d.tz * hw, bx = d.x + d.tx * hw - d.nx * deep, bz = d.z + d.tz * hw - d.nz * deep;
        F.block(ax, az, bx, bz);
    }
    // rooms
    const raw = [];
    const venue = B.special && B.special.venue ? B.special : null;      // a going-out place (game/venues.js)
    F.venue = venue;
    const fr = (venue && VFRONT[use]) || FRONT[use];
    if (fr) {
        plan.floorCol = FLOORS[fr[3]]; plan.floorKind = fr[3];
        let front = rect, back = null;
        if (fr[0] > 0 && Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) > 6.5) {
            // the back of the building is the side away from the first door
            const d = B.doors[0], share = fr[0];
            if (Math.abs(d.nx) > 0.5) {
                const at = d.nx > 0 ? rect.x0 + (rect.x1 - rect.x0) * share : rect.x1 - (rect.x1 - rect.x0) * share;
                back = d.nx > 0 ? { ...rect, x1: at } : { ...rect, x0: at }; front = d.nx > 0 ? { ...rect, x0: at } : { ...rect, x1: at };
                raw.push({ x0: at, z0: rect.z0, x1: at, z1: rect.z1, needGap: true, vault: use === 'bank' });
            } else {
                const at = d.nz > 0 ? rect.z0 + (rect.z1 - rect.z0) * share : rect.z1 - (rect.z1 - rect.z0) * share;
                back = d.nz > 0 ? { ...rect, z1: at } : { ...rect, z0: at }; front = d.nz > 0 ? { ...rect, z0: at } : { ...rect, z1: at };
                raw.push({ x0: rect.x0, z0: at, x1: rect.x1, z1: at, needGap: true, vault: use === 'bank' });
            }
        }
        plan.rooms.push({ ...front, role: fr[1] });
        if (back) plan.rooms.push({ ...back, role: fr[2] });
    } else {
        const U = USE[use] || USE.office;
        plan.floorCol = FLOORS[U[3]]; plan.floorKind = U[3];
        const lay = B.lay || null;
        // partitions meet the outer walls between the bays, not in a window
        const snapX = [], snapZ = [];
        if (lay) {
            const L = lay.parts[st.part];
            for (const c2 of L.faces[0].rows[st.si].cells) snapX.push(p.x0 + c2.a0);
            for (const c2 of L.faces[1].rows[st.si].cells) snapZ.push(p.z0 + c2.a0);
        }
        const leaves = [];
        bsp(rect, U[0], U[1], rng, snapX, snapZ, raw, leaves);
        leaves.sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
        leaves.forEach((r, i) => {
            let role = U[2][i % U[2].length];
            const area = (r.x1 - r.x0) * (r.z1 - r.z0);
            if (use === 'office' && area < 26 && role === 'openoffice') role = ['meeting', 'manager', 'kitchenette'][i % 3];
            if ((use === 'flat' || use === 'home' || use === 'homeup' || use === 'hotelrooms') && area < 7.5) role = 'bath';
            plan.rooms.push({ ...r, role });
        });
    }
    for (const w of raw) w.needGap = true;
    yield 'rooms';
    plan.gaps = [];
    plan.walls = finishWalls(raw, keepOut, rng, F, plan.gaps);
    // the strongroom door stands in the doorway of the vault
    const vw = raw.find((w) => w.vault && w.gap);
    if (vw) {
        const g = vw.gap, back = plan.rooms[1];
        const inX = g.horiz ? 0 : ((back.x0 + back.x1) / 2 < g.x ? -1 : 1), inZ = g.horiz ? ((back.z0 + back.z1) / 2 < g.z ? -1 : 1) : 0;
        plan.items.push({ t: 'vault', x: g.x, y, z: g.z, rot: Math.atan2(-inX, -inZ), use: 'vault', solid: true, force: true, rect: g.horiz ? [g.x - 0.6, g.z - 0.2, g.x + 0.6, g.z + 0.2] : [g.x - 0.2, g.z - 0.6, g.x + 0.2, g.z + 0.6], h: 2.3 });
    }
    // partitions are in the way of furniture too
    for (const w of plan.walls) F.block(w.x0 - 0.08, w.z0 - 0.08, w.x1 + 0.08, w.z1 + 0.08);
    // the lift, a light switch by the way in
    if (c && c.lift) { const L = liftSpot(B); plan.items.push({ t: 'liftdoor', x: L.x, y, z: L.z, rot: L.rot, use: 'lift' }); }
    {
        const sw = switchSpot(B, s);
        if (sw) plan.items.push({ t: 'switch', x: sw.x, y, z: sw.z, rot: sw.rot, use: 'switch' });
    }
    // furniture, room by room (the core's own rectangle is not a place for it)
    if (c) F.block(c.x0 - 0.1, c.z0 - 0.1, c.x1 + 0.1, c.z1 + 0.1);
    yield 'walls';
    let things = 0;
    for (let ri = 0; ri < plan.rooms.length; ri++) {
        const r = plan.rooms[ri], role = r.role;
        if (things > 40) { things = 0; yield 'furniture'; }
        const n0 = F.items.length, p0 = F.people.length;
        if (role === 'bedroom1') R.bedroom(F, r, { single: true });
        else if (role === 'hotelroom') R.bedroom(F, r, { hotel: true });
        else if (role === 'shop') R.shop(F, r, { buy: use === 'petrol' ? 'fuelshop' : 'buy', kind: shopKind(B, use), band: B.special && B.special.chain && CHAINS[B.special.chain] ? CHAINS[B.special.chain].band : undefined });
        else if (role === 'store') R.store(F, r, {});
        else if (V[role]) V[role](F, r, B);
        else if (role === 'dining') R.dining(F, r, { band: B.special && B.special.chain && CHAINS[B.special.chain] ? CHAINS[B.special.chain].band : undefined });
        else if (R[role]) R[role](F, r);
        // (which room a thing is in: only the rooms that can be seen are drawn)
        for (let i = n0; i < F.items.length; i++) F.items[i].room = ri;
        for (let i = p0; i < F.people.length; i++) F.people[i].room = ri;
        if (role === 'club' || role === 'vclub') plan.lampLevel = 0.3; else if (role === 'bar' || role === 'vbar' || role === 'varcade') plan.lampLevel = 0.6; else if (role === 'vhall') plan.lampLevel = 0.45;
        things += F.items.length - n0;
    }
    // (round 31, hd look: nothing through the ceiling) a column reaches exactly to the ceiling; anything else taller than
    // the room is drawn a little lower to fit under it (up to a quarter), or left out
    {
        let w = 0;
        for (let i = 0; i < F.items.length; i++) {
            const it = F.items[i];
            if (it.h > 0 && it.y !== undefined && it.y < plan.ceil - 0.5) {
                const room = plan.ceil - 0.01 - it.y;
                if (it.t === 'column') { it.sy = room / it.h; it.h = room; } else if (it.h > room) { if (it.h > room * 1.25) continue; it.sy = room / it.h; it.h = room; }
            }
            F.items[w++] = it;
        }
        F.items.length = w;
    }
    return plan;
}

// Where the lift doors are: in the middle of the long side of the core that has more room in front of it.
export function liftSpot(B) {
    const c = B.core, top = B.parts[B.roofPart];
    if (c.alongX) {
        const south = top.z1 - c.z1 > c.z0 - top.z0;
        return { x: (c.x0 + c.x1) / 2, z: south ? c.z1 + 0.04 : c.z0 - 0.04, rot: south ? 0 : Math.PI, nx: 0, nz: south ? 1 : -1 };
    }
    const east = top.x1 - c.x1 > c.x0 - top.x0;
    return { x: east ? c.x1 + 0.04 : c.x0 - 0.04, z: (c.z0 + c.z1) / 2, rot: east ? HALF : -HALF, nx: east ? 1 : -1, nz: 0 };
}

// The light switch: beside the first door on the ground floor, on the core by the stairs above.
function switchSpot(B, s) {
    if (s === 0 || !B.core) {
        const d = B.doors[0];
        if (!d || s !== 0) return null;
        const o = (d.a1 - d.a0) / 2 + 0.3, inn = WALL_T / 2 + 0.02;
        return { x: d.x + d.tx * o - d.nx * inn, z: d.z + d.tz * o - d.nz * inn, rot: Math.atan2(-d.nx, -d.nz) };
    }
    const c = B.core, L = liftSpot(B);
    const u = s % 2 === 0 ? 0.35 : c.run - 0.35;
    if (c.alongX) return { x: c.x0 + u, z: L.z, rot: L.rot };
    return { x: L.x, z: c.z0 + u, rot: L.rot };
}
