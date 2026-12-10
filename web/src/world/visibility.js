// What the camera can see, worked out on the processor before a frame is drawn:
//
//   Occlusion   buildings hide what stands behind them. The nearest large buildings are
//               drawn, as plain boxes, into a small depth picture of everything round the
//               eye (a panorama: 512 columns of azimuth by 48 rows of elevation, each cell
//               keeping how far the nearest wall surely is). The render culler
//               (render/instcull.js) and the small sets (cars) then ask hidden(x, y, z, r)
//               of each thing's bounding sphere before the camera's pass, and leave out
//               what lies wholly behind the walls.
//   The view    a wedge on the ground: the directions the camera can see, with a margin,
//               for the streaming (world/stream.js builds what is in front first).
//
// Why a panorama and not the camera's own view: turning the camera does not change what
// a building hides from an eye that stays put, so the picture is redrawn only when the
// eye has moved (a few metres) or the buildings drawn have changed, never because the
// camera turned. A 180-degree turn in a fifth of a second finds it ready.
//
// It never hides what can be seen. The picture is drawn for eye positions anywhere
// within EPS metres of where it was drawn (the culler redraws it before the eye goes
// further): every wall is drawn EPS metres smaller on every side than it is and every
// tested sphere is EPS metres bigger. A direction from the moved eye that meets a shrunk
// wall meets the real wall no further away, and nothing the moved eye sees of a sphere
// lies outside the grown sphere seen from where the picture was drawn: so "hidden" here
// is hidden from every eye position in that ball, in every direction. A cell counts
// as covered by a wall only if every direction through it meets the wall, and it keeps
// the furthest distance of the wall within it. Only buildings the city's instanced mesh
// had on screen at its last refresh are walls (a chunk just added, a building taken out
// for its interior, a lowered or fallen one: the picture follows the mesh, not the plan).
// Things are kept drawn for a few frames after they were last seen (the culler's views
// are rebuilt only every few metres or degrees, see instcull.js).
//
// Costs (script time): drawing the picture, 0.3 to 1.5 ms when the eye has moved 3 m; a
// test, a few hundred nanoseconds (most visible things are told so by the first cell).
//
// Round 20 (perf):
//   the margin follows the speed   EPS is no longer fixed: the picture is drawn for an eye that may move
//               this.eps metres (2 m on foot, up to 6 m in a fast car: 2 m plus 0.15 s of the eye's speed) and
//               redrawn after three quarters of that. On foot, walls shrink by 2 m instead of 4, so houses of
//               the suburbs (7 m and more on a side, 5 m and more high) hide what is behind them too, and
//               small things are grown by 2 m instead of 4; at speed the picture is redrawn no more often
//               than before.
//   the terrain                    hills hide what is behind them. For every column of the picture the
//               ground is walked outwards from the eye (to 1.2 km, in steps that grow with the distance) and
//               the highest direction it surely blocks is kept for 28 distances (a horizon by distance). The
//               ground used is the drawn terrain made smaller the same way as the walls: the lowest height of
//               the height map round each point (over the column's width, the step and the margin; the
//               terrain's coarse and detailed meshes never go under the lowest corner of their 16 m cell) and
//               then the margin lower. Only chunks the terrain is drawing count; nothing where the ground
//               is flat (a quick check of the chunks' heights), or when the eye is at the ground or under it.
//               A thing is hidden when, column by column, the terrain's horizon or the walls cover it.
//   hiddenFrom()                   the test for callers outside the culler's pass (the people's renderer,
//               game/humans.js, decides before the frame): false unless the given eye is inside the margin of
//               the picture as it is now.

const TAU = Math.PI * 2;
export const EPS = 4.0;            // metres the eye may move before the picture is redrawn: the default margin (round 20: this.eps, 2 to 6 m by speed)
export const EPS_MIN = 2.0, EPS_MAX = 6.0;
const COLS = 512, ROWS = 48;
const EL0 = -1.15, EL1 = 1.25;      // elevation range of the picture (radians); outside it everything is visible
const CW = TAU / COLS, RH = (EL1 - EL0) / ROWS;
const BX = 8, BY = 8;               // a coarse level: the furthest depth of 8 x 8 cells
const CB = COLS / BX, RB = ROWS / BY;
const MAX_OCC = 320;                // walls drawn at most (the nearest, biggest)
const MIN_SIDE = 2 * EPS_MIN + 3;   // metres: a building narrower than this on a side is no wall (it shrinks to nothing; round 20: by the least margin)
const MIN_H = EPS_MIN + 3;          // and one lower than this
// (round 20) the terrain's horizon: distances it is kept for, how far the ground is walked
const TK = 28, TD0 = 14, TDK = 1.2, TREACH = 1200, TCOLS = 256, TSLICE = 64;      // (TSLICE: terrain columns built a frame)
const TDIST = new Float32Array(TK);
for (let k = 0; k < TK; k++) TDIST[k] = TD0 * TDK ** k;
const LOG_TDK = Math.log(TDK);
// The bottom of a wall that stands on the ground (buried a little, or at the ground's height): it is not
// shrunk but goes on down, since below a building is earth, drawn and opaque (a direction that passes under
// the building's foot has gone into the ground before it gets there).
const GROUNDED = -1e4;

export class Occlusion {
    constructor(city) {
        this.city = city;
        this.enabled = true;
        this.depth = new Float32Array(COLS * ROWS).fill(Infinity);
        this.coarse = new Float32Array(CB * RB).fill(Infinity);
        this.eye = { x: 1e9, y: 0, z: 0 };
        this.ready = false;             // a picture is there and may be used
        this.cands = new Float64Array(8 * 512);                // (round 26: a typed array grown when full, not a list emptied and refilled every gather) walls as the mesh had them at its last refresh: [x, z, hw, hd, cos, sin, y0, y1] * n
        this.nc = 0;
        this.srcVer = -1;
        this.version = 0;               // goes up each time the picture is redrawn (the culler then rebuilds its view)
        this.minDepth = Infinity;
        this.reach = 520;               // metres: walls further than this are not drawn
        this.stats = { draws: 0, occluders: 0, tested: 0, hidden: 0, drawMs: 0, lastDrawMs: 0, setsHidden: 0, terrainCols: 0, terrainMs: 0, terrainBuilds: 0 };
        this._t = 0; this._h = 0;
        // (round 20) the margin by speed, the terrain's horizon
        this.eps = EPS; this.adaptive = true; this.speed = 0; this._pt = 0; this._pp = { x: 0, y: 0, z: 0 };
        this.terrain = true;
        this.th = new Float32Array(TCOLS * TK).fill(-Infinity); this.thB = new Float32Array(TCOLS * TK);
        this.tReady = false; this.tUsable = false; this.tMin = Infinity; this.tGroup = null; this.tEye = { x: 1e9, y: 0, z: 0 }; this.tEps = 0;
        this.tb = { on: false, col: 0, x: 0, y: 0, z: 0, eps: 0, reach: 0, T: null, cols: 0, tmin: Infinity };
        this.tCache = []; this.tCached = 0;
    }

    // Before the camera's pass (render/instcull.js beginView). cam: the camera (or just
    // an eye position, for tests). moved: the culler is rebuilding its view because the
    // eye moved. Returns true when the picture changed. (Also keeps the camera's wedge on
    // the ground for the streaming: this.wedge.)
    prepare(cam, moved) {
        const eye = cam.isCamera ? cam.position : cam;
        if (cam.isCamera) this.wedge = viewWedge(cam, this.wedge || {});
        if (!this.enabled) { this.ready = false; return false; }
        const f = this.city.F && this.city.F.boxes;
        if (!f) { this.ready = false; return false; }
        const ver = f.mesh.instanceMatrix.version;
        // (round 20) the eye's speed, for the margin of the next picture
        if (cam.isCamera && this.adaptive) {
            const now = performance.now(), dt = (now - this._pt) / 1000, P = this._pp;
            if (dt > 0.001 && dt < 1) this.speed = this.speed * 0.8 + 0.2 * Math.min(80, Math.hypot(eye.x - P.x, eye.y - P.y, eye.z - P.z) / dt);
            this._pt = now; P.x = eye.x; P.y = eye.y; P.z = eye.z;
        }
        const far = Math.hypot(eye.x - this.eye.x, eye.y - this.eye.y, eye.z - this.eye.z) > this.eps * 0.75;
        let changed = false;
        if (ver !== this.srcVer) { this.gather(f); this.srcVer = ver; changed = true; }
        // a building taken out since (its interior opened, fallen): drawn again without it
        if (!changed && this.nc && f.dirty) changed = this.prune();
        let drew = false;
        if (changed || far || moved || !this.ready) {
            if (cam.isCamera && this.adaptive) this.eps = Math.max(EPS_MIN, Math.min(EPS_MAX, EPS_MIN + this.speed * 0.15));
            this.draw(eye); drew = true;
        }
        // (round 20) the terrain's horizon: a slice a frame (all of it at once for a test's eye)
        const was = this.tUsable;
        this.horizonStep(eye, !cam.isCamera);
        if (this.tUsable !== was && !drew) { this.version++; drew = true; }      // (the culler's answers change with it)
        return drew;
    }

    // The walls the buildings' mesh is drawing now: those of its last refresh (within its
    // radius of where it refreshed, not taken out, and only if nothing was cut off by its
    // capacity), within reach of the eye plus room for moving.
    gather(f) {
        let C = this.cands;
        let n = 0;
        this.items = this.items || [];
        const items = this.items;       // (round 26: kept, not emptied: nc says how many are this gather's)
        if (f.mesh.count >= f.capacity || !f.mesh.visible) { this.nc = 0; return; }
        const r = f.radius - 2, lx = f.lastX, lz = f.lastZ;
        const blank = f.blank && f.blank.size ? f.blank : null, dropped = f.dropped && f.dropped.size ? f.dropped : null;
        const reach = this.reach + 260;
        const cam = this.city._visEye || { x: lx, z: lz }, plan = this.city.plan;
        // (round 25: whether each building stands on the ground is worked out once per chunk and kept, not asked of the height
        // map for every building every time: the height a call handed back was a new number object each time)
        const GW = this._gnd || (this._gnd = new WeakMap());
        for (const d of f.chunks.values()) {
            if (Math.hypot(d.cx - cam.x, d.cz - cam.z) - d.rad > reach) continue;
            const it = d.items, m = d.mats;
            let gnd = GW.get(d);
            if (!gnd || gnd.length !== it.length) { gnd = new Uint8Array(it.length); GW.set(d, gnd); }
            for (let i = 0; i < it.length; i++) {
                const b = it[i];
                if (b._hid || b.w < MIN_SIDE || b.d < MIN_SIDE) continue;
                const h = m ? m[i * 16 + 5] : b.h;
                if (h < MIN_H) continue;
                // (as the mesh had it: inside its radius from where it last refreshed)
                if ((b.x - lx) * (b.x - lx) + (b.z - lz) * (b.z - lz) > r * r) continue;
                if ((blank && blank.has(b)) || (dropped && dropped.has(b))) continue;
                if (Math.hypot(b.x - cam.x, b.z - cam.z) > reach) continue;
                const k = n * 8;
                if (k + 8 > C.length) { const G = new Float64Array(C.length * 2); G.set(C); C = this.cands = G; }
                C[k] = b.x; C[k + 1] = b.z; C[k + 2] = b.w / 2; C[k + 3] = b.d / 2;
                C[k + 4] = Math.cos(b.rot || 0); C[k + 5] = Math.sin(b.rot || 0);
                // (a building that stands on the ground has earth below it: its wall goes on down, see GROUNDED)
                if (gnd[i] === 0) gnd[i] = b.bury > 0.05 || (plan && plan.heightAt && b.y0 <= plan.heightAt(b.x, b.z) + 0.3) ? 2 : 1;
                const grounded = gnd[i] === 2;
                C[k + 6] = grounded ? GROUNDED : b.y0; C[k + 7] = b.y0 + h;
                items[n] = b;
                n++;
            }
        }
        this.nc = n;
    }

    // Leaves out the walls whose building has been taken out since the last refresh.
    prune() {
        const C = this.cands, items = this.items;
        let w = 0, any = false;
        for (let i = 0; i < this.nc; i++) {
            if (items[i]._hid) { any = true; continue; }
            if (w !== i) { for (let k = 0; k < 8; k++) C[w * 8 + k] = C[i * 8 + k]; items[w] = items[i]; }
            w++;
        }
        this.nc = w;
        return any;
    }

    // The picture from eye: the nearest, biggest walls, each shrunk by EPS.
    draw(eye) {
        const t0 = performance.now();
        const D = this.depth;
        D.fill(Infinity);
        this.eye.x = eye.x; this.eye.y = eye.y; this.eye.z = eye.z;
        this.city._visEye = this.city._visEye || { x: 0, z: 0 };
        this.city._visEye.x = eye.x; this.city._visEye.z = eye.z;
        const C = this.cands, n = this.nc, ex = eye.x, ey = eye.y, ez = eye.z;
        // the walls by what they cover of the picture, roughly: the biggest and nearest first
        // (round 25: kept typed arrays, written by index, and a comparison that answers -1, 0 or 1: the pushes into a list
        // emptied every frame and a comparison answering a fraction were 20 KB of garbage a frame while driving)
        if (!this._order || this._order.length < n * 2) { this._order = new Float64Array(Math.max(64, n * 2)); this._idx = new Int32Array(Math.max(32, n)); this._cmp = (a, b) => { const x = this._order[a], y = this._order[b]; return y > x ? 1 : y < x ? -1 : 0; }; }
        const order = this._order;
        let on = 0;
        for (let i = 0; i < n; i++) {
            const k = i * 8, dx = C[k] - ex, dz = C[k + 1] - ez, d = Math.hypot(dx, dz);
            const E = this.eps, hw = C[k + 2] - E, hd = C[k + 3] - E;
            if (hw < 1 || hd < 1) continue;
            if (d - Math.hypot(C[k + 2], C[k + 3]) > this.reach) continue;
            const top = C[k + 7] - E - ey;
            if (top < -d * 1.2) continue;          // (far below a high eye: hides little)
            const score = Math.min(hw, hd) * Math.max(1, Math.min(C[k + 7] - Math.max(C[k + 6], -5), 60)) / Math.max(10, d * d);
            order[on] = score; order[on + 1] = i; on += 2;
        }
        // (pairs: sort the indices by score)
        const all = this._idx, cnt = on >> 1;
        for (let j = 0; j < cnt; j++) all[j] = j * 2;
        const idx = cnt === all.length ? all : all.subarray(0, cnt);
        idx.sort(this._cmp);
        let drawn = 0;
        for (let j = 0; j < cnt && drawn < MAX_OCC; j++) if (this.wall(order[idx[j] + 1] * 8, ex, ey, ez)) drawn++;
        // the coarse level
        const Cc = this.coarse;
        for (let by = 0; by < RB; by++) for (let bx = 0; bx < CB; bx++) {
            let m = 0;
            for (let y = by * BY; y < (by + 1) * BY && m !== Infinity; y++) for (let x = bx * BX, o = y * COLS + x; x < (bx + 1) * BX; x++, o++) if (D[o] > m) { m = D[o]; if (m === Infinity) break; }
            Cc[by * CB + bx] = m;
        }
        let mn = Infinity;
        for (let o = 0; o < D.length; o++) if (D[o] < mn) mn = D[o];
        this.minDepth = mn;         // (nothing nearer than the nearest wall can be hidden)
        this.ready = true;
        this.version++;
        const ms = performance.now() - t0;
        const st = this.stats;
        st.draws++; st.occluders = drawn; st.lastDrawMs = ms; st.drawMs += ms;
        return drawn;
    }

    // One wall (the candidate at offset k) into the picture. False: nothing drawn.
    wall(k, ex, ey, ez) {
        const C = this.cands, D = this.depth, E = this.eps;
        const hw = C[k + 2] - E, hd = C[k + 3] - E;
        const y0 = C[k + 6] === GROUNDED ? GROUNDED : C[k + 6] + E, y1 = C[k + 7] - E;
        if (hw < 1 || hd < 1 || y1 - y0 < 2) return false;
        const cx = C[k], cz = C[k + 1], c = C[k + 4], s = C[k + 5];
        // the eye in the wall's own frame (world = R(rot) local: x' = x cos + z sin, z' = -x sin + z cos)
        const wx = ex - cx, wz = ez - cz;
        const lx = wx * c - wz * s, lz = wx * s + wz * c;
        if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) return false;      // (the eye inside it)
        // the least horizontal distance from the eye to the footprint
        const ox = Math.max(0, Math.abs(lx) - hw), oz = Math.max(0, Math.abs(lz) - hd);
        const tMin = Math.hypot(ox, oz);
        if (tMin < 0.5) return false;
        // the azimuths of its corners (atan2(z, x) in the world), round the azimuth of its middle
        const ac = Math.atan2(cz - ez, cx - ex);
        let amin = Infinity, amax = -Infinity;
        for (let q = 0; q < 4; q++) {
            const px = q & 1 ? hw : -hw, pz = q & 2 ? hd : -hd;
            // local corner to world offset from the eye
            const gx = px * c + pz * s + cx - ex, gz = -px * s + pz * c + cz - ez;
            let a = Math.atan2(gz, gx) - ac;
            if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU;
            if (a < amin) amin = a; if (a > amax) amax = a;
        }
        const A0 = ac + amin, A1 = ac + amax;
        const k0 = Math.ceil(A0 / CW), k1 = Math.floor(A1 / CW) - 1;       // columns wholly inside
        if (k1 < k0) return false;
        const dy0 = y0 - ey, dy1 = y1 - ey;
        let prevT = this.entry(k0 * CW, lx, lz, hw, hd, c, s);
        let any = false;
        for (let kk = k0; kk <= k1; kk++) {
            const nextT = this.entry((kk + 1) * CW, lx, lz, hw, hd, c, s);
            const tA = prevT; prevT = nextT;
            if (!(tA < Infinity) || !(nextT < Infinity)) continue;
            // (the entry distance is convex across the column: its largest is at an edge)
            const tMax = Math.max(tA, nextT);
            // the elevations every direction of the column surely meets the wall at
            const lo = Math.max(Math.atan2(dy0, tMin), Math.atan2(dy0, tMax));
            const hi = Math.min(Math.atan2(dy1, tMin), Math.atan2(dy1, tMax));
            const r0 = Math.max(0, Math.ceil((lo - EL0) / RH)), r1 = Math.min(ROWS - 1, Math.floor((hi - EL0) / RH) - 1);
            if (r1 < r0) continue;
            const col = ((kk % COLS) + COLS) % COLS;
            for (let r = r0, o = r0 * COLS + col; r <= r1; r++, o += COLS) if (D[o] > tMax) D[o] = tMax;
            any = true;
        }
        return any;
    }

    // Horizontal distance from the eye to where the ray of azimuth a enters the footprint
    // (in the wall's frame: the eye at lx, lz); Infinity when it misses.
    entry(a, lx, lz, hw, hd, c, s) {
        const wx = Math.cos(a), wz = Math.sin(a);
        const dx = wx * c - wz * s, dz = wx * s + wz * c;
        let t0 = 0, t1 = Infinity;
        if (Math.abs(dx) < 1e-9) { if (Math.abs(lx) > hw) return Infinity; }
        else { let ta = (-hw - lx) / dx, tb = (hw - lx) / dx; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        if (Math.abs(dz) < 1e-9) { if (Math.abs(lz) > hd) return Infinity; }
        else { let ta = (-hd - lz) / dz, tb = (hd - lz) / dz; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        return t0 <= t1 && t0 > 0 ? t0 : Infinity;
    }

    // Is the sphere (x, y, z, r) surely hidden from every eye within this.eps of the picture's?
    // (round 20: by the walls, or else by the terrain's horizon)
    hidden(x, y, z, r) {
        if (!this.ready) return false;
        const T = this._sph || (this._sph = new Float64Array(4));
        T[0] = x; T[1] = y; T[2] = z; T[3] = r;
        return this.hiddenAt(T, 0);
    }

    // (round 20, drive) The same for a sphere kept as four numbers in an array (S[o..o+3]: x, y, z, r). The culler asks
    // once for every instance in view; handing the four numbers over as arguments made four boxed numbers a call
    // (about 120 KB of garbage a frame while driving). An array and an index cost nothing.
    hiddenAt(S, o) {
        if (!this.ready) return false;
        this._t++;
        // (round 25: the two tests read the sphere from the array themselves: handed over as four fractions to calls the engine
        // does not build into this one, each was a new number object, for every instance the culler tested, every frame: the
        // largest share of the culler's garbage in round 25's allocation profile)
        if (this.wallsHide(S, o) || (this.tUsable && this.terrainHides(S, o))) { this._h++; return true; }
        return false;
    }

    wallsHide(S, o) {
        const x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3];
        const R = r + this.eps, ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
        const dx = x - ex, dz = z - ez, dh = Math.sqrt(dx * dx + dz * dz);
        const dmin = dh - R;
        if (dmin <= 1 || dmin <= this.minDepth) return false;
        const lowY = y - R - ey, highY = y + R - ey;
        const elLo = Math.atan2(lowY, lowY < 0 ? dmin : dh + R), elHi = Math.atan2(highY, highY > 0 ? dmin : dh + R);
        if (elLo < EL0 || elHi > EL1) return false;
        const a = Math.atan2(dz, dx), da = Math.asin(R / dh);
        const k0 = Math.floor((a - da) / CW), k1 = Math.floor((a + da) / CW);
        if (k1 - k0 >= COLS / 2) return false;
        const r0 = Math.floor((elLo - EL0) / RH), r1 = Math.min(ROWS - 1, Math.floor((elHi - EL0) / RH));
        // the coarse level first: all of it nearer than the sphere, hidden
        const D = this.depth, Cc = this.coarse;
        let coarseOk = true;
        const b0 = Math.floor(r0 / BY), b1 = Math.floor(r1 / BY), q0 = Math.floor(k0 / BX), q1 = Math.floor(k1 / BX);
        for (let by = b0; by <= b1 && coarseOk; by++) for (let q = q0; q <= q1; q++) { const bx = ((q % CB) + CB) % CB; if (!(Cc[by * CB + bx] < dmin)) { coarseOk = false; break; } }
        if (coarseOk) return true;
        if ((k1 - k0 + 1) * (r1 - r0 + 1) > 600) return false;
        for (let row = r0; row <= r1; row++) {
            const base = row * COLS;
            for (let k = k0; k <= k1; k++) { const col = ((k % COLS) + COLS) % COLS; if (!(D[base + col] < dmin)) return false; }
        }
        return true;
    }

    // (round 20) the terrain's horizon, from its own eye and with its own margin (tEye, tEps: see horizonStep):
    // the sphere's highest direction (its top over its nearest distance) under the horizon of every column it
    // covers, at the largest kept distance that is not beyond it
    terrainHides(S, o) {
        const x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3];
        if (this.tGroup && !this.tGroup.visible) return false;
        const E = this.tEye, R = r + this.tEps;
        const dx = x - E.x, dz = z - E.z, dh = Math.sqrt(dx * dx + dz * dz);
        const dmin = dh - R;
        if (dmin <= this.tMin) return false;
        let kb = Math.min(TK - 1, Math.floor(Math.log(dmin / TD0) / LOG_TDK));
        while (kb >= 0 && TDIST[kb] > dmin) kb--;
        if (kb < 0) return false;
        const highY = y + R - E.y, tanTop = highY / (highY > 0 ? dmin : dh + R);
        const a = Math.atan2(dz, dx), da = Math.asin(R / dh), TW = TAU / TCOLS;
        const k0 = Math.floor((a - da) / TW), k1 = Math.floor((a + da) / TW);
        if (k1 - k0 >= TCOLS / 2) return false;
        const TH = this.th;
        for (let k = k0; k <= k1; k++) { const col = ((k % TCOLS) + TCOLS) % TCOLS; if (!(TH[col * TK + kb] >= tanTop)) return false; }
        return true;
    }

    // (round 20) The same for a caller that decides outside the culler's pass (the people's renderer): only
    // when the eye it decides for is inside the picture's margin (the picture was drawn for eyes within
    // this.eps of where it was drawn; the culler keeps it so for the camera of the frame).
    hiddenFrom(eye, x, y, z, r) {
        if (!this.ready || !this.enabled) return false;
        const e = this.eye, dx = eye.x - e.x, dy = eye.y - e.y, dz = eye.z - e.z;
        if (dx * dx + dy * dy + dz * dz > this.eps * this.eps * 0.81) return false;
        return this.hidden(x, y, z, r);
    }

    // (round 20) The terrain's horizon round an eye (see the top of the file), built a slice of columns a frame
    // into a second array and swapped in whole when done, so it never costs more than a fraction of a
    // millisecond in one frame. It is drawn for its own eye (tEye) and margin (tEps: the picture's margin, 3 m
    // and a quarter of a second of the eye's speed more), so it holds for several pictures; the picture uses
    // it while every eye its margin allows is inside the horizon's (tUsable), and a new one is begun once the
    // eye has used up 40 % of the room. th[col * TK + k]: the tangent of the highest elevation every direction
    // of the terrain column surely meets the shrunk ground at, within TDIST[k]. sync: the whole of it now (tests).
    horizonStep(eye, sync = false) {
        const B = this.tb;
        if (!this.terrain || !this.city.terrain) { this.tReady = false; this.tUsable = false; return; }
        // (the room left: start a new one in time)
        if (!B.on) {
            const E = this.tEye, d = Math.hypot(eye.x - E.x, eye.y - E.y, eye.z - E.z);
            if (this.tReady && d + this.eps <= this.tEps - (this.tEps - this.eps) * 0.6) { this.tUsable = this.usable(); return; }
            if (!this.horizonBegin(eye, sync)) { this.tUsable = this.tReady && this.usable(); return; }
        }
        const t0 = performance.now();
        const n = sync ? TCOLS : TSLICE;
        for (let i = 0; i < n && B.col < TCOLS; i++) this.horizonCol(B.col++);
        this.stats.terrainMs += performance.now() - t0;
        if (B.col >= TCOLS) {
            // swap in
            const t = this.th; this.th = this.thB; this.thB = t;
            this.tEye.x = B.x; this.tEye.y = B.y; this.tEye.z = B.z; this.tEps = B.eps;
            this.tMin = B.tmin; this.tReady = B.cols > 0; B.on = false;
            this.stats.terrainCols = B.cols; this.stats.terrainBuilds++;
        }
        this.tUsable = this.tReady && this.usable();
    }
    usable() {
        const E = this.tEye, P = this.eye;
        return Math.hypot(P.x - E.x, P.y - E.y, P.z - E.z) + this.eps <= this.tEps;
    }
    // a new horizon for the eye: false when there is no ground worth it (the build is then not begun)
    horizonBegin(eye, sync) {
        const T = this.city.terrain, B = this.tb;
        if (!T || !T.grid || !T.plan || !T.plan.hm || !T.wd) { this.tReady = false; return false; }
        this.tGroup = T.group || null;
        if (T.group && !T.group.visible) return false;
        const ex = eye.x, ey = eye.y, ez = eye.z, plan = T.plan;
        const g0 = plan.heightAt ? plan.heightAt(ex, ez) : -Infinity;
        if (!(ey > g0 + 0.5)) { this.tReady = false; return false; }      // (at the ground or under it: nothing)
        const reach = Math.min(TREACH, (T.seenReach || 0) - 300);
        if (reach < 100) { this.tReady = false; return false; }
        const eps = sync ? this.eps : Math.min(14, this.eps + 3 + this.speed * 0.25);
        // a quick look at the chunks within reach: ground that rises no more than a few metres over the eye's own
        // hides nothing worth the walk
        const W = T.wd, span = W.chunk * W.cell;
        const ci0 = Math.max(0, Math.floor((ex - reach - W.x0) / span)), ci1 = Math.min(T.gcx - 1, Math.floor((ex + reach - W.x0) / span));
        const cj0 = Math.max(0, Math.floor((ez - reach - W.z0) / span)), cj1 = Math.min(T.gcz - 1, Math.floor((ez + reach - W.z0) / span));
        let hi = -Infinity;
        for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) { const c = T.grid[cj * T.gcx + ci]; if (c && c.maxH > hi) hi = c.maxH; }
        if (hi - eps < Math.min(ey, g0 + 2) + 4) { this.tReady = false; this.stats.terrainCols = 0; return false; }
        B.on = true; B.col = 0; B.x = ex; B.y = ey; B.z = ez; B.eps = eps; B.reach = reach; B.T = T; B.cols = 0; B.tmin = Infinity;
        return true;
    }
    horizonCol(col) {
        const B = this.tb, T = B.T, TH = this.thB, E = B.eps, ex = B.x, ey = B.y, ez = B.z;
        const TW = TAU / TCOLS, cw2 = Math.sin(TW / 2) * 1.02;
        const az = (col + 0.5) * TW, ca = Math.cos(az), sa = Math.sin(az);
        let best = -Infinity, kb = 0, any = false;
        const o = col * TK;
        for (let s = 2 * E + 2; s < B.reach;) {
            const st = Math.max(8, s * 0.08), e = s + st, um = s + st * 0.5;
            while (kb < TK && TDIST[kb] < e) TH[o + kb++] = best;
            // (round 25: the numbers go in and come back through a scratch array: as arguments and a return value of a call the
            // engine does not build into this loop, each was a new number object, 13 KB of garbage a frame while driving)
            const GA = this._ga || (this._ga = new Float64Array(4));
            GA[0] = ex + ca * um; GA[1] = ez + sa * um; GA[2] = e * cw2 + st * 0.5 + E;
            this.groundMinA(T, GA);
            const L = GA[3] - E;
            if (L > -1e8) {
                const thr = (L - ey) / (L >= ey ? s : e);
                if (thr > best) { best = thr; if (!any && thr > -0.6) { any = true; if (e < B.tmin) B.tmin = e; } }
            }
            s = e;
        }
        while (kb < TK) TH[o + kb++] = best;
        if (any) B.cols++;
    }

    // The lowest height of the drawn terrain within hs metres (a square) of (x, z); -Infinity where a chunk is
    // not drawn. The height map's lowest corner of every 16 m cell (and of every 64 m cell, for the wide
    // squares far out), kept per 256 m chunk once worked out.
    groundMin(T, x, z, hs) { const A = this._ga2 || (this._ga2 = new Float64Array(4)); A[0] = x; A[1] = z; A[2] = hs; this.groundMinA(T, A); return A[3]; }
    // (round 25) the same, by array: A = [x, z, hs, answer]
    groundMinA(T, A) {
        const x = A[0], z = A[1], hs = A[2];
        A[3] = -Infinity;
        const W = T.wd, coarse = hs > 24, cs = W.cell * (coarse ? 16 : 4);
        const per = coarse ? W.chunk >> 4 : W.chunk >> 2, base = coarse ? (W.chunk >> 2) * (W.chunk >> 2) : 0;
        const I0 = Math.floor((x - hs - W.x0) / cs), I1 = Math.floor((x + hs - W.x0) / cs);
        const J0 = Math.floor((z - hs - W.z0) / cs), J1 = Math.floor((z + hs - W.z0) / cs);
        if (I0 < 0 || J0 < 0) return;
        let m = Infinity;
        for (let J = J0; J <= J1; J++) {
            const cj = Math.floor(J / per);
            if (cj >= T.gcz) return;
            for (let I = I0; I <= I1; I++) {
                const ci = Math.floor(I / per);
                if (ci >= T.gcx) return;
                const key = cj * T.gcx + ci, c = T.grid[key];
                if (!c || !((c.near && c.near.visible) || (c.far && c.far.visible))) return;
                const mins = this.tCache[key] || this.chunkMins(T, c, key);
                const v = mins[base + (J - cj * per) * per + (I - ci * per)];
                if (v < m) m = v;
            }
        }
        A[3] = m;
    }
    chunkMins(T, c, key) {
        if (this.tCached > 600) { this.tCache.length = 0; this.tCached = 0; }
        const W = T.wd, per = W.chunk >> 2, hm = T.plan.hm, NX = W.nx, NZ = W.nz, p4 = per >> 2;
        const a = new Float32Array(per * per + p4 * p4).fill(Infinity);
        for (let b = 0; b < per; b++) for (let q = 0; q < per; q++) {
            let m = Infinity;
            const i0 = c.i0 + q * 4, j0 = c.j0 + b * 4;
            for (let j = j0; j <= j0 + 4; j++) {
                const jj = Math.min(NZ - 1, j) * NX;
                for (let i = i0; i <= i0 + 4; i++) { const h = hm[jj + Math.min(NX - 1, i)]; if (h < m) m = h; }
            }
            a[b * per + q] = m;
            const o = per * per + (b >> 2) * p4 + (q >> 2);
            if (m < a[o]) a[o] = m;
        }
        this.tCache[key] = a; this.tCached++;
        return a;
    }

    // After a view was built: the counts of that build (for the tests).
    endBuild() { this.stats.tested = this._t; this.stats.hidden = this._h; this._t = 0; this._h = 0; }

    report() { const s = this.stats; return { ready: this.ready, eps: +this.eps.toFixed(2), terrain: this.tUsable ? s.terrainCols : 0, terrainBuilds: s.terrainBuilds, terrainMsPerBuild: s.terrainBuilds ? +(s.terrainMs / s.terrainBuilds).toFixed(2) : 0, occluders: s.occluders, candidates: this.nc, tested: s.tested, hidden: s.hidden, setsHidden: s.setsHidden, smallHidden: s.smallHidden || 0, draws: s.draws, lastDrawMs: +s.lastDrawMs.toFixed(2), meanDrawMs: s.draws ? +(s.drawMs / s.draws).toFixed(2) : 0 }; }
}

// The directions the camera sees on the ground, as a wedge round its heading: for the
// streaming. cam: a three.js camera (perspective). Returns { x, z, fx, fz, cosHalf, all }
// (all: the whole circle, the camera looks nearly straight up or down).
export function viewWedge(cam, out = {}, marginRad = 0.35) {
    const e = cam.matrixWorld.elements;
    // the camera looks down its -z
    const fx = -e[8], fy = -e[9], fz = -e[10];
    const h = Math.hypot(fx, fz);
    out.x = e[12]; out.z = e[14];
    const halfV = (cam.fov || 60) * Math.PI / 360, halfH = Math.atan(Math.tan(halfV) * (cam.aspect || 1.7));
    // looking down (or up) further than half the view: the frustum holds the vertical, every direction is seen
    const pitch = Math.atan2(Math.abs(fy), h);
    if (h < 1e-3 || pitch + halfV >= Math.PI / 2 - 0.05) { out.all = true; out.fx = 0; out.fz = 1; out.cosHalf = -1; return out; }
    out.all = false;
    out.fx = fx / h; out.fz = fz / h;
    // a pitched camera sees a wider wedge on the ground than its horizontal angle: the corner rays
    const corner = Math.atan(Math.tan(halfH) / Math.cos(pitch + halfV));
    const half = Math.min(Math.PI, Math.max(halfH, corner) + marginRad);
    out.cosHalf = Math.cos(half);
    out.half = half;
    return out;
}

// Is a circle (x, z, rad) at least partly inside the wedge?
export function inWedge(w, x, z, rad) {
    if (!w || w.all) return true;
    const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz);
    if (d <= rad) return true;
    const cosA = (dx * w.fx + dz * w.fz) / d;
    const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
    return a - Math.asin(Math.min(1, rad / d)) <= w.half;
}
