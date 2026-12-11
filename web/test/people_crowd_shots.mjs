// Round 28: pictures of a street crowd and of one body met six times, before and after.
//
//   NH_HTML=<page> [NH_BASE=<page of the round before>] [NH_OUT=dir] node web/test/people_crowd_shots.mjs
//
// crowd_<place>_<tag>.jpg: 30 people as the street picks them (studio.pick; a build without it takes roster people in
// turn), standing and walking in a pedestrian street, seen at eye height. same_body_<tag>.jpg: one roster body met six
// times (its colours, glasses and bags of the moment). NH_BASE adds the "before" pictures and joins each pair.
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
const outDir = path.resolve(process.env.NH_OUT || path.join(here, 'shots', 'r28people'));
fs.mkdirSync(outDir, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];

async function shots(file, tag) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => { problems.push(e.message); console.log(`  page error: ${e.message}`); });
    await page.goto(pathToFileURL(file).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 300000 });
    const out = await page.evaluate(async () => {
        const s = window.__NH_STUDIO;
        s.setQuality('high'); s.paused = true; s.hold = true;
        let a = 12345;
        const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const plain = s.roster().filter((e) => !['mara', 'dez', 'lena', 'tomas'].includes(e.id));
        const look = (where, i) => (s.pick ? s.pick('ped', where, rnd) : { id: plain[Math.floor(rnd() * plain.length)].id });
        const res = {}, jobs = [];
        for (const where of ['downtown', 'beach']) {
            s.clear(); s.paused = true; s.groundAt = () => 0;
            for (let i = 0; i < 30; i++) {
                const row = Math.floor(i / 6), col = i % 6, x = (col - 2.5) * 1.5 + (row % 2) * 0.6 + (rnd() - 0.5) * 0.4, z = -row * 2.2 - 1.5;
                const L = look(where, i);
                jobs.push(L.id || '?');
                s.person(x, z, rnd() < 0.5 ? (rnd() - 0.5) * 1.2 : Math.PI + (rnd() - 0.5), 'stand', {}, null, L);
            }
            s.run(1.0);
            s.view(0, 1.65, 4.2, 0, 1.2, -6, 50);
            s.renderer.render(s.scene, s.camera);
            res[where] = s.renderer.domElement.toDataURL('image/jpeg', 0.9);
        }
        // one body met six times
        s.clear(); s.paused = true;
        // (the first ordinary person the street gives six times; a build without studio.pick shows tourist_04 as built)
        const seen = new Map();
        let id = 'tourist_04';
        if (s.pick) for (let k = 0; k < 4000; k++) { const c = s.pick('ped', 'beach', rnd); if (!c.dye || c.id !== 'tourist_04') continue; seen.set(c.id, (seen.get(c.id) || []).concat([c])); if (seen.get(c.id).length >= 6) break; }
        for (let i = 0; i < 6; i++) {
            const L = seen.get(id) ? seen.get(id)[i] || { id } : { id };
            s.person((i - 2.5) * 0.9, 0, 0, 'stand', {}, null, L);
        }
        s.run(1.0);
        s.view(0, 1.5, 4.6, 0, 1.05, 0, 40);
        s.renderer.render(s.scene, s.camera);
        res.same = s.renderer.domElement.toDataURL('image/jpeg', 0.9);
        res.jobs = jobs;
        return res;
    });
    for (const k of ['downtown', 'beach', 'same']) fs.writeFileSync(path.join(outDir, `${k === 'same' ? 'same_body' : 'crowd_' + k}_${tag}.jpg`), Buffer.from(out[k].split(',')[1], 'base64'));
    console.log(`[crowd_shots] ${tag}: ${new Set(out.jobs).size} different people of 60 (${[...new Set(out.jobs.map((j) => j.replace(/_\d+$/, '')))].join(', ')})`);
    await page.close();
}
await shots(html, 'after');
if (base) {
    await shots(base, 'before');
    for (const k of ['crowd_downtown', 'crowd_beach', 'same_body']) {
        execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[2]), Image.open(sys.argv[3])
o = Image.new('RGB', (a.width, a.height * 2 + 6), (255, 255, 255)); o.paste(a, (0, 0)); o.paste(b, (0, a.height + 6))
d = ImageDraw.Draw(o); d.text((8, 8), 'before', fill=(255, 255, 0)); d.text((8, a.height + 14), 'after', fill=(255, 255, 0))
o.save(sys.argv[1], quality=88)`, path.join(outDir, `${k}_before_after.jpg`), path.join(outDir, `${k}_before.jpg`), path.join(outDir, `${k}_after.jpg`)]);
    }
}
await browser.close();
if (problems.length) { console.log(`[crowd_shots] ${problems.length} problem(s)`); process.exit(1); }
console.log('[crowd_shots] passed');
