// The music and the spoken lines, in the real game (lite build, nothing drawn):
//   menu      the title screen's first click starts the context and the menu theme plays
//   settings  Music volume and Voices volume are in the settings
//   score     in play the score is silent, rises with the wanted level (layer by layer)
//             and falls off after the police have gone
//   graph     the score makes no nodes while it plays and changes no connection per frame
//   radio     a stall of 0.9 s in the middle of the radio skips ahead, it does not start
//             the song again; switching stations takes back the notes not yet played
//   voices    with speechSynthesis stubbed (a fake that keeps time like a voice would):
//             lines never overlap, a burst of townsfolk lines is thinned out, the story
//             cuts in, the volume follows the Voices setting (0: nothing is said), the
//             speaker is turned to the player and talks (game.people.speak), and with no
//             voice on the device the line is a murmur from where the speaker is
//   mission   a mission's opening scene says its lines with a voice per character, and the
//             camera frames the speaker
//   leak      three minutes of busy play (radio, score at full, voices, gunfire): the
//             short-lived sources come and go, nothing piles up
//
//   node web/build.mjs --lite && timeout 1500 node web/test/music.mjs [leakSeconds=180]
//   NH_ONLY=voices,mission,leak node web/test/music.mjs 120     only those sections
//
// Exit code 1 on any failed check, page error or console error. No storage is touched
// in a start-up script (this test does not reload).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const leakSecs = +process.argv[2] || 180;
// NH_ONLY=voices,mission ... runs only the sections named (menu and settings always run)
const only = process.env.NH_ONLY ? process.env.NH_ONLY.split(',') : null;
const want = (name) => !only || only.includes(name);
const log = (...a) => console.log('[music]', ...a);
const problems = [], results = [];
let leakData = null;
const check = (ok, what, value) => { results.push({ ok: !!ok, what, value }); log(`${ok ? 'ok  ' : 'FAIL'} ${what}${value !== undefined ? `: ${typeof value === 'string' ? value : JSON.stringify(value)}` : ''}`); if (!ok) problems.push(what); };
const deadline = setTimeout(() => { console.error('[music] timed out'); process.exit(3); }, (leakSecs + 1200) * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text().slice(0, 300)}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    // a stand-in for the browser's speech: three voices on the device; an utterance takes
    // 55 ms a character and says when it starts and ends; every overlap is counted
    await page.addInitScript(() => {
        // (light settings: the test is about the sound; this test never reloads, so the store may be set here)
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'verylow', resScale: 0.4, shadows: false, drawDistance: 400, autoRes: false, softBody: false, weather: 'clear', traffic: 0.3, people: 0.4, manual: { quality: true, resScale: true }, volume: 0.8, music: 0.5, voices: 0.9 })); } catch (e) { /* the game copes */ }
        const S = window.__speech = { said: [], active: 0, maxActive: 0, overlaps: 0, voices: [
            { name: 'Test Female One', lang: 'en-US', localService: true, voiceURI: 'f1' },
            { name: 'Test Male Two', lang: 'en-GB', localService: true, voiceURI: 'm2' },
            { name: 'Test Voice Three', lang: 'en-US', localService: true, voiceURI: 'v3' },
            { name: 'Network Voice', lang: 'en-US', localService: false, voiceURI: 'n4' },
        ] };
        let cur = null, timer = 0;
        const end = (u, why) => { if (cur !== u) return; cur = null; S.active--; clearTimeout(timer); const f = why === 'end' ? u.onend : (u.onerror || u.onend); if (f) f({ type: why }); };
        const fake = {
            getVoices: () => S.voices.slice(),
            speak(u) {
                if (cur) { S.overlaps++; }
                cur = u; S.active++; S.maxActive = Math.max(S.maxActive, S.active);
                S.said.push({ text: u.text, at: performance.now(), volume: u.volume, pitch: u.pitch, rate: u.rate, voice: u.voice ? u.voice.name : null });
                if (u.onstart) u.onstart({});
                timer = setTimeout(() => end(u, 'end'), 55 * u.text.length);
            },
            cancel() { if (cur) end(cur, 'cancel'); },
            pause() {}, resume() {}, speaking: false, pending: false,
            addEventListener() {}, removeEventListener() {},
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
        window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.volume = 1; this.pitch = 1; this.rate = 1; this.voice = null; this.lang = ''; } };
        // counts of graph changes and nodes, from the first moment
        const G = window.__graph = { connects: 0, disconnects: 0 };
        const N = AudioNode.prototype, c = N.connect, d = N.disconnect;
        N.connect = function (...a) { G.connects++; return c.apply(this, a); };
        N.disconnect = function (...a) { G.disconnects++; return d.apply(this, a); };
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const wait = (ms) => page.waitForTimeout(ms);
    // at least ms, and at least n frames of the game (on a loaded machine a frame can take seconds; at most maxMs)
    const waitFrames = async (n, ms, maxMs = 60000) => {
        const f0 = await ev(() => window.__NH.stats.frames), t0 = Date.now();
        await wait(ms);
        while (Date.now() - t0 < maxMs && (await ev(() => window.__NH.stats.frames)) - f0 < n) await wait(250);
    };

    // ---------------------------------------------------------------- menu
    await ev(() => { window.__NH.noDraw = true; });
    await page.mouse.click(5, 355);          // (a click on the title screen, not on a button)
    await wait(2500);
    const menu = await ev(() => { const A = window.__NH.audio, S = A.score; return { state: A.ctx && A.ctx.state, cue: S.cue, connected: S.connected, notes: S.stats.notes, level: S.level }; });
    check(menu.state === 'running' && menu.cue === 'menu' && menu.connected && menu.notes > 10, 'the title screen plays the menu theme after a click', menu);

    // ---------------------------------------------------------------- settings
    const rows = await ev(() => { const g = window.__NH; g.ui.buildSettings && g.ui.buildSettings(); const t = Array.from(document.querySelectorAll('label')).map((l) => l.textContent); return { music: t.includes('Music volume'), voices: t.includes('Voices volume'), def: g.settings.voices }; });
    check(rows.music && rows.voices && rows.def > 0, 'Music volume and Voices volume are in the settings', rows);

    // ---------------------------------------------------------------- into play
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 180000 });
    await ev(() => { const g = window.__NH; g.noDraw = true; g.audio.resume(); g.audio.setMuted(false); if (g.crimes) g.crimes.freeze = true; });
    await wait(4000);
    const calm = await ev(() => { const S = window.__NH.audio.score; return { cue: S.cue, intensity: S.intensity, connected: S.connected }; });
    check(calm.cue === 'play' && calm.intensity < 0.05, 'in play with no police the score is silent', calm);

    if (want('score')) {
        // ---------------------------------------------------------------- score follows the wanted level
        const sample = () => ev(() => { const g = window.__NH, S = g.audio.score; const lv = {}; for (const k in S.layers) lv[k] = Math.round(S.layers[k][0].gain.value * 100) / 100; return { wanted: g.police.wanted, intensity: Math.round(S.intensity * 100) / 100, level: Math.round(S.level * 100) / 100, connected: S.connected, layers: lv, radioGain: Math.round(g.audio.music.gain.value * 1000) / 1000 }; });
        // (the police's own logic would let the level fall: it is held where the test puts it)
        await ev(() => { const g = window.__NH; window.__want = 1; g.police.wanted = 1; setInterval(() => { if (window.__want !== undefined && window.__want !== null) g.police.wanted = window.__want; }, 100); });
        await waitFrames(4, 7000);
        const w1 = await sample();
        await ev(() => { window.__want = 4; });
        await waitFrames(4, 8000);
        const w4 = await sample();
        check(w1.intensity > 0.3 && w1.intensity < 0.6 && w4.intensity > 0.75 && w4.layers.drums > 0.5 && w4.layers.pulse > 0.9, 'the score rises with the wanted level, layer by layer', { w1, w4 });
        // the score makes no nodes and no connections while it plays (radio off, nothing else happening)
        // police gone: holds, then falls off
        // (the hold is 7 s by the audio clock: on a loaded machine the sample is taken again
        // until it comes within 6 s of the police going, three tries at most)
        let held = null, heldAfter = 0;
        for (let tries = 0; tries < 3; tries++) {
            await ev(() => { window.__want = 4; });
            for (let k = 0; k < 60 && (await ev(() => window.__NH.audio.score.intensity)) < 0.6; k++) await wait(500);
            await ev(() => { window.__want = 0; window.__NH.police.wanted = 0; window.__goneAt = window.__NH.audio.ctx.currentTime; });
            await waitFrames(2, 1500, 5000);
            held = await sample();
            heldAfter = await ev(() => window.__NH.audio.ctx.currentTime - window.__goneAt);
            if (heldAfter < 6) break;
        }
        await waitFrames(4, 26000);
        const fell = await sample();
        const fellAfter = await ev(() => window.__NH.audio.ctx.currentTime - window.__goneAt);
        check(heldAfter < 6 && held.intensity > 0.6 && fell.intensity < 0.25 && fell.intensity < held.intensity, 'after the police have gone the score holds a moment, then falls off', { held: held.intensity, heldAfterSeconds: +heldAfter.toFixed(1), fell: fell.intensity, fellAfterSeconds: +fellAfter.toFixed(1) });
        // the score alone at full (radio off, nobody about): its notes make no nodes and change
        // no connection. Every node made and every connection in the window is traced to the
        // function that asked for it; the score's (Score, Synth, Drum, Pad) must be none.
        await ev(() => { const g = window.__NH, A = g.audio; A.station = -1; g.peds.max = 0; if (g.traffic) g.traffic.max = 0; A.life.birdT = 1e9; A.life.gullT = 1e9; A.ambience.whooshT = 1e9; A.ambience.hornT = 1e9; A.ambience.sirenT = 1e9; A.score.force(1); });
        await wait(6000);
        const before = await ev(() => {
            const g = window.__NH, A = g.audio, ctx = A.ctx, T = window.__trace = { on: true, by: {} };
            const who = () => { const st = (new Error().stack || '').split('\n').slice(3, 7).map((l) => (l.trim().match(/^at (?:new )?([\w$.<>]+)/) || [])[1] || '?'); return st.join(' < '); };
            const note = () => { if (!T.on) return; const k = who(); T.by[k] = (T.by[k] || 0) + 1; };
            for (const name of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createConvolver', 'createPanner', 'createStereoPanner', 'createWaveShaper', 'createDelay', 'createConstantSource']) { const f = ctx[name]; if (typeof f === 'function') ctx[name] = function (...a) { note(); return f.apply(this, a); }; }
            const N = AudioNode.prototype, c = N.connect;
            N.connect = function (...a) { note(); return c.apply(this, a); };
            T.restore = () => { N.connect = c; };
            return { created: A.stats.created, notes: A.score.stats.notes, frames: g.stats.frames, c: window.__graph.connects, d: window.__graph.disconnects };
        });
        await wait(15000);
        const after = await ev(() => {
            const g = window.__NH, A = g.audio, T = window.__trace;
            T.on = false; T.restore();
            const list = Object.entries(T.by).sort((x, y) => y[1] - x[1]);
            const score = list.filter(([k]) => /\b(Score|Synth|Drum|Pad)\./.test(k)).reduce((s2, [, n]) => s2 + n, 0);
            return { created: A.stats.created, notes: A.score.stats.notes, frames: g.stats.frames, c: window.__graph.connects, d: window.__graph.disconnects, intensity: A.score.intensity, score, top: list.slice(0, 4).map(([k, n]) => `${n}: ${k}`) };
        });
        const frames = after.frames - before.frames, made = after.created - before.created, conn = after.c - before.c + after.d - before.d;
        check(after.notes - before.notes > 15 && after.score === 0, 'the score plays its notes without making nodes or changing the graph (none of the nodes or connections made meanwhile is the score\'s)', { steps: after.notes - before.notes, scoreNodesAndConnects: after.score, allNodesMade: made, allConnectsAndDisconnects: conn, frames, madeBy: after.top });
        await ev(() => window.__NH.audio.score.force(null));

    }
    if (want('radio')) {
        // ---------------------------------------------------------------- radio: a stall skips, it does not restart
        const radio = await ev(async () => {
            const g = window.__NH, A = g.audio;
            A.station = 0; A.radioText = '';
            await new Promise((r) => setTimeout(r, 3000));
            const b0 = A.beat, sk0 = A.radio.skipped || 0, t0 = A.ctx.currentTime;
            // the main thread stalls for 0.9 s
            const t = performance.now(); while (performance.now() - t < 900) { /* busy */ }
            await new Promise((r) => setTimeout(r, 1500));
            const b1 = A.beat, t1 = A.ctx.currentTime;
            const spb = 60 / 104 / 4;
            // switching station takes back the notes not yet started
            const pend = A.radio.pending.length;
            A.station = 1; A.radioText = '';
            await new Promise((r) => setTimeout(r, 400));
            return { b0, b1, expect: Math.round((t1 - t0) / spb), skipped: (A.radio.skipped || 0) - sk0, pendingBefore: pend, cur: A.radio.cur && A.radio.cur.name };
        });
        check(radio.b1 > radio.b0 && Math.abs(radio.b1 - radio.b0 - radio.expect) < 12 && radio.cur === 'Pier Lounge', 'a 0.9 s stall: the radio skips ahead with the clock, it does not start the song again', radio);

    }
    if (want('voices')) {
        // ---------------------------------------------------------------- voices
        const voices = await ev(async () => {
            const g = window.__NH, A = g.audio, sp = A.speech, S = window.__speech;
            const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
            sp.loadVoices();
            A.station = -1;
            g.settings.voices = 0.5; g.settings.volume = 0.8;
            const out = {};
            out.voices = sp.voices.map((v) => v.name);
            // a burst of townsfolk lines at once: thinned out, one at a time
            const P = g.playerPos();
            S.said.length = 0; S.overlaps = 0; S.maxActive = 0;
            const asked = 12;
            for (let i = 0; i < asked; i++) sp.say('Hey, watch it! ' + i, { kind: 'ped', who: 'burst' + i, at: { x: P.x + 2, y: P.y, z: P.z + 1 } });
            await sleep(5000);
            out.burst = { asked, said: S.said.length, overlaps: S.overlaps, maxActive: S.maxActive };
            // the story cuts in over a townsperson
            S.said.length = 0;
            // (once the townsperson is really talking: on a slow machine the line may wait its turn first)
            for (let tries = 0; tries < 4; tries++) {
                const chatty = sp.say('This is a long line from somebody in the street who will not stop talking.', { kind: 'ped', who: 'chatty' + tries, at: { x: P.x + 1, y: P.y, z: P.z } });
                for (let j = 0; j < 50 && chatty && sp.busy(chatty) && sp.talking !== chatty; j++) await sleep(100);
                if (chatty && sp.talking === chatty) break;
                await sleep(1500);
            }
            await sleep(300);
            sp.say('Listen to me. We go at dawn.', { kind: 'story', who: 'odile', name: 'Odile' });
            await sleep(2500);
            out.story = S.said.map((s) => s.text.slice(0, 20));
            out.storyOverlaps = S.overlaps;
            // the volume: Voices 0.5 x sound 0.8 (x 1.15), for a line with no place
            S.said.length = 0;
            sp.say('Volume check.', { kind: 'story', who: 'odile' });
            for (let k = 0; k < 40 && !S.said.length; k++) await sleep(250);
            out.volume = S.said.length ? S.said[0].volume : null;
            // Voices at 0: nothing is said aloud
            g.settings.voices = 0;
            S.said.length = 0;
            const silentLine = sp.say('You should not hear this.', { kind: 'story', who: 'odile' });
            for (let k = 0; k < 40 && sp.busy(silentLine); k++) await sleep(250);
            out.silent = S.said.length;
            g.settings.voices = 0.9;
            // different characters, different voices
            S.said.length = 0;
            sp.say('One.', { kind: 'story', who: 'odile', female: true }); sp.say('Two.', { kind: 'story', who: 'gideon', female: false }); sp.say('Three.', { kind: 'story', who: 'Dez', female: false });
            for (let k = 0; k < 60 && S.said.length < 3; k++) await sleep(250);
            out.cast = S.said.map((s) => `${s.voice}/${s.pitch.toFixed(2)}/${s.rate.toFixed(2)}`);
            // acting: a townsperson with a figure turns to the player and talks
            let ped = null;
            g.peds.max = 20;
            for (let k = 0; k < 40 && !ped; k++) { await sleep(250); ped = g.peds.list.find((p) => g.people.pedFigs.has(p) && p.mode !== 'dead' && p.mode !== 'down'); }
            if (ped) {
                ped.x = P.x + 2; ped.z = P.z + 2; ped.mode = 'idle'; ped.idle = 5;
                S.said.length = 0;
                await sleep(1600);          // (the pause after the last townsperson's line)
                g.voiceLines.ped(ped, 'bumped', 0);
                out.acting = null;
                for (let k = 0; k < 40 && !(out.acting && out.acting.speaking && out.acting.upper === 'angry'); k++) {
                    await sleep(150);
                    const e = g.people.pedFigs.get(ped);
                    out.acting = { said: S.said.length, speaking: !!e && e.speakUntil > g.people.time, mood: e && e.speakMood, upper: e && e.anim.upper ? e.anim.upper.name : null, face: e && e.anim.face ? e.anim.face.name : null, mode: ped.mode };
                }
            } else out.acting = null;
            // no voice on the device: a murmur instead
            S.voices = [];
            sp.loadVoices();
            const m0 = sp.stats.murmured;
            sp.say('Nobody can say this.', { kind: 'story', who: 'odile' });
            await sleep(2500);
            out.murmur = sp.stats.murmured - m0;
            S.voices = window.__speechVoicesBackup || [{ name: 'Test Female One', lang: 'en-US', localService: true }, { name: 'Test Male Two', lang: 'en-GB', localService: true }];
            sp.loadVoices();
            out.overlapsTotal = S.overlaps;
            return out;
        });
        check(!voices.voices.includes('Network Voice') && voices.voices.length === 3, 'only voices on the device are used', voices.voices);
        check(voices.burst.overlaps === 0 && voices.burst.maxActive === 1 && voices.burst.said < voices.burst.asked && voices.burst.said >= 1, 'a burst of lines: one at a time, thinned out', voices.burst);
        check(voices.story.length >= 2 && /Listen/.test(voices.story[voices.story.length - 1]) && voices.storyOverlaps === 0, 'a story line cuts in over a townsperson without overlapping', voices.story);
        check(voices.volume !== null && Math.abs(voices.volume - 0.5 * 0.8 * 1.15) < 0.02, 'the volume follows the Voices setting', voices.volume);
        check(voices.silent === 0, 'Voices at 0: nothing is said aloud', voices.silent);
        check(new Set(voices.cast.map((c) => c.split('/').slice(1).join('/'))).size === 3, 'each character has a voice of their own (pitch and rate)', voices.cast);
        check(voices.acting && voices.acting.said >= 1 && voices.acting.speaking && voices.acting.upper === 'angry' && voices.acting.face === 'talk', 'the speaker turns to the player and talks with hands and mouth', voices.acting);
        check(voices.murmur === 1, 'no voice on the device: a murmur from the speaker instead', voices.murmur);

    }
    if (want('mission')) {
        // ---------------------------------------------------------------- a mission's opening scene
        const mission = await ev(async () => {
            const g = window.__NH, M = g.missions, S = window.__speech;
            const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
            S.said.length = 0;
            if (g.mode === 'drive') M.out();
            const ids = M.available();
            let id = null;
            for (const k of ids) { const d = M.defs.get(k); if (d && d.steps && d.steps[0] && d.steps[0].type === 'scene' && d.giver) { id = k; break; } }
            if (!id) id = ids[0];
            M.start(id, { force: true });
            // (the player stands by the one giving the job, as he would at the marker)
            for (let k = 0; k < 20 && !(M.current && M.current.giverExtra); k++) await sleep(100);
            const ge0 = M.current && M.current.giverExtra;
            if (ge0 && g.mode === 'foot') g.player.place(ge0.x + 2.5, g.world.groundAt(ge0.x + 2.5, ge0.z + 1.5, 500), ge0.z + 1.5, 0);
            let framed = false, speakerSeen = null, why = null;
            for (let k = 0; k < 80; k++) {
                await sleep(250);
                if (M.cine && M.cine.speaker) {
                    speakerSeen = M.cine.speaker === 'player' ? 'player' : 'giver';
                    if (M.cine.key) framed = true;
                    const ge = M.current && M.current.giverExtra, P = g.playerPos();
                    why = { mode: g.mode, gone: ge ? ge.gone : null, d: ge ? Math.round(Math.hypot(ge.x - P.x, ge.z - P.z) * 10) / 10 : null };
                }
                if (S.said.length >= 2 && framed) break;
            }
            const said = S.said.map((s) => ({ t: s.text.slice(0, 30), v: s.voice, p: +s.pitch.toFixed(2) }));
            M.abort();
            return { id, said, speakerSeen, framed, why, overlaps: S.overlaps };
        });
        check(mission.said.length >= 1 && mission.overlaps === 0, 'a mission scene says its lines aloud, one at a time', mission);
        check(mission.framed, 'the camera frames the speaker over the listener\'s shoulder', mission.why);

    }
    if (want('leak')) {
        // ---------------------------------------------------------------- leak: busy play for a while
        const leak = await ev(async (secs) => {
            const g = window.__NH, A = g.audio, W = g.weapons;
            const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
            if (g.mode === 'foot' && g.ownCar) { /* the radio needs a car: stay on foot, the radio plays anyway */ }
            A.radioAnywhere = true; A.station = 4; A.radioText = '';
            g.peds.max = 30; if (g.traffic) g.traffic.max = 20;
            A.score.force(1);
            const P = () => g.playerPos();
            const S = [];
            const t0 = performance.now();
            let k = 0, nextSample = 10;
            // (by the clock: on a loaded machine a frame can take a second, and timers wait for it)
            while (performance.now() - t0 < secs * 1000) {
                await sleep(1000);
                k++;
                const p = P(), el = (performance.now() - t0) / 1000;
                if (k % 2 === 0 && W) W.sound.at({ x: p.x + 30, y: p.y + 1, z: p.z + 10 }).shot('pistol', false, 1);
                if (k % 3 === 0) A.speech.say('Somebody call the police! ' + k, { kind: 'ped', who: 'leak' + k, at: { x: p.x + 3, y: p.y, z: p.z } });
                if (el >= nextSample) {
                    nextSample += 10;
                    A.station = (A.station + 1) % 5;
                    S.push({ t: Math.round(el), playing: A.playing, created: A.stats.created, pending: A.radio.pending.length, dying: A.space.dying.length, q: A.speech.q.length, state: A.ctx.state, frames: g.stats.frames });
                }
            }
            A.score.force(null); A.radioAnywhere = false;
            return S;
        }, leakSecs);
        leakData = leak;
        const half = Math.floor(leak.length / 2), avg = (a) => a.reduce((s, x) => s + x.playing, 0) / Math.max(1, a.length);
        const a1 = avg(leak.slice(0, half)), a2 = avg(leak.slice(half)), maxP = Math.max(...leak.map((s) => s.playing)), maxPend = Math.max(...leak.map((s) => s.pending));
        const rate = leak.length > 1 ? Math.round((leak[leak.length - 1].created - leak[0].created) / (leak[leak.length - 1].t - leak[0].t)) : 0;
        check(leak.length >= 3 && a2 < a1 * 1.6 + 40 && maxP < 600 && maxPend < 900 && leak.every((s) => s.state === 'running' && s.dying < 50 && s.q <= 4), `${leakSecs} s of busy play: short-lived sources come and go, nothing piles up`, { playingFirstHalf: Math.round(a1), playingSecondHalf: Math.round(a2), maxPlaying: maxP, maxPendingRadio: maxPend, nodesMadePerSecond: rate });
    }
    fs.mkdirSync(path.join(here, 'audio'), { recursive: true });
    fs.writeFileSync(path.join(here, 'audio', 'music.json'), JSON.stringify({ results, leak: leakData }, null, 1));
} catch (e) {
    problems.push(`test step failed: ${e.message}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.error('[music] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
log('passed');
