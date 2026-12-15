// Round 31: the Content pack's motion capture (web/models/anim/, made by web/tools/mocap_clips.mjs; packed by
// web/tools/packs/content_anim.mjs; read by web/src/game/mocappack.js). The pack's files are handed to the game as the
// pack would hand them (window.__NH_MPACK_INSTALL), so this runs without a built pack.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1500 node web/test/r31mpack.mjs [game] [feet]
//
//   game   (checks) without the pack nothing is loaded and the game is as it was; with it every clip and the extra walks
//          come in; at a busy junction by night people dance the captured dances, stand and talk with captured clips;
//          every pose stays a number (no NaN); no page error. Pictures: web/test/shots/r31ai/mpack_*.jpg
//   feet   (checks) the slow walk's feet near the camera (0.8 m/s, pinned as in the game) with the pack's slow walks:
//          the mean slide over a stance, without the pack and with it
// Env: NH_HTML, NH_EDITION_FILES=mini (hand in only what the Mini pack holds). Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect } from '../tools/packs/content_anim.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const shots = path.join(here, 'shots', 'r31ai');
const ALL = ['game', 'feet'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
let failed = 0;
const ok = (c, what, extra = '') => { console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!c) failed++; };
fs.mkdirSync(shots, { recursive: true });

// the pack's files, as the collector would put them in (path -> base64)
const items = await collect({ edition: process.env.NH_EDITION_FILES || 'full' });
const FILES = {};
for (const it of items) FILES[it.path] = (it.bytes || fs.readFileSync(it.file)).toString('base64');
const INSTALL = async (files) => {
    const bufs = {};
    for (const [p, b64] of Object.entries(files)) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); bufs[p] = u.buffer; }
    const okk = await window.__NH_MPACK_INSTALL(bufs);
    const M = window.__NH_MPACK;
    return { ok: okk, clips: M.clips, cycles: M.cycles, seconds: Math.round(M.seconds), idle: M.idle.length, talk: M.talk.length, dance: M.dance.length, gesture: M.gesture.length, seated: M.seated.length, families: M.families, error: M.error };
};

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
    if (run('game')) {
        console.log(`[r31mpack] game: ${path.basename(html)}, ${Object.keys(FILES).length} pack files`);
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
        page.on('pageerror', (e) => { errors.push(e.message); console.log('  page error', e.message); });
        await page.addInitScript(() => { try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'medium', resScale: 0.6, shadows: false, autoRes: false, weather: 'clear', traffic: 1, people: 1 })); } catch (e) { /* */ } });
        await page.goto(pathToFileURL(html).href);
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
        await page.click('#btn-play', { force: true, timeout: 400000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
        const before = await page.evaluate(() => ({ on: window.__NH_MPACK.on, tried: window.__NH_MPACK.tried, clips: window.__NH_MPACK.clips }));
        ok(before.tried && !before.on && before.clips === 0, 'without the pack nothing is loaded (the game as it was)', JSON.stringify(before));
        const got = await page.evaluate(INSTALL, FILES);
        console.log(`  the pack: ${JSON.stringify(got)}`);
        const isMini = await page.evaluate(() => window.__NH_EDITION === 'mini');
        ok(got.ok && got.clips >= (isMini ? 6 : 50) && got.cycles >= 10, 'with the pack its clips and extra walks come in', `(${got.clips} clips, ${got.seconds} s of motion, ${got.cycles} walk cycles)`);
        // a busy junction at night, the player on the corner; who plays what
        const seen = await page.evaluate(async () => {
            const g = window.__NH;
            const wait = (s) => new Promise((res) => { const t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 40); });
            if (g.weapons && g.weapons.damagePlayer) g.weapons.damagePlayer = () => {};
            const plan = g.world.plan; let best = null, bb = -1;
            for (const n of plan.nodes) { if (!n.junction || plan.district(n.x, n.z) !== 0) continue; const b = g.world.busy(n.x, n.z, 'people') + n.edges.length * 0.1; if (b > bb) { bb = b; best = n; } }
            if (g.mode === 'drive') g.exitVehicle(true);
            g.player.place(best.x + 9, g.world.groundAt(best.x + 9, best.z + 9, 1e9), best.z + 9, 0);
            g.hour = 22.5; g.peds.busy = undefined;
            // (more people standing about near the player, to see more of them)
            const standAbout = () => { const P = g.playerPos(); for (const p of g.peds.list) if (p.mode === 'walk' && (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < 1600 && Math.random() < 0.6) { p.mode = 'idle'; p.idle = 60; } };
            standAbout();
            const R = { names: {}, cmu: new Set(), dance: 0, idle: 0, talk: 0, gesture: 0, seated: 0, nan: 0, figs: 0, frames: 0 };
            const M = window.__NH_MPACK, sets = { dance: new Set(M.dance), idle: new Set(M.idle), talk: new Set(M.talk), gesture: new Set(M.gesture), seated: new Set(M.seated) };
            const t0 = g.realTime;
            // 25 s by night (dancing), then 30 s by day (standing about, talking, gestures)
            while (g.realTime - t0 < 55) {
                await wait(0.5);
                if (g.hour > 20 && g.realTime - t0 > 25) { g.hour = 13; standAbout(); }
                if (R.frames % 10 === 5) standAbout();
                R.frames++;
                const look = (an, fig) => {
                    R.figs++;
                    for (const k of ['dance', 'idle', 'talk']) if (sets[k].has(an.name)) { R[k]++; R.cmu.add(an.name); }
                    if (an.upper) for (const k of ['gesture', 'seated']) if (sets[k].has(an.upper.name)) { R[k]++; R.cmu.add(an.upper.name); }
                    for (let i = 0; i < fig.pose.length; i++) if (!Number.isFinite(fig.pose[i])) { R.nan++; break; }
                };
                g.people.pedFigs.forEach((e) => { if (e.fig.visible) { look(e.anim, e.fig); if (e.ped && e.ped.mode === 'idle') { const k = (e.anim.name.startsWith('cmu_') ? 'cmu' : e.anim.name) + (e.partner ? '+p' : '') + '/' + (e.anim.upper ? e.anim.upper.name.replace(/^cmu_.*/, 'cmu') : '-') + (e.habit >= 0.65 && e.habit < 0.85 ? '/H' : '') + (e.carry ? '/C' : ''); R.names[k] = (R.names[k] || 0) + 1; } } });
                if (g.people.sitters) g.people.sitters.forEach((s) => look(s.anim, s.fig));
            }
            return { ...R, cmu: R.cmu.size };
        });
        console.log(`  by a junction, 25 s at night and 30 s by day: ${JSON.stringify(seen)}`);
        // (Mini: only a few people about, and a third of those standing take a captured idle: seen or not, by chance)
        if (isMini) console.log(`  (Mini) captured clips seen: ${seen.cmu} (${seen.dance} dancing, ${seen.idle} standing sightings)`);
        else ok(seen.cmu >= 3 && seen.dance + seen.idle + seen.talk + seen.gesture > 0, 'people play the pack\'s captured clips (dancing, standing, talking or gestures; which ones depends on who is in view)', `(${seen.cmu} different ones; sightings: ${seen.dance} dancing, ${seen.idle} standing, ${seen.talk} talking, ${seen.gesture} gestures, ${seen.seated} seated)`);
        ok(seen.nan === 0, 'every pose stays a number', `(${seen.nan} figures with a NaN)`);
        await page.screenshot({ path: path.join(shots, 'mpack_night.jpg'), type: 'jpeg', quality: 70 });
        await page.close();
    }
    if (run('feet')) {
        const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
        page.on('pageerror', (e) => { errors.push(e.message); console.log('  page error', e.message); });
        await page.goto(pathToFileURL(html).href + '#studio-manual');
        await page.waitForFunction(() => window.__NH_STUDIO && window.__NH_MPACK_INSTALL, null, { timeout: 300000 });
        const measure = () => {
            const s = window.__NH_STUDIO; s.setQuality('high'); s.paused = true; s.hold = true;
            const res = {};
            for (const v of [0.6, 0.8, 1.0]) {
                let sum = 0, nst = 0;
                for (let who = 0; who < 6; who++) {
                    s.clear(); s.groundAt = () => 0;
                    const p = s.person(0, 0, Math.PI / 2, 'stand', {}, null, {});
                    p.fig.hero = true;
                    p.before = (q, dt) => { q.fig.pos.x += v * dt; q.walk = v; };
                    for (let i = 0; i < 120; i++) s.step(1 / 60);
                    const rec = [];
                    for (let i = 0; i < 240; i++) { s.step(1 / 60); const f = p.fig.f; rec.push([f.ftL.p.x, f.ftL.p.y, f.ftL.p.z, f.ftR.p.x, f.ftR.p.y, f.ftR.p.z]); }
                    for (const k of [0, 3]) {
                        let minY = 1e9, start = null, seg = 0;
                        for (const r of rec) minY = Math.min(minY, r[k + 1]);
                        for (const r of rec) { const low = r[k + 1] < minY + 0.01; if (low && !start) { start = r; seg = 0; } else if (low) seg = Math.max(seg, Math.hypot(r[k] - start[k], r[k + 2] - start[k + 2])); else if (start) { sum += seg; nst++; start = null; } }
                    }
                }
                res[v] = +(sum / Math.max(1, nst) * 100).toFixed(1);
            }
            return res;
        };
        const without = await page.evaluate(measure);
        const got = await page.evaluate(INSTALL, FILES);
        const withPack = await page.evaluate(measure);
        console.log(`[r31mpack] feet, mean slide of a planted foot (cm) at 0.6, 0.8, 1.0 m/s: without the pack ${JSON.stringify(without)}, with it ${JSON.stringify(withPack)} (${got.cycles} more walk cycles, ${got.families} walking people)`);
        ok(withPack['0.8'] <= without['0.8'] + 0.5, 'a slow walk with the pack slides no more than without it', `(0.8 m/s: ${without['0.8']} -> ${withPack['0.8']} cm)`);
        await page.close();
    }
} catch (e) { console.log(`[r31mpack] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); failed++; }
await browser.close();
if (errors.length) failed++;
console.log(failed ? '[r31mpack] FAILED' : '[r31mpack] passed');
process.exit(failed ? 1 : 0);
