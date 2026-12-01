// Fire. Petrol is poured and lies in the road until something lights it; a fire is a
// handful of burning spots that pass the flame on to what burns near them: more petrol
// at once, cars after a while (a burning car explodes when the fire reaches the tank),
// street furniture, trees, grass and the forest floor, and the walls of buildings.
// People who stand in it are hurt and so is the player.
//
// Everything is drawn from fixed pools (one instanced mesh of flames, one of glows, one
// of petrol stains: three draw calls), smoke comes from the car effects' puffs, and no
// light is added to the scene: the flames are bright and the glow on the ground is a
// disc, like the pools under the street lamps.
//
// Buildings that another system makes destructible are told through
// game.destruction.ignite(x, y, z) and game.destruction.damageAt(x, y, z, radius,
// energy, kind) when that system exists; without it a wall simply burns here.

import * as THREE from 'three';
import { ROAD_BY_ID } from '../world/plan.js';
import { PROP, TREE } from '../world/lots.js';
import { crackPane, detachPart, setPartOpen } from '../vehicles/carparts.js';
import { prebuild } from '../vehicles/carprebuild.js';

// (r15 polish) A parked or traffic car is made a physics car by a fire only once its full body is grown
// (it is asked for at once; until then the car waits, a few frames). Otherwise the body was grown in that
// frame: 50-75 ms on this machine, more on a laptop.
const URGENT = { whole: false, urgent: true };
const bodyReady = (kind) => prebuild.want(kind, 0, URGENT);

const FLAMES = 220, NODES = 80, PETROL = 150;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
// How readily each surface burns (the static content's grounds and the lots' surfaces):
// what is not listed (plaza, cobble, concrete, dirt, gravel, sand) does not.
const BURNS = { grass: 1, park: 1, forest: 1.2, desert: 0.5, lawn: 0.8, fairway: 0.8, wheat: 1.1, corn: 1, soy: 0.9, hay: 1.2, pasture: 0.9, plough: 0.2 };
const PROP_BURNS = { [PROP.BENCH]: 22, [PROP.BIN]: 16, [PROP.UMBRELLA]: 8, [PROP.MAILBOX]: 10, [PROP.BUSSTOP]: 26, [PROP.PHONE]: 18 };
const TCELL = 24;

export class Fire {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.world = game.world;
        this.nodes = [];
        this.petrol = [];
        this.time = 0;
        this.tick = 0;
        this.burnt = 0;             // things set alight (for the record and the tests)
        this.exploded = 0;
        this.lastArson = -99;
        // flames: two crossed upright quads, drawn bright and additive
        const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
        const cross = mergePlanes([quad, quad.clone().rotateY(Math.PI / 2)]);
        this.seed = new THREE.InstancedBufferAttribute(new Float32Array(FLAMES), 1);
        this.seed.setUsage(THREE.DynamicDrawUsage);
        cross.setAttribute('aSeed', this.seed);
        this.uTime = { value: 0 };
        this.flameMat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.uTime },
            vertexShader: `attribute float aSeed; uniform float uTime; varying vec2 vUv; varying float vSeed;
                void main() {
                    vUv = uv; vSeed = aSeed;
                    vec3 p = position;
                    p.x += sin(uTime * 7.0 + aSeed * 13.0 + p.y * 3.0) * 0.14 * p.y;
                    p.z += cos(uTime * 5.3 + aSeed * 7.0 + p.y * 2.0) * 0.1 * p.y;
                    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
                }`,
            fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vSeed;
                float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
                void main() {
                    float t = uTime * 2.4 + vSeed * 10.0;
                    float f = n(vec2(vUv.x * 3.0 + vSeed * 5.0, vUv.y * 2.6 - t)) * 0.62 + n(vec2(vUv.x * 7.0 + vSeed, vUv.y * 5.5 - t * 1.8)) * 0.38;
                    float shape = 1.0 - abs(vUv.x - 0.5) * 2.0;
                    float flame = shape * (1.2 - vUv.y) + (f - 0.5) * 0.95 - vUv.y * 0.6;
                    float a = smoothstep(0.1, 0.5, flame);
                    if (a < 0.01) discard;
                    vec3 col = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.86, 0.38), smoothstep(0.3, 0.95, flame));
                    gl_FragColor = vec4(col * a * 1.5, a);
                }`,
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
        });
        const inst = (geo, mat, n) => {
            const m = new THREE.InstancedMesh(geo, mat, n);
            m.frustumCulled = false; m.castShadow = false; m.visible = false; m.count = 0;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            game.scene.add(m);
            return m;
        };
        this.flames = inst(cross, this.flameMat, FLAMES);
        this.flames.renderOrder = 6;
        // the glow on the ground under a fire
        const disc = new THREE.CircleGeometry(1, 20);
        this.glowMat = new THREE.ShaderMaterial({
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; float a = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * a * 0.55, 1.0); }',
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        });
        this.glows = inst(disc, this.glowMat, NODES);
        // petrol on the ground: a dark wet stain
        this.stainMat = new THREE.MeshBasicMaterial({ color: 0x0c0a08, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        this.stains = inst(new THREE.CircleGeometry(1, 14), this.stainMat, PETROL);
        this.stains.count = PETROL;
        for (let i = 0; i < PETROL; i++) this.stains.setMatrixAt(i, ZERO);
        this.nextStain = 0;
        // trees by grid cell
        this.trees = new Map();
        this.treeSrc = null; this.treeN = 0;
        this.indexTrees();
    }
    // (again when the map has grown: only the trees that are new)
    indexTrees() {
        const src = this.world.content.trees || [];
        for (let i = src === this.treeSrc ? this.treeN : 0; i < src.length; i++) {
            const t = src[i];
            if (t._fire) continue;
            t._fire = true;
            const k = Math.floor(t.x / TCELL) * 8192 + Math.floor(t.z / TCELL);
            let a = this.trees.get(k); if (!a) this.trees.set(k, a = []);
            a.push(t);
        }
        this.treeSrc = src; this.treeN = src.length;
    }

    get active() { return this.nodes.length > 0; }

    // ------------------------------------------------------------------ petrol
    // A splash of petrol on the ground at (x, z). Returns false when the pool is full.
    pour(x, z, y) {
        const w = this.world;
        const gy = this.game.weapons ? this.game.weapons.surfaceY(x, z, y ?? w.groundAt(x, z, 500)) : w.groundAt(x, z, y ?? 500);
        if (gy < w.waterLevelAt(x, z)) return false;
        // (one stain a pace: nothing is added where the ground is wet already)
        for (const p of this.petrol) if (!p.lit && (p.x - x) ** 2 + (p.z - z) ** 2 < 0.36) { p.age = 0; return true; }
        const slot = this.nextStain;
        this.nextStain = (slot + 1) % PETROL;
        const old = this.petrol.findIndex((p) => p.slot === slot);
        if (old >= 0) this.petrol.splice(old, 1);
        const r = 0.55 + Math.random() * 0.3;
        this.petrol.push({ x, y: gy, z, r, slot, lit: false, age: 0 });
        _m.compose(_p.set(x, gy + 0.03, z), FLAT, _s.set(r, r, 1));
        this.stains.setMatrixAt(slot, _m);
        this.stains.instanceMatrix.needsUpdate = true;
        this.stains.visible = true;
        return true;
    }
    // Petrol over a vehicle: it will catch at once when a flame comes near.
    douse(car, amount = 0.08) {
        car.doused = Math.min(1, (car.doused || 0) + amount);
        return car.doused;
    }
    dry(p) {
        this.stains.setMatrixAt(p.slot, ZERO);
        this.stains.instanceMatrix.needsUpdate = true;
        const i = this.petrol.indexOf(p);
        if (i >= 0) this.petrol.splice(i, 1);
    }

    // ------------------------------------------------------------------ starting a fire
    // A burning spot. o: { kind: 'ground' | 'petrol' | 'prop' | 'tree' | 'wall' | 'car',
    // r, fuel (seconds it burns), ref, by ('player' when the player lit it or what lit it),
    // nx, nz (a wall's outward normal) }
    add(x, y, z, o = {}) {
        if (this.nodes.length >= NODES) {
            // room for a car or a wall: the oldest patch of burning ground goes out
            if (o.kind !== 'car' && o.kind !== 'wall') return null;
            const i = this.nodes.findIndex((n) => n.kind === 'ground' || n.kind === 'petrol');
            if (i < 0) return null;
            this.nodes.splice(i, 1);
        }
        const n = { x, y, z, kind: o.kind || 'ground', r: o.r || 1, fuel: o.fuel || 10, life: o.fuel || 10, age: 0, heat: 0, ref: o.ref || null, by: o.by || null, nx: o.nx || 0, nz: o.nz || 0, seed: Math.random(), next: 0.3 + Math.random() * 0.4, kids: 0, smoke: 0 };
        this.nodes.push(n);
        this.burnt++;
        return n;
    }

    // Set light to what will burn within r of (x, z): petrol first, then a car soaked in
    // it, street furniture, a tree, dry ground. Returns what caught, or null.
    lightNear(x, z, r = 2.2, by = 'player') {
        const g = this.game;
        let got = null;
        for (const p of this.petrol) if (!p.lit && (p.x - x) ** 2 + (p.z - z) ** 2 < (r + p.r) ** 2) { this.lightPetrol(p, by); got = 'petrol'; }
        for (const v of g.vehicles) {
            if (v.type !== 'car' || v.fire || v.wreck) continue;
            const d = Math.hypot(v.group.position.x - x, v.group.position.z - z);
            if (d < r + (v.hl || 2) && (v.doused > 0.15 || got)) { this.igniteCar(v, by, v.doused > 0.15); got = got || 'car'; }
        }
        if (got) return got;
        for (const c of this.world.colliders.query(x, z, r + 1)) {
            if (c.prop && !c.prop.broken && PROP_BURNS[c.prop.type] && Math.hypot(c.x - x, c.z - z) < r + c.r) {
                if (!c.prop.onFire) { this.igniteProp(c, by); return 'prop'; }
            }
        }
        const t = this.treeNear(x, z, r + 0.6);
        if (t) { this.igniteTree(t, by); return 'tree'; }
        const y = this.world.groundAt(x, z, 500);
        if (this.burnable(x, z) > 0) { this.add(x, y, z, { kind: 'ground', r: 1.1, fuel: 9 + Math.random() * 5, by }); this.arson(x, z, 'grass', by); return 'grass'; }
        return null;
    }

    lightPetrol(p, by) {
        if (p.lit) return;
        p.lit = true;
        const n = this.add(p.x, p.y, p.z, { kind: 'petrol', r: p.r + 0.3, fuel: 11 + Math.random() * 5, by, ref: p });
        if (n) n.next = 0.06;      // petrol passes the flame on at once
        this.dry(p);
    }

    igniteProp(c, by) {
        const p = c.prop;
        p.onFire = true;
        this.add(p.x, p.y, p.z, { kind: 'prop', r: Math.max(0.7, c.r + 0.3), fuel: PROP_BURNS[p.type], by, ref: c });
        this.arson(p.x, p.z, 'street furniture', by);
    }

    igniteTree(t, by) {
        if (t.onFire || t.burnt) return;
        t.onFire = true;
        const tall = (t.type === TREE.PALM ? 5 : t.type === TREE.CACTUS ? 2.2 : 6) * (t.s || 1);
        const n = this.add(t.x, t.y, t.z, { kind: 'tree', r: 1.6 * (t.s || 1), fuel: 26 + Math.random() * 14, by, ref: t });
        if (n) n.tall = tall;       // (no room for another flame: add gives none)
        this.arson(t.x, t.z, 'a tree', by);
    }

    // A flame on a wall: at the foot of it to begin with, climbing as it burns.
    igniteWall(box, x, z, nx, nz, by) {
        const burn = box.burn || (box.burn = { nodes: 0, t: 0, told: false });
        if (burn.nodes >= 9 || burn.out) return null;
        for (const n of this.nodes) if (n.kind === 'wall' && n.ref === box && (n.x - x) ** 2 + (n.z - z) ** 2 < 4) return null;
        const y = this.world.groundAt(x + nx * 0.5, z + nz * 0.5, 500);
        const n = this.add(x + nx * 0.12, y, z + nz * 0.12, { kind: 'wall', r: 1.5, fuel: 45 + Math.random() * 25, by, ref: box, nx, nz });
        if (!n) return null;
        burn.nodes++;
        n.tall = Math.min(box.h - (box.bury || 0), 9);
        const d = this.game.destruction;
        if (d && d.ignite) { try { d.ignite(x, y + 1, z); } catch (e) { /* the other system's business */ } }
        if (!burn.told) { burn.told = true; this.arson(x, z, 'a building', by); }
        return n;
    }

    // gen: how many explosions led to this one catching (a street of parked cars does not
    // go up one after another for ever)
    igniteCar(car, by, soaked = false, gen = 0) {
        if (car.fire || car.type !== 'car') return false;
        const g = this.game, P = car.group.position;
        car.fire = { t: 0, fuse: car.wreck ? 1e9 : soaked ? 5 + Math.random() * 3 : 9 + Math.random() * 6, by, gen };
        car.doused = 0;
        const n = this.add(P.x, P.y, P.z, { kind: 'car', r: (car.hl || 2.2), fuel: 60, by, ref: car });
        if (!n) { car.fire = null; return false; }
        // whoever is in it gets out and runs
        if (car.hasDriver && g.people) {
            car.hasDriver = false;
            if (g.peds) g.peds.spawnFleeing(P.x + Math.cos(car.yaw) * 1.8, P.z - Math.sin(car.yaw) * 1.8, car.yaw);
        }
        if (!car.wreck) { car.npcBrake = true; if (car !== g.vehicle) { car.controls.throttle = 0; car.controls.brake = 1; } }
        if (car === g.vehicle) g.ui.message('The car is on fire: get out!', 3);
        this.arson(P.x, P.z, `a ${car.name}`, by);
        return true;
    }

    // A crime, if the player lit it (or what lit it).
    arson(x, z, what, by) {
        if (by !== 'player' || !this.crimes) return;
        const e = this.crimes.report('arson', _v.set(x, this.world.groundAt(x, z, 500), z), { detail: `set fire to ${what}`, all: true, range: 36, key: `arson:${what}`, gap: what === 'grass' || what === 'a tree' || what === 'street furniture' ? 25 : 0 });
        if (e) this.arsonEntry = e;
    }

    // ------------------------------------------------------------------ what burns
    // How readily the ground at (x, z) burns: 0 for roads, pavements, paving, sand and water.
    burnable(x, z) {
        const w = this.world, plan = w.plan;
        const y = w.groundAt(x, z, 500);
        if (y < w.waterLevelAt(x, z) + 1.2) return 0;
        const nr = plan.nearestRoad(x, z, 30);
        if (nr) { const cls = ROAD_BY_ID[nr.edge.cls]; if (cls && nr.dist < cls.width / 2 + cls.walk + 0.6) return 0; }
        if (w.weather && w.weather.rain > 0.3) return 0;
        const P = this.crimes && this.crimes.places;
        if (P && P.wallNear(x, z, 0.4)) return 0;
        let k = -1;
        // the lot's own surface (built chunk by chunk, so not in content.ground: asked of the plan)
        const C = w.content, s = C.surfaceAt ? C.surfaceAt(x, z) : null;
        if (s) { k = BURNS[s] || 0; if (k === 0) return 0; }
        // the static content's grounds (the landmarks)
        for (const g of C.ground || []) if (x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) { k = BURNS[g.type] || 0; if (k === 0) return 0; }
        return k < 0 ? 0.7 : k;
    }
    treeNear(x, z, r) {
        const src = this.world.content.trees;
        if (src && (src !== this.treeSrc || src.length !== this.treeN)) this.indexTrees();
        let best = null, bd = r;
        const i0 = Math.floor((x - r) / TCELL), i1 = Math.floor((x + r) / TCELL), j0 = Math.floor((z - r) / TCELL), j1 = Math.floor((z + r) / TCELL);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const a = this.trees.get(i * 8192 + j);
            if (!a) continue;
            for (const t of a) { if (t.onFire || t.burnt) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t; } }
        }
        return best;
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        this.time += dt;
        this.uTime.value = this.time;
        // petrol evaporates
        for (let i = this.petrol.length - 1; i >= 0; i--) { const p = this.petrol[i]; p.age += dt; if (p.age > 240) this.dry(p); }
        if (!this.petrol.length && this.stains.visible) this.stains.visible = false;
        // a fire that nobody saw lit is seen by whoever comes by while it burns
        this.seenT = (this.seenT || 0) - dt;
        if (this.seenT <= 0 && this.nodes.length && this.arsonEntry && this.arsonEntry.status < 2 && this.crimes) {
            this.seenT = 2;
            let n = this.nodes[0];
            for (const m of this.nodes) if (m.kind === 'car' || m.kind === 'wall') { n = m; break; }
            this.crimes.witnesses(this.arsonEntry, n, { range: 45, all: true });
        }
        if (!this.nodes.length) { if (this.flames.visible) { this.flames.visible = false; this.glows.visible = false; this.flames.count = 0; this.glows.count = 0; } return; }
        const rain = game.world.weather && game.world.weather.rain > 0.3 ? 2 : 1;
        const cam = game.camera.position;
        let fi = 0, gi = 0, nearest = 1e9, budget = 2;      // (at most two spots pass their flame on in one frame)
        const P = game.playerPos();
        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const n = this.nodes[i];
            n.age += dt;
            n.fuel -= dt * (n.kind === 'car' || n.kind === 'wall' ? 1 : rain);
            if (n.kind === 'car') {
                const car = n.ref;
                if (!game.vehicles.includes(car) || !car.fire) { if (car.fire) car.fire = null; this.nodes.splice(i, 1); continue; }
                const cp = car.group.position;
                n.x = cp.x; n.y = cp.y - (car.cg || 0.5); n.z = cp.z;
                car.fire.t += dt;
                if (!car.wreck) {
                    car.damage = Math.min(2, (car.damage || 0) + dt * 0.1);
                    if (car.fire.t > car.fire.fuse) this.explode(car);
                }
            }
            if (n.fuel <= 0) { this.burnOut(n); this.nodes.splice(i, 1); continue; }
            n.heat = Math.min(1, n.age / 1.2) * Math.min(1, n.fuel / 2.5);
            // pass it on
            n.next -= dt;
            if (n.next <= 0 && budget > 0) { budget--; n.next = 0.35 + Math.random() * 0.3; if (n.heat > 0.5) this.spread(n, game); this.hurt(n, game, P); }
            // smoke
            n.smoke -= dt;
            const d2 = (n.x - cam.x) ** 2 + (n.z - cam.z) ** 2;
            if (d2 < nearest) { nearest = d2; this.hotX = n.x; this.hotY = n.y; this.hotZ = n.z; }
            if (n.smoke <= 0 && d2 < 150 * 150 && game.carFx) {
                n.smoke = n.kind === 'car' || n.kind === 'wall' || n.kind === 'tree' ? 0.16 : 0.4;
                const top = n.kind === 'tree' || n.kind === 'wall' ? (n.tall || 4) * Math.min(1, 0.3 + n.age / 12) : n.kind === 'car' ? 1.6 : 0.9;
                game.carFx.puff(n.x + (Math.random() - 0.5) * n.r, n.y + top, n.z + (Math.random() - 0.5) * n.r, (Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6, n.kind === 'ground' ? 0.45 : 0.95, n.kind === 'ground' ? 0.6 : 1.1 + Math.random() * 0.5);
            }
            // the flames
            if (d2 > 260 * 260) continue;
            fi = this.draw(n, fi);
            if (gi < NODES) { const gr = n.r * (2.4 + 0.5 * Math.sin(this.time * 9 + n.seed * 20)) * n.heat; _m.compose(_p.set(n.x, n.y + 0.06, n.z), FLAT, _s.set(gr, gr, 1)); this.glows.setMatrixAt(gi++, _m); }
        }
        this.flames.count = fi; this.glows.count = gi;
        this.flames.visible = fi > 0; this.glows.visible = gi > 0;
        this.flames.instanceMatrix.needsUpdate = true; this.glows.instanceMatrix.needsUpdate = true; this.seed.needsUpdate = true;
        // the sound of it
        this.crackle = (this.crackle || 0) - dt;
        if (this.crackle <= 0 && nearest < 45 * 45 && game.audio && game.audio.ok) {
            this.crackle = 0.07 + Math.random() * 0.2;
            // from the nearest flames (the spatial pool does the distance)
            const at = () => game.audio.at(this.hotX, (this.hotY || 0) + 0.5, this.hotZ);
            at().burst(0.07 + 0.13 * Math.random(), 1400 + Math.random() * 3000, 0.02 + Math.random() * 0.03, 'bandpass', 2, 0, 'fire');
            if (Math.random() < 0.25) at().burst(0.14, 220, 0.25, 'lowpass', 0.7, 0, 'fire');
        }
    }

    flame(fi, x, y, z, w, h, yaw, seed) {
        if (fi >= FLAMES) return fi;
        _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(w, h, w));
        this.flames.setMatrixAt(fi, _m);
        this.seed.setX(fi, seed);
        return fi + 1;
    }
    draw(n, fi) {
        const k = n.heat, s = n.seed;
        if (n.kind === 'car') {
            const car = n.ref, yaw = car.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), hl = car.hl || 2.2;
            const top = (car.spec ? car.spec.H : 1.4);
            fi = this.flame(fi, n.x + fx * hl * 0.6, n.y + top * 0.45, n.z + fz * hl * 0.6, 1.5 * k, 1.9 * k, yaw + s, s);
            fi = this.flame(fi, n.x, n.y + top * 0.7, n.z, 1.8 * k, 2.4 * k, yaw + s * 3, s + 0.3);
            fi = this.flame(fi, n.x - fx * hl * 0.6, n.y + top * 0.5, n.z - fz * hl * 0.6, 1.4 * k, 1.7 * k, yaw + s * 5, s + 0.6);
        } else if (n.kind === 'tree') {
            const grow = Math.min(1, 0.25 + n.age / 10), tall = n.tall || 6;
            fi = this.flame(fi, n.x, n.y + 0.2, n.z, 1.4 * k, 2.4 * k, s * 6, s);
            fi = this.flame(fi, n.x, n.y + tall * 0.3 * grow, n.z, 2.6 * k * grow, 3.4 * k * grow, s * 9, s + 0.4);
            if (grow > 0.6) fi = this.flame(fi, n.x, n.y + tall * 0.6 * grow, n.z, 3.2 * k * grow, 3.6 * k * grow, s * 3, s + 0.8);
        } else if (n.kind === 'wall') {
            const yaw = Math.atan2(n.nz, -n.nx);      // across the wall
            const grow = Math.min(1, 0.2 + n.age / 18), tall = n.tall || 6;
            fi = this.flame(fi, n.x, n.y, n.z, 2.6 * k, 2.8 * k, yaw, s);
            if (grow > 0.4) fi = this.flame(fi, n.x - n.nz * 0.7, n.y + tall * 0.35 * grow, n.z + n.nx * 0.7, 2.4 * k, 3.0 * k * grow, yaw, s + 0.5);
            if (grow > 0.7) fi = this.flame(fi, n.x + n.nz * 0.5, n.y + tall * 0.7 * grow, n.z - n.nx * 0.5, 2.2 * k, 2.8 * k * grow, yaw, s + 0.9);
        } else {
            const w = n.r * 1.5 * k;
            fi = this.flame(fi, n.x, n.y, n.z, w, (1.1 + n.r * 0.9) * k, s * 6, s);
            if (n.r > 0.9) fi = this.flame(fi, n.x + Math.cos(s * 40) * n.r * 0.5, n.y, n.z + Math.sin(s * 40) * n.r * 0.5, w * 0.7, (0.8 + n.r * 0.6) * k, s * 11, s + 0.5);
        }
        return fi;
    }

    // A spot that burns passes the flame on to what will burn near it.
    spread(n, game) {
        const by = n.by, R = n.r + 1.9;
        // petrol
        for (const p of this.petrol) if (!p.lit && (p.x - n.x) ** 2 + (p.z - n.z) ** 2 < (R + 0.5) ** 2) this.lightPetrol(p, by);
        // vehicles
        for (const v of game.vehicles) {
            if (v.type !== 'car' || v.fire || v === n.ref) continue;
            const vp = v.group.position;
            const d = Math.hypot(vp.x - n.x, vp.z - n.z) - (v.hl || 2) * 0.7;
            if (d > R || Math.abs(vp.y - n.y) > 4) continue;
            if (v.wreck) { if (Math.random() < 0.2) this.igniteCar(v, by); continue; }
            v.scorch = (v.scorch || 0) + (v.doused > 0.15 ? 5 : 0.45);
            if (v.scorch > 4) this.igniteCar(v, by, v.doused > 0.15);
        }
        if (game.parked && n.age > 2.5) {
            const pc = game.parked.nearest(n, R + 0.5);
            if (pc) { pc.scorch = (pc.scorch || 0) + 0.45; if (pc.scorch > 3 && bodyReady(pc.kind)) { const car = game.parked.takeOver(pc, game); car.npcBrake = true; car.controls.handbrake = 1; car.syncVisual(1, 0); this.igniteCar(car, by); } }
        }
        if (game.traffic) for (const a of game.traffic.agents) {
            if ((a.x - n.x) ** 2 + (a.z - n.z) ** 2 > (R + 1.5) ** 2 || a.v > 3) continue;
            a.scorch = (a.scorch || 0) + 0.45;
            if (a.scorch > 3 && bodyReady(a.kind)) { const car = game.traffic.toPhysics(a, game); car.npcBrake = true; car.controls.brake = 1; this.igniteCar(car, by); break; }
        }
        // street furniture
        for (const c of this.world.colliders.query(n.x, n.z, R + 1)) {
            if (!c.prop || c.prop.broken || c.prop.onFire || !PROP_BURNS[c.prop.type]) continue;
            if (Math.hypot(c.x - n.x, c.z - n.z) < R + c.r && Math.random() < 0.5) this.igniteProp(c, by);
        }
        // trees (not from what a wildfire lit: its grid carries the fire over the country, game/disasters/wildfire.js)
        const wild = by === 'wildfire';
        const t = wild ? null : this.treeNear(n.x, n.z, R + (n.kind === 'tree' ? 3.5 : 1.2));
        if (t && Math.random() < 0.3) this.igniteTree(t, by);
        // dry ground, with the wind
        if (!wild && n.kids < 2 && n.age > 1.5 && (n.kind === 'ground' || n.kind === 'tree' || n.kind === 'petrol' || n.kind === 'prop')) {
            const a = Math.random() * Math.PI * 2, d = n.r + 1.1 + Math.random() * 1.2;
            const x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d;
            const b = this.burnable(x, z);
            if (b > 0 && Math.random() < 0.3 * b && !this.nodes.some((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < 2.2)) {
                if (this.add(x, this.world.groundAt(x, z, n.y + 3), z, { kind: 'ground', r: 0.9 + Math.random() * 0.5, fuel: 8 + Math.random() * 7, by })) n.kids++;
            }
        }
        // walls
        const P = this.crimes && this.crimes.places;
        if (P && n.kind !== 'wall' && n.age > 3 && Math.random() < 0.35) {
            const w = P.wallNear(n.x, n.z, 1.7 + n.r * 0.5);
            if (w && w.dist > -0.5) this.igniteWall(w.box, w.px, w.pz, w.nx, w.nz, by);
        } else if (n.kind === 'wall' && n.age > 6 && n.kids < 2 && Math.random() < 0.3) {
            // along the wall
            const b = n.ref, side = Math.random() < 0.5 ? 1 : -1, ax = -n.nz * side, az = n.nx * side;
            const x = n.x + ax * 3, z = n.z + az * 3;
            if (Math.abs(x - b.x) <= b.w / 2 + 0.3 && Math.abs(z - b.z) <= b.d / 2 + 0.3 && this.igniteWall(b, x - n.nx * 0.12, z - n.nz * 0.12, n.nx, n.nz, by)) n.kids++;
        }
    }

    // People in the flames, the player among them.
    hurt(n, game, P) {
        const R = n.r + 0.9;
        const W = game.weapons;
        if (W && !W.down && Math.abs(P.y - n.y) < 3 && (P.x - n.x) ** 2 + (P.z - n.z) ** 2 < (game.mode === 'drive' ? 1.2 : R * R) * n.heat) {
            if (game.mode !== 'drive' || (game.vehicle && game.vehicle.fire)) { W.damagePlayer(game.mode === 'drive' ? 9 : 6); if (!this.warned || this.time - this.warned > 4) { this.warned = this.time; game.ui.message('You are burning: get out of the fire', 2); } }
        }
        if (game.vehicle && game.vehicle === n.ref && W && !W.down) W.damagePlayer(8);
        if (!game.peds) return;
        for (const p of game.peds.list) {
            if (p.mode === 'dead') continue;
            const d2 = (p.x - n.x) ** 2 + (p.z - n.z) ** 2;
            if (d2 < R * R && Math.abs(p.y - n.y) < 3) this.crimes ? this.crimes.hurtPed(p, 16, p.x - n.x, p.z - n.z, n.by === 'player' ? 'fire' : null) : game.peds.shot(p, 16, p.x - n.x, p.z - n.z, false);
            else if (d2 < 144 && p.mode !== 'flee' && p.mode !== 'down' && p.mode !== 'stagger' && !p.keeper && !p.calling) game.peds.flee(p, n.x, n.z, 5 + Math.random() * 4);
        }
    }

    // What is left when a spot has burnt out.
    burnOut(n) {
        const g = this.game, fx = g.weapons && g.weapons.fx;
        if (fx && n.kind !== 'car') fx.hole(n.x, g.weapons.surfaceY(n.x, n.z, n.y), n.z, 0, 1, 0, 1.6 + n.r * 1.6);
        if (n.kind === 'prop') {
            const c = n.ref, p = c.prop;
            if (p && !p.broken && g.onProp) { this.push = this.push || { vel: new THREE.Vector3() }; this.push.vel.set(0, 0, 0); g.onProp(c, 1, this.push); }
        } else if (n.kind === 'tree') {
            const t = n.ref;
            t.onFire = false; t.burnt = true;
            // the crown is gone: a bare trunk is left
            const city = this.world.city;
            // (the fields are given the trees chunk by chunk: the crown field of its kind leaves it out, the trunk stays)
            const crowns = new Set((city.crownFields || []).map((c) => c.field));
            for (const f of (city.treeFields && city.treeFields[t.type]) || []) if (crowns.has(f) && f.drop) f.drop(t);
        } else if (n.kind === 'wall') {
            const b = n.ref;
            if (b.burn) { b.burn.nodes = Math.max(0, b.burn.nodes - 1); b.burn.t += n.life; if (b.burn.t > 150) b.burn.out = true; }
            if (fx) fx.hole(n.x + n.nx * 0.05, n.y + 1.4, n.z + n.nz * 0.05, n.nx, 0, n.nz, 3.2);
        } else if (n.kind === 'car') {
            const car = n.ref;
            if (car) car.fire = null;
        }
    }

    // ------------------------------------------------------------------ explosions
    // The tank goes up: the car is a wreck, what stands near is thrown down, the cars
    // beside it catch fire.
    explode(car) {
        const g = this.game, P = car.group.position, W = g.weapons, fx = W && W.fx;
        const by = car.fire ? car.fire.by : null, gen = car.fire ? car.fire.gen || 0 : 0;
        this.exploded++;
        this.wreck(car);
        car.fire = { t: 0, fuse: 1e9, by, gen };
        const n = this.nodes.find((m) => m.ref === car);
        if (n) { n.fuel = 22 + Math.random() * 10; n.life = n.fuel; }
        car.vel.y += 5.5; car.angVel.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4);
        if (car.awake === false) car.awake = true;
        if (fx) {
            (fx.blastFlash ? fx.blastFlash(P.x, P.y + 1.0, P.z, 5) : fx.flash(P.x, P.y + 0.6, P.z, 0, 1, 0, 1));      // (round 18: not a 9 m beam)
            fx.burst(P.x, P.y + 0.5, P.z, 0, 1, 0, 26, 0xffb040, 14, 0.09, 9.8, 0.9, 1);
            fx.burst(P.x, P.y + 0.5, P.z, 0, 1, 0, 16, 0x2a2622, 9, 0.12, 9.8, 1.2, 1);
        }
        if (g.carFx) for (let i = 0; i < 14; i++) g.carFx.puff(P.x + (Math.random() - 0.5) * 3, P.y + Math.random() * 2, P.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4, 1, 1.6 + Math.random());
        const dc = g.camera.position.distanceTo(P);
        if (g.audio && g.audio.ok) { g.audio.at(P).explosion(1); g.audio.at(P).impact(40, dc < 12); }
        if (dc < 60) g.rig.addShake(Math.min(1.5, 14 / Math.max(4, dc)));
        if (fx) fx.hole(P.x, W.surfaceY(P.x, P.z, P.y), P.z, 0, 1, 0, 6);
        const d = g.destruction;
        if (d && d.damageAt) { try { d.damageAt(P.x, P.y, P.z, 8, 1500, 'blast'); } catch (e) { /* the other system's business */ } }      // (kilojoules: as a fuel pump, game/destruction.js)
        this.blast(P.x, P.y, P.z, 8.5, 95, by, car, gen + 1);
        if (this.crimes) this.crimes.loud(P, 170, 'explosion', by === 'player');
        if (g.slowmo) g.slowmo.event('carBlast', P, { byPlayer: by === 'player' });      // SLOW-MOTION MOMENTS: a car goes up (game/slowmo.js)
    }

    // Everything within r of a blast.
    blast(x, y, z, r, dmg, by, skip = null, gen = 1) {
        const g = this.game, W = g.weapons;
        const P = g.playerPos();
        const dp = Math.hypot(P.x - x, P.z - z);
        if (W && !W.down && dp < r && Math.abs(P.y - y) < 5) {
            const inIt = g.vehicle && g.vehicle === skip;
            if (g.mode === 'drive' && g.vehicle) g.exitVehicle(true);
            W.damagePlayer(inIt ? 200 : dmg * (1 - dp / r));
            if (!W.down && g.mode === 'foot') { g.player.knock = Math.max(g.player.knock, 1.6); g.player.vel.set((P.x - x) / (dp || 1) * 6, 4, (P.z - z) / (dp || 1) * 6); }
        }
        if (g.peds) for (const p of g.peds.list) {
            if (p.mode === 'dead') continue;
            const d = Math.hypot(p.x - x, p.z - z);
            if (d > r * 1.6) continue;
            const dx = (p.x - x) / (d || 1), dz = (p.z - z) / (d || 1);
            if (d < r * 0.55) { if (this.crimes) this.crimes.hurtPed(p, 200, dx, dz, by === 'player' ? 'explosion' : null); else g.peds.shot(p, 200, dx, dz, false); }
            else if (d < r) { if (this.crimes) this.crimes.hurtPed(p, 30, dx, dz, by === 'player' ? 'explosion' : null); if (p.mode !== 'dead') g.peds.shoved(p, dx, dz); }
            else g.peds.flee(p, x, z, 8);
        }
        if (g.officers) for (const o of g.officers.list) { const d = Math.hypot(o.x - x, o.z - z); if (d < r) g.officers.shot(o, d < r * 0.5 ? 200 : 40, o.x - x, o.z - z, false, false); }
        for (const v of g.vehicles) {
            if (v === skip || v.type !== 'car') continue;
            const vp = v.group.position, d = Math.hypot(vp.x - x, vp.z - z);
            if (d > r) continue;
            const k = 1 - d / r;
            v.vel.x += (vp.x - x) / (d || 1) * 5 * k; v.vel.z += (vp.z - z) / (d || 1) * 5 * k; v.vel.y += 2.5 * k;
            v.damage = Math.min(2, (v.damage || 0) + 0.5 * k);
            if (v.awake === false) v.awake = true;
            if (d < r * 0.7 && !v.fire && gen < 3) { v.scorch = 10; v.doused = Math.max(v.doused || 0, 0.3); this.igniteCar(v, by, true, gen); }
        }
        if (g.parked && gen < 3) for (let k = 0; k < 2; k++) {
            const pc = g.parked.nearest({ x, z }, r * 0.6);
            if (!pc || !bodyReady(pc.kind)) break;
            const car = g.parked.takeOver(pc, g); car.npcBrake = true; car.controls.handbrake = 1; car.syncVisual(1, 0);
            this.igniteCar(car, by, true, gen);
        }
        for (const c of this.world.colliders.query(x, z, r)) {
            if (!c.prop || c.prop.broken || !c.phys || c.phys.mass > 400 || Math.hypot(c.x - x, c.z - z) > r * 0.7) continue;
            this.push = this.push || { vel: new THREE.Vector3() };
            this.push.vel.set((c.x - x) * 2, 0, (c.z - z) * 2);
            if (g.onProp) g.onProp(c, 8, this.push);
        }
        // the ground round it burns for a while
        for (let k = 0; k < 4; k++) { const a = Math.random() * 6.28, d = 1.5 + Math.random() * 2.5; const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; this.add(px, this.world.groundAt(px, pz, y + 2), pz, { kind: 'ground', r: 0.8 + Math.random() * 0.5, fuel: 6 + Math.random() * 6, by }); }
    }

    // A burnt-out car: black, glass gone, tyres flat, and it will not drive again until
    // it is repaired.
    wreck(car) {
        if (car.wreck) return;
        car.wreck = { paint: car.material.userData.uPaint ? car.material.userData.uPaint.value.getHex() : 0x808080, rough: car.material.userData.uPaintRough ? car.material.userData.uPaintRough.value : 0.4 };
        if (car.material.userData.uPaint) car.material.userData.uPaint.value.setHex(0x16130f);
        if (car.material.userData.uPaintRough) car.material.userData.uPaintRough.value = 0.95;
        if (car.material.userData.uSheen) car.material.userData.uSheen.value = 0;
        car.damage = 2;
        if (car.model && car.model.panes) for (const name of Object.keys(car.model.panes)) crackPane(car, name, 2);
        for (let i = 0; i < car.wheels.length; i++) car.burstTyre(i);
        if (car.parts) {
            if (car.parts.bonnet && !car.parts.bonnet.gone) detachPart(car, 'bonnet', { x: 0, y: 0, z: -1 });
            for (const name of ['doorFL', 'doorFR']) if (car.parts[name] && !car.parts[name].gone) setPartOpen(car, name, 0.7);
        }
        car.siren = false; car.lightsOn = false; car.horn = false;
        car.setControls = () => { const c = car.controls; c.throttle = 0; c.brake = 0; c.steer = 0; c.handbrake = 1; };
        car.setControls();
        // (it can be mended: a garage, or R for your own)
        const repair = car.repair.bind(car);
        car.repair = () => { repair(); if (car.wreck) this.unwreck(car); };
        car.npc = true; car.npcBrake = true; car.hasDriver = false;
        const pol = this.game.police;
        if (pol) for (const u of pol.units) if (u.car === car) u.empty = true;
    }
    unwreck(car) {
        const w = car.wreck;
        car.wreck = null; car.scorch = 0; car.fire = null;
        if (car.material.userData.uPaint) car.material.userData.uPaint.value.setHex(w.paint);
        if (car.material.userData.uPaintRough) car.material.userData.uPaintRough.value = w.rough;
        delete car.setControls;
    }

    // A petrol bomb breaks at (x, y, z).
    splash(x, y, z, by = 'player') {
        const g = this.game, fx = g.weapons && g.weapons.fx;
        const gy = this.world.groundAt(x, z, y + 1);
        if (fx) { fx.burst(x, y, z, 0, 1, 0, 14, 0xffa030, 6, 0.06, 9.8, 0.6, 1); fx.burst(x, y, z, 0, 1, 0, 8, 0x9fd0a0, 4, 0.03, 9.8, 0.5, 1); }
        if (g.audio && g.audio.ok) { g.audio.at(x, y, z).glass(0.6); g.audio.at(x, y, z).burst(0.5, 160, 0.5, 'lowpass', 0.7, 0, 'fire'); }
        if (gy < this.world.waterLevelAt(x, z)) return;
        const n = this.add(x, gy, z, { kind: 'petrol', r: 1.5, fuel: 13, by });
        if (n) n.next = 0.05;
        for (let k = 0; k < 5; k++) { const a = k * 1.257 + Math.random() * 0.6, d = 1.3 + Math.random() * 1.4; const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; this.add(px, this.world.groundAt(px, pz, y + 1), pz, { kind: 'petrol', r: 0.8, fuel: 7 + Math.random() * 5, by }); }
        for (const v of g.vehicles) if (v.type === 'car' && !v.fire && Math.hypot(v.group.position.x - x, v.group.position.z - z) < (v.hl || 2) + 1.6) this.igniteCar(v, by, true);
        const P = this.crimes && this.crimes.places;
        const w = P && P.wallNear(x, z, 2.6);
        if (w) this.igniteWall(w.box, w.px, w.pz, w.nx, w.nz, by);
        if (g.peds) for (const p of g.peds.list) if (p.mode !== 'dead' && (p.x - x) ** 2 + (p.z - z) ** 2 < 6.5) this.crimes.hurtPed(p, 45, p.x - x, p.z - z, by === 'player' ? 'fire' : null);
        this.arson(x, z, 'the street with a petrol bomb', by);
        if (g.peds) g.peds.scare({ x, z }, 22);
    }

    // A new game: nothing burns.
    clear() {
        for (const n of this.nodes) { if (n.kind === 'car' && n.ref) n.ref.fire = null; if (n.kind === 'tree' && n.ref) n.ref.onFire = false; if (n.kind === 'prop' && n.ref && n.ref.prop) n.ref.prop.onFire = false; }
        this.nodes.length = 0; this.arsonEntry = null;
        for (const p of this.petrol.slice()) this.dry(p);
        this.flames.visible = false; this.glows.visible = false; this.flames.count = 0; this.glows.count = 0;
    }
}

function mergePlanes(list) {
    let n = 0;
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of flat) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of flat) { pos.set(g.attributes.position.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
}

void _e;
