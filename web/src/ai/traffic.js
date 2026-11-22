// Traffic: cars that keep to their lane on the road graph, follow the car in front
// (intelligent-driver model), stop at red lights and for anything in the way, give way
// at junctions, indicate before turning, and honk when kept waiting. They are drawn
// instanced, one draw call per model. A car that is hit, or taken, becomes a full
// physics car.

import * as THREE from 'three';
import { SPECS } from '../vehicles/carmodels.js';
import { CarInstancer, liveryOf } from '../vehicles/carinst.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { VARIANTS, SERVICE } from '../vehicles/carprofiles.js';
import { ROAD_BY_ID, D, DISTRICTS } from '../world/plan.js';
import { clamp, wrapAngle } from '../core/rng.js';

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
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(1, 0, 0);
const tmpPt = { x: 0, y: 0, z: 0, yaw: 0 };

const TRAFFIC_MAX = { low: 26, medium: 40, high: 60, ultra: 80 };
// full-detail cars: within this many metres, the mid level up to this far, at most this many full ones
// near, mid and far end at these distances (beyond: a box); the last number is how many cars may be near at once
export const NEAR = { low: [14, 60, 2, 110], medium: [20, 90, 4, 170], high: [26, 120, 6, 230], ultra: [32, 150, 10, 300] };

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
        this.grid = new Map();
        this.rnd = Math.random;
        this.density = game.settings.traffic;
        this.nextId = 1;
        this.honks = [];
    }

    setQuality(name) { this.max = TRAFFIC_MAX[name] || 50; }

    target() {
        const h = this.game.hour;
        const rush = (h > 7 && h < 9.5) || (h > 16.5 && h < 19) ? 1.2 : h > 23 || h < 5 ? 0.45 : 1;
        // busy in the city, moderate in the suburbs, sparse in the country
        const P = this.game.playerPos();
        this.busy = this.busy === undefined ? this.world.busy(P.x, P.z) : this.busy + (this.world.busy(P.x, P.z) - this.busy) * 0.02;
        return Math.round(this.max * this.game.settings.traffic * rush * this.busy * (this.weatherK ?? 1));      // (less of it in bad weather)
    }

    spawnAround(px, pz, camFwd, minR, maxR) {
        for (let tries = 0; tries < 8; tries++) {
            const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
            const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
            if (r < 160 && camFwd && (Math.cos(a) * camFwd.x + Math.sin(a) * camFwd.z) > 0.2) continue;
            const nr = this.world.plan.nearestRoad(x, z, 50);
            if (!nr) continue;
            const e = nr.edge;
            const dir = this.rnd() < 0.5 ? 1 : -1;
            const cls = ROAD_BY_ID[e.cls];
            const lane = cls.lanes > 1 && this.rnd() < 0.5 ? 1 : 0;
            const [s0, s1] = this.net.span(e, dir);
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
            if (this.rnd() < 0.05) kind = 'police';
            const slow = kind === 'tractor' ? 0.42 : 1;       // a tractor holds everybody up
            const ag = {
                id: this.nextId++, kind, color: liveryOf(kind) ?? PAINTS[Math.floor(this.rnd() * PAINTS.length)], len: SPECS[kind].L,
                edge: e, dir, lane, s, v: Math.min(cls.limit * 0.7, 9) * slow, vmax: cls.limit * (0.85 + this.rnd() * 0.3) * slow,
                state: 'lane', turn: null, next: null, x: tmpPt.x, y: tmpPt.y, z: tmpPt.z, yaw: tmpPt.yaw, spin: 0, brake: 0, wait: 0, indicator: 0,
                accel: 1.6 + this.rnd() * 1.2, gapT: 1.1 + this.rnd() * 0.6, steer: 0,
            };
            ag.next = this.chooseNext(ag);
            this.agents.push(ag);
            // its bodies are grown now, off the main thread, long before it comes near
            prebuild.want(kind, 2); prebuild.want(kind, 1);
            return ag;
        }
        return null;
    }

    blockedAt(x, z, r) {
        for (const a of this.agents) if ((a.x - x) ** 2 + (a.z - z) ** 2 < r * r) return true;
        for (const v of this.game.vehicles) { const p = v.group.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true; }
        return false;
    }

    chooseNext(ag) {
        const n = this.net.nextEdge(ag.edge, ag.dir, this.rnd());
        const cls = ROAD_BY_ID[n.edge.cls];
        const E = this.net.nodes[ag.dir > 0 ? ag.edge.b : ag.edge.a];
        const arrive = this.net.armOf(E, ag.edge.id), leave = this.net.armOf(E, n.edge.id);
        // turn: 0 straight, 1 right, -1 left, 2 u-turn
        let turn = 0;
        if (arrive >= 0 && leave >= 0) {
            const d = (leave - arrive + 4) % 4;
            turn = d === 2 ? 0 : d === 1 ? -1 : d === 3 ? 1 : 2;
        }
        let lane = 0;
        if (cls.lanes > 1) lane = turn === -1 ? 1 : turn === 1 ? 0 : Math.min(ag.lane, 1);
        return { edge: n.edge, dir: n.dir, lane, turn, node: E };
    }

    // ------------------------------------------------------------------ update
    update(dt, game) {
        const P = game.playerPos();
        const camFwd = game.camera.getWorldDirection(_camFwd);
        // keep the count round the player
        this.spawnTimer -= dt;
        const want = this.target();
        if (this.agents.length < want && this.spawnTimer <= 0) {
            this.spawnTimer = 0.12;
            const n = Math.min(4, want - this.agents.length);
            for (let k = 0; k < n; k++) this.spawnAround(P.x, P.z, camFwd, this.agents.length < want * 0.5 ? 40 : 90, 330);
        }
        for (let i = this.agents.length - 1; i >= 0; i--) {
            const a = this.agents[i];
            if ((a.x - P.x) ** 2 + (a.z - P.z) ** 2 > 400 * 400 || this.agents.length > want + 6) {
                if ((a.x - P.x) ** 2 + (a.z - P.z) ** 2 > 200 * 200) this.agents.splice(i, 1);
            }
        }
        this.buildGrid();
        const steps = Math.ceil(dt / 0.05);
        const h = dt / steps;
        for (let k = 0; k < steps; k++) for (const a of this.agents) this.drive(a, h, game);
        this.draw(game);
    }

    buildGrid() {
        this.grid.clear();
        const put = (x, z, o) => { const key = (Math.floor(x / 24) * 4096 + Math.floor(z / 24)) | 0; let l = this.grid.get(key); if (!l) { l = []; this.grid.set(key, l); } l.push(o); };
        for (const a of this.agents) put(a.x, a.z, a);
        this.gridKey = (x, z) => (Math.floor(x / 24) * 4096 + Math.floor(z / 24)) | 0;
    }

    // Nearest obstacle ahead of agent a: distance to its bumper, and its speed.
    probe(a, game) {
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        let best = 60, bestV = 0, what = null;
        const range = 8 + a.v * 2.2;
        const test = (x, z, vx, vz, len, kind, obj) => {
            const dx = x - a.x, dz = z - a.z;
            const ahead = dx * fx + dz * fz;
            if (ahead < 0.5 || ahead > range + len) return;
            const lat = Math.abs(-dx * fz + dz * fx);
            const wide = kind === 'ped' ? 1.4 : 1.7 + (a.state === 'turn' ? 0.6 : 0);
            if (lat > wide) return;
            const gap = ahead - (kind === 'ped' ? 0.2 + a.len / 2 : (a.len / 2 + len / 2));
            if (gap < best) { best = gap; bestV = vx * fx + vz * fz; what = obj || kind; }
        };
        const gx = Math.floor(a.x / 24), gz = Math.floor(a.z / 24);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            const l = this.grid.get(((gx + i) * 4096 + (gz + j)) | 0);
            if (!l) continue;
            for (const b of l) {
                if (b === a) continue;
                // ignore cars going the other way unless they are right in front
                const hd = Math.cos(b.yaw - a.yaw);
                if (hd < -0.3 && ((b.x - a.x) ** 2 + (b.z - a.z) ** 2) > 49) continue;
                test(b.x, b.z, Math.sin(b.yaw) * b.v, Math.cos(b.yaw) * b.v, b.len, 'car', b);
            }
        }
        for (const v of game.vehicles) {
            const p = v.group.position;
            if ((p.x - a.x) ** 2 + (p.z - a.z) ** 2 > 3600) continue;
            test(p.x, p.z, v.vel.x, v.vel.z, (v.hl || 2.2) * 2, 'car', v);
        }
        if (game.mode === 'foot') test(game.player.pos.x, game.player.pos.z, 0, 0, 0.5, 'ped', 'player');
        if (game.peds) game.peds.forNear(a.x, a.z, 20, (p) => test(p.x, p.z, 0, 0, 0.5, 'ped', p));
        return { gap: best, v: bestV, what };
    }

    drive(a, dt, game) {
        if (a.state === 'lane') {
            const [s0, s1] = this.net.span(a.edge, a.dir);
            const E = this.net.nodes[a.dir > 0 ? a.edge.b : a.edge.a];
            let gapStop = 1e9;
            const toEnd = s1 - a.s;
            if (E.junction) {
                const arm = this.net.armOf(E, a.edge.id);
                const light = this.net.light(E, arm);
                const stopD = toEnd - 0.4;
                if (light === 0) gapStop = stopD;
                else if (light === 1 && stopD > a.v * a.v / (2 * 4.5)) gapStop = stopD;
                // give way: something already in the junction
                if (!E.signal && E.edges.length >= 3 && toEnd < 8) {
                    for (const b of this.agents) if (b !== a && b.state === 'turn' && b.turn.node === E && b.turn.t < 0.8) { gapStop = Math.min(gapStop, stopD); break; }
                }
                a.indicator = toEnd < 40 && a.next && (a.next.turn === 1 || a.next.turn === -1) ? 1 : 0;
            }
            // slow for the turn ahead
            let vmax = a.vmax * (this.weatherSlow ?? 1);      // (slower on wet, snowy or foggy roads)
            if (a.next && E.junction) {
                const vt = a.next.turn === 0 ? 13 : a.next.turn === 2 ? 3.5 : 6.5;
                vmax = Math.min(vmax, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, toEnd)));
            }
            const ob = this.probe(a, game);
            const gap = Math.min(ob.gap, gapStop);
            const lead = ob.gap <= gapStop ? ob.v : 0;
            this.idm(a, gap, lead, vmax, dt);
            a.s += a.v * dt;
            if (a.s >= s1) {
                const nx = a.next || this.chooseNext(a);
                if (E.junction) {
                    this.net.pointOn(a.edge, a.dir, a.lane, s1, tmpPt);
                    const p0 = { x: tmpPt.x, z: tmpPt.z };
                    const [n0] = this.net.span(nx.edge, nx.dir);
                    this.net.pointOn(nx.edge, nx.dir, nx.lane, n0, tmpPt);
                    const p2 = { x: tmpPt.x, z: tmpPt.z };
                    const d0x = Math.sin(a.yaw), d0z = Math.cos(a.yaw);
                    const d1x = Math.sin(tmpPt.yaw), d1z = Math.cos(tmpPt.yaw);
                    let p1;
                    const den = d0x * d1z - d0z * d1x;
                    if (Math.abs(den) < 0.2) {
                        p1 = nx.turn === 2 ? { x: p0.x + d0x * 6, z: p0.z + d0z * 6 } : { x: (p0.x + p2.x) / 2, z: (p0.z + p2.z) / 2 };
                        if (nx.turn === 2) p2.x += d0x * 0, p2.z += d0z * 0;
                    } else {
                        const t = ((p2.x - p0.x) * d1z - (p2.z - p0.z) * d1x) / den;
                        p1 = { x: p0.x + d0x * t, z: p0.z + d0z * t };
                    }
                    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) + Math.hypot(p2.x - p1.x, p2.z - p1.z);
                    a.state = 'turn';
                    a.turn = { p0, p1, p2, len: Math.max(1, len * 0.92), t: 0, nx, node: E };
                } else {
                    a.edge = nx.edge; a.dir = nx.dir; a.lane = Math.min(nx.lane, ROAD_BY_ID[nx.edge.cls].lanes - 1);
                    a.s = Math.max(0, a.s - s1);
                    a.next = this.chooseNext(a);
                }
            }
            // blocked by something that is not moving on a two-lane road: change lanes
            const cls = ROAD_BY_ID[a.edge.cls];
            if (a.state === 'lane' && cls.lanes > 1 && a.v < 0.5 && ob.gap < gapStop && ob.gap < 12 && a.wait > 3 && toEnd > 20) {
                const L0 = this.net.lane(a.edge, a.dir, a.lane);
                const nl = 1 - a.lane;
                const L1 = this.net.lane(a.edge, a.dir, nl);
                this.net.pointOn(a.edge, a.dir, nl, a.s, tmpPt);
                if (!this.blockedAt(tmpPt.x, tmpPt.z, 5)) { a.latShift = (a.latShift || 0) + (L0.off - L1.off); a.lane = nl; a.wait = 0; }
            }
            if (a.state === 'lane') {
                this.net.pointOn(a.edge, a.dir, a.lane, a.s, tmpPt);
                a.x = tmpPt.x; a.z = tmpPt.z; a.y = tmpPt.y; a.yaw = tmpPt.yaw;
                if (a.latShift) {
                    const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw);
                    a.x += rx * a.latShift; a.z += rz * a.latShift;
                    a.yaw += Math.sign(a.latShift) * Math.min(0.25, Math.abs(a.latShift) * 0.2);
                    const step = 1.6 * dt * Math.max(1, a.v * 0.3);
                    a.latShift = Math.abs(a.latShift) <= step ? 0 : a.latShift - Math.sign(a.latShift) * step;
                }
            }
        } else if (a.state === 'turn') {
            const T = a.turn;
            const ob = this.probe(a, game);
            this.idm(a, ob.gap, ob.v, T.nx.turn === 0 ? 12 : 6.5, dt);
            T.t += a.v * dt / T.len;
            if (T.t >= 1) {
                const nx = T.nx;
                a.edge = nx.edge; a.dir = nx.dir; a.lane = nx.lane;
                const [n0] = this.net.span(nx.edge, nx.dir);
                a.s = n0;
                a.state = 'lane';
                a.turn = null;
                a.next = this.chooseNext(a);
                this.net.pointOn(a.edge, a.dir, a.lane, a.s, tmpPt);
                a.x = tmpPt.x; a.z = tmpPt.z; a.y = tmpPt.y; a.yaw = tmpPt.yaw;
            } else {
                const t = T.t, u = 1 - t;
                const x = u * u * T.p0.x + 2 * u * t * T.p1.x + t * t * T.p2.x;
                const z = u * u * T.p0.z + 2 * u * t * T.p1.z + t * t * T.p2.z;
                const tx = 2 * u * (T.p1.x - T.p0.x) + 2 * t * (T.p2.x - T.p1.x);
                const tz = 2 * u * (T.p1.z - T.p0.z) + 2 * t * (T.p2.z - T.p1.z);
                const ny = Math.atan2(tx, tz);
                a.steer = clamp(wrapAngle(ny - a.yaw) * 8, -0.5, 0.5);
                a.x = x; a.z = z; a.yaw = ny;
                a.y = this.world.groundAt(x, z, a.y + 1);
            }
        }
        a.spin += a.v * dt / 0.35;
        // honk when stuck behind something that is not moving
        if (a.v < 0.3 && a.brake) {
            a.wait += dt;
            if (a.wait > 6 && Math.random() < dt * 0.4) { this.honks.push({ x: a.x, y: a.y, z: a.z }); a.wait = 3; }
        } else a.wait = 0;
    }

    idm(a, gap, leadV, vmax, dt) {
        const v = a.v;
        const s0 = 2.0, b = 3.2;
        const dv = v - leadV;
        const sStar = s0 + Math.max(0, v * a.gapT + (v * dv) / (2 * Math.sqrt(a.accel * b)));
        const g = Math.max(0.1, gap);
        let acc = a.accel * (1 - Math.pow(v / Math.max(0.5, vmax), 4) - (sStar / g) * (sStar / g));
        if (gap < 0.5) acc = Math.min(acc, -8);
        acc = clamp(acc, -9, a.accel);
        a.v = Math.max(0, v + acc * dt);
        a.brake = acc < -0.8 ? 1 : 0;
    }

    // ------------------------------------------------------------------ drawing
    draw(game) {
        const inst = this.inst;
        inst.begin();
        const night = game.world.sky.dusk > 0.5 || game.world.weather.rain > 0.3 || game.world.weather.fog > 0.3;
        const cam = game.camera.position;
        const [r0, r1, max0, r2] = NEAR[game.quality.name] || NEAR.high;
        let near = 0, pn = 0;
        prebuild.tick(2, game.frameSlack !== false);       // (only where there is no worker to grow the bodies)
        const wx = game.world.weather;
        inst.setWet(wx.wet || 0);
        inst.dirt = 0.12 + 0.5 * (wx.wet || 0);
        const parr = this.pools.instanceMatrix.array;
        for (const a of this.agents) {
            if (night && pn < this.cap) {
                _q.setFromAxisAngle(_y, a.yaw);
                _p.set(a.x + Math.sin(a.yaw) * (4.6 + a.len / 2), a.y + 0.2, a.z + Math.cos(a.yaw) * (4.6 + a.len / 2));
                _m.compose(_p, _q, _s.set(5.5, 1, 9));
                _m.toArray(parr, pn * 16);
                pn++;
            }
            const d2 = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
            let lod = inst.lodFor(d2, r0, r1, near < max0, r2);
            if (lod === 0) near++;
            // a car close enough to be hit or taken may become a physics car: have its full body ready
            if (d2 < 3600) prebuild.want(a.kind, 0, { whole: true, urgent: d2 < 900 });
            const ind = a.indicator ? (a.next && a.next.turn === 1 ? 2 : 1) : 0;      // 1 left, 2 right
            const siren = a.kind === 'police' && a.siren ? 1 : 0;
            const steer = a.state === 'turn' ? a.steer : 0;
            // a level that is not ready (or is full) falls to the next one down
            while (!inst.add(a.kind, lod, a.x, a.y, a.z, a.yaw, a.color, night ? 1 : 0, a.brake, siren, ind, a.spin, steer) && lod < 3) lod++;
            a.lod = lod;
        }
        inst.end(game.realTime, game.world.sky.dusk);
        this.pools.count = pn;
        this.pools.instanceMatrix.needsUpdate = true;
        this.poolMat.uniforms.uI.value = 0.55 * game.world.sky.dusk;
    }

    nearestCar(p, r) {
        let best = null, bd = r;
        for (const a of this.agents) {
            const d = Math.hypot(a.x - p.x, a.z - p.z) - 1.0 - Math.max(0, a.len - 5) / 2;
            if (d < bd) { bd = d; best = a; }
        }
        return best ? { car: best, dist: bd } : null;
    }

    remove(a) { const i = this.agents.indexOf(a); if (i >= 0) this.agents.splice(i, 1); }

    // Turn an agent into a physics car (taken by the player, or hit).
    toPhysics(a, game) {
        this.remove(a);
        const car = game.spawnCar(a.kind === 'police' ? 'police' : a.kind, a.x, a.z, a.yaw, { paint: a.color, finish: 'metallic', tint: 0.3 });
        car.pos.y = this.world.groundAt(a.x, a.z, a.y + 1) + car.cg;
        car.prevPos.copy(car.pos);
        const v = a.v;
        car.vel.set(Math.sin(a.yaw) * v, 0, Math.cos(a.yaw) * v);
        car.npc = true;
        car.wokeAt = game.realTime;
        car.policeCar = a.kind === 'police';
        return car;
    }

    takeOver(a, game) {
        const car = this.toPhysics(a, game);
        car.vel.multiplyScalar(0);
        if (game.peds) game.peds.spawnFleeing(a.x + Math.cos(a.yaw) * 1.6, a.z - Math.sin(a.yaw) * 1.6, a.yaw);
        car.hasDriver = false;      // (people.js gave the car its driver in toPhysics: he has just got out)
        return car;
    }

    // Physics cars that touch an agent wake it.
    wakeTouched(game) {
        for (const v of game.vehicles) {
            if (v.type !== 'car' && v.type !== 'bike') continue;
            const p = v.group.position;
            for (let i = this.agents.length - 1; i >= 0; i--) {
                const a = this.agents[i];
                const dx = a.x - p.x, dz = a.z - p.z;
                const r = (v.hl || 2.3) + 2.6;
                if (dx * dx + dz * dz > r * r) continue;
                // oriented test: agent as box 4.6 x 1.9
                if (overlapBoxes(p.x, p.z, v.yaw, (v.hl || 2.3), (v.hw || 0.95), a.x, a.z, a.yaw, a.len / 2, 0.95)) {
                    const car = this.toPhysics(a, game);
                    car.controls.brake = 1;
                    car.npcBrake = true;
                }
            }
        }
    }
}

const _v3 = new THREE.Vector3(), _qa = new THREE.Quaternion(), _camFwd = new THREE.Vector3(), _col = new THREE.Color();

export function overlapBoxes(ax, az, ayaw, ahl, ahw, bx, bz, byaw, bhl, bhw) {
    const axes = [[Math.sin(ayaw), Math.cos(ayaw)], [Math.cos(ayaw), -Math.sin(ayaw)], [Math.sin(byaw), Math.cos(byaw)], [Math.cos(byaw), -Math.sin(byaw)]];
    const dx = bx - ax, dz = bz - az;
    for (const [x, z] of axes) {
        const ra = ahl * Math.abs(Math.sin(ayaw) * x + Math.cos(ayaw) * z) + ahw * Math.abs(Math.cos(ayaw) * x - Math.sin(ayaw) * z);
        const rb = bhl * Math.abs(Math.sin(byaw) * x + Math.cos(byaw) * z) + bhw * Math.abs(Math.cos(byaw) * x - Math.sin(byaw) * z);
        if (Math.abs(dx * x + dz * z) > ra + rb) return false;
    }
    return true;
}
