// The building kit's pieces: the models of web/models/buildings/kit.glb (made by
// web/tools/blender/buildings/make_kit.py), read once at start-up from the block the build
// embeds (build.mjs buildingKit), each kept as plain arrays of triangles ready to be copied
// into the kit's one mesh (kit.js).
//
// Kit space: x along the wall, y up, z out of the wall; the origin on the wall at the
// piece's foot. Every vertex has a colour (the occlusion baked in) and four material
// numbers (roughness, metalness, glow, tint mask): what the game's hinted material reads.
// How a piece is stretched is the game's business (rules.js gives a scale per axis);
// `mitre` pieces (cornices, copings) have their ends cut at 45 degrees as they are
// stretched, so that two meet at a corner.

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { PIECE_NAMES, P, MITRE } from './names.js';
export { PIECE_NAMES, P, MITRE };

// piece index -> [L0, L1], each { n: vertices, pos: Float32Array, nrm: Float32Array, col: Float32Array (rgb), mat: Float32Array (4) }
export const KIT = { pieces: null, bytes: 0, tris: [] };

function bytesOf(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
}

// Reads the embedded kit (if the build has one). Resolves to the number of pieces read.
export async function loadBuildingKit(source) {
    if (KIT.pieces) return KIT.pieces.length;
    let buf = source || null;
    if (!buf && typeof document !== 'undefined') {
        const el = document.getElementById('nh-bkit');
        if (el && el.textContent.length > 16) { buf = bytesOf(el.textContent.trim()); el.remove(); }
    }
    if (!buf) return 0;
    try {
        const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
        KIT.bytes = buf.byteLength;
        return readScene(gltf.scene);
    } catch (e) { console.warn(`building kit could not be read: ${e && e.message}`); return 0; }
}

// The pieces from a loaded scene (also used by the node tests with a scene they made).
export function readScene(scene) {
    const found = new Map();
    // (the loader takes the dot out of 'sill.L0': names are matched on their letters and digits)
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (o.isMesh && o.geometry) found.set(o.name.replace(/[^A-Za-z0-9]/g, ''), o); });
    const pieces = [];
    for (const name of PIECE_NAMES) {
        const lods = [];
        for (const l of [0, 1]) {
            const o = found.get(`${name}L${l}`);
            lods.push(o ? flatten(o.geometry, o.matrixWorld) : null);
        }
        if (!lods[0] && lods[1]) lods[0] = lods[1];
        if (!lods[1] && lods[0]) lods[1] = lods[0];
        pieces.push(lods[0] ? lods : null);
    }
    KIT.pieces = pieces;
    KIT.tris = pieces.map((l) => (l ? [l[0].n / 3, l[1].n / 3] : [0, 0]));
    return pieces.filter(Boolean).length;
}

// Indexed geometry to triangles: positions, normals, colours (rgb) and the material numbers. m: the node's transform
// (the packed file keeps its positions as 16-bit numbers with a translation and scale on the node).
function flatten(geo, m) {
    const e = m.elements;
    const sx = e[0], sy = e[5], sz = e[10], tx = e[12], ty = e[13], tz = e[14];      // (translation and scale only: pack_kit.mjs)
    const pos = geo.attributes.position, nrm = geo.attributes.normal, c0 = geo.attributes.color, c1 = geo.attributes.color_1;
    const idx = geo.index;
    const n = idx ? idx.count : pos.count;
    const out = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), col: new Float32Array(n * 3), mat: new Float32Array(n * 4) };
    for (let k = 0; k < n; k++) {
        const i = idx ? idx.getX(k) : k;
        out.pos[k * 3] = pos.getX(i) * sx + tx; out.pos[k * 3 + 1] = pos.getY(i) * sy + ty; out.pos[k * 3 + 2] = pos.getZ(i) * sz + tz;
        if (nrm) {
            // (a normal under a scale: divided by it, then of length one again)
            const nx = nrm.getX(i) / sx, ny = nrm.getY(i) / sy, nz = nrm.getZ(i) / sz, l = Math.hypot(nx, ny, nz) || 1;
            out.nrm[k * 3] = nx / l; out.nrm[k * 3 + 1] = ny / l; out.nrm[k * 3 + 2] = nz / l;
        } else out.nrm[k * 3 + 1] = 1;
        if (c0) { out.col[k * 3] = c0.getX(i); out.col[k * 3 + 1] = c0.getY(i); out.col[k * 3 + 2] = c0.getZ(i); } else out.col.fill(0.7, k * 3, k * 3 + 3);
        if (c1) { out.mat[k * 4] = c1.getX(i); out.mat[k * 4 + 1] = c1.getY(i); out.mat[k * 4 + 2] = c1.getZ(i); out.mat[k * 4 + 3] = c1.getW(i); } else out.mat[k * 4] = 0.8;
    }
    return out;
}
