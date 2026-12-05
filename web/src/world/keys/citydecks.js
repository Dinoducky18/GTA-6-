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
import { DeckPlan, NOP } from './deckplan.js';

const PIECE = 450, NEAR = 1500, FAR = 2300;
const geom = (d) => (d[0] === 'b' ? box(d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11]) : cyl(d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8]));

export class CityDecks extends DeckPlan {
    constructor(owner, plan, colliders) {
        super(plan);
        this.owner = owner;
        this.buckets = new Map();
        this.stats = { edges: 0, colliders: 0, built: 0, pieces: 0 };
        const edges = this.edgeList = this.edges();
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
            this.pieces(e, NOP, col, e.bridge && !e.tube ? (d) => far.push(geom(d)) : null);
        }
        for (const c of cols) {
            if (c[0] === 'obb') colliders.addOBB(c[1], c[2], c[3], c[4], -c[5], c[6], c[7], { bridge: true });      // (the collider's angle turns the other way than a mesh's)
            else colliders.addCircle(c[1], c[2], c[3], c[4], c[5], { bridge: true });
        }
        this.stats.colliders = cols.length;
        this.farGeom = far.length ? merge(far) : null;
        this.list = [...this.buckets.values()];
    }

    build(b) {
        const parts = [];
        for (const e of b.edges) this.pieces(e, (d) => parts.push(geom(d)), NOP, null);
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
