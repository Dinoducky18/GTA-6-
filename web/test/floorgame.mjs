// The 30 fps floor in the real game (software rendering: only what the page does is measured, not a graphics chip).
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/floorgame.mjs
//
// 1. every level of the ladder is applied in play, and taken off again: no error, no shader program
//    compiled, what the game draws with is what the level says, the player's own settings are not touched,
//    and what a step costs the frame it is taken in;
// 2. the tuner left on: a game that is slow (software drawing) lowers the picture by itself, says so once,
//    and the frame counter's second line shows the floor.
import { startGame } from './lib/play.mjs';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };
const T = await startGame({ quality: 'high', tuner: false });
const { page, problems, wait } = T;
await page.evaluate(() => { const g = window.__NH; g.noDraw = false; g.settings.showFps = true; g.settings.softBody = true; });
await wait(40);
const rows = [];
const mine = await page.evaluate(() => { const g = window.__NH, s = g.settings; return JSON.stringify({ q: s.quality, r: s.resScale, sh: s.shadows, d: s.drawDistance, t: s.traffic, p: s.people, sb: s.softBody, e: s.effects }); });
let progs0 = null;
for (let L = 0; L <= 18; L++) {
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
// the building kit (world/kit/: sills, cornices, balconies ... near the player) goes with it: on while the detail is there, off from the 'veg' step on
if (rows[0].kit !== null) check(rows.slice(0, 5).every((r) => r.kit === true) && rows.slice(5).every((r) => r.kit === false), `the building kit does not follow the ladder: ${rows.map((r) => r.kit).join(',')}`);
check(rows[18].res <= 0.41 && !rows[18].shadows && rows[18].half, 'the last level is not the emptiest picture');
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
await page.evaluate(() => { const g = window.__NH; g.noDraw = false; g.tuner.floorOn = true; delete g.tuner.tick; g.tuner.bench = null; g.settings.autoRes = false; g.tuner.floorRun = false; g.tuner.toldLowered = false; g.tuner.floor.load({ level: 0 }); g.applyFloor(g.tuner.floor.knobs, 0); window.__said = []; const m = g.ui.message.bind(g.ui); g.ui.message = (t, s) => { window.__said.push(t); return m(t, s); }; });
const t0 = Date.now();
await page.waitForFunction(() => window.__NH.floorLevel > 0, null, { timeout: 120000 }).catch(() => {});
const lowered = await page.evaluate(() => { const g = window.__NH; return { level: g.floorLevel, said: window.__said, text: document.getElementById('fpsmeter').textContent.replace(/\s+/g, ' '), log: g.tuner.floor.log }; });
console.log(`tuner on, software drawing: level ${lowered.level} after ${((Date.now() - t0) / 1000).toFixed(0)} s; told: ${JSON.stringify(lowered.said.slice(0, 2))}; counter: ${lowered.text}`);
check(lowered.level > 0, 'the floor did not lower the picture of a slow (software-drawn) game');
check(lowered.said.filter((t) => /Keeping the frame rate steady/.test(t)).length === 1, 'the first-time message was not said exactly once');
if (problems.length) { for (const p of problems.slice(0, 8)) console.error(p); failed++; }
await T.browser.close();
console.log(failed ? `[floorgame] ${failed} check(s) failed` : '[floorgame] all checks pass');
process.exit(failed ? 1 : 0);
