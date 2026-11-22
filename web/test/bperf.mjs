// Draw calls, triangles and JS heap for the buildings work, one scene a run (each is a
// minute or two): the street where the game starts, inside a shop, on a tower floor,
// during and after a collapse; and the longest time the buildings' own update took in
// one frame while a building was opened and while one came down. The counts do not
// depend on the size of the window, so the window is small; the times are script time
// (performance.now() round the update), not frame times.
//
//   node web/test/bperf.mjs [quality] [street|shop|tower|collapse]      NH_HTML=... for another build

import { startGame, installHelpers } from './lib/play.mjs';

const quality = process.argv[2] || 'low';
const scene = process.argv[3] || 'street';
const deadline = setTimeout(() => { console.error('[bperf] timed out'); process.exit(3); }, 5 * 60 * 1000);
let G = null, code = 0;
try {
    G = await startGame({ quality, width: 480, height: 270, resScale: 0.3 });
    const { page, wait } = G;
    const ev = (fn, a) => page.evaluate(fn, a);
    const say = (...a) => console.log(`[bperf] ${quality}`, ...a);
    const sample = async (label, shot) => {
        await ev(() => { window.__NH.noDraw = false; });
        await wait(3);
        const s = await ev(() => { const g = window.__NH, i = g.renderer.info; if (window.gc) window.gc(); return { draws: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null }; });
        say(`${label}: ${JSON.stringify(s)}`);
        if (shot) await G.shot(shot);
        return s;
    };
    const has = await ev(() => !!window.__NH.interiors);
    if (scene === 'street' || !has) {
        // a fixed camera at eye height where the game starts, looking along the street
        await ev(() => { const g = window.__NH, p = g.playerPos(); g.debugCam = { x: p.x + 2.5, y: p.y + 1.2, z: p.z, yaw: g.vehicle.yaw, pitch: 0.05 }; });
        if (has) await page.waitForFunction(() => { const I = window.__NH.interiors; return I.reg.ready && I.list.length > 0 && !I.jobs.length; }, null, { timeout: 120000 }).catch(() => {});
        await wait(3);
        await sample('street', `perf_street_${quality}`);
        if (has) say(`open buildings: ${await ev(() => window.__NH.interiors.list.length)}`);
    } else {
        await installHelpers(page);
        await page.waitForFunction(() => window.__NH.interiors.reg.ready, null, { timeout: 120000 });
        const perf = () => ev(() => { const g = window.__NH; return { interiorsUpdate: +g.interiors.perf.max.toFixed(2), longestStep: `${g.interiors.perf.step.toFixed(2)} (${g.interiors.perf.stepName})`, destructionUpdate: +g.destruction.perf.max.toFixed(2) }; });
        const reset = () => ev(() => { const g = window.__NH; g.interiors.perf.max = 0; g.interiors.perf.step = 0; g.destruction.perf.max = 0; });
        await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } g.debugCam = null; g.input.wantLock = false; g.noDraw = true; g.hour = 13; });
        if (scene === 'shop') {
            // walking up to a shop that is not open yet: what its opening costs frame by frame, then the view inside
            const shop = await ev(() => { const g = window.__NH, I = g.interiors; const inf = T.find((i) => !i.special && i.use === 'shop' && !I.open.has(i.id) && i.w * i.d > 300 && I.reg.dist(i.id, g.player.pos.x, g.player.pos.z) > 40, 1200); const d = inf.doors[0]; T.foot(d.x + d.nx * 3, d.z + d.nz * 3, Math.atan2(-d.nx, -d.nz)); return { id: inf.id, w: inf.w, d: inf.d, storeys: inf.storeys }; });
            await reset();
            await page.waitForFunction((id) => { const o = window.__NH.interiors.open.get(id); return o && o.shown && !o.job; }, shop.id, { timeout: 120000 });
            await wait(20);
            say(`opening a ${shop.w.toFixed(0)} x ${shop.d.toFixed(0)} m shop building of ${shop.storeys} storeys, longest script time in one frame (ms): ${JSON.stringify(await perf())}`);
            await ev((id) => { const g = window.__NH, I = g.interiors, d = I.info(id).doors[0]; g.player.place(d.x - d.nx * 4, I.info(id).ground + 0.02, d.z - d.nz * 4, Math.atan2(-d.nx, -d.nz)); g.rig.yaw = Math.atan2(-d.nx, -d.nz); g.rig.pitch = -0.05; }, shop.id);
            await wait(10);
            await sample('inside a shop', `perf_shop_${quality}`);
        } else if (scene === 'tower') {
            const tower = await ev(() => { const g = window.__NH, I = g.interiors; const inf = T.find((i) => i.storeys >= 16, 2500); const o = I.ensure(inf.id, true); I.flush(o); const s = Math.min(inf.storeys - 2, 12); I.toStorey(o, s); I.flush(o); g.rig.pitch = -0.05; return { id: inf.id, storeys: inf.storeys, s }; });
            await wait(10);
            await sample(`floor ${tower.s} of a tower of ${tower.storeys} storeys`, `perf_tower_${quality}`);
        } else if (scene === 'collapse') {
            const c = await ev(() => { const g = window.__NH, I = g.interiors; const inf = T.find((i) => !i.special && i.storeys >= 3 && i.storeys <= 6 && i.w < 24 && i.d < 24 && !I.open.has(i.id), 2500); const d = inf.doors[0]; T.foot(d.x + d.nx * 22, d.z + d.nz * 22, Math.atan2(-d.nx, -d.nz)); g.rig.pitch = 0.1; return { id: inf.id, x: inf.x, z: inf.z, w: inf.w, d: inf.d, ground: inf.ground, storeys: inf.storeys }; });
            await wait(10);
            await sample('the building before', null);
            await ev(() => { window.__NH.noDraw = true; });
            await reset();
            let st = null, n = 0;
            for (let k = 0; k < 40; k++) {
                st = await ev(({ c, k }) => { const g = window.__NH; const a = k * 1.7; g.destruction.blast(c.x + Math.cos(a) * c.w * 0.5, c.ground + 1.5, c.z + Math.sin(a) * c.d * 0.5, 900, 7, { noFire: true }); return g.destruction.stateOf(c.id); }, { c, k });
                n++;
                await wait(3);
                if (st.ruin) break;
            }
            await wait(4);
            say(`a building of ${c.storeys} storeys brought down by ${n} charges (ruin: ${st.ruin}), longest script time in one frame (ms): ${JSON.stringify(await perf())}, lumps in the air ${await ev(() => window.__NH.destruction.fx.flying)}`);
            await sample('during the collapse', `perf_collapse_${quality}`);
            await ev(() => { window.__NH.noDraw = true; });
            await page.waitForFunction(() => window.__NH.destruction.fx.flying === 0, null, { timeout: 60000 }).catch(() => {});
            await sample('after the collapse', `perf_ruin_${quality}`);
        }
    }
    if (G.problems.length) { code = 1; for (const p of G.problems) console.error('[bperf] ' + p.split('\n')[0]); }
} catch (e) { console.error('[bperf] failed:', e.message); code = 1; }
if (G) await G.browser.close();
clearTimeout(deadline);
process.exit(code);
