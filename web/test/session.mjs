// A scripted five-minute session, frame by frame: where the long frames come from.
//
//   node web/test/session.mjs [--quality verylow,low,medium,high] [--html <file>]
//        [--draw 0]        draw every n-th frame (0: nothing drawn, the game's own code at its real pace)
//        [--scale 1]       scene lengths times this (0.3 for a quick look)
//        [--json out.json] the numbers, for the report
//        [--budget 1]      exit 1 when a scene has more long frames than SESSION_BUDGET allows
//
// Scenes: the first minute after Play (driving in the city), a drive in the suburbs and
// in the country (the three counties), a walk along a city block, into a shop, a police
// chase, a thunderstorm at night, a flight, a switch of character, the big map, an
// autosave. The player's car drives itself; the test puts it where each scene begins
// (the 60 frames after such a jump are not counted: the land round a new place is built
// at once then, which play never does).
//
// For every frame: the script time and its parts (core/perf.js), the bytes allocated and
// the collections (the heap before and after, and V8's own trace), the browser's long
// tasks. With --draw n every n-th frame is drawn and its draw calls, triangles and new
// shader programs, textures and geometries are kept. Software rendering makes the
// graphics chip's time meaningless here, so a frame is long by its script time: over
// twice the scene's median, or over 8 ms.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECORD, AUTOPILOT, SEED, seedFor, analyse, rank } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const qualities = arg('quality', 'verylow,low,medium,high').split(',');
const drawEvery = Number(arg('draw', 0));
const scale = Number(arg('scale', 1));
const jsonOut = arg('json', '');
const budget = arg('budget', '0') === '1';
const only = arg('only', '');
const kill = setTimeout(() => { console.error('[session] timed out'); process.exit(3); }, Number(arg('minutes', 60)) * 60000);

// Long frames a minute allowed per scene (the game's own code, nothing drawn), and the
// longest script time of one frame in ms. A scene not named takes `any`.
export const SESSION_BUDGET = {
    verylow: { any: [6, 30] },
    low: { any: [6, 30] },
    medium: { any: [8, 35] },
    high: { any: [10, 40] },
};

const log = (s) => console.log(`[session] ${s}`);
const fmt = (v, d = 1) => (v ?? 0).toFixed(d);
let code = 0;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });

async function run(quality) {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[session] page error', e.message); code = 1; });
    page.on('console', (m) => { if (m.type() === 'error') console.error('[session] console error', m.text().slice(0, 300)); });
    await page.addInitScript(SEED, seedFor(quality));
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(RECORD, { drawEvery });
    await page.evaluate(AUTOPILOT);
    const cdp = await page.context().newCDPSession(page);
    const gc = [];
    const threads = new Map();
    cdp.on('Tracing.dataCollected', (e) => {
        for (const ev of e.value) {
            if (ev.ph === 'M' && ev.name === 'thread_name') threads.set(`${ev.pid}:${ev.tid}`, ev.args && ev.args.name);
            if (ev.ph !== 'X') continue;
            if (/^(MinorGC|MajorGC|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCIncrementalMarking|V8\.GCMinorMS|V8\.GC_MC_.*|BlinkGC\.AtomicPhase)$/.test(ev.name)) gc.push([ev.name, ev.ts / 1000, (ev.dur || 0) / 1000, `${ev.pid}:${ev.tid}`]);
        }
    });
    await cdp.send('Tracing.start', { categories: 'v8,disabled-by-default-v8.gc', transferMode: 'ReportEvents' });
    const programs0 = await page.evaluate(() => { const P = window.__NH.renderer.info.programs; window.__keys = new Set(P.map((p) => p.cacheKey)); return P.length; });
    await page.evaluate(() => window.__R.begin('click on Play'));
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    // (headless Chromium with the mouse captured sends itself mouse moves without end: the
    // browser process and the page's compositor thread then use a whole processor each and
    // every frame waits for them; released, the game runs at the screen's rate)
    await page.evaluate(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } });
    log(`${quality}: title after ${((Date.now() - t0) / 1000).toFixed(0)} s, ${programs0} shader programs at the title`);

    const secs = async (s) => {
        // (by the game's frames: 60 a second when the machine keeps up)
        const n = Math.max(30, Math.round(s * scale * 60));
        const f0 = await page.evaluate(() => window.__NH.stats.frames);
        await page.waitForFunction((f) => window.__NH.stats.frames >= f || window.__NH.stopped, f0 + n, { timeout: 1800000, polling: 250 });
    };
    const frames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1800000, polling: 100 }); };
    const scene = async (name, setup, s, during) => {
        if (only && !name.includes(only) && name !== 'first minute') return;
        if (setup) { await page.evaluate(() => window.__R.pause()); const r = await page.evaluate(setup); if (r) log(`${quality}: ${name}: ${typeof r === 'string' ? r : JSON.stringify(r)}`); await frames(60); }
        await page.evaluate((n) => window.__R.begin(n), name);
        if (during) await during(); else await secs(s);
    };

    // 1. the first minute after Play: no jump, nothing skipped
    await scene('first minute', null, 60);
    // 2. the three counties
    await scene('suburbs, driving', () => window.__A.driveAt(-4000, -4400), 25);
    await scene('country, driving', () => window.__A.driveAt(3915, -5300), 25);
    await scene('city, driving', () => window.__A.driveAt(60, 470), 20);
    // 3. a city block on foot
    await scene('city, on foot', () => { const g = window.__NH; const p = g.playerPos(); g.vehicle.vel && g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); return [Math.round(p.x), Math.round(p.z)]; }, 25);
    // 4. into a shop: up to its door from 14 m, then inside
    await scene('into a shop', () => {
        const g = window.__NH, I = g.interiors, P = g.playerPos();
        let best = null, bd = 1e9;
        for (const [id, e] of I.reg.byId) {
            const d = Math.hypot(e.b.x - P.x, e.b.z - P.z);
            if (d >= bd) continue;
            const inf = I.info(id);
            if (inf && inf.doors && inf.doors.length && /shop|store|bar|diner|cafe/i.test(`${inf.use || ''} ${inf.kind || ''} ${inf.type || ''}`)) { bd = d; best = inf; }
        }
        if (!best) return 'no shop found';
        window.__shop = best;
        const d = best.doors[0];
        window.__A.footAt(d.x + d.nx * 14, d.z + d.nz * 14, Math.atan2(-d.nx, -d.nz));
        return `${best.use || best.kind || best.type} ${best.id} at ${Math.round(d.x)}, ${Math.round(d.z)}`;
    }, 0, async () => {
        await secs(8);
        await page.evaluate(() => { const b = window.__shop; if (!b) return; const d = b.doors[0]; window.__A.walk = 0.4; window.__A.footAt(d.x - d.nx * 2, d.z - d.nz * 2, Math.atan2(-d.nx, -d.nz), b.ground + 0.05); });
        await secs(8);
        await page.evaluate(() => { window.__A.walk = 1; });
    });
    // 5. a police chase
    await scene('police chase', () => { const g = window.__NH; const r = window.__A.driveAt(60, 470); for (let k = 0; k < 12 && g.police.wanted < 3; k++) g.police.crime('shootcop', g.playerPos()); window.__A.speed = 30; return `wanted ${g.police.wanted}`; }, 35);
    await page.evaluate(() => { const g = window.__NH; window.__A.speed = 24; if (g.police.clear) g.police.clear(); else { g.police.wanted = 0; g.police.heat = 0; } });
    // 6. a thunderstorm coming up at night
    await scene('storm at night', () => { const g = window.__NH; g.hour = 21.5; g.world.weather.setting = 'storm'; g.world.weather.set('storm', false); return window.__A.driveAt(-315, 495); }, 30);
    await page.evaluate(() => { const g = window.__NH; g.world.weather.setting = 'auto'; g.world.weather.set('auto', false); g.hour = 13; });
    // 7. a flight: the nearest free aircraft, put in the air over the city
    await scene('flight', async () => {
        const g = window.__NH;
        const sl = g.fleet.slots.filter((s) => s.kind === 'plane')[0];
        if (!sl) return 'no aircraft';
        window.__A.footAt(sl.x + 30, sl.z + 30);
        for (let k = 0; k < 400 && !(sl.vehicle && g.vehicles.includes(sl.vehicle)); k++) { g.fleet.timer = 0; if (!sl.vehicle) g.fleet.spawn(sl); await new Promise((r) => requestAnimationFrame(r)); }
        const v = sl.vehicle;
        if (!v) return 'the aircraft did not appear';
        g.enterVehicle(v, true);
        const y = g.world.groundAt(sl.x, sl.z) + 160;
        v.place(sl.x, y, sl.z, sl.yaw);
        if (v.pos) { v.pos.y = y; if (v.prevPos) v.prevPos.copy(v.pos); v.onGround = false; }
        v.vel.set(Math.sin(sl.yaw) * 60, 0, Math.cos(sl.yaw) * 60);
        return `${v.name} at ${Math.round(sl.x)}, ${Math.round(sl.z)}`;
    }, 30);
    // 8. a switch of character (the camera's flight and the arrival)
    await scene('character switch', () => {
        const g = window.__NH;
        if (g.vehicle && g.vehicle.type === 'plane') { window.__A.driveAt(60, 470); }
        return null;
    }, 0, async () => {
        const ok = await page.evaluate(() => { const g = window.__NH, R = g.roster; const i = R.chars.findIndex((c) => c !== R.cur); const ok = R.request(i); return ok ? `to ${R.chars[i].name || i}` : `refused: ${R.lastRefusal}`; });
        log(`${quality}: character switch ${ok}`);
        await page.waitForFunction(() => window.__NH.state === 'playing' && !window.__NH.roster.wheel.fly, null, { timeout: 600000, polling: 250 }).catch(() => {});
        await secs(12);
    });
    // 9. the big map: open for a while, then back
    await scene('big map', null, 0, async () => {
        await page.evaluate(() => window.__NH.pause());
        await secs(6);
        await page.evaluate(() => window.__NH.resume());
        await secs(4);
    });
    // 10. an autosave (the timer's own have run every minute besides)
    await scene('autosave', null, 0, async () => {
        for (let k = 0; k < 3; k++) { await page.evaluate(() => { window.__NH.wantSave = 'timer'; }); await secs(3); }
    });

    const data = await page.evaluate(() => window.__R.take());
    const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
    await cdp.send('Tracing.end');
    await done;
    const end = await page.evaluate(() => {
        const g = window.__NH, info = g.renderer.info;
        // (a program has no name of its own: its own uniforms and attributes say whose it is)
        const gl = g.renderer.getContext();
        const freshList = info.programs.filter((p) => !window.__keys.has(p.cacheKey)).map((p) => {
            const src = (gl.getShaderSource(p.vertexShader) || '') + (gl.getShaderSource(p.fragmentShader) || '');
            const own = Array.from(new Set((src.match(/(?:uniform|attribute|in)\s+\w+\s+([ua][A-Z]\w*)/g) || []).map((m) => m.split(/\s+/).pop()))).slice(0, 8).join(' ');
            const defs = Array.from(new Set(src.match(/#define (USE_\w+|\w*INSTANC\w*|SHADOWMAP_\w+|NUM_\w+ [1-9]\d*|TONE_MAPPING|DEPTH_PACKING \d+)/g) || [])).map((d) => d.replace('#define ', '')).slice(0, 14).join(' ');
            const base = /PHYSICAL/.test(src) ? 'physical' : /STANDARD/.test(src) ? 'standard' : /LAMBERT/.test(src) ? 'lambert' : /DEPTH_PACKING/.test(src) ? 'depth' : /PHONG/.test(src) ? 'phong' : /define BASIC|MeshBasic/.test(src) ? 'basic' : 'own shader';
            return `${base} [${own}] {${defs}} ${p.name || ''}`.trim();
        });
        const fresh = freshList.length;
        return { programs: info.programs.length, fresh, freshList, heap: Math.round(performance.memory.usedJSHeapSize / 1048576), textures: info.memory.textures, geometries: info.memory.geometries, quality: g.settings.quality, stopped: !!g.stopped,
            up: g.gpuMem && g.gpuMem.up ? { ...g.gpuMem.up } : null };
    });
    await page.close();
    if (end.stopped) { console.error('[session] the game stopped with an error'); code = 1; }
    // (the page's own thread only: the workers collect too, without holding a frame up)
    const main = [...threads.entries()].filter(([, n]) => n === 'CrRendererMain').map(([k]) => k);
    return { quality, data, gc: main.length ? gc.filter((g) => main.includes(g[3])) : gc, end, programs0 };
}

const all = [];
try {
    for (const quality of qualities) {
        const r = await run(quality);
        const scenes = analyse(r.data);
        const ranked = rank(scenes);
        all.push({ quality, scenes: scenes.map((s) => ({ ...s, long: s.long.slice().sort((a, b) => b.script - a.script).slice(0, 12), longCount: s.long.length })), ranked: ranked.map((b) => ({ ...b })), end: r.end });
        log(`==== ${quality} (${r.end.quality} at the end): ${r.programs0} shader programs at the title, ${r.end.programs} at the end (${r.end.fresh} not there at the title); JS heap ${r.end.heap} MB; ${r.end.textures} textures, ${r.end.geometries} geometries`);
        for (const f of r.end.freshList || []) log(`  compiled after the title: ${f}`);
        if (r.end.up && r.end.up.frames) log(`  uploads to the graphics card: ${(r.end.up.sum / r.end.up.frames / 1024).toFixed(1)} KB a drawn frame on average, at most ${(r.end.up.max / 1048576).toFixed(2)} MB in one, ${r.end.up.big} frame(s) over 1 MB of ${r.end.up.frames} drawn`);
        log('scene | frames | interval median / 99 % ms | script median / 99 % / worst ms | long frames (limit ms) | a minute | KB a frame | collections in a frame | long tasks' + (drawEvery ? ' | drawn: calls avg/max, triangles, new programs/textures/geometries, draw ms median/worst' : ''));
        for (const s of scenes) {
            log(`${s.scene} | ${s.frames} | ${fmt(s.ivMedian)} / ${fmt(s.iv99)} | ${fmt(s.median, 2)} / ${fmt(s.p99)} / ${fmt(s.worst)} | ${s.long.length} (${fmt(s.limit)}) | ${fmt(s.perMin)} | ${fmt(s.allocKB)} | ${s.gcs} | ${s.longtasks}` + (drawEvery ? ` | ${s.calls}/${s.callsMax}, ${Math.round(s.tris / 1000)}k, ${s.programs}/${s.textures}/${s.geometries}, ${fmt(s.drawMs)}/${fmt(s.drawMsWorst)}` : ''));
        }
        const tot = scenes.reduce((a, s) => a + s.long.length, 0), secsAll = scenes.reduce((a, s) => a + s.secs, 0);
        log(`${quality}: ${tot} long frames in ${fmt(secsAll, 0)} s (${fmt(tot / secsAll * 60)} a minute); the worst ${fmt(Math.max(...scenes.map((s) => s.worst)))} ms`);
        log(`${quality}: what the long frames were, by the time they cost over the limit:`);
        for (const b of ranked.slice(0, 16)) log(`  ${b.cause}: ${b.count} frames, ${fmt(b.over)} ms over, worst ${fmt(b.worst)} ms (${b.example.parts.slice(0, 4).map((p) => `${p[0]} ${p[1]}`).join(', ')}${b.example.note ? ' | ' + b.example.note : ''}) in ${b.scenes.join(', ')}`);
        // collections, from V8's trace
        const byName = {};
        for (const [name, , d] of r.gc) { const b = byName[name] || (byName[name] = [0, 0, 0]); b[0]++; b[1] += d; b[2] = Math.max(b[2], d); }
        log(`${quality}: collections on the page's own thread: ${Object.entries(byName).filter(([n]) => /^(MinorGC|MajorGC|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCIncrementalMarking|V8\.GCMinorMS)$/.test(n)).map(([n, b]) => `${n} ${b[0]}x, ${fmt(b[1])} ms in all, longest ${fmt(b[2])} ms`).join('; ') || 'none'}`);
        all[all.length - 1].gc = byName;
        if (budget) {
            const B = SESSION_BUDGET[quality] || SESSION_BUDGET.high;
            for (const s of scenes) {
                if (s.scene === 'click on Play') continue;
                const [perMin, worst] = B[s.scene] || B.any;
                if (s.perMin > perMin || s.worst > worst) { console.error(`[session] FAIL ${quality}, ${s.scene}: ${fmt(s.perMin)} long frames a minute (allowed ${perMin}), worst ${fmt(s.worst)} ms (allowed ${worst})`); code = 1; }
            }
        }
    }
    if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(all));
} catch (e) {
    console.error('[session] failed:', e.stack || e.message); code = 1;
} finally {
    clearTimeout(kill);
    await browser.close();
}
process.exit(code);
