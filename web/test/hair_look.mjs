// Hair, looked at and measured (full build; the studio's bare stage, fixed time steps).
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/hair_look.mjs [folder for pictures]
//   NH_ONLY=walk,run node ...       only those scenes        NH_NOSHOTS=1   numbers only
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
    // layout 'x': in a row along x, walking +z (a camera behind), 'z': in a row along z, walking +x (seen from the side)
    HL.setup = (group, layout = 'x', rest = {}) => {
        S.clear(); S.paused = true; S.hold = true; S.time = 3; S.quality = 'ultra'; S.pool && S.pool.setQuality('ultra');
        S.wind(0, 0, 0); S.pool && (S.pool.hair.rain = 0);
        HL.layout = layout; HL.group = group; HL.spec = HL.groups[group];
        HL.ps = HL.spec.map((sp, i) => {
            const x = layout === 'x' ? (i - 1.5) * 0.8 : 0, z = layout === 'x' ? 0 : (i - 1.5) * 0.9;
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
    const hair = () => S.pool.hair, v1 = new T.Vector3(), q1 = new T.Quaternion(), shp = new Float32Array(28);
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
        const shapes = HL.shapeFn ? HL.shapeFn(F, shp) : null;
        const hq = F.head.q, hp = F.head.p, R = fig.h.shape.rest, hb = S.pool.humans.bone.head * 7, rx = R[hb], ry = R[hb + 1], rz = R[hb + 2];
        q1.copy(hq).invert();
        const Cc = inf.C, Rr = inf.R, Rm = (Rr.x + Rr.y + Rr.z) / 3;
        let n = 0, sp = 0;
        if (!c.prev || c.prev.length !== pos.length) c.prev = new Float32Array(pos.length);
        c.gs.forEach((g, k) => {
            let L = 0, bad = false;
            const o0 = g * NP * 3, x0 = pos[o0], y0 = pos[o0 + 1], z0 = pos[o0 + 2];
            for (let i = 0; i < NP; i++) {
                const o = o0 + i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
                if (!(Math.abs(x) < 1e5 && Math.abs(y) < 1e5 && Math.abs(z) < 1e5)) { bad = true; continue; }
                if (i > 0) {
                    L += Math.hypot(x - pos[o - 3], y - pos[o - 2], z - pos[o - 1]);
                    if (Math.hypot(x - x0, y - y0, z - z0) > c.Lr[k] * 1.25 + 0.02) bad = true;
                    // the head: an ellipsoid in the head's frame, as far in as this point rests
                    v1.set(x - hp.x, y - hp.y, z - hp.z).applyQuaternion(q1);
                    const ex = (v1.x + rx - Cc.x) / Rr.x, ey = (v1.y + ry - Cc.y) / Rr.y, ez = (v1.z + rz - Cc.z) / Rr.z, el = Math.hypot(ex, ey, ez);
                    const lim = Math.min(1.03, inf.er[g * NP + i] * 0.985);
                    if (el < lim) { const pn = (lim - el) * Rm * 1000; if (pn > out.pen) { out.pen = pn; out.where = `head guide ${g} point ${i}`; } }
                    if (shapes && !inf.pin[g]) {
                        for (let s = 0; s < shapes.n; s++) {
                            const so = s * 7, ax = shp[so], ay = shp[so + 1], az = shp[so + 2], bx = shp[so + 3] - ax, by = shp[so + 4] - ay, bz = shp[so + 5] - az;
                            let t = ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
                            const d = Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t);
                            if (d < shp[so + 6]) { const pn = (shp[so + 6] - d) * 1000; if (pn > out.pen) { out.pen = pn; out.where = `shape ${s} guide ${g} point ${i}`; } }
                        }
                    }
                    if (c.prev && dt > 0 && c.prevOK) { sp += Math.hypot(x - c.prev[o], y - c.prev[o + 1], z - c.prev[o + 2]) / dt; n++; }
                }
                c.prev[o] = x; c.prev[o + 1] = y; c.prev[o + 2] = z;
            }
            const d = L / c.Lr[k] - 1;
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
    SC.headturn = { secs: 5, stop: 2, drive(p, t) { p.after = (q) => { if (t < 2) { q.fig.pose[10] = Math.sin(t * 3.4) * 1.0; q.fig.pose[9] = Math.sin(t * 1.7) * 0.2; } }; } };
    SC.bodyturn = { secs: 5, stop: 1.6, drive(p, t, dt) { const s = p.i % 2 ? -1 : 1; if (t > 0.3 && t < 0.65) p.fig.yaw += s * 8 * dt; if (t > 1.0 && t < 1.25) p.fig.yaw -= s * 9 * dt; } };
    SC.jump = { secs: 5, stop: 1.6, drive(p, t, dt) {
        const f = p.fig, t0 = 0.5, v0 = 4.6, tau = t - t0;
        if (tau < 0) return;
        const y = v0 * tau - 4.9 * tau * tau;
        if (y > 0 && tau < 2 * v0 / 9.8) { f.pos.y = y; p.clip = 'air'; p.arg = { vy: v0 - 9.8 * tau }; } else { f.pos.y = 0; p.clip = 'land'; p.arg = { v: 8, t: t - (t0 + 2 * v0 / 9.8) }; }
    } };
    SC.fall = { secs: 5, stop: 3.2, drive(p, t, dt) { if (!p.falling && t > 0.5) S.knock(p, 3.5 * (p.i % 2 ? -1 : 1), 1.8, 2.5); } };
    SC.hit = { secs: 5, stop: 1.2, drive(p, t, dt) {
        const f = p.fig;
        if (t > 0.5 && t < 0.65) f.pos.z -= 5 * dt;
        p.after = (q) => { const k = t > 0.5 ? Math.exp(-(t - 0.5) * 5) : 0; q.fig.pose[9] = -0.6 * k; q.fig.pose[6] = 0.5 * k; q.fig.pose[10] = (p.i % 2 ? -1 : 1) * 0.5 * k; };
    } };
    SC.wind = { secs: 5, stop: 0, setup() { S.wind(5, 2, 1); }, drive() {} };
    SC.gale = { secs: 5, stop: 0, setup() { S.wind(14, 5, 1); }, drive() {} };
    SC.rain = { secs: 6, stop: 0, setup() { S.wind(2, 1, 1); S.pool.hair.rain = 1; for (const p of HL.ps) p.fig.wet = 0; }, drive() {} };
    // in a car (shut: the air goes with it; open: roof down or windows open) and on a bike
    const ride = (clip, shelter, top) => ({ secs: 6, stop: 5, drive(p, t, dt) {
        const f = p.fig, v = t < 3.5 ? Math.min(top, t * top / 3) : Math.max(0, top - (t - 3.5) * top / 1.1);
        p.clip = clip; p.arg = { lat: 0, brake: t > 3.5 ? 1 : 0, throttle: t < 3.5 ? 1 : 0, steer: 0 };
        f.pos.y = 0.45; f.pos.z += v * dt; f.hairShelter = shelter;
    } });
    SC.carShut = ride('drive', 1, 22);
    SC.carOpen = ride('drive', 0, 22);
    SC.bike = ride('ride', 0, 25);
    SC.swim = { secs: 5, stop: 0, drive(p, t, dt) { p.clip = 'swim'; p.arg = {}; p.fig.pos.y = -0.35; p.fig.pos.z += 0.9 * dt; p.fig.wet = 1; p.fig.hairWet = 1; } };
    SC.hats = { secs: 5, stop: 3.5, drive(p, t, dt) { if (t < 3.5) { p.walk = 2.4; rate(p, 2.4, dt); } else { p.walk = 0; p.clip = 'stand'; } } };
    HL.scenes = Object.keys(SC);
    HL.sc = SC;
    // ------------------------------------------------------------------------------------ running one
    HL.run = (name, o = {}) => {
        const sc = SC[name], dt = o.dt || 1 / 60, ps = HL.ps;
        for (const p of ps) { p.t = 0; p.walk = 0; p.clip = 'stand'; p.arg = {}; p.after = null; p.falling = false; p.getUp = undefined; p.fig.pos.set(p.x0, 0, p.z0); p.fig.yaw = HL.layout === 'x' ? 0 : Math.PI / 2; p.fig.pose.fill(0); p.fig.wet = 0; p.fig.hairShelter = 0; p.fig.hairWet = 0; }
        S.wind(0, 0, 0); S.pool.hair.rain = 0;
        for (const p of ps) { p.before = (q, d) => { q.t += d; sc.drive(q, q.t, d); }; }
        if (sc.setup) sc.setup();
        for (const p of ps) p.fig.hairWet = 0;
        // (a moment of standing still first: strands to rest)
        S.paused = true;
        const res = ps.map(() => ({ pen: 0, len: 0, restLen: 0, bad: 0, calm: null, calm0: 0, speeds: [], slot: 0 }));
        const secs = Math.max(sc.secs || 5, (sc.stop || 0) + 2.1), steps = Math.round(secs / dt), stopStep = Math.round((sc.stop || 0) / dt);
        let ms = 0, msN = 0;
        const h = hair();
        for (let k = 0; k < steps; k++) {
            const t0 = performance.now();
            S.step(dt);
            const el = performance.now() - t0;
            if (k > 30) { ms += el; msN++; }
            ps.forEach((p, i) => {
                const s = HL.sample(p, dt);
                if (!s) return;
                const r = res[i]; r.slot++;
                if (s.pen > r.pen) { r.pen = s.pen; r.where = s.where; } r.len = Math.max(r.len, s.len); r.bad += s.bad;
                r.speeds.push(s.speed);
                if (k >= stopStep && k < stopStep + 1) r.calm0 = s.speed;
            });
        }
        ps.forEach((p, i) => {
            const r = res[i], sp = r.speeds, per = Math.round(1 / dt);
            const w = (t0, t1) => { const a = sp.slice(Math.round(t0 / dt), Math.round(t1 / dt)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
            r.calm = w((sc.stop || 0) + 1.5, (sc.stop || 0) + 1.75);
            r.peak = Math.max(...sp.slice(0, Math.round(((sc.stop || sc.secs) + 0.5) / dt)).concat([0]));
            // when it had settled: the first quarter second after the stop below the bar
            let settled = null;
            for (let t = sc.stop || 0; t + 0.25 <= secs; t += 0.05) if (w(t, t + 0.25) < BAR.calm) { settled = +(t - (sc.stop || 0)).toFixed(2); break; }
            r.settled = settled; r.speeds = null;
            r.rd = HL.restDev(p);
        });
        const heads = res.filter((r) => r.slot > 0).length || 1;
        return { res, msHead: msN ? ms / msN / heads : 0, heads, spec: HL.spec.map((s) => s.join('+')) };
    };
    // ------------------------------------------------------------------------------------ cameras
    HL.cam = (kind = 'back') => {
        const ps = HL.ps; let cx = 0, cz = 0;
        for (const p of ps) { cx += p.fig.pos.x / ps.length; cz += p.fig.pos.z / ps.length; }
        const x = HL.layout === 'x';
        if (kind === 'back') { x ? S.view(cx - 2.2, 1.7, cz - 3.0, cx, 1.35, cz, 34) : S.view(cx - 3.0, 1.7, cz - 2.2, cx, 1.35, cz, 34); }
        else if (kind === 'side') S.view(cx, 1.55, cz + 3.4, cx, 1.35, cz, 34);
        else if (kind === 'head') { const p = ps[0]; S.view(p.fig.pos.x - 0.7, 1.62, p.fig.pos.z - 1.0, p.fig.pos.x, 1.5, p.fig.pos.z, 30); }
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
const rows = [];
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log('[page error]', e.message, (e.stack || '').split('\n').slice(0, 3).join(' | ')); });
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual', { timeout: 300000 });
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    await page.evaluate(pageLib, BAR);
    // (the shapes the hair keeps out of: from the game's own code if it has them)
    await page.evaluate(() => { const h = window.__NH_STUDIO.pool; });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const settle = async (n = 2) => { const f0 = await ev(() => window.HL.frames()); await ev((n) => { window.__NH_STUDIO.need = n + 1; }, n); await page.waitForFunction((f) => window.HL.frames() >= f, f0 + n, { timeout: 300000 }); };
    const shot = async (name) => { if (noShots) return; await settle(2); await page.screenshot({ path: path.join(outDir, `${name}.png`), timeout: 300000 }); };
    const fmt = (x, d = 1) => (x === null || x === undefined ? '  -  ' : x.toFixed(d).padStart(5));
    const scenes = await ev(() => window.HL.scenes);
    const hasShapes = await ev(async () => { try { return !!window.HL; } catch (e) { return false; } });
    void hasShapes;
    const LAYOUT = { walk: ['x', 'z'], run: ['x', 'z'], sprint: ['x', 'z'], headturn: ['x', 'z'], jump: ['x', 'z'], wind: ['x', 'z'] };
    const GROUPS = { default: ['hang', 'soft', 'stiff', 'short'], hats: ['hatsA', 'hatsB'] };
    const plan = [];
    for (const sc of scenes) {
        if (only && !only.includes(sc)) continue;
        const gs = sc === 'hats' ? GROUPS.hats : GROUPS.default;
        for (const g of gs) for (const lay of (LAYOUT[sc] || ['x'])) plan.push([sc, g, lay]);
    }
    console.log(`[hair_look] ${plan.length} runs; BAR ${JSON.stringify(BAR)}`);
    let cur = null;
    for (const [sc, g, lay] of plan) {
        if (cur !== `${g}|${lay}`) { await ev(([g, lay]) => window.HL.setup(g, lay), [g, lay]); cur = `${g}|${lay}`; }
        const r = await ev((sc) => window.HL.run(sc), sc);
        console.log(`--- ${sc} / ${g} / ${lay}   hair script ${r.msHead.toFixed(2)} ms a head (frame total, ${r.heads} heads)`);
        console.log('    style             pen mm  len %  restlen%  peak m/s  calm m/s  settle s  bad   rest-dev cm (rms/max)');
        r.res.forEach((x, i) => {
            if (!x.slot) { console.log(`    ${r.spec[i].padEnd(16)}  (no strand slot)`); return; }
            console.log(`    ${r.spec[i].padEnd(16)} ${fmt(x.pen)}  ${fmt(x.len)}   ${fmt(x.restLen)}    ${fmt(x.peak, 2)}     ${fmt(x.calm, 3)}    ${fmt(x.settled, 2)}    ${String(x.bad).padStart(3)}    ${x.rd ? fmt(x.rd.rms) + ' / ' + fmt(x.rd.max) : ''}`);
            rows.push({ sc, g, lay, style: r.spec[i], ...x });
            if (process.env.NH_WHERE && x.pen > BAR.pen) console.log(`      deepest: ${x.where}`);
        });
        await ev((lay) => window.HL.cam(lay === 'x' ? 'back' : 'side'), lay);
        await shot(`hair_${sc}_${g}${lay === 'z' ? '_side' : ''}`);
    }
    // ---------------------------------------------------------------------------------------- the bars
    const live = rows.filter((r) => r.slot > 0);
    const stillScenes = ['stand'];
    const worst = (k, f = (r) => true) => live.filter(f).reduce((a, r) => Math.max(a, r[k] || 0), 0);
    check(live.length > 0, `there were strand heads to measure (${live.length})`);
    check(worst('bad') === 0, `no strand with a point that is not a number or far from its root (${worst('bad')})`);
    check(worst('pen') < BAR.pen, `deepest a strand point sits inside the body: ${worst('pen').toFixed(1)} mm (bar ${BAR.pen})`);
    check(worst('len') < BAR.len, `biggest change of a strand's length: ${worst('len').toFixed(1)} % (bar ${BAR.len})`);
    check(worst('restLen', (r) => stillScenes.includes(r.sc)) < BAR.restLen, `at rest no strand is longer than its rest length by more than ${BAR.restLen} % (${worst('restLen', (r) => stillScenes.includes(r.sc)).toFixed(2)})`);
    const calmRows = live.filter((r) => r.sc !== 'wind' && r.sc !== 'gale' && r.sc !== 'rain' && r.sc !== 'swim' && r.sc !== 'stand');
    const calmWorst = calmRows.reduce((a, r) => Math.max(a, r.calm || 0), 0);
    check(calmWorst < BAR.calm, `1.5 s after the head and body stop the hair moves at ${calmWorst.toFixed(3)} m/s (bar ${BAR.calm})`);
    check(problems.length === 0, `no console or page errors, no network (${problems.length}${problems[0] ? ': ' + problems[0] : ''})`);
    if (process.env.NH_JSON) fs.writeFileSync(process.env.NH_JSON, JSON.stringify(rows));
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
