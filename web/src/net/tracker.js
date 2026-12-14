// Round 30 (multiplayer): meeting on public WebTorrent trackers, with no account and no server of ours
// (net/roomcode.js explains the room code, the topic and the sealing).
//
// A WebTorrent tracker is a free public WebSocket service that browsers use to find each other for file sharing. It
// passes "offers" and "answers" between the browsers that announce the same 20-character topic. Here:
//   the host's game     announces the room's topic (no offers) on every tracker, again every ANNOUNCE_MS, and answers
//                       each sealed invite that arrives (once per invite)
//   a joiner's game     announces the topic with ONE sealed invite (its own WebRTC offer, as an invite code), again
//                       every RETRY_MS until a sealed answer comes back, on every tracker at once; the first answer wins
// The trackers are tried in parallel; the list is the player's (Multiplayer screen); nothing is sent until Host or Join.
// Everything that arrives is checked: at most 64 KB, JSON, the room's topic, and it must open with the room's key.

import { seal, open } from './roomcode.js';

export const DEFAULT_TRACKERS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev', 'wss://tracker.novage.com.ua', 'wss://tracker.btorrent.xyz', 'wss://tracker.files.fm:7073/announce'];
const ANNOUNCE_MS = 25000, RETRY_MS = 5000, MAX_IN = 65536;
const URL_RE = /^wss:\/\/[a-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._~/-]*)?$/;
const LOCAL_RE = /^ws:\/\/127\.0\.0\.1:\d+(\/[A-Za-z0-9._~/-]*)?$/;          // (the tests' own fake tracker only)

// The player's list, cleaned: wss:// addresses only, at most 8
export function trackerList(list) {
    const src = Array.isArray(list) && list.length ? list : DEFAULT_TRACKERS;
    return [...new Set(src.map((u) => String(u).trim()).filter((u) => URL_RE.test(u) || LOCAL_RE.test(u)))].slice(0, 8);
}
const rid = (n) => { const a = 'abcdefghijklmnopqrstuvwxyz0123456789', b = crypto.getRandomValues(new Uint8Array(n)); return Array.from(b, (x) => a[x % a.length]).join(''); };

class Swarm {
    constructor(urls, room, onMsg, onStatus) {
        this.room = room; this.peerId = `-SB0030-${rid(12)}`;
        this.socks = []; this.closed = false; this.onMsg = onMsg; this.onStatus = onStatus || (() => {});
        this.ok = new Set(); this.failed = new Set();
        for (const url of urls) this.open(url);
    }
    open(url) {
        let ws;
        try { ws = new WebSocket(url); } catch (e) { this.failed.add(url); return; }
        const s = { url, ws, open: false };
        this.socks.push(s);
        ws.onopen = () => { s.open = true; this.ok.add(url); if (this.onOpen) this.onOpen(s); };
        ws.onerror = () => { this.failed.add(url); };
        ws.onclose = () => { s.open = false; };
        ws.onmessage = (e) => {
            if (this.closed || typeof e.data !== 'string' || e.data.length > MAX_IN) return;
            let m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (!m || m.info_hash !== this.room.topic || m.peer_id === this.peerId) return;
            this.onMsg(m, s);
        };
    }
    send(s, obj) { if (s.open && !this.closed) try { s.ws.send(JSON.stringify({ info_hash: this.room.topic, peer_id: this.peerId, uploaded: 0, downloaded: 0, ...obj })); } catch (e) { /* gone */ } }
    each(fn) { for (const s of this.socks) if (s.open) fn(s); }
    close() { this.closed = true; for (const s of this.socks) { try { s.ws.close(); } catch (e) { /* closed */ } } clearInterval(this.timer); }
}

// The host's side. accept(inviteCode) -> Promise<{ code } | { error }> (net/session.js acceptOffer). Returns { close }.
export function hostOnTrackers(urls, room, accept, onStatus) {
    const seen = new Set();
    let busy = 0;
    const sw = new Swarm(urls, room, async (m, s) => {
        if (!m.offer || typeof m.offer.sdp !== 'string' || typeof m.offer_id !== 'string' || typeof m.peer_id !== 'string') return;
        const key = `${m.peer_id}|${m.offer_id}`;
        if (seen.has(key) || busy >= 3) return;
        const n = await open(room, m.offer.sdp);
        if (!n || n.k !== 'o' || seen.has(key)) return;
        seen.add(key);
        // (the same invite comes in through several trackers: the first one is answered, on that tracker)
        if (seen.has(`c|${n.c}`)) return;
        seen.add(`c|${n.c}`);
        busy++;
        try {
            const r = await accept(n.c);
            if (r && r.code) sw.send(s, { action: 'announce', to_peer_id: m.peer_id, offer_id: m.offer_id, answer: { type: 'answer', sdp: await seal(room, { k: 'a', c: r.code }) } });
            else if (r && r.error) onStatus(r.error, true);
        } finally { busy--; }
    }, onStatus);
    const announce = (s) => sw.send(s, { action: 'announce', event: 'started', numwant: 0, offers: [] });
    sw.onOpen = announce;
    sw.timer = setInterval(() => sw.each(announce), ANNOUNCE_MS);
    return { close: () => sw.close(), swarm: sw };
}

// A joiner's side. invite: this game's invite code (net/session.js joinOffer). Resolves { code, via } with the host's
// answer code and the tracker it came through, or { error } after `ms`.
export function joinOnTrackers(urls, room, invite, ms = 40000) {
    return new Promise((res) => {
        const offerId = rid(20);
        let done = false, sealed = null;
        const end = (v) => { if (done) return; done = true; clearTimeout(t); sw.close(); res(v); };
        const sw = new Swarm(urls, room, async (m, s) => {
            if (!m.answer || m.offer_id !== offerId || typeof m.answer.sdp !== 'string') return;
            const n = await open(room, m.answer.sdp);
            if (n && n.k === 'a') end({ code: n.c, via: s.url });
        });
        const offer = async (s) => { if (!sealed) sealed = await seal(room, { k: 'o', c: invite }); sw.send(s, { action: 'announce', event: 'started', numwant: 10, offers: [{ offer: { type: 'offer', sdp: sealed }, offer_id: offerId }] }); };
        sw.onOpen = (s) => { offer(s); };
        sw.timer = setInterval(() => sw.each((s) => offer(s)), RETRY_MS);
        const t = setTimeout(() => end({ error: sw.ok.size ? 'The host\'s game did not answer. Check the room code, and that the host has pressed Host a session and is still playing.' : 'None of the meeting services (public trackers) could be reached from this network. Use an invite code instead, or play with AI players.', reached: [...sw.ok] }), ms);
    });
}
