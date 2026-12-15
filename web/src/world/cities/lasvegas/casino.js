// Las Vegas (round 21): the casino games. Slot machines, roulette and blackjack on the casino floors of
// the city's landmarks (defs.js casinoFloor: each machine and table is a "spot"), played for the game's
// own money only: nothing here knows of real money, and nothing leaves the game.
//
//   walk up to a machine or a table on foot: "E: play ..." ; the game opens in the game's own panel
//   (game/panel.js); Esc or Close leaves the table.
//   game.casino            this object (the tests use it)
//   game.casino.rules      the pure rules, no drawing: spinSlots(rnd), spinRoulette(rnd), roulettePays(bet, n),
//                          a blackjack hand as a small state machine. `rnd` is any function giving 0..1.
// The odds are those of real tables and a little kinder than real machines: slots pay back about 94 % in
// the long run, roulette 94.7 % (two zeros), blackjack about 99 % played well.

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- the rules
const SYMBOLS = [
    { id: 'seven', ch: '7', color: '#ff3838', w: 1 }, { id: 'bar', ch: 'BAR', color: '#f4f4f4', w: 2 }, { id: 'bell', ch: '\u{1F514}', color: '#ffd24a', w: 3 },
    { id: 'star', ch: '★', color: '#60d0ff', w: 4 }, { id: 'cherry', ch: '\u{1F352}', color: '#ff5a8a', w: 5 }, { id: 'lemon', ch: '\u{1F34B}', color: '#f0e050', w: 6 },
];
const SYM_TOTAL = SYMBOLS.reduce((a, s) => a + s.w, 0);
const THREE_PAYS = { seven: 100, bar: 40, bell: 20, star: 12, cherry: 8, lemon: 5 }, TWO_PAYS = { seven: 10, bar: 4, bell: 2, cherry: 2 };
const reel = (rnd) => { let r = rnd() * SYM_TOTAL; for (const s of SYMBOLS) { r -= s.w; if (r < 0) return s; } return SYMBOLS[SYMBOLS.length - 1]; };
// three reels; pays: how many times the stake comes back (0: lost)
export function spinSlots(rnd) {
    const r = [reel(rnd), reel(rnd), reel(rnd)], ids = r.map((s) => s.id);
    let pays = 0, why = '';
    if (ids[0] === ids[1] && ids[1] === ids[2]) { pays = THREE_PAYS[ids[0]]; why = `three ${ids[0]}s`; }
    else for (const id of Object.keys(TWO_PAYS)) if (ids.filter((x) => x === id).length === 2) { pays = TWO_PAYS[id]; why = `two ${id === 'cherry' ? 'cherries' : id + 's'}`; }
    return { reels: r, pays, why };
}
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
// the pocket the ball lands in: 0..36, and 37 for the double zero
export const spinRoulette = (rnd) => Math.min(37, Math.floor(rnd() * 38));
export const pocketName = (n) => (n === 37 ? '00' : String(n));
export const pocketColor = (n) => (n === 0 || n === 37 ? 'green' : REDS.has(n) ? 'red' : 'black');
// what a bet brings back for each unit staked, the stake included (0: lost). bet: 'red', 'black', 'odd', 'even',
// 'low' (1-18), 'high' (19-36), 'd1' 'd2' 'd3' (the dozens), or 'n<number>' (n37: the double zero)
export function roulettePays(bet, n) {
    const zero = n === 0 || n === 37;
    if (bet[0] === 'n') return +bet.slice(1) === n ? 36 : 0;
    if (zero) return 0;
    switch (bet) {
        case 'red': return REDS.has(n) ? 2 : 0; case 'black': return REDS.has(n) ? 0 : 2;
        case 'odd': return n % 2 ? 2 : 0; case 'even': return n % 2 ? 0 : 2;
        case 'low': return n <= 18 ? 2 : 0; case 'high': return n >= 19 ? 2 : 0;
        case 'd1': return n <= 12 ? 3 : 0; case 'd2': return n > 12 && n <= 24 ? 3 : 0; case 'd3': return n > 24 ? 3 : 0;
    }
    return 0;
}
const BET_NAMES = { red: 'Red', black: 'Black', odd: 'Odd', even: 'Even', low: '1 to 18', high: '19 to 36', d1: '1st dozen', d2: '2nd dozen', d3: '3rd dozen' };
// blackjack
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['♠', '♥', '♦', '♣'];
export function handValue(cards) {
    let v = 0, aces = 0;
    for (const c of cards) { const r = c % 13; if (r === 0) { aces++; v += 11; } else v += r >= 9 ? 10 : r + 1; }
    while (v > 21 && aces) { v -= 10; aces--; }
    return { v, soft: aces > 0 };
}
const cardName = (c) => RANKS[c % 13] + SUITS[Math.floor(c / 13) % 4];
export class Blackjack {
    constructor(rnd, decks = 6) { this.rnd = rnd; this.decks = decks; this.shoe = []; this.state = 'bet'; }
    draw() {
        if (this.shoe.length < 52) { this.shoe = []; for (let d = 0; d < this.decks; d++) for (let c = 0; c < 52; c++) this.shoe.push(c); for (let i = this.shoe.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.shoe[i], this.shoe[j]] = [this.shoe[j], this.shoe[i]]; } }
        return this.shoe.pop();
    }
    // deal: returns the state ('play', or 'done' when someone has a natural)
    deal(bet) {
        this.bet = bet; this.player = [this.draw(), this.draw()]; this.dealer = [this.draw(), this.draw()]; this.doubled = false; this.pays = 0; this.result = '';
        const p = handValue(this.player).v === 21, d = handValue(this.dealer).v === 21;
        if (p || d) { this.state = 'done'; this.pays = p && d ? 1 : p ? 2.5 : 0; this.result = p && d ? 'Both have blackjack' : p ? 'Blackjack! It pays three to two' : 'The dealer has blackjack'; }
        else this.state = 'play';
        return this.state;
    }
    hit() { if (this.state !== 'play') return; this.player.push(this.draw()); if (handValue(this.player).v > 21) { this.state = 'done'; this.pays = 0; this.result = 'Bust'; } else if (handValue(this.player).v === 21) this.stand(); }
    double() { if (this.state !== 'play' || this.player.length !== 2) return false; this.doubled = true; this.player.push(this.draw()); if (handValue(this.player).v > 21) { this.state = 'done'; this.pays = 0; this.result = 'Bust'; } else this.stand(); return true; }
    stand() {
        if (this.state !== 'play') return;
        while (handValue(this.dealer).v < 17) this.dealer.push(this.draw());      // (the dealer stands on every 17)
        const p = handValue(this.player).v, d = handValue(this.dealer).v;
        this.state = 'done';
        if (d > 21) { this.pays = 2; this.result = 'The dealer busts: you win'; } else if (p > d) { this.pays = 2; this.result = 'You win'; } else if (p === d) { this.pays = 1; this.result = 'A push'; } else { this.pays = 0; this.result = 'The dealer wins'; }
    }
    // the stake on the table (doubled or not) and what comes back
    get staked() { return this.bet * (this.doubled ? 2 : 1); }
    get back() { return this.staked * this.pays; }
}
export const rules = { SYMBOLS, spinSlots, spinRoulette, roulettePays, pocketName, pocketColor, handValue, Blackjack };

// ---------------------------------------------------------------- the tables in the world
// (round 31: 2026 dollars) stakes as a Las Vegas floor has them in 2026: slots $1 to $5 a spin (up to $100 in the
// high-limit row), table minimums $25 for roulette and blackjack; the odds (what comes back) are unchanged
const STAKES = { slots: [1, 5, 25, 100], roulette: [25, 100, 500, 2000], blackjack: [25, 100, 500, 2500] };
const LABEL = { slots: 'the slot machine', roulette: 'roulette', blackjack: 'blackjack' };
const css = 'display:inline-block;min-width:3.2rem;text-align:center;padding:0.5rem 0.4rem;margin:0.15rem;border-radius:0.5rem;font-size:1.9rem;font-weight:800;background:#11132c;border:2px solid #ffc837;';

export class Casino {
    constructor(game, sites) {
        this.game = game;
        this.rnd = Math.random;
        this.rules = rules;
        this.spots = [];
        for (const s of sites) for (const p of s.spots || []) this.spots.push({ ...p, site: s.id });
        this.floors = this.spots.filter((p) => p.kind === 'casino');
        this.tables = this.spots.filter((p) => p.kind !== 'casino');
        this.near = null; this.t = 0;
        this.stake = { slots: 5, roulette: 25, blackjack: 25 };
        this.stats = { played: 0, staked: 0, won: 0 };
        this.bj = null; this.last = null; this.rbet = 'red';
    }
    // (every frame while playing; the search for the nearest table five times a second)
    update(dt) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot' || !this.tables.length) { this.near = null; return; }
        this.t -= dt;
        if (this.t <= 0) {
            this.t = 0.2;
            const P = g.playerPos(); let best = null, bd = 2.2 * 2.2;
            for (let k = 0; k < this.tables.length; k++) { const p = this.tables[k], dx = p.x - P.x, dz = p.z - P.z, d = dx * dx + dz * dz; if (d < bd && Math.abs(P.y - p.y) < 3) { bd = d; best = p; } }
            this.near = best;
        }
        if (this.near) {
            g.ui.hint(`E: play ${LABEL[this.near.kind]}`);
            if (g.input.consume('start')) this.open(this.near.kind);
        }
    }
    money(d) { const g = this.game; g.money = Math.max(0, g.money + d); if (g.ui && g.ui.setMoney) g.ui.setMoney(g.money); }
    canStake(n) { return n > 0 && n <= this.game.money; }
    // take a stake, give back what the game pays; counts for the report on the panel
    settle(staked, back) { this.stats.played++; this.stats.staked += staked; this.stats.won += back; this.money(back - staked); const g = this.game; if (g.audio) { if (back > staked && g.audio.cash) g.audio.cash(); else if (back < staked && g.audio.beep) g.audio.beep(1); } }

    // ---- the games as single calls (the panel's buttons and the tests both go through these)
    playSlots(stake = this.stake.slots) {
        if (!this.canStake(stake)) return null;
        const r = spinSlots(this.rnd), back = stake * r.pays;
        this.settle(stake, back);
        return (this.last = { game: 'slots', stake, back, ...r });
    }
    playRoulette(bet = this.rbet, stake = this.stake.roulette) {
        if (!this.canStake(stake)) return null;
        const n = spinRoulette(this.rnd), back = stake * roulettePays(bet, n);
        this.settle(stake, back);
        return (this.last = { game: 'roulette', stake, back, bet, n, name: pocketName(n), color: pocketColor(n) });
    }
    bjDeal(stake = this.stake.blackjack) {
        if (!this.canStake(stake)) return null;
        if (!this.bj) this.bj = new Blackjack(this.rnd);
        this.bj.rnd = this.rnd;
        this.bj.deal(stake);
        if (this.bj.state === 'done') this.bjEnd();
        return this.bj;
    }
    bjHit() { if (this.bj && this.bj.state === 'play') { this.bj.hit(); if (this.bj.state === 'done') this.bjEnd(); } return this.bj; }
    bjStand() { if (this.bj && this.bj.state === 'play') { this.bj.stand(); this.bjEnd(); } return this.bj; }
    bjDouble() { if (this.bj && this.bj.state === 'play' && this.bj.player.length === 2 && this.canStake(this.bj.bet * 2)) { this.bj.double(); this.bjEnd(); } return this.bj; }
    bjEnd() { const b = this.bj; this.settle(b.staked, b.back); this.last = { game: 'blackjack', stake: b.staked, back: b.back, result: b.result }; }

    // ---- the panel
    open(kind) {
        const g = this.game;
        if (kind === 'blackjack' && this.bj && this.bj.state === 'play') { /* the hand goes on */ } else if (kind === 'blackjack') this.bj = null;
        this.last = null;
        return g.panel.open({
            title: kind === 'slots' ? 'Slot machine' : kind === 'roulette' ? 'Roulette' : 'Blackjack', wide: kind !== 'slots',
            render: () => this.render(kind),
            act: (d) => this.act(kind, d),
            // (a hand left half played is stood on: the stake is on the table)
            onClose: () => { if (this.bj && this.bj.state === 'play') this.bjStand(); },
        });
    }
    act(kind, d) {
        const v = d.v;
        if (d.do === 'stake') { this.stake[kind] = +v; return; }
        if (d.do === 'spin') { if (!this.playSlots()) this.broke(); return; }
        if (d.do === 'bet') { this.rbet = v; return; }
        if (d.do === 'roll') { if (!this.playRoulette()) this.broke(); return; }
        if (d.do === 'deal') { if (!this.bjDeal()) this.broke(); return; }
        if (d.do === 'hit') this.bjHit(); else if (d.do === 'stand') this.bjStand(); else if (d.do === 'double') this.bjDouble();
    }
    broke() { this.last = { game: 'none', note: 'You do not have that much: pick a smaller stake.' }; }
    stakes(kind) {
        const m = this.game.money;
        return `<div style="margin:0.5rem 0">Stake: ${STAKES[kind].map((s) => `<button data-do="stake" data-v="${s}" class="${this.stake[kind] === s ? 'on' : ''} ${s > m ? 'cant' : ''}">${fmt(s)}</button>`).join(' ')}</div>`;
    }
    outcome() {
        const L = this.last; if (!L) return '<div class="small" style="opacity:0.75;margin-top:0.6rem">In-game money only.</div>';
        if (L.note) return `<div style="margin-top:0.6rem;color:#ffc837">${L.note}</div>`;
        const d = L.back - L.stake;
        return `<div style="margin-top:0.6rem;font-weight:700;color:${d > 0 ? '#6fe08a' : d < 0 ? '#ff7a7a' : '#fff'}">${d > 0 ? `You win ${fmt(d)}` : d < 0 ? `You lose ${fmt(-d)}` : 'Your stake comes back'}${L.why ? ` (${L.why})` : ''}${L.result ? `: ${L.result}` : ''}</div>`;
    }
    render(kind) {
        if (kind === 'slots') {
            const L = this.last && this.last.game === 'slots' ? this.last : null;
            const cells = (L ? L.reels : [SYMBOLS[0], SYMBOLS[0], SYMBOLS[0]]).map((s) => `<span style="${css}color:${s.color}">${s.ch}</span>`).join('');
            return `<div style="text-align:center"><div>${cells}</div>${this.stakes('slots')}<button data-do="spin" class="on" style="font-size:1.1rem;padding:0.5rem 1.6rem">Spin</button>${this.outcome()}
                <div class="small" style="opacity:0.7;margin-top:0.7rem">Three 7s pay 100 to 1, three BARs 40, bells 20, stars 12, cherries 8, lemons 5. Two 7s pay 10, two BARs 4, two bells or two cherries 2.</div></div>`;
        }
        if (kind === 'roulette') {
            const L = this.last && this.last.game === 'roulette' ? this.last : null;
            const col = { red: '#c8202c', black: '#1a1a1e', green: '#1c8a3c' };
            const b = (id, label, bg) => `<button data-do="bet" data-v="${id}" class="${this.rbet === id ? 'on' : ''}" style="${bg ? `background:${bg};` : ''}min-width:2.3rem;margin:0.1rem;padding:0.3rem 0.4rem">${label}</button>`;
            let grid = b('n0', '0', col.green) + b('n37', '00', col.green) + '<br>';
            for (let n = 1; n <= 36; n++) { grid += b('n' + n, n, col[pocketColor(n)]); if (n % 12 === 0) grid += '<br>'; }
            const outs = Object.keys(BET_NAMES).map((id) => b(id, BET_NAMES[id], id === 'red' ? col.red : id === 'black' ? col.black : '')).join('');
            const ball = L ? `<span style="${css}background:${col[L.color]};color:#fff">${L.name}</span>` : `<span style="${css}color:#888">?</span>`;
            return `<div style="text-align:center"><div>${ball}</div><div style="margin:0.4rem 0">${outs}</div><div>${grid}</div>
                <div class="small" style="margin-top:0.3rem">Your bet: <b>${this.rbet[0] === 'n' ? 'number ' + pocketName(+this.rbet.slice(1)) : BET_NAMES[this.rbet]}</b></div>${this.stakes('roulette')}
                <button data-do="roll" class="on" style="font-size:1.1rem;padding:0.5rem 1.6rem">Spin the wheel</button>${this.outcome()}
                <div class="small" style="opacity:0.7;margin-top:0.7rem">Red, black, odd, even, 1 to 18 and 19 to 36 pay 1 to 1; a dozen 2 to 1; a single number 35 to 1. The two zeros lose every outside bet.</div></div>`;
        }
        const B = this.bj, hand = (cards, hide) => cards.map((c, i) => `<span style="${css}font-size:1.3rem;background:#f4f4f0;color:${Math.floor(c / 13) % 4 === 1 || Math.floor(c / 13) % 4 === 2 ? '#c8202c' : '#16161a'};border-color:#888">${hide && i === 1 ? '?' : cardName(c)}</span>`).join('');
        if (!B || B.state === 'bet') return `<div style="text-align:center"><div class="small">Six decks. The dealer stands on 17. Blackjack pays three to two. You may double on your first two cards.</div>${this.stakes('blackjack')}<button data-do="deal" class="on" style="font-size:1.1rem;padding:0.5rem 1.6rem">Deal</button>${this.outcome()}</div>`;
        const playing = B.state === 'play', pv = handValue(B.player), dv = handValue(B.dealer);
        return `<div style="text-align:center"><div class="small">Dealer${playing ? '' : `: ${dv.v}`}</div><div>${hand(B.dealer, playing)}</div>
            <div class="small" style="margin-top:0.6rem">You: ${pv.v}${pv.soft && pv.v < 21 ? ' (soft)' : ''} &middot; stake ${fmt(B.staked)}</div><div>${hand(B.player, false)}</div>
            <div style="margin-top:0.7rem">${playing ? `<button data-do="hit" class="on">Hit</button> <button data-do="stand" class="on">Stand</button> ${B.player.length === 2 ? `<button data-do="double" class="${this.canStake(B.bet * 2) ? '' : 'cant'}">Double</button>` : ''}` : `${this.stakes('blackjack')}<button data-do="deal" class="on" style="font-size:1.1rem;padding:0.5rem 1.6rem">Deal again</button>`}</div>${playing ? '' : this.outcome()}</div>`;
    }
}
