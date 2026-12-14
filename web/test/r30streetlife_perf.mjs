// Round 30 (street life): the cost of a busy street, before and after. The player stands on foot on a long pavement in a
// busy district at the given hour; the view turns slowly round (scenes start out of sight and then come into it); the
// game runs at a fixed 1/20 s a frame (software drawing is slow), the picture drawn every 2nd frame.
//
//   NH_HTML=<file> timeout 900 node web/test/r30streetlife_perf.mjs [quality=low] [hour=13] [warm=30] [secs=20]
//
// Prints one line of JSON: script time per frame (median, 95th; milliseconds), drawing time per drawn frame (median),
// draw calls, triangles, geometries, JS heap (MB), townsfolk, traffic, parked cars drawn, scenes going.
// This machine draws in software: compare builds with each other, not with a real graphics card.

import { startGame } from './lib/play.mjs';
import { DRIVE } from './lib/drive.mjs';

const quality = process.argv[2] || 'low', hour = Number(process.argv[3] || 13), warm = Number(process.argv[4] || 30), secs = Number(process.argv[5] || 20);
const G = await startGame({ quality, width: 960, height: 540 });
const { page, problems, wait } = G;
let out = null;
try {
    await page.evaluate(DRIVE);
    const where = await page.evaluate((hour) => {
        const g = window.__NH, D = window.__D, peds = g.peds, plan = g.world.plan, P = g.playerPos();
        if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
        g.hour = hour; g.settings.traffic = 1; g.settings.people = 1;
        if (g.street) g.street.gapUntil = g.realTime + 1e9;
        // the longest avenue pavement within 600 m of the start
        let best = null, bl = 0;
        for (const e of peds.walkEdges) {
            if (e.cls !== 0) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            if ((mx - P.x) ** 2 + (mz - P.z) ** 2 > 600 * 600) continue;
            const L = peds.inset1(e) - peds.inset0(e);
            if (L > bl) { bl = L; best = e; }
        }
        const pt = {}; peds.pave(best, 1, (peds.inset0(best) + peds.inset1(best)) / 2, pt);
        g.player.place(pt.x, g.world.groundAt(pt.x, pt.z, 1e9), pt.z, 0);
        g.player.setVisible(true);
        D.fixedStep(20); D.record(2);
        // (the view turns round once every 40 s of game time)
        const f = g.frame;
        g.frame = (s) => { if (g.rig) { g.rig.yaw += (2 * Math.PI / 40) / 20; g.rig.pitch = -0.05; } g.hour = window.__hour; return f(s); };
        window.__hour = hour;
        return { x: Math.round(pt.x), z: Math.round(pt.z), len: Math.round(bl) };
    }, hour);
    for (let i = 0; i < warm; i++) await wait(20);
    await page.evaluate(() => { window.__D.take(); window.__D.on = true; });
    for (let i = 0; i < secs; i++) await wait(20);
    out = await page.evaluate(async () => {
        const g = window.__NH, D = window.__D;
        D.on = false;
        const t = D.take(), s = [], d = [];
        for (let i = 0; i < t.rows.length; i += 5) { s.push(t.rows[i]); if (t.rows[i + 2]) d.push(t.rows[i + 1]); }
        s.sort((a, b) => a - b); d.sort((a, b) => a - b);
        const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
        // (the picture's counts: a frame drawn in full)
        g.noDraw = false; D.drawEvery = 0;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const i = g.renderer.info; if (window.gc) window.gc();
        const S = g.streetlife;
        let parked = 0; if (g.parked) g.parked.near(g.playerPos().x, g.playerPos().z, g.parked.radius, () => parked++);
        return { frames: s.length, scriptMed: +q(s, 0.5).toFixed(2), scriptP95: +q(s, 0.95).toFixed(2), drawMed: +q(d, 0.5).toFixed(1), draws: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures,
            heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, peds: g.peds ? g.peds.list.length : 0, traffic: g.traffic && g.traffic.agents ? g.traffic.agents.length : null, parkedNear: parked,
            scenes: S ? S.active.map((sc) => sc.kind) : [], made: S ? S.stats.made : 0 };
    });
    out.where = where; out.quality = quality; out.hour = hour; out.html = (process.env.NH_HTML || '').split('/').slice(-2).join('/');
    console.log('[r30perf] ' + JSON.stringify(out));
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await G.browser.close();
}
const bad = problems.filter((p) => !/network request/.test(p));
if (bad.length) { for (const p of bad) console.log('  - ' + p.split('\n')[0]); process.exit(1); }
