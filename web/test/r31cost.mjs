// Round 31 (AI and animation polish): what the game's script costs on the main thread per frame, the people and the
// traffic on a busy junction at noon (the player on the corner), nothing drawn. For comparing a build against main's:
//
//   NH_HTML=<file> timeout 900 node web/test/r31cost.mjs [--secs 30] [--json out.json]
//
// Printed: the average script time per frame of every part (core/perf.js), their sum, and the parts round 31 touched
// (Traffic, Peds, People: the people's animation, Police, Officers). Exit code 1 on a page error.
import { launch, play, arg, htmlPath } from './lib/ai_scenes.mjs';
import fs from 'node:fs';
import path from 'node:path';

const secs = Number(arg('secs', 30)), out = arg('json', '');
const browser = await launch();
let code = 0;
try {
    const { page, errors, edition } = await play(browser, {});
    const r = await page.evaluate(async (secs) => {
        const g = window.__NH, n0 = window.downtown();
        window.onFoot(n0.x + 9, n0.z + 9);
        await window.wait(10);
        g.perf.reset();
        await window.wait(secs);
        const s = g.perf.summary(), part = (n) => { const p = s.parts.find((q) => q.name === n); return p ? +p.avg.toFixed(3) : 0; };
        const sum = s.parts.reduce((a, p) => a + p.avg, 0);
        return { frames: s.frames, scriptMs: +sum.toFixed(3), traffic: part('Traffic'), peds: part('Peds'), people: part('People'), police: part('Police'), officers: part('Officers'), cars: g.traffic.agents.length, walkers: g.peds.list.length, top: s.parts.slice(0, 8).map((p) => `${p.name} ${p.avg.toFixed(2)}`) };
    }, secs);
    console.log(`[r31cost] ${path.basename(htmlPath())} (${edition}): ${JSON.stringify(r)}`);
    if (out) fs.writeFileSync(out, JSON.stringify(r));
    if (errors.length) { console.log(`[r31cost] page errors: ${errors.slice(0, 3).join(' | ')}`); code = 1; }
} catch (e) { console.log(`[r31cost] ${String(e.message).split('\n')[0]}`); code = 1; }
await browser.close();
process.exit(code);
