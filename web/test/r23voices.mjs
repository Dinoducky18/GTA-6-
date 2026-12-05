// Round 23 (polish): how soon the first words of a line never said before are heard with the neural voices
// (audio/neuralvoice/index.js: a second worker where the computer has four cores; audio/speech.js nvFirstCut: a shorter first
// piece). Served over http with the voices folder, as neuralvoice.mjs does.
//
//   node web/build.mjs --lite && node web/test/r23voices.mjs [--workers 1|2] [--gate 1]
//
// Measured, each on lines never said before (the kept lines are not used): (a) six short lines (2 to 4 words), (b) four
// longer ones (10 to 14 words), (c) a short line asked for while the worker is busy making a long line of another speaker.
// Printed: the median and the worst time from the asking to the first sound. With --gate 1 the exit code is 1 when the
// median of (a) or (b) is over 300 ms. Exit code 2 when the voice files are not beside the page.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const voicesDir = path.join(path.dirname(html), 'voices');
if (!fs.existsSync(path.join(voicesDir, 'nv-model.onnx'))) { console.log('[r23voices] no voice files beside the page: skipped'); process.exit(2); }
const workers = Number(arg('workers', '0'));
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = u === '/' || u === '/index.html' ? html : u.startsWith('/voices/') ? path.normalize(path.join(voicesDir, u.slice(8))) : null;
    if (file && file !== html && !file.startsWith(voicesDir + path.sep)) file = null;
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
    await ctx.addInitScript((w) => { try { localStorage.setItem('sbs.nvTest', JSON.stringify({ cache: 'memory', ...(w ? { workers: w } : {}) })); } catch (e) { /* none */ } }, workers);
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/#soundtest`);
    await page.waitForFunction(() => window.__NH_started && window.__NH_soundtest && window.__NH_soundtest.audio && window.__NH_soundtest.audio.ok, null, { timeout: 120000, polling: 100 });
    await page.waitForFunction(() => window.__NH_NV && ['ready', 'off', 'failed'].includes(window.__NH_NV.state), null, { timeout: 180000, polling: 100 });
    // (the second worker starts after the first: wait for it where there is to be one)
    await page.waitForTimeout(6000);
    const info = await page.evaluate(() => ({ state: window.__NH_NV.state, reason: window.__NH_NV.reason, workers: window.__NH_NV.workers || 1, threads: window.__NH_NV.threads, cores: navigator.hardwareConcurrency }));
    console.log(`[r23voices] neural voices ${info.state}${info.reason ? ' (' + info.reason + ')' : ''}: ${info.workers} worker(s), ${info.threads} thread(s) each, ${info.cores} cores`);
    if (info.state !== 'ready') throw new Error('the neural voices did not start');
    await page.evaluate(() => {
        const W = window, sp = W.__NH_soundtest.audio.speech, A = W.__NH_soundtest.audio;
        W.__first = (text, o) => new Promise((done) => {
            const t0 = performance.now(), line = sp.say(text, o);
            if (!line) { done({ how: 'dropped', ms: -1 }); return; }
            const poll = () => {
                if (sp.talking === line) { done({ how: line.neural ? 'neural' : 'other', ms: line.neural ? Math.round(performance.now() - t0 + Math.max(0, (line.nvAt - A.now()) * 1000)) : Math.round(performance.now() - t0), pieces: line.nv ? line.nv.parts.length : 0, first: line.nv ? line.nv.parts[0].text : '' }); return; }
                if (performance.now() - t0 > 20000) { done({ how: 'timeout', ms: -1 }); return; }
                requestAnimationFrame(poll);
            };
            requestAnimationFrame(poll);
        });
        W.__quiet = async () => { while (sp.talking || sp.q.length || sp.clock < sp.gapUntil) await new Promise((ok) => setTimeout(ok, 50)); for (const k in sp.kindUntil) sp.kindUntil[k] = 0; sp.gapUntil = 0; await new Promise((ok) => setTimeout(ok, 300)); };
    });
    const say = async (t, who, female) => { await page.evaluate(() => window.__quiet()); return page.evaluate(([t, w, f]) => window.__first(t, { kind: 'story', who: w, female: f }), [t, who, female]); };
    const SHORT = ['Watch it, pal!', 'Not today.', 'Hey, over here!', 'Nice wheels.', 'Get lost!', 'Thanks a lot.'];
    const LONG = ['I told you already, the man in the red jacket went that way about five minutes ago.', 'Listen, if you want the car back tonight you had better bring the money with you.', 'You again? I said no last week and I meant it, so stop asking me.', 'The bus was late again this morning, and the driver did not even say sorry.'];
    const who = ['Mara', 'Dez', 'Lena', 'Tomas'];
    const a = [], b = [];
    for (let i = 0; i < SHORT.length; i++) { const r = await say(SHORT[i], who[i % 4], i % 2 === 0); a.push(r); console.log(`[r23voices]   short "${SHORT[i]}": ${r.how} after ${r.ms} ms`); }
    for (let i = 0; i < LONG.length; i++) { const r = await say(LONG[i], who[(i + 1) % 4], i % 2 === 1); b.push(r); console.log(`[r23voices]   longer (${LONG[i].split(' ').length} words, ${r.pieces} pieces, first "${r.first}"): ${r.how} after ${r.ms} ms`); }
    // (c) busy: a long line of someone else is being made (asked for straight into the voices, not said), then a short one is said
    await page.evaluate(() => window.__quiet());
    const c = await page.evaluate(async () => {
        const sp = window.__NH_soundtest.audio.speech, nv = sp.nv;
        nv.request('This is a long line of somebody else that keeps the voice worker busy for a good while yet, if it can.', nv.voice('ped:77', false, 'adult', true), -50);
        await new Promise((ok) => setTimeout(ok, 60));
        return window.__first('Move it, buddy!', { kind: 'story', who: 'Lena', female: true });
    });
    console.log(`[r23voices]   short line while another long one is being made: ${c.how} after ${c.ms} ms`);
    const med = (l) => { const v = l.filter((r) => r.how === 'neural').map((r) => r.ms).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : -1; };
    const worst = (l) => Math.max(...l.filter((r) => r.how === 'neural').map((r) => r.ms), -1);
    console.log(`[r23voices] RESULT workers=${info.workers}: short new lines median ${med(a)} ms (worst ${worst(a)}), longer new lines median ${med(b)} ms (worst ${worst(b)}), short line while busy ${c.ms} ms`);
    if (arg('gate', '') && (med(a) > 300 || med(b) > 300)) { console.log('[r23voices] FAIL: over 300 ms'); code = 1; }
} catch (e) { console.log('[r23voices] failed:', e.message); code = 1; } finally { await browser.close(); server.close(); }
process.exit(code);
