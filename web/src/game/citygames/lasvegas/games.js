// Las Vegas (round 22): more to play on the casino floors: a craps table, a sports book, a poker tournament and
// the high-roller room. The rules are in ./rules.js (and the blackjack of the high-roller room in the casino's
// own rules, world/cities/lasvegas/casino.js); here each game gets its table: a small object that takes the
// stakes from the game's money and pays what the rules say, and the panel it is played in (game/panel.js).
// In-game money only: every dollar goes through game.casino (money(), settle()), and nothing leaves the game.
//
//   game.casino.extra = { craps, book, poker, high, wins, rules, rankHand, day() }      (the tests use it)
//   wins     what the player has won at every table of the city, old and new: { won, net } kept in
//            game.progress.citygames.lv_wins (saved with the city's game); it opens the high-roller room
//   a table  open(onLeave) shows its panel; the panel's buttons and the tests call the same methods
import * as RULES from './rules.js';

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const signed = (n) => (n > 0 ? '+' : n < 0 ? '-' : '') + fmt(Math.abs(n));
const REACH = 144;      // how near a street a table's marker must be (metres)
const BIG = 'font-size:1.1rem;padding:0.5rem 1.6rem';
const TILE = 'display:inline-block;min-width:2.4rem;text-align:center;padding:0.35rem 0.3rem;margin:0.12rem;border-radius:0.45rem;font-size:1.3rem;font-weight:800;';
const SMALL = (t) => `<div class="small" style="opacity:0.7;margin-top:0.7rem">${t}</div>`;
const tile = (text, red, back) => `<span style="${TILE}background:${back ? '#2a2c5a' : '#f4f4f0'};color:${back ? '#8a8cc0' : red ? '#c8202c' : '#16161a'};border:2px solid #888">${text}</span>`;
const pokerCards = (cards, hide) => cards.map((c) => (hide ? tile('?', false, true) : tile(RULES.cardName(c), RULES.cardRed(c)))).join('');
export const HIGH_ROLLER = { won: 10000, net: 5000, stakes: [5000, 10000, 25000, 50000] };

// ---------------------------------------------------------------- what the tables have in common
class Table {
    constructor(G) { this.G = G; this.game = G.game; this.casino = G.casino; this.note = ''; this.onLeave = null; this.cfg = null; }
    // the panel; onLeave is called when the player leaves the table, however he does
    open(onLeave) {
        const cfg = { title: this.title, wide: true, render: () => this.render(), act: (d) => this.act(d), update: (dt) => this.tick(dt),
            onClose: () => { this.cfg = null; this.leave(); const f = this.onLeave; this.onLeave = null; if (f) f(); } };
        this.note = ''; this.onLeave = onLeave || null;
        this.enter();
        if (!this.game.panel.open(cfg)) { this.onLeave = null; return false; }
        this.cfg = cfg;
        return true;
    }
    get isOpen() { return !!this.cfg && this.game.panel.cfg === this.cfg; }
    close() { if (this.isOpen) this.game.panel.close(); }
    enter() {}
    leave() {}
    tick() {}
    // a stake goes on the table; later the table pays: the stake is counted once, when the bet is decided
    take(stake) {
        if (!(stake > 0) || !this.casino.canStake(stake)) { this.note = 'You do not have that much: pick a smaller stake.'; return false; }
        this.casino.money(-stake); this.note = '';
        return true;
    }
    pay(stake, back) { this.casino.money(stake); this.casino.settle(stake, back); }
    stakes(list) { const m = this.game.money; return `<div style="margin:0.5rem 0">Stake: ${list.map((s) => `<button data-do="stake" data-v="${s}" class="${this.stake === s ? 'on' : ''} ${s > m ? 'cant' : ''}">${fmt(s)}</button>`).join(' ')}</div>`; }
    said() { return this.note ? `<div style="margin-top:0.6rem;color:#ffc837">${this.note}</div>` : ''; }
}

// ---------------------------------------------------------------- craps
const CRAPS_NAMES = { pass: 'Pass line', dont: "Don't pass", field: 'Field', seven: 'Any seven' };
const CRAPS_STAKES = [25, 100, 500, 2000];      // (round 31: 2026 dollars: a $25 table minimum, as on the Strip)
class CrapsTable extends Table {
    constructor(G) { super(G); this.title = 'Craps'; this.t = new RULES.Craps(G.rnd); this.stake = 25; this.last = null; }
    enter() { this.last = null; }
    bet(kind, stake = this.stake) {
        if (!this.t.canBet(kind)) { this.note = 'The line bets are made before the come-out roll: the point is on.'; return false; }
        if (!this.take(stake)) return false;
        return this.t.bet(kind, stake);
    }
    // the dice: every bet decided is paid; returns the roll with what was staked on those bets and what came back
    roll() {
        const t = this.t;
        if (!t.onTable) { this.note = 'Put a stake on the table first.'; return null; }
        this.note = '';
        const r = t.roll(); let staked = 0, back = 0;
        for (const o of r.out) { this.pay(o.stake, o.back); staked += o.stake; back += o.back; }
        if (t.point && !t.bets.pass && !t.bets.dont) t.point = 0;      // (nobody on the line: the next roll is a come-out roll again)
        return (this.last = { dice: r.dice, sum: r.sum, was: r.was, point: t.point, out: r.out, staked, back });
    }
    // leaving: before a roll the stakes go back; with the point on, the line is rolled out
    leave() {
        const t = this.t, B = t.bets;
        if (!t.point) { for (const k of RULES.CRAPS_BETS) if (B[k]) { this.casino.money(B[k]); B[k] = 0; } }
        else for (let i = 0; i < 400 && t.onTable; i++) this.roll();
    }
    act(d) {
        if (d.do === 'stake') this.stake = +d.v;
        else if (d.do === 'bet') this.bet(d.v);
        else if (d.do === 'roll') this.roll();
    }
    render() {
        const t = this.t, L = this.last;
        const dice = (L ? L.dice : [1, 1]).map((n) => `<span style="${TILE}font-size:2.4rem;background:#f4f4f0;color:${L ? '#16161a' : '#aaa'};border:2px solid #c8202c">${String.fromCodePoint(0x267f + n)}</span>`).join('');
        const bets = RULES.CRAPS_BETS.map((k) => `<button data-do="bet" data-v="${k}" class="${t.bets[k] ? 'on' : ''} ${t.canBet(k) ? '' : 'cant'}" style="min-width:8rem;margin:0.15rem">${CRAPS_NAMES[k]}${t.bets[k] ? `<br><small>${fmt(t.bets[k])} on it</small>` : ''}</button>`).join('');
        let out = '';
        if (L) {
            const d = L.back - L.staked;
            out = `<div style="margin-top:0.6rem;font-weight:700">${L.sum}${L.out.length ? '' : t.point ? `: the point is ${t.point}` : ': nothing decided'}</div>`
                + L.out.map((o) => `<div style="color:${o.back > o.stake ? '#6fe08a' : o.back < o.stake ? '#ff7a7a' : '#fff'}">${CRAPS_NAMES[o.bet]}: ${o.back > o.stake ? `wins ${fmt(o.back - o.stake)}` : o.back < o.stake ? `loses ${fmt(o.stake)}` : 'the stake comes back'}</div>`).join('')
                + (L.out.length > 1 ? `<div style="font-weight:700">${signed(d)} on this roll</div>` : '');
        }
        return `<div style="text-align:center"><div>${dice}</div>
            <div class="small" style="margin:0.4rem 0">${t.point ? `The point is <b>${t.point}</b>: it must come again before a seven` : 'The come-out roll'}</div>
            <div>${bets}</div>${this.stakes(CRAPS_STAKES)}
            <button data-do="roll" class="on" style="${BIG}">Roll the dice</button>${out}${this.said()}
            ${SMALL("Pass line: 7 or 11 on the come-out roll wins, 2, 3 or 12 loses; any other number is the point and must come again before a 7. Don't pass is the other way round (a 12 on the come-out gives the stake back). Both pay 1 to 1. Field (one roll): 3, 4, 9, 10, 11 pay 1 to 1, 2 and 12 pay 2 to 1. Any seven (one roll) pays 4 to 1. In-game money only.")}</div>`;
    }
}

// ---------------------------------------------------------------- the sports book
const BOOK_STAKES = [20, 100, 500, 2500];      // (round 31: 2026 dollars: what a sports book's ticket window takes)
const clock = (h) => `${h < 10 ? '0' : ''}${h}:00`;
class BookTable extends Table {
    constructor(G) { super(G); this.title = 'Sports book: the Sagebrush League'; this.day = -1; this.board = []; this.tickets = []; this.stake = 100; }
    // today's board (a new one each in-game day); a fixture whose hour has come is played. True when something changed.
    refresh() {
        const d = this.G.day(), h = this.game.hour; let changed = false;
        if (d !== this.day) { this.settleAll(); this.day = d; this.board = RULES.bookBoard(d); this.tickets.length = 0; changed = true; }
        for (let i = 0; i < this.board.length; i++) { const fx = this.board[i]; if (!fx.result && fx.at <= h) { this.play(fx); changed = true; } }
        return changed;
    }
    enter() { this.refresh(); }
    tick() { if (this.refresh() && this.isOpen) this.game.panel.render(); }
    // a ticket: the stake on one side of a fixture not yet played
    stakeOn(i, side, stake = this.stake) {
        this.refresh();
        const fx = this.board[i];
        if (!fx || fx.result || (side !== 'home' && side !== 'away')) { this.note = 'That fixture has been played.'; return null; }
        if (!this.take(stake)) return null;
        const t = { fx, side, stake, back: -1 };
        this.tickets.push(t);
        return t;
    }
    // the fixture is played (when its hour comes, or at once): its tickets are paid
    play(fx) {
        if (!fx.result) RULES.playFixture(fx, this.G.rnd);
        for (const t of this.tickets) if (t.fx === fx && t.back < 0) { t.back = Math.round(t.stake * RULES.bookPays(fx, t.side)); this.pay(t.stake, t.back); }
        return fx.result;
    }
    playNow(i) { this.refresh(); const fx = this.board[i]; return fx ? this.play(fx) : null; }
    settleAll() { for (const t of this.tickets) if (t.back < 0) this.play(t.fx); }
    leave() { this.settleAll(); }      // (the fixtures the player has a ticket on are played as he leaves)
    act(d) {
        if (d.do === 'stake') this.stake = +d.v;
        else if (d.do === 'back') this.stakeOn(+d.i, d.side);
        else if (d.do === 'now') this.playNow(+d.i);
    }
    render() {
        const open = this.board.some((fx) => !fx.result);
        const side = (fx, s) => {
            const r = fx.result, won = r && r.winner === s;
            return `<td style="padding:0.25rem 0.5rem;text-align:${s === 'home' ? 'right' : 'left'};${r ? (won ? 'font-weight:800;color:#6fe08a' : 'opacity:0.6') : ''}">${s === 'home' ? fx.home : fx.away}
                ${r ? '' : `<button data-do="back" data-i="${fx.i}" data-side="${s}" style="margin:0 0.3rem">${RULES.lineName(fx.odds[s])}</button>`}</td>`;
        };
        const rows = this.board.map((fx) => `<tr><td style="opacity:0.7">${clock(fx.at)}</td>${side(fx, 'home')}<td style="font-weight:800">${fx.result ? `${fx.result.score[0]} : ${fx.result.score[1]}` : 'v'}</td>${side(fx, 'away')}
            <td>${fx.result ? '<span style="opacity:0.6">played</span>' : `<button data-do="now" data-i="${fx.i}">Play it now</button>`}</td></tr>`).join('');
        const tickets = this.tickets.map((t) => `<div style="color:${t.back < 0 ? '#fff' : t.back > 0 ? '#6fe08a' : '#ff7a7a'}">${fmt(t.stake)} on the ${t.side === 'home' ? t.fx.home : t.fx.away} at ${RULES.lineName(t.fx.odds[t.side])}: ${t.back < 0 ? `to be played at ${clock(t.fx.at)}` : t.back > 0 ? `won ${fmt(t.back - t.stake)}` : 'lost'}</div>`).join('');
        return `<div style="text-align:center"><div class="small">Day ${this.day + 1} of the season. Pick a side: the number is its money line (+150 wins $150 on $100; -200 asks $200 to win $100).</div>
            <table style="margin:0.5rem auto;border-collapse:collapse">${rows}</table>${open ? this.stakes(BOOK_STAKES) : '<div style="margin:0.5rem 0;color:#ffc837">Tonight\'s fixtures are over: a new board goes up at midnight.</div>'}
            ${tickets ? `<div style="margin-top:0.5rem"><b>Your tickets</b>${tickets}</div>` : ''}${this.said()}
            ${SMALL('Each fixture is played at its hour, or at once with "Play it now"; a ticket still open when you leave is played then. A new board goes up at midnight. The house keeps about five per cent. In-game money only.')}</div>`;
    }
}

// ---------------------------------------------------------------- the poker tournament
// (round 31: 2026 dollars) buy-ins as in Las Vegas: a daily tournament $150 or $400, a series event $1,100
const BUYINS = [150, 400, 1100], PLACE = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
class PokerTable extends Table {
    constructor(G) { super(G); this.title = "Poker: a hold'em tournament"; this.T = null; this.buyin = 400; this.paid = true; this.result = null; this.story = null; }
    // the buy-in is paid and the first hand dealt (a tournament under way goes on)
    sit(buyin = this.buyin) {
        if (this.T && !this.paid) return this.T;
        if (!this.take(buyin)) return null;
        this.T = new RULES.Tournament(this.G.rnd, { players: 6, stack: 1500, buyin });
        this.paid = false; this.result = null; this.story = null;
        this.T.next(); this.after();
        return this.T;
    }
    // after every move: once the player is out the rest is played out; the end pays his prize
    after() {
        const T = this.T;
        if (!T || this.paid) return;
        if (T.players[0].out && !T.over) { this.story = T.log.slice(); T.playToEnd(); }
        if (T.over) {
            const me = T.players[0];
            this.paid = true; this.result = { place: me.place, prize: me.prize, buyin: T.buyin, hands: T.hands };
            this.pay(T.buyin, me.prize);
        }
    }
    // fold, call (or check), raise to an amount, all in: the player's buttons
    move(kind, to) { const T = this.T; if (!T || T.state !== 'wait') return null; T.act({ kind, to }); this.after(); return T.state; }
    // what the computer would do in the player's seat
    hint() { const T = this.T; return T && T.state === 'wait' ? RULES.decide(T, T.players[0]) : null; }
    deal() { const T = this.T; if (T && T.state === 'showdown') { T.next(); this.after(); } return T ? T.state : null; }
    // "play to the end for me"
    finish() { const T = this.T; if (T && !this.paid) { T.playToEnd(); this.after(); } return this.result; }
    leave() { this.finish(); }      // (a seat left is played to the end for the player)
    act(d) {
        if (d.do === 'stake') this.buyin = +d.v;
        else if (d.do === 'sit') this.sit();
        else if (d.do === 'fold' || d.do === 'call' || d.do === 'allin') this.move(d.do);
        else if (d.do === 'raise') this.move('raise', +d.v);
        else if (d.do === 'deal') this.deal();
        else if (d.do === 'auto') this.finish();
    }
    render() {
        const T = this.T, m = this.game.money;
        if (!T || this.paid) {
            const R = this.result, pz = RULES.prizes(this.buyin, 6);
            const table = T && R ? `<div style="margin:0.6rem 0;font-weight:700;color:${R.prize > R.buyin ? '#6fe08a' : R.prize ? '#fff' : '#ff7a7a'}">You finished ${PLACE[R.place]} of 6 after ${R.hands} hands: ${R.prize ? `a prize of ${fmt(R.prize)}` : 'no prize'} (${signed(R.prize - R.buyin)})</div>
                <div class="small">${T.places().map((p) => `${PLACE[p.place]} ${p.name}${p.prize ? ` ${fmt(p.prize)}` : ''}`).join(' &middot; ')}</div>${this.story ? `<div class="small" style="opacity:0.75;margin-top:0.4rem">${this.story.slice(-4).join('<br>')}</div>` : ''}` : '';
            return `<div style="text-align:center"><div class="small">Texas hold'em, no limit, against five players of the house. Everyone starts with 1,500 chips; the blinds rise every six hands; the last one with chips wins.</div>${table}
                <div style="margin:0.5rem 0">Buy-in: ${BUYINS.map((s) => `<button data-do="stake" data-v="${s}" class="${this.buyin === s ? 'on' : ''} ${s > m ? 'cant' : ''}">${fmt(s)}</button>`).join(' ')}</div>
                <div class="small">Prizes from the six buy-ins: 1st ${fmt(pz[0])}, 2nd ${fmt(pz[1])}, 3rd ${fmt(pz[2])}</div>
                <button data-do="sit" class="on" style="${BIG};margin-top:0.6rem">${R ? 'Play another tournament' : 'Take a seat'}</button>${this.said()}${SMALL('In-game money only.')}</div>`;
        }
        const me = T.players[0], wait = T.state === 'wait', show = T.state === 'showdown', toCall = Math.max(0, T.curBet - me.bet);
        const seats = T.players.map((p) => `<td style="padding:0.3rem 0.5rem;vertical-align:top;${p.out ? 'opacity:0.35' : p.folded ? 'opacity:0.6' : ''}"><b>${p.name}</b>${p.seat === T.button && !p.out ? ' <span style="color:#ffc837">D</span>' : ''}<br>
            ${p.out ? `out, ${PLACE[p.place]}` : `${p.chips.toLocaleString('en-US')}${p.total ? ` <small>(in: ${p.total})</small>` : ''}<br><small>${p.last || '&nbsp;'}</small>${p.bot && !p.folded ? `<br>${pokerCards(p.hole, !(show && p.rank))}` : ''}${show && p.rank && !p.folded ? `<br><small>${p.rank.name}</small>` : ''}`}</td>`).join('');
        let buttons = '';
        if (wait) {
            const all = me.bet + me.chips, lo = T.minRaiseTo(), sizes = [];
            for (const to of [lo, Math.round(T.curBet + (T.pot + toCall) / 2), T.curBet + T.pot + toCall]) if (to >= lo && to < all && !sizes.includes(to)) sizes.push(to);
            buttons = `<button data-do="fold">Fold</button> <button data-do="call" class="on">${toCall ? `Call ${Math.min(toCall, me.chips)}` : 'Check'}</button> ${sizes.map((to) => `<button data-do="raise" data-v="${to}">${T.curBet ? 'Raise to' : 'Bet'} ${to}</button>`).join(' ')} <button data-do="allin">All in (${me.chips})</button>`;
        } else if (show) buttons = `<button data-do="deal" class="on" style="${BIG}">Deal the next hand</button>`;
        return `<div style="text-align:center"><div class="small">Hand ${T.hands} &middot; blinds ${T.sb} and ${T.bb} &middot; ${T.alive} players left &middot; pot <b>${T.pot.toLocaleString('en-US')}</b></div>
            <div style="min-height:2.6rem;margin:0.3rem 0">${T.board.length ? pokerCards(T.board) : '<span class="small" style="opacity:0.6">no cards on the table yet</span>'}</div>
            <table style="margin:0 auto"><tr>${seats}</tr></table>
            <div style="margin-top:0.4rem">${me.out ? '' : `Your cards: ${pokerCards(me.hole)}${me.folded ? ' <small>(folded)</small>' : ''}`}</div>
            <div style="margin-top:0.6rem">${buttons}</div>
            <div style="margin-top:0.5rem"><button data-do="auto">Play to the end for me</button></div>
            <div class="small" style="opacity:0.8;margin-top:0.5rem;text-align:left;display:inline-block">${T.log.slice(-7).join('<br>')}</div>${this.said()}</div>`;
    }
}

// ---------------------------------------------------------------- the high-roller room: blackjack for high stakes
const BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], BJ_SUITS = ['♠', '♥', '♦', '♣'];
const bjCards = (cards, hide) => cards.map((c, i) => { const s = Math.floor(c / 13) % 4; return hide && i === 1 ? tile('?', false, true) : tile(BJ_RANKS[c % 13] + BJ_SUITS[s], s === 1 || s === 2); }).join('');
class HighTable extends Table {
    constructor(G) { super(G); this.title = 'The High-Roller Room: blackjack'; this.stake = HIGH_ROLLER.stakes[0]; }
    enter() { const c = this.casino; if (!(c.bj && c.bj.state === 'play')) c.bj = null; c.last = null; }
    // the casino's own blackjack (its rules and its shoe), for stakes of $5,000 to $50,000
    deal(stake = this.stake) {
        const S = HIGH_ROLLER.stakes, c = this.casino;
        if (!(stake >= S[0] && stake <= S[S.length - 1])) return null;
        if (c.bj && c.bj.state === 'play') return c.bj;
        const b = c.bjDeal(stake);
        this.note = b ? '' : 'You do not have that much: this room starts at ' + fmt(S[0]) + '.';
        return b;
    }
    hit() { return this.casino.bjHit(); }
    stand() { return this.casino.bjStand(); }
    double() { return this.casino.bjDouble(); }
    leave() { const c = this.casino; if (c.bj && c.bj.state === 'play') c.bjStand(); }      // (a hand left half played is stood on)
    act(d) {
        if (d.do === 'stake') this.stake = +d.v;
        else if (d.do === 'deal') this.deal();
        else if (d.do === 'hit') this.hit(); else if (d.do === 'stand') this.stand(); else if (d.do === 'double') this.double();
    }
    render() {
        const c = this.casino, B = c.bj, L = c.last, hv = c.rules.handValue;
        const res = L && L.game === 'blackjack' ? `<div style="margin-top:0.6rem;font-weight:700;color:${L.back > L.stake ? '#6fe08a' : L.back < L.stake ? '#ff7a7a' : '#fff'}">${L.back > L.stake ? `You win ${fmt(L.back - L.stake)}` : L.back < L.stake ? `You lose ${fmt(L.stake - L.back)}` : 'Your stake comes back'}: ${L.result}</div>` : '';
        const dealBtn = (label) => `${this.stakes(HIGH_ROLLER.stakes)}<button data-do="deal" class="on" style="${BIG}">${label}</button>`;
        const foot = SMALL('Six decks. The dealer stands on 17. Blackjack pays three to two. You may double on your first two cards. In-game money only.');
        if (!B || B.state === 'bet') return `<div style="text-align:center"><div class="small">The quiet room behind the rope: one table, stakes of ${fmt(HIGH_ROLLER.stakes[0])} to ${fmt(HIGH_ROLLER.stakes[3])} a hand.</div>${dealBtn('Deal')}${res}${this.said()}${foot}</div>`;
        const playing = B.state === 'play', pv = hv(B.player), dv = hv(B.dealer);
        return `<div style="text-align:center"><div class="small">Dealer${playing ? '' : `: ${dv.v}`}</div><div>${bjCards(B.dealer, playing)}</div>
            <div class="small" style="margin-top:0.6rem">You: ${pv.v}${pv.soft && pv.v < 21 ? ' (soft)' : ''} &middot; stake ${fmt(B.staked)}</div><div>${bjCards(B.player, false)}</div>
            <div style="margin-top:0.7rem">${playing ? `<button data-do="hit" class="on">Hit</button> <button data-do="stand" class="on">Stand</button> ${B.player.length === 2 ? `<button data-do="double" class="${c.canStake(B.bet * 2) ? '' : 'cant'}">Double</button>` : ''}` : dealBtn('Deal again')}</div>${playing ? '' : res}${this.said()}${foot}</div>`;
    }
}

// ---------------------------------------------------------------- winnings, the day, the places on the floors
// Every table of the city pays through casino.settle(): counted here, for the high-roller room and for what an
// activity at a table reports when the player leaves it.
class Wins {
    constructor(CG, casino) {
        this.CG = CG; this.session = 0;      // (session: since the game was opened; an activity reads the difference)
        const settle = casino.settle.bind(casino);
        casino.settle = (staked, back) => { settle(staked, back); this.add(back - staked); };
    }
    get rec() { const w = this.CG.prog.lv_wins; return w && typeof w === 'object' ? w : null; }
    get won() { const w = this.rec; return w ? w.won : 0; }
    get net() { const w = this.rec; return w ? w.net : 0; }
    add(d) {
        if (!d) return;
        this.session += d;
        let w = this.rec; if (!w) w = this.CG.prog.lv_wins = { won: 0, net: 0 };
        if (d > 0) w.won += d;
        w.net += d;
    }
    // null when the high-roller room is open, or why it is not yet
    locked() {
        if (this.won >= HIGH_ROLLER.won || this.net >= HIGH_ROLLER.net) return null;
        return `Win ${fmt(HIGH_ROLLER.won)} at the tables first (${fmt(this.won)} so far)`;
    }
}

export function installGames(CG, game) {
    const casino = game.casino;
    if (!casino) return null;
    const G = { CG, game, casino, rules: RULES, rankHand: RULES.rankHand };
    G.rnd = () => casino.rnd();      // (the casino's generator, whichever it is when the dice are thrown: the tests put a seeded one there)
    G.wins = new Wins(CG, casino);
    // the in-game day: counted each time the clock passes midnight, kept with the city's records
    G.day = () => CG.prog.lv_day | 0;
    let hour = game.hour;
    game.systems.push({ perfName: 'lvgames', modal: true, update() { const h = game.hour; if (h < hour - 12) CG.prog.lv_day = (CG.prog.lv_day | 0) + 1; hour = h; } });
    G.craps = new CrapsTable(G); G.book = new BookTable(G); G.poker = new PokerTable(G); G.high = new HighTable(G);
    // Places for the new tables on a casino floor: clear of its machines and tables and of each other, as near
    // the middle of the floor as that allows. floor: which casino (they take turns), slot: which place in it.
    const cache = new Map();
    G.spot = (floor, slot) => {
        const F = casino.floors; if (!F.length) return null;
        const f = F[floor % F.length];
        let list = cache.get(f);
        if (!list) {
            list = []; cache.set(f, list);
            const cs = Math.cos(f.yaw || 0), sn = Math.sin(f.yaw || 0), hw = (f.w || 20) / 2 - 4, hd = (f.d || 20) / 2 - 4, tables = casino.tables.filter((t) => t.site === f.site);
            for (let k = 0; k < 3; k++) {
                let best = null, bs = -1e9;
                for (let v = -hd; v <= hd; v += 1) for (let u = -hw; u <= hw; u += 1) {
                    const x = f.x + u * cs + v * sn, z = f.z - u * sn + v * cs;
                    let s = 12;
                    for (const t of tables) s = Math.min(s, Math.hypot(t.x - x, t.z - z));
                    for (const q of list) s = Math.min(s, Math.hypot(q.x - x, q.z - z) / 3);
                    s -= Math.hypot(u, v) * 0.01;
                    if (s > bs) { bs = s; best = { x, z, yaw: f.yaw || 0, site: f.site, clear: s }; }
                }
                if (best) list.push(best);
            }
            // (a floor too deep inside its building for any street to be within reach: the place is moved toward the
            // nearest street, no farther than brings that street within reach; it stays inside the casino's hall)
            const plan = game.world.plan;
            for (const q of list) {
                if (plan.nearestRoad(q.x, q.z, REACH)) continue;
                const nr = plan.nearestRoad(q.x, q.z, 900); if (!nr) continue;
                const d = Math.hypot(nr.x - q.x, nr.z - q.z); if (d < 1) continue;
                const ux = (nr.x - q.x) / d, uz = (nr.z - q.z) / d;
                for (let i = 0; i < 80 && !plan.nearestRoad(q.x, q.z, REACH); i++) { q.x += ux * 2; q.z += uz * 2; q.moved = (q.moved || 0) + 2; }
            }
        }
        return list[slot % list.length] || null;
    };
    casino.extra = G;
    return G;
}
