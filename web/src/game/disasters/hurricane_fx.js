// What a hurricane leaves on the streets, from landfall to the clear-up (storms.js runs it).
//
//   kit          the meshes, made once when the game starts and hidden (one shared material,
//                so one shader program, compiled while the game loads): plywood boards on
//                windows, light debris (planks, crates, branches) floating on the flood or
//                lying on the road, boats the surge has left on the street, trees lying
//                across the road. Each is one instanced mesh: one draw call when it shows,
//                none when it does not.
//   water        cars in the flood: slowed by the depth, spray, the engine stalls when the
//                water is over the sills, the car floats off in deep water; traffic crawls
//                and stops; parked cars in deep water come loose; people wade out uphill
//   floaters     light debris bobbing and drifting on the water round the camera
//   surge        boats and cars washed onto the roads near the shore
//   trees        trees blown down across the roads (a collider: cars hit them)
//   sheets       roof sheets and shop signs torn off and flying (game/debris.js, the
//                physics street furniture has when a car knocks it loose)
//   crews        the clear-up: work trucks at the fallen trees, debris taken away a piece
//                at a time, the boats lifted off
//   property     damage to the player's homes and businesses, and the insurance money
//
// Everything is capped by the quality (CAPS) and nothing here runs when there is no storm:
// storms.js calls it only while a hurricane is on or its damage is still lying about.

import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SPLASH = { life: 0.7, size0: 0.4, size1: 1.8, r: 0.72, g: 0.74, b: 0.7, alpha: 0.3, grav: 6 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _c = new THREE.Color();

// How much of each there may be, by the quality preset.
export const CAPS = {
    // (loose: street furniture and sheets flying or lying as separate meshes, game/debris.js: each one a draw call)
    low: { boards: 48, float: 14, boats: 2, sheets: 2, trees: 5, jam: 10, queue: 4, loose: 5 },
    medium: { boards: 96, float: 26, boats: 4, sheets: 4, trees: 8, jam: 16, queue: 6, loose: 12 },
    high: { boards: 160, float: 40, boats: 5, sheets: 6, trees: 12, jam: 22, queue: 8, loose: 22 },
    ultra: { boards: 240, float: 56, boats: 6, sheets: 8, trees: 16, jam: 28, queue: 10, loose: 32 },
};
export const capsOf = (game) => CAPS[game.quality && game.quality.name] || CAPS.medium;

// ---------------------------------------------------------------- geometry
// A box with a colour in its vertices (all the kit's pieces share one vertex-coloured material).
function cbox(w, h, d, x, y, z, col, rx = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g.toNonIndexed();
}
function cyl(r0, r1, h, y, col, seg = 7) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, false);
    g.translate(0, y, 0);
    const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g.toNonIndexed();
}
function merge(parts) {
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
}
// a small motor boat: hull, deck, cabin, windscreen (8 m)
function boatGeo() {
    const p = [];
    p.push(cbox(2.6, 0.9, 7.2, 0, 0.45, 0, 0xf2f2f0));
    p.push(cbox(1.9, 0.7, 1.6, 0, 0.35, 4.1, 0xf2f2f0, 0, Math.PI / 4));      // the bow
    p.push(cbox(2.7, 0.18, 7.3, 0, 0.62, 0, 0x1d4f8a));                     // the stripe
    p.push(cbox(2.2, 0.08, 6.6, 0, 0.92, -0.1, 0xd9cdb2));                  // the deck
    p.push(cbox(1.8, 0.9, 1.8, 0, 1.4, 0.6, 0xe8e8e6));                     // the console
    p.push(cbox(1.7, 0.5, 0.06, 0, 2.05, 1.45, 0x2a3540, -0.5));            // the screen
    p.push(cbox(0.5, 0.8, 0.6, 0, 0.8, -3.75, 0x30343a));                   // the outboard
    return merge(p);
}
// a fallen palm or broadleaf: the trunk lying along +z, a mass of fronds at the far end (unit: 10 m)
function fallenGeo() {
    const p = [];
    const t = cyl(0.42, 0.3, 10, 0, 0x6e5a44, 7);
    t.rotateX(Math.PI / 2); t.translate(0, 0.42, 5);
    p.push(t);
    for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        p.push(cbox(0.5, 0.06, 3.2, Math.cos(a) * 1.0, 0.35 + Math.sin(a) * 0.5, 10.3 + Math.sin(a * 2) * 0.4, i % 2 ? 0x4c6a2c : 0x5d7a34, Math.sin(a) * 0.5, a));
    }
    p.push(cbox(0.9, 0.5, 0.9, 0, 0.45, 10, 0x6b4a2a));
    return merge(p);
}
// light debris: a plank, a crate, a branch (one geometry, three pieces side by side would be wasteful:
// a plank 1.8 m long that the instance scales into the others)
function plankGeo() { return merge([cbox(0.32, 0.07, 1.8, 0, 0, 0, 0xffffff)]); }
// plywood over a window: the sheet, two battens across it and a sprayed mark (the instance colour tints all of it)
function boardGeo() {
    const p = [cbox(1.22, 1.05, 0.035, 0, 0, 0, 0xffffff)];
    p.push(cbox(0.08, 1.35, 0.03, 0, 0, 0.03, 0x9a8a72, 0, 0)); p.push(cbox(1.3, 0.08, 0.03, 0, 0.32, 0.03, 0x9a8a72));
    p.push(cbox(1.3, 0.08, 0.03, 0, -0.32, 0.03, 0x9a8a72));
    for (let i = 0; i < 3; i++) p.push(cbox(0.012, 1.0, 0.004, -0.45 + i * 0.4, 0, 0.019, 0xcfc4b0));       // the grain of the sheets
    return merge(p);
}
// a roof sheet or a sign torn off (game/debris.js flies it)
export function sheetGeo() { return merge([cbox(2.2, 0.03, 1.1, 0, 0, 0, 0xffffff)]); }

const DEBRIS_COLS = [0x8a6a44, 0x9c7b52, 0x6f5434, 0xb0a48e, 0x5e6b3a, 0xc9c2b4, 0x7a7f86];
const BOARD_COLS = [0xb88d5a, 0xc39a66, 0xa97f4e];

// The meshes, made with the game and hidden (disasters.js keeps them as assets.hurricane).
export function buildKit(scene) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
    const im = (geo, cap, shadow) => {
        const m = new THREE.InstancedMesh(geo, mat, cap);
        m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.setColorAt(0, _c.set(0xffffff));       // (an instance colour from the start: one program for all)
        scene.add(m);
        return m;
    };
    const kit = {
        mat,
        boards: im(boardGeo(), CAPS.ultra.boards, false),
        debris: im(plankGeo(), CAPS.ultra.float + 60, false),
        boats: im(boatGeo(), CAPS.ultra.boats, true),
        trees: im(fallenGeo(), CAPS.ultra.trees, true),
        sheet: sheetGeo(),
        sheetMat: new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }),
    };
    // (the flying sheet's own material, compiled now too)
    const warm = new THREE.Mesh(kit.sheet, kit.sheetMat); warm.visible = false; scene.add(warm);
    return kit;
}

// ---------------------------------------------------------------- the effects of one storm
export class HurricaneFx {
    constructor(game, mgr, d) {
        this.game = game; this.mgr = mgr; this.d = d;
        this.kit = mgr.assets.hurricane;
        this.caps = capsOf(game);
        this.floats = [];           // { x, z, vx, vz, yaw, spin, s, col, t }
        this.lying = [];            // debris left on the road: { x, y, z, yaw, s, col, t }
        this.boats = [];            // { x, y, z, yaw, roll, col, t }
        this.trees = [];            // { x, y, z, yaw, s, col, t, e }
        this.stalled = new Set();
        this.dryT = new Map();
        this.deepT = new Map();
        this.woken = 0;
        this.tick = 0; this.surgeT = 3; this.treeT = 6; this.sheetT = 2; this.strikeT = 4; this.peopleT = 0;
        this.sheetsFlown = 0;
        this.dirty = { debris: true, boats: true, trees: true };
        this.crewSites = [];
    }
    get water() { const w = this.game.world.weather; return w.seaRise || 0; }

    // ------------------------------------------------------------ during the storm (manager time)
    step(h, game, k) {
        const mgr = this.mgr, w = game.world.weather, P = game.playerPos();
        this.waterStep(h, game);
        if (k < 0.35) return;
        // lightning: strikes that light the clouds (the sim's own storm gives few in a hurricane's rain)
        this.strikeT -= h;
        if (this.strikeT <= 0) {
            this.strikeT = (2.5 + Math.random() * 5) / (0.5 + k);
            const a = Math.random() * 6.283, r = 350 + Math.random() * 2200;
            w.strike(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r);
            this.d.strikes = (this.d.strikes || 0) + 1;
        }
        // trees across the roads
        this.treeT -= h;
        if (this.treeT <= 0 && k > 0.55) { this.treeT = 7 + Math.random() * 8; this.roadTree(game); }
        // the surge leaves boats on the street
        this.surgeT -= h;
        if (this.surgeT <= 0 && this.water > 1.2) { this.surgeT = 5 + Math.random() * 6; this.washUp(game); }
        // roof sheets and signs
        this.sheetT -= h;
        if (this.sheetT <= 0 && k > 0.5) { this.sheetT = 3 + Math.random() * 5; this.tearOff(game); }
        // what the wind leaves on the road
        if (this.lying.length < 40 && Math.random() < h * 0.6 * k) this.dropDebris(game, 1);
        void mgr;
    }

    // Cars, traffic and people in the flood (every slice of manager time, the light part each frame in frame()).
    waterStep(h, game) {
        const world = game.world, mgr = this.mgr, P = game.playerPos();
        if (this.water < 0.3 && !this.stalled.size) return;
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            const depth = world.waterLevelAt(v.pos.x, v.pos.z) - world.groundAt(v.pos.x, v.pos.z, v.pos.y);
            if (this.stalled.has(v)) {
                // dried out: it starts again a while after it is out of the water
                if (depth < 0.1) { const t = (this.dryT.get(v) || 0) + h; this.dryT.set(v, t); if (t > 25) this.unstall(v); } else this.dryT.set(v, 0);
                continue;
            }
            if (depth > 0.55 && v.spec) {
                // over the sills for more than a moment: water in the intake
                const t = (this.deepT.get(v) || 0) + h;
                this.deepT.set(v, t);
                if (t > 1.2 || depth > 0.85) this.stall(v, game);
            } else this.deepT.delete(v);
        }
        this.tick -= h;
        if (this.tick > 0) return;
        this.tick = 0.5;
        // traffic crawls through shallow water and stops in deep water
        if (game.traffic) {
            const ag = game.traffic.agents;
            let n = 0;
            for (let i = ag.length - 1; i >= 0; i--) {
                const a = ag[i], depth = world.waterLevelAt(a.x, a.z) - world.groundAt(a.x, a.z);
                if (depth < 0.15) { if (a.floodV !== undefined) { a.vmax = a.floodV; a.floodV = undefined; } continue; }
                if (a.floodV === undefined) a.floodV = a.vmax;
                a.vmax = depth > 0.6 ? 0.01 : Math.min(a.floodV, 4.5 - depth * 6);
                // those in deep water near the player float off as physics cars
                if (depth > 0.9 && n < 1 && this.woken < 10 && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 70 * 70 && mgr.room() > 0 && mgr.ready(a.kind)) { const car = game.traffic.toPhysics(a, game); car.npcBrake = true; n++; mgr.wakeLeft--; this.woken++; }
            }
        }
        // parked cars in deep water near the player come loose (the surge carries them)
        if (this.woken < 10 && this.water > 1) {
            const list = world.colliders.query(P.x, P.z, 70);
            for (let i = 0; i < list.length; i++) {
                const c = list[i];
                if (!c.parked || c.parked.taken || c.alive === false) continue;
                if (world.waterLevelAt(c.x, c.z) - world.groundAt(c.x, c.z) < 0.8) continue;
                const cars = mgr.wake(c.x, c.z, 2.5, 1, this.d);
                this.woken += cars.length;
                for (const car of cars) { car.vel.set((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8); car.washed = true; }
                break;
            }
        }
        // people wade out of the water, uphill
        if (game.peds) for (const p of game.peds.list) {
            const depth = world.waterLevelAt(p.x, p.z) - world.groundAt(p.x, p.z);
            if (depth < 0.25 || p.mode === 'dead' || p.mode === 'down') continue;
            const e = 8, gx = world.groundAt(p.x + e, p.z) - world.groundAt(p.x - e, p.z), gz = world.groundAt(p.x, p.z + e) - world.groundAt(p.x, p.z - e);
            const gl = Math.hypot(gx, gz), sp = depth > 0.8 ? 1.3 : 2.6;
            p.mode = 'flee'; p.timer = 3;
            if (gl > 0.02) { p.vx = gx / gl * sp; p.vz = gz / gl * sp; } else { p.vx = sp; p.vz = 0; }
        }
    }
    stall(v, game) {
        this.stalled.add(v);
        this.deepT.delete(v);
        v.floodSpec = { torque: v.spec.torque, power: v.spec.power };
        v.spec.torque = 0; v.spec.power = 0; v.stalledByFlood = true;
        v.damage = Math.max(v.damage || 0, 0.4);
        this.d.harm.cars++;
        this.d.stalls = (this.d.stalls || 0) + 1;
        if (v === game.vehicle) { this.mgr.wx.forecast.warn('The engine has taken in water and stalled. Get out and wade to higher ground.', 5); if (game.audio && game.audio.thud) game.audio.thud(); }
    }
    unstall(v) {
        if (v.floodSpec && v.spec) { v.spec.torque = v.floodSpec.torque; v.spec.power = v.floodSpec.power; }
        v.stalledByFlood = false;
        this.stalled.delete(v); this.dryT.delete(v);
    }

    // A tree near a road comes down across it.
    roadTree(game) {
        if (this.trees.length >= this.caps.trees) return;
        const mgr = this.mgr, w = game.world.weather, P = game.playerPos(), plan = game.world.plan;
        for (let tries = 0; tries < 6; tries++) {
            const a = Math.random() * 6.283, r = 30 + Math.random() * 110;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            const road = plan.nearestRoad(x, z, 40);
            if (!road) continue;
            let tree = null, bd = 1e9;
            mgr.treesNear(road.x, road.z, 18, (e) => { const dd = (e.t.x - road.x) ** 2 + (e.t.z - road.z) ** 2; if (!e.down && !e.t._hid && dd < bd && dd > 4) { bd = dd; tree = e; } });
            if (!tree) continue;
            // it falls towards the road, leaning with the wind
            const tx = tree.t.x, tz = tree.t.z;
            let fx = road.x - tx + w.windX * 4, fz = road.z - tz + w.windZ * 4;
            const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
            mgr.fell(tree, 99999, false, this.d);         // (put back by the crews, not by the clock)
            const s = clamp((tree.t.s || 1) * 0.9, 0.6, 1.4);
            const y = game.world.groundAt(tx, tz);
            const yaw = Math.atan2(fx, fz);
            const T = { x: tx, y, z: tz, yaw, s, e: tree, t: 0, col: null };
            // a collider along the trunk (cars stop against it; a big car can push through the crown)
            const L = 10 * s;
            T.col = game.world.colliders.addOBB(tx + fx * L * 0.5, tz + fz * L * 0.5, 0.45, L * 0.5, -yaw, y, y + 0.9, { solid: true, stormTree: true });
            this.trees.push(T);
            this.dirty.trees = true;
            // the wake of it: a car under it is dented (storms.js's crush)
            (this.d.falls || (this.d.falls = [])).push({ x: tx + fx * L * 0.6, z: tz + fz * L * 0.6, t: 0.4 });
            this.d.roadTrees = (this.d.roadTrees || 0) + 1;
            if (game.audio && game.audio.ok && Math.hypot(tx - P.x, tz - P.z) < 120) game.audio.at(tx, y, tz).impact(12, false);
            return;
        }
    }

    // A boat (or two) carried up onto a street near the water by the surge.
    washUp(game) {
        if (this.boats.length >= this.caps.boats) return;
        const world = game.world, plan = world.plan, P = game.playerPos(), cam = game.camera.position;
        const fwd = game.camera.getWorldDirection(_v);
        for (let tries = 0; tries < 10; tries++) {
            const a = Math.random() * 6.283, r = 25 + Math.random() * 140;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            // (where the camera is not looking: it was carried there, not dropped)
            if (((x - cam.x) * fwd.x + (z - cam.z) * fwd.z) > 0.3 * Math.hypot(x - cam.x, z - cam.z) && r < 110) continue;
            const road = plan.nearestRoad(x, z, 30);
            if (!road) continue;
            const gy = world.groundAt(road.x, road.z);
            const depth = world.waterLevelAt(road.x, road.z) - gy;
            if (depth < 0.25 || depth > 2.5) continue;
            if (this.boats.some((b) => Math.hypot(b.x - road.x, b.z - road.z) < 14)) continue;
            const yaw = Math.random() * 6.283;
            const B = { x: road.x + (Math.random() - 0.5) * 3, y: gy, z: road.z + (Math.random() - 0.5) * 3, yaw, roll: (Math.random() - 0.5) * 0.5, pitch: (Math.random() - 0.5) * 0.12, col: null, t: 0 };
            B.col = world.colliders.addOBB(B.x, B.z, 1.4, 3.9, -yaw, gy, gy + 1.6, { solid: true, stormBoat: true });
            this.boats.push(B);
            this.dirty.boats = true;
            this.d.boatsWashed = (this.d.boatsWashed || 0) + 1;
            if (game.parked) game.parked.clearAround(B.x, B.z, 5);
            return;
        }
    }

    // A roof sheet or a sign torn off upwind of the camera, flying with the gusts.
    tearOff(game) {
        const D = game.debris, kit = this.kit;
        if (!D || !kit) return;
        const live = D.items.filter((it) => it.prop && it.prop.stormSheet).length;
        if (live >= this.caps.sheets) return;
        const w = game.world.weather, cam = game.camera.position, wind = Math.max(15, game.wx.windNow || w.windSpeed || 20);
        const up = 25 + Math.random() * 40, side = (Math.random() - 0.5) * 60;
        const x = cam.x - w.windX * up - w.windZ * side, z = cam.z - w.windZ * up + w.windX * side;
        const gy = game.world.groundAt(x, z);
        const prop = { geoFn: sheetGeo, x, y: gy + 5 + Math.random() * 8, z, rot: Math.random() * 6.283, phys: { h: 0.1 }, stormSheet: true };
        _v.set(w.windX * wind * 0.55, 3 + Math.random() * 4, w.windZ * wind * 0.55);
        const it = D.spawn(prop, kit.sheetMat, _v, 20);
        if (it) { it.vel.set(w.windX * wind * 0.6, 2 + Math.random() * 5, w.windZ * wind * 0.6); it.ang.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9); it.sheet = true; }
        this.sheetsFlown++;
        this.d.sheets = (this.d.sheets || 0) + 1;
    }
    // what the gale keeps pushing: the sheets in the air are carried along (debris.js has gravity, not wind)
    pushSheets(dt, game) {
        const D = game.debris;
        if (!D) return;
        const w = game.world.weather, wind = game.wx.windNow || w.windSpeed || 0;
        for (const it of D.items) {
            if (!it.sheet || it.rest >= 1) continue;
            const air = it.mesh.position.y - game.world.groundAt(it.mesh.position.x, it.mesh.position.z) > 0.4;
            const k = Math.min(1, dt * (air ? 0.9 : 0.25));
            it.vel.x += (w.windX * wind * 0.6 - it.vel.x) * k; it.vel.z += (w.windZ * wind * 0.6 - it.vel.z) * k;
            if (air) it.vel.y += 9.81 * 0.72 * dt * (0.6 + 0.4 * Math.sin(it.age * 3.1));      // (a sheet glides: lift against most of its weight)
            // a sheet that hits the player
            const p = game.playerPos();
            if (game.mode === 'foot' && !it.hit && it.mesh.position.distanceToSquared(_p.set(p.x, p.y + 1, p.z)) < 2.2) { it.hit = true; this.mgr.hurtPlayer(9, this.d); game.player.knock = Math.max(game.player.knock || 0, 1); }
        }
    }

    // Debris left lying on a road near the player.
    dropDebris(game, n) {
        const plan = game.world.plan, P = game.playerPos();
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.283, r = 10 + Math.random() * 90;
            const road = plan.nearestRoad(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 25);
            if (!road) continue;
            const x = road.x + (Math.random() - 0.5) * 6, z = road.z + (Math.random() - 0.5) * 6;
            this.lying.push({ x, y: game.world.groundAt(x, z), z, yaw: Math.random() * 6.283, s: 0.6 + Math.random() * 1.2, w: 1 + Math.random() * 3, col: DEBRIS_COLS[Math.floor(Math.random() * DEBRIS_COLS.length)], t: 0 });
            this.dirty.debris = true;
        }
    }

    // The gale knocks a great deal of street furniture loose (wxgame.js, the falling trees): each piece is a
    // mesh of its own (game/debris.js keeps 40). In a storm the oldest are put back beyond the quality's cap,
    // those at rest and far from the camera first, so the draw calls stay within the preset's budget.
    trimLoose(game) {
        const D = game.debris;
        if (!D || D.items.length <= this.caps.loose) return;
        const cam = game.camera.position;
        const order = D.items.map((it, i) => ({ it, i, s: (it.rest >= 1 ? 0 : 1e6) - it.mesh.position.distanceToSquared(cam) - it.age })).sort((a, b) => a.s - b.s);
        let n = D.items.length - this.caps.loose;
        for (const o of order) {
            if (n <= 0) break;
            const it = o.it, j = D.items.indexOf(it);
            if (j < 0) continue;
            D.scene.remove(it.mesh);
            D.items.splice(j, 1);
            if (it.prop && it.prop.field) { it.prop.broken = false; it.prop.field.show(it.prop.index); if (it.prop.col) it.prop.col.alive = true; }
            n--;
            this.trimmed = (this.trimmed || 0) + 1;
        }
    }

    // ------------------------------------------------------------ every frame (the light part)
    frame(dt, game, k) {
        const world = game.world;
        this.trimLoose(game);
        if (this.water > 0.15 || this.floats.length) this.floaters(dt, game);
        this.drive(dt, game);
        if (k > 0.3) this.pushSheets(dt, game);
        // people stand in the water up to their chests at most
        if (this.water > 0.3 && game.peds) for (const p of game.peds.list) { const wl = world.waterLevelAt(p.x, p.z); if (p.y < wl - 1.25) p.y = wl - 1.25; }
        this.draw(game);
    }

    // Physics cars in the water: drag by the depth, spray, deep water floats them off.
    drive(dt, game) {
        const world = game.world;
        if (this.water < 0.2) return;
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            const wl = world.waterLevelAt(v.pos.x, v.pos.z), gy = world.groundAt(v.pos.x, v.pos.z, v.pos.y);
            const depth = wl - gy;
            if (depth < 0.1) continue;
            const sp = Math.hypot(v.vel.x, v.vel.z);
            // the water holds the car back, more the deeper and the faster
            const drag = clamp(depth * (0.35 + sp * 0.06), 0, 2.5) * dt;
            v.vel.x *= 1 - Math.min(0.5, drag); v.vel.z *= 1 - Math.min(0.5, drag);
            if (v === game.vehicle) this.d.slowed = Math.max(this.d.slowed || 0, depth);
            // spray from the wheels and a bow wave
            if (sp > 2.5 && Math.random() < dt * (v === game.vehicle ? 40 : 12)) {
                const f = v.forward(_v), fx = this.mgr.fx;
                for (const s of [-1, 1]) fx.spawn(v.pos.x + f.x * 1.8 + f.z * s, wl + 0.1, v.pos.z + f.z * 1.8 - f.x * s, f.z * s * 3 + v.vel.x * 0.35, 1.5 + Math.random() * 2 + sp * 0.08, -f.x * s * 3 + v.vel.z * 0.35, SPLASH);
            }
            // deep: it floats off its wheels and drifts with the current towards the low ground
            const under = wl - (v.pos.y - (v.cg || 0.5));
            if (depth > 0.9 && under > 0.4) {
                const lift = clamp(under * 1.4, 0, 1.2);
                v.vel.y += 9.81 * lift * dt * (v.vel.y > 1.2 ? 0 : 1);
                v.vel.y *= 1 - Math.min(1, 1.2 * dt);
                const w = game.world.weather;
                v.vel.x += (w.windX * 0.8 - v.vel.x) * Math.min(1, 0.4 * dt); v.vel.z += (w.windZ * 0.8 - v.vel.z) * Math.min(1, 0.4 * dt);
                if (v.angVel) v.angVel.multiplyScalar(1 - Math.min(1, 1.5 * dt));
                v.awake = true;
                if (v.npcBrake) { v.controls.handbrake = 0; v.controls.brake = 0; }
                this.d.floated = (this.d.floated || 0) + (v.floatedOnce ? 0 : 1); v.floatedOnce = true;
            }
        }
    }

    // Light debris riding the flood round the camera.
    floaters(dt, game) {
        const world = game.world, cam = game.camera.position, w = world.weather;
        const want = this.water > 0.15 ? this.caps.float : 0;
        // (a few new ones a frame, where there is water to float on)
        for (let n = 0; n < 3 && this.floats.length < want; n++) {
            const a = Math.random() * 6.283, r = 8 + Math.random() * 55;
            const x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
            if (world.waterLevelAt(x, z) - world.groundAt(x, z) < 0.12) continue;
            this.floats.push({ x, z, vx: 0, vz: 0, yaw: Math.random() * 6.283, spin: (Math.random() - 0.5) * 0.6, s: 0.5 + Math.random() * 0.9, w: Math.random() < 0.25 ? 2.5 : 1, col: DEBRIS_COLS[Math.floor(Math.random() * DEBRIS_COLS.length)], t: Math.random() * 10, chk: 0 });
        }
        const wind = game.wx.windNow || w.windSpeed || 0;
        for (let i = this.floats.length - 1; i >= 0; i--) {
            const f = this.floats[i];
            f.t += dt;
            f.vx += (w.windX * wind * 0.035 - f.vx) * Math.min(1, dt * 0.5); f.vz += (w.windZ * wind * 0.035 - f.vz) * Math.min(1, dt * 0.5);
            f.x += f.vx * dt; f.z += f.vz * dt; f.yaw += f.spin * dt;
            f.chk -= dt;
            if (f.chk <= 0) {
                // (the water under it, twice a second: aground or too far, it is gone)
                f.chk = 0.5;
                f.wl = world.waterLevelAt(f.x, f.z);
                const dry = f.wl - world.groundAt(f.x, f.z) < 0.06;
                if (dry || (f.x - cam.x) ** 2 + (f.z - cam.z) ** 2 > 75 * 75 || want === 0) { this.floats.splice(i, 1); continue; }
            }
        }
        this.dirty.debris = true;
    }

    // ------------------------------------------------------------ drawing (instance matrices, only when something changed)
    draw(game) {
        const kit = this.kit;
        if (!kit) return;
        if (this.dirty.debris) {
            this.dirty.debris = false;
            const m = kit.debris, t = game.realTime || 0;
            let n = 0;
            const cap = m.instanceMatrix.count;
            for (const f of this.floats) {
                if (n >= cap) break;
                const bob = Math.sin(t * 2.1 + f.t) * 0.05;
                _e.set(Math.sin(t * 1.7 + f.t) * 0.12, f.yaw, Math.cos(t * 1.3 + f.t) * 0.12);
                m.setMatrixAt(n, _m.compose(_p.set(f.x, (f.wl ?? this.water) + 0.03 + bob, f.z), _q.setFromEuler(_e), _s.set(f.w, 1.4, f.s)));
                m.setColorAt(n++, _c.set(f.col));
            }
            for (const l of this.lying) {
                if (n >= cap) break;
                _e.set(0, l.yaw, 0.05);
                m.setMatrixAt(n, _m.compose(_p.set(l.x, l.y + 0.05, l.z), _q.setFromEuler(_e), _s.set(l.w, 1.6, l.s)));
                m.setColorAt(n++, _c.set(l.col));
            }
            m.count = n; m.visible = n > 0;
            m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        if (this.dirty.boats) {
            this.dirty.boats = false;
            const m = kit.boats;
            let n = 0;
            for (const b of this.boats) {
                _e.set(b.pitch, b.yaw, b.roll, 'YXZ');
                m.setMatrixAt(n, _m.compose(_p.set(b.x, b.y + 0.15, b.z), _q.setFromEuler(_e), _s.set(1, 1, 1)));
                m.setColorAt(n++, _c.set(0xffffff));
            }
            m.count = n; m.visible = n > 0;
            m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        if (this.dirty.trees) {
            this.dirty.trees = false;
            const m = kit.trees;
            let n = 0;
            for (const T of this.trees) {
                _e.set(0, T.yaw, 0);
                m.setMatrixAt(n, _m.compose(_p.set(T.x, T.y, T.z), _q.setFromEuler(_e), _s.set(T.s, T.s, T.s)));
                m.setColorAt(n++, _c.set(0xffffff));
            }
            m.count = n; m.visible = n > 0;
            m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
    }

    // ------------------------------------------------------------ the aftermath
    // The crews open work sites at what blocks the roads near the player.
    crews(game) {
        const R = this.mgr.response, P = game.playerPos();
        const spots = [...this.trees, ...this.boats].sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 2);
        for (const s of spots) {
            if (Math.hypot(s.x - P.x, s.z - P.z) < 18) continue;
            this.crewSites.push(R.open(s.x, s.z, 26, 600, { max: 2, vehicles: ['wrecker', 'flatbed'] }));
        }
        this.d.crews = this.crewSites.length;
    }
    // Clear-up: a piece at a time, oldest first; returns true while something is still lying about.
    clear(h, game, progress) {
        const world = game.world;
        // the water drains; what floated is left where the water went down
        if (this.water < 0.1 && this.floats.length) {
            for (const f of this.floats.splice(0, 4)) if (this.lying.length < 60) this.lying.push({ x: f.x, y: world.groundAt(f.x, f.z), z: f.z, yaw: f.yaw, s: f.s, w: f.w, col: f.col, t: 0 });
            this.dirty.debris = true;
        }
        // (the clear-up goes as the aftermath goes: progress 0..1)
        const keep = (list, total) => Math.ceil(total * (1 - clamp((progress - 0.25) / 0.7, 0, 1)));
        this.totals = this.totals || { lying: 0, trees: 0, boats: 0 };
        for (const k of ['lying', 'trees', 'boats']) this.totals[k] = Math.max(this.totals[k], this[k].length);
        while (this.lying.length > keep(this.lying, this.totals.lying)) { this.lying.shift(); this.dirty.debris = true; }
        while (this.trees.length > keep(this.trees, this.totals.trees)) { const T = this.trees.shift(); this.removeTree(T); }
        while (this.boats.length > keep(this.boats, this.totals.boats)) { const B = this.boats.shift(); if (B.col) B.col.alive = false; this.dirty.boats = true; }
        this.draw(game);
        void h;
        return this.lying.length + this.trees.length + this.boats.length + this.floats.length > 0;
    }
    removeTree(T) {
        if (T.col) T.col.alive = false;
        // the tree that stood there grows back a little later (disasters.js restoreTrees)
        const f = this.mgr.felled.find((x) => x.e === T.e);
        if (f) f.t = 30 + Math.random() * 60;
        this.dirty.trees = true;
    }
    // Everything gone (the end of the storm).
    dispose(game) {
        for (const v of [...this.stalled]) this.unstall(v);
        for (const T of this.trees) this.removeTree(T);
        for (const B of this.boats) if (B.col) B.col.alive = false;
        this.trees.length = 0; this.boats.length = 0; this.lying.length = 0; this.floats.length = 0;
        for (const s of this.crewSites) this.mgr.response.close(s);
        this.crewSites.length = 0;
        const kit = this.kit;
        if (kit) for (const m of [kit.debris, kit.boats, kit.trees]) { m.count = 0; m.visible = false; }
        if (game.traffic) for (const a of game.traffic.agents) if (a.floodV !== undefined) { a.vmax = a.floodV; a.floodV = undefined; }
    }

    // ------------------------------------------------------------ the player's property
    // The damage to the homes and businesses the player owns, and what the insurance pays.
    property(game, peak) {
        const P = game.property;
        if (!P || !P.sites || !P.own) return null;
        const d = this.d, out = { places: [], repairs: 0, paid: 0, net: 0 };
        for (const s of P.sites) {
            const o = P.own[s.id];
            if (!o) continue;
            const dist = Math.hypot(s.x - d.lx, s.z - d.lz);
            const reach = clamp(1.15 - dist / 14000, 0.25, 1);
            const gy = game.world.groundAt(s.x, s.z);
            const flooded = gy < peak + 0.3;
            const windPct = (0.01 + 0.012 * d.cat) * reach * (0.7 + Math.random() * 0.6);
            const floodPct = flooded ? clamp(0.06 + (peak + 0.3 - gy) * 0.08, 0.06, 0.3) : 0;
            const cost = Math.round(s.price * (windPct + floodPct) / 10) * 10;
            if (cost <= 0) continue;
            // the policy: wind is covered over a deductible of 2 % of the value; flood at 60 %
            const ded = Math.round(s.price * 0.02);
            const pay = Math.max(0, Math.round(s.price * windPct) - ded) + Math.round(s.price * floodPct * 0.6);
            out.places.push({ id: s.id, name: s.name, cost, pay: Math.min(pay, cost), flooded });
            out.repairs += cost; out.paid += Math.min(pay, cost);
            o.storm = { at: game.playTime || 0, cost, paid: Math.min(pay, cost), name: d.name };
        }
        if (!out.places.length) return out;
        out.net = out.paid - out.repairs;
        // the repairs are paid now and the claim comes in with them (what is short comes out of the player's money)
        game.money = Math.max(0, (game.money || 0) + out.net);
        if (game.ui && game.ui.setMoney) game.ui.setMoney(game.money);
        const fmt = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
        const text = `Hurricane ${d.name}: ${out.places.length === 1 ? out.places[0].name + ' was' : out.places.length + ' of your places were'} damaged. Repairs ${fmt(out.repairs)}, insurance pays ${fmt(out.paid)}: ${out.net < 0 ? 'you pay ' + fmt(-out.net) : 'fully covered'}.`;
        if (game.phone && game.phone.notify) try { game.phone.notify({ from: 'Insurance', text }); } catch (e) { /* the phone's business */ }
        else this.mgr.wx.forecast.say(text, 10);
        d.harm.property = out.repairs;
        return out;
    }
}
