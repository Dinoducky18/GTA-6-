// The spots for pictures of New York's street fabric (round 23): one of each kind of piece, found by the same rules as the
// game (web/src/world/cities/newyork/fabric.js), with a viewpoint in front of it. Writes JSON to stdout; used by
// web/test/ny_fabric_shots.mjs.
//   node --max-old-space-size=8000 --import ./web/test/lib/three-node.mjs web/test/ny_fabric_spots.mjs
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
globalThis.__NH_FORCE_CITY = 'newyork';
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { buildingKit } = await import(src('world/kit/rules.js'));
const { frontFace } = await import(src('world/interiors/layout.js'));
const plan = new P.Plan(1); plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
const S = C.CHUNK, want = { stoop: 3, fire: 2, shed: 2, scaffold: 1, subway: 3, stack: 2, vent: 1 }, out = [];
const near = (x, z) => out.some((o) => Math.hypot(o.x - x, o.z - z) < 300);
// from the middle of the real map outwards, so that the pictures are of Manhattan and Brooklyn
const M = plan.miami, cx = M.x0 + M.w / 2, cz = M.z0 + M.h / 2, order = [];
for (let cj = Math.floor(M.z0 / S); cj <= Math.floor((M.z0 + M.h) / S); cj++) for (let ci = Math.floor(M.x0 / S); ci <= Math.floor((M.x0 + M.w) / S); ci++) order.push([ci, cj, Math.hypot(ci * S - cx, cj * S - cz) + ((ci * 7 + cj * 13) % 11) * 90]);
order.sort((a, b) => a[2] - b[2]);
for (const [ci, cj] of order) {
    if (Object.values(want).every((n) => n <= 0)) break;
    if (!C.chunkHasLand(ci, cj)) continue;
    const ch = C.newChunk(ci, cj); for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break;
    for (const b of ch.boxes) {
        if (!b.ny) continue;
        const list = buildingKit(b, frontFace(plan, b), null, { windows: true }, []).filter((o) => o.ny);
        for (const o of list) {
            const k = o.ny === 'ladder' || o.ny === 'shedpost' ? null : o.ny;
            if (!k || !(want[k] > 0) || near(o.x, o.z)) continue;
            if (k === 'fire' && o.y - b.y0 > 9) continue;
            want[k]--;
            const dx = Math.sin(o.yaw), dz = Math.cos(o.yaw), dist = k === 'scaffold' || k === 'fire' ? 16 : 9, foot = b.y0 + b.bury;
            out.push({ kind: k, x: o.x, z: o.z, y: foot, cam: { x: o.x + dx * dist - dz * 3, y: foot + (k === 'scaffold' || k === 'fire' ? 6 : 2.6), z: o.z + dz * dist + dx * 3 }, look: { x: o.x, y: foot + (k === 'scaffold' || k === 'fire' ? 7 : 1.5), z: o.z }, district: P.DISTRICTS[plan.district(o.x, o.z)].name });
            break;
        }
    }
    for (const r of ch.kit || []) {
        if (!r.ny || !(want[r.ny] > 0) || near(r.x, r.z)) continue;
        want[r.ny]--;
        const dx = Math.sin(r.yaw), dz = Math.cos(r.yaw);
        out.push({ kind: r.ny, x: r.x, z: r.z, y: r.y, cam: { x: r.x + dx * 8 + dz * 4, y: r.y + 3.2, z: r.z + dz * 8 - dx * 4 }, look: { x: r.x, y: r.y + 1, z: r.z }, district: P.DISTRICTS[plan.district(r.x, r.z)].name });
    }
}
console.log(JSON.stringify(out));
