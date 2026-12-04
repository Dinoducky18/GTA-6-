// The bridges of the Florida Keys as meshes: decks on piers under US-1's road (the road
// itself is drawn with the chunks, world/roads.js, at the deck's height: plan.edgeHeight)
// and the old Seven Mile Bridge beside the new one, broken in the middle.
//
// Built once when the world is built. Near pieces (deck, beam, parapets, piers; about
// 450 m of bridge each) are judged by the far cull like the landmarks; a far mesh of the
// decks alone (one draw call for every bridge) is always there, so the chain reads from
// far away. Static colliders: the parapets (a car stays on the deck) and every pier (a
// boat hits it); nothing is made or freed during play.

import * as THREE from 'three';
import { part, merge, box, cyl, hintedMaterial } from '../../core/geom.js';
import { BRIDGES, OLD_BRIDGE_OFFSET, KEYS, centreZ } from './keysplan.js';
import { CITYMAP } from '../../core/city.js';
import { CityDecks } from './citydecks.js';

const CONCRETE = 0xc9c5bb, BEAM = 0xb4b0a6, PIER = 0xaaa69c, OLD = 0x9c8f80, RUST = 0x7a4a32;
const MAT = [0, 0.85, 0, 0];
const DECK_W = 11, PIECE = 450;

export class KeysBridges {
    constructor(scene, plan, colliders, farCull) {
        this.plan = plan;
        this.group = new THREE.Group();
        this.group.name = 'keys-bridges';
        this.far = null;
        this.mat = hintedMaterial();
        this.stats = { pieces: 0, verts: 0, colliders: 0, edges: 0 };
        // (round 22) a city of the registry: its decks, cuttings and tunnels by the general builder (world/keys/citydecks.js)
        if (CITYMAP) {
            this.city = new CityDecks(this, plan, colliders);
            this.stats.edges = this.city.stats.edges; this.stats.colliders = this.city.stats.colliders;
            if (this.city.farGeom) {
                this.far = new THREE.Mesh(this.city.farGeom, this.mat);
                this.far.name = 'keys-bridges-far'; this.far.receiveShadow = false; this.far.castShadow = false;
                this.stats.farVerts = this.city.farGeom.attributes.position.count;
                scene.add(this.far);
            }
            scene.add(this.group);
            return;
        }
        const edges = plan.bridgeEdges || [];
        if (!edges.length) return;
        this.stats.edges = edges.length;
        const near = new Map(), farParts = [];
        const bucket = (x, z) => {
            const k = Math.floor(x / PIECE) * 1000 + Math.floor(z / PIECE);
            let l = near.get(k); if (!l) near.set(k, l = []);
            return l;
        };
        const H = (x, z) => plan.heightAt(x, z);
        const cols = [];
        for (const e of edges) {
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx;
            const yaw = Math.atan2(-dz, dx);
            const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
            const L = bucket(mx, mz);
            const DW = e.deckW || DECK_W, wk = DW / DECK_W;      // (round 21: a city's bridge is as wide as its road; the Keys': 11 m)
            // the deck in pieces that follow the road's height (a ramp in four, the level in one)
            const dy = Math.abs(B.y - A.y), n = dy > 0.6 ? 4 : 1;
            for (let k = 0; k < n; k++) {
                const t0 = k / n, t1 = (k + 1) / n;
                const y0 = plan.edgeHeight(e, t0), y1 = plan.edgeHeight(e, t1);
                const seg = e.len / n, cx = A.x + dx * e.len * (t0 + t1) / 2, cz = A.z + dz * e.len * (t0 + t1) / 2, cy = (y0 + y1) / 2;
                const pitch = Math.atan2(y1 - y0, seg);
                L.push(box(seg + 0.35, 0.9, DW, CONCRETE, cx, cy - 0.47, cz, MAT, 0, yaw, pitch));
                L.push(box(seg + 0.35, 1.1, 6.4 * wk, BEAM, cx, cy - 1.45, cz, MAT, 0, yaw, pitch));
                for (const s of [-1, 1]) L.push(box(seg + 0.35, 0.85, 0.32, CONCRETE, cx + rx * s * (DW / 2 - 0.16), cy + 0.4, cz + rz * s * (DW / 2 - 0.16), MAT, 0, yaw, pitch));
                farParts.push(box(seg + 0.3, 0.8, DW - 0.4, CONCRETE, cx, cy - 0.5, cz, MAT, 0, yaw, pitch));
            }
            // the parapets' colliders, one each side of the edge
            const ya = Math.min(A.y, B.y), yb = Math.max(A.y, B.y);
            for (const s of [-1, 1]) cols.push(['obb', mx + rx * s * (DW / 2 - 0.1), mz + rz * s * (DW / 2 - 0.1), e.len / 2 + 0.2, 0.3, yaw, ya - 0.6, yb + 1.0]);
            // piers every half edge where the sea is under the deck: two columns and a cap
            for (const t of [0, 0.5]) {
                const px = A.x + dx * e.len * t, pz = A.z + dz * e.len * t, g = H(px, pz);
                if (g > 0.6) continue;
                const top = plan.edgeHeight(e, t) - 2.0, base = Math.min(g, -0.5) - 0.8;
                for (const s of [-1, 1]) {
                    const cx = px + rx * s * 2.6 * wk, cz = pz + rz * s * 2.6 * wk;
                    L.push(cyl(0.62, top - base, PIER, cx, (top + base) / 2, cz, MAT, 10));
                    cols.push(['circle', cx, cz, 0.7, base, top]);
                }
                L.push(box(1.4, 1.0, 8.4 * wk, BEAM, px, top - 0.1, pz, MAT, 0, yaw, 0));
            }
        }
        this.oldBridge(bucket, farParts, cols, H);
        for (const parts of near.values()) {
            const g = merge(parts);
            g.computeBoundingSphere();
            const m = new THREE.Mesh(g, this.mat);
            m.receiveShadow = true; m.castShadow = false;
            this.group.add(m);
            this.stats.pieces++; this.stats.verts += g.attributes.position.count;
        }
        const fg = merge(farParts);
        fg.computeBoundingSphere();
        this.far = new THREE.Mesh(fg, this.mat);
        this.far.name = 'keys-bridges-far';
        this.far.receiveShadow = false; this.far.castShadow = false;
        this.stats.farVerts = fg.attributes.position.count;
        scene.add(this.group);
        scene.add(this.far);
        if (farCull) farCull.watch(this.group);
        for (const c of cols) {
            if (c[0] === 'obb') colliders.addOBB(c[1], c[2], c[3], c[4], c[5], c[6], c[7], { bridge: true });
            else colliders.addCircle(c[1], c[2], c[3], c[4], c[5], { bridge: true });
        }
        this.stats.colliders = cols.length;
    }

    // The old Seven Mile Bridge: a narrower deck on closely set piers 78 m to the bay side,
    // rusty railings, two spans gone in the middle (and Pigeon Key under it).
    oldBridge(bucket, farParts, cols, H) {
        const B = BRIDGES.find((b) => b.old);
        if (!B || CITYMAP) return;      // (round 21: the Keys' own; not in another city)
        const step = 30, y = 5.2, w = 7.2;
        for (let x = B.s0 + 10; x < B.s1 - 10; x += step) {
            const x1 = Math.min(x + step, B.s1 - 10);
            if (x1 > B.old.gap[0] && x < B.old.gap[1]) continue;         // the missing spans
            const z0 = centreZ(x) + OLD_BRIDGE_OFFSET, z1 = centreZ(x1) + OLD_BRIDGE_OFFSET;
            const len = x1 - x, cx = (x + x1) / 2, cz = (z0 + z1) / 2;
            const yaw = Math.atan2(-(z1 - z0), len);
            const L = bucket(cx, cz);
            L.push(box(len + 0.2, 0.8, w, OLD, cx, y - 0.4, cz, MAT, 0, yaw, 0));
            for (const s of [-1, 1]) L.push(box(len + 0.2, 0.12, 0.12, RUST, cx, y + 0.95, cz + s * (w / 2 - 0.1), MAT, 0, yaw, 0));
            farParts.push(box(len, 0.7, w - 0.4, OLD, cx, y - 0.45, cz, MAT, 0, yaw, 0));
            // a pier wall with an arch's worth of opening (two legs and the lintel)
            const g = H(x, z0);
            if (g < 0.8) {
                const base = Math.min(g, -0.5) - 0.8, top = y - 0.8;
                for (const s of [-1, 1]) { L.push(box(1.6, top - base, 1.4, OLD, x, (top + base) / 2, z0 + s * 2.4, MAT, 0, yaw, 0)); cols.push(['circle', x, z0 + s * 2.4, 0.9, base, top]); }
                L.push(box(1.6, 1.4, w, OLD, x, top - 0.6, z0, MAT, 0, yaw, 0));
            }
            // railing posts
            for (let t = 0; t < len; t += 5) for (const s of [-1, 1]) L.push(box(0.12, 1.0, 0.12, RUST, x + t, y + 0.5, z0 + (z1 - z0) * t / len + s * (w / 2 - 0.1), MAT));
        }
    }

    // camPos, reach (m): the far mesh is left out when the camera is further than reach from
    // every bridge (the city's views pay nothing for it)
    update(night, camPos, reach) {
        this.mat.userData.uNight.value = night;
        if (this.city) { if (camPos) this.city.update(camPos); return; }
        if (this.far && camPos) {
            let near = false;
            for (const m of this.group.children) { const c = m.geometry.boundingSphere; if (c && (c.center.x - camPos.x) ** 2 + (c.center.z - camPos.z) ** 2 < (reach + c.radius) ** 2) { near = true; break; } }
            this.far.visible = near;
        }
    }
}

// (for the tests: the lattice row of the east-west leg)
export const KEYS_ROW = KEYS.J_EW;
