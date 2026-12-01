// "Play a link": which service a pasted link belongs to, and what to hand that service's own
// player. Pure code (no page, no network): the player is game/linkplayer.js; the tests run
// these functions in Node (web/test/musiclink.mjs).
//
//   parseMediaLink(text) -> null (not a link at all) or
//     { service: 'spotify',    kind: track|album|playlist|artist|episode|show, id, url, uri }
//     { service: 'youtube',    kind: video|playlist, id (video, may be ''), list, start, music, url }
//     { service: 'soundcloud', kind: track|set|user, url }
//     { service: 'audio',      url, ext }                       a direct audio file
//     { service: 'web',        url }                            anything else on http(s): the player
//                                                              may still find it is audio (Content-Type)
//
// Safety: the text is only ever read through the URL parser. Only http:, https: and spotify:
// are taken; links with a user name or password in them are refused; everything handed on is
// rebuilt from the parsed parts (ids checked against tight patterns), never the raw text.
//
// Recent links (the last ten) are kept in localStorage, "sbs.links.recent", as the game keeps its
// other small lists (JSON, every read and write in a try: a private window just forgets them).

export const SERVICES = { spotify: 'Spotify', youtube: 'YouTube', soundcloud: 'SoundCloud', audio: 'Audio file', web: 'Web page' };
const SPOTIFY_KINDS = ['track', 'album', 'playlist', 'artist', 'episode', 'show'];
const SP_ID = /^[A-Za-z0-9]{16,40}$/;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_LIST = /^[A-Za-z0-9_-]{10,64}$/;
const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|wave|flac|weba)$/i;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const SC_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com']);
const SC_NOT_USERS = new Set(['discover', 'search', 'upload', 'you', 'stream', 'charts', 'settings', 'pages', 'messages', 'notifications', 'terms-of-use', 'imprint', 'mobile', 'people', 'tags', 'feed', 'signin', 'login', 'logout', 'jobs', 'press', 'pro', 'popular', 'connect', 'premium', 'artists', 'creators']);

// The first link in a piece of text ("listen to this: https://... !" works too).
export function findLink(text) {
    const s = String(text == null ? '' : text).slice(0, 4000).trim();
    if (!s) return '';
    let m = /spotify:(?:user:[A-Za-z0-9._-]+:)?[a-z]+:[A-Za-z0-9]+/i.exec(s);
    const h = /https?:\/\/[^\s<>"'`]+/i.exec(s);
    if (h && (!m || h.index < m.index)) m = h;
    if (m) return m[0].replace(/[),.;!?\]]+$/, '');
    // a bare host the player may type without the scheme
    const b = /(?:^|\s)((?:www\.|m\.|music\.)?(?:open\.spotify\.com|youtube\.com|youtu\.be|soundcloud\.com|on\.soundcloud\.com)\/[^\s<>"'`]*)/i.exec(s);
    return b ? `https://${b[1].replace(/[),.;!?\]]+$/, '')}` : '';
}

// YouTube's t= / start= (90, 90s, 1m30s, 1h2m3s) -> seconds
function ytTime(v) {
    if (!v) return 0;
    if (/^\d+$/.test(v)) return Math.min(86400, Number(v));
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
    return m ? Math.min(86400, (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) : 0;
}

function spotify(kind, id) {
    if (!SPOTIFY_KINDS.includes(kind) || !SP_ID.test(id)) return null;
    return { service: 'spotify', kind, id, url: `https://open.spotify.com/${kind}/${id}`, uri: `spotify:${kind}:${id}` };
}

export function parseMediaLink(text) {
    const raw = findLink(text);
    if (!raw) return null;
    // spotify:track:ID (and the old spotify:user:NAME:playlist:ID)
    if (/^spotify:/i.test(raw)) {
        const parts = raw.split(':');
        if (parts.length === 5 && parts[1] === 'user') return spotify(parts[3], parts[4]);
        return parts.length === 3 ? spotify(parts[1].toLowerCase(), parts[2]) : null;
    }
    let u;
    try { u = new URL(raw); } catch (e) { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    if (!host || host.length > 253) return null;
    const segs = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    // ---- Spotify
    if (host === 'open.spotify.com' || host === 'play.spotify.com') {
        let i = 0;
        if (segs[i] && /^intl-[a-z-]+$/i.test(segs[i])) i++;
        if (segs[i] === 'embed' || segs[i] === 'embed-podcast') i++;
        if (segs[i] === 'user' && segs[i + 2] === 'playlist') i += 2;
        const r = spotify((segs[i] || '').toLowerCase(), segs[i + 1] || '');
        return r || { service: 'web', url: u.href, note: 'spotify' };
    }
    if (host === 'spotify.link' || host === 'spotify.app.link') return { service: 'web', url: u.href, note: 'spotify-short' };
    // ---- YouTube and YouTube Music
    if (YT_HOSTS.has(host)) {
        const q = u.searchParams, music = host === 'music.youtube.com';
        let id = '';
        if (host.endsWith('youtu.be')) id = segs[0] || '';
        else if (segs[0] === 'watch') id = q.get('v') || '';
        else if (['shorts', 'live', 'embed', 'v', 'e'].includes(segs[0])) id = segs[1] || '';
        else if (segs.length === 0 && q.get('v')) id = q.get('v');
        const list = q.get('list') || '';
        const okId = YT_ID.test(id), okList = YT_LIST.test(list) && segs[0] !== 'shorts';
        if (!okId && !(okList && (segs[0] === 'playlist' || segs[0] === 'watch' || segs[0] === 'embed' || host.endsWith('youtu.be')))) return { service: 'web', url: u.href, note: 'youtube' };
        const start = ytTime(q.get('t') || q.get('start') || '');
        const vid = okId ? id : '';
        const l = okList ? list : '';
        const url = vid ? `https://${music ? 'music.youtube.com' : 'www.youtube.com'}/watch?v=${vid}${l ? `&list=${l}` : ''}${start ? `&t=${start}s` : ''}` : `https://${music ? 'music.youtube.com' : 'www.youtube.com'}/playlist?list=${l}`;
        return { service: 'youtube', kind: vid ? 'video' : 'playlist', id: vid, list: l, start, music, short: segs[0] === 'shorts', url };
    }
    // ---- SoundCloud
    if (SC_HOSTS.has(host)) {
        if (host === 'on.soundcloud.com') return segs[0] && /^[A-Za-z0-9]{3,20}$/.test(segs[0]) ? { service: 'soundcloud', kind: 'short', url: `https://on.soundcloud.com/${segs[0]}` } : null;
        const ok = (x) => /^[A-Za-z0-9_-]{1,100}$/.test(x || '');
        if (!ok(segs[0]) || SC_NOT_USERS.has(segs[0].toLowerCase())) return { service: 'web', url: u.href, note: 'soundcloud' };
        let kind = 'user', path = [segs[0]];
        if (segs[1] === 'sets' && ok(segs[2])) { kind = 'set'; path = [segs[0], 'sets', segs[2]]; }
        else if (ok(segs[1]) && !['sets', 'likes', 'tracks', 'albums', 'reposts', 'followers', 'following', 'comments', 'popular-tracks', 'spotlight'].includes(segs[1])) {
            kind = 'track'; path = [segs[0], segs[1]];
            if (ok(segs[2]) && segs[2].length >= 3 && segs[2].startsWith('s-')) path.push(segs[2]);       // a private link's secret token
        }
        return { service: 'soundcloud', kind, url: `https://soundcloud.com/${path.join('/')}` };
    }
    // ---- a direct audio file (by the name's ending)
    const m = AUDIO_EXT.exec(u.pathname);
    u.hash = '';
    if (m) return { service: 'audio', ext: m[1].toLowerCase(), url: u.href, name: (segs[segs.length - 1] || 'Audio file').slice(0, 120) };
    return { service: 'web', url: u.href };
}

// What the services' own players are handed (only from a parsed link).
export const spotifyEmbedUrl = (l) => `https://open.spotify.com/embed/${l.kind}/${l.id}?utm_source=generator`;
export function soundcloudWidgetUrl(l) {
    const p = new URLSearchParams({ url: l.url, auto_play: 'true', visual: 'false', show_artwork: 'true', hide_related: 'true', show_comments: 'false', show_user: 'true', show_reposts: 'false', show_teaser: 'false', buying: 'false', sharing: 'false', download: 'false' });
    return `https://w.soundcloud.com/player/?${p.toString()}`;
}
// A short name for a link before its player has said its title.
export function linkLabel(l) {
    if (!l) return '';
    if (l.service === 'spotify') return `Spotify ${l.kind}`;
    if (l.service === 'youtube') return `${l.music ? 'YouTube Music' : 'YouTube'} ${l.kind === 'playlist' ? 'playlist' : l.list ? 'video in a playlist' : l.short ? 'short' : 'video'}`;
    if (l.service === 'soundcloud') { const p = l.url.split('/').slice(3); return l.kind === 'set' ? `SoundCloud playlist: ${p[2] || ''}` : l.kind === 'track' ? `SoundCloud: ${p[1] || ''}` : `SoundCloud: ${p[0] || ''}`; }
    if (l.service === 'audio') return l.name || 'Audio file';
    try { return new URL(l.url).hostname; } catch (e) { return 'Link'; }
}

// ---------------------------------------------------------------- recent links
export const RECENT_KEY = 'sbs.links.recent';
const OLD_KEY = 'sbs.spotify.links';
export const RECENT_MAX = 10;
const store = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } };

export function recentLinks() {
    const ls = store();
    if (!ls) return [];
    let a = [];
    try { a = JSON.parse(ls.getItem(RECENT_KEY) || 'null'); } catch (e) { a = null; }
    if (!Array.isArray(a)) {
        // (the round-6 Spotify links, kept under their old name, come along once)
        a = [];
        try { const o = JSON.parse(ls.getItem(OLD_KEY) || '[]'); if (Array.isArray(o)) a = o.map((x) => ({ url: x && x.url })); } catch (e) { /* */ }
    }
    const out = [];
    for (const x of a) {
        if (!x || typeof x.url !== 'string') continue;
        const l = parseMediaLink(x.url);
        if (!l || out.some((y) => y.url === l.url)) continue;
        l.title = typeof x.title === 'string' ? x.title.slice(0, 120) : '';
        l.at = Number(x.at) || 0;
        out.push(l);
        if (out.length >= RECENT_MAX) break;
    }
    return out;
}
function writeRecent(list) {
    const ls = store();
    if (!ls) return false;
    try { ls.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX).map((l) => ({ url: l.url, title: l.title || '', at: l.at || 0 })))); return true; } catch (e) { return false; }
}
export function rememberLink(l, title) {
    if (!l || !l.url) return false;
    const list = recentLinks();
    const old = list.find((x) => x.url === l.url);
    const rest = list.filter((x) => x.url !== l.url);
    rest.unshift({ ...l, title: (title || (old && old.title) || '').slice(0, 120), at: Date.now() });
    return writeRecent(rest);
}
export function forgetRecent(url) { return writeRecent(recentLinks().filter((x) => x.url !== url)); }
export function clearRecent() { return writeRecent([]); }
