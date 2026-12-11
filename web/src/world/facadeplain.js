// Round 16 (graphics load): baked facade tiles, the plain facade, and what far buildings read.
//
// The buildings are one instanced mesh of boxes whose walls are worked out per pixel by a long
// shader (world/pbr/facade.js with the photographic textures, world/buildings.js without):
// windows fitted to the bays, glass that mirrors the sky, a lit room behind every pane, shop
// fronts, roof plant. On a weak graphics chip that shader was about 40 % of the Mini picture.
//
// bakeFacadeTiles(): once, behind the loading screen, that same shader draws a small square
// of every style's wall (two windows across, two storeys up, from the middle of a big blank
// wall so that no corner, plinth or cornice is in it, and the square repeats), each style's
// two wall finishes, two roofs (felt and metal sheet) and four shop fronts. The squares are
// read back into one texture array (128 x 128 pixels a square, 62 squares: 5.3 MB with its
// smaller copies). What is stored: the wall's colour after the shader's own shading of
// reveals and sills (rgb, square-rooted for 8 bits) and how much of a mirror the pixel is
// (alpha: the glass).
//
// plainFacadeMaterial(): the Mini edition's facade, and Low / Very low in Light and Full
// (OWNER, round 16). One look into the array per pixel (two on a shop's ground floor: none
// more), the baked street light of world/bakelight.js, lit windows at night from a hash per
// pane, and ONE light: the sun (or moon) as a plain diffuse term, plus the sky and ground
// colours of the hemisphere light. No reflection, no room behind the glass, no shadow map
// lookups (Low has none anyway): glass shows the sky's colour, as paint would.
//
// FAR_GLSL (world/pbr/facade.js, Full and Light, Medium and above): the far buildings read the
// same squares instead of working out their walls ("impostors"): beyond IMPOSTOR.near metres a
// growing share of the pixels, by a fixed dither, takes the baked square; beyond IMPOSTOR.far
// all of them. The lighting after that is the full one (the glass still reflects the sky).

import { SHOPWIN_GLSL } from './shopwin.js';     // (round 28: what a shop window shows)
import { LIT_K } from './nightlit.js';
import * as THREE from 'three';
import { FAC, FAC_INFO, FAC_LAYERS, SHOP_H } from './styles.js';
import { BAKE, BAKE_VERT_DECL, BAKE_VERT, BAKE_GLSL, bakeUniforms } from './bakelight.js';
import { FADE } from './pbr/inject.js';
import { unitBox } from './buildings.js';

export const TILE_BAYS = 2, TILE_FLOORS = 2;
// the array's layers: two finishes per style, then the two roofs, then the shop fronts
export const L_ROOF_FELT = FAC_LAYERS * 2, L_ROOF_METAL = FAC_LAYERS * 2 + 1, L_SHOP = FAC_LAYERS * 2 + 2, N_SHOPS = 4;
export const TILE_LAYERS = L_SHOP + N_SHOPS;
const ROOF_TILE = 14;           // metres a roof square covers (two of the roof plant's 7 m cells)
const SHOP_W = 9;               // metres a shop front square covers (the facade's own shop bay)
// (round 28) how much of a shop's room the plain facade works out (world/shopwin.js q): 1 everything
export const SHOPQ = { plain: 1 };
const BAKE_SEEDS = [0.137, 0.611];   // seeds that pick a style's first and second finish (fract(seed * 5.31) below / above 0.5)
const ROOF_SEED = 0.137;

// What the far buildings and the plain facade read (one shared object: the texture is set once it is baked).
export const TILES = { tex: { value: null }, size: 0, bytes: 0, ms: 0, layers: TILE_LAYERS };
// Where far buildings switch to the baked squares (metres from the camera): x near (the dither starts), y far (all baked).
// world/city.js sets it by quality; 1e6 is never.
export const IMPOSTOR = { value: new THREE.Vector2(1e6, 1e6 + 1) };

// per style: bay width, storey height, metal roof (1) or felt (0), corrugated walls (shed, hangar)
export function styleInfo(styleTable) {
    const out = [];
    for (let i = 0; i < FAC_LAYERS; i++) {
        const f = FAC_INFO[i], s = styleTable && styleTable[i];
        const type = s ? s.type : 0;
        out.push(new THREE.Vector4(f.bayW, f.floorH, type > 1.5 && type < 3.5 ? 1 : 0, s && s.flags ? s.flags : 0));
    }
    return out;
}

// The GLSL both readers share: which square and where in it, for a wall pixel or a roof pixel.
// Needs vFac, vFace, vFaceId, vBox, uPI[], uTiles. Returns rgb (linear colour) and a (glass 0..1).
export const TILE_GLSL = /* glsl */`
    uniform highp sampler2DArray uTiles; uniform vec4 uPI[${FAC_LAYERS}]; uniform vec3 uTPal[8];
    // integer hash: the same answer for every pixel of a window
    float nhTh(vec3 p) {
        uvec3 q = uvec3(ivec3(floor(p + 0.5)) + 4096);
        uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u;
        h = (h ^ (h >> 16u)) * 2246822519u;
        h ^= h >> 13u;
        return float(h & 0xffffffu) / 16777216.0;
    }
    // out: cell (window id: bay, storey; -1 on a roof), isShop
    vec4 nhTile(out vec2 cell, out float isShop, out float roofK) {
        int st = int(vBox.x + 0.5);
        float seed = vBox.y, flags = vBox.z;
        vec4 pi = uPI[st];
        cell = vec2(-1.0); isShop = 0.0; roofK = 0.0;
        vec3 tc; vec2 g;
        if (vFac.z > 0.5) {
            float layer = pi.z > 0.5 ? ${L_ROOF_METAL}.0 : ${L_ROOF_FELT}.0;
            tc = vec3(vFac.xy / ${ROOF_TILE}.0 + seed * 7.0, layer); g = vec2(1.0 / ${ROOF_TILE}.0);
            roofK = pi.z > 0.5 ? 1.0 : (0.8 + 0.5 * fract(seed * 5.7)) / (0.8 + 0.5 * fract(${ROOF_SEED} * 5.7));
        } else {
            float W = max(vFace.x, 0.5), Hh = max(vFace.y, 0.5), x = vFac.x, y = vFac.y;
            bool shop = mod(flags, 2.0) > 0.5;
            if (shop && y < ${SHOP_H.toFixed(2)}) {
                float nS = max(1.0, floor(W / ${SHOP_W}.0 + 0.5));
                float u = x / W * nS;
                float k = mod(floor(seed * 37.0 + floor(u) + vFaceId), ${N_SHOPS}.0);
                tc = vec3(u, y / ${SHOP_H.toFixed(2)}, ${L_SHOP}.0 + k); g = vec2(nS / W, 1.0 / ${SHOP_H.toFixed(2)});
                isShop = 1.0; cell = vec2(floor(u), -7.0);
            } else {
                float y0 = shop ? ${SHOP_H.toFixed(2)} : 0.0;
                float hgt = max(Hh - y0, 0.5);
                vec2 n = vec2(max(1.0, floor(W / pi.x + 0.5)), max(1.0, floor(hgt / pi.y + 0.5)));
                vec2 cc = vec2(x, y - y0) * n / vec2(W, hgt);
                cell = floor(cc);
                float fin = fract(seed * 5.31) > 0.5 ? 1.0 : 0.0;
                tc = vec3(cc / vec2(${TILE_BAYS}.0, ${TILE_FLOORS}.0), float(st) * 2.0 + fin); g = n / vec2(W, hgt) / vec2(${TILE_BAYS}.0, ${TILE_FLOORS}.0);
            }
        }
        vec2 dx = dFdx(vFac.xy) * g, dy = dFdy(vFac.xy) * g;
        vec4 t = textureGrad(uTiles, tc, dx, dy);
        vec3 c = t.rgb * t.rgb;
        // the building's own colour from the palette (baked white), on the wall and not on the glass
        if (vFac.z < 0.5 && isShop < 0.5 && mod(floor(pi.w / 2.0), 2.0) > 0.5) c *= mix(uTPal[int(fract(seed * 13.37) * 7.99)], vec3(1.0), smoothstep(0.3, 0.6, t.a));
        return vec4(c, t.a);
    }
    // a lit pane at night: warm or cool, a share of them by the hour (uLit), more in tall blocks
    vec3 nhPane(vec2 cell, float isShop, float glass, float lit, float night) {
        if (night < 0.01 || cell.x < 0.0 || glass < 0.3) return vec3(0.0);
        float flags = vBox.z;
        float h = nhTh(vec3(cell, floor(vBox.y * 9973.0) + vFaceId * 17.0));
        float industrial = step(1.5, mod(flags, 4.0));
        float share = isShop > 0.5 ? 0.7 : lit * (1.0 - 0.75 * industrial) * mix(uLitK.x, uLitK.y, smoothstep(5.0, 30.0, vFace.y));
        share = max(share, step(15.5, mod(flags, 32.0)) * uLitK.z);
        vec3 wc = mix(vec3(1.0, 0.7, 0.38), vec3(0.75, 0.84, 1.0), step(0.75, fract(h * 13.7)));
        wc = mix(wc, vec3(1.0, 0.82, 0.55), isShop);
        float b = (0.3 + 0.6 * fract(h * 7.31)) * (isShop > 0.5 ? 0.6 : 0.8);
        return wc * step(h, share) * night * smoothstep(0.3, 0.6, glass) * b * 1.1;
    }
    ${SHOPWIN_GLSL}`;

// ------------------------------------------------------------------ the bake
// makeSource(): a NEW material of the full facade made for baking (its shader writes the colour
// and the glass out instead of lighting them; see world/pbr/facade.js and world/buildings.js, opts.bake).
// size: pixels a square (128). Returns the texture (also in TILES.tex.value).
export function bakeFacadeTiles(renderer, makeSource, styleTable, size = 128) {
    const t0 = performance.now();
    const mat = makeSource();
    const geo = unitBox();
    const mesh = new THREE.InstancedMesh(geo, mat, 1);
    const aBox = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), aTint = new THREE.InstancedBufferAttribute(new Float32Array([1]), 1);
    geo.setAttribute('aBox', aBox); geo.setAttribute('aTint', aTint);
    geo.setAttribute('aBake', new THREE.InstancedBufferAttribute(new Float32Array([31 << 6, 31 << 6, 31 << 6, 31 << 6]), 4));
    geo.setAttribute('aBakeB', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const data = new Uint8Array(size * size * 4 * TILE_LAYERS);
    const prev = { target: renderer.getRenderTarget(), auto: renderer.autoClear, bk: BAKE.uBkOn.value, fade: FADE.value, tone: renderer.toneMapping };
    const clear = new THREE.Color(); renderer.getClearColor(clear); const clearA = renderer.getClearAlpha();
    renderer.autoClear = true;
    renderer.setClearColor(0x808080, 1);
    BAKE.uBkOn.value = 0;                  // (no street light in the squares: the readers add the building's own)
    FADE.value = [1e6, 1e6 + 1];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    const setBox = (style, seed, flags, W, H, D) => {
        aBox.array.set([style, seed, flags, 0]); aBox.needsUpdate = true;
        mesh.setMatrixAt(0, m4.compose(pos.set(0, 0, 0), q.identity(), scl.set(W, H, D))); mesh.instanceMatrix.needsUpdate = true;
    };
    // wall: the camera looks at the +z face (the shader's face 2: x grows along +x, from -W/2)
    const wall = (x0, x1, y0, y1, W, D) => {
        cam.left = x0 - W / 2; cam.right = x1 - W / 2; cam.bottom = y0; cam.top = y1;
        cam.position.set(0, 0, D / 2 + 30); cam.up.set(0, 1, 0); cam.lookAt(0, 0, -1e3); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    };
    const grab = (layer) => {
        renderer.setRenderTarget(rt);
        renderer.render(scene, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, data.subarray(layer * size * size * 4, (layer + 1) * size * size * 4));
    };
    try {
        for (let st = 0; st < FAC_LAYERS; st++) {
            const f = FAC_INFO[st];
            const nb = 8, nf = 10, W = nb * f.bayW, H = nf * f.floorH;
            for (let fin = 0; fin < 2; fin++) {
                setBox(st, BAKE_SEEDS[fin], 0, W, H, 20);
                wall(3 * f.bayW, (3 + TILE_BAYS) * f.bayW, 4 * f.floorH, (4 + TILE_FLOORS) * f.floorH, W, 20);
                grab(st * 2 + fin);
            }
        }
        // roofs: the camera looks down on the top face (vFac.xy = local x, z in metres from the middle)
        const roof = (style, layer) => {
            setBox(style, ROOF_SEED, 0, 48, 12, 48);
            cam.left = -ROOF_TILE / 2; cam.right = ROOF_TILE / 2; cam.bottom = -ROOF_TILE / 2; cam.top = ROOF_TILE / 2;
            cam.position.set(0, 60, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
            grab(layer);
        };
        roof(FAC.CONCRETE, L_ROOF_FELT);
        roof(FAC.METAL_SHED, L_ROOF_METAL);
        // shop fronts: the middle one of three, on four styles
        const shops = [FAC.CONCRETE, FAC.OFFICE, FAC.BRICK_RED, FAC.STUCCO];
        for (let k = 0; k < N_SHOPS; k++) {
            const f = FAC_INFO[shops[k]];
            const W = 3 * SHOP_W, H = SHOP_H + 3 * f.floorH;
            setBox(shops[k], 0.21 + k * 0.173, 1, W, H, 20);
            wall(SHOP_W, 2 * SHOP_W, 0, SHOP_H, W, 20);
            grab(L_SHOP + k);
        }
    } finally {
        renderer.setRenderTarget(prev.target);
        renderer.autoClear = prev.auto;
        renderer.setClearColor(clear, clearA);
        BAKE.uBkOn.value = prev.bk;
        FADE.value = prev.fade;
        rt.dispose(); geo.dispose(); mat.dispose();
    }
    const tex = new THREE.DataArrayTexture(data, size, size, TILE_LAYERS);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    TILES.tex.value = tex;
    TILES.size = size;
    TILES.bytes = Math.round(size * size * 4 * TILE_LAYERS * 4 / 3);
    TILES.ms = performance.now() - t0;
    return tex;
}

// ------------------------------------------------------------------ the plain facade
// One light: the first directional light is the sun or the moon (render/csm.js keeps it first); the hemisphere's
// sky and ground colours are the light from everywhere else. Nothing else is looped over.
const ONE_LIGHT = /* glsl */`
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
        // glass: the sky's colour, as a painted window shows it (no reflection is looked up)
        nhSkyC = hemisphereLights[ 0 ].skyColor;
    #endif
    reflectedLight.indirectDiffuse += nhGlass * nhSkyC * ( nhAlb + 0.2 ) * 0.8;
`;

export function plainFacadeMaterial(styleTable, night, pal) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.name = 'facade (plain)';
    mat.userData.uNight = night ? night.uNight : { value: 0 };
    mat.userData.uLit = night ? night.uLit : { value: 0.5 };
    mat.userData.styleTable = styleTable;
    mat.userData.plain = true;
    const uPI = { value: styleInfo(styleTable) }, uTPal = { value: pal || new Array(8).fill(0).map(() => new THREE.Vector3(1, 1, 1)) };
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, bakeUniforms(), { uTiles: TILES.tex, uPI, uTPal, uNight: mat.userData.uNight, uLit: mat.userData.uLit, uLitK: LIT_K, uFade: FADE });
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aBox; attribute float aTint;
                varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId; varying vec3 vPW;
                flat varying vec3 vSwT; flat varying vec3 vSwN;
                ${BAKE_VERT_DECL}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                    vec3 lp = position;
                    float bury = aBox.w;
                    if (normal.y > 0.5) { vFac = vec3(lp.x * sc.x, lp.z * sc.z, 1.0); vFace = sc.xz; vFaceId = 4.0; }
                    else if (abs(normal.x) > 0.5) { vFac = vec3((lp.z * normal.x + 0.5) * sc.z, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.z, sc.y - bury); vFaceId = normal.x > 0.0 ? 1.0 : 3.0; }
                    else { vFac = vec3((-lp.x * normal.z + 0.5) * sc.x, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.x, sc.y - bury); vFaceId = normal.z > 0.0 ? 2.0 : 0.0; }
                    vBox = aBox; vTint = aTint;
                    vPW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
                    // (round 28) the wall's own axes in the world, for the shop windows' rooms (world/shopwin.js)
                    mat3 swM = mat3(modelMatrix * instanceMatrix);
                    vSwT = normalize(swM * (normal.y > 0.5 ? vec3(1.0, 0.0, 0.0) : abs(normal.x) > 0.5 ? vec3(0.0, 0.0, normal.x) : vec3(-normal.z, 0.0, 0.0)));
                    vSwN = normalize(swM * normal);
                }
                ${BAKE_VERT}`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uNight; uniform float uLit; uniform vec3 uLitK; uniform vec2 uFade;
                #define NH_SHOPQ ${SHOPQ.plain.toFixed(1)}
                varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId; varying vec3 vPW;
                flat varying vec3 vSwT; flat varying vec3 vSwN;
                float nhGlass = 0.0; float nhGlassD = 0.0; float nhAO = 1.0; vec3 nhEmis = vec3(0.0); vec3 nhSkyC = vec3(0.0);
                ${BAKE_GLSL}
                ${TILE_GLSL}`)
            .replace('#include <map_fragment>', `
                {
                    float fadeK = 1.0 - smoothstep(uFade.x, uFade.y, distance(cameraPosition.xz, vPW.xz));
                    if (fadeK < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= fadeK) discard;
                    vec2 cell; float isShop, roofK;
                    vec4 t = nhTile(cell, isShop, roofK);
                    float glass = smoothstep(0.3, 0.6, t.a) * (vFac.z > 0.5 ? 0.0 : 1.0);
                    vec3 tint = vec3(vTint, vTint * 0.985 + 0.015, vTint * 0.97 + 0.03);
                    vec3 col = t.rgb * mix(tint, vec3(1.0), glass) * (vFac.z > 0.5 ? roofK : 1.0);
                    diffuseColor.rgb *= col;
                    nhGlass = glass * (isShop > 0.5 ? 0.35 : 0.85); nhGlassD = isShop > 0.5 ? glass : nhGlass;
                    vec4 bk = vFac.z > 0.5 ? vec4(1.0, 0.0, 0.0, 0.0) : nhBake(vFac.x, vFac.y, max(vFace.x, 0.5), max(vFace.y, 0.5), diffuseColor.rgb, int(vBox.x + 0.5), abs(vFaceId - (floor(vBox.z / 4.0) - 1.0)) < 0.5, vBox.y);
                    nhAO = bk.x;
                    nhEmis = bk.yzw * (1.0 - glass * 0.8);
                    if (isShop > 0.5) {
                        // (round 28) a real shop behind the glass (world/shopwin.js), instead of one flat colour
                        if (glass > 0.02) {
                            float W = max(vFace.x, 0.5), nS = max(1.0, floor(W / ${SHOP_W}.0 + 0.5)), u = vFac.x / W * nS, bw = W / nS;
                            vec3 V = normalize(vPW - cameraPosition);
                            vec3 vv = vec3(dot(V, vSwT), V.y, -dot(V, vSwN));
                            float hb = nhTh(vec3(floor(u), -7.0, floor(vBox.y * 9973.0) + vFaceId * 17.0));
                            nhEmis += nhShopWin(vec2((fract(u) - 0.5) * bw, vFac.y), vv, bw, hb, uNight, NH_SHOPQ) * glass * mix(0.15, 0.42, uNight);
                        }
                    } else nhEmis += nhPane(cell, isShop, t.a, uLit, uNight);
                }`)
            .replace('#include <lights_fragment_begin>', `
                // (the glass mirrors little light diffusely: what it shows is the sky, added below)
                vec3 nhAlb = material.diffuseColor;
                material.diffuseColor *= 1.0 - nhGlassD;
                ${ONE_LIGHT}`)
            .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= nhAO;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += nhEmis;');
    };
    mat.customProgramCacheKey = () => 'nh-facade-plain';
    return mat;
}

// The far buildings' code for world/pbr/facade.js: true when this pixel takes the baked square
// (and has set the facade's outputs). In the bake itself it is compiled out (NH_BAKE).
export const FAR_GLSL = /* glsl */`
    uniform vec2 uImp;
    bool nhFarFacade(inout vec4 dcol) {
        #ifdef NH_BAKE
            return false;
        #else
            float d = distance(cameraPosition, vPW);
            if (d < uImp.x) return false;
            float k = smoothstep(uImp.x, uImp.y, d);
            if (k < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.00583715, 0.06711056)))) >= k) return false;
            vec2 cell; float isShop, roofK;
            vec4 t = nhTile(cell, isShop, roofK);
            float glass = vFac.z > 0.5 ? 0.0 : t.a;
            vec3 tint = vec3(vTint, vTint * 0.985 + 0.015, vTint * 0.97 + 0.03);
            dcol.rgb *= t.rgb * mix(tint, vec3(1.0), smoothstep(0.3, 0.6, glass)) * (vFac.z > 0.5 ? roofK : 1.0);
            pbrMetal = vFac.z > 0.5 ? t.a : glass;
            pbrRough = mix(0.85, 0.08, smoothstep(0.3, 0.6, glass));
            pbrN = normalize(vNW);
            vec4 bk = vFac.z > 0.5 ? vec4(1.0, 0.0, 0.0, 0.0) : nhBake(vFac.x, vFac.y, max(vFace.x, 0.5), max(vFace.y, 0.5), dcol.rgb, int(vBox.x + 0.5), abs(vFaceId - (floor(vBox.z / 4.0) - 1.0)) < 0.5, vBox.y);
            pbrAO = bk.x;
            pbrEmis = bk.yzw * (1.0 - glass * 0.8) + nhPane(cell, isShop, glass, uLit, uNight);
            return true;
        #endif
    }`;
