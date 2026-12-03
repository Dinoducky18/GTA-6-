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

const TAU = Math.PI * 2;
export const EPS = 4.0;            // metres the eye may move before the picture is redrawn (render/instcull.js redraws at 3.6)
const COLS = 512, ROWS = 48;
const EL0 = -1.15, EL1 = 1.25;      // elevation range of the picture (radians); outside it everything is visible
const CW = TAU / COLS, RH = (EL1 - EL0) / ROWS;
const BX = 8, BY = 8;               // a coarse level: the furthest depth of 8 x 8 cells
const CB = COLS / BX, RB = ROWS / BY;
const MAX_OCC = 320;                // walls drawn at most (the nearest, biggest)
const MIN_SIDE = 2 * EPS + 4;       // metres: a building narrower than this on a side is no wall (it shrinks to nothing)
const MIN_H = EPS * 2 + 4;          // and one lower than this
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
        this.cands = [];                // walls as the mesh had them at its last refresh: [x, z, hw, hd, cos, sin, y0, y1] * n
        this.nc = 0;
        this.srcVer = -1;
        this.version = 0;               // goes up each time the picture is redrawn (the culler then rebuilds its view)
        this.minDepth = Infinity;
        this.reach = 520;               // metres: walls further than this are not drawn
        this.stats = { draws: 0, occluders: 0, tested: 0, hidden: 0, drawMs: 0, lastDrawMs: 0, setsHidden: 0 };
        this._t = 0; this._h = 0;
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
        const far = Math.hypot(eye.x - this.eye.x, eye.y - this.eye.y, eye.z - this.eye.z) > EPS * 0.75;
        let changed = false;
        if (ver !== this.srcVer) { this.gather(f); this.srcVer = ver; changed = true; }
        // a building taken out since (its interior opened, fallen): drawn again without it
        if (!changed && this.nc && f.dirty) changed = this.prune();
        if (changed || far || moved || !this.ready) { this.draw(eye); return true; }
        return false;
    }

    // The walls the buildings' mesh is drawing now: those of its last refresh (within its
    // radius of where it refreshed, not taken out, and only if nothing was cut off by its
    // capacity), within reach of the eye plus room for moving.
    gather(f) {
        const C = this.cands;
        let n = 0;
        this.items = this.items || [];
        const items = this.items;
        items.length = 0;
        if (f.mesh.count >= f.capacity || !f.mesh.visible) { this.nc = 0; return; }
        const r = f.radius - 2, lx = f.lastX, lz = f.lastZ;
        const blank = f.blank && f.blank.size ? f.blank : null, dropped = f.dropped && f.dropped.size ? f.dropped : null;
        const reach = this.reach + 260;
        const cam = this.city._visEye || { x: lx, z: lz }, plan = this.city.plan;
        for (const d of f.chunks.values()) {
            if (Math.hypot(d.cx - cam.x, d.cz - cam.z) - d.rad > reach) continue;
            const it = d.items, m = d.mats;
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
                C[k] = b.x; C[k + 1] = b.z; C[k + 2] = b.w / 2; C[k + 3] = b.d / 2;
                C[k + 4] = Math.cos(b.rot || 0); C[k + 5] = Math.sin(b.rot || 0);
                // (a building that stands on the ground has earth below it: its wall goes on down, see GROUNDED)
                const grounded = b.bury > 0.05 || (plan && plan.heightAt && b.y0 <= plan.heightAt(b.x, b.z) + 0.3);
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
        const order = this._order || (this._order = []);
        order.length = 0;
        for (let i = 0; i < n; i++) {
            const k = i * 8, dx = C[k] - ex, dz = C[k + 1] - ez, d = Math.hypot(dx, dz);
            const hw = C[k + 2] - EPS, hd = C[k + 3] - EPS;
            if (d - Math.hypot(C[k + 2], C[k + 3]) > this.reach) continue;
            const top = C[k + 7] - EPS - ey;
            if (top < -d * 1.2) continue;          // (far below a high eye: hides little)
            const score = Math.min(hw, hd) * Math.max(1, Math.min(C[k + 7] - Math.max(C[k + 6], -5), 60)) / Math.max(10, d * d);
            order.push(score, i);
        }
        // (pairs: sort the indices by score)
        const idx = this._idx || (this._idx = []);
        idx.length = 0;
        for (let j = 0; j < order.length; j += 2) idx.push(j);
        idx.sort((a, b) => order[b] - order[a]);
        let drawn = 0;
        for (let j = 0; j < idx.length && drawn < MAX_OCC; j++) if (this.wall(order[idx[j] + 1] * 8, ex, ey, ez)) drawn++;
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
        const C = this.cands, D = this.depth;
        const hw = C[k + 2] - EPS, hd = C[k + 3] - EPS;
        const y0 = C[k + 6] === GROUNDED ? GROUNDED : C[k + 6] + EPS, y1 = C[k + 7] - EPS;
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

    // Is the sphere (x, y, z, r) surely hidden from every eye within EPS of the picture's?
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
        const x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3];
        this._t++;
        const R = r + EPS, ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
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
        if (coarseOk) { this._h++; return true; }
        if ((k1 - k0 + 1) * (r1 - r0 + 1) > 600) return false;
        for (let row = r0; row <= r1; row++) {
            const base = row * COLS;
            for (let k = k0; k <= k1; k++) { const col = ((k % COLS) + COLS) % COLS; if (!(D[base + col] < dmin)) return false; }
        }
        this._h++;
        return true;
    }

    // After a view was built: the counts of that build (for the tests).
    endBuild() { this.stats.tested = this._t; this.stats.hidden = this._h; this._t = 0; this._h = 0; }

    report() { const s = this.stats; return { ready: this.ready, occluders: s.occluders, candidates: this.nc, tested: s.tested, hidden: s.hidden, setsHidden: s.setsHidden, smallHidden: s.smallHidden || 0, draws: s.draws, lastDrawMs: +s.lastDrawMs.toFixed(2), meanDrawMs: s.draws ? +(s.drawMs / s.draws).toFixed(2) : 0 }; }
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
