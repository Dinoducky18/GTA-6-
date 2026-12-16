// Round 31 integration: the car bodies ship once, in the Full Content pack (web/tools/packs/content.mjs cars/<id>.glb,
// read by src/assets/carpack.js); Light takes only the most-seen cars (LIGHT_CARS, round 32), Mini none, and the older HD texture pack leaves them out unless
// --hd-pack-cars (web/build.mjs).
//   node --import ./web/test/lib/three-node.mjs web/test/r31carpack.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, what) => { console.log(`[carpack] ${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) fails++; };
const { collect, CAPS, LIGHT_CARS } = await import('../tools/packs/content.mjs');
const { pathAllowed } = await import('../src/assets/pack_format.js');
const cdir = path.join(WEB, 'assets', 'cars');
const embed = new Set(JSON.parse(fs.readFileSync(path.join(cdir, 'embed.json'), 'utf8')));
const want = fs.readdirSync(cdir).filter((f) => /^[a-z0-9_]{1,40}\.glb$/.test(f) && !embed.has(f.slice(0, -4))).sort();
const size = (f) => (f.bytes ? f.bytes.length : fs.statSync(f.file).size);
const full = await collect({ edition: 'full' });
const cars = full.filter((f) => f.path.startsWith('cars/'));
ok(cars.length === want.length && want.every((f) => cars.some((c) => c.path === `cars/${f}`)), `Full: every car the page does not embed is in the Content pack (${cars.length} of ${want.length})`);
ok(!cars.some((c) => embed.has(path.basename(c.path, '.glb'))), 'Full: no embedded car twice');
ok(cars.every((c) => pathAllowed(c.path)), 'Full: every car path is one the pack container takes');
const total = full.reduce((n, f) => n + size(f), 0);
ok(total <= CAPS.full, `Full Content pack under its cap: ${total.toLocaleString('en-US')} bytes`);
for (const ed of ['light', 'mini']) {
    const items = await collect({ edition: ed });
    const t = items.reduce((n, f) => n + size(f), 0);
    const lc = items.filter((f) => f.path.startsWith('cars/')).map((f) => path.basename(f.path, '.glb')).sort();
    if (ed === 'mini') ok(lc.length === 0, 'mini: no cars in the Content pack');
    else ok(lc.length === LIGHT_CARS.length && LIGHT_CARS.every((id) => lc.includes(id)), `light: the ${LIGHT_CARS.length} most-seen cars in the Content pack (${lc.join(', ')})`);
    ok(t <= CAPS[ed], `${ed}: ${t.toLocaleString('en-US')} bytes, under ${CAPS[ed].toLocaleString('en-US')}`);
}
const build = fs.readFileSync(path.join(WEB, 'build.mjs'), 'utf8');
ok(/--hd-pack-cars/.test(build) && /process\.argv\.includes\('--hd-pack-cars'\)/.test(build), 'the older HD texture pack takes the cars only with --hd-pack-cars');
const main = fs.readFileSync(path.join(WEB, 'src', 'main.js'), 'utf8');
ok(main.indexOf('carPackStart()') > main.indexOf('await loadCarModels()'), 'the game reads the pack cars after the embedded ones (main.js)');
console.log(fails ? `[carpack] ${fails} failed` : '[carpack] passed');
process.exit(fails ? 1 : 0);
