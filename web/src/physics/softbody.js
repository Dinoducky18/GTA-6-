// Soft-body solver: point-mass nodes joined by beams (springs with damping, yield and
// break), stepped with semi-implicit Euler at a fixed small sub-step. No dependencies,
// typed arrays only, nothing allocated while stepping. Deterministic: the same inputs
// give the same bytes.
//
// Everything lives inside ONE function, softbodyCore(), so that its source text can be
// handed to a Web Worker made from a Blob URL (see softbody_worker.js). The module
// exports the result of calling it once.
//
// Stability (the limit this file enforces). For one damped oscillator stepped with
//     v += h (-w2 x - d v);  x += h v
// the step matrix has trace 2 - h2 w2 - h d and determinant 1 - h d, and the Jury
// conditions give   h2 w2 + 2 h d < 4.   For a node i of mass m_i with beams of
// stiffness k_ij and damping c_ij, Gershgorin's circles bound the largest eigenvalue of
// M^-1 K by 2 sum_j k_ij / m_i (and of M^-1 C likewise), so the solver requires
//     sum_j ( k_ij h2 + 2 h c_ij )  <=  2 SAFETY m_i          for every node i
// with SAFETY = 0.7. BodyBuilder.build() gives every "relative" beam an equal share of
// what its two nodes can carry (times a factor <= 1) and scales down any absolute
// stiffness (springs, tyres) that would break the rule; body.stability says what it did.

export function softbodyCore() {
    'use strict';

    const T_NORMAL = 0;      // spring both ways
    const T_BOUNDED = 1;     // spring both ways plus hard stops at a shortest and longest length (bump stops)
    const T_SUPPORT = 2;     // pushes only (resists getting shorter than its rest length)
    const T_ROPE = 3;        // pulls only

    const S_BOX = 0, S_CYL = 1, S_TRI = 2;   // static primitives, S_STRIDE numbers each
    const S_STRIDE = 10;
    const MAX_STATICS = 64;
    const GRID = 24;         // the ground patch under a body is GRID x GRID heights
    // PERF r12 (the wobble at 150 km/h): the patch's points are put on a lattice fixed in the world, with a
    // spacing that only changes in steps of PATCH_STEP m (and not for a small change of speed), so that two
    // patches one after the other sample the ground at the same points. Before, every new patch (several a
    // second at speed, ~1.9 m between points at 150 km/h) sampled a rough surface at new points: the ground
    // under the wheels jumped by up to 10 cm each time and the car weaved, the worse the longer the frames.
    const PATCH_STEP = 0.25;
    function alignPatch(cx, cz, half, prevCs, out) {
        let cs = Math.ceil((2 * half / (GRID - 2)) / PATCH_STEP) * PATCH_STEP;      // (one cell spare: the corner is floored)
        if (prevCs > 0 && prevCs >= cs && prevCs <= cs * 1.6) cs = prevCs;            // (hysteresis: keep the lattice)
        out[0] = Math.floor((cx - half) / cs) * cs;
        out[1] = Math.floor((cz - half) / cs) * cs;
        out[2] = cs;
        return out;
    }
    const SAFETY = 0.7;
    const BETA = 1.5e-4;     // structural damping: c = BETA * k (seconds)
    const NODE_RADIUS = 0.04;
    const TRI_DEPTH = 0.3;   // a node up to this far behind a triangle is pushed back out
    const MAX_PUSH = 0.004;  // metres per sub-step a contact may move a node back outside

    // Largest sum of beam stiffness a node of mass m may carry at sub-step h when every
    // beam is damped with c = BETA k.
    function stiffnessLimit(m, h) { return 2 * SAFETY * m / (h * h + 2 * h * BETA); }

    // ------------------------------------------------------------------ builder
    class BodyBuilder {
        constructor() {
            this.nodes = [];
            this.beams = [];
            this.tris = [];
            this.edges = [];
            this.couplers = [];
            this.groups = [];
            this.keys = new Set();
        }

        group(name) {
            let i = this.groups.indexOf(name);
            if (i < 0) { i = this.groups.length; this.groups.push(name); }
            return i;
        }

        // o: { fric }
        node(x, y, z, m, o) {
            this.nodes.push({ x, y, z, m, fric: o && o.fric !== undefined ? o.fric : 0.55, extraK: 0, extraC: 0 });
            return this.nodes.length - 1;
        }

        has(a, b) { return this.keys.has(a < b ? a * 65536 + b : b * 65536 + a); }

        // o: { f | k, c, type, group, yieldStrain | yieldForce, breakStrain | breakForce | breakStretch (metres),
        //      breakStrainC | breakForceC | breakStretchC (the same in compression), minRatio, lmin, lmax, limK, rest, kMax }
        // f is a share (0..1] of the stiffness the stability rule allows; k is newtons per metre.
        beam(a, b, o) {
            if (a === b) throw new Error('beam with one node');
            const key = a < b ? a * 65536 + b : b * 65536 + a;
            if (this.keys.has(key) && !(o && o.dup)) return -1;
            this.keys.add(key);
            this.beams.push(Object.assign({ a, b, f: 1, type: T_NORMAL, group: 'body' }, o));
            return this.beams.length - 1;
        }

        tri(a, b, c) { this.tris.push(a, b, c); }
        edge(a, b) { this.edges.push(a, b); }
        // Beam i longer than beam j by s metres pulls i shorter and j longer with k*s (an anti-roll bar).
        coupler(i, j, k) { this.couplers.push({ i, j, k }); }

        build(h) {
            const n = this.nodes.length, nb = this.beams.length;
            const body = new SoftBody(n, nb, this.tris.length / 3, this.edges.length / 2, this.couplers.length, this.groups.slice());
            body.h = h;
            for (let i = 0; i < n; i++) {
                const p = this.nodes[i];
                body.pos[i * 3] = body.rest[i * 3] = p.x;
                body.pos[i * 3 + 1] = body.rest[i * 3 + 1] = p.y;
                body.pos[i * 3 + 2] = body.rest[i * 3 + 2] = p.z;
                body.mass[i] = p.m;
                body.invM[i] = p.m > 0 ? 1 / p.m : 0;
                body.fric[i] = p.fric;
            }
            // ---- stiffness from the stability rule
            const budget = new Float64Array(n), use = new Float64Array(n), cnt = new Int32Array(n);
            const unit = h * h + 2 * h * BETA;
            for (let i = 0; i < n; i++) {
                const p = this.nodes[i];
                budget[i] = p.m > 0 ? 2 * SAFETY * p.m : Infinity;
                use[i] = p.extraK * h * h + 2 * h * p.extraC;
            }
            const coupK = new Float64Array(nb);
            for (const c of this.couplers) { coupK[c.i] += c.k; coupK[c.j] += c.k; }
            const cons = (k, c, limK, ck) => (k + limK + ck) * h * h + 2 * h * c;
            for (let i = 0; i < nb; i++) {
                const b = this.beams[i];
                if (b.k === undefined) { cnt[b.a]++; cnt[b.b]++; continue; }
                if (b.c === undefined) b.c = BETA * b.k;
                const u = cons(b.k, b.c, b.limK || 0, coupK[i]);
                use[b.a] += u; use[b.b] += u;
            }
            // how much of a node's allowance its springs, dampers and tyres take before the structure
            let absShare = 0;
            for (let i = 0; i < n; i++) if (budget[i] < Infinity && use[i] / budget[i] > absShare) absShare = use[i] / budget[i];
            for (let i = 0; i < nb; i++) {
                const b = this.beams[i];
                if (b.k !== undefined) { b.abs = true; continue; }
                const ka = b.f * Math.max(0, budget[b.a] - use[b.a]) / (cnt[b.a] * unit);
                const kb = b.f * Math.max(0, budget[b.b] - use[b.b]) / (cnt[b.b] * unit);
                let k = Math.min(ka, kb);
                if (b.kMax !== undefined && k > b.kMax) k = b.kMax;
                // what the softer beam leaves of its share goes into damping (up to four times BETA)
                const share = Math.min(Math.max(0, budget[b.a] - use[b.a]) / cnt[b.a], Math.max(0, budget[b.b] - use[b.b]) / cnt[b.b]);
                b.k = k; b.c = Math.min(4 * BETA * k, Math.max(BETA * k, (share - k * h * h) / (2 * h))); b.abs = false;
            }
            // ---- check every node; scale down what breaks the rule
            const total = new Float64Array(n);
            const sum = () => {
                total.fill(0);
                for (let i = 0; i < n; i++) total[i] = this.nodes[i].extraK * h * h + 2 * h * this.nodes[i].extraC;
                for (let i = 0; i < nb; i++) {
                    const b = this.beams[i];
                    const u = cons(b.k, b.c, b.limK || 0, coupK[i]);
                    total[b.a] += u; total[b.b] += u;
                }
            };
            sum();
            let clamped = 0;
            for (let i = 0; i < nb; i++) {
                const b = this.beams[i];
                const ra = total[b.a] / budget[b.a], rb = total[b.b] / budget[b.b];
                const r = Math.max(ra, rb);
                if (r > 1.0000001) {
                    const s = 1 / r;
                    b.k *= s; b.c *= s; if (b.limK) b.limK *= s;
                    clamped++;
                }
            }
            sum();
            let worst = 0;
            for (let i = 0; i < n; i++) if (budget[i] < Infinity) worst = Math.max(worst, total[i] / budget[i]);
            body.stability = { h, safety: SAFETY, worst, clamped, absShare };
            // ---- beams
            for (let i = 0; i < nb; i++) {
                const b = this.beams[i];
                const pa = this.nodes[b.a], pb = this.nodes[b.b];
                const L = b.rest !== undefined ? b.rest : Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
                if (!(L > 1e-6)) throw new Error('beam of no length');
                const L0 = b.rest0 !== undefined ? b.rest0 : L;   // the length strains are measured from
                body.bA[i] = b.a * 3; body.bB[i] = b.b * 3;
                body.bK[i] = b.k; body.bC[i] = b.c;
                body.bL[i] = L; body.bL0[i] = L0;
                body.bType[i] = b.type;
                body.bGroup[i] = this.group(b.group);
                const fy = b.k * L0;
                body.bYield[i] = b.yieldStrain || (b.yieldForce ? b.yieldForce / fy : 0);
                body.bBreak[i] = b.breakStrain || (b.breakForce ? b.breakForce / fy : b.breakStretch ? b.breakStretch / L0 : 0);
                body.bBreakC[i] = b.breakStrainC || (b.breakForceC ? b.breakForceC / fy : b.breakStretchC ? b.breakStretchC / L0 : 0);
                body.bHi[i] = body.bBreak[i] > 0 ? L0 * (1 + body.bBreak[i]) : 1e30;
                body.bLo[i] = body.bBreakC[i] > 0 ? L0 * (1 - body.bBreakC[i]) : -1;
                body.bMinR[i] = b.minRatio !== undefined ? b.minRatio : 0.35;
                body.bLmin[i] = b.lmin !== undefined ? b.lmin : 0;
                body.bLmax[i] = b.lmax !== undefined ? b.lmax : 1e9;
                body.bLimK[i] = b.limK || 0;
            }
            body.groups = this.groups.slice();
            body.gBroken = new Int32Array(body.groups.length);
            body.gCount = new Int32Array(body.groups.length);
            body.gEnergy = new Float64Array(body.groups.length);
            for (let i = 0; i < nb; i++) body.gCount[body.bGroup[i]]++;
            // ---- surface, wound outwards
            let cx = 0, cy = 0, cz = 0;
            const nt = this.tris.length / 3;
            for (let i = 0; i < this.tris.length; i++) { const p = this.nodes[this.tris[i]]; cx += p.x; cy += p.y; cz += p.z; }
            if (nt) { cx /= nt * 3; cy /= nt * 3; cz /= nt * 3; }
            for (let t = 0; t < nt; t++) {
                let a = this.tris[t * 3], b = this.tris[t * 3 + 1];
                const c = this.tris[t * 3 + 2];
                const A = this.nodes[a], B = this.nodes[b], C = this.nodes[c];
                const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, vx = C.x - A.x, vy = C.y - A.y, vz = C.z - A.z;
                const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                const ox = (A.x + B.x + C.x) / 3 - cx, oy = (A.y + B.y + C.y) / 3 - cy, oz = (A.z + B.z + C.z) / 3 - cz;
                if (nx * ox + ny * oy + nz * oz < 0) { const s = a; a = b; b = s; }
                body.tris[t * 3] = a * 3; body.tris[t * 3 + 1] = b * 3; body.tris[t * 3 + 2] = c * 3;
            }
            for (let i = 0; i < this.edges.length; i++) body.edges[i] = this.edges[i] * 3;
            for (let i = 0; i < this.couplers.length; i++) {
                const c = this.couplers[i];
                body.cI[i] = c.i; body.cJ[i] = c.j; body.cK[i] = c.k;
            }
            body.computeAABB();
            return body;
        }
    }

    // ------------------------------------------------------------------ body
    class SoftBody {
        constructor(n, nb, nt, ne, nc, groups) {
            this.n = n; this.nb = nb; this.nt = nt; this.ne = ne; this.nc = nc;
            this.h = 0;
            this.pos = new Float64Array(n * 3);
            this.vel = new Float64Array(n * 3);
            this.frc = new Float64Array(n * 3);
            this.ext = new Float64Array(n * 3);      // steady force per node, set by the owner each tick
            this.rest = new Float64Array(n * 3);     // as built, in the body's own frame
            this.mass = new Float64Array(n);
            this.invM = new Float64Array(n);
            this.fric = new Float64Array(n);
            this.bA = new Int32Array(nb); this.bB = new Int32Array(nb);
            this.bK = new Float64Array(nb); this.bC = new Float64Array(nb);
            this.bL = new Float64Array(nb);          // rest length now (plastic flow changes it)
            this.bL0 = new Float64Array(nb);         // rest length as built
            this.bYield = new Float64Array(nb); this.bBreak = new Float64Array(nb); this.bBreakC = new Float64Array(nb);
            this.bHi = new Float64Array(nb); this.bLo = new Float64Array(nb);   // lengths at which a beam breaks (from bBreak, bBreakC)
            this.bMinR = new Float64Array(nb);
            this.bLmin = new Float64Array(nb); this.bLmax = new Float64Array(nb); this.bLimK = new Float64Array(nb);
            this.bType = new Uint8Array(nb); this.bGroup = new Uint8Array(nb); this.bBroken = new Uint8Array(nb);
            this.bStrain = new Float32Array(nb);     // elastic strain, filled by updateStrain() for pictures and tests
            this.tris = new Int32Array(nt * 3);
            this.triCache = new Float64Array(nt * 8); // normal, plane offset, centroid, radius squared
            this.triStamp = -1;
            this.edges = new Int32Array(ne * 2);
            this.cI = new Int32Array(nc); this.cJ = new Int32Array(nc); this.cK = new Float64Array(nc);
            this.groups = groups;
            this.gBroken = new Int32Array(groups.length);
            this.gCount = new Int32Array(groups.length);
            this.gEnergy = new Float64Array(groups.length);
            this.plastic = 0;                         // joules turned into bent metal
            this.brokenCount = 0;
            this.aabb = new Float64Array(6);
            this.avx = 0; this.avy = 0; this.avz = 0; // mean node velocity, from computeAABB
            // environment under and round the body
            this.gh = new Float64Array(GRID * GRID);
            this.gx0 = 0; this.gz0 = 0; this.gcs = 1; this.ghMax = -1e9; this.patchOk = false;
            this.st = new Float64Array(MAX_STATICS * S_STRIDE);
            this.ns = 0;
            this.surfGrip = 1;
            this.sh = 0; this.snx = 0; this.sny = 1; this.snz = 0;   // result of groundSample
            // contacts during the current tick
            this.hitImpulse = 0; this.hitMax = 0; this.hitX = 0; this.hitY = 0; this.hitZ = 0;
            this.scrape = 0;                          // fastest sliding of a node along something upright this tick, m/s
            this.groundFric = 1;
            this.hook = null;                         // owner with forces(h) called every sub-step
            this.stability = null;
            this.id = 0;
        }

        clone() {
            const b = new SoftBody(this.n, this.nb, this.nt, this.ne, this.nc, this.groups.slice());
            for (const k of Object.keys(this)) {
                const v = this[k];
                if (ArrayBuffer.isView(v)) b[k].set(v);
                else if (typeof v === 'number' || typeof v === 'boolean') b[k] = v;
            }
            b.stability = this.stability;
            return b;
        }

        // Place the body: every node at p + q * shape (shape defaults to the rest shape).
        setTransform(px, py, pz, qx, qy, qz, qw, shape) {
            const s = shape || this.rest, pos = this.pos;
            const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
            const m00 = 1 - 2 * (yy + zz), m01 = 2 * (xy - wz), m02 = 2 * (xz + wy);
            const m10 = 2 * (xy + wz), m11 = 1 - 2 * (xx + zz), m12 = 2 * (yz - wx);
            const m20 = 2 * (xz - wy), m21 = 2 * (yz + wx), m22 = 1 - 2 * (xx + yy);
            for (let i = 0; i < this.n * 3; i += 3) {
                const x = s[i], y = s[i + 1], z = s[i + 2];
                pos[i] = px + m00 * x + m01 * y + m02 * z;
                pos[i + 1] = py + m10 * x + m11 * y + m12 * z;
                pos[i + 2] = pz + m20 * x + m21 * y + m22 * z;
            }
            this.patchOk = false;
            this.computeAABB();
        }

        // Every node moves with velocity v plus the spin w about the point c.
        setVelocity(vx, vy, vz, wx, wy, wz, cx, cy, cz) {
            const pos = this.pos, vel = this.vel;
            for (let i = 0; i < this.n * 3; i += 3) {
                const rx = pos[i] - cx, ry = pos[i + 1] - cy, rz = pos[i + 2] - cz;
                vel[i] = vx + wy * rz - wz * ry;
                vel[i + 1] = vy + wz * rx - wx * rz;
                vel[i + 2] = vz + wx * ry - wy * rx;
            }
        }

        computeAABB() {
            const pos = this.pos, vel = this.vel, a = this.aabb;
            let x0 = 1e30, y0 = 1e30, z0 = 1e30, x1 = -1e30, y1 = -1e30, z1 = -1e30, sx = 0, sy = 0, sz = 0;
            for (let i = 0; i < this.n * 3; i += 3) {
                const x = pos[i], y = pos[i + 1], z = pos[i + 2];
                if (x < x0) x0 = x; if (x > x1) x1 = x;
                if (y < y0) y0 = y; if (y > y1) y1 = y;
                if (z < z0) z0 = z; if (z > z1) z1 = z;
                sx += vel[i]; sy += vel[i + 1]; sz += vel[i + 2];
            }
            a[0] = x0; a[1] = y0; a[2] = z0; a[3] = x1; a[4] = y1; a[5] = z1;
            const inv = 1 / this.n;
            this.avx = sx * inv; this.avy = sy * inv; this.avz = sz * inv;
        }

        // Does the ground patch still reach far enough round the body? (uses the AABB)
        needsPatch() {
            if (!this.patchOk) return true;
            const a = this.aabb;
            const m = 0.75 + Math.hypot(this.avx, this.avz) * 0.06;
            const g1 = this.gcs * (GRID - 1);
            return a[0] < this.gx0 + m || a[3] > this.gx0 + g1 - m || a[2] < this.gz0 + m || a[5] > this.gz0 + g1 - m;
        }

        // Where the next patch should be: centre x, z and half size, into out[0..2].
        patchPlan(out) {
            const a = this.aabb;
            const sp = Math.hypot(this.avx, this.avz);
            out[0] = (a[0] + a[3]) / 2 + this.avx * 0.2;
            out[1] = (a[2] + a[5]) / 2 + this.avz * 0.2;
            out[2] = Math.max(a[3] - a[0], a[5] - a[2]) / 2 + 3 + sp * 0.25;
            out[3] = a[1] + 1;
        }

        // Fill the ground patch and the static list from the game's callbacks:
        //   env.height(x, z, y) -> ground height;  env.statics(x, z, r, out, max) -> count
        //   env.grip(x, z) -> tyre grip factor of the surface (optional)
        refreshEnv(env, force) {
            if (!force && !this.needsPatch()) return false;
            const p = SCR; this.patchPlan(p);
            const cx = p[0], cz = p[1], half = p[2], yRef = p[3];
            alignPatch(cx, cz, half, this.patchOk ? this.gcs : 0, ALIGN);
            const x0 = ALIGN[0], z0 = ALIGN[1], cs = ALIGN[2];
            const gh = this.gh;
            let mx = -1e30;
            for (let j = 0; j < GRID; j++) {
                for (let i = 0; i < GRID; i++) {
                    const v = env.height(x0 + i * cs, z0 + j * cs, yRef);
                    gh[j * GRID + i] = v;
                    if (v > mx) mx = v;
                }
            }
            this.gx0 = x0; this.gz0 = z0; this.gcs = cs; this.ghMax = mx; this.patchOk = true;
            this.ns = env.statics ? Math.min(MAX_STATICS, env.statics(cx, cz, half, this.st, MAX_STATICS)) : 0;
            this.surfGrip = env.grip ? env.grip(cx, cz) : 1;
            return true;
        }

        // The same, from numbers a worker was sent.
        setPatch(x0, z0, cs, heights, statics, ns, grip) {
            let mx = -1e30;
            for (let i = 0; i < GRID * GRID; i++) { const v = heights[i]; this.gh[i] = v; if (v > mx) mx = v; }
            this.gx0 = x0; this.gz0 = z0; this.gcs = cs; this.ghMax = mx; this.patchOk = true;
            this.ns = Math.min(MAX_STATICS, ns);
            for (let i = 0; i < this.ns * S_STRIDE; i++) this.st[i] = statics[i];
            this.surfGrip = grip;
        }

        // Ground height and normal at (x, z): this.sh, this.snx, this.sny, this.snz.
        groundSample(x, z) {
            const inv = 1 / this.gcs;
            let fx = (x - this.gx0) * inv, fz = (z - this.gz0) * inv;
            if (fx < 0) fx = 0; else if (fx > GRID - 1.001) fx = GRID - 1.001;
            if (fz < 0) fz = 0; else if (fz > GRID - 1.001) fz = GRID - 1.001;
            const ix = fx | 0, iz = fz | 0;
            fx -= ix; fz -= iz;
            const k = iz * GRID + ix, gh = this.gh;
            const h00 = gh[k], h10 = gh[k + 1], h01 = gh[k + GRID], h11 = gh[k + GRID + 1];
            this.sh = (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
            const nx = -((h10 - h00) * (1 - fz) + (h11 - h01) * fz) * inv;
            const nz = -((h01 - h00) * (1 - fx) + (h11 - h10) * fx) * inv;
            const l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
            this.snx = nx * l; this.sny = l; this.snz = nz * l;
        }

        // ---------------------------------------------------------- forces
        beamForces() {
            const pos = this.pos, vel = this.vel, frc = this.frc, ext = this.ext;
            for (let i = 0; i < this.n * 3; i++) frc[i] = ext[i];
            const bA = this.bA, bB = this.bB, bK = this.bK, bC = this.bC, bL = this.bL, bL0 = this.bL0;
            const bYield = this.bYield, bHi = this.bHi, bLo = this.bLo, bType = this.bType, bBroken = this.bBroken;
            for (let i = 0, nb = this.nb; i < nb; i++) {
                if (bBroken[i] !== 0) continue;
                const a = bA[i], b = bB[i];
                const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
                const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (L < 1e-9) continue;
                let L0 = bL[i];
                let s = L - L0;
                const t = bType[i];
                if (t === T_SUPPORT) { if (s >= 0) continue; } else if (t === T_ROPE) { if (s <= 0) continue; }
                const k = bK[i];
                // yield: past the yield strain the rest length follows the beam for good
                const y = bYield[i];
                if (y > 0) {
                    const ys = y * L0;
                    if (s > ys || s < -ys) {
                        let nl = s > 0 ? L / (1 + y) : L / (1 - y);
                        const lo = this.bMinR[i] * bL0[i];
                        if (nl < lo) nl = lo;
                        if (nl !== L0) {
                            const w = k * y * L0 * (nl > L0 ? nl - L0 : L0 - nl);
                            this.plastic += w;
                            this.gEnergy[this.bGroup[i]] += w;
                            bL[i] = L0 = nl;
                            s = L - L0;
                        }
                    }
                }
                // break: stretched (or, if asked for, crushed) too far from the length it was built with
                if (L > bHi[i] || L < bLo[i]) {
                    bBroken[i] = 1;
                    this.brokenCount++;
                    this.gBroken[this.bGroup[i]]++;
                    continue;
                }
                let f = k * s;
                if (t === T_BOUNDED) {
                    if (L < this.bLmin[i]) f += this.bLimK[i] * (L - this.bLmin[i]);
                    else if (L > this.bLmax[i]) f += this.bLimK[i] * (L - this.bLmax[i]);
                }
                const inv = 1 / L;
                f += bC[i] * ((vel[b] - vel[a]) * dx + (vel[b + 1] - vel[a + 1]) * dy + (vel[b + 2] - vel[a + 2]) * dz) * inv;
                if (t === T_SUPPORT) { if (f > 0) f = 0; } else if (t === T_ROPE) { if (f < 0) f = 0; }
                f *= inv;
                const fx = f * dx, fy = f * dy, fz = f * dz;
                frc[a] += fx; frc[a + 1] += fy; frc[a + 2] += fz;
                frc[b] -= fx; frc[b + 1] -= fy; frc[b + 2] -= fz;
            }
            // couplers (anti-roll bars)
            for (let c = 0; c < this.nc; c++) {
                const i = this.cI[c], j = this.cJ[c];
                if (bBroken[i] !== 0 || bBroken[j] !== 0) continue;
                const a = bA[i], b = bB[i], p = bA[j], q = bB[j];
                const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
                const ex = pos[q] - pos[p], ey = pos[q + 1] - pos[p + 1], ez = pos[q + 2] - pos[p + 2];
                const Li = Math.sqrt(dx * dx + dy * dy + dz * dz), Lj = Math.sqrt(ex * ex + ey * ey + ez * ez);
                if (Li < 1e-9 || Lj < 1e-9) continue;
                const f = this.cK[c] * ((Li - bL[i]) - (Lj - bL[j]));
                const fi = f / Li, fj = -f / Lj;
                frc[a] += fi * dx; frc[a + 1] += fi * dy; frc[a + 2] += fi * dz;
                frc[b] -= fi * dx; frc[b + 1] -= fi * dy; frc[b + 2] -= fi * dz;
                frc[p] += fj * ex; frc[p + 1] += fj * ey; frc[p + 2] += fj * ez;
                frc[q] -= fj * ex; frc[q + 1] -= fj * ey; frc[q + 2] -= fj * ez;
            }
        }

        integrateVel(h, g) {
            const vel = this.vel, frc = this.frc, invM = this.invM;
            const gh = g * h;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                const w = invM[i] * h;
                if (w === 0) { vel[j] = 0; vel[j + 1] = 0; vel[j + 2] = 0; continue; }
                vel[j] += frc[j] * w;
                vel[j + 1] += frc[j + 1] * w - gh;
                vel[j + 2] += frc[j + 2] * w;
            }
        }

        integratePos(h) {
            const pos = this.pos, vel = this.vel;
            for (let i = 0, m = this.n * 3; i < m; i++) pos[i] += vel[i] * h;
        }

        // A node in contact with something that does not move: lose the speed into it,
        // rub along it, and be put back outside.
        _contact(j, nx, ny, nz, pen, mu) {
            const vel = this.vel, pos = this.pos;
            let vx = vel[j], vy = vel[j + 1], vz = vel[j + 2];
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
                vx -= vn * nx; vy -= vn * ny; vz -= vn * nz;
                const vt = Math.sqrt(vx * vx + vy * vy + vz * vz);
                if (ny < 0.5 && vt > this.scrape) this.scrape = vt;       // rubbing along a wall (not the road, not the top of a box)
                const lim = -mu * vn;
                if (vt <= lim) { vx = 0; vy = 0; vz = 0; } else { const s = 1 - lim / vt; vx *= s; vy *= s; vz *= s; }
                vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
                const imp = -vn * this.mass[j / 3];
                this.hitImpulse += imp;
                if (-vn > this.hitMax) { this.hitMax = -vn; this.hitX = pos[j]; this.hitY = pos[j + 1]; this.hitZ = pos[j + 2]; }
            }
            // put back outside, a little at a time: a big jump would be work done on the beams
            let c = pen * 0.5;
            if (c > MAX_PUSH) c = MAX_PUSH;
            pos[j] += nx * c; pos[j + 1] += ny * c; pos[j + 2] += nz * c;
        }

        collideGround() {
            const pos = this.pos, gh = this.gh, fric = this.fric;
            const inv = 1 / this.gcs, gx0 = this.gx0, gz0 = this.gz0, top = this.ghMax, gf = this.groundFric;
            const lim = GRID - 1.001;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                const y = pos[j + 1];
                if (y > top) continue;
                let fx = (pos[j] - gx0) * inv, fz = (pos[j + 2] - gz0) * inv;
                if (fx < 0) fx = 0; else if (fx > lim) fx = lim;
                if (fz < 0) fz = 0; else if (fz > lim) fz = lim;
                const ix = fx | 0, iz = fz | 0;
                fx -= ix; fz -= iz;
                const k = iz * GRID + ix;
                const h00 = gh[k], h10 = gh[k + 1], h01 = gh[k + GRID], h11 = gh[k + GRID + 1];
                const hgt = (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
                const pen = hgt - y;
                if (pen <= 0) continue;
                const nx = -((h10 - h00) * (1 - fz) + (h11 - h01) * fz) * inv;
                const nz = -((h01 - h00) * (1 - fx) + (h11 - h10) * fx) * inv;
                const l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
                this._contact(j, nx * l, l, nz * l, pen * l, fric[i] * gf);
            }
        }

        // Round 20: a body that has just been made or put somewhere (a promotion, a repair, a reset onto the road) may stand
        // a little inside something solid: the car it replaces was dented against a wall, and the body as built is wider than
        // the dent. Left to the contacts, the wall threw the new body out so hard that it was wrecked where it stood (5,700 J
        // bent and 16 beams broken on a car repaired beside the wall it had scraped). So, once, before its first contacts:
        // the whole body is moved out of what it stands in, as one piece, level, by the deepest node's depth (up to
        // `most` metres in all: further in than that it is not a matter of a dent). Returns how far it was moved.
        // only: (optional) one byte a static, 1 for those to look at. least: the first pass does nothing for less than this.
        depenetrate(most = 1.2, only = null, least = 0.002) {
            const ns = this.ns, st = this.st, pos = this.pos, n3 = this.n * 3;
            let moved = 0;
            for (let pass = 0; pass < 4 && ns > 0; pass++) {
                let deep = 0, nx = 0, nz = 0;
                for (let s = 0, o = 0; s < ns; s++, o += S_STRIDE) {
                    if (only && !only[s]) continue;
                    const type = st[o];
                    if (type === S_BOX) {
                        const bx = st[o + 1], bz = st[o + 2], hx = st[o + 3], hz = st[o + 4], cs = st[o + 5], sn = st[o + 6], y0 = st[o + 7], y1 = st[o + 8];
                        for (let j = 0; j < n3; j += 3) {
                            const y = pos[j + 1];
                            if (y <= y0 || y >= y1) continue;
                            const wx = pos[j] - bx, wz = pos[j + 2] - bz;
                            const lx = wx * cs + wz * sn, lz = -wx * sn + wz * cs;
                            const px = hx - (lx < 0 ? -lx : lx), pz = hz - (lz < 0 ? -lz : lz);
                            if (px <= 0 || pz <= 0) continue;
                            // (standing on top of it is not being in it: collideStatics takes that as a floor)
                            if (y1 - y < px && y1 - y < pz) continue;
                            if (px < pz) { if (px > deep) { const g = lx < 0 ? -1 : 1; deep = px; nx = cs * g; nz = sn * g; } }
                            else if (pz > deep) { const g = lz < 0 ? -1 : 1; deep = pz; nx = -sn * g; nz = cs * g; }
                        }
                    } else if (type === S_CYL) {
                        const cx = st[o + 1], cz = st[o + 2], r = st[o + 3], y0 = st[o + 7], y1 = st[o + 8];
                        for (let j = 0; j < n3; j += 3) {
                            const y = pos[j + 1];
                            if (y <= y0 || y >= y1) continue;
                            const wx = pos[j] - cx, wz = pos[j + 2] - cz, d = Math.sqrt(wx * wx + wz * wz);
                            if (d >= r || d < 1e-6 || y1 - y < r - d) continue;
                            if (r - d > deep) { deep = r - d; nx = wx / d; nz = wz / d; }
                        }
                    }
                }
                if (deep <= (pass === 0 ? least : 0.002) || moved + deep > most) break;
                const k = deep + 0.01;
                for (let j = 0; j < n3; j += 3) { pos[j] += nx * k; pos[j + 2] += nz * k; }
                moved += k;
            }
            if (moved > 0) this.computeAABB();
            return moved;
        }

        collideStatics() {
            const ns = this.ns;
            // (round 20: see depenetrate(); asked for by whoever placed the body, done once here, where its statics are known)
            if (this.depen) { this.depen = false; this.depenMoved = this.depenetrate(); }
            if (ns === 0) return;
            this.computeAABB();
            const a = this.aabb, st = this.st, pos = this.pos, fric = this.fric, n3 = this.n * 3;
            for (let s = 0, o = 0; s < ns; s++, o += S_STRIDE) {
                const type = st[o];
                if (type === S_BOX) {
                    const bx = st[o + 1], bz = st[o + 2], hx = st[o + 3], hz = st[o + 4], cs = st[o + 5], sn = st[o + 6], y0 = st[o + 7], y1 = st[o + 8];
                    const r = hx + hz;
                    if (a[0] > bx + r || a[3] < bx - r || a[2] > bz + r || a[5] < bz - r || a[1] > y1 || a[4] < y0) continue;
                    for (let j = 0; j < n3; j += 3) {
                        const y = pos[j + 1];
                        if (y <= y0 || y >= y1) continue;
                        const wx = pos[j] - bx, wz = pos[j + 2] - bz;
                        const lx = wx * cs + wz * sn, lz = -wx * sn + wz * cs;
                        const px = hx - (lx < 0 ? -lx : lx), pz = hz - (lz < 0 ? -lz : lz);
                        if (px <= 0 || pz <= 0) continue;
                        const py = y1 - y;
                        if (py < px && py < pz) this._contact(j, 0, 1, 0, py, fric[j / 3]);
                        else if (px < pz) { const g = lx < 0 ? -1 : 1; this._contact(j, cs * g, 0, sn * g, px, fric[j / 3]); }
                        else { const g = lz < 0 ? -1 : 1; this._contact(j, -sn * g, 0, cs * g, pz, fric[j / 3]); }
                    }
                    // its four upright edges against the body's surface edges
                    for (let c = 0; c < 4; c++) {
                        const ex = (c & 1 ? hx : -hx), ez = (c & 2 ? hz : -hz);
                        this._edgesVsPole(bx + ex * cs - ez * sn, bz + ex * sn + ez * cs, 0.03, y0, y1);
                    }
                } else if (type === S_CYL) {
                    const cx = st[o + 1], cz = st[o + 2], r = st[o + 3], y0 = st[o + 7], y1 = st[o + 8];
                    if (a[0] > cx + r || a[3] < cx - r || a[2] > cz + r || a[5] < cz - r || a[1] > y1 || a[4] < y0) continue;
                    const r2 = r * r;
                    for (let j = 0; j < n3; j += 3) {
                        const y = pos[j + 1];
                        if (y <= y0 || y >= y1) continue;
                        const wx = pos[j] - cx, wz = pos[j + 2] - cz;
                        const d2 = wx * wx + wz * wz;
                        if (d2 >= r2) continue;
                        const d = Math.sqrt(d2);
                        const py = y1 - y;
                        if (py < r - d) this._contact(j, 0, 1, 0, py, fric[j / 3]);
                        else if (d > 1e-6) this._contact(j, wx / d, 0, wz / d, r - d, fric[j / 3]);
                    }
                    this._edgesVsPole(cx, cz, r, y0, y1);
                } else {
                    // a triangle that does not move; wound so its normal faces where bodies come from
                    const ax = st[o + 1], ay = st[o + 2], az = st[o + 3];
                    const ux = st[o + 4] - ax, uy = st[o + 5] - ay, uz = st[o + 6] - az;
                    const vx = st[o + 7] - ax, vy = st[o + 8] - ay, vz = st[o + 9] - az;
                    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
                    if (nl < 1e-9) continue;
                    nx /= nl; ny /= nl; nz /= nl;
                    const d00 = ux * ux + uy * uy + uz * uz, d01 = ux * vx + uy * vy + uz * vz, d11 = vx * vx + vy * vy + vz * vz;
                    const den = 1 / (d00 * d11 - d01 * d01);
                    for (let j = 0; j < n3; j += 3) {
                        const wx = pos[j] - ax, wy = pos[j + 1] - ay, wz = pos[j + 2] - az;
                        const d = wx * nx + wy * ny + wz * nz;
                        if (d >= NODE_RADIUS || d < -TRI_DEPTH) continue;
                        const d20 = wx * ux + wy * uy + wz * uz, d21 = wx * vx + wy * vy + wz * vz;
                        const v = (d11 * d20 - d01 * d21) * den, w = (d00 * d21 - d01 * d20) * den;
                        if (v < -0.01 || w < -0.01 || v + w > 1.01) continue;
                        this._contact(j, nx, ny, nz, NODE_RADIUS - d, fric[j / 3]);
                    }
                }
            }
        }

        // A thin upright post at (cx, cz) of radius r between y0 and y1 against the surface
        // edges: what stops a lamp post from slipping between two nodes.
        _edgesVsPole(cx, cz, r, y0, y1) {
            const a = this.aabb;
            if (a[0] > cx + r || a[3] < cx - r || a[2] > cz + r || a[5] < cz - r) return;
            const pos = this.pos, vel = this.vel, invM = this.invM, ed = this.edges;
            for (let e = 0, m = this.ne * 2; e < m; e += 2) {
                const p = ed[e], q = ed[e + 1];
                const px = pos[p] - cx, pz = pos[p + 2] - cz;
                const dx = pos[q] - pos[p], dz = pos[q + 2] - pos[p + 2];
                const dd = dx * dx + dz * dz;
                let t = dd > 1e-12 ? -(px * dx + pz * dz) / dd : 0;
                if (t <= 0.02 || t >= 0.98) continue;      // the end nodes are handled as nodes
                const qx = px + dx * t, qz = pz + dz * t;
                const d2 = qx * qx + qz * qz;
                if (d2 >= r * r || d2 < 1e-12) continue;
                const y = pos[p + 1] + (pos[q + 1] - pos[p + 1]) * t;
                if (y <= y0 || y >= y1) continue;
                const d = Math.sqrt(d2);
                const nx = qx / d, nz = qz / d;
                const wp = invM[p / 3] * (1 - t), wq = invM[q / 3] * t;
                const den = wp * (1 - t) + wq * t;
                if (den <= 0) continue;
                const vn = (vel[p] * (1 - t) + vel[q] * t) * nx + (vel[p + 2] * (1 - t) + vel[q + 2] * t) * nz;
                if (vn < 0) {
                    const jn = -vn / den;
                    vel[p] += jn * wp * nx; vel[p + 2] += jn * wp * nz;
                    vel[q] += jn * wq * nx; vel[q + 2] += jn * wq * nz;
                    this.hitImpulse += jn;
                    if (-vn > this.hitMax) { this.hitMax = -vn; this.hitX = cx; this.hitY = y; this.hitZ = cz; }
                }
                let c = 0.5 * (r - d);
                if (c > MAX_PUSH) c = MAX_PUSH;
                c /= den;
                pos[p] += c * wp * nx; pos[p + 2] += c * wp * nz;
                pos[q] += c * wq * nx; pos[q + 2] += c * wq * nz;
            }
        }

        updateTriCache(stamp) {
            if (this.triStamp === stamp) return;
            this.triStamp = stamp;
            const pos = this.pos, tr = this.tris, tc = this.triCache;
            for (let t = 0, o = 0, k = 0; t < this.nt; t++, o += 3, k += 8) {
                const a = tr[o], b = tr[o + 1], c = tr[o + 2];
                const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
                const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az;
                const vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
                let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
                const il = l > 1e-12 ? 1 / l : 0;
                nx *= il; ny *= il; nz *= il;
                tc[k] = nx; tc[k + 1] = ny; tc[k + 2] = nz;
                tc[k + 3] = nx * ax + ny * ay + nz * az;
                const mx = ax + (ux + vx) / 3, my = ay + (uy + vy) / 3, mz = az + (uz + vz) / 3;
                tc[k + 4] = mx; tc[k + 5] = my; tc[k + 6] = mz;
                const ra = (ax - mx) * (ax - mx) + (ay - my) * (ay - my) + (az - mz) * (az - mz);
                const bx = ax + ux - mx, by = ay + uy - my, bz = az + uz - mz;
                const cx = ax + vx - mx, cy = ay + vy - my, cz = az + vz - mz;
                const rb = bx * bx + by * by + bz * bz, rc = cx * cx + cy * cy + cz * cz;
                const r = Math.sqrt(ra > rb ? (ra > rc ? ra : rc) : (rb > rc ? rb : rc)) + NODE_RADIUS;
                tc[k + 7] = il === 0 ? -1 : r * r;
            }
        }

        // Elastic strain of every beam (length against rest length), into bStrain.
        updateStrain() {
            const pos = this.pos;
            for (let i = 0; i < this.nb; i++) {
                const a = this.bA[i], b = this.bB[i];
                const L = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
                let s = (L - this.bL[i]) / this.bL[i];
                const t = this.bType[i];
                if (this.bBroken[i] || (t === T_SUPPORT && s > 0) || (t === T_ROPE && s < 0)) s = 0;
                this.bStrain[i] = s;
            }
            return this.bStrain;
        }

        // No yielding, no breaking: for tests of the elastic solver alone.
        makeElastic() { this.bYield.fill(0); this.bHi.fill(1e30); this.bLo.fill(-1); }

        // ---------------------------------------------------------- measures
        energy(g, out) {
            const pos = this.pos, vel = this.vel, mass = this.mass;
            let ke = 0, pe = 0, el = 0;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                ke += 0.5 * mass[i] * (vel[j] * vel[j] + vel[j + 1] * vel[j + 1] + vel[j + 2] * vel[j + 2]);
                pe += mass[i] * g * pos[j + 1];
            }
            for (let i = 0; i < this.nb; i++) {
                if (this.bBroken[i]) continue;
                const a = this.bA[i], b = this.bB[i];
                const L = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
                const s = L - this.bL[i], t = this.bType[i];
                if ((t === T_SUPPORT && s >= 0) || (t === T_ROPE && s <= 0)) continue;
                el += 0.5 * this.bK[i] * s * s;
                if (t === T_BOUNDED) {
                    if (L < this.bLmin[i]) el += 0.5 * this.bLimK[i] * (L - this.bLmin[i]) * (L - this.bLmin[i]);
                    else if (L > this.bLmax[i]) el += 0.5 * this.bLimK[i] * (L - this.bLmax[i]) * (L - this.bLmax[i]);
                }
            }
            for (let c = 0; c < this.nc; c++) {
                const i = this.cI[c], j = this.cJ[c];
                if (this.bBroken[i] || this.bBroken[j]) continue;
                const Li = Math.hypot(pos[this.bB[i]] - pos[this.bA[i]], pos[this.bB[i] + 1] - pos[this.bA[i] + 1], pos[this.bB[i] + 2] - pos[this.bA[i] + 2]);
                const Lj = Math.hypot(pos[this.bB[j]] - pos[this.bA[j]], pos[this.bB[j] + 1] - pos[this.bA[j] + 1], pos[this.bB[j] + 2] - pos[this.bA[j] + 2]);
                const d = (Li - this.bL[i]) - (Lj - this.bL[j]);
                el += 0.5 * this.cK[c] * d * d;
            }
            out.kinetic = ke; out.potential = pe; out.elastic = el; out.total = ke + pe + el;
            return out;
        }

        // Total mass, centre of mass and linear momentum: out[0..6].
        massProps(out) {
            const pos = this.pos, vel = this.vel, mass = this.mass;
            let m = 0, cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                const w = mass[i];
                m += w; cx += w * pos[j]; cy += w * pos[j + 1]; cz += w * pos[j + 2];
                px += w * vel[j]; py += w * vel[j + 1]; pz += w * vel[j + 2];
            }
            out[0] = m; out[1] = cx / m; out[2] = cy / m; out[3] = cz / m; out[4] = px; out[5] = py; out[6] = pz;
            return out;
        }

        // Push the nodes within radius of a point with a total impulse (newton seconds).
        impulseAt(x, y, z, jx, jy, jz, radius) {
            const pos = this.pos, vel = this.vel, mass = this.mass;
            let sum = 0;
            const r2 = radius * radius;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                const d2 = (pos[j] - x) * (pos[j] - x) + (pos[j + 1] - y) * (pos[j + 1] - y) + (pos[j + 2] - z) * (pos[j + 2] - z);
                if (d2 < r2) sum += mass[i] * (1 - d2 / r2);
            }
            if (sum <= 0) return false;
            for (let i = 0, j = 0; i < this.n; i++, j += 3) {
                const d2 = (pos[j] - x) * (pos[j] - x) + (pos[j + 1] - y) * (pos[j + 1] - y) + (pos[j + 2] - z) * (pos[j + 2] - z);
                if (d2 >= r2) continue;
                const w = (1 - d2 / r2) / sum;
                vel[j] += jx * w; vel[j + 1] += jy * w; vel[j + 2] += jz * w;
            }
            return true;
        }

        // FNV-1a over the bytes of the state: positions, velocities, rest lengths, broken flags.
        hash() {
            let h = 0x811c9dc5;
            const mix = (view) => {
                const u = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
                for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193); }
            };
            mix(this.pos); mix(this.vel); mix(this.bL); mix(this.bBroken);
            return (h >>> 0).toString(16).padStart(8, '0');
        }
    }

    const SCR = new Float64Array(8);
    const ALIGN = new Float64Array(3);     // (PERF r12: alignPatch's answer)

    // ------------------------------------------------------------------ world
    class SoftWorld {
        // o: { h, substeps, gravity, env }. One tick is `substeps` sub-steps of h seconds.
        constructor(o) {
            o = o || {};
            this.substeps = o.substeps || 16;
            this.h = o.h || 1 / (120 * this.substeps);
            this.g = o.gravity !== undefined ? o.gravity : 9.81;
            this.env = o.env || null;
            this.bodies = [];
            this.pairs = new Int32Array(256);
            this.np = 0;
            this.stamp = 0;
            this.time = 0;
            this.acc = 0;
            this.nextId = 1;
            this.bodyContacts = true;
        }

        add(body) {
            if (this.h > body.h * 1.0001) throw new Error('body built for a smaller sub-step than the world uses');
            body.id = this.nextId++;
            this.bodies.push(body);
            return body;
        }

        remove(body) {
            const i = this.bodies.indexOf(body);
            if (i >= 0) this.bodies.splice(i, 1);
        }

        // One tick: refresh what lies under the bodies, find the pairs that may touch, sub-step.
        tick() {
            const bodies = this.bodies, nb = bodies.length;
            for (let i = 0; i < nb; i++) {
                const b = bodies[i];
                b.computeAABB();
                if (this.env) b.refreshEnv(this.env, false);
                b.hitImpulse = 0; b.hitMax = 0; b.scrape = 0;
                if (b.hook) b.hook.preTick(this.h * this.substeps);
            }
            this.findPairs();
            for (let s = 0; s < this.substeps; s++) this.substep();
            for (let i = 0; i < nb; i++) if (bodies[i].hook) bodies[i].hook.postTick(this.h * this.substeps);
        }

        // Run as many whole ticks as fit into dt (plus what was left over); returns how far
        // into the next tick the time now is (0..1), for drawing between two ticks.
        advance(dt, maxTicks) {
            const td = this.h * this.substeps;
            this.acc += dt;
            let n = 0;
            const cap = maxTicks || 8;
            while (this.acc >= td - 1e-12 && n < cap) { this.tick(); this.acc -= td; n++; }
            if (n >= cap && this.acc > td) this.acc = 0;
            return this.acc / td;
        }

        findPairs() {
            const bodies = this.bodies, nb = bodies.length;
            this.np = 0;
            if (!this.bodyContacts) return;
            const dt = this.h * this.substeps;
            for (let i = 0; i < nb; i++) {
                const A = bodies[i], a = A.aabb;
                for (let j = i + 1; j < nb; j++) {
                    const B = bodies[j], b = B.aabb;
                    const m = 0.5 + dt * (Math.abs(A.avx - B.avx) + Math.abs(A.avy - B.avy) + Math.abs(A.avz - B.avz));
                    if (a[0] > b[3] + m || a[3] < b[0] - m || a[1] > b[4] + m || a[4] < b[1] - m || a[2] > b[5] + m || a[5] < b[2] - m) continue;
                    if (this.np * 2 + 2 > this.pairs.length) return;
                    this.pairs[this.np * 2] = i; this.pairs[this.np * 2 + 1] = j;
                    this.np++;
                }
            }
        }

        substep() {
            const bodies = this.bodies, nb = bodies.length, h = this.h, g = this.g;
            for (let i = 0; i < nb; i++) {
                const b = bodies[i];
                b.beamForces();
                if (b.hook) b.hook.forces(h);
            }
            for (let i = 0; i < nb; i++) bodies[i].integrateVel(h, g);
            for (let i = 0; i < nb; i++) {
                const b = bodies[i];
                if (b.patchOk) b.collideGround();
                b.collideStatics();
            }
            if (this.np > 0) {
                this.stamp++;
                for (let p = 0; p < this.np; p++) {
                    const A = bodies[this.pairs[p * 2]], B = bodies[this.pairs[p * 2 + 1]];
                    A.computeAABB(); B.computeAABB();
                    const a = A.aabb, b = B.aabb, m = NODE_RADIUS;
                    if (a[0] > b[3] + m || a[3] < b[0] - m || a[1] > b[4] + m || a[4] < b[1] - m || a[2] > b[5] + m || a[5] < b[2] - m) continue;
                    A.updateTriCache(this.stamp); B.updateTriCache(this.stamp);
                    this.nodesVsTris(A, B);
                    this.nodesVsTris(B, A);
                }
            }
            for (let i = 0; i < nb; i++) bodies[i].integratePos(h);
            this.time += h;
        }

        // Nodes of A against the surface triangles of B: an impulse shared between the node
        // and the triangle's three nodes, so momentum is kept exactly.
        nodesVsTris(A, B) {
            const b = B.aabb, m = NODE_RADIUS;
            const x0 = b[0] - m, y0 = b[1] - m, z0 = b[2] - m, x1 = b[3] + m, y1 = b[4] + m, z1 = b[5] + m;
            const pa = A.pos, va = A.vel, wa = A.invM, pb = B.pos, vb = B.vel, wb = B.invM;
            const tr = B.tris, tc = B.triCache, nt = B.nt;
            const mu = 0.4;
            for (let i = 0, j = 0; i < A.n; i++, j += 3) {
                const x = pa[j], y = pa[j + 1], z = pa[j + 2];
                if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
                let best = -1, bestD = -1e9, bu = 0, bv = 0, bw = 0;
                for (let t = 0, k = 0; t < nt; t++, k += 8) {
                    const r2 = tc[k + 7];
                    const cx = x - tc[k + 4], cy = y - tc[k + 5], cz = z - tc[k + 6];
                    if (cx * cx + cy * cy + cz * cz > r2 + TRI_DEPTH * TRI_DEPTH) continue;
                    const nx = tc[k], ny = tc[k + 1], nz = tc[k + 2];
                    const d = nx * x + ny * y + nz * z - tc[k + 3];
                    if (d >= m || d < -TRI_DEPTH) continue;
                    const o = t * 3, a = tr[o], bb = tr[o + 1], c = tr[o + 2];
                    const ax = pb[a], ay = pb[a + 1], az = pb[a + 2];
                    const ux = pb[bb] - ax, uy = pb[bb + 1] - ay, uz = pb[bb + 2] - az;
                    const vx = pb[c] - ax, vy = pb[c + 1] - ay, vz = pb[c + 2] - az;
                    const wx = x - ax, wy = y - ay, wz = z - az;
                    const d00 = ux * ux + uy * uy + uz * uz, d01 = ux * vx + uy * vy + uz * vz, d11 = vx * vx + vy * vy + vz * vz;
                    const d20 = wx * ux + wy * uy + wz * uz, d21 = wx * vx + wy * vy + wz * vz;
                    const den = d00 * d11 - d01 * d01;
                    if (den < 1e-12) continue;
                    const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den, u = 1 - v - w;
                    if (u < -0.02 || v < -0.02 || w < -0.02) continue;
                    if (d > bestD) { bestD = d; best = t; bu = u; bv = v; bw = w; }   // the shallowest: the face it came through
                }
                if (best < 0) continue;
                const k = best * 8, o = best * 3;
                const a = tr[o], bb = tr[o + 1], c = tr[o + 2];
                const nx = tc[k], ny = tc[k + 1], nz = tc[k + 2];
                const wn = wa[i], w0 = wb[a / 3] * bu, w1 = wb[bb / 3] * bv, w2 = wb[c / 3] * bw;
                const den = wn + w0 * bu + w1 * bv + w2 * bw;
                if (den <= 0) continue;
                const rx = va[j] - (vb[a] * bu + vb[bb] * bv + vb[c] * bw);
                const ry = va[j + 1] - (vb[a + 1] * bu + vb[bb + 1] * bv + vb[c + 1] * bw);
                const rz = va[j + 2] - (vb[a + 2] * bu + vb[bb + 2] * bv + vb[c + 2] * bw);
                const vn = rx * nx + ry * ny + rz * nz;
                if (vn < 0) {
                    const jn = -vn / den;
                    // friction along the face
                    let tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz;
                    const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
                    let jt = 0;
                    if (vt > 1e-9) { jt = Math.min(mu * jn, vt / den); tx /= vt; ty /= vt; tz /= vt; }
                    const ix = jn * nx - jt * tx, iy = jn * ny - jt * ty, iz = jn * nz - jt * tz;
                    va[j] += ix * wn; va[j + 1] += iy * wn; va[j + 2] += iz * wn;
                    vb[a] -= ix * w0; vb[a + 1] -= iy * w0; vb[a + 2] -= iz * w0;
                    vb[bb] -= ix * w1; vb[bb + 1] -= iy * w1; vb[bb + 2] -= iz * w1;
                    vb[c] -= ix * w2; vb[c + 1] -= iy * w2; vb[c + 2] -= iz * w2;
                    A.hitImpulse += jn; B.hitImpulse += jn;
                    if (-vn > A.hitMax) { A.hitMax = -vn; A.hitX = x; A.hitY = y; A.hitZ = z; }
                    if (-vn > B.hitMax) { B.hitMax = -vn; B.hitX = x; B.hitY = y; B.hitZ = z; }
                }
                let corr = 0.5 * (m - bestD);
                if (corr > MAX_PUSH * 0.25) corr = MAX_PUSH * 0.25;
                corr /= den;
                pa[j] += corr * wn * nx; pa[j + 1] += corr * wn * ny; pa[j + 2] += corr * wn * nz;
                pb[a] -= corr * w0 * nx; pb[a + 1] -= corr * w0 * ny; pb[a + 2] -= corr * w0 * nz;
                pb[bb] -= corr * w1 * nx; pb[bb + 1] -= corr * w1 * ny; pb[bb + 2] -= corr * w1 * nz;
                pb[c] -= corr * w2 * nx; pb[c + 1] -= corr * w2 * ny; pb[c + 2] -= corr * w2 * nz;
            }
        }
    }

    return {
        T_NORMAL, T_BOUNDED, T_SUPPORT, T_ROPE, S_BOX, S_CYL, S_TRI, S_STRIDE, MAX_STATICS, GRID, SAFETY, BETA, NODE_RADIUS, alignPatch,
        stiffnessLimit, BodyBuilder, SoftBody, SoftWorld,
    };
}

const core = softbodyCore();
export const BodyBuilder = core.BodyBuilder;
export const SoftBody = core.SoftBody;
export const SoftWorld = core.SoftWorld;
export const SOFT = core;
