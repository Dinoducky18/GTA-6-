// Neural voices (round 22): audio/neuralvoice/ and its hook in audio/speech.js.
//
//   node web/build.mjs --lite && node web/test/neuralvoice.mjs
//   (the speech model's files: node web/tools/voices/fetch_voices.mjs, before the build; without them the parts that
//   need the model are skipped, and said so)
//
// 1. In node, no browser: the text front end (front.js) with the committed dictionary: known words, the little words
//    that depend on what follows, endings, numbers and money (through speechtext.js speakable), capitals, words no
//    dictionary has (rules), the city accents by rule, the model's token numbers; the voice table (voices.js): the
//    same speaker always the same voice, different by sex, age and city, street people sharing a small set.
// 2. In Chromium, the page served over http with NO voices folder beside it: the neural voices stay off without an
//    error and a line is still said by the present voices (the fallback).
// 3. In Chromium with the voices folder (skipped when web/dist/voices/ is not there): the worker starts; a short and a
//    long line are made (not silent, a sensible length, no clipping, a mouth envelope of 50 values a second that
//    opens and closes); the sound reaches the game's sound graph; mouthAt() moves while the line is said; the same
//    line a second time comes from the cache (memory), and after a reload from the kept lines (IndexedDB); with the
//    Settings switch off the present voices speak. The times are printed: start, first sound after a line is asked
//    for (new and cached), making time against length. No page errors, no long frame on the page's own thread.
// Nobody listens here: the checks say the sound is speech-shaped and where it should be, not that it is pleasant.
//
// Env: NH_HTML (default web/dist/SBS-SandboxSimulator-lite.html), NH_VOICES (default: voices/ beside NH_HTML).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nvSetLexicon, nvPhonemes, nvTokens, nvWordPhonemes, nvIsKnownWord, nvLetterToSound, nvAccent, nvStress } from '../src/audio/neuralvoice/front.js';
import { nvVoiceFor, nvAgeClass, nvVoiceWords, NV_CITY, NV_VOICES, NV_STREET } from '../src/audio/neuralvoice/voices.js';
import { speakable } from '../src/audio/speechtext.js';
import { nvWorkerSource } from '../tools/voices/worker_source.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, '..');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FAIL', msg); } return ok; };
const log = (...a) => console.log('[neuralvoice]', ...a);

// ------------------------------------------------------------------ 1. the front end and the voice table (node)
{
    const lex = JSON.parse(fs.readFileSync(path.join(WEB, 'vendor', 'voices', 'nv-lexicon.json'), 'utf8'));
    nvSetLexicon(lex.words);
    const say = (t, accent) => nvPhonemes(speakable(t), accent);
    const eq = (t, want, accent) => { const got = say(t, accent); check(got === want, `"${t}"${accent ? ` (${accent})` : ''}: ${got}   expected ${want}`); };
    // known words, punctuation kept, the flapped t written T
    eq('Hey, watch it!', 'hˈA, wˈɑʧ ɪt!');
    eq('What are you looking at?', 'wˌʌt ɑɹ ju lˈʊkɪŋ æt?');
    eq('Get out of the water.', 'ɡˌɛt ˈWt ʌv ðə wˈɔTəɹ.');
    // "the" and "to" by what follows; "a"; "I"
    eq('the car, the officer', 'ðə kˈɑɹ, ði ˈɔfəsəɹ');
    eq('to go, to ask, where to?', 'tə ɡˌO, tʊ ˈæsk, wˌɛɹ tu?');
    check(/^ɐ /.test(say('a car')), `"a car": ${say('a car')}`);
    check(/^ˌI /.test(say('I saw it')), `"I saw it": ${say('I saw it')}`);
    // endings on a known word
    check(nvWordPhonemes('cars') === 'kˈɑɹz' && nvWordPhonemes('watches') === 'wˈɑʧᵻz' && nvWordPhonemes('parked') === 'pˈɑɹkt', `endings: ${nvWordPhonemes('cars')} ${nvWordPhonemes('watches')} ${nvWordPhonemes('parked')}`);
    check(/ɪn$/.test(nvWordPhonemes("walkin'")), `walkin': ${nvWordPhonemes("walkin'")}`);
    // numbers, money and times are spelt out first (speechtext.js), then said
    eq('That will be $250.', 'ðˌæt wɪl bi tˈu hˈʌndɹəd fˈɪfti dˈɑləɹz.');
    check(say('Meet me at 9:30.').includes('nˈIn θˈɜɹTi'), `9:30: ${say('Meet me at 9:30.')}`);
    check(say('It is 2024, unit 7.').includes('twˈɛnti') && say('It is 2024, unit 7.').includes('sˈɛvən'), `2024: ${say('It is 2024, unit 7.')}`);
    // capitals: a shouted word keeps its stress, letters are spelt out
    eq('POLICE! Stop the car!', 'pəlˈis! stˈɑp ðə kˈɑɹ!');
    check(say('the LSPD').endsWith('ˌɛlˌɛspˌidˈi'), `LSPD: ${say('the LSPD')}`);
    // words no dictionary has: by rule, always something sayable with a stress and a vowel
    for (const w of ['Zorblat', 'frimwick', 'Okonkwo', 'Halvard', 'quandle', 'Brightwater', 'keycard', 'xyzzy', 'Tchoupitoulas']) {
        const ps = nvWordPhonemes(w);
        check(ps.length >= 3 && /[ˈˌ]/.test(ps) && /[AIOWYiuæɑɔəɛɜɪʊʌᵊ]/.test(ps) && !/[a-zA-Z]{6}/.test(ps.replace(/[AIOWYT]/g, '')), `unknown word ${w}: ${ps}`);
    }
    check(!nvIsKnownWord('Zorblat') && nvIsKnownWord('officer') && nvIsKnownWord('watches'), 'known / unknown words told apart');
    check(nvWordPhonemes('Brightwater') === 'bɹˈItwˌɔɾəɹ', `two words as one: ${nvWordPhonemes('Brightwater')}`);
    check(nvLetterToSound('shake') === 'ʃˈAk' && nvLetterToSound('nation') === 'nˈæʃən', `rules: ${nvLetterToSound('shake')} ${nvLetterToSound('nation')}`);
    check(nvStress('kˈɑɹ', -1) === 'kˌɑɹ' && nvStress('ɪt', 2) === 'ˈɪt', 'stress');
    // the cities' accents by rule
    eq('Park the car over there.', 'pˈɑk ðə kˈɑɹ ˈOvə ðɛə.', 'ny');           // (the r of "car" stays before a vowel: the linking r)
    eq('Park the car.', 'pˈɑk ðə kˈɑ.', 'ny');
    eq('Ten men were walking.', 'tˈɪn mˈɪn wɜɹ wˈɔkɪn.', 'south');
    eq('I caught the ball.', 'ˌI kˈɑt ðə bˈɑl.', 'west');
    check(nvAccent('fˈɔɹ', 'west') === 'fˈɔɹ', 'west: the vowel before r stays');
    // every game line is covered: the words of the game's dialogue files that are said by rule (not in the dictionary)
    let words = 0, unknown = 0;
    for (const f of ['game/dialogue.js', 'game/dialogue_chars.js', 'game/dialogue_npc.js', 'game/dialogue_phone.js', 'game/voicelines.js', 'game/missions/data.js', 'game/missions/campaign.js', 'audio/radio.js']) {
        const p = path.join(WEB, 'src', f);
        if (!fs.existsSync(p)) continue;
        for (const m of fs.readFileSync(p, 'utf8').matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) {
            const s = m[2];
            if (!/ /.test(s) || s.length < 8 || /[{}<>=;]|\$\{/.test(s)) continue;
            for (const w of speakable(s.replace(/\\'/g, "'")).match(/[A-Za-z]+(?:'[A-Za-z]+)*/g) || []) { words++; if (!nvIsKnownWord(w)) unknown++; }
        }
    }
    check(words > 3000 && unknown / words < 0.02, `the game's lines: ${unknown} of ${words} words not in the dictionary`);
    // the model's numbers
    const vocab = { ' ': 16, ',': 3, '!': 5, h: 50, 'ˈ': 156, A: 24, w: 65, 'ɑ': 69, 'ʧ': 133, 'ɪ': 102, t: 62 };
    const tok = nvTokens('hˈA, wˈɑʧ ɪt!', vocab);
    check(tok[0] === 0 && tok[tok.length - 1] === 0 && tok[tok.length - 2] === 10 && tok.length === 16, `tokens: ${[...tok]}`);
    // the worker file is the front end and the worker as one script that parses
    const ws = nvWorkerSource();
    let parses = true;
    try { new Function(ws); } catch (e) { parses = false; log('worker source:', e.message); }
    check(parses && !/^export\s/m.test(ws) && /function nvPhonemes/.test(ws) && /self\.onmessage/.test(ws), 'the worker file (front end + worker) is one script that parses');
    log(`front end: ${Object.keys(lex.words).length} words in the committed dictionary; the game's lines: ${words} words, ${unknown} said by rule (${(100 * unknown / words).toFixed(2)} %)`);

    // ---- the voice table
    const cities = Object.keys(NV_CITY);
    check(cities.length === 6, 'six cities');      // (round 23: Houston)
    const v1 = nvVoiceFor('ped:123', true, 0.2, 'miami', true), v2 = nvVoiceFor('ped:123', true, 0.2, 'miami', true);
    check(v1.id === v2.id && v1.rate === v2.rate, 'the same speaker gets the same voice again');
    // sex: never a voice of the other sex
    let wrong = 0, n = 0;
    const perCity = {};
    for (const city of cities) {
        const ids = new Set(), sig = new Set(), counts = new Array(10).fill(0);
        let accented = 0, elderSlow = 0, youngFast = 0, elders = 0, youngs = 0, fitted = 0;
        for (let i = 0; i < 600; i++) {
            const fem = i % 2 === 0, age = (i * 0.618034) % 1, v = nvVoiceFor(`ped:${i}`, fem, age, city, true);
            n++;
            if ((v.a < 6) !== fem || (v.b < 6) !== fem) wrong++;
            ids.add(v.id); sig.add(v.id + '|' + v.rate); counts[v.a]++;
            if (v.accent) accented++;
            const ac = nvAgeClass(age);
            if (ac === 'elder') { elders++; elderSlow += v.speed; if ([1, 5, 6].includes(v.a)) fitted++; }
            if (ac === 'young') { youngs++; youngFast += v.speed; }
        }
        perCity[city] = { ids: ids.size, sig: sig.size, counts, accented: accented / 600, elderSpeed: elderSlow / elders, youngSpeed: youngFast / youngs, elderFit: fitted / elders };
        check(ids.size <= NV_STREET * 6 && ids.size >= 30, `${city}: ${ids.size} street voices (wanted 30 to ${NV_STREET * 6})`);
        check(sig.size >= 60, `${city}: only ${sig.size} voices that can be told apart`);
        check(perCity[city].elderSpeed < perCity[city].youngSpeed - 0.05, `${city}: the old are not slower than the young (${perCity[city].elderSpeed.toFixed(2)} / ${perCity[city].youngSpeed.toFixed(2)})`);
        check(perCity[city].elderFit > 0.55, `${city}: only ${(100 * perCity[city].elderFit).toFixed(0)} % of the old have an old voice`);
    }
    check(wrong === 0, `${wrong} of ${n} speakers were given a voice of the other sex`);
    // age: the same key, another age: another voice for most
    let ageDiff = 0, sexDiff = 0, cityDiff = 0;
    for (let i = 0; i < 200; i++) {
        if (nvVoiceFor(`p${i}`, true, 0.1, 'miami').id !== nvVoiceFor(`p${i}`, true, 0.9, 'miami').id) ageDiff++;
        if (nvVoiceFor(`p${i}`, true, 0.5, 'miami').id !== nvVoiceFor(`p${i}`, false, 0.5, 'miami').id) sexDiff++;
        if (nvVoiceFor(`p${i}`, true, 0.5, 'newyork').id !== nvVoiceFor(`p${i}`, true, 0.5, 'atlanta').id) cityDiff++;
    }
    check(ageDiff > 180 && sexDiff === 200 && cityDiff > 180, `the same key differs by age ${ageDiff}/200, sex ${sexDiff}/200, city ${cityDiff}/200`);
    // cities: each a different mix (the share of each voice differs), each its own accent share
    const share = (c) => perCity[c].counts.map((x) => x / 600);
    for (let a = 0; a < cities.length; a++) for (let b = a + 1; b < cities.length; b++) {
        const sa = share(cities[a]), sb = share(cities[b]);
        let d = 0; for (let k = 0; k < 10; k++) d += Math.abs(sa[k] - sb[k]);
        check(d > 0.12, `${cities[a]} and ${cities[b]} draw on nearly the same voices (difference ${d.toFixed(2)})`);
    }
    check(perCity.miami.accented === 0 && perCity.newyork.accented > 0.25 && perCity.atlanta.accented > 0.4 && perCity.losangeles.accented > 0.3, `accent shares: ${cities.map((c) => `${c} ${(100 * perCity[c].accented).toFixed(0)} %`).join(', ')}`);
    check(nvVoiceFor('x', false, 'adult', 'newyork').city === 'newyork' && [null, 'ny'].includes(nvVoiceFor('x', false, 'adult', 'newyork').accent), 'a New Yorker speaks plainly or the New York way');
    // the four who are played: four different voices, the women women's, the men men's
    const four = [['Mara', true], ['Dez', false], ['Lena', true], ['Tomas', false]].map(([k, f]) => nvVoiceFor(k, f, 'adult', 'miami'));
    check(new Set(four.map((v) => v.id)).size === 4 && four[0].a < 6 && four[2].a < 6 && four[1].a >= 6 && four[3].a >= 6, `the four: ${four.map(nvVoiceWords).join(' / ')}`);
    log(`voices: ${cities.map((c) => `${c} ${perCity[c].ids} street voices (${perCity[c].sig} with pitch), ${(100 * perCity[c].accented).toFixed(0)} % with the city's accent`).join('; ')}`);
    log(`the four: ${four.map(nvVoiceWords).join(' / ')}; ten voices: ${NV_VOICES.join(', ')}`);
}

// ------------------------------------------------------------------ 2, 3. in the browser
const html = path.resolve(process.env.NH_HTML || path.join(WEB, 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite`); process.exit(2); }
const voicesDir = path.resolve(process.env.NH_VOICES || path.join(path.dirname(html), 'voices'));
const haveVoices = fs.existsSync(path.join(voicesDir, 'nv.json')) && fs.existsSync(path.join(voicesDir, 'nv-model.onnx'));
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
let serveVoices = false;
// The page is served with the desktop app's own Content Security Policy (desktop/main.js gameCsp, as it is when
// running from source): no 'unsafe-eval' in the page, WebAssembly allowed, workers from the page's own address. The
// files beside the page come without a policy, as the app serves them.
const DESKTOP_CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' data: blob: https:", "font-src 'self' data:", "connect-src 'self' data: blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join('; ');
const requests = [];
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (u === '/' || u === '/index.html') file = html;
    else if (u.startsWith('/voices/') && serveVoices) { file = path.normalize(path.join(voicesDir, u.slice(8))); if (!file.startsWith(voicesDir + path.sep)) file = null; }
    requests.push(u);
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-length': fs.statSync(file).size, ...(file === html ? { 'content-security-policy': DESKTOP_CSP } : {}) });
    fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/#soundtest`;
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 } });
const errors = [];
async function open() {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.goto(url);
    await page.waitForFunction(() => window.__NH_started && window.__NH_soundtest && window.__NH_soundtest.audio && window.__NH_soundtest.audio.ok, null, { timeout: 120000, polling: 100 });
    // (the page's own thread: the longest gap between two frames from now on)
    await page.evaluate(() => {
        const W = window; W.__gap = 0; W.__task = 0; let last = performance.now();
        // (the longest piece of work on the page's own thread, as the browser itself reports it)
        try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > W.__task) W.__task = e.duration; }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* not in this browser */ }
        const tick = () => { const n = performance.now(); if (n - last > W.__gap) W.__gap = n - last; last = n; requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        const sp = W.__NH_soundtest.audio.speech;
        // say a line and report how it was said: { how: 'neural' | 'spoken' | 'murmur' | 'silent' | 'dropped', firstMs (from the
        // asking to the first sound), secs, from (where each piece came from), pieces, rms, peak, env..., mouth (largest mouthAt) }
        W.__say = async (text, o, opt = {}) => {
            // (first let the speech's own pauses after the last line pass: the times below are the voice's, not the queue's)
            const K = o.kind || 'ped';
            while (sp.talking || sp.q.length || sp.clock < sp.gapUntil || sp.clock < (sp.kindUntil[K] || 0)) await new Promise((ok) => setTimeout(ok, 50));
            return W.__say1(text, o, opt);
        };
        W.__say1 = (text, o, opt = {}) => new Promise((done) => {
            const A = W.__NH_soundtest.audio, t0 = performance.now();
            const line = sp.say(text, o);
            if (!line) { done({ how: 'dropped' }); return; }
            const out = { how: '', firstMs: -1, mouth: 0, mouthAfter: -1, tap: 0, real: false };
            let an = null, buf = null;
            const poll = () => {
                if (sp.talking === line && !out.how) {
                    out.how = line.neural ? 'neural' : line.spoken ? 'spoken' : line.murmur ? 'murmur' : 'silent';
                    out.firstMs = line.neural ? Math.round(performance.now() - t0 + Math.max(0, (line.nvAt - A.now()) * 1000)) : Math.round(performance.now() - t0);
                    out.est = line.est; out.vol = line.vol;
                    if (line.neural) {
                        out.voice = line.nv.voice; out.pieces = line.nv.parts.length;
                        const e = line.nv.parts[0].e, pcm = e.pcm;
                        let s = 0, pk = 0, clip = 0;
                        for (let i = 0; i < pcm.length; i++) { const v = Math.abs(pcm[i]) / 32768; s += v * v; if (v > pk) pk = v; if (v > 0.999) clip++; }
                        out.first = { secs: e.secs, sr: e.sr, samples: pcm.length, rms: Math.sqrt(s / pcm.length), peak: pk, clip, from: e.from, madeMs: Math.round(e.madeMs || 0), ps: e.ps || '', env: e.env.length, envMax: Math.max(...e.env), envZeros: e.env.filter((x) => x < 20).length, envOpen: e.env.filter((x) => x > 120).length };
                        // a tap on the neural voice's gain: does sound reach the graph
                        const m = sp.murmurVoice;
                        if (m && m.nv) { an = A.ctx.createAnalyser(); an.fftSize = 2048; m.nv.connect(an); buf = new Float32Array(2048); }
                    }
                }
                if (sp.talking === line) {
                    const mo = sp.mouthAt(opt.who !== undefined ? opt.who : line);
                    if (mo > out.mouth) out.mouth = mo;
                    if (sp.mouthIsReal(line)) out.real = true;
                    if (an) { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; out.tap = Math.max(out.tap, Math.sqrt(s / buf.length)); }
                    if (line.neural && line.nv.parts.length > 1) out.from = line.nv.parts.map((p) => (p.e ? p.e.from || p.e.state : 'none'));
                }
                if (out.how && sp.talking !== line) {
                    out.tookMs = Math.round(performance.now() - t0); out.mouthAfter = sp.mouthAt(line);
                    if (an) { try { sp.murmurVoice.nv.disconnect(an); } catch (e) { /* gone */ } }
                    done(out); return;
                }
                if (performance.now() - t0 > 60000) { out.how = out.how || 'timeout'; done(out); return; }
                requestAnimationFrame(poll);
            };
            requestAnimationFrame(poll);
        });
        W.__nv = () => { const N = W.__NH_NV; return N ? { state: N.state, reason: N.reason, model: N.model, threads: N.threads, initMs: N.initMs, words: N.words, cache: N.cache, stats: { ...N.stats } } : null; };
    });
    return page;
}
// (wait until the neural voices have started or given up, let the page settle, then count frames and tasks from here:
// what is measured is the page while lines are said, not its own start)
const waitNv = async (page, states) => {
    await page.waitForFunction((st) => window.__NH_NV && st.includes(window.__NH_NV.state), states, { timeout: 180000, polling: 100 });
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.__gap = 0; window.__task = 0; });
};
let code = 0;
try {
    // ---- 2. no voices folder: the present voices, no error
    serveVoices = false;
    let page = await open();
    await waitNv(page, ['off', 'failed', 'ready']);
    const off = await page.evaluate(() => window.__nv());
    check(off.state === 'off' && /no voice files/.test(off.reason), `without the folder the neural voices are ${off.state} (${off.reason})`);
    const fb = await page.evaluate(() => window.__say('Hey, watch where you are going!', { kind: 'story', who: 'Mara', female: true }));
    check(['spoken', 'murmur'].includes(fb.how) && fb.firstMs < 300, `without the folder a line is said by the present voices: ${fb.how}, first sound after ${fb.firstMs} ms`);
    check(await page.evaluate(() => window.__NH_soundtest.audio.speech.mouthAt() === 0), 'mouthAt() is 0 when nobody speaks');
    check(fb.mouth > 0.2 && fb.real === false, `the present voices move the mouth with the stand-in (${fb.mouth.toFixed(2)})`);
    log(`no voices folder: ${off.state} (${off.reason}); the line was said by the present voices (${fb.how}) ${fb.firstMs} ms after it was asked for`);
    const gap0 = await page.evaluate(() => window.__gap), task0 = await page.evaluate(() => window.__task);
    await page.close();

    // ---- 3. with the voices folder
    if (!haveVoices) {
        log(`SKIPPED: the model's files are not in ${voicesDir} (node web/tools/voices/fetch_voices.mjs, then node web/build.mjs --lite): synthesis, cache and latency were not tested`);
    } else {
        serveVoices = true;
        const t0 = Date.now();
        page = await open();
        await page.evaluate(() => indexedDB.deleteDatabase('sbs-neural-voices'));
        await page.close();
        page = await open();
        await waitNv(page, ['off', 'failed', 'ready']);
        const on = await page.evaluate(() => window.__nv());
        if (!check(on.state === 'ready', `the neural voices are ${on.state} (${on.reason})`)) throw new Error('not ready');
        log(`ready: ${on.model}, ${on.threads} thread(s), ${on.words} words in the dictionary; start (runtime, model, voices, dictionary, first run) ${on.initMs} ms in the worker, ${Date.now() - t0} ms with the page; lines kept in ${on.cache}`);
        const SHORT = 'Hey, watch it!', LONG = 'I saw the whole thing, officer. The blue car ran the red light and went straight into the fire hydrant on the corner.';
        // a short line, new (a story line: its turn waits up to 0.9 s for the neural voice)
        const a = await page.evaluate((t) => window.__say(t, { kind: 'story', who: 'Mara', female: true }), SHORT);
        check(a.how === 'neural', `the short line was said by ${a.how}`);
        if (a.how === 'neural') {
            const f = a.first;
            check(f.sr === 24000 && f.secs > 0.5 && f.secs < 2.5, `short line: ${f.secs.toFixed(2)} s`);
            check(f.rms > 0.02 && f.peak > 0.2 && f.peak <= 1 && f.clip === 0, `short line: rms ${f.rms.toFixed(3)}, peak ${f.peak.toFixed(2)}, ${f.clip} clipped`);
            check(f.env === Math.ceil(f.samples / 480) && f.envMax > 200 && f.envOpen >= 5 && f.envZeros >= 1, `short line: mouth envelope ${f.env} values, max ${f.envMax}, open ${f.envOpen}, closed ${f.envZeros}`);
            check(f.ps === 'hˈA, wˈɑʧ ɪt!', `short line: phonemes ${f.ps}`);
            check(a.tap > 0.005, `the sound reaches the game's sound graph (level at the voice's gain ${a.tap.toFixed(4)})`);
            check(a.mouth > 0.5 && a.real && a.mouthAfter === 0, `mouthAt(): up to ${a.mouth.toFixed(2)} while said, ${a.mouthAfter} after, real ${a.real}`);
            check(a.voice.a === 2 && a.first.from === 'made', `Mara's voice ${JSON.stringify(a.voice)} from ${a.first.from}`);
            log(`short line, new ("${SHORT}"): made in ${f.madeMs} ms for ${f.secs.toFixed(2)} s of sound (${(f.madeMs / 10 / f.secs).toFixed(0)} % of its length), first sound ${a.firstMs} ms after it was asked for; rms ${f.rms.toFixed(3)}, peak ${f.peak.toFixed(2)}`);
        }
        // the same line again: from the cache, at once
        const b = await page.evaluate((t) => window.__say(t, { kind: 'story', who: 'Mara', female: true }), SHORT);
        check(b.how === 'neural' && b.first.from === 'memory' && b.firstMs < 300, `the second time: ${b.how} from ${b.first && b.first.from}, first sound after ${b.firstMs} ms`);
        log(`short line, second time: from ${b.first && b.first.from}, first sound ${b.firstMs} ms after it was asked for`);
        // by the speaker's key and by the actor
        const c = await page.evaluate((t) => { const actor = { look: { female: true } }; return window.__say(t, { kind: 'story', who: 'Mara', female: true, actor }, { who: 'Mara' }); }, SHORT);
        check(c.mouth > 0.5, `mouthAt('Mara') by the speaker's key: ${c.mouth.toFixed(2)}`);
        const d0 = await page.evaluate((t) => window.__say(t, { kind: 'story', who: 'Mara', female: true }, { who: 'Dez' }), SHORT);
        check(d0.mouth === 0, `mouthAt('Dez') while Mara speaks: ${d0.mouth}`);
        // a long line: in pieces, the first as soon as it is made
        const l = await page.evaluate((t) => window.__say(t, { kind: 'story', who: 'Tomas', female: false }), LONG);
        check(l.how === 'neural' && l.pieces >= 2, `the long line: ${l.how}, ${l.pieces} pieces`);
        if (l.how === 'neural') {
            const words = LONG.split(/\s+/).length, secs = l.tookMs / 1000;
            check(secs > words * 0.2 && secs < words * 0.75, `long line: ${secs.toFixed(1)} s for ${words} words`);
            check(l.from && l.from.every((x) => x === 'made' || x === 'memory'), `long line: every piece was said (${l.from})`);
            check(l.voice.a >= 6, 'Tomas has a man\'s voice');
            log(`long line, new (${words} words, ${l.pieces} pieces): first sound ${l.firstMs} ms after it was asked for (first piece ${l.first.secs.toFixed(2)} s, made in ${l.first.madeMs} ms), the whole line took ${secs.toFixed(1)} s to say`);
        }
        // townsfolk: the line's turn waits 0.3 s at most; later the present voice says it and the neural one is kept
        const peds = [];
        for (const [who, female, age, text] of [['ped:11', false, 0.5, 'Watch where you are going!'], ['ped:12', true, 0.15, 'Nice day, right?'], ['ped:13', false, 0.9, 'In my day people looked both ways.']]) {
            const r = await page.evaluate(([w, f, ag, t]) => window.__say(t, { kind: 'ped', who: w, female: f, age: ag, at: { x: 2, y: 0, z: 3 }, delay: 0.25 }), [who, female, age, text]);
            peds.push(`${who} (${female ? 'woman' : 'man'}, age ${age}): ${r.how}, first sound after ${r.firstMs} ms${r.first ? `, made in ${r.first.madeMs} ms for ${r.first.secs.toFixed(2)} s` : ''}`);
            check(['neural', 'murmur', 'spoken'].includes(r.how) && r.firstMs < 800, `a townsperson's line: ${r.how} after ${r.firstMs} ms`);
        }
        log('townsfolk, new lines, asked for 0.25 s ahead as the game does (then 0.3 s of waiting at most, then the present voice):\n    ' + peds.join('\n    '));
        // lines made ahead (the played character's remarks, game/charvoice.js): there at once when wanted
        const AHEAD = ['One fare, one tip. Good day.', 'Mirror, signal, gone.'];
        const w = await page.evaluate(async (texts) => {
            const sp = window.__NH_soundtest.audio.speech, N = window.__NH_NV, before = N.stats.made, t0 = performance.now();
            const ok = sp.nvWarm(texts, { who: 'Dez', female: false });
            while (sp.warm && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 100));
            while (!sp.nv.idle && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 100));
            return { ok, made: N.stats.made - before, ms: Math.round(performance.now() - t0) };
        }, AHEAD);
        check(w.ok && w.made === 2, `made ahead: ${JSON.stringify(w)}`);
        const wa = await page.evaluate((t) => window.__say(t, { kind: 'char', who: 'Dez', female: false, emo: 'calm' }), AHEAD[0]);
        check(wa.how === 'neural' && wa.first.from === 'memory' && wa.firstMs < 300 && wa.voice.a >= 6, `a line made ahead: ${wa.how} from ${wa.first && wa.first.from}, first sound after ${wa.firstMs} ms`);
        log(`lines made ahead (2 lines in ${w.ms} ms, in the background): when wanted, first sound ${wa.firstMs} ms after the line was asked for`);
        const st = await page.evaluate(() => window.__nv());
        check(st.stats.memHits >= 3 && st.stats.made >= 4 && st.stats.errors === 0, `cache: ${JSON.stringify(st.stats)}`);
        // (the kept lines are written a moment after they are made)
        await page.waitForFunction(() => window.__NH_NV.stats.diskBytes > 100000, null, { timeout: 20000, polling: 100 }).catch(() => {});
        const gap1 = await page.evaluate(() => window.__gap), task1 = await page.evaluate(() => window.__task);
        await page.close();
        // after a reload: from the kept lines (IndexedDB)
        page = await open();
        await waitNv(page, ['off', 'failed', 'ready']);
        const k = await page.evaluate((t) => window.__say(t, { kind: 'story', who: 'Mara', female: true }), SHORT);
        const st2 = await page.evaluate(() => window.__nv());
        check(k.how === 'neural' && k.first.from === 'kept' && st2.stats.diskHits >= 1 && st2.stats.made === 0, `after a reload: ${k.how} from ${k.first && k.first.from} (kept lines read ${st2.stats.diskHits}, made ${st2.stats.made})`);
        log(`after a reload: from the ${k.first && k.first.from} lines (${(st2.stats.diskBytes / 1048576).toFixed(2)} MB kept), first sound ${k.firstMs} ms after it was asked for`);
        // switched off in Settings: the present voices
        const offNow = await page.evaluate((t) => { window.__NH_soundtest.audio.settings.neuralVoice = 'off'; return window.__say(t, { kind: 'story', who: 'Mara', female: true }); }, SHORT);
        check(['spoken', 'murmur'].includes(offNow.how), `switched off in Settings the line is said by ${offNow.how}`);
        const gap2 = await page.evaluate(() => window.__gap), task2 = await page.evaluate(() => window.__task);
        check(Math.max(task1, task2) < Math.max(120, task0 * 1.5), `the page's own thread: longest task ${Math.max(task1, task2).toFixed(0)} ms (without the neural voices ${task0.toFixed(0)} ms)`);
        check(Math.max(gap1, gap2) < Math.max(250, gap0 * 1.5), `the page's own thread: longest gap between frames ${Math.max(gap1, gap2).toFixed(0)} ms`);
        log(`the page's own thread while lines were made: longest gap between two frames ${Math.max(gap1, gap2).toFixed(0)} ms (the same page without the neural voices: ${gap0.toFixed(0)} ms); longest task on that thread ${Math.max(task1, task2).toFixed(0)} ms (without: ${task0.toFixed(0)} ms)`);
        const made = st.stats;
        log(`made ${made.made} pieces: ${Math.round(made.madeMs)} ms for ${made.madeSecs.toFixed(1)} s of sound = ${(made.madeMs / 10 / made.madeSecs).toFixed(0)} % of its length (this machine: 4 processor cores, no graphics card, one thread)`);
        await page.close();
    }
    check(errors.length === 0, `page errors: ${errors.slice(0, 4).join(' | ')}`);
} catch (e) {
    fails++; console.log('  FAIL', e && e.message);
    code = 1;
}
await browser.close();
server.close();
if (fails) { console.log(`neuralvoice: ${fails} FAILED`); process.exit(1); }
console.log('neuralvoice: all passed');
process.exit(code);
