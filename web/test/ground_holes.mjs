// Round 20 (drive): "ground that isn't drawn". The player's car is carried along the roads faster than any car
// drives (default 70 m/s, 250 km/h), far across the map and back, at the frame rate of a modest computer (30 frames
// a second of game time, so the streaming gets 30 turns a second, not 60). Every few frames:
//   1. rays from the camera through the lower part of the picture: each ray that meets the land or the sea within
//      1,000 m must hit something that is drawn there (a terrain chunk, the far ring's land, the water). A ray that
//      hits nothing is a HOLE: the sky shows through;
//   2. close to the camera (300 m) the ray must hit the detailed terrain, not the far ring's coarse land, which lies
//      2.5 m lower and is only meant for the distance ("low ground");
//   3. the road under the car and 60 and 120 m ahead of it along the route must be drawn (a road mesh of a streamed
//      chunk within 1.5 m of the real ground): the car must never outrun its road.
// A picture is saved for the first few failures of each kind (web/test/shots/ground/).
//
//   NH_HTML=<file> timeout 2400 node web/test/ground_holes.mjs [--quality medium] [--speed 70] [--km 14] [--fps 30] [--out name.json] [--measure-only]
//
// Exit code 1 when there is a hole, low ground near the camera, or a missing road (unless --measure-only).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { DRIVE } from './lib/drive.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'medium'), speed = +arg('speed', 70), km = +arg('km', 6), fps = +arg('fps', 30);
const alt = +arg('alt', 0);
const shots = path.join(here, 'shots', 'ground'); fs.mkdirSync(shots, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const out = { html: path.basename(html), quality, speed, km, fps, legs: {} };
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[ground] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality, { resScale: 0.5, weather: 'clear' }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    if (process.env.NH_VERBOSE) console.log('  playing');
    await page.evaluate(DRIVE);
    await page.evaluate(([fps, alt]) => {
        const g = window.__NH, D = window.__D;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        D.car(); D.fixedStep(fps); D.record(30);
        D.start = { x: g.vehicle.pos.x, z: g.vehicle.pos.z };
        // (nothing may end the trip: no police, no damage)
        D.G = { checks: 0, rays: 0, holes: 0, low: 0, worstGap: 0, roadChecks: 0, roadMissing: 0, events: [], n: 0, want: null };
        const every = Math.max(1, Math.round(fps * 0.75));
        D.onFrame = () => {
            const G = D.G, v = g.vehicle; if (!v || D.done) return;
            // (--alt: seen from a helicopter's height above the car, looking ahead and down)
            if (alt > 0) { const f = v.forward ? v.forward(new v.pos.constructor()) : { x: 0, z: 1 }; g.debugCam = { x: v.pos.x - f.x * 30, y: v.pos.y + alt, z: v.pos.z - f.z * 30, yaw: Math.atan2(-f.x, -f.z), pitch: -0.6 }; }
            if (++G.n % every) return;
            const r = D.groundCheck(1000, 7, 4);
            G.checks++; G.rays += r.rays; G.holes += r.holes; G.low += r.low; if (r.worstGap > G.worstGap) G.worstGap = r.worstGap;
            let ev = null;
            if (r.holes) ev = { kind: 'hole', n: r.holes, where: r.where };
            else if (r.low) ev = { kind: 'low ground', n: r.low };
            // the road: under the car and ahead of it along the route
            const P = D.pts, C = D.cum;
            for (const ahead of [0, 60, 120]) {
                const s = D.railS + ahead; let i = D.railI || 0; while (i < C.length - 2 && C[i + 1] < s) i++;
                if (s >= C[C.length - 1]) continue;
                const a = P[i], b = P[i + 1], t = (s - C[i]) / (C[i + 1] - C[i] || 1), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
                // (not on a bridge's deck or over water: those are other meshes; and only the land's own roads)
                if (g.world.plan.heightAt(x, z) < g.world.waterLevelAt(x, z) + 0.3 || Math.abs(g.world.groundAt(x, z, 1e9) - g.world.plan.heightAt(x, z)) > 0.3) continue;
                G.roadChecks++;
                // (a spot of the route that is on a road of the plan: within its half width of an edge)
                const nr = g.world.plan.nearestRoad(x, z, 6); if (!nr) continue;
                const ry = D.roadUnder(x, z);
                if (ry !== ry) { G.roadMissing++; if (!ev) ev = { kind: 'road missing', ahead, at: [Math.round(x), Math.round(z)] }; }
            }
            if (ev) { ev.pos = [Math.round(v.pos.x), Math.round(v.pos.z)]; ev.frame = G.n; const st = g.world.stream.stats; ev.stream = `${st.full} full, ${st.sil} far`; if (G.events.length < 60) G.events.push(ev); G.want = ev.kind; }
        };
    }, [fps, alt]);
    if (process.env.NH_VERBOSE) console.log('  set up');
    const legs = [['out', false], ['back', true]];
    const taken = {};
    for (const [name, back] of legs) {
        const info = await page.evaluate(([back, km, speed]) => {
            const g = window.__NH, D = window.__D;
            let pts;
            if (!back) { const x0 = g.vehicle.pos.x, z0 = g.vehicle.pos.z; pts = D.route((nd, l) => (l < 2000 ? -1 : Math.hypot(nd.x - x0, nd.z - z0)), km * 1000); }
            else { const x0 = D.start.x, z0 = D.start.z; pts = D.route((nd) => -Math.hypot(nd.x - x0, nd.z - z0), 60000); }
            D.rail(pts, speed);
            Object.assign(D.G, { checks: 0, rays: 0, holes: 0, low: 0, worstGap: 0, roadChecks: 0, roadMissing: 0, events: [], want: null });
            D.on = true;
            return { metres: Math.round(D.cum[D.cum.length - 1]), from: [Math.round(pts[0].x), Math.round(pts[0].z)], to: [Math.round(pts[pts.length - 1].x), Math.round(pts[pts.length - 1].z)] };
        }, [back, km, speed]);
        if (process.env.NH_VERBOSE) console.log('  route', JSON.stringify(info));
        // (pictures of the first failures of each kind, taken as they happen)
        for (;;) {
            const st = await page.evaluate(() => { const D = window.__D, w = D.G.want; D.G.want = null; return { done: D.done, want: w, s: Math.round(D.railS), state: window.__NH.state, frames: window.__NH.stats.frames, mode: window.__NH.mode, on: D.on, bg: window.__NH.bg && window.__NH.bg.state }; });
            if (st.want && (taken[st.want] || 0) < 4) { taken[st.want] = (taken[st.want] || 0) + 1; await page.evaluate(() => { window.__NH.noDraw = false; window.__D.drawEvery = 1; }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(shots, `${quality}-${name}-${st.want.replace(/ /g, '_')}-${taken[st.want]}.png`) }).catch(() => {}); await page.evaluate(() => { window.__D.drawEvery = 30; }); }
            if (st.done) break;
            if (process.env.NH_VERBOSE) console.log(`  ... ${st.s} m ${st.state} ${st.frames} ${st.mode} ${st.on} ${st.bg}`);
            await page.waitForTimeout(400);
        }
        const r = await page.evaluate(() => { const D = window.__D; D.on = false; const G = D.G, st = window.__NH.world.stream.stats; return { checks: G.checks, rays: G.rays, holes: G.holes, low: G.low, worstGap: G.worstGap, roadChecks: G.roadChecks, roadMissing: G.roadMissing, events: G.events.slice(0, 30), streamMax: +st.max.toFixed(1), terrainMeshes: window.__NH.world.city.terrain.made }; });
        out.legs[name] = { ...info, ...r };
        console.log(`[ground] ${quality}, ${name}: ${info.metres} m at ${speed} m/s (${fps} fps): ${r.checks} looks, ${r.rays} rays at the ground: ${r.holes} holes, ${r.low} on the far ring's low ground within 300 m; road drawn under and ahead of the car: ${r.roadChecks - r.roadMissing} of ${r.roadChecks} (${r.roadMissing} missing)`);
        for (const e of r.events.slice(0, 8)) console.log(`  ${e.kind} at ${e.pos}${e.ahead !== undefined ? ` (${e.ahead} m ahead)` : ''}${e.n ? ` x${e.n}` : ''}${e.where ? ' ' + JSON.stringify(e.where.slice(0, 3)) : ''} | ${e.stream}`);
        if (!flag('measure-only') && (r.holes || r.low || r.roadMissing)) code = 1;
    }
    // Fast travel: the car is put down at the far ends of the road map (north, south, east, west and the furthest
    // from the start), and the ground is looked at in the very next frames, before the streaming has caught up.
    if (!flag('no-teleport')) {
        const tp = await page.evaluate(async () => {
            const g = window.__NH, D = window.__D, N = g.world.plan.nodes;
            D.on = false; D.done = true; D.onFrame = null; g.debugCam = null;
            const pick = (f) => N.reduce((b, n) => (f(n) > f(b) ? n : b), N[0]);
            const x0 = D.start.x, z0 = D.start.z;
            const spots = [['north', pick((n) => -n.z)], ['south', pick((n) => n.z)], ['east', pick((n) => n.x)], ['west', pick((n) => -n.x)], ['furthest', pick((n) => Math.hypot(n.x - x0, n.z - z0))]];
            const out = [];
            const frames = (k) => new Promise((res) => { const f0 = g.stats.frames; const iv = setInterval(() => { if (g.stats.frames - f0 >= k) { clearInterval(iv); res(); } }, 30); });
            for (const [name, n] of spots) {
                const at = D.putOnRoad(n.x, n.z);
                const r = { name, at: [Math.round(at.x), Math.round(at.z)], looks: [] };
                let seen = 0;
                for (const k of [2, 6, 20, 60]) {
                    await frames(k - seen); seen = k;
                    const c = D.groundCheck(1000, 7, 4), ry = D.roadUnder(g.vehicle.pos.x, g.vehicle.pos.z);
                    r.looks.push({ frame: k, rays: c.rays, holes: c.holes, low: c.low, road: ry === ry });
                }
                out.push(r);
            }
            return out;
        });
        out.teleports = tp;
        for (const t of tp) {
            const holes = t.looks.reduce((a, l) => a + l.holes, 0), low = t.looks.reduce((a, l) => a + l.low, 0);
            console.log(`[ground] ${quality}, fast travel to the ${t.name} (${t.at}): holes ${holes}, low ground ${low}; road under the car after 2 / 6 / 20 / 60 frames: ${t.looks.map((l) => (l.road ? 'yes' : 'NO')).join(' / ')}`);
            if (!flag('measure-only') && (holes || low || !t.looks[t.looks.length - 1].road)) code = 1;
        }
    }
} catch (e) { console.error('[ground] failed', e.message); code = 1; }
finally { await browser.close(); }
fs.writeFileSync(path.join(here, arg('out', 'ground_holes.json')), JSON.stringify(out, null, 1));
console.log(code ? '[ground] FAILED' : '[ground] passed');
process.exit(code);
