// Where the real stores are (stores.js runs them; data/chains.js says what each is).
// Chosen by rule from the plan of the land, as stylesites.js chooses the clothes shops:
// the county, the kind of district, the class of road. Nothing names a coordinate; the
// same plan gives the same stores with the same ids in every game. Plain data: no
// meshes, so node.js can run it (web/test/stores.mjs).
//
//   planStoreSites(plan, { existing }) -> [{ id, chain, name, x, z, yaw, edge, county, district, big }]
//
// Big stores (Walmart, Target, Publix, Best Buy, The Home Depot, AutoZone) stand on the
// avenues and highways' side roads, where a big box with its car park fits; the corner
// shops and the fast food on streets, the coffee where the offices and the beach are.
// Every chain has at least one store on the map.

import { DISTRICTS, ROAD, ROAD_BY_ID } from '../world/plan.js';
import { CHAINS } from '../data/chains.js';

const R = ROAD;
// (not in the coastal ring, deco to civic: a real-layout quarter replaces it, with its own shops)
const CITY = ['downtown', 'midtown', 'blocks', 'old', 'beach', 'docks', 'industry', 'foundry', 'villas'];
const SUB = ['suburb', 'village', 'golf'];
const TOWN = ['town', 'farm', 'woods', 'quarry', 'forest'];
// [county, chain, how many, kinds of district (best first), metres apart]
const WANT = [
    // Miami (the city)
    [0, 'walmart', 1, ['midtown', 'blocks', 'industry', 'foundry'], 2000],
    [0, 'target', 2, ['midtown', 'downtown', 'blocks'], 1800],
    [0, 'publix', 3, ['villas', 'blocks', 'midtown', 'old', 'beach'], 1400],
    [0, 'bestbuy', 1, ['midtown', 'downtown'], 2000],
    [0, 'apple', 1, ['downtown', 'midtown'], 2000],
    [0, 'homedepot', 1, ['industry', 'foundry', 'docks'], 2000],
    [0, 'autozone', 2, ['industry', 'foundry', 'blocks', 'docks'], 1600],
    [0, 'cvs', 2, ['downtown', 'old', 'blocks', 'midtown'], 1200],
    [0, 'walgreens', 2, ['beach', 'old', 'blocks', 'downtown'], 1200],
    [0, 'seveneleven', 3, ['old', 'blocks', 'docks', 'beach', 'downtown', 'industry'], 1000],
    [0, 'wawa', 2, ['midtown', 'blocks', 'industry', 'foundry'], 1200],
    [0, 'mcdonalds', 3, CITY, 1100],
    [0, 'chickfila', 2, ['midtown', 'blocks', 'downtown'], 1300],
    [0, 'tacobell', 2, ['beach', 'blocks', 'old', 'docks'], 1300],
    [0, 'starbucks', 3, ['downtown', 'midtown', 'old', 'beach'], 900],
    // Kendall, Doral, Hialeah (the suburbs)
    [1, 'walmart', 2, SUB, 2600],
    [1, 'target', 2, SUB, 2600],
    [1, 'publix', 3, SUB, 2000],
    [1, 'bestbuy', 1, SUB, 3000],
    [1, 'homedepot', 1, SUB, 3000],
    [1, 'autozone', 1, SUB, 3000],
    [1, 'cvs', 1, SUB, 2000],
    [1, 'walgreens', 2, SUB, 2000],
    [1, 'seveneleven', 1, SUB, 2000],
    [1, 'wawa', 2, SUB, 2000],
    [1, 'mcdonalds', 2, SUB, 2000],
    [1, 'chickfila', 2, SUB, 2000],
    [1, 'tacobell', 1, SUB, 2000],
    [1, 'starbucks', 2, SUB, 2000],
    // Homestead and the Everglades edge (the farmland)
    [2, 'walmart', 1, TOWN, 3000],
    [2, 'publix', 1, TOWN, 3000],
    [2, 'autozone', 1, TOWN, 3000],
    [2, 'walgreens', 1, TOWN, 3000],
    [2, 'wawa', 1, TOWN, 3000],
    [2, 'mcdonalds', 1, TOWN, 3000],
];
export const BIG = new Set(['walmart', 'target', 'publix', 'bestbuy', 'homedepot', 'autozone']);
function hashE(n) { let h = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

export function planStoreSites(plan, opts = {}) {
    const nodes = plan.nodes, edges = plan.edges, sites = [];
    const existing = opts.existing || [];
    const cand = [];
    // (HD map: the new land's streets in a pass of their own after the map's, so every store there was keeps its place and id)
    let hdPass = false;
    const candidates = () => {
    cand.length = 0;
    for (const e of edges) {
        if (!!e.hd !== hdPass || e.hdLink) continue;
        if (e.len < 40 || e.cls === R.HIGHWAY.id || e.cls === R.DIRT.id || e.cls === R.LANE.id) continue;
        const A = nodes[e.a], B = nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        if (!(plan.heightRaw(mx, mz) > 0.6)) continue;
        const d = plan.district(mx, mz), ds = DISTRICTS[d];
        if (!ds) continue;
        const cls = ROAD_BY_ID[e.cls];
        if (!(cls.walk > 0) && ds.county !== 2) continue;
        cand.push({ e, mx, mz, ds, avenue: e.cls === R.AVENUE.id, street: e.cls === R.STREET.id });
    }
    };
    const counts = {};
    const pass = (WANTS, prefix) => WANTS.forEach((w, wi) => {
        const [county, chain, n, kinds, apart] = w;
        const big = BIG.has(chain), list = [];
        for (const c of cand) {
            if (c.ds.county !== county) continue;
            const rank = kinds.indexOf(c.ds.kind);
            if (rank < 0) continue;
            // a big box wants an avenue; the corner shops and the food a street or an avenue
            const road = big ? (c.avenue ? 0.8 : c.street ? 0.2 : 0) : (c.street || c.avenue ? 0.35 : 0);
            list.push({ c, score: -rank * 0.5 + road + hashE(c.e.id * 31 + wi * 1597) * 0.9 });
        }
        list.sort((a, b) => b.score - a.score || a.c.e.id - b.c.e.id);
        const mine = [];
        for (const gap of [apart, apart * 0.6, apart * 0.35, apart * 0.15]) {
            for (const { c } of list) {
                if (mine.length >= n) break;
                const e = c.e, A = nodes[e.a], B = nodes[e.b], cls = ROAD_BY_ID[e.cls];
                const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, side = hashE(e.id * 11 + 5) < 0.5 ? 1 : -1;
                const off = (cls.width / 2 + (cls.walk > 0 ? Math.max(1.2, cls.walk * 0.5) : 3.2)) * side;
                const x = c.mx - dz * off, z = c.mz + dx * off;
                if (!(plan.heightRaw(x, z) > 0.6)) continue;
                if (mine.some((s) => Math.hypot(s.x - x, s.z - z) < gap)) continue;
                if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < (big || BIG.has(s.chain) ? 160 : 90))) continue;
                if (existing.some((s) => Math.abs(s.x - x) < 45 && Math.abs(s.z - z) < 45)) continue;
                const k = (counts[chain] = (counts[chain] || 0) + 1), C = CHAINS[chain];
                const site = { id: `${prefix}store_${chain}_${county}_${mine.length}`, chain, name: `${C.name}, ${c.ds.name}`, brand: C.name, x, z, yaw: Math.atan2(dz * side, -dx * side), edge: e.id, county, district: c.ds.name, big, n: k };
                mine.push(site); sites.push(site);
            }
            if (mine.length >= n) break;
        }
    });
    candidates(); pass(WANT, '');
    if (edges.some((e) => e.hd)) { hdPass = true; candidates(); pass(WANT_HD, 'hd_'); }
    return sites;
}
// (HD map) the new land's stores (ids 'hd_store_...'): the big boxes in the financial district, the arts
// district and the suburbs, corner shops and food in Calle Verde and on the beach, the country's in
// Orange Hollow
const WANT_HD = [
    [0, 'target', 1, ['towers', 'blocks'], 1800],
    [0, 'publix', 2, ['villas', 'old', 'marina', 'deco'], 1400],
    [0, 'bestbuy', 1, ['towers', 'blocks'], 2000],
    [0, 'apple', 1, ['towers'], 2000],
    [0, 'cvs', 2, ['old', 'towers', 'blocks'], 1200],
    [0, 'walgreens', 2, ['deco', 'old', 'villas'], 1200],
    [0, 'seveneleven', 2, ['old', 'blocks', 'deco'], 1000],
    [0, 'mcdonalds', 2, ['old', 'blocks', 'deco', 'towers'], 1100],
    [0, 'chickfila', 1, ['towers', 'blocks'], 1300],
    [0, 'tacobell', 1, ['deco', 'blocks'], 1300],
    [0, 'starbucks', 3, ['towers', 'marina', 'deco', 'blocks'], 900],
    [1, 'walmart', 1, SUB, 2600],
    [1, 'homedepot', 1, SUB, 3000],
    [1, 'wawa', 1, SUB, 2000],
    [1, 'publix', 1, SUB, 2000],
    [2, 'publix', 1, TOWN, 3000],
    [2, 'autozone', 1, TOWN, 3000],
    [2, 'wawa', 1, TOWN, 3000],
    [2, 'mcdonalds', 1, TOWN, 3000],
];
