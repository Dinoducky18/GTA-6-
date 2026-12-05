// Round 23 (polish): the phone comes out in every edition, the Mini edition too (game/roster.js refusal(i, phone): the
// Mini edition's "one character" refuses a switch, not the phone; game/missions/missions.js passes the phone's question
// on whole), and a taxi shift does not keep it in (the phone's own exception, lost the same way).
//
//   NH_HTML=<built file: lite, Light or Mini> node web/test/r23phone.mjs
//
// Checked: T takes the phone out on foot (and Esc puts it away); the character wheel still refuses a switch in Mini;
// with a taxi shift running, the phone still comes out where a switch is refused. Exit code 1 on a failure.
import { startGame } from './lib/play.mjs';

let fails = 0;
const check = (ok, msg) => { console.log(`[r23phone] ${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
let S = null;
try {
    S = await startGame({ quality: 'low' });
    const { page, wait } = S;
    await wait(30);
    const ed = await page.evaluate(() => window.__NH_EDITION);
    const key = async (k) => { await page.keyboard.down(k); await wait(3); await page.keyboard.up(k); await wait(4); };
    const st = () => page.evaluate(() => { const g = window.__NH, R = g.roster, other = R && R.chars.find((c) => c.i !== g.who); return { open: !!g.phone.isOpen, why: g.phone.refusal(), sw: other ? R.refusal(other.i) : null, mode: g.mode }; });
    let s = await st();
    console.log(`[r23phone] ${ed} edition: phone refusal ${JSON.stringify(s.why)}, switch refusal ${JSON.stringify(s.sw)}`);
    check(s.why === null, `on foot, nothing going on: the phone may come out (${JSON.stringify(s.why)})`);
    await key('KeyT');
    s = await st();
    check(s.open, 'T takes the phone out');
    await key('Escape');
    s = await st();
    check(!s.open, 'Esc puts it away');
    if (ed === 'mini') check(s.sw === 'One character in the Mini edition', `Mini: the character wheel still refuses a switch (${JSON.stringify(s.sw)})`);
    // a taxi shift: a switch is refused, the phone is not (its Jobs app and the dispatch contact are for then)
    const shift = await page.evaluate(() => {
        const g = window.__NH, A = g.activities;
        if (!A) return null;
        const had = A.current;
        try { A.current = { kind: 'shift' }; } catch (e) { return null; }
        const R = g.roster, other = R && R.chars.find((c) => c.i !== g.who);
        const r = { phone: g.phone.refusal(), sw: other ? R.refusal(other.i) : null };
        A.current = had;
        return r;
    });
    if (shift) check(shift.phone === null && shift.sw, `during a taxi shift the phone still comes out (phone ${JSON.stringify(shift.phone)}; a switch: ${JSON.stringify(shift.sw)})`);
    if (S.problems.length) check(false, `page errors: ${S.problems.slice(0, 2).join(' | ')}`);
} catch (e) { console.log('[r23phone] failed:', e.message); fails++; } finally { if (S) await S.browser.close(); }
console.log(fails ? `[r23phone] FAILED (${fails})` : '[r23phone] passed');
process.exit(fails ? 1 : 0);
