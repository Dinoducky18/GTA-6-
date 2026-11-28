// "Spotify link" in the phone's Spotify app: the player pastes an open.spotify.com link (a
// playlist, album, artist, track, show or episode) and Spotify's own embed player for it shows in
// the phone (an iframe of https://open.spotify.com/embed/<type>/<id>, with play and skip inside
// it; Spotify decides between whole tracks and 30-second previews by the browser's login). No
// Web API, no sign-in, no SDK: only the embed page Spotify offers for links.
//
// The iframe is made the first time a link is played and then kept, out of sight, while the
// phone is put away, so the music goes on; "Stop the Spotify player" removes it. Up to ten
// links are kept in localStorage ("sbs.spotify.links"). The game's car-radio effect cannot apply
// to Spotify's sound (it is another site's page). Where the embed cannot load (offline, a
// blocked network), the screen offers the link to open in the browser instead.

const KEY = 'sbs.spotify.links', MAX = 10;
const TYPES = ['playlist', 'album', 'artist', 'track', 'show', 'episode'];

// open.spotify.com/(intl-xx/)<type>/<id>(?...) or spotify:<type>:<id> -> { type, id, url } or null
export function parseLink(text) {
    const s = String(text || '').trim();
    let m = /^spotify:([a-z]+):([A-Za-z0-9]{10,40})$/.exec(s);
    if (!m) m = /^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?([a-z]+)\/([A-Za-z0-9]{10,40})(?:[/?#].*)?$/.exec(s);
    if (!m || !TYPES.includes(m[1])) return null;
    return { type: m[1], id: m[2], url: `https://open.spotify.com/${m[1]}/${m[2]}` };
}
export const embedUrl = (l) => `https://open.spotify.com/embed/${l.type}/${l.id}`;

export function savedLinks() {
    try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.map((x) => parseLink(x && x.url)).filter(Boolean).slice(0, MAX) : []; } catch (e) { return []; }
}
export function saveLink(l) {
    const list = savedLinks().filter((x) => x.url !== l.url);
    list.unshift(l);
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX).map((x) => ({ url: x.url })))); return true; } catch (e) { return false; }
}
export function forgetLink(l) {
    try { localStorage.setItem(KEY, JSON.stringify(savedLinks().filter((x) => x.url !== l.url).map((x) => ({ url: x.url })))); } catch (e) { /* storage refused */ }
}

// The one player: its frame, where it shows, whether it loaded.
export const Player = {
    box: null, frame: null, link: null, loaded: false, failed: false, timer: 0,
    play(l) {
        if (!this.box) {
            const b = this.box = document.createElement('div');
            b.id = 'spotify-embed';
            b.style.cssText = 'position:fixed; left:-10000px; top:0; width:240px; height:352px; z-index:9; border-radius:12px; overflow:hidden; pointer-events:auto;';
            document.body.appendChild(b);
        }
        if (this.link && this.link.url === l.url && this.frame) return;
        if (this.frame) this.frame.remove();
        const f = this.frame = document.createElement('iframe');
        f.title = 'Spotify player';
        f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
        f.style.cssText = 'width:100%; height:100%; border:0;';
        this.link = l; this.loaded = false; this.failed = false;
        f.addEventListener('load', () => { this.loaded = true; this.loads = (this.loads || 0) + 1; });
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { if (!this.loaded) this.failed = true; }, 9000);
        f.src = embedUrl(l);
        this.box.appendChild(f);
        this.made = (this.made || 0) + 1;
    },
    // over the placeholder on the phone's screen, or out of sight (still playing)
    place(el) {
        if (!this.box) return;
        if (!el || !el.isConnected) { this.box.style.left = '-10000px'; return; }
        const r = el.getBoundingClientRect(), sc = document.getElementById('ph-screen'), q = sc ? sc.getBoundingClientRect() : r;
        const top = Math.max(r.top, q.top), bottom = Math.min(r.bottom, q.bottom);
        if (bottom - top < 40) { this.box.style.left = '-10000px'; return; }
        Object.assign(this.box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, clipPath: `inset(${Math.max(0, top - r.top)}px 0 ${Math.max(0, r.bottom - bottom)}px 0 round 12px)` });
    },
    stop() { if (this.frame) this.frame.remove(); this.frame = null; this.link = null; this.loaded = false; this.failed = false; clearTimeout(this.timer); if (this.box) this.box.style.left = '-10000px'; },
};
