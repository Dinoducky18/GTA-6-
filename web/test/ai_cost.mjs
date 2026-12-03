// Round 20 (AI): what the game's AI costs on the main thread per frame, measured at 10 %, 50 % and 100 % of the
// population (cars and people on the street), calm and in a three-star chase. Nothing is drawn (game.noDraw), so the
// frames come at the screen's rate and the time step is a real one.
//
//   NH_HTML=<file> node web/test/ai_cost.mjs [--secs 16] [--json out.json] [--noworker 1] [--caps ultra]
//
// The player stands downtown at noon (the busiest place and hour). For each population the game runs `secs` seconds
// calm, then `secs` seconds wanted (three stars, patrol cars chasing). Printed: average script ms per frame of every AI
// part (core/perf.js laps), their sum, the worst frame, the bytes allocated per frame inside the AI parts' systems (the
// heap's growth over the whole frame, an upper bound), and the worker's own time. Exit code 1 on a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const secs = Number(arg('secs', 16)), caps = arg('caps', 'ultra'), noWorker = arg('noworker', '0') === '1';
// the parts of a frame that are AI (the names core/perf.js is given by game.js: a system's perfName or class name)
export const AI_PARTS = ['Traffic', 'Peds', 'Police', 'Officers', 'Parked', 'animals', 'Crimes', 'heat', 'side life', 'street events', 'signals', 'ai director'];
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
const rows = [];
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[ai_cost] page error', e.message); code = 1; });
    if (noWorker) await page.addInitScript(() => { window.__NH_NOWORKERS = true; });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.5, shadows: false, autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'reduced' });
        g.ui.changed('all');
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
    });
    await page.click('#btn-play', { force: true, timeout: 400000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const edition = await page.evaluate(() => window.__NH_EDITION || 'full');
    await page.evaluate((caps) => {
        const g = window.__NH;
        g.noDraw = true;
        if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true);
        // the counts of the highest quality (the worst case), whatever is drawn
        // (and kept: a change of settings would put the counts of the quality drawn back)
        if (g.traffic && window.__NH_EDITION !== 'mini') { g.traffic.setQuality(caps); g.traffic.setQuality = () => {}; }
        if (g.peds && window.__NH_EDITION !== 'mini') { g.peds.setQuality(caps); g.peds.setQuality = () => {}; }
        // the chase goes on for as long as it is measured: nobody is arrested, nobody dies
        if (g.police) g.police.bust = () => {};
        if (g.weapons && g.weapons.damagePlayer) g.weapons.damagePlayer = () => {};
        // the heap's growth a frame
        const R = window.__R = { kb: 0, n: 0, gcs: 0 }, frame = g.frame.bind(g);
        g.frame = (stamp) => { const f0 = g.stats.frames, hb = performance.memory.usedJSHeapSize; frame(stamp); if (g.stats.frames === f0) return; const d = performance.memory.usedJSHeapSize - hb; if (d < 0) R.gcs++; else { R.kb += d / 1024; R.n++; } };
    }, caps);
    const gameWait = (s) => page.evaluate((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
    const place = () => page.evaluate(() => {
        const g = window.__NH;
        g.hour = 12.5;
        // a junction downtown: the busiest part of the map
        const plan = g.world.plan; let best = null, bb = -1;
        for (const n of plan.nodes) { if (!n.junction || !n.signal || plan.district(n.x, n.z) !== 0) continue; const b = g.world.busy(n.x, n.z) + g.world.busy(n.x, n.z, 'people') + n.edges.length * 0.1; if (b > bb) { bb = b; best = n; } }
        if (!best) for (const n of plan.nodes) { if (!n.junction) continue; const b = g.world.busy(n.x, n.z) + g.world.busy(n.x, n.z, 'people'); if (b > bb) { bb = b; best = n; } }
        const x = best.x + 9, z = best.z + 9;
        if (g.mode === 'drive') g.exitVehicle(true);
        g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0);
        if (g.traffic) g.traffic.busy = undefined;
        if (g.peds) g.peds.busy = undefined;
        return { x, z, busy: bb };
    });
    const measure = async (label, pop, wanted) => {
        await page.evaluate(({ pop, wanted }) => {
            const g = window.__NH;
            g.settings.traffic = pop; g.settings.people = pop; g.hour = 12.5;
            if (g.police) { if (wanted) { g.police.wanted = wanted; g.police.lastSeen.copy(g.playerPos()); g.police.seenTimer = 0; g.police.chaseTime = 0; } else if (g.police.wanted) { g.police.wanted = 0; } }
            g.player.hp = 100; if (g.weapons) g.weapons.hp = 100;
        }, { pop, wanted });
        await gameWait(wanted ? 6 : pop < 1 ? 18 : 10);         // the streets fill (or empty), the patrol cars arrive
        await page.evaluate((wanted) => { const g = window.__NH; g.hour = 12.5; if (wanted && g.police) { g.police.wanted = wanted; g.police.seenTimer = 0; } g.perf.reset(); const R = window.__R; R.kb = 0; R.n = 0; R.gcs = 0; }, wanted);
        // (the chase is kept up: the stars would run down while the cars cannot see the player)
        // Windows of two seconds: the figure of a population is the MEDIAN window's (a collection of garbage or a piece of
        // the map coming in during one window does not move it), the mean of all frames is kept beside it.
        const wins = [];
        const t0 = Date.now();
        while (Date.now() - t0 < secs * 1000) {
            await gameWait(2);
            wins.push(await page.evaluate(({ AI, w }) => {
                const g = window.__NH, s = g.perf.summary(), W = window.__W || (window.__W = { sum: {}, frames: 0, max: {} });
                const named = {}; let sum = 0;
                for (const n of AI) { const p = s.parts.find((q) => q.name === n); const v = p ? p.avg : 0; named[n] = v; sum += v; W.sum[n] = (W.sum[n] || 0) + v * s.frames; W.max[n] = Math.max(W.max[n] || 0, p ? p.max : 0); }
                W.frames += s.frames; W.all = (W.all || 0) + s.parts.reduce((a, p) => a + p.avg, 0) * s.frames; W.p50 = s.p50;
                g.perf.reset();
                if (w && g.police && g.police.wanted < w) { g.police.wanted = w; g.police.seenTimer = 0; }
                g.player.hp = 100;
                return { sum, named, frames: s.frames };
            }, { AI: AI_PARTS, w: wanted }));
        }
        const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : 0; };
        const r = await page.evaluate((AI) => {
            const g = window.__NH, R = window.__R, W = window.__W; window.__W = null;
            const named = {}, maxes = {};
            let sum = 0;
            for (const n of AI) { named[n] = +(W.sum[n] / Math.max(1, W.frames)).toFixed(3); maxes[n] = +W.max[n].toFixed(2); sum += W.sum[n] / Math.max(1, W.frames); }
            const s = { frames: W.frames, p50: W.p50, parts: [] };
            const T = g.threads ? g.threads.report() : {};
            return {
                frames: s.frames, p50: +s.p50.toFixed(1), named, maxes, sum: +sum.toFixed(3), all: +(W.all / Math.max(1, W.frames)).toFixed(2),
                cars: g.traffic ? g.traffic.agents.length : 0, peds: g.peds ? g.peds.list.length : 0, units: g.police ? g.police.units.length : 0, animals: g.animals ? g.animals.list.length : 0,
                kb: +(R.kb / Math.max(1, R.n)).toFixed(2), gcs: R.gcs, threads: T,
                top: '',
            };
        }, AI_PARTS);
        r.label = label; r.pop = pop; r.wanted = wanted;
        r.median = +med(wins.map((w) => w.sum)).toFixed(3);
        r.medianParts = {}; for (const n of AI_PARTS) r.medianParts[n] = +med(wins.map((w) => w.named[n])).toFixed(3);
        r.windows = wins.map((w) => +w.sum.toFixed(2));
        rows.push(r);
        console.log(`[ai_cost] ${label.padEnd(18)} cars ${String(r.cars).padStart(3)} people ${String(r.peds).padStart(3)} patrol ${r.units} animals ${String(r.animals).padStart(3)} | AI ${r.median.toFixed(2)} ms/frame (the median of ${wins.length} windows; mean ${r.sum.toFixed(2)}; all script ${r.all.toFixed(2)}; usual frame ${r.p50} ms, ${r.frames} frames) | heap +${r.kb} KB/frame, ${r.gcs} collections`);
        console.log(`           parts: ${AI_PARTS.filter((n) => r.named[n] > 0.004).map((n) => `${n} ${r.named[n].toFixed(2)} (worst ${r.maxes[n]})`).join(', ')}`);
    };
    const at = await place();
    console.log(`[ai_cost] ${path.basename(html)} (${edition}), counts as at ${caps}, workers ${noWorker ? 'off' : 'allowed'}, at ${at.x.toFixed(0)}, ${at.z.toFixed(0)} (busy ${at.busy.toFixed(2)})`);
    // (the fullest street first: the smallest population is then measured on a game that has warmed up)
    for (const pop of [1, 0.5, 0.1]) {
        await place();
        await measure(`${pop * 100} % calm`, pop, 0);
        await place();
        await measure(`${pop * 100} % chase`, pop, 3);
        await page.evaluate(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; });
    }
    const th = rows[rows.length - 1].threads;
    console.log(`[ai_cost] threads: ${Object.keys(th).map((k) => `${k}: ${th[k].mode}${th[k].ms !== undefined ? ` ${(+th[k].ms).toFixed(2)} ms` : ''}`).join(', ')}`);
    const out = arg('json', '');
    if (out) fs.writeFileSync(out, JSON.stringify({ html: path.basename(html), edition, caps, noWorker, rows }, null, 1));
} catch (e) { console.log('[ai_cost] failed:', String(e.message).split('\n')[0]); code = 1; } finally { await browser.close(); }
console.log(code ? '[ai_cost] FAILED' : '[ai_cost] done');
process.exit(code);
