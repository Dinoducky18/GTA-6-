// The clean-up sweep (round 22): every chunk of every map, for things in the wrong place.
// ("Things float and go in the road ... there are random buildings in the road.")
//
//   node web/test/city_sweep.test.mjs [--city newyork] [--show 8] [--json <folder>]
//   NH_HTML=<built file> node web/test/city_sweep.test.mjs --browser [--city newyork]
//
// For New York, Atlanta, Los Angeles, Las Vegas and the real-map quarter of Miami: the plan is built, then every 200 m
// chunk that has land, and each building, landmark piece, solid box and post, prop, tree, parked car, container and
// traffic light on it is held against the roads, the ground and the other buildings (web/test/lib/sweep_core.js says
// what counts as wrong). --browser does the same inside the game's own page, on the plan and the content the game itself
// made (the same function, handed to the page as text), so that what the test sweeps is what the player gets.
//
// Passes when every kind's count is zero, or no more than the number allowed for it below with its reason.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sweepCore } from './lib/sweep_core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true) : def; };
const CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle', 'miami',
    // (round 31) the Content pack's regions (their map data in web/models/regions/; a region not made yet is skipped by the child)
    'pinecrest', 'redmesa', 'gullisles', 'millbrook', 'capeharbor'];

// What is left on purpose, per kind: { max: n, why }. Anything over `max` fails.
export const ALLOWED = {
};

function report(id, r, show) {
    const kinds = Object.keys(r.counts).sort();
    console.log(`[sweep] ${id}: ${r.chunks} chunks, ${r.things} things looked at; ${kinds.length ? kinds.map((k) => `${k} ${r.counts[k]}`).join(', ') : 'nothing wrong'}`);
    let fails = 0;
    for (const k of kinds) {
        const al = (ALLOWED[id] && ALLOWED[id][k]) || ALLOWED[k];
        const over = r.counts[k] > (al ? al.max : 0);
        if (over) fails++;
        console.log(`[sweep] ${id} ${over ? 'FAIL' : 'allowed'} ${k}: ${r.counts[k]}${al ? ` (allowed ${al.max}: ${al.why})` : ''}`);
        for (const f of r.list.filter((f) => f.kind === k).slice(0, show)) console.log(`[sweep] ${id}    ${f.what}, ${f.where} (${f.x}, ${f.z}): ${f.by} m`);
    }
    return fails;
}

if (arg('browser', false)) {
    // ---------------------------------------------------------------- in the game's page
    const { openCity } = await import('./lib/city.mjs');
    const only = arg('city', '');
    let code = 0;
    for (const id of CITIES) {
        if (only && id !== only) continue;
        const { browser, page, errors } = await openCity(id);
        const r = await page.evaluate(`(${sweepCore.toString()})(window.__NH_sweepEnv())`).catch((e) => ({ error: String(e) }));
        await browser.close();
        if (r.error) { console.log(`[sweep] ${id} FAIL in the page: ${r.error}`); code = 1; continue; }
        if (errors.length) { console.log(`[sweep] ${id} FAIL page errors: ${errors.slice(0, 3).join(' | ')}`); code = 1; }
        if (report(id + ' (browser)', r, +arg('show', 3))) code = 1;
    }
    console.log(code ? '[sweep] FAILED' : '[sweep] passed (browser)');
    process.exit(code);
}

if (!process.env.NH_SWEEP_CHILD) {
    const only = arg('city', '');
    let code = 0;
    for (const id of CITIES) {
        if (only && id !== only) continue;
        const r = spawnSync(process.execPath, ['--max-old-space-size=8000', '--import', pathToFileURL(path.join(here, 'lib', 'three-node.mjs')).href, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { env: { ...process.env, NH_SWEEP_CHILD: id }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    console.log(code ? '[sweep] FAILED' : '[sweep] passed');
    process.exit(code);
}

// ---------------------------------------------------------------- one map, in node
const id = process.env.NH_SWEEP_CHILD;
if (id !== 'miami') globalThis.__NH_FORCE_CITY = id;
const t0 = Date.now();
globalThis.__NH_TIDY_LOG = [];
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const R = await import(src('world/region.js'));
const plan = new P.Plan(1);
plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
// a city: the whole world; Miami: its real-map quarter and 100 m round it
const bounds = id === 'miami' ? { x0: R.REGION.x0 - 100, z0: R.REGION.z0 - 100, x1: R.REGION.x0 + R.REGION.w + 100, z1: R.REGION.z0 + R.REGION.h + 100 } : { x0: P.WORLD.x0, z0: P.WORLD.z0, x1: P.WORLD.x1, z1: P.WORLD.z1 };
const r = sweepCore({ plan, C, ROAD_BY_ID: P.ROAD_BY_ID, DISTRICTS: P.DISTRICTS, SEA: P.D.SEA, bounds, bld: plan.miami && plan.miami.data.bld });
if (globalThis.__NH_TIDY_LOG.length) console.log(`[sweep] ${id}: landmarks moved clear of the roads: ${globalThis.__NH_TIDY_LOG.join('; ')}`);
if (plan.tidy) { const f = plan.tidy.fitStats(); console.log(`[sweep] ${id}: buildings of the map: ${f.kept} as they are, ${f.trimmed} trimmed, ${f.out} left out; belt lots: ${f.lots}, of them ${f.lotsOpen} left open`); }
const fails = report(id, r, +arg('show', 4));
const out = arg('json', '');
if (out && out !== true) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, `sweep_${id}.json`), JSON.stringify(r)); }
console.log(`[sweep] ${id}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(fails ? 1 : 0);
