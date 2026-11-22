// The steps the buildings take to draw a building again (interiors.js steps()): how many
// of each kind, the longest, how many took over 4 ms, for opening ten buildings on the
// way down a street, a dealer, and bringing one down. Script times, so a rough guide on
// a loaded machine: run it twice.
//
//   node web/test/bsteps.mjs [quality]

import { startGame, installHelpers } from './lib/play.mjs';

const quality = process.argv[2] || 'low';
const deadline = setTimeout(() => { console.error('[bsteps] timed out'); process.exit(3); }, 8 * 60 * 1000);
let G = null, code = 0;
try {
    G = await startGame({ quality, width: 480, height: 270, resScale: 0.3 });
    const { page, wait } = G;
    const ev = (fn, a) => page.evaluate(fn, a);
    await installHelpers(page);
    await page.waitForFunction(() => window.__NH.interiors.reg.ready, null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } g.input.wantLock = false; g.noDraw = true; g.hour = 13; });
    const reset = () => ev(() => { const P = window.__NH.interiors.perf; P.steps = {}; P.max = 0; P.step = 0; window.__NH.destruction.perf.max = 0; });
    const show = async (label) => {
        const r = await ev(() => { const g = window.__NH, P = g.interiors.perf; const o = {}; for (const [k, v] of Object.entries(P.steps)) o[k] = `${v.n}x max ${v.max.toFixed(1)} >4ms ${v.over4}`; return { steps: o, update: +P.max.toFixed(1), destruction: +g.destruction.perf.max.toFixed(1) }; });
        console.log(`[bsteps] ${quality} ${label}: ${JSON.stringify(r)}`);
    };
    await reset();
    const ids = await ev(() => { const g = window.__NH, I = g.interiors, P = g.playerPos(); const out = []; for (const [id] of I.reg.byId) { const inf = I.info(id); if (inf && !inf.special && inf.doors.length && Math.hypot(inf.x - P.x, inf.z - P.z) < 900) out.push(id); if (out.length > 400) break; } return out.filter((_, i) => i % 37 === 0).slice(0, 10); });
    for (const id of ids) {
        await ev((id) => T.atDoor(id, 1.5), id);
        await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && o.shown && !o.job; }, id, { timeout: 60000 }).catch(() => {});
        await wait(4);
    }
    await show(`ten buildings opened (${ids.length})`);
    await reset();
    await ev(() => { const d = window.__NH.places.of('dealer')[1]; T.atDoor(d.id, -5); });
    await wait(120);
    await show('a dealer');
    await reset();
    const c = await ev(() => { const g = window.__NH, I = g.interiors; const inf = T.find((i) => !i.special && i.storeys >= 3 && i.storeys <= 6 && i.w < 24 && i.d < 24 && !I.open.has(i.id), 2500); const d = inf.doors[0]; T.foot(d.x + d.nx * 22, d.z + d.nz * 22, Math.atan2(-d.nx, -d.nz)); return { id: inf.id, x: inf.x, z: inf.z, w: inf.w, d: inf.d, ground: inf.ground, storeys: inf.storeys }; });
    await wait(10);
    // where the destruction's own frames go: the lumps and puffs, fire, the queue of blasts
    await ev(() => { const D = window.__NH.destruction; const W = D.parts = { fx: 0, fire: 0, ground: 0, n: 0 }; const fu = D.fx.update.bind(D.fx); D.fx.update = (...a) => { const t = performance.now(); fu(...a); W.fx = Math.max(W.fx, performance.now() - t); }; const sf = D.stepFire.bind(D); D.stepFire = (...a) => { const t = performance.now(); sf(...a); W.fire = Math.max(W.fire, performance.now() - t); }; });
    for (let k = 0; k < 40; k++) {
        const st = await ev(({ c, k }) => { const g = window.__NH; const a = k * 1.7; g.destruction.blast(c.x + Math.cos(a) * c.w * 0.5, c.ground + 1.5, c.z + Math.sin(a) * c.d * 0.5, 900, 7, { noFire: true }); return g.destruction.stateOf(c.id); }, { c, k });
        await wait(3);
        if (st.ruin) break;
    }
    await wait(30);
    await show(`a building of ${c.storeys} storeys brought down`);
    console.log('[bsteps] destruction update parts, longest (ms):', JSON.stringify(await ev(() => window.__NH.destruction.parts)));
    if (G.problems.length) { code = 2; for (const p of G.problems) console.error('[bsteps] ' + p.split('\n')[0]); }
} catch (e) { console.error('[bsteps] failed:', e.stack || e.message); code = 2; }
if (G) await G.browser.close();
clearTimeout(deadline);
process.exit(code);
