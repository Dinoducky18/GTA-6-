// Round 31: the Content pack's baked voices in play. A pack mission's scene is started; its lines are played from the
// pack's clips in the speaker's own voice (src/audio/baked.js through src/audio/speech.js), with the subtitle.
//   node web/build.mjs --lite --with-content && cp web/dist/SBS-SandboxSimulator-lite.html web/dist/SBS-content-lite.html
//   NH_HTML=web/dist/SBS-content-lite.html NH_CITY=pinecrest timeout 900 node web/test/r31voices.mjs [--mission cp_pc_chains]
import { openCity, play, CITY } from './lib/city.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const { browser, page, errors } = await openCity(CITY, { width: 640, height: 360, launchArgs: ['--autoplay-policy=no-user-gesture-required'] });
await play(page);
await page.waitForFunction(() => window.__NH.content && window.__NH.content.ready, null, { timeout: 120000 });
const r = await page.evaluate(async (want) => {
    const g = window.__NH, A = g.audio, M = g.missions;
    if (A && A.resume) A.resume();
    const sp = A && A.speech;
    const id = want || (g.contentMissions && g.contentMissions.ids[0]);
    const def = M.defs.get(id);
    for (const x of def.needs || []) M.state.done[x] = { n: 1, best: 1 };
    const who = def.who ? def.who[0] : g.who; if (g.who !== who) { g.noSwitch = null; g.switchCharacter(who); }
    const st = M.startOf(def); if (st) { if (g.mode === 'drive') g.exitVehicle(); g.player.place(st.x, g.world.groundAt(st.x, st.z, 300), st.z, 0); }
    const ok = M.start(id, { force: true });
    const t0 = performance.now();
    while (performance.now() - t0 < 25000 && sp && sp.baked.played < 2) await new Promise((res) => setTimeout(res, 250));
    return { id, ok, ctx: !!(A && A.ctx), state: A && A.ctx ? A.ctx.state : '', baked: sp ? { ...sp.baked } : null, neural: sp ? sp.stats.neural || 0 : 0, sub: (document.getElementById('subtitle') || {}).textContent || '' };
}, arg('mission', ''));
console.log(`[r31voices ${CITY}] ${JSON.stringify(r)}`);
const pass = r.ok && r.baked && r.baked.lines > 0 && r.baked.played >= 2 && !r.baked.failed && !errors.length;
if (errors.length) console.log(`[r31voices] page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(pass ? '[r31voices] passed' : '[r31voices] FAILED');
process.exit(pass ? 0 : 1);
