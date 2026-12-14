// Round 29: the repeatable pipeline that puts a free Sketchfab model on a vehicle of the catalogue, for batches.
//
//   node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --ids saloon,civic [--uid <uid>]
//   node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --rating good [--limit 10] [--from 0]
//   node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --half 1|2 [--from n --limit n]   (the batches)
//   node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_pipeline.mjs --credits     (CREDITS.md from credits/ only)
//   motorbikes: --ids "bike:Kawasaki Ninja H2" or --rating good --bikes (files bike_<id>.glb, bikemodel.js bikeId)
//        [--work <scratch folder>] [--dest web/assets/cars] [--dry] [--keep]
//
// For each vehicle (its candidate from docs/reports/sketchfab-coverage.json, made by sketchfab_coverage.mjs, or --uid):
//   1. licence check   GET /v3/models/<uid>: still downloadable, licence CC BY or CC0 (else skipped, said why)
//   2. download        GET /v3/models/<uid>/download -> the .glb, into <work>/<id>/ (data only: nothing in it is run)
//   3. slim and fit    carglb_slim.mjs: hand-written settings (carglb_cars.mjs) if the id has them, else --auto (the
//                      nose, paint, lamps, glass, wheels found from names, colours and places); full and --light copies;
//                      scaled to the catalogue's length, its wheels on the catalogue's axles in the game
//   4. checks          the made model against the catalogue: wheelbase within 3 %, tyre radius within 15 %, height
//                      within 8 %, width over the mirrors under 1.2 x the body's, four wheels, head and tail lamps (and the
//                      police lamps on a police car); the same bounds as web/test/carglb.test.mjs.
//                      A model that fails is NOT installed: it is listed as "needs hand-written rules" (carglb_cars.mjs)
//   5. credits         web/assets/cars/credits/<id>.json (title, author, link, licence, uid, date checked) and the table
//                      in web/assets/cars/CREDITS.md, made from them (CREDITS.md: remake it after merging batches with --credits); the game shows the credit carried in each file
// Writes <work>/pipeline-report.json and prints one line a vehicle. --dry: steps 1 and 2 only.
// Uses curl (the environment's proxy adds the Sketchfab token for api.sketchfab.com).

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const flag = (n) => args.includes('--' + n);
const { PROFILES } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'carprofiles.js')).href);
const { CARS } = await import(pathToFileURL(path.join(here, 'carglb_cars.mjs')).href);
const { BIKE_LIST, bikeSpec, bikeId } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'bikemodel.js')).href);
// (round 29) motorbikes: the coverage table's bike:<name> rows; their files are bike_<id> (bikemodel.js bikeId)
const fileId = (rowId) => (rowId.startsWith('bike:') ? bikeId(rowId.slice(5)) : rowId);
const specOf = (rowId) => {
    if (!rowId.startsWith('bike:')) return PROFILES[rowId];
    const name = rowId.slice(5);
    if (!BIKE_LIST[name]) return null;
    const S = bikeSpec(name);
    return { bike: name, wb: S.wb, wr: (S.rF + S.rR) / 2, H: S.headH + 0.12, W: 0.8 };
};
const work = path.resolve(opt('work', path.join(os.tmpdir(), 'sbs-pipeline')));
const dest = path.resolve(opt('dest', path.join(web, 'assets', 'cars')));
fs.mkdirSync(work, { recursive: true });

function curlJson(url) {
    const out = execFileSync('curl', ['-s', '--max-time', '60', '-w', '\n%{http_code}', url], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const i = out.lastIndexOf('\n');
    return { code: +out.slice(i + 1), body: (() => { try { return JSON.parse(out.slice(0, i)); } catch (e) { return null; } })() };
}

// ------------------------------------------------------------------ what to do
const coverageFile = path.join(web, '..', 'docs', 'reports', 'sketchfab-coverage.json');
const coverage = fs.existsSync(coverageFile) ? JSON.parse(fs.readFileSync(coverageFile, 'utf8')).rows : [];
let jobs = [];
if (opt('ids')) {
    for (const id of opt('ids').split(',')) {
        const row = coverage.find((r) => r.id === id || fileId(r.id) === id);
        const uid = opt('uid') || (CARS[id] && CARS[id].uid) || (row && row.candidates[0] && row.candidates[0].uid);
        jobs.push({ id: row ? row.id : id, uid });
    }
} else if (opt('half')) {
    // the batches: the good and rough cars, trucks and buses not done yet, in the coverage table's order, split in two
    const list = coverage.filter((r) => ['good', 'rough'].includes(r.rating) && !r.id.startsWith('bike:') && r.candidates.length);
    const mid = Math.ceil(list.length / 2), h = +opt('half');
    jobs = (h === 1 ? list.slice(0, mid) : list.slice(mid)).map((r) => ({ id: r.id, uid: r.candidates[0].uid }));
    const from = +opt('from', 0), limit = +opt('limit', jobs.length);
    jobs = jobs.slice(from, from + limit);
    console.log(`[pipeline] half ${h}: ${jobs.length} vehicles (${jobs[0] && jobs[0].id} .. ${jobs.length && jobs[jobs.length - 1].id})`);
} else if (opt('rating')) {
    jobs = coverage.filter((r) => r.rating === opt('rating') && (flag('bikes') ? r.id.startsWith('bike:') : !r.id.startsWith('bike:')) && r.candidates.length).map((r) => ({ id: r.id, uid: r.candidates[0].uid }));
    const from = +opt('from', 0), limit = +opt('limit', jobs.length);
    jobs = jobs.slice(from, from + limit);
} else if (!flag('credits')) { console.error('give --ids a,b, --half 1|2, --rating good|rough or --credits'); process.exit(2); }

// ------------------------------------------------------------------ one vehicle
// (one credit file a car, web/assets/cars/credits/<id>.json: two batch sessions never write the same file)
const creditDir = path.join(dest, 'credits');
const readCredits = () => { const all = {}; if (fs.existsSync(creditDir)) for (const f of fs.readdirSync(creditDir).sort()) if (f.endsWith('.json')) all[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(creditDir, f), 'utf8')); return all; };
const credits = {};
const report = [];
for (const { id: rowId, uid } of jobs) {
    const id = fileId(rowId), P = specOf(rowId), line = { id, uid, steps: [] };
    report.push(line);
    const fail = (why) => { line.result = 'skipped'; line.why = why; console.log(`[pipeline] ${id}: skipped (${why})`); };
    if (!P) { fail('not in the catalogue'); continue; }
    if (!uid) { fail('no candidate'); continue; }
    // 1. licence
    const m = curlJson(`https://api.sketchfab.com/v3/models/${uid}`).body;
    const slug = m && m.license && m.license.slug;
    if (!m) { fail('the model could not be looked up'); continue; }
    if (!m.isDownloadable) { fail('no longer downloadable'); continue; }
    if (!['by', 'cc0'].includes(slug)) { fail(`licence ${slug || 'unknown'} (only CC BY and CC0 are used)`); continue; }
    const meta = { title: m.name, author: m.user && m.user.username, url: m.viewerUrl || `https://sketchfab.com/3d-models/${uid}`, licence: slug === 'by' ? 'CC BY 4.0' : 'CC0 1.0', uid, checked: new Date().toISOString().slice(0, 10) };
    line.meta = meta; line.steps.push('licence ok');
    // 2. download
    const dir = path.join(work, id);
    fs.mkdirSync(dir, { recursive: true });
    const glb = path.join(dir, 'model.glb');
    if (!fs.existsSync(glb) || fs.statSync(glb).size < 1000) {
        const d = curlJson(`https://api.sketchfab.com/v3/models/${uid}/download`);
        const g = d.body && d.body.glb;
        if (d.code !== 200 || !g || !g.url) { fail(`no .glb to download (HTTP ${d.code})`); continue; }
        if (g.size > 400 * 1048576) { fail(`the .glb is ${(g.size / 1048576).toFixed(0)} MB (over 400 MB)`); continue; }
        const r = spawnSync('curl', ['-s', '--fail', '--max-time', '900', '-o', glb, g.url]);
        if (r.status !== 0 || !fs.existsSync(glb)) { fail('the download failed'); continue; }
        if (fs.readFileSync(glb).subarray(0, 4).toString() !== 'glTF') { fs.rmSync(glb); fail('the download is not a .glb'); continue; }
    }
    line.steps.push(`downloaded ${(fs.statSync(glb).size / 1048576).toFixed(1)} MB`);
    if (flag('dry')) { line.result = 'downloaded'; console.log(`[pipeline] ${id}: downloaded (dry run)`); continue; }
    // 3. slim and fit, both copies, to the scratch folder first
    const metaFile = path.join(dir, 'meta.json');
    fs.writeFileSync(metaFile, JSON.stringify(meta));
    const slim = (light) => {
        const out = path.join(dir, light ? 'light.glb' : 'full.glb');
        const a = [path.join(here, 'carglb_slim.mjs'), id, glb, '--out', out, '--work', path.join(dir, 'tex')];
        if (!CARS[id]) a.push('--auto', metaFile);
        if (light) a.push('--light');
        const r = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(web, 'test', 'lib', 'three-node.mjs')).href, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
        const last = (r.stdout || '').trim().split('\n').pop();
        try { return { out, ...JSON.parse(last) }; } catch (e) { return { error: ((r.stderr || '') + (r.stdout || '')).trim().split('\n').slice(-3).join(' | ') }; }
    };
    const full = slim(false);
    if (full.error) { fail(`could not be made: ${full.error.slice(0, 200)}`); continue; }
    // 4. checks against the catalogue
    const bad = [];
    if (Math.abs(full.wheelbase / P.wb - 1) > 0.03) bad.push(`wheelbase ${full.wheelbase} m, catalogue ${P.wb}`);
    if (Math.abs(full.tyreR / P.wr - 1) > 0.15) bad.push(`tyre radius ${full.tyreR} m, catalogue ${P.wr}`);
    if (!P.bike && Math.abs(full.size[1] / P.H - 1) > 0.08) bad.push(`height ${full.size[1]} m, catalogue ${P.H}`);
    if (!P.bike && full.size[0] > P.W * 1.2) bad.push(`width ${full.size[0]} m over the mirrors, body ${P.W} m`);
    if (full.tris.full > 34000 || full.tris.mid > 6500) bad.push('over the triangle budget');
    if (!full.lamps || !full.lamps.includes(1) || !full.lamps.includes(2)) bad.push(`lamps found: ${(full.lamps || []).join(' ')} (head 1 and tail 2 needed)`);
    if (P.police && !(full.lamps.includes(3) && full.lamps.includes(4))) bad.push('no red and blue police lamps');
    line.measure = { size: full.size, wheelbase: full.wheelbase, track: full.track, tyreR: full.tyreR, tris: full.tris };
    if (bad.length) { line.result = 'needs hand-written rules'; line.why = bad.join('; '); console.log(`[pipeline] ${id}: needs hand-written rules (${line.why})`); continue; }
    const light = slim(true);
    if (light.error) { fail(`light copy: ${light.error.slice(0, 200)}`); continue; }
    // installed: the two files, the credit
    fs.mkdirSync(path.join(dest, 'light'), { recursive: true });
    fs.copyFileSync(full.out, path.join(dest, `${id}.glb`));
    fs.copyFileSync(light.out, path.join(dest, 'light', `${id}.glb`));
    credits[id] = meta;
    line.result = 'installed'; line.bytes = { full: full.bytes, light: light.bytes };
    console.log(`[pipeline] ${id}: installed (${meta.title} by ${meta.author}, ${meta.licence}; ${full.tris.full} triangles, ${(full.bytes / 1048576).toFixed(2)} MB)`);
}

// ------------------------------------------------------------------ credits
if (!flag('dry')) {
    for (const [id, c] of Object.entries(CARS)) if (!credits[id] && !fs.existsSync(path.join(creditDir, `${id}.json`))) credits[id] = { title: c.title, author: c.author, url: c.url, licence: c.licence, uid: c.uid, checked: '2026-12-14' };
    fs.mkdirSync(creditDir, { recursive: true });
    for (const [id, c] of Object.entries(credits)) fs.writeFileSync(path.join(creditDir, `${id}.json`), JSON.stringify(c, null, 1) + '\n');
    // (the batches (--half) leave CREDITS.md alone: it is made once after they are merged, with --credits)
    if (!opt('half')) writeCreditsMd(dest, readCredits());
}
fs.writeFileSync(path.join(work, 'pipeline-report.json'), JSON.stringify(report, null, 1));
const n = (r) => report.filter((x) => x.result === r).length;
console.log(`[pipeline] ${report.length} vehicles: installed ${n('installed')}, needs hand-written rules ${n('needs hand-written rules')}, skipped ${n('skipped')}${flag('dry') ? `, downloaded ${n('downloaded')}` : ''}; report ${path.join(work, 'pipeline-report.json')}`);

// The credits table (CREDITS.md) from credits/<id>.json: every model in the folder, its title, author, link and licence.
function writeCreditsMd(dir, all) {
    const esc = (s) => String(s ?? '').replace(/\|/g, '/');
    const rows = Object.entries(all).sort(([a], [b]) => a.localeCompare(b)).map(([id, c]) => {
        const P = PROFILES[id];
        return `| ${P ? `${esc(P.make)} ${esc(P.model)} ${P.year}` : id} (\`${id}\`) | ${esc(c.title)} | ${esc(c.author)} | ${c.url} | ${c.licence} |`;
    });
    const md = `# Car models: credits

The car bodies in this folder (and the lighter copies in \`light/\`, for the Light edition) are made from
3D models that their authors share on Sketchfab under the **Creative Commons Attribution 4.0** licence
(CC BY 4.0, https://creativecommons.org/licenses/by/4.0/) or CC0. CC BY lets anyone use and change them,
also in a commercial work, as long as the author is credited, a link is given and the changes are said.

| Car in the game (id) | Model | Author | Link | Licence |
|---|---|---|---|---|
${rows.join('\n')}

**Changes made** (by \`web/tools/carglb_slim.mjs\`, settings in \`web/tools/carglb_cars.mjs\`, or found automatically
by the pipeline \`web/tools/sketchfab_pipeline.mjs\`): turned and scaled to the real car's size; parts hidden
inside the car and small loose pieces removed; simplified to about 30,000 triangles (Light: 9,000); the materials
merged into one and the colours of the models' pictures baked into the vertices (no pictures are kept); lamp
lenses, windows and paint marked for the game's own car shader; lens-flare cards and shadow planes removed; the
wheels separated; a simpler copy added for the middle distance. The authors do not endorse the game.

The same credits are shown in the game: Guide (title screen or pause menu), last page, "Credits: car models".
Each \`.glb\` also carries its credit in its own data (\`asset.copyright\` and \`extras\`). The licence of each was
checked through the Sketchfab API on the date in \`credits/<id>.json\` (downloadable, licence "by" or "cc0").
`;
    fs.writeFileSync(path.join(dir, 'CREDITS.md'), md);
}
