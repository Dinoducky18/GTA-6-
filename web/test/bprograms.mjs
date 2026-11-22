// How many shader programs the buildings work compiles during play (it should be none:
// every program is compiled behind the loading screen, game.warmShaders()). Walks into a
// building, a car dealer and the gun store, breaks a window, brings a wall down and
// starts a fire, and prints renderer.info.programs after each.
//
//   node web/test/bprograms.mjs [quality]          NH_HTML=... for another build

import { startGame, installHelpers } from './lib/play.mjs';

const quality = process.argv[2] || 'low';
const deadline = setTimeout(() => { console.error('[bprograms] timed out'); process.exit(3); }, 8 * 60 * 1000);
let G = null, code = 0;
try {
    G = await startGame({ quality, width: 480, height: 270, resScale: 0.3 });
    const { page, wait } = G;
    const ev = (fn, a) => page.evaluate(fn, a);
    await installHelpers(page);
    await page.waitForFunction(() => window.__NH.interiors.reg.ready, null, { timeout: 120000 });
    const progs = () => ev(() => { const g = window.__NH; return { programs: g.renderer.info.programs.length, names: g.renderer.info.programs.map((p) => { let h = 0; for (let i = 0; i < p.cacheKey.length; i++) h = (h * 31 + p.cacheKey.charCodeAt(i)) | 0; return `${p.name}#${(h >>> 0).toString(36)}:${p.cacheKey.split(',').slice(-3).join(',')}`; }) }; });
    await wait(5);
    const p0 = await progs();
    console.log(`[bprograms] ${quality} at the start: ${p0.programs}`);
    let last = p0;
    const step = async (label, fn, frames = 30) => {
        await ev(fn);
        await page.waitForFunction(() => !window.__NH.interiors.jobs.length, null, { timeout: 120000 }).catch(() => {});
        await wait(frames);
        const p = await progs();
        if (process.env.NH_KEYS) console.log(await ev(() => window.__NH.renderer.info.programs.slice(-6).map((p) => p.name + ' ' + p.cacheKey.slice(0, 400)).join('\n')));
        const added = p.names.filter((n) => !last.names.includes(n));
        console.log(`[bprograms] ${label}: ${p.programs} (${p.programs - last.programs >= 0 ? '+' : ''}${p.programs - last.programs})${added.length ? ' new: ' + added.join(', ') : ''}`);
        if (p.programs > last.programs) code = 1;
        last = p;
    };
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } g.input.wantLock = false; g.hour = 21; });
    await step('inside a shop at night', () => { const g = window.__NH; const inf = T.find((i) => !i.special && i.use === 'shop' && i.w * i.d > 200, 1500); T.atDoor(inf.id, -3); });
    await step('inside a car dealer', () => { const g = window.__NH; const d = g.places.of('dealer')[0]; T.atDoor(d.id, -5); }, 80);
    await step('inside the gun store', () => { const g = window.__NH; const d = g.places.of('gunstore')[0]; T.atDoor(d.id, -3); });
    await step('a window broken, a wall knocked out, a fire', () => {
        const g = window.__NH; const inf = T.find((i) => !i.special && i.storeys >= 3 && i.storeys <= 6, 1500); const d = inf.doors[0];
        T.foot(d.x + d.nx * 14, d.z + d.nz * 14, Math.atan2(-d.nx, -d.nz));
        g.destruction.damageAt(d.x, inf.ground + 4.5, d.z, 1.5, 30, 'bullet', { byPlayer: true });
        g.destruction.blast(d.x + 3 * d.nz, inf.ground + 1.5, d.z - 3 * d.nx, 600, 5, {});
        g.destruction.ignite(inf.x, inf.ground + 1, inf.z);
    }, 60);
    await step('a grenade', () => { const g = window.__NH; g.progress.grenades = 1; g.explosives.cool = 0; g.explosives.throwGrenade(); }, 120);
    if (G.problems.length) { code = 2; for (const p of G.problems) console.error('[bprograms] ' + p.split('\n')[0]); }
} catch (e) { console.error('[bprograms] failed:', e.stack || e.message); code = 2; }
if (G) await G.browser.close();
clearTimeout(deadline);
process.exit(code);
