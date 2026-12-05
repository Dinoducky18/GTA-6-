// Far trees as pictures of the near ones (impostor cards). At start-up every kind of tree
// with a crown is drawn once, near version (trunk and leaf cards), into a small atlas:
// two views from the side and one from above. The far ring then draws each tree as three
// crossed cards textured from it: 6 triangles instead of the 30 or so of the old lumps, and
// the same leaves, colours and shape as the tree the camera comes up to.
//
// The pictures are read back into an ordinary texture (a DataTexture): it survives a lost
// graphics context like any other texture, and nothing is drawn again later. Colour only
// (no lighting) is baked; the cards are lit in the scene like the leaves are.
//
//   bakeImpostors(renderer, kinds, cellPx)   kinds: [{ type, parts: [{ geometry, map?, tint? }] }]
//      -> { texture, rects: { [type]: { side: [u0, v0, u1, v1] x2, top: [...], w, y0, y1, cy } } }
//   impostorGeometry(rect)                   the three cards of one kind, with uv into the atlas
//   impostorMaterial(texture, q)             their material (one for every kind)

import * as THREE from 'three';
import { LEAF_SEASON, LEAF_SEASON2, markDeciduous, FOLIAGE_ON, TREE_TINT_DECL, TREE_TINT_VERT, TREE_TINT_FRAG_DECL, TREE_TINT_FRAG } from './foliage.js';     // (round 19)

const _box = new THREE.Box3();

export function bakeImpostors(renderer, kinds, cell = 128) {
    // atlas: a row of side views (two per kind, cell x 2cell), a row of top views (2cell square)
    const n = kinds.length;
    const W = Math.max(1, n) * cell * 2, H = cell * 4;
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, samples: 0 });
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const rects = {};
    const prev = { target: renderer.getRenderTarget(), auto: renderer.autoClear, tone: renderer.toneMapping, col: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.enabled };
    const mats = [];
    try {
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.shadowMap.enabled = false;
        renderer.autoClear = false;
        renderer.setRenderTarget(rt);
        // transparent, in a foliage green: the edges of the cards blend towards green, not black
        renderer.setClearColor(0x3a4f2a, 0);
        rt.scissorTest = false;
        renderer.clear(true, true, true);
        kinds.forEach((k, i) => {
            const group = new THREE.Group();
            _box.makeEmpty();
            for (const p of k.parts) {
                const mat = p.map
                    ? new THREE.MeshBasicMaterial({ map: p.map, alphaTest: 0.38, side: THREE.DoubleSide, vertexColors: !!p.geometry.attributes.color, color: p.tint ?? 0xffffff })
                    : new THREE.MeshBasicMaterial({ vertexColors: !!p.geometry.attributes.color, color: p.tint ?? 0xffffff });
                mats.push(mat);
                group.add(new THREE.Mesh(p.geometry, mat));
                p.geometry.computeBoundingBox();
                _box.union(p.geometry.boundingBox);
            }
            scene.add(group);
            const w = Math.max(Math.abs(_box.min.x), Math.abs(_box.max.x), Math.abs(_box.min.z), Math.abs(_box.max.z)) * 1.02;
            const y0 = Math.min(0, _box.min.y), y1 = _box.max.y * 1.01;
            const r = rects[k.type] = { w, y0, y1, cy: k.topAt ?? (y0 + y1) * 0.62, side: [], top: null };
            // two side views (from +z and from +x), then the view from above
            for (let v = 0; v < 3; v++) {
                const x0 = v < 2 ? (i * 2 + v) * cell : i * 2 * cell, y = v < 2 ? 0 : cell * 2, cw = v < 2 ? cell : cell * 2, ch = cell * 2;
                rt.viewport.set(x0, y, cw, ch); rt.scissor.set(x0, y, cw, ch); rt.scissorTest = true;
                if (v < 2) {
                    cam.left = -w; cam.right = w; cam.bottom = y0; cam.top = y1;
                    cam.position.set(v === 0 ? 0 : 100, 0, v === 0 ? 100 : 0); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
                } else {
                    cam.left = -w; cam.right = w; cam.bottom = -w; cam.top = w;
                    cam.position.set(0, 150, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
                }
                cam.near = 0.1; cam.far = 300;
                cam.updateProjectionMatrix();
                renderer.setRenderTarget(rt);
                renderer.render(scene, cam);
                const u = [x0 / W, y / H, (x0 + cw) / W, (y + ch) / H];
                if (v < 2) r.side.push(u); else r.top = u;
            }
            scene.remove(group);
        });
        // read back into a texture of its own
        const px = new Uint8Array(W * H * 4);
        rt.scissorTest = false;
        renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
        const tex = new THREE.DataTexture(px, W, H, THREE.RGBAFormat);
        tex.colorSpace = THREE.LinearSRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.flipY = false;
        tex.needsUpdate = true;
        tex.name = 'tree impostors';
        return { texture: tex, rects };
    } finally {
        renderer.setRenderTarget(prev.target);
        renderer.autoClear = prev.auto; renderer.toneMapping = prev.tone; renderer.shadowMap.enabled = prev.shadow;
        renderer.setClearColor(prev.col, prev.alpha);
        for (const m of mats) m.dispose();
        rt.dispose();
    }
}

// Three cards: two upright and crossed (each with its own side view), one flat at the
// crown's height seen from above. Normals lean outwards and up, as the leaf cards' do,
// for a round, soft light.
export function impostorGeometry(r) {
    const pos = [], nor = [], uv = [], col = [];
    const quad = (P, N, U) => {
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); nor.push(...N[k]); uv.push(...U[k]); col.push(1, 1, 1); }
    };
    const w = r.w, y0 = r.y0, y1 = r.y1;
    const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    const lift = 0.55;
    for (let v = 0; v < 2; v++) {
        const s = r.side[v];
        // card 0 in the x-y plane (seen from +z), card 1 in the z-y plane (seen from +x)
        const P = v === 0
            ? [[-w, y0, 0], [w, y0, 0], [w, y1, 0], [-w, y1, 0]]
            : [[0, y0, w], [0, y0, -w], [0, y1, -w], [0, y1, w]];
        const N = v === 0
            ? [nrm(-0.7, lift - 0.3, 0.4), nrm(0.7, lift - 0.3, 0.4), nrm(0.7, lift + 0.4, 0.4), nrm(-0.7, lift + 0.4, 0.4)]
            : [nrm(0.4, lift - 0.3, 0.7), nrm(0.4, lift - 0.3, -0.7), nrm(0.4, lift + 0.4, -0.7), nrm(0.4, lift + 0.4, 0.7)];
        const U = [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]];
        quad(P, N, U);
    }
    {
        const t = r.top, y = r.cy;
        // seen from above with "up" towards -z: the picture's top edge is at -z
        quad([[-w, y, w], [w, y, w], [w, y, -w], [-w, y, -w]], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], [[t[0], t[1]], [t[2], t[1]], [t[2], t[3]], [t[0], t[3]]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
}

// The cards' material: alpha-tested, both sides drawn with the same normal (a card seen
// from behind is lit as from the front: it stands for a round crown), and the trees'
// sway in the wind (the uniforms are shared with the leaves').
export function impostorMaterial(texture, q, wind) {
    const m = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.42, alphaToCoverage: !!q.antialias, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    m.userData.uTime = wind.uTime;
    m.userData.uWindL = wind.uWindL;
    m.userData.motionSway = { kind: 'card', from: q.treeNear || 0 };       // (round 22) render/motionsway.js: the cards stand beyond the near trees
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = m.userData.uTime;
        sh.uniforms.uWindL = m.userData.uWindL;
        sh.uniforms.uLeafSeason = LEAF_SEASON; sh.uniforms.uLeafSeason2 = LEAF_SEASON2;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWindL;${FOLIAGE_ON ? TREE_TINT_DECL : ''}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    vec3 ip = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
                    float s = uWindL.y;
                    float w = (sin(uTime * 1.3 + ip.x * 0.11 + ip.z * 0.07) * 0.5 + sin(uTime * 2.7 + ip.z * 0.13) * 0.25) * (0.5 + 0.9 * s);
                    float k = max(transformed.y - 2.5, 0.0) * 0.022;
                    vec3 ld = normalize(vec3(uWindL.x, 0.0, uWindL.z) * mat3(instanceMatrix) + vec3(1e-4, 0.0, 0.0));
                    float lean = s * s * 1.5;
                    transformed.x += (w + lean * ld.x) * k; transformed.z += (w * 0.6 + lean * ld.z) * k;
                    ${FOLIAGE_ON ? TREE_TINT_VERT : ''}
                }`);
        // (round 19: the same per-tree tint as the near tree: world/foliage.js)
        if (FOLIAGE_ON) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${TREE_TINT_FRAG_DECL}`).replace('#include <color_fragment>', `#include <color_fragment>\n${TREE_TINT_FRAG}`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vNormal );\n\tnonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'tree-impostor';
    return m;
}
