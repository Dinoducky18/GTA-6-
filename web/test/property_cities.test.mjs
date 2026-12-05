// Round 23: homes to buy in the four cities that are not Miami (game/propsites.js, the CITYMAP branch), in node.js:
//
//   node web/test/property_cities.test.mjs [--city newyork]
//
// For each city: between 5 and 9 homes, on land, each in a district of the city itself (not one of Miami's that stand
// for it), ids unique and named by district ('h:c:<district>'), no two closer than 30 m to each other or to a business,
// a spread of prices (the dearest at least four times the cheapest), the same places on a second run, and the city's
// level of prices (New York's dearest above Las Vegas's dearest). Each city runs in a child process (its map is chosen
// when the code is loaded).
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CITIES = ['newyork', 'atlanta', 'losangeles', 'lasvegas'];
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };

if (!process.env.NH_PROP_CHILD) {
    let code = 0; const top = {};
    for (const id of CITIES) {
        if (arg('city', '') && id !== arg('city', '')) continue;
        const r = spawnSync(process.execPath, ['--max-old-space-size=8000', '--import', pathToFileURL(path.join(here, 'lib', 'three-node.mjs')).href, fileURLToPath(import.meta.url)], { env: { ...process.env, NH_PROP_CHILD: id }, encoding: 'utf8' });
        process.stdout.write(r.stdout); process.stderr.write(r.stderr);
        const m = /dearest (\d+)/.exec(r.stdout); if (m) top[id] = +m[1];
        if (r.status !== 0) code = 1;
    }
    if (top.newyork && top.lasvegas && !(top.newyork > top.lasvegas)) { console.log('[propcity] FAIL New York\'s dearest home is not dearer than Las Vegas\'s'); code = 1; }
    console.log(code ? '[propcity] FAILED' : '[propcity] passed');
    process.exit(code);
}

const id = process.env.NH_PROP_CHILD;
globalThis.__NH_FORCE_CITY = id;
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { planSites } = await import(src('game/actsites.js'));
const { planProperty } = await import(src('game/propsites.js'));
const { MIAMI_D0 } = await import(src('world/miami/consts.js'));
const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, {});
const S = planSites(plan, C, {});
const t0 = performance.now();
const L = planProperty(plan, C, { sites: S.sites, existing: S.sites });
const ms = performance.now() - t0;
const L2 = planProperty(plan, C, { sites: S.sites, existing: S.sites });
const bad = [];
const check = (ok, m) => { if (!ok) { bad.push(m); console.log(`[propcity] ${id}: FAIL ${m}`); } };
const homes = L.filter((p) => p.type === 'home');
check(homes.length >= 5 && homes.length <= 9, `${homes.length} homes (5 to 9 wanted)`);
check(new Set(L.map((p) => p.id)).size === L.length, 'ids are not unique');
check(JSON.stringify(L) === JSON.stringify(L2), 'a second run places them differently');
const names = new Set(P.DISTRICTS.filter((d) => d && !d.off && d.id >= MIAMI_D0).map((d) => d.name));
for (const h of homes) {
    check(/^h:c:[a-z0-9-]+(:\d+)?$/.test(h.id), `${h.id}: not named by its district`);
    check(names.has(h.district), `${h.id}: district "${h.district}" is not one of the city's own`);
    check(plan.heightRaw(h.x, h.z) > 0.4, `${h.id} stands in the water`);
    check(h.slots >= 2 && h.price > 0, `${h.id}: no garage or no price`);
    for (const p of L) if (p !== h && Math.hypot(p.x - h.x, p.z - h.z) < 30) check(false, `${h.id} is ${Math.hypot(p.x - h.x, p.z - h.z).toFixed(0)} m from ${p.id}`);
}
const prices = homes.map((h) => h.price);
if (prices.length) check(Math.max(...prices) >= 4 * Math.min(...prices), `prices ${Math.min(...prices)} to ${Math.max(...prices)}: too little spread between districts`);
for (const h of homes) console.log(`[propcity] ${id}: ${h.id.padEnd(28)} ${String(h.price).padStart(7)}  ${h.name}${h.building >= 0 ? '' : ' (by the road)'}`);
console.log(`[propcity] ${id}: ${homes.length} homes, ${L.length - homes.length} businesses, placed in ${ms.toFixed(0)} ms; dearest ${Math.max(0, ...prices)}`);
process.exit(bad.length ? 1 : 0);
