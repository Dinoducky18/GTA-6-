// Round 30 (multiplayer, Phase 2/3): room codes through a signalling server, and relay passes (TURN). Used ONLY when
// the game was built with a server's address (node web/build.mjs --signal-url https://...: window.__NH_SIGNAL), and
// only once the player presses Host or Join. Without an address nothing here is ever called: no request, no WebSocket.
//
// The server is server/cloudflare/worker.js (the free plan, no payment method) or server/signal.mjs (any small server).
// It passes the same invite and answer codes the players would otherwise copy by hand; the game itself still goes
// straight from one game to the other (WebRTC). The order a connection is tried in is the browser's own (ICE): the
// same network first, then the internet address found by STUN, then the relay (TURN) when the server hands one out.
// If the server is down or resting (its free limits), the game says so and the copy-paste codes and AI players work.

const URL_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[a-z0-9._~/-]*)?$/i;
const LOCAL_RE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[a-z0-9._~/-]*)?$/i;      // (the tests' own server only)

// The configured address, or '' (none: the normal case)
export function signalBase() {
    const u = typeof window !== 'undefined' ? String(window.__NH_SIGNAL || '') : '';
    return URL_RE.test(u) || LOCAL_RE.test(u) ? u.replace(/\/$/, '') : '';
}
const wsOf = (base) => base.replace(/^http/, 'ws');

// Relay passes from the server (short-lived; never a secret in the game). [] when there are none, or on any failure.
export async function relayServers(base) {
    if (!base) return [];
    try {
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = ctl ? setTimeout(() => ctl.abort(), 4000) : 0;
        const r = await fetch(`${base}/turn`, { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined });
        clearTimeout(t);
        if (!r.ok) return [];
        const d = await r.json();
        const list = Array.isArray(d && d.iceServers) ? d.iceServers : [];
        return list.filter((s) => s && (typeof s.urls === 'string' || Array.isArray(s.urls)) && [].concat(s.urls).every((u) => typeof u === 'string' && /^turns?:/.test(u))).slice(0, 4);
    } catch (e) { return []; }
}

const WHY = { room: 'There is no session with that room code (or it has ended).', full: 'That session is full.', busy: 'Too many sessions from this network at once.', rate: 'Too many tries: wait a minute.', bad: 'The server did not understand the game.' };

// The host's side: a room code, and every joiner who arrives gets an invite made for them, one at a time.
// session: net/session.js (hosting). onRoom(code), onStatus(text, bad).
export function hostRoom(base, session, onRoom, onStatus) {
    const ws = new WebSocket(`${wsOf(base)}/sbs?host=1`);
    const queue = [];
    let busy = false, closed = false, waitFor = null;
    const pump = async () => {
        if (busy || !queue.length || closed) return;
        busy = true;
        const jid = queue.shift();
        const r = await session.invite();
        if (r.error) { onStatus(r.error, true); busy = false; return; }
        waitFor = jid;
        ws.send(JSON.stringify({ op: 'invite', jid, code: r.code }));
        // (an answer that never comes: the next joiner after 25 s)
        setTimeout(() => { if (waitFor === jid) { waitFor = null; busy = false; pump(); } }, 25000);
    };
    ws.onmessage = async (e) => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.op === 'room') onRoom(m.room);
        else if (m.op === 'want') { queue.push(m.jid); pump(); }
        else if (m.op === 'answer' && m.jid === waitFor) { waitFor = null; const r = await session.answer(m.code); if (r.error) onStatus(r.error, true); busy = false; pump(); }
        else if (m.op === 'error') onStatus(WHY[m.why] || 'The room server refused.', true);
    };
    ws.onerror = () => onStatus('The room server could not be reached. Invite with a code instead, or play with AI players.', true);
    ws.onclose = () => { closed = true; };
    return { close() { closed = true; try { ws.close(); } catch (e) { /* closed */ } } };
}

// A joiner's side: the room code typed in; the invite comes from the host's game through the server, the answer goes
// back the same way. join(code) -> { code } | { error } is the session's own join (net/session.js).
export function joinRoom(base, room, join, onStatus) {
    return new Promise((res) => {
        const r = String(room || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (r.length !== 6) { res({ error: 'A room code has six letters and digits, like KQ7-42M.' }); return; }
        const ws = new WebSocket(`${wsOf(base)}/sbs?room=${r.slice(0, 3)}-${r.slice(3)}`);
        let done = false;
        const end = (v) => { if (done) return; done = true; setTimeout(() => { try { ws.close(); } catch (e) { /* closed */ } }, 500); res(v); };
        const t = setTimeout(() => end({ error: 'The host did not answer. Check the room code and that the host is still in the Multiplayer screen.' }), 30000);
        ws.onmessage = async (e) => {
            let m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (m.op === 'wait') onStatus('Found the room: waiting for the host\'s game...');
            else if (m.op === 'invite') { const a = await join(m.code); clearTimeout(t); if (a.error) { end(a); return; } ws.send(JSON.stringify({ op: 'answer', code: a.code })); end(a); }
            else if (m.op === 'error') { clearTimeout(t); end({ error: WHY[m.why] || 'The room server refused.' }); }
        };
        ws.onerror = () => { clearTimeout(t); end({ error: 'The room server could not be reached. Ask the host for an invite code instead, or play with AI players.' }); };
    });
}
