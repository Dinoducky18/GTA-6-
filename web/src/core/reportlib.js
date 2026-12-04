// The parts of the support report that are plain functions (round 22; game/report.js puts the report together).
// Nothing here touches the page: web/test/report.test.mjs runs every function with plain node.
//
//   scrub(text)             takes out of a text whatever could say who the player is or where their files are:
//                           file:// addresses and folder paths (only the last name of a path is kept, and not even
//                           that when it is the user's own folder), web addresses down to the site's name (a pasted
//                           music link never shows), e-mail addresses
//   publicSettings(s)       the settings as they may be shown: numbers, switches and short plain words; anything
//                           whose name or value looks like a link, a name, a file or a search is left out
//   FrameRing               the last 3600 frame intervals (a Float32Array; push() allocates nothing)
//   frameStats(ring, ms)    frames, average, median, 1 % low, 0.1 % low, worst, frames over 33 and over 50 ms of
//                           the last `ms` milliseconds of play
//   logLines(items)         the warnings and errors boot.js kept, one line each, scrubbed

const USER_DIRS = /^(users|home|documents and settings)$/i;

// The last name of a path ("C:\Users\Ann\Desktop\game.html:12:3" gives "game.html:12:3"); "<user>" when the
// path ends at the user's own folder.
function lastName(p) {
    const parts = String(p).replace(/[\\/]+$/, '').split(/[\\/]+/).filter(Boolean);
    if (!parts.length) return '';
    let last = parts[parts.length - 1];
    if (parts.length >= 2 && USER_DIRS.test(parts[parts.length - 2])) return '<user>';
    try { last = decodeURIComponent(last); } catch (e) { /* as it is */ }
    return last.replace(/[?#].*$/, '');
}
const short = (p) => { const n = lastName(p); return n ? `<path>/${n}` : '<path>'; };

export function scrub(text) {
    let s = String(text === undefined || text === null ? '' : text);
    // file:// addresses (percent-encoded: no spaces)
    s = s.replace(/file:\/+[^\s"'<>()]*/gi, (m) => short(m.replace(/^file:\/+/i, '/')));
    // web addresses: the site only (what comes after it can be a playlist, an account, a search)
    s = s.replace(/\b((?:https?|wss?|ftp):\/\/)([^\s/"'<>()]+)([^\s"'<>()]*)/gi, (m, scheme, host, rest) => `${scheme}${host.replace(/^.*@/, '')}${rest && rest !== '/' ? '/...' : rest}`);
    // e-mail addresses
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, '<email>');
    // music-service addresses without a site (spotify:playlist:...)
    s = s.replace(/\b(spotify|soundcloud|youtube):[A-Za-z0-9:_-]{3,}/gi, '$1:...');
    // Windows network paths (\\server\share\...)
    s = s.replace(/\\\\[^\\/\s"'<>|]+\\(?:[^\\/:*?"<>|\r\n]+\\)*[^\\/:*?"<>|\r\n\s)']*/g, (m) => short(m));
    // Windows paths with a drive letter (folder names may have spaces; the last name may not)
    s = s.replace(/(^|[^A-Za-z0-9])([A-Za-z]:[\\/](?:[^\\/:*?"<>|\r\n]+[\\/])*[^\\/:*?"<>|\r\n\s)']*)/g, (m, pre, p) => pre + short(p.slice(2)));
    // Unix and macOS paths that start in a system or user folder
    s = s.replace(/(^|[\s"'(=:,;[<>])(\/(?:home|Users|root|var|tmp|private|Volumes|mnt|media|opt|usr|etc|data|storage|sdcard)(?:\/[^\s"'<>():]*)*)/g, (m, pre, p) => pre + short(p));
    // and whatever is left that names a user folder
    s = s.replace(/([\\/])(Users|home|Documents and Settings)[\\/]+[^\\/\s"'<>:]+/gi, '$1$2/<user>');
    return s;
}

// ---------------------------------------------------------------- the settings
const PRIVATE_KEY = /link|url|uri|playlist|track|song|token|secret|pass|user|mail|name|recent|history|search|query|text|title|note|path|file|dir|folder|account|login|address/i;
const LINKISH = /:\/\/|^www\.|^[a-z][a-z0-9+.-]{1,12}:\S/i;
const LEFT_OUT = '(left out)';

function publicValue(key, v, depth) {
    if (v === null || v === undefined) return v === null ? null : undefined;
    const t = typeof v;
    if (t === 'number') return Number.isFinite(v) ? Math.round(v * 10000) / 10000 : String(v);
    if (t === 'boolean') return v;
    if (t === 'string') {
        if (PRIVATE_KEY.test(key) || LINKISH.test(v)) return LEFT_OUT;
        return scrub(v).slice(0, 160);
    }
    if (t !== 'object') return undefined;
    if (PRIVATE_KEY.test(key)) return LEFT_OUT;
    if (depth >= 4) return '(...)';
    if (Array.isArray(v)) {
        const out = v.slice(0, 24).map((x) => publicValue(key, x, depth + 1)).filter((x) => x !== undefined);
        if (v.length > 24) out.push(`(${v.length - 24} more)`);
        return out;
    }
    const out = {};
    let n = 0;
    for (const k of Object.keys(v)) {
        if (++n > 80) { out['...'] = '(more)'; break; }
        const pv = PRIVATE_KEY.test(k) ? LEFT_OUT : publicValue(k, v[k], depth + 1);
        if (pv !== undefined) out[k] = pv;
    }
    return out;
}
export function publicSettings(settings) {
    const out = {};
    if (!settings || typeof settings !== 'object') return out;
    for (const k of Object.keys(settings).sort()) {
        const pv = PRIVATE_KEY.test(k) ? LEFT_OUT : publicValue(k, settings[k], 0);
        if (pv !== undefined) out[k] = pv;
    }
    return out;
}
// ... as lines of text: plain values several to a line, anything nested on a line of its own
export function settingsLines(settings, width = 110) {
    const pub = publicSettings(settings), lines = [];
    let line = '';
    const flush = () => { if (line) lines.push(line); line = ''; };
    for (const k of Object.keys(pub)) {
        const v = pub[k];
        if (v !== null && typeof v === 'object') { flush(); lines.push(`${k}: ${JSON.stringify(v)}`.slice(0, 1200)); continue; }
        const item = `${k}=${v}`;
        if (line && line.length + item.length + 2 > width) flush();
        line = line ? `${line}, ${item}` : item;
    }
    flush();
    return lines;
}

// ---------------------------------------------------------------- frame times
export const RING_FRAMES = 3600;      // a minute at 60 frames a second
export class FrameRing {
    constructor(size = RING_FRAMES) { this.buf = new Float32Array(size); this.at = 0; this.n = 0; }
    // one frame of play: the time since the frame before, ms
    push(ms) {
        const b = this.buf;
        b[this.at] = ms;
        this.at = this.at + 1 === b.length ? 0 : this.at + 1;
        if (this.n < b.length) this.n++;
    }
    clear() { this.at = 0; this.n = 0; }
}
// The newest frames of the ring that together last `windowMs` (all of them when the ring holds less).
export function frameStats(ring, windowMs = 60000) {
    const out = { frames: 0, seconds: 0, avg: 0, median: 0, low1: 0, low01: 0, worst: 0, over33: 0, over50: 0 };
    if (!ring || !ring.n) return out;
    const b = ring.buf, size = b.length;
    let sum = 0, n = 0, over33 = 0, over50 = 0, i = ring.at;
    while (n < ring.n && sum < windowMs) {
        i = i === 0 ? size - 1 : i - 1;
        const v = b[i];
        sum += v; n++;
        if (v > 33.4) { over33++; if (v > 50) over50++; }
    }
    const a = new Float32Array(n);
    for (let k = 0, j = ring.at; k < n; k++) { j = j === 0 ? size - 1 : j - 1; a[k] = b[j]; }
    a.sort();
    const q = (p) => a[Math.min(n - 1, Math.floor(p * n))];
    out.frames = n; out.seconds = sum / 1000; out.avg = sum / n; out.median = q(0.5);
    out.low1 = q(0.99); out.low01 = q(0.999); out.worst = a[n - 1]; out.over33 = over33; out.over50 = over50;
    return out;
}
const fpsOf = (ms) => (ms > 0 ? 1000 / ms : 0);
export function frameLines(st) {
    if (!st || !st.frames) return ['No frames of play measured yet (the numbers are taken while a game is running).'];
    const f = (ms) => `${ms.toFixed(1)} ms (${fpsOf(ms).toFixed(0)} fps)`;
    return [
        `Frames: ${st.frames} over ${st.seconds.toFixed(1)} s of play`,
        `Average: ${f(st.avg)}   Median: ${f(st.median)}`,
        `1 % low: ${f(st.low1)}   0.1 % low: ${f(st.low01)}   Worst: ${st.worst.toFixed(1)} ms`,
        `Frames over 33 ms: ${st.over33}   over 50 ms: ${st.over50}`,
    ];
}

// ---------------------------------------------------------------- warnings and errors
// items: [{ kind, text, at, last, n }] as boot.js keeps them (at, last: seconds since the page started)
export function logLines(items, max = 50) {
    const list = Array.isArray(items) ? items.slice(-max) : [];
    if (!list.length) return ['None.'];
    return list.map((it) => {
        const at = Number(it.at) || 0, n = Number(it.n) || 1;
        const text = scrub(String(it.text || '')).replace(/\s*\n\s*/g, ' | ').slice(0, 500);
        return `[${at.toFixed(1).padStart(7)} s] ${String(it.kind || 'log')}${n > 1 ? ` x${n} (last at ${(Number(it.last) || at).toFixed(1)} s)` : ''}: ${text}`;
    });
}
