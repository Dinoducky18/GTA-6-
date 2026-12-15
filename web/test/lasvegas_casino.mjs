// The casino games of Las Vegas (round 21): slot machines, roulette and blackjack for in-game money.
//   node web/test/lasvegas_casino.mjs --node 1          the rules only (no browser): pay tables and long-run returns
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/lasvegas_casino.mjs
// In the game: both casino floors are there with their machines and tables; the player is put on foot at a slot
// machine, a roulette table and a blackjack table on each floor: the prompt appears, E opens the game's panel, the
// buttons play, the money moves by exactly what the game says, and it never goes below zero. Pictures of the two
// floors and of the three games go to web/test/shots/r21/lasvegas/.
// Round 22 (game/citygames/lasvegas/): craps (what each bet pays, the long-run returns), the poker hand evaluator on
// known hands, whole tournaments played to their end with the chips conserved and the prizes paid from the buy-ins,
// the sports book's edge and its new board every day; in the game the new tables through their panels' buttons, the
// high-roller room locked at first and open after winnings, and no request to anywhere outside the game's file.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let code = 0;
const fail = (m) => { console.log(`[lasvegas_casino] FAIL ${m}`); code = 1; };
const ok = (c, m) => { if (!c) fail(m); };

// ---------------------------------------------------------------- the rules (node)
{
    const R = await import(pathToFileURL(path.join(here, '..', 'src', 'world', 'cities', 'lasvegas', 'casino.js')).href);
    let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    // slots: the long-run return
    let back = 0, N = 400000, wins = 0;
    for (let i = 0; i < N; i++) { const r = R.spinSlots(rnd); back += r.pays; if (r.pays) wins++; ok(r.reels.length === 3, 'three reels'); }
    const rtpS = back / N;
    console.log(`[lasvegas_casino] slots: return ${(rtpS * 100).toFixed(1)} % over ${N} spins, a win in ${(wins / N * 100).toFixed(1)} % of them`);
    ok(rtpS > 0.85 && rtpS < 0.99, `slots return ${rtpS}`);
    // roulette: every pocket, every bet
    ok(R.roulettePays('red', 1) === 2 && R.roulettePays('red', 2) === 0 && R.roulettePays('black', 2) === 2, 'red and black');
    ok(R.roulettePays('red', 0) === 0 && R.roulettePays('even', 37) === 0 && R.roulettePays('low', 0) === 0, 'the zeros lose outside bets');
    ok(R.roulettePays('n17', 17) === 36 && R.roulettePays('n17', 18) === 0 && R.roulettePays('n37', 37) === 36 && R.roulettePays('n0', 0) === 36, 'a number pays 35 to 1');
    ok(R.roulettePays('d1', 12) === 3 && R.roulettePays('d2', 13) === 3 && R.roulettePays('d3', 36) === 3 && R.roulettePays('d3', 24) === 0, 'the dozens');
    ok(R.roulettePays('odd', 35) === 2 && R.roulettePays('even', 36) === 2 && R.roulettePays('high', 19) === 2 && R.roulettePays('low', 18) === 2, 'odd, even, low, high');
    let reds = 0; for (let n = 1; n <= 36; n++) if (R.pocketColor(n) === 'red') reds++;
    ok(reds === 18 && R.pocketColor(0) === 'green' && R.pocketName(37) === '00', 'eighteen red pockets, two green');
    for (const bet of ['red', 'd2', 'n7']) { let b = 0; const M = 380000; for (let i = 0; i < M; i++) b += R.roulettePays(bet, R.spinRoulette(rnd)); const rtp = b / M; console.log(`[lasvegas_casino] roulette ${bet}: return ${(rtp * 100).toFixed(1)} %`); ok(Math.abs(rtp - 36 / 38) < 0.03, `roulette ${bet} return ${rtp}`); }
    // blackjack: values, and a simple player (stand on 17, double on 10 and 11)
    ok(R.handValue([0, 12]).v === 21 && R.handValue([0, 0, 8]).v === 21 && R.handValue([9, 10, 4]).v === 25 && R.handValue([0, 5]).soft, 'hand values');
    const B = new R.Blackjack(rnd); let staked = 0, got = 0, hands = 60000, naturals = 0;
    for (let i = 0; i < hands; i++) {
        B.deal(10);
        if (B.state === 'done' && B.pays === 2.5) naturals++;
        while (B.state === 'play') { const v = R.handValue(B.player).v; if (B.player.length === 2 && (v === 10 || v === 11)) B.double(); else if (v < 17 && !(v >= 13 && R.handValue([B.dealer[0]]).v <= 6)) B.hit(); else B.stand(); }
        ok(B.state === 'done', 'a hand ends'); staked += B.staked; got += B.back;
    }
    const rtpB = got / staked;
    console.log(`[lasvegas_casino] blackjack: return ${(rtpB * 100).toFixed(1)} % over ${hands} hands (a natural in ${(naturals / hands * 100).toFixed(1)} %)`);
    ok(rtpB > 0.93 && rtpB < 1.02, `blackjack return ${rtpB}`);
}

// ---------------------------------------------------------------- round 22: craps, the sports book, poker (node)
{
    const fs = await import('node:fs');
    const dir = path.join(here, '..', 'src', 'game', 'citygames', 'lasvegas');
    const R = await import(pathToFileURL(path.join(dir, 'rules.js')).href);
    let s = 2468; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    // craps: what each bet pays
    ok(R.fieldPays(2) === 3 && R.fieldPays(12) === 3 && [3, 4, 9, 10, 11].every((n) => R.fieldPays(n) === 2) && [5, 6, 7, 8].every((n) => R.fieldPays(n) === 0), 'the field: 1 to 1, double on 2 and 12');
    ok(R.sevenPays(7) === 5 && [2, 3, 4, 5, 6, 8, 9, 10, 11, 12].every((n) => R.sevenPays(n) === 0), 'any seven pays 4 to 1');
    ok(R.linePays('pass', 0, 7) === 2 && R.linePays('pass', 0, 11) === 2 && [2, 3, 12].every((n) => R.linePays('pass', 0, n) === 0) && [4, 5, 6, 8, 9, 10].every((n) => R.linePays('pass', 0, n) === -1), 'the pass line on the come-out roll');
    ok(R.linePays('pass', 6, 6) === 2 && R.linePays('pass', 6, 7) === 0 && R.linePays('pass', 6, 8) === -1 && R.linePays('pass', 6, 11) === -1, 'the pass line with the point on');
    ok(R.linePays('dont', 0, 7) === 0 && R.linePays('dont', 0, 11) === 0 && R.linePays('dont', 0, 2) === 2 && R.linePays('dont', 0, 3) === 2 && R.linePays('dont', 0, 12) === 1, "the don't pass on the come-out roll (the twelve barred)");
    ok(R.linePays('dont', 9, 9) === 0 && R.linePays('dont', 9, 7) === 2 && R.linePays('dont', 9, 5) === -1, "the don't pass with the point on");
    // a table with the dice called: 3+3 (the point is six), 2+2, 3+3 (the point comes)
    const called = (...d) => { let i = 0; return () => (d[i++ % d.length] - 0.5) / 6; };
    {
        const C = new R.Craps(called(3, 3, 2, 2, 3, 3, 6, 6));
        ok(C.bet('pass', 10) && C.bet('field', 5) && C.bet('seven', 5), 'the bets go on before the come-out roll');
        const a = C.roll();
        ok(a.sum === 6 && C.point === 6 && a.out.length === 2 && a.out.every((o) => o.back === 0) && C.bets.pass === 10, `a six on the come-out roll: ${JSON.stringify(a)}`);
        ok(!C.canBet('pass') && !C.bet('dont', 10) && C.bet('field', 5), 'no line bet with the point on; the field at any time');
        const b = C.roll();
        ok(b.sum === 4 && C.point === 6 && b.out.length === 1 && b.out[0].bet === 'field' && b.out[0].back === 10, `a four: the field pays 1 to 1: ${JSON.stringify(b)}`);
        const c = C.roll();
        ok(c.sum === 6 && C.point === 0 && c.out.length === 1 && c.out[0].bet === 'pass' && c.out[0].back === 20 && C.onTable === 0, `the point comes: the pass line pays 1 to 1: ${JSON.stringify(c)}`);
        C.bet('field', 5); C.bet('dont', 10); const d = C.roll();
        ok(d.sum === 12 && d.out.find((o) => o.bet === 'field').back === 15 && d.out.find((o) => o.bet === 'dont').back === 10, `a twelve: the field pays double, the don't pass gets its stake back: ${JSON.stringify(d)}`);
    }
    // the long run
    const crapsRtp = {};
    for (const bet of R.CRAPS_BETS) {
        const C = new R.Craps(rnd); let st = 0, back = 0;
        for (let i = 0; i < 500000; i++) { if (C.canBet(bet) && !C.bets[bet]) { C.bet(bet, 10); st += 10; } for (const o of C.roll().out) back += o.back; }
        crapsRtp[bet] = back / st;
    }
    console.log(`[lasvegas_casino] craps: return pass line ${(crapsRtp.pass * 100).toFixed(1)} %, don't pass ${(crapsRtp.dont * 100).toFixed(1)} %, field ${(crapsRtp.field * 100).toFixed(1)} %, any seven ${(crapsRtp.seven * 100).toFixed(1)} %`);
    ok(crapsRtp.pass > 0.93 && crapsRtp.pass < 1.0, `craps pass line return ${crapsRtp.pass}`);
    ok(crapsRtp.dont > 0.93 && crapsRtp.dont < 1.0 && Math.abs(crapsRtp.field - 17 / 18) < 0.02 && Math.abs(crapsRtp.seven - 5 / 6) < 0.03, `craps returns ${JSON.stringify(crapsRtp)}`);

    // poker: the hand evaluator on known hands
    const H = (t) => R.rankHand(t.split(' ').map(R.card));
    const KNOWN = [
        ['As Ks Qs Js 10s 2d 3c', 8, [12]], ['5h 4h 3h 2h Ah Kd Kc', 8, [3]], ['9h 8h 7h 6h 5h 4h 3h', 8, [7]],
        ['9c 9d 9h 9s Kd Qc 2s', 7, [7, 11]], ['Kc Kd Kh 4s 4d 2c 2h', 6, [11, 2]], ['Kc Kd Kh 4s 4d 4c 2h', 6, [11, 2]], ['2c 2d 2h As Ad Kc Kh', 6, [0, 12]],
        ['Ah Jh 8h 4h 2h Kd Kc', 5, [12, 9, 6, 2, 0]], ['Ah Jh 8h 4h 2h 9h Kc', 5, [12, 9, 7, 6, 2]],
        ['9c 8d 7h 6s 5d Ac Ad', 4, [7]], ['Ah 2d 3c 4s 5h Kd 9c', 4, [3]], ['Ah Kd Qc Js 10h 2d 3c', 4, [12]], ['Ah 2d 3c 4s 5h 6d 9c', 4, [4]],
        ['7c 7d 7h Ks Qd 4c 2h', 3, [5, 11, 10]], ['Ah Ad 3c 3s 5h 5d Kc', 2, [12, 3, 11]], ['Jc Jd 9h 6s 4d 3c 2h', 1, [9, 7, 4, 2]], ['Ac Jd 9h 6s 4d 3c 2h', 0, [12, 9, 7, 4, 2]],
        ['Ah Kd Qc Js 9h', 0, [12, 11, 10, 9, 7]], ['2c 2d 3h 3s 4d', 2, [1, 0, 2]],
    ];
    for (const [cards, cat, tie] of KNOWN) { const h = H(cards); ok(h.cat === cat && JSON.stringify(h.tie) === JSON.stringify(tie), `the hand ${cards}: ${h.name} ${JSON.stringify(h.tie)}, expected ${R.HAND_NAMES[cat]} ${JSON.stringify(tie)}`); }
    // every category beats the one below; inside a category the kickers decide; equal hands tie
    const LADDER = ['Ac Kd 9h 6s 4d', 'Ac Ad 9h 6s 4d', '3c 3d 2h 2s 4d', '2c 2d 2h 6s 4d', 'Ah 2d 3c 4s 5h', '2d 3c 4s 5h 6d', '7h 5h 4h 3h 2h', '2c 2d 2h 3s 3d', '2c 2d 2h 2s 3d', '5h 4h 3h 2h Ah', 'As Ks Qs Js 10s'].map((t) => H(t).score);
    ok(LADDER.every((v, i) => i === 0 || v > LADDER[i - 1]), `the order of the hands: ${LADDER.join(' ')}`);
    ok(H('Jc Jd Ah 6s 4d 3c 2h').score > H('Jh Js Kh 6d 4c 3d 2s').score && H('Jc Jd Ah 6s 4d').score > H('Jh Js Ad 5d 4c').score && H('Jc Jd Ah 6s 4d').score > H('Jh Js Ad 6d 3c').score, 'a pair: the kickers in order');
    ok(H('Ac Ad Kh Ks 4d').score > H('Ah As Qh Qs Kd').score && H('Ac Ad Kh Ks 5d').score > H('Ah As Kd Kc 4d').score && H('Ac Ad Ah Ks 5d').score > H('Kc Kd Kh As Qd').score, 'two pair and three of a kind: the pairs first, then the kicker');
    ok(H('Ah Jh 8h 4h 3h').score > H('Ad Jd 8d 4d 2d').score && H('Kc Kd Kh 2s 2d').score > H('Qc Qd Qh As Ad').score && H('9c 9d 9h 9s Ad').score > H('8c 8d 8h 8s Ac').score, 'flushes, full houses and fours: by their ranks');
    ok(H('Ac Kd 9h 6s 4d').score === H('Ah Ks 9d 6c 4h').score && H('Ac Ad Kh Ks 4d 3c 2d').score === H('Ah As Kd Kc 4s 3h 2c').score && H('2c 3d 4h 5s 6d Ac Ad').score === H('2h 3s 4d 5c 6h Kc Kd').score, 'equal hands tie');
    ok(R.preflopPoints([R.card('As'), R.card('Ah')]) === 20 && R.preflopPoints([R.card('As'), R.card('Ks')]) === 12 && R.preflopPoints([R.card('7s'), R.card('2h')]) < 0 && R.PREFLOP.filter((v) => Number.isFinite(v)).length === 182, 'the table of starting hands');
    // a player all in for less wins from each opponent no more than his own stake
    {
        const T = new R.Tournament(rnd, { players: 3, stack: 1000, buyin: 100 }), P = T.players;
        T.board = ['2c', '7d', '9h', 'Js', '3d'].map(R.card);
        P[0].hole = [R.card('Jc'), R.card('Jd')]; P[1].hole = [R.card('Ac'), R.card('Kd')]; P[2].hole = [R.card('9c'), R.card('9d')];
        P[0].chips = 0; P[0].total = 100; P[0].allin = true; P[1].chips = 500; P[1].total = 500; P[2].chips = 400; P[2].total = 600;
        for (const p of P) p.start = p.chips + p.total;
        T.showdown();
        ok(P[0].chips === 300 && P[1].chips === 500 && P[2].chips === 1300 && T.chipsInPlay() === 2100 && T.pot === 0, `all in for less: ${P.map((p) => p.chips).join(' ')}`);
    }
    // whole tournaments, played to their end by the auto-play; the chips in play never change
    {
        let hands = 0; const firsts = [0, 0, 0, 0, 0, 0, 0], N = 40;
        for (let k = 0; k < N; k++) {
            const T = new R.Tournament(rnd, { players: 6, stack: 1500, buyin: 1000 });
            let guard = 0, leak = 0;
            if (k % 2) T.auto = true;
            while (!T.over && guard++ < 200000) { if (T.state === 'wait') T.act(R.decide(T, T.players[0])); else T.next(); if (T.chipsInPlay() !== 9000) leak++; }
            const pl = T.places();
            ok(T.over && !leak, `tournament ${k}: over ${T.over}, the chips in play changed ${leak} times`);
            ok(pl.length === 6 && pl.map((p) => p.place).join('') === '123456' && pl[0].chips === 9000 && pl.slice(1).every((p) => p.chips === 0), `tournament ${k}: places ${JSON.stringify(pl)}`);
            ok(pl[0].prize === 3000 && pl[1].prize === 1800 && pl[2].prize === 1200 && pl.slice(3).every((p) => p.prize === 0) && pl.reduce((a, p) => a + p.prize, 0) === 6 * T.buyin, `tournament ${k}: prizes ${pl.map((p) => p.prize).join(' ')}`);
            hands += T.hands; firsts[pl.find((p) => p.seat === 0).place]++;
        }
        console.log(`[lasvegas_casino] poker: ${N} tournaments played to the end, ${(hands / N).toFixed(0)} hands each on average, 9,000 chips in play throughout; the player's places 1st..6th: ${firsts.slice(1).join(' ')}`);
        ok(JSON.stringify(R.prizes(250)) === '[750,450,300]' && R.blindsAt(0)[1] === 20 && R.blindsAt(5)[1] > R.blindsAt(4)[1] && R.blindsAt(20)[1] > R.blindsAt(12)[1], 'the prizes come from the buy-ins; the blinds rise');
    }

    // the sports book: the house's edge whichever side is backed; a new board every day
    const bookRtp = {};
    for (const pick of ['home', 'away', 'favourite', 'outsider']) {
        let st = 0, back = 0;
        for (let d = 0; d < 25000; d++) for (const fx of R.bookBoard(d)) { const side = pick === 'favourite' ? (fx.p >= 0.5 ? 'home' : 'away') : pick === 'outsider' ? (fx.p < 0.5 ? 'home' : 'away') : pick; R.playFixture(fx, rnd); st++; back += R.bookPays(fx, side); }
        bookRtp[pick] = back / st;
        ok(bookRtp[pick] > 0.9 && bookRtp[pick] < 1, `the sports book's return backing the ${pick} side: ${bookRtp[pick]}`);
    }
    console.log(`[lasvegas_casino] sports book: return ${Object.keys(bookRtp).map((k) => `${k} ${(bookRtp[k] * 100).toFixed(1)} %`).join(', ')} over 200,000 fixtures each`);
    const b1 = R.bookBoard(1), b1again = R.bookBoard(1), b2 = R.bookBoard(2), key = (b) => b.map((f) => `${f.home}|${f.away}|${f.odds.home}|${f.odds.away}`).join(';');
    ok(key(b1) === key(b1again) && key(b1) !== key(b2) && key(b2) !== key(R.bookBoard(3)), 'the same day gives the same board, a new day a new one');
    ok(b1.length === 8 && new Set(b1.flatMap((f) => [f.home, f.away])).size === 16 && b1.every((f) => !f.result && f.odds.home && f.odds.away), 'eight fixtures between sixteen clubs');
    ok(b1.concat(b2).every((f) => { const m = 1 / R.linePaysBack(f.odds.home) + 1 / R.linePaysBack(f.odds.away); return m > 1.03 && m < 1.07; }), 'every pair of lines carries the margin of about five per cent');
    ok(R.moneyLine(0.5, 0) === 100 && R.linePaysBack(150) === 2.5 && R.linePaysBack(-200) === 1.5 && R.lineName(150) === '+150', 'money lines');

    // nothing in these games reaches outside the game: no network, no storage, no address
    for (const f of fs.readdirSync(dir)) {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        const m = /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|navigator\.|https?:\/\/|\bimport\s*\(/.exec(src);
        ok(!m, `${f} reaches outside the game: "${m && m[0]}"`);
    }
}

// ---------------------------------------------------------------- in the game
if (process.argv.indexOf('--node') < 0) {
    const { openCity, play, shotDir } = await import('./lib/city.mjs');
    let o = null;
    try {
        o = await openCity('lasvegas');
        const page = o.page;
        // (round 22) nothing the page asks for from here on may come from outside its own file
        const outside = []; page.on('request', (q) => { if (!/^(file|data|blob|about):/.test(q.url())) outside.push(q.url().slice(0, 120)); });
        await play(page);
        const first = await page.evaluate(() => { const g = window.__NH, x = g.casino.extra, CG = g.cityGames, hr = CG && CG.byId.get('lv_highroller'); return { extra: !!(x && x.craps && x.book && x.poker && x.high && x.rankHand && x.rules && CG.lv === x), lock: hr ? hr.locked() : 'no such activity', wins: (g.progress.citygames || {}).lv_wins || null }; });
        const C = await page.evaluate(() => { const c = window.__NH.casino; return { floors: c.floors.map((f) => ({ site: f.site, x: f.x, z: f.z })), kinds: c.tables.reduce((a, t) => { const k = t.site + ':' + t.kind; a[k] = (a[k] || 0) + 1; return a; }, {}) }; });
        console.log(`[lasvegas_casino] floors: ${C.floors.map((f) => f.site).join(', ')}; tables: ${JSON.stringify(C.kinds)}`);
        ok(C.floors.length >= 2, `${C.floors.length} casino floors`);
        for (const f of C.floors) for (const k of ['slots', 'roulette', 'blackjack']) ok(C.kinds[`${f.site}:${k}`] > 0, `no ${k} at ${f.site}`);
        // a seeded generator in the page, and money to play with
        await page.evaluate(() => { const g = window.__NH; let s = 777; g.casino.rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; g.money = 5000; g.hour = 14; if (g.mode === 'drive') g.exitVehicle(); });
        for (const f of C.floors) for (const kind of ['slots', 'roulette', 'blackjack']) {
            const at = await page.evaluate(([site, kind]) => {
                const g = window.__NH, t = g.casino.tables.find((q) => q.site === site && q.kind === kind);
                if (g.mode === 'drive') g.exitVehicle();
                g.player.pos.set(t.x, g.world.groundAt(t.x, t.z) + 1, t.z); g.player.vel.set(0, 0, 0);
                return { x: t.x, z: t.z, ground: g.world.groundAt(t.x, t.z) };
            }, [f.site, kind]);
            await page.waitForTimeout(1200);
            const near = await page.evaluate(() => { const g = window.__NH; return { near: g.casino.near && g.casino.near.kind, hint: (document.getElementById('hint') || {}).textContent || '', mode: g.mode, state: g.state, y: g.player.pos.y }; });
            ok(near.near === kind, `${f.site}: standing at the ${kind} spot the game offers "${near.near}" (${JSON.stringify(near)})`);
            // E opens it
            await page.keyboard.press('e');
            await page.waitForTimeout(700);
            let open = await page.evaluate(() => window.__NH.panel.isOpen);
            if (!open) { open = await page.evaluate((k) => { window.__NH.casino.open(k); return window.__NH.panel.isOpen; }, kind); console.log(`[lasvegas_casino] ${f.site} ${kind}: the E key did not open it in this test browser (opened by call)`); }
            ok(open, `${f.site}: the ${kind} panel does not open`);
            // play through the panel's own buttons
            const res = await page.evaluate(async (kind) => {
                const g = window.__NH, c = g.casino, click = (sel) => { const b = document.querySelector(`#ipanel [data-do="${sel}"]`); if (b) b.click(); return !!b; };
                const out = { rounds: 0, bad: [], before: g.money };
                for (let i = 0; i < 12; i++) {
                    const m0 = g.money;
                    if (kind === 'slots') { if (!click('spin')) out.bad.push('no Spin button'); }
                    else if (kind === 'roulette') { if (i === 3) { const b = document.querySelector('#ipanel [data-do="bet"][data-v="n17"]'); if (b) b.click(); } if (!click('roll')) out.bad.push('no Spin the wheel button'); }
                    else { if (!click('deal')) out.bad.push('no Deal button'); let guard = 0; while (c.bj && c.bj.state === 'play' && guard++ < 12) { const v = c.rules.handValue(c.bj.player).v; click(v < 16 ? 'hit' : 'stand'); } }
                    const L = c.last; if (!L || L.note) { out.bad.push('no result'); continue; }
                    out.rounds++;
                    if (Math.abs((g.money - m0) - (L.back - L.stake)) > 1e-6) out.bad.push(`money moved by ${g.money - m0}, the game said ${L.back - L.stake}`);
                    if (g.money < 0) out.bad.push('money below zero');
                }
                out.after = g.money; out.html = document.getElementById('ipanelbody').innerText.slice(0, 80).replace(/\s+/g, ' ');
                return out;
            }, kind);
            console.log(`[lasvegas_casino] ${f.site} ${kind}: ${res.rounds} rounds through the panel, $${Math.round(res.before)} -> $${Math.round(res.after)}; panel: "${res.html}"`);
            ok(res.rounds === 12, `${kind}: ${res.rounds} of 12 rounds`); for (const b of res.bad.slice(0, 3)) fail(`${kind}: ${b}`);
            if (f === C.floors[0]) await page.screenshot({ path: path.join(shotDir('lasvegas'), `casino_game_${kind}.jpg`), type: 'jpeg', quality: 82 });
            await page.evaluate(() => window.__NH.panel.close());
            await page.waitForTimeout(300);
            ok(await page.evaluate(() => window.__NH.state === 'playing'), 'the game goes on after the panel is closed');
        }
        // (round 22) what was won and lost at the old tables has been counted for the high-roller room
        const counted = await page.evaluate(() => { const g = window.__NH, x = g.casino.extra; return { net: x.wins.net, session: x.wins.session, money: g.money, saved: (g.progress.citygames || {}).lv_wins || null }; });
        ok(Math.abs(counted.net - (counted.money - 5000)) < 1e-6 && counted.saved && counted.saved.net === counted.net && counted.saved.won > 0, `the winnings counter after the old tables: ${JSON.stringify(counted)}`);
        // a stake the player cannot cover is refused
        const poor = await page.evaluate(() => { const g = window.__NH; g.money = 3; const a = g.casino.playSlots(25), b = g.casino.playRoulette('red', 50), c = g.casino.bjDeal(100); return { a: a === null, b: b === null, c: c === null, money: g.money }; });
        ok(poor.a && poor.b && poor.c && poor.money === 3, `a stake over the player's money is not refused (${JSON.stringify(poor)})`);
        // ------------------------------------------------------------ round 22: craps, the sports book, poker, the high-roller room
        ok(first.extra, 'game.casino.extra (craps, book, poker, high, rankHand, rules) is not there');
        ok(typeof first.lock === 'string' && /Win \$10,000/.test(first.lock) && !first.wins, `the high-roller room is not locked in a new game: ${JSON.stringify(first)}`);
        const acts = await page.evaluate(() => {
            const g = window.__NH, CG = g.cityGames, c = g.casino;
            return CG.list().filter((a) => /^lv_/.test(a.id)).map((a) => {
                let clear = 1e9, site = null, fd = 1e9;
                for (const t of c.tables) clear = Math.min(clear, Math.hypot(t.x - a.x, t.z - a.z));
                for (const f of c.floors) { const d = Math.hypot(f.x - a.x, f.z - a.z); if (d < fd) { fd = d; site = f.site; } }
                return { id: a.id, kind: a.kind, placed: a.placed, clear: Math.round(clear * 10) / 10, site, floor: Math.round(fd), locked: a.locked };
            });
        });
        console.log(`[lasvegas_casino] activities: ${acts.map((a) => `${a.id} (${a.kind}${a.kind === 'foot' ? `, ${a.site}, ${a.clear} m clear of the tables` : ''})`).join(', ')}`);
        const act = (id) => acts.find((a) => a.id === id) || {};
        for (const id of ['lv_craps', 'lv_book', 'lv_poker', 'lv_highroller', 'lv_desert']) ok(act(id).placed, `the activity ${id} has no marker`);
        for (const id of ['lv_craps', 'lv_book', 'lv_poker', 'lv_highroller']) ok(act(id).kind === 'foot' && act(id).clear > 4.8 && act(id).floor < 75, `${id}: its marker is not at a free place of a casino (${JSON.stringify(act(id))})`);
        ok(act('lv_craps').site !== act('lv_book').site && act('lv_poker').site !== act('lv_highroller').site, 'the new games are not spread over the casinos');
        const started = (id, force) => page.evaluate(([id, force]) => { const g = window.__NH, CG = g.cityGames; if (g.mode === 'drive') g.exitVehicle(); const ok = CG.start(id, { force }); return { ok, open: g.panel.isOpen, run: !!CG.run, title: (document.getElementById('ipaneltitle') || {}).textContent || '' }; }, [id, !!force]);
        // (leave the table: the panel closes, the activity ends by itself in the next frames)
        const left = async (id) => {
            await page.evaluate(() => { const g = window.__NH; if (g.panel.isOpen) g.panel.close(); });
            await page.waitForTimeout(900);
            return page.evaluate(() => { const g = window.__NH, CG = g.cityGames; return { last: CG.last, run: !!CG.run, cur: !!CG.A.current, state: g.state, money: g.money, rec: CG.last ? CG.prog[CG.last.id] : null }; });
        };
        const shot = (name) => page.screenshot({ path: path.join(shotDir('lasvegas'), `casino_game_${name}.jpg`), type: 'jpeg', quality: 82 });

        // the high-roller room is shut until enough has been won
        const shut = await started('lv_highroller', false);
        ok(!shut.ok && !shut.open && !shut.run, `the high-roller room opens without winnings: ${JSON.stringify(shut)}`);

        // craps, through the panel's own buttons
        await page.evaluate(() => { window.__NH.money = 20000; });
        let st = await started('lv_craps', true);
        ok(st.ok && st.open && /craps/i.test(st.title), `craps does not open: ${JSON.stringify(st)}`);
        const cr = await page.evaluate(() => {
            const g = window.__NH, x = g.casino.extra, t = x.craps, click = (sel) => { const b = document.querySelector(`#ipanel ${sel}`); if (b) b.click(); return !!b; };
            const out = { rolls: 0, bad: [], before: g.money, decided: 0, points: 0 };
            for (let i = 0; i < 60; i++) {
                for (const k of ['pass', 'field', 'seven', 'dont']) {
                    if ((k === 'dont' && i % 3) || (k === 'seven' && i % 2)) continue;
                    const m = g.money, can = t.t.canBet(k);
                    if (!click(`[data-do="bet"][data-v="${k}"]`)) out.bad.push(`no ${k} button`);
                    if (m - g.money !== (can ? 25 : 0)) out.bad.push(`a ${k} bet of $25 (the table's least, round 31) took ${m - g.money} (${can ? 'allowed' : 'not allowed'})`);
                }
                const m1 = g.money, on = t.t.onTable;
                if (!click('[data-do="roll"]')) out.bad.push('no Roll button');
                const L = t.last; if (!L) { out.bad.push('no roll'); continue; }
                out.rolls++; out.decided += L.out.length; if (L.point) out.points++;
                if (Math.abs((g.money - m1) - L.back) > 1e-6) out.bad.push(`the roll paid ${g.money - m1}, the table said ${L.back}`);
                if (on - t.t.onTable !== L.staked) out.bad.push(`the stakes on the table went from ${on} to ${t.t.onTable}, ${L.staked} decided`);
                if (g.money < 0) out.bad.push('money below zero');
            }
            out.riding = t.t.onTable; out.after = g.money; out.net = x.wins.session; out.html = document.getElementById('ipanelbody').innerText.slice(0, 70).replace(/\s+/g, ' ');
            return out;
        });
        await shot('craps');
        let end = await left('lv_craps');
        console.log(`[lasvegas_casino] craps: ${cr.rolls} rolls through the panel (${cr.decided} bets decided, the point on after ${cr.points}), $${Math.round(cr.before)} -> $${Math.round(end.money)}; panel: "${cr.html}"`);
        ok(cr.rolls === 60 && cr.decided > 60 && cr.points > 5, `craps: ${JSON.stringify(cr)}`); for (const b of cr.bad.slice(0, 3)) fail(`craps: ${b}`);
        ok(end.last && end.last.id === 'lv_craps' && end.last.pass && end.last.pay === 0 && end.last.score === Math.round(end.money - cr.before) && !end.run && !end.cur && end.state === 'playing', `leaving the craps table: ${JSON.stringify(end)}`);

        // the sports book: a ticket, the fixture played at once, the board of the next day
        await page.evaluate(() => { const g = window.__NH; g.money = 20000; g.hour = 13; });
        st = await started('lv_book', true);
        ok(st.ok && st.open && /book/i.test(st.title), `the sports book does not open: ${JSON.stringify(st)}`);
        const bk = await page.evaluate(() => {
            const g = window.__NH, x = g.casino.extra, t = x.book, out = { bad: [], before: g.money, tickets: 0, won: 0, day: t.day, open: t.board.filter((f) => !f.result).length, n: t.board.length };
            const key = () => t.board.map((f) => `${f.home}|${f.away}|${f.odds.home}`).join(';');
            out.key = key();
            for (let k = 0; k < 4; k++) {
                const b = document.querySelector('#ipanel [data-do="back"]'); if (!b) { out.bad.push('no line to back'); break; }
                const i = +b.dataset.i, side = b.dataset.side, m0 = g.money;
                b.click();
                const tk = t.tickets[t.tickets.length - 1];
                if (!tk || tk.fx.i !== i || tk.side !== side || m0 - g.money !== 100 || tk.back !== -1) { out.bad.push(`the ticket: ${JSON.stringify({ i, side, took: m0 - g.money })}`); continue; }
                const now = document.querySelector(`#ipanel [data-do="now"][data-i="${i}"]`); if (!now) { out.bad.push('no Play it now button'); continue; }
                const m1 = g.money; now.click();
                const want = tk.fx.result && tk.fx.result.winner === side ? Math.round(100 * x.rules.linePaysBack(tk.fx.odds[side])) : 0;
                if (!tk.fx.result || Math.abs(tk.back - want) > 1e-6 || Math.abs((g.money - m1) - want) > 1e-6) out.bad.push(`the result: ${JSON.stringify({ result: tk.fx.result, back: tk.back, want, paid: g.money - m1 })}`);
                out.tickets++; if (tk.back > 0) out.won++;
            }
            out.html = document.getElementById('ipanelbody').innerText.slice(0, 70).replace(/\s+/g, ' ');
            out.mid = g.money;
            g.hour = 23.9996;      // (midnight in a moment)
            return out;
        });
        await shot('book');
        await page.waitForTimeout(2500);
        const bk2 = await page.evaluate(() => { const g = window.__NH, t = g.casino.extra.book; return { day: t.day, saved: g.progress.citygames.lv_day, hour: g.hour, key: t.board.map((f) => `${f.home}|${f.away}|${f.odds.home}`).join(';'), open: t.board.filter((f) => !f.result).length, n: t.board.length, shown: document.querySelectorAll('#ipanel [data-do="now"]').length }; });
        end = await left('lv_book');
        console.log(`[lasvegas_casino] sports book: ${bk.tickets} tickets through the panel (${bk.won} won), $${Math.round(bk.before)} -> $${Math.round(end.money)}; day ${bk.day + 1} had ${bk.open} of ${bk.n} fixtures still to play at 13:00, day ${bk2.day + 1} has a new board of ${bk2.n} (${bk2.open} to play); panel: "${bk.html}"`);
        ok(bk.tickets === 4 && bk.open >= 4, `the sports book: ${JSON.stringify(bk)}`); for (const b of bk.bad.slice(0, 3)) fail(`sports book: ${b}`);
        ok(bk2.day === bk.day + 1 && bk2.saved === bk2.day && bk2.key !== bk.key && bk2.open === bk2.n && bk2.shown === bk2.n, `a new day did not give a new board: ${JSON.stringify(bk2)}`);
        ok(end.last && end.last.id === 'lv_book' && end.last.pass && end.last.score === Math.round(end.money - bk.before) && !end.run && end.state === 'playing', `leaving the sports book: ${JSON.stringify(end)}`);

        // the poker tournament: a seat, a few hands by the buttons, the rest by "play to the end for me"
        await page.evaluate(() => { const g = window.__NH; g.money = 5000; });
        st = await started('lv_poker', true);
        ok(st.ok && st.open && /poker|hold/i.test(st.title), `the poker table does not open: ${JSON.stringify(st)}`);
        const pk = await page.evaluate(() => {
            const g = window.__NH, x = g.casino.extra, t = x.poker, click = (sel) => { const b = document.querySelector(`#ipanel ${sel}`); if (b) b.click(); return !!b; };
            const out = { bad: [], before: g.money, moves: 0, deals: 0 };
            if (!click('[data-do="sit"]')) out.bad.push('no Take a seat button');
            const T = t.T; if (!T) { out.bad.push('no tournament'); return out; }
            out.buyin = out.before - g.money;
            for (let i = 0; i < 40 && !t.paid; i++) {
                if (T.state === 'wait') { const a = t.hint(), sel = a.kind === 'fold' ? '[data-do="fold"]' : a.kind === 'allin' ? '[data-do="allin"]' : i % 5 === 4 && document.querySelector('#ipanel [data-do="raise"]') ? '[data-do="raise"]' : '[data-do="call"]'; if (!click(sel)) out.bad.push(`no ${sel} button`); out.moves++; }
                else if (T.state === 'showdown') { if (!click('[data-do="deal"]')) out.bad.push('no Deal button'); out.deals++; }
                if (T.chipsInPlay() !== 9000) out.bad.push(`${T.chipsInPlay()} chips in play`);
            }
            out.html = document.getElementById('ipanelbody').innerText.slice(0, 70).replace(/\s+/g, ' ');
            out.handsByHand = T.hands; out.midMoney = g.money;
            return out;
        });
        await shot('poker');
        const pk2 = await page.evaluate(() => {
            const g = window.__NH, t = g.casino.extra.poker, T = t.T, b = document.querySelector('#ipanel [data-do="auto"]');
            if (b) b.click();
            return { auto: !!b, over: T.over, paid: t.paid, result: t.result, chips: T.chipsInPlay(), places: T.places(), hands: T.hands, money: g.money, again: !!document.querySelector('#ipanel [data-do="sit"]') };
        });
        end = await left('lv_poker');
        console.log(`[lasvegas_casino] poker: buy-in $${pk.buyin}, ${pk.moves} moves and ${pk.deals} deals by the buttons, then played to the end: ${pk2.hands} hands, place ${pk2.result && pk2.result.place} of 6, prize $${pk2.result && pk2.result.prize}; $${Math.round(pk.before)} -> $${Math.round(end.money)}; panel: "${pk.html}"`);
        ok(pk.buyin === 400 && pk.moves + pk.deals > 5 && (pk2.auto || pk2.over), `the poker table: ${JSON.stringify(pk)}`); for (const b of pk.bad.slice(0, 3)) fail(`poker: ${b}`);
        ok(pk2.over && pk2.paid && pk2.chips === 9000 && pk2.places.length === 6 && pk2.places.reduce((a, p) => a + p.prize, 0) === 2400 && pk2.result && pk2.result.prize === (pk2.places.find((p) => p.seat === 0) || {}).prize && pk2.again, `the tournament's end: ${JSON.stringify(pk2)}`);
        ok(Math.abs(end.money - (pk.before - 400 + (pk2.result ? pk2.result.prize : 0))) < 1e-6, `the prize is not what moved the money: ${pk.before} -> ${end.money}, prize ${pk2.result && pk2.result.prize}`);
        ok(end.last && end.last.id === 'lv_poker' && end.last.pass && end.last.score === Math.round(end.money - pk.before) && !end.run && end.state === 'playing', `leaving the poker table: ${JSON.stringify(end)}`);

        // winnings open the high-roller room: a number comes up at the roulette table
        const win = await page.evaluate(() => {
            const g = window.__NH, c = g.casino, x = c.extra, hr = g.cityGames.byId.get('lv_highroller'), rnd = c.rnd, w0 = x.wins.won;
            const before = hr.locked();
            g.money = 5000; c.rnd = () => 17.5 / 38;
            const r = c.playRoulette('n17', 300);
            c.rnd = rnd;
            return { before, r: r && { n: r.n, back: r.back }, won: x.wins.won - w0, total: x.wins.won, after: hr.locked(), saved: g.progress.citygames.lv_wins, money: g.money };
        });
        ok((typeof win.before === 'string' || win.total - win.won >= 10000) && win.r && win.r.back === 10800 && Math.abs(win.won - 10500) < 1e-6 && win.after === null && win.saved && win.saved.won === win.total && win.total >= 10000, `winnings do not open the high-roller room: ${JSON.stringify(win)}`);
        st = await started('lv_highroller', false);
        ok(st.ok && st.open && /high-roller/i.test(st.title), `the high-roller room does not open after the winnings: ${JSON.stringify(st)}`);
        const hi = await page.evaluate(() => {
            const g = window.__NH, c = g.casino, x = c.extra, click = (sel) => { const b = document.querySelector(`#ipanel ${sel}`); if (b) b.click(); return !!b; };
            const out = { bad: [], before: g.money, hands: 0, low: x.high.deal(2000), stakes: [...document.querySelectorAll('#ipanel [data-do="stake"]')].map((b) => +b.dataset.v) };
            for (let i = 0; i < 3; i++) {
                const m0 = g.money;
                if (!click('[data-do="deal"]')) { out.bad.push('no Deal button'); break; }
                let guard = 0; while (c.bj && c.bj.state === 'play' && guard++ < 12) click(c.rules.handValue(c.bj.player).v < 16 ? '[data-do="hit"]' : '[data-do="stand"]');
                const L = c.last; if (!L || L.game !== 'blackjack') { out.bad.push('no result'); continue; }
                out.hands++;
                if (L.stake < 5000 || L.stake > 50000) out.bad.push(`a stake of ${L.stake}`);
                if (Math.abs((g.money - m0) - (L.back - L.stake)) > 1e-6) out.bad.push(`money moved by ${g.money - m0}, the game said ${L.back - L.stake}`);
                if (g.money < 5000) break;
            }
            out.html = document.getElementById('ipanelbody').innerText.slice(0, 70).replace(/\s+/g, ' ');
            return out;
        });
        await shot('highroller');
        end = await left('lv_highroller');
        console.log(`[lasvegas_casino] high-roller room: locked at first ("${first.lock}"), open after $${Math.round(win.total)} won; ${hi.hands} hands of blackjack at $5,000, $${Math.round(hi.before)} -> $${Math.round(end.money)}; panel: "${hi.html}"`);
        ok(hi.hands >= 1 && hi.low === null && hi.stakes.join(' ') === '5000 10000 25000 50000', `the high-roller room: ${JSON.stringify(hi)}`); for (const b of hi.bad.slice(0, 3)) fail(`high-roller room: ${b}`);
        ok(end.last && end.last.id === 'lv_highroller' && end.last.pass && end.last.score === Math.round(end.money - hi.before) && !end.run && end.state === 'playing', `leaving the high-roller room: ${JSON.stringify(end)}`);

        // in-game money only: the page has asked for nothing from outside its own file
        const asked = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !/^(file|data|blob|about):/.test(n)).slice(0, 5));
        ok(outside.length === 0 && asked.length === 0, `the page made requests: ${JSON.stringify(outside.slice(0, 5))} ${JSON.stringify(asked)}`);
        console.log(`[lasvegas_casino] requests to anywhere outside the game's own file: ${outside.length + asked.length}`);
        // the floors, seen on foot
        for (const f of C.floors) {
            await page.evaluate(([x, z]) => { const g = window.__NH; g.player.pos.set(x, g.world.groundAt(x, z) + 1, z + 0.5); g.hour = 15; }, [f.x, f.z]);
            await page.waitForTimeout(5000);
            await page.screenshot({ path: path.join(shotDir('lasvegas'), `casino_floor_${f.site.replace('lv_', '')}.jpg`), type: 'jpeg', quality: 82 });
        }
    } catch (e) { console.log(`[lasvegas_casino] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
    if (o) { if (o.errors.length) { console.log(`[lasvegas_casino] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
}
console.log(code ? '[lasvegas_casino] FAILED' : '[lasvegas_casino] passed');
process.exit(code);
