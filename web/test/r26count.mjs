// (round 26, Mini) How big the map is and how much there is to do: the land's area (km², counted on the height map:
// cells above the sea inside the playable box), and the things to do by kind (map activities, races, stunt jumps,
// collectibles, missions and heists, jobs). No pass or fail; prints one line of JSON and writes web/test/r26perf/count-<name>.json.
//   NH_HTML=<file> timeout 900 node web/test/r26count.mjs [--out name]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
const name = arg('out', path.basename(html, '.html'));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0, res = null;
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', (e) => { console.error('[r26count] page error', e.message); code = 1; });
    await page.addInitScript(SEED, {});
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.waitForTimeout(2000);
    res = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, A = g.activities;
        // land: sample every 20 m over the world box; land = height above 0.3 m and inside the edge (Mini)
        const E = g.miniEdge ? (window.__NH_MINI_EDGE || null) : null;
        let land = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        const W = plan.constructor.WORLD || null;
        const B = window.__NH_WORLD_BOX || { x0: -2600, x1: 2600, z0: -2000, z1: 2000 };
        const st = 20;
        for (let x = B.x0; x <= B.x1; x += st) for (let z = B.z0; z <= B.z1; z += st) {
            if (plan.heightAt(x, z) > 0.3) { land++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        }
        const by = {};
        const sites = A && A.map ? A.map.sites : [];
        for (const s of sites) by[s.kind] = (by[s.kind] || 0) + 1;
        const markers = A ? A.markers.filter((m) => !m.hidden) : [];
        const mk = {};
        for (const m of markers) { const k = m.type || m.kind || 'marker'; mk[k] = (mk[k] || 0) + 1; }
        const ms = g.missions;
        const missions = ms && ms.defs ? ms.defs.size : null; const mgroups = {}; if (ms && ms.defs) for (const d of ms.defs.values()) mgroups[d.group] = (mgroups[d.group] || 0) + 1;
        const extra = window.__NH_MINI26_COUNT ? window.__NH_MINI26_COUNT(g) : null;
        return {
            landKm2: +(land * st * st / 1e6).toFixed(2), extent: [x0, x1, z0, z1],
            mapSites: sites.length, mapByKind: by,
            markers: markers.length, markerKinds: mk,
            ramps: A ? A.ramps.length : 0,
            cards: (A && A.map ? A.map.cards.length : 0), packages: (A && A.map ? A.map.packages.length : 0),
            races: A && A.races ? A.races.length : null,
            missions, mgroups, extra,
            systems: g.systems.length,
        };
    });
    console.log('[r26count] ' + JSON.stringify(res));
} catch (e) { console.error('[r26count] failed', e.message); code = 1; }
await browser.close();
fs.mkdirSync(path.join(here, 'r26perf'), { recursive: true });
if (res) fs.writeFileSync(path.join(here, 'r26perf', `count-${name}.json`), JSON.stringify(res, null, 1));
process.exit(code);
