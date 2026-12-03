// Round 20 (AI): the same busy junction three ways, one after the other (one browser at a time):
//   off       no Web Workers at all (window.__NH_NOWORKERS): everything on the main thread (the fallback)
//   auto      as the game ships: the AI worker is used while that is cheaper for the main thread than doing the work
//             itself (a message to a worker has a price, measured as the game runs: ai/tuning.js)
//   forced    everything that can go to the worker does, whatever a message costs
//
//   NH_HTML=<file> node web/test/ai_worker_ab.mjs [--secs 40]
//
// Checked: the traffic behaves the same each way (no car into a junction at red, cars not inside each other, the
// traffic flows, hardly any car stuck, people on the pavement); the threads report says who decided; forced, the worker
// really did the deciding. Printed: the AI's main-thread milliseconds a frame each way, and what a message costs here.
// Exit code 1 on a failed check or a page error.
import { launch, play, arg, htmlPath, AI_PARTS, TRAFFIC_SCENE } from './lib/ai_scenes.mjs';
import path from 'node:path';

const secs = Number(arg('secs', 40));
let failed = 0;
const ok = (cond, what, extra = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}${extra ? '  ' + extra : ''}`); if (!cond) failed++; };
const rows = [];
console.log(`[ai_worker_ab] ${path.basename(htmlPath())}, ${secs} s each way`);
for (const mode of ['off', 'auto', 'forced']) {
    const browser = await launch();
    try {
        const { page, errors, edition } = await play(browser, { noWorker: mode === 'off', caps: 'ultra' });
        await page.evaluate(({ p, force }) => { window.__AI_PARTS = p; if (force) { const T = window.__NH.aiTune.tiers; T.workerGain = 0; T.workerMinCars = 0; } }, { p: AI_PARTS, force: mode === 'forced' });
        const r = await page.evaluate(TRAFFIC_SCENE, secs);
        r.mode = mode; r.edition = edition; rows.push(r);
        const th = r.threads['traffic decisions'];
        console.log(`[ai_worker_ab] ${mode.padEnd(6)} ${r.cars} cars, ${r.peds} people: AI ${r.ms.sum.toFixed(2)} ms a frame (Traffic ${r.ms.parts.Traffic}, Peds ${r.ms.parts.Peds}, director ${r.ms.parts['ai director']}); decisions made by: ${th.mode} (${r.brain.posted} batches, ${r.link.posts} messages, a message costs ${r.link.postMs} ms here); ${r.entries} cars through junctions, mean speed ${r.meanSpeed} m/s`);
        ok(r.red === 0 && r.entries > 20, `${mode}: no car into a junction at red`, `(${r.red} of ${r.entries})`);
        ok(r.overlapPairs <= Math.max(4, r.overlapSamples * 0.008), `${mode}: cars are not one inside the other`, `(${r.overlapPairs} of ${r.overlapSamples})`);
        ok(r.movingShare > 0.3 && r.stuck <= 3, `${mode}: the traffic flows`, `(${(r.movingShare * 100).toFixed(0)} % moving, ${r.stuck} stuck)`);
        ok(r.pedOff <= r.pedSamples * 0.01 && r.crossRed === 0, `${mode}: people keep to the pavement and the lights`, `(${r.pedOff} of ${r.pedSamples} off it, ${r.crossRed} across at red)`);
        if (mode === 'off' || edition === 'mini') ok(th.mode === 'main' && r.link.posts === 0 && !r.link.threaded, `${mode}: everything on the main thread`, `(${r.link.posts} messages)`);
        if (mode === 'forced' && edition !== 'mini') ok(th.mode === 'worker' && r.link.posts > secs * 3 && r.link.threaded, 'forced: the worker made the decisions', `(${r.link.posts} messages)`);
        if (errors.length) { failed++; console.log(`  FAIL  ${mode}: page errors: ${errors.slice(0, 3).join(' | ')}`); }
    } catch (e) { console.log(`[ai_worker_ab] ${mode} failed:`, String(e.message).split('\n')[0]); failed++; } finally { await browser.close(); }
}
if (rows.length === 3) {
    const sp = rows.map((r) => r.meanSpeed);
    ok(Math.max(...sp) - Math.min(...sp) < Math.max(2.5, Math.max(...sp) * 0.45), 'the traffic goes about as fast each way', `(${sp.join(', ')} m/s)`);
    console.log(`[ai_worker_ab] AI on the main thread, ms a frame: off ${rows[0].ms.sum.toFixed(2)}, auto ${rows[1].ms.sum.toFixed(2)}, forced ${rows[2].ms.sum.toFixed(2)}`);
}
console.log(failed ? `[ai_worker_ab] FAILED (${failed})` : '[ai_worker_ab] passed');
process.exit(failed ? 1 : 0);
