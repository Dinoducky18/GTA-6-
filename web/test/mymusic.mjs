// My Music (audio/mymusic.js, the phone's Spotify app): the player's own songs.
// Three short WAV files are made here (tones and noise; one with a RIFF INFO tag, one with an
// "id3 " chunk, one with only a name "Artist - Title.wav"), added through the app's "Add songs"
// button and the browser's file chooser (Playwright's setFiles: the same as setInputFiles),
// and it checks:
//   - the titles and artists come from the tags, else the name
//   - the station plays: the <audio> element's time moves on, the radio's HUD says
//     "Now playing: <title> - <artist>", sound comes out of the game's music bus (an analyser
//     on it), and with the Music volume at 0 nothing does (the game's graph and volume apply)
//   - pause, next, shuffle, remove a song
//   - in a car (the car radio's station), after switching characters it plays on
//   - the page reloaded: the songs are still there (IndexedDB) and play
//   - storage refused (IndexedDB made to fail, as in some private windows): the app says the
//     songs play for this session only, and they do
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/mymusic.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'mymusic');
fs.mkdirSync(shotDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(path.resolve(here, 'shots'), 'mymusic-files-'));
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[mymusic] ${s}`);
const deadline = setTimeout(() => { console.error('[mymusic] timed out'); process.exit(3); }, 14 * 60 * 1000);

// ---------------------------------------------------------------- the files
function wav(seconds, gen, chunks = []) {
    const sr = 22050, n = Math.round(sr * seconds), data = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(gen(i / sr) * 20000))), i * 2);
    const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10); fmt.writeUInt32LE(sr, 12); fmt.writeUInt32LE(sr * 2, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
    const dh = Buffer.alloc(8); dh.write('data', 0); dh.writeUInt32LE(data.length, 4);
    const body = Buffer.concat([Buffer.from('WAVE'), fmt, dh, data, ...chunks]);
    const h = Buffer.alloc(8); h.write('RIFF', 0); h.writeUInt32LE(body.length, 4);
    return Buffer.concat([h, body]);
}
const chunk = (id, buf) => { const pad = buf.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0); const h = Buffer.alloc(8); h.write(id, 0); h.writeUInt32LE(buf.length, 4); return Buffer.concat([h, buf, pad]); };
const zs = (s) => { const b = Buffer.from(`${s}\0`, 'utf8'); return b.length & 1 ? Buffer.concat([b, Buffer.alloc(1)]) : b; };
const infoList = chunk('LIST', Buffer.concat([Buffer.from('INFO'), chunk('INAM', zs('Sine Song')), chunk('IART', zs('Test Tones'))]));
const ss = (v) => Buffer.from([(v >> 21) & 127, (v >> 14) & 127, (v >> 7) & 127, v & 127]);
const frame = (id, s) => { const d = Buffer.concat([Buffer.from([0]), Buffer.from(s, 'latin1')]); const h = Buffer.alloc(10); h.write(id, 0); h.writeUInt32BE(d.length, 4); return Buffer.concat([h, d]); };
const fr = Buffer.concat([frame('TIT2', 'Noise Waltz'), frame('TPE1', 'Static Band')]);
const id3 = chunk('id3 ', Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0]), ss(fr.length), fr]));
const files = [
    [path.join(tmp, 'track01.wav'), wav(8, (t) => 0.7 * Math.sin(2 * Math.PI * 330 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 2 * t)), [infoList])],
    [path.join(tmp, 'track02.wav'), wav(8, (t) => { const x = Math.sin(t * 12345.6) * 43758.5; return 0.5 * (x - Math.floor(x) - 0.5) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * t)); }, [id3])],
    [path.join(tmp, 'Chord Person - Three Notes.wav'), wav(8, (t) => 0.3 * (Math.sin(2 * Math.PI * 262 * t) + Math.sin(2 * Math.PI * 330 * t) + Math.sin(2 * Math.PI * 392 * t)))],
];
for (const [p, b] of files) fs.writeFileSync(p, b);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
let page;
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 180000) => page.waitForFunction(fn, arg, { timeout });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const key = async (code, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(code); };
const snap = async (name) => { const el = await page.$('#ph-body'); if (el) await el.screenshot({ path: path.join(shotDir, `${name}.png`) }); };
const open = async (refuse) => {
    page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    if (refuse) await page.addInitScript(() => { const o = indexedDB.open.bind(indexedDB); indexedDB.open = () => { throw new DOMException('refused for the test', 'SecurityError'); }; void o; });
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing');
    await ev(() => { const g = window.__NH; g.settings.autosave = 0; if (g.police) g.police.wanted = 0; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.noDraw = true;
        // an analyser on the music bus (the radio, after its speakers, the room and the volume)
        const A = g.audio, an = A.ctx.createAnalyser(); an.fftSize = 2048; A.music.connect(an); window.__an = an;
        window.__level = () => { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };
    });
    await until(() => window.__NH.audio.radio.mine && window.__NH.audio.radio.mine.stored !== null, null, 30000);
};
const mine = () => ev(() => { const m = window.__NH.audio.radio.mine, A = window.__NH.audio; return { n: m.songs.length, songs: m.songs.map((s) => `${s.title} | ${s.artist}`), cur: m.cur, playing: m.playing, t: m.el ? +m.el.currentTime.toFixed(2) : -1, want: m.wantPlay, shuffle: m.shuffle, stored: m.stored, note: m.note, station: A.station, hud: document.getElementById('radio').textContent }; });
const level = async () => { let mx = 0; for (let i = 0; i < 6; i++) { mx = Math.max(mx, await ev(() => window.__level())); await page.waitForTimeout(150); } return mx; };
const openSpotify = async () => { if (!(await ev(() => window.__NH.phone.isOpen))) { await key('KeyT'); await until(() => window.__NH.phone.isOpen); } await ev(() => window.__NH.phone.openApp('radio')); };
const pick = async (sel) => { await ev((s) => { const ph = window.__NH.phone; const i = ph.items.findIndex((t) => t.matches(s)); ph.focus(i, true); }, sel); await key('Enter'); };

try {
    await open(false);
    const r0 = await ev(() => window.__NH.audio.radio.mine.songs.length);
    // a fresh browser profile: nothing yet
    check(r0 === 0, `no songs before any were added (${r0})`);
    await ev(() => { window.__NH.noDraw = false; });
    await openSpotify();
    await frames(2);
    await snap('01_empty');
    // Add songs: the app's button opens the file chooser
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), pick('[data-act="add"]')]);
    check(chooser.isMultiple(), 'the file chooser takes several files');
    await chooser.setFiles(files.map((f) => f[0]));
    await until(() => window.__NH.audio.radio.mine.songs.length === 3, null, 30000);
    let m = await mine();
    log(`added: ${JSON.stringify(m.songs)} stored ${m.stored}`);
    check(m.songs.includes('Sine Song | Test Tones'), 'title and artist from a WAV INFO tag');
    check(m.songs.includes('Noise Waltz | Static Band'), 'title and artist from an ID3 tag');
    check(m.songs.includes('Three Notes | Chord Person'), 'title and artist from the name "Chord Person - Three Notes.wav"');
    check(m.stored === true, 'kept in the browser (IndexedDB)');
    // play My Music through earphones (on foot or in the car: the game starts in the car)
    const MY = await ev(() => window.__NH.audio.radio.loopCount());
    await pick(`[data-station="${MY}"]`);
    await until(() => window.__NH.audio.radio.mine.playing && window.__NH.audio.radio.mine.el.currentTime > 0.5, null, 60000);
    await frames(3);
    m = await mine();
    log(`playing: ${JSON.stringify(m)}`);
    check(m.playing && m.t > 0.5, `the song plays (the element at ${m.t} s)`);
    check(/Now playing: .+ - .+/.test(m.hud), `the radio's HUD says what is playing ("${m.hud.replace(/\n/g, ' / ')}")`);
    await snap('02_playing');
    const on = await level();
    await ev(() => { const g = window.__NH; g.settings.music = 0; g.audio.setVolume(g.settings.volume, 0); });
    await page.waitForTimeout(800);
    const muted = await level();
    await ev(() => { const g = window.__NH; g.settings.music = 0.5; g.audio.setVolume(g.settings.volume, 0.5); });
    log(`music bus: ${on.toFixed(4)} RMS playing, ${muted.toFixed(5)} with Music volume 0`);
    check(on > 0.001, `sound comes out of the game's music bus (RMS ${on.toFixed(4)})`);
    check(muted < on * 0.1, `the Music volume applies (RMS ${muted.toFixed(5)} at 0)`);
    // pause, play, next, shuffle
    const t0 = (await mine()).cur;
    await pick('[data-ctl="pause"]');
    await page.waitForTimeout(400);
    m = await mine();
    check(!m.playing && !m.want && /paused/.test(m.hud), `Pause pauses (${JSON.stringify({ p: m.playing, hud: m.hud })})`);
    await pick('[data-ctl="play"]');
    await until(() => window.__NH.audio.radio.mine.playing, null, 20000);
    await pick('[data-ctl="next"]');
    await until((c) => window.__NH.audio.radio.mine.cur !== c && window.__NH.audio.radio.mine.playing, t0, 20000);
    check(true, 'Next plays the next song');
    await pick('[data-ctl="shuffle"]');
    check((await mine()).shuffle, 'Shuffle switches on');
    // in the car: the car radio's station; switching characters
    await key('KeyT'); await until(() => !window.__NH.phone.isOpen);
    await ev(() => { const g = window.__NH, ph = g.phone; ph.earphones = false; g.audio.radioAnywhere = false; });
    await frames(4);
    const inCar = await ev(() => ({ mode: window.__NH.mode, playing: window.__NH.audio.radio.mine.playing }));
    check(inCar.mode !== 'drive' || inCar.playing, `in the car the car radio plays My Music (${JSON.stringify(inCar)})`);
    const sw = await ev(() => { const g = window.__NH; const ok = g.switchCharacter((g.who + 1) % 4); return { ok, who: g.who }; });
    await frames(6);
    await ev(() => { const g = window.__NH; g.phone.earphones = true; g.audio.radioAnywhere = true; g.audio.station = g.audio.radio.loopCount(); });
    await until(() => window.__NH.audio.radio.mine.playing, null, 30000).catch(() => {});
    check((await mine()).playing, `after switching characters (${JSON.stringify(sw)}) it plays on`);
    // remove a song
    await openSpotify();
    await pick('[data-song="2"]');
    await pick('[data-act="remove"]');
    await until(() => window.__NH.audio.radio.mine.songs.length === 2, null, 20000);
    check(true, 'a song is removed from its own screen');
    await snap('03_after_remove');
    // drag and drop on the window: a song and a broken file
    await key('KeyT').catch(() => {});
    await until(() => !window.__NH.phone.isOpen, null, 20000).catch(() => {});
    const b64 = files[2][1].toString('base64');
    const before = (await mine()).n;
    await ev((b) => {
        const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const dt = new DataTransfer();
        dt.items.add(new File([u], 'Dropped Artist - Dropped Song.wav', { type: 'audio/wav' }));
        dt.items.add(new File([new Uint8Array(4000).fill(7)], 'broken.mp3', { type: 'audio/mpeg' }));
        window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true }));
        window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, b64);
    await until((n) => window.__NH.audio.radio.mine.songs.length === n + 1 && window.__NH.phone.dropped >= 1, before, 30000).catch(() => {});
    const dr = await ev(() => { const m = window.__NH.audio.radio.mine; return { n: m.songs.length, last: m.songs[m.songs.length - 1].title, failed: m.failed, toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | ') }; });
    log(`drop: ${JSON.stringify(dr)}`);
    check(dr.n === before + 1 && dr.last === 'Dropped Song', `a file dropped on the window is added (${dr.n}, "${dr.last}")`);
    check(dr.failed.length === 1 && dr.failed[0].name === 'broken.mp3' && /could not be read/.test(dr.toast), `a file that cannot be read is named, with why (${JSON.stringify(dr.failed)})`);
    // Artists: an artist's own shuffle
    await openSpotify();
    await pick('[data-act="artists"]');
    const arts = await ev(() => window.__NH.phone.items.map((t) => t.dataset.artist).filter(Boolean));
    check(arts.includes('Dropped Artist') && arts.includes('Test Tones') && arts.includes('Static Band'), `the Artists view lists the artists from the tags (${arts.join(', ')})`);
    await pick('[data-artist="Test Tones"]');
    await snap('05_artist');
    await pick('[data-act="shuffle-artist"]');
    await until(() => window.__NH.audio.radio.mine.playing, null, 30000).catch(() => {});
    const ar = await ev(() => { const m = window.__NH.audio.radio.mine; return { only: m.only, cur: m.songs[m.cur] && m.songs[m.cur].artist, pool: m.pool().map((i) => m.songs[i].artist) }; });
    check(ar.only === 'Test Tones' && ar.cur === 'Test Tones' && ar.pool.every((x) => x === 'Test Tones'), `an artist's shuffle plays only their songs (${JSON.stringify(ar)})`);
    await ev(() => window.__NH.audio.radio.mine.setShuffle(false));
    // the settings' My Music section lists the songs with Remove buttons
    const st = await ev(() => { const b = document.getElementById('mymusic-settings'); return b ? { songs: b.querySelectorAll('[data-song]').length, add: [...b.querySelectorAll('button')].some((x) => x.textContent === 'Add songs') } : null; });
    check(st && st.songs >= 3 && st.add, `the settings have a My Music section with the songs and Add songs (${JSON.stringify(st)})`);
    // Outside music: the game's radio silent
    await ev(() => { const g = window.__NH; g.settings.outsideMusic = true; });
    await frames(4); await page.waitForTimeout(700);
    const om = await ev(() => ({ hud: document.getElementById('radio').textContent, gain: window.__NH.audio.music.gain.value, playing: window.__NH.audio.radio.mine.playing }));
    check(/outside music/.test(om.hud) && om.gain < 0.01 && !om.playing, `Outside music silences the game's radio (${JSON.stringify(om)})`);
    await ev(() => { window.__NH.settings.outsideMusic = false; });
    // every car plays My Music: out of the car and in again
    await key('KeyT').catch(() => {}); await until(() => !window.__NH.phone.isOpen, null, 20000).catch(() => {});
    await ev(() => { const g = window.__NH; g.settings.myMusicDefault = true; g.phone.earphones = false; g.audio.radioAnywhere = false; g.audio.station = 0; });
    const wasDrive = await ev(() => window.__NH.mode === 'drive');
    if (wasDrive) { await ev(() => { const v = window.__NH.vehicle; v.vel.set(0, 0, 0); v.controls.handbrake = 1; }); await key('KeyF'); await until(() => window.__NH.mode === 'foot' && !window.__NH.people.seq.active, null, 240000).catch(() => {}); }
    await ev(() => { window.__NH.audio.station = 0; });
    for (let k = 0; k < 4 && !(await ev(() => window.__NH.mode === 'drive')); k++) {
        await until(() => !window.__NH.people.seq.active, null, 120000).catch(() => {});
        await frames(3);
        await key('KeyF');
        await until(() => window.__NH.mode === 'drive' && !window.__NH.people.seq.active, null, 60000).catch(() => {});
    }
    await frames(3);
    const dc = await ev(() => ({ mode: window.__NH.mode, station: window.__NH.audio.station, my: window.__NH.audio.radio.loopCount() }));
    check(dc.mode === 'drive' && dc.station === dc.my, `getting into a car puts the radio on My Music (${JSON.stringify(dc)})`);
    await ev(() => { window.__NH.settings.myMusicDefault = false; });
    // a Spotify link: Spotify's own embed, from a page opened as a file
    await openSpotify();
    page.once('dialog', (d) => d.accept('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'));
    await pick('[data-act="paste"]');
    await until(() => { const P = window.__NH.phone; return P.view && P.view.title === 'Spotify link'; }, null, 20000).catch(() => {});
    await page.waitForTimeout(10000);
    const em = await ev(() => { const f = document.querySelector('#spotify-embed iframe'); return { iframe: !!f, src: f ? f.src : '', saved: JSON.parse(localStorage.getItem('sbs.spotify.links') || '[]').length, note: [...document.querySelectorAll('#ph-screen .ph-note')].map((n) => n.textContent).join(' | '), browser: !!document.querySelector('[data-act="browser"]') }; });
    let inside = 'not reachable';
    const fr = page.frames().find((f) => /open\.spotify\.com\/embed/.test(f.url()));
    if (fr) { try { inside = `${(await fr.evaluate(() => document.body ? document.body.innerText.length : -1))} characters of text`; } catch (e) { inside = `error: ${String(e.message || e).slice(0, 80)}`; } }
    log(`Spotify embed from file://: ${JSON.stringify(em)}; inside the frame: ${inside}`);
    check(em.iframe && em.src === 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M' && em.saved === 1 && em.browser, `a pasted link makes Spotify's embed, saves the link and offers it for the browser (${JSON.stringify(em)})`);
    await snap('06_spotify_link');
    fs.writeFileSync(path.join(shotDir, 'embed_result.txt'), `iframe src ${em.src}\nnote on screen: ${em.note}\ninside the frame: ${inside}\n`);
    await key('KeyT'); await until(() => !window.__NH.phone.isOpen, null, 20000).catch(() => {});
    const kept = await ev(() => ({ iframe: !!document.querySelector('#spotify-embed iframe'), left: document.getElementById('spotify-embed').style.left }));
    check(kept.iframe && kept.left === '-10000px', `the embed stays alive, out of sight, while the phone is put away (${JSON.stringify(kept)})`);
    // reload: still there, and it plays
    await page.close();
    await open(false);
    m = await mine();
    log(`after a reload: ${JSON.stringify(m.songs)}`);
    check(m.n === 3 && m.stored, `after a reload the songs are still there (${m.n})`);
    await ev(() => { const g = window.__NH; g.phone.earphones = true; g.audio.radioAnywhere = true; g.audio.station = g.audio.radio.loopCount(); });
    await until(() => window.__NH.audio.radio.mine.playing && window.__NH.audio.radio.mine.el.currentTime > 0.3, null, 60000).catch(() => {});
    check((await mine()).playing, 'and they play');
    await page.close();
    // storage refused: for this session only
    await open(true);
    m = await mine();
    check(m.stored === false && /session only/.test(m.note), `storage refused: the app says so ("${m.note}")`);
    await ev(() => { window.__NH.noDraw = false; });
    await openSpotify();
    const [ch2] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), pick('[data-act="add"]')]);
    await ch2.setFiles([files[0][0]]);
    await until(() => window.__NH.audio.radio.mine.songs.length === 1, null, 30000);
    await ev(() => { const g = window.__NH; g.phone.earphones = true; g.audio.radioAnywhere = true; g.audio.station = g.audio.radio.loopCount(); });
    await until(() => window.__NH.audio.radio.mine.playing, null, 60000).catch(() => {});
    check((await mine()).playing, 'and the song plays for the session');
    await ev(() => window.__NH.phone.render());
    await frames(2);
    await snap('04_session_only');
} catch (e) {
    problems.push(`test error: ${e.stack || e}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
    fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(problems.length ? `\n[mymusic] ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}` : '\n[mymusic] all checks passed');
process.exit(problems.length ? 1 : 0);
