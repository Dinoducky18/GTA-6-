// Traffic: cars that keep to their lane on the road graph, follow the car in front
// (intelligent-driver model), stop at red lights and for anything in the way, give way
// at junctions, indicate before turning, and honk when kept waiting. They are drawn
// instanced, one draw call per model. A car that is hit, or taken, becomes a full
// physics car.
//
// Who is in front of whom and who may enter a junction is decided in a Web Worker over a
// spatial hash of all the cars (ai/worker/brain.js, client.js); here the cars move, and
// meet what is not traffic (physics cars, the player, people). The rules that keep the
// traffic flowing:
//   - junctions: one at a time on a conflict, first come first served, never into a
//     junction whose exit has no room (nobody stops in the box); a car locked in a
//     junction for four seconds passes through the others in it (gridlock cleared);
//   - lanes: a car keeps its lane and its gap; on a road of two lanes a way it changes
//     lane round a car that has stopped; on a road of one it overtakes a stopped car only
//     when the opposite lane is clear 50 m ahead;
//   - stuck: a car stopped by something that does not move (not a red light, not a queue
//     at a junction) for twelve seconds backs up briefly if the way behind is clear, then
//     turns round and takes another way; one stuck for twenty-five seconds out of sight
//     is taken away (another comes);
//   - a car that was bumped (a physics car now) and has come to rest rejoins the traffic
//     when it stands in a lane, and is taken away out of sight when it does not.
// Nothing is allocated per car per frame (the arrays and objects of the old code went).
//
// ROUND 20 (AI): faster and better.
//   - a car looks round (the car in front, physics cars, the player, people, the lights) every frame only when it is
//     near the player; further off every second or fourth frame (ai/tuning.js AI.tiers). Between looks it keeps the
//     acceleration it chose and never goes past what was in its way, and its place is still moved every frame;
//   - people in the way are found through the frame's spatial hash (ai/director.js), not by looking at everybody; so
//     are the cars a physics car touches, the cars beside a lane and the car nearest the player;
//   - lane changes: the worker advises one round a slower car or into the lane for the next turn when the other lane is
//     clear; the car eases across over a couple of seconds, indicating;
//   - the player's car: a driver honks soon when it stands in his way, brakes and swerves to the kerb when it comes at
//     him head on or cuts in close; a siren behind makes him slow down and keep right.
//
// ROUND 31 (AI and animation polish), measured in web/test/r31ai.mjs:
//   - a turn through a junction is driven at the car's own speed all the way (the curve's parameter was moved by the
//     metres gone over a fixed length, so a car sped up and dragged through every turn);
//   - closing on something that stands (a red light, a stopped queue) between two looks, a car brakes as hard as stopping
//     short of it takes, instead of being stopped dead at the line in one frame;
//   - the heading turns at most so fast for the speed (a bend of a real-map street, the start of a lane change, a
//     sidestep), so a car no longer flicks round where two pieces of a street meet.

import { lodScale, lodCamera, LOD } from '../world/lod.js';
import * as THREE from 'three';
import { SPECS } from '../vehicles/carmodels.js';
import { CarInstancer, liveryOf } from '../vehicles/carinst.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { VARIANTS, SERVICE } from '../vehicles/carprofiles.js';
import { fitGround, newFit, footprintOf } from '../vehicles/groundfit.js';
import { ROAD_BY_ID, D, DISTRICTS, ANY_ROAD } from '../world/plan.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { AI } from './tuning.js';      // (round 20: the numbers the drivers are tuned by)
import { MINI, MINI_CAPS, MINI_TRAFFIC_KINDS } from '../core/edition.js';
import { animLod, REACH } from '../core/animlod.js';      // (round 16: animation level of detail by distance)

export const TRAFFIC_KINDS = ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'taxi', 'police'];
const PAINTS = [0xc8ccd2, 0x1d1f24, 0xf2f2f0, 0x7a0e12, 0x16335f, 0x9aa3ad, 0x2c4a2f, 0xb8860b, 0x5a1d6b, 0xd65a1a, 0x0f6f8f, 0x3a3a40, 0xe8d9b0, 0x8b1a1a, 0x00abeb, 0xffc837];
const MIX = {
    default: ['saloon', 'saloon', 'hatch', 'hatch', 'suv', 'suv', 'pickup', 'van', 'muscle', 'taxi', 'super'],
    [D.DOWNTOWN]: ['saloon', 'saloon', 'hatch', 'taxi', 'taxi', 'suv', 'van', 'super', 'muscle'],
    [D.HARBORSIDE]: ['van', 'van', 'pickup', 'pickup', 'saloon', 'suv', 'hatch'],
    [D.RUSTBELT]: ['van', 'pickup', 'pickup', 'saloon', 'suv', 'hatch', 'muscle'],
    [D.SUNSET_HILLS]: ['suv', 'suv', 'super', 'muscle', 'saloon', 'hatch'],
    [D.PINE_RIDGE]: ['pickup', 'suv', 'suv', 'saloon'],
};
// What drives in the districts of the counties and the newer parts of the city, by the
// kind of district: family cars in the suburbs, pickups and a tractor now and then in the country.
const KIND_MIX = {
    midtown: ['saloon', 'saloon', 'hatch', 'taxi', 'suv', 'van', 'super', 'muscle'], blocks: ['saloon', 'hatch', 'hatch', 'taxi', 'suv', 'van', 'pickup'],
    foundry: ['van', 'van', 'pickup', 'pickup', 'saloon', 'suv', 'hatch'],
    suburb: ['suv', 'suv', 'suv', 'saloon', 'saloon', 'hatch', 'pickup', 'van', 'muscle'], village: ['suv', 'saloon', 'saloon', 'hatch', 'pickup', 'van', 'taxi'],
    golf: ['suv', 'saloon', 'super', 'muscle'], town: ['pickup', 'pickup', 'saloon', 'suv', 'van', 'hatch', 'tractor'],
    farm: ['pickup', 'pickup', 'pickup', 'tractor', 'tractor', 'suv', 'saloon', 'van'], forest: ['pickup', 'pickup', 'suv', 'tractor'],
    woods: ['pickup', 'pickup', 'suv', 'van', 'tractor'], quarry: ['pickup', 'van', 'suv'],
    // the coastal city round the old island (world/districts/)
    deco: ['super', 'muscle', 'taxi', 'taxi', 'saloon', 'hatch', 'suv'], towers: ['saloon', 'saloon', 'taxi', 'taxi', 'suv', 'super', 'van'],
    marina: ['suv', 'super', 'super', 'muscle', 'saloon'], port: ['van', 'van', 'pickup', 'pickup', 'saloon', 'suv'],
    airport: ['taxi', 'taxi', 'saloon', 'suv', 'van', 'hatch'], civic: ['saloon', 'hatch', 'taxi', 'suv', 'van'],
    // the Everglades: pickups with boat trailers' worth of fishermen, tourists' cars, a swamp buggy now and then
    glades: ['pickup', 'pickup', 'suv', 'saloon', 'van', 'pickup', 'swampbuggy'], cypress: ['pickup', 'pickup', 'suv', 'saloon', 'swampbuggy'], mangrove: ['pickup', 'suv', 'van'],
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0), _camFwd = new THREE.Vector3();
const _fq = new THREE.Quaternion();
// cars nearer than this (squared, metres) stand on the ground under their four wheels (ai/traffic.js draw): tilted to
// the slope and at the height where no tyre is in the road; further off they are small and stay level
const FIT_D2 = 140 * 140;
// ---- round 12 (glitch fix): how the tilt of a near traffic car eases to the road's (seconds) and how far it may lag it (slope units)
const FIT_TAU = 0.04, FIT_LAG = 0.012;
// ---- end round 12 block
const tmpPt = { x: 0, y: 0, z: 0, yaw: 0 };
const NO_NODE = { id: -1 };        // (the 'junction' of a turn made in the middle of a street)
// what probe() found (one object, filled again each call)
const OB = { gap: 60, v: 0, what: null, still: false };

const TRAFFIC_MAX = { low: 26, medium: 40, high: 60, ultra: 80 };
// full-detail cars: within this many metres, the mid level up to this far, at most this many full ones
// near, mid and far end at these distances (beyond: a box); the last number is how many cars may be near at once
export const NEAR = { verylow: [0, 12, 0, 40], low: [14, 60, 2, 110], medium: [20, 90, 4, 170], high: [26, 120, 6, 230], ultra: [32, 150, 10, 300] };

// seconds stopped by something that does not move: before backing up and turning round;
// before being taken away when nobody is looking
const STUCK_TURN = 12, STUCK_GONE = 25;

const WAKE_WANT = { whole: false, urgent: true };

export class Traffic {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.net = game.net;
        this.agents = [];
        this.setQuality(game.quality.name);
        this.meshes = {};
        // room for the ultra count at double density in the rush hour, so quality and
        // density can change during play (an instance slot costs only 64 bytes)
        this.cap = Math.ceil(TRAFFIC_MAX.ultra * 2 * 1.2) + 8;
        const scene = game.scene;
        // three levels of detail per model, instanced (vehicles/carinst.js)
        this.inst = new CarInstancer(scene, { caps: [8, 40, 60], wheelCaps: [64, 480], impostors: this.cap, physical: game.quality.name !== 'low', wear: game.quality.name !== 'low' });
        // headlight pools on the road ahead of each car at night (additive decals)
        const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        this.poolMat = new THREE.ShaderMaterial({
            uniforms: { uTex: { value: game.world.city.tex.glow }, uI: { value: 0 } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
            fragmentShader: 'uniform sampler2D uTex; uniform float uI; varying vec2 vUv; void main(){ float a = texture2D(uTex, vUv).a; gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * a * uI, 1.0); }',
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
        });
        this.pools = new THREE.InstancedMesh(pg, this.poolMat, this.cap);
        this.pools.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.pools.count = 0;
        this.pools.frustumCulled = false;
        this.pools.renderOrder = 4;
        scene.add(this.pools);
        this.spawnTimer = 0;
        this.rnd = Math.random;
        this.density = game.settings.traffic;
        this.nextId = 1;
        this.honks = [];
        this.tick = 0;
        this.rejoinT = 0;
        // the decisions: in a worker (ai/worker/client.js)
        this.ai = game.ai;
        this.brain = game.ai.brain;
        this.fresh = [];           // (cars made this frame: not yet in the frame's spatial hash)
        this.h = 0.016;            // the time of the step being driven
        this.q = { gap: 60.5, lead: 0.5, vmax: 9.5, acc: 0.5 };      // the driver model's question and answer
        this.counts = { despawned: 0, turnedRound: 0, backedUp: 0, overtakes: 0, laneChanges: 0, rejoined: 0, removedBumped: 0, swerves: 0, honksAtPlayer: 0, yielded: 0 };
    }

    setQuality(name) { this.max = MINI ? MINI_CAPS.traffic : TRAFFIC_MAX[name] || 50; }     // (the Mini edition: about 30 cars at most)

    target() {
        const h = this.game.hour;
        // (round 30, not in Mini: the rush hours heavier, a lunchtime bump; low quality a little less so)
        const peak = MINI ? 1.2 : this.game.quality && this.game.quality.name === 'low' ? 1.28 : 1.38;
        const lowQ = this.game.quality && (this.game.quality.name === 'low' || this.game.quality.name === 'verylow');
        const rush = (h > 7 && h < 9.5) || (h > 16.5 && h < 19) ? peak : !MINI && !lowQ && h > 12 && h < 14 ? 1.1 : h > 23 || h < 5 ? 0.45 : 1;
        // busy in the city, moderate in the suburbs, sparse in the country
        const P = this.game.playerPos();
        this.busy = this.busy === undefined ? this.world.busy(P.x, P.z) : this.busy + (this.world.busy(P.x, P.z) - this.busy) * 0.02;
        return Math.min(this.cap - 8, Math.round(this.max * this.game.eff.traffic * rush * this.busy * (this.weatherK ?? 1)));      // (less of it in bad weather)
    }

    // A new agent of `kind` on edge e, direction dir, lane, at s metres along the edge.
    makeAgent(kind, color, e, dir, lane, s, v) {
        const cls = ROAD_BY_ID[e.cls];
        const slow = kind === 'tractor' ? 0.42 : 1;       // a tractor holds everybody up
        this.net.pointOn(e, dir, lane, s, tmpPt);
        // ROUND 20 (garbage): every car is ONE shape. Every field a car ever has is here, in this order, with a value of
        // its kind (numbers as numbers), the fields other systems keep on a car included: a field added later, or a number
        // put where there was none, gives the engine a second shape for "a car", and then every fraction read from or
        // written to any car makes a new number on the heap (tens of kilobytes a frame). The objects a car uses again
        // and again (its turn through a junction, its choice of the next street) are made here, once.
        const v0 = v ?? Math.min(cls.limit * 0.7, 9) * slow;
        const ag = {
            id: this.nextId++, kind, color, len: SPECS[kind].L,
            edge: e, dir, lane, s, s1: this.net.spanEnd(e, dir), v: v0, vmax: cls.limit * (0.85 + this.rnd() * 0.3) * slow,
            state: 'lane', turn: null, next: null, x: tmpPt.x, y: tmpPt.y, z: tmpPt.z, yaw: tmpPt.yaw, spin: 0, brake: 0, wait: 0, indicator: 0,
            accel: 1.6 + this.rnd() * 1.2, gapT: 1.1 + this.rnd() * 0.6, steer: 0,
            stopped: 0, stuck: 0, held: false, leave: false, latShift: 0, yawErr: 0, pass: 0, passOff: 0, passFor: 0, passYaw: 0, rev: 0, reversing: false, triedTurn: false,
            leader: null, mayEnter: undefined, ghost: false, oppClear: false, tick: this.tick, wantOpt: null,
            // (round 20) what the last look decided, kept between looks; lane changes; the player's car and sirens
            acc: 0, gapLeft: 1e9, gapLead: 9, vyaw: tmpPt.yaw, tier: 0, look: true, blockedNow: false, blockedBy: null, E: null, arm: -1, lanes: 1,
            laneTo: -1, laneT: 2 + this.rnd() * 4, indLane: 0, indT: 0, side: 0, sideTo: 0, sideT: 0, sirenT: 0, honkT: 0, pWait: 0, obWhat: null, obGap: 60,
            // drawing (draw() below): the level of detail drawn, the wheels as last shown, the fit to the ground
            lod: -1, spinShown: 0, steerShown: 0, fit: null, fp: null, gy: 0, gyx: 1e9, gyz: 1e9, went: 0,
            // other systems' own: the animation schedule (core/animlod.js), the driver's look (game/people.js), a siren, fire
            // (crime/fire.js), storms and floods (game/disasters/), the radio (audio/)
            lodLag: 0, lodDue: -1e9, lodI: undefined, driverLook: null, copLook: null, siren: false, scorch: 0,
            evacV: undefined, floodV: undefined, evac: false, queue: false, nhRadio: undefined, nhEngine: undefined, nhPanner: undefined, nhKey: undefined, nhStep: undefined,
            // the objects used again and again: the turn, and the three choices of a next street (two in turn, one for turning round)
            T: { p0x: 0, p0z: 0, p1x: 0, p1z: 0, p2x: 0, p2z: 0, c1x: 0, c1z: 0, c2x: 0, c2z: 0, len: 1, t: 0, nx: null, node: NO_NODE, arm: -1, s0: -1, avoid: -1, ignore: null },
            nxA: { edge: e, dir: 1, lane: 0, turn: 0, node: null, arm: -1 }, nxB: { edge: e, dir: 1, lane: 0, turn: 0, node: null, arm: -1 }, nxU: { edge: e, dir: 1, lane: 0, turn: 2, node: null, arm: -1 },
        };
        this.onEdge(ag);
        ag.next = this.chooseNext(ag);
        return ag;
    }

    // (round 20) what a car needs of its street every frame, looked up once when it comes onto it
    onEdge(a) {
        const e = a.edge;
        a.s1 = this.net.spanEnd(e, a.dir);
        a.E = this.net.nodes[a.dir > 0 ? e.b : e.a];
        a.arm = this.net.armOf(a.E, e.id);
        a.lanes = ROAD_BY_ID[e.cls].lanes;
        a.look = true;
    }

    spawnAround(px, pz, camFwd, minR, maxR) {
        for (let tries = 0; tries < 8; tries++) {
            const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
            const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
            if (r < 160 && camFwd && (Math.cos(a) * camFwd.x + Math.sin(a) * camFwd.z) > 0.2) continue;
            const nr = this.world.plan.nearestRoad(x, z, 50, ANY_ROAD);      // (round 22: every road, a city's freeways too)
            if (!nr) continue;
            const e = nr.edge;
            let dir = this.rnd() < 0.5 ? 1 : -1;
            if (e.oneway) dir = e.oneway > 0 ? 1 : -1;      // (a one-way street: its own way)
            const cls = ROAD_BY_ID[e.cls];
            const lane = cls.lanes > 1 && this.rnd() < 0.5 ? 1 : 0;
            const s0 = this.net.spanStart(e, dir), s1 = this.net.spanEnd(e, dir);
            if (s1 - s0 < 8) continue;
            const s = s0 + 3 + this.rnd() * Math.max(0, s1 - s0 - 10);
            this.net.pointOn(e, dir, lane, s, tmpPt);
            if (this.blockedAt(tmpPt.x, tmpPt.z, 9)) continue;
            const d = this.world.plan.district(tmpPt.x, tmpPt.z);
            const mix = MIX[d] || (DISTRICTS[d] && KIND_MIX[DISTRICTS[d].kind]) || MIX.default;
            let kind = mix[Math.floor(this.rnd() * mix.length)];
            // one of the models of that kind; now and then a bus, a truck, an ambulance
            { const v = VARIANTS[kind]; if (v) kind = v[Math.floor(this.rnd() * v.length)]; }
            if (this.rnd() < 0.06 && cls.lanes > 1) kind = SERVICE[Math.floor(this.rnd() * SERVICE.length)];
            if (this.rnd() < (this.policeShare || 0.05)) kind = 'police';
            if (MINI && kind !== 'police') kind = MINI_TRAFFIC_KINDS[Math.floor(this.rnd() * MINI_TRAFFIC_KINDS.length)];      // (round 15: four shared models)      // (HEAT, round 12: game/heat.js raises the share where the heat is high)
            const ag = this.makeAgent(kind, liveryOf(kind) ?? PAINTS[Math.floor(this.rnd() * PAINTS.length)], e, dir, lane, s);
            this.agents.push(ag);
            this.fresh.push(ag);
            // its bodies are grown now, off the main thread, long before it comes near
            prebuild.want(kind, 2); prebuild.want(kind, 1);
            return ag;
        }
        return null;
    }

    // anything (traffic or a physics car) within r of (x, z)? (but, butCar: an agent, a car not to count)
    blockedAt(x, z, r, but = null, butCar = null) {
        // (round 20: the cars near through the frame's spatial hash, and those made since it was built)
        if (this.ai.carWithin(x, z, r, but)) return true;
        const fr = this.fresh, vs = this.game.vehicles, r2 = r * r;
        for (let k = 0; k < fr.length; k++) { const a = fr[k]; if (a !== but && a.tick >= 0 && (a.x - x) * (a.x - x) + (a.z - z) * (a.z - z) < r2) return true; }
        for (let k = 0; k < vs.length; k++) { const v = vs[k]; if (v === butCar) continue; const p = v.group.position; if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < r2) return true; }
        return false;
    }

    // Where to go at the end of the edge. avoid: an edge not to take (the way that was blocked).
    chooseNext(ag, avoid = -1) {
        // (round 20: nothing is made; the answer is written into whichever of the car's two choices is not in use)
        const net = this.net;
        const ei = net.pickNext(ag.edge, ag.dir, this.rnd(), avoid), ne = net.edges[ei], ndir = net.pickDir;
        const cls = ROAD_BY_ID[ne.cls];
        const E = net.nodes[ag.dir > 0 ? ag.edge.b : ag.edge.a];
        const arrive = net.armOf(E, ag.edge.id), leave = net.armOf(E, ei);
        // turn: 0 straight, 1 right, -1 left, 2 u-turn
        let turn = 0;
        if (arrive >= 0 && leave >= 0) {
            const d = (leave - arrive + 4) % 4;
            turn = d === 2 ? 0 : d === 1 ? -1 : d === 3 ? 1 : 2;
        }
        let lane = 0;
        if (cls.lanes > 1) lane = turn === -1 ? 1 : turn === 1 ? 0 : Math.min(ag.lane, 1);
        const out = ag.next === ag.nxA ? ag.nxB : ag.nxA;
        out.edge = ne; out.dir = ndir; out.lane = lane; out.turn = turn; out.node = E; out.arm = arrive;
        return out;
    }

    // ------------------------------------------------------------------ update
    update(dt, game) {
        const P = game.playerPos();
        const camFwd = game.camera.getWorldDirection(_camFwd);
        const cam = game.camera.position;
        this.tick++;
        // keep the count round the player
        // (a part that takes over 20 ms is named in the frame's hitch note, core/perf.js: the frame floor logs it as the cause)
        const t0 = performance.now();
        this.spawnTimer -= dt;
        const want = this.target();
        if (this.agents.length < want && this.spawnTimer <= 0) {
            this.spawnTimer = 0.12;
            const n = Math.min(4, want - this.agents.length);
            for (let k = 0; k < n; k++) this.spawnAround(P.x, P.z, camFwd, this.agents.length < want * 0.5 ? 40 : 90, 330);
        }
        this.fresh.length = 0;
        const TR = AI.tiers, n2 = TR.carNear * TR.carNear, m2 = TR.carMid * TR.carMid;
        for (let i = this.agents.length - 1; i >= 0; i--) {
            const a = this.agents[i];
            const d2 = (a.x - P.x) ** 2 + (a.z - P.z) ** 2;
            let gone = a.leave || ((d2 > 400 * 400 || this.agents.length > want + 6) && d2 > 200 * 200);
            // hopelessly stuck, and nobody is looking: taken away (another will come)
            if (!gone && a.stuck > STUCK_GONE && !this.inSight(a.x, a.z, cam, camFwd)) { gone = true; this.counts.despawned++; }
            if (gone) { a.tick = -1; this.agents.splice(i, 1); }
            else { a.tick = this.tick; a.tier = d2 < n2 ? 0 : d2 < m2 ? 1 : 2; }
        }
        // (round 20) the cars the player's car, or a patrol car in a chase, may touch in the next second or two: their full
        // bodies are asked for now (the drive session's hook, game.prewake; before it, the body worker's own queue), so
        // that the touch does not grow a body in its frame
        if (this.tick % 10 === 0) this.prewakeNear(game);
        // bumped cars at rest: back into the traffic, or away
        const t1 = performance.now();
        this.rejoinT -= dt;
        if (this.rejoinT <= 0) { this.rejoinT = 0.5; this.rejoin(game, cam, camFwd); }
        const t2 = performance.now();
        const steps = Math.ceil(dt / 0.05);
        const h = dt / steps;
        // (round 20: a look round by distance, each car in its own frame; the cars are moved every frame, in steps of at most 0.05 s)
        const tick = this.tick, e1 = TR.carMidEvery, e2 = TR.carFarEvery;
        for (let i = 0; i < this.agents.length; i++) {
            const a = this.agents[i];
            if (a.tier === 0 || (tick + a.id) % (a.tier === 1 ? e1 : e2) === 0) a.look = true;
        }
        // (the step's time is left in this.h: a fraction handed to a function for every car is a new number on the heap)
        this.h = h;
        for (let k = 0; k < steps; k++) for (let i = 0; i < this.agents.length; i++) this.drive(this.agents[i], game);
        // the decisions for the next frame (in the worker)
        this.brain.submit(this.agents, dt);
        const t3 = performance.now();
        this.draw(game);
        const t4 = performance.now();
        // (round 16: the drawing of the traffic is its own line in the perf report, "traffic visuals", out of "Traffic")
        const pf = game.perf;
        if (pf && pf.cur) { pf.cur[pf.id('traffic visuals')] += t4 - t3; pf.cur[pf.id(this.perfName || this.constructor.name)] -= t4 - t3; }
        if (t4 - t0 > 20 && game.perf && game.perf.note) {
            const parts = [['spawning', t1 - t0], ['bumped cars rejoining', t2 - t1], ['driving (a car woken into physics)', t3 - t2], ['drawing (bodies)', t4 - t3]].sort((x, y) => y[1] - x[1]);
            game.perf.note(`traffic: ${parts[0][0]} ${parts[0][1].toFixed(0)} ms`);
        }
    }

    prewakeNear(game) {
        const v = game.mode === 'drive' ? game.vehicle : null;
        if (v && v.speed > 3 && (v.type === 'car' || v.type === 'bike')) this.prewakeRound(game, v);
        const pol = game.police;
        if (pol && pol.wanted > 0 && this.tick % 20 === 0) for (let i = 0; i < pol.units.length; i++) { const c = pol.units[i].car; if (c && c.speed > 8 && c.group) this.prewakeRound(game, c); }
    }
    // the traffic cars within two seconds' drive ahead of car v (and anything right round it)
    prewakeRound(game, v) {
        const p = v.group.position, sp = v.speed || 0, reach = 12 + sp * 2;
        const k = sp > 0.1 ? 1 / sp : 0, ux = v.vel.x * k, uz = v.vel.z * k;
        const ai = this.ai, G = ai.carGrid;
        G.qx = p.x + ux * reach * 0.5; G.qz = p.z + uz * reach * 0.5; G.qr = reach * 0.5 + 6;
        const n = G.nearQ(ai.near), near = ai.near, ref = ai.carRef;
        for (let i = 0; i < n; i++) {
            const a = ref[near[i]];
            if (a.tick < 0) continue;
            const dx = a.x - p.x, dz = a.z - p.z, ahead = dx * ux + dz * uz;
            if (ahead < -6 || ahead > reach || Math.abs(-dx * uz + dz * ux) > 7) continue;
            if (game.prewake) game.prewake(a); else prebuild.want(a.kind, 0, WAKE_WANT);
        }
    }

    inSight(x, z, cam, fwd) {
        const dx = x - cam.x, dz = z - cam.z, d2 = dx * dx + dz * dz;
        if (d2 > 90 * 90) return false;
        if (d2 < 15 * 15) return true;
        return dx * fwd.x + dz * fwd.z > -0.2 * Math.sqrt(d2);
    }

    // Nearest obstacle ahead of agent a: distance to its bumper, and its speed (in OB).
    // The car in front among the traffic was found by the worker (a.leader); the gap to it
    // is worked out here, from this frame's positions. Physics cars, the player and the
    // people are looked at here (round 20: the people near through the frame's spatial hash;
    // a car far from the player does not look for people at all).
    probe(a, game) {
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        OB.gap = 60; OB.v = 0; OB.what = null; OB.still = false;
        const range = 8 + a.v * 2.2;
        const wideCar = 1.7 + (a.state === 'turn' ? 0.6 : 0);
        const L = a.leader;
        // (turning round, the car it turns away from is not in the way)
        const ignore = a.state === 'turn' ? a.turn.ignore : null;
        if (L && L.tick === this.tick && L !== ignore && !(a.ghost && L.state === 'turn')) {
            const dx = L.x - a.x, dz = L.z - a.z;
            const ahead = dx * fx + dz * fz;
            if (ahead > 0.5 && ahead < range + L.len + 4 && Math.abs(-dx * fz + dz * fx) < wideCar + 0.4) {
                const gap = ahead - (a.len / 2 + L.len / 2);
                if (gap < OB.gap) { OB.gap = gap; OB.v = L.v * Math.cos(L.yaw - a.yaw); OB.what = L; OB.still = L.v < 0.5 && L.stuck > 3; }
            }
        }
        const vs = game.vehicles;
        for (let k = 0; k < vs.length; k++) {
            const v = vs[k], p = v.group.position;
            if (v === ignore) continue;
            const dx = p.x - a.x, dz = p.z - a.z;
            if (dx * dx + dz * dz > 3600) continue;
            // (a physics car may stand across the lane: its box as seen along this car's way)
            const hl = v.hl || 2.2, hw = v.hw || 0.95, ry = (v.yaw || 0) - a.yaw;
            const cs = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
            const halfAlong = hl * cs + hw * sn, halfAcross = hl * sn + hw * cs;
            const ahead = dx * fx + dz * fz;
            if (ahead < 0.5 || ahead > range + halfAlong * 2) continue;
            if (Math.abs(-dx * fz + dz * fx) > Math.max(wideCar, 0.95 + halfAcross + 0.25)) continue;
            const gap = ahead - (a.len / 2 + halfAlong);
            if (gap < OB.gap) { OB.gap = gap; OB.v = v.vel.x * fx + v.vel.z * fz; OB.what = v; OB.still = v.speed < 0.5 && v !== game.vehicle; }
        }
        if (a.tier < 2) {
            // (round 20: the test of probePed() written out here, and the hash asked through its fields: handing five
            // fractions to a function for every person near every car was sixty bytes of garbage each time)
            const half = 0.2 + a.len / 2;
            if (game.mode === 'foot') {
                const dx = game.player.pos.x - a.x, dz = game.player.pos.z - a.z, ahead = dx * fx + dz * fz;
                if (ahead >= 0.5 && ahead <= range + 0.5 && Math.abs(-dx * fz + dz * fx) <= 1.4 && ahead - half < OB.gap) { OB.gap = ahead - half; OB.v = 0; OB.what = 'player'; OB.still = false; }
            }
            const ai = this.ai, G = ai.pedGrid;
            G.qx = a.x + fx * 9; G.qz = a.z + fz * 9; G.qr = 11;
            const k = G.nearQ(ai.near), near = ai.near, ref = ai.pedRef;
            for (let i = 0; i < k; i++) {
                const p = ref[near[i]];
                if (p.gone || p.mode === 'down' || p.mode === 'dead') continue;
                const dx = p.x - a.x, dz = p.z - a.z;
                if (dx * dx + dz * dz > 400) continue;
                const ahead = dx * fx + dz * fz;
                if (ahead < 0.5 || ahead > range + 0.5 || Math.abs(-dx * fz + dz * fx) > 1.4) continue;
                if (ahead - half < OB.gap) { OB.gap = ahead - half; OB.v = 0; OB.what = p; OB.still = false; }
            }
        }
        // (round 29) children (game/kids.js), at every distance, with more room to each side and further ahead: the car stops for them
        const K = game.kids;
        if (K && K.list.length) {
            const half = 0.2 + a.len / 2;
            for (let i = 0; i < K.list.length; i++) {
                const c = K.list[i], dx = c.x - a.x, dz = c.z - a.z;
                if (dx * dx + dz * dz > 900) continue;
                const ahead = dx * fx + dz * fz;
                if (ahead < -0.5 || ahead > range + 4 || Math.abs(-dx * fz + dz * fx) > 2.1) continue;
                const gap = Math.max(0, ahead - half - 1);
                if (gap < OB.gap) { OB.gap = gap; OB.v = 0; OB.what = c; OB.still = false; K.counts.braked++; }
            }
        }
        return OB;
    }
    probePed(a, fx, fz, range, x, z, obj) {
        const dx = x - a.x, dz = z - a.z;
        const ahead = dx * fx + dz * fz;
        if (ahead < 0.5 || ahead > range + 0.5) return;
        if (Math.abs(-dx * fz + dz * fx) > 1.4) return;
        const gap = ahead - (0.2 + a.len / 2);
        if (gap < OB.gap) { OB.gap = gap; OB.v = 0; OB.what = obj; OB.still = false; }
    }

    // the agent's place from its edge, lane and s, with its sideways shifts (a lane change, overtaking)
    // (moving: 1 for a step of this.h seconds, 0 to put the car where it is without moving anything on)
    place(a, moving) {
        const dt = moving ? this.h : 0;
        this.net.pointOn(a.edge, a.dir, a.lane, a.s, tmpPt);
        a.x = tmpPt.x; a.z = tmpPt.z; a.y = tmpPt.y; a.yaw = tmpPt.yaw;
        // overtaking: across into the opposite lane and back (a shift to the left)
        const passTo = a.pass ? this.net.laneOff(a.edge, a.lane) * 2 : 0;
        if (a.passOff !== passTo) {
            const step = 1.4 * dt, was = a.passOff;
            a.passOff = Math.abs(passTo - was) <= step ? passTo : was + Math.sign(passTo - was) * step;
            a.passYaw = clamp((a.passOff - was) / Math.max(0.05, Math.max(0, a.v) * dt), -0.35, 0.35);
        } else a.passYaw = 0;
        // (right of the travel direction: (-cos yaw, sin yaw))
        const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw);
        if (a.passOff) { a.x -= rx * a.passOff; a.z -= rz * a.passOff; a.yaw += a.passYaw; }
        if (a.yawErr) {
            // (a car that rejoined the traffic standing askew straightens up as it goes)
            a.yaw += a.yawErr;
            const st = dt * (0.4 + Math.max(0, a.v) * 0.25);
            a.yawErr = Math.abs(a.yawErr) <= st ? 0 : a.yawErr - Math.sign(a.yawErr) * st;
        }
        if (a.latShift) {
            // (round 20) a lane change is eased across over a couple of seconds, quicker at speed, gently at the end; the
            // car points the way it is really going (its sideways speed against its speed)
            a.x += rx * a.latShift; a.z += rz * a.latShift;
            const sp = Math.min(AI.traffic.laneShiftSpeed * clamp(a.v / 6, 0.5, 1.4), Math.abs(a.latShift) * 2.2 + 0.12);
            if (dt > 0) a.yaw += Math.sign(a.latShift) * Math.min(0.3, Math.atan2(sp, Math.max(2.5, a.v)));
            const step = sp * dt;
            a.latShift = Math.abs(a.latShift) <= step ? 0 : a.latShift - Math.sign(a.latShift) * step;
        }
        // (round 20) out of the way of the player's car, or of a siren: a little to the side within the lane, and back
        if (a.side || a.sideTo) {
            const st = AI.traffic.swerveSpeed * dt, was = a.side;
            a.side = Math.abs(a.sideTo - was) <= st ? a.sideTo : was + Math.sign(a.sideTo - was) * st;
            a.x += rx * a.side; a.z += rz * a.side;
            if (dt > 0 && a.side !== was) a.yaw -= clamp((a.side - was) / (Math.max(2.5, a.v) * dt), -0.3, 0.3);
        }
        // (round 31) the heading turns at most so fast for the speed (about a 5 m radius): no flick where two pieces of a
        // street meet, or when a lane change or a sidestep begins (a big change, a car put somewhere new, is taken as it is)
        if (dt > 0) {
            const d = wrapAngle(a.yaw - a.vyaw), lim = (0.3 + Math.max(0, a.v) * 0.2) * dt;
            if (d > lim && d < 1.2) a.yaw = a.vyaw + lim; else if (d < -lim && d > -1.2) a.yaw = a.vyaw - lim;
        }
        a.vyaw = a.yaw;
    }

    // (round 20) the car's speed and the way it goes in dt, from the acceleration its last look chose; never past what
    // was in its way then (the car in front, a stop line). The metres gone are left in a.went; the step's time is this.h.
    advance(a) {
        const dt = this.h;
        let acc = a.acc;
        // (round 31) closing on something that stands, between looks: brake as hard as stopping short of it takes
        if (a.gapLead < 0.5 && a.v > 0.3 && a.gapLeft < 80) {
            const room = a.gapLeft - 0.4, need = room > 0.05 ? a.v * a.v / (2 * room) : 12;
            if (need > 1 && -acc < need) acc = -Math.min(need, 12);
        }
        let v = a.v + acc * dt;
        if (v < 0) v = 0;
        let step = v * dt;
        if (step > a.gapLeft - 0.05) { step = a.gapLeft > 0.05 ? a.gapLeft - 0.05 : 0; if (dt > 0) v = Math.min(v, step / dt); }
        a.gapLeft -= step;
        a.v = v;
        a.went = step;
    }

    // A look round on a street: the lights and the junction's rules, what is in the way, the player's car, lane changes.
    // Leaves the acceleration to keep until the next look (a.acc), how far the way is clear (a.gapLeft), and whether the
    // car is held (a.held) or stopped by something that does not move (a.blockedNow).
    lookLane(a, game) {
        const TT = AI.traffic;
        let held = false;          // held by a red light or the junction's rules, or queued behind one so held (not a blockage)
        const s1 = a.s1, E = a.E;
        let gapStop = 1e9;
        const toEnd = s1 - a.s;
        if (E.junction) {
            const light = this.net.light(E, a.arm);
            const stopD = toEnd - 0.4;
            const canStop = stopD > a.v * a.v / (2 * TT.amberStop);
            if (light === 0 || (light === 1 && canStop)) gapStop = stopD;
            // the junction's rules (decided in the worker): wait at the line until let in
            else if (toEnd < 12 && a.mayEnter !== true && !(light === 1 && !canStop)) gapStop = stopD;
            a.indicator = toEnd < 40 && a.next && (a.next.turn === 1 || a.next.turn === -1) ? 1 : 0;
        } else a.indicator = 0;
        // slow for the turn ahead
        let vmax = a.vmax * (this.weatherSlow ?? 1);      // (slower on wet, snowy or foggy roads)
        if (a.next && E.junction) {
            const vt = a.next.turn === 0 ? 13 : a.next.turn === 2 ? 3.5 : 6.5;
            vmax = Math.min(vmax, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, toEnd)));
        }
        // (round 31) not yet let into the junction ahead (it is asked from 12 m): come up to it no faster than a stop at the
        // line still takes comfortably, so a "wait" there is not a stop dead from full speed
        // (a speed to brake down to, gently: as a speed limit, the driver model brakes as hard as it can above it)
        const vApp = E.junction && a.mayEnter !== true && toEnd < 32 ? Math.sqrt(1 + 2 * 3.2 * Math.max(0, toEnd - 0.4)) : 1e9;
        if (a.pass) vmax = Math.min(vmax, 9);
        // (round 20) a siren behind: slower, and to the kerb
        if (a.sirenT > 0) { vmax *= TT.sirenSlow; a.sideTo = TT.sirenShift; }
        else if (a.sideT <= 0) a.sideTo = 0;
        // (round 30, sbs-r30-streetlife) past road works, a flagger, an ambulance or a police stop at the kerb, a cyclist:
        // slower, and over to the left of the lane to give them room (game.streetlife.zones, made each frame)
        const SZ = game.streetlife && game.streetlife.zones;
        if (SZ && SZ.length && a.tier < 2 && !(a.sirenT > 0)) {
            const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
            for (let i = 0; i < SZ.length; i++) {
                const zn = SZ[i], zx = zn.p ? zn.p.x : zn.x, zz = zn.p ? zn.p.z : zn.z, dx = zx - a.x, dz = zz - a.z;
                const ahead = dx * fx + dz * fz, right = -dx * fz + dz * fx;
                // (on this car's side of the road, the kerb side of it, from 35 m before to just past its end)
                if (ahead < -zn.half - a.len / 2 || ahead > zn.half + 35 || right < (zn.bike ? -0.2 : 0.6) || right > (zn.bike ? 2.6 : 6.5)) continue;
                const near = ahead - zn.half;
                vmax = Math.min(vmax, near < 0 ? zn.v : Math.sqrt(zn.v * zn.v + 2 * 2.5 * near));
                a.sideTo = Math.min(a.sideTo || 0, -zn.shift);
            }
        }
        const ob = this.probe(a, game);
        const obGap = ob.gap, obV = ob.v, obWhat = ob.what, obStill = ob.still;
        const gap = Math.min(obGap, gapStop);
        const lead = obGap <= gapStop ? obV : 0;
        if (gapStop <= obGap) held = gapStop < 8;
        else if (obWhat && obWhat.held) held = true;          // a queue at a junction is a queue too
        const Q = this.q; Q.gap = gap; Q.lead = lead; Q.vmax = vmax;
        this.idm(a);
        let acc = Q.acc;
        if (a.v > vApp) acc = Math.min(acc, -Math.min(TT.comfortBrake * 1.25, (a.v - vApp) * 2));
        // (round 31) stopping for something that stands (a stop line, a car stopped in a queue): no harder than stopping
        // short of it takes (and a little more). The driver model brakes flat out when a stop line appears 12 m ahead at
        // 9 m/s (it plans for a following distance), where 4 m/s2 does it: cars were seen stopping dead at the line
        if (lead < 0.3 && a.v > 1 && gap < 45) {
            const room = gap - (gapStop <= obGap ? 0.3 : TT.stopGap);
            if (room > 0.4) { const k = -(a.v * a.v) / (2 * room) * 1.15; if (k > -TT.hardBrake && acc < k) acc = k; }
        }
        // (round 20) the player's car coming at this one head on, or cutting in close and slower: brake hard, to the
        // side away from it (the kerb when it is dead ahead), and the horn
        const pc = game.mode === 'drive' ? game.vehicle : null;
        if (pc && a.tier < 2 && pc.vel) {
            const p = pc.group.position, dx = p.x - a.x, dz = p.z - a.z;
            if (dx * dx + dz * dz < 900) {
                const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
                const ahead = dx * fx + dz * fz, lat = -dx * fz + dz * fx;
                const along = pc.vel.x * fx + pc.vel.z * fz;       // its speed along this car's way
                const closing = a.v - along;
                if (ahead > 2 && ahead < 30 && Math.abs(lat) < 2.8 && closing > 7 && (along < -2 || ahead < TT.cutInGap + a.v * 0.8)) {
                    if (a.sideT <= 0) { a.sideTo = lat > 0.6 ? -0.6 : TT.swerveMax; if (a.honkT <= 0) { this.honks.push({ x: a.x, y: a.y, z: a.z }); a.honkT = TT.honkAgain; this.counts.swerves++; } }
                    a.sideT = TT.swerveTime;
                    acc = Math.min(acc, -6);
                }
            }
        }
        a.acc = acc; a.brake = acc < -0.8 ? 1 : 0;
        a.gapLeft = gap; a.gapLead = gapStop <= obGap || obWhat ? lead : 99; a.held = held; a.obGap = obGap; a.obWhat = obWhat;
        const blocked = !held && a.v < 0.3 && obGap < 12 && (obStill || (obV < 0.3 && obWhat !== null && obWhat !== 'player' && !(obWhat.mode !== undefined)));
        a.blockedNow = blocked;
        if (blocked) a.blockedBy = obWhat;
        if (blocked && a.stopped > 3 && toEnd > 20 && !a.pass) {
            if (a.lanes > 1) {
                // a road of two lanes a way: change lanes
                const nl = 1 - a.lane;
                this.net.pointOn(a.edge, a.dir, nl, a.s, tmpPt);
                if (!this.blockedAt(tmpPt.x, tmpPt.z, 5, a)) { this.changeLane(a, nl); a.stopped = 0; a.stuck = 0; }
            } else if (a.oppClear && obGap > 1.2) {
                // one lane a way: round it, when the opposite lane is clear far enough ahead
                a.pass = 1; a.passFor = 0; a.stopped = 0; a.stuck = 0; this.counts.overtakes++;
            }
        }
        // (round 20) the worker's advice: round a slower car, or into the lane for the turn ahead. The worker has seen
        // to the traffic; physics cars and the player are looked for here
        if (a.laneTo >= 0) {
            const nl = a.laneTo;
            a.laneTo = -1;
            if (nl !== a.lane && nl < a.lanes && a.laneT <= 0 && !a.pass && !a.latShift && toEnd > 14 && a.v > 1.5) {
                this.net.pointOn(a.edge, a.dir, nl, a.s, tmpPt);
                if (!this.blockedAt(tmpPt.x, tmpPt.z, 4.5, a)) this.changeLane(a, nl);
            }
        }
        // back into the lane once past it (and nothing in the lane beside), or after a while
        if (a.pass && a.passFor > 1.5 && ((obGap > 8 && !this.laneBusy(a)) || a.passFor > 9)) a.pass = 0;
    }

    // into lane nl of its street: from where it is, eased across (place()), indicating
    changeLane(a, nl) {
        a.latShift += this.net.laneOff(a.edge, a.lane) - this.net.laneOff(a.edge, nl);
        a.indLane = nl > a.lane ? 2 : 1; a.indT = 2.4;
        a.lane = nl; a.laneT = AI.traffic.laneAgain;
        a.gapLeft = Math.min(a.gapLeft, 6); a.look = true;      // (what is ahead in the new lane is looked at before going far)
        this.counts.laneChanges++;
    }

    // A look round in a junction (or turning round in the street).
    lookTurn(a, game) {
        const T = a.turn;
        const ob = this.probe(a, game);
        const Q = this.q; Q.gap = ob.gap; Q.lead = ob.v; Q.vmax = T.nx.turn === 0 ? 12 : T.nx.turn === 2 ? 4 : 6.5;
        this.idm(a);
        const acc = Q.acc;
        a.acc = acc; a.brake = acc < -0.8 ? 1 : 0;
        a.gapLeft = ob.gap; a.gapLead = ob.what ? ob.v : 99; a.held = false; a.obGap = ob.gap; a.obWhat = ob.what;
        const blocked = a.v < 0.3 && ob.gap < 6 && ob.what !== 'player' && !(ob.what && ob.what.mode !== undefined);
        a.blockedNow = blocked;
        // halfway through a turn and held for eight seconds by a physics car that stands
        // there (nobody drives it): it squeezes past (better than the street locked)
        if (blocked && a.stuck > 8 && ob.what && ob.what.group && ob.what.speed < 0.3 && ob.what !== game.vehicle) T.ignore = ob.what;
    }

    drive(a, game) {
        const TT = AI.traffic, dt = this.h;
        if (a.state === 'lane') {
            if (a.look) this.lookLane(a, game);
            this.advance(a);
            a.s += a.went;
            if (a.s >= a.s1) this.endOfEdge(a, a.E);
            if (a.pass) a.passFor += dt;
            if (a.state === 'lane') this.place(a, 1);
        } else if (a.state === 'turn') {
            const T = a.turn;
            if (a.look) this.lookTurn(a, game);
            this.advance(a);
            // (round 31) the curve's parameter moved by the metres gone over the curve's own speed there (half a step on)
            {
                const tm = Math.min(1, T.t + 0.5 * a.went / T.len), um = 1 - tm;
                const bx = 3 * um * um * (T.c1x - T.p0x) + 6 * um * tm * (T.c2x - T.c1x) + 3 * tm * tm * (T.p2x - T.c2x);
                const bz = 3 * um * um * (T.c1z - T.p0z) + 6 * um * tm * (T.c2z - T.c1z) + 3 * tm * tm * (T.p2z - T.c2z);
                T.t += a.went / Math.max(0.5, Math.hypot(bx, bz));
            }
            if (T.t >= 1) {
                const nx = T.nx;
                a.edge = nx.edge; a.dir = nx.dir; a.lane = Math.min(nx.lane, ROAD_BY_ID[nx.edge.cls].lanes - 1);
                a.s = T.s0 >= 0 ? T.s0 : this.net.spanStart(nx.edge, nx.dir);
                this.onEdge(a);
                a.state = 'lane';
                a.turn = null; a.pass = 0; a.passOff = 0; a.latShift = 0; a.gapLeft = 1e9;
                a.next = this.chooseNext(a, T.avoid);
                this.place(a, 1);
            } else {
                // (round 31: a cubic curve, close to a circle's arc: the car turns at an even rate, not sharply in the middle)
                const t = T.t, u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
                const x = b0 * T.p0x + b1 * T.c1x + b2 * T.c2x + b3 * T.p2x;
                const z = b0 * T.p0z + b1 * T.c1z + b2 * T.c2z + b3 * T.p2z;
                const tx = 3 * u * u * (T.c1x - T.p0x) + 6 * u * t * (T.c2x - T.c1x) + 3 * t * t * (T.p2x - T.c2x);
                const tz = 3 * u * u * (T.c1z - T.p0z) + 6 * u * t * (T.c2z - T.c1z) + 3 * t * t * (T.p2z - T.c2z);
                const ny = Math.atan2(tx, tz);
                a.steer = clamp(wrapAngle(ny - a.yaw) * 8, -0.5, 0.5);
                // (round 31: the heading eased in a tight curve as on the street: at most about a 4 m circle's rate)
                const dy = wrapAngle(ny - a.vyaw), lim = (0.5 + Math.max(0, a.v) * 0.25) * dt;
                a.x = x; a.z = z; a.yaw = Math.abs(dy) > lim && Math.abs(dy) < 1.2 ? a.vyaw + Math.sign(dy) * lim : ny; a.vyaw = a.yaw;
                a.y = this.world.groundAt(x, z, a.y + 1);
            }
        } else if (a.state === 'reverse') {
            // backing up a little, straight back along the lane, then turning round
            // (a.v stays 0: everything else reads it as a speed forwards, never below 0)
            a.rev -= dt;
            a.reversing = true; a.brake = 0; a.v = 0; a.acc = 0; a.blockedNow = false; a.held = false;
            const clear = !this.behindBusy(a, 2.5);
            if (clear) { a.s = Math.max(this.net.spanStart(a.edge, a.dir), a.s - 1.5 * dt); a.spin -= 1.5 * dt / 0.35; }
            this.place(a, 1);
            if (a.rev <= 0 || !clear) { a.reversing = false; a.state = 'lane'; this.turnRound(a); }
        }
        a.look = false;
        a.spin += a.v * dt / 0.35;
        // how long it has stood, and how long stood because of a blockage
        if (a.v < 0.3) a.stopped += dt; else a.stopped = 0;
        if (a.blockedNow) a.stuck += dt; else if (a.v > 1 || a.held) a.stuck = 0;
        // stopped by something that does not move, for a while: back up a little and turn round
        if (a.state === 'lane' && a.stuck > STUCK_TURN && !a.triedTurn) { a.triedTurn = true; this.backUp(a); }
        if (a.v > 3) a.triedTurn = false;
        // (round 20) the timers of lane changes, the swerve, the siren and the horn
        if (a.laneT > 0) a.laneT -= dt;
        if (a.indT > 0) a.indT -= dt;
        if (a.sideT > 0) a.sideT -= dt;
        if (a.sirenT > 0) a.sirenT -= dt;
        if (a.honkT > 0) a.honkT -= dt;
        // honk when stuck behind something that is not moving; soon, when it is the player (his car, or he himself)
        if (a.v < 0.3 && a.obWhat !== null && (a.obWhat === 'player' || a.obWhat === game.vehicle) && a.obGap < 9 && !a.held) {
            a.pWait += dt;
            if (a.pWait > TT.honkAfter && a.honkT <= 0) { this.honks.push({ x: a.x, y: a.y, z: a.z }); a.honkT = TT.honkAgain + Math.random() * 2; this.counts.honksAtPlayer++; }
        } else a.pWait = 0;
        if (a.v < 0.3 && a.brake) {
            a.wait += dt;
            if (a.wait > 6 && Math.random() < dt * 0.4) { this.honks.push({ x: a.x, y: a.y, z: a.z }); a.wait = 3; }
        } else a.wait = 0;
    }

    // the end of the edge: into the junction, or straight on to the next edge
    endOfEdge(a, E) {
        const s1 = a.s1;
        const nx = a.next || this.chooseNext(a);
        // (round 22) the end of a city freeway's carriageway with no way on (cut off by the map's edge): the car has left the map
        if (nx.edge === a.edge && nx.dir !== a.dir && a.edge.fw) { a.leave = true; a.s = s1; return; }
        if (E.junction) {
            // (round 20) a car keeps its lane through a turn: the middle lane into the middle lane, the kerb lane into the
            // kerb lane. Two cars side by side at the line that both turned used to be sent into each other's lane and
            // drove through each other in the junction
            if (nx.turn !== 2) nx.lane = Math.min(a.lane, ROAD_BY_ID[nx.edge.cls].lanes - 1);
            this.net.pointOn(a.edge, a.dir, a.lane, s1, tmpPt);
            const p0x = tmpPt.x, p0z = tmpPt.z;
            this.net.pointOn(nx.edge, nx.dir, nx.lane, this.net.spanStart(nx.edge, nx.dir), tmpPt);
            this.startTurn(a, p0x, p0z, Math.sin(a.yaw), Math.cos(a.yaw), tmpPt.x, tmpPt.z, Math.sin(tmpPt.yaw), Math.cos(tmpPt.yaw), nx, E, undefined, -1);
            a.pass = 0; a.passOff = 0;
        } else {
            a.edge = nx.edge; a.dir = nx.dir; a.lane = Math.min(nx.lane, ROAD_BY_ID[nx.edge.cls].lanes - 1);
            a.s = Math.max(0, a.s - s1);
            this.onEdge(a);
            a.gapLeft = 1e9;
            a.next = this.chooseNext(a);
        }
    }

    // a curve from (p0, heading d0) to (p2, heading d1)
    startTurn(a, p0x, p0z, d0x, d0z, p2x, p2z, d1x, d1z, nx, node, s0, avoid, bulge = 6) {
        let p1x, p1z;
        const den = d0x * d1z - d0z * d1x;
        if (Math.abs(den) < 0.2) {
            if (nx.turn === 2) { p1x = p0x + d0x * bulge; p1z = p0z + d0z * bulge; } else { p1x = (p0x + p2x) / 2; p1z = (p0z + p2z) / 2; }
        } else {
            const t = ((p2x - p0x) * d1z - (p2z - p0z) * d1x) / den;
            p1x = p0x + d0x * t; p1z = p0z + d0z * t;
        }
        a.state = 'turn'; a.look = true; a.gapLeft = 1e9;
        // (round 20: the car's own turn, filled again)
        const T = a.T;
        T.p0x = p0x; T.p0z = p0z; T.p1x = p1x; T.p1z = p1z; T.p2x = p2x; T.p2z = p2z;
        // (round 31) the cubic's handles: along each street, as long as makes the curve close to a circle's arc for the
        // angle turned (4/3 tan(angle/4) of the radius); a straight way on or a U-turn keeps the old curve's shape
        const la = Math.hypot(p1x - p0x, p1z - p0z), lb = Math.hypot(p2x - p1x, p2z - p1z), dot = clamp(d0x * d1x + d0z * d1z, -1, 1), ang = Math.acos(dot);
        if (Math.abs(den) >= 0.2 && ang > 0.05 && ang < 2.6) {
            const k = 4 / 3 * Math.tan(ang / 4) / Math.tan(ang / 2), h0 = Math.min(la * 0.95, la * k), h1 = Math.min(lb * 0.95, lb * k);
            T.c1x = p0x + d0x * h0; T.c1z = p0z + d0z * h0; T.c2x = p2x - d1x * h1; T.c2z = p2z - d1z * h1;
        } else {
            T.c1x = p0x + (p1x - p0x) * 2 / 3; T.c1z = p0z + (p1z - p0z) * 2 / 3; T.c2x = p2x + (p1x - p2x) * 2 / 3; T.c2z = p2z + (p1z - p2z) * 2 / 3;
        }
        // (its length, in eight pieces)
        let len = 0, lx = p0x, lz = p0z;
        for (let i = 1; i <= 8; i++) {
            const t = i / 8, u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
            const x = b0 * p0x + b1 * T.c1x + b2 * T.c2x + b3 * p2x, z = b0 * p0z + b1 * T.c1z + b2 * T.c2z + b3 * p2z;
            len += Math.hypot(x - lx, z - lz); lx = x; lz = z;
        }
        T.len = Math.max(1, len); T.t = 0; T.nx = nx; T.node = node || NO_NODE; T.arm = nx.arm;
        T.s0 = s0 === undefined ? -1 : s0; T.avoid = avoid; T.ignore = null;
        a.turn = T;
    }

    // Stuck: back up briefly if the way behind is clear, then turn round.
    backUp(a) {
        if (!this.behindBusy(a, 4) && a.s - this.net.spanStart(a.edge, a.dir) > a.len) { a.state = 'reverse'; a.rev = 1.2; this.counts.backedUp++; }
        else this.turnRound(a);
    }
    // Turn round onto the other side of the road, here (when the way is clear), and take
    // another way at the next junction than the one that was blocked.
    turnRound(a) {
        const e = a.edge, nd = -a.dir;
        const lo = this.net.spanStart(e, nd) + 2, hi = this.net.spanEnd(e, nd) - 2;
        if (hi <= lo) return;
        const s0 = clamp(e.len - a.s, lo, hi);       // the same place, seen the other way
        this.net.pointOn(e, nd, 0, s0, tmpPt);
        if (this.blockedAt(tmpPt.x, tmpPt.z, 4.5, a)) { a.triedTurn = false; a.stuck = STUCK_TURN - 3; return; }      // not now: something there
        const blockedEdge = a.next ? a.next.edge.id : -1;
        const nx = a.nxU;
        nx.edge = e; nx.dir = nd; nx.lane = 0; nx.turn = 2; nx.node = null; nx.arm = -1;
        // (a tight turn: it bulges under 2 m forwards, towards whatever is in the way)
        this.startTurn(a, a.x, a.z, Math.sin(a.yaw), Math.cos(a.yaw), tmpPt.x, tmpPt.z, Math.sin(tmpPt.yaw), Math.cos(tmpPt.yaw), nx, null, s0, blockedEdge, 3.5);
        a.turn.ignore = a.blockedBy || null; a.blockedBy = null;
        a.stuck = 0; a.pass = 0;
        this.counts.turnedRound++;
    }

    // is a's own lane taken beside it (for coming back from the opposite lane)?
    laneBusy(a) {
        this.net.pointOn(a.edge, a.dir, a.lane, a.s, tmpPt);
        return this.blockedAt(tmpPt.x, tmpPt.z, a.len / 2 + 3, a);
    }
    // anything right behind a, within r metres of its rear bumper?
    behindBusy(a, r) {
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), reach = a.len / 2 + r;
        // (round 20: the cars near through the frame's spatial hash)
        const ai = this.ai, k = ai.carsNear(a.x, a.z, reach + 4), near = ai.near, ref = ai.carRef;
        for (let i = 0; i < k; i++) { const b = ref[near[i]]; if (b !== a && b.tick >= 0 && this.isBehind(a, fx, fz, reach, b.x, b.z)) return true; }
        for (const v of this.game.vehicles) if (this.isBehind(a, fx, fz, reach, v.group.position.x, v.group.position.z)) return true;
        if (this.game.mode === 'foot' && this.isBehind(a, fx, fz, reach, this.game.player.pos.x, this.game.player.pos.z)) return true;
        return false;
    }
    isBehind(a, fx, fz, reach, x, z) {
        const dx = x - a.x, dz = z - a.z, ahead = dx * fx + dz * fz;
        return ahead < -0.5 && ahead > -(reach + 2.5) && Math.abs(-dx * fz + dz * fx) < 1.8;
    }

    // The intelligent-driver model: the acceleration for a gap to something going at leadV, wanting vmax. The distance
    // kept grows with the speed and with the closing speed squared over the braking a driver plans with (the braking
    // distance), so a car coming up on a queue brakes early and gently, and hard only when it must.
    // (what it is asked and what it answers are in this.q: gap, lead, vmax in, acc out; no fractions are handed over)
    idm(a) {
        const TT = AI.traffic, Q = this.q, gap = Q.gap, leadV = Q.lead, vmax = Q.vmax;
        const v = Math.max(0, a.v);
        const dv = v - leadV;
        const sStar = TT.stopGap + Math.max(0, v * a.gapT + (v * dv) / (2 * Math.sqrt(a.accel * TT.comfortBrake)));
        const g = Math.max(0.1, gap);
        const r = v / Math.max(0.5, vmax), ss = sStar / g;
        let acc = a.accel * (1 - r * r * r * r - ss * ss);
        if (gap < 0.5) acc = Math.min(acc, -8);
        Q.acc = acc < -TT.hardBrake ? -TT.hardBrake : acc > a.accel ? a.accel : acc;
    }

    // Bumped cars (physics cars now) that have come to rest: after three seconds back into
    // the traffic (its driver drives on) when it stands near a lane and roughly along it,
    // even in a junction, easing into the lane; otherwise away as soon as nobody is looking.
    rejoin(game, cam, fwd) {
        const vs = game.vehicles;
        let stood = 0, far = null, farD = 0;        // crashed cars left standing in sight, and the one furthest from the player
        for (let k = vs.length - 1; k >= 0; k--) {
            const v = vs[k];
            if (!v.bumped || v === game.vehicle || v === game.ownCar || v.owned || v.rental || v.onFire || v.wreck || v.burning) continue;
            if (game.people && game.people.seq && game.people.seq.car === v) continue;
            if (game.police && game.police.units.some((u) => u.car === v)) { v.bumped = false; continue; }
            if (v.speed > 0.4) { v.restT = 0; continue; }
            v.restT = (v.restT || 0) + 0.5;
            if (v.restT < AI.traffic.rejoinAfter) continue;
            const p = v.group.position;
            let joined = false;
            // (a car that shows its crash does not drive on: as traffic it would be drawn as new. It stands where it
            // is, its driver's day spoilt, until nobody is looking)
            const nr = (v.damage || 0) < 0.08 && SPECS[v.kind] ? this.world.plan.nearestRoadAt(p.x, p.z, p.y, 14) : null;      // (round 22: the road at the car's own height)
            if (nr) {
                // the lane to take: on the nearest street, or (standing in a junction) on
                // whichever of the junction's streets it faces best
                const R = this.bestLane(v, p, nr.edge);
                if (!R.e) { const N = this.net.nodes[nr.t < 0.5 ? nr.edge.a : nr.edge.b]; if (N.junction && Math.hypot(N.x - p.x, N.z - p.z) < 16) for (const ei of N.edges) this.bestLane(v, p, this.net.edges[ei], R); }
                if (R.e && !this.blockedAt(p.x, p.z, 1.8, null, v)) {
                    const cls = ROAD_BY_ID[R.e.cls];
                    const ag = this.makeAgent(v.kind, v.paint ?? PAINTS[0], R.e, R.dir, R.lane, R.s, 0);
                    ag.driverLook = v.driverLook;
                    // where it stands against the lane: eased away as it drives off
                    ag.latShift = R.right - (R.lane + 0.5) * cls.laneW;
                    ag.yawErr = wrapAngle(v.yaw - ag.yaw);
                    this.place(ag, 0);
                    this.agents.push(ag);
                    joined = true;
                    this.counts.rejoined++;
                }
            }
            if (joined || (!this.inSight(p.x, p.z, cam, fwd) && v.restT > 6)) {
                if (!joined) this.counts.removedBumped++;
                game.removeVehicle(v);
            } else if (v.restT > 6) {
                stood++;
                const d = (p.x - cam.x) * (p.x - cam.x) + (p.z - cam.z) * (p.z - cam.z);
                if (d > farD) { farD = d; far = v; }
            }
        }
        // (each of them is a full-detail car, some forty draw calls: more than four at once and the furthest goes,
        // looked at or not)
        if (stood > 4 && far) { this.counts.removedBumped++; game.removeVehicle(far); }
    }

    // The lane of edge e a car standing at p (facing v.yaw) could drive off in: filled into
    // R ({ e, dir, lane, s, right, score }) when better than what R holds.
    bestLane(v, p, e, R = { e: null, dir: 1, lane: 0, s: 0, right: 0, score: -1 }) {
        const A = this.net.nodes[e.a], B = this.net.nodes[e.b];
        const ex = (B.x - A.x) / e.len, ez = (B.z - A.z) / e.len;
        const along = Math.sin(v.yaw) * ex + Math.cos(v.yaw) * ez;
        if (Math.abs(along) < 0.75) return R;
        const dir = along >= 0 ? 1 : -1;
        const cls = ROAD_BY_ID[e.cls];
        const sA = (p.x - A.x) * ex + (p.z - A.z) * ez;
        // to the right of the travel direction (the lanes are there)
        const right = (-(p.x - A.x) * ez + (p.z - A.z) * ex) * dir;
        const s = dir > 0 ? sA : e.len - sA;
        if (s < -3 || s > this.net.spanEnd(e, dir) - 2) return R;
        let lane = -1, best = 3;
        for (let l = 0; l < cls.lanes; l++) { const d = Math.abs(right - (l + 0.5) * cls.laneW); if (d < best) { best = d; lane = l; } }
        if (lane < 0) return R;
        const score = Math.abs(along) - best * 0.1;
        if (score > R.score) { R.e = e; R.dir = dir; R.lane = lane; R.s = s; R.right = right; R.score = score; }
        return R;
    }

    // ------------------------------------------------------------------ drawing
    draw(game) {
        const inst = this.inst;
        inst.begin();
        const night = game.world.sky.dusk > 0.5 || game.world.weather.rain > 0.3 || game.world.weather.fog > 0.3;
        const cam = game.camera.position;
        const nearQ = NEAR[game.quality.level] || NEAR[game.quality.name] || NEAR.high;
        const r0 = nearQ[0], r1 = nearQ[1], max0 = nearQ[2], r2 = nearQ[3];
        lodCamera(game.camera);
        let near = 0, pn = 0;
        prebuild.tick(2, game.frameSlack !== false);       // (only where there is no worker to grow the bodies)
        const wx = game.world.weather;
        inst.setWet(wx.wet || 0);
        inst.dirt = 0.12 + 0.5 * (wx.wet || 0);
        const parr = this.pools.instanceMatrix.array;
        game.camera.getWorldDirection(_camFwd);
        const cfx = _camFwd.x, cfz = _camFwd.z, behind2 = AI.tiers.drawBehind > 0 ? AI.tiers.drawBehind * AI.tiers.drawBehind : 1e18;
        // ---- round 12 (glitch fix): traffic tilt on crests and hills -------------------------------------------------
        // The tilt used to be eased over a tenth of a second; over a crest (and on a slow frame, when a car moves a metre
        // between two frames) it lagged the road by up to 7.6 deg. Now it is eased over 0.04 s and never lags the plane
        // under the four wheels by more than FIT_LAG (0.012 = 0.7 deg along and across). The ground is continuous, so the
        // plane under the wheels is too: a crest is still no jerk.
        const fitK = 1 - Math.exp(-Math.min(0.1, game.frameDt || 1 / 60) / FIT_TAU);
        // ---- end round 12 block
        const ags = this.agents;
        for (let ai = 0; ai < ags.length; ai++) {
            const a = ags[ai];
            const d2 = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
            // (round 20) a car well behind the camera and not near is in nobody's picture (nor its shadow, nor its lamps'
            // pool): nothing of it is worked out. It is drawn again the frame the camera turns its way.
            if (d2 > behind2 && (a.x - cam.x) * cfx + (a.z - cam.z) * cfz < -0.35 * Math.sqrt(d2)) { a.lod = 3; continue; }
            if (night && pn < this.cap) {
                _q.setFromAxisAngle(_y, a.yaw);
                // (round 28: on the ground under the pool, 4 cm up, not 20 cm over the road at the car: on a slope or a
                // crown the glow hung as a lit sheet up to 28 cm over the road (floating.mjs); read again every 0.5 m)
                const px = a.x + Math.sin(a.yaw) * (4.6 + a.len / 2), pz = a.z + Math.cos(a.yaw) * (4.6 + a.len / 2);
                if (!(Math.abs(px - a.pgx) + Math.abs(pz - a.pgz) < 0.5)) { a.pgy = this.world.groundAt(px, pz, a.y + 2); a.pgx = px; a.pgz = pz; }
                _p.set(px, a.pgy + 0.04, pz);
                _m.compose(_p, _q, _s.set(5.5, 1, 9));
                _m.toArray(parr, pn * 16);
                pn++;
            }
            // (round 9: the ranges by the car's size on the screen, world/lod.js; a cross-fade band at each edge, carinst.js)
            const lk = Math.min(LOD.k, lodScale(a.len, 4.6)), lf = inst.lodFade(d2, r0 * lk, r1 * lk, near < max0, r2 * lk);
            let lod = lf.lod;
            if (lod === 0) near++;
            // a car close enough to be hit or taken may become a physics car: have its full body ready
            // (120 m: at 30 m/s the player covers 60 m in two seconds, and a body grown on the
            // main thread when the car wakes is a frame of a hundred milliseconds on a laptop)
            if (d2 < 14400) {
                const w = a.wantOpt || (a.wantOpt = { whole: true, urgent: false });      // (made once a car, the first time it comes near)
                w.urgent = d2 < 2500;
                prebuild.want(a.kind, 0, w);
            }
            const ind = a.indT > 0 ? a.indLane : a.indicator ? (a.next && a.next.turn === 1 ? 2 : 1) : 0;      // 1 left, 2 right (round 20: a lane change indicates too)
            const siren = a.kind === 'police' && a.siren ? 1 : 0;
            let steer = a.state === 'turn' ? a.steer : 0, spin = a.spin;
            // ROUND 16 (animation LOD, core/animlod.js): a car further off turns its wheels (spin and steer) at its turns only;
            // its place, turn and tilt below are brought up to date every frame. (The spin is kept by the driving, so a turn
            // shows the wheels where the real time since has taken them.)
            if (animLod.step(a, a.x, a.z, 0, REACH.cars) < 0) { spin = a.spinShown; steer = a.steerShown; } else { a.spinShown = spin; a.steerShown = steer; }
            // the car on the ground under its four wheels, not level at one height: the slope is followed (smoothed over about
            // a tenth of a second, so that a crest is not a jerk), and only for cars that are near and have moved
            let fit = null;
            if (d2 < FIT_D2) {
                fit = a.fit;
                if (!fit) { fit = a.fit = newFit(); a.fp = footprintOf(a.kind); }      // (made once a car)
                if (Math.abs(a.x - fit.x) + Math.abs(a.z - fit.z) + Math.abs(a.yaw - fit.yaw) > 0.003 || !fit.ready) fitGround(this.world, a.fp.hl, a.fp.hw, a.x, a.z, a.yaw, a.y, fit, fit.ready ? fitK : 1, a.fp.clear, FIT_LAG);   // (round 12: FIT_LAG)
            }
            let ay = a.y;
            if (fit && fit.ready) { _fq.set(fit.qx, fit.qy, fit.qz, fit.qw); ay = fit.y; }
            // ---- round 12 (glitch fix): a far car (level, beyond FIT_D2) stands on the ground as drawn under its middle, not at the
            // road's height between its survey points (up to 9 cm above the drawn ground); read again once it has gone 20 cm
            else {
                if (Math.abs(a.x - a.gyx) + Math.abs(a.z - a.gyz) > 0.2) { a.gy = this.world.groundAt(a.x, a.z, a.y + 1); a.gyx = a.x; a.gyz = a.z; }
                ay = a.gy;
            }
            // ---- end round 12 block
            // a level that is not ready (or is full) falls to the next one down
            { const A = inst.A; A[0] = a.x; A[1] = ay; A[2] = a.z; A[3] = a.yaw; A[4] = spin; A[5] = steer; }      // (round 23: addFadedA reads them there)
            lod = inst.addFadedA(lf, a.kind, a.color, night ? 1 : 0, a.brake || (a.reversing ? 1 : 0), siren, ind, fit && fit.ready ? _fq : null);
            a.lod = lod;
        }
        inst.end(game.realTime, game.world.sky.dusk);
        this.pools.count = pn;
        this.pools.instanceMatrix.needsUpdate = true;
        this.poolMat.uniforms.uI.value = (MINI ? 0.55 : 0.3) * game.world.sky.dusk;      // (round 30: Light and Full 0.3: the pools clipped to white under the night's exposure)
    }

    nearestCar(p, r) {
        let best = null, bd = r;
        // (round 20: among the cars near, through the frame's spatial hash; the longest car is 12 m)
        const ai = this.ai, k = ai.carsNear(p.x, p.z, r + 7), near = ai.near, ref = ai.carRef;
        for (let i = 0; i < k; i++) {
            const a = ref[near[i]];
            if (a.tick < 0) continue;
            const d = Math.hypot(a.x - p.x, a.z - p.z) - 1.0 - Math.max(0, a.len - 5) / 2;
            if (d < bd) { bd = d; best = a; }
        }
        if (!best) return null;
        const R = this._near || (this._near = { car: null, dist: 0 });
        R.car = best; R.dist = bd;
        return R;
    }

    remove(a) { const i = this.agents.indexOf(a); if (i >= 0) this.agents.splice(i, 1); a.tick = -1; }

    // Turn an agent into a physics car (taken by the player, or hit).
    toPhysics(a, game) {
        this.remove(a);
        const car = game.spawnCar(a.kind === 'police' ? 'police' : a.kind, a.x, a.z, a.yaw, { paint: a.color, finish: 'metallic', tint: 0.3 });
        car.place(a.x, this.world.groundAt(a.x, a.z, a.y + 1), a.z, a.yaw);      // (on the ground under its four wheels, tilted to it: Car.place)
        const v = Math.max(0, a.v);
        car.vel.set(Math.sin(a.yaw) * v, 0, Math.cos(a.yaw) * v);
        car.npc = true;
        car.wokeAt = game.realTime;
        car.policeCar = a.kind === 'police';
        if (car.kind === undefined) car.kind = a.kind;
        car.paint = a.color;
        return car;
    }

    takeOver(a, game) {
        const car = this.toPhysics(a, game);
        car.vel.multiplyScalar(0);
        if (game.peds) game.peds.spawnFleeing(a.x + Math.cos(a.yaw) * 1.6, a.z - Math.sin(a.yaw) * 1.6, a.yaw);
        car.hasDriver = false;      // (people.js gave the car its driver in toPhysics: he has just got out)
        return car;
    }

    // Physics cars that touch an agent wake it. (A car that nobody drives and that stands
    // still does not: the traffic stops behind it. It used to wake every car that came up
    // to it, and those the next, and the junction filled with physics cars.)
    wakeTouched(game) {
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            if (v !== game.vehicle && v.npc && v.speed < 1) continue;
            const p = v.group.position;
            // (round 20: the cars near through the frame's spatial hash, not every car; a car is at most 12 m long)
            const ai = this.ai, r = (v.hl || 2.3) + 2.6, kn = ai.carsNear(p.x, p.z, r + 7), near = ai.near, ref = ai.carRef;
            for (let i = 0; i < kn; i++) {
                const a = ref[near[i]];
                if (a.tick < 0) continue;
                const dx = a.x - p.x, dz = a.z - p.z;
                if (dx * dx + dz * dz > r * r) continue;
                // oriented test: agent as box 4.6 x 1.9
                if (overlapBoxes(p.x, p.z, v.yaw, (v.hl || 2.3), (v.hw || 0.95), a.x, a.z, a.yaw, a.len / 2, 0.95)) {
                    // (touched by a car that is not the player's, far from where full bodies are grown
                    // ahead: it wakes when the worker has grown its body, a few frames on, instead of
                    // this frame growing it, 70 to 140 ms)
                    if (v !== game.vehicle && !prebuild.want(a.kind, 0, WAKE_WANT)) continue;
                    const car = this.toPhysics(a, game);
                    car.controls.brake = 1;
                    car.npcBrake = true;
                    car.bumped = true;          // (it may rejoin the traffic once it has come to rest)
                }
            }
        }
    }
}

export function overlapBoxes(ax, az, ayaw, ahl, ahw, bx, bz, byaw, bhl, bhw) {
    const sa = Math.sin(ayaw), ca = Math.cos(ayaw), sb = Math.sin(byaw), cb = Math.cos(byaw);
    const dx = bx - ax, dz = bz - az;
    // the four axes: a's forward and right, b's forward and right (no arrays made)
    for (let k = 0; k < 4; k++) {
        const x = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb;
        const z = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb;
        const ra = ahl * Math.abs(sa * x + ca * z) + ahw * Math.abs(ca * x - sa * z);
        const rb = bhl * Math.abs(sb * x + cb * z) + bhw * Math.abs(cb * x - sb * z);
        if (Math.abs(dx * x + dz * z) > ra + rb) return false;
    }
    return true;
}
