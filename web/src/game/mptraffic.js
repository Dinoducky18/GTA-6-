// Round 31 (multiplayer): shared traffic. Round 30 kept traffic local: two friends side by side each saw different cars
// on the road. Now, near the host, every player sees the host's traffic: the same cars, in the same places.
//
//   the host      sends, with each update (net/session.js sendUpdates, net/delta.js), its traffic cars within TRAFFIC_R of
//                 each joiner who is near the host (SHARE_R): where each is, its heading, speed and brake lights, and once
//                 its model and paint. Nearest first, far ones less often (priority by distance)
//   a joiner      near the host: its own traffic stops coming (the ones out of its sight are taken away; those in sight
//                 drive on until they are out of sight), and the host's cars are put in its traffic as "mirror" cars,
//                 moved by the same smoothing as friends (net/interp.js) instead of by its own drivers. They are drawn
//                 by the traffic's own drawing (instanced, cheap), and stopped for by its own drivers. A mirror car the
//                 joiner's car hits becomes that joiner's own physics car (the host's copy drives on: the bump is not
//                 shared, Needs Discussion)
//   far from the host  a joiner's own traffic comes back (the host's game has no traffic there)
//
// The Mini edition takes at most MINI_MIRRORS of the host's cars, each a model of its own four (core/edition.js).

import { Track } from '../net/interp.js';
import { SPECS } from '../vehicles/carmodels.js';
import { ANY_ROAD } from '../world/plan.js';
import { MINI, MINI_TRAFFIC_KINDS } from '../core/edition.js';

export const SHARE_R = 260;          // a joiner this near the host shares the host's traffic
export const TRAFFIC_R = 180;        // the host's cars within this of the joiner are sent
export const MINI_MIRRORS = 8;
const MAX_MIRRORS = 30;
const QUIET_MS = 2500;               // no shared car heard for this long: the joiner's own traffic comes back
const BLOCK_MS = 8000;               // a mirror the joiner's car woke into physics is not made again for this long

export class SharedTraffic {
    constructor(mp) {
        this.mp = mp;
        this.game = mp.game;
        this.mirrors = new Map();    // id -> { track, agent, s }
        this.blocked = new Map();    // id -> until
        this.heard = 0;
        this.wrapped = false;
        this.stats = { made: 0, dropped: 0, woken: 0, maxShown: 0 };
        this._s = {};
    }
    get tr() { return this.game.traffic; }
    get on() { return performance.now() - this.heard < QUIET_MS; }

    // ------------------------------------------------------------------ the host: its cars, for the updates
    // [{ id, q, look, x, z }] (q: whole numbers, net/delta.js)
    gather() {
        const tr = this.tr, out = this._out || (this._out = []);
        out.length = 0;
        if (!tr || !tr.agents) return out;
        const t = Math.round(performance.now());
        for (let i = 0; i < tr.agents.length && out.length < 80; i++) {
            const a = tr.agents[i];
            if (a.mirror || a.tick === -1 || !Number.isFinite(a.x)) continue;
            const id = 256 + (a.id % 65000);
            out.push({ id, q: [t, 3, Math.round(a.x * 100), Math.round(a.z * 100), Math.round(a.yaw * 1000), Math.round(a.v * 100), a.brake > 0.1 || a.reversing ? 2 : 0], look: [String(a.kind).slice(0, 32), (a.color >>> 0) & 0xffffff], x: a.x, z: a.z });
        }
        return out;
    }

    // ------------------------------------------------------------------ a joiner: the host's cars
    onCar(id, m, look) {
        const now = performance.now();
        this.heard = now;
        this.wrap();
        let M = this.mirrors.get(id);
        if (!M) {
            const b = this.blocked.get(id);
            if (b && b > now) return;
            if (this.mirrors.size >= (MINI ? MINI_MIRRORS : MAX_MIRRORS)) return;
            if (!look) return;
            M = { track: new Track(), agent: null, look, frame: -1, gy: 0, gx: 1e9, gz: 1e9 };
            this.mirrors.set(id, M);
        }
        M.track.push(m, now);
        if (!M.agent) this.makeAgent(id, M, m);
    }
    gone(id) {
        const M = this.mirrors.get(id);
        if (!M) return;
        if (M.agent) M.agent.leave = true;
        this.mirrors.delete(id);
        this.stats.dropped++;
    }

    makeAgent(id, M, m) {
        const tr = this.tr, w = this.game.world;
        if (!tr || !tr.makeAgent) return;
        let kind = M.look[0];
        if (!SPECS[kind] || (MINI && kind !== 'police' && !MINI_TRAFFIC_KINDS.includes(kind))) kind = MINI ? MINI_TRAFFIC_KINDS[id % MINI_TRAFFIC_KINDS.length] : 'saloon';
        const nr = w.plan.nearestRoad(m[4], m[5], 60, ANY_ROAD);
        if (!nr) return;
        let a;
        try { a = tr.makeAgent(kind, M.look[1], nr.edge, 1, 0, tr.net.spanStart(nr.edge, 1) + 1); } catch (e) { return; }
        a.mirror = M;
        a.x = m[4]; a.z = m[5]; a.yaw = m[6]; a.v = m[7];
        a.y = w.groundAt(a.x, a.z);
        a.vmax = 0;
        tr.agents.push(a);
        tr.fresh.push(a);
        M.agent = a;
        this.stats.made++;
    }

    // The traffic's own driving skips mirror cars (they are moved here), and its count of new cars is nil while the host's
    // traffic is shared. Wrapped once, the first time a shared car arrives.
    wrap() {
        const tr = this.tr;
        if (this.wrapped || !tr) return;
        this.wrapped = true;
        const drive = tr.drive.bind(tr), target = tr.target.bind(tr);
        tr.drive = (a, game) => { if (a.mirror) this.move(a); else drive(a, game); };
        tr.target = () => (this.mp.session && this.on ? 0 : target());
    }

    // A mirror car, once a frame: where the smoothing says
    move(a) {
        const M = a.mirror, tr = this.tr;
        if (M.frame === tr.tick) return;
        M.frame = tr.tick;
        const s = this._s;
        if (!M.track.sample(performance.now(), s)) return;
        const dx = s.x - a.x, dz = s.z - a.z;
        a.x = s.x; a.z = s.z; a.yaw = s.yaw; a.v = s.speed;
        a.brake = s.flags & 2 ? 1 : 0;
        a.went = Math.hypot(dx, dz);
        a.spin += a.went / 0.34;
        if (Math.abs(a.x - M.gx) + Math.abs(a.z - M.gz) > 0.5) { M.gy = this.game.world.groundAt(a.x, a.z, a.y + 2); M.gx = a.x; M.gz = a.z; }
        a.y = M.gy;
        a.stuck = 0; a.stopped = 0;
    }

    // Each frame (a joiner in a session): mirrors the traffic took away (out of range, or woken into physics by a bump),
    // and the joiner's own cars near the host taken away once out of sight
    update() {
        const tr = this.tr;
        if (!tr || !this.mirrors.size && !this.on) return;
        const now = performance.now();
        for (const [id, M] of this.mirrors) {
            const a = M.agent;
            if (a && a.tick === -1) { this.mirrors.delete(id); this.blocked.set(id, now + BLOCK_MS); this.stats.woken++; }
            else if (now - M.track.lastArrival > QUIET_MS) this.gone(id);
        }
        if (this.mirrors.size > this.stats.maxShown) this.stats.maxShown = this.mirrors.size;
        if (this.on && (this.sweep = (this.sweep || 0) + 1) % 15 === 0) {
            const cam = this.game.camera, fwd = cam.getWorldDirection(this._f || (this._f = cam.position.clone()));
            for (const a of tr.agents) if (!a.mirror && !a.leave && !tr.inSight(a.x, a.z, cam.position, fwd)) a.leave = true;
        }
        for (const [id, until] of this.blocked) if (until < now) this.blocked.delete(id);
    }

    stop() {
        for (const id of [...this.mirrors.keys()]) this.gone(id);
        this.blocked.clear();
        this.heard = 0;
    }
    // how many of this game's traffic cars are the host's now
    get count() { return this.mirrors.size; }
}
