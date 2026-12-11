// Round 15 (polish): the long frames of the noisy moments, phase by phase.
//
//   NH_HTML=<file> node web/test/r15spikes.mjs [--quality low] [--draw 1]
//
// On foot, then: the minigun held for a few seconds, three rockets, three hand grenades, four
// stars of police coming. For each phase: the script time of the heaviest frames and the parts
// that made them (core/perf.js), the average by part, new shader programs. With --draw 0 nothing
// is drawn (the game's own code only, at full speed).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'low'), draw = arg('draw', '1') === '1';
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[r15spikes] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    await ev((d) => { const g = window.__NH; g.noDraw = !d; if (g.mode !== 'foot' && g.exitVehicle) g.exitVehicle(true); }, draw);
    await page.waitForFunction(() => window.__NH.mode === 'foot', null, { timeout: 120000 }).catch(() => {});
    await page.waitForFunction(() => window.__NH.weapons.armed(), null, { timeout: 180000 }).catch(() => {});
    const gameWait = (s) => ev((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
    const phase = async (name, act, secs) => {
        await ev(() => { const g = window.__NH; g.perf.reset(); window.__p0 = g.renderer.info.programs ? g.renderer.info.programs.length : 0; });
        await act();
        await gameWait(secs);
        const r = await ev(() => {
            const g = window.__NH, s = g.perf.summary();
            return {
                frames: s.frames, programs: (g.renderer.info.programs ? g.renderer.info.programs.length : 0) - window.__p0,
                parts: s.parts.slice(0, 6).map((p) => `${p.name} ${p.avg.toFixed(2)}`).join(', '),
                // (round 16: the parts the animation level of detail touches, whatever their rank, and the sum of every part)
                named: ['People', 'Peds', 'Traffic', 'traffic visuals', 'vehicle visuals', 'draw'].map((n) => { const p = s.parts.find((q) => q.name === n); return `${n} ${p ? p.avg.toFixed(3) : '0'}`; }).join(', ') + `; sum ${s.parts.reduce((a, p) => a + p.avg, 0).toFixed(2)}`,
                heavy: s.heavy.slice(0, 5).map((h) => `${h.script.toFixed(0)} ms: ${h.parts.map((p) => `${p[0]} ${p[1].toFixed(0)}`).join(', ')}${h.note ? ' | ' + h.note : ''}`),
                over: s.parts.filter((p) => p.over12 > 0).map((p) => `${p.name} x${p.over12} (worst ${p.max.toFixed(0)})`).join(', '),
            };
        });
        r.boom = await ev(() => { const o = window.__NH.ordnance; return o ? JSON.stringify({ booms: o.stats.booms, maxBoomMs: +(o.stats.maxBoomMs || 0).toFixed(1), parts: o.stats.boomParts }) : ''; });
        console.log(`[r15spikes] ${name}: ${r.frames} frames, ${r.programs} new shader programs; average ${r.parts}`);
        if (/rocket|grenade/.test(name)) console.log(`  explosions: ${r.boom}`);
        console.log(`  (round 16) ${r.named}`);
        console.log(`  parts over 12 ms in a frame: ${r.over || 'none'}`);
        for (const h of r.heavy) console.log(`  ${h}`);
        return r;
    };
    await phase('on foot', async () => {}, 4);
    await ev(() => window.__NH.weapons.equip('minigun', true));
    await page.mouse.move(240, 135);
    await phase('minigun', async () => { await page.mouse.down(); }, 5);
    await page.mouse.up();
    for (const [id, name] of [['rpg7', 'rockets'], ['m67', 'grenades']]) {
        await ev((id) => window.__NH.weapons.equip(id, true), id);
        await gameWait(1.5);
        await phase(name, async () => {
            for (let i = 0; i < 3; i++) { await page.mouse.down(); await gameWait(0.4); await page.mouse.up(); await gameWait(1.6); }
        }, 3);
    }
    await phase('police, four stars', async () => { await ev(() => window.__NH.crimes.setWanted(4, 'test')); }, 8);
} catch (e) { console.error('[r15spikes] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
