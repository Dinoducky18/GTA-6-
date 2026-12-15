// Round 31: the Content pack installed the way a player installs it (Settings > Packs > Choose file, Restart now), in
// Light or Mini: the regions are offered, a region is played from the installed pack, its missions and collectables are
// there, and the older cities still travel. (The packs container's own checks are web/test/packs.mjs.)
//   node web/build.mjs --light && node web/build.mjs --packs --edition light --kind content
//   NH_HTML=web/dist/SBS-SandboxSimulator-Light.html timeout 1200 node web/test/r31content_packs.mjs [--region pinecrest]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const HTML = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const REGION = arg('region', 'pinecrest');
const ed = /Mini/i.test(path.basename(HTML)) ? 'mini' : 'light';
const pack = path.join(here, '..', 'dist', 'packs', ed, `SBS-Content-Pack-${ed === 'mini' ? 'Mini' : 'Light'}.sbspk`);
if (!fs.existsSync(pack)) { console.error(`${pack} is missing: node web/build.mjs --packs --edition ${ed} --kind content`); process.exit(2); }
const playwright = require('playwright');
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 600 } })).newPage();
page.setDefaultNavigationTimeout(600000);
const errors = [], problems = [];
page.on('pageerror', (e) => errors.push(e.message));
const ok = (c, what) => { console.log(`[r31packs] ${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
try {
    await page.goto(pathToFileURL(HTML).href);
    await title();
    await page.evaluate(() => { const g = window.__NH; g.ui.push('settings'); g.ui.settingsTab('Packs'); });
    await page.waitForSelector('#packsrow', { state: 'visible', timeout: 30000 });
    const n0 = await page.evaluate(() => Number(document.getElementById('packsrow').dataset.n || 0));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), page.evaluate(() => document.getElementById('packs-choose').click())]);
    await chooser.setFiles(pack);
    await page.waitForFunction((k) => Number((document.getElementById('packsrow') || {}).dataset.n || 0) > k, n0, { timeout: 300000, polling: 200 });
    const nav = page.waitForNavigation({ timeout: 600000 });
    await page.evaluate(() => document.getElementById('packs-restart').click());
    await nav; await title();
    await page.waitForFunction(() => window.__NH.content && window.__NH.content.ready, null, { timeout: 120000 });
    const s = await page.evaluate(() => { const g = window.__NH; const rows = [...document.querySelectorAll('#citybox button[data-city]')].map((b) => [b.dataset.city, !b.disabled]); return { regions: g.content.regions, rows, travel: g.cities.on, errors: g.content.errors }; });
    console.log(`[r31packs] ${JSON.stringify(s)}`);
    ok(s.regions.includes(REGION), `the installed pack's regions are known: ${s.regions.join(', ')}`);
    ok(s.travel && s.rows.some(([id, on]) => id === REGION && on), `${REGION} can be chosen on the title screen`);
    ok(s.rows.filter(([id, on]) => on && ['newyork', 'chicago', 'seattle'].includes(id)).length === 3, 'the older cities still travel');
    // fly there the way the chooser does: the page loads again in the region, its map read from the installed pack
    const nav2 = page.waitForNavigation({ timeout: 600000 });
    await page.evaluate((id) => window.__NH.cities.fly(id, { title: true, quiet: true }), REGION);
    await nav2; await title();
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.waitForFunction(() => window.__NH.content && window.__NH.content.ready, null, { timeout: 120000 });
    const p = await page.evaluate(() => { const g = window.__NH, P = g.playerPos(); return { city: g.cities.here.id, missions: g.contentMissions ? g.contentMissions.ids.length : 0, sets: g.contentActivities ? g.contentActivities.sets().length : 0, onGround: Math.abs(P.y - g.world.groundAt(P.x, P.z)) < 3, district: g.world.districtName(P.x, P.z) }; });
    console.log(`[r31packs] ${JSON.stringify(p)}`);
    ok(p.city === REGION && p.onGround, `${REGION} is played from the installed pack (${p.district})`);
    ok(p.missions > 0 && p.sets > 0, `its missions (${p.missions}) and things to find (${p.sets}) are there`);
} catch (e) { ok(false, String(e.message).split('\n')[0]); }
if (errors.length) ok(false, `page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(problems.length ? `[r31packs] FAILED (${problems.length})` : '[r31packs] passed');
process.exit(problems.length ? 1 : 0);
