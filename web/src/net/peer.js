// Round 30 (multiplayer): one WebRTC connection to one other copy of the game, with its two data channels:
//   'r'  reliable and ordered (events: who joined, quick messages, emotes, the host's clock and weather)
//   'u'  fast, unordered, never re-sent (each player's position, many times a second: a late one is useless)
//
// Signalling is done by the player: the host's Peer makes an invite code (offer()), the joiner's Peer takes it and
// makes an answer code (answer()), the host's Peer takes that (accept()). Each code is the whole description with every
// network candidate already in it (the gathering is awaited, no "trickle"), so one code each way is enough.
//
// Nothing is created until offer() or answer() is called: a game that never uses multiplayer never makes a
// RTCPeerConnection. The ICE servers are only those given (none by default: the same network or a direct route only;
// the STUN servers of the Multiplayer screen's setting when the player has switched it on).

import { encode, decode } from './codes.js';
import { parse, MAX_RATE } from './protocol.js';

const GATHER_MS = 4000;        // the longest wait for the network candidates (a STUN server that does not answer)

export class Peer {
    // iceServers: [] or [{ urls: [...] }]
    constructor(iceServers = []) {
        this.iceServers = iceServers;
        this.pc = null; this.r = null; this.u = null;
        this.open = false; this.closed = false;
        this.onopen = null; this.onclose = null; this.onmessage = null;      // onmessage(msg, fast)
        this.lastHeard = 0;
        this.rate = 0; this.rateT = 0; this.dropped = 0;
        this.stats = { sent: 0, got: 0, bytesIn: 0, bytesOut: 0 };
    }

    make() {
        if (typeof RTCPeerConnection === 'undefined') throw new Error('This browser cannot make direct connections (WebRTC is missing or switched off).');
        const pc = this.pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' });
        pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'failed' || s === 'closed') this.close('lost'); };
        return pc;
    }

    // Wire up a data channel (made here or received).
    channel(dc) {
        if (dc.label === 'r') this.r = dc; else if (dc.label === 'u') this.u = dc; else { dc.close(); return; }
        dc.onopen = () => { if (this.r && this.u && this.r.readyState === 'open' && this.u.readyState === 'open' && !this.open) { this.open = true; this.lastHeard = performance.now(); if (this.onopen) this.onopen(); } };
        dc.onclose = () => this.close('lost');
        dc.onmessage = (e) => this.got(e.data, dc.label === 'u');
    }

    got(data, fast) {
        if (this.closed) return;
        const now = performance.now();
        // (more than MAX_RATE messages a second from one player: the rest of that second is dropped)
        if (now - this.rateT > 1000) { this.rateT = now; this.rate = 0; }
        if (++this.rate > MAX_RATE) { this.dropped++; return; }
        this.stats.got++; this.stats.bytesIn += typeof data === 'string' ? data.length : 0;
        const m = parse(data, fast);
        if (!m) { this.dropped++; return; }
        this.lastHeard = now;
        if (this.onmessage) this.onmessage(m, fast);
    }

    async gathered() {
        const pc = this.pc;
        if (pc.iceGatheringState === 'complete') return;
        await new Promise((res) => {
            const t = setTimeout(res, GATHER_MS);
            pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
        });
    }

    // The host: an invite code for one joiner.
    async offer() {
        const pc = this.make();
        this.channel(pc.createDataChannel('r', { ordered: true }));
        this.channel(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
        await pc.setLocalDescription(await pc.createOffer());
        await this.gathered();
        return encode('offer', pc.localDescription.sdp);
    }

    // The joiner: takes the host's invite code and gives back the answer code (or { error }).
    async answer(code) {
        const d = await decode(code, 'offer');
        if (d.error) return d;
        const pc = this.make();
        pc.ondatachannel = (e) => this.channel(e.channel);
        try {
            await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
            await pc.setLocalDescription(await pc.createAnswer());
        } catch (e) { this.close('bad'); return { error: 'That invite code could not be used. Ask the host for a new one.' }; }
        await this.gathered();
        return { code: await encode('answer', pc.localDescription.sdp) };
    }

    // The host: takes the joiner's answer code. Returns null, or { error }.
    async accept(code) {
        const d = await decode(code, 'answer');
        if (d.error) return d;
        if (!this.pc || this.pc.signalingState !== 'have-local-offer') return { error: 'This invite has been used already. Make a new invite for this player.' };
        try { await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); } catch (e) { return { error: 'That answer code does not belong to this invite. Paste the answer made from this invite.' }; }
        return null;
    }

    send(obj, fast = false) {
        const dc = fast ? this.u : this.r;
        if (!this.open || !dc || dc.readyState !== 'open') return false;
        // (the fast channel: if the browser is still holding earlier positions, this one is skipped rather than queued)
        if (fast && dc.bufferedAmount > 16384) return false;
        const s = typeof obj === 'string' ? obj : JSON.stringify(obj);
        try { dc.send(s); } catch (e) { return false; }
        this.stats.sent++; this.stats.bytesOut += s.length;
        return true;
    }

    // How the connection goes, once open: 'lan' (straight across the same network), 'internet' (straight, through the
    // addresses STUN found), 'relay' (through a TURN relay), or '' (not known)
    async kind() {
        try {
            const st = await this.pc.getStats();
            let pair = null;
            st.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
            if (!pair) st.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
            if (!pair) return '';
            const l = st.get(pair.localCandidateId), rc = st.get(pair.remoteCandidateId);
            const t = [l && l.candidateType, rc && rc.candidateType];
            if (t.includes('relay')) return 'relay';
            if (t.every((x) => x === 'host')) return 'lan';
            return 'internet';
        } catch (e) { return ''; }
    }

    close(why = 'closed') {
        if (this.closed) return;
        this.closed = true; this.open = false;
        try { if (this.r) this.r.close(); } catch (e) { /* closing */ }
        try { if (this.u) this.u.close(); } catch (e) { /* closing */ }
        try { if (this.pc) this.pc.close(); } catch (e) { /* closing */ }
        if (this.onclose) this.onclose(why);
    }
}
