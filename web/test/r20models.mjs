// Round 20 ("models") checks, in the studio (no island is built, so it is quick):
//
//   1  every vehicle of the catalogue builds at its three levels of detail (full, mid, far)
//      and as the whole traffic body; the far level is smaller than the mid, the mid than the full
//   2  one model of every class (compact, saloon, SUV, pickup, sports, muscle, van, truck, bus,
//      police, the armoured truck) still deforms with the soft-body cage, the rolled arch lips
//      added this round included, and takes a dent
//   3  every clip of poses.js (whole body and upper body, the new ones of this round included)
//      and walk -> jog -> run -> stop -> start blends play without errors and give finite poses,
//      at each animation tier (every frame, every 2nd, every 4th, every 8th frame with the time
//      carried over, and the figure's own detail levels 0, 1 and 2)
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/r20models.mjs
//
// Exit code 1 on any failed check, console error or page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
const problems = [];
const fail = (m) => { problems.push(m); console.log('  FAIL ' + m); };
const deadline = setTimeout(() => { console.error('[r20models] timed out'); process.exit(3); }, 30 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => fail(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') fail(`console error: ${m.text()}`); });
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 120000 });

    // ---------------------------------------------------------------- 1 levels of detail
    console.log('[r20models] levels of detail of every vehicle');
    const kinds = await page.evaluate(() => window.__NH_STUDIO.kinds());
    const lods = await page.evaluate((kinds) => {
        const s = window.__NH_STUDIO, out = [];
        for (const k of kinds) {
            try { const r = s.r20lods ? s.r20lods(k) : null; out.push(r); } catch (e) { out.push({ kind: k, error: String(e && e.message) }); }
        }
        return out;
    }, kinds);
    let sum = [0, 0, 0], n = 0;
    for (const r of lods) {
        if (!r) { fail('studio has no r20lods()'); break; }
        if (r.error) { fail(`${r.kind}: ${r.error}`); continue; }
        if (!(r.lods[0] > r.lods[1] && r.lods[1] > r.lods[2] && r.lods[2] > 0)) fail(`${r.kind}: levels not in order ${r.lods.join(' / ')}`);
        if (!(r.whole > 0)) fail(`${r.kind}: no whole body`);
        sum = sum.map((v, i) => v + r.lods[i]); n++;
    }
    console.log(`  ${n} of ${kinds.length} vehicles; mean triangles full ${Math.round(sum[0] / n)}, mid ${Math.round(sum[1] / n)}, far ${Math.round(sum[2] / n)} (+ the shared impostor beyond)`);

    // ---------------------------------------------------------------- 2 deforming
    console.log('[r20models] soft-body cage and dents, one model a class');
    const classes = [['compact', 'hatch'], ['saloon', 'saloon'], ['suv', 'suv'], ['pickup', 'pickup'], ['sports', 'super'], ['muscle', 'muscle'], ['van', 'van'], ['truck', 'semi'], ['bus', 'bus'], ['police', 'police'], ['armoured', 'swat']];
    for (const [cls, kind] of classes) {
        if (!kinds.includes(kind)) { fail(`${cls}: no ${kind} in the catalogue`); continue; }
        const r = await page.evaluate((k) => { const s = window.__NH_STUDIO; s.clear(); try { return s.r20(k); } catch (e) { return { error: String(e && e.stack) }; } }, kind);
        if (r.error) { fail(`${cls} (${kind}): ${r.error}`); continue; }
        const ok = r.cageMoved > r.verts * 0.9 && (r.tail === 0 || r.tailMoved > r.tail * 0.9) && r.dentMoved > 0;
        console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${cls.padEnd(9)} ${kind.padEnd(8)} lods ${r.lods.join(' / ')} tris; cage of ${r.nodes} nodes moved ${r.cageMoved} of ${r.verts} shell vertices, the detail added this round (arch lips, seat pads) ${r.tailMoved} of ${r.tail}; a dent moved ${r.dentMoved}`);
        if (!ok) fail(`${cls} (${kind}) does not deform: ${JSON.stringify(r)}`);
    }

    // ---------------------------------------------------------------- 3 animation
    console.log('[r20models] every clip and the speed blends at every animation tier');
    const anim = await page.evaluate(() => {
        const s = window.__NH_STUDIO; s.clear();
        return s.r20anim();
    });
    if (anim.error) fail(`animation: ${anim.error}`);
    else {
        console.log(`  ${anim.clips} whole-body and ${anim.upper} upper-body clips, ${anim.tiers} tiers x 3 detail levels, ${anim.updates} updates; bad numbers ${anim.bad}; largest pose jump between updates at the every-frame tier ${anim.jump.toFixed(3)} rad`);
        if (anim.bad) fail(`${anim.bad} non-finite pose values (first: ${anim.firstBad})`);
        if (anim.jump > 1.2) fail(`a pose jumped ${anim.jump.toFixed(3)} rad in one update (${anim.jumpAt})`);
        for (const n of ['idleHips', 'idleLook', 'crouchIdle', 'crouchCover', 'crouchRun', 'talkBeat', 'talkOpen', 'talkPoint']) if (!anim.names.includes(n)) fail(`new clip ${n} not played`);
        console.log(`  stop settle seen ${anim.stopSeen}, start push seen ${anim.startSeen}; look-at turned the head ${anim.lookYaw.toFixed(2)} rad towards a bang`);
        if (!anim.stopSeen || !anim.startSeen) fail('no stop settle or start push');
        if (!(Math.abs(anim.lookYaw) > 0.2)) fail('the head did not turn to the bang');
    }
} finally {
    clearTimeout(deadline);
    await browser.close();
}
console.log(problems.length ? `[r20models] ${problems.length} problem(s)` : '[r20models] all good');
process.exit(problems.length ? 1 : 0);
