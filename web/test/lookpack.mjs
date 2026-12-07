// The Look pack (round 24), through the game's own Settings row: Choose file (the browser's file chooser) -> every file
// checked -> stored in IndexedDB -> Restart now -> the pack's textures, props and car shading really in use -> a damaged
// pack and a file that is not a pack are refused and nothing changes -> Remove -> restart -> back to the game without it.
// The page is opened from disk (file://), as a friend who got it by e-mail would.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-Light.html node web/test/lookpack.mjs [pack]
//   NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html  node web/test/lookpack.mjs [pack]
//
// pack: default web/dist/SBS-Look-Pack.sbslook (node web/build.mjs --look-pack). NH_SHOTS=<dir>: pictures with and without.
// Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const pack = path.resolve(process.argv[2] || path.join(here, '..', 'dist', 'SBS-Look-Pack.sbslook'));
for (const f of [html, pack]) if (!fs.existsSync(f)) { console.error(`${f} is missing`); process.exit(2); }
const shots = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : null;
if (shots) fs.mkdirSync(shots, { recursive: true });

// a damaged copy (one byte of a picture changed) and a file that is not a pack, beside the system's temporary files
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lookpack-'));
const bad = path.join(tmp, 'SBS-Look-Pack-damaged.sbslook'), wrong = path.join(tmp, 'holiday.sbslook');
{ const b = fs.readFileSync(pack); b[b.length - 5000] ^= 0x5a; fs.writeFileSync(bad, b); fs.writeFileSync(wrong, 'not a pack at all, just some text that a friend renamed'); }

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
const page = await context.newPage();
const errors = [], problems = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (/look pack|Look pack|lookpack/i.test(m.text())) console.log(`[lookpack] page says: ${m.text().slice(0, 300)}`); });
const ok = (cond, what) => { console.log(`[lookpack] ${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
const fatal = () => page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? '' : document.getElementById('fatal').innerText.slice(0, 300)));
const status = () => page.evaluate(() => { const g = (id) => (document.getElementById(id) || {}).textContent || ''; return `${g('lookpack-status')} ${g('packs-note')}`; });
const state = () => page.evaluate(() => {
    const L = window.__NH_LOOKPACK, P = window.__NH_PBR;
    return { look: L && { on: L.on, stored: L.stored, id: L.id, sets: L.sets, files: L.files, size: L.size, verified: L.verified, problem: L.problem, applied: L.applied, cars: L.cars, ms: L.startMs },
        pbr: P ? { ready: P.ready, sets: P.surf ? P.surf.sets.length : 0, worn: P.surf ? P.surf.L.asphaltWorn !== undefined : false, models: Object.keys(P.models || {}).length, detail: !!P.detail, lazy: P.stream ? P.stream.total : 0 } : null,
        ao: Object.keys(window.__NH_CAR_AO || {}).length, ed: window.__NH_EDITION };
});
async function choose(file) {
    // Settings -> the Look pack row -> Choose file... : the browser's own file chooser
    await page.evaluate(() => { const b = document.querySelector('#title button[data-act="settings"]'); if (b) b.click(); });
    const n0 = await page.evaluate(() => window.__NH_LOOKPACK.attempts || 0);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), page.evaluate(() => document.getElementById('lookpack-choose').click())]);
    await chooser.setFiles(file);
    await page.waitForFunction((n) => (window.__NH_LOOKPACK.attempts || 0) > n, n0, { timeout: 300000, polling: 200 });
    return status();
}
async function restart() {
    // the row's own "Restart now" (the game's restart: the page loads again)
    const nav = page.waitForNavigation({ timeout: 300000 });
    await page.evaluate(() => document.getElementById('lookpack-restart').click());
    await nav;
    await title();
}
async function shot(name) {
    if (!shots) return;
    await page.evaluate(() => { const s = document.querySelector('#settings'); if (s) s.classList.add('hidden'); });
    await page.screenshot({ path: path.join(shots, name) });
}

let code = 0;
try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await title();
    ok(!await fatal(), `starts without a pack (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    const before = await state();
    ok(before.look && !before.look.on && !before.look.stored, 'no pack in use before');
    ok(/not installed/.test(await choose(wrong)) && /Refused, nothing changed: this is not an SBS Look or Content pack/.test(await status()), `a file that is not a pack is refused ("${(await status()).slice(0, 110)}")`);
    let st = await choose(bad);
    ok(/Refused, nothing changed: .*damaged or altered/.test(st) && /not installed/.test(st), `a damaged pack is refused, nothing stored ("${st.slice(0, 150)}")`);
    await shot(`${before.ed}-without.png`);
    const t1 = Date.now();
    st = await choose(pack);
    ok(/installed: \d+ texture sets/.test(st) && /verified/.test(st) && /next start/.test(st), `the pack is checked and installed in ${((Date.now() - t1) / 1000).toFixed(1)} s ("${st.slice(0, 140)}")`);
    ok(await page.evaluate(() => getComputedStyle(document.getElementById('lookpack-restart')).display !== 'none'), '"Restart now" is offered');
    const t2 = Date.now();
    await restart();
    ok(!await fatal(), `restarts with the pack (${((Date.now() - t2) / 1000).toFixed(0)} s to the title screen)`);
    const on = await state();
    console.log(`[lookpack] with the pack: ${JSON.stringify(on)}`);
    ok(on.look.on && on.look.verified && !on.look.problem, `the pack is read and verified at the start (${on.look.ms} ms)`);
    ok(on.pbr && on.pbr.ready, 'the photographic textures are in use');
    ok(on.pbr && on.pbr.sets > (before.pbr && before.pbr.ready ? before.pbr.sets : 0), `the pack's texture sets are drawn: ${before.pbr && before.pbr.ready ? before.pbr.sets : 0} -> ${on.pbr && on.pbr.sets} sets`);
    // (Mini leaves out the extra surfaces and the detail masks: measured too costly there; Light draws them)
    if (on.ed === 'mini') ok(on.pbr && !on.pbr.worn && !on.pbr.detail && on.pbr.sets === 45, 'Mini leaves out the extra surfaces and the detail masks');
    else ok(on.pbr && on.pbr.worn && on.pbr.detail, 'Light draws the extra surfaces (worn asphalt...) and the detail masks');
    ok(on.pbr && on.pbr.models >= (before.pbr && before.pbr.ready ? before.pbr.models : 1), `props and trees: ${before.pbr && before.pbr.ready ? before.pbr.models : 0} -> ${on.pbr && on.pbr.models} (+${on.pbr && on.pbr.lazy} after the start)`);
    ok(on.ao > before.ao && on.look.cars > 0, `the cars' baked shading is in use: ${before.ao} -> ${on.ao} car bodies`);
    // the pack's own bytes really decoded: the index the textures were read from lists files from the pack
    st = await page.evaluate(() => { document.querySelector('#title button[data-act="settings"]').click(); return document.getElementById('lookpack-status').textContent; });
    ok(/In use since this start/.test(st), `Settings says it is in use ("${st.slice(0, 160)}")`);
    await shot(`${on.ed}-with.png`);
    // a damaged pack offered while one is installed changes nothing
    st = await choose(bad);
    ok(/Refused, nothing changed/.test(st) && new RegExp(`installed: ${on.look.sets} texture sets`).test(st), 'a damaged pack offered over a good one is refused and the good one stays');
    // remove, restart: back to the game as it is without a pack
    await page.evaluate(() => document.getElementById('lookpack-remove').click());
    await page.waitForFunction(() => /not installed/.test(document.getElementById('lookpack-status').textContent) && /next start/.test(document.getElementById('lookpack-status').textContent), null, { timeout: 60000 });
    ok(true, 'Remove: not installed, takes effect from the next start');
    await restart();
    const off = await state();
    ok(!await fatal() && !off.look.on && !off.look.stored, 'after Remove and a restart no pack is used');
    ok(JSON.stringify(off.pbr) === JSON.stringify(before.pbr) && off.ao === before.ao, `the game is as it was without one (${JSON.stringify(off.pbr)}, ${off.ao} car shadings)`);
} catch (e) { ok(false, `the test itself: ${String(e.message).split('\n')[0]}`); }
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (errors.length) { ok(false, `page errors: ${errors.slice(0, 3).join(' | ')}`); }
code = problems.length ? 1 : 0;
console.log(code ? `[lookpack] FAILED (${problems.length})` : '[lookpack] passed');
process.exit(code);
