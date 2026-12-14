// Street life, round 30 (web/src/game/streetlife30.js): the new scenes, played in the game.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 1500 node web/test/streetlife30.mjs [part ...]
//   (NH_CITY=<id> for a city)
//
// Parts (all but shots when none is named):
//   kinds    every new kind is made near the player: people are there; nobody stands on the carriageway (the riders and
//            the beach aside, everyone at least 0.3 m in from the kerb); props stay out of the traffic lanes (the parking
//            lane is allowed: cones, a hole, a digger); scene vehicles stand in the parking lane; nobody inside a wall;
//            no child in any scene; when the scene goes, its vehicles go and the parked cars it hid come back
//   view     a scene never starts in the player's sight nearer than 100 m
//   mix      every city's rules give a varied mix through the day (counts of what the sites would show at 9, 13, 18, 23 h)
//   traffic  real traffic passing road works, a police stop and an ambulance slows to the zone's speed and moves over
//            (away from the kerb); the zones are there for the traffic while the scenes are
//   sound    the scenes near the listener make sounds through the audio system's pool (road works, club, market)
//   shots    1280x720 JPEG pictures of each new kind in web/test/shots/r30streetlife/kind_<city>_<kind>.jpg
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
const shotDir = path.resolve(here, 'shots', 'r30streetlife');
fs.mkdirSync(shotDir, { recursive: true });
const ALL = ['kinds', 'view', 'mix', 'traffic', 'sound', 'shots'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => (!parts.length && p !== 'shots') || parts.includes(p);
const KINDS = (process.env.NH_KINDS || 'vendor,foodtruck,roadworks,site,delivery,garbage,stop,medic,tow,cafe,market,club,beach,ride').split(',');
const HOUR = { garbage: 8, club: 23, delivery: 9, roadworks: 10, site: 10, market: 10, beach: 13, ride: 9, foodtruck: 12.5, vendor: 9 };

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[streetlife30] ${s}`);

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
    await ev(() => {
        const g = window.__NH, S = g.streetlife;
        if (!S.sites) { S.plan(); S.makeProps(); }
        window.__sl = {
            reset(hour = 15) {
                if (g.crimes && g.crimes.clearWanted) { try { g.crimes.clearWanted('test'); } catch (e) { /* */ } }
                if (g.police) g.police.wanted = 0;
                if (g.street) { g.street.clear(); g.street.gapUntil = g.realTime + 1e6; }
                if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
                for (const sc of S.active.slice()) S.drop(sc, true);
                g.hour = hour; const w = g.world.weather; if (w) w.rain = 0;
                S.hold = 1e9;      // (no scene by itself while a kind is tested)
            },
            spot(zone) {
                const P = window.__sl.home, peds = g.peds, plan = g.world.plan;
                let best = null, bd = 1e12;
                if (zone) { for (const s of S.sites) { if (s.zone !== zone) continue; const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; best = { x: s.x, z: s.z }; } } return best; }
                for (const e of peds.walkEdges) {
                    const A = plan.nodes[e.a], B = plan.nodes[e.b], L = peds.inset1(e) - peds.inset0(e);
                    if (L < 30 || e.cls > 1) continue;
                    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = (mx - P.x) ** 2 + (mz - P.z) ** 2;
                    if (d < 90 * 90) continue;      // (away from the player's own car at the start)
                    if (d < bd) { bd = d; best = { x: mx, z: mz }; }
                }
                return best;
            },
            put(x, z) { g.player.pos.x = x; g.player.pos.z = z; g.player.pos.y = g.world.groundAt(x, z) + 0.1; if (g.player.vel) g.player.vel.set(0, 0, 0); },
            home: { x: g.playerPos().x, z: g.playerPos().z },
        };
    });
    const spot = await ev(() => window.__sl.spot());
    check(!!spot, `a long pavement with parking near the start (${spot ? `${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}` : 'none'})`);

    if (run('kinds') || run('shots')) {
        log('kinds');
        for (const kind of KINDS) {
            let p = spot;
            if (kind === 'beach') p = await ev(() => window.__sl.spot('beach'));
            if (!p) { log(`  ${kind}: no place for it in this city (skipped)`); continue; }
            await ev(({ kind, p, h }) => { window.__sl.reset(h); window.__sl.put(p.x + 14, p.z + 3); }, { kind, p, h: HOUR[kind] ?? 15 });
            await frames(3);
            const r = await ev(({ kind, p }) => {
                const g = window.__NH, S = g.streetlife;
                let sc = null;
                S.wantBike = kind === 'ride' ? true : undefined;
                for (let k = 0; k < 6 && !sc; k++) sc = S.force(kind, p.x + k * 7, p.z - k * 5);
                S.wantBike = undefined;
                if (!sc) return null;
                window.__sc = sc;
                const s = sc.site, d = S.debug().find((q) => q.kind === kind);
                let inWall = 0, onRoad = 0, child = 0, cyc = 0, cycOk = 0;
                for (const m of sc.members) { if (S.inWall(m) && !(m.scene && (m.scene.body === 'down' || m.scene.off))) inWall++; const nr = g.world.plan.nearestRoad(m.x, m.z, 40); if (nr && nr.dist < s.half - 0.05 && !(m.scene && m.scene.road)) onRoad++; if (m.scene && m.scene.road) { cyc++; const dirOk = m.scene.dir === (s.side > 0 ? 1 : -1); if (nr && nr.dist < s.half - 0.1 && nr.dist > s.half - (s.park || 0) - 2.2 && dirOk) cycOk++; } if (m.child || m.kid || (m.look && (m.look.child || m.look.kid))) child++; }
                const lanes = s.half - (s.park || 0);       // (from the road's middle to the parking lane's inner edge)
                let inLanes = 0, carsInPark = 0;
                for (const q of sc.props) { const nr = g.world.plan.nearestRoad(q.x, q.z, 40); if (nr && nr.dist < lanes - 0.3 && q.k !== 'beacon') inLanes++; }
                for (const c of sc.cars || []) { const nr = g.world.plan.nearestRoad(c.x, c.z, 40); if (nr && nr.dist > lanes - 0.4 && nr.dist < s.half + 0.2) carsInPark++; }
                return { cyc, cycOk, n: d.n, props: d.props, cars: (sc.cars || []).length, carsInPark, hid: (sc.hid || []).length, minKerb: Math.min(...d.members.map((m) => m.kerb), 99), inWall, onRoad, inLanes, child, roles: d.members.map((m) => m.role).join(','),
                    x: s.x, z: s.z, nx: s.nx, nz: s.nz, ux: s.ux, uz: s.uz, walk: s.walk, loose: kind === 'ride' || kind === 'beach' };
            }, { kind, p });
            if (!check(!!r, `${kind}: a scene is made`)) continue;
            log(`  ${kind}: ${r.n} people (${r.roles}), ${r.props} props, ${r.cars} vehicles (${r.hid} parked cars moved aside), nearest to the kerb ${r.minKerb.toFixed(2)} m`);
            check(r.n >= 1, `${kind}: people are there (${r.n})`);
            check(r.onRoad === 0, `${kind}: nobody stands on the carriageway (${r.onRoad})`);
            if (!r.loose) check(r.minKerb >= 0.29, `${kind}: everyone at least 0.3 m in from the kerb (${r.minKerb.toFixed(2)})`);
            check(r.inLanes === 0, `${kind}: no prop in the traffic lanes (${r.inLanes})`);
            check(r.carsInPark === r.cars, `${kind}: its vehicles stand in the parking lane (${r.carsInPark} of ${r.cars})`);
            check(r.inWall === 0, `${kind}: nobody stands inside a wall (${r.inWall})`);
            check(r.child === 0, `${kind}: no child in the scene (${r.child})`);
            if (r.cyc) check(r.cycOk === r.cyc, `${kind}: cyclists ride in the road at its kerb edge, with the traffic (${r.cycOk} of ${r.cyc})`);
            await frames(40);
            const later = await ev((kind) => { const d = window.__NH.streetlife.debug().find((q) => q.kind === kind); return d ? { n: d.n, modes: d.members.map((m) => m.mode).join(',') } : null; }, kind);
            check(!!later && later.n >= 1, `${kind}: still there after 40 frames (${later ? `${later.n}: ${later.modes}` : 'gone'})`);
            if (run('shots')) {
                await ev((r) => {
                    const g = window.__NH;
                    const back = r.loose && r.walk < 3 ? -6 : -10.5;
                    const cx = r.x + r.nx * back + r.ux * 5, cz = r.z + r.nz * back + r.uz * 5;
                    g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 2.6, z: cz, yaw: Math.atan2(r.x - cx, r.z - cz), pitch: -0.14 };
                    g.settings.showFps = false;
                    window.__sl.put(r.x - r.nx * 15, r.z - r.nz * 15);
                }, r);
                await draw(true); await frames(70);
                await page.screenshot({ path: path.join(shotDir, `kind_${city || 'miami'}_${kind}.jpg`), type: 'jpeg', quality: 84, timeout: 600000 });
                await draw(false);
                await ev(() => { window.__NH.debugCam = null; });
            }
            // the scene goes: its vehicles go, the parked cars come back
            const gone = await ev(() => {
                const g = window.__NH, S = g.streetlife, sc = window.__sc, cars = (sc.cars || []).slice(), hid = (sc.hid || []).slice();
                S.drop(sc, true);
                let left = 0; for (const c of cars) { const b = g.parked.buckets.get(g.parked.key(c.x, c.z)); if (b && b.includes(c)) left++; }
                return { left, back: hid.filter((c) => !c.taken).length, hid: hid.length };
            });
            check(gone.left === 0 && gone.back === gone.hid, `${kind}: after it, no scene vehicle is left and the ${gone.hid} parked cars are back (${gone.left} left, ${gone.back} back)`);
        }
    }

    if (run('view')) {
        log('view');
        // walk the player along with the camera ahead: a minute of game; every scene that starts is out of sight or far
        const r = await ev(async () => {
            const g = window.__NH, S = g.streetlife;
            window.__sl.reset(13); S.hold = 0;
            const seen = [];
            const start = S.start.bind(S);
            S.start = (s, kind) => { const d = Math.hypot(s.x - g.camera.position.x, s.z - g.camera.position.z); seen.push({ kind, d: Math.round(d), inView: S.inView(s.x, s.z, 0) }); return start(s, kind); };
            window.__seen = seen;
            return true;
        });
        void r;
        for (let k = 0; k < 6; k++) { await ev(({ p, k }) => { window.__sl.put(p.x + k * 20, p.z + k * 3); }, { p: spot, k }); await frames(60); }
        const seen = await ev(() => window.__seen);
        log(`  started: ${seen.map((q) => `${q.kind}@${q.d}m${q.inView ? ' (in view)' : ''}`).join(', ') || 'none'}`);
        check(seen.every((q) => !q.inView || q.d >= 99), `no scene starts in sight nearer than 100 m (${seen.filter((q) => q.inView && q.d < 99).length} did)`);
    }

    if (run('traffic')) {
        log('traffic');
        for (const kind of ['roadworks', 'stop', 'medic']) {
            await ev(({ p, h }) => { window.__sl.reset(h); window.__sl.put(p.x + 14, p.z + 3); window.__NH.settings.traffic = 1.6; }, { p: spot, h: 11 });
            await frames(3);
            const ok = await ev(({ kind, p }) => {
                const g = window.__NH, S = g.streetlife;
                let sc = null; for (let k = 0; k < 6 && !sc; k++) sc = S.force(kind, p.x + k * 7, p.z - k * 5);
                if (!sc) return null;
                window.__sc = sc; window.__tz = { n: 0, maxOver: -9, side: 0, sideN: 0, zones: 0 };
                // (each frame: the cars beside the zone, on its side of the road)
                const T = window.__tz, f = g.frame.bind(g);
                window.__tf = window.__tf || f;
                g.frame = (st) => { const r = window.__tf(st); const Z = S.zones || []; T.zones = Math.max(T.zones, Z.length); for (const zn of Z) { if (zn.p) continue; for (const a of g.traffic.agents) { if (a.tier >= 2) continue; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), dx = zn.x - a.x, dz = zn.z - a.z, ahead = dx * fx + dz * fz, right = -dx * fz + dz * fx; if (Math.abs(ahead) > zn.half || right < 0.6 || right > 6.5) continue; T.n++; T.maxOver = Math.max(T.maxOver, a.v - zn.v); T.side += a.side || 0; T.sideN++; } } return r; };
                // (the player out of the road, away to the side: the cars are not held up by them)
                const s = sc.site; window.__sl.put(s.x + s.nx * 30, s.z + s.nz * 30);
                return true;
            }, { kind, p: spot });
            if (!check(!!ok, `${kind}: made for the traffic test`)) continue;
            await frames(900);
            const T = await ev(() => { const g = window.__NH; g.frame = window.__tf; return window.__tz; });
            check(T.zones >= 1, `${kind}: the traffic has a zone to slow for (${T.zones})`);
            if (T.n) {
                check(T.maxOver <= 1.5, `${kind}: cars passing go no faster than the zone's speed (+1.5 m/s at most: ${T.maxOver.toFixed(1)} over, ${T.n} car-frames)`);
                check(T.side / T.sideN < -0.25, `${kind}: cars passing move over, away from the kerb (${(T.side / T.sideN).toFixed(2)} m on average)`);
            } else log(`  ${kind}: no traffic went past in 900 frames (not judged)`);
        }
    }

    if (run('sound')) {
        log('sound');
        const A = await ev(() => { const a = window.__NH.audio; return !!(a && a.ok); });
        if (!A) log('  the audio is off in this browser (not judged)');
        else for (const [kind, h] of [['roadworks', 11], ['club', 23], ['market', 10]]) {
            await ev(({ p, h }) => { window.__sl.reset(h); window.__sl.put(p.x + 14, p.z + 3); }, { p: spot, h });
            await frames(3);
            const ok = await ev(({ kind, p }) => { const g = window.__NH, S = g.streetlife; let sc = null; for (let k = 0; k < 6 && !sc; k++) sc = S.force(kind, p.x + k * 7, p.z - k * 5); if (!sc) return false; const s = sc.site; window.__sl.put(s.x - s.nx * 6, s.z - s.nz * 6); window.__p0 = S.sounds.stats.played; return true; }, { kind, p: spot });
            if (!check(ok, `${kind}: made for the sound test`)) continue;
            await frames(400);
            const n = await ev(() => window.__NH.streetlife.sounds.stats.played - window.__p0);
            check(n >= 2, `${kind}: its sounds play near it (${n})`);
        }
    }

    if (run('mix')) {
        log('mix');
        const m = await ev(() => {
            const S = window.__NH.streetlife, out = {};
            for (const h of [9, 13, 18, 23]) { const c = {}; for (const s of S.sites) { const k = S.kindFor(s, h, 0); if (k) c[k] = (c[k] || 0) + 1; } out[h] = c; }
            return { out, sites: S.sites.length };
        });
        for (const [h, c] of Object.entries(m.out)) log(`  ${h} h: ${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
        check(Object.keys(m.out[13]).length >= 10, `a varied mix at 13 h (${Object.keys(m.out[13]).length} kinds)`);
        check(!m.out[23].roadworks && !m.out[23].garbage, 'no road works or bin rounds at 23 h');
        check(!m.out[13].club, 'no club queues at 13 h');
    }
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
    console.log(e.stack || e);
} finally {
    await browser.close();
}
if (problems.length) { console.log(`\n${problems.length} problem(s):`); for (const p of problems) console.log('  - ' + p.split('\n')[0]); process.exit(1); }
console.log('\nall round 30 street life checks passed');
