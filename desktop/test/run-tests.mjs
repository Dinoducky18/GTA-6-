// Automated tests of the packaged app on Linux (headless, under xvfb-run). Each step starts
// the real packaged app with SBS_TEST=1 and one SBS_TEST_STEP, reads its one result line and
// its exit code. All steps share one fresh profile folder (HOME), so saves made in one run
// must still be there in the next: that is the "saves survive a restart" test.
//
//   node desktop/build-app.mjs --platform linux --test-hooks --no-zip
//   node desktop/test/run-tests.mjs [--app <path to the Linux binary>] [--skip-full] [--only-hdpack]
//   node desktop/test/run-tests.mjs --r22     only the round 22 steps (support report, older editions' saves)
//
// Writes desktop/out/test-results.json and prints a table. Runs Chromium with --no-sandbox
// only because test containers run as root (the Chromium sandbox refuses root); the Windows
// app runs with its sandbox.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DESKTOP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const APP = opt('--app', path.join(DESKTOP, 'out', 'SBS-Sandbox-Simulator-linux-x64', 'SBS-Sandbox-Simulator'));
const OUTDIR = opt('--out', path.join(DESKTOP, 'out', 'test'));
if (!fs.existsSync(APP)) { console.error(`no app at ${APP}: run node desktop/build-app.mjs --platform linux --test-hooks --no-zip`); process.exit(2); }
fs.rmSync(OUTDIR, { recursive: true, force: true });
fs.mkdirSync(path.join(OUTDIR, 'shots'), { recursive: true });
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-desktop-home-'));
const PREFS = path.join(HOME, '.config', 'SBS - Sandbox Simulator', 'sbs-desktop.json');
const gameDir = path.join(path.dirname(APP), 'resources');
const asar = await import('@electron/asar');
// Is the HD edition in the build (its page in app.asar, its assets in resources/hd-assets)?
const hasHd = !argv.includes('--skip-hd') && fs.existsSync(path.join(gameDir, 'hd-assets')) && asar.listPackage(path.join(gameDir, 'app.asar'), { isPack: false }).some((f) => /[\\/]game[\\/]hd\.html$/.test(f));
// Is the Full edition inside app.asar? (the launcher greys it out otherwise)
const hasFull = !argv.includes('--skip-full') && asar.listPackage(path.join(gameDir, 'app.asar'), { isPack: false }).some((f) => /[\\/]game[\\/]full\.html$/.test(f));

const results = [];
function step(name, env = {}, extraArgs = [], timeoutS = 900) {
    const t = Date.now();
    const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', APP, '--no-sandbox', ...extraArgs], {
        env: { ...process.env, HOME, SBS_TEST: '1', SBS_TEST_STEP: name, SBS_TEST_OUT: path.join(OUTDIR, 'shots'), ...env },
        encoding: 'utf8', timeout: timeoutS * 1000, maxBuffer: 64 * 1024 * 1024,
    });
    const out = (r.stdout || '') + (r.stderr || '');
    fs.appendFileSync(path.join(OUTDIR, 'log.txt'), `\n===== ${name} ${JSON.stringify(env)} ${extraArgs.join(' ')}\n${out}`);
    const line = out.split('\n').find((l) => l.startsWith('SBS_TEST_RESULT '));
    let res = null;
    try { res = line ? JSON.parse(line.slice(16)) : null; } catch (e) { res = null; }
    const row = { step: name + (extraArgs.length ? ' ' + extraArgs.join(' ') : ''), exit: r.status, ok: !!(res && res.ok) && r.status === 0, seconds: +((Date.now() - t) / 1000).toFixed(1), result: res, events: out.split('\n').filter((l) => /^SBS_TEST (blocked|will-navigate|window-open|protocol 404|console|request|render-process-gone)/.test(l)).slice(0, 40) };
    results.push(row);
    console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.step}  exit=${r.status}  ${row.seconds}s`);
    if (!row.ok) console.log('      ' + JSON.stringify(res).slice(0, 600));
    return row;
}
function trustCa(file) {
    const db = path.join(HOME, '.pki', 'nssdb');
    fs.mkdirSync(db, { recursive: true });
    spawnSync('certutil', ['-N', '-d', 'sql:' + db, '--empty-password']);
    const pems = fs.readFileSync(file, 'utf8').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
    pems.forEach((pem, i) => spawnSync('certutil', ['-A', '-d', 'sql:' + db, '-n', 'test-ca-' + i, '-t', 'C,,'], { input: pem }));
}
const prefs = () => { try { return JSON.parse(fs.readFileSync(PREFS, 'utf8')); } catch (e) { return null; } };
const setPrefs = (p) => { fs.mkdirSync(path.dirname(PREFS), { recursive: true }); fs.writeFileSync(PREFS, JSON.stringify({ ...(prefs() || {}), ...p })); };
const token = (ed) => `${ed}-${crypto.randomBytes(6).toString('hex')}`;

function round22() {
    // Round 22: the support report as a file, through the app's one checked call; the same text on the clipboard.
    if (!argv.includes('--no-report')) step('report:mini');
    // Round 22: saves of the app's older editions brought over to the HD game. Saved games are put into the Full and Light
    // editions' own storage (app://full, app://light) in one run of the app; the next run starts the edition that stands for
    // the HD game, is offered the newest of them, accepts, and finds it in its own storage and still in the old one. The HD
    // edition itself is used when it is in the build; otherwise (its asset pack is not built here) the Mini edition stands in.
    if (!argv.includes('--no-oldsaves')) {
        const stand = hasHd ? 'hd' : 'mini';
        const save = (money, savedAt, place) => JSON.stringify({ version: 1, savedAt, money, hour: 12, playTime: 754, summary: { who: 'Player', place, money, playTime: 754 } });
        const marks = {
            full: { 'sbs.save.v1': save(424242, Date.now() + 120000, 'Downtown'), 'sbs.save.v1.newyork': save(31337, Date.now() - 3600000, 'Midtown') },
            // (slot 2 is damaged, slot 3 is of a version the game does not know: neither may be listed or handed over)
            light: { 'sbs.save.v1.slot1': save(777, Date.now() - 86400000, 'Little Havana'), 'sbs.save.v1.slot2': '{"version":1,"money":', 'sbs.save.v1.slot3': JSON.stringify({ version: 3, money: 1, savedAt: Date.now() }) },
        };
        // (round 23: in a profile of their own: in the whole suite an earlier step had started the HD game before any old save
        // existed, so it had already noted "nothing to bring over" and the offer was never made)
        const H2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-desktop-oldsaves-'));
        step('oldsaves-write', { HOME: H2, SBS_TEST_OLD: JSON.stringify(marks) });
        step(`oldsaves:${stand}`, { HOME: H2, SBS_TEST_OLD: JSON.stringify(marks), SBS_TEST_OLDSAVES_TARGET: stand, SBS_TEST_OLDSAVES_OLD: 'full,light', SBS_TEST_TIMEOUT: '1500000' }, [], 1600);
        fs.rmSync(H2, { recursive: true, force: true });
    }
}
// --r22: only the round 22 steps (the support report, the older editions' saves), in a fresh profile
if (argv.includes('--r22')) {
    round22();
    fs.writeFileSync(path.join(OUTDIR, 'test-results.json'), JSON.stringify({ when: new Date().toISOString(), app: APP, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results }, null, 2));
    console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed.`);
    fs.rmSync(HOME, { recursive: true, force: true });
    process.exit(results.every((r) => r.ok) ? 0 : 1);
}

if (argv.includes('--timing')) {
    // First, second and third start of each edition, each edition in its own fresh profile:
    // shows what the shader and code caches save.
    const timing = {};
    for (const ed of ['mini', 'light', ...(hasFull ? ['full'] : [])]) {
        const h = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-timing-'));
        timing[ed] = [];
        for (let i = 0; i < 3; i++) {
            const r = step(`start:${ed}`, { HOME: h });
            timing[ed].push(r.result && r.result.titleMs);
        }
        const du = spawnSync('du', ['-sb', path.join(h, '.config', 'SBS - Sandbox Simulator', 'Code Cache'), path.join(h, '.config', 'SBS - Sandbox Simulator', 'GPUCache')], { encoding: 'utf8' }).stdout;
        timing[ed + '_caches'] = du.trim().split('\n').map((l) => l.split('\t')[0] + ' ' + path.basename(l.split('\t')[1] || ''));
        fs.rmSync(h, { recursive: true, force: true });
    }
    fs.writeFileSync(path.join(OUTDIR, 'timing.json'), JSON.stringify(timing, null, 2));
    console.log(JSON.stringify(timing));
    process.exit(0);
}

// --measure: only the report's figures: Full at High and HD at High and HD, each with a 3-minute drive
if (argv.includes('--measure')) {
    const runs = opt('--runs', 'full:high,hd:high,hd:hd').split(',');
    for (const r of runs) { const h = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-measure-')); step(`measure:${r}:${opt('--drive', '180')}`, { HOME: h, SBS_TEST_TIMEOUT: '3000000' }, [], 3300); fs.rmSync(h, { recursive: true, force: true }); }
    fs.writeFileSync(path.join(OUTDIR, 'measure.json'), JSON.stringify(results, null, 2));
    process.exit(results.every((r) => r.ok) ? 0 : 1);
}

const onlyHdPack = argv.includes('--only-hdpack');        // (round 22: just the HD texture pack step)
if (!onlyHdPack) {
step('protocol');
step('launcher');
// The HD edition: listed first with its hint, reaches the title, and at High its pack streams in within its budget
// (a 60-second self-drive, then four places of different kinds)
if (hasHd) step('measure:hd:high:60', { SBS_TEST_TIMEOUT: '3000000' }, [], 3300);
// (round 20: AI texture enhancement: WebNN in the app, the app-data cache and its checks)
if (hasFull && !argv.includes('--skip-ai')) step('ai:full', { SBS_TEST_TIMEOUT: '3600000' }, [], 3700);
}
// (round 22: the optional HD texture pack: three small packs made here, a good one, one with a changed byte and one
// with a path trick, handed to the app one after the other in place of the file dialog. web/test/hdpack.test.mjs
// tests the same checks without the app, and many more bad packs)
if (hasHd && !argv.includes('--skip-hdpack')) {
    const { writeHdPack } = await import('../../web/tools/hdpack.mjs');
    const dir = path.join(OUTDIR, 'hdpack');
    fs.mkdirSync(dir, { recursive: true });
    const KTX2 = Buffer.from([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]);
    const blob = (n, k) => { const b = Buffer.alloc(n, k); KTX2.copy(b); return b; };
    // (uses the game has no surface for: the pack is found and listed, and nothing of it is drawn)
    const sets = [{ id: 'test_set_a', use: 'testUseA', cls: 'x', col: 2048, nor: 2048, ar: 0 }, { id: 'test_set_b', use: 'testUseB', cls: 'x', col: 2048, nor: 0, ar: 0 }];
    for (const [i, n] of ['test_set_a_col', 'test_set_a_nor', 'test_set_b_col'].entries()) fs.writeFileSync(path.join(dir, `${n}.ktx2`), blob(5000 + i * 700, 65 + i));
    const good = path.join(dir, 'good.sbshdpack');
    const w = writeHdPack(good, sets, (id, k) => path.join(dir, `${id}_${k}.ktx2`));
    const bytes = fs.readFileSync(good), hlen = bytes.readUInt32LE(8);
    const header = JSON.parse(bytes.subarray(12, 12 + hlen).toString('utf8'));
    fs.writeFileSync(path.join(dir, 'good.json'), JSON.stringify({ id: w.id, sets: w.sets, bytes: w.bytes, files: header.index.files }));
    const t = Buffer.from(bytes); t[12 + hlen + 3000] ^= 1;
    fs.writeFileSync(path.join(dir, 'tampered.sbshdpack'), t);
    // a pack whose index hash is right and whose one file would land two folders up
    const ev = blob(4000, 90), index = { sets: 1, bytes: ev.length, textures: [{ id: 'evil', use: 'testUseA', cls: 'x', col: 2048, nor: 0, ar: 0 }], files: [{ path: 'tex/../../evil_col.ktx2', bytes: ev.length, sha256: crypto.createHash('sha256').update(ev).digest('hex') }] };
    const ih = crypto.createHash('sha256').update(Buffer.from(JSON.stringify(index))).digest('hex');
    const eh = Buffer.from(JSON.stringify({ format: 'sbs-hd-pack', version: 1, id: ih.slice(0, 16), indexHash: ih, index })), head = Buffer.alloc(12);
    head.write('SBSHDPK1', 0, 'latin1'); head.writeUInt32LE(eh.length, 8);
    fs.writeFileSync(path.join(dir, 'traversal.sbshdpack'), Buffer.concat([head, eh, ev]));
    step('hdpack:hd', { SBS_TEST_HDPACK: path.join(dir, 'pick.sbshdpack'), SBS_TEST_HDPACK_DIR: dir, SBS_TEST_TIMEOUT: '2400000' }, [], 2500);
}
if (onlyHdPack) {
    fs.writeFileSync(path.join(OUTDIR, 'test-results.json'), JSON.stringify({ results }, null, 2));
    console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed.`);
    fs.rmSync(HOME, { recursive: true, force: true });
    process.exit(results.length && results.every((r) => r.ok) ? 0 : 1);
}
const jit = step('jit');
const jitless = step('jit', {}, ['--js-flags=--jitless']);
const tokens = {};
const eds = ['mini', 'light', ...(hasFull ? ['full'] : [])];
for (const ed of eds) {
    tokens[ed] = token(ed);
    step(`start:${ed}`, { SBS_TEST_TOKEN: tokens[ed], SBS_TEST_AUTO: ed === 'light' ? '1' : '0', SBS_TEST_PLAY: ed === 'mini' ? '1' : '0', SBS_TEST_FRAMES: '1' });
    const r = results[results.length - 1];
    const pf = r.result && r.result.info && r.result.info.perf;
    results.push({ step: `while playing ${ed}: display kept awake, priority raised`, exit: r.exit, ok: !!pf && pf.sleepBlocker === true && pf.boosted.length > 0 && (process.getuid && process.getuid() !== 0 ? true : pf.rendererPriority < 0), seconds: 0, result: pf });
}
// The launcher remembered the last edition started (and the "start straight into it" tick)?
// (round 23: read before the background step, which starts Mini and so becomes the last edition started itself: this check
// failed on every run since round 20 for that reason alone)
const p1 = prefs();
// Round 20: in the background (the window hidden): no frames, priority lowered, back to play when shown again
if (!argv.includes('--no-background')) step('background:mini', { SBS_TEST_BG_S: '26' });
results.push({ step: 'prefs file after starting', exit: 0, ok: !!p1 && p1.edition === eds[eds.length - 1] && p1.autoStart === (eds[eds.length - 1] === 'light'), seconds: 0, result: p1 });
setPrefs({ autoStart: false });
// After a restart: every edition finds its own marker, and only its own.
const chk = step('check', { SBS_TEST_EXPECT: JSON.stringify(tokens) });
// The game's own autosave (made when the app was closed during play, in Mini) is still there, in Mini only.
const g = chk.result && chk.result.got;
results.push({ step: 'game autosave survives a restart (Mini)', exit: chk.exit, ok: !!g && g.mini && g.mini.gameSave === true && (!g.light || g.light.gameSave === false), seconds: 0, result: g && Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.gameSave])) });
step('nav:mini');
step('bounds-set');
step('bounds-check');
step('fullscreen');
// Garbage-collection stutter with the larger young generation, and without the app's js-flags.
const gcOn = step('gc');
const gcOff = step('gc', { SBS_NO_JSFLAGS: '1' });
// Frame times in Mini without the app's js-flags (compare with start:mini above).
const noFlags = step('start:mini', { SBS_NO_JSFLAGS: '1', SBS_TEST_FRAMES: '1' });
results[results.length - 1].step = 'start:mini without js-flags (comparison)';
// Performance section: toggles saved; "Unlimited" and "Reset shader cache" take effect at the next start.
step('perfui');
const sw = step('switches');
results.push({ step: 'after restart: unlimited frame rate on, caches cleared', exit: sw.exit, ok: !!sw.result && sw.result.state.switches.includes('disable-gpu-vsync') && sw.result.state.switches.includes('disable-frame-rate-limit') && sw.result.perf.resetCaches === false, seconds: 0, result: sw.result && { switches: sw.result.state.switches, cacheBytes: sw.result.state.cacheBytes } });
setPrefs({ perf: { ...(prefs().perf || {}), unlimitedFps: false } });
setPrefs({ autoStart: true, edition: 'light' });
step('autostart:light');
setPrefs({ autoStart: false });
round22();
// The music embeds (needs the network). In a container whose HTTPS goes through an inspecting
// proxy, its CA (SBS_TEST_CA, a PEM bundle) is trusted in this test profile only.
if (!argv.includes('--offline')) {
    const ca = process.env.SBS_TEST_CA || '/root/.ccr/ca-bundle.crt';
    if (fs.existsSync(ca)) trustCa(ca);
    step('embed:mini');
    const mu = step('musicapi:mini');
    // (round 23) a build made with --no-spotify-eval keeps 'unsafe-eval' out of the game page, which the Spotify player needs: there
    // the step passes when the other two players are ready and the only problems are Spotify's (said in the row)
    let spotifyEval = true;
    try { spotifyEval = JSON.parse(asar.extractFile(path.join(gameDir, 'app.asar'), 'game/csp.json').toString('utf8')).spotifyEval !== false; } catch (e) { spotifyEval = true; }
    if (!spotifyEval && !mu.ok && mu.result && mu.result.apis) {
        const A = mu.result.apis, other = (mu.result.problems || []).filter((p) => !/spotify/i.test(String(p)));
        if (A.yt === 'ready' && A.sc === 'ready' && !other.length) { mu.ok = true; mu.step += ' (Spotify not expected: built with --no-spotify-eval)'; }
    }
}

const summary = {
    when: new Date().toISOString(),
    app: APP,
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    jitLoopMs: jit.result && jit.result.loopMs,
    jitlessLoopMs: jitless.result && jitless.result.loopMs,
    gcWithFlags: gcOn.result && gcOn.result.gc,
    gcWithoutFlags: gcOff.result && gcOff.result.gc,
    framesMiniWithoutFlags: noFlags.result && noFlags.result.info && noFlags.result.info.frames,
    startup: Object.fromEntries(results.filter((r) => r.result && r.result.titleMs).map((r) => [r.result.edition, { launcherMs: r.result.launcherMs, playToTitleMs: r.result.titleMs, heapLimitMb: r.result.info && r.result.info.heapLimitMb, frames: r.result.info && r.result.info.frames, renderer: r.result.info && r.result.info.renderer }])),
    results,
};
fs.writeFileSync(path.join(OUTDIR, 'test-results.json'), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.failed} failed. JIT loop ${summary.jitLoopMs} ms vs without JIT ${summary.jitlessLoopMs} ms.`);
console.log('startup:', JSON.stringify(summary.startup));
fs.rmSync(HOME, { recursive: true, force: true });
process.exit(summary.failed ? 1 : 0);
