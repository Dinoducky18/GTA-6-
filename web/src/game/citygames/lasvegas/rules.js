// Las Vegas (round 22): the rules of the city's further casino games: craps, the sports book and the poker
// tournament. Rules only: no drawing, no game, no money (games.js puts them on the casino floors and moves
// the game's own money). `rnd` is any function giving 0..1, so a test can play them with a seeded one.
//
//   craps        new Craps(rnd): bet('pass' | 'dont' | 'field' | 'seven', stake), roll() -> what each bet brought back
//   sports book  bookBoard(day) -> the day's fixtures (invented teams, money lines with the house's margin),
//                playFixture(fx, rnd), bookPays(fx, side)
//   poker        rankHand(cards) (the best five of up to seven), new Tournament(rnd, { players, stack, buyin }):
//                next(), act({ kind, to }), decide(T, player) (the computer players' betting), playToEnd()

// ---------------------------------------------------------------- craps
export const die = (rnd) => 1 + Math.min(5, Math.floor(rnd() * 6));
// what a one-roll bet brings back for each unit staked, the stake included (0: lost)
// the field: 3, 4, 9, 10 and 11 pay 1 to 1, 2 and 12 pay double
export const fieldPays = (sum) => (sum === 2 || sum === 12 ? 3 : sum === 3 || sum === 4 || sum === 9 || sum === 10 || sum === 11 ? 2 : 0);
// any seven pays 4 to 1
export const sevenPays = (sum) => (sum === 7 ? 5 : 0);
// the line bets on one roll (point: 0 on the come-out roll): what comes back per unit, or -1 while the bet rides
export function linePays(bet, point, sum) {
    const pass = bet === 'pass';
    if (!point) {
        if (sum === 7 || sum === 11) return pass ? 2 : 0;
        if (sum === 2 || sum === 3) return pass ? 0 : 2;
        if (sum === 12) return pass ? 0 : 1;      // (the twelve is barred: the don't pass gets its stake back)
        return -1;
    }
    if (sum === point) return pass ? 2 : 0;
    if (sum === 7) return pass ? 0 : 2;
    return -1;
}
export const CRAPS_BETS = ['pass', 'dont', 'field', 'seven'];
export class Craps {
    constructor(rnd) { this.rnd = rnd; this.point = 0; this.bets = { pass: 0, dont: 0, field: 0, seven: 0 }; this.dice = null; this.rolls = 0; }
    // the line bets are made before the come-out roll only; the field and any seven before any roll
    canBet(bet) { return bet === 'field' || bet === 'seven' || ((bet === 'pass' || bet === 'dont') && !this.point); }
    bet(bet, stake) { if (!(stake > 0) || !this.canBet(bet)) return false; this.bets[bet] += stake; return true; }
    get onTable() { const b = this.bets; return b.pass + b.dont + b.field + b.seven; }
    // two dice: { dice, sum, was (the point before the roll), point (after it), out: [{ bet, stake, back }] the bets decided }
    roll() {
        const a = die(this.rnd), b = die(this.rnd), sum = a + b, was = this.point, out = [], B = this.bets;
        for (const k of CRAPS_BETS) {
            const stake = B[k]; if (!stake) continue;
            const pays = k === 'field' ? fieldPays(sum) : k === 'seven' ? sevenPays(sum) : linePays(k, was, sum);
            if (pays < 0) continue;
            B[k] = 0; out.push({ bet: k, stake, back: stake * pays });
        }
        if (!was) { if (sum !== 7 && sum !== 11 && sum !== 2 && sum !== 3 && sum !== 12) this.point = sum; }
        else if (sum === was || sum === 7) this.point = 0;
        this.dice = [a, b]; this.rolls++;
        return { dice: this.dice, sum, was, point: this.point, out };
    }
}

// ---------------------------------------------------------------- the sports book
// The Sagebrush League: sixteen invented clubs of invented desert towns. Each has a strength nobody is shown; a
// fixture's money lines come from the two strengths (and a little for the home side), less the house's margin.
export const TEAMS = ['Dry Lake Drifters', 'Copper Gulch Tumbleweeds', 'Saltpan Scorpions', 'Mirage Hollow Roadrunners', 'Cactus Row Night Owls', 'Neon Flats Dust Devils', 'Red Mesa Prospectors', 'Silver Wash Sidewinders',
    'Joshua Bend Thunderheads', 'Quartz Hill Jackrabbits', 'Lone Yucca Stargazers', 'Painted Arroyo Sandstorms', 'Starlight Junction Lamplighters', 'Thunder Butte Gila Kings', 'Windmill Creek Mirage Makers', 'Ghost Camp Moonrisers'];
export const BOOK_EDGE = 0.05;      // the house's margin on every line
export const BOOK_HOURS = [12, 15, 18, 19, 20, 21, 22, 23];      // when the day's fixtures are played (an afternoon and an evening of them)
// a small seeded generator (the same day always gives the same board)
export function seeded(seed) {
    let s = (seed ^ 0x9e3779b9) >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// a money line for a chance p of winning, the margin taken off: +150 pays 150 on 100, -200 asks 200 to win 100
export function moneyLine(p, edge = BOOK_EDGE) {
    const dec = 1 / (p * (1 + edge));
    return dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
}
// what a winning stake on a line brings back per unit, the stake included
export const linePaysBack = (ml) => 1 + (ml > 0 ? ml / 100 : 100 / -ml);
export const lineName = (ml) => (ml > 0 ? `+${ml}` : `${ml}`);
export function bookBoard(day, n = BOOK_HOURS.length) {
    const r = seeded(Math.imul((day | 0) + 11, 2654435761) | 0), base = seeded(4711), order = [], out = [];
    const strength = TEAMS.map(() => 1400 + base() * 320 + (r() - 0.5) * 120);      // (the club's class, and how it is doing today)
    for (let i = 0; i < TEAMS.length; i++) order.push(i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    for (let i = 0; i < n && i * 2 + 1 < order.length; i++) {
        const h = order[i * 2], a = order[i * 2 + 1];
        const p = Math.min(0.86, Math.max(0.14, 1 / (1 + Math.pow(10, -(strength[h] + 35 - strength[a]) / 400))));
        out.push({ id: `${day}:${i}`, day, i, at: BOOK_HOURS[i % BOOK_HOURS.length], home: TEAMS[h], away: TEAMS[a], p, odds: { home: moneyLine(p), away: moneyLine(1 - p) }, result: null });
    }
    return out;
}
// the fixture is played: { winner: 'home' | 'away', score: [home, away] } (kept on the fixture; played once)
export function playFixture(fx, rnd) {
    if (fx.result) return fx.result;
    const home = rnd() < fx.p, lose = Math.floor(rnd() * 4), win = lose + 1 + Math.floor(rnd() * 3);
    fx.result = { winner: home ? 'home' : 'away', score: home ? [win, lose] : [lose, win] };
    return fx.result;
}
// what a stake on a side brings back per unit once the fixture is played (0: lost)
export const bookPays = (fx, side) => (fx.result && fx.result.winner === side ? linePaysBack(fx.odds[side]) : 0);

// ---------------------------------------------------------------- poker: the cards and the hands
// a card is 0..51: its rank is card % 13 (0 the two ... 8 the ten, 9 jack, 10 queen, 11 king, 12 ace), its suit card / 13
const RANK_CH = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUIT_CH = ['♠', '♥', '♦', '♣'];
export const cardName = (c) => RANK_CH[c % 13] + SUIT_CH[Math.floor(c / 13) % 4];
export const cardRed = (c) => { const s = Math.floor(c / 13) % 4; return s === 1 || s === 2; };
// 'As' 'Kh' '10d' '2c' -> a card (for the tests and for reading a hand aloud)
export function card(name) { const m = /^(10|[2-9JQKA])([shdc])$/.exec(name); return m ? RANK_CH.indexOf(m[1]) + 13 * 'shdc'.indexOf(m[2]) : -1; }
export const HAND_NAMES = ['high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush'];
const P13 = [28561, 2197, 169, 13, 1];
const made = (cat, tie) => { let score = cat * 371293; for (let i = 0; i < 5 && i < tie.length; i++) score += (tie[i] || 0) * P13[i]; return { cat, score, tie, name: HAND_NAMES[cat] }; };
// the highest card of a straight in a set of ranks (bits), -1 if there is none; ace to five counts, its high card the five
const straightHigh = (bits) => { for (let h = 12; h >= 4; h--) if (((bits >> (h - 4)) & 31) === 31) return h; return (bits & 0x100f) === 0x100f ? 3 : -1; };
const topRanks = (bits, n) => { const o = []; for (let r = 12; r >= 0 && o.length < n; r--) if (bits & (1 << r)) o.push(r); return o; };
// The best five-card hand in up to seven cards: { cat (0 high card ... 8 straight flush), score (a higher score
// beats a lower one; equal scores split), tie (the ranks that break a tie, in order), name }
export function rankHand(cards) {
    const cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], suits = [0, 0, 0, 0], sbits = [0, 0, 0, 0];
    let bits = 0;
    for (const c of cards) { const r = c % 13, s = Math.floor(c / 13) % 4; cnt[r]++; suits[s]++; sbits[s] |= 1 << r; bits |= 1 << r; }
    let fs = -1; for (let s = 0; s < 4; s++) if (suits[s] >= 5) fs = s;
    if (fs >= 0) { const h = straightHigh(sbits[fs]); if (h >= 0) return made(8, [h]); }
    let quad = -1; const trips = [], pairs = [];
    for (let r = 12; r >= 0; r--) { if (cnt[r] === 4) { if (quad < 0) quad = r; } else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r); }
    if (quad >= 0) return made(7, [quad, topRanks(bits & ~(1 << quad), 1)[0]]);
    if (trips.length && (trips.length > 1 || pairs.length)) return made(6, [trips[0], Math.max(trips.length > 1 ? trips[1] : -1, pairs.length ? pairs[0] : -1)]);
    if (fs >= 0) return made(5, topRanks(sbits[fs], 5));
    const sh = straightHigh(bits); if (sh >= 0) return made(4, [sh]);
    if (trips.length) return made(3, [trips[0], ...topRanks(bits & ~(1 << trips[0]), 2)]);
    if (pairs.length >= 2) return made(2, [pairs[0], pairs[1], topRanks(bits & ~(1 << pairs[0]) & ~(1 << pairs[1]), 1)[0]]);
    if (pairs.length) return made(1, [pairs[0], ...topRanks(bits & ~(1 << pairs[0]), 3)]);
    return made(0, topRanks(bits, 5));
}

// ---------------------------------------------------------------- poker: how a computer player bets
// The two cards before the flop, from a table: points for every pair of ranks, suited or not (the high card's
// worth, pairs doubled, two points for suited cards, less for the gap between them): aces 20, ace-king suited 12,
// seven-two -1.
const HIGH_PTS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10];
export const PREFLOP = [];
for (let hi = 0; hi < 13; hi++) for (let lo = 0; lo <= hi; lo++) for (let su = 0; su < 2; su++) {
    let pts;
    if (hi === lo) pts = Math.max(5, HIGH_PTS[hi] * 2);
    else { const gap = hi - lo - 1; pts = HIGH_PTS[hi] + (su ? 2 : 0) - (gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5) + (gap <= 1 && hi < 10 ? 1 : 0); }
    PREFLOP[(hi * 13 + lo) * 2 + su] = Math.ceil(pts);
}
export function preflopPoints(hole) {
    const a = hole[0] % 13, b = hole[1] % 13, hi = Math.max(a, b), lo = Math.min(a, b);
    return PREFLOP[(hi * 13 + lo) * 2 + (a !== b && Math.floor(hole[0] / 13) === Math.floor(hole[1] / 13) ? 1 : 0)];
}
// After the flop: about how often the hand wins against one unknown hand (0..1), from what it has made with the
// board and what it is drawing to. Not exact: a rule of thumb, as a sensible player keeps one.
export function handStrength(hole, board) {
    const all = hole.concat(board), h = rankHand(all), bcat = rankHand(board).cat, own = h.cat > bcat;
    const r0 = hole[0] % 13, r1 = hole[1] % 13, hi = Math.max(r0, r1);
    let top = 0, second = 0;
    for (const c of board) { const r = c % 13; if (r > top) { second = top; top = r; } else if (r > second && r !== top) second = r; }
    let e;
    if (h.cat >= 6) e = own ? 0.97 : 0.62;
    else if (h.cat === 5) e = own ? 0.9 : 0.5;
    else if (h.cat === 4) e = own ? 0.86 : 0.5;
    else if (h.cat === 3) e = own ? 0.84 : 0.42 + (hi >= 11 ? 0.15 : 0);
    else if (h.cat === 2) e = !own ? 0.33 + (hi === 12 ? 0.1 : 0) : bcat === 0 ? 0.8 : Math.max(r0 === h.tie[0] || r1 === h.tie[0] ? h.tie[0] : -1, r0 === h.tie[1] || r1 === h.tie[1] ? h.tie[1] : -1) >= top ? 0.72 : 0.55;
    else if (h.cat === 1) e = !own ? 0.28 + Math.max(0, hi - 8) * 0.025 : h.tie[0] >= top ? 0.7 + (Math.min(r0, r1) >= 9 || hi >= 11 ? 0.04 : 0) : h.tie[0] >= second ? 0.55 : 0.44;
    else e = 0.2 + Math.max(0, hi - 6) * 0.02;
    if (board.length < 5 && e < 0.8) {
        // what it is drawing to: four to a flush, four in a row open at both ends (each with a card of its own)
        const suits = [0, 0, 0, 0]; let bits = 0, bb = 0;
        for (const c of all) { suits[Math.floor(c / 13) % 4]++; bits |= 1 << (c % 13); }
        for (const c of board) bb |= 1 << (c % 13);
        const s0 = Math.floor(hole[0] / 13) % 4, s1 = Math.floor(hole[1] / 13) % 4;
        if (h.cat < 5 && (suits[s0] === 4 || suits[s1] === 4)) e += board.length === 3 ? 0.18 : 0.09;
        if (h.cat < 4) for (let lo = 1; lo <= 8; lo++) if (((bits >> lo) & 15) === 15 && ((bb >> lo) & 15) !== 15) { e += board.length === 3 ? 0.15 : 0.08; break; }
        if (e > 0.82) e = 0.82;
    }
    return e;
}
// What a player does now: { kind: 'fold' | 'call' (a check when there is nothing to call) | 'raise' (to: the bet
// he makes it) | 'allin' }. Before the flop by the table above and his stack; after it by his chance against the
// players still in and the price the pot offers. The same for every computer player (each a little bolder or
// tighter) and for "play it for me".
export function decide(T, p) {
    const bb = T.bb, toCall = Math.max(0, T.curBet - p.bet), pot = T.pot, r = T.rnd, bold = p.style || 1, stack = p.bet + p.chips;
    let opp = -1; for (const q of T.players) if (!q.folded) opp++;
    const CALL = { kind: 'call' }, FOLD = toCall > 0 ? { kind: 'fold' } : CALL, ALL = { kind: 'allin' };
    const raiseTo = (to) => (T.raises >= 3 ? CALL : to >= stack * 0.6 ? ALL : { kind: 'raise', to: Math.round(to) });
    if (toCall >= p.chips && toCall > 0) {
        // all of his chips to go on: only with a hand
        const s = T.street === 0 ? preflopPoints(p.hole) / 20 + 0.2 : Math.pow(handStrength(p.hole, T.board), Math.min(opp, 3) * 0.7 + 0.3);
        return s >= (T.street === 0 ? (p.chips <= bb * 6 ? 0.5 : 0.62) : Math.max(0.5, toCall / (pot + toCall) + 0.1)) ? CALL : FOLD;
    }
    if (T.street === 0) {
        const s = preflopPoints(p.hole), raised = T.curBet > bb;
        if (p.chips <= bb * 8) {
            // a short stack: all the chips or none
            if (s >= 8 || (s >= 6 && !raised)) return ALL;
            return toCall <= bb * 0.5 && s >= 3 ? CALL : FOLD;
        }
        if (s >= 12) return raiseTo(raised ? T.curBet * 3 : bb * 3 + (pot - bb * 1.5));
        if (s >= 9) {
            if (!raised && r() < 0.7 * bold) return raiseTo(bb * 3);
            return toCall <= bb * 5 || toCall <= p.chips * 0.15 ? CALL : FOLD;
        }
        if (s >= 6) {
            if (!raised && r() < 0.15 * bold) return raiseTo(bb * 2.5);
            return toCall <= bb * 2 ? CALL : FOLD;
        }
        if (s >= 4) return toCall <= bb ? CALL : FOLD;
        return toCall <= bb * 0.5 && s >= 2 ? CALL : FOLD;
    }
    const e = Math.pow(handStrength(p.hole, T.board), Math.min(opp, 3) * 0.7 + 0.3);
    if (!toCall) {
        if (e > 0.62) return raiseTo(p.bet + Math.max(bb, pot * (0.5 + 0.25 * r())));
        if (e < 0.35 && opp === 1 && r() < 0.07 * bold) return raiseTo(p.bet + Math.max(bb, pot * 0.5));      // (now and then, with nothing)
        return CALL;
    }
    const odds = toCall / (pot + toCall);
    if (e > 0.85) return raiseTo(T.curBet + Math.max(T.minRaise, pot + toCall));
    if (toCall >= p.chips * 0.5 && e < 0.62) return FOLD;
    return e >= odds + 0.04 ? CALL : FOLD;
}

// ---------------------------------------------------------------- poker: the tournament
// the blinds, level by level (after the table they double)
const BLINDS = [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000], [750, 1500], [1000, 2000]];
export function blindsAt(level) {
    if (level < BLINDS.length) return BLINDS[level];
    const k = Math.pow(2, Math.min(20, level - BLINDS.length + 1)), b = BLINDS[BLINDS.length - 1];
    return [b[0] * k, b[1] * k];
}
// the prizes of the first three, paid out of the buy-ins: a half, three tenths and a fifth of them all
export function prizes(buyin, players = 6) { const pool = buyin * players, a = Math.round(pool * 0.5), b = Math.round(pool * 0.3); return [a, b, pool - a - b]; }
export const POKER_NAMES = ['Old Marlow', 'Odessa', 'Quill', 'Benno', 'Sabine', 'Tuck', 'Imelda', 'Rook'];
const STREETS = ['Before the flop', 'The flop', 'The turn', 'The river'];

// Texas hold'em, no limit, one table. Seat 0 is the player (auto: played by decide() like the others).
//   state   'idle' (before the first hand), 'wait' (the player is to act), 'showdown' (a hand is over: next() deals),
//           'over' (one player has all the chips: places and prizes are set)
// Every chip is always in a stack or in the pot: chipsInPlay() is players x stack from start to end.
export class Tournament {
    constructor(rnd, o = {}) {
        this.rnd = rnd; this.n = o.players || 6; this.stack = o.stack || 1500; this.buyin = o.buyin || 0; this.every = o.every || 6;
        this.players = [];
        for (let i = 0; i < this.n; i++) this.players.push({ seat: i, name: i ? POKER_NAMES[(i - 1) % POKER_NAMES.length] : 'You', bot: i > 0, chips: this.stack, start: this.stack, hole: [], bet: 0, total: 0, folded: false, allin: false, acted: false, out: false, place: 0, prize: 0, won: 0, rank: null, last: '', style: 0.8 + 0.1 * i });
        this.button = this.n - 1; this.hands = 0; this.level = 0; this.sb = 0; this.bb = 0;
        this.state = 'idle'; this.auto = false; this.board = []; this.deck = []; this.log = [];
        this.street = 0; this.turn = 0; this.curBet = 0; this.minRaise = 0; this.raises = 0;
        this.prizes = prizes(this.buyin, this.n);
    }
    get over() { return this.state === 'over'; }
    get pot() { let s = 0; for (const p of this.players) s += p.total; return s; }
    get alive() { let k = 0; for (const p of this.players) if (!p.out) k++; return k; }
    chipsInPlay() { let s = 0; for (const p of this.players) s += p.chips + p.total; return s; }
    // the next seat after i still in the tournament
    after(i) { for (let k = 1; k <= this.n; k++) { const p = this.players[(i + k) % this.n]; if (!p.out) return p.seat; } return i; }
    say(line) { this.log.push(line); if (this.log.length > 14) this.log.shift(); }
    put(p, amount) { const a = Math.min(amount, p.chips); p.chips -= a; p.bet += a; p.total += a; if (p.chips === 0) p.allin = true; return a; }

    // deal a hand (or go on with the one being played): returns the state
    next() {
        if (this.state === 'idle' || this.state === 'showdown') this.deal();
        else if (this.state === 'wait' && this.auto) this.act(decide(this, this.players[0]));
        return this.state;
    }
    deal() {
        const P = this.players;
        this.level = Math.floor(this.hands / this.every); this.hands++;
        const bl = blindsAt(this.level); this.sb = bl[0]; this.bb = bl[1];
        for (const p of P) { p.hole = []; p.bet = 0; p.total = 0; p.folded = p.out; p.allin = false; p.acted = false; p.start = p.chips; p.won = 0; p.rank = null; p.last = ''; }
        this.button = this.after(this.button);
        const sbSeat = this.alive === 2 ? this.button : this.after(this.button), bbSeat = this.after(sbSeat);
        const d = this.deck = []; for (let c = 0; c < 52; c++) d.push(c);
        for (let i = 51; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)), t = d[i]; d[i] = d[j]; d[j] = t; }
        for (let k = 0; k < 2; k++) for (const p of P) if (!p.out) p.hole.push(d.pop());
        this.board = []; this.street = 0; this.raises = 0; this.log = [];
        this.say(`Hand ${this.hands}: blinds ${this.sb} and ${this.bb}`);
        this.put(P[sbSeat], this.sb); P[sbSeat].last = 'small blind';
        this.put(P[bbSeat], this.bb); P[bbSeat].last = 'big blind';
        this.curBet = this.bb; this.minRaise = this.bb;
        this.turn = this.after(bbSeat);
        this.state = 'hand';
        this.go();
    }
    // the betting round is over: everyone still to speak has matched the bet, or there is nobody left to bet against
    roundDone() {
        let actors = 0, need = false, lone = null, others = 0;
        for (const p of this.players) {
            if (p.folded) continue;
            if (p.allin) { if (p.bet > others) others = p.bet; continue; }
            actors++; lone = p;
            if (!p.acted || p.bet !== this.curBet) need = true;
        }
        return !need || (actors === 1 && lone.bet >= others);
    }
    // the computer players act in turn until the player must, or the hand is over
    go() {
        const P = this.players;
        for (let guard = 0; guard < 500 && this.state === 'hand'; guard++) {
            let inHand = 0; for (const p of P) if (!p.folded) inHand++;
            if (inHand <= 1) { this.showdown(); break; }
            if (this.roundDone()) { this.nextStreet(); continue; }
            const p = P[this.turn];
            if (p.folded || p.allin) { this.turn = (this.turn + 1) % this.n; continue; }
            if (!p.bot && !this.auto) { this.state = 'wait'; break; }
            this.apply(p, decide(this, p));
            this.turn = (this.turn + 1) % this.n;
        }
    }
    // the player's move: { kind: 'fold' | 'call' | 'raise' (to) | 'allin' }
    act(a) {
        if (this.state !== 'wait') return this.state;
        this.state = 'hand';
        this.apply(this.players[0], a || { kind: 'call' });
        this.turn = 1 % this.n;
        this.go();
        return this.state;
    }
    // the least and the most a player may make the bet
    minRaiseTo() { return this.curBet + this.minRaise; }
    apply(p, a) {
        const toCall = Math.max(0, this.curBet - p.bet), all = p.bet + p.chips;
        let kind = a.kind;
        if (kind === 'raise' || kind === 'allin') {
            let to = kind === 'allin' ? all : Math.max(this.minRaiseTo(), Math.round(a.to || 0));
            if (to >= all) to = all;
            if (to <= this.curBet) kind = 'call';      // (all his chips do not reach the bet: a call for less)
            else {
                const inc = to - this.curBet;
                if (inc >= this.minRaise) this.minRaise = inc;
                const first = this.curBet === 0;
                this.curBet = to; this.raises++;
                for (const q of this.players) if (q !== p) q.acted = false;
                this.put(p, to - p.bet);
                p.last = p.allin ? `all in for ${p.bet}` : first ? `bet ${to}` : `raise to ${to}`;
            }
        }
        if (kind === 'fold') { p.folded = true; p.last = 'fold'; }
        else if (kind === 'call') { if (toCall > 0) { this.put(p, toCall); p.last = p.allin ? `all in for ${p.bet}` : `call ${toCall}`; } else p.last = 'check'; }
        p.acted = true;
        this.say(`${p.name}: ${p.last}`);
    }
    nextStreet() {
        for (const p of this.players) { p.bet = 0; p.acted = false; }
        this.curBet = 0; this.minRaise = this.bb; this.raises = 0;
        if (this.street >= 3) { this.showdown(); return; }
        this.street++;
        const k = this.street === 1 ? 3 : 1;
        for (let i = 0; i < k; i++) this.board.push(this.deck.pop());
        this.say(`${STREETS[this.street]}: ${this.board.map(cardName).join(' ')}`);
        this.turn = (this.button + 1) % this.n;
    }
    // The pot is shared out. A player all in for less wins from each opponent no more than he put in himself:
    // the pot is taken in layers, the lowest stake first, each layer to the best hand among those who paid into it.
    showdown() {
        const P = this.players, cont = P.filter((p) => !p.folded);
        if (cont.length > 1) { while (this.board.length < 5) this.board.push(this.deck.pop()); for (const p of cont) p.rank = rankHand(p.hole.concat(this.board)); }
        for (let guard = 0; guard < 16; guard++) {
            let layer = Infinity; const elig = [];
            for (const p of cont) if (p.total > 0) { elig.push(p); if (p.total < layer) layer = p.total; }
            if (!elig.length) break;
            let slice = 0, best = -1;
            for (const p of P) { const t = Math.min(p.total, layer); p.total -= t; slice += t; }
            for (const p of elig) { const s = p.rank ? p.rank.score : 0; if (s > best) best = s; }
            const win = elig.filter((p) => (p.rank ? p.rank.score : 0) === best), share = Math.floor(slice / win.length);
            let odd = slice - share * win.length;
            for (const w of win) { w.won += share + (odd > 0 ? 1 : 0); odd--; }
        }
        for (const p of P) { if (p.total > 0) { p.won += p.total; p.total = 0; } p.bet = 0; }      // (nothing is ever left on the table)
        for (const p of P) if (p.won > 0) {
            p.chips += p.won;
            const gain = p.chips - p.start;
            if (gain > 0) this.say(`${p.name} ${p.name === 'You' ? 'win' : 'wins'} ${gain}${p.rank ? ` with ${p.rank.name}` : ''}`);
        }
        // who is out: the fewer chips he began the hand with, the lower his place
        const bust = P.filter((p) => !p.out && p.chips === 0).sort((a, b) => a.start - b.start || b.seat - a.seat);
        let alive = this.alive;
        for (const p of bust) { p.place = alive--; p.out = true; p.prize = this.prizes[p.place - 1] || 0; this.say(`${p.name} ${p.name === 'You' ? 'are' : 'is'} out in place ${p.place}`); }
        if (alive <= 1) { for (const p of P) if (!p.out) { p.place = 1; p.prize = this.prizes[0] || 0; } this.state = 'over'; }
        else this.state = 'showdown';
    }
    // the rest of the tournament, the player's seat played like the others
    playToEnd(maxHands = 4000) {
        this.auto = true;
        for (let guard = 0; guard < maxHands * 40 && this.state !== 'over'; guard++) { if (this.hands > maxHands && this.state === 'showdown') { this.byChips(); break; } this.next(); }
        return this.places();
    }
    // (a tournament that would not end: the places by the chips as they stand)
    byChips() {
        const left = this.players.filter((p) => !p.out).sort((a, b) => b.chips - a.chips || a.seat - b.seat);
        left.forEach((p, i) => { p.place = i + 1; p.prize = this.prizes[i] || 0; });
        this.state = 'over';
    }
    places() { return this.players.filter((p) => p.place > 0).sort((a, b) => a.place - b.place).map((p) => ({ seat: p.seat, name: p.name, place: p.place, prize: p.prize, chips: p.chips })); }
}
