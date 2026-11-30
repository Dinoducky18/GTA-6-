// What a crash does to a car on the game's cheap model (no soft body: the setting off, the "Potato" button,
// or a traffic car that was hit while the soft bodies were all in use), and what a save keeps of a crash.
//
// The cheap model's own dent (Car.dent) is a shallow bowl round the point of contact. A crash at speed also
// folds the car here, the way the soft-body solver does it and to about the same depth (README "Soft-body
// vehicle physics", the table of crush by speed):
//   - the end that hit is pushed back over a crumple zone (deepest at the contact, nothing behind the zone: the
//     cabin holds), the bonnet or boot folding upwards in the middle and the wings splaying;
//   - a hit in the side pushes the doors in, a landing on the roof flattens it, a landing on the belly bends the floor;
//   - the glass in the zone cracks and breaks, the lamps there go out, the bonnet or boot springs open or (hit
//     hard enough) comes off, bumpers and mirrors come off, a door that was pushed in jams;
//   - a wheel in the zone is pushed back with it, leans, steers wrong from then on (Car.step reads wheel.toe)
//     and may burst.
// One pass over the car's vertices per crash, on the positions as they are; nothing is allocated.
//
//   crumple(car, lp, ld, impact)   lp: the point of contact in the body's frame (x left, y up from the road, z
//                                  forwards); ld: the way the metal is pushed (unit); impact: closing speed, m/s
//   repairCrumple(car)             wheels back where they were built (Car.repair calls it)
//   saveLook(car)                  what a save keeps of the car's damage (null for a car as new)
//   applyLook(car, look, damage)   ... put back on a new car of the same kind
//
// A save keeps, for a car on the cheap model, the crashes themselves (seven numbers each: the fold is worked
// out again from them), and for a soft body the solver's own state (node positions, rest lengths and broken
// beams, packed), with the glass, lamps, panels and tyres either way.

import * as THREE from 'three';
import { crackPane, breakLamp, detachPart, burstTyre, smoothSkin } from './carparts.js';
import { keepPanesOut } from './cage.js';
import { floorCar } from './groundfit.js';
import { addHit } from './carmaterial.js';

const MAX_OFF = 1.05;          // no vertex ends further than this from where it was built
// what the last fold cost, milliseconds: the shell, its normals, the panels and glass, the rest (test/crashlook.mjs reads it)
export const CRUMPLE_STATS = { shell: 0, normals: 0, panels: 0, rest: 0, folds: 0 };
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
const F = { lx: 0, ly: 0, lz: 0, dx: 0, dy: 0, dz: 1, d: 0, Z: 1, rx: 1, ry: 1, rz: 1, end: 0, side: 0, top: 0, H: 1.4, hw: 0.9 };
const _lp = new THREE.Vector3(), _ld = new THREE.Vector3(), _v = new THREE.Vector3();

// How deep a crash at v m/s crushes: an end, a side, the roof or the floor.
function depths(v) {
    F.endD = 0.9 * (1 - Math.exp(-(v / 17) * (v / 17)));
    F.sideD = 0.42 * (1 - Math.exp(-(v / 13) * (v / 13)));
    F.topD = 0.38 * (1 - Math.exp(-(v / 8) * (v / 8)));
}

function setField(car, lp, ld, impact) {
    const S = car.spec;
    const ax = Math.abs(ld.x), ay = Math.abs(ld.y), az = Math.abs(ld.z), sum = ax + ay + az || 1;
    depths(impact);
    let d = (F.endD * az + F.sideD * ax + F.topD * ay) / sum / (car.armour || 1);
    if (car.mass > 5000) d *= 0.7;                       // a lorry's frame
    F.d = d;
    F.end = az / sum; F.side = ax / sum; F.top = ay / sum;
    F.dx = ld.x; F.dy = ld.y; F.dz = ld.z;
    // (the point of contact is on the body: the game's box contact can report it up to a metre outside, when a
    // car seen once a frame has run that far into the other before the two are pushed apart)
    F.lx = clampTo(lp.x, 0, S.W / 2); F.ly = clampTo(lp.y, S.H / 2, S.H / 2); F.lz = clampTo(lp.z, 0, S.L / 2);
    F.H = S.H; F.hw = S.W / 2;
    if (az > 0.92) {
        // square on an end: the game's contact is a corner of the car's box, the wall met the whole width
        F.lx *= 0.3; F.rx = S.W * 1.6; F.ry = 2.4; F.rz = 1; F.Z = d + 0.9;
    } else if (az >= ax && az >= ay) { F.rx = 1.15; F.ry = 1.7; F.rz = 1; F.Z = d + 0.8; }
    else if (ax > 0.92) { F.lz *= 0.3; F.rx = 1; F.ry = 1.6; F.rz = S.L * 0.75; F.Z = d + 0.45; }       // (square on a side: as above)
    else if (ax >= ay) { F.rx = 1; F.ry = 1.5; F.rz = 1.7; F.Z = d + 0.45; }
    else { F.rx = 1.3; F.ry = 1; F.rz = 1.7; F.Z = d + 0.4; }
    return d;
}

// How far the metal at (x, y, z) (where it was built) is pushed, metres.
function pushAt(x, y, z) {
    const px = x - F.lx, py = y - F.ly, pz = z - F.lz;
    const s = px * F.dx + py * F.dy + pz * F.dz;
    if (s >= F.Z) return 0;
    const qx = (px - s * F.dx) / F.rx, qy = (py - s * F.dy) / F.ry, qz = (pz - s * F.dz) / F.rz;
    const r2 = qx * qx + qy * qy + qz * qz;
    if (r2 >= 1) return 0;
    const w = (1 - r2) * (1 - r2);
    const f = s <= 0 ? 1 : Math.pow(1 - s / F.Z, 1.5);
    F.s = s;
    return F.d * w * f;
}

// Move the vertices of one mesh (now: as they are; base: as built).
function fold(now, base) {
    let hit = false;
    const fd = F.end > 0.5, H = F.H, hw = F.hw;
    for (let i = 0; i < base.length; i += 3) {
        const x = base[i], y = base[i + 1], z = base[i + 2];
        let u = pushAt(x, y, z);
        if (u < 0.004) continue;
        hit = true;
        u *= 0.86 + 0.28 * Math.abs(Math.sin(x * 9 + z * 7 + y * 5));         // the creases of bent sheet
        let mx = F.dx * u, my = F.dy * u, mz = F.dz * u;
        if (fd) {
            // an end: the bonnet or boot lid folds up in the middle of the zone, the sills go down a little, the wings out
            const g = F.s <= 0 ? 0 : Math.sin(Math.PI * Math.min(1, F.s / F.Z));
            my += y > 0.42 * H ? u * 0.32 * g : -u * 0.05 * g;
            mx += (x > 0 ? 1 : -1) * u * 0.1 * g * Math.min(1, Math.abs(x) / hw);
        } else if (F.side > 0.5) {
            if (y > 0.72 * H) my += u * 0.15;                               // the roof bows
        } else mx += (x > 0 ? 1 : -1) * u * 0.15 * Math.min(1, Math.abs(x) / hw);   // roof or floor: the pillars splay
        // (no further from where it was built than MAX_OFF, or than it already is: a soft body may have taken it further)
        const lim = Math.max(MAX_OFF, Math.hypot(now[i] - x, now[i + 1] - y, now[i + 2] - z));
        let ox = now[i] + mx - x, oy = now[i + 1] + my - y, oz = now[i + 2] + mz - z;
        const ol = Math.hypot(ox, oy, oz);
        if (ol > lim) { const k = lim / ol; ox *= k; oy *= k; oz *= k; }
        now[i] = x + ox; now[i + 1] = y + oy; now[i + 2] = z + oz;
    }
    return hit;
}

function glassBase(car, mesh, src) {
    // (where the glass was built: kept with the car once a crash needs it)
    const m = car.crumpleGlass || (car.crumpleGlass = new Map());
    let b = m.get(mesh);
    if (!b) { b = Float32Array.from(src.attributes.position.array); m.set(mesh, b); }
    return b;
}

// o: { quiet: true } puts a kept crash back (no sound, nothing flies, panels and glass are set by the caller);
//    { soft: true } the car is a soft body just now (its wheels are the solver's);
//    { dent } the depth of the dent Car.crash made with it (kept with the crash, for a save)
export function crumple(car, lp, ld, impact, o) {
    if (!car.bodyGeo || !car.basePos || !car.spec || car.glb) return 0;
    const quiet = !!(o && o.quiet), soft = !!(o && o.soft) || !!car._soft;
    const d = setField(car, lp, ld, impact);
    if (d < 0.03) return 0;
    if (!quiet) {
        // what a save keeps: the crashes themselves (the hardest sixteen)
        const log = car.crushLog || (car.crushLog = []);
        // (the eighth number: the depth of the cheap model's own dent that went with it, Car.dent; 0 for a soft body)
        const e = [+lp.x.toFixed(3), +lp.y.toFixed(3), +lp.z.toFixed(3), +ld.x.toFixed(4), +ld.y.toFixed(4), +ld.z.toFixed(4), +impact.toFixed(2), +((o && o.dent) || 0).toFixed(4)];
        if (log.length < 16) log.push(e);
        else { let m = 0; for (let i = 1; i < log.length; i++) if (log[i][6] < log[m][6]) m = i; if (log[m][6] < impact) log[m] = e; }
    }
    const pos = car.bodyGeo.attributes.position;
    const t0 = now();
    const bent = fold(pos.array, car.basePos);
    const t1 = now();
    if (bent) { pos.needsUpdate = true; car.smoothNormals(); }
    const t2 = now();
    if (car.shellGlass && car.model.glass) { const a = car.shellGlass.geometry.attributes.position; if (fold(a.array, glassBase(car, car.shellGlass, car.model.glass))) a.needsUpdate = true; }
    const parts = car.parts || {};
    for (const name in parts) {
        const p = parts[name];
        if (p.gone) continue;
        const a = p.mesh.geometry.attributes.position;
        if (fold(a.array, p.base)) { a.needsUpdate = true; smoothSkin(p.mesh.geometry, p.base); }
        if (p.glass && p.def.glass) { const g = p.glass.geometry.attributes.position; if (fold(g.array, glassBase(car, p.glass, p.def.glass))) g.needsUpdate = true; }
    }
    keepPanesOut(car);
    floorCar(car);       // (no metal left in the road: groundfit.js)
    const t3 = now();
    CRUMPLE_STATS.shell = t1 - t0; CRUMPLE_STATS.normals = t2 - t1; CRUMPLE_STATS.panels = t3 - t2; CRUMPLE_STATS.rest = 0; CRUMPLE_STATS.folds++;
    // the wheels in the zone: pushed back with the metal, leaning, steering wrong
    const mw = car.model.wheels || [];
    for (let i = 0; i < mw.length && i < car.wheels.length && !soft; i++) {
        const w = car.wheels[i], m = mw[i];
        const u = pushAt(m.x, m.y !== undefined ? m.y : car.spec.wr, m.z);
        if (u < 0.05) continue;
        const k = Math.min(0.3, u * 0.6);
        w.x = clampTo(w.x + F.dx * k, m.x, 0.3); w.z = clampTo(w.z + F.dz * k, m.z, 0.3);
        const out = m.x > 0 ? 1 : -1;
        w.toe = clampTo((w.toe || 0) + out * (m.z > 0 ? 1 : -1) * (F.end > 0.5 ? 1 : 0.5) * Math.min(0.1, u * 0.5), 0, 0.14);
        w.lean = clampTo((w.lean || 0) - out * Math.min(0.2, u * 0.9), 0, 0.3);
        if (car.wheelMeshes[i]) car.wheelMeshes[i].pivot.rotation.z = w.lean;
        if (!quiet && u > 0.22 && car.burstTyre && Math.random() < 0.6) car.burstTyre(i);
    }
    if (quiet || !car.model.profile || car.model.lod !== 0) return d;
    // glass, lamps and panels in the zone
    const panes = car.model.panes || {};
    for (const name in panes) {
        const st = car.paneState[name] || 0, c = panes[name].c, u = pushAt(c[0], c[1], c[2]);
        if (name === 'ws') { if (u > 0.4 && st < 3) crackPane(car, name, 3); else if (u > 0.1 && st < 2) crackPane(car, name, 2); else if (u > 0.03 && st < 1) crackPane(car, name, 1); }
        else if (u > 0.09 && st < 2) crackPane(car, name, 2);
        else if (u > 0.03 && st < 1) crackPane(car, name, 1);
    }
    // the shock of a hard stop cracks the screen at that end even where the fold does not reach it
    if (F.end > 0.5 && d > 0.3) {
        const name = F.dz < 0 ? 'ws' : 'rw', st = car.paneState[name] || 0;
        if (panes[name]) { if (d > 0.6 && st < 2) crackPane(car, name, 2); else if (st < 1) crackPane(car, name, 1); }
    }
    const lamps = car.model.lamps || [];
    for (let i = 0; i < lamps.length; i++) { const l = lamps[i].pos; if (!car.lampOut.has(i) && pushAt(l[0], l[1], l[2]) > 0.04) breakLamp(car, i); }
    for (const name in parts) {
        const p = parts[name];
        if (p.gone) continue;
        const c = p.def.centre || p.def.hinge, u = pushAt(c[0], c[1], c[2]);
        if (u < 0.05) continue;
        if (p.def.loose) { if (u > (name.startsWith('mirror') ? 0.06 : 0.28)) detachPart(car, name, _v.set(F.dx, F.dy, F.dz)); continue; }
        if (!p.def.hinge || p.scripted) continue;
        const lid = name === 'bonnet' || name === 'boot';
        if (lid && u > 0.72) { detachPart(car, name, _v.set(F.dx, F.dy, F.dz)); continue; }
        if (!lid && F.side > 0.5 && u > 0.1) { p.jammed = true; p.latched = true; continue; }       // a door pushed in stays shut
        if (p.latched && !p.jammed && u > 0.1) { p.latched = false; p.vel = 2 + u * 8; if (car.fx && car.fx.onPartPop) car.fx.onPartPop(car, p); }
    }
    CRUMPLE_STATS.rest = now() - t3;
    return d;
}
// (round 15) At most one fold a frame. An explosion or a pile-up crashed several cars in the same
// physics step and each fold is a pass over every vertex of the car, its normals and its panels:
// 15-30 ms together on a laptop. The first fold of a frame (and any fold of the player's car) is
// done at once; the others wait their turn, one each following frame (pumpCrumples, called by the
// game's frame), a few frames late, which cannot be seen in the dust of the crash.
const _queue = [];
let _folds = 0, _first = null;
export function crumpleSoon(car, lp, ld, impact, o) {
    if (_folds < 1 || car === _first) { _folds++; return crumple(car, lp, ld, impact, o); }
    if (_queue.length < 24) _queue.push({ car, lx: lp.x, ly: lp.y, lz: lp.z, dx: ld.x, dy: ld.y, dz: ld.z, impact, o });
    return 0;
}
// once a frame: first is the car the player is in; vehicles the cars still in the world
export function pumpCrumples(first, vehicles) {
    const busy = _folds > 0;
    _folds = 0; _first = first || null;
    if (busy) return;            // (this frame has folded a car already)
    while (_queue.length) {
        const q = _queue.shift();
        if (vehicles && !vehicles.includes(q.car)) continue;
        _folds = 1;
        crumple(q.car, _lp.set(q.lx, q.ly, q.lz), _ld.set(q.dx, q.dy, q.dz), q.impact, q.o);
        break;
    }
}

// Ahead of a car's first crash, one piece per call (game/crashfx.js does it for the car the player drives, a
// piece a frame): the copies of the glass as built, and one pass of the fold over each mesh with a depth of
// nothing, so that the first real one does not run as cold code (it was 30 ms in the frame of the first
// crash, 4 ms in later ones). Returns false when there is nothing left to do.
export function warmCrumple(car, step) {
    if (!car.bodyGeo || !car.basePos || !car.spec || car.glb) return false;
    F.d = 0; F.Z = 1; F.rx = F.ry = F.rz = 3; F.lx = F.ly = F.lz = 0; F.dx = 0; F.dy = 0; F.dz = -1; F.end = 1; F.side = 0; F.top = 0; F.H = car.spec.H; F.hw = car.spec.W / 2;
    if (step === 0) { fold(car.bodyGeo.attributes.position.array, car.basePos); return true; }
    if (step === 1) { if (car.shellGlass && car.model.glass) fold(car.shellGlass.geometry.attributes.position.array, glassBase(car, car.shellGlass, car.model.glass)); return true; }
    const names = car.parts ? Object.keys(car.parts) : [], p = car.parts ? car.parts[names[step - 2]] : null;
    if (!p) return false;
    fold(p.mesh.geometry.attributes.position.array, p.base);
    if (p.glass && p.def.glass) fold(p.glass.geometry.attributes.position.array, glassBase(car, p.glass, p.def.glass));
    return true;
}

function clampTo(v, mid, range) { return v < mid - range ? mid - range : v > mid + range ? mid + range : v; }

// The wheels back where they were built (the body and its panels are reset by Car.repair and repairParts).
export function repairCrumple(car) {
    car.crushLog = null;
    car.softSkin = null;            // (cage.js: the mesh is as built again, so is the cage it last followed)
    // a soft body's kept state goes with the repair (or the car would be crushed again the next time it is one),
    // and panels the solver had moved go back to their mounts
    car._softSaved = null; car._softExtra = 0;
    for (const name in car.parts || {}) {
        const p = car.parts[name], at = p.def.hinge || p.def.centre;
        if (p.softMoved || p.softState) { p.pivot.quaternion.identity(); if (at) p.pivot.position.set(at[0], at[1], at[2]); }
        p.softMoved = false; p.softState = 0; p.swing = 0; p.swingV = 0;
    }
    const mw = (car.model && car.model.wheels) || [];
    for (let i = 0; i < mw.length && i < car.wheels.length; i++) {
        const w = car.wheels[i];
        w.x = mw[i].x; w.z = mw[i].z; w.toe = 0; w.lean = 0;
        if (car.wheelMeshes[i]) car.wheelMeshes[i].pivot.rotation.z = 0;
    }
    if (car.crashFx) { car.crashFx.stall = 0; car.crashFx.steam = 0; }
}

// ---------------------------------------------------------------------- what a save keeps
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < bytes.length ? B64[c & 63] : '=');
    }
    return s;
}
function fromB64(s) {
    const n = Math.floor(s.length / 4) * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0), out = new Uint8Array(n);
    for (let i = 0, o = 0; i < s.length; i += 4) {
        const a = B64.indexOf(s[i]), b = B64.indexOf(s[i + 1]), c = B64.indexOf(s[i + 2]), d = B64.indexOf(s[i + 3]);
        if (o < n) out[o++] = (a << 2) | (b >> 4);
        if (o < n) out[o++] = ((b & 15) << 4) | (c >> 2);
        if (o < n) out[o++] = ((c & 3) << 6) | d;
    }
    return out;
}
const pack16 = (arr, scale, signed) => {
    const t = signed ? new Int16Array(arr.length) : new Uint16Array(arr.length);
    for (let i = 0; i < arr.length; i++) t[i] = Math.round(arr[i] / scale);
    return toB64(new Uint8Array(t.buffer));
};
const unpack16 = (s, scale, signed) => {
    const b = fromB64(s), t = signed ? new Int16Array(b.buffer, 0, b.length >> 1) : new Uint16Array(b.buffer, 0, b.length >> 1), out = new Float32Array(t.length);
    for (let i = 0; i < t.length; i++) out[i] = t[i] * scale;
    return out;
};

// The solver's state of a damaged soft body (softbody_vehicle.js saveDamage), packed: node positions and the
// cage to half a millimetre, rest lengths to a tenth (or less finely for a vehicle with beams over 6.5 m).
export function packSoft(d) {
    if (!d || !d.shape || !d.restLen) return null;
    let longest = 0;
    for (let i = 0; i < d.restLen.length; i++) if (d.restLen[i] > longest) longest = d.restLen[i];
    const rs = longest > 6.5 ? Math.ceil(longest / 6.5) * 1e-4 : 1e-4;
    const bits = new Uint8Array(Math.ceil(d.broken.length / 8));
    for (let i = 0; i < d.broken.length; i++) if (d.broken[i]) bits[i >> 3] |= 1 << (i & 7);
    for (let i = 0; i < d.shape.length; i++) if (!(Math.abs(d.shape[i]) < 16)) return null;        // (a body that has come apart is not kept)
    return {
        n: d.shape.length, nb: d.restLen.length, s: pack16(d.shape, 5e-4, true), rs, r: pack16(d.restLen, rs, false), b: toB64(bits), t: Array.from(d.burst || []),
        p: Math.round(d.plastic), g: Array.from(d.gEnergy || [], (v) => Math.round(v)), bd: +(d.baseDamage || 0).toFixed(3), d: +(d.damage || 0).toFixed(3), c: d.cage ? pack16(d.cage, 5e-4, true) : null,
    };
}
export function unpackSoft(k) {
    if (!k || !k.s || !k.r) return null;
    const shape = unpack16(k.s, 5e-4, true), restLen = unpack16(k.r, k.rs || 1e-4, false);
    if (shape.length !== k.n || restLen.length !== k.nb) return null;
    const bits = fromB64(k.b || ''), broken = new Uint8Array(k.nb);
    for (let i = 0; i < k.nb; i++) broken[i] = (bits[i >> 3] >> (i & 7)) & 1;
    return { shape, restLen, broken, burst: Uint8Array.from(k.t || []), plastic: k.p || 0, gEnergy: Float64Array.from(k.g || []), baseDamage: k.bd || 0, damage: k.d || 0, cage: k.c ? unpack16(k.c, 5e-4, true) : null };
}

// What a save keeps of a car's damage; null for a car as new.
export function saveLook(car) {
    if (!car || car.type !== 'car' || !car.paneState) return null;
    const soft = car._soft ? car._soft.handle.saved : car._softSaved;
    const o = { v: 1, kind: car.kind };
    let any = false;
    if (car.crushLog && car.crushLog.length) { o.hits = car.crushLog; any = true; }
    if (soft && (soft.plastic > 50 || (soft.broken && soft.broken.some((b) => b)))) { const k = packSoft(soft); if (k) { o.soft = k; o.extra = +(car._soft ? car._soft.dmgExtra : car._softExtra || 0).toFixed(3); any = true; } }
    const panes = {};
    for (const name in car.paneState) if (car.paneState[name]) { panes[name] = car.paneState[name]; any = true; }
    o.panes = panes;
    if (car.lampOut && car.lampOut.size) { o.lamps = Array.from(car.lampOut); any = true; }
    const parts = {};
    for (const name in car.parts) {
        const p = car.parts[name];
        const st = p.gone || (p.softState || 0) >= 1.5 ? 2 : p.jammed ? 3 : (p.softState || 0) >= 0.5 || (!p.latched && !p.scripted) ? 1 : 0;
        if (st) { parts[name] = st; any = true; }
    }
    o.parts = parts;
    const flat = car.wheels.map((w, i) => (w.flat || (car.burst && car.burst[i]) ? 1 : 0));
    if (flat.some((f) => f)) { o.flat = flat; any = true; }
    return any ? o : null;
}

// Put kept damage back on a new car of the same kind. damage: the number the save holds (0 to 2).
export function applyLook(car, look, damage) {
    if (!car || !look || look.v !== 1 || look.kind !== car.kind || !car.paneState) return false;
    const fx = car.fx;
    car.fx = null;                  // (nothing flies and nothing sounds: this is how the car was left)
    try {
        if (damage > 0) car.damage = damage;
        for (const h of look.hits || []) {
            if (!Array.isArray(h) || h.length < 7 || !h.every((v) => Number.isFinite(v))) continue;
            _lp.set(h[0], h[1], h[2]); _ld.set(h[3], h[4], h[5]).normalize();
            // (the cheap model's own dent first, as in the crash; replaying: the panels are not asked again)
            if (h[7] > 0 && car.dent) { car.replaying = true; try { car.dent(_lp, _ld, Math.min(0.35, h[7])); } finally { car.replaying = false; } }
            crumple(car, _lp, _ld, h[6], { quiet: true });
            if (!(h[7] > 0)) addHit(car.material, h[0], h[1], h[2], 0.6);       // (the paint scratched there; the dent does it itself)
        }
        if (look.hits && look.hits.length) car.crushLog = look.hits.slice(0, 16);
        const soft = unpackSoft(look.soft);
        if (soft) { car._softSaved = soft; car._softExtra = look.extra || 0; }
        for (const name in look.parts || {}) {
            const p = car.parts[name], st = look.parts[name];
            if (!p) continue;
            if (st === 2) { p.gone = true; p.pivot.visible = false; }
            else if (st === 3) p.jammed = true;
            else if (st === 1 && p.def.hinge) { p.latched = false; p.angle = 0.12; }
        }
        for (const name in look.panes || {}) { const lv = look.panes[name]; if (lv >= 1) crackPane(car, name, 1); if (lv >= 2) crackPane(car, name, 2); if (lv >= 3) crackPane(car, name, 3); }
        for (const i of look.lamps || []) breakLamp(car, i);
        (look.flat || []).forEach((f, i) => { if (f) burstTyre(car, i); });
    } finally { car.fx = fx; }
    return true;
}

// A car that a save (or a character who was away) held damaged: the look that was kept if there is one, else
// (an older save, a vehicle with no look) dents to match the number as before.
// softOn: soft-body cars are on (a kept soft body then takes its own shape again once the solver has the car,
// half a second on, and nothing else is put on the mesh).
export function restoreDamage(car, damage, look, softOn) {
    if (!car || !(damage > 0.05)) return;
    const ok = look ? applyLook(car, look, damage) : false;
    if (ok && ((look.hits && look.hits.length) || (look.soft && softOn && car._softSaved))) return;
    if (car.applySavedDamage) car.applySavedDamage(damage); else car.damage = damage;
}
