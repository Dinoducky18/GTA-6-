// Round 31 (AI and animation polish): how smooth and how sensible the people and the traffic look in the running game,
// measured on a busy junction of a city for `secs` seconds (the player standing on the corner).
//
//   NH_HTML=<file> NH_CITY=<id> timeout 900 node web/test/r31ai.mjs [--secs 60] [--json out.json] [--check 1]
//
// What is counted (near the player: people within 40 m, cars within 90 m):
//   people  pedSnap     a walker's heading turning faster than 9 rad/s by over 20 degrees in a frame (a snap), a minute each
//           pedWall     a sighting of someone standing inside a wall or a building by more than 12 cm
//           pedOverlap  a sighting of two people (standing or walking) closer than 0.45 m (one inside the other)
//           pedZig      a walker's sideways wobble: heading reversals over 8 degrees within half a second, a minute each
//   traffic carSnap     a car's heading turning faster than a 4 m circle allows (at least 1.3 rad/s) by over 0.05 rad in a frame (a snap)
//           carHard     a car going over 3 m/s slowing by more than 9 m/s2 in one frame (a stop dead)
//           carSpeedErr in a turn, the car's real speed against the speed it believes it has (bigger: it surges and drags)
//           stuck       cars stuck over 15 s at the end; jam: cars standing over 20 s with no light or queue to wait for
//           overlaps    pairs of cars one inside the other by more than 0.35 m
// With --check 1 the numbers are compared against the round 31 limits (exit code 1 on a miss). They are set between
// main's numbers and round 31's over five cities (REPORT-sbs-r31-ai-anim 3.1), with room for one run to the next:
//   snaps under 6 a walker-minute (main 9 to 17), overlaps under 12 % (main 13 to 26 %), stop-deads under 4 a
//   car-minute (noisy: main 1.0 to 4.8, round 31 0.2 to 3.2), the turn speed error under 0.05 (main 0.11 to 0.20), walls under 1.5 %, car snaps under 8 (hilly cities)
// With --strip <tag> (and --secs 0 to skip the measuring) a strip of six frames of the junction, seen from the corner, is
// saved as web/test/shots/r31ai/junction_<city>_<tag>.jpg (small JPEG).
import { launch, play, arg, htmlPath } from './lib/ai_scenes.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const secs = Number(arg('secs', 60)), out = arg('json', ''), doCheck = arg('check', '0') === '1', strip = arg('strip', '');
const city = process.env.NH_CITY || 'miami';
const browser = await launch();
let failed = 0;
const ok = (cond, what, extra = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!cond) failed++; };
try {
    const { page, errors, edition } = await play(browser, { caps: 'ultra' });
    if (secs > 0) {
    const r = await page.evaluate(async (secs) => {
        const g = window.__NH, tr = g.traffic, pd = g.peds, cols = g.world.colliders;
        const n0 = window.downtown();
        window.onFoot(n0.x + 9, n0.z + 9);
        await window.wait(12);
        const R = { overlapIds: new Set(), frames: 0, pedFrames: 0, pedSnap: 0, pedWall: 0, pedWallSamples: 0, pedOverlap: 0, pedPairs: 0, pedZig: 0, carFrames: 0, carSnap: 0, carHard: 0, turnSpeedErr: 0, turnN: 0, overlapPairs: 0, overlapSamples: 0, pedWorstWall: 0 };
        const lastP = new Map(), lastC = new Map();
        const hit = { nx: 0, nz: 0, depth: 0 };
        const circle = (c, x, z, r) => {
            // (the test world/collision.js circleVs makes: circles (c.r), boxes (c.hx, c.hz) turned by c.cos, c.sin)
            if (c.type === 1) return Math.max(0, r + c.r - Math.hypot(x - c.x, z - c.z));
            let lx = x - c.x, lz = z - c.z;
            if (c.type === 2) { const a = lx * c.cos + lz * c.sin, b = -lx * c.sin + lz * c.cos; lx = a; lz = b; }
            if (!(c.hx > 0 && c.hz > 0)) return 0;
            const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz)), d = Math.hypot(lx - qx, lz - qz);
            if (d > 1e-5) return Math.max(0, r - d);
            return r + Math.min(c.hx - Math.abs(lx), c.hz - Math.abs(lz));
        };
        const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
        const overlap = (ax, az, ayaw, ahl, ahw, bx, bz, byaw, bhl, bhw) => {
            const sa = Math.sin(ayaw), ca = Math.cos(ayaw), sb = Math.sin(byaw), cb = Math.cos(byaw), dx = bx - ax, dz = bz - az;
            let least = 1e9;
            for (let k = 0; k < 4; k++) {
                const x = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb, z = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb;
                const ra = ahl * Math.abs(sa * x + ca * z) + ahw * Math.abs(ca * x - sa * z), rb = bhl * Math.abs(sb * x + cb * z) + bhw * Math.abs(cb * x - sb * z);
                const pen = ra + rb - Math.abs(dx * x + dz * z);
                if (pen <= 0) return 0;
                if (pen < least) least = pen;
            }
            return least;
        };
        let sampleT = 0;
        const frame = g.frame.bind(g);
        g.frame = (stamp) => {
            const f0 = g.stats.frames;
            frame(stamp);
            if (g.stats.frames === f0 || g.state !== 'playing') return;
            const dt = g.frameDt || 0.016, P = g.playerPos();
            R.frames++;
            for (const p of pd.list) {
                const d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
                if (d2 > 40 * 40 || p.mode === 'dead' || p.mode === 'down') { lastP.delete(p); continue; }
                const L = lastP.get(p);
                if (L) {
                    const moving = p.mode === 'walk' || p.mode === 'cross' || p.mode === 'return';
                    if (moving && L.mode === p.mode) {
                        R.pedFrames++;
                        const dy = Math.abs(wrap(p.yaw - L.yaw));
                        if (dy > 0.35 && dy / dt > 9) R.pedSnap++;
                        // a wobble: the heading turning one way and back within half a second
                        const s = wrap(p.yaw - L.yaw);
                        if (Math.abs(s) > 8 / 57.3 / 4) {
                            const sg = Math.sign(s);
                            if (L.sg && sg !== L.sg && g.realTime - L.sgT < 0.5 && Math.abs(L.acc) > 8 / 57.3) R.pedZig++;
                            if (sg !== L.sg) { L.acc = 0; L.sg = sg; L.sgT = g.realTime; }
                            L.acc += s;
                        }
                    }
                    L.yaw = p.yaw; L.mode = p.mode;
                } else lastP.set(p, { yaw: p.yaw, mode: p.mode, sg: 0, sgT: 0, acc: 0 });
            }
            for (const a of tr.agents) {
                const d2 = (a.x - P.x) ** 2 + (a.z - P.z) ** 2;
                if (d2 > 90 * 90) { lastC.delete(a); continue; }
                const L = lastC.get(a);
                if (L && L.state === a.state && a.state !== 'reverse') {
                    R.carFrames++;
                    const dy = Math.abs(wrap(a.yaw - L.yaw));
                    if (dy > 0.05 && dy / dt > Math.max(1.3, a.v / 4) && a.v < 15 && Math.hypot(a.x - L.x, a.z - L.z) < 3) R.carSnap++;
                    if ((L.v - a.v) / dt > 9 && L.v > 3) R.carHard++;
                    if (a.state === 'turn' && L.v > 2 && a.v > 2) { const real = Math.hypot(a.x - L.x, a.z - L.z) / dt; R.turnSpeedErr += Math.abs(real - (a.v + L.v) / 2) / ((a.v + L.v) / 2); R.turnN++; }
                }
                if (L) { L.x = a.x; L.z = a.z; L.yaw = a.yaw; L.v = a.v; L.state = a.state; } else lastC.set(a, { x: a.x, z: a.z, yaw: a.yaw, v: a.v, state: a.state });
            }
            sampleT -= dt;
            if (sampleT > 0) return;
            sampleT = 0.25;
            const near = pd.list.filter((p) => p.mode !== 'dead' && p.mode !== 'down' && (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < 1600);
            for (const p of near) {
                R.pedWallSamples++;
                let worst = 0;
                for (const c of cols.query(p.x, p.z, 1.2)) {
                    if (c.y1 < p.y + 0.4 || c.y0 > p.y + 1.8) continue;
                    worst = Math.max(worst, circle(c, p.x, p.z, 0.25));
                }
                if (worst > 0.12) { R.pedWall++; R.pedWorstWall = Math.max(R.pedWorstWall, worst); }
            }
            for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
                const p = near[i], q = near[j];
                const d = Math.hypot(p.x - q.x, p.z - q.z);
                if (d < 2) { R.pedPairs++; if (d < 0.45 && !(p.partner === q || q.partner === p)) R.pedOverlap++; }
            }
            const ag = tr.agents;
            for (let i = 0; i < ag.length; i++) for (let j = i + 1; j < ag.length; j++) {
                const a = ag[i], b = ag[j];
                if (Math.abs(a.x - b.x) > 9 || Math.abs(a.z - b.z) > 9) continue;
                R.overlapSamples++;
                if (a.ghost || b.ghost) continue;
                if (overlap(a.x, a.z, a.yaw, a.len / 2, 0.9, b.x, b.z, b.yaw, b.len / 2, 0.9) > 0.35) { R.overlapPairs++; R.overlapIds.add(a.id * 100000 + b.id); }
            }
        };
        g.perf.reset();
        const t0 = g.realTime;
        await window.wait(secs);
        g.frame = frame;
        const mins = (g.realTime - t0) / 60;
        let stuck = 0, jam = 0;
        for (const a of tr.agents) { if (a.stuck > 15) stuck++; if (!a.held && a.stopped > 20) jam++; }
        const perMin = (n, framesK) => +(n / Math.max(1e-6, framesK)).toFixed(2);
        // (the counts per minute of a person or a car in view: frames / fps-equivalent)
        const fps = R.frames / Math.max(1, (g.realTime - t0));
        return {
            city: g.cities ? g.cities.here.id : '?', edition: window.__NH_EDITION || 'full', secs: +(g.realTime - t0).toFixed(1), frames: R.frames, fps: +fps.toFixed(1),
            cars: tr.agents.length, peds: pd.list.length,
            pedSnapPerMin: perMin(R.pedSnap, R.pedFrames / fps / 60), pedZigPerMin: perMin(R.pedZig, R.pedFrames / fps / 60),
            pedWallShare: +(R.pedWall / Math.max(1, R.pedWallSamples)).toFixed(4), pedWorstWall: +R.pedWorstWall.toFixed(2),
            pedOverlapShare: +(R.pedOverlap / Math.max(1, R.pedPairs)).toFixed(4), pedPairs: R.pedPairs,
            carSnapPerMin: perMin(R.carSnap, R.carFrames / fps / 60), carHardPerMin: perMin(R.carHard, R.carFrames / fps / 60),
            turnSpeedErr: +(R.turnSpeedErr / Math.max(1, R.turnN)).toFixed(3), stuck, jam, overlapPairs: R.overlapPairs, overlapCars: R.overlapIds.size, overlapSamples: R.overlapSamples,
            aiMs: window.aiMs(['Traffic', 'Peds', 'Police', 'Officers']).sum, mins: +mins.toFixed(2),
        };
    }, secs);
    console.log(`[r31ai] ${path.basename(htmlPath())} ${city}: ${JSON.stringify(r)}`);
    if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(r, null, 1)); }
    if (doCheck) {
        ok(r.pedSnapPerMin < 6, 'walkers turn smoothly (no snap turns)', `(${r.pedSnapPerMin} a walker-minute)`);
        ok(r.pedWallShare < 0.015, 'nobody stands inside a wall', `(${(r.pedWallShare * 100).toFixed(2)} % of sightings, the worst ${r.pedWorstWall} m)`);
        ok(r.pedOverlapShare < 0.12, 'people are not one inside the other', `(${(r.pedOverlapShare * 100).toFixed(2)} % of near pairs)`);
        ok(r.carSnapPerMin < 8, 'cars turn smoothly', `(${r.carSnapPerMin} a car-minute)`);
        ok(r.carHardPerMin < 4, 'cars do not stop dead', `(${r.carHardPerMin} a car-minute)`);
        ok(r.turnSpeedErr < 0.05, 'a car keeps its speed through a turn', `(${r.turnSpeedErr})`);
        ok(r.stuck <= 3 && r.jam <= 4, 'hardly any car stuck or jammed', `(${r.stuck} stuck, ${r.jam} jammed)`);
    }
    }
    if (strip) {
        // the corner of the junction, the camera over the player's shoulder looking across it; six frames 0.7 s apart
        const shots = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'r31ai');
        fs.mkdirSync(shots, { recursive: true });
        await page.evaluate(async () => {
            const g = window.__NH, n0 = window.downtown();
            window.onFoot(n0.x + 9, n0.z + 9);
            g.noDraw = false; g.hour = 12.5;
            g.rig.yaw = Math.atan2(n0.x - (n0.x + 9), n0.z - (n0.z + 9)); g.rig.pitch = -0.32;
            await window.wait(14);
        });
        const files = [];
        for (let i = 0; i < 6; i++) {
            const f = path.join(shots, `tmp_${i}.jpg`);
            await page.screenshot({ path: f, type: 'jpeg', quality: 80, timeout: 180000 });
            files.push(f);
            await page.evaluate(() => window.wait(0.7));
        }
        const o = path.join(shots, `junction_${city}_${strip}.jpg`);
        execFileSync('python3', ['-c', `
import sys
from PIL import Image
fs = sys.argv[2:]; ims = [Image.open(f) for f in fs]
w, h = ims[0].size; tw, th = w // 2, h // 2
out = Image.new('RGB', (tw * 3, th * 2))
for i, im in enumerate(ims): out.paste(im.resize((tw, th)), ((i % 3) * tw, (i // 3) * th))
out.save(sys.argv[1], quality=78)
`, o, ...files]);
        for (const f of files) fs.rmSync(f);
        console.log(`[r31ai] ${path.relative(process.cwd(), o)}`);
    }
    if (errors.length) { console.log(`[r31ai] page errors: ${errors.slice(0, 4).join(' | ')}`); failed++; }
} catch (e) { console.log(`[r31ai] ${String(e.message).split('\n').slice(0, 4).join(' ')}`); failed++; }
await browser.close();
console.log(failed ? '[r31ai] FAILED' : '[r31ai] done');
process.exit(failed ? 1 : 0);
