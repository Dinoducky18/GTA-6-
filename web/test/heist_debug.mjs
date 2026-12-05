// Debug: play heists by script in a city and print where they stop (not a test of the suite).
//   NH_HTML=<file> NH_CITY=houston node web/test/heist_debug.mjs cr_halcyon,cr_seaglass
import { CITY, openCity, play } from './lib/city.mjs';
const ids = (process.argv[2] || 'cr_halcyon').split(',');
const o = await openCity(CITY);
const page = o.page;
await play(page);
const ev = (fn, a) => page.evaluate(fn, a);
for (const id of ids) {
    const r = await ev(async (id) => {
        const g = window.__NH, M = g.missions, def = M.defs.get(id);
        g.money = Math.max(g.money, 250000);
        M.state.done.prologue = { n: 1, best: 1 };
        if (def.kind === 'heist') for (const s of def.setups || []) M.state.done[s.id] = { n: 1, best: 1 };
        if (!M.start(id, { force: true, fresh: true })) return { err: 'no start' };
        g.noDraw = true;
        const log = []; let last = null; const t0 = performance.now(); let rounds = 0;
        for (; rounds < 420 && M.current && !M.current.failed && performance.now() - t0 < 120000; rounds++) {
            const m = M.current, s = m.o;
            if (s && last !== s) { last = s; log.push(`${s.def.type}@${Math.round(performance.now() - t0)}`); }
            M.auto();
            for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
        }
        const c = M.current, s = c && c.o;
        let info = null;
        if (s) { const P = g.playerPos(); const tgt = s.safe || s.own || s.p; info = { type: s.def.type, note: c.note, mode: g.mode, who: g.who, to: s.def.to, P: [Math.round(P.x), Math.round(P.y * 10) / 10, Math.round(P.z)], tgt: tgt ? [Math.round(tgt.x), tgt.y, Math.round(tgt.z)] : null, d: tgt ? Math.hypot(P.x - tgt.x, P.z - tgt.z).toFixed(1) : null, doing: s.doing, safe: !!s.safe, own: !!s.own, pressAge: g.realTime - (M.pressT || 0), action: g.crimes && g.crimes.action ? { label: g.crimes.action.label, t: g.crimes.action.t, dur: g.crimes.action.dur, x: g.crimes.action.x, z: g.crimes.action.z } : null, freeze: g.crimes.freeze, busy: g.crimes.busy(), refusal: s.def.type === 'switch' ? g.roster.refusal(s.def.to) : null, state: g.state, fps: Math.round(rounds * 12 / ((performance.now() - t0) / 1000)) }; }
        const res = M.lastResult;
        if (M.screens.endShown) M.screens.endAct('ok');
        if (c) M.abort();
        g.noDraw = false;
        return { done: !c, log, info, res: res && { pass: res.pass, why: res.why }, rounds, ms: Math.round(performance.now() - t0) };
    }, id);
    console.log(id, JSON.stringify(r));
}
await o.browser.close();
console.log('errors', o.errors.slice(0, 5));
