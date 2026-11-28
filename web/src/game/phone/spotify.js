// Spotify (lettering only; the icon is our own): the radio's stations as playlists, and My
// Music, the player's own songs (audio/mymusic.js). Play, pause, skip, shuffle. A station
// chosen here plays through earphones wherever the character is (audio.radioAnywhere) and is
// the car radio's station in a car; the same station as , and . choose at the wheel.
//
// My Music: "Add songs" opens the browser's file picker (audio files, several at once); "Add
// a folder" picks a whole folder where the browser can. The songs are kept in this browser
// (IndexedDB), never in the game's file or the saved game. A song's row plays it; its own
// screen removes it.
//
// (internal id 'radio', as before: saves and tests use it)

import { STATIONS, MY_STATION } from '../../audio/radio.js';
import { row, line, head, el, ICON } from './kit.js';
import { GLYPH } from './icons.js';
import { parseLink, savedLinks, saveLink, forgetLink, Player } from './embed.js';

const STYLE = { synth: 'synth pop', lounge: 'lounge jazz', drive: 'rock', chill: 'slow electronics', house: 'house' };
const ART = ['#ff5f6d,#ffc371', '#4e54c8,#8f94fb', '#11998e,#38ef7d', '#fc4a1a,#f7b733', '#6a3093,#a044ff', '#141e30,#243b55', '#ee0979,#ff6a00', '#00b09b,#96c93d', '#8e2de2,#4a00e0', '#ff416c,#ff4b2b', '#1f4037,#99f2c8', '#f953c6,#b91d73', '#232526,#414345'];
const svg = (d) => `<svg viewBox="0 0 24 24" fill="currentColor">${d}</svg>`;
const IC = { prev: svg('<path d="M6 5h2v14H6zM20 5v14L9 12z"/>'), next: svg('<path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/>'), play: svg('<path d="M7 4l13 8-13 8z"/>'), pause: svg('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'), shuffle: svg('<path d="M16 4h4v4l-1.4-1.4-3.8 3.8-1.4-1.4 3.8-3.8zM4 6h4.5l9 10.6L19 15v5h-5l1.6-1.6L7.6 8H4zM4 16h3.6l2.2-2.6 1.4 1.4L8.5 18H4z"/>') };

// One input for picking files, one for folders (made once, kept out of sight).
let pickers = null;
export function pickMusic(mine, folder, done) {
    if (!pickers) {
        pickers = {};
        for (const k of ['files', 'folder']) {
            const inp = document.createElement('input');
            inp.type = 'file'; inp.accept = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.webm'; inp.multiple = true;
            inp.id = k === 'files' ? 'mymusic-files' : 'mymusic-folder';
            if (k === 'folder') { inp.setAttribute('webkitdirectory', ''); inp.setAttribute('directory', ''); }
            inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
            document.body.appendChild(inp);
            pickers[k] = inp;
        }
    }
    const inp = pickers[folder ? 'folder' : 'files'];
    inp.onchange = async () => { const files = Array.from(inp.files || []); inp.value = ''; const n = await mine.add(files); done(n, files.length); };
    try { inp.click(); } catch (e) { done(0, 0); }
}
export const folderPicking = () => typeof document !== 'undefined' && 'webkitdirectory' in document.createElement('input');

export function spotifyApp(game, phone) {
    const A = () => game.audio;
    const mineOf = () => { const a = A(); return a && a.radio ? a.radio.mine : null; };
    const on = () => { const a = A(); return !!a && (phone.earphones || (game.mode === 'drive' && a.station >= 0)); };
    const set = (k) => {
        const a = A();
        if (!a) return;
        a.station = k; a.radioText = '';
        phone.earphones = k >= 0;
        a.radioAnywhere = phone.earphones;
        phone.render();
    };
    const step = (d) => { const a = A(); if (!a) return; const n = STATIONS.length; set(((a.station < 0 ? (d > 0 ? -1 : 0) : a.station) + d + n) % n); };
    const nowText = () => {
        const a = A();
        if (!a || !on() || a.station < 0) return ['Nothing playing', 'Choose a playlist below'];
        const st = STATIONS[a.station];
        if (st.mine) { const m = mineOf(), t = m ? m.nowText() : ''; return [t ? (m.songs[m.cur] || {}).title || t : 'My Music', t ? `${(m.songs[m.cur] || {}).artist || 'Unknown artist'}${m.wantPlay ? '' : ' (paused)'}` : m && m.songs.length ? 'Press play' : 'Add your own songs below']; }
        const tt = a.radio ? a.radio.nowTitle(a.station) : '';
        return [tt || st.name, `${st.name}: ${st.label || STYLE[st.style] || st.style}`];
    };
    // a song of My Music: play it, remove it
    const songScreen = (m, s0) => phone.push(s0.title, (s) => {
        line(s, `${s0.artist || 'Unknown artist'}. ${s0.name}`, 'ph-text');
        row(s, { title: 'Play', sub: 'On My Music', icon: GLYPH.music, pick: () => { set(MY_STATION); m.play(m.songs.indexOf(s0)); phone.back(); } }).dataset.act = 'play';
        row(s, { title: 'Remove from My Music', sub: 'Deletes it from this browser (the file on your computer stays)', pick: async () => { await m.remove(s0.id); phone.back(); } }).dataset.act = 'remove';
        return null;
    });
    // My Music by artist (from the tags): an artist's songs, shuffled on their own
    const artists = (m) => phone.push('Artists', (s) => {
        const list = m.artists();
        if (!list.length) line(s, 'No songs yet.');
        for (const ar of list) row(s, { title: ar.name, sub: `${ar.idx.length} song${ar.idx.length === 1 ? '' : 's'}`, icon: ar.name.charAt(0), pick: () => phone.push(ar.name, (q) => {
            row(q, { title: `Shuffle ${ar.name}`, sub: 'Only this artist, in any order', icon: GLYPH.music, pick: () => { set(MY_STATION); m.playArtist(ar.name); phone.back(); } }).dataset.act = 'shuffle-artist';
            for (const i of ar.idx) { const sg = m.songs[i]; row(q, { title: sg.title, sub: sg.artist || 'Unknown artist', pick: () => songScreen(m, sg) }).dataset.song = i; }
            return null;
        }) }).dataset.artist = ar.name;
        return null;
    });
    // a Spotify link: Spotify's own player in the phone (embed.js)
    const linkScreen = (l) => phone.push('Spotify link', (s) => {
        Player.play(l);
        line(s, `Spotify's own player for this ${l.type}. The car radio effect cannot apply to it.`);
        const ph = el('div', 'ph-embed', null, s);
        ph.style.cssText = 'height: 352px; border-radius: 12px; background: #121212; margin-bottom: 0.5rem;';
        const note = line(s, '');
        const a = el('a', 'ph-item ph-row', null, s);
        a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; a.dataset.act = 'browser';
        el('span', 'ph-what', 'Open this link in your browser', a);
        row(s, { title: 'Stop the Spotify player', sub: 'It goes on playing while the phone is put away until then', pick: () => { Player.stop(); phone.back(); } }).dataset.act = 'stop';
        row(s, { title: 'Forget this link', pick: () => { forgetLink(l); Player.stop(); phone.back(); } }).dataset.act = 'forget';
        const sc = document.getElementById('ph-screen'), place = () => Player.place(ph);
        sc.addEventListener('scroll', place);
        requestAnimationFrame(place);
        return {
            close: () => { sc.removeEventListener('scroll', place); Player.place(null); },
            tick: () => { place(); const t = Player.failed ? 'The player did not load here (no network, or it is blocked). Open this link in your browser instead.' : Player.loaded ? '' : 'Loading Spotify...'; if (note.textContent !== t) note.textContent = t; },
        };
    });
    const pasteLink = () => {
        let text = '';
        try { text = window.prompt('Paste an open.spotify.com link (a playlist, album, artist or track):', '') || ''; } catch (e) { text = ''; }
        if (!text) return;
        const l = parseLink(text);
        if (!l) { game.ui.message('That is not a Spotify link', 3); phone.badLink = text; return; }
        saveLink(l);
        linkScreen(l);
    };
    const open = (s) => {
        const a = A();
        if (!a) { line(s, 'No sound on this device.'); return null; }
        const m = mineOf();
        // now playing
        const pl = el('div', 'ph-player', null, s);
        const k = on() ? a.station : -1;
        const art = el('div', 'ph-art', null, pl);
        art.style.background = `linear-gradient(150deg, ${ART[(k + 13) % ART.length]})`;
        art.innerHTML = GLYPH.music;
        const [t1, t2] = nowText();
        const big = el('div', 'ph-big', t1, pl), sub = el('div', 'ph-note', t2, pl);
        const bar = el('div', 'ph-bar2', null, pl), fill = el('i', null, null, bar);
        const ctl = el('div', 'ph-ctl', null, s);
        const btn = (html, title, pick, cls) => { const b = el('div', `ph-item${cls ? ` ${cls}` : ''}`, null, ctl); b.innerHTML = html; b.title = title; b._pick = pick; b.dataset.ctl = title.toLowerCase(); return b; };
        const isMine = () => on() && a.station === MY_STATION;
        btn(IC.prev, 'Previous', () => { if (isMine() && m) m.prev(); else step(-1); setTimeout(() => phone.render(), 60); });
        const playing = on() && a.station >= 0 && (!isMine() || (m && m.wantPlay));
        btn(playing ? IC.pause : IC.play, playing ? 'Pause' : 'Play', () => {
            if (isMine() && m) { m.toggle(); phone.render(); return; }
            if (on() && a.station >= 0) set(-1); else set(phone.lastStation >= 0 ? phone.lastStation : 0);
        }, 'big');
        btn(IC.next, 'Next', () => { if (isMine() && m) m.next(); else step(1); setTimeout(() => phone.render(), 60); });
        btn(IC.shuffle, 'Shuffle', () => { if (m) m.setShuffle(!m.shuffle); phone.render(); }, m && m.shuffle ? 'on' : '');
        if (on() && a.station >= 0) phone.lastStation = a.station;
        // the stations as playlists
        head(s, 'Playlists');
        line(s, phone.earphones ? 'Earphones in: it plays wherever you are, and in the car.' : 'Choose one to listen through earphones, on foot or in a car.');
        STATIONS.forEach((st, i) => {
            if (st.mine) return;
            const here = on() && a.station === i;
            const r = row(s, { title: st.name, sub: st.label || STYLE[st.style] || st.style, right: here ? 'playing' : '', cls: here ? 'done' : '', icon: String(i + 1), pick: () => set(i) });
            r.dataset.station = i;
        });
        // My Music
        head(s, 'My Music');
        const here = on() && a.station === MY_STATION;
        const mr = row(s, { title: 'My Music', sub: m ? `${m.songs.length} song${m.songs.length === 1 ? '' : 's'} of your own${m.shuffle ? ', shuffled' : ''}` : 'Not available here', right: here ? 'playing' : '', cls: here ? 'done' : '', icon: GLYPH.music, off: !m, pick: () => { set(MY_STATION); if (m && m.songs.length) m.play(); } });
        mr.dataset.station = MY_STATION;
        if (m) {
            const added = (n, tried) => { phone.added = n; game.ui.toast(n ? `My Music: ${n} song${n === 1 ? '' : 's'} added` : tried ? 'My Music: those were not audio files' : 'My Music: nothing added', { kind: n ? 'good' : 'info', key: 'mymusic', secs: 3 }); phone.render(); };
            row(s, { title: 'Add songs', sub: 'Pick music files on this computer', icon: '+', pick: () => pickMusic(m, false, added) }).dataset.act = 'add';
            if (folderPicking()) row(s, { title: 'Add a folder', sub: 'Every song in a folder', icon: '+', pick: () => pickMusic(m, true, added) }).dataset.act = 'folder';
            if (m.note) line(s, m.note);
            else line(s, 'Kept in this browser, never in the game\'s file or the repository. Nothing leaves this computer.');
            if (m.skipNote) { line(s, m.skipNote); m.skipNote = ''; }
            if (m.failed.length) line(s, `Could not be read: ${m.failed.map((f) => `${f.name} (${f.why})`).join('; ')}`);
            if (m.songs.length) row(s, { title: 'Artists', sub: `${m.artists().length} from your songs' tags`, icon: GLYPH.music, pick: () => artists(m) }).dataset.act = 'artists';
            line(s, 'Tip: drop music files or a folder on the game window at any time to add them.');
            m.songs.forEach((sg, i) => {
                const cur = i === m.cur && here;
                const r = row(s, { title: sg.title, sub: sg.artist || 'Unknown artist', right: cur ? (m.playing ? 'playing' : 'paused') : '', cls: cur ? 'done' : '', pick: () => songScreen(m, sg) });
                r.dataset.song = i;
            });
        }
        // Spotify links and outside music
        head(s, 'Spotify link');
        line(s, 'Your own Spotify: paste a link and Spotify\'s player plays it here.');
        row(s, { title: 'Paste a Spotify link', sub: 'A playlist, album, artist or track', icon: '+', pick: pasteLink }).dataset.act = 'paste';
        for (const l of savedLinks()) row(s, { title: `${l.type.charAt(0).toUpperCase()}${l.type.slice(1)}`, sub: l.url.replace('https://', ''), right: Player.link && Player.link.url === l.url ? 'playing' : '', icon: '\u266A', pick: () => linkScreen(l) }).dataset.link = l.url;
        const out = !!game.settings.outsideMusic;
        row(s, { title: 'Outside music', sub: out ? 'On: the game\'s radio is silent everywhere' : 'Off: turn on to hear music from another tab or app', right: out ? 'On' : 'Off', cls: out ? 'done' : '', pick: () => { game.settings.outsideMusic = !out; if (game.ui && game.ui.changed) game.ui.changed('outsideMusic'); phone.render(); } }).dataset.act = 'outside';
        const off = m ? m.onChange(() => { if (phone.view && phone.view.app === 'radio' && phone.stack.length === 2 && !phone.rerender) { phone.rerender = true; setTimeout(() => { phone.rerender = false; if (phone.isOpen && phone.view && phone.view.app === 'radio' && phone.stack.length === 2) phone.render(); }, 30); } }) : null;
        let last = '';
        return {
            close: () => { if (off) off(); },
            tick: () => {
                const [x1, x2] = nowText();
                const key = `${x1}|${x2}`;
                if (key !== last) { last = key; big.textContent = x1; sub.textContent = x2; }
                const p = isMine() && m ? m.position() : null;
                fill.style.width = p && p.d > 0 ? `${Math.min(100, 100 * p.t / p.d).toFixed(1)}%` : on() && a.station >= 0 ? '100%' : '0%';
            },
        };
    };
    return { id: 'radio', name: 'Spotify', icon: ICON.radio, open };
}
