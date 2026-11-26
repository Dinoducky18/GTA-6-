// Hair, looked at and measured (full build; the studio's bare stage, fixed time steps).
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/hair_look.mjs [folder for pictures]
//   NH_ONLY=walk,run node ...       only those scenes (also: events, cost)     NH_GROUPS=hang   only those groups of four
//   NH_NOSHOTS=1   numbers only
//   NH_W=960 NH_H=540               size of the pictures
//   NH_SHOTS=web/test/shots/hair    where the pictures go (default)
//
// Four people at a time (the strand simulation runs for the nearest four) stand in a row, each
// with a different cut, and are put through the list of scenes below: standing, walking,
// running, sprinting, turning the head and the body quickly, jumping and landing, falling,
// being hit, riding in a car (shut, and open) and on a motorbike, swimming, wind, gale and
// rain, hats, hoods, helmets and masks, a change of character, a teleport and a long frame.
// For every scene it prints numbers and takes a picture that must be looked at:
//
//   pen     deepest a strand point sits inside the head, neck, shoulders or back (mm; the bar is 5)
//   len     biggest change of a strand's length against its rest length (%; the bar is 3, at
//           rest the longest may be 1 % over)
//   calm    how fast the hair still moves (m/s, mean over its points) 1.5 s after the head and
//           body stopped (the bar is 0.05: no endless jelly)
//   bad     strands with a point that is not a number, or farther from its root than the
//           strand is long: they must be none, also in the frame after a teleport and a 0.5 s frame
//   ms      script time of the hair for a head and a frame (hair.update, per simulated head)
//
// Exit code 1 if a bar is missed, 0 if all held. Pictures: <folder>/hair_<scene>_<group>.png
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const outDir = path.resolve(process.argv[2] || process.env.NH_SHOTS || path.join(here, 'shots', 'hair'));
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(outDir, { recursive: true });
const W = +(process.env.NH_W || 960), H = +(process.env.NH_H || 540);
const only = process.env.NH_ONLY ? process.env.NH_ONLY.split(',') : null;
const onlyGroups = process.env.NH_GROUPS ? process.env.NH_GROUPS.split(',') : null;      // e.g. hang,hatsA
const BAR = { pen: 5, len: 3, restLen: 1, calm: 0.05 };

// ---------------------------------------------------------------------------------------- the page side
function pageLib(BAR) {
    const S = window.__NH_STUDIO, T = S.THREE;
    const HL = (window.HL = {});
    const CH = ['mara', 'dez', 'lena', 'tomas'];
    const HAT = { cap: { kind: 'cap', c: [0x20242a, 0x20242a, 0x20242a] }, beanie: { kind: 'beanie', c: [0x7a2a2a, 0x7a2a2a, 0x7a2a2a] }, hardhat: { kind: 'hardhat', c: [0xe8c818, 0xe8c818, 0xe8c818] }, helmet: { kind: 'helmet', c: [0x1a1a1c, 0x1a1a1c, 0x1a1a1c] }, fedora: { kind: 'fedora', c: [0x6a5238, 0x6a5238, 0x6a5238] }, bandana: { kind: 'bandana', c: [0xb02a2a, 0xb02a2a, 0xb02a2a] }, facemask: { kind: 'facemask', c: [0x8ac4dc, 0xf0f0f0, 0] }, balaclava: { kind: 'balaclava', c: [0x18181a, 0x18181a, 0] } };
    const COL = [0x3a2412, 0x15110e, 0xc8a050, 0x5a3418];
    // the groups of four: [hair style, beard, hat]
    HL.groups = {
        hang: [['long'], ['ponytail', 'moustache'], ['bob'], ['braids', 'goatee']],
        soft: [['dreads'], ['curls', 'shortbeard'], ['bun'], ['fringe', 'fullbeard']],
        stiff: [['afro'], ['mohawk', 'stubble'], ['undercut'], ['short', 'goatee']],
        short: [['cropped'], ['buzz', 'fullbeard'], ['receding'], ['short']],
        hatsA: [['long', 'none', 'cap'], ['ponytail', 'none', 'beanie'], ['bob', 'none', 'hardhat'], ['curls', 'none', 'fedora']],
        hatsB: [['long', 'none', 'helmet'], ['short', 'fullbeard', 'balaclava'], ['bun', 'none', 'bandana'], ['dreads', 'none', 'facemask']],
    };
    const styleOf = (spec, i) => {
        const [hs, beard, hat] = spec, male = i === 1 || i === 3, h = hat ? HAT[hat] : null;
        const covered = hat === 'balaclava' ? 2 : hat === 'facemask' || hat === 'bandana' ? 1 : 0;
        const hatKind = hat && covered === 0 ? hat : null;
        return { hairStyle: hs, hairColor: COL[i], beard: male ? beard || 'none' : 'none', stubble: male && beard === 'stubble' ? 0.6 : 0, hat: hatKind, covered, props: h ? [h] : [], hatColor: hat === 'fedora' ? h.c[0] : undefined, brow: 1 };
    };
    // ------------------------------------------------------------------------------------ setup
    // layout 'x': side by side, walking +z (a camera behind); 'z': one behind the other, walking +x (seen from the side)
    HL.setup = (group, layout = 'x', rest = {}) => {
        S.clear(); S.paused = true; S.hold = true; S.time = 3; S.quality = 'ultra'; S.pool && S.pool.setQuality('ultra');
        S.wind(0, 0, 0); S.pool && (S.pool.hair.rain = 0);
        HL.layout = layout; HL.group = group; HL.spec = HL.groups[group];
        HL.ps = HL.spec.map((sp, i) => {
            const x = layout === 'x' ? (i - 1.5) * 0.8 : (i - 1.5) * 1.0, z = 0;
            const p = S.person(x, z, layout === 'x' ? 0 : Math.PI / 2, 'stand', {}, null, { id: CH[i], style: styleOf(sp, i) });
            p.fig.hero = true; p.i = i; p.t = 0; p.x0 = x; p.z0 = z;
            return p;
        });
        HL.time = 0; HL.rest = {};
        S.run(0.3); S.paused = true;
        HL.cache = HL.ps.map(() => null);
        return HL.ps.length;
    };
    HL.restyle = (specs) => { HL.ps.forEach((p, i) => { p.fig.setLook({ id: CH[i], style: styleOf(specs[i], i) }); }); };
    // ------------------------------------------------------------------------------------ measuring
    const hair = () => S.pool.hair, v1 = new T.Vector3(), q1 = new T.Quaternion(), shp = new Float32Array(29), spl = new Float32Array(6);
    const NP = 10, GW = 1024, ROWS = 4;
    HL.bodyShapes = null;
    // (the guides of a figure: the active ones and each one's rest length)
    const info = (p) => {
        const h = hair(), ins = h.inspect(p.fig);
        if (!ins) return null;
        let c = HL.cache[p.i];
        if (!c || c.inf !== ins.inf) {
            const inf = ins.inf, rest = ins.rest, r0 = ins.r0, gs = [];
            for (let g = 0; g < 256; g++) { if (g >= inf.nG && g < 192) { g = 191; continue; } if (g >= 192 + inf.nB) break; gs.push(g); }
            const Lr = gs.map((g) => { let L = 0; for (let i = 1; i < NP; i++) { const a = r0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4, b = a - 4; L += Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]); } return L; });
            c = HL.cache[p.i] = { inf, gs, Lr, prev: null, speeds: [] };
        }
        return { ins, c };
    };
    HL.shapeFn = S.bodyShapes ? (F, out) => { S.bodyShapes(F, out); return { n: S.NSHAPE }; } : null;
    // one sample of everything we check, for the figure of person p (a figure with no strand slot gives null)
    HL.sample = (p, dt) => {
        const o = info(p);
        if (!o) return null;
        const { ins, c } = o, pos = ins.pos, inf = ins.inf, fig = p.fig, F = fig.f;
        const out = { pen: 0, len: 0, restLen: 0, bad: 0, speed: 0 };
        if (window.__dbg) void 0;
        const shapes = HL.shapeFn ? HL.shapeFn(F, shp) : null, seat = shapes && fig.parent && fig.hairSeat && S.seatPlane ? S.seatPlane(F, shp, spl) : null;
        const hq = F.head.q, hp = F.head.p, R = fig.h.shape.rest, hb = S.pool.humans.bone.head * 7, rx = R[hb], ry = R[hb + 1], rz = R[hb + 2];
        q1.copy(hq).invert();
        const Cc = inf.C, Rr = inf.R, Rm = (Rr.x + Rr.y + Rr.z) / 3, rest = ins.rest, r0s = ins.r0;
        let n = 0, sp = 0;
        if (!c.prev || c.prev.length !== pos.length) c.prev = new Float32Array(pos.length);
        c.gs.forEach((g, k) => {
            let L = 0, bad = false;
            const o0 = g * NP * 3, x0 = pos[o0], y0 = pos[o0 + 1], z0 = pos[o0 + 2];
            for (let i = 0; i < NP; i++) {
                const o = o0 + i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
                if (!(Math.abs(x) < 1e5 && Math.abs(y) < 1e5 && Math.abs(z) < 1e5)) { bad = true; continue; }
                if (i > 0) {
                    const sl = Math.hypot(x - pos[o - 3], y - pos[o - 2], z - pos[o - 1]);
                    L += sl;
                    if (inf.segs && window.__dbg) { const e = Math.abs(sl - inf.segs[g * NP + i]); if (e > (out.segErr || 0)) { out.segErr = e; out.segWhere = `guide ${g} point ${i} length ${(sl * 1000).toFixed(1)} mm, rest ${(inf.segs[g * NP + i] * 1000).toFixed(1)} mm`; } }
                    if (Math.hypot(x - x0, y - y0, z - z0) > c.Lr[k] * 1.25 + 0.02) bad = true;
                    // the head: an ellipsoid in the head's frame, as far in as this point rests
                    v1.set(x - hp.x, y - hp.y, z - hp.z).applyQuaternion(q1);
                    const ex = (v1.x + rx - Cc.x) / Rr.x, ey = (v1.y + ry - Cc.y) / Rr.y, ez = (v1.z + rz - Cc.z) / Rr.z, el = Math.hypot(ex, ey, ez);
                    const lim = Math.min(1.03, inf.er[g * NP + i] * 0.985);
                    if (el < lim) { const pn = (lim - el) * Rm * 1000; if (pn > out.pen) { out.pen = pn; out.where = `head guide ${g} point ${i}`; if (window.__dbg && pn > 5) out.psnap = { g, i, head: true, els: Array.from({ length: NP }, (_, j) => { v1.set(pos[o0 + j * 3] - hp.x, pos[o0 + j * 3 + 1] - hp.y, pos[o0 + j * 3 + 2] - hp.z).applyQuaternion(q1); return +Math.hypot((v1.x + rx - Cc.x) / Rr.x, (v1.y + ry - Cc.y) / Rr.y, (v1.z + rz - Cc.z) / Rr.z).toFixed(3); }), lims: Array.from({ length: NP }, (_, j) => +Math.min(1.03, inf.er[g * NP + j] * 0.985).toFixed(3)), seg: Array.from(inf.segs.slice(g * NP, g * NP + NP), (v) => +v.toFixed(4)), len: Array.from({ length: NP }, (_, j) => j ? +Math.hypot(pos[o0 + j * 3] - pos[o0 + j * 3 - 3], pos[o0 + j * 3 + 1] - pos[o0 + j * 3 - 2], pos[o0 + j * 3 + 2] - pos[o0 + j * 3 - 1]).toFixed(4) : 0), steps: ins.st.steps }; } }
                    if (seat && !inf.pin[g] && y > F.chest.p.y - 0.15) { const sw = (y - (F.neck.p.y - 0.12)) * 5, dd = (x - spl[0]) * spl[3] + (y - spl[1]) * spl[4] + (z - spl[2]) * spl[5] + (sw < 0 ? 0 : sw > 1 ? 0.14 : sw * 0.14); if (dd < 0 && -dd * 1000 > out.pen) { out.pen = -dd * 1000; out.where = `seat guide ${g} point ${i}`; } }
                    if (shapes && !inf.pin[g]) {
                        const lyH = v1.y + ry - Cc.y;      // (the neck counts only below the skull, as in the game)
                        for (let s = 0; s < shapes.n; s++) {
                            if (s === 0 && lyH > -1.12 * Rr.y) continue;
                            const so = s * 7, ax = shp[so], ay = shp[so + 1], az = shp[so + 2], bx = shp[so + 3] - ax, by = shp[so + 4] - ay, bz = shp[so + 5] - az;
                            let t = ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
                            const d = Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t);
                            if (d < shp[so + 6]) { const pn = (shp[so + 6] - d) * 1000; if (pn > out.pen) { out.pen = pn; out.where = `shape ${s} guide ${g} point ${i}`; if (window.__dbg && pn > 5) out.psnap = { g, i, s, pts: Array.from(pos.slice(o0, o0 + NP * 3), (v) => +v.toFixed(4)), shape: Array.from(shp.slice(s * 7, s * 7 + 7), (v) => +v.toFixed(4)), head: [hp.x, hp.y, hp.z].map((v) => +v.toFixed(4)), lyH: +lyH.toFixed(4), Rr: [Rr.x, Rr.y, Rr.z].map((v) => +v.toFixed(4)), seg: Array.from(inf.segs.slice(g * NP, g * NP + NP), (v) => +v.toFixed(4)), pin: inf.pin[g], stiff: Array.from(inf.stiff.slice(g * NP, g * NP + NP), (v) => +v.toFixed(2)) }; } }
                        }
                    }
                    if (dt > 0) {
                        // (how the point moves against where the head alone would carry it: the head's own movement is not the hair's)
                        const ra = r0s + ((g >> 6) * GW + (g & 63) * 16 + i) * 4;
                        v1.set(rest[ra] - rx, rest[ra + 1] - ry, rest[ra + 2] - rz).applyQuaternion(hq);
                        const ex2 = x - (v1.x + hp.x), ey2 = y - (v1.y + hp.y), ez2 = z - (v1.z + hp.z);
                        if (c.prevOK) { sp += Math.hypot(ex2 - c.prev[o], ey2 - c.prev[o + 1], ez2 - c.prev[o + 2]) / dt; n++; }
                        c.prev[o] = ex2; c.prev[o + 1] = ey2; c.prev[o + 2] = ez2;
                    }
                }
            }
            if (window.__dbg && (L - c.Lr[k]) / Math.max(c.Lr[k], 0.03) > 0.1 && !out.snap) { out.snap = { g, pts: Array.from(pos.slice(o0, o0 + NP * 3), (v) => +v.toFixed(3)), vel: ins.prev ? Array.from(ins.prev.slice(o0, o0 + NP * 3), (v) => +v.toFixed(2)) : null, shapes: shapes ? Array.from(shp.slice(0, 29), (v) => +v.toFixed(3)) : null, plane: Array.from(spl, (v) => +v.toFixed(3)), head: [F.head.p.x, F.head.p.y, F.head.p.z].map((v) => +v.toFixed(3)), chest: [F.chest.p.x, F.chest.p.y, F.chest.p.z].map((v) => +v.toFixed(3)), seat: !!seat, el: [0, 1, 2].map((i) => { v1.set(pos[o0 + i * 3] - hp.x, pos[o0 + i * 3 + 1] - hp.y, pos[o0 + i * 3 + 2] - hp.z).applyQuaternion(q1); return +Math.hypot((v1.x + rx - Cc.x) / Rr.x, (v1.y + ry - Cc.y) / Rr.y, (v1.z + rz - Cc.z) / Rr.z).toFixed(4); }), er: [1, 2, 3].map((i) => +inf.er[g * NP + i].toFixed(4)), stiff: [1, 2, 3].map((i) => +inf.stiff[g * NP + i].toFixed(3)), seg1: inf.segs ? +inf.segs[g * NP + 1].toFixed(5) : null, tg0: ins.st.tg ? Array.from(ins.st.tg.slice(o0, o0 + 6), (v) => +v.toFixed(4)) : null, pos0: Array.from(pos.slice(o0, o0 + 6), (v) => +v.toFixed(4)), steps: ins.st.steps, jumped: ins.st.jumped }; }
            const d = (L - c.Lr[k]) / Math.max(c.Lr[k], 0.03);      // (a strand under 3 cm is judged against 3 cm: 3 % of a 4 mm hair is a tenth of a millimetre)
            out.len = Math.max(out.len, Math.abs(d) * 100); out.restLen = Math.max(out.restLen, d * 100);
            if (bad || !(L > 0)) out.bad++;
        });
        c.prevOK = true;
        out.speed = n ? sp / n : 0;
        return out;
    };
    // distance of the simulated points from where the same points rest (the cards and shells draw those)
    HL.restDev = (p) => {
        const o = info(p);
        if (!o) return null;
        const { ins, c } = o, pos = ins.pos, rest = ins.rest, r0 = ins.r0, F = p.fig.f, R = p.fig.h.shape.rest, hb = S.pool.humans.bone.head * 7;
        let sum = 0, n = 0, max = 0;
        for (const g of c.gs) for (let i = 1; i < NP; i++) {
            const a = r0 + ((g >> 6) * GW + (g & 63) * 16 + i) * 4;
            v1.set(rest[a] - R[hb], rest[a + 1] - R[hb + 1], rest[a + 2] - R[hb + 2]).applyQuaternion(F.head.q).add(F.head.p);
            const o3 = (g * NP + i) * 3, d = Math.hypot(pos[o3] - v1.x, pos[o3 + 1] - v1.y, pos[o3 + 2] - v1.z);
            sum += d * d; n++; max = Math.max(max, d);
        }
        return { rms: Math.sqrt(sum / Math.max(1, n)) * 100, max: max * 100 };
    };
    // ------------------------------------------------------------------------------------ scenes
    const rate = (p, v, dt, yawAdd = 0) => { const f = p.fig; f.yaw += yawAdd * dt; f.pos.x += Math.sin(f.yaw) * v * dt; f.pos.z += Math.cos(f.yaw) * v * dt; };
    const SC = {};
    const walkAt = (v) => ({ secs: 5, stop: 3.5, drive(p, t, dt) { if (t < 3.5) { p.walk = v; rate(p, v, dt); } else { p.walk = 0; p.clip = 'stand'; } } });
    SC.stand = { secs: 5, stop: 0, drive() {} };
    SC.walk = walkAt(1.5);
    SC.run = walkAt(4.2);
    SC.sprint = walkAt(7);
    SC.headturn = { secs: 5, stop: 2, edges: [0], drive(p, t) { p.after = (q) => { if (t < 2) { q.fig.pose[10] = Math.sin(t * 3.4) * 1.0; q.fig.pose[9] = Math.sin(t * 1.7) * 0.2; } }; } };
    SC.bodyturn = { secs: 5, stop: 1.6, edges: [0.3, 0.65, 1.0, 1.25], drive(p, t, dt) { const s = p.i % 2 ? -1 : 1; if (t > 0.3 && t < 0.65) p.fig.yaw += s * 8 * dt; if (t > 1.0 && t < 1.25) p.fig.yaw -= s * 9 * dt; } };
    SC.jump = { secs: 5, stop: 1.6, edges: [0.5, 1.42], drive(p, t, dt) {
        const f = p.fig, t0 = 0.5, v0 = 4.6, tau = t - t0;
        if (tau < 0) return;
        const y = v0 * tau - 4.9 * tau * tau;
        if (y > 0 && tau < 2 * v0 / 9.8) { f.pos.y = y; p.clip = 'air'; p.arg = { vy: v0 - 9.8 * tau }; } else { f.pos.y = 0; p.clip = 'land'; p.arg = { v: 8, t: t - (t0 + 2 * v0 / 9.8) }; }
    } };
    SC.fall = { secs: 5, stop: 3.2, edges: [0.5], drive(p, t, dt) { if (!p.falling && t > 0.5) S.knock(p, 3.5 * (p.i % 2 ? -1 : 1), 1.8, 2.5); } };
    SC.hit = { secs: 5, stop: 1.2, edges: [0.5, 0.65], drive(p, t, dt) {
        const f = p.fig;
        if (t > 0.5 && t < 0.65) f.pos.z -= 5 * dt;
        p.after = (q) => { const k = t > 0.5 ? Math.exp(-(t - 0.5) * 5) : 0; q.fig.pose[9] = -0.6 * k; q.fig.pose[6] = 0.5 * k; q.fig.pose[10] = (p.i % 2 ? -1 : 1) * 0.5 * k; };
    } };
    SC.wind = { secs: 5, stop: 0, setup() { S.wind(5, 2, 1); }, drive() {} };
    SC.gale = { secs: 5, stop: 0, setup() { S.wind(14, 5, 1); }, drive() {} };
    SC.rain = { secs: 25, stop: 0, setup() { S.wind(2, 1, 1); S.pool.hair.rain = 1; for (const p of HL.ps) p.fig.wet = 0; }, drive() {} };
    // in a car (shut: the air goes with it; open: roof down or windows open) and on a bike
    const ride = (clip, shelter, top, seat) => ({ secs: 6, stop: 5, edges: [3.5, 4.6], drive(p, t, dt) {
        const f = p.fig, v = t < 3.5 ? Math.min(top, t * top / 3) : Math.max(0, top - (t - 3.5) * top / 1.1);
        p.clip = clip; p.arg = { lat: 0, brake: t > 3.5 ? 1 : 0, throttle: t < 3.5 ? 1 : 0, steer: 0 };
        p.zz = (t < 0.02 ? 0 : p.zz || 0) + v * dt;
        if (!p.M) p.M = new T.Matrix4();
        p.M.makeTranslation(p.x0, 0, p.zz); f.parent = p.M; f.pos.set(0, 0.45, 0); f.yaw = 0; f.hairShelter = shelter; f.hairSeat = seat;
    } });
    SC.carShut = ride('drive', 1, 22, 1);
    SC.carOpen = ride('drive', 0, 22, 1);
    SC.bike = ride('ride', 0, 25, 0);
    SC.swim = { secs: 5, stop: 0, drive(p, t, dt) { p.clip = 'swim'; p.arg = {}; p.fig.pos.y = -0.35; p.fig.pos.z += 0.9 * dt; p.fig.wet = 1; p.fig.hairWet = 1; } };
    // (further from the camera than the strands' full rate: the hair there is simulated one step a frame at most)
    SC.far = { secs: 5, stop: 3.5, camScale: 2.6, drive(p, t, dt) { if (t < 3.5) { p.walk = 2.4; rate(p, 2.4, dt); } else { p.walk = 0; p.clip = 'stand'; } } };
    // (the same at the frame rates of a weak laptop)
    SC.walk30 = { ...walkAt(1.5), dt: 1 / 30 };
    SC.run30 = { ...walkAt(4.2), dt: 1 / 30 };
    SC.run17 = { ...walkAt(4.2), dt: 0.059 };
    SC.sprint17 = { ...walkAt(7), dt: 0.059 };
    SC.headturn17 = { ...SC.headturn, dt: 0.059 };
    SC.hats = { secs: 5, stop: 3.5, drive(p, t, dt) { if (t < 3.5) { p.walk = 2.4; rate(p, 2.4, dt); } else { p.walk = 0; p.clip = 'stand'; } } };
    HL.scenes = Object.keys(SC);
    HL.sc = SC;
    // ------------------------------------------------------------------------------------ running one
    HL.run = (name, o = {}) => {
        const sc = SC[name], dt = o.dt || sc.dt || 1 / 60, ps = HL.ps, h0 = S.pool.hair;
        HL.camScale = sc.camScale || 1;
        for (const p of ps) { p.t = 0; p.walk = 0; p.clip = 'stand'; p.arg = {}; p.after = null; p.before = null; p.falling = false; p.getUp = undefined; p.fig.pos.set(p.x0, 0, p.z0); p.fig.yaw = HL.layout === 'x' ? 0 : Math.PI / 2; p.fig.pose.fill(0); p.fig.wet = 0; p.fig.hairShelter = 0; p.fig.hairSeat = 0; p.fig.hairWet = 0; p.fig.parent = null; p.zz = 0; }
        S.wind(0, 0, 0); h0.rain = 0;
        for (const s of h0.state) s.fresh = true;
        S.paused = true;
        // (half a second of standing still first: the strands at rest)
        const follow = () => HL.cam(HL.layout === 'x' ? 'back' : 'side');
        follow();
        for (let k = 0; k < 30; k++) S.step(dt);
        // (after the stop the pose is held exactly: the head's own idle sway is not the hair's: what the hair does then is its own)
        for (const p of ps) { p.frozen = null; p.before = (q, d) => { q.t += d; sc.drive(q, q.t, d); if (q.t > (sc.stop || 0) + 0.4) { if (!q.frozen) { q.frozen = q.fig.pose.slice(); q.holdPose = (qq) => qq.fig.pose.set(q.frozen); } q.after = q.holdPose; } }; }
        if (sc.setup) sc.setup();
        for (const p of ps) p.fig.hairWet = 0;
        const res = ps.map(() => ({ pen: 0, len: 0, restLen: 0, bad: 0, calm: null, calm0: 0, speeds: [], slot: 0 }));
        const secs = Math.max(sc.secs || 5, (sc.stop || 0) + 2.3), steps = Math.round((o.until !== undefined ? o.until : secs) / dt), stopStep = Math.round((sc.stop || 0) / dt);
        let ms = 0, msN = 0;
        const hair0 = S.pool.hair;
        for (let k = 0; k < steps; k++) {
            follow();      // (the camera goes along: the people stay at the level of detail with strands)
            const t0 = performance.now();
            S.step(dt);
            const el = performance.now() - t0;
            if (k > 30) { ms += el; msN++; }
            if (o.until !== undefined) continue;
            ps.forEach((p, i) => {
                const s = HL.sample(p, dt);
                if (!s) return;
                const r = res[i]; r.slot++;
                const tt = k * dt, edge = [0, sc.stop || 0, ...(sc.edges || [])].some((e) => tt >= e - 0.02 && tt < e + 0.3);      // (the first 0.3 s after a pose is changed in one frame, or the car stops dead: counted in the worst frame, not in the bars)
                if (!edge) { r.penS = Math.max(r.penS || 0, s.pen); r.lenS = Math.max(r.lenS || 0, s.len); }
                if (s.pen > r.pen) { r.pen = s.pen; const ss = hair0.inspect(p.fig).st; r.where = `${s.where} at ${(k * dt).toFixed(2)} s (steps ${ss.steps}, jumped ${ss.jumped}, head speed ${ss.hv ? ss.hv.length().toFixed(1) : '-'} m/s)`; }
                if (s.len > r.len) { r.len = s.len; r.segWhere = `${s.segWhere} at ${(k * dt).toFixed(2)} s`; }
                r.bad += s.bad;
                if (s.psnap && !r.psnap) { r.psnap = s.psnap; r.psnap.t = +(k * dt).toFixed(2); }
                if (s.snap && !r.snap) { r.snap = s.snap; r.snap.t = +(k * dt).toFixed(2); }
                r.speeds.push(s.speed);
            });
        }
        if (o.until !== undefined) return null;
        ps.forEach((p, i) => {
            const r = res[i], sp = r.speeds;
            const w = (t0, t1) => { const a = sp.slice(Math.round(t0 / dt), Math.round(t1 / dt)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
            // (the middle of three quarter-second windows from 1.5 s after the stop: a glance of the head's own in one of them is not jelly)
            r.calm = [w((sc.stop || 0) + 1.5, (sc.stop || 0) + 1.75), w((sc.stop || 0) + 1.75, (sc.stop || 0) + 2), w((sc.stop || 0) + 2, (sc.stop || 0) + 2.25)].sort((a, b) => a - b)[1];
            r.peak = Math.max(...sp.slice(0, Math.round(((sc.stop || secs) + 0.5) / dt)).concat([0]));
            let settled = null;
            for (let t = sc.stop || 0; t + 0.25 <= secs; t += 0.05) if (w(t, t + 0.25) < BAR.calm) { settled = +(t - (sc.stop || 0)).toFixed(2); break; }
            r.settled = settled; r.trace = []; for (let t = 0; t + 0.25 <= secs; t += 0.25) r.trace.push(+(w(t, t + 0.25)).toFixed(3)); r.speeds = null;
            r.rd = HL.restDev(p);
        });
        const heads = res.filter((r) => r.slot > 0).length || 1;
        return { res, msHead: msN ? ms / msN / heads : 0, heads, spec: HL.spec.map((s) => s.join('+')) };
    };
    // script time of hair.update for the heads on the stage, walking, at a frame length dt (s): ms a head and a frame
    HL.perf = (dt, secs = 3) => {
        const h = S.pool.hair, u = h.update;
        HL.camScale = 1;
        let tot = 0, n = 0, calls = [];
        h.update = function (...a) { const t0 = performance.now(); u.apply(this, a); const e = performance.now() - t0; tot += e; n++; calls.push(e); };
        for (const p of HL.ps) { p.t = 0; p.before = (q, d) => { q.t += d; q.walk = 1.4; rate(q, 1.4, d); }; }
        for (const s of h.state) s.fresh = true;
        const steps = Math.round(secs / dt);
        HL.cam('back');
        for (let k = 0; k < 20; k++) { HL.cam('back'); S.step(dt); }
        calls.length = 0;
        for (let k = 0; k < steps; k++) { HL.cam('back'); S.step(dt); }
        h.update = u;
        calls = calls.slice(Math.round(calls.length * 0.3)).sort((x, y) => x - y);
        const heads = h.state.filter((s) => s.fig).length || 1;
        return { frameMs: calls.reduce((x, y) => x + y, 0) / calls.length, medianMs: calls[calls.length >> 1], heads, headMs: calls.reduce((x, y) => x + y, 0) / calls.length / heads };
    };
    // an event in the middle of a walk: a teleport, a long frame (0.1, 0.3 and 0.5 s) or a change of character (the hair grown again);
    // what the strands look like in the frame after it and the half second after that
    HL.event = (kind, specs) => {
        const dt = 1 / 60, ps = HL.ps, h0 = S.pool.hair;
        HL.camScale = 1;
        for (const p of ps) { p.t = 0; p.walk = 0; p.clip = 'stand'; p.after = null; p.falling = false; p.fig.pos.set(p.x0, 0, p.z0); p.fig.yaw = 0; p.fig.pose.fill(0); p.fig.parent = null; p.fig.hairWet = 0; p.before = (q, d) => { q.t += d; q.walk = 1.5; rate(q, 1.5, d); }; }
        S.wind(0, 0, 0); h0.rain = 0;
        for (const s of h0.state) s.fresh = true;
        const follow = () => HL.cam('back');
        follow();
        for (let k = 0; k < 100; k++) { follow(); S.step(dt); }
        for (const p of ps) HL.sample(p, dt);
        const out = ps.map(() => ({ bad: 0, len: 0, pen: 0, far: 0, first: null, slot: 0 }));
        const acc = (first) => ps.forEach((p, i) => { const s = HL.sample(p, first ? 0 : dt); if (!s) return; const o = out[i]; o.slot++; o.bad += s.bad; o.len = Math.max(o.len, s.len); o.pen = Math.max(o.pen, s.pen); if (first) o.first = { bad: s.bad, len: s.len, pen: s.pen }; });
        if (kind === 'teleport') { for (const p of ps) { p.fig.pos.x += 90; p.fig.pos.z += 35; } follow(); S.step(dt); }
        else if (kind.startsWith('hitch')) { follow(); S.step(+kind.slice(5)); }
        else if (kind === 'switch') { HL.restyle(specs); follow(); S.step(dt); }
        acc(true);
        for (let k = 0; k < 30; k++) { follow(); S.step(dt); acc(false); }
        return { out, spec: HL.spec.map((x) => x.join('+')) };
    };
    HL.snapT = { stand: 3, walk: 2.2, run: 2.2, sprint: 2.2, headturn: 0.55, bodyturn: 0.6, jump: 0.98, fall: 1.2, hit: 0.75, wind: 3.5, gale: 3.5, rain: 25, carShut: 3.2, carOpen: 3.2, bike: 3.2, swim: 3, hats: 2.2, far: 2.2, walk30: 2.2, run30: 2.2, run17: 2.2, sprint17: 2.2, headturn17: 0.55 };
    // ------------------------------------------------------------------------------------ cameras
    HL.cam = (kind = 'back') => {
        const ps = HL.ps; let cx = 0, cz = 0;
        for (const p of ps) { const w = p.fig.parent ? p.fig.f.pelvis.p : p.fig.pos; cx += w.x / ps.length; cz += w.z / ps.length; }
        let hy = 0; for (const p of ps) hy += (p.fig.f.head.p.y) / ps.length;
        const ty = Math.max(1.35, hy - 0.2), cyy = Math.max(1.7, hy + 0.1);
        const x = HL.layout === 'x', k = HL.camScale || 1;
        if (kind === 'back') { x ? S.view(cx - 2.2 * k, cyy, cz - 3.0 * k, cx, ty, cz, 34) : S.view(cx - 3.0 * k, cyy, cz - 2.2 * k, cx, ty, cz, 34); }
        else if (kind === 'side') S.view(cx, cyy - 0.15, cz + 3.4 * k, cx, ty, cz, 34);
        else if (kind === 'head') { const w = ps[0].fig.parent ? ps[0].fig.f.pelvis.p : ps[0].fig.pos; S.view(w.x - 0.7, 1.62, w.z - 1.0, w.x, 1.5, w.z, 30); }
        S.need = 4;
    };
    HL.frames = () => S.frames;
    return true;
}

// -------------------------------------------------------------------------------------------- the node side
const problems = [], fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const deadline = setTimeout(() => { console.error('[hair_look] timed out'); process.exit(3); }, 100 * 60 * 1000);
const rows = [], costs = {}, events = [];
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log('[page error]', e.message, (e.stack || '').split('\n').slice(0, 3).join(' | ')); });
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual', { timeout: 300000 });
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    await page.evaluate(pageLib, BAR);
    if (process.env.NH_DBG) await page.evaluate(() => { window.__dbg = true; });
    // (the shapes the hair keeps out of: from the game's own code if it has them)
    await page.evaluate(() => { const h = window.__NH_STUDIO.pool; });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const settle = async (n = 2) => { const f0 = await ev(() => window.HL.frames()); await ev((n) => { window.__NH_STUDIO.need = n + 1; }, n); await page.waitForFunction((f) => window.HL.frames() >= f, f0 + n, { timeout: 300000 }); };
    const shot = async (name) => { if (noShots) return; await settle(2); await page.screenshot({ path: path.join(outDir, `${name}.png`), timeout: 300000 }); };
    const fmt = (x, d = 1) => (x === null || x === undefined ? '  -  ' : x.toFixed(d).padStart(5));
    const scenes = (await ev(() => window.HL.scenes)).filter((x) => x !== 'cost' && x !== 'events');
    const hasShapes = await ev(async () => { try { return !!window.HL; } catch (e) { return false; } });
    void hasShapes;
    const LAYOUT = { walk: ['x', 'z'], run: ['x', 'z'], sprint: ['x', 'z'], headturn: ['x', 'z'], jump: ['x', 'z'], wind: ['x', 'z'] };
    const GROUPS = { default: ['hang', 'soft', 'stiff', 'short'], hats: ['hatsA', 'hatsB'] };
    const plan = [];
    for (const sc of scenes) {
        if (only && !only.includes(sc)) continue;
        const gs = sc === 'hats' ? GROUPS.hats : GROUPS.default;
        for (const g of gs) if (!onlyGroups || onlyGroups.includes(g)) for (const lay of (LAYOUT[sc] || ['x'])) plan.push([sc, g, lay]);
    }
    console.log(`[hair_look] ${plan.length} runs; BAR ${JSON.stringify(BAR)}`);
    let cur = null;
    for (const [sc, g, lay] of plan) {
        if (cur !== `${g}|${lay}`) { await ev(([g, lay]) => window.HL.setup(g, lay), [g, lay]); cur = `${g}|${lay}`; }
        if (!noShots) {
            await ev((sc) => { const HL = window.HL; HL.run(sc, { until: HL.snapT[sc] }); }, sc);
            await ev((lay) => window.HL.cam(lay === 'x' ? 'back' : 'side'), lay);
            await shot(`hair_${sc}_${g}${lay === 'z' ? '_side' : ''}`);
        }
        const r = await ev((sc) => window.HL.run(sc), sc);
        console.log(`--- ${sc} / ${g} / ${lay}   hair script ${r.msHead.toFixed(2)} ms a head (frame total, ${r.heads} heads)`);
        console.log('    style             pen mm  len %  restlen%  peak m/s  calm m/s  settle s  bad   rest-dev cm (rms/max)   [pen and len are the steadiest frames; worst frame: pen/len]');
        r.res.forEach((x, i) => {
            if (!x.slot) { console.log(`    ${r.spec[i].padEnd(16)}  (no strand slot)`); return; }
            console.log(`    ${r.spec[i].padEnd(16)} ${fmt(x.penS)}  ${fmt(x.lenS)}   ${fmt(x.restLen)}    ${fmt(x.peak, 2)}     ${fmt(x.calm, 3)}    ${fmt(x.settled, 2)}    ${String(x.bad).padStart(3)}    ${x.rd ? fmt(x.rd.rms) + ' / ' + fmt(x.rd.max) : ''}   [${fmt(x.pen)}/${fmt(x.len)}]`);
            rows.push({ sc, g, lay, style: r.spec[i], ...x });
            if (process.env.NH_DBG && x.segWhere) console.log(`      worst segment: ${x.segWhere}`);
            if (process.env.NH_DBG && x.psnap) console.log(`      first deep point: ${JSON.stringify(x.psnap)}`);
            if (process.env.NH_DBG && x.snap) console.log(`      first stretched strand: ${JSON.stringify(x.snap)}`);
            if (process.env.NH_TRACE) console.log(`      speed by 0.25 s: ${x.trace.join(' ')}`);
            if (process.env.NH_WHERE && x.pen > BAR.pen) console.log(`      deepest: ${x.where}`);
        });
    }
    // ---------------------------------------------------------------------------------------- events
    if (!only || only.includes('events')) {
        await ev(() => window.HL.setup('hang', 'x'));
        for (const kind of ['teleport', 'hitch0.1', 'hitch0.3', 'hitch0.5', 'switch']) {
            const specs = [['afro'], ['long', 'fullbeard'], ['mohawk'], ['bob', 'goatee']];
            await ev(() => window.HL.setup('hang', 'x'));
            const r = await ev(([k, sp]) => window.HL.event(k, sp), [kind, specs]);
            r.out.forEach((o, i) => {
                console.log(`event ${kind.padEnd(9)} ${r.spec[i].padEnd(18)} next frame: bad ${o.first ? o.first.bad : '-'}, len ${o.first ? o.first.len.toFixed(1) : '-'} %, pen ${o.first ? o.first.pen.toFixed(1) : '-'} mm; next half second: bad ${o.bad}, len ${o.len.toFixed(1)} %, pen ${o.pen.toFixed(1)} mm`);
                if (o.slot) events.push({ kind, ...o });
            });
        }
    }
    // ---------------------------------------------------------------------------------------- Low quality: no strands, the nearest head's cards simulated
    const lowRes = [];
    if (!only || only.includes('low')) {
        await ev(() => { const HL = window.HL; HL.setup('hang', 'x'); window.__NH_STUDIO.pool.setQuality('low'); window.__NH_STUDIO.quality = 'low'; });
        if (!noShots) {
            await ev(() => { const HL = window.HL; HL.run('run', { until: 2.2 }); HL.cam('back'); });
            await shot('hair_low_run_hang');
            await ev(() => { const HL = window.HL; HL.setup('hang', 'z'); window.__NH_STUDIO.pool.setQuality('low'); HL.run('run', { until: 2.2 }); HL.cam('side'); });
            await shot('hair_low_run_hang_side');
            await ev(() => { window.HL.setup('hang', 'x'); window.__NH_STUDIO.pool.setQuality('low'); });
        }
        const r = await ev(() => { const HL = window.HL, out = HL.run('walk'), h = window.__NH_STUDIO.pool.hair; return { out, cards: h.cardsSimM ? h.cardsSimM.n : 0, strands: h.strandsM.n }; });
        const slotted = r.out.res.filter((x) => x.slot > 0);
        console.log(`low quality: ${slotted.length} head(s) simulated, ${r.cards} head(s) of simulated cards, ${r.strands} of strands; pen ${Math.max(0, ...slotted.map((x) => x.penS || 0)).toFixed(1)} mm, length ${Math.max(0, ...slotted.map((x) => x.lenS || 0)).toFixed(1)} %, hair moved ${Math.max(0, ...slotted.map((x) => x.peak)).toFixed(2)} m/s against the head`);
        lowRes.push({ n: slotted.length, cards: r.cards, strands: r.strands, bad: slotted.reduce((a, x) => a + x.bad, 0), pen: Math.max(0, ...slotted.map((x) => x.penS || 0)), len: Math.max(0, ...slotted.map((x) => x.lenS || 0)), peak: Math.max(0, ...slotted.map((x) => x.peak)) });
        await ev(() => { window.__NH_STUDIO.pool.setQuality('ultra'); window.__NH_STUDIO.quality = 'ultra'; });
    }
    // ---------------------------------------------------------------------------------------- the cost
    if (!only || only.includes('cost')) {
        await ev(() => window.HL.setup('hang', 'x'));
        for (const [name, dt] of [['60 fps', 1 / 60], ['30 fps', 1 / 30], ['17 fps', 0.059]]) {
            const c = await ev((dt) => window.HL.perf(dt, 8), dt);
            console.log(`cost at ${name}: ${c.heads} strand heads, hair.update ${c.frameMs.toFixed(3)} ms a frame (median ${c.medianMs.toFixed(3)}), ${c.headMs.toFixed(3)} ms a head`);
            costs[name] = c;
        }
    }
    // ---------------------------------------------------------------------------------------- the real game
    if (!only || only.includes('game')) {
        await page.close();
        const gp = await browser.newPage({ viewport: { width: 640, height: 360 } });
        gp.on('console', (m) => { if (m.type() === 'error') problems.push(`game console error: ${m.text().slice(0, 200)}`); });
        gp.on('pageerror', (e) => problems.push(`game page error: ${e.message}`));
        await gp.goto(pathToFileURL(html).href, { timeout: 300000 });
        await gp.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { polling: 300, timeout: 900000 });
        await gp.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'high', resScale: 0.4, shadows: false, autoRes: false, traffic: 0.1, people: 0.2 }); g.applySettings(); });
        await gp.click('#btn-play', { force: true, timeout: 120000, noWaitAfter: true });
        await gp.waitForFunction(() => window.__NH.state === 'playing', null, { polling: 300, timeout: 900000 });
        const G = await gp.evaluate(() => {
            const g = window.__NH, T = {};
            g.input.wantLock = false; g.input.releasing = true; if (document.exitPointerLock) document.exitPointerLock(); g.input.clearButtons(); g.hour = 13;
            const ff = (secs, step = 0.05) => { for (let t = 0; t < secs - 1e-6; t += step) { g.frameDt = step; g.updatePlay(step); } };
            // (a software renderer is taken for a very weak card: the people are put at the quality that has strands, as a good card would have them)
            g.people.pool.setQuality('high');
            // (the strands of the player's head: all numbers, none stretched, none far from its head)
            const look = () => {
                const fig = g.people.playerFig, hair = g.people.pool.hair, ins = hair.inspect(fig);
                if (!ins) return { slot: false };
                const inf = ins.inf, pos = ins.pos, NP = 10, hp = fig.f.head.p;
                let bad = 0, len = 0, far = 0;
                for (let g2 = 0; g2 < 256; g2++) {
                    if (g2 >= inf.nG && g2 < 192) { g2 = 191; continue; }
                    if (g2 >= 192 + inf.nB) break;
                    let L = 0, R = 0;
                    for (let i = 0; i < NP; i++) { const o = (g2 * NP + i) * 3; if (!(Math.abs(pos[o]) < 1e6 && Math.abs(pos[o + 1]) < 1e6 && Math.abs(pos[o + 2]) < 1e6)) { bad++; continue; } if (i) { L += Math.hypot(pos[o] - pos[o - 3], pos[o + 1] - pos[o - 2], pos[o + 2] - pos[o - 1]); R += inf.segs[g2 * NP + i]; } far = Math.max(far, Math.hypot(pos[o] - hp.x, pos[o + 1] - hp.y, pos[o + 2] - hp.z)); }
                    if (R > 0.03) len = Math.max(len, Math.abs(L / R - 1) * 100);
                }
                return { slot: true, bad, len: +len.toFixed(2), far: +far.toFixed(2) };
            };
            const out = {};
            const w = g.world.weather, hair = g.people.pool.hair;
            ff(1);
            w.set('rain', true);
            // in the car first (a new game starts at the wheel): a shut car keeps the hair dry and the wind off it
            if (g.mode === 'drive' && g.vehicle) {
                ff(25);
                const fig = g.people.playerFig, v = g.vehicle;
                out.car = { type: v.type, open: !!(v.spec && v.spec.open) || !!v.convertible, shelter: fig.hairShelter, seat: fig.hairSeat, wet: fig.hairWet || 0, windowsDown: !!v.windowsDown, strands: look() };
                v.vel.set(0, 0, 0); g.exitVehicle(true);
            }
            ff(8);
            out.weather = { windSpeed: w.windSpeed, windX: w.windX, windZ: w.windZ, rain: w.rain, hairWind: [hair.wind.x, hair.wind.z], hairRain: hair.rain, expect: [w.windX * w.windSpeed, w.windZ * w.windSpeed] };
            out.stand = look();
            ff(70);
            out.wet = g.people.playerFig.hairWet || 0;
            out.afterRain = look();
            // a teleport, then a change of character
            const P = g.player.pos, gy = g.world.groundAt(P.x + 900, P.z, 500) + 0.05;
            g.player.place(P.x + 900, gy, P.z, 0); g.camera.position.set(P.x + 898, gy + 2.2, P.z + 3); g.camera.lookAt(P.x + 900, gy + 1.5, P.z); g.camera.updateMatrixWorld(true); ff(0.3); out.teleport = look();
            const g2 = g.world.groundAt(P.x - 700, P.z + 300, 500) + 0.05; g.player.place(P.x - 700, g2, P.z + 300, 1); g.camera.position.set(P.x - 702, g2 + 2.2, P.z + 303); g.camera.lookAt(P.x - 700, g2 + 1.5, P.z + 300); g.camera.updateMatrixWorld(true); ff(0.3); out.teleport2 = look();
            out.switched = g.switchCharacter(1); ff(0.6); out.switch = look(); out.who = g.who;
            ff(1); out.afterSwitch = look();
            return out;
        });
        console.log(`game: ${JSON.stringify(G)}`);
        if (G.car) check(G.car.open || (G.car.shelter > 0.9 && G.car.wet < 0.05), `in a shut car the hair is sheltered (${G.car.shelter}) and stays dry in the rain (${G.car.wet.toFixed(2)})${G.car.open ? ' (an open car: not asked)' : ''}`);
        check(G.stand && G.stand.slot, 'in the game the player has a head of simulated strands');
        const e = G.weather;
        check(Math.abs(e.hairWind[0] - e.expect[0]) < 1e-3 && Math.abs(e.hairWind[1] - e.expect[1]) < 1e-3, `the hair's wind is the weather's wind: (${e.hairWind.map((v) => v.toFixed(2))}) against (${e.expect.map((v) => v.toFixed(2))}) m/s`);
        check(e.hairRain > 0.05 && Math.abs(e.hairRain - e.rain) < 1e-3, `the hair knows the rain: ${e.hairRain.toFixed(2)} (the weather's ${e.rain.toFixed(2)})`);
        check(G.wet > 0.4, `the player's hair is wet after a minute of rain out of doors (${G.wet.toFixed(2)})`);
        for (const k of ['stand', 'afterRain', 'teleport', 'teleport2', 'switch', 'afterSwitch']) {
            const v = G[k];
            check(v && v.slot && v.bad === 0 && v.len < BAR.len && v.far < 1.2, `the player's strands are sound after "${k}": ${JSON.stringify(v)}`);
        }
        await gp.close();
    }
    // ---------------------------------------------------------------------------------------- the bars
    const live = rows.filter((r) => r.slot > 0);
    const stillScenes = ['stand'];
    const worst = (k, f = (r) => true) => live.filter(f).reduce((a, r) => Math.max(a, r[k] || 0), 0);
    const worstFrame = { pen: worst('pen'), len: worst('len') };
    console.log(`worst single frame of all runs (at an abrupt change of pose, or a stop): ${worstFrame.pen.toFixed(1)} mm into the body, a strand's length ${worstFrame.len.toFixed(1)} % out`);
    if (plan.length) check(live.length > 0, `there were strand heads to measure (${live.length})`);
    check(worst('bad') === 0, `no strand with a point that is not a number or far from its root (${worst('bad')})`);
    check(worst('penS') < BAR.pen, `deepest a strand point sits inside the body: ${worst('penS').toFixed(1)} mm (bar ${BAR.pen}; not counting the 0.3 s after an abrupt change)`);
    check(worst('lenS') < BAR.len, `biggest change of a strand's length: ${worst('lenS').toFixed(1)} % (bar ${BAR.len}; same)`);
    check(worst('restLen', (r) => stillScenes.includes(r.sc)) < BAR.restLen, `at rest no strand is longer than its rest length by more than ${BAR.restLen} % (${worst('restLen', (r) => stillScenes.includes(r.sc)).toFixed(2)})`);
    const calmRows = live.filter((r) => r.sc !== 'wind' && r.sc !== 'gale' && r.sc !== 'rain' && r.sc !== 'swim');
    const calmWorst = calmRows.reduce((a, r) => Math.max(a, r.calm || 0), 0);
    check(calmWorst < BAR.calm, `1.5 to 2.25 s after the head and body stop the hair moves at ${calmWorst.toFixed(3)} m/s (bar ${BAR.calm}; the middle of three windows, the worst of all runs)`);
    if (events.length) {
        const evBad = events.reduce((a, e) => a + e.bad + (e.first ? e.first.bad : 0), 0), evLen = events.reduce((a, e) => Math.max(a, e.len, e.first ? e.first.len : 0), 0), evPen = events.reduce((a, e) => Math.max(a, e.pen, e.first ? e.first.pen : 0), 0);
        check(evBad === 0, `after a teleport, long frames (0.1, 0.3, 0.5 s) and a change of character no strand is invalid in the next frame or the half second after (${evBad})`);
        check(evLen < BAR.len && evPen < BAR.pen, `and none changes length by more than ${BAR.len} % (${evLen.toFixed(1)}) or goes more than ${BAR.pen} mm into the body (${evPen.toFixed(1)})`);
    }
    if (lowRes.length) { const L = lowRes[0]; check(L.n === 1 && L.cards === 1 && L.strands === 0 && L.bad === 0 && L.pen < BAR.pen && L.len < BAR.len && L.peak > 0.3, `at Low quality the nearest head's cards are simulated and move (${JSON.stringify(L)})`); }
    check(problems.length === 0, `no console or page errors, no network (${problems.length}${problems[0] ? ': ' + problems[0] : ''})`);
    if (process.env.NH_JSON) fs.writeFileSync(process.env.NH_JSON, JSON.stringify({ rows, costs, events }));
} catch (e) {
    console.error('[hair_look] failed:', e);
    fails.push(String(e && e.message));
} finally {
    clearTimeout(deadline);
    await browser.close();
}
if (problems.length) console.log(problems.slice(0, 5).join('\n'));
console.log(fails.length ? `[hair_look] ${fails.length} bar(s) missed` : '[hair_look] all bars held');
process.exit(fails.length ? 1 : 0);
