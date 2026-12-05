// Messages: the inbox, and what fills it. Missions and heists that have opened send a
// text from whoever gives the job (one at a time, so a new act does not send nine at
// once); every few minutes "Meridian Life", the city's what's-on list, sends a tip about
// something to do near by that has not been tried; the services send their receipts
// (services.js). Opening a text marks it read; one that names a place offers the way there.

import { row, line, el, clock, dist } from './kit.js';
import { ICON } from './kit.js';
import { miamify } from '../../data/miami.js';

const TIP_FIRST = 150, TIP_EVERY = 260;      // seconds of play before the first tip, and between tips
const JOB_EVERY = 24;                        // seconds between two missions announcing themselves
// (the tips and the leads of the job texts: the dialogue's 'msg.tip' and 'msg.lead.*' decks, dialogue_phone.js)

export function messagesApp(game, phone) {
    const open = (s) => {
        if (!phone.messages.length) { line(s, 'No messages yet. Jobs, tips and receipts arrive here.'); return null; }
        for (const m of phone.messages) {
            const r = row(s, { title: m.from, sub: m.text.length > 46 ? `${m.text.slice(0, 44)}...` : m.text, right: clock(m.hour), cls: m.read ? 'read' : 'unread', pick: () => read(m) });
            r.dataset.msg = m.id;
        }
        return null;
    };
    const read = (m) => {
        if (!m.read) { m.read = true; phone.badge(); }
        phone.push(m.from, (s) => {
            el('div', 'ph-text', m.text, s);
            line(s, `Received ${clock(m.hour)}`);
            if (m.wp) {
                const p = game.playerPos(), d = Math.hypot(m.wp.x - p.x, m.wp.z - p.z);
                row(s, { title: 'Set the waypoint', sub: `${m.wp.label}, ${dist(d)}`, icon: ICON.map, pick: () => { game.nav.setWaypoint(m.wp.x, m.wp.z, m.wp.label); phone.back(); } });
            }
            row(s, { title: 'Delete', sub: 'Remove this message', pick: () => { const i = phone.messages.indexOf(m); if (i >= 0) phone.messages.splice(i, 1); phone.badge(); phone.back(); } });
            return null;
        });
    };
    return { id: 'messages', name: 'Messages', icon: ICON.messages, open, badge: () => phone.unread() };
}

// What arrives by itself. update() is three timers; the lists are looked at when one runs out.
export class Feed {
    constructor(game, phone) {
        this.game = game; this.phone = phone;
        this.jobT = 8; this.tipT = TIP_FIRST; this.tipN = 0;
        const M = game.missions;
        // a mission done opens others: they write soon after
        if (M && M.on) M.on('done', () => { this.jobT = Math.min(this.jobT, 6); });
    }
    started() { this.jobT = 8; }
    serialize() { return { t: Math.round(this.tipT), n: this.tipN }; }
    load(d) { this.tipT = d && Number.isFinite(d.t) ? Math.max(20, d.t) : TIP_FIRST; this.tipN = d && Number.isFinite(d.n) ? Math.abs(d.n | 0) % 1000 : 0; }

    update(dt) {
        this.jobT -= dt;
        if (this.jobT <= 0) { this.jobT = JOB_EVERY; this.job(); }
        this.tipT -= dt;
        if (this.tipT <= 0) { this.tipT = this.tip() ? TIP_EVERY : 45; }
    }

    // One mission or heist that is open and has not written yet: a text from its giver.
    job() {
        const g = this.game, M = g.missions, ph = this.phone;
        if (!M || M.current || !M.available) return false;
        let ids = null;
        try { ids = M.available(); } catch (e) { return false; }
        // (the story first, then the side jobs, then the heists' set-ups)
        let best = null, bestRank = 99;
        for (const id of ids) {
            if (ph.told[id]) continue;
            const d = M.defs.get(id);
            if (!d) continue;
            const rank = d.kind === 'story' ? 0 : d.kind === 'heist' ? 1 : d.group === 'setup' ? 3 : 2;
            if (rank < bestRank) { bestRank = rank; best = d; }
        }
        if (!best) return false;
        ph.told[best.id] = 1;
        let info = null, at = null;
        try { info = M.info(best.id); at = M.startOf(best); } catch (e) { info = null; }
        if (!info) return false;
        const who = Array.isArray(info.who) && g.roster ? info.who.map((i) => g.roster.chars[i] && g.roster.chars[i].def.short).filter(Boolean) : [];
        const D = g.dialogue, who1 = String(info.giver || '').split(/\s+/)[0].toLowerCase();
        const lead = D ? D.line(D.count(`msg.lead.${who1}`) && best.kind !== 'heist' && best.group !== 'setup' ? `msg.lead.${who1}` : `msg.lead.${best.kind === 'heist' ? 'heist' : best.group === 'setup' ? 'setup' : 'job'}`, null, `msg:${who1}`) : '';
        const what = lead || (best.kind === 'heist' ? 'The big one is ready when you are.' : best.group === 'setup' ? 'Groundwork for the job.' : 'I have work.');
        const blurb = info.blurb ? ` ${info.blurb}` : '';
        const text = `${what} Job: ${info.name}.${blurb}${who.length ? ` (${who.join(' or ')} only.)` : ''}${info.countyName ? ` ${info.countyName}.` : ''}`;
        ph.notify({ from: info.giver || 'Unknown number', text, kind: 'job', wp: at ? { x: at.x, z: at.z, label: info.name } : null });
        return true;
    }

    // Something to do near by that has not been tried: a text from the city's what's-on list.
    tip() {
        const g = this.game, ph = this.phone, A = g.activities, map = A && A.map;
        if (!map || !map.sites || (g.missions && g.missions.current) || A.current || (g.police && g.police.wanted > 0)) return false;
        // (three unread tips are enough: no more until they are read)
        let unread = 0;
        for (const m of ph.messages) if (m.kind === 'tip' && !m.read) unread++;
        if (unread >= 3) return false;
        const p = g.playerPos(), acts = (g.progress && g.progress.acts) || {};
        let best = null, bd = 900 * 900;
        for (const s of map.sites) {
            if (acts[s.id] || s.kind === 'chase' || s.kind === 'lift' || s.kind === 'robbery') continue;      // (encounters start by themselves)
            const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
            if (d > 120 * 120 && d < bd && s.id !== this.lastTip) { bd = d; best = s; }
        }
        if (!best) return false;
        this.lastTip = best.id;
        const D = g.dialogue, d = dist(Math.sqrt(bd));
        const moment = { w: g.world && g.world.weather && /rain|storm|drizzle/.test(g.world.weather.kind) ? 'rain' : g.world && g.world.weather && g.world.weather.kind === 'snow' ? 'snow' : 'clear', h: g.hour >= 22 || g.hour < 4.5 ? 'night' : g.hour < 11.5 ? 'morning' : g.hour < 18 ? 'day' : 'evening' };
        const text = D ? D.line('msg.tip', moment, 'tip', { what: best.name, d }) : `${best.name} is ${d} from you. Worth a look.`;
        ph.notify({ from: miamify('Miami Life'), text,      // (round 23: 'New York Life' in New York)
            kind: 'tip', wp: { x: best.x, z: best.z, label: best.name } });
        return true;
    }
}
