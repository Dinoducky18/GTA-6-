// New York's street fabric (round 23): stoops, fire escapes up the fronts, sidewalk sheds and scaffolds, subway stairs,
// steam stacks and vents (web/src/world/cities/newyork/fabric.js), checked on every chunk of the map.
//   node --import ./web/test/lib/three-node.mjs web/test/ny_fabric.test.mjs
// Fails when
//   - a piece set on a building is not on its wall (off the face's plane, or past its ends), or a turned building's pieces
//     are not the square building's pieces turned with it (as web/test/kit_turn.test.mjs, for the city's own pieces);
//   - a piece that stands on the ground (stoop, shed post, subway stair, stack, vent) does not touch it (more than 0.25 m
//     above or below it), or a fire escape's ladder hangs below the ground;
//   - any part of a piece's footprint lies in a roadway (a street's carriageway at ground level, or a junction) or inside
//     another building;
//   - a tree stands under a bridge's or a viaduct's deck, or beside one with its crown at the deck's height;
//   - there are fewer of each kind than a city of this size should show (the rules are not running).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
globalThis.__NH_FORCE_CITY = 'newyork';
const t0 = Date.now();
const P = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { buildingKit } = await import(src('world/kit/rules.js'));
const { frontFace } = await import(src('world/interiors/layout.js'));
const F = await import(src('world/cities/newyork/fabric.js'));
const plan = new P.Plan(1);
plan.build();
const C = populate(plan, 1, { treeDensity: 1 });
const S = C.CHUNK, W = P.WORLD;
let bad = 0;
const fail = (m) => { if (bad < 25) console.log(`[ny_fabric] ${m}`); bad++; };
const ROAD_W = [18.4, 11.6, 6, 8, 17, 6, 8.4];
// in a roadway: the nearest street of any kind at ground level (not a deck, tunnel or cutting)
const inRoad = (x, z) => {
    const nr = plan.nearestRoad(x, z, 40, (e) => e.span || e.tube || e.cut);
    if (!nr) return false;
    for (const id of [nr.edge.a, nr.edge.b]) { const n = plan.nodes[id]; if (n.junction && Math.hypot(n.x - x, n.z - z) < Math.max(n.hx, n.hz) + 1.5) return true; }
    return nr.dist < ROAD_W[nr.edge.cls] / 2;
};
const inBox = (b, x, z, m) => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < b.w / 2 - m && Math.abs(lz) < b.d / 2 - m; };
// a piece's footprint in the world: the corners of the local rectangle [x0, x1] x [z0, z1] turned by its yaw
const foot = (o, x0, x1, z0, z1) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), out = []; for (const [lx, lz] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) out.push([o.x + lx * c + lz * s, o.z - lx * s + lz * c]); return out; };
const EXT = {
    stoop: [-F.STOOP.w / 2 - 0.2, F.STOOP.w / 2 + 0.2, 0.05, F.STOOP.out], shed: [-F.SHED.bay / 2, F.SHED.bay / 2, 0.05, F.SHED.out], shedpost: [-0.08, 0.08, 0.05, F.SHED.out],
    subway: [-F.SUBWAY.w / 2, F.SUBWAY.w / 2, -F.SUBWAY.len / 2, F.SUBWAY.len / 2], stack: [-0.7, 0.7, -0.5, 0.5], vent: [-0.75, 0.75, -0.45, 0.45],
};
const count = {};
const add = (k) => { count[k] = (count[k] || 0) + 1; };
let chunks = 0;
for (let cj = Math.floor(W.z0 / S); cj <= Math.floor(W.z1 / S); cj++) for (let ci = Math.floor(W.x0 / S); ci <= Math.floor(W.x1 / S); ci++) {
    if (!C.chunkHasLand(ci, cj)) continue;
    const ch = C.newChunk(ci, cj);
    for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break;
    chunks++;
    const others = ch.boxes;
    const clear = (what, pts, o) => {
        for (const [x, z] of pts) {
            if (inRoad(x, z)) return fail(`${what} in a roadway at (${x.toFixed(1)}, ${z.toFixed(1)})`);
            for (const q of others) if (q !== o && inBox(q, x, z, 0.15)) return fail(`${what} inside a building at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
    };
    // ---- the pieces on buildings
    for (const b of ch.boxes) {
        if (!b.ny) continue;
        const front = frontFace(plan, b), list = buildingKit(b, front, null, { windows: true }, []).filter((o) => o.ny);
        const half = front === 0 || front === 2 ? b.d / 2 : b.w / 2, Wf = front === 0 || front === 2 ? b.w : b.d, gfoot = b.y0 + b.bury;
        const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
        for (const o of list) {
            add(o.ny);
            // on the wall: in the building's own frame, on the face's plane and between its ends
            const dx = o.x - b.x, dz = o.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
            const out = front === 0 ? -lz : front === 2 ? lz : front === 1 ? lx : -lx, along = front === 0 || front === 2 ? lx : lz;
            if (Math.abs(out - half) > 0.05 || Math.abs(along) > Wf / 2 + 0.01) fail(`${o.ny} off the wall of building ${b.id}: ${(out - half).toFixed(2)} m out, ${along.toFixed(1)} along a ${Wf.toFixed(1)} m face`);
            if (o.ny === 'stoop' || o.ny === 'shed' || o.ny === 'shedpost') {
                if (Math.abs(o.y - gfoot) > 0.01) fail(`${o.ny} of building ${b.id} not at its foot`);
                for (const [x, z] of foot(o, ...EXT[o.ny])) if (Math.abs(plan.heightAt(x, z) - o.y) > 0.3) { fail(`${o.ny} of building ${b.id} ${(o.y - plan.heightAt(x, z)).toFixed(2)} m off the ground at (${x.toFixed(1)}, ${z.toFixed(1)})`); break; }
                clear(`${o.ny} of building ${b.id}`, foot(o, ...EXT[o.ny]), b);
            }
            if (o.ny === 'ladder' && o.y < gfoot + 0.5) fail(`fire escape ladder of building ${b.id} reaches the ground (${(o.y - gfoot).toFixed(2)} m)`);
            if ((o.ny === 'fire' || o.ny === 'scaffold') && (o.y < gfoot || o.y > b.y0 + b.h)) fail(`${o.ny} of building ${b.id} outside its height`);
        }
    }
    // ---- no tree under a deck or beside one with its crown at the deck's height
    for (const t of ch.trees || []) for (const [dx, dz] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) { const d = plan.deckAt(t.x + dx, t.z + dz); if (d > t.y - 2.5 && d < t.y + 13 * (t.s || 1)) { fail(`a tree reaches a deck at (${t.x.toFixed(1)}, ${t.z.toFixed(1)}): its foot ${t.y.toFixed(1)} m, the deck ${d.toFixed(1)} m`); add('treeUnderDeck'); break; } }
    // ---- the pieces on the pavement
    for (const r of ch.kit || []) {
        if (!r.ny) continue;
        add(r.ny);
        const g = plan.heightAt(r.x, r.z);
        if (Math.abs(r.y - g) > 0.25) fail(`${r.ny} ${(r.y - g).toFixed(2)} m off the ground at (${r.x.toFixed(1)}, ${r.z.toFixed(1)})`);
        clear(r.ny, foot(r, ...EXT[r.ny]), null);
    }
}
// ---- turned with the building (kit_turn for the city's pieces)
{
    const b0 = { id: 7, x: 40, z: 60, w: 18, d: 14, y0: 2, h: 22, bury: 0, style: 2, flags: 0, seed: 0.41, ny: { stoop: true, fire: true, shed: true, scaf: 3 } };
    for (const rot of [0.51, -1.2, 2.7]) {
        const sq = buildingKit({ ...b0 }, 2, null, { windows: true }, []).filter((o) => o.ny), tu = buildingKit({ ...b0, rot }, 2, null, { windows: true }, []).filter((o) => o.ny);
        if (!sq.length || sq.length !== tu.length) { fail(`turned building: ${sq.length} pieces square, ${tu.length} turned`); continue; }
        const c = Math.cos(rot), s = Math.sin(rot);
        for (let i = 0; i < sq.length; i++) {
            const dx = sq[i].x - b0.x, dz = sq[i].z - b0.z, ex = b0.x + dx * c + dz * s, ez = b0.z - dx * s + dz * c;
            const dyaw = Math.abs(((tu[i].yaw - sq[i].yaw - rot + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            if (Math.hypot(tu[i].x - ex, tu[i].z - ez) > 0.01 || dyaw > 0.001) fail(`turned building: ${sq[i].ny} ${i} not turned with it`);
        }
    }
}
const MIN = { stoop: 300, fire: 2000, ladder: 300, shed: 150, scaffold: 100, subway: 40, stack: 15, vent: 15 };
for (const [k, m] of Object.entries(MIN)) if ((count[k] || 0) < m) fail(`only ${count[k] || 0} ${k} pieces (at least ${m} expected)`);
console.log(`[ny_fabric] ${chunks} chunks: ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ')}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(bad ? `[ny_fabric] FAILED (${bad})` : '[ny_fabric] passed');
process.exit(bad ? 1 : 0);
