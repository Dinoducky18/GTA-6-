// Round 23b (the west): three kinds of street job that behaved differently in Las Vegas than in Miami (round 22,
// REPORT-sbs-r22-qa.md 8.4.3): the drunk driver (did not start), the lost dog (paid nothing), the club door (asked an
// unknown guest for no fee). Each is played by the game's own self-test (game/jobtests.js, game/sidelife.js) in a
// fresh game, in the city of NH_CITY (default lasvegas; run it with NH_CITY=miami for the yardstick).
//   NH_HTML=<built file> NH_CITY=lasvegas timeout 2400 node web/test/r23_lv_jobs.mjs
import { openCity, play, CITY } from './lib/city.mjs';

let code = 0, o = null;
const fail = (m) => { console.log(`[r23_jobs] FAIL ${m}`); code = 1; };
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    await page.evaluate(() => { const A = window.__NH.activities, end = A.endActivity.bind(A); window.__ends = []; A.endActivity = (msg) => { window.__ends.push(String(msg || '')); return end(msg); }; });
    const only = (process.env.NH_JOBS || 'drunk,lostdog,clubdoor').split(',');
    for (const k of only) {
        const r = await page.evaluate(async (k) => {
            const g = window.__NH;
            const frames = (n) => new Promise((res) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? res() : setTimeout(t, 10)); t(); });
            const extra = { followers: g.social ? (typeof g.social.followers === 'function' ? g.social.followers() : g.social.followers) : null, respect: g.sidelife ? g.sidelife.data.respect : null, sites: g.activities.map.sites.filter((s) => s.kind === (k === 'clubdoor' ? 'club' : k)).length };
            let res;
            try { res = k === 'clubdoor' ? await g.sidelife.selfTest(k, frames) : await g.activities.map.selfTest(k); } catch (e) { res = { ok: false, note: String(e.stack || e.message || e).slice(0, 400) }; }
            try { if (g.activities.current) g.activities.endActivity(); } catch (e) { /* none */ }
            return { ...res, extra: { ...extra, ended: window.__ends.splice(0) } };
        }, k).catch((e) => ({ ok: false, note: String(e.message).split('\n')[0] }));
        console.log(`[r23_jobs] ${CITY} ${k}: ${r.ok ? 'ok' : 'NOT ok'} - ${r.note} ${JSON.stringify(r.extra || {})}`);
        if (!r.ok) fail(`${k}: ${r.note}`);
    }
    if (o.errors.length) fail(`page errors: ${o.errors.slice(0, 3).join(' | ')}`);
} catch (e) { fail(String(e.message).split('\n')[0]); }
if (o) await o.browser.close();
console.log(code ? '[r23_jobs] FAILED' : '[r23_jobs] passed');
process.exit(code);
