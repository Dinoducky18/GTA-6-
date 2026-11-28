// The shading baked in Blender (web/models/cars/ao/, vehicles/carao.js) still fits the car
// bodies the generator grows: for every model and every level of detail the baked table
// must have one value per vertex of every piece. If the generator has been changed since
// the bake, re-bake (README "Vehicles modelled in Blender"). Also reads the modelled
// vehicles (web/models/cars/*.glb) and checks their parts and levels.
//
//   node --import ./web/test/lib/three-node.mjs web/test/carao.test.mjs [ids]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const V = (f) => pathToFileURL(path.resolve(here, '..', 'src', 'vehicles', f)).href;
const { setCarAo, applyAo, aoStats } = await import(V('carao.js'));
const { buildBody } = await import(V('carbody.js'));
const { PROFILES } = await import(V('carprofiles.js'));
const dir = path.resolve(here, '..', 'models', 'cars');
const src = {};
for (const f of fs.readdirSync(path.join(dir, 'ao'))) src[f.slice(0, -3)] = new Uint8Array(fs.readFileSync(path.join(dir, 'ao', f)));
setCarAo(src);
const ids = process.argv[2] ? process.argv[2].split(',') : Object.keys(PROFILES);
const bad = [];
let darkest = 1, total = 0;
for (const id of ids) {
    if (!src[id]) { bad.push(`${id}: no baked shading`); continue; }
    for (const lod of [0, 1, 2]) {
        // buildBody applies the table itself once it is set; a fresh body is needed to see it applied
        const before = aoStats.applied;
        const m = buildBody(id, lod);
        if (aoStats.applied === before && !applyAo(id, lod, m)) { bad.push(`${id} lod ${lod}: the table does not fit the body`); continue; }
        const c = m.geometry.attributes.color.array;
        let s = 0; for (let i = 0; i < c.length; i++) s += c[i];
        darkest = Math.min(darkest, s / c.length); total++;
    }
}
console.log(`[carao] ${total} bodies shaded, ${aoStats.mismatched} mismatched; darkest mean colour ${darkest.toFixed(3)}`);
// the modelled vehicles
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.glb'))) {
    const b = fs.readFileSync(path.join(dir, f));
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    const names = json.nodes.map((n) => n.name);
    for (const lod of [0, 1, 2]) if (!names.some((n) => n.startsWith(`LOD${lod}_body`))) bad.push(`${f}: no LOD${lod}_body`);
    const mats = new Set(json.materials.map((m) => m.name));
    if (!mats.has('PAINT')) bad.push(`${f}: no PAINT material`);
    console.log(`[carao] ${f}: ${(b.length / 1024).toFixed(0)} KB, nodes ${names.join(' ')}`);
}
void GLTFLoader;
if (bad.length) { console.log('[carao] FAIL\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('[carao] ok');
