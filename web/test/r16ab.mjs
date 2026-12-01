// Round 16: what the animation level of detail (core/animlod.js) saves, measured fairly: in one session, in the same
// scene, the schedule is switched on and off in turn (windows of a few seconds, several of each), so that the noise of a
// shared machine and the differences between two runs' streets (people and cars are placed at random) fall on both alike.
//
//   NH_HTML=<file> node web/test/r16ab.mjs [--quality high] [--scene drive|foot] [--win 5] [--pairs 4] [--draw 0] [--control 1]
//
// drive: the self-driving car of r15probe; foot: the player out of the car, walking slowly in a circle (the townsfolk
// all round). Prints the average script ms of the parts the schedule touches with it on and off, the sum of every part,
// and the share of animation updates it saved.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), scene = arg('scene', 'drive'), win = Number(arg('win', 5)), pairs = Number(arg('pairs', 4)), draw = arg('draw', '0') === '1';
// (--control 1: both arms with the schedule on, to see how far apart two identical arms read: the tool's own noise)
const control = arg('control', '0') === '1';
const NAMES = ['People', 'Peds', 'Traffic', 'traffic visuals', 'vehicle visuals', 'draw'];
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[r16ab] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    if (scene === 'drive') await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate((d) => { window.__NH.noDraw = !d; }, draw);
    if (scene === 'foot') {
        await page.evaluate(() => { const g = window.__NH; if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true); });
        await page.waitForFunction(() => window.__NH.mode === 'foot', null, { timeout: 120000 }).catch(() => {});
        // walking slowly round a circle: the camera turns, the townsfolk are seen all round
        await page.evaluate(() => {
            const g = window.__NH, poll = g.input.poll.bind(g.input);
            g.input.poll = () => { poll(); if (g.state !== 'playing' || g.mode !== 'foot') return; const st = g.input.state; st.moveY = 1; st.lookX = 3; };
        });
    }
    // (garbage: the heap's growth a frame and its drops, the collections, as r15probe counts them)
    await page.evaluate(() => {
        const g = window.__NH, R = window.__R = { kb: 0, gcs: 0, n: 0 }, frame = g.frame.bind(g);
        g.frame = (stamp) => { const f0 = g.stats.frames, hb = performance.memory.usedJSHeapSize; frame(stamp); if (g.stats.frames === f0) return; const d = performance.memory.usedJSHeapSize - hb; if (d < 0) R.gcs++; else { R.kb += d / 1024; R.n++; } };
    });
    const gameWait = (s) => page.evaluate((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
    await gameWait(6);
    const window_ = async (on) => {
        await page.evaluate((on) => { const g = window.__NH; g.animLod.on = on; g.perf.reset(); window.__t0 = Array.from(g.animLod.tot); const R = window.__R; R.kb = 0; R.gcs = 0; R.n = 0; }, control ? true : on);
        await gameWait(win);
        return page.evaluate((NAMES) => {
            const g = window.__NH, s = g.perf.summary(), t = Array.from(g.animLod.tot), d = t.map((v, i) => v - window.__t0[i]);
            const named = {};
            for (const n of NAMES) { const p = s.parts.find((q) => q.name === n); named[n] = p ? p.avg : 0; }
            const R = window.__R;
            return { kb: R.kb / Math.max(1, R.n), gcs: R.gcs, frames: s.frames, named, sum: s.parts.reduce((a, p) => a + p.avg, 0), upd: d.slice(0, 4).reduce((a, b) => a + b, 0), skip: d.slice(4).reduce((a, b) => a + b, 0) };
        }, NAMES);
    };
    const acc = { true: [], false: [] };
    // (a first pair thrown away: the first seconds of play still stream the land in and grow car bodies, and a control run
    // (--control 1) showed the first window reading 15 % heavier than the rest)
    await window_(true); await window_(false);
    for (let i = 0; i < pairs; i++) for (const on of i % 2 ? [false, true] : [true, false]) acc[on].push(await window_(on));
    const mean = (list, f) => list.reduce((a, r) => a + f(r), 0) / list.length;
    const ed = await page.evaluate(() => window.__NH_EDITION || (window.__NH.people && window.__NH.people.pool.humans ? 'full' : 'light/lite'));
    console.log(`[r16ab] ${path.basename(html)} (${ed}, ${quality}, ${scene}): ${pairs} windows of ${win} s each with the schedule ${control ? 'on and on (control)' : 'on and off'}; frames ${mean(acc.true, (r) => r.frames).toFixed(0)} / ${mean(acc.false, (r) => r.frames).toFixed(0)} a window`);
    console.log('  part: on / off ms a frame (change)');
    for (const n of [...NAMES, 'sum of every part']) {
        const f = n === 'sum of every part' ? (r) => r.sum : (r) => r.named[n];
        const a = mean(acc.true, f), b = mean(acc.false, f);
        console.log(`    ${n}: ${a.toFixed(3)} / ${b.toFixed(3)} (${b > 0 ? ((a / b - 1) * 100).toFixed(0) + ' %' : '-'})`);
    }
    console.log(`    garbage: ${mean(acc.true, (r) => r.kb).toFixed(0)} / ${mean(acc.false, (r) => r.kb).toFixed(0)} KB a frame, collections ${mean(acc.true, (r) => r.gcs).toFixed(1)} / ${mean(acc.false, (r) => r.gcs).toFixed(1)} a window`);
    const u = mean(acc.true, (r) => r.upd), k = mean(acc.true, (r) => r.skip);
    console.log(`  with the schedule on, animation updates made / left waiting a window: ${u.toFixed(0)} / ${k.toFixed(0)} (${((k / Math.max(1, u + k)) * 100).toFixed(0)} % saved)`);
} catch (e) { console.error('[r16ab] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
