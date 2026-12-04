// Round 22: "Max quality, locked 30" in the running game, with a fake slow graphics chip (game.fakeGpuMs: this
// machine draws in software and has no chip timer). The button is pressed (the tuner's maxLocked()); from then on the
// chip's time for a frame is made up before every frame from the size the picture is drawn at: a fixed part and a part
// that follows the pixels. Nothing is drawn (game.noDraw): the game's own code runs, paced at 30 frames a second.
//
// Checked: what the button sets (highest quality, the frame floor Off, 30 a second, Dynamic resolution On); the picture's
// size is the only thing that gives, between 50 % and 100 %; with a chip that needs 52 ms for the full picture the
// slowest 1 % of the (simulated) frames is at 27 a second or better; a lighter scene brings the size back up, a notch at
// a time; a sudden heavy scene costs a handful of frames; the frame floor takes nothing; F3 shows the size; Settings says
// what it does.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/locked30.mjs
import { startGame } from './lib/play.mjs';

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const T = await startGame({ quality: 'medium', tuner: true });
const { page, problems, browser } = T;
try {
    const set = await page.evaluate(() => {
        const g = window.__NH;
        g.noDraw = true;
        // (the start-up measurement and the quality steps stay out of it; the floor keeps running, to show it takes nothing)
        if (g.tuner) { g.tuner.bench = null; const ft = g.tuner.floorTick.bind(g.tuner); g.tuner.tick = (game, dt, cpu) => { if (g.tuner.floorOn) ft(game, dt, cpu); }; }
        g.tuner.maxLocked();
        const s = g.settings;
        return { quality: s.quality, frameFloor: s.frameFloor, fpsCap: s.fpsCap, dynRes: s.dynRes, shadows: s.shadows, traffic: s.traffic, people: s.people, edition: window.__NH_EDITION };
    });
    check(['ultra', 'hd'].includes(set.quality) && set.frameFloor === 'off' && set.fpsCap === 30 && set.dynRes === 'on' && set.shadows === true, `the button sets: quality ${set.quality}, frame floor ${set.frameFloor}, ${set.fpsCap} a second, dynamic resolution ${set.dynRes}`);
    // ---- the fake chip
    await page.evaluate(() => {
        const g = window.__NH;
        window.__chip = { fixed: 6, pix: 46 };           // ms at the full picture: 52 ms, 19 frames a second
        window.__sim = [];                                // [chip ms, the picture's size, the simulated frame's length]
        const frame = g.frame.bind(g);
        g.frame = (st) => {
            const f0 = g.stats.frames;
            const sc = g.dynRes.scale, c = window.__chip;
            const noise = 1 + (Math.sin(f0 * 12.9898) * 43758.5453 % 1) * 0.04;
            g.fakeGpuMs = (c.fixed + c.pix * sc * sc) * noise;
            frame(st);
            if (g.stats.frames !== f0 && g.state === 'playing') window.__sim.push([g.fakeGpuMs, sc, Math.ceil(Math.max(g.fakeGpuMs, 33.3) / 16.667 - 1e-6) * 16.667]);
        };
    });
    const take = () => page.evaluate(() => { const g = window.__NH, s = window.__sim; window.__sim = []; return { sim: s, dyn: g.dynRes.report(), floor: g.tuner.floor.level, floorMode: g.tuner.floor.mode, resScale: g.resScale, eff: g.eff.resScale }; });
    const low1 = (sim) => { const a = sim.map((r) => r[2]).sort((x, y) => x - y); return a.length ? 1000 / a[Math.min(a.length - 1, Math.floor(a.length * 0.99))] : 0; };
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000, polling: 250 }); };
    // ---- 1. a chip that needs 52 ms for the full picture: 40 s of frames
    await waitFrames(1200);
    const a = await take();
    const sizes = a.sim.map((r) => r[1]);
    console.log(`    slow chip: ${a.sim.length} frames; the picture's size from ${Math.max(...sizes).toFixed(3)} down to ${Math.min(...sizes).toFixed(3)}, now ${a.dyn.scale}; chip ${a.sim[a.sim.length - 1][0].toFixed(1)} ms; slowest 1 % of frames ${low1(a.sim).toFixed(1)} a second`);
    check(a.dyn.lock && a.dyn.on && a.dyn.min === 0.5, `held by picture size alone: on, bounds 50 % to 100 % (${JSON.stringify({ lock: a.dyn.lock, min: a.dyn.min })})`);
    check(low1(a.sim) >= 27, `slow chip: the slowest 1 % of frames is ${low1(a.sim).toFixed(1)} a second (27 or more), the first frames included`);
    check(Math.min(...sizes) >= 0.5 - 1e-6 && a.dyn.scale < 0.9, `slow chip: the size went down and stayed inside the bounds (${a.dyn.scale})`);
    check(a.floor === 0 && a.floorMode === 'off', `the frame floor took nothing (level ${a.floor}, mode ${a.floorMode})`);
    const slowFrames = a.sim.filter((r) => r[2] > 37).length;
    check(slowFrames <= 8, `slow chip: frames slower than 27 a second at the start: ${slowFrames} (8 at most)`);
    // ---- 2. F3 and Settings
    const ui = await page.evaluate(() => {
        const g = window.__NH;
        if (!g.graph.shown && g.graph.toggle) g.graph.toggle();
        g.settings.perfGraph = true;
        return new Promise((ok) => setTimeout(() => {
            g.ui.buildSettings();
            ok({ f3: (g.graph.text || []).join(' | '), note: document.getElementById('settingsform').textContent.includes('between 50 % and 100 %'), tip: (document.getElementById('btn-maxlocked') || {}).title || '' });
        }, 2500));
    });
    check(/picture size \d+ %/.test(ui.f3), `F3 shows the size the picture is at ("${ui.f3}")`);
    check(ui.note, 'Settings says what "Max quality, locked 30" does (the picture\'s size, 50 % to 100 %)');
    // ---- 3. a lighter scene: back up, slowly
    await page.evaluate(() => { window.__chip = { fixed: 5, pix: 15 }; window.__sim = []; });
    await waitFrames(1500);
    const b = await take();
    let up = 0; for (let i = 1; i < b.sim.length; i++) if (b.sim[i][1] > b.sim[i - 1][1]) up = Math.max(up, b.sim[i][1] - b.sim[i - 1][1]);
    console.log(`    lighter scene: size now ${b.dyn.scale} after ${b.sim.length} frames; largest step up ${up.toFixed(3)}; ups ${b.dyn.ups}, downs ${b.dyn.downs}`);
    check(b.dyn.scale > a.dyn.scale + 0.1, `lighter scene: the picture comes back up (${a.dyn.scale} to ${b.dyn.scale})`);
    check(up <= 0.0251, `and a notch at a time (largest step ${up.toFixed(3)})`);
    check(low1(b.sim) >= 27, `lighter scene: slowest 1 % ${low1(b.sim).toFixed(1)} a second`);
    // ---- 4. a sudden heavy scene
    await page.evaluate(() => { window.__chip = { fixed: 6, pix: 46 }; window.__sim = []; });
    await waitFrames(600);
    const c = await take();
    const slow = c.sim.filter((r) => r[2] > 37).length;
    console.log(`    sudden heavy scene: ${slow} slow frames of ${c.sim.length}; size now ${c.dyn.scale}; slowest 1 % ${low1(c.sim).toFixed(1)}`);
    check(slow <= 6, `sudden heavy scene: at most six frames slower than 27 a second (${slow})`);
    check(low1(c.sim) >= 27, `sudden heavy scene: slowest 1 % of the 20 s after it ${low1(c.sim).toFixed(1)} a second`);
    check(c.floor === 0, 'the frame floor still took nothing');
    const bad = problems.filter((p) => !/network request/.test(p));
    check(bad.length === 0, `no page error (${bad.length}${bad.length ? ': ' + bad[0].slice(0, 200) : ''})`);
} catch (e) { console.error('[locked30] failed:', e.stack || e.message); failed++; } finally { await browser.close(); }
console.log(failed ? `\n[locked30] ${failed} check(s) FAILED` : '\n[locked30] all checks passed');
process.exit(failed ? 1 : 0);
