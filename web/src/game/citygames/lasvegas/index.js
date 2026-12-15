// The city's own activities (round 22): see ../index.js for the shape of an activity.
//   lv_craps        the craps table                      (on a casino floor)
//   lv_book         the sports book                      (on the other casino floor)
//   lv_poker        a hold'em tournament against five    (a casino floor)
//   lv_highroller   the High-Roller Room: opens with winnings at the city's tables (the other floor)
//   lv_desert       Dry Lake Dash: a race by car through gates in the open desert (./desert.js)
// The table games are in ./games.js (their rules in ./rules.js). An activity at a table opens its panel and is
// over when the player leaves the table; its result is what he won or lost there. The money has already moved
// at the table, so the activity itself pays nothing. In-game money only.
import { installGames } from './games.js';
import { desertDash } from './desert.js';

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');

// an activity round a table: o = { id, name, blurb, color, floor, slot, table, marks, locked, auto(table) }
function atTable(G, o) {
    return {
        id: o.id, name: o.name, blurb: o.blurb, kind: 'foot', color: o.color, r: 1.6, unit: '$', locked: o.locked,
        at: () => G.spot(o.floor, o.slot),
        start(run, CG) {
            const s = run.s = { from: G.wins.session, left: false };
            if (!o.table.open(() => { s.left = true; })) { CG.game.ui.message('The table is not free just now', 3); return false; }
            return true;
        },
        // (while the panel is open the game's activities stand still: this runs again once the player has left)
        update(run, dt, CG) {
            const s = run.s;
            if (!s.left) { run.note = 'At the table'; return undefined; }
            const net = Math.round(G.wins.session - s.from);
            run.result = { score: net, unit: '$', low: false, pay: 0, medal: CG.medal(net, o.marks, false), text: net > 0 ? `you leave the table ${fmt(net)} up` : net < 0 ? `you leave the table ${fmt(-net)} down` : 'you leave the table even' };
            return 'done';
        },
        end() { o.table.close(); },
        // (the tests: a few rounds through the methods the panel's buttons call, then away from the table)
        auto(run) { if (!run.s.left) { try { o.auto(o.table); } finally { o.table.close(); run.s.left = true; } } },
    };
}

export default function install(CG, game) {
    const G = installGames(CG, game);
    if (G) {
        CG.lv = G;
        CG.add(atTable(G, {
            id: 'lv_craps', name: 'Craps', blurb: 'The dice table: the pass line, the field, any seven', color: 0xff5a5a, floor: 0, slot: 0, table: G.craps, marks: [2000, 500, 1],
            auto(t) {
                // a pass-line bet rolled to its end, twice; then the one-roll bets
                for (let k = 0; k < 2; k++) { if (!t.bet('pass', 50)) break; for (let i = 0; i < 200 && t.t.bets.pass; i++) t.roll(); }
                if (t.bet('field', 10)) t.roll();
                if (t.bet('seven', 10)) t.roll();
                if (t.bet('dont', 50)) for (let i = 0; i < 200 && t.t.bets.dont; i++) t.roll();
            },
        }));
        CG.add(atTable(G, {
            id: 'lv_book', name: 'The Sports Book', blurb: 'Back a side in the fixtures of the Sagebrush League', color: 0x5ad08a, floor: 1, slot: 0, table: G.book, marks: [5000, 1000, 1],
            auto(t) {
                // a ticket on each of the first three fixtures still to be played, each played at once
                t.refresh();
                let n = 0;
                for (const fx of t.board) { if (fx.result || n >= 3) continue; if (t.stakeOn(fx.i, n % 2 ? 'away' : 'home', 50)) t.playNow(fx.i); n++; }
            },
        }));
        CG.add(atTable(G, {
            id: 'lv_poker', name: "Hold'em Tournament", blurb: 'Six players, one table, prizes for the first three', color: 0x5aa0ff, floor: 0, slot: 1, table: G.poker, marks: [800, 320, 80],      // (round 31: 1st, 2nd and 3rd from the $400 buy-in)
            auto(t) {
                // a seat (the smallest buy-in if that is all the money allows), a few moves by hand, the rest played out
                if (!t.sit(400) && !t.sit(150)) return;
                for (let i = 0; i < 6 && !t.paid; i++) { const T = t.T; if (T.state === 'wait') { const a = t.hint(); t.move(a.kind, a.to); } else t.deal(); }
                t.finish();
            },
        }));
        CG.add(atTable(G, {
            id: 'lv_highroller', name: 'The High-Roller Room', blurb: 'Blackjack for $5,000 to $50,000 a hand', color: 0xffc837, floor: 1, slot: 1, table: G.high, marks: [50000, 15000, 1],
            locked: () => G.wins.locked(),
            auto(t) {
                // three hands at the room's lowest stake: draw to 17, double on ten and eleven
                const hv = G.casino.rules.handValue;
                for (let k = 0; k < 3; k++) {
                    const b = t.deal(5000); if (!b) break;
                    for (let i = 0; i < 12 && b.state === 'play'; i++) { const v = hv(b.player).v; if (b.player.length === 2 && (v === 10 || v === 11) && G.casino.canStake(b.bet * 2)) t.double(); else if (v < 17) t.hit(); else t.stand(); }
                }
            },
        }));
    }
    CG.add(desertDash(CG, game));
}
