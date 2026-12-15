// Round 31 (sbs-r31-optimize): the Optimization pack, measured in the game: the same build started twice, without the
// pack and with its files for this map (made by web/tools/packs/opt_city.mjs for the build's edition), then a drive.
//   - the far skyline's time at start-up (world/farring.js) and the time from opening the page to the title screen
//   - the baked building light while driving: chunks taken from the pack, chunks still baked, the time that took
//
//   NH_HTML=<file> timeout 1500 node web/test/r31optpack.mjs [--edition lite|light|mini] [--secs 30]
// The pack's files: web/tools/.cache/opt/<edition>/ (made here if missing). Writes web/test/r31optpack.json.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor, AUTOPILOT } from './lib/frames.mjs';
import { makeCity } from '../tools/packs/opt.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const edition = arg('edition', /Mini/.test(html) ? 'mini' : /Light/.test(html) ? 'light' : 'lite'), secs = +arg('secs', 30);
const dir = path.join(here, '..', 'tools', '.cache', 'opt', edition);
const info = makeCity(edition, 'miami', dir);
if (!info) { console.error('[r31optpack] the pack files could not be made'); process.exit(2); }
const b64 = { sky: fs.readFileSync(path.join(dir, 'sky', 'miami.bin')).toString('base64'), bake: fs.readFileSync(path.join(dir, 'bake', 'miami.bin')).toString('base64') };
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };

async function run(withPack) {
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    try {
        const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(SEED, seedFor('low', { resScale: 0.4 }));
        if (withPack) await page.addInitScript((f) => {
            const u8 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
            globalThis.__NH_PACK_FILES = { opt: { 'sky/miami.bin': u8(f.sky), 'bake/miami.bin': u8(f.bake) } };
        }, b64);
        const t0 = Date.now();
        await page.goto(pathToFileURL(html).href);
        await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 200 });
        const title = Date.now() - t0;
        await page.evaluate(AUTOPILOT);
        await page.evaluate(() => window.__NH.startGame(false));
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
        const s0 = await page.evaluate(() => ({ ...window.__NH_OPT.stats }));
        await page.waitForTimeout(secs * 1000);
        const s1 = await page.evaluate(() => ({ ...window.__NH_OPT.stats, kinds: window.__NH_stream && window.__NH_stream.kinds && window.__NH_stream.kinds.plant ? 1 : 0 }));
        return { title, sky: { used: s0.skyUsed, ms: +(s0.skyMs || 0).toFixed(1), items: s0.skyItems }, bake: { hits: s1.bakeHits, missed: s1.bakeMiss, refused: s1.refused, notInPack: s1.notInPack, baked: s1.baked || 0, bakeMs: +(s1.bakeMs || 0).toFixed(1) }, errors };
    } finally { await browser.close(); }
}

const without = await run(false);
const withP = await run(true);
console.log(`[r31optpack] ${path.basename(html)} (${edition} map)`);
console.log(`  without the pack: title in ${without.title} ms; skyline ${without.sky.ms} ms (${without.sky.items} buildings); chunks baked while playing ${without.bake.baked} in ${without.bake.bakeMs} ms`);
if (withP.bake.refused) console.log(`  refused chunks: ${JSON.stringify(withP.bake.refused)}`);
console.log(`  with the pack:    title in ${withP.title} ms; skyline ${withP.sky.ms} ms (from the pack: ${withP.sky.used}); chunks from the pack ${withP.bake.hits}, still baked ${withP.bake.baked} (${withP.bake.bakeMs} ms)`);
ok(!without.sky.used, 'without the pack the skyline is worked out');
ok(withP.sky.used && withP.sky.items === without.sky.items, 'with the pack the skyline comes from it, the same buildings', `${withP.sky.items} vs ${without.sky.items}`);
ok(withP.sky.ms < without.sky.ms, 'and it is quicker', `${withP.sky.ms} vs ${without.sky.ms} ms`);
ok(withP.bake.hits > 0 && !(withP.bake.refused && withP.bake.refused.length), 'chunks\' light from the pack, none refused for a difference', `${withP.bake.hits} taken, ${withP.bake.notInPack || 0} not in the pack, ${withP.bake.refused ? withP.bake.refused.length : 0} refused`);
ok(withP.bake.bakeMs < without.bake.bakeMs * 0.2, 'the baking time while playing cut by over 80 %', `${withP.bake.bakeMs} ms vs ${without.bake.bakeMs} ms`);
ok(!without.errors.length && !withP.errors.length, 'no page errors', [...without.errors, ...withP.errors].slice(0, 3).join(' | '));
fs.writeFileSync(path.join(here, 'r31optpack.json'), JSON.stringify({ html: path.basename(html), edition, info, without, with: withP }, null, 1));
console.log(fails ? `[r31optpack] FAILED: ${fails}` : '[r31optpack] all checks passed');
process.exit(fails ? 1 : 0);
