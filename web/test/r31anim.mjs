// Round 31 (AI and animation polish): the feet of people near the camera, where they are pinned to the ground.
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/r31anim.mjs [feet] [strips]
//
// Parts (all when none is named):
//   feet    (checks) four people each walking and running at 0.8 to 6 m/s on level ground and on a slope, near the camera
//           (their feet pinned, as in the game): how far a foot on the ground slides over one stance (cm: the mean, and the
//           worst), and how high a swinging foot comes off the ground at its highest (a foot that skims the pavement)
//   strips  web/test/shots/r31ai/feet_<speed>_<tag>.jpg: a row of frames of the feet of someone walking, from the side and
//           low down, with a marker line on the ground. NH_BASE=<main's build> makes the same strips from it as "before"
//           and joins each pair into feet_<speed>_before_after.jpg (before above, after below)
// Env: NH_HTML, NH_BASE. One browser at a time. Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const base = process.env.NH_BASE ? path.resolve(process.env.NH_BASE) : null;
const outDir = path.join(here, 'shots', 'r31ai');
const ALL = ['feet', 'strips'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[r31anim] ${s}`);
fs.mkdirSync(outDir, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(file) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}`); });
    await page.goto(pathToFileURL(file).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    await page.evaluate(() => { const s = window.__NH_STUDIO; s.setQuality('high'); s.paused = true; s.hold = true; });
    return page;
}

// ------------------------------------------------------------------ feet
async function feet(file) {
    const page = await open(file);
    const res = await page.evaluate(() => {
        const s = window.__NH_STUDIO, res = [];
        const grounds = [['flat', () => 0], ['slope', (x) => Math.max(0, x - 2) * 0.12]];
        for (const [gname, gf] of grounds) for (const v of [0.8, 1.4, 2.0, 3.2, 4.5, 6.0]) {
            if (gname === 'slope' && v > 2.1) continue;
            let worst = 0, sum = 0, nst = 0, clear = 1e9;
            for (let who = 0; who < 4; who++) {
                s.clear(); s.groundAt = gf;
                const p = s.person(0, 0, Math.PI / 2, 'stand', {}, null, {});
                p.fig.hero = true;          // (its feet pinned whatever the distance, as near the camera)
                p.before = (q, dt) => { q.fig.pos.x += v * dt; q.fig.pos.y = gf(q.fig.pos.x, 0); q.walk = v; };
                for (let i = 0; i < 120; i++) s.step(1 / 60);
                const rec = [];
                for (let i = 0; i < 180; i++) { s.step(1 / 60); const f = p.fig.f; rec.push([f.ftL.p.x, f.ftL.p.y - gf(f.ftL.p.x), f.ftL.p.z, f.ftR.p.x, f.ftR.p.y - gf(f.ftR.p.x), f.ftR.p.z]); }
                for (const k of [0, 3]) {
                    let minY = 1e9, maxY = -1e9, start = null, seg = 0;
                    for (const r of rec) { minY = Math.min(minY, r[k + 1]); maxY = Math.max(maxY, r[k + 1]); }
                    clear = Math.min(clear, maxY - minY);
                    for (const r of rec) {
                        const low = r[k + 1] < minY + 0.01;
                        if (low && !start) { start = r; seg = 0; } else if (low) seg = Math.max(seg, Math.hypot(r[k] - start[k], r[k + 2] - start[k + 2]));
                        else if (start) { sum += seg; nst++; worst = Math.max(worst, seg); start = null; }
                    }
                }
            }
            res.push({ ground: gname, v, mean: +(sum / Math.max(1, nst) * 100).toFixed(1), worst: +(worst * 100).toFixed(1), clear: +(clear * 100).toFixed(1) });
        }
        s.groundAt = () => 0;
        return res;
    });
    await page.close();
    return res;
}
if (run('feet')) {
    log('feet (pinned, as near the camera)');
    const res = await feet(html), was = base ? await feet(base) : null;
    if (was) for (const r of was) console.log(`  (main) ${r.ground.padEnd(5)} ${String(r.v).padEnd(4)} m/s  slide mean ${String(r.mean).padStart(4)} cm, worst ${String(r.worst).padStart(5)} cm; a swinging foot comes ${r.clear} cm off the ground`);
    for (const r of res) console.log(`  ${r.ground.padEnd(5)} ${String(r.v).padEnd(4)} m/s  slide mean ${String(r.mean).padStart(4)} cm, worst ${String(r.worst).padStart(5)} cm; a swinging foot comes ${r.clear} cm off the ground`);
    const flat = res.filter((r) => r.ground === 'flat' && r.v >= 1.4), slope = res.filter((r) => r.ground === 'slope' && r.v >= 1.4), slow = res.filter((r) => r.v < 1);
    check(flat.every((r) => r.mean < 5), `level ground, 1.4 to 6 m/s: a planted foot slides under 5 cm on average (main: up to 5.2) (${flat.map((r) => r.mean).join(', ')})`);
    check(slope.every((r) => r.mean < 5), `a slope, 1.4 and 2 m/s: under 5 cm on average (main: up to 20.6) (${slope.map((r) => r.mean).join(', ')})`);
    check(slow.every((r) => r.mean < 10), `a slow walk (0.8 m/s): under 10 cm on average, about main's (not improved in round 31) (${slow.map((r) => r.mean).join(', ')})`);
    check(res.every((r) => r.clear >= 3), `every swing lifts the foot at least 3 cm (${res.map((r) => r.clear).join(', ')})`);
}

// ------------------------------------------------------------------ strips
const SPEEDS = [0.8, 2.0];
async function strips(file, tag) {
    const page = await open(file);
    const made = [];
    for (const v of SPEEDS) {
        const frames = await page.evaluate((v) => {
            const s = window.__NH_STUDIO;
            s.clear(); s.groundAt = () => 0;
            const p = s.person(0, 0, Math.PI / 2, 'stand', {}, null, { id: 'mara' });
            p.fig.hero = true;
            p.before = (q, dt) => { q.fig.pos.x += v * dt; q.walk = v; };
            for (let i = 0; i < 120; i++) s.step(1 / 60);
            const out = [], x0 = p.fig.pos.x + 0.35;
            // (the camera stays put: the feet go by it, so a foot that slides is seen to move against the ground)
            for (let i = 0; i < 9; i++) {
                if (i) for (let k = 0; k < 4; k++) s.step(1 / 60);
                s.view(x0, 0.32, 2.2, x0, 0.12, 0, 34);
                s.renderer.render(s.scene, s.camera);
                out.push(s.renderer.domElement.toDataURL('image/jpeg', 0.85));
            }
            return out;
        }, v);
        const dir = fs.mkdtempSync(path.join(outDir, 'tmp-'));
        const files = frames.map((d, i) => { const f = path.join(dir, `${i}.jpg`); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f; });
        const out = path.join(outDir, `feet_${String(v).replace('.', '')}_${tag}.jpg`);
        execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
fs = sys.argv[2:]; ims = [Image.open(f) for f in fs]
w, h = ims[0].size; cw = int(w * 0.4); ch = int(h * 0.6); x0 = (w - cw) // 2; y0 = int(h * 0.25)
out = Image.new('RGB', (cw * len(ims), ch))
for i, im in enumerate(ims):
    c = im.crop((x0, y0, x0 + cw, y0 + ch)); d = ImageDraw.Draw(c); d.line((cw // 2, 0, cw // 2, ch), fill=(255, 200, 55), width=1)
    out.paste(c, (i * cw, 0))
out = out.resize((out.width // 2, out.height // 2))
out.save(sys.argv[1], quality=80)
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
        for (const v of SPEEDS) {
            const n = String(v).replace('.', ''), a = path.join(outDir, `feet_${n}_before.jpg`), b = path.join(outDir, `feet_${n}_${tag}.jpg`), o = path.join(outDir, `feet_${n}_before_after.jpg`);
            execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[1]), Image.open(sys.argv[2])
out = Image.new('RGB', (max(a.width, b.width), a.height + b.height + 4), (255, 255, 255))
out.paste(a, (0, 0)); out.paste(b, (0, a.height + 4))
d = ImageDraw.Draw(out); d.text((4, 2), 'before', fill=(255, 255, 0)); d.text((4, a.height + 6), 'after', fill=(255, 255, 0))
out.save(sys.argv[3], quality=80)
`, a, b, o]);
            fs.rmSync(a); fs.rmSync(b);
            log(`  ${path.relative(process.cwd(), o)}`);
        }
    }
}

await browser.close();
if (problems.length) { console.log(`[r31anim] ${problems.length} problem(s)`); process.exit(1); }
console.log('[r31anim] passed');
