// SBS - Sandbox Simulator: the free internet option for multiplayer, as a Cloudflare Worker (round 30, Phase 2/3).
// NOT DEPLOYED. The game does not use it unless it is built with its address (node web/build.mjs --signal-url ...).
// server/cloudflare/README.md has the step-by-step setup for the owner; docs/reports/REPORT-sbs-r30-multiplayer.md the plan.
//
// It does two small things, and nothing else:
//   1  room codes (signalling): GET /sbs?host=1 (WebSocket) makes a room and answers {op:'room', room:'KQ7-42M'};
//      GET /sbs?room=KQ7-42M (WebSocket) joins it. The invite and answer codes then pass between the two games, exactly
//      as with server/signal.mjs (the same messages). Each room is one Durable Object; it holds nothing but the open
//      connections, and ends with its host.
//   2  relay passes (TURN), only if switched on: GET /turn answers {iceServers:[...]} with credentials from Cloudflare
//      Realtime TURN that expire after TURN_TTL seconds, so no secret is ever in the game's files. Off: {iceServers: []}.
//
// Free forever, by design (the owner's decision):
//   - the account has no payment method: Cloudflare's free plan cannot charge anything; over a free limit, requests
//     simply fail, and the game falls back (TURN, then STUN, then the same Wi-Fi, then AI players)
//   - this Worker stops serving well BEFORE any free limit: the Meter object counts rooms, connections and relay passes
//     per day (UTC) and per month, and answers 503 "resting" past the caps below
//   - KILL_SWITCH = "on" (a variable in the dashboard) stops everything at once
//   - TURN is OFF unless TURN_ENABLED = "on"; it is the only part that is metered by the gigabyte (first 1,000 GB a month
//     free, shared with the SFU, then $0.05/GB on an account that can pay). Whether it needs a payment method on the
//     account is not confirmed: if it does, leave it off (Needs Discussion)
//
// No logs of addresses or codes, no storage: nothing is written but the Meter's counters.

const ROOM_RE = /^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$/;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = /^SBS\d+-[IAia]z?-[A-Za-z0-9_-]{8,3000}$/;
const MAX_ROOM = 8, MAX_MSG = 4096;

// The caps: well under the free plan's limits (Workers: 100,000 requests a day; Durable Objects: 100,000 requests a day,
// 13,000 GB-s a day; TURN: 1,000 GB a month). A room is a few requests; a relayed 4-player hour is about 0.1-0.3 GB.
const CAPS = { roomsPerDay: 3000, joinsPerDay: 12000, turnPerDay: 400, turnPerMonth: 3000 };

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        if (env.KILL_SWITCH === 'on') return json({ error: 'resting' }, 503);
        if (url.pathname === '/health') return new Response('ok\n', { headers: { 'content-type': 'text/plain' } });
        const meter = env.METER.get(env.METER.idFromName('meter'));
        if (url.pathname === '/turn') {
            if (env.TURN_ENABLED !== 'on' || !env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: [] });
            if (!(await (await meter.fetch('https://m/take?what=turn')).json()).ok) return json({ iceServers: [] });
            const ttl = Math.max(600, Math.min(4 * 3600, Number(env.TURN_TTL) || 3600));
            try {
                const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
                    method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl }),
                });
                if (!r.ok) return json({ iceServers: [] });
                const d = await r.json();
                const list = Array.isArray(d.iceServers) ? d.iceServers : d.iceServers ? [d.iceServers] : [];
                // (relay entries only: the game has its own STUN list)
                return json({ iceServers: list.map((s) => ({ ...s, urls: [].concat(s.urls || []).filter((u) => /^turns?:/.test(u)) })).filter((s) => s.urls.length) });
            } catch (e) { return json({ iceServers: [] }); }
        }
        if (url.pathname === '/sbs') {
            if (req.headers.get('upgrade') !== 'websocket') return new Response('WebSocket only\n', { status: 426 });
            let room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            const host = url.searchParams.get('host') === '1';
            if (host) {
                if (!(await (await meter.fetch('https://m/take?what=room')).json()).ok) return json({ error: 'resting' }, 503);
                const b = crypto.getRandomValues(new Uint8Array(6));
                room = Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
            } else if (!(await (await meter.fetch('https://m/take?what=join')).json()).ok) return json({ error: 'resting' }, 503);
            room = `${room.slice(0, 3)}-${room.slice(3, 6)}`;
            if (!ROOM_RE.test(room)) return json({ error: 'room' }, 400);
            const obj = env.ROOMS.get(env.ROOMS.idFromName(room));
            const u = new URL(req.url); u.searchParams.set('code', room); u.searchParams.set('role', host ? 'host' : 'join');
            return obj.fetch(new Request(u.toString(), req));
        }
        return new Response('not found\n', { status: 404 });
    },
};

// One room: the host's connection and the joiners'. Uses the WebSocket Hibernation API (an idle room costs nothing).
export class Room {
    constructor(state) { this.state = state; }
    async fetch(req) {
        const u = new URL(req.url), role = u.searchParams.get('role'), code = u.searchParams.get('code');
        const all = this.state.getWebSockets();
        const host = this.state.getWebSockets('host')[0];
        const pair = new WebSocketPair(), [client, server] = Object.values(pair);
        if (role === 'host') {
            if (host) { server.accept(); server.send(JSON.stringify({ op: 'error', why: 'busy' })); server.close(1000); return new Response(null, { status: 101, webSocket: client }); }
            this.state.acceptWebSocket(server, ['host']);
            server.serializeAttachment({ role: 'host' });
            server.send(JSON.stringify({ op: 'room', room: code }));
        } else {
            if (!host || all.length >= MAX_ROOM) { server.accept(); server.send(JSON.stringify({ op: 'error', why: host ? 'full' : 'room' })); server.close(1000); return new Response(null, { status: 101, webSocket: client }); }
            const jid = (await this.state.storage.get('jid') || 0) + 1;
            await this.state.storage.put('jid', jid);
            this.state.acceptWebSocket(server, ['join', `j${jid}`]);
            server.serializeAttachment({ role: 'join', jid });
            server.send(JSON.stringify({ op: 'wait' }));
            host.send(JSON.stringify({ op: 'want', jid }));
        }
        return new Response(null, { status: 101, webSocket: client });
    }
    async webSocketMessage(ws, data) {
        if (typeof data !== 'string' || data.length > MAX_MSG) return ws.close(1009);
        let m; try { m = JSON.parse(data); } catch (e) { return; }
        const me = ws.deserializeAttachment() || {};
        if (me.role === 'host' && m && m.op === 'invite' && typeof m.code === 'string' && CODE_RE.test(m.code)) {
            const j = this.state.getWebSockets(`j${m.jid}`)[0];
            if (j) j.send(JSON.stringify({ op: 'invite', code: m.code }));
        } else if (me.role === 'join' && m && m.op === 'answer' && typeof m.code === 'string' && CODE_RE.test(m.code)) {
            const h = this.state.getWebSockets('host')[0];
            if (h) h.send(JSON.stringify({ op: 'answer', jid: me.jid, code: m.code }));
        } else ws.send(JSON.stringify({ op: 'error', why: 'bad' }));
    }
    async webSocketClose(ws) {
        const me = ws.deserializeAttachment() || {};
        if (me.role === 'host') for (const j of this.state.getWebSockets('join')) { try { j.send(JSON.stringify({ op: 'error', why: 'room' })); j.close(1000); } catch (e) { /* gone */ } }
        if (this.state.getWebSockets().length <= 1) await this.state.storage.deleteAll();
    }
    async webSocketError(ws) { return this.webSocketClose(ws); }
}

// The usage meter: counts per day (UTC) and per month; says no past the caps. Its only storage is these counters.
export class Meter {
    constructor(state) { this.state = state; }
    async fetch(req) {
        const what = new URL(req.url).searchParams.get('what');
        const now = new Date(), day = now.toISOString().slice(0, 10), month = day.slice(0, 7);
        const c = (await this.state.storage.get('c')) || {};
        if (c.day !== day) { c.day = day; c.room = 0; c.join = 0; c.turn = 0; }
        if (c.month !== month) { c.month = month; c.turnMonth = 0; }
        let ok = false;
        if (what === 'room') ok = c.room < CAPS.roomsPerDay && ++c.room > 0;
        else if (what === 'join') ok = c.join < CAPS.joinsPerDay && ++c.join > 0;
        else if (what === 'turn') ok = c.turn < CAPS.turnPerDay && c.turnMonth < CAPS.turnPerMonth && ++c.turn > 0 && ++c.turnMonth > 0;
        await this.state.storage.put('c', c);
        return new Response(JSON.stringify({ ok }), { headers: { 'content-type': 'application/json' } });
    }
}
