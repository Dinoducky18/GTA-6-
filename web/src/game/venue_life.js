// What makes the going-out places worth going to (venues.js builds the rooms and runs
// their games; this adds the people and the money round them):
//
//   opponents   darts, pool and bowling can be played against a regular of the place for a
//               stake ($20 or $100), or against the friend who came along. The other
//               side's turns are worked out, not played: a few numbers a turn.
//   friends     four people to go out with (the phone's Friends app): pick one and a place,
//               meet them there, do things together. Friendship (0 to 100, in the save)
//               grows with it; good friends pay for the games, invite the player out
//               themselves and, at the top, leave a present.
//   owning      every bar, club, gym, bowling alley, arcade and cinema that has its
//               building can be bought at its counter: free games, drinks and entry
//               there, and takings that build up with time played, to collect.
//   blackjack   at the card table of a night club (a window, as the lock pick is).
//
// Cost: update() is called once a second by venues.js (a few comparisons); the friend who
// came along is one figure of the people system, there only while the outing lasts.

import { btn } from './panel.js';
import { row, line, head, money, dist } from './phone/kit.js';

export const FRIENDS = [
    { id: 'nico', name: 'Nico Alvarez', short: 'Nico', likes: ['bar', 'bowling'], skill: 0.55, look: { shirt: 0xc8102e, pants: 0x23262b, hair: 0x1a1410 } },
    { id: 'priya', name: 'Priya Raman', short: 'Priya', likes: ['cinema', 'arcade'], skill: 0.4, look: { shirt: 0x2a7a7a, pants: 0x2f3a5a, hair: 0x141518, female: true } },
    { id: 'beck', name: 'Beck Lindgren', short: 'Beck', likes: ['gym', 'bowling'], skill: 0.7, look: { shirt: 0xe0b030, pants: 0x30343a, hair: 0xc9a56c, build: 1.12 } },
    { id: 'zuri', name: 'Zuri Okoye', short: 'Zuri', likes: ['club', 'bar'], skill: 0.5, look: { shirt: 0x9a4dff, pants: 0x141518, hair: 0x141518, female: true } },
];
const OUT = { bar: 'A drink, darts or pool at a bar', club: 'Dancing at a club', gym: 'A session at the gym', bowling: 'Ten frames of bowling', arcade: 'The arcade', cinema: 'A film' };
const PRICE = { bar: 45000, club: 120000, gym: 40000, bowling: 60000, arcade: 35000, cinema: 90000 };
const REGULARS = ['Rico', 'Dana', 'Mags', 'Hollis', 'Juno', 'Silas', 'Petra', 'Wade', 'Odette', 'Cyrus'];
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const rank = (l) => (l < 25 ? 'Acquaintance' : l < 50 ? 'Friend' : l < 75 ? 'Good friend' : 'Best friend');
const CARD = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export class VenueLife {
    constructor(V) {
        this.V = V; this.g = V.game;
        this.data = { fr: {}, own: {}, gift: {} };
        this.outing = null;            // { fr, site, until, here, done, invited, away, actor }
        this.pending = null;           // the match the next game is played as
        this.inviteT = 700;
        this.appDone = false;
    }
    // (the phone may be made after the venues: its app is added when it is there)
    ensureApp() {
        const ph = this.g.phone;
        if (this.appDone || !ph || !ph.addApp) return;
        this.appDone = true;
        try { ph.addApp({ id: 'friends', name: 'Friends', icon: 'Fr', open: (el) => this.app(el) }); } catch (e) { /* the phone's own business */ }
    }

    // ------------------------------------------------------------------ opponents
    regular(site) { return { name: REGULARS[Math.floor(hash(site.id) * REGULARS.length)], skill: 0.3 + hash(site.id + 9) * 0.45 }; }
    // The window before a game: on your own, or against somebody. make() builds the game.
    offer(R, title, cost, make) {
        const g = this.g, V = this.V, s = R.site, free = this.free(s), base = free ? 0 : cost;
        const fr = this.outing && this.outing.here && this.outing.site === s ? FRIENDS.find((f) => f.id === this.outing.fr) : null;
        const rv = this.regular(s);
        const opts = [['On your own', base, null]];
        if (fr) opts.push([`Against ${fr.short}, for fun`, base, { name: fr.short, skill: fr.skill, stake: 0 }], [`Against ${fr.short} for $50`, base + 50, { name: fr.short, skill: fr.skill, stake: 50 }]);
        else for (const st of [20, 100]) opts.push([`Against ${rv.name} for $${st}`, base + st, { name: rv.name, skill: rv.skill, stake: st }]);
        g.panel.open({
            title,
            render: () => `<p>${free ? 'On the house.' : `A game is $${cost}.`} ${fr ? `${fr.short} is up for a game.` : `${rv.name}, a regular here, will play you for money: the winner takes both stakes.`}</p><div class="opts">${opts.map((o, i) => btn('go', i, o[0], o[1], g.money)).join('')}</div>`,
            act: (d) => {
                const o = opts[Number(d.v)];
                if (!o) return;
                if (g.money < o[1]) { g.ui.message(`That is $${o[1]}`, 2); return; }
                g.panel.close();
                if (!V.pay(o[1])) return 'closed';
                this.pending = o[2] ? { ...o[2], rem: 301, rolls: [], f: 0, shots: 0 } : null;
                V.play(make());
                return 'closed';
            },
        });
    }
    take() { const m = this.pending; this.pending = null; return m; }
    // the other side's three darts
    dartsTurn(m) {
        const sk = m.skill, out = [];
        for (let k = 0; k < 3 && m.rem > 0; k++) {
            const r = Math.random();
            let p;
            if (m.rem > 60) p = r < 0.06 + 0.22 * sk ? 60 : r < 0.6 + 0.2 * sk ? 20 : r < 0.85 ? 5 : 1;
            else p = r < 0.1 + 0.3 * sk ? m.rem : Math.min(Math.max(0, m.rem - 2), [1, 5, 9, 20][Math.floor(Math.random() * 4)]);
            m.rem -= p; out.push(p);
        }
        return `${m.name}: ${out.join(', ')} (${m.rem} to go)`;
    }
    // the other side's frame of bowling
    bowlFrame(m) {
        if (m.f >= 10) return;
        const sk = m.skill, R = Math.random, ball = () => (R() < 0.08 + 0.3 * sk ? 10 : Math.min(9, Math.floor(4 + sk * 3 + R() * 3.5)));
        const a = ball();
        m.rolls.push(a);
        let spare = false;
        if (a < 10) { spare = R() < 0.2 + 0.45 * sk; m.rolls.push(spare ? 10 - a : Math.floor(R() * (10 - a))); }
        if (m.f === 9) { if (a === 10) m.rolls.push(ball(), Math.min(9, ball())); else if (spare) m.rolls.push(ball()); }
        m.f++;
    }
    bowlTotal(m) { return this.V.lib.Bowling.prototype.total.call({ rolls: m.rolls }); }
    poolShots(m) { if (!m.shots) m.shots = Math.round(15 - m.skill * 7 + Math.random() * 4); return m.shots; }
    // the match is over: the stakes change hands; returns what to add to the message
    settle(m, won, theirs) {
        if (!m) return '';
        if (won && m.stake) this.V.map.pay(m.stake * 2, 'match');
        return won ? `  You beat ${m.name}${theirs ? ` (${theirs})` : ''}${m.stake ? `: +$${m.stake * 2}` : ''}.` : `  ${m.name} wins${theirs ? ` (${theirs})` : ''}${m.stake ? `: your $${m.stake} is gone` : ''}.`;
    }

    // ------------------------------------------------------------------ friends
    level(id) { return Math.max(0, Math.min(100, this.data.fr[id] || 0)); }
    add(id, n) {
        const was = this.level(id);
        this.data.fr[id] = Math.max(0, Math.min(100, was + n));
        const f = FRIENDS.find((q) => q.id === id), now = this.level(id);
        if (f && rank(now) !== rank(was) && now > was) this.g.ui.toast(`${f.short} is now a *${rank(now).toLowerCase()}*`, { kind: 'good', key: 'friend', secs: 4 });
        if (f && now >= 100 && !this.data.gift[id]) { this.data.gift[id] = 1; this.V.map.pay(2500, 'friend'); this.g.ui.message(`${f.short}: "For all the good nights. Take it." +$2,500`, 5); }
    }
    nearest(kind) {
        const V = this.V, P = this.g.playerPos();
        let b = null, bd = 1e12;
        for (const s of V.sites) if (s.kind === kind) { const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; b = s; } }
        return b ? { site: b, d: Math.sqrt(bd) } : null;
    }
    plan(f, site, invited = false) {
        const g = this.g;
        this.end(false);
        this.outing = { fr: f.id, site, until: g.playTime + g.settings.dayMinutes * 60 * 0.25, here: false, done: 0, invited, away: 0, actor: null, round: false };
        if (g.nav && g.nav.setWaypoint) g.nav.setWaypoint(site.x, site.z, site.name);
    }
    // The phone's Friends app.
    app(el) {
        const g = this.g, ph = g.phone;
        head(el, 'Friends');
        if (this.outing) { const f = FRIENDS.find((q) => q.id === this.outing.fr); line(el, this.outing.here ? `You are out with ${f.short}.` : `${f.short} is waiting at ${this.outing.site.name}.`); }
        for (const f of FRIENDS) {
            const l = this.level(f.id);
            row(el, { title: f.name, sub: `${rank(l)} · likes ${f.likes.map((k) => (k === 'gym' ? 'the gym' : k === 'bowling' ? 'bowling' : k === 'cinema' ? 'films' : k === 'arcade' ? 'arcades' : `${k}s`)).join(' and ')}`, right: `${Math.round(l)}`, pick: () => ph.push(f.short, (s) => {
                line(s, `Ask ${f.short} out. Meet at the place within six hours; whatever you do there, you do together.${l >= 50 ? ` ${f.short} pays for the games.` : ''}`);
                for (const k of Object.keys(OUT)) {
                    const n = this.nearest(k), open = n && this.V.open(k);
                    row(s, { title: OUT[k], sub: n ? `${n.site.name}, ${dist(n.d)}${open ? '' : ' (shut now)'}${f.likes.includes(k) ? ' · a favourite' : ''}` : 'None on the map', off: !open, pick: () => {
                        if (!open) { g.ui.message('It is shut at this hour', 2.5); return; }
                        this.plan(f, n.site);
                        g.ui.message(`${f.short}: "${n.site.name}? See you there."`, 4);
                        ph.back();
                    } });
                }
                return null;
            }) });
        }
        const mine = this.V.sites.filter((s) => this.owns(s));
        if (mine.length) { head(el, 'Your places'); for (const s of mine) row(el, { title: s.name, sub: `${money(this.takings(s))} waiting at the counter`, off: true }); }
        return null;
    }
    // somewhere inside the door for the friend to stand
    arrive() {
        const O = this.outing, g = this.g, R = this.V.room, f = FRIENDS.find((q) => q.id === O.fr);
        O.here = true; O.away = 0;
        const d = R.o.B.doors[0];
        if (d && g.people && g.people.actor) {
            const a = g.people.actor({ ...f.look });
            const x = d.x - d.nx * 1.9 + d.tx * 1.0, z = d.z - d.nz * 1.9 + d.tz * 1.0;
            a.fig.pos.set(x, R.o.B.storeys[0].floor, z); a.fig.yaw = Math.atan2(-d.nx, -d.nz);
            a.update = (dt, act) => { act.anim.play('stand', {}, 0.3); const P = g.player.pos, dx = P.x - x, dz = P.z - z; if (dx * dx + dz * dz < 25) { act.fig.yaw = Math.atan2(dx, dz); if (dx * dx + dz * dz < 6) act.anim.playUpperBody('talk', 0.6); } };
            O.actor = a;
        }
        g.ui.message(`${f.short} is here. Whatever you play now, you play together.`, 4);
    }
    // something was done to its end while a friend is along
    did(kind) {
        const O = this.outing;
        if (!O || !O.here) return;
        const f = FRIENDS.find((q) => q.id === O.fr);
        this.add(f.id, 6 * (f.likes.includes(O.site.kind) ? 1.5 : 1) * (O.invited ? 2 : 1));
        O.done++;
        void kind;
    }
    round() { const O = this.outing; if (O && O.here && !O.round) { O.round = true; this.add(O.fr, 3); this.g.ui.message('And one for your friend: a round well bought', 2.5); } }
    end(say) {
        const O = this.outing;
        if (!O) return;
        this.outing = null;
        if (O.actor && this.g.people) this.g.people.release(O.actor);
        const f = FRIENDS.find((q) => q.id === O.fr);
        if (say && O.here) this.g.ui.message(`${f.short} heads home. Friendship ${Math.round(this.level(f.id))} of 100 (${rank(this.level(f.id)).toLowerCase()}).`, 4.5);
        else if (say) { this.add(f.id, -2); this.g.ui.message(`${f.short} waited and went home`, 3.5); }
    }
    roomGone(R) { const O = this.outing; if (O && O.here && O.site === R.site) { if (O.actor && this.g.people) this.g.people.release(O.actor); O.actor = null; this.end(true); } }

    // ------------------------------------------------------------------ owning a place
    owns(s) { return !!this.data.own[s.id]; }
    income(s) { return Math.round(PRICE[s.kind] * 0.05); }       // a game day
    takings(s) {
        const o = this.data.own[s.id], g = this.g;
        if (!o) return 0;
        return Math.max(0, Math.min(this.income(s) * 3, Math.floor((g.playTime - o.t) / (g.settings.dayMinutes * 60) * this.income(s))));
    }
    // games, drinks and the door cost nothing: the place is the player's, or a good friend is along and pays
    free(s) { return this.owns(s) || !!(this.outing && this.outing.here && this.outing.site === s && this.level(this.outing.fr) >= 50); }
    office(R) {
        const g = this.g, s = R.site, price = PRICE[s.kind];
        g.panel.open({
            title: s.name,
            render: () => (this.owns(s)
                ? `<p>${s.name} is yours. It takes about ${money(this.income(s))} a game day, and the till holds three days of it.</p><p>In the till: <b>${money(this.takings(s))}</b></p><div class="opts">${btn('collect', 0, 'Collect the takings', 0, 1)}</div>`
                : `<p>The owner would sell. ${s.name} takes about ${money(this.income(s))} a game day; as the owner you play, drink and come in free.</p><div class="opts">${btn('buy', 0, `Buy ${s.name}`, price, g.money)}</div>`),
            act: (d) => {
                if (d.do === 'buy' && !this.owns(s)) {
                    if (!g.panel.pay(price)) return;
                    this.data.own[s.id] = { t: g.playTime };
                    g.ui.big('YOURS', 2); g.ui.message(`${s.name} is yours`, 4);
                    if (g.autosaveSoon) g.autosaveSoon('venue');
                } else if (d.do === 'collect' && this.owns(s)) {
                    const t = this.takings(s);
                    if (t <= 0) { g.ui.message('Nothing in the till yet', 2); return; }
                    this.data.own[s.id].t = g.playTime;
                    this.V.map.pay(t, 'takings');
                    g.ui.message(`${money(t)} from the till of ${s.name}`, 3);
                }
            },
        });
    }

    // ------------------------------------------------------------------ blackjack
    blackjack(R) {
        const g = this.g;
        let bet = 0, mine = [], house = [], state = 'bet', note = 'Place a bet. Twenty-one pays three to two; the dealer stands on seventeen.';
        const draw = () => 1 + Math.floor(Math.random() * 13);
        const total = (h) => { let t = 0, aces = 0; for (const c of h) { t += c === 1 ? 11 : Math.min(10, c); if (c === 1) aces++; } while (t > 21 && aces-- > 0) t -= 10; return t; };
        const show = (h) => h.map((c) => `<b class="vcard">${CARD[c - 1]}</b>`).join(' ');
        const done = (mul, text) => { const win = Math.round(bet * mul); if (win > 0) { g.money += win; if (g.audio) g.audio.cash(); } note = `${text}${win > bet ? ` +$${win - bet}` : win === bet ? ' Your bet comes back.' : ` -$${bet}`}`; state = 'bet'; if (mul > 1) this.did('cards'); };
        const stand = () => { while (total(house) < 17) house.push(draw()); const a = total(mine), b = total(house); if (b > 21) done(2, `The dealer goes over with ${b}.`); else if (a > b) done(2, `${a} beats ${b}.`); else if (a === b) done(1, `${a} each.`); else done(0, `The dealer's ${b} beats your ${a}.`); };
        g.panel.open({
            title: `Blackjack at ${R.site.name}`,
            render: () => `<p>${note}</p>${mine.length ? `<p>Dealer: ${show(house)} (${total(house)})</p><p>You: ${show(mine)} (<b>${total(mine)}</b>)</p>` : ''}<div class="opts">${state === 'bet' ? [10, 50, 200, 1000].map((b) => btn('bet', b, `Bet $${b}`, b, g.money)).join('') : btn('hit', 0, 'Another card', 0, 1) + btn('stand', 0, 'Stand', 0, 1)}</div>`,
            act: (d) => {
                if (d.do === 'bet' && state === 'bet') {
                    const b = Number(d.v);
                    if (!g.panel.pay(b)) return;
                    bet = b; mine = [draw(), draw()]; house = [draw()]; state = 'play'; note = `$${b} on the table.`;
                    if (total(mine) === 21) done(2.5, 'Twenty-one!');
                } else if (d.do === 'hit' && state === 'play') { mine.push(draw()); if (total(mine) > 21) done(0, `Over, with ${total(mine)}.`); else if (total(mine) === 21) stand(); }
                else if (d.do === 'stand' && state === 'play') stand();
            },
        });
    }

    // ------------------------------------------------------------------ once a second
    update() {
        const g = this.g, V = this.V, O = this.outing;
        this.ensureApp();
        if (g.state !== 'playing' && !V.cur) return;
        if (O) {
            const there = V.inRoom && V.room && V.room.site === O.site;
            if (!O.here) { if (there) this.arrive(); else if (g.playTime > O.until) this.end(true); }
            else if (O.done >= 3 && !V.cur) this.end(true);
            else if (!there) { if (++O.away > 12) this.end(true); } else O.away = 0;
            return;
        }
        // a good friend rings to ask the player out
        if (--this.inviteT > 0) return;
        this.inviteT = 900 + Math.random() * 900;
        const able = FRIENDS.filter((f) => this.level(f.id) >= 50);
        if (!able.length || !g.phone || !g.phone.notify || V.cur) return;
        const f = able[Math.floor(Math.random() * able.length)], k = f.likes[Math.floor(Math.random() * f.likes.length)], n = this.nearest(k);
        if (!n || n.d > 3000 || !V.open(k)) return;
        this.plan(f, n.site, true);
        try { g.phone.notify({ from: f.name, text: `${n.site.name}, now? I am on my way there.`, wp: { x: n.site.x, z: n.site.z, label: n.site.name } }); } catch (e) { /* the phone's own business */ }
    }

    serialize() { return { fr: this.data.fr, own: this.data.own, gift: this.data.gift }; }
    load(d) {
        this.end(false);
        this.data = { fr: {}, own: {}, gift: {} }; this.pending = null; this.inviteT = 700;
        if (!d || typeof d !== 'object') return;
        const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
        for (const f of FRIENDS) { const v = Number(obj(d.fr)[f.id]); if (Number.isFinite(v)) this.data.fr[f.id] = Math.max(0, Math.min(100, v)); if (obj(d.gift)[f.id]) this.data.gift[f.id] = 1; }
        for (const [k, v] of Object.entries(obj(d.own))) if (v && Number.isFinite(v.t) && this.V.sites.some((s) => String(s.id) === k)) this.data.own[k] = { t: v.t };
    }
}
