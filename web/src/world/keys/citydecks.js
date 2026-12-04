// (round 22) The bridge builder of the Keys made general, for a city of the registry: everything that carries or
// encloses a road on another level than the ground.
//   a deck        under every carried piece (plan edge with `bridge`): a slab that follows the road, crash barriers or
//                 parapets, piers where there is room for them (never on a road that passes below), a solid wall under
//                 a deck that is still close to the ground, piers in the water under a river bridge
//   a freeway     on the ground: the barrier along its median side; in a cutting: retaining walls; lamp posts, and a
//                 sign gantry by rule every so many pieces
//   a tunnel      (plan edge with `tube`): walls, a ceiling with a strip of light, the lid at the level of the ground
//                 above (the river's bed under the water), a headwall over each mouth
// The road surface itself is drawn with the chunks (world/roads.js) and the ground a car stands on is the plan's
// (plan.deckAt, the height map in a cutting). Colliders are made once, when the world is built. The meshes are made
// in pieces of 450 m when the camera comes within reach and dropped again far away (one piece a frame), so the
// world's build time and memory do not grow with the length of a city's freeways; a far mesh of the decks alone is
// always there. Nothing is made or freed otherwise during play.

import * as THREE from 'three';
import { merge, box, cyl } from '../../core/geom.js';
import { ROAD_BY_ID } from '../plan.js';

const CONCRETE = 0xc9c5bb, BEAM = 0xb4b0a6, PIER = 0xaaa69c, WALL = 0x9d9a92, DARK = 0x6f6d68, TILE = 0xd8d6cc, SIGN = 0x1f6b3a, STEEL = 0x8a8f94, LAMP = 0xfff1cf;
const MAT = [0, 0.85, 0, 0], GLOW = [0, 0.6, 0, 1], SIGNM = [0, 0.6, 0, 0.12], METAL = [0, 0.5, 0.6, 0];
const PIECE = 450, NEAR = 1500, FAR = 2300;
const NOP = () => {};

export class CityDecks {
    constructor(owner, plan, colliders) {
        this.owner = owner; this.plan = plan;
        this.buckets = new Map();
        this.stats = { edges: 0, colliders: 0, built: 0, pieces: 0 };
        const edges = this.edges = plan.edges.filter((e) => e.bridge || e.tube || e.fw);
        this.stats.edges = edges.length;
        const far = [];
        const cols = [];
        const col = (c) => cols.push(c);
        for (const e of edges) {
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const k = Math.floor((A.x + B.x) / 2 / PIECE) * 4096 + Math.floor((A.z + B.z) / 2 / PIECE);
            let b = this.buckets.get(k);
            if (!b) this.buckets.set(k, b = { edges: [], mesh: null, x: (Math.floor((A.x + B.x) / 2 / PIECE) + 0.5) * PIECE, z: (Math.floor((A.z + B.z) / 2 / PIECE) + 0.5) * PIECE });
            b.edges.push(e);
            this.pieces(e, NOP, col, e.bridge && !e.tube ? (g) => far.push(g) : null);
        }
        for (const c of cols) {
            if (c[0] === 'obb') colliders.addOBB(c[1], c[2], c[3], c[4], c[5], c[6], c[7], { bridge: true });
            else colliders.addCircle(c[1], c[2], c[3], c[4], c[5], { bridge: true });
        }
        this.stats.colliders = cols.length;
        this.farGeom = far.length ? merge(far) : null;
        this.list = [...this.buckets.values()];
    }

    // Is (x, z) at height y on the paved strip of a freeway piece other than e? (a ramp's mouth: no barrier across it)
    adjoins(e, x, z, y) {
        const plan = this.plan, M = plan.miami, G = M.G, ci = Math.floor(x / G), cj = Math.floor(z / G);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const list = M.grid.get(M.gkey(ci + di, cj + dj));
            if (!list) continue;
            for (let q = 0; q < list.length; q++) {
                const o = plan.edges[list[q]];
                if (o === e || !o.fw) continue;
                const A = plan.nodes[o.a], B = plan.nodes[o.b], ex = (B.x - A.x) / o.len, ez = (B.z - A.z) / o.len;
                const s = (x - A.x) * ex + (z - A.z) * ez;
                if (s < -1 || s > o.len + 1) continue;
                const lat = -(x - A.x) * ez + (z - A.z) * ex - o.off;
                if (Math.abs(lat) > o.hw - 0.25) continue;
                if (Math.abs(plan.edgeHeight(o, Math.max(0, Math.min(1, s / o.len))) - y) < 1.6) return true;
            }
        }
        return false;
    }
    // Does a road pass at (x, z) lower than y - 2.5? (no pier there)
    roadBelow(e, x, z, y) {
        const plan = this.plan, M = plan.miami, G = M.G, ci = Math.floor(x / G), cj = Math.floor(z / G);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const list = M.grid.get(M.gkey(ci + di, cj + dj));
            if (!list) continue;
            for (let q = 0; q < list.length; q++) {
                const o = plan.edges[list[q]];
                if (o === e) continue;
                const A = plan.nodes[o.a], B = plan.nodes[o.b], ex = (B.x - A.x) / o.len, ez = (B.z - A.z) / o.len;
                const s = (x - A.x) * ex + (z - A.z) * ez;
                if (s < -3 || s > o.len + 3) continue;
                const lat = -(x - A.x) * ez + (z - A.z) * ex - (o.off || 0);
                const hw = o.fw ? o.hw : ROAD_BY_ID[o.cls].width / 2 + ROAD_BY_ID[o.cls].walk;
                if (Math.abs(lat) > hw + 1.4) continue;
                if (plan.edgeHeight(o, Math.max(0, Math.min(1, s / o.len))) < y - 2.5) return true;
            }
        }
        return false;
    }

    // Everything of one piece of road: geometry to out(g), colliders to col([...]), the far mesh's slab to far(g).
    pieces(e, out, col, far) {
        const plan = this.plan, A = plan.nodes[e.a], B = plan.nodes[e.b], len = e.len;
        const dx = (B.x - A.x) / len, dz = (B.z - A.z) / len, rx = -dz, rz = dx, yaw = Math.atan2(-dz, dx);
        const off = e.off || 0, x0 = A.x + rx * off, z0 = A.z + rz * off;
        const cls = ROAD_BY_ID[e.cls];
        const hwP = e.fw ? e.hw : cls.width / 2 + cls.walk;         // half the paved width
        const Y = (t) => plan.edgeHeight(e, t);
        const G = (t, lat) => plan.heightAt(x0 + dx * len * t + rx * lat, z0 + dz * len * t + rz * lat);
        const dy = Math.abs(B.y - A.y), n = dy > 0.6 ? Math.max(2, Math.min(6, Math.ceil(len / 12))) : 1;
        const geo = out !== NOP;
        // a run along one side at `lat` metres from the strip's middle, from t0 to t1: a box that follows the road
        const run = (t0, t1, lat, w, h, yoff, color, mat) => {
            const m = Math.max(1, Math.round((t1 - t0) * n));
            for (let k = 0; k < m; k++) {
                const a = t0 + (t1 - t0) * k / m, b = t0 + (t1 - t0) * (k + 1) / m, ya = Y(a), yb = Y(b), seg = (b - a) * len, tm = (a + b) / 2;
                out(box(seg + 0.25, h, w, color, x0 + dx * len * tm + rx * lat, (ya + yb) / 2 + yoff, z0 + dz * len * tm + rz * lat, mat, 0, yaw, Math.atan2(yb - ya, seg)));
            }
        };
        // a barrier along one side in the stretches where no other freeway strip adjoins; with its collider
        const barrier = (lat, w, h, yoff, color, top) => {
            const m = e.fw ? Math.max(1, Math.ceil(len / 16)) : 1;
            let start = -1;
            for (let k = 0; k <= m; k++) {
                const tm = (k + 0.5) / m;
                const open = k === m || (e.fw && this.adjoins(e, x0 + dx * len * tm + rx * lat, z0 + dz * len * tm + rz * lat, Y(tm)));
                if (!open) { if (start < 0) start = k; continue; }
                if (start < 0) continue;
                const t0 = start / m, t1 = k / m, tm2 = (t0 + t1) / 2, ya = Math.min(Y(t0), Y(t1)), yb = Math.max(Y(t0), Y(t1));
                if (geo) run(t0, t1, lat, w, h, yoff, color, MAT);
                col(['obb', x0 + dx * len * tm2 + rx * lat, z0 + dz * len * tm2 + rz * lat, (t1 - t0) * len / 2 + 0.15, Math.max(0.3, w / 2), yaw, ya + yoff - h / 2 - 0.3, yb + (top ?? yoff + h / 2) + 0.2]);
                start = -1;
            }
        };
        const mainline = e.fw && !e.ramp;

        if (e.tube) {
            // ---- a tunnel: walls, ceiling, light, lid, headwalls
            const inner = plan.tubeHalf(e) - 0.9, ceil = 5.6;
            for (const s of [-1, 1]) {
                const lat = s * (inner + 0.4);
                if (geo) run(0, 1, lat, 0.6, ceil + 0.5, ceil / 2 - 0.05, TILE, MAT);
                col(['obb', x0 + dx * len * 0.5 + rx * lat, z0 + dz * len * 0.5 + rz * lat, len / 2 + 0.2, 0.35, yaw, Math.min(A.y, B.y) - 0.5, Math.max(A.y, B.y) + ceil]);
            }
            if (geo) {
                run(0, 1, 0, 2 * inner + 1.4, 0.5, ceil + 0.25, DARK, MAT);
                run(0.08, 0.92, 0, 0.5, 0.07, ceil - 0.06, LAMP, GLOW);
                if (e.cut) {
                    // the lid: the ground over the tunnel
                    const W = 2 * (plan.tubeHalf(e) + 5.8);
                    for (let k = 0; k < n; k++) {
                        const a = k / n, b = (k + 1) / n, ya = plan.lidTop(e, a), yb = plan.lidTop(e, b), seg = len / n, tm = (a + b) / 2;
                        out(box(seg + 0.4, 0.8, W, WALL, x0 + dx * len * tm, (ya + yb) / 2 - 0.4, z0 + dz * len * tm, MAT, 0, yaw, Math.atan2(yb - ya, seg)));
                    }
                }
                // a headwall over a mouth (where the road beyond is in the open)
                for (const [N, t] of [[A, 0], [B, 1]]) {
                    if (N.edges.every((id) => plan.edges[id].tube)) continue;
                    const top = Math.max(plan.lidTop(e, t), Y(t) + ceil + 0.5) + 0.9, h = top - (Y(t) + ceil);
                    out(box(0.9, h, 2 * inner + 3.2, WALL, x0 + dx * len * t, Y(t) + ceil + h / 2, z0 + dz * len * t, MAT, 0, yaw, 0));
                    for (const s of [-1, 1]) out(box(0.9, ceil + 0.6, 1.0, WALL, x0 + dx * len * t + rx * s * (inner + 1.1), Y(t) + ceil / 2, z0 + dz * len * t + rz * s * (inner + 1.1), MAT, 0, yaw, 0));
                }
            }
            return;
        }

        if (e.bridge) {
            // ---- a deck
            const DW = e.deckW || 11, wk = DW / 11;
            const clear = [];
            for (let k = 0; k < n; k++) {
                const t0 = k / n, t1 = (k + 1) / n, tm = (t0 + t1) / 2;
                const ya = Y(t0), yb = Y(t1), seg = len / n, cx = x0 + dx * len * tm, cz = z0 + dz * len * tm, cy = (ya + yb) / 2, pitch = Math.atan2(yb - ya, seg);
                const g = Math.max(G(tm, 0), G(tm, -DW / 2 + 0.5), G(tm, DW / 2 - 0.5)), c = cy - g;
                clear.push(c);
                if (geo) {
                    out(box(seg + 0.35, 0.9, DW, CONCRETE, cx, cy - 0.47, cz, MAT, 0, yaw, pitch));
                    if (c > 3.2) out(box(seg + 0.35, 1.1, 6.4 * wk, BEAM, cx, cy - 1.45, cz, MAT, 0, yaw, pitch));
                    // a deck that is still close to the ground stands on a solid wall
                    else if (c > 0.5 && g > 0.6) { const gl = Math.min(G(tm, -DW / 2 + 0.5), G(tm, DW / 2 - 0.5), G(tm, 0)); out(box(seg + 0.35, cy - 0.9 - gl + 0.8, DW - 0.5, WALL, cx, (cy - 0.9 + gl - 0.8) / 2, cz, MAT, 0, yaw, 0)); }
                }
                if (far) far(box(seg + 0.3, 0.8, DW - 0.4, CONCRETE, cx, cy - 0.5, cz, MAT, 0, yaw, pitch));
            }
            for (const s of [-1, 1]) barrier(s * (DW / 2 - 0.16), 0.32, 0.85, 0.4, CONCRETE, 1.0);
            // piers: every half piece, where the deck is high enough or stands in the water, and nothing passes below
            const stops = len > 34 ? [0, 0.5] : [0];
            for (const t of stops) {
                const px = x0 + dx * len * t, pz = z0 + dz * len * t, g = plan.heightAt(px, pz), dk = Y(t);
                if (g > 0.6 && dk - g < 3.2) continue;
                const top = dk - 2.0, base = Math.min(g, g > 0.6 ? g : -0.5) - 0.8;
                let made = 0;
                for (const s of [-1, 1]) {
                    const cx = px + rx * s * 2.6 * wk, cz = pz + rz * s * 2.6 * wk;
                    if (g > 0.6 && this.roadBelow(e, cx, cz, dk)) continue;
                    const gb = Math.min(plan.heightAt(cx, cz), base + 0.8) - 0.8;
                    if (geo) out(cyl(0.62, top - gb, PIER, cx, (top + gb) / 2, cz, MAT, 8));
                    col(['circle', cx, cz, 0.7, gb, top]);
                    made++;
                }
                if (made && geo) out(box(1.4, 1.0, 8.4 * wk, BEAM, px, top - 0.1, pz, MAT, 0, yaw, 0));
            }
        } else if (e.fw) {
            // ---- a freeway on the ground or in a cutting
            const depth = Math.max(0, ((A.gy ?? A.y) + (B.gy ?? B.y)) / 2 - (A.y + B.y) / 2);
            if (e.cut && depth > 1.5) {
                for (const s of [-1, 1]) barrier(s * (hwP + 0.45), 0.5, depth + 0.7, (depth + 0.7) / 2 - 0.35, WALL, depth + 0.4);
            } else if (mainline) barrier(-(hwP + 0.25), 0.36, 0.8, 0.38, CONCRETE, 0.9);
        }
        if (!geo) {
            if (mainline && len > 45 && e.id % 14 === 3) for (const s of [-1, 1]) col(['circle', x0 + dx * len * 0.5 + rx * s * (hwP + 0.9), z0 + dz * len * 0.5 + rz * s * (hwP + 0.9), 0.3, Y(0.5) - 1, Y(0.5) + 7]);
            return;
        }
        // ---- lamps and sign gantries along a carriageway
        if (mainline && len > 24) {
            const px = x0 + dx * len * 0.5 - rx * (hwP + 0.62), pz = z0 + dz * len * 0.5 - rz * (hwP + 0.62), y = Y(0.5);
            if (!this.adjoins(e, px, pz, y)) {
                out(box(0.16, 9, 0.16, STEEL, px, y + 4.5, pz, METAL, 0, yaw, 0));
                out(box(0.12, 0.12, 2.6, STEEL, px + rx * 1.3, y + 8.95, pz + rz * 1.3, METAL, 0, yaw, 0));
                out(box(0.34, 0.1, 0.9, LAMP, px + rx * 2.4, y + 8.86, pz + rz * 2.4, GLOW, 0, yaw, 0));
            }
        }
        if (mainline && len > 45 && e.id % 14 === 3) {
            const y = Y(0.5), cx = x0 + dx * len * 0.5, cz = z0 + dz * len * 0.5, w = hwP + 0.9;
            for (const s of [-1, 1]) out(box(0.3, 7.4, 0.3, STEEL, cx + rx * s * w, y + 3.7, cz + rz * s * w, METAL, 0, yaw, 0));
            out(box(0.3, 0.5, 2 * w, STEEL, cx, y + 7.1, cz, METAL, 0, yaw, 0));
            for (const s of [-1, 1]) out(box(0.12, 1.9, hwP - 1.0, SIGN, cx - dx * 0.2, y + 6.4, cz - dz * 0.2 + 0 * s, SIGNM, 0, yaw, 0).translate(rx * s * hwP * 0.48, 0, rz * s * hwP * 0.48));
        }
    }

    build(b) {
        const parts = [];
        for (const e of b.edges) this.pieces(e, (g) => parts.push(g), NOP, null);
        if (!parts.length) { b.mesh = false; return; }
        const g = merge(parts);
        const m = new THREE.Mesh(g, this.owner.mat);
        m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false;
        b.mesh = m;
        this.owner.group.add(m);
        this.stats.built++; this.stats.pieces++;
    }
    // One piece made or dropped a call (the nearest one missing; the farthest one out of reach).
    update(camPos) {
        let best = null, bd = NEAR * NEAR, drop = null, dd = FAR * FAR;
        const L = this.list;
        for (let k = 0; k < L.length; k++) {
            const b = L[k], d = (b.x - camPos.x) ** 2 + (b.z - camPos.z) ** 2;
            if (b.mesh === null) { if (d < bd) { bd = d; best = b; } } else if (b.mesh && d > dd) { dd = d; drop = b; }
        }
        if (best) this.build(best);
        else if (drop) { this.owner.group.remove(drop.mesh); drop.mesh.geometry.dispose(); drop.mesh = null; this.stats.pieces--; }
    }
}
