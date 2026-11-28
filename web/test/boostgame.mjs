// The picture boost in the lite build (game.boostStep, main.js resize, core/floor.js dropBoost):
//   node web/test/boostgame.mjs [--html web/dist/NeonHarbor-lite.html] [--w 480 --h 270]
// With a fast machine simulated (fps well over the goal, the floor at level 0 with a good 1 % low) the boost
// rises in steps of 5 % and the scene is drawn larger; nothing is allocated and no program is built; a frame rate
// under the goal lowers it; the floor's emergency path gives it back before any step of the ladder; a floor that
// has taken something away, or automatic resolution switched off, allows none.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) { const { execSync } = await import('node:child_process'); playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'NeonHarbor-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const W = Number(arg('w', 480)), H = Number(arg('h', 270));
let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const kill = setTimeout(() => { console.error('[boostgame] timed out'); process.exit(3); }, 25 * 60000);
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((s) => { s.device = { v: 1, raw: 'x', ms: 5, tier: 4, base: 4, chosen: {}, stepped: null }; for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s)); },
        { quality: 'low', autoRes: true, weather: 'clear', fpsCap: 60, manual: { quality: true, autoRes: true } });
    await page.goto(pathToFileURL(html).href, { timeout: 900000 });
    await page.waitForFunction(() => window.__NH_started, null, { timeout: 900000, polling: 1000 });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 900000, polling: 500 });
    const waitFrames = async (n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000, polling: 100 }); };
    await waitFrames(3);
    const R = await page.evaluate(async () => {
        const g = window.__NH, P = g.post.pipeline, out = {};
        g.tuner.tick = () => {}; g.tuner.bench = null;
        const fl = g.tuner.floor;
        const snap = () => ({ boost: g.boost, scale: P.scale, programs: g.renderer.info.programs.length, allocs: P.allocations });
        g.settings.autoRes = true; g.resScale = g.eff.resScale; g.resize(); fl.low = 58; fl.level = 0; g.floorLevel = 0;
        out.start = snap();
        const step = (fps, n) => { for (let i = 0; i < n; i++) g.boostStep(fps, 60); };
        const fresh = () => { const B = g.boostState; if (B) { B.ceiling = 1.5; B.hold = 40; B.raisedAt = -1e9; B.goodFor = 0; } };
        step(60, 30);
        g.resize();
        out.rose = snap();
        // an emergency from the floor: the boost goes back first, the ladder is not touched
        fl.boost = g.boost; const lvl0 = fl.level;
        fl.hooks.dropBoost();
        g.resize();
        out.dropped = { ...snap(), level: fl.level, lvl0 };
        // rise again, then a frame rate under the goal
        fresh(); step(60, 30); const up = g.boost; step(45, 1);
        out.slow = { before: up, after: g.boost };
        // a floor that has taken something away: none
        fresh(); step(60, 30); g.floorLevel = 2; const b2 = g.boost; step(60, 3);
        out.floored = { before: b2, after: g.boost };
        g.floorLevel = 0;
        // automatic resolution off: none, and what there is goes back
        g.floorLevel = 0; fresh(); step(60, 30); g.settings.autoRes = false; step(60, 1);
        out.off = g.boost;
        g.settings.autoRes = true;
        return out;
    });
    console.log(JSON.stringify(R));
    check(R.start.boost === 1, 'no boost to begin with');
    check(R.rose.boost > 1.04 && R.rose.boost <= 1.5, `rose in small steps with room to spare: ${R.rose.boost}`);
    check(R.rose.scale > R.start.scale + 0.01, `the scene is drawn larger: ${R.start.scale.toFixed(3)} -> ${R.rose.scale.toFixed(3)}`);
    check(R.rose.programs === R.start.programs && R.rose.allocs === R.start.allocs, `no program built, nothing allocated (${R.start.programs} programs, ${R.start.allocs} allocations)`);
    check(R.dropped.boost === 1 && R.dropped.level === R.dropped.lvl0 && Math.abs(R.dropped.scale - R.start.scale) < 0.011, `the floor gave the boost back first, the ladder untouched (level ${R.dropped.level}, scale ${R.dropped.scale.toFixed(3)})`);
    check(R.slow.before > 1 && R.slow.after < R.slow.before, `a frame rate under the goal lowers it: ${R.slow.before} -> ${R.slow.after}`);
    check(R.floored.before > 1 && R.floored.after < R.floored.before, `a floor that has taken something away allows none: ${R.floored.before} -> ${R.floored.after}`);
    check(R.off === 1 || R.off < 1.0001, `automatic resolution off: none (${R.off})`);
    check(errors.length === 0, `no page error ${errors.slice(0, 2).join(' | ')}`);
} catch (e) { console.error('[boostgame] failed:', e.message.split('\n').slice(0, 3).join(' ')); failed++; } finally { clearTimeout(kill); await browser.close(); }
console.log(failed ? `[boostgame] FAILED (${failed})` : '[boostgame] passed');
process.exit(failed ? 1 : 0);
