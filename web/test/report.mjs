// The report for support (Settings, Support): one click copies a text with everything support needs and nothing
// personal. Lite build, opened from a file:
//
//   node web/build.mjs --lite && node web/test/report.mjs
//
// The page is given a warning (three times), an error that carries a Windows path and a file:// address with a
// user's name in them, a page error, an unhandled rejection and a refused shader; settings that hold a pasted
// music link and a name; and a game with a telling amount of money, saved. Then: the title screen, a game, five
// seconds of play, the pause menu, Settings, Support, "Copy a report for support". The copied text (read back from
// the clipboard, which the test's browser allows) must have every section, the warnings and errors, and none of
// the personal things. Then the two fallbacks (the older copy command; a box to select from) and the file.
// Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }

const MONEY = 87654321;
const USER = 'Marta Lopez';
const problems = [];
const need = (cond, what) => { if (!cond) problems.push(what); return !!cond; };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
try { await context.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) { console.log(`[report] clipboard permissions not granted: ${String(e.message).split('\n')[0]}`); }
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
let text = '', how = '';
try {
    const t0 = Date.now();
    // settings with things in them that must never be shown: a pasted link, a name
    await page.addInitScript(SEED, seedFor('low', { lastLink: 'https://open.spotify.com/playlist/SECRETPLAYLIST123', playerName: USER, weather: 'clear' }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
    need(await page.evaluate(() => window.__NH && window.__NH.state === 'title'), 'the title screen was not reached');
    console.log(`[report] title screen in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

    // what the log must catch
    await page.evaluate((user) => {
        for (let i = 0; i < 3; i++) console.warn('test warning: the texture budget is tight');
        console.error(`test error: could not read C:\\Users\\${user}\\AppData\\Local\\SBS\\cache.bin (opened from file:///home/${user.split(' ')[0].toLowerCase()}/games/SBS-SandboxSimulator.html)`);
        setTimeout(() => { throw new Error(`test page error in /home/${user.split(' ')[0].toLowerCase()}/games/extra.js`); }, 0);
        Promise.reject(new Error('test rejection: nobody caught this'));
        // a refused shader, as render/gllimits.js hears of one (the chip's own words stand in)
        const g = { getProgramInfoLog: () => 'test link error: too many samplers', getShaderInfoLog: () => '' };
        window.__NH.renderer.debug.onShaderError(g, {}, {}, {});
    }, USER);
    await page.waitForTimeout(600);

    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate((m) => { const g = window.__NH; g.money = m; g.save('auto', true); }, MONEY);
    await page.waitForTimeout(5000);
    const frames = await page.evaluate(() => window.__NH.report.ring.n);
    need(frames > 0, 'no frame of play reached the report\'s ring');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.click('#pausemenu button[data-act="settings"]', { force: true, timeout: 60000 });
    await page.click('#settingstabs button[data-tab="Support"]', { force: true, timeout: 60000 });
    need(await page.isVisible('#btn-report-copy'), 'Settings, Support has no "Copy a report for support" button');
    need((await page.textContent('#btn-report-copy')) === 'Copy a report for support', 'the button is not called "Copy a report for support"');

    // ---- 1: the click, and what is on the clipboard
    await page.evaluate(() => { window.__NH_AI_REPORT = undefined; });
    await page.click('#btn-report-copy', { force: true });
    await page.waitForFunction(() => document.getElementById('reportnote').textContent.length > 0, null, { timeout: 30000 });
    const note1 = await page.textContent('#reportnote');
    let clip = '';
    try { clip = await page.evaluate(() => navigator.clipboard.readText()); } catch (e) { clip = ''; }
    const boxed = await page.evaluate(() => document.getElementById('reportbox').value);
    if (/copied/i.test(note1) && clip) { text = clip; how = 'read back from the clipboard'; }
    else if (boxed) { text = boxed; how = 'read from the box (this browser refused both ways of copying)'; }
    else { text = await page.evaluate(() => window.__NH.report.text()); how = `NOT from the clipboard (note: "${note1}")`; need(false, `the click copied nothing that could be read back (note: "${note1}")`); }
    console.log(`[report] ${text.length} characters, ${text.split('\n').length} lines, ${how}`);

    // ---- every section
    const has = (re, what) => need(re.test(text), `missing: ${what}`);
    has(/^SBS - Sandbox Simulator: report for support, made \d{4}-\d\d-\d\d \d\d:\d\d/, 'the heading');
    for (const s of ['Game', 'Graphics chip and driver', 'Window and screen', 'Settings', 'Frame floor', 'Dynamic resolution', 'Frame times, last minute of play', 'AI textures', 'Warnings and errors', 'End of the report']) has(new RegExp(`^== ${s} ==$`, 'm'), `the section "${s}"`);
    has(/Version: \d{4}-\d\d-\d\d\.[0-9a-f]{8}\s+Edition: lite\s+City: Miami \(miami\)/, 'version (date and hash), edition and city');
    has(/State: paused/, 'the game\'s state');
    has(/Save slots in use: 1 of 4/, 'the number of save slots in use');
    has(/Renderer: .*SwiftShader/i, 'the graphics chip as the browser reports it');
    has(/Vendor: \S+/, 'the vendor');
    has(/WebGL version: WebGL 2\.0/, 'the WebGL version');
    has(/Shading language: WebGL GLSL ES 3\.00/, 'the shading language version');
    for (const l of ['MAX_TEXTURE_SIZE', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_COMBINED_TEXTURE_IMAGE_UNITS', 'MAX_VARYING_VECTORS', 'MAX_FRAGMENT_UNIFORM_VECTORS', 'MAX_VERTEX_UNIFORM_VECTORS', 'MAX_RENDERBUFFER_SIZE', 'MAX_DRAW_BUFFERS', 'MAX_SAMPLES']) has(new RegExp(`\\b${l} \\d+`), `the limit ${l}`);
    has(/Float targets: EXT_color_buffer_float (yes|no)/, 'the float-target extensions');
    has(/Compressed textures: WEBGL_compressed_texture_s3tc (yes|no).*EXT_texture_compression_bptc (yes|no).*WEBGL_compressed_texture_astc (yes|no)/, 'the compressed-texture extensions');
    has(/Timer query: EXT_disjoint_timer_query_webgl2 (yes|no)/, 'the timer-query extension');
    has(/Shaders refused by the chip: 1\n\s+test link error: too many samplers/, 'the refused shader in the graphics section');
    has(/Window: 1366 x 768\s+Canvas: \d+ x \d+/, 'the window and canvas size');
    has(/Device pixel ratio: 1\b/, 'the device pixel ratio');
    has(/Screen refresh as measured: \d+(\.\d)? Hz/, 'the screen\'s refresh as the game measured it');
    has(/quality=low/, 'the settings (quality)');
    has(/fpsCap=60/, 'the settings (frame rate)');
    has(/manual: \{.*"quality":true/, 'the settings (what was set by hand)');
    has(/== Frame floor ==\nMode: (gentle|strict|off)\s+Level: \d+ of \d+\s+Target: \d+/, 'the frame floor\'s mode, level and target');
    has(/Steps taken: /, 'the frame floor\'s steps');
    has(/== Dynamic resolution ==\nMode: \w+\s+On: (yes|no)/, 'dynamic resolution\'s state');
    const fm = /Frames: (\d+) over ([\d.]+) s of play/.exec(text);
    need(fm && Number(fm[1]) > 0, 'frame-time numbers of the last minute (frames)');
    has(/Average: [\d.]+ ms \(\d+ fps\)\s+Median: [\d.]+ ms/, 'average and median');
    has(/1 % low: [\d.]+ ms \(\d+ fps\)\s+0\.1 % low: [\d.]+ ms \(\d+ fps\)\s+Worst: [\d.]+ ms/, '1 % low, 0.1 % low and worst');
    has(/Frames over 33 ms: \d+\s+over 50 ms: \d+/, 'frames over 33 and 50 ms');
    has(/What took the time[^\n]*\n\s+Frames measured: \d+/, 'what core/perf.js says took the time');
    has(/== AI textures ==\n(Not in this edition\.|State: )/, 'the AI texture state');
    has(/warn x3 \(last at [\d.]+ s\): test warning: the texture budget is tight/, 'the warning, with its repeat count');
    has(/error: test error: could not read <path>\/cache\.bin \(opened from <path>\/SBS-SandboxSimulator\.html\)/, 'the error, with its paths cut down to the file names');
    has(/page error: Error: test page error in <path>\/extra\.js/, 'the page error');
    has(/unhandled rejection: Error: test rejection: nobody caught this/, 'the unhandled rejection');
    has(/error: A shader was refused by the graphics chip \(.*\): test link error: too many samplers/, 'the refused shader in the warnings and errors');
    has(/\[\s*[\d.]+ s\] /, 'a time since the start on the log lines');

    // ---- nothing personal
    const none = (re, what) => need(!re.test(text), `PERSONAL DATA in the report: ${what} (${(re.exec(text) || [''])[0].slice(0, 80)})`);
    none(/marta|lopez/i, 'the user\'s name');
    none(/file:\/\//i, 'a file:// address');
    none(/(^|[^A-Za-z])[A-Za-z]:[\\/]/m, 'a drive-letter path');
    none(/\/home\/|\/Users\/|\\Users\\/, 'a user folder');
    none(new RegExp(String(MONEY)), 'the money of the saved game');
    none(/87,654,321|87\.654\.321|87 654 321/, 'the money of the saved game, written out');
    none(/SECRETPLAYLIST|open\.spotify\.com\/playlist/, 'the pasted music link');
    need(!text.includes(path.dirname(html)), 'PERSONAL DATA in the report: the folder of the game file');
    need(!text.includes(os.homedir() + path.sep), 'PERSONAL DATA in the report: the home folder');
    has(/lastLink=\(left out\)/, 'the pasted link shown as left out');
    has(/playerName=\(left out\)/, 'the name shown as left out');

    // ---- 2: the AI's own report, when the game has one
    await page.evaluate(() => { window.__NH_AI_REPORT = () => 'AI test: 12 of 40 maps done on the NPU\nAI test: second line'; });
    const t2 = await page.evaluate(() => window.__NH.report.text());
    need(/== AI textures ==\nAI test: 12 of 40 maps done on the NPU\nAI test: second line/.test(t2), 'window.__NH_AI_REPORT() is not used when it is there');
    await page.evaluate(() => { window.__NH_AI_REPORT = () => { throw new Error('broken'); }; });
    need(/== AI textures ==\n(Not in this edition\.|State: )/.test(await page.evaluate(() => window.__NH.report.text())), 'a broken __NH_AI_REPORT breaks the report');

    // ---- 3: the clipboard refused: the older copy command
    const r3 = await page.evaluate(async () => {
        const real = navigator.clipboard.writeText.bind(navigator.clipboard);
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('refused')) });
        let used = 0;
        const exec = document.execCommand.bind(document);
        document.execCommand = (c) => { used++; return exec(c); };
        const r = await window.__NH.report.copy();
        document.execCommand = exec;
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: real });
        return { r, used, note: document.getElementById('reportnote').textContent, left: document.querySelectorAll('textarea[aria-hidden="true"]').length };
    });
    need(r3.used === 1, 'with the clipboard refused the older copy command was not tried');
    need(r3.r === 'copied' || r3.r === 'shown', `the fallback answered "${r3.r}"`);
    need(r3.left === 0, 'the hidden box of the fallback was left in the page');
    console.log(`[report] clipboard refused: the older copy command was tried and answered "${r3.r}"`);

    // ---- 4: both refused: the text in a box to select
    const r4 = await page.evaluate(async () => {
        const real = navigator.clipboard.writeText.bind(navigator.clipboard);
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('refused')) });
        const exec = document.execCommand;
        document.execCommand = () => false;
        const r = await window.__NH.report.copy();
        document.execCommand = exec;
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: real });
        const box = document.getElementById('reportbox');
        return { r, note: document.getElementById('reportnote').textContent, shown: getComputedStyle(box).display !== 'none', value: box.value, readOnly: box.readOnly, bad: document.getElementById('reportnote').classList.contains('bad') };
    });
    need(r4.r === 'shown' && r4.shown && r4.readOnly, 'with both ways refused the report is not shown in a box');
    need(/^SBS - Sandbox Simulator: report for support/.test(r4.value) && /== End of the report ==/.test(r4.value), 'the box does not hold the report');
    need(/select/i.test(r4.note) && r4.bad, `the note does not say what to do: "${r4.note}"`);
    need(!/marta|lopez|file:\/\//i.test(r4.value) && !r4.value.includes(String(MONEY)), 'PERSONAL DATA in the boxed report');
    console.log(`[report] both refused: the report is shown in a box ("${r4.note.slice(0, 70)}...")`);

    // ---- 5: as a file (a download in the browser)
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#btn-report-save', { force: true })]);
    const name = download.suggestedFilename();
    need(/^SBS-report-\d{8}-\d{4}\.txt$/.test(name), `the file is called "${name}"`);
    const saved = fs.readFileSync(await download.path(), 'utf8');
    need(/^SBS - Sandbox Simulator: report for support/.test(saved) && /== End of the report ==/.test(saved), 'the downloaded file is not the report');
    need(!/marta|lopez|file:\/\//i.test(saved) && !saved.includes(String(MONEY)), 'PERSONAL DATA in the downloaded report');
    console.log(`[report] saved as ${name} (${saved.length} characters)`);
    if (process.env.NH_REPORT_OUT) fs.writeFileSync(process.env.NH_REPORT_OUT, text);
} catch (e) {
    problems.push(`the test itself failed: ${String(e.message).split('\n')[0]}`);
} finally {
    await browser.close();
}
// (the test's own page error and rejection are expected; anything else is not)
const other = pageErrors.filter((m) => !/test page error|test rejection/.test(m));
if (other.length) problems.push(`page errors: ${other.slice(0, 3).join(' | ')}`);
if (problems.length) {
    console.log('[report] FAILED');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
}
console.log('[report] passed');
