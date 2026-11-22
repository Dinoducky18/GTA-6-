// Screenshots from fixed cameras, for comparing the look of two builds.
//
//   node web/test/shots.mjs [--html web/dist/SBS-SandboxSimulator.html] [--prefix after]
//                           [--quality high] [--only name,name] [--w 960 --h 540]
//
// Opens the build from file://, starts a game, and for each camera below sets the
// debug camera, the hour and the weather, waits a few frames and saves
// web/test/shots/<prefix>_<name>.jpg. It also prints draw calls, triangles and an
// estimate of the texture memory for every view, and the load time and JS heap.
// Software rendering is slow, so everything waits on frames, not on time.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) {
    const { execSync } = await import('node:child_process');
    playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html')));
const prefix = arg('prefix', 'after');
const quality = arg('quality', 'high');
const only = arg('only', '');
const W = Number(arg('w', 960)), H = Number(arg('h', 540));
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });

// name, district seed (x, z), kind: street (eye level along the nearest road), walk
// (on the pavement), high (40 m up, looking down the street), hour, weather
const VIEWS = [
    ['downtown_day', 2, 625, 'street', 13, 'clear'],
    ['downtown_walk', 60, 560, 'walk', 10, 'clear'],
    ['downtown_night', 2, 625, 'street', 22, 'clear'],
    ['downtown_rain', 2, 625, 'street', 14, 'rain'],
    ['downtown_high', 2, 625, 'high', 16, 'clear'],
    ['harbor_day', 677, 1025, 'street', 11, 'clear'],
    ['boardwalk_day', -798, 1025, 'street', 15, 'clear'],
    ['oldquarter_day', -648, 575, 'street', 13, 'clear'],
    ['oldquarter_night', -648, 575, 'walk', 21, 'clear'],
    ['oldquarter_rain', -648, 575, 'walk', 12, 'rain'],
    ['hills_day', -1173, -425, 'street', 17, 'clear'],
    ['rustbelt_day', 977, 475, 'street', 9, 'cloudy'],
    ['airfield_day', 1127, -575, 'street', 13, 'clear'],
    ['pineridge_day', 2, -775, 'street', 12, 'clear'],
    ['park_day', 150, 300, 'park', 14, 'clear'],
    ['models_sheet', 0, 0, 'models', 13, 'clear'],
];

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[shots] timed out'); process.exit(3); }, Number(arg('minutes', 40)) * 60000);
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const preset = {
        low: { resScale: 0.6, shadows: false, drawDistance: 700 }, medium: { resScale: 0.8, shadows: true, drawDistance: 1000 },
        high: { resScale: 1, shadows: true, drawDistance: 1400 }, ultra: { resScale: 1, shadows: true, drawDistance: 2000 },
    }[quality];
    await page.addInitScript((s) => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { quality, ...preset, autoRes: false, weather: 'clear', traffic: 1, people: 1 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) errors.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    const loadS = (Date.now() - t0) / 1000;
    const mem = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1));
    console.log(`[shots] ${path.basename(html)} ${(fs.statSync(html).size / 1048576).toFixed(1)} MB, quality ${quality}: title after ${loadS.toFixed(1)} s, JS heap ${mem} MB`);
    const waitFrames = async (n) => {
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 });
    };
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await waitFrames(2);
    for (const [name, x, z, kind, hour, weather] of VIEWS) {
        if (only && !only.split(',').includes(name)) continue;
        await page.evaluate(([x, z, kind, hour, weather]) => {
            const g = window.__NH, plan = g.world.plan;
            const nr = plan.nearestRoad(x, z, 900);
            let cx = x, cz = z, yaw = 0, h = 1.9, pitch = -0.04;
            if (nr && kind !== 'park') {
                const e = nr.edge || plan.edges[nr.ei ?? nr.e] || null;
                cx = nr.x; cz = nr.z;
                if (e) {
                    const A = plan.nodes[e.a], B = plan.nodes[e.b];
                    cx = A.x + (B.x - A.x) * 0.22; cz = A.z + (B.z - A.z) * 0.22;
                    yaw = Math.atan2(B.x - A.x, B.z - A.z);
                    const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
                    const rx = -(B.z - A.z) / len, rz = (B.x - A.x) / len;
                    if (kind === 'street') { cx += rx * 2.2; cz += rz * 2.2; }
                    if (kind === 'walk') { const w = (e.cls === 0 ? 9.2 : e.cls === 1 ? 5.8 : 3) + 1.6; cx += rx * w; cz += rz * w; yaw += 0.35; h = 1.75; }
                }
            }
            if (kind === 'high') { h = 42; pitch = -0.42; }
            if (kind === 'park') {
                // the largest park on the map, from a quarter of the way in
                const parks = g.world.content.ground.filter((q) => q.type === 'park').sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
                if (parks[0]) { const q = parks[0]; cx = q.x0 + (q.x1 - q.x0) * 0.3; cz = q.z0 + (q.z1 - q.z0) * 0.3; }
                h = 1.8; yaw = 0.8; pitch = -0.1;
            }
            if (kind === 'models') {
                // every embedded model in rows on the runway, nearest level of detail, with a 1 m post beside each row
                const P = window.__NH_PBR, Mesh = g.world.city.groundMesh.constructor;
                const ids = P ? Object.keys(P.models) : [];
                const r = g.world.content.landmarks.runway;
                const x0 = 900, z0 = -560, y0 = (r ? r.y : g.world.groundAt(x0, z0)) + 0.06;
                if (!window.__NH_sheet) {
                    window.__NH_sheet = true;
                    ids.forEach((id, i) => {
                        const m = P.models[id];
                        const mesh = new Mesh(m.lods[0].geometry, m.lods[0].material);
                        mesh.position.set(x0 + (i % 8) * 3.2, y0, z0 + Math.floor(i / 8) * 4.5);
                        g.scene.add(mesh);
                        const far = new Mesh(m.lods[2].geometry, m.lods[2].material);
                        far.position.set(x0 + (i % 8) * 3.2 + 1.4, y0, z0 + Math.floor(i / 8) * 4.5 + 1.2);
                        g.scene.add(far);
                    });
                }
                cx = x0 + 11.5; cz = z0 - 9; h = 7; yaw = 0; pitch = -0.52;
            }
            const y = g.world.groundAt(cx, cz) + h;
            g.debugCam = { x: cx, y, z: cz, yaw, pitch };
            g.hour = hour;
            g.settings.dayMinutes = 100000;
            g.world.weather.setting = weather; g.world.weather.set(weather, true);
            if (weather === 'rain') g.world.weather.wet = 1;
        }, [x, z, kind, hour, weather]);
        await waitFrames(4);
        const file = path.join(outDir, `${prefix}_${name}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 600000 });
        const st = await page.evaluate(() => {
            const g = window.__NH, info = g.renderer.info;
            const seen = new Set(); let bytes = 0;
            const add = (t) => {
                if (!t || !t.isTexture || seen.has(t.uuid)) return; seen.add(t.uuid);
                const im = t.image; if (!im) return;
                const w = im.width || im.videoWidth || 0, h = im.height || 0, d = im.depth || 1;
                // 1030 is three.js's RGFormat (two channels); everything else here is four
                bytes += w * h * d * (t.format === 1030 ? 2 : 4) * (t.generateMipmaps === false ? 1 : 1.333);
            };
            const mats = new Set();
            g.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) mats.add(m); });
            for (const m of mats) {
                for (const k in m) add(m[k]);
                if (m.uniforms) for (const k in m.uniforms) add(m.uniforms[k] && m.uniforms[k].value);
                if (m.userData) for (const k in m.userData) { const v = m.userData[k]; add(v); if (v && v.value) add(v.value); if (v && typeof v === 'object') for (const kk in v) add(v[kk] && (v[kk].value || v[kk])); }
            }
            const fs = window.__NH_frameStats;
            return { calls: fs ? fs.calls : info.render.calls, tris: fs ? fs.triangles : info.render.triangles, texMB: Math.round(bytes / 1048576), texN: info.memory.textures, ms: Math.round(g.stats.avgMs), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 };
        });
        console.log(`[shots] ${prefix}_${name}.jpg  draws ${st.calls}  tris ${(st.tris / 1000).toFixed(0)}k  textures ${st.texN} (~${st.texMB} MB)  frame ${st.ms} ms  heap ${st.heap} MB`);
    }
    if (errors.length) { code = 1; for (const e of errors.slice(0, 4)) console.log(`[shots] PROBLEM ${e.length > 1500 ? e.slice(0, 500) + ' ... ' + (e.match(/ERROR: [^\n]*/g) || []).slice(0, 6).join(' | ') : e}`); }
} catch (e) {
    code = 1;
    console.error('[shots] failed:', e.message);
} finally {
    clearTimeout(kill);
    await browser.close();
}
process.exit(code);
