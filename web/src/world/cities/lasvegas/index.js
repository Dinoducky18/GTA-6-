// The world's own pieces of Las Vegas (round 21; docs/ADDING-A-CITY.md): the builders of its landmark
// hooks (data/cities/lasvegas.js `landmarks`: each names one of these), and what the city runs by itself
// once the game is installed (install: the landmark meshes and their moving parts, the casino games, the
// desert round the city).
//   defs.js    the landmarks, each described once        kit.js     the two builders a description is run with
//   scene.js   meshes, moving pictures, fountains, desert casino.js  slots, roulette, blackjack
//   people.js  the city's street people: looks and lines, radio lines, taxi colours (through the hooks there are)
import { WORLD } from '../../plan.js';
import { SITES, staticBuilder } from './kit.js';
import { LANDMARKS } from './defs.js';

const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// A landmark hook's builder: where it stands (turned to the street and set back from it when the hook asks),
// then its description run for the static content.
const builder = (build) => ({ G, x, z, def }) => {
    let yaw = def.yaw || 0;
    if (def.face === 'road' || def.kerb) {
        const nr = G.plan.nearestRoad(x, z, 160);
        if (nr) {
            const a = G.plan.nodes[nr.edge.a], b = G.plan.nodes[nr.edge.b], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
            // the side of the street the hook is on (east, for a hook in the middle of it)
            let px = -uz, pz = ux; const side = (x - nr.x) * px + (z - nr.z) * pz;
            if (side < 0 || (Math.abs(side) < 1 && px < 0)) { px = -px; pz = -pz; }
            const half = [18.4, 11.6, 6, 8, 17, 6, 8.4][nr.edge.cls] / 2, want = half + (def.kerb || def.setback || 14);
            if (def.kerb || nr.dist < want) { x = nr.x + px * want; z = nr.z + pz * want; }
            if (def.face === 'road') yaw = Math.atan2(-px, -pz);
            else if (def.face === 'along') yaw = Math.atan2(uz > 0 ? ux : -ux, Math.abs(uz));      // its front to the traffic coming from the south
        }
    }
    const site = { id: def.id || build, build, x, y: Math.max(0.4, G.H(x, z)), z, yaw, def };
    SITES.set(site.id, site);
    LANDMARKS[build](staticBuilder(G, site), def);
};
const landmarks = {};
for (const k of Object.keys(LANDMARKS)) landmarks[k] = builder(k);

// ---- the sign towers of the Strip, by rule: along Las Vegas Boulevard, one about every 230 m, on alternate sides,
// each with the name of the nearest hotel or casino of the map on its head and a tall moving screen under it
landmarks.stripsigns = ({ G, x, z }) => {
    const plan = G.plan, M = plan.miami, pylons = [];
    const edges = plan.edges.filter((e) => e && e.miami && /Las Vegas Boulevard/.test(e.name || '')).map((e) => ({ e, a: plan.nodes[e.a], b: plan.nodes[e.b] })).sort((p, q) => (q.a.z + q.b.z) - (p.a.z + p.b.z));
    const names = M ? M.data.pois.filter((p) => (p.kind === 'hotel' || p.kind === 'casino') && p.name && p.name.length <= 26) : [];
    const COLORS = [0xc8202c, 0x2060c8, 0x8a3ab0, 0x1c9a8a, 0xe06018, 0xd8a020, 0xe0408a];
    let acc = 150, k = 0; const used = new Set();
    for (const { a, b } of edges) {
        const len = Math.hypot(b.x - a.x, b.z - a.z); acc += len; if (acc < 230 || len < 20) continue;
        const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, s = k % 2 ? 1 : -1, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        const px = mx - uz * s * 16.5, pz = mz + ux * s * 16.5;
        if (G.isOcc(px, pz) || G.H(px, pz) < 1 || [...SITES.values()].some((t) => Math.hypot(t.x - px, t.z - pz) < 30)) continue;
        const nr = plan.nearestRoad(px, pz, 40); if (nr && nr.dist < 12) continue;
        acc = 0; k++;
        let text = '', bd = 320 * 320;
        for (const p of names) { const d = (M.x0 + p.x - px) ** 2 + (M.z0 + p.z - pz) ** 2; if (d < bd && !used.has(p.name)) { bd = d; text = p.name; } }
        if (text) used.add(text);
        const y = G.H(px, pz), yaw = Math.atan2(ux, uz), h = 24 + Math.round(hsh(k, 3) * 12);
        pylons.push({ x: px, y, z: pz, yaw, h, color: COLORS[k % COLORS.length], text: (text || 'CASINO').replace(/ (Las Vegas|Hotel|Resort|and|&|Casino).*$/i, '').toUpperCase() });
        G.C.cols.push({ t: 'obb', x: px, z: pz, hx: 3.6, hz: 0.9, a: -yaw, y0: y - 1, y1: y + h + 4 });
        G.mark(px - 4, pz - 4, px + 4, pz + 4, 2);
        const c = [[1, 0.25, 0.3], [0.3, 0.5, 1], [0.8, 0.3, 1], [0.2, 1, 0.8], [1, 0.5, 0.15], [1, 0.8, 0.2], [1, 0.3, 0.6]][k % 7];
        G.C.lights.push({ x: px + ux * 3, y: y + 8, z: pz + uz * 3, kind: 'neon', col: c, r: 9, gy: y }, { x: px - ux * 3, y: y + 8, z: pz - uz * 3, kind: 'neon', col: c, r: 9, gy: y });
    }
    SITES.set('_strip', { id: '_strip', x, z, y: 0, yaw: 0, pylons });
};

// ---- the desert round the city: Joshua trees and scrub on the open land of the belt, by rule (not on a street,
// not on a plot, thinner far out), and the mountains beyond (scene.js)
landmarks.desert = ({ G, x, z }) => {
    const plan = G.plan, M = plan.miami, joshua = [], scrub = [];
    const inCity = (px, pz) => M && px > M.x0 && px < M.x0 + M.w && pz > M.z0 && pz < M.z0 + M.h;
    const W = WORLD, N = 3600;
    for (let i = 0; i < N; i++) {
        const px = W.x0 + 40 + hsh(i, 1) * (W.x1 - W.x0 - 80), pz = W.z0 + 40 + hsh(i, 2) * (W.z1 - W.z0 - 80);
        if (inCity(px, pz)) continue;
        const y = G.H(px, pz); if (y < 1.2 || G.isOcc(px, pz)) continue;
        const nr = plan.nearestRoad(px, pz, 16); if (nr && nr.dist < 13) continue;
        if (hsh(i, 3) < 0.3) joshua.push({ x: px, y, z: pz, s: 0.8 + hsh(i, 4) * 0.9, r: hsh(i, 5) * 6.28 }); else scrub.push({ x: px, y, z: pz, s: 0.5 + hsh(i, 6) * 0.9 });
    }
    for (const t of joshua) G.C.cols.push({ t: 'circle', x: t.x, z: t.z, r: 0.25 * t.s, y0: t.y - 1, y1: t.y + 2.5 * t.s });
    SITES.set('_desert', { id: '_desert', x, z, y: G.H(x, z), yaw: 0, joshua, scrub, world: { x0: W.x0, x1: W.x1, z0: W.z0, z1: W.z1 } });
};

export default { landmarks };
