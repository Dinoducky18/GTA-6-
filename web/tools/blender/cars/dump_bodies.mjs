// Writes the generated car bodies (carbody.js) as plain triangle lists for Blender to bake
// ambient occlusion on (bake_ao.py). One file per model: <out>/<id>.bodies.bin
//
//   node --import ./web/test/lib/three-node.mjs web/tools/blender/cars/dump_bodies.mjs <out> [ids|all]
//
// File: u32 header length, JSON header, then for each piece its positions and normals
// (float32, one vertex per triangle corner, in the order the game builds them). The
// header lists for each level of detail (0 full, 1 mid, 2 far) its pieces (shell, the
// panels) with their vertex counts and kinds of surface (aMat.w per vertex is not needed:
// a per-vertex flag says whether it is a lamp or glass), and the wheels (as occluders).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', '..', '..', 'src', 'vehicles', f)).href;
const { buildBody } = await import(src('carbody.js'));
const { PROFILES } = await import(src('carprofiles.js'));

const [out = '/tmp/carbodies', idsArg = 'all'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ids = idsArg === 'all' ? Object.keys(PROFILES) : idsArg.split(',');

export function piecesOf(m) {
    const list = [['shell', m.geometry]];
    for (const [name, p] of Object.entries(m.parts || {})) if (p.geometry) list.push([name, p.geometry]);
    return list;
}

for (const id of ids) {
    const head = { id, lods: [] }, bufs = [];
    for (const lod of [0, 1, 2]) {
        const m = buildBody(id, lod);
        const L = { lod, pieces: [], wheels: [...(m.wheels || []), ...(m.extraWheels || [])].map((w) => [w.x, w.y, w.z, w.r, w.w]) };
        for (const [name, g] of piecesOf(m)) {
            const p = g.attributes.position.array, n = g.attributes.normal.array, mt = g.attributes.aMat.array;
            const cnt = g.attributes.position.count;
            // 1 lamp or lit surface (keep as it is), 0 anything else
            const flag = new Uint8Array(cnt);
            for (let i = 0; i < cnt; i++) { const k = Math.round(mt[i * 4 + 3]) % 32; flag[i] = k >= 1 && k <= 16 && k !== 7 ? 1 : 0; }
            L.pieces.push({ name, count: cnt });
            bufs.push(Buffer.from(new Float32Array(p).buffer), Buffer.from(new Float32Array(n).buffer), Buffer.from(flag.buffer));
        }
        // glass of the full body: an occluder only, faint (not baked)
        head.lods.push(L);
    }
    const hj = Buffer.from(JSON.stringify(head));
    const hl = Buffer.alloc(4); hl.writeUInt32LE(hj.length);
    fs.writeFileSync(path.join(out, id + '.bodies.bin'), Buffer.concat([hl, hj, ...bufs]));
    console.log(id, head.lods.map((l) => l.pieces.reduce((a, p) => a + p.count, 0)).join(' / '));
}
