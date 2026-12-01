// "Play a link" (game/linkplayer.js, audio/links.js): a pasted Spotify, YouTube, SoundCloud or
// audio-file link plays inside the game.
//
// Part 1, in Node: the link parser on many shapes of link for every service, bad and unsafe input,
//   and the recent-links list (ten at most) against a stand-in localStorage.
// Part 2, the game (the lite build, opened as a file), with the services MOCKED (Playwright routes:
//   the services' API scripts are replaced by small stand-ins, their iframes by a blank page, the
//   audio files by WAV files made here), so the checks do not depend on the network:
//   - nothing is made before a link is pasted
//   - Ctrl+V with the phone out opens the card; Ctrl+V with neither the phone nor the pause menu
//     open does nothing; Ctrl+V in the pause menu works
//   - Spotify (the preview hint), YouTube (title, volume from the game's settings, next and
//     previous in a playlist), YouTube error 153 (the message and "Open on YouTube"), SoundCloud
//     (title, volume) and its error, an audio file with CORS (into the game's graph: sound on the
//     music bus) and without (plays plainly), a link with no extension that is audio (Content-Type)
//   - the radio: on "Link" while a link plays, the game's station silent; tuning away pauses the
//     link and tuning back plays it; closing gives the old station back; getting into a car keeps it
//   - bad text and unsupported pages: the friendly message and "Open in browser"
//   - minimise, close (everything removed), recent links kept over a reload (ten at most), the
//     phone's "Play a link" screen and Settings' My Music box
//   - services blocked (every request refused): no page errors, the card says something useful
// Part 3, the REAL services (needs the network; skipped with NH_NET=0): from the file, and from
//   http://localhost (as a website would be), what plays; written to shots/musiclink/real.txt.
//   Not counted as failures (the network can be blocked); reported.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/musiclink.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'musiclink');
fs.mkdirSync(shotDir, { recursive: true });
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[musiclink] ${s}`);
const deadline = setTimeout(() => { console.error('[musiclink] timed out'); process.exit(3); }, 38 * 60 * 1000);

// ================================================================ part 1: the parser
log('part 1: the link parser');
const L = await import(pathToFileURL(path.resolve(here, '..', 'src', 'audio', 'links.js')).href);
const SP = '4uLU6hMCjMI75M1A2tKUQC', YT = 'dQw4w9WgXcQ', PL = 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG';
const cases = [
    // [text, service, extra fields to match]
    [`https://open.spotify.com/track/${SP}`, 'spotify', { kind: 'track', id: SP, uri: `spotify:track:${SP}` }],
    [`https://open.spotify.com/track/${SP}?si=abc123&utm_source=copy`, 'spotify', { kind: 'track', url: `https://open.spotify.com/track/${SP}` }],
    [`https://open.spotify.com/intl-de/album/1DFixLWuPkv3KT3TnV35m3`, 'spotify', { kind: 'album' }],
    [`open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M`, 'spotify', { kind: 'playlist' }],
    [`https://open.spotify.com/artist/0OdUWJ0sBjDrqHygGUXeCF`, 'spotify', { kind: 'artist' }],
    [`https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ`, 'spotify', { kind: 'episode' }],
    [`https://open.spotify.com/show/5CfCWKI5pZ28U0uOzXkDHe`, 'spotify', { kind: 'show' }],
    [`https://open.spotify.com/embed/track/${SP}`, 'spotify', { kind: 'track' }],
    [`spotify:track:${SP}`, 'spotify', { kind: 'track', id: SP }],
    [`spotify:album:1DFixLWuPkv3KT3TnV35m3`, 'spotify', { kind: 'album' }],
    [`spotify:user:someone:playlist:37i9dQZF1DXcBWIGoYBM5M`, 'spotify', { kind: 'playlist' }],
    [`Listen to this! https://open.spotify.com/track/${SP}?si=x, so good`, 'spotify', { id: SP }],
    [`https://spotify.link/AbCdEf`, 'web', { note: 'spotify-short' }],
    [`https://open.spotify.com/genre/pop`, 'web', { note: 'spotify' }],
    [`https://www.youtube.com/watch?v=${YT}`, 'youtube', { kind: 'video', id: YT, list: '' }],
    [`https://youtube.com/watch?v=${YT}&feature=share`, 'youtube', { id: YT }],
    [`https://m.youtube.com/watch?v=${YT}`, 'youtube', { id: YT }],
    [`https://youtu.be/${YT}`, 'youtube', { id: YT }],
    [`https://youtu.be/${YT}?si=xyz&t=43`, 'youtube', { id: YT, start: 43 }],
    [`https://www.youtube.com/watch?v=${YT}&t=1m30s`, 'youtube', { start: 90 }],
    [`https://www.youtube.com/shorts/${YT}`, 'youtube', { id: YT, short: true }],
    [`https://www.youtube.com/live/${YT}`, 'youtube', { id: YT }],
    [`https://www.youtube.com/embed/${YT}`, 'youtube', { id: YT }],
    [`https://www.youtube-nocookie.com/embed/${YT}`, 'youtube', { id: YT }],
    [`https://www.youtube.com/watch?v=${YT}&list=${PL}&index=3`, 'youtube', { id: YT, list: PL, kind: 'video' }],
    [`https://www.youtube.com/playlist?list=${PL}`, 'youtube', { kind: 'playlist', id: '', list: PL }],
    [`https://music.youtube.com/watch?v=${YT}&list=RDAMVM${YT}`, 'youtube', { music: true, id: YT }],
    [`https://music.youtube.com/playlist?list=OLAK5uy_kVh2VsAB3VvQ8eK7i6aWbzH6F8w9xPgk8`, 'youtube', { music: true, kind: 'playlist' }],
    [`youtu.be/${YT}`, 'youtube', { id: YT }],
    [`https://www.youtube.com/@somechannel`, 'web', { note: 'youtube' }],
    [`https://www.youtube.com/watch?v=short`, 'web', { note: 'youtube' }],
    [`https://soundcloud.com/forss/flickermood`, 'soundcloud', { kind: 'track', url: 'https://soundcloud.com/forss/flickermood' }],
    [`https://soundcloud.com/forss/flickermood?in=x/sets/y&si=abc`, 'soundcloud', { kind: 'track', url: 'https://soundcloud.com/forss/flickermood' }],
    [`https://m.soundcloud.com/forss/flickermood`, 'soundcloud', { kind: 'track' }],
    [`https://soundcloud.com/forss/sets/soundtracks`, 'soundcloud', { kind: 'set', url: 'https://soundcloud.com/forss/sets/soundtracks' }],
    [`https://soundcloud.com/forss`, 'soundcloud', { kind: 'user' }],
    [`https://soundcloud.com/forss/private-track/s-AbC123`, 'soundcloud', { kind: 'track', url: 'https://soundcloud.com/forss/private-track/s-AbC123' }],
    [`https://on.soundcloud.com/AbCd1`, 'soundcloud', { kind: 'short' }],
    [`https://soundcloud.com/discover`, 'web', { note: 'soundcloud' }],
    [`https://example.com/music/song.mp3`, 'audio', { ext: 'mp3', name: 'song.mp3' }],
    [`https://example.com/a/b/Track%2001.m4a?token=1#frag`, 'audio', { ext: 'm4a', url: 'https://example.com/a/b/Track%2001.m4a?token=1' }],
    [`http://example.com/x.OGG`, 'audio', { ext: 'ogg' }],
    [`https://example.com/x.wav`, 'audio', { ext: 'wav' }],
    [`https://example.com/x.flac`, 'audio', { ext: 'flac' }],
    [`https://example.com/x.opus`, 'audio', { ext: 'opus' }],
    [`https://example.com/stream`, 'web', {}],
    [`https://example.com/page.html`, 'web', {}],
];
for (const [t, svc, extra] of cases) {
    const r = L.parseMediaLink(t);
    const ok = r && r.service === svc && Object.entries(extra).every(([k, v]) => r[k] === v);
    check(ok, `parse ${t.slice(0, 70)} -> ${svc} ${JSON.stringify(extra)}${ok ? '' : ` (got ${JSON.stringify(r)})`}`);
}
for (const bad of ['', '   ', 'hello there', 'javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'ftp://example.com/a.mp3', 'https://user:pass@example.com/a.mp3', 'spotify:track:<script>', 'spotify:track:short', `<img src=x onerror=alert(1)>`, 'vbscript:msgbox', 'chrome://settings']) {
    check(L.parseMediaLink(bad) === null, `refused: ${JSON.stringify(bad)}`);
}
// injection inside a URL stays inside the URL parser's encoding
const inj = L.parseMediaLink('https://example.com/"><script>alert(1)</script>.mp3');
check(!inj || !/[<>"]/.test(inj.url), `quotes and brackets in a link are encoded (${inj && inj.url})`);
// recent links against a stand-in localStorage
{
    const mem = new Map();
    globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
    mem.set('sbs.spotify.links', JSON.stringify([{ url: `https://open.spotify.com/track/${SP}` }]));
    check(L.recentLinks().length === 1 && L.recentLinks()[0].service === 'spotify', 'the old Spotify links come along into the recent links');
    for (let i = 0; i < 14; i++) L.rememberLink(L.parseMediaLink(`https://example.com/song${i}.mp3`), `Song ${i}`);
    const r = L.recentLinks();
    check(r.length === 10 && r[0].url === 'https://example.com/song13.mp3' && r[0].title === 'Song 13', `ten recent links at most, newest first (${r.length}, ${r[0] && r[0].url})`);
    L.rememberLink(L.parseMediaLink('https://example.com/song5.mp3'));
    check(L.recentLinks()[0].url === 'https://example.com/song5.mp3' && L.recentLinks()[0].title === 'Song 5' && L.recentLinks().length === 10, 'a link played again moves to the top and keeps its title');
    mem.set('sbs.links.recent', '{broken json');
    check(Array.isArray(L.recentLinks()), 'a broken list reads as empty, not an error');
    mem.set('sbs.links.recent', JSON.stringify([{ url: 'javascript:alert(1)' }, { url: 'https://youtu.be/dQw4w9WgXcQ', title: 'x'.repeat(500) }]));
    const rr = L.recentLinks();
    check(rr.length === 1 && rr[0].title.length === 120, 'a stored bad link is dropped and long titles are cut');
    delete globalThis.localStorage;
}

// ================================================================ part 2: the game, services mocked
log('part 2: the game, the services mocked');
function wav(seconds, freq) {
    const sr = 22050, n = Math.round(sr * seconds), data = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * 16000), i * 2);
    const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10); fmt.writeUInt32LE(sr, 12); fmt.writeUInt32LE(sr * 2, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
    const dh = Buffer.alloc(8); dh.write('data', 0); dh.writeUInt32LE(data.length, 4);
    const body = Buffer.concat([Buffer.from('WAVE'), fmt, dh, data]);
    const h = Buffer.alloc(8); h.write('RIFF', 0); h.writeUInt32LE(body.length, 4);
    return Buffer.concat([h, body]);
}
const WAV = wav(20, 440);
const MOCK_YT = `window.__ytCalls=window.__ytCalls||[];window.YT={Player:function(el,o){var self=this,mode=window.__ytMode||'ok';window.__ytCalls.push(['new',el&&el.src||'']);
this.setVolume=function(v){window.__ytCalls.push(['vol',v])};this.mute=function(){window.__ytCalls.push(['mute'])};this.unMute=function(){};
this.playVideo=function(){window.__ytCalls.push(['play']);if(mode==='ok')setTimeout(function(){o.events.onStateChange({data:1})},10)};
this.pauseVideo=function(){window.__ytCalls.push(['pause']);setTimeout(function(){o.events.onStateChange({data:2})},10)};
this.nextVideo=function(){window.__ytCalls.push(['next'])};this.previousVideo=function(){window.__ytCalls.push(['prev'])};
this.getVideoData=function(){return{title:'Mock Video Title'}};this.destroy=function(){window.__ytCalls.push(['destroy'])};
setTimeout(function(){o.events.onReady({target:self});if(mode==='153')setTimeout(function(){o.events.onError({data:153})},30);if(mode==='150')setTimeout(function(){o.events.onError({data:150})},30)},40)}};
if(window.onYouTubeIframeAPIReady)window.onYouTubeIframeAPIReady();`;
const MOCK_SP = `window.__spCalls=window.__spCalls||[];setTimeout(function(){window.onSpotifyIframeApiReady({createController:function(el,o,cb){var f=document.createElement('iframe');f.dataset.uri=o.uri;el.replaceWith(f);var L={};
var fire=function(n,d){(L[n]||[]).forEach(function(fn){fn({data:d})})};
var c={addListener:function(n,fn){(L[n]=L[n]||[]).push(fn)},play:function(){window.__spCalls.push('play');fire('playback_update',{isPaused:false,duration:29700,position:0})},resume:function(){window.__spCalls.push('resume');fire('playback_update',{isPaused:false,duration:29700,position:500})},
pause:function(){window.__spCalls.push('pause');fire('playback_update',{isPaused:true,duration:29700,position:1000})},destroy:function(){window.__spCalls.push('destroy');f.remove()}};
cb(c);setTimeout(function(){fire('ready',{})},20)}})},0);`;
const MOCK_SC = `window.__scCalls=window.__scCalls||[];window.SC={Widget:Object.assign(function(f){var B={};var fire=function(e){(B[e]||[]).forEach(function(fn){fn()})};window.__scCalls.push(['new',f.src]);
return{bind:function(e,fn){(B[e]=B[e]||[]).push(fn);if(e==='ready')setTimeout(function(){fn();if(window.__scMode==='error')fire('error')},20)},unbind:function(e){delete B[e]},
play:function(){window.__scCalls.push('play');fire('play')},pause:function(){window.__scCalls.push('pause');fire('pause')},next:function(){window.__scCalls.push('next')},prev:function(){window.__scCalls.push('prev')},
setVolume:function(v){window.__scCalls.push(['vol',v])},getCurrentSound:function(cb){cb({title:'Mock Sound',user:{username:'Mock Artist'}})}}},{Events:{READY:'ready',PLAY:'play',PAUSE:'pause',FINISH:'finish',ERROR:'error',PLAY_PROGRESS:'playProgress'}})};`;
const BLANK = '<!doctype html><title>mock player</title><body style="background:#123;color:#fff;font:12px sans-serif">mock player</body>';
const seen = [];
async function mockRoutes(ctx, mode) {
    await ctx.route(/^https?:\/\/([a-z0-9-]+\.)*(youtube\.com|youtube-nocookie\.com|ytimg\.com|spotify\.com|scdn\.co|soundcloud\.com|sndcdn\.com|audio\.test|example\.test)\//, async (route) => {
        const u = route.request().url();
        seen.push(u);
        if (mode === 'blocked') return route.abort('blockedbyclient');
        const js = (body) => route.fulfill({ status: 200, contentType: 'application/javascript', body });
        if (u.startsWith('https://www.youtube.com/iframe_api')) return js(MOCK_YT);
        if (u.startsWith('https://open.spotify.com/embed/iframe-api/v1')) return js(MOCK_SP);
        if (u.startsWith('https://w.soundcloud.com/player/api.js')) return js(MOCK_SC);
        return route.fulfill({ status: 200, contentType: 'text/html', body: BLANK });
    });
}

// the audio files from a real local server: Playwright's route.fulfill adds CORS headers by itself, so
// "a server that does not allow CORS" can only be a real one
const audioSrv = http.createServer((q, res) => {
    const p = q.url.split('?')[0];
    if (p === '/cors.wav' || p === '/stream') { res.writeHead(200, { 'content-type': 'audio/wav', 'access-control-allow-origin': '*', 'content-length': WAV.length }); res.end(q.method === 'HEAD' ? undefined : WAV); return; }
    if (p === '/nocors.wav') { res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': WAV.length }); res.end(q.method === 'HEAD' ? undefined : WAV); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('no');
});
await new Promise((r) => audioSrv.listen(0, '127.0.0.1', r));
const AU = `http://127.0.0.1:${audioSrv.address().port}`;
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await playwright.chromium.launch({ args: ARGS });
let ctx, page;
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout });
const soft = (p) => p.catch(() => null);
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n, 120000); };
const key = async (code, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(code); };
const info = () => ev(() => window.__NH.linkPlayer.info());
const radio = () => ev(() => { const A = window.__NH.audio; return { station: A.station, anywhere: A.radioAnywhere, hud: document.getElementById('radio').textContent, nextBeat: A.nextBeat }; });
const snap = async (name) => { await page.screenshot({ path: path.join(shotDir, `${name}.png`) }); };
// a synthetic paste (the same event the browser sends for Ctrl+V; used where the real clipboard is not wanted)
const pasteEvent = (text) => ev((t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
const phoneOut = async (want) => { const o = await ev(() => window.__NH.phone.isOpen); if (o !== want) { await ev(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await key('KeyT'); await until((w) => window.__NH.phone.isOpen === w, want, 20000); } };
async function boot(mode) {
    ctx = await browser.newContext({ viewport: { width: 1100, height: 680 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await mockRoutes(ctx, mode);
    page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`page error (${mode}): ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && /linkplayer|links\.js/.test(m.text())) problems.push(`console error (${mode}): ${m.text()}`); });
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 120000);
    await ev(() => { const g = window.__NH; g.settings.autosave = 0; if (g.police) g.police.wanted = 0; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        const A = g.audio, an = A.ctx.createAnalyser(); an.fftSize = 2048; A.music.connect(an);
        window.__level = () => { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };
    });
    await frames(3);
}
const level = async () => { let mx = 0; for (let i = 0; i < 8; i++) { mx = Math.max(mx, await ev(() => window.__level())); await page.waitForTimeout(120); } return mx; };

try {
    await boot('mock');
    // ---- nothing before a paste
    const pre = await ev(() => ({ card: !!document.getElementById('linkplayer'), style: !!document.getElementById('linkplayer-style'), scripts: document.querySelectorAll('script[data-linkplayer]').length, lp: !!window.__NH.linkPlayer, iframes: document.querySelectorAll('iframe').length }));
    check(pre.lp && !pre.card && !pre.style && pre.scripts === 0, `nothing of the player is made before a link is pasted (${JSON.stringify(pre)})`);
    // the radio on a station, heard everywhere (earphones)
    await ev(() => { const g = window.__NH; g.phone.earphones = true; g.audio.radioAnywhere = true; g.audio.station = 3; g.audio.radioText = ''; });
    await frames(3);
    // ---- Ctrl+V with neither the phone nor the pause menu: nothing
    await page.evaluate((t) => navigator.clipboard.writeText(t), `https://open.spotify.com/track/${SP}`);
    await page.locator('canvas').first().focus().catch(() => {});
    await key('Control+V');
    await page.waitForTimeout(300);
    check(!(await info()).open, 'Ctrl+V while playing (no phone, no pause menu) does nothing');
    // ---- Ctrl+V with the phone out (the real clipboard and key press): Spotify
    await phoneOut(true);
    await key('Control+V');
    await soft(until(() => window.__NH.linkPlayer.info().open, null, 5000));
    let i1 = await info();
    if (!i1.open) { log('the real Ctrl+V did not reach the page (headless clipboard): the same paste event is sent instead'); await pasteEvent(`https://open.spotify.com/track/${SP}`); }
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 10000));
    i1 = await info();
    const sp = await ev(() => ({ iframe: !!document.querySelector('#linkplayer .lp-stage iframe'), uri: (document.querySelector('#linkplayer .lp-stage iframe') || {}).dataset ? document.querySelector('#linkplayer .lp-stage iframe').dataset.uri : '', calls: window.__spCalls || [], msg: document.querySelector('#linkplayer .lp-msg').textContent, open: (document.querySelector('#linkplayer [data-act="browser"]') || {}).href || '' }));
    check(i1.open && i1.service === 'spotify' && i1.playing && i1.mode === 'api', `Ctrl+V with the phone out plays a Spotify link through Spotify's iFrame API (${JSON.stringify({ open: i1.open, svc: i1.service, playing: i1.playing, mode: i1.mode, stats: i1.stats })})`);
    check(sp.iframe && sp.uri === `spotify:track:${SP}`, `Spotify's player gets the track's URI (${sp.uri})`);
    check(/30-second previews/.test(sp.msg) && i1.preview, `the 30-second preview hint shows ("${sp.msg.slice(0, 60)}...")`);
    check(sp.open === `https://open.spotify.com/track/${SP}`, `"Open in Spotify" is the cleaned link (${sp.open})`);
    let r = await radio();
    check(r.station === 13 && r.anywhere && /Radio: Link/.test(r.hud), `the radio is on "Link" while it plays, the game's station silent (${JSON.stringify(r)})`);
    await snap('01_spotify');
    // pause and play from the card
    await page.click('#linkplayer [data-act="play"]');
    await soft(until(() => !window.__NH.linkPlayer.info().playing, null, 5000));
    check(!(await info()).playing && (await ev(() => window.__spCalls.includes('pause'))), 'the card\'s pause button pauses Spotify');
    await page.click('#linkplayer [data-act="play"]');
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 5000));
    check((await info()).playing, 'and play plays it again');
    // close: everything goes, the radio comes back
    await page.click('#linkplayer [data-act="close"]');
    await frames(3);
    const gone = await ev(() => ({ card: !!document.getElementById('linkplayer'), style: !!document.getElementById('linkplayer-style'), iframes: [...document.querySelectorAll('iframe')].filter((f) => /spotify|youtube|soundcloud/.test(f.src)).length, sp: window.__spCalls.includes('destroy'), iv: window.__NH.linkPlayer.iv || 0 }));
    r = await radio();
    check(!gone.card && !gone.style && gone.iframes === 0 && gone.sp && !gone.iv, `closing removes the card, its style, the player and its timer (${JSON.stringify(gone)})`);
    check(r.station === 3 && r.anywhere, `and the radio comes back on its station (${JSON.stringify(r)})`);

    // ---- YouTube, mocked: plays, title, volume from the settings, playlist next and previous
    await ev(() => { window.__ytMode = 'ok'; window.__NH.settings.volume = 0.8; window.__NH.settings.music = 0.5; });
    await pasteEvent(`https://www.youtube.com/watch?v=${YT}&list=${PL}`);
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 10000));
    let yi = await info();
    const yt = await ev(() => ({ calls: window.__ytCalls, title: document.querySelector('#linkplayer .lp-title').textContent, next: !document.querySelector('#linkplayer [data-act="next"]').hidden, vol: !document.querySelector('#linkplayer .lp-vol').hidden, src: (document.querySelector('#linkplayer iframe') || {}).src || '', sandbox: (document.querySelector('#linkplayer iframe') || { getAttribute: () => '' }).getAttribute('sandbox'), allow: (document.querySelector('#linkplayer iframe') || { getAttribute: () => '' }).getAttribute('allow') }));
    check(yi.service === 'youtube' && yi.playing && yt.title === 'Mock Video Title', `a YouTube link plays, with the title from YouTube's player (${yt.title})`);
    check(yt.src.startsWith(`https://www.youtube.com/embed/${YT}?`) && /enablejsapi=1/.test(yt.src) && new URL(yt.src).searchParams.get('list') === PL, `the YouTube iframe is YouTube's official embed with the API on and the playlist (${yt.src})`);
    check(/allow-scripts/.test(yt.sandbox) && !/allow-top-navigation\b/.test(yt.sandbox) && /autoplay/.test(yt.allow) && !/camera|microphone|geolocation/.test(yt.allow), `the iframe has a sandbox and a short allow list (${yt.sandbox} | ${yt.allow})`);
    const vols = yt.calls.filter((c) => c[0] === 'vol').map((c) => c[1]);
    check(vols.length && vols[vols.length - 1] === 40, `YouTube's volume follows the game's master x music volume (0.8 x 0.5 = ${vols[vols.length - 1]})`);
    await ev(() => { window.__NH.settings.music = 0.25; });
    await page.waitForTimeout(1300);
    const vols2 = (await ev(() => window.__ytCalls)).filter((c) => c[0] === 'vol').map((c) => c[1]);
    check(vols2[vols2.length - 1] === 20, `and changes with the Music volume within a second (${vols2[vols2.length - 1]})`);
    await ev(() => { window.__NH.settings.music = 0.5; });
    check(yt.next && yt.vol, 'next, previous and volume show for a YouTube playlist');
    await page.click('#linkplayer [data-act="next"]'); await page.click('#linkplayer [data-act="prev"]');
    const np = await ev(() => window.__ytCalls.map((c) => c[0]));
    check(np.includes('next') && np.includes('prev'), 'next and previous go to YouTube\'s player');
    // the card's own volume slider
    await ev(() => { const v = document.querySelector('#linkplayer .lp-vol'); v.value = '0.5'; v.dispatchEvent(new Event('input')); });
    const vols3 = (await ev(() => window.__ytCalls)).filter((c) => c[0] === 'vol').map((c) => c[1]);
    check(vols3[vols3.length - 1] === 20 && (await ev(() => localStorage.getItem('sbs.links.volume'))) === '0.5', `the card's own volume slider (and it is remembered) (${vols3[vols3.length - 1]})`);
    await ev(() => { const v = document.querySelector('#linkplayer .lp-vol'); v.value = '1'; v.dispatchEvent(new Event('input')); });
    // tuning the radio away from Link pauses the link; back plays it
    await ev(() => { window.__NH.audio.station = 5; });
    await frames(3); await page.waitForTimeout(200);
    yi = await info();
    check(yi.tunedAway && !yi.playing, `tuning the radio away from "Link" pauses the link (${JSON.stringify({ t: yi.tunedAway, p: yi.playing })})`);
    await ev(() => { window.__NH.audio.station = 13; });
    await frames(3); await page.waitForTimeout(200);
    yi = await info();
    check(!yi.tunedAway && yi.playing, 'tuning back to "Link" plays it on');
    // minimise
    const h0 = await ev(() => document.getElementById('linkplayer').getBoundingClientRect().height);
    await page.click('#linkplayer [data-act="min"]');
    const h1 = await ev(() => ({ h: document.getElementById('linkplayer').getBoundingClientRect().height, min: document.getElementById('linkplayer').classList.contains('min'), stage: document.querySelector('#linkplayer .lp-stage').getBoundingClientRect().height }));
    check(h1.min && h1.h < h0 * 0.6 && h1.stage >= 60, `minimise makes the card a thin strip, the service's player still visible (${Math.round(h0)} -> ${Math.round(h1.h)} px, player ${Math.round(h1.stage)} px)`);
    await snap('02_youtube_minimised');
    await page.click('#linkplayer [data-act="min"]');
    // ---- the phone and the car: put the phone away, get into a car: it plays on
    await phoneOut(false);
    const inCar = await ev(() => window.__NH.mode === 'drive');
    if (!inCar) {
        for (let k = 0; k < 4 && !(await ev(() => window.__NH.mode === 'drive')); k++) {
            await soft(until(() => !window.__NH.people.seq.active, null, 120000));
            await frames(3); await key('KeyF');
            await soft(until(() => window.__NH.mode === 'drive' && !window.__NH.people.seq.active, null, 60000));
        }
    }
    await ev(() => { window.__NH.settings.myMusicDefault = true; });
    await frames(5);
    yi = await info(); r = await radio();
    check((await ev(() => window.__NH.mode)) === 'drive' && yi.playing && r.station === 13 && /Mock Video Title/.test(r.hud), `in a car the link plays on, on the station "Link", the HUD names it (${JSON.stringify({ mode: await ev(() => window.__NH.mode), p: yi.playing, r })})`);
    await ev(() => { window.__NH.settings.myMusicDefault = false; });
    await snap('03_in_car');
    // ---- YouTube error 153 (what a page opened as a file gets)
    await ev(() => { window.__ytMode = '153'; window.__NH.audio.station = 3; });
    await frames(2);
    await key('Escape');
    await soft(until(() => window.__NH.state === 'paused', null, 10000));
    check((await ev(() => window.__NH.state)) === 'paused', 'the pause menu is open');
    await pasteEvent(`https://youtu.be/${YT}`);
    await soft(until(() => window.__NH.linkPlayer.info().state === 'error', null, 10000));
    yi = await info();
    const e153 = await ev(() => ({ msg: document.querySelector('#linkplayer .lp-msg').textContent, a: (document.querySelector('#linkplayer [data-act="browser"]') || {}).textContent || '', href: (document.querySelector('#linkplayer [data-act="browser"]') || {}).href || '', target: (document.querySelector('#linkplayer [data-act="browser"]') || {}).target || '' }));
    check(yi.open && yi.state === 'error' && /error 153/.test(e153.msg) && /GitHub Pages/.test(e153.msg), `Ctrl+V in the pause menu works; YouTube error 153 shows the clear message ("${e153.msg.slice(0, 80)}...")`);
    check(e153.a === 'Open on YouTube' && e153.href === `https://www.youtube.com/watch?v=${YT}` && e153.target === '_blank', `"Open on YouTube" opens the video in a new tab (${e153.href})`);
    r = await radio();
    check(!yi.held && r.station === 3, `a link that cannot play gives the radio back (${JSON.stringify(r)})`);
    await snap('04_youtube_153');
    // error 150 (the owner refuses embedding)
    await ev(() => { window.__ytMode = '150'; });
    await pasteEvent(`https://www.youtube.com/watch?v=${YT}`);
    await soft(until(() => window.__NH.linkPlayer.info().state === 'error', null, 10000));
    check(/does not allow/.test((await info()).msg), 'YouTube error 150: "the owner does not allow it"');
    await key('Escape');
    await soft(until(() => window.__NH.state === 'playing', null, 10000));

    // ---- SoundCloud, mocked
    await ev(() => { window.__scMode = 'ok'; });
    await ev(() => window.__NH.linkPlayer.play('https://soundcloud.com/forss/sets/soundtracks?si=1', 'test'));
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 10000));
    let si = await info();
    const sc = await ev(() => ({ calls: window.__scCalls, src: (document.querySelector('#linkplayer iframe') || {}).src || '' }));
    check(si.service === 'soundcloud' && si.playing && si.title === 'Mock Sound - Mock Artist', `a SoundCloud playlist plays, with its title (${si.title})`);
    check(sc.src.startsWith('https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fforss%2Fsets%2Fsoundtracks&'), `through SoundCloud's widget (${sc.src.slice(0, 90)})`);
    check(sc.calls.some((c) => c[0] === 'vol' && c[1] === 40), 'SoundCloud\'s volume follows the game\'s');
    // (the game has the mouse captured now - pointer lock - so a real click would go to the game: the button is pressed directly)
    await ev(() => document.querySelector('#linkplayer [data-act="next"]').click());
    check((await ev(() => window.__scCalls)).includes('next'), 'next in a SoundCloud playlist');
    await ev(() => { window.__scMode = 'error'; });
    await ev(() => window.__NH.linkPlayer.play('https://soundcloud.com/forss/gone-track', 'test'));
    await soft(until(() => window.__NH.linkPlayer.info().state === 'error', null, 10000));
    si = await info();
    check(si.state === 'error' && /SoundCloud could not play/.test(si.msg), `a SoundCloud error says so (${si.msg})`);

    // ---- an audio file with CORS: into the game's graph
    await ev(() => window.__NH.linkPlayer.close());
    await frames(2);
    const lvlBefore = await level();
    await ev((u) => window.__NH.linkPlayer.play(u, 'test'), `${AU}/cors.wav`);
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 15000));
    await frames(4); await page.waitForTimeout(600);
    let ai = await info();
    const lvl = await level();
    check(ai.service === 'audio' && ai.playing && ai.routed && ai.cors === true, `an audio file whose server allows it (CORS) plays through the game's sound graph (${JSON.stringify({ p: ai.playing, routed: ai.routed, cors: ai.cors })})`);
    check(lvl > 0.003, `sound comes out of the game's music bus (level ${lvl.toFixed(4)}, the radio's station before: ${lvlBefore.toFixed(4)})`);
    await ev(() => { window.__NH.settings.music = 0; });
    await frames(4); await page.waitForTimeout(900);
    const lvl0 = await level();
    check(lvl0 < 0.001, `with the Music volume at 0 it is silent (the game's volume applies: ${lvl0.toFixed(5)})`);
    await ev(() => { window.__NH.settings.music = 0.5; });
    // without CORS: plainly
    await ev((u) => window.__NH.linkPlayer.play(u, 'test'), `${AU}/nocors.wav`);
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 40000));
    ai = await info();
    check(ai.playing && !ai.routed && ai.cors === false && /plays plainly/.test(ai.msg), `an audio file without CORS plays plainly, and the card says why (${JSON.stringify({ p: ai.playing, routed: ai.routed, msg: ai.msg })})`);
    // a missing file
    await ev((u) => window.__NH.linkPlayer.play(u, 'test'), `${AU}/missing.mp3`);
    await soft(until(() => window.__NH.linkPlayer.info().state === 'error', null, 15000));
    ai = await info();
    check(ai.state === 'error' && /cannot be played/.test(ai.msg), `a missing audio file: the friendly message (${ai.msg})`);
    // a link with no extension that is audio (the Content-Type)
    await ev((u) => window.__NH.linkPlayer.play(u, 'test'), `${AU}/stream`);
    await soft(until(() => window.__NH.linkPlayer.info().playing, null, 15000));
    ai = await info();
    check(ai.service === 'audio' && ai.playing, `a link with no file ending whose Content-Type is audio plays (${ai.service}, ${ai.state})`);
    // ---- unsupported and bad
    await ev(() => window.__NH.linkPlayer.play('https://example.test/some/page', 'test'));
    await soft(until(() => window.__NH.linkPlayer.info().state === 'unsupported', null, 15000));
    const un = await ev(() => ({ i: window.__NH.linkPlayer.info(), a: (document.querySelector('#linkplayer [data-act="browser"]') || {}).textContent || '', href: (document.querySelector('#linkplayer [data-act="browser"]') || {}).href || '' }));
    check(un.i.state === 'unsupported' && /can't be played inside the game/.test(un.i.msg) && un.a === 'Open in browser' && un.href === 'https://example.test/some/page', `an ordinary web page: "can't be played inside the game" and "Open in browser" (${un.i.msg} | ${un.a})`);
    await snap('05_unsupported');
    await phoneOut(true);
    await pasteEvent('hello, this is not a link');
    const bad = await info();
    check(bad.state === 'bad' && /not a link/.test(bad.msg) && !bad.held, `text that is not a link: the friendly message (${bad.msg.slice(0, 60)})`);
    await pasteEvent('javascript:alert(document.cookie)');
    const bad2 = await ev(() => ({ i: window.__NH.linkPlayer.info(), a: !!document.querySelector('#linkplayer [data-act="browser"]') }));
    check(bad2.i.state === 'bad' && !bad2.a, 'a javascript: link is refused (no button to open it)');
    // ---- the phone's "Play a link" screen: the box, and the recent links
    await ev(() => window.__NH.phone.openApp('radio'));
    await frames(2);
    await ev(() => { const ph = window.__NH.phone; const it = ph.items.find((t) => t.matches('[data-act="paste"]')); it._pick(); });
    await frames(2);
    const ps = await ev(() => ({ title: window.__NH.phone.view && window.__NH.phone.view.title, box: !!document.querySelector('#ph-screen .lp-input'), recent: document.querySelectorAll('#ph-screen [data-recent]').length }));
    check(ps.title === 'Play a link' && ps.box && ps.recent >= 5, `the phone's "Play a link" screen: a box to paste into, and the recent links (${JSON.stringify(ps)})`);
    await snap('06_phone_screen');
    // typing into the box: the phone does not take the keys (W, A, S, D, Backspace)
    await page.click('#ph-screen .lp-input');
    await page.keyboard.type(`https://soundcloud.com/forss/flickermood`);
    const typed = await ev(() => ({ v: document.querySelector('#ph-screen .lp-input').value, title: window.__NH.phone.view && window.__NH.phone.view.title }));
    check(typed.v === 'https://soundcloud.com/forss/flickermood' && typed.title === 'Play a link', `typing a link into the box stays in the box (${typed.v})`);
    await ev(() => { window.__scMode = 'ok'; });
    await key('Enter');
    await soft(until(() => window.__NH.linkPlayer.info().service === 'soundcloud' && window.__NH.linkPlayer.info().playing, null, 10000));
    check((await info()).playing, 'Enter in the box plays the link');
    // a recent link from the phone
    await ev(() => { const ph = window.__NH.phone; ph.render(); });
    await frames(1);
    await ev(() => { const ph = window.__NH.phone; const it = ph.items.find((t) => t.dataset && t.dataset.recent && t.dataset.recent.includes('spotify')); if (it) it._pick(); });
    await soft(until(() => window.__NH.linkPlayer.info().service === 'spotify', null, 10000));
    check((await info()).service === 'spotify', 'a recent link plays from the phone');
    // Settings, My Music: the box is there
    const st = await ev(() => ({ box: !!document.querySelector('#linkplayer-settings .lp-input'), recent: document.querySelectorAll('#linkplayer-settings [data-recent]').length }));
    check(st.box && st.recent >= 5, `Settings, My Music has "Play a link" with its recent links (${JSON.stringify(st)})`);
    // ten at most
    await ev(() => { for (let k = 0; k < 12; k++) window.__NH.linkPlayer.play(`https://audio.test/cors.wav?n=${k}`, 'test'); });
    const n10 = await ev(() => JSON.parse(localStorage.getItem('sbs.links.recent')).length);
    check(n10 === 10, `the recent links stay at ten (${n10})`);
    await ev((u) => window.__NH.linkPlayer.play(u, 'test'), `https://open.spotify.com/track/${SP}`);
    await page.waitForTimeout(500);
    await ev(() => window.__NH.linkPlayer.close());
    await phoneOut(false);
    // ---- reload: the recent links are still there
    await page.reload();
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 120000);
    await frames(2);
    const after = await ev(() => { const r = JSON.parse(localStorage.getItem('sbs.links.recent') || '[]'); return { n: r.length, first: r[0] && r[0].url, card: !!document.getElementById('linkplayer') }; });
    check(after.n === 10 && after.first === `https://open.spotify.com/track/${SP}` && !after.card, `after a reload the recent links are kept and no player is made (${JSON.stringify(after)})`);
    await ctx.close();

    // ---- every service blocked: no errors, useful messages
    log('the services blocked');
    await boot('blocked');
    for (const [url, want] of [[`https://open.spotify.com/track/${SP}`, 'spotify'], [`https://youtu.be/${YT}`, 'youtube'], ['https://soundcloud.com/forss/flickermood', 'soundcloud'], ['https://audio.test/cors.wav', 'audio']]) {
        await ev((u) => window.__NH.linkPlayer.play(u, 'test'), url);
        await soft(until(() => { const i = window.__NH.linkPlayer.info(); return i.state === 'error' || i.mode === 'embed'; }, null, 32000));
        const b = await info();
        log(`blocked ${want}: state ${b.state}, mode ${b.mode || '-'}, "${b.msg}"`);
        check(b.service === want && (b.state === 'error' || b.mode === 'embed') && (b.state !== 'error' || b.msg.length > 20), `${want} blocked: the card says it did not load, or shows the plain embed (${b.state}/${b.mode})`);
    }
    await ev(() => window.__NH.linkPlayer.close());
    check(!(await ev(() => !!document.getElementById('linkplayer'))), 'closed after the blocked tries');
    await ctx.close();
} catch (e) {
    problems.push(`test error: ${e.stack || e}`);
}

// ================================================================ part 3: the real services
const real = [];
if (process.env.NH_NET !== '0') {
    log('part 3: the real services (the network)');
    const srv = http.createServer((q, res) => {
        if (q.url.split('?')[0] === '/game.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); fs.createReadStream(html).pipe(res); return; }
        res.writeHead(404); res.end();
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const LINKS = [
        ['spotify', `https://open.spotify.com/track/${SP}`],
        ['youtube', `https://www.youtube.com/watch?v=${YT}`],
        ['soundcloud', 'https://soundcloud.com/forss/flickermood'],
    ];
    for (const [where, url] of [['file', pathToFileURL(html).href], ['website (http://localhost)', `http://localhost:${port}/game.html`]]) {
        try {
            ctx = await browser.newContext({ viewport: { width: 1100, height: 680 } });
            page = await ctx.newPage();
            page.on('pageerror', (e) => problems.push(`page error (real, ${where}): ${e.message}`));
            await page.goto(url);
            await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
            await page.click('#btn-play', { force: true, timeout: 120000 });
            await until(() => window.__NH.state === 'playing', null, 120000);
            // (nothing drawn: the software renderer here would leave the services' players little time)
            await ev(() => { window.__NH.noDraw = true; window.__NH.settings.autosave = 0; });
            for (const [svc, link] of LINKS) {
                await ev((u) => window.__NH.linkPlayer.play(u, 'test'), link);
                await soft(until(() => { const i = window.__NH.linkPlayer.info(); return (i.playing && i.state === 'playing') || (i.state === 'error' && !window.__NH.linkPlayer.late); }, null, 40000));
                await page.waitForTimeout(4000);
                const i = await info();
                const line = `${where.padEnd(26)} ${svc.padEnd(10)} state=${i.state} playing=${i.playing} mode=${i.mode || '-'} code=${i.code || '-'} preview=${i.preview} title="${i.title}" msg="${i.msg.slice(0, 90)}"`;
                real.push(line); log(line);
                if (where === 'file') await soft(snap(`07_real_${svc}`));
            }
            await ev(() => window.__NH.linkPlayer.close());
            await ctx.close();
        } catch (e) { real.push(`${where}: test error ${String(e.message || e).slice(0, 200)}`); log(`real ${where}: ${e.message}`); }
    }
    srv.close();
    fs.writeFileSync(path.join(shotDir, 'real.txt'), `${real.join('\n')}\n`);
}
await browser.close();
audioSrv.close();
clearTimeout(deadline);
console.log(problems.length ? `\n[musiclink] ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}` : '\n[musiclink] all checks passed');
process.exit(problems.length ? 1 : 0);
