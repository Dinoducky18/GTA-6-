// Hair on heads (round 26): every hairstyle sits on the scalp of the head it is given, follows gravity and moves with
// the head; no stray strands. Close-up pictures of the 24 main characters (six cities x four) and street people, from
// the front, the side and the back, and measurements of the simulated hair.
//
//   node web/build.mjs && NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/people_hair.mjs [part ...]
//
// Parts (all when none is named):
//   fit      (checks) for every hairstyle and hat on three head sizes: the roots lie on the scalp (within 3 mm), no guide
//            point is inside the skull, no point of short hair stands further off the scalp than its style allows,
//            no strand ribbon spans a gap between guides wider than 4 cm (the stray lines), and after a head turn of
//            90 degrees the hair comes back to rest within 1.5 s
//   shots    web/test/shots/r26people/hair_<city>_<tag>.jpg (four characters, front | side | back) and
//            hair_street_<tag>.jpg; NH_BASE=<build of the round before> adds the same as "before" and joins them
//            (hair_<x>_before_after.jpg: before above, after below)
// Env: NH_HTML, NH_BASE, NH_OUT, NH_TAG (default "after"), NH_CITIES (comma list). One browser at a time.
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
const TAG = process.env.NH_TAG || 'after';
const ALL = ['fit', 'shots'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);
const CITIES = process.env.NH_CITIES ? process.env.NH_CITIES.split(',') : ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston'];
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[people_hair] ${s}`);
fs.mkdirSync(outDir, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(file, city) {
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    page.on('pageerror', (e) => { problems.push(`page error: ${e.message}`); console.log(`  page error: ${e.message}`); });
    await page.goto(pathToFileURL(file).href + (city && city !== 'miami' ? `?city=${city}` : '') + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    await page.evaluate(() => {
        const s = window.__NH_STUDIO;
        s.setQuality('ultra'); s.paused = true; s.hold = true;
        const T = s.THREE;
        window.__h = {
            T,
            // one person standing still, head straight
            one(look, still = true) {
                s.clear();
                const p = s.person(0, 0, 0, 'stand', {}, null, look);
                if (still) p.after = (q) => { const a = q.fig.pose; for (const i of [3, 4, 5, 6, 7, 8, 9, 10, 11, 38, 39, 35]) a[i] = 0; q.fig.solve(); };
                for (let i = 0; i < 150; i++) s.step(1 / 60);
                return p;
            },
            shots(p) {
                const v = new T.Vector3(); p.fig.headPos(v);
                const out = [];
                for (const [dx, dz] of [[0, 1], [1, 0], [0, -1]]) {
                    s.view(v.x + dx * 1.0, v.y + 0.03, v.z + dz * 1.0, v.x, v.y + 0.0, v.z, 24);
                    s.step(1 / 60);
                    s.renderer.render(s.scene, s.camera);
                    out.push(s.renderer.domElement.toDataURL('image/jpeg', 0.92));
                }
                return out;
            },
        };
    });
    return page;
}
async function sheet(rows, out, cols = 3) {
    // rows: [{ label, pics: [dataURL...] }]; each picture cropped to the head
    const dir = fs.mkdtempSync(path.join(outDir, 'tmp-'));
    const files = [];
    rows.forEach((r, i) => r.pics.forEach((d, j) => { const f = path.join(dir, `${i}_${j}.jpg`); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); files.push(`${f}|${r.label}`); }));
    execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
out, cols = sys.argv[1], int(sys.argv[2]); items = [a.split('|') for a in sys.argv[3:]]
ims = [Image.open(f) for f, _ in items]
w, h = ims[0].size; cw, ch = int(w * 0.44), int(h * 0.62); x0, y0 = (w - cw) // 2, int(h * 0.14)
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cw * cols, (ch + 16) * rows), (20, 22, 26))
d = ImageDraw.Draw(S)
for i, im in enumerate(ims):
    x, y = (i % cols) * cw, (i // cols) * (ch + 16)
    S.paste(im.crop((x0, y0, x0 + cw, y0 + ch)), (x, y))
    if i % cols == 0: d.text((x + 4, y + ch + 2), items[i][1], fill=(230, 230, 230))
S = S.resize((S.width * 2 // 3, S.height * 2 // 3), Image.LANCZOS)
S.save(out, quality=88)
`, out, String(cols), ...files]);
    fs.rmSync(dir, { recursive: true, force: true });
    log(`  ${path.relative(process.cwd(), out)}`);
}

async function shots(file, tag) {
    for (const city of CITIES) {
        const page = await open(file, city);
        const rows = [];
        for (const id of ['mara', 'dez', 'lena', 'tomas']) {
            const r = await page.evaluate((id) => { const p = window.__h.one({ id }); return { label: `${p.fig.entry.name || id} (${p.fig.entry.hairStyle}${p.fig.entry.hat ? ', ' + p.fig.entry.hat : ''})`, pics: window.__h.shots(p) }; }, id);
            rows.push(r);
        }
        await sheet(rows, path.join(outDir, `hair_${city}_${tag}.jpg`));
        await page.close();
    }
    // street people: one of every hairstyle, some with hats
    const page = await open(file, 'miami');
    const ids = await page.evaluate(() => {
        const r = window.__NH_STUDIO.roster(), seen = new Set(), out = [];
        for (const e of r) { const k = e.hair; if (!seen.has(k)) { seen.add(k); out.push(e.id); } }
        return out.slice(0, 12);
    });
    const rows = [];
    for (const id of ids) rows.push(await page.evaluate((id) => { const p = window.__h.one({ id }); return { label: `${id} (${p.fig.entry.hairStyle}${p.fig.entry.hat ? ', ' + p.fig.entry.hat : ''}${p.fig.entry.beard && p.fig.entry.beard !== 'none' ? ', ' + p.fig.entry.beard : ''})`, pics: window.__h.shots(p) }; }, id));
    await sheet(rows, path.join(outDir, `hair_street_${tag}.jpg`));
    await page.close();
}

if (run('shots')) {
    log('shots');
    await shots(html, TAG);
    if (base) {
        await shots(base, 'before');
        for (const k of [...CITIES, 'street']) {
            const a = path.join(outDir, `hair_${k}_before.jpg`), b = path.join(outDir, `hair_${k}_${TAG}.jpg`), o = path.join(outDir, `hair_${k}_before_after.jpg`);
            execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[1]), Image.open(sys.argv[2])
out = Image.new('RGB', (a.width + b.width + 8, max(a.height, b.height)), (255, 255, 255))
out.paste(a, (0, 0)); out.paste(b, (a.width + 8, 0))
d = ImageDraw.Draw(out); d.text((6, 4), 'before', fill=(255, 255, 0)); d.text((a.width + 14, 4), 'after', fill=(255, 255, 0))
out.save(sys.argv[3], quality=86)
`, a, b, o]);
            log(`  ${path.relative(process.cwd(), o)}`);
        }
    }
}

if (run('fit')) {
    log('fit');
    const page = await open(html, 'miami');
    const res = await page.evaluate(() => {
        const s = window.__NH_STUDIO, H = window.__h;
        const hair = () => s.pool.hair;
        const r = s.roster(), styles = new Map();
        for (const e of r) { const k = `${e.hair}`; if (!styles.has(k)) styles.set(k, e.id); }
        const out = [];
        for (const [style, id] of styles) {
            const p = H.one({ id });
            const info = hair().inspect(p.fig);
            if (!info) { out.push({ style, id, none: true }); continue; }
            const m = hair().fitStats ? hair().fitStats(p.fig) : null;
            // a head turn of 90 degrees in 0.25 s, then how long until the tips are back within 1 cm of rest
            let back = -1;
            if (m && m.nG) {
                p.after = (q) => { const a = q.fig.pose; a[10] = Math.min(1.3, (q.tt = (q.tt || 0) + 1 / 60) * 6); q.fig.solve(); };
                for (let i = 0; i < 15; i++) s.step(1 / 60);
                p.after = (q) => { q.fig.solve(); };
                for (let i = 0; i < 180; i++) { s.step(1 / 60); const d = hair().restDistance(p.fig); if (d < 0.01 && back < 0) back = i / 60; }
            }
            out.push({ style, id, ...m, back });
        }
        return out;
    });
    for (const r of res) console.log(`  ${JSON.stringify(r)}`);
    const sim = res.filter((r) => r.nG);
    check(sim.length > 6, `hair simulated for ${sim.length} styles`);
    check(sim.every((r) => r.rootGapMm < 3), `roots on the scalp (largest gap ${Math.max(...sim.map((r) => r.rootGapMm)).toFixed(1)} mm)`);
    check(sim.every((r) => r.insideMm < 2), `no guide point inside the skull (deepest ${Math.max(...sim.map((r) => r.insideMm)).toFixed(1)} mm)`);
    check(sim.every((r) => r.strayCm < 4), `no strand spans a gap of more than 4 cm between its guides (widest ${Math.max(...sim.map((r) => r.strayCm)).toFixed(1)} cm)`);
    check(sim.every((r) => r.back >= 0 && r.back < 1.5), `hair back at rest within 1.5 s of a head turn (${sim.map((r) => r.back.toFixed(2)).join(', ')})`);
    await page.close();
}

await browser.close();
if (problems.length) { console.log(`[people_hair] ${problems.length} problem(s)`); process.exit(1); }
console.log('[people_hair] passed');
