// The buildings checks on their own (walking in, the stairs, doors and windows, the
// car dealer, the gun store, a window shot out, a car through a shop front, a collapse,
// fire, tills and safes), on the lite build, in a small window, drawing frames only
// where a picture or the renderer's own numbers are wanted.
//
//   node web/test/buildings.mjs                     everything (the parts one after another)
//   node web/test/buildings.mjs walk,doors          only these parts: walk, doors, portal,
//                                                   memory, dealer, gun, window, car, collapse, misc
//   NH_SHOTS=1 ...                                  with pictures (web/test/shots/buildings/, 960 x 540, no HUD)
//   NH_HTML=... NH_QUALITY=...                      another build, another quality
//
// Fails on any console error, page error or network request, like the smoke test. On a
// loaded machine run a part or two at a time: each is a minute or two.

import { startGame } from './lib/play.mjs';
import { buildingChecks } from './lib/buildings_checks.mjs';

const deadline = setTimeout(() => { console.error('[buildings] timed out'); process.exit(3); }, 75 * 60 * 1000);
const problems = [];
let G = null, code = 0;
try {
    const parts = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null;
    // (pictures are taken in a bigger window, without the HUD, which would cover most of a small one)
    const big = !!process.env.NH_SHOTS;
    G = await startGame({ quality: process.env.NH_QUALITY || 'low', width: big ? 960 : 480, height: big ? 540 : 270, resScale: big ? 0.6 : 0.3 });
    const plain = async (name) => { await G.page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; }); await G.shot(name); await G.page.evaluate(() => { document.getElementById('hud').style.visibility = ''; }); };
    const log = (...a) => console.log('[buildings]', ...a);
    await buildingChecks(G.page, { waitFrames: G.wait, shot: big ? plain : null, log, parts, fast: true, check: (ok, what) => { if (!ok) problems.push(what); } });
    problems.push(...G.problems);
} catch (e) { problems.push(`the test itself failed: ${e && e.stack || e}`); }
if (G) await G.browser.close();
clearTimeout(deadline);
if (problems.length) { code = 1; console.error(`[buildings] ${problems.length} problem(s):`); for (const p of problems) console.error('  - ' + p); } else console.log('[buildings] all checks passed');
process.exit(code);
