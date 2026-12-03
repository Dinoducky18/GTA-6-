// Round 20 pictures of the new people clips in the studio (the full build draws the skinned people,
// the lite build the block figures): idles, crouch, cover, crouch-run, talking gestures, each a row of
// figures caught at different moments of the clip. Pictures go to web/test/shots/r20/people/.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/r20shots.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
const out = path.join(here, 'shots', 'r20', 'people');
fs.mkdirSync(out, { recursive: true });
const problems = [];
const deadline = setTimeout(() => { console.error('[r20shots] timed out'); process.exit(3); }, 30 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 180000 });
    const settle = async () => { const f0 = await page.evaluate(() => { window.__NH_STUDIO.need = 3; return window.__NH_STUDIO.frames; }); await page.waitForFunction((f) => window.__NH_STUDIO.frames >= f, f0 + 2, { timeout: 300000 }); };
    const rows = [
        ['idles', [['idleHips', null, 2], ['idleHips', null, 5], ['idleLook', null, 2], ['idleLook', null, 6.3], ['stand', 'talkBeat', 0.9], ['stand', 'talkOpen', 1.7], ['stand', 'talkPoint', 1.6], ['stand', 'talkBeat', 2.2]]],
        ['crouch', [['crouchIdle', null, 1], ['crouchIdle', null, 3], ['crouchCover', null, 1], ['crouchCover', null, 3.1], ['crouchRun', null, 0.3], ['crouchRun', null, 0.9], ['cowerKneel', null, 1], ['cower', null, 1]]],
    ];
    for (const [name, list] of rows) {
        await page.evaluate((list) => {
            const s = window.__NH_STUDIO; s.clear(); s.paused = true;
            list.forEach(([clip, upper, t], i) => {
                const arg = clip === 'crouchRun' ? { phase: t * 4, run: 0.6, speed: 4, amp: 0.55, dir: 0, spot: 0, limp: 0, drunk: 0 } : {};
                const p = s.person((i - 3.5) * 1.2, 0, 0.5, clip, arg, upper, { female: i % 2 === 1, build: 1, height: 1 });
                p.anim.play(clip, arg, 0); p.anim.t = t - 0.2; if (upper) { p.anim.playUpperBody(upper); p.anim.upperT = t - 0.2; p.anim.upperW = 1; }
            });
            s.run(0.2); s.paused = true;      // (the studio's own update brings every clip to its moment and places shoes and hair)
            s.view(0, 1.6, 9.5, 0, 0.75, 0, 34);
        }, list);
        await settle();
        await page.screenshot({ path: path.join(out, `${name}.png`) });
        console.log(`[r20shots] ${name}.png`);
    }
} finally {
    clearTimeout(deadline);
    await browser.close();
}
if (problems.length) console.log(problems.join('\n'));
process.exit(problems.length ? 1 : 0);
