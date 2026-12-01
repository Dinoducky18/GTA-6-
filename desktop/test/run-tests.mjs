// Automated tests of the packaged app on Linux (headless, under xvfb-run). Each step starts
// the real packaged app with SBS_TEST=1 and one SBS_TEST_STEP, reads its one result line and
// its exit code. All steps share one fresh profile folder (HOME), so saves made in one run
// must still be there in the next: that is the "saves survive a restart" test.
//
//   node desktop/build-app.mjs --platform linux --test-hooks --no-zip
//   node desktop/test/run-tests.mjs [--app <path to the Linux binary>] [--skip-full]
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
const hasFull = !argv.includes('--skip-full') && (() => {
    // Is the Full edition inside app.asar? (the launcher greys it out otherwise)
    const r = spawnSync(process.execPath, ['-e', `const a=require(${JSON.stringify(path.join(DESKTOP, 'node_modules', '@electron', 'asar'))});console.log(a.listPackage(${JSON.stringify(path.join(gameDir, 'app.asar'))}).join('\\n'))`], { encoding: 'utf8' });
    return /[\\/]game[\\/]full\.html/.test(r.stdout || '');
})();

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

step('protocol');
step('launcher');
const jit = step('jit');
const jitless = step('jit', {}, ['--js-flags=--jitless']);
const tokens = {};
const eds = ['mini', 'light', ...(hasFull ? ['full'] : [])];
for (const ed of eds) {
    tokens[ed] = token(ed);
    step(`start:${ed}`, { SBS_TEST_TOKEN: tokens[ed], SBS_TEST_AUTO: ed === 'light' ? '1' : '0', SBS_TEST_PLAY: ed === 'mini' ? '1' : '0' });
}
// The launcher remembered the last edition started (and the "start straight into it" tick)?
const p1 = prefs();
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
setPrefs({ autoStart: true, edition: 'light' });
step('autostart:light');
setPrefs({ autoStart: false });
// The music embeds (needs the network). In a container whose HTTPS goes through an inspecting
// proxy, its CA (SBS_TEST_CA, a PEM bundle) is trusted in this test profile only.
if (!argv.includes('--offline')) {
    const ca = process.env.SBS_TEST_CA || '/root/.ccr/ca-bundle.crt';
    if (fs.existsSync(ca)) trustCa(ca);
    step('embed:mini');
}

const summary = {
    when: new Date().toISOString(),
    app: APP,
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    jitLoopMs: jit.result && jit.result.loopMs,
    jitlessLoopMs: jitless.result && jitless.result.loopMs,
    startup: Object.fromEntries(results.filter((r) => r.result && r.result.titleMs).map((r) => [r.result.edition, { launcherMs: r.result.launcherMs, playToTitleMs: r.result.titleMs, renderer: r.result.info && r.result.info.renderer }])),
    results,
};
fs.writeFileSync(path.join(OUTDIR, 'test-results.json'), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.failed} failed. JIT loop ${summary.jitLoopMs} ms vs without JIT ${summary.jitlessLoopMs} ms.`);
console.log('startup:', JSON.stringify(summary.startup));
fs.rmSync(HOME, { recursive: true, force: true });
process.exit(summary.failed ? 1 : 0);
