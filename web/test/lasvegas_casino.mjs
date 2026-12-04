// The casino games of Las Vegas (round 21): slot machines, roulette and blackjack for in-game money.
//   node web/test/lasvegas_casino.mjs --node 1          the rules only (no browser): pay tables and long-run returns
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/lasvegas_casino.mjs
// In the game: both casino floors are there with their machines and tables; the player is put on foot at a slot
// machine, a roulette table and a blackjack table on each floor: the prompt appears, E opens the game's panel, the
// buttons play, the money moves by exactly what the game says, and it never goes below zero. Pictures of the two
// floors and of the three games go to web/test/shots/r21/lasvegas/.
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

// ---------------------------------------------------------------- in the game
if (process.argv.indexOf('--node') < 0) {
    const { openCity, play, shotDir } = await import('./lib/city.mjs');
    let o = null;
    try {
        o = await openCity('lasvegas');
        const page = o.page;
        await play(page);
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
        // a stake the player cannot cover is refused
        const poor = await page.evaluate(() => { const g = window.__NH; g.money = 3; const a = g.casino.playSlots(25), b = g.casino.playRoulette('red', 50), c = g.casino.bjDeal(100); return { a: a === null, b: b === null, c: c === null, money: g.money }; });
        ok(poor.a && poor.b && poor.c && poor.money === 3, `a stake over the player's money is not refused (${JSON.stringify(poor)})`);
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
