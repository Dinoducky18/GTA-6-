// Round 31: the packs in the browser (Light or Mini), through the game's own Settings > Packs screen.
//   1. the game starts with no pack (nothing in use, no error) and Settings > Packs lists the four packs (screenshot)
//   2. "Choose file…": another edition's pack, a pack for a newer game and a damaged pack are refused with the reason
//   3. the edition's Content and Optimization packs are checked and kept; Restart now; both in use; packFile() reads a
//      listed file and gives null for an unlisted one; the Content pack's cities reach the older loader (travel offered)
//   4. Remove: after a restart the game is as without the packs (screenshots before and after)
//
//   node web/build.mjs --light && node web/build.mjs --packs --edition light
//   NH_HTML=web/dist/SBS-SandboxSimulator-Light.html timeout 900 node web/test/packs.mjs [--shots <folder>]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(here);
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(WEB, 'dist', 'SBS-SandboxSimulator-Light.html'));
const shots = path.resolve(arg('shots', path.join(WEB, 'dist', 'shots')));
fs.mkdirSync(shots, { recursive: true });
const ed = /Mini/.test(path.basename(html)) ? 'mini' : 'light', other = ed === 'mini' ? 'light' : 'mini';
const { writePack } = await import('../tools/packs/packio.mjs');
const { buildPacks } = await import('../tools/packs/build_packs.mjs');
const { packFileName, PACK } = await import('../src/assets/pack_format.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-ui-'));
const made = await buildPacks({ edition: ed, kinds: ['content', 'hd', 'opt'], outDir: path.join(tmp, ed), build: 'test', log: () => {} });
const content = made.find((x) => x.kind === 'content').file, opt = made.find((x) => x.kind === 'opt').file, hdp = made.find((x) => x.kind === 'hd').file;
// a Round 24-30 Content pack (the older format), for "older packs still load"
const oldPack = path.join(tmp, 'SBS-Content-Pack.sbscontent');
(await import('../tools/lookpack.mjs')).writeContentPack(oldPack, { parts: ['cities'] });
const wrongEd = path.join(tmp, packFileName('opt', other));
writePack(wrongEd, { kind: 'opt', edition: other, build: 'test' }, [{ path: 'opt/a.json', bytes: Buffer.from('{}') }]);
const newer = path.join(tmp, 'newer.sbspk');
{   // the same pack, marked as made for the next round of the game (header re-written with its hash: only the round differs)
    const crypto = await import('node:crypto');
    const b = fs.readFileSync(opt), n = b.readUInt32LE(8), h = JSON.parse(b.subarray(12, 12 + n).toString());
    h.game = PACK.GAME + 1;
    const hb = Buffer.from(JSON.stringify(h)), head = Buffer.alloc(12);
    head.write(PACK.MAGIC, 0, 'latin1'); head.writeUInt32LE(hb.length, 8);
    fs.writeFileSync(newer, Buffer.concat([head, hb, b.subarray(12 + n)]));
    void crypto;
}
const bad = path.join(tmp, 'damaged.sbspk');
{ const b = fs.readFileSync(content); b[b.length - 5000] ^= 0x44; fs.writeFileSync(bad, b); }

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
page.setDefaultNavigationTimeout(600000);
const errors = [], problems = [];
page.on('pageerror', (e) => errors.push(e.message));
const ok = (cond, what) => { console.log(`[packs] ${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
const fatal = () => page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? '' : document.getElementById('fatal').innerText.slice(0, 300)));
const text = (kind) => page.evaluate((k) => (document.getElementById(`pack-${k}-status`) || {}).textContent || '', kind);
const note = () => page.evaluate(() => (document.getElementById('packs-msg') || {}).textContent || '');
const state = () => page.evaluate(() => { const P = window.__NH_PACKS, C = window.__NH_CONTENTPACK; return { started: P.started, edition: P.edition, kinds: Object.fromEntries(Object.entries(P.kinds).map(([k, v]) => [k, { on: !!v.on, problem: v.problem || '' }])), cities: C ? C.cities.length : -1, cp: C ? C.on : false, fromPack: C ? !!C.fromPack : false, travel: window.__NH.cities ? window.__NH.cities.on : null }; });
async function openPacks() {
    await page.evaluate(() => { const g = window.__NH; g.ui.push('settings'); g.ui.settingsTab('Packs'); });
    await page.waitForSelector('#packsrow', { state: 'visible', timeout: 30000 });
    await page.waitForTimeout(300);
}
async function choose(file) {
    const n0 = await page.evaluate(() => Number(document.getElementById('packsrow').dataset.n || 0));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), page.evaluate(() => document.getElementById('packs-choose').click())]);
    await chooser.setFiles(file);
    await page.waitForFunction((k) => Number((document.getElementById('packsrow') || {}).dataset.n || 0) > k, n0, { timeout: 300000, polling: 200 });
    return note();
}
async function restart() {
    const nav = page.waitForNavigation({ timeout: 600000 });
    await page.evaluate(() => document.getElementById('packs-restart').click());
    await nav;
    await title();
}

try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await title();
    const s0 = await state();
    ok(!await fatal() && s0.started && s0.edition === ed && Object.values(s0.kinds).every((k) => !k.on && !k.problem), `the ${ed} game starts with no pack: nothing in use, no problem (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    ok(await page.evaluate(() => !window.__NH_PACKS.hasPack('content')) && await page.evaluate(async () => (await window.__NH_PACKS.packFile('content', 'city/chicago.bin.gz')) === null), 'without packs: hasPack() false, packFile() null');
    await openPacks();
    const t = await Promise.all(['content', 'hd', 'opt', 'mp'].map(text));
    ok(t.every((x) => /Not installed/.test(x)) && /Content pack: more places/.test(t[0]) && /HD pack/.test(t[1]) && /Optimization pack/.test(t[2]) && /Multiplayer pack/.test(t[3]), `Settings > Packs lists the four packs in plain words ("${t[2].slice(0, 120)}")`);
    await page.screenshot({ path: path.join(shots, `r31-packs-${ed}-none.png`) });
    let m = await choose(wrongEd);
    ok(/Refused, nothing changed: .*for the (Light|Mini) edition; this is the (Light|Mini) edition/.test(m), `another edition's pack: "${m.slice(0, 150)}"`);
    m = await choose(newer);
    ok(/Refused, nothing changed: .*newer version of the game .*update the game first/.test(m), `a pack for a newer game: "${m.slice(0, 150)}"`);
    m = await choose(bad);
    ok(/Refused, nothing changed: .*damaged or altered/.test(m), `a damaged pack: "${m.slice(0, 150)}"`);
    const t1 = Date.now();
    m = await choose(content);
    ok(/Content pack installed/.test(m) && /Installed \(.*used from the next start/.test(await text('content')), `the Content pack is checked and kept in ${((Date.now() - t1) / 1000).toFixed(1)} s ("${m}")`);
    m = await choose(opt);
    ok(/Optimization pack installed/.test(m), 'the Optimization pack is checked and kept');
    m = await choose(hdp);
    ok(/HD pack installed/.test(m), 'the HD pack (the older Look pack\'s data) is checked and kept');
    await page.screenshot({ path: path.join(shots, `r31-packs-${ed}-chosen.png`) });
    const t2 = Date.now();
    await restart();
    const s1 = await state();
    const lp = await page.evaluate(() => ({ on: window.__NH_LOOKPACK.on, fromPack: !!window.__NH_LOOKPACK.fromPack, problem: window.__NH_LOOKPACK.problem, files: window.__NH_LOOKPACK.files, hl: window.__NH_HDLOOK ? { on: window.__NH_HDLOOK.on, sets: window.__NH_HDLOOK.sets, sky: window.__NH_HDLOOK.sky, problem: window.__NH_HDLOOK.problem } : null }));
    // (with the HD originals at build time the pack is the Round 31 'sbs-hd-look' kind, read by assets/hdlook.js; without them
    // it carries the older Look pack's data, read by the older Look loader)
    // (Mini: the pack's pictures are used only with the Modern look and its surfaces on, chosen by the player: the default
    // Classic look keeps Mini's frame time. So on Mini, turn those on, start again, and check the pictures are then in use.)
    if (ed === 'mini' && lp.hl && !lp.hl.on && !lp.hl.problem) {
        await page.evaluate(() => { localStorage.setItem('sbs.mini.look', 'modern'); localStorage.setItem('sbs.mini.surf', 'on'); });
        await page.reload({ timeout: 600000 }); await title();
        lp.hl = await page.evaluate(() => ({ on: window.__NH_HDLOOK.on, sets: window.__NH_HDLOOK.sets, sky: window.__NH_HDLOOK.sky, problem: window.__NH_HDLOOK.problem }));
        console.log('[packs] (Mini: Classic look leaves the HD pictures unused, as designed; checked with the Modern look and surfaces on)');
        await page.evaluate(() => { localStorage.removeItem('sbs.mini.look'); localStorage.removeItem('sbs.mini.surf'); });
    }
    if (lp.hl && lp.hl.on) ok(!lp.hl.problem && lp.hl.sets > 0, `the HD pack's Round 31 look is in use (${lp.hl.sets} texture sets, sky ${lp.hl.sky ? 'yes' : 'no'})`);
    else ok(lp.on && lp.fromPack && !lp.problem && lp.files > 0, `the HD pack's look data reaches the older Look loader (${lp.files} files)${lp.hl && lp.hl.problem ? ` (HD look: ${lp.hl.problem})` : ''}`);
    // (the motion capture: in the Content pack on Light, in the HD pack on Mini; game/mocappack.js reads content, then hd)
    let mp = null;
    for (let k = 0; k < 40; k++) { mp = await page.evaluate(() => (window.__NH_MPACK ? { on: window.__NH_MPACK.on, tried: window.__NH_MPACK.tried, clips: window.__NH_MPACK.clips, cycles: window.__NH_MPACK.cycles, error: window.__NH_MPACK.error } : null)); if (mp && mp.tried && (mp.on || mp.error)) break; await new Promise((r) => setTimeout(r, 500)); }
    // (round 32) Light's Content pack carries the most-seen cars (tools/packs/content.mjs LIGHT_CARS), read by assets/carpack.js
    if (ed === 'light') {
        const { LIGHT_CARS } = await import('../tools/packs/content.mjs');
        let cp = null;
        for (let k = 0; k < 40; k++) { cp = await page.evaluate(() => (window.__NH_CARPACK ? { ...window.__NH_CARPACK } : null)); if (cp && cp.cars) break; await new Promise((r) => setTimeout(r, 500)); }
        ok(cp && cp.on && cp.cars === LIGHT_CARS.length && !cp.refused, `the Content pack's ${LIGHT_CARS.length} cars are in the game (${cp ? `${cp.cars} read, ${cp.refused} refused, ${cp.ms} ms` : 'not loaded'})`);
    }
    ok(mp && mp.on && mp.clips > 0, `the motion capture is read from the packs (${mp ? `${mp.clips} clips, ${mp.cycles} walk cycles${mp.error ? `, ${mp.error}` : ''}` : 'not loaded'})`);
    ok(!await fatal() && s1.kinds.content.on && s1.kinds.opt.on && s1.kinds.hd.on && !s1.kinds.mp.on, `after Restart now: the Content, HD and Optimization packs in use (${((Date.now() - t2) / 1000).toFixed(0)} s to the title screen)`);
    const r = await page.evaluate(async () => {
        const P = window.__NH_PACKS;
        // (integration: the real Optimization collector, sbs-r31-optimize, puts Miami's far-skyline table first)
        const a = await P.packFile('opt', 'sky/miami.bin'), b = await P.packFile('opt', 'opt/nothing.json'), c = await P.packFile('mp', 'mp/quick-messages.json');
        return { a: a ? a.byteLength : -1, b, c, has: [P.hasPack('content'), P.hasPack('opt'), P.hasPack('mp')] };
    });
    ok(r.a > 0 && r.b === null && r.c === null && r.has.join() === 'true,true,false', `packFile() reads a listed file (sky/miami.bin, ${r.a} bytes), null for an unlisted file and a pack not installed; hasPack ${r.has.join(',')}`);
    ok(s1.cp && s1.fromPack && s1.cities === 9 && s1.travel, `the Content pack's nine cities reach the game through the older loader: travel offered (${s1.cities} cities)`);
    await openPacks();
    const tc = await text('content');
    ok(/Installed and in use: .*MB, \d+ files, made for round 31 \(build test\), from this browser/.test(tc), `Settings shows size, files, version and build ("${tc.slice(0, 160)}")`);
    await page.screenshot({ path: path.join(shots, `r31-packs-${ed}-installed.png`) });
    await page.evaluate(() => document.getElementById('pack-content-remove').click());
    await page.waitForFunction(() => /removed/.test(document.getElementById('packs-msg').textContent), null, { timeout: 60000 });
    await page.evaluate(() => document.getElementById('pack-opt-remove').click());
    await page.waitForFunction(() => /Optimization pack removed/.test(document.getElementById('packs-msg').textContent), null, { timeout: 60000 });
    await page.evaluate(() => document.getElementById('pack-hd-remove').click());
    await page.waitForFunction(() => /HD pack removed/.test(document.getElementById('packs-msg').textContent), null, { timeout: 60000 });
    await restart();
    const s2 = await state();
    ok(!await fatal() && Object.values(s2.kinds).every((k) => !k.on) && !s2.cp && !s2.travel, 'after Remove and a restart: no pack in use, no travel, as before');
    // an older Round 24-30 pack, chosen in the same screen: handed to the older loader and in use after a restart
    await openPacks();
    m = await choose(oldPack);
    ok(/Older pack installed/.test(m), `an older Content pack (.sbscontent) is accepted by the same Choose file ("${m}")`);
    await restart();
    const s3 = await state();
    ok(!await fatal() && s3.cp && !s3.fromPack && s3.cities === 9 && s3.travel, `the older pack loads as before (9 cities, travel offered, read by the older loader)`);
} catch (e) { ok(false, `the test itself: ${String(e.message).split('\n')[0]}`); }
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (errors.length) ok(false, `page errors: ${errors.slice(0, 3).join(' | ')}`);
console.log(problems.length ? `[packs] FAILED (${problems.length})` : '[packs] passed');
process.exit(problems.length ? 1 : 0);
