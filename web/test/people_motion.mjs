// People's movement (round 26): picture strips of a walk, a run, a turn, a stop and a start, and what the feet do.
//
//   node web/build.mjs && NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/people_motion.mjs [part ...]
//
// Parts (all when none is named):
//   measure  (checks) people walking and running at 0.8 to 6 m/s on level ground, on a slope and on steps: how far a
//            planted foot slides while it carries weight (cm, the most over a stance), how many steps a second,
//            whether the arms swing against the legs (left arm forward with the right leg), whether the pelvis turns
//            and the chest turns back against it, and the frame cost of the animator (ms a figure)
//   strips   web/test/shots/r26people/: motion_<what>_<tag>.jpg, each a row of frames of one person seen from the side
//            (walk, run) or from above and behind (turn), stopping and starting. NH_TAG names the pictures (default
//            "after"); NH_BASE=<the round before's build> makes the same strips from it as "before", and joins each
//            pair into motion_<what>_before_after.jpg (before above, after below)
// Env: NH_HTML, NH_BASE, NH_OUT. One browser at a time. Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator.html'));
const base = process.env.NH_BASE ? path.resolve(process.env.NH_BASE) : null;
const outDir = path.resolve(process.env.NH_OUT || path.join(here, 'shots', 'r26people'));
const ALL = ['measure', 'strips'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[people_motion] ${s}`);
fs.mkdirSync(outDir, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(file) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}`); });
    await page.goto(pathToFileURL(file).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    await page.evaluate(() => {
        const s = window.__NH_STUDIO;
        s.setQuality('high'); s.paused = true; s.hold = true;
        const T = s.THREE;
        window.__m = {
            // one person who walks along +x (yaw PI/2) at `speed`, with a schedule of speeds and turns: [[t, speed, yawRate]]
            walker(id, plan, x0 = 0) {
                s.clear(); s.paused = true;
                const p = s.person(x0, 0, Math.PI / 2, 'stand', {}, null, id ? { id } : {});
                p.plan = plan; p.t = 0; p.walk = 0;
                p.before = (q, dt) => {
                    q.t += dt;
                    let seg = q.plan[0];
                    for (const g of q.plan) if (q.t >= g[0]) seg = g;
                    const want = seg[1], yr = seg[2] || 0;
                    q.v = q.v === undefined ? want : q.v + Math.max(-dt * 3.2, Math.min(dt * 2.4, want - q.v));      // speeding up and slowing down as a person does
                    q.fig.yaw += yr * dt;
                    q.fig.pos.x += Math.sin(q.fig.yaw) * q.v * dt; q.fig.pos.z += Math.cos(q.fig.yaw) * q.v * dt;
                    q.fig.pos.y = s.groundAt(q.fig.pos.x, q.fig.pos.z, 0);
                    q.walk = q.v > 0.05 ? q.v : 0;
                };
                return p;
            },
            // run the stage n steps of dt; record what the feet and joints do
            go(p, secs, dt = 1 / 60, rec = null) {
                const n = Math.round(secs / dt);
                for (let i = 0; i < n; i++) {
                    s.step(dt);
                    if (rec) {
                        const f = p.fig.f, a = p.fig.pose;
                        rec.push([f.ftL.p.x, f.ftL.p.y, f.ftL.p.z, f.ftR.p.x, f.ftR.p.y, f.ftR.p.z, a[20], a[25], a[12], a[16], a[5], a[7], p.walk || 0, p.fig.dims.leg[1].ankle, f.toeL.p.y, f.toeR.p.y, p.anim.phase]);
                    }
                }
            },
            // the picture now, as JPEG data, the camera at (cx, cy, cz) looking at (tx, ty, tz)
            shot(cx, cy, cz, tx, ty, tz, fov = 30) {
                s.view(cx, cy, cz, tx, ty, tz, fov);
                s.renderer.render(s.scene, s.camera);
                return s.renderer.domElement.toDataURL('image/jpeg', 0.9);
            },
        };
    });
    return page;
}

// ------------------------------------------------------------------ measure
if (run('measure')) {
    log('measure');
    const page = await open(html);
    const res = await page.evaluate(() => {
        const s = window.__NH_STUDIO, M = window.__m, out = [];
        const cases = [['walk 0.8', 0.8], ['walk 1.4', 1.4], ['brisk 2.0', 2.0], ['jog 3.2', 3.2], ['run 4.5', 4.5], ['sprint 6.0', 6.0]];
        const ground = { flat: () => 0, slope: (x) => Math.max(0, x - 2) * 0.12 };
        for (const [gname, gf] of Object.entries(ground)) for (const [name, v] of cases) {
            if (gname === 'slope' && v > 2.1) continue;
            s.groundAt = gf;
            const p = M.walker(null, [[0, v]]);
            M.go(p, 2.0);
            const rec = []; const t0 = performance.now();
            M.go(p, 3.0, 1 / 60, rec);
            const ms = (performance.now() - t0) / rec.length;
            // a foot on the ground: its ankle within 1.2 cm of where it is with the sole flat on the ground there. While
            // it is, how far it moves along the ground (the most over one stance) is the slide
            let slide = 0, steps = 0, armOK = 0, armN = 0, twist = 0, counter = 0;
            for (const k of [0, 3]) {
                let start = null, minY = 1e9;
                for (const r of rec) minY = Math.min(minY, r[k + 1] - gf(r[k], r[k + 2]));
                for (let i = 1; i < rec.length; i++) {
                    const r = rec[i], low = r[k + 1] - gf(r[k], r[k + 2]) < minY + 0.01;
                    if (low && !start) { start = r; steps++; }
                    else if (low && start) slide = Math.max(slide, Math.hypot(r[k] - start[k], r[k + 2] - start[k + 2]));
                    else start = null;
                }
            }
            for (const r of rec) {
                // the left leg ahead of the right (hips' pitch) goes with the right arm ahead of the left
                const dh = r[6] - r[7], da = r[9] - r[8];
                if (Math.abs(dh) > 0.2 && Math.abs(da) > 0.03) { armN++; if (Math.sign(dh) === Math.sign(da)) armOK++; }
                twist = Math.max(twist, Math.abs(r[10])); if (Math.abs(r[10]) > 0.02 && Math.sign(r[10]) !== Math.sign(r[11])) counter++;
            }
            out.push({ ground: gname, name, v, slide: +(slide * 100).toFixed(1), stepsPerS: +((rec[rec.length - 1][16] - rec[0][16]) / Math.PI / 3).toFixed(2), arms: armN ? +(armOK / armN).toFixed(2) : 0, pelvisYawDeg: +(twist * 57.3).toFixed(1), counter: +(counter / rec.length).toFixed(2), ms: +ms.toFixed(3) });
        }
        s.groundAt = () => 0;
        return out;
    });
    for (const r of res) console.log(`  ${r.ground.padEnd(5)} ${r.name.padEnd(11)} slide ${String(r.slide).padStart(5)} cm  steps/s ${r.stepsPerS}  arms against legs ${r.arms}  pelvis turn ${r.pelvisYawDeg} deg, chest counter-turn ${r.counter}  ${r.ms} ms/step`);
    fs.writeFileSync(path.join(outDir, `motion_measure_${process.env.NH_TAG || 'after'}.json`), JSON.stringify(res, null, 1));
    const walk = res.filter((r) => r.ground === 'flat' && r.v <= 2.0);
    check(walk.every((r) => r.slide < 4), `walking on level ground: a foot on the ground slides under 4 cm (${walk.map((r) => r.slide).join(', ')})`);
    check(res.filter((r) => r.ground === 'flat').every((r) => r.arms > 0.7), `arms swing against the legs (${res.filter((r) => r.ground === 'flat').map((r) => r.arms).join(', ')})`);
    check(walk.every((r) => r.stepsPerS > 1.4 && r.stepsPerS < 2.4), `a walk takes 1.4 to 2.4 steps a second (${walk.map((r) => r.stepsPerS).join(', ')})`);
    await page.close();
}

// ------------------------------------------------------------------ strips
const STRIPS = [
    // name, plan, frames: [time...], camera (relative to the person: side / behind / above)
    { name: 'walk', plan: [[0, 1.4]], warm: 2.5, n: 10, span: 1.1, cam: 'side' },
    { name: 'run', plan: [[0, 4.8]], warm: 2.5, n: 10, span: 0.7, cam: 'side' },
    { name: 'turn', plan: [[0, 1.4], [0.8, 1.4, -1.9], [1.62, 1.4]], warm: 1.6, n: 10, span: 1.8, cam: 'turn', start: 0 },
    { name: 'stop', plan: [[0, 1.5], [2.2, 0]], warm: 2.0, n: 10, span: 1.6, cam: 'side' },
    { name: 'start', plan: [[0, 0], [1.0, 1.5]], warm: 0.8, n: 10, span: 1.6, cam: 'side' },
];
async function strips(file, tag) {
    const page = await open(file);
    const made = [];
    for (const S of STRIPS) {
        const frames = await page.evaluate((S) => {
            const s = window.__NH_STUDIO, M = window.__m;
            s.groundAt = () => 0;
            const p = M.walker('mara', S.plan, 0);
            M.go(p, S.warm);
            const out = [];
            const anchor = { x: p.fig.pos.x, z: p.fig.pos.z };
            for (let i = 0; i < S.n; i++) {
                if (i) M.go(p, S.span / (S.n - 1));
                const x = p.fig.pos.x, z = p.fig.pos.z;
                if (S.cam === 'side') out.push(M.shot(x, 1.0, z + 4.2, x, 0.92, z, 30));
                else out.push(M.shot(x - 2.2, 3.0, z + 2.6, x, 0.85, z, 34));
            }
            return out;
        }, S);
        const dir = fs.mkdtempSync(path.join(outDir, 'tmp-'));
        const files = frames.map((d, i) => { const f = path.join(dir, `${i}.jpg`); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f; });
        const out = path.join(outDir, `motion_${S.name}_${tag}.jpg`);
        // a strip: the middle of each frame (the person), side by side
        execFileSync('python3', ['-c', `
import sys
from PIL import Image
fs = sys.argv[2:]; ims = [Image.open(f) for f in fs]
w, h = ims[0].size; cw = int(w * ${S.cam === 'side' ? 0.26 : 0.3}); ch = int(h * ${S.cam === 'side' ? 0.9 : 0.9}); x0 = (w - cw) // 2; y0 = (h - ch) // 2
out = Image.new('RGB', (cw * len(ims), ch))
for i, im in enumerate(ims): out.paste(im.crop((x0, y0, x0 + cw, y0 + ch)), (i * cw, 0))
out.save(sys.argv[1], quality=88)
`, out, ...files]);
        fs.rmSync(dir, { recursive: true, force: true });
        made.push(out);
        log(`  ${path.relative(process.cwd(), out)}`);
    }
    await page.close();
    return made;
}
if (run('strips')) {
    log('strips');
    const tag = process.env.NH_TAG || 'after';
    await strips(html, tag);
    if (base) {
        await strips(base, 'before');
        for (const S of STRIPS) {
            const a = path.join(outDir, `motion_${S.name}_before.jpg`), b = path.join(outDir, `motion_${S.name}_${tag}.jpg`), o = path.join(outDir, `motion_${S.name}_before_after.jpg`);
            execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[1]), Image.open(sys.argv[2])
out = Image.new('RGB', (max(a.width, b.width), a.height + b.height + 6), (255, 255, 255))
out.paste(a, (0, 0)); out.paste(b, (0, a.height + 6))
d = ImageDraw.Draw(out); d.text((6, 4), 'before', fill=(255, 255, 0)); d.text((6, a.height + 10), 'after', fill=(255, 255, 0))
out.save(sys.argv[3], quality=88)
`, a, b, o]);
            log(`  ${path.relative(process.cwd(), o)}`);
        }
    }
}

await browser.close();
if (problems.length) { console.log(`[people_motion] ${problems.length} problem(s)`); process.exit(1); }
console.log('[people_motion] passed');
