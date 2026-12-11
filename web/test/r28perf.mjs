// Round 28 (fixes): the frame-time check for the fixes that run every frame (the traffic's headlight pools at night,
// the prompt line, the soft-body differential). The player's car drives itself along a route for N seconds of game
// time (1/60 s a frame whatever the wall clock), at night, with traffic, the picture drawn every 4th frame.
//
//   NH_HTML=<file> node web/test/r28perf.mjs [secs=40] [hour=22]
//
// Prints the game's script time per frame: median, 95th, 99th percentile and worst (milliseconds), over the frames
// after a warm-up of 5 s. This machine draws in software: compare builds with each other, not with a gaming PC.

import { startGame } from './lib/play.mjs';
import { DRIVE } from './lib/drive.mjs';

const secs = Number(process.argv[2] || 40), hour = Number(process.argv[3] || 22);
const G = await startGame({ quality: 'low' });
const { page, problems, wait } = G;
try {
    await page.evaluate(DRIVE);
    await page.evaluate((hour) => {
        const g = window.__NH, D = window.__D;
        g.hour = hour; g.settings.traffic = 1; g.settings.people = 1;
        const v = D.car(), x0 = v.pos.x, z0 = v.pos.z;
        const pts = D.route((nd, l) => (l < 3000 ? -1 : Math.hypot(nd.x - x0, nd.z - z0)), 6000);
        D.fixedStep(60); D.record(4); D.follow(pts);
        D.on = true;
    }, hour);
    for (let i = 0; i < 5; i++) await wait(60);
    await page.evaluate(() => window.__D.take());
    for (let i = 0; i < secs; i++) await wait(60);      // (in pieces: a test-machine frame can take a fifth of a second)
    const r = await page.evaluate(() => { const D = window.__D; D.on = false; const t = D.take(), s = []; for (let i = 0; i < t.rows.length; i += 5) s.push(t.rows[i]); s.sort((a, b) => a - b); const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))]; return { n: s.length, med: q(0.5), p95: q(0.95), p99: q(0.99), worst: s[s.length - 1], over33: s.filter((x) => x > 33).length, km: window.__NH.vehicle ? Math.round(window.__NH.vehicle.speed * 3.6) : -1 }; });
    console.log(`[r28perf] ${secs} s at ${hour} h: ${r.n} frames, script median ${r.med.toFixed(2)} ms, 95th ${r.p95.toFixed(2)}, 99th ${r.p99.toFixed(2)}, worst ${r.worst.toFixed(1)}, ${r.over33} over 33 ms (car at ${r.km} km/h at the end)`);
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await G.browser.close();
}
const bad = problems.filter((p) => !/network request/.test(p));
if (bad.length) { for (const p of bad) console.log('  - ' + p.split('\n')[0]); process.exit(1); }
