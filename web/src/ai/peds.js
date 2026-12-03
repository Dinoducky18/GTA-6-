// Pedestrians: they walk the pavements, turn corners, wait for the green man and cross
// at the zebras, stop to chat, jump out of the way of a car that comes at them, run
// from crashes, horns and police chases, and get up again after being knocked over.

import * as THREE from 'three';
import { makeCrowd, setLook, lookDirty, randomLook } from '../game/characters.js';
import { ROAD_BY_ID, D, DISTRICTS } from '../world/plan.js';
import { circleVs } from '../world/collision.js';
import { clamp, wrapAngle } from '../core/rng.js';
import { MINI, MINI_CAPS } from '../core/edition.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const hit = { nx: 0, nz: 0, depth: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
const DENSITY = { [D.DOWNTOWN]: 1, [D.BOARDWALK]: 1, [D.OLD_QUARTER]: 0.9, [D.HARBORSIDE]: 0.35, [D.RUSTBELT]: 0.3, [D.SUNSET_HILLS]: 0.35, [D.AIRFIELD]: 0.2, [D.PINE_RIDGE]: 0.1 };
// the same for the districts of the counties and the newer parts of the city, by their kind
const KIND_DENSITY = { midtown: 0.85, blocks: 0.8, foundry: 0.25, suburb: 0.4, village: 0.85, golf: 0.08, town: 0.7, farm: 0.06, forest: 0.06, woods: 0.06, quarry: 0.05,
    deco: 1, towers: 0.95, civic: 0.8, marina: 0.35, port: 0.25, airport: 0.4 };

const PEDS_MAX = { low: 40, medium: 70, high: 110, ultra: 160 };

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
        const k = h > 7 && h < 21 ? 1 : h > 21 || h < 1 ? 0.6 : 0.25;
        // many people in the city, some in the suburbs, hardly anyone in the country
        const P = this.game.playerPos();
        this.busy = this.busy === undefined ? this.world.busy(P.x, P.z, 'people') : this.busy + (this.world.busy(P.x, P.z, 'people') - this.busy) * 0.02;
        return Math.round(this.max * this.game.eff.people * k * this.busy * (this.weatherK ?? 1));      // (fewer in bad weather)
    }

    spawnAt(e, side, t, dir) {
        if (!this.free.length) return null;
        const slot = this.free.pop();
        const look = randomLook(this.lookRng);
        setLook(this.mesh, slot, look);
        lookDirty(this.mesh);
        const p = { slot, e, side, t, dir, x: 0, y: 0, z: 0, yaw: 0, speed: 1.0 + Math.random() * 0.6, phase: Math.random() * 6, mode: 'walk', timer: 0, look, down: 0, vx: 0, vz: 0, wave: 0, cross: null, idle: 0 };
        this.pave(e, side, t, p);
        p.y = this.world.groundAt(p.x, p.z, 50);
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
            const [i0, i1] = this.insets(nr.edge);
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
        this.mesh.setMatrixAt(p.slot, this.zero);
        this.free.push(p.slot);
        this.list.splice(i, 1);
    }

    flee(p, fx, fz, secs) {
        if (p.mode === 'down' || p.mode === 'dead' || p.mode === 'stagger') return;
        p.mode = 'flee';
        p.timer = secs;
        const dx = p.x - fx, dz = p.z - fz;
        const l = Math.hypot(dx, dz) || 1;
        // (someone who has been shot limps away)
        const sp = p.limp ? 2.2 : 5.5;
        p.vx = dx / l * sp; p.vz = dz / l * sp;
        p.wave = !p.limp && Math.random() < 0.5 ? 1 : 0;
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

    scare(pos, r) {
        for (const p of this.list) if ((p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < r * r) this.flee(p, pos.x, pos.z, 4 + Math.random() * 4);
    }

    forNear(x, z, r, fn) {
        const r2 = r * r;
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
            const d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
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
        for (const v of game.vehicles) if (v.speed > 6) threats.push(v);
        for (const p of this.list) this.step(p, dt, threats, game);
        this.draw();
    }

    step(p, dt, threats, game) {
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
            if (p.mode !== 'down' && ahead > 0 && ahead < sp * 1.4 && lat < 2.6) {
                // jump to the side away from the car's path
                const side = (-dx * vz + dz * vx) > 0 ? 1 : -1;
                p.mode = 'flee'; p.timer = 2.5;
                p.vx = -vz * side * 6.5 + vx * 1.5; p.vz = vx * side * 6.5 + vz * 1.5;
                p.wave = 1;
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
            p.x += p.vx * dt; p.z += p.vz * dt;
            p.yaw = Math.atan2(p.vx, p.vz);
            // (a limp: slow, and the steps come unevenly)
            p.phase += p.limp ? dt * (5 + 3.5 * Math.sin(p.phase)) : dt * 11;
            this.collide(p);
            this.ground(p);
            p.cur = p.limp ? 1.6 : 5.5;
            if (p.timer <= 0) { p.mode = 'return'; p.wave = 0; }
            return;
        }
        if (p.mode === 'return') {
            const nr = this.plan.nearestRoad(p.x, p.z, 80);
            if (!nr || ROAD_BY_ID[nr.edge.cls].walk <= 0) { p.mode = 'idle'; p.idle = 30; return; }
            const e = nr.edge;
            const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
            const dxE = (B.x - A.x) / e.len, dzE = (B.z - A.z) / e.len;
            const side = (-(p.x - A.x) * dzE + (p.z - A.z) * dxE) > 0 ? 1 : -1;
            const [i0, i1] = this.insets(e);
            const t = clamp(nr.t * e.len, i0 + 0.5, i1 - 0.5);
            const tgt = this.pave(e, side, t, this.tgt || (this.tgt = { x: 0, z: 0 }));
            const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
            if (d < 0.6) { p.mode = 'walk'; p.e = e; p.side = side; p.t = t; p.dir = Math.random() < 0.5 ? 1 : -1; return; }
            p.x += dx / d * 1.6 * dt; p.z += dz / d * 1.6 * dt;
            p.yaw = Math.atan2(dx, dz); p.phase += dt * 7; p.cur = 1.6;
            this.ground(p);
            return;
        }
        if (p.mode === 'idle') {
            p.idle -= dt;
            p.cur = 0;
            if (p.idle <= 0) p.mode = 'walk';
            return;
        }
        if (p.mode === 'wait') {
            p.cur = 0;
            const c = p.cross;
            if (this.canCross(c.node, c.arm)) { p.mode = 'cross'; }
            return;
        }
        if (p.mode === 'cross') {
            const c = p.cross;
            const dx = c.tx - p.x, dz = c.tz - p.z, d = Math.hypot(dx, dz);
            const sp = this.net.walk(c.node, c.arm) ? 1.5 : 2.6;
            if (d < 0.3) { p.mode = 'walk'; p.e = c.e; p.side = c.side; p.t = c.t; p.dir = c.dir; p.cross = null; return; }
            p.x += dx / d * sp * dt; p.z += dz / d * sp * dt;
            p.yaw = Math.atan2(dx, dz); p.phase += dt * (sp > 2 ? 10 : 7.5); p.cur = sp;
            return;
        }
        // walking along a pavement
        const i0 = this.inset0(p.e), i1 = this.inset1(p.e);
        p.t += p.dir * p.speed * dt;
        p.cur = p.speed;
        p.phase += dt * 7 * (p.speed / 1.3);
        const end = p.dir > 0 ? i1 : i0;
        if ((p.dir > 0 && p.t >= end) || (p.dir < 0 && p.t <= end)) {
            p.t = end;
            this.atCorner(p);
        }
        if (p.mode === 'walk') {
            const ox = p.x, oz = p.z;
            this.pave(p.e, p.side, p.t, p);
            const dx = p.x - ox, dz = p.z - oz;
            if (dx * dx + dz * dz > 1e-6) p.yaw = Math.atan2(dx, dz);
            this.ground(p);
        }
        if (Math.random() < dt * 0.01) { p.mode = 'idle'; p.idle = 3 + Math.random() * 8; }
    }

    canCross(n, arm) {
        if (n.signal) return this.net.walk(n, arm);
        // look both ways: no traffic close on that arm
        const tr = this.game.traffic;
        if (!tr) return true;
        const [ax, az] = DIRS[arm];
        const cx = n.x + ax * 8, cz = n.z + az * 8;
        for (const a of tr.agents) if ((a.x - cx) ** 2 + (a.z - cz) ** 2 < 18 * 18 && a.v > 1) return false;
        return true;
    }

    // Arrived at a corner of the junction at the end of the pavement: choose what next.
    atCorner(p) {
        const e = p.e;
        const N = this.plan.nodes[p.dir > 0 ? e.b : e.a];
        const kIn = this.net.armOf(N, e.id);
        const qx = Math.sign(p.x - N.x) || 1, qz = Math.sign(p.z - N.z) || 1;
        const opts = [];
        const perp = kIn === 1 || kIn === 3 ? (qz < 0 ? 0 : 2) : (qx > 0 ? 1 : 3);
        // 1. turn the corner onto the perpendicular street
        const ePerp = N.arms[perp] >= 0 ? this.plan.edges[N.arms[perp]] : null;
        if (ePerp && ROAD_BY_ID[ePerp.cls].walk > 0) opts.push({ kind: 'turn', e: ePerp });
        // 2. cross the perpendicular street and carry straight on
        const kStraight = (kIn + 2) % 4;
        const eStr = N.arms[kStraight] >= 0 ? this.plan.edges[N.arms[kStraight]] : null;
        if (eStr && ROAD_BY_ID[eStr.cls].walk > 0) opts.push({ kind: ePerp ? 'crossPerp' : 'walkOn', e: eStr });
        // 3. cross the street just walked along and go back on the other side
        opts.push({ kind: 'crossBack', e });
        let o = opts[Math.floor(Math.random() * opts.length)];
        if (opts.length > 1 && o.kind === 'crossBack' && Math.random() < 0.5) o = opts[0];
        const pick = (edge, wantQx, wantQz) => {
            // side and travel direction on edge so that the pavement passes corner (wantQx, wantQz) of N and leads away from it
            const away = edge.a === N.id ? 1 : -1;
            const [i0, i1] = this.insets(edge);
            const t = away > 0 ? i0 : i1;
            let best = null;
            for (const side of [-1, 1]) {
                const q = this.pave(edge, side, t, { x: 0, z: 0 });
                const sx = Math.sign(q.x - N.x) || 1, sz = Math.sign(q.z - N.z) || 1;
                if (sx === wantQx && sz === wantQz) best = { side, t, dir: away, x: q.x, z: q.z };
            }
            if (!best) { const q = this.pave(edge, 1, t, { x: 0, z: 0 }); best = { side: 1, t, dir: away, x: q.x, z: q.z }; }
            return best;
        };
        if (o.kind === 'turn' || o.kind === 'walkOn') {
            const b = pick(o.e, qx, qz);
            p.e = o.e; p.side = b.side; p.t = b.t; p.dir = b.dir;
            return;
        }
        let tqx = qx, tqz = qz, armCrossed;
        if (o.kind === 'crossPerp') {
            armCrossed = perp;
            if (perp === 0 || perp === 2) tqx = -qx; else tqz = -qz;
        } else {
            armCrossed = kIn;
            if (kIn === 1 || kIn === 3) tqz = -qz; else tqx = -qx;
        }
        const b = pick(o.e, tqx, tqz);
        p.cross = { node: N, arm: armCrossed, tx: b.x, tz: b.z, e: o.e, side: b.side, t: b.t, dir: b.dir };
        p.mode = this.canCross(N, armCrossed) ? 'cross' : 'wait';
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
