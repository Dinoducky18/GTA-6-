// Running soft bodies beside the game: a host on the main thread that promotes vehicles
// to soft bodies (up to a cap set by the quality), steps them in a Web Worker and hands
// back, every frame, where each one is and what shape it has, interpolated between the
// last two physics ticks.
//
// The worker is made from a Blob URL holding the source text of softbodyCore(),
// softbodyVehicleLib() and softbodySim() (their own toString()), so it works from a page
// opened from file:// with nothing to load. State comes back in one Float64Array per
// frame: through a SharedArrayBuffer where the page is cross-origin isolated, otherwise
// as a transferred buffer that goes back and forth. Where there is no Worker (or it
// fails to start) the same simulation runs on the main thread.
//
// The game's ground and static colliders live on the main thread, so the host samples
// them (a patch of heights and a list of boxes under each body) and sends them along.

import { softbodyCore, SOFT } from './softbody.js';
import { softbodyVehicleLib, SOFTVEHICLE } from './softbody_vehicle.js';

// ---------------------------------------------------------------------- simulation side
// One function again, so the worker can be built from its text.
export function softbodySim(core, lib) {
    'use strict';

    const WS = lib.WS, PS = lib.PS;
    // layout of one body's block of numbers
    const B = {
        ID: 0, SPEED: 1, FWD: 2, RPM: 3, GEAR: 4, DAMAGE: 5, SKID: 6, IMPACT: 7, IPOS: 8, LOAD: 11, BROKE: 12, PLASTIC: 13, BROKEN: 14,
        AABB: 15, AV: 21, POS: 24, QUAT: 27, VEL: 31, ANG: 34, NW: 37, NCAGE: 38, NPARTS: 39, STEER: 40, REDLINE: 41, SCRAPE: 42, BENT: 43,
        WHEELS: 48, PARTS: 48 + 4 * WS, CAGE: 48 + 4 * WS + 10 * PS, STRIDE: 512,
    };
    const HEAD = 8;       // slab header: count, time, tick length, us per sub-step, ticks run, load, time owed, the frame's number

    class Sim {
        constructor(o) {
            o = o || {};
            this.world = new core.SoftWorld({ substeps: o.substeps || 16, env: o.env || null });
            this.tick = this.world.h * this.world.substeps;
            this.list = [];              // { id, v, prev, cur, impact, broke, snapAt, snapKey }
            this.byId = new Map();
            this.maxBodies = o.maxBodies || 16;
            this.slab = null;
            this.ctrl = null;
            this.seq = 0;
            this.usPerSubstep = 0;
            this.load = 0;
            this.ticks = 0;
            this.jobs = [];              // kinds of vehicle being built ahead of their first promotion: { key, job }
            this.prepareMs = o.prepareMs || 4;       // how long a frame may spend on them
            this.now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
        }

        // cmd: { type, ... }; returns a reply object or null
        command(c) {
            if (c.type === 'create') {
                const v = new lib.SoftVehicle(this.world, c.params);
                if (c.damage) v.loadDamage(c.damage);
                const p = c.pos, q = c.quat, vel = c.vel || [0, 0, 0], w = c.angVel || [0, 0, 0];
                v.setPose(p[0], p[1] + (c.lift === false ? 0 : v.template.originY), p[2], q[0], q[1], q[2], q[3], vel[0], vel[1], vel[2], w[0], w[1], w[2]);
                if (c.baseDamage) v.baseDamage = c.baseDamage;
                const e = { id: c.id, v, prev: new Float64Array(B.STRIDE), cur: new Float64Array(B.STRIDE), impact: 0, ipos: [0, 0, 0], broke: 0, scrape: 0, snapAt: -1, snapKey: -1 };
                this.write(e, e.cur); e.prev.set(e.cur);
                this.list.push(e); this.byId.set(c.id, e);
                const m = v.meta;
                return {
                    type: 'created', id: c.id, dims: m.dims, cageRest: Float32Array.from(v.cageRest), parts: m.parts.map((x) => x.name), nw: v.nw,
                    wheelRadius: m.wheels.map((x) => x.radius), wheelLeft: m.wheels.map((x) => x.left), wheelFront: m.wheels.map((x) => x.front),
                    originY: v.template.originY, mass: v.mass, nodes: v.body.n, beams: v.body.nb, block: Float64Array.from(e.cur),
                };
            }
            if (c.type === 'prepare') {
                // a kind of vehicle that will be asked for: built here, settled a few ticks a frame (see frame())
                const job = lib.templateJob(c.params, this.world.h, this.world.substeps);
                if (!job) return { type: 'prepared', key: c.key, ticks: 0, most: 0 };
                this.jobs.push({ key: c.key, job, ticks: 0, most: 0 });
                return null;
            }
            const e = this.byId.get(c.id);
            if (!e) return null;
            if (c.type === 'remove') {
                const snap = { type: 'removed', id: c.id, saved: e.v.saveDamage(), rigid: e.v.rigidState() };
                e.v.dispose();
                this.list.splice(this.list.indexOf(e), 1); this.byId.delete(c.id);
                return snap;
            }
            if (c.type === 'controls') { const k = e.v.controls; k.throttle = c.c[0]; k.brake = c.c[1]; k.steer = c.c[2]; k.handbrake = c.c[3]; return null; }
            if (c.type === 'env') { e.v.body.setPatch(c.x0, c.z0, c.cs, c.heights, c.statics, c.ns, c.grip); return null; }
            if (c.type === 'burst') { e.v.burstTyre(c.wheel); return null; }
            if (c.type === 'impulse') {
                // (with no node in reach of the point the push goes into the whole body: it is momentum either way)
                const im = 1 / e.v.mass, dv = [c.jx * im, c.jy * im, c.jz * im];
                if (!e.v.body.impulseAt(c.x, c.y, c.z, c.jx, c.jy, c.jz, c.r)) { const vel = e.v.body.vel; for (let i = 0; i < e.v.body.n * 3; i += 3) { vel[i] += dv[0]; vel[i + 1] += dv[1]; vel[i + 2] += dv[2]; } }
                for (let i = 0; i < 3; i++) { e.cur[B.VEL + i] += dv[i]; e.prev[B.VEL + i] += dv[i]; }
                return null;
            }
            if (c.type === 'pose') {
                const p = c.pos, q = c.quat, vel = c.vel || [0, 0, 0], w = c.angVel || [0, 0, 0];
                e.v.setPose(p[0], p[1], p[2], q[0], q[1], q[2], q[3], vel[0], vel[1], vel[2], w[0], w[1], w[2]);
                this.write(e, e.cur); e.prev.set(e.cur);
                return null;
            }
            if (c.type === 'kick') {
                // a rigid push from the game's cheap model: change of velocity and of spin about the centre of mass
                const b = e.v.body, pos = b.pos, vel = b.vel;
                // The game gave the push where it saw the body (c.at, the frame's origin), and it sees it a frame or
                // two late: by now the body may be further into what pushed it. It is put back to there along the
                // push, so that it does not go on through the other car or the post while the push was on its way.
                const hl = Math.hypot(c.dv[0], c.dv[2]);
                if (c.at && hl > 1e-3) {
                    const dx = c.dv[0] / hl, dz = c.dv[2] / hl, fp = e.v.framePos;
                    const s = (fp[0] - c.at[0]) * dx + (fp[2] - c.at[2]) * dz;
                    if (s < -1e-4 && s > -8) {
                        const sx = -s * dx, sz = -s * dz;
                        for (let i = 0; i < b.n * 3; i += 3) { pos[i] += sx; pos[i + 2] += sz; }
                        fp[0] += sx; fp[2] += sz;
                        b.computeAABB();
                        for (const o of [e.cur, e.prev]) { o[B.POS] += sx; o[B.POS + 2] += sz; o[B.AABB] += sx; o[B.AABB + 3] += sx; o[B.AABB + 2] += sz; o[B.AABB + 5] += sz; }
                    }
                }
                const mp = b.massProps(new Float64Array(8));
                for (let i = 0; i < b.n * 3; i += 3) {
                    const rx = pos[i] - mp[1], ry = pos[i + 1] - mp[2], rz = pos[i + 2] - mp[3];
                    vel[i] += c.dv[0] + c.dw[1] * rz - c.dw[2] * ry; vel[i + 1] += c.dv[1] + c.dw[2] * rx - c.dw[0] * rz; vel[i + 2] += c.dv[2] + c.dw[0] * ry - c.dw[1] * rx;
                }
                // the state handed out shows it at once, also from a frame that runs no tick (a display faster than the physics)
                for (let i = 0; i < 3; i++) { e.cur[B.VEL + i] += c.dv[i]; e.prev[B.VEL + i] += c.dv[i]; e.cur[B.ANG + i] += c.dw[i]; e.prev[B.ANG + i] += c.dw[i]; }
                return null;
            }
            return null;
        }

        // Everything the host shows of a vehicle, into its block.
        write(e, o) {
            const v = e.v, b = v.body;
            o[B.ID] = e.id; o[B.SPEED] = v.speed; o[B.FWD] = v.forwardSpeed; o[B.RPM] = v.rpm; o[B.GEAR] = v.gear; o[B.DAMAGE] = v.damage; o[B.SKID] = v.skid;
            o[B.IMPACT] = e.impact; o[B.IPOS] = e.ipos[0]; o[B.IPOS + 1] = e.ipos[1]; o[B.IPOS + 2] = e.ipos[2];
            o[B.LOAD] = v.load; o[B.BROKE] = e.broke; o[B.PLASTIC] = b.plastic; o[B.BROKEN] = b.brokenCount; o[B.SCRAPE] = e.scrape; o[B.BENT] = v.bentCount();
            for (let i = 0; i < 6; i++) o[B.AABB + i] = b.aabb[i];
            o[B.AV] = b.avx; o[B.AV + 1] = b.avy; o[B.AV + 2] = b.avz;
            for (let i = 0; i < 3; i++) { o[B.POS + i] = v.framePos[i]; o[B.VEL + i] = v.vel[i]; o[B.ANG + i] = v.angVel[i]; }
            for (let i = 0; i < 4; i++) o[B.QUAT + i] = v.frameQuat[i];
            o[B.NW] = v.nw; o[B.NCAGE] = v.meta.nCage; o[B.NPARTS] = v.meta.parts.length; o[B.STEER] = v.steerAngle; o[B.REDLINE] = v.params.redline;
            const ws = v.wheelState, ps = v.partState, cl = v.cageLocal;
            for (let i = 0; i < ws.length; i++) o[B.WHEELS + i] = ws[i];
            for (let i = 0; i < ps.length; i++) o[B.PARTS + i] = ps[i];
            for (let i = 0; i < cl.length; i++) o[B.CAGE + i] = cl[i];
        }

        // Advance by dt seconds of game time (whole ticks; the rest is kept), then report.
        frame(m) {
            const out = [];
            if (m.cmds) for (let i = 0; i < m.cmds.length; i++) { const r = this.command(m.cmds[i]); if (r) out.push(r); }
            const w = this.world, list = this.list;
            const t0 = this.now();
            w.acc += m.dt;
            let n = 0;
            // up to a fifth of a second of game time per message (the game's own longest frame), and no
            // longer than 150 ms of this thread's time: beyond either the cars run in slow motion
            const cap = m.maxTicks || 24;
            for (let i = 0; i < list.length; i++) { list[i].impact = 0; list[i].broke = 0; list[i].scrape = 0; }
            let late = false;
            while (w.acc >= this.tick - 1e-12 && n < cap) {
                if (n >= 6 && !m.maxTicks && this.now() - t0 > 150) { late = true; break; }
                w.tick(); w.acc -= this.tick; n++;
                for (let i = 0; i < list.length; i++) {
                    const e = list[i], v = e.v;
                    if (v.impact > e.impact) { e.impact = v.impact; e.ipos[0] = v.impactPos[0]; e.ipos[1] = v.impactPos[1]; e.ipos[2] = v.impactPos[2]; }
                    e.broke += v.brokeThisTick;
                    if (v.scrape > e.scrape) e.scrape = v.scrape;
                    const s = e.prev; e.prev = e.cur; e.cur = s;
                    this.write(e, e.cur);
                }
            }
            if ((n >= cap || late) && w.acc > this.tick) w.acc = 0;        // cannot keep up: slow motion, not a spiral
            const ms = this.now() - t0;
            if (n > 0 && list.length > 0) {
                const us = ms * 1000 / (n * w.substeps * list.length);
                this.usPerSubstep = this.usPerSubstep ? this.usPerSubstep * 0.9 + us * 0.1 : us;
                this.load = this.load * 0.9 + 0.1 * (ms / 1000) / (n * this.tick);
            }
            this.ticks += n;
            // kinds being built ahead: a little of it per frame, so the bodies in play keep their ticks
            // (a worker also works on them between the frames, see workerSource())
            const made = this.work(this.prepareMs);
            for (let i = 0; i < made.length; i++) out.push(made[i]);
            // damage that changed, for the host to keep (at most four times a second per body)
            for (let i = 0; i < list.length; i++) {
                const e = list[i], b = e.v.body;
                const key = b.plastic + b.brokenCount * 1e9;
                if (key !== e.snapKey && w.time - e.snapAt > 0.25) { e.snapKey = key; e.snapAt = w.time; out.push({ type: 'saved', id: e.id, saved: e.v.saveDamage() }); }
            }
            if (m.hash) out.push({ type: 'hash', value: list.map((e) => e.v.body.hash()).join('') });
            // the slab
            const need = HEAD + list.length * 2 * B.STRIDE;
            let slab = this.slab, shared = !!this.ctrl;
            if (!shared) slab = m.slab && m.slab.length >= need ? m.slab : new Float64Array(HEAD + this.maxBodies * 2 * B.STRIDE);
            if (shared) Atomics.add(this.ctrl, 0, 1);
            slab[0] = list.length; slab[1] = w.time; slab[2] = this.tick; slab[3] = this.usPerSubstep; slab[4] = this.ticks; slab[5] = this.load; slab[6] = w.acc;
            slab[7] = m.seq || 0;        // which of the host's frames this state answers (it holds every command sent up to that one)
            for (let i = 0; i < list.length; i++) {
                slab.set(list[i].prev, HEAD + i * 2 * B.STRIDE);
                slab.set(list[i].cur, HEAD + (i * 2 + 1) * B.STRIDE);
            }
            if (shared) Atomics.add(this.ctrl, 0, 1);
            return { type: 'state', seq: ++this.seq, slab: shared ? null : slab, out };
        }

        // Up to ms milliseconds on the kinds of vehicle being built ahead; returns a 'prepared' reply for each one
        // finished (ticks: how many settling ticks it took, most: the most of them done in one go, which is how
        // long the bodies in play had to wait at worst).
        work(ms) {
            const out = [], t0 = this.now();
            let run = 0;
            while (this.jobs.length) {
                const j = this.jobs[0], done = j.job.step(2);
                j.ticks += 2; run += 2;
                if (run > j.most) j.most = run;
                if (done) { this.jobs.shift(); out.push({ type: 'prepared', key: j.key, ticks: j.ticks, most: j.most }); run = 0; }
                if (this.now() - t0 >= ms) break;
            }
            return out;
        }

        share(sab, ctrl) { this.slab = new Float64Array(sab); this.ctrl = new Int32Array(ctrl); }
    }

    return { Sim, B, HEAD };
}

const simLib = softbodySim(SOFT, SOFTVEHICLE);
const B = simLib.B, HEAD = simLib.HEAD;

// The text of the worker: the three libraries and a few lines that feed messages to a Sim.
export function workerSource() {
    return [
        '"use strict";',
        `const core = (${softbodyCore.toString()})();`,
        `const lib = (${softbodyVehicleLib.toString()})(core);`,
        `const simLib = (${softbodySim.toString()})(core, lib);`,
        'let sim = null, timer = 0;',
        // between the frames: the kinds of vehicle being built ahead, 6 ms at a time so that a frame never waits long
        'function pump() {',
        '    timer = 0;',
        '    try {',
        '        const made = sim.work(6);',
        '        for (let i = 0; i < made.length; i++) self.postMessage(made[i]);',
        '        if (sim.jobs.length) timer = setTimeout(pump, 0);',
        '    } catch (err) { self.postMessage({ type: "error", message: String(err && err.stack || err) }); }',
        '}',
        'self.onmessage = function (e) {',
        '    const m = e.data;',
        '    if (m.type === "init") { sim = new simLib.Sim(m.options); if (m.sab) sim.share(m.sab, m.ctrl); self.postMessage({ type: "ready" }); return; }',
        '    try {',
        '        const r = sim.frame(m);',
        '        self.postMessage(r, r.slab ? [r.slab.buffer] : []);',
        '        if (sim.jobs.length && !timer) timer = setTimeout(pump, 0);',
        '    } catch (err) { self.postMessage({ type: "error", message: String(err && err.stack || err) }); }',
        '};',
    ].join('\n');
}

// ---------------------------------------------------------------------- host side
const CAPS = { verylow: 2, low: 2, medium: 4, high: 6, ultra: 10 };
const GRID = SOFT.GRID;

export class SoftbodyHost {
    // o: { quality, env: { height(x, z, y), statics(x, z, r, out, max), grip(x, z) }, worker (false: main thread),
    //      shared (false: never a SharedArrayBuffer), makeWorker(source) (tests), onError(message) }
    constructor(o) {
        o = o || {};
        this.env = o.env || { height: () => 0 };
        this.quality = o.quality || 'high';
        this.cap = o.cap || CAPS[this.quality] || CAPS.high;
        this.handles = [];
        this.nextId = 1;
        this.time = 0;
        this.tick = 1 / 120;
        // (settled, settledMost: the settling ticks of the last kind built ahead, and the most done in one go so far)
        this.stats = { usPerSubstep: 0, ticks: 0, load: 0, simTime: 0, dropped: 0, settled: 0, settledMost: 0 };
        this.mode = 'main';
        this.shared = false;
        this.cmds = [];
        this.prepared = new Map();       // kinds of vehicle the simulation has been asked to build ahead: key -> ready
        this.pending = 0;
        this.sent = 0;               // frames issued to the simulation
        this.acked = 0;              // the last of them whose state has come back
        this.waiters = [];
        this.hashWaiters = [];
        this.spare = null;
        this.sim = null;
        this.worker = null;
        this.mainSlab = null;
        this.simAcc = 0;
        this.onError = o.onError || null;
        this._patch = new Float64Array(4);
        const options = { substeps: 16, maxBodies: Math.max(this.cap, 4) + 2 };
        if (o.worker !== false) {
            try {
                const source = workerSource();
                if (o.makeWorker) this.worker = o.makeWorker(source);
                else if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
                    this.blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
                    this.worker = new Worker(this.blobUrl);
                }
            } catch (e) { this.worker = null; }
        }
        if (this.worker) {
            this.mode = 'worker';
            const init = { type: 'init', options };
            const iso = typeof crossOriginIsolated === 'undefined' ? typeof SharedArrayBuffer !== 'undefined' : crossOriginIsolated;
            if (o.shared !== false && typeof SharedArrayBuffer !== 'undefined' && iso) {
                try {
                    this.sab = new SharedArrayBuffer((HEAD + options.maxBodies * 2 * B.STRIDE) * 8);
                    this.ctrlBuf = new SharedArrayBuffer(8);
                    this.slab = new Float64Array(this.sab); this.ctrl = new Int32Array(this.ctrlBuf);
                    this.copy = new Float64Array(this.slab.length);
                    init.sab = this.sab; init.ctrl = this.ctrlBuf;
                    this.shared = true;
                } catch (e) { this.shared = false; }
            }
            this.worker.onmessage = (e) => this._message(e.data);
            this.worker.onerror = (e) => this._fail(e && e.message ? e.message : 'worker error');
            this.worker.postMessage(init);
        } else {
            this.sim = new simLib.Sim(Object.assign({ env: this.env, prepareMs: 1 }, options));
        }
    }

    get count() { return this.handles.length; }
    get full() { return this.handles.length >= this.cap; }

    setQuality(q) { this.quality = q; this.cap = CAPS[q] || CAPS.high; }

    // Have the simulation build a kind of vehicle before the first one of it is promoted. Building one takes about
    // a tenth of a second (it is let down onto its springs), and done inside promote() that is a tenth of a second
    // in which no soft body moves. Call this with a key of your own for the parameters (the same key, the same
    // parameters) until it returns true, then promote. promote() without it still works, with the pause.
    prepare(key, params) {
        const state = this.prepared.get(key);
        if (state === undefined) {
            this.prepared.set(key, false);
            this._cmd({ type: 'prepare', key, params });
        }
        return this.prepared.get(key) === true;
    }

    // Make a soft body of a vehicle that was on the game's cheap model.
    //   o: { params (vehicleParams() or paramsFromSpec()), pos [x, y, z] of the vehicle's origin (on the ground, between
    //        the axles), quat [x, y, z, w] or yaw, vel, angVel, damage (what demote() gave), baseDamage, priority, lift }
    // Returns a handle, or null when the cap is reached (demote something first).
    promote(o) {
        if (this.handles.length >= this.cap) return null;
        const id = this.nextId++;
        const quat = o.quat || [0, Math.sin((o.yaw || 0) / 2), 0, Math.cos((o.yaw || 0) / 2)];
        const h = {
            id, params: o.params, priority: o.priority || 0, ready: false, user: o.user || null,
            pos: Float64Array.from(o.pos), quat: Float64Array.from(quat), vel: new Float64Array(o.vel || [0, 0, 0]), angVel: new Float64Array(o.angVel || [0, 0, 0]),
            prev: new Float64Array(B.STRIDE), cur: new Float64Array(B.STRIDE),
            cage: null, cageRest: null, dims: null, wheels: null, parts: null, partNames: [], nw: 0, wheelRadius: [], wheelLeft: [], wheelFront: [],
            speed: 0, forwardSpeed: 0, rpm: 0, gear: 1, damage: 0, skid: 0, impact: 0, impactPos: [0, 0, 0], scrape: 0, load: 0, broke: 0, plastic: 0, broken: 0, bent: 0, steer: 0, redline: o.params.redline,
            saved: o.damage || null, controls: new Float64Array(4), sentControls: new Float64Array([-9, 0, 0, 0]),
            px0: 0, pz0: 0, pcs: 0, patched: false, mass: o.params.mass, nodes: 0, beams: 0, poseSeq: 0,
        };
        // where it is until the first tick comes back (not the origin: the game reads this at once)
        for (let i = 0; i < 3; i++) { h.cur[B.POS + i] = o.pos[i]; h.cur[B.VEL + i] = h.vel[i]; h.cur[B.ANG + i] = h.angVel[i]; }
        for (let i = 0; i < 4; i++) h.cur[B.QUAT + i] = quat[i];
        h.prev.set(h.cur);
        this.handles.push(h);
        const cmd = { type: 'create', id, params: o.params, pos: Array.from(o.pos), quat: Array.from(quat), vel: o.vel || [0, 0, 0], angVel: o.angVel || [0, 0, 0], damage: o.damage || null, baseDamage: o.baseDamage || 0, lift: o.lift };
        if (this.sim) this._reply(this.sim.command(cmd));
        else {
            this.cmds.push(cmd);
            // the ground under it has to be there before the first tick
            h.cur[B.AABB] = o.pos[0] - 6; h.cur[B.AABB + 3] = o.pos[0] + 6; h.cur[B.AABB + 2] = o.pos[2] - 6; h.cur[B.AABB + 5] = o.pos[2] + 6; h.cur[B.AABB + 1] = o.pos[1];
            if (o.vel) { h.cur[B.AV] = o.vel[0]; h.cur[B.AV + 2] = o.vel[2]; }
            this._sendPatch(h);
        }
        return h;
    }

    // Take a soft body back out. Returns { pos, quat, vel, angVel, rpm, gear, damage (to keep and pass to promote()),
    // damageLevel 0..1, cage (its dented shape, for the mesh) }: the rigid state as of the last tick.
    demote(h) {
        const i = this.handles.indexOf(h);
        if (i < 0) return null;
        this.handles.splice(i, 1);
        this.sample(h, 1);
        const out = {
            pos: Array.from(h.pos), quat: Array.from(h.quat), vel: Array.from(h.vel), angVel: Array.from(h.angVel), rpm: h.rpm, gear: h.gear,
            damage: h.saved, damageLevel: h.damage, cage: h.cage ? Float32Array.from(h.cage) : null,
        };
        if (this.sim) { const r = this.sim.command({ type: 'remove', id: h.id }); if (r) out.damage = r.saved; } else this.cmds.push({ type: 'remove', id: h.id });
        return out;
    }

    setControls(h, c) { h.controls[0] = c.throttle || 0; h.controls[1] = c.brake || 0; h.controls[2] = c.steer || 0; h.controls[3] = c.handbrake || 0; }
    burstTyre(h, wheel) { this._cmd({ type: 'burst', id: h.id, wheel }); }
    // A push at a point (a bullet, a rigid car's bump): impulse in newton seconds spread over the nodes within r.
    impulse(h, x, y, z, jx, jy, jz, r) { this._cmd({ type: 'impulse', id: h.id, x, y, z, jx, jy, jz, r: r || 0.6 }); }
    // A rigid change of velocity and spin (what the game's own car-to-car contact did to it). at (optional): where
    // the game had the body's origin when it gave the push; a body that has got further into the push than that
    // by the time the command arrives is put back to there, along the push. Returns the number of the frame
    // whose state will show it: until host.acked has reached that number, handle.cur does not have it yet.
    kick(h, dv, dw, at) { this._cmd({ type: 'kick', id: h.id, dv, dw: dw || [0, 0, 0], at: at || null }); return this.sent + 1; }
    // Put a soft body somewhere else (a reset onto the road, the garage). The host's own copy of its state moves at
    // once, so that whoever reads the handle next (the game's step, a demotion in the same frame, the ground patch)
    // sees the new place; states the simulation made before it knew are not taken (see _state).
    setPose(h, pos, quat, vel, angVel) {
        vel = vel || [0, 0, 0]; angVel = angVel || [0, 0, 0];
        this._cmd({ type: 'pose', id: h.id, pos, quat, vel, angVel });
        const c = h.cur;
        for (let i = 0; i < 3; i++) { c[B.POS + i] = pos[i]; c[B.VEL + i] = vel[i]; c[B.ANG + i] = angVel[i]; c[B.AV + i] = vel[i]; }
        for (let i = 0; i < 4; i++) c[B.QUAT + i] = quat[i];
        c[B.AABB] = pos[0] - 6; c[B.AABB + 3] = pos[0] + 6; c[B.AABB + 2] = pos[2] - 6; c[B.AABB + 5] = pos[2] + 6; c[B.AABB + 1] = pos[1]; c[B.AABB + 4] = pos[1] + 3;
        c[B.SPEED] = Math.hypot(vel[0], vel[1], vel[2]);
        h.prev.set(c);
        h.speed = c[B.SPEED];
        h.patched = false;
        h.poseSeq = this.sim ? 0 : this.sent + 1;       // the frame that carries the command
    }

    _cmd(c) { if (this.sim) this._reply(this.sim.command(c)); else this.cmds.push(c); }

    // Once per frame with the frame's time step. Steps the soft bodies (or asks the worker to).
    update(dt) {
        this.time += dt;
        this.dtAvg = (this.dtAvg || dt) * 0.8 + Math.min(0.25, dt) * 0.2;     // (PERF r12: the recent frame length, for _sendPatch)
        const cmds = this.cmds;
        for (let i = 0; i < this.handles.length; i++) {
            const h = this.handles[i], c = h.controls, s = h.sentControls;
            if (c[0] !== s[0] || c[1] !== s[1] || c[2] !== s[2] || c[3] !== s[3]) {
                s.set(c);
                const cmd = { type: 'controls', id: h.id, c: [c[0], c[1], c[2], c[3]] };
                if (this.sim) this.sim.command(cmd); else cmds.push(cmd);
            }
        }
        if (this.sim) {
            const r = this.sim.frame({ dt, slab: this.mainSlab, seq: ++this.sent });
            this.mainSlab = r.slab;
            this._state(r.slab);
            for (let i = 0; i < r.out.length; i++) this._reply(r.out[i]);
            return;
        }
        // worker: do not pile frames up behind a worker that is busy
        // (the time of a frame that is not sent is added to the next one that is)
        if (this.pending > 3) { this.stats.dropped++; this.owed = Math.min(0.2, (this.owed || 0) + dt); return; }
        if (this.owed) { dt += this.owed; this.owed = 0; }
        for (let i = 0; i < this.handles.length; i++) this._sendPatch(this.handles[i]);
        const m = { type: 'frame', seq: ++this.sent, dt, cmds: cmds.slice(), slab: this.spare, hash: this.hashWaiters.length > 0 && !this.hashAsked };
        if (m.hash) this.hashAsked = true;
        cmds.length = 0;
        this.pending++;
        if (this.spare) { const s = this.spare; this.spare = null; this.worker.postMessage(m, [s.buffer]); } else this.worker.postMessage(m);
        if (this.shared) this._readShared();
    }

    // The ground and the static things under a body, sent to the worker when it nears the edge of what it has.
    _sendPatch(h) {
        const a = h.cur, sp = Math.hypot(a[B.AV], a[B.AV + 2]);
        // PERF r12: how long a patch takes to reach the body: the frames still in the worker and the one being
        // sent, at the recent frame length. With long frames (a slow machine, a hitch) a patch asked for at the
        // old margin arrived after the body had driven off its edge (and onto a flat copy of the edge's height).
        const lag = Math.min(0.6, (this.pending + 1.5) * (this.dtAvg || 1 / 60));
        if (h.patched) {
            const m = 2 + sp * Math.max(0.12, lag), g1 = h.pcs * (GRID - 1);       // earlier than the body itself would ask: the answer takes a frame or two
            if (!(a[B.AABB] < h.px0 + m || a[B.AABB + 3] > h.px0 + g1 - m || a[B.AABB + 2] < h.pz0 + m || a[B.AABB + 5] > h.pz0 + g1 - m)) return;
        }
        const lead = Math.max(0.25, lag);
        const cx = (a[B.AABB] + a[B.AABB + 3]) / 2 + a[B.AV] * lead, cz = (a[B.AABB + 2] + a[B.AABB + 5]) / 2 + a[B.AV + 2] * lead;
        const half = Math.max(a[B.AABB + 3] - a[B.AABB], a[B.AABB + 5] - a[B.AABB + 2]) / 2 + 5 + sp * Math.max(0.35, lag * 1.6);
        // (PERF r12: on the world's lattice, so that the next patch samples the same points: softbody.js alignPatch)
        const al = SOFT.alignPatch(cx, cz, half, h.patched ? h.pcs : 0, this._align || (this._align = new Float64Array(3)));
        const x0 = al[0], z0 = al[1], cs = al[2], yRef = a[B.AABB + 1] + 1;
        const heights = new Float32Array(GRID * GRID);
        for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) heights[j * GRID + i] = this.env.height(x0 + i * cs, z0 + j * cs, yRef);
        const statics = new Float64Array(SOFT.MAX_STATICS * SOFT.S_STRIDE);
        const ns = this.env.statics ? Math.min(SOFT.MAX_STATICS, this.env.statics(cx, cz, half, statics, SOFT.MAX_STATICS)) : 0;
        h.px0 = x0; h.pz0 = z0; h.pcs = cs; h.patched = true;
        this.cmds.push({ type: 'env', id: h.id, x0, z0, cs, heights, statics: statics.subarray(0, ns * SOFT.S_STRIDE), ns, grip: this.env.grip ? this.env.grip(cx, cz) : 1 });
    }

    _message(m) {
        if (m.type === 'ready') return;
        if (m.type === 'error') { this._fail(m.message); return; }
        if (m.type === 'prepared') { this._reply(m); return; }
        if (m.type === 'state') {
            this.pending--;
            if (m.slab) { this._state(m.slab); this.spare = m.slab; } else this._readShared();
            for (let i = 0; i < m.out.length; i++) this._reply(m.out[i]);
            if (this.pending === 0) { const w = this.waiters; this.waiters = []; for (const f of w) f(); }
        }
    }

    _readShared() {
        // a sequence lock: take the slab only if the worker was not writing while we copied
        for (let tries = 0; tries < 3; tries++) {
            const s0 = Atomics.load(this.ctrl, 0);
            if (s0 & 1) continue;
            this.copy.set(this.slab);
            if (Atomics.load(this.ctrl, 0) === s0) { if (s0 !== this.lastSeq) { this.lastSeq = s0; this._state(this.copy); } return; }
        }
    }

    _state(slab) {
        const n = slab[0];
        this.stats.simTime = slab[1]; this.tick = slab[2]; this.stats.usPerSubstep = slab[3]; this.stats.ticks = slab[4]; this.stats.load = slab[5];
        this.simAcc = slab[6];
        const seq = slab[7];
        if (seq > this.acked) this.acked = seq;
        for (let i = 0; i < n; i++) {
            const o = HEAD + i * 2 * B.STRIDE, id = slab[o + B.STRIDE + B.ID];
            const h = this._find(id);
            if (!h) continue;
            if (h.poseSeq > seq) continue;          // made before the body was put where it is now
            for (let k = 0; k < B.STRIDE; k++) { h.prev[k] = slab[o + k]; h.cur[k] = slab[o + B.STRIDE + k]; }
            const c = h.cur;
            h.speed = c[B.SPEED]; h.forwardSpeed = c[B.FWD]; h.rpm = c[B.RPM]; h.gear = c[B.GEAR]; h.damage = c[B.DAMAGE]; h.skid = c[B.SKID]; h.load = c[B.LOAD];
            h.plastic = c[B.PLASTIC]; h.broken = c[B.BROKEN]; h.steer = c[B.STEER]; h.bent = c[B.BENT];
            if (c[B.IMPACT] > h.impact) { h.impact = c[B.IMPACT]; h.impactPos[0] = c[B.IPOS]; h.impactPos[1] = c[B.IPOS + 1]; h.impactPos[2] = c[B.IPOS + 2]; }
            h.broke += c[B.BROKE];
            if (c[B.SCRAPE] > h.scrape) h.scrape = c[B.SCRAPE];
        }
    }

    _find(id) { for (let i = 0; i < this.handles.length; i++) if (this.handles[i].id === id) return this.handles[i]; return null; }

    _reply(r) {
        if (!r) return;
        if (r.type === 'created') {
            const h = this._find(r.id);
            if (!h) return;
            h.dims = r.dims; h.cageRest = r.cageRest; h.cage = Float32Array.from(r.cageRest); h.partNames = r.parts; h.nw = r.nw;
            h.wheelRadius = r.wheelRadius; h.wheelLeft = r.wheelLeft; h.wheelFront = r.wheelFront; h.originY = r.originY; h.mass = r.mass; h.nodes = r.nodes; h.beams = r.beams;
            h.wheels = new Float32Array(r.nw * SOFTVEHICLE.WS); h.parts = new Float32Array(r.parts.length * SOFTVEHICLE.PS);
            if (this.sim) { h.prev.set(r.block); h.cur.set(r.block); } else if (h.cur[B.ID] !== h.id) {
                // from a worker the state of the same frame has usually been read just now and is newer than the
                // block; if it has not, take the block, at the place the host has for the body
                const place = h.cur.slice(B.AABB, B.ANG + 3);
                h.cur.set(r.block); h.cur.set(place, B.AABB); h.prev.set(h.cur);
            }
            h.ready = true;
        } else if (r.type === 'prepared') { this.prepared.set(r.key, true); this.stats.settled = r.ticks; this.stats.settledMost = Math.max(this.stats.settledMost, r.most); } else if (r.type === 'saved') { const h = this._find(r.id); if (h) h.saved = r.saved; } else if (r.type === 'hash') {
            this.hashAsked = false;
            const w = this.hashWaiters; this.hashWaiters = [];
            for (const f of w) f(r.value);
        }
    }

    _fail(message) {
        // the worker died: carry on on the main thread with what the handles last knew
        if (this.onError) this.onError(message);
        if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone already */ } }
        this.worker = null; this.mode = 'main'; this.shared = false; this.pending = 0; this.acked = this.sent;
        this.sim = new simLib.Sim({ env: this.env, substeps: 16, maxBodies: Math.max(this.cap, 4) + 2, prepareMs: 1 });
        this.cmds.length = 0;
        this.prepared.clear();           // (what the worker had built is gone with it)
        for (const h of this.handles) {
            this.sample(h, 1);
            this._reply(this.sim.command({ type: 'create', id: h.id, params: h.params, pos: Array.from(h.pos), quat: Array.from(h.quat), vel: Array.from(h.vel), angVel: Array.from(h.angVel), damage: h.saved, lift: false }));
            h.sentControls[0] = -9; h.poseSeq = 0;
        }
    }

    // Where a vehicle is at the moment being drawn: between its last two ticks. Fills h.pos, h.quat, h.vel, h.angVel,
    // h.cage (cage node positions in the vehicle's frame), h.wheels and h.parts, and returns h. alpha: 0..1, or leave
    // it out for the host's own clock.
    sample(h, alpha) {
        let a = alpha;
        if (a === undefined) a = Math.max(0, Math.min(1, (this.simAcc || 0) / this.tick));
        const p = h.prev, c = h.cur, b = 1 - a;
        for (let i = 0; i < 3; i++) { h.pos[i] = p[B.POS + i] * b + c[B.POS + i] * a; h.vel[i] = c[B.VEL + i]; h.angVel[i] = c[B.ANG + i]; }
        nlerp(p, B.QUAT, c, B.QUAT, a, h.quat, 0);
        if (!h.ready) return h;
        const cage = h.cage, wh = h.wheels, pt = h.parts, WS = SOFTVEHICLE.WS, PS = SOFTVEHICLE.PS;
        for (let i = 0; i < cage.length; i++) cage[i] = p[B.CAGE + i] * b + c[B.CAGE + i] * a;
        for (let w = 0; w < h.nw; w++) {
            const o = B.WHEELS + w * WS, q = w * WS;
            for (let k = 0; k < 8; k++) wh[q + k] = p[o + k] * b + c[o + k] * a;      // hub, axle, steer, spin angle
            for (let k = 8; k < WS; k++) wh[q + k] = c[o + k];                         // rate, slip, load, skid, state
        }
        for (let n = 0; n < h.partNames.length; n++) {
            const o = B.PARTS + n * PS, q = n * PS;
            pt[q] = c[o];
            for (let k = 1; k < 4; k++) pt[q + k] = p[o + k] * b + c[o + k] * a;
            nlerp(p, o + 4, c, o + 4, a, pt, q + 4);
        }
        return h;
    }

    // What happened to a vehicle since this was last asked: { impact (m/s, hardest contact), pos, broke (beams),
    // scrape (m/s, fastest sliding along a wall or a post) }.
    events(h) {
        const e = { impact: h.impact, pos: h.impactPos.slice(), broke: h.broke, scrape: h.scrape };
        h.impact = 0; h.broke = 0; h.scrape = 0;
        return e;
    }

    // Tests: wait until the worker has answered everything sent so far.
    idle() { return this.pending === 0 ? Promise.resolve() : new Promise((res) => this.waiters.push(res)); }
    // Tests: the state hash of all bodies.
    hash() {
        if (this.sim) return Promise.resolve(this.sim.list.map((e) => e.v.body.hash()).join(''));
        return new Promise((res) => { this.hashWaiters.push(res); this.update(0); });
    }

    dispose() {
        if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone already */ } }
        if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
        this.worker = null; this.sim = null; this.handles.length = 0;
    }
}
SoftbodyHost.CAPS = CAPS;
SoftbodyHost.BLOCK = B;

function nlerp(p, po, c, co, a, out, oo) {
    let x0 = p[po], y0 = p[po + 1], z0 = p[po + 2], w0 = p[po + 3];
    const x1 = c[co], y1 = c[co + 1], z1 = c[co + 2], w1 = c[co + 3];
    if (x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0) { x0 = -x0; y0 = -y0; z0 = -z0; w0 = -w0; }
    const b = 1 - a;
    const x = x0 * b + x1 * a, y = y0 * b + y1 * a, z = z0 * b + z1 * a, w = w0 * b + w1 * a;
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    out[oo] = x * l; out[oo + 1] = y * l; out[oo + 2] = z * l; out[oo + 3] = w * l;
}
