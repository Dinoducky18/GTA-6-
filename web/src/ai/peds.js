// Pedestrians: they walk the pavements, turn corners, wait for the green man and cross
// at the zebras, stop to chat, jump out of the way of a car that comes at them, run
// from crashes, horns and police chases, and get up again after being knocked over.
//
// ROUND 20 (AI): faster and better.
//   - someone near the player is moved every frame; further off every second or fourth frame, with the time of the
//     frames missed (ai/tuning.js AI.tiers). Anyone near a fast car, in a mission or fighting is moved every frame;
//   - the cars that endanger people are matched to the people near them through the frame's spatial hash
//     (ai/director.js): a walker nowhere near a fast car no longer looks at every one of them;
//   - walkers step aside for each other and for people standing on the pavement;
//   - danger (a shot, a blast, a crash): those near run, a share of those further off duck where they are and then
//     hurry on; fear wears off. Somebody running looks ahead for a wall and turns along it instead of into it;
//   - a car driven on the pavement is got out of the way of, at any speed; nobody steps onto a crossing in front of a
//     car that is coming.
//
// ROUND 31 (AI and animation polish):
//   - nobody snaps round: a walker's heading turns at most TURN_RATE a second (a corner, a crossing, a sidestep are
//     turned through, not jumped). Measured in web/test/r31ai.mjs: 13 to 17 snaps a walker-minute before, 1 to 4 after;
//   - nobody walks through anybody: a walker who catches up with a slower one on his pavement passes him on the left,
//     or keeps behind him at his pace where the pavement is too narrow to pass;
//   - waiting for the green man: people wait side by side and a row behind, not all on one spot, and cross keeping to
//     their right, so the two groups meeting in the middle of the road pass each other;
//   - back on the pavement after a crossing, a fright or a dive, a walker carries on from where he is (no jump of
//     up to a metre onto the pavement's middle line).

import * as THREE from 'three';
import { makeCrowd, setLook, lookDirty, randomLook } from '../game/characters.js';
import { ROAD_BY_ID, D, DISTRICTS } from '../world/plan.js';
import { circleVs } from '../world/collision.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { MINI, MINI_CAPS } from '../core/edition.js';
import { AI } from './tuning.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const hit = { nx: 0, nz: 0, depth: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
const DENSITY = { [D.DOWNTOWN]: 1, [D.BOARDWALK]: 1, [D.OLD_QUARTER]: 0.9, [D.HARBORSIDE]: 0.35, [D.RUSTBELT]: 0.3, [D.SUNSET_HILLS]: 0.35, [D.AIRFIELD]: 0.2, [D.PINE_RIDGE]: 0.1 };
// the same for the districts of the counties and the newer parts of the city, by their kind
const KIND_DENSITY = { midtown: 0.85, blocks: 0.8, foundry: 0.25, suburb: 0.4, village: 0.85, golf: 0.08, town: 0.7, farm: 0.06, forest: 0.06, woods: 0.06, quarry: 0.05,
    deco: 1, towers: 0.95, civic: 0.8, marina: 0.35, port: 0.25, airport: 0.4 };

const PEDS_MAX = { low: 40, medium: 70, high: 110, ultra: 160 };
const TURN_RATE = 6.5;          // (round 31) radians a second a walker turns at most (a right angle in a quarter of a second)
const NO_THREATS = [];

export class Peds {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.plan = game.world.plan;
        this.net = game.net;
        this.setQuality(game.quality.name);
        // room for the ultra count at double density, so quality can change during play;
        // only the slots in use are drawn
        this.cap = PEDS_MAX.ultra * 2 + 8;
        this.mesh = makeCrowd(this.cap);
        this.mesh.castShadow = true;
        game.scene.add(this.mesh);
        this.list = [];
        this.free = [];
        for (let i = this.cap - 1; i >= 0; i--) this.free.push(i);
        this.spawnTimer = 0;
        this.walkEdges = this.plan.edges.filter((e) => ROAD_BY_ID[e.cls].walk > 0);
        this.lookRng = Math.random;
        this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < this.cap; i++) this.mesh.setMatrixAt(i, this.zero);
        this.mesh.count = 0;
        this.tick = 0; this.sdt = 0.016;
        this.counts = { ducked: 0, fled: 0, sidesteps: 0, dives: 0, turned: 0 };
    }

    setQuality(name) { this.max = MINI ? MINI_CAPS.peds : PEDS_MAX[name] || 80; }     // (the Mini edition: about 20 people at most)

    walkOf(n) {
        let w = 0;
        for (const ei of n.edges) w = Math.max(w, ROAD_BY_ID[this.plan.edges[ei].cls].walk);
        return w;
    }
    // A point on the pavement of edge e, side s (+1 right of a->b), at distance t from a.
    pave(e, side, t, out) {
        const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const off = cls.width / 2 + cls.walk * 0.5;
        out.x = A.x + dx * t - dz * off * side;
        out.z = A.z + dz * t + dx * off * side;
        return out;
    }
    insets(e) {
        const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const w = ROAD_BY_ID[e.cls].walk;
        const ia = A.junction ? (e.ew ? A.hx : A.hz) + w * 0.5 : 0;
        const ib = B.junction ? (e.ew ? B.hx : B.hz) + w * 0.5 : 0;
        return [ia, e.len - ib];
    }
    // insets(e)[0] and [1] without the array (every walker asks every frame)
    inset0(e) { const A = this.plan.nodes[e.a]; return A.junction ? (e.ew ? A.hx : A.hz) + ROAD_BY_ID[e.cls].walk * 0.5 : 0; }
    inset1(e) { const B = this.plan.nodes[e.b]; return e.len - (B.junction ? (e.ew ? B.hx : B.hz) + ROAD_BY_ID[e.cls].walk * 0.5 : 0); }

    target() {
        const h = this.game.hour;
        let k = h > 7 && h < 21 ? 1 : h > 21 || h < 1 ? 0.6 : 0.25;
        // (round 30, not in Mini: busier pavements at lunchtime and after work, and in the evening on the night-life streets)
        if (!MINI) { const q = this.game.quality ? this.game.quality.name : 'medium', up = q === 'low' || q === 'verylow' ? 0.25 : 1; k *= 1 + up * ((h > 11.5 && h < 14) ? 0.25 : (h > 16.5 && h < 19.5) ? 0.2 : (h > 19.5 && h < 23) ? 0.12 : 0.08); }
        // many people in the city, some in the suburbs, hardly anyone in the country
        const P = this.game.playerPos();
        this.busy = this.busy === undefined ? this.world.busy(P.x, P.z, 'people') : this.busy + (this.world.busy(P.x, P.z, 'people') - this.busy) * 0.02;
        return Math.min(this.cap - 8, Math.round(this.max * this.game.eff.people * k * this.busy * (this.weatherK ?? 1)));      // (fewer in bad weather)
    }

    spawnAt(e, side, t, dir) {
        if (!this.free.length) return null;
        const slot = this.free.pop();
        const look = randomLook(this.lookRng);
        setLook(this.mesh, slot, look);
        lookDirty(this.mesh);
        // ROUND 20 (garbage): everybody is ONE shape. Every field a person on the street ever has is here, in this order,
        // the fields other systems keep on a person included (a witness, a shopkeeper, a dog's owner, a mission's man): a
        // field added later gives the engine a second shape for "a person", and then every fraction read from or written
        // to anybody makes a new number on the heap. The crossing a person is making is one object, filled again.
        const p = {
            slot, e, side, t, dir, x: 0, y: 0, z: 0, yaw: 0, speed: 1.0 + Math.random() * 0.6, phase: Math.random() * 6, mode: 'walk', timer: 0, look, down: 0, vx: 0, vz: 0, wave: 0, cross: null, idle: 0, cur: 0,
            // (round 20) the time waiting for its turn, the frame a fast car was near, the sidestep, fear and its after-effects
            lag: 0, hot: -1, d2: 0, off: 0, offTo: 0, avT: Math.random() * 0.25, fear: 0, hurry: 0, duckT: 0, lookT: 0, gone: false,
            // being hit, hurt and frightened; the way back to the pavement; the pavement's height where it was last read
            hp: undefined, limp: false, pool: false, fx: 0, fz: 0, cower: false, re: null, rside: 1, rt: 0, gx: 1e9, gz: 1e9,
            crossing: { node: null, arm: 0, tx: 0, tz: 0, e: null, side: 1, t: 0, dir: 1, lat: 0 },
            // (round 31) the pace of a slower walker kept behind (0: one's own), the spot taken while waiting to cross
            pace: 0, qx: 0, qz: 0, offHold: 0,
            // other systems' own (crime/, game/encounters.js, game/events/, game/jobkit.js, game/deaths.js, world/animals/,
            // game/weather/, game/social/, game/ordnance.js, audio/life.js)
            mission: undefined, fair: undefined, fighting: undefined, witness: undefined, calling: undefined, keeper: undefined, keeperOfJob: undefined, nature: undefined, wallet: undefined,
            cowed: undefined, cowT: undefined, coverCower: undefined, mugged: undefined, picked: undefined, gunman: undefined, told: undefined, finder: undefined,
            dog: undefined, dogChecked: undefined, umbrella: undefined, lookExtra: undefined, wading: undefined, stun: undefined, stunned: undefined, coughed: undefined,
            social: undefined, streamer: undefined, filming: undefined, hitBy: undefined, death: undefined, nhStep: undefined, faceYaw: undefined, slow: undefined, pose: undefined, wx: undefined, nhPanner: undefined, nhKey: undefined, nhEngine: undefined,
            // (round 22) what they do in a scene of street life (game/streetlife.js)
            scene: undefined,
            // (round 29) the children this person is minding (game/kids.js): never a child, always an adult of the crowd
            kids: undefined,
        };
        this.pave(e, side, t, p);
        p.y = this.world.groundAt(p.x, p.z, this.plan.lowIdx !== undefined ? this.plan.edgeHeight(e, Math.max(0, Math.min(1, t / e.len))) + 1.5 : 50);      // (round 22, a city: the pavement of this street, not a deck that passes over it)
        this.list.push(p);
        return p;
    }

    spawnAround(P) {
        for (let k = 0; k < 6; k++) {
            const a = Math.random() * Math.PI * 2, r = 35 + Math.random() * 110;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            const nr = this.plan.nearestRoad(x, z, 40);
            if (!nr || ROAD_BY_ID[nr.edge.cls].walk <= 0) continue;
            const d = this.plan.district(x, z);
            if (Math.random() > (DENSITY[d] ?? (DISTRICTS[d] && KIND_DENSITY[DISTRICTS[d].kind]) ?? 0.2)) continue;
            const i0 = this.inset0(nr.edge), i1 = this.inset1(nr.edge);
            if (i1 - i0 < 4) continue;
            const t = i0 + Math.random() * (i1 - i0);
            const p = this.spawnAt(nr.edge, Math.random() < 0.5 ? 1 : -1, t, Math.random() < 0.5 ? 1 : -1);
            if (p && Math.random() < 0.12) { p.mode = 'idle'; p.idle = 4 + Math.random() * 12; }
            return p;
        }
        return null;
    }

    spawnFleeing(x, z, yaw) {
        const nr = this.plan.nearestRoad(x, z, 60);
        if (!nr) return;
        const p = this.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1);
        if (!p) return;
        p.x = x; p.z = z;
        this.flee(p, x - Math.sin(yaw), z - Math.cos(yaw), 8);
        return p;
    }

    remove(i) {
        const p = this.list[i];
        p.gone = true;
        this.mesh.setMatrixAt(p.slot, this.zero);
        this.free.push(p.slot);
        this.list.splice(i, 1);
    }

    flee(p, fx, fz, secs) {
        if (p.mode === 'down' || p.mode === 'dead' || p.mode === 'stagger') return;
        if (p.duckT > 0) { p.duckT = 0; p.cower = false; }
        p.mode = 'flee';
        p.timer = secs; p.lookT = 0; p.off = 0; p.offTo = 0; p.re = null;
        const dx = p.x - fx, dz = p.z - fz;
        const l = Math.hypot(dx, dz) || 1;
        // (someone who has been shot limps away)
        // (round 29: someone minding children goes at a calm trot, so the children keep up: game/kids.js)
        const sp = p.limp ? 2.2 : p.kids ? 2.8 : 5.5;
        p.vx = dx / l * sp; p.vz = dz / l * sp;
        p.wave = !p.limp && !p.kids && Math.random() < 0.5 ? 1 : 0;
    }

    // A bullet. A hit in the head, or enough of them, kills: the person falls and stays
    // down (the body goes when nobody is looking). Otherwise they stagger, then limp
    // away from where the shot came from. Returns true if it killed.
    shot(p, dmg, dx, dz, head) {
        p.hp = (p.hp === undefined ? 60 : p.hp) - dmg * (head ? 4 : 1);
        p.wave = 0; p.cross = null;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        if (p.hp <= 0) {
            p.mode = 'dead'; p.timer = 0; p.pool = false;
            p.vx = dx * 2.2; p.vz = dz * 2.2;
            p.yaw = Math.atan2(-dx, -dz);
            return true;
        }
        p.mode = 'stagger'; p.timer = 0.8 + Math.random() * 0.4; p.limp = true; p.speed = 0.7;
        p.vx = dx * 1.6; p.vz = dz * 1.6;
        p.fx = p.x - dx * 4; p.fz = p.z - dz * 4;
        return false;
    }
    // A shove: knocked over, up again in a moment.
    shoved(p, fx, fz) {
        if (p.mode === 'dead') return;
        p.mode = 'down'; p.timer = 2.5 + Math.random() * 2;
        p.vx = fx * 3; p.vz = fz * 3; p.yaw = Math.atan2(-fx, -fz); p.wave = 0; p.cross = null;
    }

    // Something frightening at pos, felt r metres off (a shot, a blast, a crash, a car taken). Round 20: those near
    // run; of those further off a share duck where they are for a few seconds and then hurry on, unless it happens
    // again, when they run too. (People a mission, a shop or a crime is about run as they always did.)
    scare(pos, r) {
        const PD = AI.peds, r2 = r * r, run2 = Math.max(PD.panicR, r * 0.45) ** 2;
        const ai = this.game.ai;
        // (the frame's spatial hash for a small radius; everybody for a big one)
        const k = ai && r <= 40 ? ai.pedsNear(pos.x, pos.z, r) : -1, near = ai ? ai.near : null, ref = ai ? ai.pedRef : null;
        const n = k >= 0 ? k : this.list.length;
        for (let i = 0; i < n; i++) {
            const p = k >= 0 ? ref[near[i]] : this.list[i];
            if (p.gone) continue;
            const d2 = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
            if (d2 >= r2) continue;
            p.fear = Math.min(3, (p.fear || 0) + 1);
            const plain = !p.mission && !p.keeper && !p.witness && !p.fighting && !p.cowed && !p.fair && !p.limp;
            const calmWalker = p.mode === 'walk' || p.mode === 'idle' || p.mode === 'wait';
            if (plain && calmWalker && !p.cower && d2 > run2 && p.fear < 2 && ((p.slot * 0.618) % 1) < PD.duckShare) this.duck(p, PD.duckMin + Math.random() * (PD.duckMax - PD.duckMin), pos.x, pos.z);
            else if (!(p.duckT > 0 && p.fear < 2)) { this.flee(p, pos.x, pos.z, 4 + Math.random() * 4); this.counts.fled++; }
        }
    }

    // Down where they are, arms over the head (game/people.js plays it for p.cower), for so many seconds.
    duck(p, secs, fx, fz) {
        p.cower = true; p.duckT = secs; p.cross = null;
        p.mode = 'idle'; p.idle = secs + 0.4; p.cur = 0; p.fx = fx; p.fz = fz;
        this.counts.ducked++;
    }

    forNear(x, z, r, fn) {
        const r2 = r * r;
        // (round 20: through the frame's spatial hash when the radius is small)
        const ai = this.game.ai;
        if (ai && r <= 40 && ai.pedRef.length) {
            const k = ai.pedsNear(x, z, r), ref = ai.pedRef, near = this._near || (this._near = new Int32Array(256));
            const m = Math.min(k, near.length);
            for (let i = 0; i < m; i++) near[i] = ai.near[i];           // (fn may ask the hash itself)
            for (let i = 0; i < m; i++) { const p = ref[near[i]]; if (!p.gone && p.mode !== 'down' && p.mode !== 'dead' && (p.x - x) ** 2 + (p.z - z) ** 2 < r2) fn(p); }
            return;
        }
        for (const p of this.list) if (p.mode !== 'down' && p.mode !== 'dead' && (p.x - x) ** 2 + (p.z - z) ** 2 < r2) fn(p);
    }

    // ------------------------------------------------------------------ update
    update(dt, game) {
        const P = game.playerPos();
        const want = this.target();
        this.spawnTimer -= dt;
        if (this.list.length < want && this.spawnTimer <= 0) {
            // (round 20, drive: two every thirtieth of a second, not five every sixteenth: the same people a second, in smaller steps)
            this.spawnTimer = 0.03;
            const n = Math.min(2, want - this.list.length);
            for (let k = 0; k < n; k++) this.spawnAround(P);
        }
        game.camera.getWorldDirection(_p);
        const camFx = _p.x, camFz = _p.z;
        let dead = 0;
        for (let i = this.list.length - 1; i >= 0; i--) {
            const p = this.list[i];
            const d2 = p.d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            // (someone an activity is about, p.mission: a bounty, a robber, is kept further out)
            if (p.mission ? d2 > 900 * 900 : d2 > 175 * 175 || (this.list.length > want + 10 && d2 > 120 * 120)) { this.remove(i); continue; }
            // the dead are cleared away when out of sight (and never more than a dozen lie about)
            if (p.mode === 'dead') {
                const cam = game.camera.position;
                const behind = (p.x - cam.x) * camFx + (p.z - cam.z) * camFz < 0;
                if (p.timer > 90 || (p.timer > 12 && (behind || d2 > 80 * 80)) || (dead >= 12 && behind)) this.remove(i);
                else dead++;
            }
        }
        // danger from fast vehicles (one list, filled again each frame)
        const threats = this.threats || (this.threats = []);
        threats.length = 0;
        const PD = AI.peds, TR = AI.tiers, tick = ++this.tick, ai = game.ai, vs = game.vehicles;
        for (let k = 0; k < vs.length; k++) {
            const v = vs[k];
            // (round 20) a car on the pavement is a danger at a crawl too
            const onWalk = v.speed > PD.carOnWalkSpeed && this.offRoad(v, game);
            v._onWalk = onWalk;
            if (v.speed > 6 || onWalk) {
                threats.push(v);
                // the people near it are looked at this frame, whatever their turn
                const g = v.group.position, kn = ai.pedsNear(g.x, g.z, 22), near = ai.near, ref = ai.pedRef;
                for (let i = 0; i < kn; i++) ref[near[i]].hot = tick;
            }
        }
        // (round 20) each in turn by distance, with the time of the frames missed
        const n2 = TR.pedNear * TR.pedNear, m2 = TR.pedMid * TR.pedMid, e1 = TR.pedMidEvery, e2 = TR.pedFarEvery, list = this.list;
        const camX = game.camera.position.x, camZ = game.camera.position.z;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            p.lag += dt;
            const hot = p.hot === tick;
            // (someone behind the camera and not right by it is not drawn, game/people.js: moved as the middle distance is)
            let nearNow = p.d2 < n2;
            if (nearNow && p.d2 > 64) { const cx = p.x - camX, cz = p.z - camZ; if (cx * camFx + cz * camFz < -0.25 * Math.sqrt(cx * cx + cz * cz)) nearNow = false; }
            if (!(nearNow || hot || p.mission || p.fighting || p.witness) && (tick + p.slot) % (p.d2 < m2 ? e1 : e2) !== 0) continue;
            const ldt = p.lag; p.lag = 0;
            this.sdt = ldt;          // (the step's time, left here: a fraction handed over for everybody is garbage)
            this.step(p, hot ? threats : NO_THREATS, game);
        }
        this.draw();
    }

    // (round 20) is this moving car off the carriageway (on the pavement, a square, a lawn)? Looked up a few times a second.
    offRoad(v, game) {
        const now = game.realTime;
        if (v._orAt !== undefined && now - v._orAt < 0.3) return v._or;
        v._orAt = now;
        if (v.type && v.type !== 'car' && v.type !== 'bike') return (v._or = false);
        const g = v.group.position, nr = this.plan.nearestRoad(g.x, g.z, 40);
        v._or = !!nr && nr.dist > ROAD_BY_ID[nr.edge.cls].width / 2 + 0.2 && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + ROAD_BY_ID[nr.edge.cls].walk + 6;
        return v._or;
    }

    // (round 31) one step, then the heading eased: a walker turns at most TURN_RATE radians a second (a runner faster)
    step(p, threats, game) {
        const y0 = p.yaw, m0 = p.mode;
        this.stepMode(p, threats, game);
        const m = p.mode;
        if (m === m0 && (m === 'walk' || m === 'cross' || m === 'return' || m === 'wait')) {
            const d = wrapAngle(p.yaw - y0), lim = (p.cur > 3 ? TURN_RATE * 1.8 : TURN_RATE) * this.sdt;
            if (d > lim) p.yaw = y0 + lim; else if (d < -lim) p.yaw = y0 - lim;
        }
    }

    stepMode(p, threats, game) {
        const dt = this.sdt;
        if (p.mode === 'dead') {
            // fallen: slides to a stop and lies there
            p.timer += dt;
            p.down = Math.min(1, p.down + dt * 4);
            p.x += p.vx * dt; p.z += p.vz * dt;
            p.vx *= Math.max(0, 1 - dt * 4); p.vz *= Math.max(0, 1 - dt * 4);
            p.cur = 0;
            this.ground(p);
            if (!p.pool && p.timer > 0.7) { p.pool = true; if (game.weapons) game.weapons.bloodPool(p.x, p.y, p.z); }
            return;
        }
        if (p.mode === 'stagger') {
            // hit: reels for a moment, then limps off
            p.timer -= dt;
            p.down = Math.min(0.28, p.down + dt * 2.5);
            p.x += p.vx * dt; p.z += p.vz * dt;
            p.vx *= Math.max(0, 1 - dt * 5); p.vz *= Math.max(0, 1 - dt * 5);
            p.cur = 0.3; p.phase += dt * 5;
            this.collide(p);
            this.ground(p);
            if (p.timer <= 0) { p.mode = 'walk'; p.down = 0; this.flee(p, p.fx, p.fz, 9 + Math.random() * 6); }
            return;
        }
        // vehicles: dive away, or be knocked over
        for (const v of threats) {
            const g = v.group.position;
            const dx = p.x - g.x, dz = p.z - g.z;
            const d2 = dx * dx + dz * dz;
            if (d2 > 400) continue;
            const sp = v.speed;
            const vx = v.vel.x / sp, vz = v.vel.z / sp;
            const ahead = dx * vx + dz * vz;
            const lat = Math.abs(-dx * vz + dz * vx);
            // (round 20: a car on the pavement is got out of the way of sooner and from further to the side)
            const onWalk = v._onWalk;
            if (p.mode !== 'down' && ahead > 0 && ahead < Math.max(sp * 1.4, onWalk ? AI.peds.carOnWalk : 0) && lat < (onWalk ? 3.4 : 2.6)) {
                // jump to the side away from the car's path
                let side = (-dx * vz + dz * vx) > 0 ? 1 : -1;
                // (round 20: not against a wall: with one within 2.5 m on that side he goes to the other, across the car's
                // way if need be, where there is room to get clear)
                if (p.mode !== 'flee') {
                    const wx = -vz * side, wz = vx * side;
                    if (this.world.colliders.raycast(p.x, p.y + 1, p.z, p.x + wx * 2.5, p.y + 1, p.z + wz * 2.5, 1.2) < 1) side = -side;
                }
                if (p.mode !== 'flee') this.counts.dives++;
                if (p.duckT > 0) { p.duckT = 0; p.cower = false; }
                // (no turning along a wall in the middle of a dive: that could turn him back into the car's way)
                p.mode = 'flee'; p.timer = 2.5; p.lookT = 3; p.off = 0; p.offTo = 0;
                p.vx = -vz * side * 6.5 + vx * 1.5; p.vz = vx * side * 6.5 + vz * 1.5;
                p.wave = 1; p.fear = Math.min(3, (p.fear || 0) + 1);
            }
            if (p.mode !== 'down' && Math.abs(ahead) < (v.hl || 2.3) + 0.2 && lat < (v.hw || 1) + 0.25 && Math.abs(p.y - g.y) < 2.5) {
                // knocked down
                p.mode = 'down'; p.timer = 5 + Math.random() * 3;
                p.vx = v.vel.x * 0.6 + (Math.random() - 0.5) * 2; p.vz = v.vel.z * 0.6 + (Math.random() - 0.5) * 2;
                p.yaw = Math.atan2(-v.vel.x, -v.vel.z);
                if (game.onPedHit) game.onPedHit(p, v);
            }
        }
        if (p.mode === 'down') {
            p.timer -= dt;
            p.down = Math.min(1, p.down + dt * 5);
            p.x += p.vx * dt; p.z += p.vz * dt;
            p.vx *= Math.max(0, 1 - dt * 3); p.vz *= Math.max(0, 1 - dt * 3);
            if (p.timer <= 0) { p.down = Math.max(0, p.down - dt * 2); if (p.down <= 0) { this.flee(p, p.x - p.vx, p.z - p.vz, 5); } }
            this.ground(p);
            return;
        }
        if (p.mode === 'flee') {
            p.timer -= dt;
            // (round 20) a runner looks ahead: a wall in the way, and he turns along it to the clearer side
            p.lookT -= dt;
            if (p.lookT <= 0 && p.d2 < 95 * 95) {
                p.lookT = 0.45;
                const sp = Math.hypot(p.vx, p.vz);
                if (sp > 1) {
                    const L = AI.peds.fleeLook, cols = this.world.colliders, ux = p.vx / sp, uz = p.vz / sp, y = p.y + 1;
                    if (cols.raycast(p.x, y, p.z, p.x + ux * L, y, p.z + uz * L, 1.2) < 1) {
                        // (60 degrees to either side: the one that goes further)
                        const c = 0.5, sn = 0.866;
                        const lx = ux * c + uz * sn, lz = uz * c - ux * sn, rx = ux * c - uz * sn, rz = uz * c + ux * sn;
                        const fl = cols.raycast(p.x, y, p.z, p.x + lx * L, y, p.z + lz * L, 1.2), fr = cols.raycast(p.x, y, p.z, p.x + rx * L, y, p.z + rz * L, 1.2);
                        if (fl >= fr) { p.vx = lx * sp; p.vz = lz * sp; } else { p.vx = rx * sp; p.vz = rz * sp; }
                        this.counts.turned++;
                    }
                }
            }
            p.x += p.vx * dt; p.z += p.vz * dt;
            p.yaw = Math.atan2(p.vx, p.vz);
            // (a limp: slow, and the steps come unevenly)
            p.phase += p.limp ? dt * (5 + 3.5 * Math.sin(p.phase)) : dt * 11;
            this.collide(p);
            this.ground(p);
            p.cur = p.limp ? 1.6 : p.kids ? 2.8 : 5.5;
            // (round 20: not back to the pavement while the car that was dodged is still near: he keeps away a little longer)
            if (p.timer <= 0) { if (p.hot === this.tick && !p.limp) p.timer = 0.6; else { p.mode = 'return'; p.re = null; p.wave = 0; p.hurry = AI.peds.calm; } }
            return;
        }
        if (p.mode === 'return') {
            // (round 20: the place on the pavement to go back to is found once, not every frame)
            if (p.re === undefined || p.re === null) {
                const nr = this.plan.nearestRoad(p.x, p.z, 80);
                if (!nr || ROAD_BY_ID[nr.edge.cls].walk <= 0) { p.mode = 'idle'; p.idle = 30; return; }
                const e = nr.edge;
                const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
                const dxE = (B.x - A.x) / e.len, dzE = (B.z - A.z) / e.len;
                p.re = e; p.rside = (-(p.x - A.x) * dzE + (p.z - A.z) * dxE) > 0 ? 1 : -1;
                p.rt = clamp(nr.t * e.len, this.inset0(e) + 0.5, this.inset1(e) - 0.5);
            }
            const e = p.re, side = p.rside, t = p.rt;
            const tgt = this.pave(e, side, t, this.tgt || (this.tgt = { x: 0, z: 0 }));
            const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
            if (d < 0.6) { this.joinWalk(p, e, side, t, Math.random() < 0.5 ? 1 : -1); p.re = null; return; }
            // (round 20: still shaken, back to the pavement at a brisk walk)
            const rs = p.hurry > 0 && !p.limp ? 2.4 : 1.6, st = Math.min(d, rs * dt);
            p.x += dx / d * st; p.z += dz / d * st;
            p.timer -= dt; if (p.d2 < 95 * 95 && p.timer > -6) this.collide(p);          // (round 31: not through a wall or a post on the way back; after 6 s held up, as before)
            p.yaw = Math.atan2(dx, dz); p.phase += dt * 7 * (rs / 1.6); p.cur = rs;
            this.ground(p);
            return;
        }
        if (p.mode === 'idle') {
            p.idle -= dt;
            p.cur = 0;
            // (round 20) ducking from a danger: up again when it has been quiet, and on in a hurry (or away, if it came again)
            if (p.duckT > 0) {
                p.duckT -= dt;
                if (p.duckT <= 0) { p.cower = false; p.idle = 0; if (p.fear >= 2) { this.flee(p, p.fx, p.fz, 4); return; } p.hurry = AI.peds.calm; }
            }
            if (p.idle <= 0) p.mode = 'walk';
            return;
        }
        if (p.mode === 'wait') {
            // (round 31) to the spot taken in the group at the kerb (side by side, a row behind), then facing the road
            const c = p.cross, qx = p.qx - p.x, qz = p.qz - p.z, qd = Math.hypot(qx, qz);
            if (qd > 0.05) { const st = Math.min(qd, 1.1 * dt); p.x += qx / qd * st; p.z += qz / qd * st; p.yaw = Math.atan2(qx, qz); p.phase += dt * 6; p.cur = 1.1; }
            else { p.cur = 0; p.yaw = Math.atan2(c.tx - p.x, c.tz - p.z); }
            if (this.canCross(c.node, c.arm)) this.startCross(p);
            return;
        }
        if (p.mode === 'cross') {
            const c = p.cross;
            const dx = c.tx - p.x, dz = c.tz - p.z, d = Math.hypot(dx, dz);
            const sp = this.net.walk(c.node, c.arm) ? 1.5 : 2.6;
            if (d < 0.3) { this.joinWalk(p, c.e, c.side, c.t, c.dir); p.cross = null; return; }
            const st = Math.min(d, sp * dt);
            p.x += dx / d * st; p.z += dz / d * st;
            p.yaw = Math.atan2(dx, dz); p.phase += dt * (sp > 2 ? 10 : 7.5); p.cur = sp;
            return;
        }
        // walking along a pavement
        const i0 = this.inset0(p.e), i1 = this.inset1(p.e);
        // (round 20) fear wears off; while it lasts the walk is a hurried one
        let speed = p.speed;
        if (p.fear > 0) p.fear = Math.max(0, p.fear - dt / AI.peds.calm);
        if (p.hurry > 0) { p.hurry -= dt; if (!p.limp) speed = Math.max(speed, 2.3); }
        if (p.pace > 0 && p.pace < speed) speed = p.pace;          // (round 31) behind a slower walker, at his pace
        p.t += p.dir * speed * dt;
        p.cur = speed;
        p.phase += dt * 7 * (speed / 1.3);
        const end = p.dir > 0 ? i1 : i0;
        if ((p.dir > 0 && p.t >= end) || (p.dir < 0 && p.t <= end)) {
            p.t = end;
            this.atCorner(p);
        }
        if (p.mode === 'walk') {
            const ox = p.x, oz = p.z;
            this.pave(p.e, p.side, p.t, p);
            // (round 20) a step aside for whoever is coming the other way or standing in the way, and back
            if (p.offHold > 0) p.offHold -= dt;
            if (p.d2 < 95 * 95) { p.avT -= dt; if (p.avT <= 0) { p.avT = 0.25; this.avoid(p); } } else p.offTo = 0;
            if (p.off || p.offTo) {
                // (round 31: sideways at most half the walking pace: a sidestep veered a walker 40 degrees off his way)
                const st = Math.min(AI.peds.avoidSpeed, 0.45 * speed + 0.1) * dt;
                p.off = Math.abs(p.offTo - p.off) <= st ? p.offTo : p.off + Math.sign(p.offTo - p.off) * st;
                const e = p.e, A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
                const wx = (B.x - A.x) / e.len * p.dir, wz = (B.z - A.z) / e.len * p.dir;
                p.x -= wz * p.off; p.z += wx * p.off;          // (to the walker's right: (-wz, wx))
            }
            const dx = p.x - ox, dz = p.z - oz;
            if (dx * dx + dz * dz > 1e-6) p.yaw = Math.atan2(dx, dz);
            // (round 20) the height of the pavement is read again when a walker has gone a third of a metre (every step
            // near the player): a pavement does not change height faster than that shows
            if (p.d2 < 625 || p.gx === undefined || Math.abs(p.x - p.gx) + Math.abs(p.z - p.gz) > 0.33) { this.ground(p); p.gx = p.x; p.gz = p.z; }
        }
        if (p.hurry <= 0 && Math.random() < dt * 0.01) { p.mode = 'idle'; p.idle = 3 + Math.random() * 8; }
    }

    canCross(n, arm) {
        const d = DIRS[arm];
        const cx = n.x + d[0] * 8, cz = n.z + d[1] * 8;
        // (round 20) never in front of a car that is coming, green man or not: the player's, a patrol car in a chase
        const vs = this.game.vehicles;
        for (let k = 0; k < vs.length; k++) { const v = vs[k]; if (v.speed > 3) { const g = v.group.position; if ((g.x - cx) ** 2 + (g.z - cz) ** 2 < 16 * 16) return false; } }
        if (n.signal) return this.net.walk(n, arm);
        // look both ways: no traffic close on that arm (round 20: the cars near through the frame's spatial hash)
        const ai = this.game.ai;
        if (!ai || !this.game.traffic) return true;
        const k = ai.carsNear(cx, cz, 18), near = ai.near, ref = ai.carRef;
        for (let i = 0; i < k; i++) { const a = ref[near[i]]; if (a.tick >= 0 && a.v > 1 && (a.x - cx) ** 2 + (a.z - cz) ** 2 < 18 * 18) return false; }
        return true;
    }

    // (round 20) Someone in a walker's way within a couple of metres: coming the other way on the same pavement, or
    // standing there. Each steps to his own right (when the one in the way stands to the right, to the left), by at most
    // what the pavement's width allows.
    avoid(p) {
        const PD = AI.peds, ai = this.game.ai;
        const e = p.e, A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const wx = (B.x - A.x) / e.len * p.dir, wz = (B.z - A.z) / e.len * p.dir;
        const k = ai.pedsNear(p.x, p.z, PD.avoidRange), near = ai.near, ref = ai.pedRef, R2 = PD.avoidRange * PD.avoidRange;
        let to = 0, pace = 0;
        const room = Math.max(0, ROAD_BY_ID[e.cls].walk * 0.5 - 0.3);
        for (let i = 0; i < k; i++) {
            const q = ref[near[i]];
            if (q === p || q.gone) continue;
            const walking = q.mode === 'walk';
            if (!walking && q.mode !== 'idle' && q.mode !== 'wait') continue;
            const dx = q.x - p.x, dz = q.z - p.z;
            if (dx * dx + dz * dz > R2) continue;
            const ahead = dx * wx + dz * wz;
            if (walking && q.e === e && q.dir === p.dir && ahead > -0.6 && ahead < 0.6 && Math.abs(-dx * wz + dz * wx) < 0.45 && q.slot < p.slot && !to) {
                // (round 31) two going the same way at the same pace, one in the other: the one behind, or the later one
                // beside, steps over and drops back a little
                to = room >= 0.3 ? (-dx * wz + dz * wx > 0 ? -PD.avoidShift : PD.avoidShift) : 0; pace = q.speed * 0.85;
                continue;
            }
            if (ahead < 0.15) continue;
            const lat = -dx * wz + dz * wx;          // (to this walker's right when positive)
            if (walking && q.e === e && q.dir === p.dir) {
                // (round 31) someone ahead going the same way, slower: pass him (on the left) where there is room, else
                // keep a step behind him at his pace (they used to walk through each other)
                const qs = q.pace > 0 ? Math.min(q.pace, q.speed) : q.speed;
                if (ahead > 1.6 || Math.abs(lat) > 0.6 || qs >= p.speed * 0.97) continue;
                if (room >= 0.35 && !to) { to = lat < -0.1 ? PD.avoidShift : -PD.avoidShift; continue; }      // (on his free side, the left by choice)
                if (!to && ahead < 1.2) pace = qs;
                continue;
            }
            if (walking && q.e !== e) continue;
            if (Math.abs(lat) > 0.75) continue;
            to = !walking && lat > 0.15 ? -PD.avoidShift : PD.avoidShift;
            break;
        }
        if (to) {
            to = Math.max(-room, Math.min(room, to));
            if (to && !p.offTo) this.counts.sidesteps++;
        }
        // (round 31) a sidestep taken is held a moment (0.8 s), and never thrown to the other side meanwhile: the choice
        // made again four times a second had walkers wobbling from side to side
        if (p.offHold > 0 && p.offTo && (!to || Math.sign(to) !== Math.sign(p.offTo))) to = p.offTo;
        else if (to && to !== p.offTo) p.offHold = 0.8;
        p.offTo = to; p.pace = pace;
    }

    // Arrived at a corner of the junction at the end of the pavement: choose what next.
    // (round 20: nothing is made here: the choices are numbers, the place found is left in this.pk, and the crossing
    // is the person's own object, filled again)
    atCorner(p) {
        const e = p.e;
        const N = this.plan.nodes[p.dir > 0 ? e.b : e.a];
        const kIn = this.net.armOf(N, e.id);
        const qx = Math.sign(p.x - N.x) || 1, qz = Math.sign(p.z - N.z) || 1;
        const perp = kIn === 1 || kIn === 3 ? (qz < 0 ? 0 : 2) : (qx > 0 ? 1 : 3);
        // 1. turn the corner onto the perpendicular street
        let ePerp = N.arms[perp] >= 0 ? this.plan.edges[N.arms[perp]] : null;
        if (ePerp && !(ROAD_BY_ID[ePerp.cls].walk > 0)) ePerp = null;
        // 2. cross the perpendicular street and carry straight on
        const kStraight = (kIn + 2) % 4;
        let eStr = N.arms[kStraight] >= 0 ? this.plan.edges[N.arms[kStraight]] : null;
        if (eStr && !(ROAD_BY_ID[eStr.cls].walk > 0)) eStr = null;
        // 3. cross the street just walked along and go back on the other side
        // the choices, in the old order: turn (0), across and on / on (1), back across (2)
        const nOpts = (ePerp ? 1 : 0) + (eStr ? 1 : 0) + 1;
        let pick = Math.floor(Math.random() * nOpts);
        if (nOpts > 1 && pick === nOpts - 1 && Math.random() < 0.5) pick = 0;
        // (which choice that is)
        let kind = 2;
        if (ePerp && pick === 0) kind = 0; else if (eStr && pick === (ePerp ? 1 : 0)) kind = 1;
        const pk = this.pk || (this.pk = { side: 1, t: 0, dir: 1, x: 0, z: 0 });
        if (kind === 0 || (kind === 1 && !ePerp)) {
            const edge = kind === 0 ? ePerp : eStr;
            this.pickSide(edge, N, qx, qz, pk);
            p.e = edge; p.side = pk.side; p.t = pk.t; p.dir = pk.dir;
            return;
        }
        let tqx = qx, tqz = qz, armCrossed, edge;
        if (kind === 1) {
            armCrossed = perp; edge = eStr;
            if (perp === 0 || perp === 2) tqx = -qx; else tqz = -qz;
        } else {
            armCrossed = kIn; edge = e;
            if (kIn === 1 || kIn === 3) tqz = -qz; else tqx = -qx;
        }
        this.pickSide(edge, N, tqx, tqz, pk);
        const c = p.crossing;
        c.node = N; c.arm = armCrossed; c.tx = pk.x; c.tz = pk.z; c.e = edge; c.side = pk.side; c.t = pk.t; c.dir = pk.dir;
        p.cross = c;
        if (this.canCross(N, armCrossed)) this.startCross(p);
        else { p.mode = 'wait'; this.queueSpot(p, N, armCrossed); }
    }

    // (round 31) Waiting at the kerb: the first free spot of a small grid there (three side by side, rows 0.65 m apart,
    // stepping back from the kerb), not the corner itself for everybody.
    queueSpot(p, N, arm) {
        const c = p.cross, ex = c.tx - p.x, ez = c.tz - p.z, el = Math.hypot(ex, ez) || 1;
        const fx = ex / el, fz = ez / el, rx = -fz, rz = fx;          // (towards the far kerb, and to its right)
        const room = Math.max(0.3, Math.min(0.6, ROAD_BY_ID[p.e.cls].walk * 0.3));
        const ai = this.game.ai, k = ai ? ai.pedsNear(p.x, p.z, 4) : 0, near = ai ? ai.near : null, ref = ai ? ai.pedRef : null;
        p.qx = p.x; p.qz = p.z;
        for (let i = 0; i < 9; i++) {
            const col = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : -1, row = Math.floor(i / 3);
            const x = p.x + rx * col * room - fx * row * 0.65, z = p.z + rz * col * room - fz * row * 0.65;
            let free = true;
            for (let j = 0; j < k && free; j++) { const q = ref[near[j]]; if (q !== p && !q.gone && q.mode === 'wait' && (q.qx - x) ** 2 + (q.qz - z) ** 2 < 0.45 * 0.45) free = false; }
            // (not in a wall, a post or a bin: on a narrow pavement the rows behind would be in the building's front)
            if (free && i) for (const cl of this.world.colliders.query(x, z, 0.8)) { if (cl.y1 < p.y + 0.4 || cl.y0 > p.y + 1.8) continue; if (circleVs(cl, x, z, 0.3, hit)) { free = false; break; } }
            if (free) { p.qx = x; p.qz = z; c.lat = col * room; break; }
        }
    }
    // (round 31) Onto the crossing, keeping to the right of the way over (the two groups meeting in the middle pass each
    // other), as far to the side as where one stood at the kerb
    startCross(p) {
        const c = p.cross, ex = c.tx - p.x, ez = c.tz - p.z, el = Math.hypot(ex, ez) || 1;
        const rx = -ez / el, rz = ex / el;
        // (as far to the side as one stood in the group at the kerb, so the group does not close up into one file)
        const sh = 0.35 + (c.lat || 0);
        c.tx += rx * sh; c.tz += rz * sh; c.lat = 0;
        p.mode = 'cross';
    }
    // (round 31) Back on a pavement (after a crossing, a fright): carry on from where one is. The way along the pavement
    // takes up the distance ahead or behind, the sidestep the distance across (eased off as a sidestep is): no jump
    // onto the pavement's middle line.
    joinWalk(p, e, side, t, dir) {
        p.mode = 'walk'; p.e = e; p.side = side; p.dir = dir; p.pace = 0;
        const q = this.pave(e, side, t, this.jq || (this.jq = { x: 0, z: 0 }));
        const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len, dx = p.x - q.x, dz = p.z - q.z;
        const i0 = this.inset0(e), i1 = this.inset1(e);
        p.t = clamp(t + dx * ux + dz * uz, i0, i1);
        // (the walker's right is (-wz, wx) for his way (wx, wz) = dir * (ux, uz))
        const wx = ux * dir, wz = uz * dir, lat = -dx * wz + dz * wx;
        const room = Math.max(0, ROAD_BY_ID[e.cls].walk * 0.5 - 0.2);
        p.off = clamp(lat, -room, room); p.offTo = 0;
    }
    // side and travel direction on edge so that the pavement passes corner (wantQx, wantQz) of N and leads away from it (into out)
    pickSide(edge, N, wantQx, wantQz, out) {
        const away = edge.a === N.id ? 1 : -1;
        const t = away > 0 ? this.inset0(edge) : this.inset1(edge);
        const q = this.pq || (this.pq = { x: 0, z: 0 });
        let found = false;
        for (let side = -1; side <= 1; side += 2) {
            this.pave(edge, side, t, q);
            const sx = Math.sign(q.x - N.x) || 1, sz = Math.sign(q.z - N.z) || 1;
            if (sx === wantQx && sz === wantQz) { out.side = side; out.x = q.x; out.z = q.z; found = true; }
        }
        if (!found) { this.pave(edge, 1, t, q); out.side = 1; out.x = q.x; out.z = q.z; }
        out.t = t; out.dir = away;
        return out;
    }

    collide(p) {
        const cols = this.world.colliders.query(p.x, p.z, 1.2);
        for (const c of cols) {
            if (c.y1 < p.y + 0.4 || c.y0 > p.y + 1.8) continue;
            if (circleVs(c, p.x, p.z, 0.3, hit)) { p.x += hit.nx * hit.depth; p.z += hit.nz * hit.depth; const vn = p.vx * hit.nx + p.vz * hit.nz; if (vn < 0) { p.vx -= hit.nx * vn * 1.5; p.vz -= hit.nz * vn * 1.5; } }
        }
    }
    ground(p) { p.y = this.world.groundAt(p.x, p.z, p.y + 1); }

    draw() {
        const a = this.mesh.geometry.attributes.aAnim;
        let top = 0;
        for (const p of this.list) {
            if (p.slot >= top) top = p.slot + 1;
            _q.setFromAxisAngle(_y, p.yaw);
            const h = p.look.height;
            _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(h * p.look.width, h, h));
            this.mesh.setMatrixAt(p.slot, _m);
            a.setXYZW(p.slot, p.phase, clamp((p.cur || 0) / 4.5, 0, 1.2), p.down, p.wave);
        }
        a.needsUpdate = true;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.mesh.count = top;      // free slots below the top hold a zero matrix
    }

    blips() { /* people are not shown on the map */ }
}
