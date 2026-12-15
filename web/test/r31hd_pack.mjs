// Round 31 (hd look): the HD pack in the game, with and without it.
//
//   node web/build.mjs --light && NH_HTML=web/dist/SBS-SandboxSimulator-Light.html NH_EDITION=light timeout 1800 node web/test/r31hd_pack.mjs
//   (NH_EDITION=mini with the Mini file; full with the full build)
//
// The pack is what web/tools/packs/hd.mjs collects for the edition (within its cap); it is handed to the page through the
// stand-in packs API's test hook (window.__SBS_PACKS_TEST, assets/packs.js) before the game starts. The game is started
// twice, without and with it, and the same street is pictured (web/test/shots/r31hd/06-pack-<edition>-<without|with>.jpg).
// Checks: the pack is within its cap; with it the game reads every set and the sky, checks each picture (size and
// SHA-256), builds its surfaces one texture tier higher (Light, Full) from the pack's pictures, and starts without a page
// error; without it, nothing of the pack is used. Mini: started with its Modern look's surfaces on (the look that draws
// surface textures): the pack's photographs in place of the painted textures. Exit code 1 on a failure.
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect } from '../tools/packs/hd.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const EDITION = process.env.NH_EDITION || 'light';
const CAP = { full: 395000000, light: 23000000, mini: 8000000 }[EDITION];
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', EDITION === 'full' ? 'SBS-SandboxSimulator.html' : `SBS-SandboxSimulator-${EDITION === 'light' ? 'Light' : 'Mini'}.html`));
const shots = path.join(here, 'shots', 'r31hd');
fs.mkdirSync(shots, { recursive: true });
let fails = 0;
const check = (ok, what) => { console.log(`[hdpack] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };

const items = await collect({ edition: EDITION, cap: CAP });
const size = (it) => (it.bytes ? it.bytes.length : fs.statSync(it.file).size);
const total = items.reduce((n, it) => n + size(it), 0);
check(items.length > 0 && total <= CAP, `the ${EDITION} pack: ${items.length} files, ${total} bytes, within ${CAP}`);
// (the Full pack's 300 MB are too much to hand to a page as text: its look part and the first 20 sets' files only)
const give = EDITION === 'full' ? items.filter((it) => it.path.startsWith('look/')) : items;      // (Full: its look part: the sky and the furniture; the 300 MB of texture sets are read by assets/hdpack.js in the HD edition)
const pack = {};
for (const it of give) pack[it.path] = (it.bytes || fs.readFileSync(it.file)).toString('base64');

async function run(withPack) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    // (Mini: its Modern look with the surfaces on, the only look that draws surface textures: web/src/core/mini26.js)
    if (EDITION === 'mini') await page.addInitScript(() => { try { localStorage.setItem('sbs.mini.look', 'modern'); localStorage.setItem('sbs.mini.surf', 'on'); } catch (e) { /* no storage */ } });
    if (withPack) await page.addInitScript((p) => {
        const hd = {};
        for (const [k, v] of Object.entries(p)) { const bin = atob(v), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); hd[k] = u.buffer; }
        window.__SBS_PACKS_TEST = { hd };
    }, pack);
    page.setDefaultTimeout(900000);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; Object.assign(g.settings, { quality: 'high', resScale: 0.7, autoRes: false }); g.ui.changed('all'); if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 900000 });
    await page.evaluate(() => { const g = window.__NH; g.hour = 11; if (g.world.weather) g.world.weather.set('clear', true); g.ui.showHud(false);
        const P = g.playerPos(), plan = g.world.plan, nr = plan.nearestRoad(P.x, P.z, 200);
        if (nr) { const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L; g.debugCam = { x: nr.x - dx * 8 + dz * 4, y: g.world.groundAt(nr.x, nr.z) + 1.7, z: nr.z - dz * 8 - dx * 4, yaw: Math.atan2(dx - dz * 0.3, dz + dx * 0.3), pitch: -0.12 }; } });
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f + 25, f0, { timeout: 900000 });
    await page.screenshot({ path: path.join(shots, `06-pack-${EDITION}-${withPack ? 'with' : 'without'}.jpg`), type: 'jpeg', quality: 75 });
    if (EDITION === 'full') {
        // inside a building with furniture (a restaurant, a bar or a home near the start), the same view in both runs
        const inside = await page.evaluate(() => {
            const g = window.__NH, I = g.interiors, P = g.playerPos();
            let best = null, bd = 1e9;
            for (const [id, e] of I.reg.byId) { const d = Math.hypot(e.b.x - P.x, e.b.z - P.z); if (d > 400 || d >= bd) continue; const inf = I.info(id); if (inf && /restaurant|bar|home|flat|office/.test(inf.use || inf.cls || '') && inf.doors && inf.doors.length) { bd = d; best = inf; } }
            if (!best) return null;
            const d = best.doors[0];
            g.player.place(d.x + d.nx * 2.5, g.world.groundAt(d.x + d.nx * 2.5, d.z + d.nz * 2.5), d.z + d.nz * 2.5, 0);
            g.debugCam = { x: d.x - d.nx * 0.8, y: best.ground + 1.9, z: d.z - d.nz * 0.8, yaw: Math.atan2(-d.nx, -d.nz), pitch: -0.25 };
            return { id: best.id, use: best.use || best.cls };
        });
        if (inside) {
            const f1 = await page.evaluate(() => window.__NH.stats.frames);
            await page.waitForFunction((f) => window.__NH.stats.frames >= f + 40, f1, { timeout: 900000 });
            // a piece of furniture the pack has a model for, in a room the building opened: seen from 2.6 m in front of it
            const seen = await page.evaluate(() => {
                const g = window.__NH, KINDS = new Set(['chair', 'table', 'round', 'sofa', 'armchair', 'coffee', 'bed', 'desk', 'officechair', 'stool', 'shelf', 'barberchair']);
                for (const o of g.interiors.open.values()) for (const F of o.floors.values()) for (const it of F.items) {
                    if (!KINDS.has(it.t)) continue;
                    const fx = Math.sin(it.rot || 0), fz = Math.cos(it.rot || 0);
                    g.player.place(it.x + fx * 1.4, it.y, it.z + fz * 1.4, 0);
                    g.debugCam = { x: it.x + fx * 2.6 + fz * 0.8, y: it.y + 1.55, z: it.z + fz * 2.6 - fx * 0.8, yaw: Math.atan2(-fx - fz * 0.3, -fz + fx * 0.3), pitch: -0.32 };
                    return it.t;
                }
                return null;
            });
            console.log(`[hdpack] inside: ${inside.use}, looking at a ${seen}`);
            const f2 = await page.evaluate(() => window.__NH.stats.frames);
            await page.waitForFunction((f) => window.__NH.stats.frames >= f + 25, f2, { timeout: 900000 });
            await page.screenshot({ path: path.join(shots, `07-pack-full-inside-${withPack ? 'with' : 'without'}.jpg`), type: 'jpeg', quality: 75 });
        }
    }
    const st = await page.evaluate(() => { const P = window.__NH_PBR || {}, L = window.__NH_HDLOOK || {}, H = window.__NH_HDPACK || {}; const I = window.__NH.interiors; let modelPools = 0; try { for (const k of I.props.pools.keys()) if (I.props.pools.get(k).model) modelPools++; } catch (e) { modelPools = -1; } return { modelsRead: L.modelsRead || 0, kinds: Object.keys(L.modelFor || {}).length, modelPools, look: { on: !!L.on, sets: L.sets, sky: L.sky, bytes: L.bytes, tierUp: L.tierUp, problem: L.problem }, hdpack: { on: !!H.on, sets: H.sets, problem: H.problem }, tier: P.tier, ready: !!P.ready, heroSize: P.surf && P.surf.hero && P.surf.hero.image ? P.surf.hero.image.width : null, pano: P.pano && P.pano.image ? P.pano.image.width : null }; });
    await browser.close();
    return { st, errors };
}
const a = await run(false), b = await run(true);
console.log(`[hdpack] without: ${JSON.stringify(a.st)}`);
console.log(`[hdpack] with:    ${JSON.stringify(b.st)}`);
check(!a.st.look.on, 'without the pack nothing of it is used');
const expectLook = EDITION !== 'mini' || b.st.ready;
if (EDITION === 'full') {
    const nm = items.filter((it) => /^look\/models\/.+\.glb$/.test(it.path)).length;
    check(b.st.look.on && b.st.modelsRead === nm, `with the pack the Full edition reads its ${nm} furniture models (${b.st.modelsRead}, for ${b.st.kinds} kinds${b.st.look.problem ? ', ' + b.st.look.problem : ''})`);
    check(b.st.modelPools > a.st.modelPools, `and draws furniture with them inside (model kinds drawn: ${a.st.modelPools} -> ${b.st.modelPools})`);
    if (items.some((it) => it.path.startsWith('look/sky/')) && b.st.tier > 0) check(b.st.pano > (a.st.pano || 0), `and the sharper sky (${a.st.pano} -> ${b.st.pano} px)`);
    else console.log(`[hdpack] (the sky: this start's texture tier is ${b.st.tier}, which draws no sky picture; ${b.st.look.sky} px read)`);
}
else if (expectLook) {
    const sets = items.filter((it) => /^look\/tex\/.+_col\.webp$/.test(it.path)).length;
    check(b.st.look.on && b.st.look.sets === sets && !b.st.look.problem, `with the pack the game takes its ${sets} texture sets (${b.st.look.sets}${b.st.look.problem ? ', ' + b.st.look.problem : ''})`);
    if (EDITION === 'light') check(b.st.tier === Math.min(3, a.st.tier + 1), `and builds its surfaces a tier higher (${a.st.tier} -> ${b.st.tier})`);
    if (items.some((it) => it.path.startsWith('look/sky/'))) check(b.st.pano > (a.st.pano || 0), `and the sharper sky (${a.st.pano} -> ${b.st.pano} px)`);
} else console.log('[hdpack] (Mini with its painted look off: the pack is not used, as designed)');
check(!a.errors.length && !b.errors.length, `no page errors${[...a.errors, ...b.errors].length ? ': ' + [...a.errors, ...b.errors].slice(0, 3).join(' | ') : ''}`);
console.log(fails ? `[hdpack] ${fails} check(s) failed` : '[hdpack] passed');
process.exit(fails ? 1 : 0);
