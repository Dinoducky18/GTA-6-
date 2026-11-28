// The 30 fps floor in the real game (software rendering: only what the page does is measured, not a graphics chip).
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/floorgame.mjs
//
// 1. every level of the ladder is applied in play, and taken off again: no error, no shader program
//    compiled, what the game draws with is what the level says, the player's own settings are not touched,
//    and what a step costs the frame it is taken in;
// 2. the tuner left on: a game that is slow (software drawing) lowers the picture by itself, says so once,
//    and the frame counter's second line shows the floor;
// 3. (round 8) the graphics chip's time faked (game.fakeGpuMs: software drawing has no timer): with the chip idle the
//    Gentle floor takes only main-thread steps and never lowers the resolution; with the chip busy it lowers it.
import { startGame } from './lib/play.mjs';
import { LEVELS } from '../src/core/floor.js';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };
const T = await startGame({ quality: 'high', tuner: false });
const { page, problems, wait } = T;
await page.evaluate(() => { const g = window.__NH; g.noDraw = false; g.settings.showFps = true; g.settings.softBody = true; });
await wait(40);
const rows = [];
const mine = await page.evaluate(() => { const g = window.__NH, s = g.settings; return JSON.stringify({ q: s.quality, r: s.resScale, sh: s.shadows, d: s.drawDistance, t: s.traffic, p: s.people, sb: s.softBody, e: s.effects }); });
let progs0 = null;
for (let L = 0; L <= LEVELS; L++) {
    const r = await page.evaluate((L) => {
        const g = window.__NH, F = g.tuner.floor;
        const progs = () => (g.renderer.info.programs || []).length;
        const p0 = progs();
        const t0 = performance.now();
        F.set(L, 'test');
        const ms = performance.now() - t0;
        return { L, ms, programs: progs() - p0, res: g.resScale, shadows: g.quality.shadows, dd: g.quality.drawDistance, ssao: g.quality.fx && g.quality.fx.ssao, refl: g.quality.fx && g.quality.fx.reflections, soft: g.eff.softBody, simple: g.eff.crashDetail, traffic: g.eff.traffic, people: g.eff.people, half: !!g.halfSys, rain: g.world.rain.count, detail: g.quality.detail, wall: g.world.city.facadeMat.userData.uDetail ? g.world.city.facadeMat.userData.uDetail.value : null, kit: g.world.city.kit ? g.world.city.kit.on : null, own: Object.keys(g.eff).length };
    }, L);
    await wait(4);
    const after = await page.evaluate(() => ({ progs: (window.__NH.renderer.info.programs || []).length, ms: window.__NH.lastScript }));
    if (progs0 === null) progs0 = after.progs;
    r.drawProgs = after.progs - progs0;
    rows.push(r);
}
const settingsAfter = await page.evaluate(() => { const s = window.__NH.settings; return JSON.stringify({ q: s.quality, r: s.resScale, sh: s.shadows, d: s.drawDistance, t: s.traffic, p: s.people, sb: s.softBody, e: s.effects }); });
console.log('| level | step ms | picture | shadows | draw m | ssao | reflections | soft | crash | traffic | people | half | rain | wall detail | new programs |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.L} | ${r.ms.toFixed(1)} | ${r.res.toFixed(2)} | ${r.shadows ? 'on' : 'off'} | ${Math.round(r.dd)} | ${r.ssao} | ${r.refl} | ${r.soft} | ${r.simple || '-'} | ${r.traffic} | ${r.people} | ${r.half} | ${r.rain} | ${r.detail} | ${r.drawProgs} |`);
check(settingsAfter === mine, `the player's settings changed: ${mine} -> ${settingsAfter}`);
check(rows.every((r) => r.drawProgs === 0), 'a step compiled a shader program in play');
// the buildings' wall and roof detail (world/pbr/facade.js uDetail): as the quality says at level 0, none from the 'veg' step (level 5) on, and back at level 0
check(rows[0].detail >= 2 && rows.slice(5).every((r) => r.detail === 0) && rows.slice(0, 5).every((r) => r.detail === rows[0].detail), `the buildings' detail does not follow the ladder: ${rows.map((r) => r.detail).join(',')}`);
// the building kit (world/kit/: sills, cornices, balconies ... near the player) goes with the walls' detail: on while it is there, off when the floor takes it
if (rows[0].kit !== null) check(rows.every((r) => r.kit === (r.detail > 0)), `the building kit does not follow the walls' detail: ${rows.map((r) => `${r.kit}/${r.detail}`).join(',')}`);
check(rows[LEVELS].res <= 0.41 && !rows[LEVELS].shadows && rows[LEVELS].half, 'the last level is not the emptiest picture');
check(rows.every((r, i) => i === 0 || r.res <= rows[i - 1].res + 1e-6), 'resolution went up on the way down');
check(rows.every((r, i) => i === 0 || r.dd <= rows[i - 1].dd + 1e-6), 'draw distance went up on the way down');
// back to the player's own
await page.evaluate(() => window.__NH.tuner.floor.set(0, 'room'));
await wait(3);
const back = await page.evaluate(() => { const g = window.__NH; return { own: Object.keys(g.eff).length, detail: g.quality.detail, half: !!g.halfSys, res: g.resScale, shadows: g.quality.shadows, soft: g.eff.softBody }; });
check(back.own === 0 && back.detail === rows[0].detail && !back.half && back.shadows === true && back.soft === true, `level 0 is not the player's own settings: ${JSON.stringify(back)}`);
const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#fpsmeter')].map((e) => e.textContent.length)));
console.log(`frame counter text: ${await page.evaluate(() => document.getElementById('fpsmeter').textContent.replace(/\s+/g, ' '))}`);

// 2. the tuner on: software drawing is slow, so the floor must lower the picture
// (the chip's time faked as idle first: the Gentle floor must then take main-thread steps only, never the resolution)
await page.evaluate(() => { const g = window.__NH; g.fakeGpuMs = 4; window.__minRes = 1; const ap = g.applyFloor.bind(g); g.applyFloor = (k, l) => { ap(k, l); window.__minRes = Math.min(window.__minRes, g.eff.resScale / g.settings.resScale); }; });
await page.evaluate(() => { const g = window.__NH; g.noDraw = false; g.tuner.floorOn = true; delete g.tuner.tick; g.tuner.bench = null; g.settings.autoRes = false; g.tuner.floorRun = false; g.tuner.toldLowered = false; g.tuner.floor.load({ level: 0 }); g.applyFloor(g.tuner.floor.knobs, 0); window.__said = []; const m = g.ui.message.bind(g.ui); g.ui.message = (t, s) => { window.__said.push(t); return m(t, s); }; });
const t0 = Date.now();
await page.waitForFunction(() => window.__NH.floorLevel > 0, null, { timeout: 120000 }).catch(() => {});
const lowered = await page.evaluate(() => { const g = window.__NH; return { level: g.floorLevel, said: window.__said, text: document.getElementById('fpsmeter').textContent.replace(/\s+/g, ' '), log: g.tuner.floor.log }; });
console.log(`tuner on, software drawing: level ${lowered.level} after ${((Date.now() - t0) / 1000).toFixed(0)} s; told: ${JSON.stringify(lowered.said.slice(0, 2))}; counter: ${lowered.text}`);
check(lowered.level > 0, 'the floor did not lower the picture of a slow (software-drawn) game');
check(lowered.said.filter((t) => /Keeping the frame rate steady/.test(t)).length === 1, 'the first-time message was not said exactly once');
// 3. the chip's time: idle all along (above), then busy (4 s a frame: more than the software main thread's)
{
    await wait(40);
    const idle = await page.evaluate(() => { const g = window.__NH, F = g.tuner.floor; return { taken: F.taken.slice(), minRes: window.__minRes, log: F.log.slice(-12), hitches: F.hitches, causes: F.hitchCauses, line: document.getElementById('fpsmeter').textContent.replace(/\s+/g, ' ') }; });
    console.log(`chip idle (fake 4 ms): taken ${idle.taken.join(' ') || '-'}, least picture ${idle.minRes.toFixed(2)} of the setting, hitches ${idle.hitches} ${JSON.stringify(idle.causes)}; log ${JSON.stringify(idle.log)}`);
    check(idle.minRes >= 0.999, `the chip idle, the resolution was lowered (${idle.minRes})`);
    check(!idle.taken.some((id) => ['res85', 'res70', 'res55', 'res45', 'res40', 'shadows', 'post', 'veg', 'draw', 'near', 'walls'].includes(id)), `the chip idle, a chip step was taken (${idle.taken})`);
    // (software drawing: the main thread's own time is about a second a frame; the fake chip time must be the larger)
    // (and it follows the picture's size as a chip's would: fewer pixels, less time)
    await page.evaluate(() => { const g = window.__NH; const f = () => { if (window.__fakeBusy) { g.fakeGpuMs = 4000 * (g.eff.resScale / g.settings.resScale) ** 2 * (g.eff.ssao === 'off' ? 0.8 : 1); requestAnimationFrame(f); } }; window.__fakeBusy = true; f(); });
    const t1 = Date.now();
    await page.waitForFunction(() => window.__minRes < 0.999, null, { timeout: 180000 }).catch(() => {});
    const busy = await page.evaluate(() => { const g = window.__NH, F = g.tuner.floor; return { taken: F.taken.slice(), minRes: window.__minRes, res: g.resScale, chipLog: F.log.filter((l) => /gpu/.test(l[2])).length, line: document.getElementById('fpsmeter').textContent.replace(/\s+/g, ' ') }; });
    console.log(`chip busy (fake 4000 ms): after ${((Date.now() - t1) / 1000).toFixed(0)} s taken ${busy.taken.join(' ')}, least picture ${busy.minRes.toFixed(2)}; counter: ${busy.line}`);
    check(busy.minRes < 0.999, 'the chip busy, the resolution was not lowered');
    // (the counter is read once, at 1 frame a second, possibly just after a step was given back: its floor line must be there;
    // the steps by side are in the floor's log)
    check(/floor 30/.test(busy.line) && busy.chipLog > 0, `the counter or the floor's log does not show the chip steps: ${busy.line}`);
    // the frame floor Off gives everything back
    await page.evaluate(() => { const g = window.__NH; window.__fakeBusy = false; g.fakeGpuMs = -1; g.settings.frameFloor = 'off'; });
    await wait(6);
    const off = await page.evaluate(() => { const g = window.__NH; return { level: g.floorLevel, own: Object.keys(g.eff).length }; });
    check(off.level === 0 && off.own === 0, `Off did not give everything back (${JSON.stringify(off)})`);
    await page.evaluate(() => { const g = window.__NH; window.__fakeBusy = false; g.settings.frameFloor = 'gentle'; g.fakeGpuMs = -1; });
}
if (problems.length) { for (const p of problems.slice(0, 8)) console.error(p); failed++; }
await T.browser.close();
console.log(failed ? `[floorgame] ${failed} check(s) failed` : '[floorgame] all checks pass');
process.exit(failed ? 1 : 0);
