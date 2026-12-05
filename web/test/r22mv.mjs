// Round 22 (graphics): motion vectors for what sways in the wind and for the water's waves (render/motionsway.js).
//
//   NH_HTML=<built file> node web/test/r22mv.mjs [--quality high] [--w 960 --h 540] [--frames 40] [--no-medium] [--views trees,water,sawgrass]
//
// The world's time is held (no traffic, no clouds moving); the wind's and the waves' phases are set by the test
// before each frame, one sixtieth of a second of a gale (20 m/s) a frame, so every run sees the same movement
// whatever this machine's frame rate. For each view (near trees; the sea from just above it; the sawgrass of the
// swamp, which sways by the same kind of shader as the lawn's grass, which needs the photographed assets):
//   1. still     the phases held: nothing is drawn by the swaying kinds and no pixel is flagged as moving
//   2. moving    the phases advance: the motion target holds flagged pixels with non-zero motion where the leaves,
//                the grass or the water are; and the vectors are consistent: stepping the phase back again gives,
//                at the place a point came from, the opposite vector
//   3. picture   Performance (50 %) rebuilt over the moving frames with the new vectors and without them, each
//                compared (PSNR, over the moving pixels and over the whole picture) with the reference: Native
//                (100 %) settled on the last phase held still
//   4. cost      the frame and the motion pass (script time; software drawing here), new vectors on and off in
//                turn, in a gale and in a light breeze (4 m/s)
// And: no shader program is compiled after the loading screen; at Medium the new vectors are off (a second boot).
// Pictures: web/test/shots/r22/gfx/mv_<view>_{native,before,after}.jpg, crops mv_<view>_crop_*.png, the vectors
// mv_<view>_vectors.png; numbers: mv_<quality>.json.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
const quality = arg('quality', 'high'), W = Number(arg('w', 960)), H = Number(arg('h', 540)), N = Number(arg('frames', 40));
// (the sawgrass is not given vectors of its own: over the round's budget, world/everglades/flora.js; --views sawgrass only after switching it on there)
const VIEWS = arg('views', 'trees,water').split(',');
const OUT = path.join(here, 'shots', 'r22', 'gfx');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('[r22mv] FAIL ' + msg); } else console.log('[r22mv] ok   ' + msg); };
const kill = setTimeout(() => { console.error('[r22mv] timed out'); process.exit(3); }, 50 * 60000);
const seedFor = (q) => ({ quality: q, shadows: true, resScale: 1, autoRes: false, dynRes: 'off', upscaling: 'native', motionBlur: 'off', grain: false, lensDrops: false,
    weather: 'clear', softBody: false, fpsCap: 0, frameFloor: 'off', autosave: 0, wxv: 2, fpv: 2, tuned: 1, traffic: 0, people: 0, fx: { exposure: false },
    manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, autoRes: true } });
const report = { html: path.basename(html), quality, width: W, height: H, frames: N, views: {} };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

async function boot(q) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' && /shader|program|webgl/i.test(t)) || /motion vectors: the/.test(t)) errors.push(t.slice(0, 900)); });
    await page.addInitScript((s) => {
        try {
            Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); };
            s.device = { v: 1, raw: 'test', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, seedFor(q));
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    // the loop held by the test; the phases of the wind and the waves set just before each picture is drawn
    await page.evaluate(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        g.settings.dayMinutes = 100000; g.hour = 15;
        g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        const frame = g.frame.bind(g);
        g.frame = (s) => { if (!window.__hold) frame(s); };
        window.__frame = frame;
        const city = g.world.city, water = g.world.water, flora = g.everglades && g.everglades.flora, lawn = city.pbrGrass && city.pbrGrass.ok ? city.pbrGrass : null;
        const render = g.post.render.bind(g.post);
        // wind: metres a second; i: sixtieths of a second since the start of the run
        window.__wind = 20; window.__i = 0; window.__phase = false;
        g.post.render = (...a) => {
            if (window.__phase) {
                const v = window.__wind, i = window.__i, w01 = Math.min(2.2, v / 20), s = Math.min(2, v / 20);
                for (const m of city.leafMats || []) { m.userData.uTime.value = 40 + i * (0.5 + v * 0.16) / 60; if (m.userData.uWindL) m.userData.uWindL.value.set(0.8, s, 0.6); }
                if (lawn) { lawn.uTime.value = 40 + i * (0.6 + w01) / 60; lawn.uGust.value = Math.min(1, w01); }
                if (flora) flora.uTime.value = 40 + i * (0.7 + w01) / 60;
                water.uniforms.uTimeW.value = 40 + i / 60;
                water.uniforms.uAmp.value = Math.min(1.8, 0.55 + v * 0.06); water.uniforms.uChop.value = 0.75 + 0.5 * w01;
            }
            return render(...a);
        };
        const half = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * 6.103515625e-5 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
        // the motion target as numbers: x, y (texture units), flag
        window.__mot = () => {
            const pl = g.post.pipeline, T = pl.motion.target, w = pl.w, h = pl.h, raw = new Uint16Array(w * h * 4);
            g.renderer.readRenderTargetPixels(T.rt, 0, 0, w, h, raw);
            const x = new Float32Array(w * h), y = new Float32Array(w * h), a = new Uint8Array(w * h);
            let n = 0, sum = 0, mx = 0;
            for (let k = 0; k < w * h; k++) {
                x[k] = half(raw[k * 4]) * w; y[k] = half(raw[k * 4 + 1]) * h; const f = half(raw[k * 4 + 3]);
                if (f > 0.5 && f < 1.5) { a[k] = 1; n++; const l = Math.hypot(x[k], y[k]); sum += l; if (l > mx) mx = l; }
            }
            return { w, h, x, y, a, share: n / (w * h), meanPx: n ? sum / n : 0, maxPx: mx };
        };
        window.__step = (i) => { window.__i = i; frame(performance.now()); };
        // every run from the same counters: which shadow cascade and mirror is redrawn on which frame, the jitter's phase
        window.__align = () => { const P = g.post, pl = P.pipeline; if (P.csm) P.csm.frame = 0; if (P.planar) P.planar.frame = 0; pl.taa.index = 0; };
        window.__grab = (name, q) => {
            const c = document.createElement('canvas'); c.width = g.renderer.domElement.width; c.height = g.renderer.domElement.height;
            const x = c.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0);
            window.__pics = window.__pics || {}; window.__pics[name] = x.getImageData(0, 0, c.width, c.height).data;
            return c.toDataURL('image/jpeg', q || 0.92).split(',')[1];
        };
    });
    return { page, errors };
}

try {
    const { page, errors } = await boot(quality);
    const ev = (fn, a) => page.evaluate(fn, a);
    const found = await ev(() => { const g = window.__NH, S = g.post.pipeline.motion.sway, k = {}; for (const it of S.items) k[it.kind] = (k[it.kind] || 0) + 1; return { enabled: S.enabled, kinds: k, programs: g.renderer.info.programs.length, names: g.renderer.info.programs.filter((p) => /motion vectors \(/.test(p.name)).map((p) => p.name), lawn: !!(g.world.city.pbrGrass && g.world.city.pbrGrass.ok) }; });
    report.found = found;
    console.log(`[r22mv] swaying meshes found behind the loading screen: ${JSON.stringify(found.kinds)}; their programs: ${found.names.join(', ')}; ${found.programs} programs in all; the lawn's grass ${found.lawn ? 'is' : 'is not'} in this build`);
    check(found.enabled && found.kinds.leaf > 0 && found.kinds.water >= 2, `at ${quality} the new vectors are on and the leaves and the water (sea, lake) are known`);
    const programs0 = found.programs;

    // ---- the views
    const place = (name) => ev((name) => {
        const g = window.__NH, plan = g.world.plan, city = g.world.city, cam = g.camera.position;
        let d = null;
        if (name === 'trees') {
            // the tree with the most trees round it within 400 m of where the game starts, seen from 13 m
            const T = [];
            for (const type of Object.keys(city.treeFields)) for (const f of city.treeFields[type]) if (f.chunks) for (const c of f.chunks.values()) for (const it of c.items) if (Math.hypot(it.x - cam.x, it.z - cam.z) < 400 && plan.heightAt(it.x, it.z) > 1) T.push(it);
            let best = null, bn = -1;
            for (const t of T) { let n = 0; for (const u of T) if (Math.hypot(u.x - t.x, u.z - t.z) < 22) n++; if (n > bn) { bn = n; best = t; } }
            if (!best) return null;
            let cx = 0, cz = 0, n = 0;
            for (const u of T) if (Math.hypot(u.x - best.x, u.z - best.z) < 22) { cx += u.x; cz += u.z; n++; }
            cx /= n; cz /= n;
            // from the side where the ground is clear of trees
            let ang = 0, bd = -1;
            for (let a = 0; a < 6.28; a += 0.4) { const px = best.x + Math.cos(a) * 13, pz = best.z + Math.sin(a) * 13; let md = 1e9; for (const u of T) md = Math.min(md, Math.hypot(u.x - px, u.z - pz)); if (md > bd && plan.heightAt(px, pz) > 0.5) { bd = md; ang = a; } }
            const px = best.x + Math.cos(ang) * 13, pz = best.z + Math.sin(ang) * 13;
            d = { x: px, y: g.world.groundAt(px, pz) + 2.2, z: pz, yaw: Math.atan2(best.x - px, best.z - pz), pitch: 0.22, n: bn };
        } else if (name === 'water') {
            // the nearest open sea: out from the start in sixteen directions, the first water over 5 m deep; from 1.5 m above it, looking further out
            let best = null;
            for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; for (let r = 50; r < 4000; r += 25) { const x = cam.x + Math.sin(a) * r, z = cam.z + Math.cos(a) * r; if (plan.heightAt(x, z) < -5) { if (!best || r < best.r) best = { r, a, x, z }; break; } } }
            if (!best) return null;
            d = { x: best.x, y: 1.5, z: best.z, yaw: best.a + 0.5, pitch: -0.1 };
        } else {
            const fl = g.everglades && g.everglades.flora;
            if (!fl) return null;
            // where the sawgrass is thickest round a spot (of a coarse grid over the land)
            const at = (xx, zz) => fl.grassAt(xx, zz, plan.heightAt(xx, zz));
            let bn = 0;
            for (let x = -6700; x < 6700; x += 60) for (let z = -10400; z < 10400; z += 60) {
                if (!(plan.swampAt(x, z) > 0.45) || at(x, z) < 0.3) continue;
                let n = 0;
                for (let a = 0; a < 8; a++) for (const r of [8, 18, 30]) n += at(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r) > 0.3 ? 1 : 0;
                if (n > bn) { bn = n; d = { x, y: Math.max(0, plan.heightAt(x, z)) + 1.5, z, yaw: 0.8, pitch: -0.22, n }; }
            }
        }
        if (d) { g.debugCam = d; window.__hold = false; g.timeScale = 1; window.__phase = false; }
        return d;
    }, name);
    const setMode = (m) => ev((m) => { const g = window.__NH; g.settings.upscaling = m; g.applySettings('upscaling'); g.pendingResize = true; window.__frame(performance.now()); }, m);
    const sway = (on) => ev((on) => { window.__NH.post.pipeline.motion.sway.enabled = on; }, on);
    const save = (file, b64) => fs.writeFileSync(path.join(OUT, file), Buffer.from(b64, 'base64'));

    for (const view of VIEWS) {
        const d = await place(view);
        if (!d) { check(view === 'sawgrass' ? false : false, `${view}: no place found for the view`); continue; }
        await page.waitForTimeout(view === 'sawgrass' ? 14000 : 8000);
        for (let k = 0; k < 300; k++) { if (await ev(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await page.waitForTimeout(200); }
        await ev(() => { window.__hold = true; window.__NH.timeScale = 0.0001; window.__phase = true; window.__wind = 20; });
        const R = report.views[view] = { cam: d };
        // ---- 1. still: the phases held
        await setMode('performance'); await sway(true);
        const still = await ev(() => { for (let k = 0; k < 4; k++) window.__step(0); const m = window.__mot(), S = window.__NH.post.pipeline.motion; return { share: m.share, draws: S.sway.stats.draws, rigid: S.stats.meshes + S.stats.sets + S.stats.people }; });
        R.still = still;
        check(still.draws === 0 && still.share === 0, `${view}: still (the phases held): no swaying draw, no pixel flagged (${still.draws} draws, ${(still.share * 100).toFixed(2)} % flagged)`);
        // ---- the reference: Native on the last phase, settled
        await setMode('native');
        save(`mv_${view}_native.jpg`, await ev((N) => { window.__NH.post.pipeline.taa.reset = true; window.__align(); for (let k = 0; k < 41; k++) window.__step(N); return window.__grab('ref'); }, N));
        // ---- 2 and 3. Performance over the moving frames, with the new vectors and without
        await setMode('performance');
        const run = (on, name) => ev(([on, name, N]) => {
            const g = window.__NH, pl = g.post.pipeline, S = pl.motion.sway;
            S.enabled = on; pl.taa.reset = true; window.__align();
            let draws = 0, reach = 0;
            for (let i = 0; i <= N; i++) { window.__step(i); draws = Math.max(draws, S.stats.draws); reach = Math.max(reach, S.stats.reach); }
            const m = window.__mot();
            const pic = window.__grab(name);
            const out = { draws, reach: +reach.toFixed(1), share: m.share, meanPx: +m.meanPx.toFixed(3), maxPx: +m.maxPx.toFixed(2), pic };
            if (on) {
                window.__mask = m;
                // the vectors as a picture: red and green the motion (8 pixels: full), blue where flagged
                const c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
                const x = c.getContext('2d'), im = x.createImageData(m.w, m.h);
                for (let j = 0; j < m.h; j++) for (let i2 = 0; i2 < m.w; i2++) { const k = (m.h - 1 - j) * m.w + i2, o = (j * m.w + i2) * 4; im.data[o] = 128 + m.x[k] * 16; im.data[o + 1] = 128 + m.y[k] * 16; im.data[o + 2] = m.a[k] ? 255 : 40; im.data[o + 3] = 255; }
                x.putImageData(im, 0, 0);
                out.vec = c.toDataURL('image/png').split(',')[1];
                // consistency: the phase stepped back by one: at the place a point came from, the opposite vector
                window.__step(N - 1);
                const b = window.__mot(), err = [];
                for (let j = 2; j < m.h - 2; j += 2) for (let i2 = 2; i2 < m.w - 2; i2 += 2) {
                    const k = j * m.w + i2;
                    if (!m.a[k]) continue;
                    const l = Math.hypot(m.x[k], m.y[k]);
                    if (l < 0.3) continue;
                    const qx = Math.round(i2 - m.x[k]), qy = Math.round(j - m.y[k]);
                    if (qx < 0 || qy < 0 || qx >= m.w || qy >= m.h) continue;
                    const q = qy * m.w + qx;
                    if (!b.a[q]) continue;
                    err.push(Math.hypot(b.x[q] + m.x[k], b.y[q] + m.y[k]) / l);
                }
                err.sort((p, q) => p - q);
                out.back = { n: err.length, median: err.length ? +err[err.length >> 1].toFixed(3) : null, p80: err.length ? +err[Math.floor(err.length * 0.8)].toFixed(3) : null };
            }
            return out;
        }, [on, name, N]);
        const on = await run(true, 'on'), off = await run(false, 'off');
        save(`mv_${view}_after.jpg`, on.pic); save(`mv_${view}_before.jpg`, off.pic); save(`mv_${view}_vectors.png`, on.vec);
        delete on.pic; delete off.pic; delete on.vec;
        R.on = on; R.off = off;
        check(on.draws > 0 && on.share > 0.01 && on.meanPx > 0.05, `${view}: moving: ${(on.share * 100).toFixed(1)} % of the picture flagged with motion, mean ${on.meanPx} px a frame (most ${on.maxPx}), ${on.draws} draw call(s), reach ${on.reach} m`);
        check(off.share === 0 && off.draws === 0, `${view}: with the new vectors off nothing of it is in the motion target (${(off.share * 100).toFixed(2)} %)`);
        check(on.back.n > 50 && on.back.median < 0.3, `${view}: the vectors are consistent (the phase stepped back: the opposite vector where the point came from; median error ${on.back.median} of the vector's length, 80 % under ${on.back.p80}, ${on.back.n} points)`);
        // the pictures against the reference: over the moving pixels and over the whole picture
        const cmp = await ev(() => {
            const P = window.__pics, m = window.__mask, c = window.__NH.renderer.domElement, Wc = c.width, Hc = c.height;
            const inMask = (px, py) => m.a[Math.min(m.h - 1, Math.floor((Hc - 1 - py) * m.h / Hc)) * m.w + Math.min(m.w - 1, Math.floor(px * m.w / Wc))];
            const one = (A, B, masked) => {
                let s2 = 0, n = 0;
                for (let y = 0; y < Hc; y++) for (let x = 0; x < Wc; x++) { if (masked && !inMask(x, y)) continue; const i = (y * Wc + x) * 4; for (let k = 0; k < 3; k++) { const dd = A[i + k] - B[i + k]; s2 += dd * dd; n++; } }
                return +(10 * Math.log10(255 * 255 / Math.max(1e-6, s2 / Math.max(1, n)))).toFixed(2);
            };
            // sharpness: the mean size of the luma's second difference over the moving pixels (blur and ghosts lower or raise it against the reference)
            const sharp = (A) => {
                let s = 0, n = 0; const L = (i) => A[i] * 0.3 + A[i + 1] * 0.59 + A[i + 2] * 0.11;
                for (let y = 1; y < Hc - 1; y++) for (let x = 1; x < Wc - 1; x++) { if (!inMask(x, y)) continue; const i = (y * Wc + x) * 4; s += Math.abs(4 * L(i) - L(i - 4) - L(i + 4) - L(i - Wc * 4) - L(i + Wc * 4)); n++; }
                return +(s / Math.max(1, n)).toFixed(2);
            };
            // a crop where the two runs differ most (of a grid of windows), three times enlarged
            const cw = 240, chh = 135;
            let cx = 0, cy = 0, bd = -1;
            for (let y0 = 0; y0 + chh <= Hc; y0 += 45) for (let x0 = 0; x0 + cw <= Wc; x0 += 60) {
                let s = 0;
                for (let y = y0; y < y0 + chh; y += 2) for (let x = x0; x < x0 + cw; x += 2) { const i = (y * Wc + x) * 4; s += Math.abs(P.on[i + 1] - P.off[i + 1]); }
                if (s > bd) { bd = s; cx = x0; cy = y0; }
            }
            const crop = (A) => { const cv = document.createElement('canvas'); cv.width = cw * 3; cv.height = chh * 3; const x = cv.getContext('2d'), im = x.createImageData(cw * 3, chh * 3); for (let y = 0; y < chh * 3; y++) for (let xx = 0; xx < cw * 3; xx++) { const s = ((cy + Math.floor(y / 3)) * Wc + cx + Math.floor(xx / 3)) * 4, o = (y * cw * 3 + xx) * 4; im.data[o] = A[s]; im.data[o + 1] = A[s + 1]; im.data[o + 2] = A[s + 2]; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); return cv.toDataURL('image/png').split(',')[1]; };
            return { psnrMoving: { on: one(P.on, P.ref, true), off: one(P.off, P.ref, true) }, psnrAll: { on: one(P.on, P.ref, false), off: one(P.off, P.ref, false) }, sharp: { ref: sharp(P.ref), on: sharp(P.on), off: sharp(P.off) },
                crops: { native: crop(P.ref), after: crop(P.on), before: crop(P.off) } };
        });
        for (const k of Object.keys(cmp.crops)) save(`mv_${view}_crop_${k}.png`, cmp.crops[k]);
        delete cmp.crops;
        R.picture = cmp;
        console.log(`[r22mv] ${view}: Performance (50 %) against Native held on the same phase: over the moving pixels PSNR ${cmp.psnrMoving.off} dB without the new vectors, ${cmp.psnrMoving.on} dB with them; whole picture ${cmp.psnrAll.off} -> ${cmp.psnrAll.on} dB; sharpness (reference ${cmp.sharp.ref}) ${cmp.sharp.off} -> ${cmp.sharp.on}`);
        check(cmp.psnrMoving.on >= cmp.psnrMoving.off - 0.05, `${view}: the rebuilt picture is no further from the reference with the new vectors (${cmp.psnrMoving.off} -> ${cmp.psnrMoving.on} dB over the moving pixels)`);
        // ---- 4. cost: the frame and the motion pass, on and off in turn; a gale and a breeze; Performance and the level's own mode
        // (the frame, new vectors on and off in turn; and the motion pass alone with the drawing it causes: the
        // graphics queue is emptied before and after it by reading a pixel back)
        const cost = (wind) => ev((wind) => {
            const g = window.__NH, pl = g.post.pipeline, M = pl.motion, S = M.sway, gl = g.renderer.getContext(), px = new Uint8Array(4), h4 = new Uint16Array(4);
            window.__wind = wind;
            const T = { on: [], off: [] }, Mo = { on: [], off: [] };
            let draws = 0, reach = 0, tris = 0, all = 0, calls = 0, pass = 0;
            const render = M.render.bind(M);
            M.render = (r, ...a) => { r.readRenderTargetPixels(pl.scene.rt, 0, 0, 1, 1, h4); const t0 = performance.now(); const out = render(r, ...a); r.readRenderTargetPixels(M.target.rt, 0, 0, 1, 1, h4); pass = performance.now() - t0; return out; };
            // (blocks of one frame to start and eight timed: every block holds each of the shadow cascades' turns twice)
            let i = 0;
            for (let b = 0; b < 8; b++) {
                const on = b % 2 === 0;
                S.enabled = on;
                window.__step(i++);
                for (let k = 0; k < 8; k++) {
                    const t0 = performance.now(); window.__step(i++); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
                    T[on ? 'on' : 'off'].push(performance.now() - t0); Mo[on ? 'on' : 'off'].push(pass);
                    if (on) { draws = Math.max(draws, S.stats.draws); reach = Math.max(reach, S.stats.reach); tris = Math.max(tris, S.stats.triangles); all = g.renderer.info.render.triangles; calls = g.renderer.info.render.calls; }
                }
            }
            M.render = render;
            const med = (a) => { a.sort((p, q) => p - q); return +a[a.length >> 1].toFixed(2); };
            S.enabled = true; window.__wind = 20;
            return { wind, frameOn: med(T.on), frameOff: med(T.off), passOn: med(Mo.on), passOff: med(Mo.off), draws, reach: +reach.toFixed(1), triangles: Math.round(tris), frameTriangles: all, frameCalls: calls, drawn: `${pl.w}x${pl.h}` };
        }, wind);
        // (the level's own mode too: High and Ultra draw 77 % by default)
        R.cost = { gale: await cost(20), breeze: await cost(4) };
        await setMode('quality');
        R.cost.galeQ = await cost(20); R.cost.breezeQ = await cost(4);
        for (const k of ['gale', 'breeze', 'galeQ', 'breezeQ']) { const c = R.cost[k]; console.log(`[r22mv] ${view}: cost in a ${k.startsWith('gale') ? 'gale' : 'breeze'} (${c.wind} m/s, drawn ${c.drawn}; software drawing): the motion pass with its drawing ${c.passOff} ms without, ${c.passOn} ms with: +${(c.passOn - c.passOff).toFixed(2)} ms = ${((c.passOn - c.passOff) / c.frameOff * 100).toFixed(2)} % of the frame (${c.frameOff} ms; measured whole ${c.frameOn} ms with); ${c.draws} draw call(s) of the frame's ${c.frameCalls}, ${c.triangles} triangles of the frame's ${c.frameTriangles} (${(c.triangles / Math.max(1, c.frameTriangles) * 100).toFixed(2)} %), reach ${c.reach} m`); }
        await sway(true);
    }
    const programs1 = await ev(() => window.__NH.renderer.info.programs.length);
    check(programs1 === programs0, `no shader program compiled after the loading screen (${programs0} -> ${programs1})`);
    report.programs = [programs0, programs1];
    if (errors.length) { fails++; console.error('[r22mv] page errors:\n' + errors.slice(0, 5).join('\n')); }
    await page.close();
    // ---- at Medium the new vectors are off (the temporal upscaler and its motion pass run there)
    if (!process.argv.includes('--no-medium')) {
        const B = await boot('medium');
        const md = await B.page.evaluate(() => {
            const g = window.__NH, pl = g.post.pipeline, S = pl.motion.sway;
            g.settings.upscaling = 'performance'; g.applySettings('upscaling'); g.pendingResize = true;
            window.__hold = true; g.timeScale = 0.0001; window.__phase = true; window.__wind = 20;
            let draws = 0;
            for (let i = 0; i < 6; i++) { window.__step(i); draws += S.stats.draws + pl.motion.stats.sway; }
            return { enabled: S.enabled, draws, taa: pl.on.taa && pl.fx.taa > 0, motionTarget: !!pl.motion.target, items: S.items.length };
        });
        report.medium = md;
        check(md.enabled === false && md.draws === 0, `at Medium the new vectors are off: no draw in a gale (the upscaler on: ${md.taa}, ${md.items} swaying meshes known)`);
        if (B.errors.length) { fails++; console.error('[r22mv] page errors (medium):\n' + B.errors.slice(0, 5).join('\n')); }
    }
} catch (e) {
    fails++;
    console.error('[r22mv] error', e && e.stack || e);
} finally {
    fs.writeFileSync(path.join(OUT, `mv_${quality}.json`), JSON.stringify(report, null, 1));
    await browser.close();
    clearTimeout(kill);
}
console.log(fails ? `[r22mv] FAILED (${fails})` : '[r22mv] passed');
process.exit(fails ? 1 : 0);
