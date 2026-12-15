// Round 29: the car bodies made from CC-BY models (web/assets/cars/<id>.glb and the Light edition's
// web/assets/cars/light/<id>.glb, made by web/tools/carglb_slim.mjs), checked without a browser:
//
//   node --import ./web/test/lib/three-node.mjs web/test/carglb.test.mjs
//
// Each file is read as the game reads it (gzipped, as the build embeds it, then src/vehicles/carglb.js):
// it must be game-ready (the game's surface codes on its vertices), carry its credit (title, author,
// link, licence) and have its file web/assets/cars/credits/<id>.json; its full body within the carbody test's
// budget (34,000 triangles; the Light copy 10,000), its mid copy within 6,500; four wheels found, the
// wheelbase within 1 % of the catalogue's (it is scaled to it), the length within 3 % and the height
// within 6 % of the catalogue's; head and tail lamps present (the police car's sirens too); no NaN.

import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const { loadCarModels, glbBody, carCredits } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'carglb.js')).href);
const { PROFILES } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'carprofiles.js')).href);

const problems = [];
const bad = (what) => problems.push(what);
// (each car's credit file, web/assets/cars/credits/<id>.json, written by the pipeline; CREDITS.md is made from them)
const creditOf = (id) => { const f = path.join(web, 'assets', 'cars', 'credits', `${id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
let checked = 0;
for (const [dir, budget] of [[path.join(web, 'assets', 'cars'), 34000], [path.join(web, 'assets', 'cars', 'light'), 10000]]) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
    for (const f of files) {
        const id = f.slice(0, -4), P = PROFILES[id], tag = `${path.relative(web, dir)}/${f}`;
        // (a motorbike: bike_<id>, its own checks below)
        if (id.startsWith('bike_')) { await bikeFile(dir, f, id, tag); continue; }
        if (!P) { bad(`${tag}: no such id in the catalogue`); continue; }
        // read as the game reads it: through the module's own loader, from the build's gzipped base64
        const src = { [id]: 'gz:' + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).toString('base64') };
        const n = await loadCarModels(src);
        if (!n) { bad(`${tag}: not read`); continue; }
        const near = glbBody(id, 0), mid = glbBody(id, 1), far = glbBody(id, 2);
        if (!near || !mid) { bad(`${tag}: no near or mid copy (not a game-ready file?)`); continue; }
        if (far) bad(`${tag}: a far copy (the generated far body should be drawn)`);
        checked++;
        // the full body as the player's car draws it: body + glass + the four wheels
        const g = await (async () => { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return new Promise((res, rej) => new GLTFLoader().parse(fs.readFileSync(path.join(dir, f)).buffer.slice(0), '', res, rej)); })();
        let full = 0, wheels = 0;
        const box = new THREE.Box3();
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => {
            if (!o.isMesh || /^lod\d/.test(o.name)) return;
            full += tris(o.geometry);
            if (/^wheel_(rl|rr|fl|fr)$/.test(o.name)) wheels++;
            if (!o.geometry.attributes._amat) bad(`${tag}: ${o.name} has no surface codes`);
            box.expandByObject(o);
            const a = o.geometry.attributes.position.array;
            for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad(`${tag}: ${o.name} position not a number`); break; }
        });
        if (full > budget) bad(`${tag}: full body ${full} triangles (budget ${budget})`);
        if (tris(mid.geometry) > 6500) bad(`${tag}: mid copy ${tris(mid.geometry)} triangles`);
        if (wheels !== 4) bad(`${tag}: ${wheels} wheels`);
        // its size against the catalogue (the file is turned nose to +z)
        const s = box.getSize(new THREE.Vector3());
        if (Math.abs(s.z / P.L - 1) > 0.03) bad(`${tag}: length ${s.z.toFixed(3)} m, catalogue ${P.L}`);
        if (Math.abs(s.y / P.H - 1) > 0.08) bad(`${tag}: height ${s.y.toFixed(3)} m, catalogue ${P.H}`);
        const w = {};
        g.scene.traverse((o) => { if (/^wheel_/.test(o.name)) w[o.name] = o.position; });
        if (wheels === 4) {
            const wb = (w.wheel_fl.z + w.wheel_fr.z - w.wheel_rl.z - w.wheel_rr.z) / 2;
            if (Math.abs(wb / P.wb - 1) > 0.03) bad(`${tag}: wheelbase ${wb.toFixed(3)} m, catalogue ${P.wb}`);
            if (!(w.wheel_fl.x > 0 && w.wheel_rl.x > 0 && w.wheel_fr.x < 0 && w.wheel_rr.x < 0)) bad(`${tag}: the wheels' sides (left is +x)`);
        }
        // the lamps: codes in the near copy
        const codes = new Set(), A = near.geometry.attributes.aMat;
        for (let i = 0; i < A.count; i++) codes.add(Math.round(A.getW(i)) % 32);
        if (!codes.has(1)) bad(`${tag}: no head lamps`);
        if (!codes.has(2)) bad(`${tag}: no tail lamps`);
        if (P.police && !(codes.has(3) && codes.has(4))) bad(`${tag}: no sirens`);
        // the credit, in the file and in CREDITS.md
        const c = carCredits().find((x) => x.id === id);
        if (!c || !c.title || !c.author || !/^https:\/\//.test(c.url) || !/CC BY|CC0/.test(c.licence)) bad(`${tag}: credit incomplete: ${JSON.stringify(c)}`);
        else if (!creditOf(id) || creditOf(id).url !== c.url || creditOf(id).author !== c.author) bad(`${tag}: no matching web/assets/cars/credits/${id}.json`);
        console.log(`[carglb] ${tag}: full ${full} triangles (wheels ${wheels}), mid ${tris(mid.geometry)}, ${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)} m, lamp codes ${[...codes].sort((a, b) => a - b).join(' ')}`);
    }
}
async function bikeFile(dir, f, id, tag) {
    const { BIKE_LIST, bikeId } = await import(pathToFileURL(path.join(web, 'src', 'vehicles', 'bikemodel.js')).href);
    const name = Object.keys(BIKE_LIST).find((n) => bikeId(n) === id);
    if (!name) { bad(`${tag}: no such motorbike`); return; }
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const g = await new Promise((res, rej) => new GLTFLoader().parse(fs.readFileSync(path.join(dir, f)).buffer.slice(0), '', res, rej));
    let n = 0, wheels = 0;
    g.scene.traverse((o) => { if (!o.isMesh || /^lod\d/.test(o.name)) return; n += tris(o.geometry); if (/^wheel_(f|r)$/.test(o.name)) wheels++; });
    if (wheels !== 2) bad(`${tag}: ${wheels} wheels`);
    if (n > 34000) bad(`${tag}: ${n} triangles`);
    if (!creditOf(id)) bad(`${tag}: no web/assets/cars/credits/${id}.json`);
    checked++;
    console.log(`[carglb] ${tag}: motorbike ${name}, ${n} triangles, ${wheels} wheels`);
}
console.log(`[carglb] ${checked} file(s) checked`);
if (problems.length) { console.log(problems.map((p) => '  ' + p).join('\n')); console.log('[carglb] FAILED'); process.exit(1); }
console.log('[carglb] passed');
