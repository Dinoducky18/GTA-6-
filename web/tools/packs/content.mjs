// The Content pack's collector (round 31; the shared pack contract in docs/briefs/ROUND31-RULES.md): what goes into the
// `content` pack of each edition, as a list of files, most valuable first, fitted under that edition's cap.
//
//   import { collect } from './web/tools/packs/content.mjs';
//   const files = await collect({ edition: 'full' | 'light' | 'mini', cap });   // [{ path, bytes }]
//   node web/tools/packs/content.mjs [--edition full] [--out <folder>]           the list and the sizes; --out writes them
//
// What is in it (DATA ONLY: map data, JSON; never code). The game's code for all of it is in the game:
//   meta/index.json            the list of what this pack carries (regions, and the cities with missions or activities)
//   missions/<city>.json       story chains, side jobs, races, odd jobs, set-ups for each city and region
//                              (source: web/tools/content/missions/<city>.mjs, checked by web/src/game/content/validate.js)
//   activities/<city>.json     collectables and sights to see (source: web/tools/content/activities/<city>.mjs)
//   city/<region>.bin.gz       the map data of each new region (web/models/regions/<id>.bin.gz, made by
//                              web/tools/city/synth.mjs and convert.mjs from web/tools/city/designs/<id>.mjs)
//   cars/<id>.glb              (integration, Full only) the car bodies the page does not embed (web/assets/cars/)
//   anim/cmu/...               (integration) the everyday motion capture of sbs-r31-ai-anim (content_anim.mjs), in the room
//                              left after the places and their voices
//   Light and Mini also: what the Round 24-30 Content pack held, so nothing is lost when players move to the new packs
//   (from the packs worker's example collector): city/<id>.bin.gz the other nine cities' map data, and people/<name>
//   the realistic people when they were fetched and fit (read by src/assets/lookpack.js through lookFromPacks)
// The order (most valuable first): the index, every city's missions and activities (small, and they give every city
// more to do), then the regions, smallest first in Mini (each is a whole new place, but Mini keeps only what measured
// cheap enough: MINI_REGIONS). Nothing is padded: the pack is as big as what is really in it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, '..', '..');
const SRC = (p) => pathToFileURL(path.join(WEB, 'src', p)).href;
export const CAPS = { full: 395_000_000, light: 23_000_000, mini: 8_000_000 };
// the regions Mini carries (measured on the Mini build: REPORT-sbs-r31-content.md 3.0); the others are Light and Full only
// (round 32) the Light Content pack's cars, most seen in traffic first (src/ai/traffic.js mixes, carprofiles.js VARIANTS)
export const LIGHT_CARS = ['taxi', 'pickup', 'taxicv', 'saloon'];
export const MINI_REGIONS = ['pinecrest', 'millbrook', 'redmesa', 'gullisles', 'capeharbor'];
// the step kinds the game's missions system knows in every city (missions/steps.js, story/city/steps.js, game/content/steps.js)
export const STEP_KINDS = ['scene', 'goto', 'enter', 'pickup', 'follow', 'chase', 'escape', 'defend', 'kill', 'steal', 'photo', 'plant', 'hack', 'crack', 'deliver', 'lose', 'survive', 'wait', 'switch', 'choice', 'race', 'dash', 'table', 'trial', 'hunt', 'stunt'];

const json = (v) => Buffer.from(JSON.stringify(v));
async function sources(kind) {
    const dir = path.join(HERE, '..', 'content', kind);
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.mjs') && !n.startsWith('_')).sort()) out.push({ city: f.replace('.mjs', ''), data: (await import(pathToFileURL(path.join(dir, f)).href)).default });
    return out;
}

export async function collect({ edition = 'full', cap } = {}) {
    const ed = edition === 'lite' || edition === 'hd' ? 'full' : edition;
    cap = cap || CAPS[ed] || CAPS.full;
    const { checkMissions, checkActivities } = await import(SRC('game/content/validate.js'));
    const { REGION_IDS, CITY_IDS } = await import(SRC('core/city.js'));
    const items = [];
    const errors = [];
    for (const { city, data } of await sources('missions')) {
        if (!CITY_IDS.includes(city)) { errors.push(`missions/${city}: no such city`); continue; }
        const r = checkMissions(data, { steps: STEP_KINDS });
        if (!r.ok) { errors.push(...r.errors.map((e) => `missions/${city}: ${e}`)); continue; }
        items.push({ path: `missions/${city}.json`, bytes: json(data), city, kind: 'missions' });
    }
    for (const { city, data } of await sources('activities')) {
        if (!CITY_IDS.includes(city)) { errors.push(`activities/${city}: no such city`); continue; }
        const r = checkActivities(data);
        if (!r.ok) { errors.push(...r.errors.map((e) => `activities/${city}: ${e}`)); continue; }
        items.push({ path: `activities/${city}.json`, bytes: json(data), city, kind: 'activities' });
    }
    if (errors.length) throw new Error(`content pack: ${errors.length} problem(s):\n  ${errors.slice(0, 30).join('\n  ')}`);
    const regions = [];
    for (const id of REGION_IDS) {
        const def = (await import(SRC(`data/cities/${id}.js`))).default, f = path.join(WEB, 'models', 'regions', `${id}.bin.gz`);
        if (!def.ready || !fs.existsSync(f)) continue;
        if (ed === 'mini' && !MINI_REGIONS.includes(id)) continue;
        regions.push({ path: `city/${id}.bin.gz`, bytes: fs.readFileSync(f), city: id, kind: 'region' });
    }
    regions.sort((a, b) => a.bytes.length - b.bytes.length);
    // (Light and Mini: the other cities first, as the older pack had them; the people last, all or nothing)
    const legacy = [], people = [];
    if (ed !== 'full') {
        const { CONTENT_CITIES } = await import(SRC('assets/lookpack_format.js'));
        for (const id of CONTENT_CITIES) { const f = path.join(WEB, 'models', 'cities', `${id}.bin.gz`); if (fs.existsSync(f)) legacy.push({ path: `city/${id}.bin.gz`, bytes: fs.readFileSync(f), city: id, kind: 'city' }); }
        try {
            const { planContentPack } = await import(pathToFileURL(path.join(HERE, '..', 'lookpack.mjs')).href);
            const ppl = planContentPack({ parts: ['people'], cap: 1e9, gzipBin: true });
            for (const x of ppl.list) people.push({ path: x.path, bytes: fs.readFileSync(x.from), kind: 'people' });
        } catch (e) { /* no people fetched on this machine */ }
    }
    // fit under the cap: the index is written last, with only what went in (and its own size kept back)
    const keep = [], room = cap - 96 * 1024;      // (room for the container's own header and index)
    let used = 0;
    for (const it of [...items, ...legacy, ...regions]) { if (used + it.bytes.length > room) continue; keep.push(it); used += it.bytes.length; }
    // the baked voices of the pack lines (web/tools/content/voices/bake.mjs; git-ignored output: made on the machine that
    // builds the packs), each city whole or not at all; a region's only where the region itself went
    const VO = path.join(HERE, '..', 'content', 'voices', 'out');
    const placed = new Set(keep.filter((k) => k.kind === 'missions').map((k) => k.city));
    for (const city of fs.existsSync(VO) ? fs.readdirSync(VO).filter((d) => !d.startsWith('.')).sort() : []) {
        const dir = path.join(VO, city), ixf = path.join(dir, 'index.json');
        if (!placed.has(city) || !fs.existsSync(ixf) || (REGION_IDS.includes(city) && !keep.some((k) => k.kind === 'region' && k.city === city))) continue;
        const ix = JSON.parse(fs.readFileSync(ixf, 'utf8')), set = [{ path: `voices/${city}/index.json`, bytes: fs.readFileSync(ixf), kind: 'voices', city }];
        if (!fs.existsSync(path.join(dir, 'clips.bin'))) continue;
        set.push({ path: `voices/${city}/clips.bin`, bytes: fs.readFileSync(path.join(dir, 'clips.bin')), kind: 'voices', city });
        const n = set.reduce((a, x) => a + x.bytes.length, 0);
        if (used + n <= room) { keep.push(...set); used += n; }
    }
    // (integration) the everyday motion capture (sbs-r31-ai-anim, web/tools/packs/content_anim.mjs; read by
    // src/game/mocappack.js under anim/cmu/), in the room left after the places and their voices
    {
        const left = room - used - 64 * 1024;      // (content_anim counts its clips against the cap; its index and credits are small)
        // (Mini: the content pack is full of places and voices, so Mini's motion capture goes in the Mini HD pack instead:
        // hd.mjs, read by mocappack.js from 'content' and then 'hd')
        if (left > 0 && ed !== 'mini') {
            const anim = await (await import('./content_anim.mjs')).collect({ edition: ed, cap: left });
            const set = anim.map((x) => ({ path: x.path, bytes: x.bytes || fs.readFileSync(x.file), kind: 'anim' }));
            const n = set.reduce((a, x) => a + x.bytes.length, 0);
            if (set.length && used + n <= room) { keep.push(...set); used += n; }
        }
    }
    // (integration) Full only: the car bodies made from CC BY 4.0 / CC0 models (web/assets/cars/<id>.glb, credits in
    // web/assets/cars/CREDITS.md and inside each file) that the page does not embed (embed.json), as cars/<id>.glb, read
    // by src/assets/carpack.js. They are no longer put in the older HD texture pack (build.mjs --hd-pack-cars), so they
    // ship once. Light keeps its five embedded Light copies (its pack has no room for the rest: REPORT-sbs-r31-integration);
    // Mini has none
    if (ed === 'full') {
        const cdir = path.join(WEB, 'assets', 'cars'), lf = path.join(cdir, 'embed.json');
        const embed = new Set(fs.existsSync(lf) ? JSON.parse(fs.readFileSync(lf, 'utf8')) : []);
        const cars = fs.existsSync(cdir) ? fs.readdirSync(cdir).filter((f) => /^[a-z0-9_]{1,40}\.glb$/.test(f) && !embed.has(f.slice(0, -4))).sort() : [];
        for (const f of cars) { const file = path.join(cdir, f), n = fs.statSync(file).size; if (used + n > room) continue; keep.push({ path: `cars/${f}`, file, size: n, kind: 'car' }); used += n; }
    }
    // (round 32, owner) Light: the four car bodies seen most in traffic (taxi, pickup, the Crown Victoria taxi, saloon: about
    // 12 % of the cars on the road), as their Light copies (web/assets/cars/light/<id>.glb), in the room left. The same
    // reader takes them (src/assets/carpack.js). Light's other cars keep the built-in bodies.
    if (ed === 'light') {
        const ldir = path.join(WEB, 'assets', 'cars', 'light');
        for (const id of LIGHT_CARS) { const file = path.join(ldir, `${id}.glb`); if (!fs.existsSync(file)) continue; const n = fs.statSync(file).size; if (used + n > room) continue; keep.push({ path: `cars/${id}.glb`, file, size: n, kind: 'car' }); used += n; }
    }
    const pplBytes = people.reduce((n, x) => n + x.bytes.length, 0);
    if (people.length && used + pplBytes <= room) { keep.push(...people); used += pplBytes; }
    // (a region's missions and activities only go where the region itself went)
    const inRegions = new Set(keep.filter((k) => k.kind === 'region').map((k) => k.city));
    const files = keep.filter((k) => k.kind !== 'missions' && k.kind !== 'activities' || !REGION_IDS.includes(k.city) || inRegions.has(k.city));
    const index = { format: 1, edition: ed, regions: [...inRegions], missions: files.filter((k) => k.kind === 'missions').map((k) => k.city), activities: files.filter((k) => k.kind === 'activities').map((k) => k.city) };
    const out = [{ path: 'meta/index.json', bytes: json(index) }, ...files.map(({ path: p, bytes, file }) => (bytes ? { path: p, bytes } : { path: p, file }))];
    // (every path must be one the pack container takes: src/assets/pack_format.js PATH_RE; a refused one is an error here, not a file lost)
    try { const { PATH_RE } = await import(SRC('assets/pack_format.js')); const bad = out.filter((f) => !PATH_RE.test(f.path)); if (bad.length) throw new Error(`content pack: paths the container refuses: ${bad.map((f) => f.path).join(', ')}`); } catch (e) { if (/refuses/.test(e.message)) throw e; }
    return out;
}

// node web/tools/packs/content.mjs [--edition full|light|mini] [--out <folder>]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
    // --check <city>: only that city's sources, checked as the game checks them (for whoever is writing them)
    if (arg('check', '')) {
        const city = arg('check'), { checkMissions, checkActivities } = await import(SRC('game/content/validate.js'));
        let bad = 0;
        for (const [kind, fn] of [['missions', (d) => checkMissions(d, { steps: STEP_KINDS })], ['activities', checkActivities]]) {
            const f = path.join(HERE, '..', 'content', kind, `${city}.mjs`);
            if (!fs.existsSync(f)) { console.log(`[check ${city}] ${kind}: no file`); continue; }
            const data = (await import(pathToFileURL(f).href)).default, r = fn(data);
            if (data.city !== city) { r.ok = false; r.errors.push(`city is ${data.city}, not ${city}`); }
            console.log(`[check ${city}] ${kind}: ${r.ok ? `ok (${kind === 'missions' ? `${data.missions.length} missions, ${(data.chains || []).length} chains` : `${data.activities.length} sets`}, ${JSON.stringify(data).length} bytes)` : `${r.errors.length} problem(s)`}`);
            for (const e of r.errors.slice(0, 40)) console.log(`  ${e}`);
            if (!r.ok) bad++;
        }
        process.exit(bad ? 1 : 0);
    }
    const eds = arg('edition', '') ? [arg('edition')] : ['full', 'light', 'mini'];
    for (const ed of eds) {
        const files = await collect({ edition: ed });
        const sz = (f) => (f.bytes ? f.bytes.length : fs.statSync(f.file).size);
        const total = files.reduce((a, f) => a + sz(f), 0);
        console.log(`[content ${ed}] ${files.length} files, ${total.toLocaleString('en-US')} bytes (${(total / 1e6).toFixed(2)} MB of ${(CAPS[ed] / 1e6).toFixed(0)} MB)`);
        for (const f of files) console.log(`  ${f.path.padEnd(32)} ${sz(f).toLocaleString('en-US').padStart(12)}`);
        const out = arg('out', '');
        if (out) { for (const f of files) { const p = path.join(out, ed, f.path); fs.mkdirSync(path.dirname(p), { recursive: true }); if (f.bytes) fs.writeFileSync(p, f.bytes); else fs.copyFileSync(f.file, p); } console.log(`  written to ${path.join(out, ed)}`); }
    }
}
