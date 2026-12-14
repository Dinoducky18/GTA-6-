// The ground: a height-field mesh in chunks with two levels of detail, coloured by a
// painted map of the land (grass, sand, paving, desert, forest floor, fields) and a tiling
// grain close up. Rock shows where it is steep; rain darkens it. The land is large, so a
// chunk's meshes are made when the camera comes near and dropped when it has gone.

import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import * as THREE from 'three';
import { WORLD, HM_NX, HM_NZ, D, DISTRICTS } from './plan.js';
import { keysSeabedColor } from './keys/keysplan.js';
import { fbm2, clamp, smoothstep } from '../core/rng.js';
import { MINI } from '../core/edition.js';
// (round 21) a city's own ground: data/cities/<id>.js biome.groundColors = { <district kind or kind of ground>: [r, g, b] } in place of the
// colours below for those, and biome.scree = [from, to] metres for where the high ground turns to rock (default 90 to 170)
const CITY_BIOME = (CITYMAP && CITY_DEF.biome) || {}, CITY_GROUND = CITY_BIOME.groundColors || null, SCREE = CITY_BIOME.scree || [90, 170];
// (round 23) how high over the water the beach's sand reaches (a city of rivers, not of beaches, says less: biome.beach)
const BEACH = Number.isFinite(CITY_BIOME.beach) ? CITY_BIOME.beach : 3.6;

const CHUNK = 64;   // cells of 4 m: 256 m chunks
// The terrain's meshes reach no further than this (metres) whatever the draw distance:
// beyond it the far ring's land (world/farring.js) stands in, a few draw calls for the
// whole land instead of one per 256 m chunk.
const REACH = 2600;
// (see Terrain.place: the detailed mesh under everything small that is drawn)
// (round 12: 410, was 330: lamps, poles and hedges are drawn out to about 400 m, and between 330 and 400 m some stood up to 0.6 m
// above the coarse mesh on the hills of Pinecrest and the quarry; about five more detailed chunks round the camera)
const NEAR_EDGE = 410;
const edgeDist = (c, p) => { const hs = (c.i1 - c.i0) * 2; return Math.hypot(Math.max(0, Math.abs(c.cx - p.x) - hs), Math.max(0, Math.abs(c.cz - p.z) - hs)); };

export const GROUND_COLORS = {
    plaza: [176, 172, 162], cobble: [138, 128, 116], grass: [104, 146, 72], concrete: [150, 148, 140], dirt: [125, 106, 80],
    desert: [201, 176, 131], forest: [79, 95, 60], park: [100, 150, 70], path: [190, 174, 138], apron: [120, 120, 118], sand: [214, 196, 154],
    // farmland, the quarry, the golf course
    wheat: [206, 180, 98], corn: [92, 138, 58], soy: [118, 152, 70], plough: [118, 90, 64], pasture: [128, 160, 84], hay: [186, 170, 104],
    gravel: [156, 152, 144], fairway: [96, 160, 76], green: [124, 190, 100], bunker: [226, 210, 168], lawn: [102, 150, 72],
};
// the natural ground of a district of each kind
export const KIND_GROUND = {
    // (round 18: the town's own ground is made ground, not grass: the open land between lots)
    downtown: [146, 142, 132], docks: [128, 128, 118], beach: [176, 166, 120], old: [138, 130, 116],
    villas: [108, 150, 74], industry: [122, 108, 82], airfield: [196, 172, 128], ridge: [74, 92, 56], sea: [150, 140, 110],
    midtown: [146, 142, 132], blocks: [132, 132, 118], foundry: [122, 108, 82],
    suburb: [104, 150, 76], village: [110, 146, 80], golf: [96, 156, 76], town: [112, 144, 78],
    farm: [126, 150, 80], forest: [72, 94, 56], woods: [82, 106, 60], quarry: [128, 124, 110],
    deco: [176, 166, 120], marina: [108, 150, 74], towers: [146, 142, 132], port: [128, 128, 118], airport: [140, 150, 96], civic: [104, 150, 72],
    // the Everglades: sawgrass prairie, cypress, mangrove mud (and swampColor below, by the ground)
    glades: [150, 138, 78], cypress: [118, 120, 70], mangrove: [84, 86, 56],
    key: [150, 158, 100], keytown: [140, 152, 96],
};
// (round 21) a city's own ground (data/cities/<id>.js biome): `groundColors` { <district kind>: [r, g, b] } for the natural ground
// of its districts, `grounds` { <ground type>: [r, g, b] } for made ground (dirt, path ...). Atlanta's bare ground is red clay.
if (CITYMAP && CITY_DEF.biome) { Object.assign(KIND_GROUND, CITY_DEF.biome.groundColors || {}); Object.assign(GROUND_COLORS, CITY_DEF.biome.grounds || {}); }
// The swamp's ground by its height above the water (world/everglades/): sawgrass gold over
// the shallows with green and brown in it, dark peat under the sloughs, grey mud on the
// banks, the dark floor of the hammocks, pale limestone fill.
export function swampColor(h, n, n2, kind, out) {
    let r, g, b;
    if (h < -0.5) { const t = smoothstep(-0.5, -1.6, h); r = 92 - 40 * t; g = 92 - 36 * t; b = 58 - 22 * t; }
    else if (h < 0.06) { r = 156 + 30 * n - 22 * n2; g = 144 + 22 * n; b = 80 + 8 * n; if (n2 > 0.25) { r -= 40; g -= 14; b -= 18; } }
    else if (h < 0.5) { r = 112 + 10 * n; g = 104 + 8 * n; b = 78; }
    else if (h < 1.2) { r = 72 + 10 * n; g = 86 + 10 * n; b = 50; }
    else { r = 112 + 12 * n; g = 122 + 10 * n; b = 70; }          // (the grass on the embankments of the roads)
    if (kind === 'mangrove' && h > -0.9 && h < 0.5) { r = 78 + 10 * n; g = 80 + 8 * n; b = 54; }
    if (kind === 'cypress' && h >= -0.5 && h < 0.06) { r -= 16; g -= 4; b -= 8; }
    out[0] = r; out[1] = g; out[2] = b;
    return out;
}
const _sc = [0, 0, 0];

export function paintAlbedo(plan, content, scale = 1) {
    const W = Math.round(2048 * scale), H = Math.round(W * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const sx = (WORLD.x1 - WORLD.x0) / W, sz = (WORLD.z1 - WORLD.z0) / H;
    for (let j = 0; j < H; j++) {
        const z = WORLD.z0 + (j + 0.5) * sz;
        for (let i = 0; i < W; i++) {
            const x = WORLD.x0 + (i + 0.5) * sx;
            const h = plan.heightRaw(x, z);
            const dist = plan.district(x, z);
            const kind = dist === D.SEA ? 'sea' : DISTRICTS[dist].kind;
            let col = (CITY_GROUND && CITY_GROUND[kind]) || KIND_GROUND[kind] || KIND_GROUND.sea;
            let r = col[0], g = col[1], b = col[2];
            // (the deep sea floor, under 8 m of water or more, is barely seen: one colour, no
            // noise worked out for it; most of the map is sea, and the Keys made it larger)
            if (h < -8 && dist === D.SEA) {
                const t = smoothstep(-3, -20, h), k = (j * W + i) * 4;
                d[k] = (r * 0.7) * (1 - t) + 120 * t; d[k + 1] = (g * 0.72) * (1 - t) + 128 * t; d[k + 2] = (b * 0.78) * (1 - t) + 110 * t; d[k + 3] = 255;
                continue;
            }
            const n = fbm2(x / 60, z / 60, 3, 5);
            const n2 = fbm2(x / 14, z / 14, 2, 6);
            // dry and lush patches
            r += n * 18 + n2 * 8; g += n * 14 + n2 * 8; b += n * 6;
            if (kind === 'villas' && n > 0.25) { r += 30; g += 10; b -= 5; }
            // the swamp: its own colours by the ground (blended in over its edge)
            const sw = plan.swampAt ? plan.swampAt(x, z) : 0;
            if (sw > 0.05 && h > -4) {
                const m = smoothstep(0.05, 0.5, sw);
                swampColor(h, n, n2, kind, _sc);
                r += (_sc[0] - r) * m; g += (_sc[1] - g) * m; b += (_sc[2] - b) * m;
                const k = (j * W + i) * 4;
                d[k] = clamp(r, 0, 255); d[k + 1] = clamp(g, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
                continue;
            }
            // beach sand near the water line, wet sand below it
            if (h < BEACH && kind !== 'docks') {
                const t = smoothstep(BEACH, BEACH - 1.4, h);
                r = r + (214 - r) * t; g = g + (196 - g) * t; b = b + (154 - b) * t;
            }
            // the Keys' sea floor: white sand flats, sea grass, the reef (world/keys/)
            if (dist === D.SEA && z > -800 && h < 1) { const kc = keysSeabedColor(x, z); if (kc) { const t = kc[3]; r += (kc[0] - r) * t; g += (kc[1] - g) * t; b += (kc[2] - b) * t; } }
            if (h < 0.6) { const t = smoothstep(0.6, -1.5, h); r *= 1 - 0.3 * t; g *= 1 - 0.28 * t; b *= 1 - 0.22 * t; }
            if (h < -3) { const t = smoothstep(-3, -20, h); r = r * (1 - t) + 120 * t; g = g * (1 - t) + 128 * t; b = b * (1 - t) + 110 * t; }
            // high ground: thinner grass, rock
            if (h > SCREE[0]) { const t = smoothstep(SCREE[0], SCREE[1], h); r = r + (128 - r) * t; g = g + (122 - g) * t; b = b + (108 - b) * t; }
            const k = (j * W + i) * 4;
            d[k] = clamp(r, 0, 255); d[k + 1] = clamp(g, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    // Lots and grounds.
    const toPx = (x, z) => [(x - WORLD.x0) / sx, (z - WORLD.z0) / sz];
    for (const gr of content.grounds()) {
        const col = (CITY_GROUND && CITY_GROUND[gr.type]) || GROUND_COLORS[gr.type];
        if (!col) continue;
        const [x0, y0] = toPx(gr.x0, gr.z0), [x1, y1] = toPx(gr.x1, gr.z1);
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${gr.type === 'park' ? 0.75 : 0.92})`;
        if (gr.type === 'park' || gr.type === 'green' || gr.type === 'bunker') {
            ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, 7); ctx.fill();
        } else ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    // The roads, faintly: from far off, where no road mesh is drawn, they still show.
    ctx.lineCap = 'round';
    for (const w of [0, 1]) {
        ctx.strokeStyle = w ? 'rgba(86,84,82,0.8)' : 'rgba(132,112,86,0.7)';
        ctx.beginPath();
        for (const e of plan.edges) {
            if ((e.cls === 5) === !!w) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const [x0, y0] = toPx(A.x, A.z), [x1, y1] = toPx(B.x, B.z);
            ctx.lineWidth = Math.max(1, [18, 11, 6, 8, 17, 5, 8][e.cls] / sx);
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        }
        ctx.stroke();
    }
    // Soft shade under trees.
    ctx.fillStyle = 'rgba(30,40,20,0.22)';
    for (const t of content.trees) {
        const [x, y] = toPx(t.x, t.z), rad = 2.2 * t.s / sx;
        if (rad > 0.8) { ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill(); } else ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    // canvas row 0 is the north edge (z0) and the shader maps z0 to v = 0: no flip, or
    // the whole island is painted mirrored north to south
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
}

// (round 16, owner: the Mini edition, and Low / Very low without the photographic textures) The plain ground: the painted
// map alone (one texture read, none of the two detail reads), rock by slope, and ONE light: the sun (or moon) as a plain
// diffuse term plus the hemisphere's sky and ground colours (no reflection, no shadow map). wet: the full ground's uniform.
export function plainTerrainMaterial(albedo, wet) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.name = 'terrain (plain)';
    mat.userData.uWet = wet || { value: 0 };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uAlbedo = { value: albedo };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uWorld = { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vWP; varying vec3 vWN;
                uniform sampler2D uAlbedo; uniform float uWet; uniform vec4 uWorld;`)
            .replace('#include <map_fragment>', `
                vec3 base = texture2D(uAlbedo, (vWP.xz - uWorld.xy) / uWorld.zw).rgb;
                float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
                base = mix(base, vec3(0.42, 0.40, 0.36), smoothstep(0.32, 0.55, slope));
                base = mix(base, base * vec3(0.7, 0.85, 0.85), smoothstep(0.5, -2.0, vWP.y));
                base *= 1.0 - 0.35 * uWet * smoothstep(-0.5, 1.0, vWP.y);
                diffuseColor.rgb *= base;`)
            .replace('#include <lights_fragment_begin>', ONE_LIGHT_GROUND);
    };
    mat.customProgramCacheKey = () => 'nh-terrain-plain';
    return mat;
}
export const ONE_LIGHT_GROUND = /* glsl */`
    vec3 geometryPosition = - vViewPosition;
    vec3 geometryNormal = normal;
    vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
    vec3 geometryClearcoatNormal = vec3( 0.0 );
    IncidentLight directLight;
    vec3 iblIrradiance = vec3( 0.0 );
    vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
    #if ( NUM_DIR_LIGHTS > 0 )
        reflectedLight.directDiffuse += saturate( dot( geometryNormal, directionalLights[ 0 ].direction ) ) * max( directionalLights[ 0 ].color, vec3( 0.0 ) ) * BRDF_Lambert( material.diffuseColor );
    #endif
    #if ( NUM_HEMI_LIGHTS > 0 )
        irradiance += getHemisphereLightIrradiance( hemisphereLights[ 0 ], geometryNormal );
    #endif
`;

export function terrainMaterial(albedo, detail) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.userData.uWet = { value: 0 };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uAlbedo = { value: albedo };
        sh.uniforms.uDetail = { value: detail };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uWorld = { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vWP; varying vec3 vWN;
                uniform sampler2D uAlbedo; uniform sampler2D uDetail; uniform float uWet; uniform vec4 uWorld;`)
            .replace('#include <map_fragment>', `
                vec2 auv = (vWP.xz - uWorld.xy) / uWorld.zw;
                vec3 base = texture2D(uAlbedo, auv).rgb;
                vec3 dt = texture2D(uDetail, vWP.xz / 3.1).rgb;
                vec3 dt2 = texture2D(uDetail, vWP.xz / 23.0).rgb;
                float grainF = (dt.r - 0.5) * 0.22 + (dt2.g - 0.5) * 0.35;
                base *= 1.0 + grainF;
                float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
                vec3 rock = vec3(0.42, 0.40, 0.36) * (0.85 + (dt2.g - 0.5) * 0.6 + (dt.r - 0.5) * 0.25);
                base = mix(base, rock, smoothstep(0.32, 0.55, slope));
                // underwater: a little blue-green
                base = mix(base, base * vec3(0.7, 0.85, 0.85), smoothstep(0.5, -2.0, vWP.y));
                float wetK = uWet * smoothstep(-0.5, 1.0, vWP.y);
                base *= 1.0 - 0.35 * wetK;${MINI ? '' : `
                // (round 30, nature) the wet sand the waves reach: darker, with a sheen, in a band just above the sea
                float shoreW = (1.0 - smoothstep(0.12, 0.7 + 0.25 * dt2.g, vWP.y)) * smoothstep(-0.7, 0.0, vWP.y);
                base *= 1.0 - 0.3 * shoreW;`}
                diffuseColor.rgb *= base;`)
            .replace('#include <roughnessmap_fragment>', MINI ? 'float roughnessFactor = mix(0.95, 0.55, uWet);' : 'float roughnessFactor = mix(mix(0.95, 0.55, uWet), 0.4, shoreW);');
    };
    return mat;
}

export class Terrain {
    constructor(plan, material) {
        this.plan = plan;
        this.material = material;
        this.group = new THREE.Group();
        this.chunks = [];
        const ncx = Math.ceil((HM_NX - 1) / CHUNK), ncz = Math.ceil((HM_NZ - 1) / CHUNK);
        const hm = plan.hm;
        for (let cj = 0; cj < ncz; cj++) {
            for (let ci = 0; ci < ncx; ci++) {
                const i0 = ci * CHUNK, j0 = cj * CHUNK;
                const i1 = Math.min(HM_NX - 1, i0 + CHUNK), j1 = Math.min(HM_NZ - 1, j0 + CHUNK);
                let minH = 1e9, maxH = -1e9;
                for (let j = j0; j <= j1; j += 2) { const o = j * HM_NX; for (let i = i0; i <= i1; i += 2) { const h = hm[o + i]; if (h < minH) minH = h; if (h > maxH) maxH = h; } }
                if (maxH < -12) continue;   // deep sea floor: never seen through the water
                const cx = WORLD.x0 + (i0 + i1) / 2 * WORLD.cell, cz = WORLD.z0 + (j0 + j1) / 2 * WORLD.cell;
                // near and far are made when first needed (mesh()), dropped when far away
                this.chunks.push({ near: null, far: null, i0, j0, i1, j1, cx, cz, minH, maxH });
            }
        }
        // (round 20) what the occlusion's terrain horizon needs to read the height map (world/visibility.js)
        this.wd = { x0: WORLD.x0, z0: WORLD.z0, cell: WORLD.cell, chunk: CHUNK, nx: HM_NX, nz: HM_NZ };
        this.lastX = 1e9; this.lastZ = 1e9;
        this.seenX = 1e9; this.seenZ = 1e9; this.seenReach = 0; this.pending = true; this.tickN = 0;
        this.made = 0;
    }

    // (round 16) the plain ground at Low and Very low, the full one above: every chunk's mesh takes it now
    setMaterial(mat) {
        if (!mat || mat === this.material) return;
        this.material = mat;
        for (const m of this.group.children) if (m.isMesh) m.material = mat;
    }

    mesh(c, near) {
        const m = new THREE.Mesh(this.build(c.i0, c.j0, c.i1, c.j1, near ? 1 : 4), this.material);
        m.receiveShadow = true; m.matrixAutoUpdate = false;
        m.userData.drawRank = 1;        // (round 16: after the buildings, render/drawsort.js)
        this.group.add(m);
        this.made++;
        if (near) c.near = m; else c.far = m;
        return m;
    }
    drop(c, near) {
        const m = near ? c.near : c.far;
        if (!m) return;
        this.group.remove(m); m.geometry.dispose();
        if (near) c.near = null; else c.far = null;
        this.made--;
    }

    // The mesh of cells i0..i1, j0..j1 every `step` cells, with skirts. Typed arrays only and
    // the normals straight from the height map (the same as plan.normalAt there): about a
    // millisecond for a detailed chunk, made at most one a frame (update()).
    build(i0, j0, i1, j1, step) {
        const hm = this.plan.hm, cell = WORLD.cell;
        const nx = Math.floor((i1 - i0) / step) + 1, nz = Math.floor((j1 - j0) / step) + 1;
        // the grid, plus one vertex 3 m below every edge vertex for the skirts
        const edge = 2 * nx + 2 * (nz - 2);
        const verts = nx * nz + edge;
        const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3);
        const H = (i, j) => hm[Math.max(0, Math.min(HM_NZ - 1, j)) * HM_NX + Math.max(0, Math.min(HM_NX - 1, i))];
        let v = 0;
        const put = (i, j, drop) => {
            const o = v * 3;
            pos[o] = WORLD.x0 + i * cell; pos[o + 1] = H(i, j) - drop; pos[o + 2] = WORLD.z0 + j * cell;
            const hx = (H(i + 1, j) - H(i - 1, j)) * 0.5, hz = (H(i, j + 1) - H(i, j - 1)) * 0.5;
            const l = 1 / Math.sqrt(hx * hx + 16 + hz * hz);
            nor[o] = -hx * l; nor[o + 1] = 4 * l; nor[o + 2] = -hz * l;
            return v++;
        };
        for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) put(i0 + a * step, j0 + b * step, 0);
        // skirts: the edge vertices in order round the chunk (top, right, bottom, left), each
        // with its dropped twin; every skirt quad is drawn from both sides
        const ring = [];
        for (let a = 0; a < nx; a++) ring.push(a);
        for (let b = 1; b < nz; b++) ring.push(b * nx + nx - 1);
        for (let a = nx - 2; a >= 0; a--) ring.push((nz - 1) * nx + a);
        for (let b = nz - 2; b >= 0; b--) ring.push(b * nx);
        const low = new Int32Array(nx * nz).fill(-1);
        for (const top of ring) if (low[top] < 0) { const a = top % nx, b = (top - a) / nx; low[top] = put(i0 + a * step, j0 + b * step, 3); }
        const tris = (nx - 1) * (nz - 1) * 2 + (ring.length - 1) * 4;
        const idx = v > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3);
        let k = 0;
        for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) {
            const p = b * nx + a, q = p + 1, r = p + nx, s2 = r + 1;
            idx[k++] = p; idx[k++] = r; idx[k++] = q; idx[k++] = q; idx[k++] = r; idx[k++] = s2;
        }
        for (let m = 0; m < ring.length - 1; m++) {
            const A = ring[m], B = ring[m + 1], A2 = low[A], B2 = low[B];
            idx[k++] = A; idx[k++] = A2; idx[k++] = B; idx[k++] = B; idx[k++] = A2; idx[k++] = B2;
            idx[k++] = A; idx[k++] = B; idx[k++] = A2; idx[k++] = B; idx[k++] = B2; idx[k++] = A2;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
        g.setIndex(new THREE.BufferAttribute(idx.subarray(0, k), 1));
        g.computeBoundingSphere();
        return g;
    }

    // Show the chunks in range, the near ones in full detail. A detailed chunk that has
    // not been made yet shows its coarse mesh meanwhile; at most a few are made a frame,
    // all of them when the camera has jumped.
    // Only the chunks that have a mesh and those within reach of the camera are looked at
    // (a window of the chunk grid), not all 2,500 of the land every frame; and when the
    // camera has moved less than 4 m and nothing is waiting to be made, not even those.
    update(camPos, drawDistance) {
        const jumped = Math.hypot(camPos.x - this.lastX, camPos.z - this.lastZ) > 300;
        const moved = (camPos.x - this.seenX) ** 2 + (camPos.z - this.seenZ) ** 2;
        this.lastX = camPos.x; this.lastZ = camPos.z;
        const reach = Math.min(drawDistance + 200, REACH);
        if (!jumped && !this.pending && moved < 16 && reach === this.seenReach) return;
        this.seenX = camPos.x; this.seenZ = camPos.z; this.seenReach = reach;
        if (!this.grid) {
            // the chunks by their place in the grid (null: deep sea, none)
            this.gcx = Math.ceil((HM_NX - 1) / CHUNK); this.gcz = Math.ceil((HM_NZ - 1) / CHUNK);
            this.grid = new Array(this.gcx * this.gcz).fill(null);
            for (const c of this.chunks) this.grid[(c.j0 / CHUNK) * this.gcx + c.i0 / CHUNK] = c;
            this.live = [];
        }
        this.nb = jumped ? 1e9 : 1; this.fb = jumped ? 1e9 : 1; this.jumped = jumped;
        this.pending = false;
        const tick = ++this.tickN;
        // 1. the chunks that have a mesh: shown, hidden or dropped
        const live = this.live;
        for (let k = live.length - 1; k >= 0; k--) {
            const c = live[k];
            c.seen = tick;
            const d = Math.hypot(c.cx - camPos.x, c.cz - camPos.z);
            this.place(c, d, reach, edgeDist(c, camPos));
            if (!c.near && !c.far) { live[k] = live[live.length - 1]; live.pop(); c.isLive = false; }
        }
        // 2. the chunks within reach that have none yet
        const span = CHUNK * WORLD.cell;
        const ci0 = Math.max(0, Math.floor((camPos.x - reach - WORLD.x0) / span)), ci1 = Math.min(this.gcx - 1, Math.floor((camPos.x + reach - WORLD.x0) / span));
        const cj0 = Math.max(0, Math.floor((camPos.z - reach - WORLD.z0) / span)), cj1 = Math.min(this.gcz - 1, Math.floor((camPos.z + reach - WORLD.z0) / span));
        for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
            const c = this.grid[cj * this.gcx + ci];
            if (!c || c.seen === tick) continue;
            const d = Math.hypot(c.cx - camPos.x, c.cz - camPos.z);
            if (d >= reach) continue;
            this.place(c, d, reach, edgeDist(c, camPos));
            if ((c.near || c.far) && !c.isLive) { c.isLive = true; live.push(c); }
        }
    }

    // Round 20 (the window hidden for a while): the meshes of every chunk that is not within 700 m are dropped; update()
    // makes them again as they are wanted (the far ring's land shows meanwhile). Returns how many were dropped.
    release(camPos) {
        let n = 0;
        const live = this.live || [];
        for (let k = live.length - 1; k >= 0; k--) {
            const c = live[k];
            if (Math.hypot(c.cx - camPos.x, c.cz - camPos.z) < 700) continue;
            if (c.near) { this.drop(c, true); n++; }
            if (c.far) { this.drop(c, false); n++; }
            live[k] = live[live.length - 1]; live.pop(); c.isLive = false;
        }
        this.pending = true;
        return n;
    }

    // d: from the camera to the chunk's centre; e: to its nearest point. A chunk is detailed when its centre is within
    // 420 m or any of it within NEAR_EDGE: the coarse mesh (16 m) is up to 2 m off the ground on a hill or an
    // embankment, and the lamps and poles drawn out to 420 m stood in the air on it (test/floating.mjs).
    place(c, d, reach, e = d) {
        const vis = d < reach;
        const near = d < 420 || e < NEAR_EDGE;
        if (!vis) {
            if (c.near) { c.near.visible = false; if (d > 650) this.drop(c, true); }
            if (c.far) { c.far.visible = false; if (d > reach + 300) this.drop(c, false); }
            return;
        }
        // (a mesh a frame, near ones first: on a slow processor one near and four coarse
        // meshes in one frame were 18 to 26 ms; a chunk with no mesh at all still gets its
        // coarse one at once, or a hole would show)
        if (near && !c.near) { if (this.nb-- > 0 && this.fb > 0) { this.mesh(c, true); if (!this.jumped) this.fb = 0; } else this.pending = true; }
        const showNear = near && !!c.near;
        if (!showNear && !c.far) { if (this.fb-- > 0 || !c.near) this.mesh(c, false); else this.pending = true; }
        if (c.near) { c.near.visible = showNear; if (!near && d > 650) this.drop(c, true); }
        if (c.far) c.far.visible = !showNear;
    }
}
