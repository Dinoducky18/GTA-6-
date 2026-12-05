// (round 23) A city's creeks, the static part (a landmark builder: the city's module has a hook with build: 'creeks'):
// low bridge walls on both sides of every road that crosses a creek, and trees along the banks. Built with the shared
// primitives of world/lots.js (G). The water itself: world/cities/creekwater.js; the channels: world/cities/creeks.js.
import { CREEK_LINES, creekCrossings, CREEKS_ON } from './creeks.js';
import { ROAD_BY_ID, ANY_ROAD } from '../plan.js';

export function buildCreeks(ctx) {
    if (!CREEKS_ON) return;
    const { G } = ctx, plan = G.plan, H = G.H, C = G.C;
    const X = creekCrossings(plan, ROAD_BY_ID, ANY_ROAD);
    let walls = 0, trees = 0;
    // ---- the bridge walls: along each side of the road, over the water, clear of junctions; not on a freeway's own deck
    for (const c of X) {
        const e = c.e; if (e.fw || e.span || e.tube || e.bridge) continue;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        if ([A, B].some((n) => n.edges.length >= 3 && Math.hypot(n.x - c.x, n.z - c.z) < 28)) continue;
        const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        const t = Math.max(0, Math.min(1, ((c.x - A.x) * dx + (c.z - A.z) * dz) / (l * l))), px = A.x + dx * t, pz = A.z + dz * t;
        const cls = ROAD_BY_ID[e.cls], off = cls.width / 2 + cls.walk + 0.3, len = c.L.w + 5;
        const yaw = -Math.atan2(uz, ux);
        for (const sd of [-1, 1]) {
            const x = px - uz * off * sd, z = pz + ux * off * sd, g = plan.roadHeightOnEdge(e, px, pz);
            G.plain(x, g, z, len, 0.95, 0.45, 0xb8b2a6, { rot: yaw, collide: true, a: -yaw, asIs: true });
            G.plain(x, g + 0.95, z, len + 0.3, 0.12, 0.6, 0xd2ccc0, { rot: yaw, asIs: true });
            walls++;
        }
    }
    // ---- trees along the banks: a few metres back from the water each side, now and then; not on a road, not in the water
    for (const L of CREEK_LINES) {
        if (L.river) continue;
        for (let k = 1; k + 1 < L.s.length; k += 2) {
            const s = L.s[k]; if (s.b || s.r) continue;
            const a = L.s[k - 1], b = L.s[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
            for (const sd of [-1, 1]) {
                const hsh = Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233 + sd * 3.1) * 43758.5453) % 1;
                if (hsh > 0.42) continue;
                const off = L.w / 2 + 9 + hsh * 10, x = s.x - dz / l * off * sd, z = s.z + dx / l * off * sd;
                const nr = plan.nearestRoad(x, z, 20, ANY_ROAD);
                if (nr && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + ROAD_BY_ID[nr.edge.cls].walk + 2.5) continue;
                if (G.isOcc(x, z)) continue;
                G.tree(x, z, hsh < 0.18 ? G.TREE.BROAD : hsh < 0.3 ? G.TREE.LIVEOAK : G.TREE.PINE, 0.95 + hsh);
                trees++;
            }
        }
    }
    C.landmarks.creeks = { walls, trees, crossings: X.length };
    void H;
}
