// The building kit's pieces on a building that is turned on the map (round 21: they were put round it as if it stood
// square to the grid, and hung in the air beside the wall). The pieces of a turned building must be the pieces of the
// same building standing square, turned about its centre by the same angle; and every piece must lie within its own
// reach of the turned footprint.
//   node --import ./web/test/lib/three-node.mjs web/test/kit_turn.test.mjs
import { buildingKit } from '../src/world/kit/rules.js';
import { FAC } from '../src/world/styles.js';
let bad = 0, n = 0;
for (const style of [FAC.BRICK_RED, FAC.MODERN, FAC.STUCCO, FAC.OFFICE, FAC.HOTEL, FAC.DECO]) for (const rot of [0.35, -1.1, 2.4]) {
    const b0 = { id: 1, x: 100, z: -50, w: 22, d: 14, y0: 0, h: 30, bury: 2, style, flags: 1, seed: 0.37 };
    const sq = buildingKit({ ...b0 }, 2, null, { windows: true }, []), tu = buildingKit({ ...b0, rot }, 2, null, { windows: true }, []);
    if (sq.length !== tu.length) { console.log(`style ${style}: ${sq.length} pieces square, ${tu.length} turned`); bad++; continue; }
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < sq.length; i++) {
        const dx = sq[i].x - b0.x, dz = sq[i].z - b0.z;
        const ex = b0.x + dx * c + dz * s, ez = b0.z - dx * s + dz * c;
        const off = Math.hypot(tu[i].x - ex, tu[i].z - ez), dyaw = Math.abs(((tu[i].yaw - sq[i].yaw - rot + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        // in the building's own frame: how far outside the footprint
        const lx = (tu[i].x - b0.x) * c - (tu[i].z - b0.z) * s, lz = (tu[i].x - b0.x) * s + (tu[i].z - b0.z) * c;
        const out = Math.max(Math.abs(lx) - b0.w / 2, Math.abs(lz) - b0.d / 2);
        n++;
        if (off > 0.01 || dyaw > 0.001 || out > 2.5) { if (bad < 5) console.log(`style ${style} rot ${rot} piece ${i}: off ${off.toFixed(2)} m, yaw ${dyaw.toFixed(3)}, ${out.toFixed(1)} m outside`); bad++; }
    }
}
console.log(`[kit_turn] ${n} pieces checked, ${bad} wrong`);
console.log(bad ? '[kit_turn] FAILED' : '[kit_turn] passed');
process.exit(bad ? 1 : 0);
