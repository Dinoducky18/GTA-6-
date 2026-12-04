// Round 20 (AI): the scenes the AI tests share (ai_traffic.mjs, ai_chase.mjs, ai_worker_ab.mjs). Each starts the game
// in Chromium with nothing drawn (game.noDraw: the game's own code at the screen's rate), puts the player downtown at
// noon and measures what the AI does, frame by frame, from inside the page.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT } from './frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
export const htmlPath = () => path.resolve(process.env.NH_HTML || path.join(here, '..', '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
export const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
export const AI_PARTS = ['Traffic', 'Peds', 'Police', 'Officers', 'Parked', 'animals', 'Crimes', 'heat', 'side life', 'street events', 'signals', 'ai director'];

export async function launch() {
    return playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
}

// A page in play. opts: { noWorker, caps ('ultra': the counts of the highest quality), autopilot }
export async function play(browser, opts = {}) {
    const html = htmlPath();
    if (!fs.existsSync(html)) throw new Error(`${html} is missing: run node web/build.mjs --lite`);
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    const errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.error('[page error]', e.message); });
    if (opts.noWorker) await page.addInitScript(() => { window.__NH_NOWORKERS = true; });
    // (round 22: NH_CITY=newyork | atlanta | losangeles | lasvegas runs the scene on that city's real-map streets)
    const city = process.env.NH_CITY || '';
    await page.goto(pathToFileURL(html).href + (city && city !== 'miami' ? `?city=${city}` : ''));
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.5, shadows: false, autoRes: false, weather: 'clear', traffic: 1, people: 1, effects: 'reduced' });
        g.ui.changed('all');
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
    });
    if (opts.autopilot) await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 400000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate((caps) => {
        const g = window.__NH;
        g.noDraw = true;
        if (window.__A) window.__A.auto = false;
        const mini = window.__NH_EDITION === 'mini';
        if (caps && !mini) { g.traffic.setQuality(caps); g.traffic.setQuality = () => {}; g.peds.setQuality(caps); g.peds.setQuality = () => {}; }
        // nobody dies in a test
        if (g.weapons && g.weapons.damagePlayer) g.weapons.damagePlayer = () => {};
        window.wait = (s) => new Promise((res) => { const t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 40); });
        // a busy signalled junction downtown, and a place on the pavement by it
        window.downtown = () => {
            const plan = g.world.plan; let best = null, bb = -1;
            for (const n of plan.nodes) { if (!n.junction || !n.signal || plan.district(n.x, n.z) !== 0) continue; const b = g.world.busy(n.x, n.z) + g.world.busy(n.x, n.z, 'people') + n.edges.length * 0.1; if (b > bb) { bb = b; best = n; } }
            if (!best) for (const n of plan.nodes) { if (n.junction && n.edges.length > bb) { bb = n.edges.length; best = n; } }
            return best;
        };
        window.onFoot = (x, z) => { if (g.mode === 'drive') g.exitVehicle(true); g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); g.traffic.busy = undefined; g.peds.busy = undefined; g.hour = 12.5; };
        window.aiMs = (names) => { const s = g.perf.summary(); let sum = 0; const parts = {}; for (const n of names) { const p = s.parts.find((q) => q.name === n); parts[n] = p ? +p.avg.toFixed(3) : 0; sum += p ? p.avg : 0; } return { sum: +sum.toFixed(3), parts, frames: s.frames, p50: +s.p50.toFixed(1) }; };
    }, opts.caps || '');
    return { page, errors, edition: await page.evaluate(() => window.__NH_EDITION || 'full') };
}

// ---------------------------------------------------------------------------------------------------------------------
// The traffic and the people on a busy junction for `secs` seconds, the player standing on the corner. Returns what was
// seen: cars through junctions and how many went in at red, pairs of cars found overlapping, cars stuck, how fast a lane
// change goes sideways, people on the pavement, people who started across against the lights.
export const TRAFFIC_SCENE = async (secs) => {
    const g = window.__NH, tr = g.traffic, pd = g.peds, net = g.net, plan = g.world.plan;
    const n0 = window.downtown();
    window.onFoot(n0.x + 9, n0.z + 9);
    await window.wait(14);                       // the streets fill
    const R = { entries: 0, red: 0, overlapSamples: 0, overlapPairs: 0, overlapWorst: 0, jumps: 0, maxLat: 0, pedSamples: 0, pedOff: 0, crossStarts: 0, crossRed: 0, speedSum: 0, speedN: 0, moving: 0, frames: 0, pedPairs: 0, pedClose: 0 };
    // cars into junctions, and the light they had
    const end = tr.endOfEdge.bind(tr);
    tr.endOfEdge = (a, E, s1) => { if (E.junction) { R.entries++; if (E.signal && net.light(E, a.arm) === 0) R.red++; } return end(a, E, s1); };
    const overlap = (ax, az, ayaw, ahl, ahw, bx, bz, byaw, bhl, bhw) => {
        const sa = Math.sin(ayaw), ca = Math.cos(ayaw), sb = Math.sin(byaw), cb = Math.cos(byaw), dx = bx - ax, dz = bz - az;
        let least = 1e9;
        for (let k = 0; k < 4; k++) {
            const x = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb, z = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb;
            const ra = ahl * Math.abs(sa * x + ca * z) + ahw * Math.abs(ca * x - sa * z), rb = bhl * Math.abs(sb * x + cb * z) + bhw * Math.abs(cb * x - sb * z);
            const pen = ra + rb - Math.abs(dx * x + dz * z);
            if (pen <= 0) return 0;
            if (pen < least) least = pen;
        }
        return least;
    };
    const last = new Map(), lastPed = new Map(), tmp = { x: 0, z: 0 };
    const c0 = { ...tr.counts }, p0 = { ...pd.counts };
    let sampleT = 0;
    const frame = g.frame.bind(g);
    g.frame = (stamp) => {
        const f0 = g.stats.frames;
        frame(stamp);
        if (g.stats.frames === f0 || g.state !== 'playing') return;
        const dt = g.frameDt || 0.016;
        R.frames++;
        for (const a of tr.agents) {
            const L = last.get(a);
            if (L) {
                const d = Math.hypot(a.x - L.x, a.z - L.z);
                if (d > Math.max(a.v, L.v) * dt * 1.6 + 1.2) R.jumps++;
                // (how fast it is going sideways in a lane change)
                if (L.lat && a.latShift && Math.sign(L.lat) === Math.sign(a.latShift)) { const ls = Math.abs(a.latShift - L.lat) / dt; if (ls > R.maxLat) R.maxLat = ls; }
                L.x = a.x; L.z = a.z; L.v = a.v; L.lat = a.latShift;
            } else last.set(a, { x: a.x, z: a.z, v: a.v, lat: a.latShift });
            R.speedSum += a.v; R.speedN++; if (a.v > 0.5) R.moving++;
        }
        for (const p of pd.list) {
            const was = lastPed.get(p);
            if (p.mode === 'cross' && was !== 'cross' && was !== undefined) { R.crossStarts++; const c = p.cross; if (c && c.node.signal && !net.walk(c.node, c.arm)) R.crossRed++; }
            lastPed.set(p, p.mode);
        }
        sampleT -= dt;
        if (sampleT > 0) return;
        sampleT = 0.5;
        // pairs of cars one inside the other (by more than 0.35 m; cars let through each other in a locked junction not counted)
        const ag = tr.agents;
        for (let i = 0; i < ag.length; i++) for (let j = i + 1; j < ag.length; j++) {
            const a = ag[i], b = ag[j];
            if (Math.abs(a.x - b.x) > 9 || Math.abs(a.z - b.z) > 9) continue;
            R.overlapSamples++;
            if (a.ghost || b.ghost) continue;
            const pen = overlap(a.x, a.z, a.yaw, a.len / 2, 0.9, b.x, b.z, b.yaw, b.len / 2, 0.9);
            if (pen > 0.35) { R.overlapPairs++; if (pen > R.overlapWorst) R.overlapWorst = pen; }
        }
        // people walking: on the pavement (within a metre of its middle line: a sidestep is half a metre)
        for (const p of pd.list) {
            if (p.mode !== 'walk') continue;
            pd.pave(p.e, p.side, p.t, tmp);
            R.pedSamples++;
            if (Math.hypot(p.x - tmp.x, p.z - tmp.z) > 1.0) R.pedOff++;
        }
        // people very close to each other while walking (a sidestep should have parted them)
        const L = pd.list;
        for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.mode !== 'walk' || p.d2 > 60 * 60) continue; for (let j = i + 1; j < L.length; j++) { const q = L[j]; if (q.mode !== 'walk' || q.e !== p.e || q.side !== p.side || q.dir === p.dir) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < 1.2) { R.pedPairs++; if (d < 0.3) R.pedClose++; } } }
    };
    g.perf.reset();
    await window.wait(secs);
    g.frame = frame; tr.endOfEdge = end;
    let stuck = 0, longStop = 0;
    for (const a of tr.agents) { if (a.stuck > 15) stuck++; if (!a.held && a.stopped > 25) longStop++; }
    const d = (a, b) => { const o = {}; for (const k in a) o[k] = a[k] - (b[k] || 0); return o; };
    return {
        ...R, cars: tr.agents.length, peds: pd.list.length, stuck, longStop, meanSpeed: +(R.speedSum / Math.max(1, R.speedN)).toFixed(2), movingShare: +(R.moving / Math.max(1, R.speedN)).toFixed(3),
        maxLat: +R.maxLat.toFixed(2), counts: d(tr.counts, c0), pedCounts: d(pd.counts, p0), threads: g.threads.report(), ms: window.aiMs(window.__AI_PARTS),
        brain: { ...g.ai.brain.stats }, link: { ...g.ai.link.stats, postMs: +g.ai.link.postMs.toFixed(3), threaded: g.ai.link.threaded },
    };
};
