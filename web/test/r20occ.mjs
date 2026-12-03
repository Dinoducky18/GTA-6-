// Round 20 (perf): occlusion culling, measured and checked.
//
//   NH_HTML=<built file> node web/test/r20occ.mjs [--quality medium] [--views street,tower,miami,suburb,hills,country]
//        [--w 640 --h 360] [--frames 4] [--tag after] [--out web/test/shots/r20/occ_<tag>.json] [--shots 1]
//
// At each fixed view (looking forward and turned round) the game's loop is held and the very same
// frame (time frozen) is drawn three ways:
//   none    no occlusion at all (only the view's frustum)
//   on      the occlusion as built (world/visibility.js: buildings, and since round 20 the terrain, the people
//           and the larger single meshes)
//   none2   no occlusion again (a control: what differs between two identical frames is noise)
// For each: the scene pass's draw calls and triangles, the people drawn, and the frame's time (the software
// renderer: SwiftShader, a rough stand-in for a weak graphics chip). The test fails when the picture with
// occlusion differs from the one without by more than the control's noise: something that could be seen
// was left out.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const quality = arg('quality', 'medium');
const VIEWS = arg('views', 'street,tower,miami,suburb,hills,country').split(',').filter(Boolean);
const W = Number(arg('w', 640)), H = Number(arg('h', 360)), FRAMES = Number(arg('frames', 4));
const tag = arg('tag', 'now');
const OUT = path.join(here, 'shots', 'r20');
fs.mkdirSync(OUT, { recursive: true });
const outFile = arg('out', path.join(OUT, `occ_${tag}_${quality}.json`));
const SHOTS = arg('shots', '0') === '1';
const kill = setTimeout(() => { console.error('[r20occ] timed out'); process.exit(3); }, Number(arg('minutes', 60)) * 60000);

const seed = { quality, shadows: quality !== 'low' && quality !== 'verylow', resScale: 1, autoRes: false, dynRes: 'off', upscaling: 'off', motionBlur: 'off', grain: false, lensDrops: false,
    weather: 'clear', traffic: 1, people: 1, softBody: false, fpsCap: 0, frameFloor: 'off', autosave: 0, wxv: 2, fpv: 2, tuned: 1,
    fx: { exposure: false }, manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, autoRes: true } };
const report = { html: path.basename(html), tag, quality, width: W, height: H, views: {} };
let failed = 0;
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|program|webgl/i.test(t)) errors.push(t.slice(0, 500)); });
    await page.addInitScript((s) => {
        try {
            Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); };
            s.device = { v: 1, raw: 'test', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* the game copes */ }
    }, seed);
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 1800000, polling: 1000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 600)}`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 1800000, polling: 500 });
    const programs0 = await page.evaluate(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        const hud = document.getElementById('hud'); if (hud) hud.style.visibility = 'hidden';
        g.settings.dayMinutes = 100000;
        g.world.weather.setting = 'clear'; g.world.weather.set('clear', true); g.world.weather.wet = 0;
        g.timeScale = 0.0001;
        g.hour = 13;
        // the loop can be held: the test then draws frames itself
        const frame = g.frame.bind(g);
        g.frame = (s) => { if (!window.__hold) frame(s); };
        window.__frame = frame;
        return g.renderer.info.programs.length;
    });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
    const camOf = (kind) => page.evaluate((kind) => {
        const g = window.__NH, plan = g.world.plan, vs = plan.viewSpots || {};
        const onRoad = (sp, up) => {
            const nr = plan.nearestRoad(sp.x, sp.z, 900);
            if (!nr) return { x: sp.x, y: g.world.groundAt(sp.x, sp.z) + up, z: sp.z, yaw: 0.6, pitch: -0.04 };
            const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            const len = Math.hypot(B.x - A.x, B.z - A.z) || 1, yaw = Math.atan2(B.x - A.x, B.z - A.z);
            const cx = A.x + (B.x - A.x) * 0.22 - (B.z - A.z) / len * 2.2, cz = A.z + (B.z - A.z) * 0.22 + (B.x - A.x) / len * 2.2;
            return { x: cx, y: g.world.groundAt(cx, cz) + up, z: cz, yaw, pitch: up > 20 ? -0.3 : -0.04 };
        };
        if (kind === 'street') return onRoad({ x: 2, z: 625 }, 1.9);
        if (kind === 'tower') return onRoad({ x: 2, z: 625 }, 90);
        if (kind === 'miami') return onRoad(vs.oceanDrive || vs.towers || { x: 2, z: 625 }, 1.9);
        if (kind === 'suburb') return onRoad(vs.suburb || { x: 2, z: 625 }, 1.9);
        if (kind === 'hills') return onRoad({ x: -1173, z: -425 }, 1.9);
        if (kind === 'country') return onRoad(vs.forest || vs.rural || { x: 2, z: 625 }, 1.9);
        if (kind === 'farm') return onRoad(vs.rural || { x: 2, z: 625 }, 1.9);
        return onRoad({ x: 2, z: 625 }, 1.9);
    }, kind);
    const settle = async () => {
        await waitFrames(2);
        for (let k = 0; k < 900; k++) { if (await page.evaluate(() => { const st = window.__NH.world.stream; return !st || st.idle; })) break; await waitFrames(1); }
        await waitFrames(3);
    };
    // one mode: draws FRAMES frames of the held game and keeps the last one's counts, time and picture
    const mode = (m, keep) => page.evaluate(([m, n, keep]) => {
        const g = window.__NH, cu = g.post && g.post.culler, vis = g.world.city.vis;
        if (!window.__occSaved) window.__occSaved = cu ? cu.occlusion : null;
        const on = m === 'on';
        if (cu) cu.occlusion = on ? window.__occSaved : null;
        if (vis) vis.enabled = on;
        if (cu) cu.lastPos.set(1e9, 0, 0);       // (the views are rebuilt for this mode)
        const gl = g.renderer.getContext(), px = new Uint8Array(4);
        let ms = 0, calls = 0, tris = 0, people = 0, peopleAll = 0, peopleTris = 0;
        const pl = g.post.pipeline;
        for (let i = 0; i < n; i++) {
            const t0 = performance.now();
            window.__frame(performance.now());
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);      // (waits for the drawing to finish)
            ms = performance.now() - t0;
            calls = pl.pass.scene.calls; tris = pl.pass.scene.triangles;
            const hs = g.people && g.people.pool && g.people.pool.humans ? g.people.pool.humans.stats : null;
            people = hs ? (hs.nCam ?? hs.n) : 0; peopleAll = hs ? hs.n : 0; peopleTris = hs ? hs.tris : 0;
        }
        // the picture, straight after the last frame (before the browser shows and clears it)
        const c = document.createElement('canvas'); c.width = g.renderer.domElement.width; c.height = g.renderer.domElement.height;
        const x = c.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0);
        window.__pics = window.__pics || {};
        window.__pics[m] = x.getImageData(0, 0, c.width, c.height).data;
        const shot = keep ? c.toDataURL('image/jpeg', 0.85).split(',')[1] : null;
        const r = vis ? vis.report() : null;
        return { ms: +ms.toFixed(1), calls, tris, people, peopleAll, peopleTris, vis: r, inst: cu ? cu.report().instances[0] : 0, shot };
    }, [m, FRAMES, keep]);
    // (frames: 4 a mode, so that every mode's last frame has the shadow cascades at the same turn of their refresh)
    const diff = (a, b, img) => page.evaluate(([a, b, img]) => {
        const A = window.__pics[a], B = window.__pics[b], g = window.__NH.renderer.domElement;
        let big = 0, sum = 0, at = [];
        for (let i = 0; i < A.length; i += 4) { const d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; sum += d; if (d > 40) { big++; if (at.length < 8) at.push([(i / 4) % g.width, Math.floor(i / 4 / g.width)]); } }
        let png = null;
        if (img && big) {
            // the changed pixels, red over the picture without occlusion
            const c = document.createElement('canvas'); c.width = g.width; c.height = g.height;
            const x = c.getContext('2d'), im = x.createImageData(g.width, g.height);
            for (let i = 0; i < A.length; i += 4) { const d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; im.data[i] = d > 40 ? 255 : A[i] * 0.5; im.data[i + 1] = d > 40 ? 0 : A[i + 1] * 0.5; im.data[i + 2] = d > 40 ? 0 : A[i + 2] * 0.5; im.data[i + 3] = 255; }
            x.putImageData(im, 0, 0); png = c.toDataURL('image/png').split(',')[1];
        }
        return { big, mean: +(sum / (A.length / 4)).toFixed(3), pixels: A.length / 4, at, png };
    }, [a, b, img]);
    // the time of a mode, its frames drawn alternately with the other's (the machine's own drift is shared)
    const timeModes = async () => {
        const t = { none: [], on: [] };
        for (let k = 0; k < 3; k++) for (const m of ['none', 'on']) t[m].push((await mode(m, false)).ms);
        const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
        return { none: med(t.none), on: med(t.on) };
    };
    for (const v of VIEWS) {
        const c = await camOf(v);
        for (const dir of ['fwd', 'back']) {
            const cc = { ...c, yaw: c.yaw + (dir === 'back' ? Math.PI : 0) };
            await page.evaluate((cc) => { window.__hold = false; window.__NH.debugCam = { ...cc }; }, cc);
            await settle();
            await page.evaluate(() => { window.__hold = true; });
            const a = await mode('none', false), b = await mode('on', SHOTS), c2 = await mode('none2', false);
            const noise = await diff('none', 'none2'), d = await diff('none', 'on', true);
            if (d.png) fs.writeFileSync(path.join(OUT, `occ_${tag}_${quality}_${v}_${dir}_diff.png`), Buffer.from(d.png, 'base64'));
            delete d.png; delete noise.png;
            const t = await timeModes();
            const name = `${v}_${dir}`;
            // (a pixel or two of noise: shimmer that moves with the frame's time; anything over the control by
            // more than 0.05 % of the picture is something missing)
            const allowed = noise.big + Math.ceil(d.pixels * 0.0005);
            const ok = d.big <= allowed;
            if (!ok) failed++;
            report.views[name] = { cam: cc, none: { calls: a.calls, tris: a.tris, people: a.people, peopleAll: a.peopleAll, ms: t.none }, on: { calls: b.calls, tris: b.tris, people: b.people, ms: t.on }, vis: b.vis, noise, diff: d, ok };
            console.log(`[r20occ] ${tag} ${quality} ${name}: draws ${a.calls} -> ${b.calls}, tris ${(a.tris / 1000).toFixed(0)}k -> ${(b.tris / 1000).toFixed(0)}k, people drawn ${a.peopleAll} (all) -> ${a.people} (frustum) -> ${b.people} (and occlusion), frame ${t.none} -> ${t.on} ms; pixels changed ${d.big}${d.big ? ' at ' + JSON.stringify(d.at) : ''} (control ${noise.big}) ${ok ? 'ok' : 'FAIL: something visible was culled'}${b.vis ? ` | hidden ${b.vis.hidden}/${b.vis.tested}, occluders ${b.vis.occluders}${b.vis.terrain !== undefined ? `, terrain cols ${b.vis.terrain}` : ''}, draw ${b.vis.lastDrawMs} ms` : ''}`);
            if (SHOTS && b.shot) fs.writeFileSync(path.join(OUT, `occ_${tag}_${quality}_${name}.jpg`), Buffer.from(b.shot, 'base64'));
            void c2;
        }
    }
    await page.evaluate(() => { window.__hold = false; });
    const programs1 = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    report.programs = [programs0, programs1];
    if (programs1 !== programs0) console.log(`[r20occ] note: shader programs ${programs0} -> ${programs1} during the test (views reached new materials)`);
    if (errors.length) { failed++; console.error('[r20occ] page errors:\n' + errors.slice(0, 5).join('\n')); }
    // totals
    const tot = { none: { calls: 0, tris: 0, ms: 0 }, on: { calls: 0, tris: 0, ms: 0 } };
    for (const r of Object.values(report.views)) for (const m of ['none', 'on']) { tot[m].calls += r[m].calls; tot[m].tris += r[m].tris; tot[m].ms += r[m].ms; }
    report.total = tot;
    console.log(`[r20occ] ${tag} ${quality} total over ${Object.keys(report.views).length} views: draws ${tot.none.calls} -> ${tot.on.calls}, tris ${(tot.none.tris / 1e6).toFixed(2)}M -> ${(tot.on.tris / 1e6).toFixed(2)}M, frame ${tot.none.ms.toFixed(0)} -> ${tot.on.ms.toFixed(0)} ms`);
} catch (e) {
    failed++;
    console.error('[r20occ] error', e && e.stack || e);
} finally {
    fs.writeFileSync(outFile, JSON.stringify(report, null, 1));
    await browser.close();
    clearTimeout(kill);
}
console.log(failed ? `[r20occ] FAILED (${failed})` : '[r20occ] passed');
process.exit(failed ? 1 : 0);
