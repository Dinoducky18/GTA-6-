// Street life (game.streetlife, web/src/game/streetlife.js), played in the game.
//
//   node web/build.mjs --lite && node web/test/streetlife.mjs [part ...]      (NH_CITY=<id> for a city)
//
// Parts (all when none is named):
//   kinds    every kind of scene is made near the player: people are there, nobody and nothing stands on the
//            carriageway (everything at least 0.3 m in from the kerb), nobody stands inside a wall
//   react    a shot near a scene: its people run or duck as townsfolk do, and the scene breaks up; someone knocked
//            over leaves the scene; the player walking into an argument ends it
//   rules    the sites: a share of the pavements, the same every time; what a site shows follows the hour and the
//            rain; nothing by itself during the night's quiet hours for the daytime kinds
//   far      away from every scene nothing is left and the system's work per frame is next to nothing
//   auto     a walk about the centre in the afternoon: scenes start by themselves, at most the allowed number
//   shots    1280x720 JPEG pictures in web/test/shots/r22/people/street_<kind>.jpg (the Full build shows real people)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const city = process.env.NH_CITY || '';
const shotDir = path.resolve(here, 'shots', 'r22', 'people');
fs.mkdirSync(shotDir, { recursive: true });
const ALL = ['kinds', 'react', 'rules', 'far', 'auto', 'shots'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => (!parts.length && p !== 'shots') || parts.includes(p);
const KINDS = ['busk', 'film', 'photo', 'protest', 'queue', 'wedding', 'busstop', 'cab', 'scaffold', 'argue', 'jog', 'dog'];

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[streetlife] ${s}`);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}\n${(e.stack || '').split('\n').slice(0, 5).join('\n')}`); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|pointer lock|PointerLock/i.test(m.text())) console.log(`  console error: ${m.text().slice(0, 300)}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 240000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const draw = (on) => ev((v) => { window.__NH.noDraw = !v; }, on);

try {
    await page.goto(pathToFileURL(html).href + (city ? `?city=${city}` : ''));
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 600000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing', null, 600000);
    await draw(false);
    await frames(10);
    check(await ev(() => !!window.__NH.streetlife), 'game.streetlife is installed');
    // helpers in the page
    await ev(() => {
        const g = window.__NH, S = g.streetlife;
        window.__sl = {
            // everything quiet, the afternoon, no rain, no scene; the player on foot where the game started
            reset(hour = 15) {
                if (g.crimes && g.crimes.clearWanted) { try { g.crimes.clearWanted('test'); } catch (e) { /* */ } }
                if (g.police) g.police.wanted = 0;
                if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
                if (g.street) { g.street.clear(); g.street.gapUntil = g.realTime + 1e6; }
                if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
                for (const sc of S.active.slice()) S.drop(sc, true);
                g.hour = hour; const w = g.world.weather; if (w) w.rain = 0;
                S.hold = 0;
            },
            // a place on a wide pavement in a busy part, near where the game began
            spot() {
                const P = window.__sl.home, peds = g.peds, plan = g.world.plan;
                let best = null, bd = 1e12;
                for (const e of peds.walkEdges) {
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], L = peds.inset1(e) - peds.inset0(e);
                    if (L < 26 || e.cls > 1) continue;
                    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = (mx - P.x) ** 2 + (mz - P.z) ** 2;
                    if (d < bd) { bd = d; best = { x: mx, z: mz }; }
                }
                return best;
            },
            put(x, z) { g.player.pos.x = x; g.player.pos.z = z; g.player.pos.y = g.world.groundAt(x, z) + 0.1; if (g.player.vel) g.player.vel.set(0, 0, 0); },
            home: { x: g.playerPos().x, z: g.playerPos().z },
        };
        // (the townsfolk's own spawning is left on: scenes live among them)
    });
    const spot = await ev(() => window.__sl.spot());
    check(!!spot, `a long pavement near the start (${spot ? `${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}` : 'none'})`);
    const sites = await ev(() => { const S = window.__NH.streetlife; if (!S.sites) { S.plan(); S.makeProps(); } const z = {}; for (const s of S.sites) z[s.zone] = (z[s.zone] || 0) + 1; return { n: S.sites.length, edges: window.__NH.peds.walkEdges.length, z, props: Object.keys(S.inst || {}).length }; });
    log(`sites: ${sites.n} of ${sites.edges} pavements; by kind of place ${JSON.stringify(sites.z)}; ${sites.props} kinds of prop`);
    check(sites.n > 20, `the city has sites (${sites.n})`);

    const made = {};
    if (run('kinds') || run('shots')) {
        log('kinds');
        for (const kind of KINDS) {
            await ev(({ kind, p }) => { window.__sl.reset(kind === 'jog' ? 8 : 15); window.__sl.put(p.x + 14, p.z + 3); }, { kind, p: spot });
            await frames(3);
            const r = await ev(({ kind, p }) => {
                const g = window.__NH, S = g.streetlife, sc = S.force(kind, p.x, p.z);
                if (!sc) return null;
                const s = sc.site, d = S.debug().find((q) => q.kind === kind);
                // inside a wall? (a person-sized circle against the world's solid things)
                let inWall = 0;
                for (const m of sc.members) if (S.inWall(m)) inWall++;
                // on the carriageway? (nearer the road's middle line than half its width)
                let onRoad = 0;
                for (const m of sc.members) { const nr = g.world.plan.nearestRoad(m.x, m.z, 40); if (nr && nr.dist < s.half - 0.05) onRoad++; }
                return { n: d.n, props: d.props, minKerb: Math.min(...d.members.map((m) => m.kerb), 99), minPropKerb: Math.min(...d.propAt.map((m) => m.kerb), 99), inWall, onRoad, roles: d.members.map((m) => m.role).join(','), x: s.x, z: s.z, nx: s.nx, nz: s.nz, ux: s.ux, uz: s.uz, walk: s.walk, moving: kind === 'jog' || kind === 'dog' };
            }, { kind, p: spot });
            made[kind] = r;
            if (!check(!!r, `${kind}: a scene is made`)) continue;
            log(`  ${kind}: ${r.n} people (${r.roles}), ${r.props} props, nearest to the kerb ${r.minKerb.toFixed(2)} m (props ${r.minPropKerb === 99 ? '-' : r.minPropKerb.toFixed(2)} m)`);
            check(r.n >= 1, `${kind}: people are there (${r.n})`);
            check(r.onRoad === 0, `${kind}: nobody stands on the carriageway (${r.onRoad})`);
            if (!r.moving) check(r.minKerb >= 0.29, `${kind}: everyone at least 0.3 m in from the kerb (${r.minKerb.toFixed(2)})`);
            check(r.minPropKerb >= 0.2, `${kind}: every prop is on the pavement side of the kerb (${r.minPropKerb === 99 ? 'no props' : r.minPropKerb.toFixed(2)})`);
            check(r.inWall === 0, `${kind}: nobody stands inside a wall (${r.inWall})`);
            await frames(40);
            const later = await ev((kind) => { const d = window.__NH.streetlife.debug().find((q) => q.kind === kind); return d ? { n: d.n, modes: d.members.map((m) => m.mode).join(',') } : null; }, kind);
            check(!!later && later.n >= 1, `${kind}: still there after 40 frames (${later ? `${later.n}: ${later.modes}` : 'gone'})`);
            if (run('shots')) {
                await ev((r) => {
                    const g = window.__NH;
                    // (from the road side, a little to one side, looking at the scene)
                    const cx = r.x - r.nx * 8.5 + r.ux * 3.5, cz = r.z - r.nz * 8.5 + r.uz * 3.5;
                    g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 2.3, z: cz, yaw: Math.atan2(r.x - cx, r.z - cz), pitch: -0.12 };
                    g.settings.showFps = false;
                    window.__sl.put(r.x - r.nx * 13, r.z - r.nz * 13);
                }, r);
                await draw(true); await frames(70);
                await page.screenshot({ path: path.join(shotDir, `street_${city ? city + '_' : ''}${kind}.jpg`), type: 'jpeg', quality: 86, timeout: 600000 });
                await draw(false);
                await ev(() => { window.__NH.debugCam = null; });
            }
        }
    }

    if (run('react')) {
        log('react');
        // a shot by a crowd scene: they run or duck, and the scene ends
        for (const kind of ['busk', 'protest', 'queue', 'scaffold']) {
            await ev(({ p }) => { window.__sl.reset(15); window.__sl.put(p.x + 14, p.z + 3); }, { p: spot });
            await frames(3);
            const r = await ev(({ kind, p }) => {
                const g = window.__NH, S = g.streetlife, sc = S.force(kind, p.x, p.z);
                if (!sc) return null;
                window.__sc = sc; window.__who = sc.members.slice();
                return { n: sc.members.length, high: sc.members.filter((m) => m.scene && m.scene.deck).length };
            }, { kind, p: spot });
            if (!check(!!r && r.n >= 2, `${kind}: made for the reaction test (${r ? r.n : 0} people)`)) continue;
            await frames(20);
            await ev(() => { const g = window.__NH, sc = window.__sc, s = sc.site; g.peds.scare({ x: s.x, y: s.y, z: s.z }, 30); g.peds.scare({ x: s.x, y: s.y, z: s.z }, 30); });
            await frames(8);
            const a = await ev(() => { const who = window.__who; return { ran: who.filter((p) => p.mode === 'flee').length, duck: who.filter((p) => p.cower).length, n: who.length }; });
            check(a.ran + a.duck === a.n, `${kind}: everyone runs or ducks at a shot (${a.ran} run, ${a.duck} duck, of ${a.n})`);
            await until(() => !window.__NH.streetlife.active.includes(window.__sc), null, 60000).catch(() => {});
            const b = await ev(() => { const g = window.__NH, who = window.__who; return { over: !g.streetlife.active.includes(window.__sc), held: who.filter((p) => !p.gone && p.scene && !(p.scene.drop > 0)).length, maxY: Math.max(...who.filter((p) => !p.gone).map((p) => p.y - g.world.groundAt(p.x, p.z, p.y + 1))) }; });
            check(b.over, `${kind}: the scene breaks up`);
            check(b.held === 0, `${kind}: nobody is still held by the scene (${b.held})`);
            if (r.high) { await frames(90); const y = await ev(() => { const g = window.__NH; return Math.max(...window.__who.filter((p) => !p.gone).map((p) => p.y - g.world.groundAt(p.x, p.z, p.y + 1))); }); check(y < 0.3, `${kind}: the workers on the deck are down on the ground (${y.toFixed(2)} m above it)`); }
        }
        // someone in a scene is knocked over: they are no longer part of it
        await ev(({ p }) => { window.__sl.reset(15); window.__sl.put(p.x + 14, p.z + 3); }, { p: spot });
        const k = await ev(({ p }) => { const g = window.__NH, S = g.streetlife, sc = S.force('photo', p.x, p.z); if (!sc) return null; window.__sc = sc; const m = sc.members[0]; window.__m = m; g.peds.shoved(m, 1, 0); return { n: sc.members.length }; }, { p: spot });
        if (check(!!k, 'photo: made for the knock-over test')) {
            await frames(90);
            const a = await ev(() => ({ inScene: window.__sc.members.includes(window.__m), rec: !!window.__m.scene, mode: window.__m.mode }));
            check(!a.inScene && !a.rec, `someone knocked over has left the scene (${a.mode})`);
        }
        // the player walks into an argument: it ends
        await ev(({ p }) => { window.__sl.reset(15); window.__sl.put(p.x + 14, p.z + 3); }, { p: spot });
        const g2 = await ev(({ p }) => { const g = window.__NH, S = g.streetlife, sc = S.force('argue', p.x, p.z); if (!sc) return null; window.__sc = sc; sc.next = 1e9; const s = sc.site; window.__sl.put(s.x + s.nx * 0.5, s.z + s.nz * 0.5); return { n: sc.members.length }; }, { p: spot });
        if (check(!!g2, 'argue: made for the player test')) {
            await until(() => !window.__NH.streetlife.active.includes(window.__sc), null, 30000).catch(() => {});
            check(await ev(() => !window.__NH.streetlife.active.includes(window.__sc)), 'the argument ends when the player steps in');
        }
    }

    if (run('rules')) {
        log('rules');
        const r = await ev(() => {
            const g = window.__NH, S = g.streetlife;
            const a = S.sites.map((s) => `${s.e.id}:${s.side}:${s.t.toFixed(2)}`).join('|');
            S.sites = null; S.grid = new Map(); S.plan();
            const b = S.sites.map((s) => `${s.e.id}:${s.side}:${s.t.toFixed(2)}`).join('|');
            const count = (hour, rain) => { const c = {}; for (const s of S.sites) { const k = S.kindFor(s, hour, rain); if (k) c[k] = (c[k] || 0) + 1; } return c; };
            return { same: a === b, day: count(15, 0), night: count(3, 0), rain: count(15, 0.8), morning: count(8, 0) };
        });
        check(r.same, 'the sites are the same every time they are planned');
        log(`  at 15:00, dry: ${JSON.stringify(r.day)}`);
        log(`  at 08:00, dry: ${JSON.stringify(r.morning)}`);
        log(`  at 03:00, dry: ${JSON.stringify(r.night)}`);
        log(`  at 15:00, heavy rain: ${JSON.stringify(r.rain)}`);
        check(Object.keys(r.day).length >= 7, `in the afternoon at least seven kinds are about (${Object.keys(r.day).length})`);
        check(!r.night.busk && !r.night.protest && !r.night.wedding && !r.night.scaffold && !r.night.film && !r.night.queue, 'at three in the morning: no performers, protest, wedding, shoot, queue or building work');
        check(!r.rain.busk && !r.rain.wedding && !r.rain.photo && !r.rain.film, 'in heavy rain: no performers, wedding, tourists\' pictures or shoot');
        check((r.morning.jog || 0) > 0 && !(r.day.jog > 0), 'joggers in the morning, not in mid afternoon');
    }

    if (run('far')) {
        log('far');
        await ev(({ p }) => { window.__sl.reset(15); window.__sl.put(p.x + 14, p.z + 3); }, { p: spot });
        await ev(({ p }) => { const S = window.__NH.streetlife; window.__sc = S.force('busk', p.x, p.z); }, { p: spot });
        await frames(5);
        const before = await ev(() => window.__NH.streetlife.active.length);
        // 700 m away: the scene is dropped, its props hidden
        await ev(({ p }) => { const g = window.__NH; g.hour = 3; window.__sl.put(p.x + 700, p.z + 80); }, { p: spot });
        await until(() => !window.__NH.streetlife.active.includes(window.__sc), null, 60000).catch(() => {});
        await ev(() => { const S = window.__NH.streetlife; S.on = false; for (const sc of S.active.slice()) S.drop(sc, true); S.on = true; S.hold = 1e12; S.update(0.016, window.__NH); });
        const far = await ev(() => {
            const g = window.__NH, S = g.streetlife;
            let vis = 0; for (const k of Object.keys(S.inst || {})) if (S.inst[k].mesh.visible) vis++;
            // the cost of a frame with nothing near (the daytime kinds are off at this hour, so nothing starts)
            const t0 = performance.now(); for (let i = 0; i < 20000; i++) S.update(1 / 60, g); const ms = (performance.now() - t0) / 20000;
            S.hold = 0;
            return { active: S.active.length, gone: !S.active.includes(window.__sc), vis, ms, held: g.peds.list.filter((p) => p.scene).length };
        });
        check(before === 1 && far.gone, `a scene 700 m behind the player is dropped (${before} before)`);
        check(far.vis === 0, `no prop is drawn (${far.vis} meshes visible)`);
        log(`  cost with nothing near: ${(far.ms * 1000).toFixed(2)} microseconds a frame`);
        check(far.ms < 0.02, `the cost far away is next to nothing (${(far.ms * 1000).toFixed(2)} microseconds a frame, limit 20)`);
    }

    if (run('auto')) {
        log('auto');
        await ev(({ p }) => { window.__sl.reset(15.5); window.__sl.put(p.x, p.z); const S = window.__NH.streetlife; S.stats.made = 0; for (const s of S.sites) s.cool = 0; }, { p: spot });
        // a walk in a square of 300 m round the spot, 40 s of game time
        let maxActive = 0; const kinds = new Set();
        for (let k = 0; k < 40; k++) {
            await ev(({ p, k }) => { const a = k * 0.6, r = 60 + (k % 5) * 30; window.__sl.put(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); window.__NH.hour = 15.5; }, { p: spot, k });
            await frames(70);
            const a = await ev(() => window.__NH.streetlife.active.map((s) => s.kind));
            maxActive = Math.max(maxActive, a.length); a.forEach((x) => kinds.add(x));
        }
        const st = await ev(() => ({ ...window.__NH.streetlife.stats, peds: window.__NH.peds.list.length, max: window.__NH.peds.max }));
        log(`  scenes made by themselves: ${st.made} (${[...kinds].join(', ')}); most at once ${maxActive}; ${st.joined} passers-by joined, ${st.left} left; townsfolk ${st.peds}`);
        check(st.made >= 1, `scenes start by themselves on a walk about (${st.made})`);
        check(maxActive <= 3, `never more than three at once (${maxActive})`);
    }
} catch (e) {
    problems.push(`the test stopped: ${e.message}`);
    console.log(e);
} finally {
    await browser.close();
}
console.log(problems.length ? `\nFAILED (${problems.length}):\n  ${problems.join('\n  ')}` : '\nall street life checks passed');
process.exit(problems.length ? 1 : 0);
