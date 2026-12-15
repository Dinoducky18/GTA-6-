// Round 31 (hd look): before and after pictures, and the checks that go with them.
//
//   NH_HTML=<built file> NH_TAG=after timeout 900 node web/test/r31hd_shots.mjs
//   (NH_TAG=before with the build of main; NH_SPOT=x,z a place to picture first (00-spot); the pictures are small JPEGs in
//   web/test/shots/r31hd/<name>-<tag>.jpg)
//
// Pictures: a street with its trees, a shop from the street and inside, the body shop from the street and its hall inside.
// Checks (after only): the garage building is at least as big as the hall it holds (width, depth, height) and its door is in
// the middle of its front; no page errors.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startGame, installHelpers } from './lib/play.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots', 'r31hd');
fs.mkdirSync(shots, { recursive: true });
const TAG = process.env.NH_TAG || 'after';
const { browser, page, problems, wait } = await startGame({ shots, quality: process.env.NH_QUALITY || 'low', width: 960, height: 540, resScale: 0.8 });
await installHelpers(page);
const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}-${TAG}.jpg`), type: 'jpeg', quality: 72, timeout: 180000 }); console.log(`[r31hd] ${name}-${TAG}.jpg`); };
let fails = 0;
const check = (ok, what) => { console.log(`[r31hd] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };
const settle = async (n = 40) => { await wait(n); };
try {
    await page.evaluate(() => { const g = window.__NH; g.hour = 11; if (g.world.weather) g.world.weather.set('clear', true); g.ui.showHud(false); });
    // ---- (NH_SPOT=x,z) a place where something stood on a road before: seen from 12 m away and 7 m up
    if (process.env.NH_SPOT) {
        const [sx, sz] = process.env.NH_SPOT.split(',').map(Number);
        await page.evaluate(([x, z]) => { const g = window.__NH; window.T.foot(x + 14, z + 14, Math.atan2(-1, -1)); const cx = x + 9, cz = z + 9; g.debugCam = { x: cx, y: g.world.groundAt(x, z) + 7, z: cz, yaw: Math.atan2(x - cx, z - cz), pitch: -0.45 }; }, [sx, sz]);
        await settle(30); await shot('00-spot');
        await page.evaluate(() => { window.__NH.debugCam = null; });
    }
    // ---- a street with its trees: the nearest street tree to the player, seen along its street
    const st = await page.evaluate(() => {
        const g = window.__NH, P = g.playerPos(), plan = g.world.plan, city = g.world.city;
        let best = null, bd = 1e9;
        for (const ch of city.live.values()) for (const t of ch.trees || []) {
            const nr = plan.nearestRoad(t.x, t.z, 12); if (!nr) continue;
            const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd && nr.dist < 10) { bd = d; best = { t, nr }; }
        }
        if (!best) return null;
        const e = best.nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
        const cx = best.nr.x - dx * 18, cz = best.nr.z - dz * 18;
        window.T.foot(best.nr.x - dx * 30, best.nr.z - dz * 30, Math.atan2(dx, dz));
        window.T.cam(cx, g.world.groundAt(cx, cz) + 2.2, cz, Math.atan2(dx, dz), -0.05);
        return { x: Math.round(best.t.x), z: Math.round(best.t.z) };
    });
    if (st) { await settle(20); await shot('01-street-trees'); }
    // ---- a shop: the nearest clothes shop, store or restaurant the places know of: its front and its inside
    await page.evaluate(() => { const g = window.__NH; g.debugCam = null; });
    const shop = await page.evaluate(() => {
        const g = window.__NH, P = g.playerPos();
        const list = (g.places && g.places.list || []).filter((p) => /clothes|shop|store|barber|gun/.test(p.kind) && p.door);
        list.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
        const p = list[0]; if (!p) return null;
        const d = p.door, x = d.x + d.nx * 11, z = d.z + d.nz * 11;
        window.T.foot(d.x + d.nx * 3, d.z + d.nz * 3, Math.atan2(-d.nx, -d.nz));
        window.T.cam(x + d.nz * 3, g.world.groundAt(x, z) + 2.4, z - d.nx * 3, Math.atan2(-d.nx - d.nz * 0.25, -d.nz + d.nx * 0.25), 0.05);
        return { id: p.id, kind: p.kind, name: p.name };
    });
    if (shop) {
        console.log(`[r31hd] shop: ${shop.name} (${shop.kind})`);
        await settle(20); await shot('02-shop-front');
        await page.evaluate((id) => { const g = window.__NH; g.debugCam = null; const inf = g.interiors.info(id), d = inf.doors[0]; window.T.atDoor(id, 3); window.T.cam(d.x - d.nx * 0.9, inf.ground + 2.3, d.z - d.nz * 0.9, Math.atan2(-d.nx, -d.nz), -0.22); }, shop.id);
        await settle(30); await shot('03-shop-inside');
    }
    // ---- the body shop: from the street, then its hall inside
    await page.evaluate(() => { window.__NH.debugCam = null; });
    const site = await page.evaluate(() => {
        const g = window.__NH, W = g.workshop;
        const s = W.sites.find((x) => x.kind === 'body') || W.sites[0];
        const fwd = Math.atan2(s.ox, s.oz);
        window.T.foot(s.dx - s.ox * 9, s.dz - s.oz * 9, fwd);
        const cx = s.dx - s.ox * 17 + s.oz * 8, cz = s.dz - s.oz * 17 - s.ox * 8;
        window.T.cam(cx, s.y + 4.5, cz, Math.atan2(s.dx + s.ox * 8 - cx, s.dz + s.oz * 8 - cz), -0.08);
        return { name: s.name, kind: s.kind, shell: s.shell || null };
    });
    console.log(`[r31hd] body shop: ${site.name} (${site.kind})`);
    await settle(40); await shot('04-bodyshop-outside');
    if (TAG !== 'before') {
        const fit = await page.evaluate(() => {
            const W = window.__SBS_GARAGE, out = [];
            for (const s of W.sites) {
                // the city's buildings taken out for it: how far the farthest one's nearest edge is from the shell's middle
                let far = 0, n = 0;
                for (const b of s.cleared || []) { n++; far = Math.max(far, Math.max(0, Math.hypot(b.x - s.shell.x, b.z - s.shell.z) - Math.hypot(b.w, b.d) / 2)); }
                out.push({ w: s.shell && s.shell.w, d: s.shell && s.shell.d, h: s.shell && s.shell.h, cx: s.shell && s.shell.x, cz: s.shell && s.shell.z, dx: s.dx, dz: s.dz, ox: s.ox, oz: s.oz, cleared: n, far, host: s.shell && s.shell.host, near: s.hostDone });
            }
            return { sites: out, hall: W.constructor.HALL || null };
        });
        const { HALL, SHELL } = await import('../src/game/workshop.js').catch(() => ({}));
        void HALL; void SHELL;
        for (const s of fit.sites) {
            if (s.host) check(s.host.w >= 20.6 && s.host.d >= 17.6 && s.host.h >= 7, `garage set into a building of the city ${s.host.w.toFixed(1)} x ${s.host.d.toFixed(1)} x ${s.host.h.toFixed(1)} m: it holds the hall 20 x 17 x 6.4 m`);
            else check(s.w >= 20 + 0.6 && s.d >= 17 + 0.6 && s.h >= 6.4 + 0.6, `garage building of its own ${s.w?.toFixed(1)} x ${s.d?.toFixed(1)} x ${s.h?.toFixed(1)} m holds the hall 20 x 17 x 6.4 m${s.near ? '' : ' (not visited yet)'}`);
            // the door (dx, dz) is the middle of the front: the centre lies straight behind it, half the depth in
            const bx = s.dx + s.ox * s.d / 2, bz = s.dz + s.oz * s.d / 2;
            check(Math.hypot(bx - s.cx, bz - s.cz) < 0.05, 'its door is in the middle of its front, where the hall\'s door is');
            check(s.far <= Math.hypot(s.w, s.d) / 2 + 0.5, `the ${s.cleared} city building(s) taken out for it all stood where it stands`);
        }
    }
    // inside: a car driven in through the door (as web/test/garage.mjs)
    await page.evaluate(() => {
        const g = window.__NH, W = g.workshop, s = W.sites.find((x) => x.kind === 'body') || W.sites[0];
        g.debugCam = null;
        g.money = 250000;
        const yaw = Math.atan2(s.ox, s.oz), x = s.dx - s.ox * 11, z = s.dz - s.oz * 11;
        const car = g.spawnCar('muscle', x, z, yaw, { owned: true, paint: 0xc8102e, finish: 'metallic' });
        g.enterVehicle(car, true);
        window.__crawl = setInterval(() => { const c = g.vehicle; if (g.state !== 'playing' || !c) { clearInterval(window.__crawl); return; } const f = c.forward(new c.pos.constructor()); c.vel.x = f.x * 3; c.vel.z = f.z * 3; }, 30);
    });
    const inside = await page.waitForFunction(() => window.__NH.state === 'workshop', null, { timeout: 120000, polling: 200 }).then(() => true, () => false);
    if (inside) {
        await settle(30);
        // the hall from a corner by the door, its whole length in view
        await page.evaluate(() => { const g = window.__NH, H = g.workshop.hallPos; g.ui.hideAll && g.ui.hideAll(); g.debugCam = { x: H.x - 8.5, y: H.y + 4.2, z: H.z - 7.5, yaw: Math.atan2(8.5, 9), pitch: -0.28 }; });
        await settle(10); await shot('05-bodyshop-inside');
    }
    else console.log('[r31hd] (the car did not get into the garage in time: no inside picture)');
} catch (e) { console.log(`[r31hd] FAIL ${e.message}`); fails++; }
const errs = problems.filter((p) => !/network request/.test(p));
check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
await browser.close();
console.log(fails ? `[r31hd] ${fails} check(s) failed` : '[r31hd] passed');
process.exit(fails && TAG !== 'before' ? 1 : 0);
