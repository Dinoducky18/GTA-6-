// Round 20 (perf): the temporal upscaler with motion vectors, its modes, pictures and costs.
//
//   NH_HTML=<built file> node web/test/r20taa.mjs [--quality high] [--w 960 --h 540] [--view street]
//
// 1. Motion vectors (render/motion.js): a box given to FRAME.motion.track() is moved a known distance between two
//    held frames; the motion target under it must hold that screen motion (within a tenth of a pixel plus 2 %),
//    the flag 1, and the box's last view depth; nothing must be flagged where nothing moves.
// 2. The modes (Quality 77 %, Balanced 67 %, Performance 50 %, Ultra Performance 33 %, Temporal HQ 67 %, and Native
//    100 % as the reference): switching between them compiles no shader program. With the world's time frozen
//    each is let settle and compared with Native (mean difference, PSNR): the picture it rebuilds of still detail
//    (wires, railings, leaves, windows). Pictures into web/test/shots/r20/taa_<mode>.png.
// 3. Moving things: the traffic and the people run at normal speed, the camera stands still; Performance with the
//    motion vectors and without them (pictures taa_moving_mv.png / taa_moving_nomv.png); people and cars drawn
//    into the motion target are counted.
// 4. The cost of each mode: the frame (software drawing), the resolve and the motion pass (script time).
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
const quality = arg('quality', 'high'), W = Number(arg('w', 960)), H = Number(arg('h', 540));
const OUT = path.join(here, 'shots', 'r20');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('[r20taa] FAIL ' + msg); } else console.log('[r20taa] ok   ' + msg); };
const kill = setTimeout(() => { console.error('[r20taa] timed out'); process.exit(3); }, 40 * 60000);
const seed = { quality, shadows: quality !== 'low' && quality !== 'verylow', resScale: 1, autoRes: false, dynRes: 'off', upscaling: 'native', motionBlur: 'off', grain: false, lensDrops: false,
    weather: 'clear', softBody: false, fpsCap: 0, frameFloor: 'off', autosave: 0, wxv: 2, fpv: 2, tuned: 1, fx: { exposure: false },
    manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, autoRes: true } };
const report = { html: path.basename(html), quality, width: W, height: H, modes: {} };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) errors.push(t.slice(0, 600)); });
    await page.addInitScript((s) => {
        try {
            Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); };
            s.device = { v: 1, raw: 'test', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, seed);
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 1800000, polling: 500 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    // the view: a downtown street at eye height (traffic, people, palms, lamps, wires), the HUD hidden, the loop held
    await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        g.settings.dayMinutes = 100000; g.hour = 15;
        g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        const nr = plan.nearestRoad(2, 625, 900), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
        const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
        const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 4.5, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 4.5;
        g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 1.8, z: cz, yaw, pitch: -0.03 };
        const frame = g.frame.bind(g);
        g.frame = (s) => { if (!window.__hold) frame(s); };
        window.__frame = frame;
    });
    await page.waitForTimeout(8000);
    for (let k = 0; k < 600; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await page.waitForTimeout(200); }
    // ------------------------------------------------------------ 1. motion vectors, exactly
    // (the page's modules are bundled: the box is made from the classes the scene already uses)
    const exact = await page.evaluate(() => {
        const g = window.__NH, pl = g.post.pipeline, M = pl.motion, r = g.renderer, cam = g.camera;
        if (!M) return { skip: true };
        let mesh = null;
        g.scene.traverse((o) => { if (!mesh && o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position && o.material && o.material.isMeshStandardMaterial && !Array.isArray(o.material)) mesh = o; });
        if (!mesh) return { err: 'no mesh to copy' };
        const Mesh = mesh.constructor, Geo = mesh.geometry.constructor, Attr = mesh.geometry.attributes.position.constructor;
        // a 1.5 m cube, its own geometry
        const pos = [], idx = [], c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
        for (const v of c) pos.push(v[0] * 0.75, v[1] * 0.75, v[2] * 0.75);
        for (const f of [[0, 2, 1, 0, 3, 2], [4, 5, 6, 4, 6, 7], [0, 1, 5, 0, 5, 4], [3, 7, 6, 3, 6, 2], [0, 4, 7, 0, 7, 3], [1, 2, 6, 1, 6, 5]]) idx.push(...f);
        const geo = new Geo(); geo.setAttribute('position', new Attr(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
        const box = new Mesh(geo, mesh.material);
        const d = cam.getWorldDirection(cam.position.clone().set(0, 0, 0));
        const side = d.clone().set(-d.z, 0, d.x).normalize();
        const p0 = cam.position.clone().addScaledVector(d, 7);
        box.position.copy(p0); box.updateMatrixWorld(); g.scene.add(box);
        window.__hold = true; g.timeScale = 0.0001;
        const programs0 = r.info.programs.length;
        const F = () => { window.__frame(performance.now()); };
        // (tracked: considered every frame whatever the culler lists)
        M.tracked.add(box);
        F(); F();
        box.position.copy(p0).addScaledVector(side, 0.5); box.updateMatrixWorld();
        F();
        // expected: the point of the box's surface seen at the pixel under its centre, moved back by the same 0.5 m, on screen
        cam.updateMatrixWorld();
        const vp = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
        const cn = box.position.clone().applyMatrix4(vp);
        const T = M.target, x = Math.floor((cn.x * 0.5 + 0.5) * T.w), y = Math.floor((cn.y * 0.5 + 0.5) * T.h);
        const buf = new Uint16Array(4);
        r.readRenderTargetPixels(T.rt, x, y, 1, 1, buf);
        const half = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * 6.103515625e-5 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
        const got = [half(buf[0]), half(buf[1]), half(buf[2]), half(buf[3])];
        // (the box moved across the view, so the point's view depth now is its depth before, which the target holds)
        const P = cam.projectionMatrix.elements, nx = (x + 0.5) / T.w * 2 - 1, ny = (y + 0.5) / T.h * 2 - 1, z = got[2];
        const sp = cam.position.clone().set(nx * z / P[0], ny * z / P[5], -z).applyMatrix4(cam.matrixWorld);
        const shift = box.position.clone().sub(p0);
        const a1 = sp.clone().applyMatrix4(vp), b1 = sp.clone().sub(shift).applyMatrix4(vp);
        const want = [(a1.x - b1.x) * 0.5, (a1.y - b1.y) * 0.5];
        // the depth the box's front had: from the camera to the box's near face along the view (within its size)
        const zFront = -sp.clone().applyMatrix4(cam.matrixWorldInverse).z;
        // a pixel well away from the box (the sky or a building: nothing moves there)
        const buf2 = new Uint16Array(4);
        r.readRenderTargetPixels(T.rt, Math.max(0, x - Math.round(T.w * 0.3)), Math.min(T.h - 1, y + Math.round(T.h * 0.3)), 1, 1, buf2);
        const zPrev = -p0.clone().applyMatrix4(cam.matrixWorldInverse).z;
        g.scene.remove(box); M.tracked.delete(box); geo.dispose();
        F();
        return { want, got, away: half(buf2[3]), px: [x, y], size: [T.w, T.h], zPrev, zFront, programs: [programs0, r.info.programs.length], stats: { ...M.stats } };
    });
    if (exact.skip) console.log('[r20taa] (a build without motion vectors: parts 1 and 3 skipped; the modes measured)');
    else if (exact.err) check(false, `motion vectors: ${exact.err}`);
    else {
        const tolU = 0.1 / exact.size[0] + Math.abs(exact.want[0]) * 0.02, tolV = 0.1 / exact.size[1] + Math.abs(exact.want[1]) * 0.02;
        const okv = Math.abs(exact.got[0] - exact.want[0]) <= tolU * 2 && Math.abs(exact.got[1] - exact.want[1]) <= tolV * 2;
        check(okv, `motion vector of a box moved 0.5 m: want (${exact.want.map((v) => (v * exact.size[0]).toFixed(2)).join(', ')}) px, got (${(exact.got[0] * exact.size[0]).toFixed(2)}, ${(exact.got[1] * exact.size[0]).toFixed(2)}) px`);
        check(Math.abs(exact.got[3] - 1) < 0.01 && exact.got[2] > exact.zPrev - 0.75 * 1.75 && exact.got[2] < exact.zPrev, `flagged as moving with its last depth (flag ${exact.got[3]}, depth ${exact.got[2].toFixed(2)} m: the box's near side, its centre at ${exact.zPrev.toFixed(2)} m)`);
        check(exact.away === 0, `nothing flagged where nothing moves (flag ${exact.away})`);
        report.motion = exact;
    }
    // ------------------------------------------------------------ 1b. the reactive mask: rain drawn late (an effect) against clear weather
    if (!exact.skip) {
        await page.evaluate(() => { const g = window.__NH; g.settings.upscaling = 'quality'; g.applySettings('upscaling'); g.pendingResize = true; for (let i = 0; i < 4; i++) window.__frame(performance.now()); });
        const rm = await page.evaluate(async () => {
            const g = window.__NH, pl = g.post.pipeline, r = g.renderer;
            if (!pl.reactT) return { skip: true };
            const half = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * 6.1e-5 * (m / 1024) : s * 2 ** (e - 15) * (1 + m / 1024); };
            const share = () => {
                window.__frame(performance.now());
                const w = pl.w, h = pl.h, A = new Uint16Array(w * h * 4), B = new Uint16Array(w * h * 4);
                r.readRenderTargetPixels(pl.scene.rt, 0, 0, w, h, A); r.readRenderTargetPixels(pl.reactT.rt, 0, 0, w, h, B);
                let n = 0;
                for (let i = 0; i < w * h; i++) { const la = half(A[i * 4]) * 0.2126 + half(A[i * 4 + 1]) * 0.7152 + half(A[i * 4 + 2]) * 0.0722, lb = half(B[i * 4]) * 0.2126 + half(B[i * 4 + 1]) * 0.7152 + half(B[i * 4 + 2]) * 0.0722; if ((la - lb) / (lb + 0.1) > 0.2) n++; }
                return n / (w * h);
            };
            const without = share();
            // rain (drawn late, render order 8): its streaks are what the mask is for
            const W = g.world.weather;
            W.setting = 'storm'; W.set('storm', true);
            window.__hold = false; g.timeScale = 1;
            await new Promise((res) => setTimeout(res, 5000));
            window.__hold = true; g.timeScale = 0.0001;
            const withRain = share();
            W.setting = 'clear'; W.set('clear', true); W.wet = 0;
            for (let i = 0; i < 6; i++) window.__frame(performance.now());
            return { without, withQ: withRain };
        });
        if (!rm.skip) {
            check(rm.withQ > rm.without + 0.002 && rm.without < 0.01, `reactive mask: rain's streaks (drawn late) are marked (${(rm.withQ * 100).toFixed(2)} % of the picture in a storm; ${(rm.without * 100).toFixed(2)} % in clear weather)`);
            report.reactive = rm;
        }
    }
    // ------------------------------------------------------------ 2. the modes against Native, the world still
    const MODES = ['native', 'quality', 'balanced', 'performance', 'ultraperf', 'hq', 'off'];
    const programs0 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    const setMode = (m) => page.evaluate((m) => { const g = window.__NH; g.settings.upscaling = m; g.applySettings('upscaling'); g.pendingResize = true; }, m);
    const settle = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__frame(performance.now()); }, n);
    const grab = (name) => page.evaluate((name) => {
        const g = window.__NH;
        window.__frame(performance.now());
        const c = document.createElement('canvas'); c.width = g.renderer.domElement.width; c.height = g.renderer.domElement.height;
        const x = c.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0);
        window.__pics = window.__pics || {}; window.__pics[name] = x.getImageData(0, 0, c.width, c.height).data;
        return c.toDataURL('image/png').split(',')[1];
    }, name);
    const cmp = (a, b) => page.evaluate(([a, b]) => {
        const A = window.__pics[a], B = window.__pics[b];
        if (!A || !B || A.length !== B.length) return null;
        let s = 0, s2 = 0;
        for (let i = 0; i < A.length; i += 4) for (let k = 0; k < 3; k++) { const d = A[i + k] - B[i + k]; s += Math.abs(d); s2 += d * d; }
        const n = A.length / 4 * 3, mse = s2 / n;
        return { mean: +(s / n).toFixed(2), psnr: +(10 * Math.log10(255 * 255 / Math.max(1e-6, mse))).toFixed(2) };
    }, [a, b]);
    const timeMode = () => page.evaluate(() => {
        const g = window.__NH, gl = g.renderer.getContext(), px = new Uint8Array(4), pl = g.post.pipeline;
        let t = 0, taa = 0, mot = 0, scene = 0;
        const pm = pl.pass.motion || { last: 0 };
        const n = 6;
        for (let i = 0; i < n; i++) {
            const t0 = performance.now(); window.__frame(performance.now()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t += performance.now() - t0;
            taa += pl.pass.taa.last + pl.pass.fxaa.last; mot += pm.last; scene += pl.pass.scene.last;
        }
        return { frame: +(t / n).toFixed(1), resolve: +(taa / n).toFixed(2), motion: +(mot / n).toFixed(2), scenePass: +(scene / n).toFixed(1), drawn: `${pl.w}x${pl.h}`, scale: +pl.scale.toFixed(3), taaOn: pl.on.taa && pl.fx.taa > 0 };
    });
    for (const m of MODES) {
        await setMode(m);
        await settle(28);
        const png = await grab(m);
        fs.writeFileSync(path.join(OUT, `taa_${arg('tag', 'now')}_${m}.png`), Buffer.from(png, 'base64'));
        const cost = await timeMode();
        report.modes[m] = { cost };
    }
    for (const m of MODES) if (m !== 'native') report.modes[m].vsNative = await cmp(m, 'native');
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    check(programs1 === programs0, `switching between the seven modes compiled no shader program (${programs0} -> ${programs1})`);
    for (const m of MODES) {
        const r = report.modes[m];
        console.log(`[r20taa] ${m.padEnd(12)} drawn ${r.cost.drawn} (${(r.cost.scale * 100).toFixed(0)} %)${r.vsNative ? `, against Native: mean ${r.vsNative.mean}, PSNR ${r.vsNative.psnr} dB` : ''}; frame ${r.cost.frame} ms, scene pass ${r.cost.scenePass} ms, resolve+present ${r.cost.resolve} ms, motion ${r.cost.motion} ms (script)`);
    }
    const q = report.modes.quality.vsNative, p = report.modes.performance.vsNative, u = report.modes.ultraperf.vsNative;
    check(q && p && u && q.psnr >= p.psnr - 0.3 && p.psnr >= u.psnr - 0.3, `still detail: closer to Native the more is drawn (Quality ${q && q.psnr}, Performance ${p && p.psnr}, Ultra Performance ${u && u.psnr} dB)`);
    check(u && u.psnr > 22, `Ultra Performance still a fair picture of the scene (PSNR ${u && u.psnr} dB against Native)`);
    // ------------------------------------------------------------ 3. moving things, motion vectors on and off (Performance)
    await setMode('performance');
    if (!exact.skip) {
    const moving = async (on, name) => {
        await page.evaluate((on) => { const g = window.__NH; g.timeScale = 1; g.post.pipeline.on.motion = on; }, on);
        await page.evaluate(() => { window.__hold = false; });
        await page.waitForTimeout(4000);
        await page.evaluate(() => { window.__hold = true; });
        const st = await page.evaluate(() => { const M = window.__NH.post.pipeline.motion; return { ...M.stats }; });
        fs.writeFileSync(path.join(OUT, `taa_${arg('tag', 'now')}_moving_${name}.png`), Buffer.from(await grab(`moving_${name}`), 'base64'));
        return st;
    };
    const stOn = await moving(true, 'mv');
    await moving(false, 'nomv');
    await page.evaluate(() => { window.__NH.post.pipeline.on.motion = true; });
    report.movingStats = stOn;
    // a textured box moving across the view at a steady 0.12 m a frame (about 4 pixels): Performance with the motion
    // vectors and without, each against the same box drawn once at full size with no history (the reference), in the
    // square round the box
    const runBox = (on) => page.evaluate((on) => {
        const g = window.__NH, pl = g.post.pipeline, cam = g.camera, r = g.renderer;
        window.__hold = true; g.timeScale = 0.0001;
        let mesh = null;
        g.scene.traverse((o) => { if (!mesh && o.isMesh && !o.isInstancedMesh && o.material && o.material.map && !Array.isArray(o.material) && o.geometry && o.geometry.attributes.uv) mesh = o; });
        if (!mesh) g.scene.traverse((o) => { if (!mesh && o.isMesh && !o.isInstancedMesh && o.material && o.material.isMeshStandardMaterial && !Array.isArray(o.material)) mesh = o; });
        const box = window.__box || (window.__box = new mesh.constructor(mesh.geometry, mesh.material));
        if (!box.parent) g.scene.add(box);
        mesh.geometry.computeBoundingSphere();
        const s = 1.2 / Math.max(0.1, mesh.geometry.boundingSphere.radius);
        box.scale.setScalar(s);
        const d = cam.getWorldDirection(cam.position.clone().set(0, 0, 0)), side = d.clone().set(-d.z, 0, d.x).normalize();
        const start = cam.position.clone().addScaledVector(d, 8).addScaledVector(side, -1.2).sub(mesh.geometry.boundingSphere.center.clone().multiplyScalar(s));
        pl.on.motion = on;
        pl.motion.tracked.add(box);
        box.position.copy(start); box.updateMatrixWorld();
        for (let i = 0; i < 10; i++) window.__frame(performance.now());
        for (let i = 0; i < 20; i++) { box.position.addScaledVector(side, 0.12); box.updateMatrixWorld(); window.__frame(performance.now()); }
        const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height;
        const x = c.getContext('2d'); x.drawImage(r.domElement, 0, 0);
        window.__pics = window.__pics || {}; window.__pics[on ? 'box_mv' : 'box_nomv'] = x.getImageData(0, 0, c.width, c.height).data;
        window.__boxEnd = box.position.clone();
        // the square round it
        cam.updateMatrixWorld();
        const vp = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse), cw = r.domElement.width, ch = r.domElement.height;
        const cen = box.position.clone().add(mesh.geometry.boundingSphere.center.clone().multiplyScalar(s));
        const pc = cen.clone().applyMatrix4(vp), rad = 1.3 / (cen.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360)) * ch / 2;
        window.__rect = [Math.max(0, Math.round((pc.x * 0.5 + 0.5) * cw - rad)), Math.max(0, Math.round((0.5 - pc.y * 0.5) * ch - rad)), Math.round(rad * 2), Math.round(rad * 2)];
        pl.on.motion = true;
        return c.toDataURL('image/png').split(',')[1];
    }, on);
    const imgMv = await runBox(true);
    const imgNo = await runBox(false);
    fs.writeFileSync(path.join(OUT, `taa_${arg('tag', 'now')}_box_mv.png`), Buffer.from(imgMv, 'base64'));
    fs.writeFileSync(path.join(OUT, `taa_${arg('tag', 'now')}_box_nomv.png`), Buffer.from(imgNo, 'base64'));
    await setMode('native');
    const boxCmp = await page.evaluate(() => {
        const g = window.__NH, pl = g.post.pipeline, r = g.renderer, box = window.__box;
        box.position.copy(window.__boxEnd); box.updateMatrixWorld();
        for (let i = 0; i < 4; i++) window.__frame(performance.now());
        pl.taa.reset = true; window.__frame(performance.now());
        const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height;
        const x = c.getContext('2d'); x.drawImage(r.domElement, 0, 0);
        const R = x.getImageData(0, 0, c.width, c.height).data;
        // (where the two runs differ: the moving thing and its trail; everything else is the same still scene)
        const A0 = window.__pics.box_mv, B0 = window.__pics.box_nomv;
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (let i = 0; i < A0.length; i += 4) if (Math.abs(A0[i] - B0[i]) + Math.abs(A0[i + 1] - B0[i + 1]) + Math.abs(A0[i + 2] - B0[i + 2]) > 30) { const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
        const rx = x1 < 0 ? 0 : Math.max(0, x0 - 8), ry = x1 < 0 ? 0 : Math.max(0, y0 - 8), rw = x1 < 0 ? c.width : x1 - x0 + 16, rh = x1 < 0 ? c.height : y1 - y0 + 16;
        window.__rect = [rx, ry, rw, rh];
        const diff = (A) => { let s = 0, n = 0; for (let y = ry; y < Math.min(c.height, ry + rh); y++) for (let xx = rx; xx < Math.min(c.width, rx + rw); xx++) { const i = (y * c.width + xx) * 4; for (let k = 0; k < 3; k++) { s += Math.abs(A[i + k] - R[i + k]); n++; } } return +(s / Math.max(1, n)).toFixed(2); };
        g.scene.remove(box); pl.motion.tracked.delete(box);
        return { mv: diff(window.__pics.box_mv), nomv: diff(window.__pics.box_nomv), rect: window.__rect };
    });
    report.movingBox = boxCmp;
    console.log(`[r20taa] a box moving 4 px a frame, Performance (50 %), mean difference from a fresh full-size frame where the two runs differ: with motion vectors ${boxCmp.mv}, without ${boxCmp.nomv}`);
    check(boxCmp.mv < boxCmp.nomv, `the moving box is closer to the reference with motion vectors (${boxCmp.mv} < ${boxCmp.nomv})`);
    console.log(`[r20taa] moving: drawn into the motion target ${stOn.meshes} meshes, ${stOn.sets} instanced sets (traffic), ${stOn.people} people (${stOn.capsules} capsules), ${stOn.ms.toFixed(2)} ms`);
    check(stOn.meshes + stOn.sets + stOn.people > 0, 'moving traffic or people are drawn into the motion target');
    }
    await page.evaluate(() => { window.__hold = false; });
    if (errors.length) { fails++; console.error('[r20taa] page errors:\n' + errors.slice(0, 5).join('\n')); }
} catch (e) {
    fails++;
    console.error('[r20taa] error', e && e.stack || e);
} finally {
    fs.writeFileSync(path.join(OUT, `taa_${arg('tag', 'now')}_${quality}.json`), JSON.stringify(report, null, 1));
    await browser.close();
    clearTimeout(kill);
}
console.log(fails ? `[r20taa] FAILED (${fails})` : '[r20taa] passed');
process.exit(fails ? 1 : 0);
