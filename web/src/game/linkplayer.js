// "Play a link" (round 17): the player pastes a Spotify, YouTube (and YouTube Music), SoundCloud or
// audio-file link into the game, and it plays there, in the service's own official player.
//
// Where a link comes in:
//   - Ctrl+V anywhere while the phone or the pause menu is open (a 'paste' event: no clipboard
//     permission is asked for, the browser hands the pasted text over)
//   - the phone's Spotify app ("Play a link": a box to paste or type into, and the recent links)
//   - Settings, My Music ("Play a link", the same box)
//
// What plays it (audio/links.js decides by the link):
//   Spotify      Spotify's iFrame API (open.spotify.com/embed/iframe-api/v1): play, pause; Spotify's own
//                volume. Without a Spotify login in this browser Spotify plays 30-second previews.
//                If the API's script cannot load, the plain embed (open.spotify.com/embed/...) with
//                its own buttons.
//   YouTube      YouTube's IFrame Player API on an iframe made here (youtube.com/embed/...,
//                enablejsapi): play, pause, volume, next and previous in a playlist. YouTube refuses
//                pages with no address of their own (a page opened as a file: error 153, "video player
//                configuration error"): the card says so and offers "Open on YouTube"; it works when
//                the game is on a website (GitHub Pages).
//   SoundCloud   SoundCloud's widget (w.soundcloud.com/player) and its Widget API: play, pause, next,
//                previous, volume, the title.
//   audio file   an <audio> element. If the file's server allows it (CORS), its sound goes into the
//                game's graph (radio.linkIn: the car radio's speakers, ducking, the Music volume);
//                if not, it plays plainly at the game's volume.
//   other        "This link can't be played inside the game", with "Open in browser".
//
// Only the services' official embeds and APIs are used; nothing is downloaded, recorded or
// converted. Pasted text is read only through the URL parser (audio/links.js) and never put into
// the page as HTML (every text is textContent). The iframes made here have a sandbox and a short
// allow list.
//
// While a link plays the radio is on the station "Link" (radio.js LINK_STATION), heard everywhere
// (audio.radioAnywhere): the game's stations and My Music are silent; getting into a car keeps it
// playing; tuning the car radio away from Link pauses the link, tuning back plays it on. Closing
// the card (or the end of the song) gives the radio back as it was.
//
// Cost: nothing at all until a link is pasted (one 'paste' listener). The card, the service's
// player and its timer (once a second: the game's volume) are made then, outside the render loop,
// and all removed when the card is closed. Nothing runs per frame (audio.js compares the station
// number once a frame and calls onStation only when it changes).

import { parseMediaLink, spotifyEmbedUrl, soundcloudWidgetUrl, linkLabel, rememberLink, recentLinks, forgetRecent, clearRecent, SERVICES } from '../audio/links.js';
import { LINK_STATION } from '../audio/radio.js';

const isFile = () => typeof location !== 'undefined' && location.protocol === 'file:';
const httpOrigin = () => (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin : '');
const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation';
const ALLOW = 'autoplay; encrypted-media; picture-in-picture';
const VOL_KEY = 'sbs.links.volume';
export const PREVIEW_HINT = 'Spotify plays 30-second previews unless you are logged in to Spotify in this browser (log in at open.spotify.com in another tab, then play the link again).';
export const FILE_HINT = 'YouTube does not play inside a game opened as a file on your computer (YouTube error 153: it needs the address of a website). Use "Open on YouTube", or play the game from a website such as GitHub Pages, where it works.';

const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });
function addScript(src) {
    return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src; s.async = true; s.dataset.linkplayer = '1';
        s.onload = () => res(s);
        s.onerror = () => { s.remove(); rej(new Error('blocked')); };
        document.head.appendChild(s);
    });
}
// The services' API scripts: each loaded once, the first time a link of theirs plays (a failed load is tried again next time).
const API = { yt: null, sp: null, spApi: null, sc: null };
function youtubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (!API.yt) {
        API.yt = new Promise((res, rej) => {
            const prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') { try { prev(); } catch (e) { /* */ } } res(window.YT); };
            addScript('https://www.youtube.com/iframe_api').catch((e) => { API.yt = null; rej(e); });
        });
    }
    return API.yt;
}
function spotifyApi() {
    if (API.spApi) return Promise.resolve(API.spApi);
    if (!API.sp) {
        API.sp = new Promise((res, rej) => {
            window.onSpotifyIframeApiReady = (api) => { API.spApi = api; res(api); };
            addScript('https://open.spotify.com/embed/iframe-api/v1').catch((e) => { API.sp = null; rej(e); });
        });
    }
    return API.sp;
}
function soundcloudApi() {
    if (window.SC && window.SC.Widget) return Promise.resolve(window.SC);
    if (!API.sc) API.sc = addScript('https://w.soundcloud.com/player/api.js').then(() => { if (!(window.SC && window.SC.Widget)) throw new Error('no widget'); return window.SC; }).catch((e) => { API.sc = null; throw e; });
    return API.sc;
}
function frame(src, title) {
    const f = document.createElement('iframe');
    f.title = title;
    f.setAttribute('sandbox', SANDBOX);
    f.setAttribute('allow', ALLOW);
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.setAttribute('frameborder', '0');
    f.src = src;
    return f;
}

// ---------------------------------------------------------------- the services' players
// Each: mount(stage), play(), pause(), next(), prev(), setVolume(0..1), destroy(); and the fields
// playing, title, canPlay, canNext, canPrev, canVolume, ready. lp.changed() redraws the card.
class Adapter {
    constructor(lp, link) { this.lp = lp; this.link = link; this.playing = false; this.title = ''; this.ready = false; this.dead = false; this.canPlay = true; this.canNext = false; this.canPrev = false; this.canVolume = false; this.timer = 0; }
    // (a slow network: if the player gets going after all, the card takes it back from the error: lp.loaded)
    watchdog(ms, why) { clearTimeout(this.timer); this.timer = setTimeout(() => { if (!this.ready && !this.dead) { this.lp.fail(why); this.lp.late = true; } }, ms); }
    play() {} pause() {} next() {} prev() {} setVolume() {}
    destroy() { this.dead = true; clearTimeout(this.timer); }
}

class SpotifyAdapter extends Adapter {
    mount(stage) {
        const host = document.createElement('div');
        host.className = 'lp-host';
        stage.appendChild(host);
        this.watchdog(25000, 'Spotify\'s player did not load (no network, or Spotify is blocked here).');
        // the title: Spotify's official oEmbed (it allows any page to ask; only its "title" is used, as text)
        if (typeof fetch === 'function') {
            withTimeout(fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(this.link.url)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)), 8000)
                .then((j) => { const t = j && typeof j.title === 'string' ? j.title.trim().slice(0, 120) : ''; if (t && !this.dead) { this.title = t; this.lp.titled(t); } }, () => {});
        }
        withTimeout(spotifyApi(), 15000).then((api) => {
            if (this.dead) return;
            api.createController(host, { uri: this.link.uri, width: '100%', height: 152 }, (c) => {
                if (this.dead) { try { c.destroy(); } catch (e) { /* */ } return; }
                this.c = c;
                this.lp.mode = 'api';
                c.addListener('ready', () => { this.ready = true; this.lp.loaded(); try { c.play(); } catch (e) { /* */ } });
                c.addListener('playback_update', (e) => {
                    const d = (e && e.data) || {};
                    const was = this.playing;
                    this.playing = !d.isPaused;
                    this.dur = Number(d.duration) || 0; this.pos = Number(d.position) || 0;
                    this.preview = this.dur > 0 && this.dur <= 31000;
                    if (was !== this.playing) this.lp.changed();
                });
            });
        }, () => {
            // (no API script: Spotify's plain embed, its buttons inside it)
            if (this.dead) return;
            host.remove();
            const f = this.f = frame(spotifyEmbedUrl(this.link), 'Spotify player');
            f.addEventListener('load', () => { if (!this.dead) { this.ready = true; this.playing = true; this.lp.loaded(); } });
            stage.appendChild(f);
            this.canPlay = false;
            this.lp.mode = 'embed';
            this.lp.changed();
        });
    }
    play() { if (this.c) { try { this.c.resume(); } catch (e) { try { this.c.play(); } catch (x) { /* */ } } } }
    pause() { if (this.c) { try { this.c.pause(); } catch (e) { /* */ } } }
    destroy() { super.destroy(); if (this.c) { try { this.c.destroy(); } catch (e) { /* */ } this.c = null; } if (this.f) this.f.remove(); }
}

const YT_ERR = {
    2: 'That YouTube link\'s video id is not right.',
    5: 'YouTube\'s player could not play this video here.',
    100: 'This YouTube video is private or was removed.',
    101: 'The owner of this video does not allow it to be played outside YouTube.',
    150: 'The owner of this video does not allow it to be played outside YouTube.',
};
class YouTubeAdapter extends Adapter {
    mount(stage) {
        const l = this.link, p = new URLSearchParams({ enablejsapi: '1', autoplay: '1', playsinline: '1', rel: '0' });
        const o = httpOrigin();
        if (o) p.set('origin', o);
        if (l.start) p.set('start', String(l.start));
        if (l.list) { p.set('list', l.list); if (!l.id) p.set('listType', 'playlist'); }
        const f = this.f = frame(`https://www.youtube.com/embed/${l.id || 'videoseries'}?${p.toString()}`, 'YouTube player');
        f.setAttribute('allow', `${ALLOW}; fullscreen`);
        f.id = `lp-yt-${Date.now().toString(36)}`;
        stage.appendChild(f);
        this.canNext = this.canPrev = !!l.list;
        this.canVolume = true;
        this.watchdog(25000, isFile() ? FILE_HINT : 'YouTube\'s player did not load (no network, or YouTube is blocked here).');
        withTimeout(youtubeApi(), 15000).then((YT) => {
            if (this.dead) return;
            this.p = new YT.Player(f, {
                events: {
                    onReady: () => { if (this.dead) return; this.ready = true; this.lp.loaded(); this.setVolume(this.lp.volumeNow()); try { this.p.playVideo(); } catch (e) { /* */ } this.readTitle(); },
                    onStateChange: (e) => {
                        if (this.dead) return;
                        const s = e.data;
                        this.playing = s === 1 || s === 3;
                        if (s === 1) this.readTitle();
                        if (s === 0 && !l.list) this.lp.ended();
                        this.lp.changed();
                    },
                    onError: (e) => {
                        if (this.dead) return;
                        const c = Number(e && e.data);
                        this.code = c;
                        this.lp.fail(c === 153 || c === 152 ? (isFile() ? FILE_HINT : 'YouTube refused to play here (error 153: this page sent no address). Use "Open on YouTube".') : YT_ERR[c] || `YouTube could not play this (error ${c}).`);
                    },
                },
            });
        }, () => {
            // (no API: YouTube's own buttons in its player; the volume is its own)
            if (this.dead) return;
            this.canPlay = this.canNext = this.canPrev = this.canVolume = false;
            this.ready = true; this.lp.mode = 'embed'; this.lp.loaded();
        });
    }
    readTitle() { try { const d = this.p && this.p.getVideoData ? this.p.getVideoData() : null; if (d && d.title && d.title !== this.title) { this.title = String(d.title).slice(0, 120); this.lp.titled(this.title); } } catch (e) { /* */ } }
    play() { try { if (this.p) this.p.playVideo(); } catch (e) { /* */ } }
    pause() { try { if (this.p) this.p.pauseVideo(); } catch (e) { /* */ } }
    next() { try { if (this.p) this.p.nextVideo(); } catch (e) { /* */ } }
    prev() { try { if (this.p) this.p.previousVideo(); } catch (e) { /* */ } }
    setVolume(v) { try { if (this.p && this.p.setVolume) { this.p.setVolume(Math.round(v * 100)); if (v <= 0) this.p.mute(); else this.p.unMute(); } } catch (e) { /* */ } }
    destroy() { super.destroy(); try { if (this.p && this.p.destroy) this.p.destroy(); } catch (e) { /* */ } this.p = null; if (this.f) this.f.remove(); }
}

class SoundCloudAdapter extends Adapter {
    mount(stage) {
        const f = this.f = frame(soundcloudWidgetUrl(this.link), 'SoundCloud player');
        stage.appendChild(f);
        this.canNext = this.canPrev = this.link.kind !== 'track';
        this.watchdog(25000, 'SoundCloud\'s player did not load (no network, or SoundCloud is blocked here).');
        withTimeout(soundcloudApi(), 15000).then((SC) => {
            if (this.dead) return;
            const w = this.w = SC.Widget(f), E = SC.Widget.Events;
            this.canVolume = true;
            w.bind(E.READY, () => { if (this.dead) return; this.ready = true; this.lp.loaded(); this.setVolume(this.lp.volumeNow()); this.readTitle(); try { w.play(); } catch (e) { /* */ } });
            w.bind(E.PLAY, () => { this.playing = true; this.readTitle(); this.lp.changed(); });
            w.bind(E.PAUSE, () => { this.playing = false; this.lp.changed(); });
            w.bind(E.FINISH, () => { this.playing = false; if (this.link.kind === 'track') this.lp.ended(); this.lp.changed(); });
            w.bind(E.ERROR, () => { if (!this.dead) this.lp.fail('SoundCloud could not play this link (private, removed, or not allowed outside SoundCloud).'); });
        }, () => {
            if (this.dead) return;
            this.canPlay = this.canNext = this.canPrev = false;
            f.addEventListener('load', () => { if (!this.dead) { this.ready = true; this.lp.mode = 'embed'; this.lp.loaded(); } });
        });
    }
    readTitle() { try { if (this.w) this.w.getCurrentSound((s) => { if (!this.dead && s && s.title) { const t = `${s.title}${s.user && s.user.username ? ` - ${s.user.username}` : ''}`.slice(0, 120); if (t !== this.title) { this.title = t; this.lp.titled(t); } } }); } catch (e) { /* */ } }
    play() { try { if (this.w) this.w.play(); } catch (e) { /* */ } }
    pause() { try { if (this.w) this.w.pause(); } catch (e) { /* */ } }
    next() { try { if (this.w) this.w.next(); } catch (e) { /* */ } }
    prev() { try { if (this.w) this.w.prev(); } catch (e) { /* */ } }
    setVolume(v) { try { if (this.w) this.w.setVolume(Math.round(v * 100)); } catch (e) { /* */ } }
    destroy() { super.destroy(); if (this.w) { try { this.w.pause(); for (const k of Object.values(window.SC.Widget.Events)) this.w.unbind(k); } catch (e) { /* */ } this.w = null; } if (this.f) this.f.remove(); }
}

// A direct audio file: first asked for with CORS (then its sound goes through the game's graph), else plainly.
class AudioAdapter extends Adapter {
    mount(stage) {
        const box = document.createElement('div');
        box.className = 'lp-file';
        const name = document.createElement('div'); name.className = 'lp-fname'; name.textContent = `♪ ${this.link.name || 'Audio file'}`;
        const bar = document.createElement('div'); bar.className = 'lp-bar'; this.fill = document.createElement('i'); bar.appendChild(this.fill);
        box.appendChild(name); box.appendChild(bar);
        stage.appendChild(box);
        this.title = this.link.name || '';
        this.canVolume = true;
        this.watchdog(25000, 'The audio file did not load (not found, blocked, or very slow).');
        // (does its server allow CORS? a quick question first - a failed CORS load of the file itself takes seconds)
        if (typeof fetch !== 'function') { this.open(true); return; }
        withTimeout(fetch(this.link.url, { method: 'HEAD', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }), 5000)
            .then(() => true, (e) => (e && e.message === 'timeout' ? true : false))
            .then((cors) => this.open(cors));
    }
    open(cors) {
        if (this.dead) return;
        this.drop();
        const el = this.el = new Audio();
        el.preload = 'auto';
        if (cors) el.crossOrigin = 'anonymous';
        this.cors = cors;
        el.addEventListener('loadedmetadata', () => {
            if (this.dead || el !== this.el) return;
            this.ready = true;
            if (cors) this.route();
            this.lp.loaded();
            this.setVolume(this.lp.volumeNow());
            const p = el.play();
            if (p && p.catch) p.catch(() => { this.playing = false; this.lp.changed(); });
        }, { once: true });
        el.addEventListener('error', () => {
            if (this.dead || el !== this.el) return;
            // (with CORS refused the request fails as a whole: ask again without it, played plainly)
            if (cors && !this.ready) { this.open(false); return; }
            this.lp.fail('This audio file cannot be played (not found, blocked by its website, or a kind of file this browser does not play).');
        });
        el.addEventListener('playing', () => { this.playing = true; this.lp.changed(); });
        el.addEventListener('pause', () => { this.playing = false; this.lp.changed(); });
        el.addEventListener('ended', () => { this.playing = false; this.lp.ended(); });
        el.addEventListener('timeupdate', () => { const d = el.duration; if (this.fill && d > 0 && Number.isFinite(d)) this.fill.style.width = `${Math.min(100, (100 * el.currentTime) / d).toFixed(1)}%`; });
        el.src = this.link.url;
    }
    route() {
        const A = this.lp.game.audio;
        if (!A || !A.ctx || !A.ctx.createMediaElementSource || !A.radio || !A.radio.linkIn) return;
        try { this.node = A.ctx.createMediaElementSource(this.el); this.node.connect(A.radio.linkIn); this.routed = true; } catch (e) { this.node = null; this.routed = false; }
    }
    drop() {
        if (this.node) { try { this.node.disconnect(); } catch (e) { /* */ } this.node = null; }
        if (this.el) { try { this.el.pause(); } catch (e) { /* */ } this.el.removeAttribute('src'); try { this.el.load(); } catch (e) { /* */ } this.el = null; }
        this.routed = false;
    }
    play() { if (this.el) { if (this.el.ended) this.el.currentTime = 0; const p = this.el.play(); if (p && p.catch) p.catch(() => {}); } }
    pause() { if (this.el) this.el.pause(); }
    // (routed: the game's Music volume and ducking are on the graph, only the card's own slider here)
    setVolume(v) { if (this.el) this.el.volume = Math.max(0, Math.min(1, this.routed ? this.lp.vol : v)); }
    destroy() { super.destroy(); this.drop(); }
}

const ADAPTERS = { spotify: SpotifyAdapter, youtube: YouTubeAdapter, soundcloud: SoundCloudAdapter, audio: AudioAdapter };

// A link with no service of its own: is it audio after all (the Content-Type, or the media pipeline)?
export async function probeAudio(url) {
    try {
        const r = await withTimeout(fetch(url, { method: 'HEAD', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }), 5000);
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (/^audio\//.test(ct) || ct === 'application/ogg') return true;
        if (r.ok) return false;
    } catch (e) { /* (no CORS: the server will not say; the media pipeline can still look) */ }
    if (typeof Audio === 'undefined') return false;
    return new Promise((res) => {
        const a = new Audio();
        let done = false;
        const end = (v) => { if (done) return; done = true; clearTimeout(t); a.removeAttribute('src'); try { a.load(); } catch (e) { /* */ } res(v); };
        const t = setTimeout(() => end(false), 6000);
        a.preload = 'metadata';
        a.addEventListener('loadedmetadata', () => end(true), { once: true });
        a.addEventListener('error', () => end(false), { once: true });
        a.src = url;
    });
}

// ---------------------------------------------------------------- the card
const CSS = `
#linkplayer{position:fixed;left:1rem;top:3.4rem;z-index:25;width:20.5rem;max-width:calc(100vw - 2rem);display:grid;grid-template-columns:1fr;grid-template-areas:"top" "stage" "msg" "open" "ctl";gap:.4rem;padding:.55rem .6rem .6rem;border-radius:.8rem;background:rgba(5,26,83,.94);border:1px solid rgba(0,171,235,.55);box-shadow:0 .5rem 1.6rem rgba(2,6,24,.6);color:#f4f7ff;font:500 .82rem/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;pointer-events:auto}
#linkplayer .lp-top{grid-area:top;display:flex;align-items:center;gap:.45rem;min-width:0}
#linkplayer .lp-svc{flex:none;font-weight:800;font-size:.7rem;letter-spacing:.04em;text-transform:uppercase;color:#051A53;background:#00ABEB;border-radius:.35rem;padding:.12rem .4rem}
#linkplayer[data-service=spotify] .lp-svc{background:#1ed760}
#linkplayer[data-service=youtube] .lp-svc{background:#ff3b3b;color:#fff}
#linkplayer[data-service=soundcloud] .lp-svc{background:#ff7a1a}
#linkplayer .lp-title{flex:1;min-width:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#linkplayer button{font:inherit;color:inherit;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:.45rem;padding:.2rem .5rem;cursor:pointer;min-width:2rem}
#linkplayer button:hover{background:rgba(0,171,235,.35)}
#linkplayer button[hidden]{display:none}
#linkplayer .lp-stage{grid-area:stage;position:relative;height:152px;border-radius:.6rem;overflow:hidden;background:#0b0f24}
#linkplayer[data-service=youtube] .lp-stage{height:200px}
#linkplayer[data-service=soundcloud] .lp-stage{height:166px}
#linkplayer[data-service=audio] .lp-stage{height:auto}
#linkplayer .lp-stage iframe,#linkplayer .lp-host{display:block;width:100%;height:100%;border:0}
#linkplayer .lp-file{padding:.5rem .6rem}
#linkplayer .lp-fname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:.35rem}
#linkplayer .lp-bar{height:.3rem;border-radius:.2rem;background:rgba(255,255,255,.15);overflow:hidden}
#linkplayer .lp-bar i{display:block;height:100%;width:0;background:#00ABEB}
#linkplayer .lp-msg{grid-area:msg;color:#cfe6ff;font-size:.78rem}
#linkplayer .lp-msg:empty{display:none}
#linkplayer[data-state=error] .lp-msg,#linkplayer[data-state=unsupported] .lp-msg,#linkplayer[data-state=bad] .lp-msg{color:#FFC837;font-weight:600}
#linkplayer .lp-open{grid-area:open;display:flex;gap:.4rem;flex-wrap:wrap}
#linkplayer .lp-open:empty{display:none}
#linkplayer .lp-open a{color:#051A53;background:#FFC837;font-weight:800;text-decoration:none;border-radius:.45rem;padding:.25rem .6rem}
#linkplayer .lp-ctl{grid-area:ctl;display:flex;align-items:center;gap:.35rem}
#linkplayer .lp-vol{flex:1;min-width:3rem;accent-color:#00ABEB}
#linkplayer .lp-vol[hidden]{display:none}
#linkplayer.min{width:23rem;grid-template-columns:7.5rem 1fr;grid-template-areas:"stage top" "stage ctl";padding:.35rem .45rem;gap:.25rem .5rem}
#linkplayer.min .lp-stage{height:80px!important}
#linkplayer.min .lp-msg,#linkplayer.min .lp-open{display:none}
#linkplayer.min .lp-vol{display:none}
#linkplayer[data-state=unsupported] .lp-stage,#linkplayer[data-state=bad] .lp-stage{display:none}
#linkplayer.min[data-state=unsupported],#linkplayer.min[data-state=bad]{grid-template-columns:1fr;grid-template-areas:"top" "ctl"}
.lp-paste{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center}
.lp-paste input{flex:1;min-width:10rem;font:inherit;padding:.3rem .45rem;border-radius:.4rem;border:1px solid rgba(0,171,235,.6);background:rgba(5,26,83,.65);color:#fff}
@media (max-width:520px){#linkplayer{left:.5rem;right:.5rem;width:auto;top:2.8rem}#linkplayer.min{width:auto}}
`;
const IC = { play: '▶', pause: '❚❚', next: '⏭', prev: '⏮', min: '▁', max: '▢', close: '✕' };

export class LinkPlayer {
    constructor(game) {
        this.game = game;
        this.link = null; this.ad = null; this.ui = null; this.held = null;
        this.state = 'idle';      // idle, checking, loading, playing, paused, ended, error, unsupported, bad
        this.msg = ''; this.title = ''; this.mode = '';
        this.min = false;
        this.vol = 1;
        try { const v = Number(localStorage.getItem(VOL_KEY)); if (v >= 0 && v <= 1 && localStorage.getItem(VOL_KEY) !== null) this.vol = v; } catch (e) { /* */ }
        this.stats = { opened: 0, closed: 0, pasted: 0, refused: 0, failed: 0, built: 0, torn: 0 };
        this.tok = 0;
        this.onPaste = (e) => this.paste(e);
        document.addEventListener('paste', this.onPaste);
        // (a service's own script may leave a request it cancels unanswered when its player is removed: that
        // "AbortError" just after a close is theirs and harmless, not the game's error to report)
        this.tornAt = -1e9;
        window.addEventListener('unhandledrejection', (ev) => {
            const r = ev.reason;
            if (r && r.name === 'AbortError' && performance.now() - this.tornAt < 8000) { ev.preventDefault(); ev.stopImmediatePropagation(); }
        }, true);
        const A = game.audio;
        if (A) {
            const prev = A.onStation;
            A.onStation = (st, was) => { if (prev) prev(st, was); this.station(st, was); };
        }
    }

    // Ctrl+V while the phone or the pause menu is open (not into a text box: that is an ordinary paste)
    canPaste() { const g = this.game; return !!((g.phone && g.phone.isOpen) || g.state === 'paused'); }
    paste(e) {
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (!this.canPaste()) return;
        const cd = e.clipboardData;
        const text = cd ? cd.getData('text/plain') || cd.getData('text/uri-list') || cd.getData('text') : '';
        if (!text || !text.trim()) return;
        e.preventDefault();
        this.stats.pasted++;
        this.play(text, 'paste');
    }

    // Play a link (text or a parsed link). Returns false for text with no link in it.
    play(input, from) {
        const l = typeof input === 'string' ? parseMediaLink(input) : input && input.url ? parseMediaLink(input.url) : null;
        this.teardownPlayer();
        this.build();
        this.from = from || '';
        this.title = ''; this.mode = ''; this.late = false;
        this.tunedAway = false;
        if (!l) {
            this.stats.refused++;
            this.link = null;
            this.set('bad', 'That is not a link the game can play. Copy a Spotify, YouTube, SoundCloud or audio-file link (it starts with https://) and paste it again.');
            this.release();
            return false;
        }
        this.link = l;
        this.stats.opened++;
        if (l.service === 'web') {
            if (l.note === 'spotify-short') { this.unsupported('Spotify\'s short links (spotify.link) cannot be read here. Open it, then copy the open.spotify.com link from the address bar or Share, Copy link.'); return true; }
            if (l.note) { this.unsupported(`That ${SERVICES[l.note] || ''} page is not a song, album or playlist the game can play.`); return true; }
            const tok = ++this.tok;
            this.set('checking', 'Checking the link...');
            probeAudio(l.url).then((ok) => {
                if (tok !== this.tok || this.link !== l) return;
                if (ok) { const a = { service: 'audio', ext: '', url: l.url, name: linkLabel(l) }; this.link = a; this.start(a); } else this.unsupported('This link can\'t be played inside the game.');
            });
            return true;
        }
        this.start(l);
        return true;
    }
    start(l) {
        rememberLink(l);
        this.recentChanged();
        const C = ADAPTERS[l.service];
        this.set('loading', l.service === 'spotify' ? PREVIEW_HINT : l.service === 'youtube' && isFile() ? 'Trying YouTube from a local file...' : 'Loading...');
        this.ad = new C(this, l);
        this.hold();
        this.ad.mount(this.ui.stage);
        this.startTimer();
        this.draw();
    }
    unsupported(why) {
        this.set('unsupported', why);
        this.release();
        this.draw();
    }
    // the adapters say
    loaded() {
        if (this.state === 'error' && this.late) { this.late = false; this.state = 'loading'; this.hold(); }
        const svc = this.link ? SERVICES[this.link.service] : '';
        // (the service's controls script did not load: its own player, whose page the game cannot see into)
        const embed = this.mode === 'embed' ? `${svc}'s controls did not load: use the buttons inside its player. If the player stays blank, there is no network or ${svc} is blocked here. ` : '';
        if (this.state === 'loading') this.set('playing', embed + (this.link && this.link.service === 'spotify' ? PREVIEW_HINT : this.ad && this.ad.cors === false ? 'Playing (this file\'s website does not allow the car radio sound or the game\'s ducking: it plays plainly).' : ''));
        this.draw();
    }
    changed() {
        if (!this.ad || (this.state === 'error' && !this.late)) return;
        if (this.state === 'error' && this.ad.playing) { this.late = false; this.msg = ''; this.state = 'paused'; }
        if (this.ad.ready) {
            const s = this.ad.playing ? 'playing' : this.state === 'ended' ? 'ended' : 'paused';
            if (s === 'playing' && !this.held) this.hold();
            if (s !== this.state) this.state = s;
            if (this.link && this.link.service === 'spotify' && this.ad.preview) this.msg = PREVIEW_HINT;
        }
        this.draw();
    }
    titled(t) { this.title = t; if (this.link) { rememberLink(this.link, t); this.recentChanged(); } this.draw(); }
    // (Settings' list of recent links, if it is on the page and nobody is typing in its box)
    recentChanged() { const b = typeof document !== 'undefined' && document.getElementById('linkplayer-settings'); if (b && b._draw && !b.contains(document.activeElement)) b._draw(); }
    ended() { this.state = 'ended'; this.release(); this.draw(); }
    fail(why) {
        this.stats.failed++;
        this.late = false;
        this.set('error', why);
        // (the service's player stays on the card: its own message shows there too)
        this.release();
        this.draw();
    }
    set(state, msg) { this.state = state; this.msg = msg || ''; this.draw(); }

    // ---- controls
    toggle() { if (!this.ad) return; if (this.ad.playing) this.pause(); else this.resume(); }
    pause() { if (this.ad) { this.userPaused = true; this.ad.pause(); } }
    resume() { if (this.ad) { this.userPaused = false; this.tunedAway = false; if (!this.held) this.hold(); this.ad.play(); } }
    next() { if (this.ad && this.ad.canNext) this.ad.next(); }
    prev() { if (this.ad && this.ad.canPrev) this.ad.prev(); }
    setVol(v) { this.vol = Math.max(0, Math.min(1, Number(v) || 0)); try { localStorage.setItem(VOL_KEY, String(this.vol)); } catch (e) { /* */ } this.applyVolume(); }
    minimise(v) { this.min = v === undefined ? !this.min : !!v; this.draw(); }
    // the game's volumes (master x music) and the card's slider; quieter under speech
    volumeNow() {
        const g = this.game, A = g.audio, s = g.settings || {};
        // (round 20: in the background the link plays on if the player wants it, Settings > Sound > Music in the background)
        if (A && A.muted && !(s.bgMusic && g.bg && g.bg.state !== 'active')) return 0;
        const talk = A && A.speech && A.speech.talking && A.speech.talking.kind !== 'dj' ? 0.5 : 1;
        const m = s.music === undefined ? 0.5 : s.music, v = s.volume === undefined ? 0.8 : s.volume;
        return Math.max(0, Math.min(1, v * m * this.vol * talk));
    }
    applyVolume() { if (this.ad && this.ad.canVolume) { const v = this.volumeNow(); if (v !== this.lastVol) { this.lastVol = v; this.ad.setVolume(v); } } }
    startTimer() { clearInterval(this.iv); this.lastVol = -1; this.iv = setInterval(() => this.applyVolume(), 1000); }

    // ---- the radio: the station "Link" while a link plays
    hold() {
        const A = this.game.audio;
        if (!A || this.held) return;
        // (the radio is made with the sound, at the first click or key: told here what to show on "Link")
        if (A.radio && !A.radio.linkText) A.radio.linkText = () => this.nowText();
        this.held = { station: A.station === LINK_STATION ? -1 : A.station, anywhere: !!A.radioAnywhere };
        A.station = LINK_STATION; A.radioText = ''; A.radioAnywhere = true;
    }
    release() {
        const A = this.game.audio, h = this.held;
        if (!A || !h) return;
        this.held = null;
        if (A.station === LINK_STATION) { A.station = h.station; A.radioText = ''; }
        A.radioAnywhere = h.anywhere;
    }
    // the radio's station changed (audio.js): away from Link pauses the link, back to it plays it on
    station(st, was) {
        // tuned to Link with nothing pasted yet: the featured playlist
        if ((!this.ad || !this.link) && st === LINK_STATION && was !== LINK_STATION) { this.play(FEATURED.url, 'featured'); return; }
        if (!this.ad || !this.link) return;
        if (was === LINK_STATION && st !== LINK_STATION && this.ad.playing) { this.tunedAway = true; this.ad.pause(); }
        else if (st === LINK_STATION && this.tunedAway) { this.tunedAway = false; this.ad.play(); }
    }
    nowText() {
        if (!this.link) return '';
        const t = this.title || linkLabel(this.link);
        return this.state === 'paused' || this.tunedAway ? `${t} (paused)` : this.state === 'error' ? `${t} (cannot play here)` : this.state === 'ended' ? `${t} (ended)` : t;
    }

    // ---- the card's page elements: made on the first link, removed on close
    build() {
        if (this.ui) return;
        this.stats.built++;
        const style = document.createElement('style');
        style.id = 'linkplayer-style';
        style.textContent = CSS;
        document.head.appendChild(style);
        const root = document.createElement('div');
        root.id = 'linkplayer';
        root.setAttribute('role', 'region');
        root.setAttribute('aria-label', 'Now playing: a pasted link');
        const mk = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.appendChild(e); return e; };
        const btn = (parent, text, title, act, fn) => {
            const b = mk('button', `lp-b lp-${act}`, parent, text);
            b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.dataset.act = act;
            b.addEventListener('mousedown', (e) => e.preventDefault());       // (no focus left on it: Space must not press it during play)
            b.addEventListener('click', (e) => { e.stopPropagation(); fn(); b.blur(); });
            return b;
        };
        const top = mk('div', 'lp-top', root);
        const svc = mk('span', 'lp-svc', top, 'Link');
        const title = mk('span', 'lp-title', top, '');
        const bMin = btn(top, IC.min, 'Minimise', 'min', () => this.minimise());
        btn(top, IC.close, 'Close and stop', 'close', () => this.close());
        const stage = mk('div', 'lp-stage', root);
        const msg = mk('div', 'lp-msg', root);
        msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
        const open = mk('div', 'lp-open', root);
        const ctl = mk('div', 'lp-ctl', root);
        const bPrev = btn(ctl, IC.prev, 'Previous', 'prev', () => this.prev());
        const bPlay = btn(ctl, IC.play, 'Play', 'play', () => this.toggle());
        const bNext = btn(ctl, IC.next, 'Next', 'next', () => this.next());
        const vol = mk('input', 'lp-vol', ctl);
        vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.value = String(this.vol); vol.title = 'Volume (with the game\'s master and music volume)'; vol.setAttribute('aria-label', 'Volume');
        vol.addEventListener('input', () => this.setVol(vol.value));
        vol.addEventListener('keydown', (e) => e.stopPropagation());
        vol.addEventListener('pointerup', () => vol.blur());
        // (clicks on the card are not clicks on the game)
        root.addEventListener('mousedown', (e) => e.stopPropagation());
        document.body.appendChild(root);
        this.ui = { root, style, svc, title, stage, msg, open, ctl, bPrev, bPlay, bNext, bMin, vol, key: '' };
    }
    draw() {
        const u = this.ui;
        if (!u) return;
        const l = this.link, ad = this.ad, st = this.state;
        const svc = l ? (l.service === 'youtube' && l.music ? 'YouTube Music' : SERVICES[l.service] || 'Link') : 'Link';
        const title = st === 'bad' ? 'Play a link' : this.title || (l ? linkLabel(l) : '');
        const playing = !!(ad && ad.playing);
        const key = [svc, title, st, this.msg, playing, this.min, l && l.url, ad && ad.canPlay, ad && ad.canNext, ad && ad.canVolume].join('|');
        if (key === u.key) return;
        u.key = key;
        u.root.dataset.service = l ? l.service : 'none';
        u.root.dataset.state = st;
        u.root.classList.toggle('min', this.min);
        u.svc.textContent = svc;
        u.title.textContent = title;
        u.title.title = title;
        u.msg.textContent = this.msg;
        u.bMin.textContent = this.min ? IC.max : IC.min;
        u.bMin.title = this.min ? 'Show the whole player' : 'Minimise';
        const live = !!ad && !['error', 'unsupported', 'bad', 'checking'].includes(st);
        u.bPlay.hidden = !(live && ad.canPlay);
        u.bPlay.textContent = playing ? IC.pause : IC.play;
        u.bPlay.title = playing ? 'Pause' : 'Play';
        u.bPrev.hidden = u.bNext.hidden = !(live && ad.canNext);
        u.vol.hidden = !(live && ad.canVolume);
        // "Open on YouTube" / "Open in browser": only ever a link the URL parser built (http or https)
        u.open.textContent = '';
        if (l && /^https?:\/\//.test(l.url) && (st === 'error' || st === 'unsupported' || l.service === 'youtube' || l.service === 'spotify')) {
            const a = document.createElement('a');
            a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            a.dataset.act = 'browser';
            a.textContent = l.service === 'youtube' ? 'Open on YouTube' : l.service === 'spotify' ? 'Open in Spotify' : 'Open in browser';
            u.open.appendChild(a);
        }
    }
    // Stop and remove everything: the service's player, the card, its style, the timer; the radio comes back.
    close() {
        if (!this.ui && !this.ad) return;
        this.stats.closed++;
        this.teardownPlayer();
        this.release();
        if (this.ui) { this.ui.root.remove(); this.ui.style.remove(); this.ui = null; this.stats.torn++; }
        this.link = null; this.state = 'idle'; this.msg = ''; this.title = ''; this.min = false;
    }
    teardownPlayer() {
        this.tok++;
        clearInterval(this.iv); this.iv = 0;
        if (this.ad) { this.ad.destroy(); this.ad = null; this.tornAt = performance.now(); }
        if (this.ui) this.ui.stage.textContent = '';
    }
    get isOpen() { return !!this.ui; }
    // for the tests and the phone: what plays, plainly
    info() {
        const ad = this.ad;
        return { open: !!this.ui, state: this.state, service: this.link ? this.link.service : '', url: this.link ? this.link.url : '', title: this.title, msg: this.msg, playing: !!(ad && ad.playing), ready: !!(ad && ad.ready), mode: this.mode, routed: !!(ad && ad.routed), cors: ad ? ad.cors : null, code: ad ? ad.code || 0 : 0, preview: !!(ad && ad.preview), held: !!this.held, min: this.min, tunedAway: !!this.tunedAway, stats: { ...this.stats } };
    }
}

// A paste box: an input and a Play button (the phone's "Play a link" screen and Settings, My Music).
// Keys typed into it stay in it (the phone and the game do not see them); Enter plays.
export function pasteBox(lp, parent, onPlayed) {
    const wrap = document.createElement('div');
    wrap.className = 'lp-paste';
    if (!document.getElementById('linkplayer-boxstyle')) { const st = document.createElement('style'); st.id = 'linkplayer-boxstyle'; st.textContent = '.lp-paste{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center;margin:.3rem 0}.lp-paste input{flex:1;min-width:9rem;font:inherit;padding:.3rem .45rem;border-radius:.4rem;border:1px solid rgba(0,171,235,.6);background:rgba(5,26,83,.65);color:#fff}'; document.head.appendChild(st); }
    const inp = document.createElement('input');
    inp.type = 'url'; inp.placeholder = 'Paste a link here (Ctrl+V)'; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.maxLength = 2000; inp.className = 'lp-input'; inp.setAttribute('aria-label', 'A link to play');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn lp-go'; b.textContent = 'Play'; b.dataset.act = 'linkgo';
    const go = () => { const v = inp.value; if (!v.trim()) { inp.focus(); return; } lp.play(v, 'box'); inp.value = ''; inp.blur(); if (onPlayed) onPlayed(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') { e.preventDefault(); inp.blur(); } });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
    inp.addEventListener('paste', (e) => {
        // (a paste into the box plays at once)
        const t = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
        if (t && parseMediaLink(t)) { e.preventDefault(); inp.value = ''; lp.play(t, 'box'); inp.blur(); if (onPlayed) onPlayed(); }
    });
    b.addEventListener('click', go);
    wrap.appendChild(inp); wrap.appendChild(b);
    parent.appendChild(wrap);
    return { wrap, input: inp, button: b, go };
}

export { recentLinks, forgetRecent, clearRecent, linkLabel, SERVICES };

// The owner's featured playlist: at the top of the phone's music app and Settings, My Music, and what
// the station "Link" plays when no link has been pasted yet
export const FEATURED = { url: 'https://open.spotify.com/playlist/5mN7k9bxvIATML6K9RdUOu', title: 'Featured playlist' };

export function installLinkPlayer(game) {
    if (game.linkPlayer) return game.linkPlayer;
    const lp = new LinkPlayer(game);
    game.linkPlayer = lp;
    // Settings, My Music: "Play a link" (the box and the recent links)
    if (game.ui && game.ui.addSettings) {
        game.ui.addSettings(({ section, row }) => {
            section('My Music');
            const box = document.createElement('div');
            box.id = 'linkplayer-settings';
            box.style.cssText = 'grid-column: 1 / -1; display: flex; flex-direction: column; gap: 0.3rem;';
            const draw = () => {
                box.textContent = '';
                const note = document.createElement('div'); note.className = 'note';
                note.textContent = 'Paste a Spotify, YouTube, YouTube Music, SoundCloud or audio-file link: it plays in the game, in a small card (the radio is on "Link" meanwhile). Ctrl+V also works anywhere while the pause menu or the phone is open.';
                box.appendChild(note);
                const fr = document.createElement('div'); fr.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:0.5rem;'; fr.dataset.act = 'featured';
                const ft = document.createElement('span'); ft.textContent = `${FEATURED.title} (Spotify)`; ft.style.cssText = 'font-weight:800;'; fr.appendChild(ft);
                const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'btn'; fb.textContent = 'Play'; fb.addEventListener('click', () => { lp.play(FEATURED.url, 'featured'); setTimeout(draw, 50); }); fr.appendChild(fb);
                box.appendChild(fr);
                pasteBox(lp, box, () => setTimeout(draw, 50));
                const rec = recentLinks();
                if (rec.length) {
                    const h = document.createElement('div'); h.style.cssText = 'font-weight:800; margin-top:0.3rem;'; h.textContent = 'Recent links'; box.appendChild(h);
                    for (const l of rec) {
                        const r = document.createElement('div'); r.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:0.5rem;'; r.dataset.recent = l.url;
                        const t = document.createElement('span'); t.textContent = `${l.title || linkLabel(l)} (${SERVICES[l.service] || 'Link'})`; t.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;'; r.appendChild(t);
                        const bb = document.createElement('span'); bb.style.cssText = 'display:flex; gap:0.3rem; flex:none;';
                        const p = document.createElement('button'); p.type = 'button'; p.className = 'btn'; p.textContent = 'Play'; p.addEventListener('click', () => { lp.play(l, 'recent'); setTimeout(draw, 50); }); bb.appendChild(p);
                        const f = document.createElement('button'); f.type = 'button'; f.className = 'btn'; f.textContent = 'Forget'; f.addEventListener('click', () => { forgetRecent(l.url); draw(); }); bb.appendChild(f);
                        r.appendChild(bb); box.appendChild(r);
                    }
                }
            };
            draw();
            box._draw = draw;
            row('Play a link', box);
        });
    }
    return lp;
}
