// Round 29: which vehicles of the catalogue have a free, downloadable model on Sketchfab that could replace the
// code-built body (the pipeline: web/tools/sketchfab_pipeline.mjs). For every car, truck and bus
// (src/vehicles/carprofiles.js) and motorbike (bikemodel.js) it searches Sketchfab's API for downloadable models
// under CC BY 4.0 or CC0, rates the candidates against the vehicle (make and model in the title, the year or
// generation, a sensible triangle count, not a toy/kit/part) and keeps the best three.
//
//   node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_coverage.mjs [--only id,id] [--out docs/reports]
//
// Writes docs/reports/sketchfab-coverage.md (for people) and sketchfab-coverage.json (for the pipeline).
// Uses curl (the environment's proxy adds the Sketchfab token for api.sketchfab.com; search needs none).
// A search answer is data: titles are only compared and printed, never run.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const only = (opt('only', '') || '').split(',').filter(Boolean);
const outDir = path.resolve(opt('out', path.join(web, '..', 'docs', 'reports')));
const { PROFILES } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'carprofiles.js')).href);
const { BIKE_LIST } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'bikemodel.js')).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function get(url) {
    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const out = execFileSync('curl', ['-s', '--max-time', '40', '-w', '\n%{http_code}', url], { encoding: 'utf8', maxBuffer: 64 << 20 });
            const i = out.lastIndexOf('\n'), code = +out.slice(i + 1);
            if (code === 200) return JSON.parse(out.slice(0, i));
            if (code === 429) { execFileSync('sleep', [String(10 * (attempt + 1))]); continue; }
            return null;
        } catch (e) { execFileSync('sleep', ['3']); }
    }
    return null;
}

// ------------------------------------------------------------------ the vehicles
const vehicles = [];
const seen = new Map();
for (const [id, P] of Object.entries(PROFILES)) {
    if (only.length && !only.includes(id)) continue;
    // (the police, taxi and other liveries of one model share the search: the model is the same car)
    const bare = String(P.model).replace(/\b(Police|Pursuit|Interceptor|Taxi|Utility|PPV)\b/gi, '').replace(/\s+/g, ' ').trim();
    const query = `${P.make} ${bare || P.model}`.replace(/\s+/g, ' ').trim();
    vehicles.push({ id, kind: P.style === 'bus' || /bus|coach/.test(P.style || '') ? 'bus' : ['truck', 'van'].includes(P.style) ? 'truck' : 'car', make: P.make, model: P.model, year: P.year, query, police: !!P.police });
}
for (const [name] of Object.entries(BIKE_LIST)) {
    const id = 'bike:' + name;
    if (only.length && !only.includes(id)) continue;
    const [make, ...rest] = name.split(' ');
    vehicles.push({ id, kind: 'motorbike', make: make === 'Harley-Davidson' ? 'Harley Davidson' : make, model: rest.join(' '), year: null, query: name });
}

// ------------------------------------------------------------------ rating
const norm = (s) => String(s).toLowerCase().replace(/harley-davidson/g, 'harley davidson').replace(/[^a-z0-9]+/g, ' ').trim();
const GENERIC = new Set(['police', 'pursuit', 'interceptor', 'taxi', 'utility', 'the', 'and', 'class', 'series']);
const BAD = /\b(lego|toy|rc|kit|pack|collection|set of|interior|wheels?|rims?|engine|chassis|wreck|wrecked|destroyed|burnt|rusty|rust|scrap|cartoon|stylized|stylised|chibi|minecraft|voxel|roblox|papercraft|keychain|hot ?wheels|blueprint|tyres?|tires?|seat|dashboard|steering)\b/;
// another body or a race car built on it: the shape is not the road car's
const OTHER = /\b(convertible|cabrio|cabriolet|roadster|spider|spyder|targa|nascar|rally|drift|race ?car|racing|gt3|gt4|dtm|widebody|wide body|liberty walk|lbwk|rocket bunny|custom|tuned|modified|lifted|monster|stance|hoonigan|police|sheriff|cop|taxi|cab|pickup|pick up|ute|van|limousine|limo|hearse|optimus|transformer|scan|scanned|photogrammetry|3d scan|concept|prototype)\b/;
const LOW = /\b(low ?poly|lowpoly|low-poly|ps1|psx|n64|retro style)\b/;
function rate(v, r) {
    const name = norm(r.name), words = new Set(name.split(' '));
    const makeT = norm(v.make).split(' ').filter((t) => t.length > 1);
    let modelT = norm(v.model).split(' ').filter((t) => t.length > 0 && !GENERIC.has(t));
    if (!modelT.length) modelT = norm(v.model).split(' ').filter(Boolean);      // (a name that is all such words: Police Interceptor)
    const makeHit = makeT.some((t) => words.has(t) || name.includes(t));
    // the model's name: its first word must be there (Camry, F 150 -> "f 150"/"f150", 911, Model 3 ...)
    const joined = name.replace(/ /g, '');
    const key = modelT.length ? modelT[0] : '';
    const modelHit = !!key && (words.has(key) || joined.includes(modelT.join('')) || (key.length > 3 && name.includes(key)));
    const modelAll = modelT.every((t) => words.has(t) || joined.includes(t));
    const years = [...String(r.name).matchAll(/\b(19[2-9]\d|20[0-3]\d)\b/g)].map((m) => +m[1]);
    const dy = v.year && years.length ? Math.min(...years.map((y) => Math.abs(y - v.year))) : null;
    const faces = r.faceCount || 0;
    let score = 0, notes = [];
    if (makeHit) score += 2; else notes.push('make not named');
    if (modelHit) score += 4; else notes.push('model not named');
    if (modelAll) score += 1;
    if (dy !== null) { if (dy <= 3) score += 3; else if (dy <= 8) { score += 1; notes.push(`year ${dy} off`); } else { score -= 3; notes.push(`year ${dy} off (another generation)`); } } else if (v.year) notes.push('no year');
    if (faces < 6000) { score -= 3; notes.push('very few triangles'); } else if (faces < 20000) { score -= 1; notes.push('low detail'); } else if (faces > 1500000) { score -= 1; notes.push('very heavy'); }
    if (BAD.test(name)) { score -= 8; notes.push('a part, kit, toy or wreck'); }
    if (LOW.test(name)) { score -= 2; notes.push('low-poly style'); }
    // (a police or taxi model is right for the police and taxi versions and another body for the rest; a convertible
    // or race car only where the vehicle is one)
    const vName = norm(`${v.model}`), other = OTHER.test(name) && !(OTHER.exec(name) && vName.includes(OTHER.exec(name)[1])) && !(v.police && /police|sheriff|cop|patrol|interceptor/.test(name)) && !(/taxi/.test(vName) && /taxi|cab/.test(name));
    if (other) { score -= 3; notes.push('another body or a race/police/taxi version'); }
    if (v.police && /police|cop|sheriff|patrol/.test(name)) score += 2;
    const good = makeHit && modelHit && (dy === null || dy <= 3) && faces >= 20000 && !BAD.test(name) && !LOW.test(name) && !other;
    const rough = !good && modelHit && !BAD.test(name) && faces >= 6000 && (dy === null || dy <= 8 || score >= 4);
    return { score, rating: good ? 'good' : rough ? 'rough' : 'none', notes, years, dy };
}

// ------------------------------------------------------------------ searching
const cacheFile = path.join(here, '.cache', 'sketchfab-search.json');
fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
async function search(q, licence) {
    const key = `${licence}|${q}`;
    if (cache[key]) return cache[key];
    const url = `https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=24&license=${licence}&q=${encodeURIComponent(q)}`;
    const d = get(url);
    const list = d && d.results ? d.results.map((r) => ({ uid: r.uid, name: r.name, author: r.user && r.user.username, licence: licence === 'by' ? 'CC BY 4.0' : 'CC0', faceCount: r.faceCount, url: r.viewerUrl })) : null;
    if (list) { cache[key] = list; fs.writeFileSync(cacheFile, JSON.stringify(cache)); }
    await sleep(700);
    return list || [];
}

// the five of the pilot (web/tools/carglb_cars.mjs): done, with the model chosen there
const { CARS } = await import(pathToFileURL(path.join(here, 'carglb_cars.mjs')).href);
const rows = [];
let n = 0;
for (const v of vehicles) {
    if (!seen.has(v.query)) {
        const found = [...await search(v.query, 'by'), ...await search(v.query, 'cc0')];
        if (v.year) found.push(...await search(`${v.query} ${v.year}`, 'by'));
        const byUid = new Map();
        for (const r of found) if (!byUid.has(r.uid)) byUid.set(r.uid, r);
        seen.set(v.query, [...byUid.values()]);
    }
    if (CARS[v.id]) {
        const c = CARS[v.id];
        rows.push({ ...v, rating: 'done', candidates: [{ uid: c.uid, name: c.title, author: c.author, licence: c.licence, faceCount: null, notes: ['in the game since round 29 (pilot)'] }] });
        continue;
    }
    const cands = seen.get(v.query).map((r) => ({ ...r, ...rate(v, r) })).sort((a, b) => b.score - a.score || (b.faceCount || 0) - (a.faceCount || 0));
    const best = cands.filter((c) => c.rating !== 'none').slice(0, 3);
    const rating = best.length ? best[0].rating : 'none';
    rows.push({ ...v, rating, candidates: best.length ? best : cands.slice(0, 1).filter((c) => c.score > 0) });
    if (++n % 10 === 0) console.log(`[coverage] ${n} of ${vehicles.length}`);
}

// ------------------------------------------------------------------ writing
const count = (r) => rows.filter((x) => x.rating === r).length;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'sketchfab-coverage.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), rows }, null, 1));
const esc = (s) => String(s ?? '').replace(/\|/g, '/');
let md = `# Sketchfab coverage of the vehicle catalogue (round 29)

Made by \`node --import ./web/test/lib/three-node.mjs web/tools/sketchfab_coverage.mjs\` on ${new Date().toISOString().slice(0, 10)}. Only models that are **downloadable** and
licensed **CC BY 4.0** or **CC0** were searched (Sketchfab API). The rating is automatic, from the title alone (make,
model, year, triangle count, not a toy, kit or part); a person should look at each "good" one before it is used, and
every model is checked again (licence, download) by the pipeline when it is fetched.

## 1.0 Counts

| # | Rating | Meaning | Vehicles |
|---|---|---|---|
| 1.1 | good | make and model in the title, the year within 3 (or none given), 20,000 triangles or more | ${count('good')} |
| 1.2 | rough | the model named but another year or generation (up to 8 years), less detail, or the make not named | ${count('rough')} |
| 1.3 | none | nothing usable found: keeps its code-built body | ${count('none')} |
| 1.4 | done | in the game already (the round 29 pilot) | ${count('done')} |
| 1.5 | all | cars, trucks and buses (catalogue) and motorbikes | ${rows.length} |

## 2.0 Vehicles and their candidates

| # | Id | Vehicle | Rating | Best candidates (uid: title, author, licence, triangles, notes) |
|---|---|---|---|---|
`;
rows.forEach((r, i) => {
    const c = r.candidates.map((x) => `\`${x.uid}\`: ${esc(x.name)}, ${esc(x.author)}, ${x.licence}, ${x.faceCount ? x.faceCount.toLocaleString('en') : '-'}${x.notes.length ? ` (${x.notes.join('; ')})` : ''}`).join('<br>') || '-';
    md += `| 2.${i + 1} | \`${r.id}\` | ${esc(r.make)} ${esc(r.model)}${r.year ? ' ' + r.year : ''} | ${r.rating} | ${c} |\n`;
});
md += `\n## 3.0 Vehicles that keep their code-built body (nothing usable found)\n\n${rows.filter((r) => r.rating === 'none').map((r) => `\`${r.id}\` (${esc(r.make)} ${esc(r.model)}${r.year ? ' ' + r.year : ''})`).join(', ') || 'none'}\n`;
fs.writeFileSync(path.join(outDir, 'sketchfab-coverage.md'), md);
console.log(`[coverage] ${rows.length} vehicles: done ${count('done')}, good ${count('good')}, rough ${count('rough')}, none ${count('none')} -> ${path.relative(process.cwd(), path.join(outDir, 'sketchfab-coverage.md'))}`);
