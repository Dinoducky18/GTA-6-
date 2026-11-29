// Main-thread time per system on fixed scenes, with and without the background threads
// (Web Workers), and the peak memory of the browser at each quality level.
//
//   node web/build.mjs --lite && node web/test/perf_threads.mjs                 every part
//   node web/test/perf_threads.mjs cpu [--quality low] [--secs 10] [--workers 1|0|both]
//   node web/test/perf_threads.mjs mem [--quality low,high,ultra] [--secs 20]
//   node web/test/perf_threads.mjs same           worker and no-worker runs agree (traffic, people, soft bodies)
//   node web/test/perf_threads.mjs tune           the Recommended button, the ceiling, hand-made changes kept
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/perf_threads.mjs mem --quality low
//   --json out.json  writes every number
//
// cpu:  five fixed scenes (Downtown driving, Miami (Brickell) driving, the Keys (Overseas Highway)
//       driving, a crash (six traffic cars knocked into physics cars round the player's car), a
//       heist shoot-out (on foot downtown with four stars and the police round)). Each scene settles
//       for 4 s and is then measured for --secs s with nothing drawn (no graphics card here: the
//       drawing is the software renderer's and means nothing). For each: the main thread's script
//       time per frame (mean and 95th percentile) and the ten heaviest parts (core/perf.js laps),
//       and which background threads were working.
// mem:  for each quality: the game is loaded, played for --secs s (driving through Downtown), and the
//       resident memory of every process of the browser is sampled every 250 ms (Linux /proc): peak,
//       and the JS heap and the graphics-memory ledger (render/gpumem.js) at the end.
// same: the crash and Downtown scenes with workers on and off: no page error, traffic moves, the
//       people walk, the soft bodies stay sound (no NaN) in both.
// Exit code 1 on a page error or a failed check.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : def; };
const parts = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const want = (p) => !parts.length || parts.includes(p);
const html = path.resolve(arg('html', process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const SECS = Number(arg('secs', 10));
const out = { html: path.basename(html), cpu: {}, mem: {}, same: {} };
let code = 0;
const log = (...a) => console.log(...a);
const fail = (t) => { console.log('  FAIL ' + t); code = 1; };

// ---- the resident memory of the browser's processes (Linux), MB
function treeRss(rootPid) {
    let total = 0;
    try {
        const kids = new Map();
        for (const d of fs.readdirSync('/proc')) {
            if (!/^\d+$/.test(d)) continue;
            try {
                const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
                const ppid = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]);
                if (!kids.has(ppid)) kids.set(ppid, []);
                kids.get(ppid).push(Number(d));
            } catch (e) { /* gone */ }
        }
        const stack = [rootPid];
        while (stack.length) {
            const p = stack.pop();
            try {
                const s = fs.readFileSync(`/proc/${p}/status`, 'utf8');
                const m = /VmRSS:\s+(\d+)/.exec(s);
                if (m) total += Number(m[1]) / 1024;
            } catch (e) { /* gone */ }
            for (const k of kids.get(p) || []) stack.push(k);
        }
    } catch (e) { return -1; }
    return total;
}

async function open(quality, { workers = true, viewport = { width: 640, height: 360 } } = {}) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.error('[perf_threads] page error', e.message); });
    await page.addInitScript(SEED, seedFor(quality));
    if (!workers) await page.addInitScript(() => { window.__NH_NOWORKERS = true; });
    return { browser, page, errors };
}

async function boot(page, sampler) {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 180000 });
    await page.evaluate(() => { const g = window.__NH; g.noDraw = true; g.hour = 12; g.settings.dayMinutes = 100000; if (g.tuner) g.tuner.floorOn = false; });
}

// in the page: the scenes
const SCENES = {
    downtown: () => { const g = window.__NH, A = window.__A; const c = g.ownCar || g.vehicle; A.auto = true; A.speed = 16; if (!window.__downtown) window.__downtown = [c ? c.pos.x : 0, c ? c.pos.z : 0]; return A.driveAt(window.__downtown[0], window.__downtown[1]); },
    miami: () => { const A = window.__A; A.auto = true; A.speed = 16; const x = -5063 + (-80.1925 + 80.232) * 100303.4, z = 6600 + (25.815 - 25.7600) * 110784.4; window.__NH.world.focus(x, z); window.__NH.world.focus(null); return A.driveAt(x, z); },
    keys: () => {
        const g = window.__NH, A = window.__A; A.auto = true; A.speed = 22;
        const k = g.activities && g.activities.keys, r = k && k.races.find((q) => q.id === 701);
        const x = r ? r.start.x : 0, z = r ? r.start.z : 0;
        g.world.focus(x, z); g.world.focus(null);
        return A.driveAt(x, z);
    },
    crash: () => {
        const g = window.__NH, A = window.__A; A.auto = false;
        const D = window.__downtown || [0, 0]; g.world.focus(D[0], D[1]); g.world.focus(null); const at = A.driveAt(D[0], D[1]);
        const v = g.vehicle, st = g.input.state; st.throttle = 0; st.brake = 1;
        v.vel.set(0, 0, 0);
        // traffic round the car, knocked into physics cars and thrown at it
        let made = 0;
        for (let k = 0; k < 30 && made < 6; k++) {
            if (g.traffic.spawnAround(v.pos.x, v.pos.z, null, 8, 40)) { /* added */ }
            const near = g.traffic.agents.filter((a) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) < 45);
            for (const a of near) {
                if (made >= 6) break;
                const car = g.traffic.toPhysics(a, g); if (!car) continue;
                car.controls.brake = 0; car.controls.throttle = 1; car.npcBrake = false; car.bumped = true;
                const dx = v.pos.x - car.pos.x, dz = v.pos.z - car.pos.z, l = Math.hypot(dx, dz) || 1;
                car.vel.x = dx / l * 14; car.vel.z = dz / l * 14;
                made++;
            }
        }
        window.__crash = made;
        return at.concat([made]);
    },
    shootout: () => {
        const g = window.__NH, A = window.__A; A.auto = true; A.walk = 0;
        const D = window.__downtown || [0, 0]; g.world.focus(D[0], D[1]); g.world.focus(null); const x = D[0] + 6, z = D[1] + 6;
        A.footAt(x, z, 0);
        if (g.police) g.police.raise(0, 4, g.player.pos || g.player.group.position, true);
        return [Math.round(x), Math.round(z), g.police ? g.police.wanted : -1];
    },
};

// measure in the page: the parts of the frame over `secs` s (rAF, nothing drawn)
const MEASURE = async (secs) => {
    const g = window.__NH, P = g.perf;
    const sum0 = Float64Array.from(P.sum), f0 = P.frames;
    const scripts = [];
    const pf = P.frame.bind(P);
    P.frame = (interval, script, r, playing) => { if (playing) scripts.push(script); pf(interval, script, r, playing); };
    await new Promise((res) => setTimeout(res, secs * 1000));
    P.frame = pf;
    const n = P.frames - f0;
    const rows = [];
    for (let i = 0; i < P.names.length; i++) { const d = (P.sum[i] - (sum0[i] || 0)) / Math.max(1, n); if (d > 0.005 && P.names[i] !== 'draw') rows.push([P.names[i], +d.toFixed(3)]); }
    rows.sort((a, b) => b[1] - a[1]);
    scripts.sort((a, b) => a - b);
    const mean = scripts.reduce((a, b) => a + b, 0) / Math.max(1, scripts.length);
    const W = g.threads ? g.threads.report() : null;
    const vehicles = g.vehicles.length, soft = g.soft ? (g.soft.bodies ? g.soft.bodies.size || g.soft.bodies.length || 0 : 0) : 0;
    return { frames: n, mean: +mean.toFixed(2), p95: +(scripts[Math.floor(scripts.length * 0.95)] || 0).toFixed(2), parts: rows.slice(0, 12), threads: W, traffic: g.traffic ? g.traffic.agents.length : 0, people: g.peds && g.peds.list ? g.peds.list.length : -1, vehicles, soft };
};

async function cpu(quality, workers) {
    const tag = `${quality}/${workers ? 'workers' : 'main thread only'}`;
    log(`\n== cpu: main-thread script time per frame (${tag}), ${SECS} s a scene, nothing drawn`);
    const { browser, page, errors } = await open(quality, { workers });
    const res = {};
    try {
        await boot(page);
        for (const name of Object.keys(SCENES)) {
            const at = await page.evaluate(`(${SCENES[name].toString()})()`);
            await page.waitForTimeout(4000);
            const m = await page.evaluate(`(${MEASURE.toString()})(${SECS})`);
            res[name] = m;
            log(`  ${name.padEnd(9)} at ${JSON.stringify(at)}: ${m.frames} frames, script mean ${m.mean} ms, p95 ${m.p95} ms; traffic ${m.traffic}, vehicles ${m.vehicles}`);
            log(`     ${m.parts.slice(0, 10).map((p) => `${p[0]} ${p[1]}`).join(' | ')}`);
            if (m.threads) log(`     threads: ${JSON.stringify(m.threads)}`);
        }
    } finally { await browser.close(); }
    if (errors.length) fail(`page errors (${tag}): ${errors.slice(0, 3).join(' / ')}`);
    out.cpu[tag] = res;
    return res;
}

async function mem(quality) {
    log(`\n== mem: peak memory at ${quality} (${path.basename(html)})`);
    const { browser, page, errors } = await open(quality, { viewport: { width: 1280, height: 720 } });
    const pid = browser.process ? (browser.process() && browser.process().pid) : 0;
    let peak = 0, peakAt = '', phase = 'load', over = false;
    // (a guard for this machine: past --limit MB the run is stopped and reported as over it)
    const LIMIT = Number(arg('limit', 10000));
    const timer = setInterval(() => { const r = treeRss(pid); if (r > peak) { peak = r; peakAt = phase; } if (r > LIMIT && !over) { over = true; browser.close().catch(() => {}); } }, 250);
    let r = null;
    try {
        const t0 = Date.now();
        await page.goto(pathToFileURL(html).href);
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
        const atTitle = treeRss(pid), loadS = (Date.now() - t0) / 1000;
        phase = 'play';
        await page.evaluate(AUTOPILOT);
        await page.click('#btn-play', { force: true, timeout: 120000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
        await page.evaluate(() => { const g = window.__NH; const A = window.__A; A.auto = true; A.speed = 20; if (g.tuner) g.tuner.floorOn = false; g.drawEvery = 1; });
        await page.waitForTimeout(SECS * 1000);
        r = await page.evaluate(() => {
            const g = window.__NH, m = performance.memory, gm = g.gpuMem ? g.gpuMem.report() : null;
            return { heap: m ? +(m.usedJSHeapSize / 1048576).toFixed(0) : -1, heapTotal: m ? +(m.totalJSHeapSize / 1048576).toFixed(0) : -1, gpu: gm ? +(gm.total / 1048576).toFixed(0) : -1, quality: g.quality.name, lazy: g.assetStats ? g.assetStats() : null };
        });
        const end = treeRss(pid);
        r = { ...r, peakMB: Math.round(peak), peakAt, titleMB: Math.round(atTitle), endMB: Math.round(end), loadS: +loadS.toFixed(1) };
        log(`  ${quality}: peak ${r.peakMB} MB (during ${r.peakAt}), at the title ${r.titleMB} MB, after ${SECS} s of play ${r.endMB} MB; JS heap ${r.heap} MB used of ${r.heapTotal} MB, graphics ledger ${r.gpu} MB; loaded in ${r.loadS} s${r.lazy ? '; ' + JSON.stringify(r.lazy) : ''}`);
    } catch (e) {
        log(`  ${quality}: did not finish (${String(e.message).split('\n')[0]}); peak so far ${Math.round(peak)} MB during ${peakAt}`);
        r = { peakMB: Math.round(peak), peakAt, error: over ? `over the ${LIMIT} MB guard` : String(e.message).split('\n')[0] };
        if (over) log(`  ${quality}: stopped: the browser passed ${LIMIT} MB`);
    } finally { clearInterval(timer); await browser.close(); }
    if (errors.length) fail(`page errors at ${quality}: ${errors.slice(0, 3).join(' / ')}`);
    out.mem[quality] = r;
}

// both ways give a working game: traffic moves, people walk, soft bodies are sound
async function same() {
    log('\n== same: the game with the background threads and without');
    for (const workers of [true, false]) {
        const tag = workers ? 'workers' : 'main thread only';
        const { browser, page, errors } = await open('low', { workers });
        try {
            await boot(page);
            await page.evaluate(`(${SCENES.downtown.toString()})()`);
            await page.waitForTimeout(3000);
            const r = await page.evaluate(async () => {
                const g = window.__NH;
                const t0 = g.traffic.agents.map((a) => [a, a.x, a.z]);
                const peds = (g.peds && g.peds.list) ? g.peds.list.filter((p) => p.mode === 'walk' || p.mode === 'cross').slice(0, 40).map((p) => [p, p.x, p.z]) : [];
                await new Promise((res) => setTimeout(res, 5000));
                let moved = 0; for (const [a, x, z] of t0) if (!a.gone && Math.hypot(a.x - x, a.z - z) > 2) moved++;
                let walked = 0; for (const [p, x, z] of peds) if (Math.hypot(p.x - x, p.z - z) > 0.5) walked++;
                return { cars: t0.length, moved, peds: peds.length, walked, threads: g.threads ? g.threads.report() : null };
            });
            await page.evaluate(`(${SCENES.crash.toString()})()`);
            await page.waitForTimeout(5000);
            const c = await page.evaluate(() => {
                const g = window.__NH; let bad = 0, flipped = 0;
                for (const v of g.vehicles) { if (!v.pos) continue; if (!isFinite(v.pos.x + v.pos.y + v.pos.z)) bad++; if (v.quat && Math.abs(v.quat.x) + Math.abs(v.quat.z) > 1.2) flipped++; }
                return { bad, flipped, knocked: window.__crash, n: g.vehicles.length, soft: g.soft && g.soft.host ? g.soft.host.mode : '' };
            });
            log(`  ${tag}: traffic ${r.moved}/${r.cars} moved in 5 s, people ${r.walked}/${r.peds} walked; crash: ${c.knocked} cars knocked, ${c.bad} with broken numbers, soft-body mode ${c.soft}; threads ${JSON.stringify(r.threads)}`);
            if (r.cars >= 5 && r.moved < r.cars * 0.3) fail(`${tag}: traffic hardly moved`);
            if (r.peds >= 5 && r.walked < 1) fail(`${tag}: nobody walked`);
            if (c.bad) fail(`${tag}: a car with broken numbers after the crash`);
            out.same[tag] = { ...r, crash: c };
        } finally { await browser.close(); }
        if (errors.length) fail(`page errors (${tag}): ${errors.slice(0, 3).join(' / ')}`);
    }
}

// the tuner: the Recommended button, the ceiling, and a setting changed by hand left alone
async function tune() {
    log('\n== tune: Recommended, the ceiling (no Ultra on a weak machine), hand-made changes kept');
    const { browser, page, errors } = await open('high');
    try {
        await boot(page);
        const r = await page.evaluate(() => {
            const g = window.__NH, T = g.tuner, s = g.settings;
            const button = !!document.getElementById('btn-recommended') || (g.ui.buildSettings(), !!document.getElementById('btn-recommended'));
            // this machine draws with a software renderer: whatever it measures, it is never given more than its ceiling
            const d = T.recommend();
            const rec = { quality: s.quality, ceiling: d.ceiling, tier: d.tier, manual: Object.keys(s.manual).filter((k) => s.manual[k]).length, floor: s.frameFloor };
            // a quality chosen by hand survives a new detection and a flattering measurement
            s.quality = 'high'; T.manual('quality');
            T.choose(0.5);
            const kept = s.quality;
            T.recommend();
            return { button, rec, kept, after: s.quality, edition: window.__NH_EDITION, light: T.lightNote() };
        });
        log(`  Recommended: ${JSON.stringify(r.rec)}; a hand-set High after a 0.5 ms measurement: ${r.kept}; Recommended again: ${r.after}; button in the settings: ${r.button}`);
        log(`  edition ${r.edition}; the note about the Light file: ${r.light ? JSON.stringify(r.light.trim()) : '(none)'}`);
        // (this machine is weak: the full file suggests the Light one; the Light and lite files never do)
        if (r.edition === 'full' && !r.light) fail('the full edition on a weak machine does not suggest the Light file');
        if (r.edition !== 'full' && r.light) fail(`the ${r.edition} edition suggests the Light file`);
        if (!r.button) fail('no Recommended button in the settings');
        if (r.rec.quality === 'ultra' || r.rec.tier > r.rec.ceiling) fail('Recommended went past the ceiling');
        if (r.rec.manual !== 0) fail('Recommended left hand-made marks');
        if (r.kept !== 'high') fail('a quality set by hand was changed by a detection');
        out.tune = r;
    } finally { await browser.close(); }
    if (errors.length) fail(`page errors (tune): ${errors.slice(0, 3).join(' / ')}`);
}

try {
    const qs = arg('quality', '').split(',').filter(Boolean);
    if (want('tune')) await tune();
    if (want('cpu')) {
        const w = arg('workers', 'both');
        for (const q of qs.length ? qs : ['low']) {
            if (w === '1' || w === 'both') await cpu(q, true);
            if (w === '0' || w === 'both') await cpu(q, false);
        }
    }
    if (want('same')) await same();
    if (want('mem')) for (const q of qs.length ? qs : ['low', 'high', 'ultra']) await mem(q);
} catch (e) { console.error(e); code = 1; }
if (arg('json', '')) fs.writeFileSync(arg('json', ''), JSON.stringify(out, null, 1));
log(code ? '\nperf_threads: FAILED' : '\nperf_threads: ok');
process.exit(code);
