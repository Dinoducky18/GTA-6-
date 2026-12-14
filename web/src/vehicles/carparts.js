// The parts of a car that move or come off: doors, bonnet and boot on their hinges,
// bumpers and mirrors that can be knocked loose, glass that cracks and breaks, lamps that
// go out, tyres that burst. The body generator (carbody.js) cuts the panels; this file
// hangs them on a car, dents them with the body, and lets a crash do its work on them.
//
// It also holds the cage interface for the soft-body solver (see deformByCage below and
// "Deforming a vehicle with a cage" in web/README.md).

import * as THREE from 'three';
import { clutterGeometry, CLUTTER_VARIANTS } from './carclutter.js';
import { hintedMaterial, merge } from '../core/geom.js';
import { brandTexture, LIVERIES } from '../world/brands/atlas.js';
import { panel } from '../world/brands/kit.js';
// (round 30, details) the things left in cars carry real labels: one material with the brand texture, shared by every car
let BRAND_CAR = null;
export const brandCarMaterial = () => BRAND_CAR || (BRAND_CAR = hintedMaterial({ map: brandTexture() }));
import { buildWheel, buildCaliper } from './wheels.js';
import { applyGlb } from './carglb.js';
import { applySoftCage, bindSoftCage, setSmoothSkin } from './cage.js';
import { MINI } from '../core/edition.js';

const _v = new THREE.Vector3();

// ------------------------------------------------------------------ glass
let crackTex = null;
function crackTexture() {
    if (crackTex) return crackTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
    // right half: an impact star with rings (the left half stays clear)
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    g.strokeStyle = '#fff'; g.lineCap = 'round';
    const cx = 256 + 110 + rnd() * 40, cy = 110 + rnd() * 40;
    for (let i = 0; i < 26; i++) {
        let a = (i / 26) * Math.PI * 2 + rnd() * 0.2, x = cx, y = cy;
        g.lineWidth = 1 + rnd() * 1.6;
        g.beginPath(); g.moveTo(x, y);
        const steps = 5 + Math.floor(rnd() * 5);
        for (let k = 0; k < steps; k++) { a += (rnd() - 0.5) * 0.5; const l = 14 + rnd() * 30; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); }
        g.stroke();
    }
    g.lineWidth = 1;
    for (let r = 14; r < 150; r += 10 + rnd() * 16) {
        g.beginPath();
        for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, rr = r * (0.85 + rnd() * 0.3); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i === 0 || rnd() < 0.22) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    crackTex = new THREE.CanvasTexture(c);
    crackTex.wrapS = crackTex.wrapT = THREE.ClampToEdgeWrapping;
    return crackTex;
}

// Tinted glass you can see through: the reflections of the sky stay at full strength
// however clear the glass is. The red channel of the map is the crack pattern.
export function glassMaterial(tint = 0.3) {
    const mat = new THREE.MeshStandardMaterial({
        color: 0x161d22, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
        map: crackTexture(), envMapIntensity: 1.6,
    });
    mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
            float crack = texture2D(map, vMapUv).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.88, 0.92), crack);
            diffuseColor.a = max(diffuseColor.a, crack * 0.92);`)
            .replace('#include <opaque_fragment>', `
            // glass reflects more the more it is seen edge on
            float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
            diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.75);
            #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'carglass';
    setTint(mat, tint);
    return mat;
}
export function setTint(mat, tint) {
    mat.opacity = 0.2 + 0.72 * Math.min(1, Math.max(0, tint));
    mat.userData.tint = tint;
}

// ------------------------------------------------------------------ hanging the parts on a car
export function attachParts(car) {
    const model = car.model;
    car.parts = {};
    car.glassMat = null;
    if (!model.parts || model.lod !== 0 || !model.profile) return;
    car.smoothParts = () => { for (const p of Object.values(car.parts)) if (!p.gone) smoothSkin(p.mesh.geometry, p.base); };
    const gm = car.glassMat = glassMaterial(car.opts.tint ?? 0.3);
    const paneMesh = {};
    const addGlass = (geo, parent, offset, panel) => {
        if (!geo) return null;
        const m = new THREE.Mesh(geo.clone(), gm);
        m.renderOrder = 3;
        if (offset) m.position.copy(offset).negate();
        parent.add(m);
        paneMesh[panel] = m;
        return m;
    };
    car.shellGlass = addGlass(model.glass, car.body, null, 'shell');
    for (const [name, p] of Object.entries(model.parts)) {
        const pivot = new THREE.Group();
        pivot.name = name;
        const h = p.hinge || p.centre || [0, 0, 0];
        pivot.position.set(h[0], h[1], h[2]);
        const mesh = new THREE.Mesh(p.geometry.clone(), car.material);
        mesh.geometry.userData.skinVerts = p.geometry.userData.skinVerts;
        mesh.castShadow = true;
        mesh.position.set(-h[0], -h[1], -h[2]);
        pivot.add(mesh);
        const glass = addGlass(p.glass, pivot, pivot.position, name);
        car.body.add(pivot);
        car.parts[name] = {
            name, def: p, pivot, mesh, glass, base: Float32Array.from(mesh.geometry.attributes.position.array),
            angle: 0, vel: 0, target: 0, latched: true, gone: false, hp: 1,
        };
    }
    // free the car's own buffers when it leaves the game (wheels are shared and stay)
    car.dispose = () => { car.body.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); car.material.dispose(); gm.dispose(); };
    // the cabin's moving pieces (carcabin.js): the steering wheel turns, the needles follow speed, revs and
    // fuel; the column cover and the panel under the dash can be taken off (car.cockpit.columnCover.visible = false)
    car.cockpit = {};
    for (const [name, m] of Object.entries(model.moving || {})) {
        const mesh = new THREE.Mesh(m.geometry, car.material);
        mesh.position.set(m.at[0], m.at[1], m.at[2]);
        mesh.rotation.set(m.rot[0], m.rot[1], m.rot[2]);
        mesh.userData.sweep = m.sweep || null;
        car.body.add(mesh);
        car.cockpit[name] = mesh;
    }
    // (round 28) a few things left in the car: one of the model's variations, shared by every car that has it
    if (!car.glb && car.opts.clutter !== false) {
        const geo = clutterGeometry(model, Math.floor(Math.random() * CLUTTER_VARIANTS));
        if (geo) { const m = new THREE.Mesh(geo.clone(), brandCarMaterial()); m.name = 'clutter'; car.body.add(m); car.cockpit.clutter = m; }      // (its own copy: a crash bends it with the cabin)
    }
    // (round 30, details) a box truck's sides and back in a brand's livery (Coca-Cola, Pepsi, Frito-Lay, FedEx, UPS, Amazon,
    // Publix): three thin panels on the cargo box, one draw call, near the player only (the far copies stay plain)
    const PB = model.profile && model.profile.box;
    if (!car.glb && PB && !PB.plain && !PB.tank && !PB.stripe && model.xMid !== undefined && car.opts.livery !== false) {
        const id = car.opts.brand || LIVERIES[Math.floor(Math.random() * LIVERIES.length)];
        const len = PB.x1 - PB.x0, h = PB.y1 - PB.y0, zc = model.xMid - (PB.x0 + PB.x1) / 2, y0 = PB.y0 + h * 0.06;
        const geo = merge([panel(id, len * 0.94, h * 0.86, PB.w / 2 + 0.008, y0, zc, Math.PI / 2, 0.006)[0], panel(id, len * 0.94, h * 0.86, -PB.w / 2 - 0.008, y0, zc, -Math.PI / 2, 0.006)[0], panel(id, PB.w * 0.8, h * 0.5, 0, PB.y0 + h * 0.4, zc - len / 2 - 0.008, Math.PI, 0.006)[0]]);
        const m = new THREE.Mesh(geo, brandCarMaterial()); m.name = 'livery'; car.body.add(m); car.livery = { id, mesh: m };
    }
    car.paneMesh = paneMesh;
    car.paneState = {};
    car.lampOut = new Set();
    car.burst = [false, false, false, false];
    // for the soft-body solver's hook (cage.js): the whole body follows its cage
    car.setCage = (cage, handle, normals) => applySoftCage(car, cage, handle, normals);
    car.bindCage = (handle, count) => bindSoftCage(car, handle, count);       // the binding for it, a few hundred vertices at a time
    car.burstTyre = (i) => burstTyre(car, i);
    addCalipers(car);
    // a model from a file (web/assets/cars/<id>.glb) takes the generated body's place
    if (applyGlb(car)) for (const wm of car.wheelMeshes) if (wm.pivot.userData.cal) wm.pivot.userData.cal.visible = false;
}

function addCalipers(car) {
    const S = car.spec;
    const P = car.profile || {};
    const colour = P.caliper ?? (P.tier === 'Supercar' || P.cls === 'muscle' ? (P.tier === 'Supercar' && P.price > 100000 ? 0xd8a010 : 0xb01414) : 0x8a8d92);      // (round 20: bare cast calipers, seen behind the spokes)
    car.wheelMeshes.forEach((wm, i) => {
        if (wm.pivot.userData.cal) return;
        const w = car.model.wheels[i];
        const g = buildCaliper(w ? w.r : S.wr, w ? w.w : S.tw, colour, car.rim);
        const c = new THREE.Mesh(g, car.wheelMat);
        if (!car.model.wheels[i].left) c.scale.x = -1;
        wm.pivot.add(c);
        wm.pivot.userData.cal = c;
    });
}

// Open or shut a hinged part by hand (the animations use this): 0 shut, 1 fully open.
export function setPartOpen(car, name, amount) {
    const p = car.parts && car.parts[name];
    if (!p || p.gone || !p.def.hinge || (p.jammed && amount > 0)) return false;
    p.target = amount;
    p.latched = true;
    if (amount > 0) p.scripted = true;
    return true;
}
export function partOpen(car, name) {
    const p = car.parts && car.parts[name];
    return p && p.def.hinge ? Math.abs(p.angle) / p.def.max : 0;
}

// ------------------------------------------------------------------ every frame
// (round 16: adt is the time to animate by, all of it since the last time; -1 when the car's animation waits this frame
// (core/animlod.js): then only the lamps' state is brought up to date)
export function updateParts(car, dt, adt = dt) {
    if (!car.parts || !car.model.profile) return;
    if (car.glassMat && car.material.userData.uTint.value !== car.glassMat.userData.tint) setTint(car.glassMat, car.material.userData.uTint.value);
    if (car.wheelMeshes.length && !car.wheelMeshes[0].pivot.userData.cal && !car.glb) addCalipers(car);
    if (car.glbPaint) car.glbPaint.color.copy(car.material.userData.uPaint.value);
    // reversing lamps and indicators ride in the lamp state
    const u = car.material.userData.uState.value;
    if (car.gear < 0) u.y += 2;
    // the driver indicates when turning in at town speeds (and for a moment after)
    if (car.driver === 'player') {
        const st = car.controls.steer, sp = car.speed;
        if (Math.abs(st) > 0.55 && sp > 1.5 && sp < 17) { car.indicator = st > 0 ? 2 : 1; car.indHold = 0.9; }
        else if ((car.indHold = (car.indHold || 0) - dt) <= 0) car.indicator = 0;
    }
    u.w = car.indicator || 0;
    car.material.userData.uTime.value = car.fxTime = (car.fxTime || 0) + dt;
    if (adt < 0) return;
    dt = adt;
    // the steering wheel and the instruments
    const ck = car.cockpit;
    if (ck && ck.steer) {
        ck.steer.rotation.z = car.wheelTurn();
        const needle = (m, f) => { if (m) { const sw = m.userData.sweep; m.rotation.z = sw[0] + (sw[1] - sw[0]) * Math.min(1, Math.max(0, f)); } };
        needle(ck.speed, car.speedKmh / 260);
        needle(ck.revs, (car.driver || car.hasDriver ? car.rpm : 0) / 8000);
        needle(ck.fuel, car.fuel ?? 0.6);
    }
    // accelerations in the car's own frame drive the loose panels
    const fw = car.forward(_v);
    const vF = car.vel.dot(fw);
    const aF = dt > 0 ? Math.max(-30, Math.min(30, (vF - (car._vF ?? vF)) / dt)) : 0;
    car._vF = vF;
    const aLat = car.angVel.y * vF;
    for (const p of Object.values(car.parts)) {
        if (p.gone || !p.def.hinge || p.softMoved) continue;
        const max = p.def.max;
        if (p.latched) {
            const want = p.target * max;
            const d = want - p.angle;
            p.angle += Math.sign(d) * Math.min(Math.abs(d), dt * 3.2);
            if (p.target === 0 && p.angle < 0.001) p.scripted = false;
        } else {
            let drive = 0, rest = 0.12;
            if (p.name === 'bonnet') { drive = -aF * 0.5 + Math.abs(vF) * 0.06; rest = 0.2; }
            else if (p.name === 'boot') { drive = aF * 0.45 + Math.abs(vF) * 0.02; rest = 0.25; }
            else { drive = (p.name.endsWith('L') ? -aLat : aLat) * 0.35 - Math.max(0, aF) * 0.3 + Math.max(0, -aF) * 0.4; rest = 0.2; }
            p.vel += (drive * 3 - (p.angle - rest) * 14 - p.vel * 2.2) * dt;
            p.angle += p.vel * dt;
            if (p.angle < 0.03) { p.angle = 0.03; p.vel = Math.abs(p.vel) * 0.35; }
            if (p.angle > max) { p.angle = max; p.vel = -Math.abs(p.vel) * 0.3; }
        }
        const a = p.angle * p.def.sign;
        if (p.def.axis[0]) p.pivot.rotation.x = a; else p.pivot.rotation.y = a;
    }
    // wheel hubs moved by the soft-body cage (cage.js)
    if (car.cage && car.hubMoved) for (let i = 0; i < 4; i++) car.wheelMeshes[i].pivot.position.add(car.cage.hubOffset(i, _v));
    // a burst tyre rides lower and wobbles
    for (let i = 0; i < 4; i++) if (car.burst[i]) {
        const wm = car.wheelMeshes[i];
        wm.pivot.position.y -= car.spec.wr * 0.1;
        wm.pivot.rotation.z = Math.sin(car.wheels[i].spin) * 0.05;
    }
}

// ------------------------------------------------------------------ dents
function dentGeometry(geo, base, lp, ld, amount) {
    const pos = geo.attributes.position.array;
    const R = 0.55 + amount * 2.2, R2 = R * R, maxIn = 0.3;
    let hit = false;
    for (let i = 0; i < pos.length; i += 3) {
        const dx = base[i] - lp.x, dy = base[i + 1] - lp.y, dz = base[i + 2] - lp.z;
        const d2 = dx * dx + dy * dy * 1.6 + dz * dz;
        if (d2 > R2) continue;
        hit = true;
        const f = 1 - Math.sqrt(d2) / R;
        const push = amount * f * f * (0.8 + 0.4 * Math.sin(base[i] * 37 + base[i + 2] * 23));
        const was = Math.max(maxIn, Math.hypot(pos[i] - base[i], pos[i + 1] - base[i + 1], pos[i + 2] - base[i + 2]));      // (a fold from an earlier crash is not taken back)
        pos[i] += ld.x * push; pos[i + 1] += (ld.y - 0.25) * push * 0.4; pos[i + 2] += ld.z * push;
        const ox = pos[i] - base[i], oy = pos[i + 1] - base[i + 1], oz = pos[i + 2] - base[i + 2];
        const ol = Math.hypot(ox, oy, oz);
        if (ol > was) { const k = was / ol; pos[i] = base[i] + ox * k; pos[i + 1] = base[i + 1] + oy * k; pos[i + 2] = base[i + 2] + oz * k; }
    }
    if (hit) { geo.attributes.position.needsUpdate = true; smoothSkin(geo, base); }
    return hit;
}

// Smooth normals over a panel's skin (welded by where its points started).
// (round 26) Which vertices of a panel's skin are one point: worked out once per model (a panel's geometry shares its userData
// with the model's, three.js copies it by reference) and ahead of the first crash where it can be (game/collide.js readyParked):
// in the frame of a crash it was up to 25 ms for a car of a model not yet crashed.
export function skinWeld(geo, base) {
    const n = geo.userData.skinVerts || 0;
    if (!n || geo.userData.weld) return geo.userData.weld || null;
    smoothSkin(geo, base, true);
    return geo.userData.weld;
}
export function smoothSkin(geo, base, weldOnly = false) {
    const n = geo.userData.skinVerts || 0;
    if (!n) return;
    let w = geo.userData.weld;
    if (!w) {
        const map = new Map();
        w = geo.userData.weld = new Int32Array(n);
        for (let i = 0; i < n; i++) {
            // (the position in millimetres as one number, three 16-bit fields: no string per vertex)
            const key = ((Math.round(base[i * 3] * 1000) + 32768) * 65536 + (Math.round(base[i * 3 + 1] * 1000) + 32768)) * 65536 + (Math.round(base[i * 3 + 2] * 1000) + 32768);
            let id = map.get(key);
            if (id === undefined) { id = map.size; map.set(key, id); }
            w[i] = id;
        }
        geo.userData.weldN = new Float32Array(map.size * 3);
    }
    if (weldOnly) return;
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, acc = geo.userData.weldN;
    acc.fill(0);
    for (let t = 0; t < n; t += 3) {
        const a = t * 3, b = a + 3, c = a + 6;
        const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
        const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        for (let k = 0; k < 3; k++) { const id = w[t + k] * 3; acc[id] += nx; acc[id + 1] += ny; acc[id + 2] += nz; }
    }
    for (let i = 0; i < n; i++) {
        const id = w[i] * 3, l = Math.hypot(acc[id], acc[id + 1], acc[id + 2]) || 1;
        nor[i * 3] = acc[id] / l; nor[i * 3 + 1] = acc[id + 1] / l; nor[i * 3 + 2] = acc[id + 2] / l;
    }
    geo.attributes.normal.needsUpdate = true;
}

setSmoothSkin(smoothSkin);

const dist = (c, lp) => Math.hypot(c[0] - lp.x, c[1] - lp.y, c[2] - lp.z);

// A crash at lp (body coordinates), pushed along ld, of strength `amount` (0.01 a tap,
// 0.1 a hard hit, 0.35 the most one impact gives).
// (shapeOnly: the panels are dented and nothing else is asked of them: a kept crash put back on a loaded car)
export function dentParts(car, lp, ld, amount, shapeOnly = false) {
    if (!car.parts || !car.model.profile || car.model.lod !== 0) return;
    // (round 29) a body from a model file: its body through its dent cage, its panels (doors, lids, bumpers) as pieces
    // that dent, pop open and come off as the generated ones do, its panes and lamps through carglb.js's hooks
    if (car.glb && car.dentGlb) car.dentGlb(lp, ld, amount);
    if (car.glb && !car.glbRig) return;
    const fx = car.fx;
    const rnd = Math.random;
    for (const p of Object.values(car.parts)) {
        if (p.gone) continue;
        const near = dist(p.def.centre || p.def.hinge, lp);
        const reach = p.name.startsWith('bumper') ? 1.3 : p.name.startsWith('mirror') ? 0.7 : 1.5;
        if (near > reach + amount * 2) continue;
        if (car.glbRig) { if (car.dentGlbPiece) car.dentGlbPiece(p, lp, ld, amount); } else dentGeometry(p.mesh.geometry, p.base, lp, ld, amount);
        if (shapeOnly) continue;
        p.hp -= amount * (p.def.loose ? 2.6 : 1.4) * (1.2 - Math.min(1, near / reach));
        if (p.def.loose) {
            if (p.hp < 0 || (p.name.startsWith('mirror') && amount > 0.05 && rnd() < 0.7)) detachPart(car, p.name, ld);
        } else if (p.latched && !p.scripted && amount > 0.045 && (p.hp < 0.55 || rnd() < amount * 3)) {
            // a door that is hit square on may be bent in its frame and stay shut for good; otherwise the catch gives
            if (p.name.startsWith('door') && !p.jammed && amount > 0.12 && near < 0.6 && rnd() < 0.45) p.jammed = true;
            else if (!p.jammed) { p.latched = false; p.vel = 2 + amount * 20; if (fx && fx.onPartPop) fx.onPartPop(car, p); }
        }
    }
    if (shapeOnly) return;
    // glass: crack first, then break
    for (const [name, pane] of Object.entries(car.model.panes || {})) {
        const st = car.paneState[name] || 0;
        if (st >= 2) continue;
        const d = dist(pane.c, lp);
        if (d > 1.0 + amount * 3) continue;
        const force = amount * (1.4 - Math.min(1, d / 1.2));
        if (st === 0 && force > 0.035) crackPane(car, name, 1);
        else if (st === 1 && force > 0.07) crackPane(car, name, 2);
    }
    // lamps go out
    for (let i = 0; i < car.model.lamps.length; i++) {
        const l = car.model.lamps[i];
        if (car.lampOut.has(i) || amount < 0.04 || dist(l.pos, lp) > 0.55 + amount * 1.5) continue;
        breakLamp(car, i);
    }
    // tyres
    for (let i = 0; i < 4; i++) {
        const w = car.model.wheels[i];
        if (car.burst[i] || amount < 0.11) continue;
        if (Math.hypot(w.x - lp.x, w.z - lp.z) < 0.75 && rnd() < amount * 4) burstTyre(car, i);
    }
}

export function breakLamp(car, i) {
    const l = car.model.lamps[i];
    if (!l || car.lampOut.has(i)) return;
    car.lampOut.add(i);
    if (car.glbLamp) car.glbLamp(i);
    const part = l.panel === 'shell' ? null : car.parts[l.panel];
    const geo = part ? part.mesh.geometry : car.bodyGeo;
    const off = l.panel === 'shell' ? car.model.bodyVerts : (part.def.geometry.userData.skinVerts || 0);
    const mt = geo.attributes.aMat.array, col = geo.attributes.color.array;
    for (let v = off + l.start; v < off + l.start + l.count; v++) { mt[v * 4 + 3] = 0; mt[v * 4 + 1] = 0.5; col[v * 3] *= 0.25; col[v * 3 + 1] *= 0.25; col[v * 3 + 2] *= 0.25; }
    geo.attributes.aMat.needsUpdate = true; geo.attributes.color.needsUpdate = true;
}

// Returns true if the tyre was whole until now. The wheel's own flag (flat) is what the
// physics reads: that corner sags, grips badly and drags.
export function burstTyre(car, i) {
    if (!car.burst || car.burst[i] || !car.wheels[i]) return false;
    car.burst[i] = true;
    car.wheels[i].flat = true;
    const mesh = car.wheelMeshes[i].spin.children[0];
    const w = car.model.wheels[i];
    if (mesh) mesh.geometry = buildWheel(w.r, w.w, car.rim, car.rimColor, 0, true);
    if (car.fx && car.fx.onBurst) car.fx.onBurst(car, i);
    return true;
}

// level 1 cracks a pane, 2 breaks it out
export function crackPane(car, name, level) {
    const pane = car.model.panes && car.model.panes[name];
    if (!pane || (car.paneState[name] || 0) >= level) return;
    const was = car.paneState[name] || 0;
    car.paneState[name] = level;
    if (car.glbPane) car.glbPane(name, level, was);
    for (const r of pane.ranges) {
        const mesh = car.paneMesh[r.panel];
        if (!mesh) continue;
        const g = mesh.geometry;
        if (level === 1 || was === 0) {
            const uv = g.attributes.uv.array;
            for (let v = r.at; v < r.at + r.n; v++) uv[v * 2] += 0.5;
            g.attributes.uv.needsUpdate = true;
        }
        // the windscreen is laminated (game/glass.js): at level 2 it sags into the car, held by its
        // plastic layer, and only level 3 tears it out; every other pane breaks out at level 2
        const laminated = name === 'ws';
        if (level === 2 && laminated && was < 2) {
            const p = g.attributes.position.array, c = pane.c, s = pane.size || [1, 0.5, 0.5];
            const hx = Math.max(0.2, s[0] / 2), hy = Math.max(0.1, s[1] / 2);
            for (let v = r.at; v < r.at + r.n; v++) {
                const o = v * 3, u = (p[o] - c[0]) / hx, w = (p[o + 1] - c[1]) / hy;
                const k = Math.max(0, 1 - u * u) * Math.max(0, 1 - w * w);         // most in the middle, none at the frame
                p[o + 1] -= 0.05 * k; p[o + 2] -= 0.07 * k;
            }
            g.attributes.position.needsUpdate = true;
        }
        if (level >= 2 && (!laminated || level >= 3)) {
            const p = g.attributes.position.array;
            for (let v = r.at; v < r.at + r.n; v++) { p[v * 3] = p[r.at * 3]; p[v * 3 + 1] = p[r.at * 3 + 1]; p[v * 3 + 2] = p[r.at * 3 + 2]; }
            g.attributes.position.needsUpdate = true;
        }
    }
    if (level >= 2 && car.fx && car.fx.onGlass) car.fx.onGlass(car, pane.c, pane);
}

// Take a part off the car. Returns the part ({ name, pivot (an Object3D holding the
// mesh), def.centre ... }) so that whoever knocked it off can let it fly.
export function detachPart(car, name, ld) {
    if (MINI) return;       // (round 15: no parts come off in the Mini edition)
    const p = car.parts && car.parts[name];
    if (!p || p.gone) return null;
    p.gone = true;
    p.pivot.visible = false;
    if (car.fx && car.fx.onPartLoose) car.fx.onPartLoose(car, p, ld);
    return p;
}

export function repairParts(car) {
    if (!car.parts || !car.model.profile || car.model.lod !== 0) return;
    const reset = (geo, src) => {
        for (const k of ['position', 'aMat', 'color', 'uv', 'normal']) if (geo.attributes[k] && src.attributes[k]) { geo.attributes[k].array.set(src.attributes[k].array); geo.attributes[k].needsUpdate = true; }
    };
    for (const p of Object.values(car.parts)) {
        reset(p.mesh.geometry, p.def.geometry);
        p.gone = false; p.pivot.visible = true; p.latched = true; p.angle = 0; p.vel = 0; p.target = 0; p.hp = 1; p.scripted = false; p.jammed = false;
        p.pivot.rotation.set(0, 0, 0);
        if (p.glass) reset(p.glass.geometry, p.def.glass);
    }
    reset(car.bodyGeo, car.model.geometry);
    if (car.shellGlass) reset(car.shellGlass.geometry, car.model.glass);
    // (round 29) a body from a model file: its dented copies back to the model's shape, the dent cage made afresh
    if (car.glb) {
        const back = (o) => { if (o && o.isMesh && o.geometry.userData.own && o.userData.srcGeo) { reset(o.geometry, o.userData.srcGeo); o.geometry.computeBoundingSphere(); } };
        car.glb.traverse(back);
        for (const p of Object.values(car.parts)) { back(p.glbBody); back(p.glbGlass); }
        car.glbCage = null;
    }
    car.paneState = {};
    car.lampOut.clear();
    for (let i = 0; i < 4; i++) if (car.burst[i]) {
        car.burst[i] = false;
        if (car.wheels[i]) car.wheels[i].flat = false;
        const mesh = car.wheelMeshes[i].spin.children[0];
        const w = car.model.wheels[i];
        if (mesh) mesh.geometry = buildWheel(w.r, w.w, car.rim, car.rimColor, 0);
        car.wheelMeshes[i].pivot.rotation.z = 0;
    }
    car.applyTune();
}
