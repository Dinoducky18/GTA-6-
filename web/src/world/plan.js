// The plan of Port Meridian: terrain, districts and the street grid, all from one seed.
// Half the size of the full game's island (3.8 by 2.6 km instead of 7.6 by 5.2), laid out
// the same way: Downtown on the north shore of the harbour bay, the Old Quarter west of
// it, the Boardwalk beach in the south-west, Harborside's docks in the south-east, the
// Rustbelt east, the Airfield north-east, the Pine Ridge mountains across the north and
// the Sunset Hills in the north-west.

import { fbm2, noise2, smoothstep, clamp, lerp, Rng } from '../core/rng.js';

export const D = { DOWNTOWN: 0, HARBORSIDE: 1, BOARDWALK: 2, OLD_QUARTER: 3, SUNSET_HILLS: 4, RUSTBELT: 5, AIRFIELD: 6, PINE_RIDGE: 7, SEA: 255 };

export const DISTRICTS = [
    { id: 0, name: 'Downtown Core', seed: [2, 625], w: 1.0, color: '#3d5a9e', landmark: 'Meridian Tower' },
    { id: 1, name: 'Harborside', seed: [677, 1025], w: 1.1, color: '#6f7f8f', landmark: 'the giant gantry crane' },
    { id: 2, name: 'The Boardwalk', seed: [-798, 1025], w: 1.0, color: '#d8b98a', landmark: 'the big wheel' },
    { id: 3, name: 'Old Quarter', seed: [-648, 575], w: 0.9, color: '#9a5a48', landmark: 'the clock tower' },
    { id: 4, name: 'Sunset Hills', seed: [-1173, -425], w: 1.35, color: '#7fae6a', landmark: 'the hillside sign' },
    { id: 5, name: 'Rustbelt', seed: [977, 475], w: 1.1, color: '#8e6a52', landmark: 'the twin smokestacks' },
    { id: 6, name: 'The Airfield', seed: [1127, -575], w: 1.3, color: '#cdb487', landmark: 'the control tower' },
    { id: 7, name: 'Pine Ridge', seed: [2, -775], w: 1.4, color: '#3f6f45', landmark: 'the fire lookout' },
];

export const WORLD = { x0: -2200, z0: -1600, x1: 2200, z1: 1600, cell: 4 };
export const HM_NX = Math.round((WORLD.x1 - WORLD.x0) / WORLD.cell) + 1;
export const HM_NZ = Math.round((WORLD.z1 - WORLD.z0) / WORLD.cell) + 1;

export const GRID = { x0: -2025, z0: -1395, pitch: 45, nx: 91, nz: 63 };

export const ISLAND = { a: 1890, b: 1290 };
export const BAY = { x: 142, z: 1400, r: 465 };
export const PARK = { x: -198, z: 370, r: 105 };
export const LAKE = { x: 277, z: -325, r: 150, level: 0 };
export const RUNWAY = { x0: 640, x1: 1660, z: -560, w: 46 };
export const AIRFIELD_PAD = { x0: 560, x1: 1740, z0: -760, z1: -420 };

// Road classes. Widths are kerb to kerb; lanes per direction; parking lane each side.
export const ROAD = {
    AVENUE: { id: 0, name: 'avenue', width: 18.4, lanes: 2, laneW: 3.4, park: 2.4, walk: 3.5, limit: 16.5 },
    STREET: { id: 1, name: 'street', width: 11.6, lanes: 1, laneW: 3.4, park: 2.4, walk: 3.5, limit: 13.5 },
    LANE: { id: 2, name: 'lane', width: 6.0, lanes: 1, laneW: 3.0, park: 0, walk: 2.0, limit: 10 },
    RURAL: { id: 3, name: 'rural', width: 8.0, lanes: 1, laneW: 3.5, park: 0, walk: 0, limit: 20 },
};
export const ROAD_BY_ID = [ROAD.AVENUE, ROAD.STREET, ROAD.LANE, ROAD.RURAL];

function lineAllowed(d, idx, eastWest) {
    switch (d) {
        case D.DOWNTOWN: return idx % 2 === 0;
        case D.OLD_QUARTER: return true;
        case D.HARBORSIDE: return eastWest ? idx % 2 === 0 : idx % 4 === 0;
        case D.BOARDWALK: return idx % 2 === 0;
        case D.SUNSET_HILLS: return idx % 2 === 0;
        case D.RUSTBELT: return idx % 4 === 0;
        case D.AIRFIELD: return idx % 4 === 0;
        default: return idx % 8 === 4;
    }
}
function lineClass(idx, d) {
    if (d === D.PINE_RIDGE) return ROAD.RURAL;
    const base = idx % 8 === 4 ? ROAD.AVENUE : idx % 2 === 0 ? ROAD.STREET : ROAD.LANE;
    if (d === D.AIRFIELD && base !== ROAD.AVENUE) return ROAD.RURAL;
    return base;
}

export class Plan {
    constructor(seed = 1) {
        this.seed = seed;
        this.hm = new Float32Array(HM_NX * HM_NZ);
        this.dmap = null;   // district per heightmap cell, 8 m
        this.nodes = [];
        this.edges = [];
    }

    // ---------------------------------------------------------------- shape
    shore(x, z) {
        const s = this.seed;
        let wx = x + 170 * fbm2(x / 950, z / 950, 3, s + 3);
        let wz = z + 170 * fbm2(x / 950 + 7.7, z / 950 - 3.1, 3, s + 4);
        wx += 60 * fbm2(x / 260, z / 260, 3, s + 5);
        wz += 60 * fbm2(x / 260 - 4.2, z / 260 + 9.9, 3, s + 6);
        const u = Math.abs(wx) / ISLAND.a, v = Math.abs(wz) / ISLAND.b;
        const n = 2.7;
        const r = Math.pow(Math.pow(u, n) + Math.pow(v, n), 1 / n);
        let inland = (1 - r) * ISLAND.b;
        const bx = (x - BAY.x) * 0.78, bz = z - BAY.z;
        const bay = Math.sqrt(bx * bx + bz * bz) - BAY.r + 30 * fbm2(x / 150, z / 150, 3, s + 7);
        inland = Math.min(inland, bay);
        return inland;
    }

    naturalHeight(x, z) {
        const s = this.seed;
        const inlandM = this.shore(x, z);
        let h;
        if (inlandM < 0) {
            const out = -inlandM;
            h = -0.09 * out - 14 * smoothstep(120, 450, out);
            h += 1.2 * fbm2(x / 45, z / 45, 3, s + 9) * smoothstep(10, 80, out);
            h = Math.max(h, -32);
        } else {
            h = 2.4 * smoothstep(0, 14, inlandM) + 0.006 * Math.min(Math.max(inlandM - 14, 0), 500);
        }
        const inland = smoothstep(40, 250, inlandM);
        h += 1.0 * fbm2(x / 190, z / 190, 3, s) * inland;
        // Sunset Hills: a broad dome in the north-west.
        {
            const u = (x + 1223) / 750, v = (z + 575) / 575;
            h += 78 * Math.exp(-(u * u + v * v) * 1.7) * (0.8 + 0.2 * fbm2(x / 130, z / 130, 3, s + 11)) * inland;
        }
        // Pine Ridge: a ridge of mountains across the north.
        {
            const band = smoothstep(-300, -700, z) * smoothstep(30, 260, inlandM);
            const span = smoothstep(-820, -420, x) * smoothstep(840, 480, x);
            const rr = 1 - Math.abs(fbm2(x / 310, z / 310, 4, s + 23));
            h += 190 * band * span * (0.3 + 0.7 * rr * rr);
        }
        // Dry flats with low dunes in the north-east.
        {
            const m = smoothstep(677, 927, x) * smoothstep(0, -250, z) * inland;
            h += (3 + 0.8 * fbm2(x / 65, z / 65, 2, s + 37)) * m;
        }
        // The airfield is levelled.
        {
            const p = AIRFIELD_PAD;
            const m = smoothstep(p.x0 - 60, p.x0 + 20, x) * smoothstep(p.x1 + 60, p.x1 - 20, x) * smoothstep(p.z0 - 60, p.z0 + 20, z) * smoothstep(p.z1 + 60, p.z1 - 20, z);
            if (m > 0) h = lerp(h, 7.5, m);
        }
        return h;
    }

    lakeCarve(x, z, h) {
        const dx = x - LAKE.x, dz = z - LAKE.z;
        const r = Math.sqrt(dx * dx + dz * dz) * (1 + 0.22 * fbm2(x / 85, z / 85, 3, this.seed + 41));
        if (r >= LAKE.r) return h;
        const hollow = LAKE.level - 0.6 - 6 * (1 - Math.min(r / 100, 1) ** 2);
        return Math.min(h, lerp(hollow, Math.max(h, LAKE.level + 0.6), smoothstep(95, LAKE.r, r)));
    }

    districtRaw(x, z) {
        if (this.shore(x, z) < -20) return D.SEA;
        const s = this.seed;
        const wx = x + 90 * fbm2(x / 400, z / 400, 2, s + 51);
        const wz = z + 90 * fbm2(x / 400 + 3.3, z / 400 - 8.1, 2, s + 52);
        let best = 0, bd = 1e9;
        for (const d of DISTRICTS) {
            const dx = wx - d.seed[0], dz = wz - d.seed[1];
            const dist = Math.sqrt(dx * dx + dz * dz) / d.w;
            if (dist < bd) { bd = dist; best = d.id; }
        }
        return best;
    }

    // ---------------------------------------------------------------- build
    build(progress) {
        this.buildTerrain();
        progress && progress('terrain');
        this.buildDistrictMap();
        this.buildRoads();
        progress && progress('streets');
        this.carveRoads();
        return this;
    }

    buildTerrain() {
        // The smooth natural terrain is computed on an 8 m lattice and filled in.
        const step = 2;
        const cx = Math.ceil((HM_NX - 1) / step) + 1, cz = Math.ceil((HM_NZ - 1) / step) + 1;
        const coarse = new Float32Array(cx * cz);
        // LAKE.level: a little below the ground round the lake.
        LAKE.level = this.naturalHeight(LAKE.x, LAKE.z + LAKE.r + 30) - 2.5;
        for (let j = 0; j < cz; j++) {
            const z = WORLD.z0 + j * step * WORLD.cell;
            for (let i = 0; i < cx; i++) {
                const x = WORLD.x0 + i * step * WORLD.cell;
                coarse[j * cx + i] = this.lakeCarve(x, z, this.naturalHeight(x, z));
            }
        }
        const hm = this.hm;
        for (let j = 0; j < HM_NZ; j++) {
            const fj = j / step, j0 = Math.min(Math.floor(fj), cz - 2), tj = fj - j0;
            for (let i = 0; i < HM_NX; i++) {
                const fi = i / step, i0 = Math.min(Math.floor(fi), cx - 2), ti = fi - i0;
                const a = coarse[j0 * cx + i0], b = coarse[j0 * cx + i0 + 1];
                const c = coarse[(j0 + 1) * cx + i0], d = coarse[(j0 + 1) * cx + i0 + 1];
                hm[j * HM_NX + i] = (a + (b - a) * ti) * (1 - tj) + (c + (d - c) * ti) * tj;
            }
        }
        // Fine grain on land.
        for (let j = 0; j < HM_NZ; j++) {
            for (let i = 0; i < HM_NX; i++) {
                const k = j * HM_NX + i;
                if (hm[k] > 1.5) hm[k] += 0.25 * noise2(i * 0.37, j * 0.37, this.seed + 77);
            }
        }
    }

    buildDistrictMap() {
        // 16 m cells.
        this.dW = Math.ceil((WORLD.x1 - WORLD.x0) / 16);
        this.dH = Math.ceil((WORLD.z1 - WORLD.z0) / 16);
        this.dmap = new Uint8Array(this.dW * this.dH);
        for (let j = 0; j < this.dH; j++) {
            for (let i = 0; i < this.dW; i++) {
                const x = WORLD.x0 + (i + 0.5) * 16, z = WORLD.z0 + (j + 0.5) * 16;
                this.dmap[j * this.dW + i] = this.heightRaw(x, z) < -1 ? D.SEA : this.districtRaw(x, z);
            }
        }
    }

    district(x, z) {
        const i = Math.floor((x - WORLD.x0) / 16), j = Math.floor((z - WORLD.z0) / 16);
        if (i < 0 || j < 0 || i >= this.dW || j >= this.dH) return D.SEA;
        return this.dmap[j * this.dW + i];
    }
    // Nearest land district (for a spot in the sea, the coast's district).
    districtNear(x, z) {
        const d = this.district(x, z);
        if (d !== D.SEA) return d;
        for (let r = 16; r < 400; r += 16) {
            for (let a = 0; a < 8; a++) {
                const dd = this.district(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r);
                if (dd !== D.SEA) return dd;
            }
        }
        return D.SEA;
    }

    heightRaw(x, z) {
        const fx = (x - WORLD.x0) / WORLD.cell, fz = (z - WORLD.z0) / WORLD.cell;
        let i = Math.floor(fx), j = Math.floor(fz);
        if (i < 0) i = 0; else if (i > HM_NX - 2) i = HM_NX - 2;
        if (j < 0) j = 0; else if (j > HM_NZ - 2) j = HM_NZ - 2;
        const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1);
        const hm = this.hm, k = j * HM_NX + i;
        const a = hm[k], b = hm[k + 1], c = hm[k + HM_NX], d = hm[k + HM_NX + 1];
        return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
    }
    // Ground height (terrain only), with the slope written into out if given.
    heightAt(x, z) {
        if (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0 || z > WORLD.z1) return -40;
        return this.heightRaw(x, z);
    }
    normalAt(x, z, out) {
        const e = 2;
        const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
        const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
        out.set(-hx, 2 * e, -hz).normalize();
        return out;
    }

    // ---------------------------------------------------------------- roads
    gx(i) { return GRID.x0 + i * GRID.pitch; }
    gz(j) { return GRID.z0 + j * GRID.pitch; }
    nodeId(i, j) { return j * GRID.nx + i; }

    landOK(x, z) {
        if (this.heightRaw(x, z) < 1.6) return false;
        if (this.shore(x, z) < 10) return false;
        const dx = x - LAKE.x, dz = z - LAKE.z;
        if (dx * dx + dz * dz < (LAKE.r + 25) ** 2) return false;
        return true;
    }

    buildRoads() {
        const { nx, nz } = GRID;
        // Node heights: the terrain smoothed over the neighbourhood.
        const nh = new Float32Array(nx * nz);
        const land = new Uint8Array(nx * nz);
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                const x = this.gx(i), z = this.gz(j);
                let s = 0, n = 0;
                for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { s += this.heightRaw(x + a * 14, z + b * 14); n++; }
                nh[j * nx + i] = Math.max(s / n, 2.0);
                land[j * nx + i] = this.landOK(x, z) ? 1 : 0;
            }
        }
        const edgesH = new Int32Array(nx * nz).fill(-1);  // edge from (i,j) to (i+1,j)
        const edgesV = new Int32Array(nx * nz).fill(-1);  // edge from (i,j) to (i,j+1)
        const edges = [];
        const inRunway = (x, z) => x > RUNWAY.x0 - 60 && x < RUNWAY.x1 + 60 && Math.abs(z - RUNWAY.z) < 120;
        const inPark = (x, z) => (x - PARK.x) ** 2 + (z - PARK.z) ** 2 < (PARK.r - 10) ** 2;
        const tryEdge = (i0, j0, i1, j1, eastWest) => {
            const a = j0 * nx + i0, b = j1 * nx + i1;
            if (!land[a] || !land[b]) return -1;
            const x0 = this.gx(i0), z0 = this.gz(j0), x1 = this.gx(i1), z1 = this.gz(j1);
            const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
            const d = this.district(mx, mz);
            if (d === D.SEA) return -1;
            const idx = eastWest ? j0 : i0;
            if (!lineAllowed(d, idx, eastWest)) return -1;
            if (inRunway(mx, mz) || inRunway(x0, z0) || inRunway(x1, z1)) return -1;
            if (inPark(mx, mz)) return -1;
            for (let t = 0.25; t < 1; t += 0.25) if (!this.landOK(lerp(x0, x1, t), lerp(z0, z1, t))) return -1;
            const slope = Math.abs(nh[b] - nh[a]) / GRID.pitch;
            if (slope > 0.17) return -1;
            const cls = lineClass(idx, d);
            const e = { id: edges.length, a, b, cls: cls.id, ew: eastWest, len: GRID.pitch, district: d };
            edges.push(e);
            return e.id;
        };
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                if (i + 1 < nx) edgesH[j * nx + i] = tryEdge(i, j, i + 1, j, true);
                if (j + 1 < nz) edgesV[j * nx + i] = tryEdge(i, j, i, j + 1, false);
            }
        }
        // Keep only the largest connected network.
        const adj = Array.from({ length: nx * nz }, () => []);
        for (const e of edges) { adj[e.a].push(e.id); adj[e.b].push(e.id); }
        const comp = new Int32Array(nx * nz).fill(-1);
        let bestC = -1, bestN = 0, c = 0;
        for (let s = 0; s < nx * nz; s++) {
            if (comp[s] >= 0 || adj[s].length === 0) continue;
            const stack = [s]; comp[s] = c; let n = 0;
            while (stack.length) {
                const v = stack.pop(); n++;
                for (const ei of adj[v]) {
                    const e = edges[ei]; const w = e.a === v ? e.b : e.a;
                    if (comp[w] < 0) { comp[w] = c; stack.push(w); }
                }
            }
            if (n > bestN) { bestN = n; bestC = c; }
            c++;
        }
        const keep = edges.filter((e) => comp[e.a] === bestC);
        // Renumber nodes and edges.
        const nodeMap = new Map();
        const nodes = [];
        const getNode = (g) => {
            let k = nodeMap.get(g);
            if (k === undefined) {
                k = nodes.length; nodeMap.set(g, k);
                const i = g % nx, j = Math.floor(g / nx);
                nodes.push({ id: k, gi: i, gj: j, x: this.gx(i), z: this.gz(j), y: nh[g], edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: this.district(this.gx(i), this.gz(j)) });
            }
            return k;
        };
        const finalEdges = [];
        for (const e of keep) {
            const a = getNode(e.a), b = getNode(e.b);
            const ne = { id: finalEdges.length, a, b, cls: e.cls, ew: e.ew, len: e.len, district: e.district };
            finalEdges.push(ne);
            nodes[a].edges.push(ne.id); nodes[b].edges.push(ne.id);
            // arms: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x)
            if (e.ew) { nodes[a].arms[1] = ne.id; nodes[b].arms[3] = ne.id; }
            else { nodes[a].arms[2] = ne.id; nodes[b].arms[0] = ne.id; }
        }
        for (const n of nodes) {
            const deg = n.edges.length;
            const straight = deg === 2 && ((n.arms[0] >= 0 && n.arms[2] >= 0) || (n.arms[1] >= 0 && n.arms[3] >= 0));
            n.junction = !(straight && finalEdges[n.edges[0]].cls === finalEdges[n.edges[1]].cls);
            // Half sizes of the junction box (the widest road on each axis).
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) {
                const ei = n.arms[k]; if (ei < 0) continue;
                const w = ROAD_BY_ID[finalEdges[ei].cls].width;
                if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w);
            }
            n.hx = wx / 2; n.hz = wz / 2;   // half extent along x is set by north-south roads
            if (!n.junction) { n.hx = n.hz = 0; }
            const urban = n.district !== D.PINE_RIDGE && n.district !== D.AIRFIELD && n.district !== D.SUNSET_HILLS;
            const big = n.edges.some((ei) => finalEdges[ei].cls === ROAD.AVENUE.id);
            n.signal = n.junction && deg >= 3 && (big || (urban && deg === 4 && n.district !== D.OLD_QUARTER));
            if (n.junction && deg >= 3 && n.district === D.OLD_QUARTER && big) n.signal = true;
            n.phaseOffset = (n.gi * 7 + n.gj * 13) % 4;
        }
        this.nodes = nodes;
        this.edges = finalEdges;
        this.gridNode = new Int32Array(nx * nz).fill(-1);
        for (const n of nodes) this.gridNode[n.gj * nx + n.gi] = n.id;
        this.edgeH = new Int32Array(nx * nz).fill(-1);
        this.edgeV = new Int32Array(nx * nz).fill(-1);
        for (const e of finalEdges) {
            const A = nodes[e.a];
            if (e.ew) this.edgeH[A.gj * nx + A.gi] = e.id; else this.edgeV[A.gj * nx + A.gi] = e.id;
        }
    }

    edgeAt(i, j, eastWest) {
        if (i < 0 || j < 0 || i >= GRID.nx || j >= GRID.nz) return null;
        const id = eastWest ? this.edgeH[j * GRID.nx + i] : this.edgeV[j * GRID.nx + i];
        return id >= 0 ? this.edges[id] : null;
    }

    // Height of the road surface along an edge at parameter t (0 at a, 1 at b).
    edgeHeight(e, t) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        // Eased so that streets meet junctions level.
        const s = t * t * (3 - 2 * t);
        return A.y + (B.y - A.y) * lerp(t, s, 0.5);
    }

    carveRoads() {
        const hm = this.hm;
        const cell = WORLD.cell;
        const apply = (x0, z0, x1, z1, hAt, core, margin) => {
            // Axis-aligned band [x0,x1]x[z0,z1] widened by core+margin across.
            const ew = Math.abs(x1 - x0) > Math.abs(z1 - z0);
            const minX = Math.min(x0, x1) - (ew ? 0 : core + margin), maxX = Math.max(x0, x1) + (ew ? 0 : core + margin);
            const minZ = Math.min(z0, z1) - (ew ? core + margin : 0), maxZ = Math.max(z0, z1) + (ew ? core + margin : 0);
            const i0 = Math.max(0, Math.floor((minX - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((maxX - WORLD.x0) / cell));
            const j0 = Math.max(0, Math.floor((minZ - WORLD.z0) / cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((maxZ - WORLD.z0) / cell));
            for (let j = j0; j <= j1; j++) {
                const z = WORLD.z0 + j * cell;
                for (let i = i0; i <= i1; i++) {
                    const x = WORLD.x0 + i * cell;
                    let t, across;
                    if (ew) { t = clamp((x - x0) / (x1 - x0), 0, 1); across = Math.abs(z - z0); }
                    else { t = clamp((z - z0) / (z1 - z0), 0, 1); across = Math.abs(x - x0); }
                    const w = 1 - smoothstep(core, core + margin, across);
                    if (w <= 0) continue;
                    const k = j * HM_NX + i;
                    const target = hAt(t) - 0.06;
                    hm[k] = lerp(hm[k], target, w);
                }
            }
        };
        for (const e of this.edges) {
            const A = this.nodes[e.a], B = this.nodes[e.b];
            const cls = ROAD_BY_ID[e.cls];
            apply(A.x, A.z, B.x, B.z, (t) => this.edgeHeight(e, t), cls.width / 2 + cls.walk + 1.5, 7);
        }
        // Junction squares are level.
        for (const n of this.nodes) {
            const r = Math.max(n.hx, n.hz, 4) + 5;
            const i0 = Math.max(0, Math.floor((n.x - r - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((n.x + r - WORLD.x0) / cell));
            const j0 = Math.max(0, Math.floor((n.z - r - WORLD.z0) / cell)), j1 = Math.min(HM_NZ - 1, Math.ceil((n.z + r - WORLD.z0) / cell));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = WORLD.x0 + i * cell, z = WORLD.z0 + j * cell;
                const d = Math.max(Math.abs(x - n.x), Math.abs(z - n.z));
                const w = 1 - smoothstep(r - 5, r + 3, d);
                const k = j * HM_NX + i;
                hm[k] = lerp(hm[k], n.y - 0.06, w);
            }
        }
    }

    // Road surface height at a point known to be on an edge.
    roadHeightOnEdge(e, x, z) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const t = e.ew ? (x - A.x) / (B.x - A.x) : (z - A.z) / (B.z - A.z);
        return this.edgeHeight(e, clamp(t, 0, 1));
    }

    // Nearest point on the network: returns {edge, x, z, t, dist}.
    nearestRoad(x, z, maxDist = 400) {
        const i = Math.round((x - GRID.x0) / GRID.pitch), j = Math.round((z - GRID.z0) / GRID.pitch);
        let best = null, bd = maxDist;
        const R = Math.ceil(maxDist / GRID.pitch) + 1;
        for (let r = 0; r <= R; r++) {
            for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
                if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
                for (const ew of [true, false]) {
                    const e = this.edgeAt(i + di, j + dj, ew); if (!e) continue;
                    const A = this.nodes[e.a], B = this.nodes[e.b];
                    let t;
                    if (e.ew) t = clamp((x - A.x) / (B.x - A.x), 0, 1); else t = clamp((z - A.z) / (B.z - A.z), 0, 1);
                    const px = lerp(A.x, B.x, t), pz = lerp(A.z, B.z, t);
                    const d = Math.hypot(px - x, pz - z);
                    if (d < bd) { bd = d; best = { edge: e, x: px, z: pz, t, dist: d }; }
                }
            }
            if (best && r * GRID.pitch > bd + GRID.pitch) break;
        }
        return best;
    }
}

export function makeRng(seed, salt) { return new Rng((seed * 1000003 + salt) >>> 0); }
