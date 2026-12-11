// Building facades from real wall materials. The buildings stay the one instanced mesh
// of world/buildings.js (a box per building with its style, seed and flags); this is
// its material when the photographic textures are there. Nothing is painted on a
// canvas: per pixel the shader works out, from the size of the wall,
//   - the wall itself (brick, plaster, concrete, corrugated metal, timber) with the
//     texture set its style names, tinted, weathered and stained,
//   - whole windows fitted to the bays and storeys: an opening set back into the wall
//     (the reveal is seen at an angle), stone lintel and sill, frame and glazing bars,
//   - glass that mirrors the sky, with a room behind it (interior mapping: floor,
//     ceiling, walls, blinds) that is dim by day and lit in the evening,
//   - shop fronts on the ground floor of busy streets: fascia, awning, pilasters,
//     stall riser, door, shop window with lit shelves behind,
//   - roller doors and roof lights on sheds, sliding doors on hangars,
//   - flat roofs of roofing felt and chippings with a coping round the edge.
// Materials are chosen by facade style (a surface type), not by where a building is.

import { LIT_K } from '../nightlit.js';
import * as THREE from 'three';
import { FAC, FAC_INFO, FAC_LAYERS, SHOP_H } from '../styles.js';
import { pbrInject, surfUniforms, surfDefines, lay, hasR10 } from './inject.js';
import { detailUniforms, DETAIL_GLSL } from './detail.js';     // (round 9: near detail)
import { SURFQ } from './surfq.js';     // (round 19: wall weathering by level)
import { PBR_UNIFORMS } from '../../render/pbr.glsl.js';     // (round 19: the rain on the walls)
import { grayTint } from './roadmat.js';
import { BAKE_VERT_DECL, BAKE_VERT, BAKE_GLSL, bakeUniforms } from '../bakelight.js';     // (round 12: baked building light)
import { TILES, IMPOSTOR, TILE_GLSL, FAR_GLSL, styleInfo } from '../facadeplain.js';     // (round 16: far buildings from baked squares)

// opts.bake (round 16): a material for world/facadeplain.js bakeFacadeTiles: its shader writes the wall's colour and
// glass out (unlit) and never takes the far squares itself.
export function pbrFacadeMaterial(P, opts = {}) {
    const L = P.surf.L;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.0 });
    mat.userData.uNight = { value: 0 };
    mat.userData.uLit = { value: 0.5 };
    // how much wall detail is worked out per pixel: 0 as before (the frame floor's setting), 1 Very low, 2 Low, 3 Medium and High
    // (city.js setQuality; a uniform, so the same program serves every level and nothing is compiled when it changes)
    mat.userData.uDetail = { value: 2 };
    const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
    // type: 0 windows in a wall (none when the window is given no width), 1 curtain wall, 2 shed,
    // 3 hangar, 4 factory windows, 5 barn
    // flags: 1 stone lintel and sill, 2 colour from the palette, 4 balcony rail, 8 shutters
    const S = [];
    const style = (id, o) => { S[id] = o; };
    // (round 10, the full build: a second wall material for more styles, from the new sets; the standard build keeps its own)
    const X = (name, fb) => L[name] ?? fb;
    const one = new THREE.Vector3(1, 1, 1);
    style(FAC.GLASS_BLUE, { set: L.metal, type: 1, wall: grayTint(0x9aa4ad), frame: 0xc8d0d8, glass: [0.16, 0.3, 0.46], metal: 0.9 });
    style(FAC.GLASS_TEAL, { set: L.metal, type: 1, wall: grayTint(0x8fa3a0), frame: 0xb8c4c2, glass: [0.12, 0.36, 0.36], metal: 0.9 });
    style(FAC.DARK_GOLD, { set: L.metal, type: 1, wall: grayTint(0x3a332a), frame: 0xa07a3c, glass: [0.3, 0.22, 0.12], metal: 0.92 });
    style(FAC.OFFICE, { set: L.concrete, alt: L.cladding, type: 0, wall: grayTint(0xc4beb2), frame: 0x55595e, win: [1.22, 1.0, 0.85, 0.06], glass: [0.2, 0.27, 0.34], metal: 0.75 });
    style(FAC.CONCRETE, { set: L.concrete, alt: X('concreteBlock', L.concrete), type: 0, wall: grayTint(0xa8a6a0), frame: 0x3c4046, win: [0.9, 0.72, 1.0, 0.06], glass: [0.2, 0.25, 0.3], metal: 0.65 });
    style(FAC.BRICK_RED, { set: L.brick, alt: L.brickOld, type: 0, wall: one, frame: 0xf2efe6, win: [0.72, 1.0, 0.8, 0.07], glass: [0.2, 0.25, 0.3], metal: 0.6, flags: 1 });
    style(FAC.BRICK_BROWN, { set: L.brickBrown, alt: L.brickYellow, type: 0, wall: one, frame: 0xe8e2d2, win: [0.78, 1.05, 0.8, 0.07], glass: [0.2, 0.25, 0.3], metal: 0.6, flags: 1 });
    style(FAC.STUCCO, { set: L.plaster, alt: X('stuccoRough', L.stucco), type: 0, wall: grayTint(0xe2d4ba), frame: 0xffffff, win: [0.7, 0.88, 0.85, 0.06], glass: [0.2, 0.25, 0.3], metal: 0.55, flags: 2 + 8 });
    style(FAC.HOTEL, { set: L.stucco, alt: X('plasterYellow', L.plaster), type: 0, wall: grayTint(0xeed6ce), frame: 0xf8f4ee, win: [1.4, 1.2, 0.12, 0.06], glass: [0.16, 0.28, 0.4], metal: 0.7, flags: 2 + 4 });
    style(FAC.METAL_SHED, { set: L.corrugated, alt: X('corrugatedRust', L.corrugated), type: 2, wall: grayTint(0x7c8a92), frame: 0x5d646a, glass: [0.5, 0.56, 0.54], metal: 0.2 });
    style(FAC.FACTORY, { set: L.brickOld, alt: X('brickFactory', L.brickYellow), type: 4, wall: one, frame: 0x34383a, win: [1.75, 1.55, 1.1, 0.07], glass: [0.26, 0.3, 0.3], metal: 0.45, flags: 1 });
    style(FAC.HOUSE, { set: L.siding, alt: X('brickWhite', L.brickPainted), type: 0, wall: grayTint(0xece8de), frame: 0xffffff, win: [0.66, 0.74, 0.9, 0.06], glass: [0.2, 0.25, 0.3], metal: 0.55, flags: 2 });
    style(FAC.MODERN, { set: L.plaster, alt: L.cladding, type: 0, wall: grayTint(0xeaecec), frame: 0x2c3036, win: [1.42, 0.9, 0.7, 0.05], glass: [0.14, 0.22, 0.3], metal: 0.8 });
    style(FAC.HANGAR, { set: L.corrugated, alt: X('roofMetal', L.corrugated), type: 3, wall: grayTint(0x969ea2), frame: 0x6c757b, glass: [0.3, 0.36, 0.4], metal: 0.5 });
    style(FAC.WOOD, { set: L.wood, alt: X('sidingWeathered', L.wood), type: 0, wall: grayTint(0x8e6240), frame: 0x4a3222, win: [0.62, 0.6, 1.0, 0.07], glass: [0.2, 0.24, 0.26], metal: 0.5 });
    // Art Deco: smooth render in the palette's pastels, wide ribbon windows with white frames
    style(FAC.DECO, { set: L.plaster, alt: X('renderPainted', L.stucco), type: 0, wall: grayTint(0xf0d8d8), frame: 0xffffff, win: [1.25, 0.62, 0.9, 0.05], glass: [0.14, 0.3, 0.38], metal: 0.7, flags: 2 });
    // the counties: weatherboard and brick houses, barns, silos, strip malls, petrol stations, farm sheds
    style(FAC.RANCH, { set: L.siding, alt: X('sidingWeathered', L.siding), type: 0, wall: grayTint(0xe6e0d2), frame: 0xffffff, win: [0.75, 0.62, 0.95, 0.06], glass: [0.2, 0.25, 0.3], metal: 0.55, flags: 2 + 8 });
    style(FAC.HOUSE_BRICK, { set: L.brickBrown, alt: L.brick, type: 0, wall: one, frame: 0xf2efe6, win: [0.75, 0.62, 0.95, 0.06], glass: [0.2, 0.25, 0.3], metal: 0.55, flags: 1 + 8 });
    style(FAC.BARN, { set: L.wood, type: 5, wall: grayTint(0x8a2f25), frame: 0xf0ece2, glass: [0.3, 0.3, 0.28], metal: 0.0 });
    style(FAC.SILO, { set: L.corrugated, type: 0, wall: grayTint(0xc4c8c6), frame: 0x8a8f96, win: [0, 0, 1, 0.05], glass: [0.3, 0.3, 0.3], metal: 0.3 });
    style(FAC.STRIP_MALL, { set: L.plaster, alt: X('plasterCracked', L.stucco), type: 0, wall: grayTint(0xe2d6bc), frame: 0x55595e, win: [0, 0, 1, 0.05], glass: [0.2, 0.26, 0.32], metal: 0.6, flags: 2 });
    style(FAC.PETROL, { set: L.cladding, alt: X('metalPlate', L.cladding), type: 0, wall: grayTint(0xf0f0ee), frame: 0x2c3036, win: [0, 0, 1, 0.05], glass: [0.14, 0.22, 0.3], metal: 0.8 });
    style(FAC.FARM_SHED, { set: L.corrugated, alt: X('corrugatedRust', L.corrugated), type: 2, wall: grayTint(0x8a9a86), frame: 0x6a705e, glass: [0.5, 0.56, 0.54], metal: 0.2 });
    mat.userData.styleTable = S;       // world/interiors/layout.js cuts its openings by these numbers
    const fa = [], fb = [], fc = [], fd = [], fe = [];
    for (let i = 0; i < FAC_LAYERS; i++) {
        const s = S[i] || S[FAC.CONCRETE], inf = FAC_INFO[i];
        fa.push(new THREE.Vector4(s.set, s.type, s.alt ?? s.set, s.flags || 0));
        fb.push(new THREE.Vector4(...(s.win || [1, 1, 0.8, 0.05])));
        fc.push(new THREE.Vector4(s.wall.x, s.wall.y, s.wall.z, s.metal));
        fd.push(new THREE.Vector4(...lin(s.frame), inf.bayW));
        fe.push(new THREE.Vector4(...s.glass, inf.floorH));
    }
    // colours for rendered and weatherboarded houses (as tints of a mid-grey texture)
    // (a coastal city: sand and cream, and the pastels of its beach fronts)
    const pal = [0xe2d4ba, 0xf2c4c0, 0xe8dccb, 0xbfe3d0, 0xf6dfa4, 0xbcd9ee, 0xf0e6d0, 0xf4c9a4].map((h) => grayTint(h));
    mat.userData.pal = pal;
    return pbrInject(mat, {
        lighting: {},       // the game's own lighting chunk (render/pbr.glsl.js)
        key: opts.bake ? 'facade-bake' : 'facade',
        defines: { ...(opts.bake ? { NH_BAKE: true } : {}), ...surfDefines(P), L_ROOF: L.roofing, L_CONC: L.concrete, L_CORR: L.corrugated, L_RUST: L.rust, SHOP_H: SHOP_H.toFixed(2), ...(hasR10(P) ? { R10: true, L_PLINTH: lay(P, 'coralStone', 'concrete') } : {}) },
        uniforms: {
            ...surfUniforms(P), ...detailUniforms(), uFA: { value: fa }, uFB: { value: fb }, uFC: { value: fc }, uFD: { value: fd }, uFE: { value: fe }, uPal: { value: pal },
            uNight: mat.userData.uNight, uLit: mat.userData.uLit, uLitK: LIT_K, uDetail: mat.userData.uDetail, uWallAge: SURFQ.uniforms.uWallAge, uWx: PBR_UNIFORMS.nhWeather,
            ...bakeUniforms(),
            uTiles: TILES.tex, uPI: { value: styleInfo(S) }, uImp: IMPOSTOR, uTPal: { value: pal },
        },
        patch: opts.bake ? (sh) => {
            // (the bake: the colour the walls work out, shaded by their own reveals and sills, and how much of a mirror they are)
            // (the palette's colour is left out of the squares: the readers put each building's own back, facadeplain.js)
            sh.fragmentShader = sh.fragmentShader.replace('tint = uPal[int(fract(seed * 13.37) * 7.99)];', 'tint = vec3(1.0);');
            sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb * mix(pbrAO, 1.0, pbrMetal), 0.0, 1.0)), clamp(pbrMetal, 0.0, 1.0));');
        } : undefined,
        vertDecl: /* glsl */`
            attribute vec4 aBox; attribute float aTint;
            varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId;
            ${BAKE_VERT_DECL}`,
        vertCode: /* glsl */`
            vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vec3 lp = position;
            float bury = aBox.w;
            if (normal.y > 0.5) { vFac = vec3(lp.x * sc.x, lp.z * sc.z, 1.0); vFace = sc.xz; vFaceId = 4.0; }
            else if (abs(normal.x) > 0.5) { vFac = vec3((lp.z * normal.x + 0.5) * sc.z, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.z, sc.y - bury); vFaceId = normal.x > 0.0 ? 1.0 : 3.0; }
            else { vFac = vec3((-lp.x * normal.z + 0.5) * sc.x, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.x, sc.y - bury); vFaceId = normal.z > 0.0 ? 2.0 : 0.0; }
            vBox = aBox; vTint = aTint;
            ${BAKE_VERT}`,
        fragDecl: /* glsl */`
            uniform vec4 uFA[${FAC_LAYERS}]; uniform vec4 uFB[${FAC_LAYERS}]; uniform vec4 uFC[${FAC_LAYERS}]; uniform vec4 uFD[${FAC_LAYERS}]; uniform vec4 uFE[${FAC_LAYERS}];
            uniform vec3 uPal[8]; uniform float uNight; uniform float uLit; uniform vec3 uLitK; uniform float uDetail; uniform vec4 uWallAge; uniform vec4 uWx;
            ${DETAIL_GLSL}
            ${BAKE_GLSL}
            varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId;
            // integer hash: the same answer for every pixel of a window
            float hh1(vec3 p) {
                uvec3 q = uvec3(ivec3(floor(p + 0.5)) + 4096);
                uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u;
                h = (h ^ (h >> 16u)) * 2246822519u;
                h ^= h >> 13u;
                return float(h & 0xffffffu) / 16777216.0;
            }
            vec3 fCol; float fRough; float fMetal; float fAO; vec3 fEmis; vec3 fNt;
            // The room behind a pane. o: where the ray enters, metres from the middle of
            // the room's front; d: its direction (z into the building); box: half width,
            // half height, depth. shop > 0.5 puts shelves on the back wall.
            void room(vec3 o, vec3 d, vec3 box, vec3 id, float lit, float shop, vec3 tintG, float glassMetal) {
                d.xy += vec2(1e-4);
                d.z = max(d.z, 0.06);
                vec3 tb = (vec3(sign(d.x) * box.x, sign(d.y) * box.y, box.z) - o) / d;
                float t = min(tb.x, min(tb.y, tb.z));
                vec3 hp = o + d * t;
                float h = hh1(id);
                vec3 wallC = mix(vec3(0.75, 0.7, 0.62), vec3(0.6, 0.66, 0.7), fract(h * 7.7));
                vec3 rc;
                float bright = 1.0;
                if (t == tb.z) {
                    rc = wallC * 0.9;
                    if (shop > 0.5) {
                        // shelves of goods
                        vec2 g = vec2(hp.x / 0.55, (hp.y + box.y) / 0.42);
                        float hs = hh1(vec3(floor(g), id.x + 3.0));
                        rc = mix(vec3(0.25 + 0.5 * hs, 0.18 + 0.5 * fract(hs * 5.3), 0.15 + 0.45 * fract(hs * 11.1)) * (0.5 + 0.5 * fract(g.y)), vec3(0.08), step(0.88, fract(g.y)) + step(hp.y, -box.y + 0.3));
                    } else {
                        // a door or a picture
                        float dx = hp.x - (h - 0.5) * box.x;
                        rc = mix(rc, vec3(0.32, 0.22, 0.15), step(abs(dx), 0.45) * step(hp.y, -box.y + 2.05) * step(0.3, fract(h * 3.1)));
                    }
                } else if (t == tb.y) {
                    if (d.y > 0.0) { rc = vec3(0.86); bright = 1.25; }
                    else rc = mix(vec3(0.34, 0.26, 0.2), vec3(0.3, 0.32, 0.36), step(0.5, fract(h * 9.3)));
                } else rc = wallC * 0.8;
                // a shop is fitted out darker than a flat, and seen from close by
                if (shop > 0.5) rc *= 0.45;
                float depthK = 1.0 - 0.75 * hp.z / box.z;
                vec3 lamp = mix(vec3(1.0, 0.72, 0.42), vec3(0.78, 0.86, 1.0), step(0.75, fract(h * 13.7)));
                if (shop > 0.5) lamp = vec3(1.0, 0.86, 0.66);
                float b = (0.35 + 0.65 * fract(h * 7.31)) * bright * depthK;
                // blinds or curtains across part of some windows
                float blind = step(uDetail > 1.5 && glassMetal > 0.85 ? 0.8 : 0.55, fract(h * 5.13)) * (1.0 - shop);
                float cover = blind * step(1.0 - 0.9 * fract(h * 3.7), (o.y + box.y) / (2.0 * box.y));
                vec3 seen = mix(rc, vec3(0.8, 0.78, 0.72), cover);
                float day = 1.0 - uNight;
                fEmis = seen * (lamp * lit * uNight * b * mix(1.5, 1.0, cover) * (1.0 - 0.45 * shop) + day * (0.03 + 0.07 * depthK) * (1.0 - glassMetal * 0.7) + day * cover * 0.1);
                fCol = tintG * (uDetail > 1.5 ? 0.8 : 0.35);      // (what a metal's reflection is tinted with: a darker glass mirrors the sky less)
                fRough = 0.07; fMetal = glassMetal; fAO = 1.0;
                // no two panes are quite flat or quite parallel
                fNt = vec3((hh1(id + 11.0) - 0.5) * 0.035, (hh1(id + 23.0) - 0.5) * 0.035, 1.0);
            }
            ${TILE_GLSL}
            ${FAR_GLSL}`,
        fragCode: /* glsl */`
            if (!nhFarFacade(diffuseColor)) {
            int st = int(vBox.x + 0.5);
            float seed = vBox.y;
            float flags = vBox.z;
            bool shop = mod(flags, 2.0) > 0.5;
            float industrial = step(1.5, mod(flags, 4.0));
            vec4 fa = uFA[st], fb = uFB[st], fc = uFC[st], fd = uFD[st], fe = uFE[st];
            vec3 N = normalize(vNW);
            vec4 slow = texture2D(uPN, vPW.xz / 97.0 + vPW.y / 61.0);
            if (vFac.z > 0.5) {
                // ---------------------------------------------------------- roof
                int rl = fa.y > 1.5 && fa.y < 3.5 ? L_CORR : L_ROOF;
                float rt = uSI[rl].x;
                vec2 ruv = (vFac.xy + seed * 31.0) / rt;
                Surf r = surf(rl, ruv, dFdx(vFac.xy) / rt, dFdy(vFac.xy) / rt);
                vec3 rc = r.c * (rl == L_CORR ? fc.rgb * 0.85 : vec3(0.8 + 0.5 * fract(seed * 5.7)));
                vec2 edge = vFace * 0.5 - abs(vFac.xy);
                float e = min(edge.x, edge.y);
                // coping round the edge, dirt gathered against it, stains where water stands
                rc *= 0.55 + 0.45 * smoothstep(0.3, 2.2, e);
                rc *= 1.0 - 0.3 * smoothstep(0.5, 0.8, texture2D(uPN, vFac.xy / 23.0 + seed).r);
                rc = mix(rc, vec3(0.5, 0.49, 0.46) * (0.8 + 0.4 * r.ao), step(e, 0.32));
                if (uDetail > 1.5 && e > 0.6) {
                    // what stands on a flat roof, painted: seams of the felt, skylights, air-conditioning units on their pads,
                    // vents and a hatch, one thing to a 7 m square at most; far off or from a helicopter a roof is not blank
                    vec2 rp = vFac.xy + vFace * 0.5;
                    if (rl == L_ROOF) rc *= 1.0 - 0.1 * smoothstep(0.44, 0.5, abs(fract(rp.x / 1.1 + seed * 9.0) - 0.5));
                    vec2 rcell = floor(rp / 7.0), cf = (fract(rp / 7.0) - 0.5) * 7.0;
                    float hc = hh1(vec3(rcell, floor(seed * 997.0) + 5.0));
                    vec2 jit = (vec2(fract(hc * 71.3), fract(hc * 37.7)) - 0.5) * 2.0;
                    vec2 cq = cf - jit;
                    if (e > 3.0 && vFace.x > 8.0 && vFace.y > 8.0) {
                        if (hc < 0.16) {
                            vec2 d = abs(cq) - vec2(1.15, 0.7);
                            float dm = max(d.x, d.y);
                            if (dm < 0.0) rc = dm > -0.1 ? vec3(0.62, 0.64, 0.66) : mix(vec3(0.16, 0.24, 0.3), vec3(0.5, 0.6, 0.66), step(0.5, fract(cq.x * 1.7))) * 0.9;
                            else if (dm < 0.35) rc *= 0.7;
                        } else if (hc < 0.34) {
                            vec2 d = abs(cq) - vec2(1.25, 0.85);
                            float dm = max(d.x, d.y);
                            if (dm < 0.0) rc = mix(vec3(0.72, 0.74, 0.76), vec3(0.4, 0.42, 0.44), step(0.5, fract(cq.x * 2.4))) * (0.75 + 0.4 * step(0.0, cq.y));
                            else if (dm < 0.5) rc *= 0.62;
                        } else if (hc < 0.42) {
                            float dd = length(cq);
                            if (dd < 0.45) rc = vec3(0.55, 0.57, 0.58) * (0.6 + 0.6 * smoothstep(0.35, 0.0, dd));
                            else if (dd < 0.75) rc *= 0.7;
                        } else if (hc < 0.47) {
                            vec2 d = abs(cq) - vec2(0.55);
                            float dm = max(d.x, d.y);
                            if (dm < 0.0) rc = dm > -0.07 ? vec3(0.7) : vec3(0.3, 0.32, 0.31);
                            else if (dm < 0.25) rc *= 0.75;
                        }
                    }
                }
                if (uWallAge.w > 0.0) {
                    // (round 19) a roof's age: dark rings where water stood, a green tinge of algae along the coping
                    float rAge = mix(1.0, 0.35 + 1.3 * fract(seed * 61.7), uWallAge.y);
                    float pond = smoothstep(0.62, 0.82, texture2D(uPN, vFac.xy / 9.0 + seed * 3.0).g) * smoothstep(1.0, 3.0, e);
                    rc *= 1.0 - 0.2 * pond * min(1.5, rAge) * uWallAge.w;
                    rc = mix(rc, rc * vec3(0.82, 0.94, 0.76), 0.3 * min(1.5, rAge) * uWallAge.w * (1.0 - smoothstep(0.35, 1.3, e)));
                }
                diffuseColor.rgb *= rc;
                pbrRough = r.r; pbrAO = mix(1.0, r.ao, 0.7) * (0.75 + 0.25 * smoothstep(0.3, 1.5, e));
                pbrN = surfWorld(r.n, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -1.0), N, 1.0);
                pbrMetal = rl == L_CORR ? 0.35 : 0.0;
                // (round 19) rain: a wet roof is darker and shines
                if (uWallAge.x > 0.0 && uWx.x > 0.01) { diffuseColor.rgb *= 1.0 - 0.22 * uWx.x; pbrRough = mix(pbrRough, pbrRough * 0.35, uWx.x); }
            } else {
                // ---------------------------------------------------------- wall
                vec3 T = abs(N.x) > 0.5 ? vec3(0.0, 0.0, sign(N.x)) : vec3(-sign(N.z), 0.0, 0.0);
                vec3 U = vec3(0.0, 1.0, 0.0);
                vec3 V = normalize(vPW - cameraPosition);
                vec3 vd = vec3(dot(V, T), V.y, max(0.05, -dot(V, N)));
                float W = max(vFace.x, 0.5), Hh = max(vFace.y, 0.5), x = vFac.x, y = vFac.y;
                // two wall materials per style: which one is the building's own choice
                int wl = int((fract(seed * 5.31) > 0.5 ? fa.z : fa.x) + 0.5);
                float tile = uSI[wl].x;
                vec2 fxy = vec2(x, -y);
                Surf s = surf(wl, (fxy + vec2(seed * 37.0, seed * 11.0)) / tile, dFdx(fxy) / tile, dFdy(fxy) / tile);
                vec3 tint = fc.rgb;
                if (mod(floor(fa.w / 2.0), 2.0) > 0.5) tint = uPal[int(fract(seed * 13.37) * 7.99)];
                tint *= vec3(vTint, vTint * 0.985 + 0.015, vTint * 0.97 + 0.03);
                // fine grain that no stored texture is sharp enough for
                float fine = texture2D(uPN, fxy / 0.37).b + texture2D(uPN, fxy.yx / 1.9 + 0.3).a;
                s.c *= 0.88 + 0.12 * fine;
                fCol = s.c * tint; fRough = s.r; fMetal = fa.y > 1.5 && fa.y < 3.5 ? 0.4 : 0.0; fAO = s.ao; fEmis = vec3(0.0); fNt = s.n;
                // weather: streaks running down, a darker foot, lighter where rain washes the top
                float streak = texture2D(uPN, vec2(x * 0.31 + seed * 7.0, y * 0.017)).g;
                // (round 19) every building its own age: grime, leaks, damp and rust from 0.35 to 1.65 times the usual (uWallAge.y)
                float age = mix(1.0, 0.35 + 1.3 * fract(seed * 61.7), uWallAge.y);
                float grime = smoothstep(0.52, 0.85, streak) * (0.25 + 0.2 * industrial) * min(1.4, age);
                fCol *= 1.0 - grime;
                #ifdef HAS_DET
                    if (uDetail > 1.5) {
                        // (round 10) photographed leak streaks and grime from the detail masks, a little different on every building
                        vec3 dm = texture2D(uDet, vec2(x / 7.3 + seed * 3.1, -y / 9.7 + seed * 1.7)).rgb;
                        float leak = smoothstep(0.3, 0.9, dm.r) * (0.18 + 0.14 * industrial) * smoothstep(Hh + 0.5, Hh - 3.0, y + 4.0 * fract(seed * 7.7)) * min(1.5, age);
                        fCol *= (1.0 - leak) * (1.0 - 0.1 * smoothstep(0.55, 1.0, dm.g));
                        fRough = min(1.0, fRough + 0.08 * dm.g);
                    }
                #endif
                fCol *= 0.9 + 0.2 * slow.a;
                fCol *= mix(0.6, 1.0, smoothstep(-0.2, 1.6 + slow.r, y));
                float D = uDetail;
                vec3 frameC = fd.rgb;
                float bSeed = fract(seed * 91.7);
                bool homeStyle = st == 10 || st == 19 || st == 20 || st == 21;
                if (D > 0.5 && !shop && (fa.y < 0.5 || fa.y > 3.5) && fb.x > 0.01) {
                    // the corners are darker where two walls meet; a plinth of stone at the foot
                    float ex = min(x, W - x);
                    fCol *= 1.0 - 0.15 * smoothstep(0.6, 0.0, ex);
                    float pl = homeStyle ? 0.42 : 0.85;
                    if (y < pl) {
                        float edge = step(pl - 0.07, y);
                        #ifdef R10
                            // (round 10) a plinth of photographed stone
                            float pt = uSI[L_PLINTH].x * 0.6;
                            Surf ps = surf(L_PLINTH, (fxy + seed * 13.0) / pt, dFdx(fxy) / pt, dFdy(fxy) / pt);
                            fCol = mix(fCol, ps.c * 0.9 * (1.0 + 0.4 * edge), 0.9);
                            fRough = ps.r; fNt = ps.n;
                        #else
                        fCol = mix(fCol, vec3(0.43, 0.41, 0.38) * (0.65 + 0.5 * s.ao) * (1.0 + 0.4 * edge), 0.8);
                        fRough = 0.85; fNt = vec3(0.0, 0.0, 1.0);
                        #endif
                    }
                }
                if (D > 1.5 && fa.y > 1.5 && fa.y < 3.5) {
                    // a shed or a hangar: a concrete kerb along the foot, a stripe in the firm's colour under the eaves, darker corners
                    fCol *= 1.0 - 0.14 * smoothstep(0.7, 0.0, min(x, W - x));
                    if (y < 0.65) { fCol = mix(fCol, vec3(0.5, 0.49, 0.46) * (0.7 + 0.5 * s.ao), 0.85); fRough = 0.85; fMetal = 0.0; fNt = vec3(0.0, 0.0, 1.0); }
                    else if (Hh > 5.0 && y > Hh - 1.45 && y < Hh - 0.95) {
                        float sk = fract(seed * 17.3);
                        fCol = sk < 0.3 ? vec3(0.05, 0.16, 0.4) : sk < 0.55 ? vec3(0.45, 0.05, 0.04) : sk < 0.8 ? vec3(0.05, 0.28, 0.12) : vec3(0.5, 0.36, 0.04);
                        fRough = 0.5; fMetal = 0.2;
                    }
                }
                if (D > 0.5 && (fa.y < 0.5 || (fa.y > 1.5 && fa.y < 4.5)) && mod(floor(fa.w / 2.0), 2.0) < 0.5) {
                    // every building its own wall colour: warm, cool, dark or as the style has it (glass towers choose their glass below)
                    float cv = fract(seed * 23.17);
                    vec3 vr = cv < 0.22 ? vec3(1.1, 0.97, 0.86) : cv < 0.44 ? vec3(0.9, 0.95, 1.04) : cv < 0.62 ? vec3(0.84, 0.82, 0.8) : cv < 0.74 ? vec3(1.08, 1.06, 0.92) : vec3(1.0);
                    fCol *= fa.y > 0.5 ? vec3(1.0) : vr;
                }
                if (D > 1.5 && (fa.y < 0.5 || fa.y > 3.5)) {
                    // frames: white, dark, brown or cream, by building
                    float fk = fract(seed * 47.3);
                    frameC = fk < 0.42 ? fd.rgb : fk < 0.62 ? vec3(0.11, 0.12, 0.13) : fk < 0.8 ? vec3(0.3, 0.2, 0.13) : vec3(0.88, 0.84, 0.72);
                }
                if (D > 1.5 && fa.y > 0.5 && fa.y < 1.5) {
                    // a glass tower: blue, green, grey or bronze glass by building
                    float gk = fract(seed * 29.9);
                    fe.rgb *= gk < 0.3 ? vec3(1.0) : gk < 0.55 ? vec3(0.8, 1.2, 1.0) : gk < 0.8 ? vec3(1.1, 1.1, 1.1) : vec3(1.35, 1.05, 0.8);
                }
                if (industrial > 0.5 && fa.y > 1.5) {
                    // rust creeping up corrugated sheets
                    float rk = smoothstep(0.45, 0.75, texture2D(uPN, vec2(x, y) / 9.0 + seed).r + (1.0 - smoothstep(0.0, 3.0, y)) * 0.35) * (D > 1.5 ? 0.42 : 0.8);      // (streaks of rust at the foot and the seams, not a camouflage over the whole sheet)
                    vec3 rust = surfCol(L_RUST, fxy / 2.0, dFdx(fxy) / 2.0, dFdy(fxy) / 2.0);
                    fCol = mix(fCol, rust * 0.9, rk); fRough = mix(fRough, 0.9, rk); fMetal *= 1.0 - rk;
                }
                float y0 = shop ? SHOP_H : 0.0;
                if (shop && y < SHOP_H) {
                    // ------------------------------------------------------ shop front
                    float nS = max(1.0, floor(W / 9.0 + 0.5));
                    float bw = W / nS, bay = floor(x / bw), sx = x - bay * bw;
                    vec3 sid = vec3(bay, -7.0, floor(seed * 9973.0) + vFaceId * 17.0);
                    float h = hh1(sid);
                    vec3 trim = mix(mix(vec3(0.03, 0.08, 0.2), vec3(0.3, 0.03, 0.03), step(0.25, h)), mix(vec3(0.05, 0.16, 0.08), vec3(0.02), step(0.75, h)), step(0.5, h));
                    if (fract(h * 17.0) > 0.8) trim = vec3(0.7, 0.66, 0.58);
                    float pil = 0.28;
                    if (sx > pil && sx < bw - pil) {
                        if (y > 3.45) {
                            fCol = trim; fRough = 0.45; fAO = 0.9 + 0.1 * step(y, 4.5); fNt = vec3(0.0, 0.0, 1.0);
                            if (D > 1.5 && y > 3.62 && y < 4.4 && sx > 0.7 && sx < bw - 0.7) {
                                // the shop's name: lettering as light blocks in a row (the sign boards over it carry the real names)
                                float lt = hh1(vec3(floor(sx / 0.46), floor(y / 0.38), sid.z));
                                float ink = step(0.36, lt) * step(0.12, abs(fract(sx / 0.46) - 0.5)) * step(0.06, abs(fract(y / 0.38) - 0.5));
                                fCol = mix(fCol, vec3(0.93, 0.9, 0.8) * (0.9 + 0.1 * fract(h * 7.0)), ink * step(0.55, fract(h * 53.0 + 0.3)));
                            }
                            if (D > 1.5 && y < 3.62) fCol *= 0.65;
                        }
                        else if (y < 0.42) { fCol = vec3(0.045, 0.045, 0.05) + 0.03 * s.c; fRough = 0.35; fNt = vec3(0.0, 0.0, 1.0); }
                        else {
                            float awn = step(0.45, fract(h * 29.0));
                            if (awn > 0.5 && y > 2.95) {
                                // a striped awning
                                vec3 a1 = mix(vec3(0.55, 0.06, 0.05), vec3(0.06, 0.25, 0.12), step(0.5, fract(h * 41.0)));
                                fCol = mix(a1, vec3(0.85, 0.82, 0.74), step(0.5, fract(sx / 0.7))) * (0.75 + 0.5 * (y - 2.95));
                                fRough = 0.85; fNt = vec3(0.0, -0.5, 0.86);
                            } else {
                                float door = pil + 0.4 + fract(h * 3.3) * (bw - 2.0 * pil - 2.1);
                                float inDoor = step(door, sx) * step(sx, door + 1.1) * step(y, 2.5);
                                // frames: round the window, round the door, mullions every two metres or so
                                float nM = max(1.0, floor((bw - 2.0 * pil) / 2.1));
                                float mx = fract((sx - pil) / ((bw - 2.0 * pil) / nM));
                                float mull = step(mx * (bw - 2.0 * pil) / nM, 0.05) + step((1.0 - mx) * (bw - 2.0 * pil) / nM, 0.05);
                                float dfr = inDoor * (step(sx - door, 0.06) + step(door + 1.1 - sx, 0.06) + step(2.44, y));
                                float top = step(3.39, y) + step(y, 0.48);
                                float handle = inDoor * step(abs(sx - door - 0.92), 0.02) * step(abs(y - 1.1), 0.18);
                                if (mull * (1.0 - inDoor) + dfr + top + handle > 0.5) { fCol = mix(trim * 0.6 + 0.02, vec3(0.6), handle); fRough = 0.4; fMetal = 0.5 * handle; fNt = vec3(0.0, 0.0, 1.0); }
                                else {
                                    vec3 o = vec3(sx - bw * 0.5, y - SHOP_H * 0.5, 0.0);
                                    room(o, vd, vec3(bw * 0.5, SHOP_H * 0.5, 6.0), sid, step(h * 0.999, 0.72), 1.0, vec3(0.2, 0.25, 0.28), D > 1.5 ? 0.45 : 0.25);
                                    // at street level a window mirrors the other side of the street, not the sky
                                    fAO = 0.18;
                                    // (round 28) a real shop behind the glass (world/shopwin.js): its kind, shelves, lights and opening hours
                                    fEmis = nhShopWin(vec2(sx - bw * 0.5, y), normalize(vd), bw, h, uNight, D > 0.5 ? 1.0 : 0.0) * mix(0.15, 0.42, uNight);
                                }
                            }
                        }
                    } else { fCol *= 0.9; }
                } else if (fa.y > 4.5) {
                    // ------------------------------------------------------ barn: boards and battens, big doors with cross braces
                    float nb = max(1.0, floor(W / 6.0 + 0.5)), cw = W / nb;
                    float bay = floor(x / cw), px = x - (bay + 0.5) * cw;
                    float h = hh1(vec3(bay, 3.0, floor(seed * 9973.0) + vFaceId * 17.0));
                    fCol *= 0.9 + 0.1 * step(0.14, fract(x / 0.32));
                    if (D > 0.5) {
                        // painted boards: the planks' grain, not the pale weathered patches of the photograph
                        float lum = dot(s.c, vec3(0.3, 0.59, 0.11));
                        fCol = tint * (0.3 + 1.1 * lum) * (0.92 + 0.16 * step(0.5, fract(x / 0.32 + 0.3)));
                        fCol *= 1.0 - 0.25 * smoothstep(0.5, 0.85, streak);
                        fCol *= mix(0.6, 1.0, smoothstep(-0.2, 1.6, y));
                    }
                    if (h < 0.55 && abs(px) < 1.75 && y < 3.5) {
                        float fr = step(1.58, abs(px)) + step(3.33, y);
                        float d1 = abs(px / 1.58 - (y / 3.33 * 2.0 - 1.0)), d2 = abs(px / 1.58 + (y / 3.33 * 2.0 - 1.0));
                        if (fr + step(min(d1, d2), 0.09) > 0.5) { fCol = fd.rgb * (0.75 + 0.25 * s.ao); fRough = 0.7; }
                        else fCol *= 0.82;
                    }
                    if (x < 0.2 || x > W - 0.2 || y > Hh - 0.22) { fCol = fd.rgb * (0.75 + 0.25 * s.ao); fRough = 0.7; }
                } else if (fa.y < 0.5 && fb.x < 0.01) {
                    // ------------------------------------------------------ a bare wall: silos, the wall over a row of shops
                    fCol *= 0.94 + 0.06 * step(0.5, fract(y / 1.2));
                } else if (fa.y < 1.5 || fa.y > 3.5) {
                    // ------------------------------------------------------ windows
                    float hgt = max(Hh - y0, 0.5);
                    float nb = max(1.0, floor(W / fd.w + 0.5)), nf = max(1.0, floor(hgt / fe.w + 0.5));
                    vec2 cs = vec2(W / nb, hgt / nf);
                    vec2 cc = vec2(x, y - y0) / cs;
                    vec2 id = floor(cc);
                    vec2 pm = (fract(cc) - vec2(0.5, 0.0)) * cs;      // metres from the middle of the cell's foot
                    bool curtain = fa.y > 0.5 && fa.y < 1.5;
                    float bottom = curtain ? 0.95 : fb.z, fw = fb.w;
                    float hw = curtain ? cs.x * 0.5 - 0.035 : min(fb.x, cs.x * 0.5 - 0.3);
                    float hh = curtain ? (cs.y - bottom - 0.05) * 0.5 : min(fb.y, (cs.y - bottom - 0.35) * 0.5);
                    float rec = curtain ? 0.04 : 0.16;
                    vec2 q = pm - vec2(0.0, bottom + hh);
                    vec2 dq = abs(q) - vec2(hw, hh);
                    vec3 wid = vec3(id, floor(seed * 9973.0) + vFaceId * 17.0);
                    float wh = hh1(wid);
                    float lintel = mod(fa.w, 2.0);
                    // the front door: on the face nearest a street, in the bay nearest the middle (the doorway the interior cuts, registry.js placeDoors)
                    float frontF = floor(flags / 4.0) - 1.0;
                    bool doorBay = D > 1.5 && !homeStyle && !shop && id.y < 0.5 && abs(vFaceId - frontF) < 0.5 && id.x == floor((nb - 1.0) * 0.5) && hw > 0.5;
                    float dHead = bottom + 2.0 * hh;
                    if (doorBay && abs(pm.x) < hw + 0.28 && pm.y < dHead + 0.55) {
                        float dx = abs(pm.x);
                        float dfw = 0.08;
                        vec3 dcol = mix(vec3(0.16, 0.12, 0.1), frameC, step(0.5, fract(bSeed * 7.0)));
                        if (pm.y > dHead + 0.12 && pm.y < dHead + 0.3 && dx < hw + 0.28) {
                            // the canopy over the door, and its shadow
                            fCol = mix(frameC, vec3(0.55, 0.54, 0.5), 0.5) * 0.9; fRough = 0.6; fNt = vec3(0.0, -0.4, 0.9);
                        } else if (pm.y >= dHead + 0.3) { fCol *= 0.7; }
                        else if (dx > hw || pm.y > dHead) { fCol *= pm.y > dHead ? 0.55 : 0.85; }
                        else if (pm.y < 0.14) { fCol = vec3(0.6, 0.58, 0.54) * (0.8 + 0.3 * s.ao); fRough = 0.8; fNt = vec3(0.0, 0.0, 1.0); }
                        else if (dx > hw - dfw || pm.y > dHead - dfw) { fCol = dcol * 0.8; fRough = 0.45; fNt = vec3(0.0, 0.0, 1.0); }
                        else if (pm.y < dHead * 0.62 && dx > 0.04) {
                            // the leaf: panels, a handle on the lock side
                            float pan = step(0.05, abs(fract((pm.y - 0.2) / 0.7) - 0.5) * 0.7) * step(0.06, hw - dfw - dx - 0.06);
                            fCol = dcol * (0.7 + 0.35 * pan); fRough = 0.5; fNt = vec3(0.0, 0.0, 1.0);
                            float handle = step(abs(pm.x - (hw - 0.25)), 0.035) * step(abs(pm.y - 0.95), 0.12);
                            if (handle > 0.5) { fCol = vec3(0.75, 0.7, 0.55); fMetal = 0.9; fRough = 0.3; }
                        } else if (dx <= 0.04 && pm.y < dHead * 0.62) { fCol = dcol * 0.55; }
                        else {
                            vec3 o = vec3(pm.x, pm.y - cs.y * 0.5, 0.0);
                            room(o, vd, vec3(cs.x * 0.5, cs.y * 0.5, 4.2), wid, step(wh, uLit + 0.2), 0.0, fe.rgb, fc.a);
                            fAO = 0.6;
                        }
                    } else if (max(dq.x, dq.y) < 0.0) {
                        vec2 q2 = q + vd.xy / vd.z * rec;
                        vec2 e2 = vec2(hw, hh) - abs(q2);
                        if (min(e2.x, e2.y) < 0.0) {
                            // the reveal: the side of the opening, in shade
                            fCol *= e2.y < 0.0 && q2.y < 0.0 ? 1.15 : 0.5;
                            fAO *= 0.75;
                        } else {
                            float bars;
                            if (fa.y > 3.5) { vec2 g = abs(fract(q2 / vec2(0.58, 0.62) + 0.5) - 0.5) * vec2(0.58, 0.62); bars = step(min(g.x, g.y), 0.022); }
                            else if (curtain) bars = 0.0;
                            else {
                                bars = step(abs(q2.x), fw * 0.35) * step(0.8, hw) + step(abs(q2.y - hh * 0.3), fw * 0.35) * step(hh, 1.15) * step(0.75, hh);
                                if (D > 1.5) {
                                    // the glazing: as the style has it, one pane, three lights, or a grid (by building)
                                    float bv = fract(seed * 61.3);
                                    if (bv > 0.7) bars = 0.0;
                                    else if (bv > 0.5) bars = step(abs(abs(q2.x) - hw * 0.34), fw * 0.3) + step(abs(q2.y - hh * 0.3), fw * 0.3) * step(0.75, hh);
                                    else if (bv > 0.35) bars = step(abs(q2.x), fw * 0.35) + step(abs(q2.y), fw * 0.3) + step(abs(abs(q2.y) - hh * 0.55), fw * 0.25) * step(1.0, hh);
                                }
                            }
                            if (min(e2.x, e2.y) < fw || bars > 0.5) {
                                fCol = frameC * (0.75 + 0.25 * smoothstep(0.0, fw, min(e2.x, e2.y))); fRough = 0.45; fMetal = curtain ? 0.7 : 0.0; fAO = 0.9; fNt = vec3(0.0, 0.0, 1.0);
                            } else {
                                float share = max(uLit * (1.0 - 0.75 * industrial) * mix(uLitK.x, uLitK.y, smoothstep(5.0, 30.0, vFace.y)), step(15.5, mod(vBox.z, 32.0)) * uLitK.z);      // (more lit in tall city blocks, fewer in the country)
                                vec3 o = vec3(q2.x, q2.y + bottom + hh - cs.y * 0.5, 0.0);
                                room(o, vd, vec3(cs.x * 0.5, cs.y * 0.5, 4.2), wid, step(wh, share), 0.0, fe.rgb, fc.a);
                                // low windows mirror the street, high ones the sky
                                fAO = mix(0.35, 1.0, smoothstep(4.0, 16.0, y));
                                // the lintel's shadow on the glass
                                fEmis *= 0.6 + 0.4 * smoothstep(0.0, 0.25, e2.y + (q2.y < 0.0 ? 1.0 : 0.0));
                                // a balcony rail in front of tall windows
                                if (mod(floor(fa.w / 4.0), 2.0) > 0.5 && q.y < -hh + 1.05) {
                                    float bar = step(abs(fract(q.x / 0.13) - 0.5), 0.12) + step(abs(q.y + hh - 1.02), 0.03);
                                    if (bar > 0.5) { fCol = vec3(0.03, 0.035, 0.04); fEmis *= 0.1; fRough = 0.5; fMetal = 0.6; }
                                }
                            }
                        }
                    } else if (curtain) {
                        // spandrel panel between the floors, a cap over every mullion
                        fCol = mix(fe.rgb * 0.22, fd.rgb, step(cs.x * 0.5 - 0.035, abs(pm.x)) + step(pm.y, 0.04));
                        fRough = 0.25; fMetal = 0.75; fNt = vec3(0.0, 0.0, 1.0); fAO = 1.0;
                    } else {
                        // stone over and under the opening, the shade and the dirt beneath the sill
                        float inX = step(abs(q.x), hw + 0.12);
                        if (lintel > 0.5 && inX > 0.5 && q.y > hh && q.y < hh + 0.24) { fCol = vec3(0.62, 0.59, 0.52) * (0.7 + 0.5 * s.ao); fRough = 0.8; fNt = vec3(0.0, 0.0, 1.0); }
                        else if (inX > 0.5 && q.y < -hh && q.y > -hh - 0.11) { fCol = mix(fd.rgb, vec3(0.66, 0.63, 0.56), lintel) * (0.8 + 0.3 * s.ao); fRough = 0.75; fNt = vec3(0.0, 0.25, 0.97); }
                        else if (inX > 0.5 && q.y < -hh - 0.11) fCol *= 1.0 - 0.38 * smoothstep(0.75, 0.0, -hh - 0.11 - q.y) * (0.5 + 0.5 * smoothstep(0.3, 0.7, streak));
                        if (D > 1.5 && !homeStyle && hw > 0.5 && wh > 0.74 && abs(q.x) < 0.4 && q.y < -hh - 0.14 && q.y > -hh - 0.62 && fa.y < 0.5) {
                            // an air-conditioning unit under the window: a grey case, a fan grille, its shadow below
                            float gl = step(0.5, fract(q.x * 14.0)) * step(abs(q.y + hh + 0.38), 0.16);
                            fCol = mix(vec3(0.74, 0.76, 0.78), vec3(0.3, 0.32, 0.34), gl) * (0.8 + 0.3 * s.ao); fRough = 0.5; fMetal = 0.3; fNt = vec3(0.0, 0.0, 1.0);
                        } else if (D > 1.5 && !homeStyle && hw > 0.5 && wh > 0.74 && abs(q.x) < 0.5 && q.y <= -hh - 0.62 && q.y > -hh - 0.95) fCol *= 0.8;
                        if (uWallAge.z > 0.0 && D > 1.5 && !homeStyle && hw > 0.5 && wh > 0.74 && fa.y < 0.5 && q.y <= -hh - 0.62 && q.y > -hh - 1.9) {
                            // (round 19) a rust-brown stain run down from the unit's drip tray, wavering, fading as it goes
                            float sx2 = abs(q.x - 0.12 + 0.05 * sin(q.y * 7.0 + seed * 40.0));
                            float rs = smoothstep(0.09, 0.015, sx2) * smoothstep(-hh - 1.9, -hh - 0.7, q.y) * (0.35 + 0.65 * texture2D(uPN, vec2(q.x * 3.0 + id.x * 0.37, q.y * 0.4 + id.y * 0.21)).g);
                            fCol = mix(fCol, fCol * vec3(0.72, 0.52, 0.36), rs * uWallAge.z * min(1.0, 0.3 + 0.5 * age));
                        }
                        if (D > 1.5 && homeStyle && inX > 0.5 && q.y > hh && q.y < hh + 0.17) { fCol = mix(vec3(0.92, 0.9, 0.85), frameC, 0.35) * (0.8 + 0.25 * s.ao); fRough = 0.7; fNt = vec3(0.0, 0.0, 1.0); }
                        if (D > 2.5 && lintel < 0.5 && fa.y < 0.5 && !homeStyle && id.y > 0.5 && hw > 0.6 && fract(seed * 83.1) > 0.55 && abs(q.x) < hw + 0.25) {
                            // a balcony under the window: its slab (lit edge, shadow beneath), its rail
                            if (q.y < -hh - 0.02 && q.y > -hh - 0.16) { fCol = vec3(0.7, 0.68, 0.64) * (0.8 + 0.3 * s.ao); fRough = 0.8; fNt = vec3(0.0, 0.5, 0.86); }
                            else if (q.y <= -hh - 0.16 && q.y > -hh - 0.7) fCol *= 0.62;
                        }
                        if (D > 1.5 && lintel < 0.5 && fa.y < 0.5 && !homeStyle && id.y > 0.5 && pm.y < 0.11 && bSeed > 0.4) {
                            // a string course at every floor
                            fCol = mix(fCol, mix(vec3(0.82, 0.8, 0.74), vec3(0.28, 0.28, 0.3), step(0.7, bSeed)), 0.75); fNt = vec3(0.0, 0.2, 0.98);
                        }
                        // shutters either side
                        if (mod(floor(fa.w / 8.0), 2.0) > 0.5 && fract(seed * 3.9 + id.x * 0.37) > 0.35 && abs(q.y) < hh + 0.03 && dq.x > 0.02 && dq.x < hw * 0.62) {
                            vec3 sc2 = mix(mix(vec3(0.05, 0.14, 0.08), vec3(0.04, 0.1, 0.2), step(0.33, fract(seed * 7.7))), vec3(0.2, 0.07, 0.04), step(0.66, fract(seed * 7.7)));
                            fCol = sc2 * (0.7 + 0.3 * step(0.4, fract(q.y / 0.09))); fRough = 0.6; fNt = vec3(0.0, 0.3, 0.95);
                        }
                        // a course of stone at every floor of brick fronts
                        if (lintel > 0.5 && pm.y < 0.16 && id.y > 0.5) fCol = mix(fCol, vec3(0.6, 0.57, 0.5) * (0.7 + 0.5 * s.ao), 0.85);
                    }
                } else if (fa.y < 2.5) {
                    // ------------------------------------------------------ shed: roller doors, a band of roof light
                    float nb = max(1.0, floor(W / 8.0 + 0.5)), cw = W / nb;
                    float bay = floor(x / cw), px = x - (bay + 0.5) * cw;
                    float h = hh1(vec3(bay, 3.0, floor(seed * 9973.0) + vFaceId * 17.0));
                    if (h < 0.6 && Hh > 4.6 && abs(px) < 1.9 && y < 3.9) {
                        if (abs(px) > 1.72 || y > 3.72) { fCol = vec3(0.75, 0.5, 0.05) * (0.5 + 0.5 * step(0.5, fract((y + px) / 0.6))); fRough = 0.6; fMetal = 0.0; }
                        else { fCol = fd.rgb * mix(vec3(1.0), vec3(0.5, 0.7, 1.0), step(0.5, fract(h * 9.0))) * (0.8 + 0.2 * step(0.35, fract(y / 0.11))) * (1.0 - 0.3 * grime); fRough = 0.5; fMetal = 0.5; fNt = vec3(0.0, 0.35 * (step(0.35, fract(y / 0.11)) - 0.5), 0.95); }
                    } else if (Hh > 5.5 && y > Hh - 1.75 && y < Hh - 1.0) {
                        fCol = fe.rgb * 0.8; fRough = 0.3; fMetal = 0.0; fEmis = vec3(1.0, 0.9, 0.7) * uNight * 0.35 * step(h, 0.4 + uLit);
                    }
                } else {
                    // ------------------------------------------------------ hangar: sliding doors, a row of small panes
                    if (y < Hh * 0.72 && abs(x - W * 0.5) < W * 0.42) {
                        float leaf = fract(x / 4.2);
                        fCol = fd.rgb * (0.85 + 0.2 * slow.g) * (1.0 - 0.5 * step(leaf, 0.02)) * (1.0 - 0.25 * grime); fRough = 0.55; fMetal = 0.5;
                        fCol = mix(fCol, vec3(0.7, 0.55, 0.08), step(y, 0.35));
                    } else if (y > Hh * 0.78 && y < Hh * 0.9) {
                        float pane = fract(x / 1.6);
                        if (pane > 0.08 && pane < 0.92) { fCol = fe.rgb * 0.3; fRough = 0.08; fMetal = 0.6; fNt = vec3(0.0, 0.0, 1.0); fEmis = vec3(1.0, 0.9, 0.7) * uNight * 0.3 * step(hh1(vec3(floor(x / 1.6), 5.0, floor(seed * 99.0))), uLit); }
                    }
                }
                if (D > 2.5 && (st == 4 || st == 5) && bSeed > 0.5 && W > 8.0 && abs(vFaceId - (floor(flags / 4.0) - 1.0)) > 0.5 && y > 2.2 && y < Hh - 0.3) {
                    // a fire escape down the middle of a side wall of brick flats: landings at every floor, a rail, the stairs between them, a shadow on the wall
                    float fh = fe.w, fx = W * (0.35 + 0.3 * fract(seed * 13.1)), dxe = x - fx;
                    float fyy = mod(y - 0.4, fh);
                    float onP = step(abs(dxe), 1.1);
                    if (onP > 0.5) {
                        float land = step(fyy, 0.14) * step(abs(dxe), 1.1);
                        float rail = step(0.0, fyy - 0.95) * step(fyy, 1.0) + step(abs(abs(dxe) - 1.08), 0.03) * step(fyy, 1.0);
                        float stairs = step(abs(dxe - (fyy / fh * 2.0 - 1.0) * 0.95 + 0.0), 0.2) * step(0.14, fyy);
                        float mask = clamp(land + rail * 0.9 + stairs * 0.7, 0.0, 1.0);
                        fCol = mix(fCol * 0.72, vec3(0.045, 0.05, 0.055), mask);
                        fRough = mix(fRough, 0.5, mask); fMetal = mix(fMetal, 0.6, mask);
                    }
                }
                if (D > 1.5 && homeStyle && fb.x > 0.01) {
                    // a house: corner boards, a fascia board under the eaves and the shade below it
                    if (min(x, W - x) < 0.13) { fCol = mix(fCol, vec3(0.9, 0.88, 0.82), 0.8); fRough = 0.7; }
                    if (y > Hh - 0.22) { fCol = mix(vec3(0.9, 0.88, 0.82), frameC, 0.3) * 0.95; fRough = 0.6; fNt = vec3(0.0, 0.0, 1.0); }
                    else if (y > Hh - 0.75) fCol *= 0.9;
                }
                if (D > 1.5 && (fa.y < 1.5 || fa.y > 3.5) && fb.x > 0.01 && W > 5.0 && bSeed > 0.3 && !(shop && y < SHOP_H)) {
                    // a downpipe down one corner, with its brackets
                    float px = bSeed < 0.65 ? 0.14 : W - 0.14;
                    float dd = abs(x - px);
                    if (dd < 0.05 && y > 0.04 && y < Hh - 0.35) {
                        fCol = vec3(0.34, 0.35, 0.36) * (0.5 + 1.1 * smoothstep(0.05, 0.0, dd)) * (1.0 + 0.5 * step(fract(y / 1.7), 0.035));
                        fRough = 0.45; fMetal = 0.6; fNt = vec3(0.0, 0.0, 1.0);
                    } else if (dd < 0.11 && y > 0.04 && y < Hh - 0.35) fCol *= 0.8;
                    // (round 19) rust run down the wall under each bracket
                    if (uWallAge.z > 0.0 && dd >= 0.05 && dd < 0.09 && y > 0.04 && y < Hh - 0.35) fCol = mix(fCol, fCol * vec3(0.74, 0.55, 0.4), smoothstep(0.8, 0.995, fract(y / 1.7)) * uWallAge.z * min(1.0, 0.25 + 0.45 * age));
                }
                if (uWallAge.w > 0.0 && fMetal < 0.5) {
                    // (round 19) big slow patches of lighter and darker wall: a bay painted later, a sun-bleached side, so a long wall is not one flat tone
                    float mac = texture2D(uPN, vec2(x / 23.0 + seed * 5.3, y / 17.0 + seed * 2.9)).r * 0.65 + texture2D(uPN, vec2(x / 7.0 + seed * 3.1, seed * 1.3)).b * 0.35;
                    fCol *= 1.0 + uWallAge.w * (mac - 0.5) * 0.24;
                }
                if (uWallAge.x > 0.0 && !(shop && y < SHOP_H) && fMetal < 0.5 && y < 2.2) {
                    // (round 19) rising damp: a darker, faintly green band at the foot with a wavy tide line and a pale salt edge, higher on old buildings
                    float tideN = texture2D(uPN, vec2(x / 3.3 + seed * 9.0, seed * 4.1)).g * 0.7 + texture2D(uPN, vec2(x / 0.9 + seed * 2.0, seed)).b * 0.3;
                    float tide = (homeStyle ? 0.2 : 0.3) + 0.55 * age * (0.45 + 0.55 * tideN);
                    float damp = smoothstep(tide + 0.03, tide - 0.22, y) * uWallAge.x * (0.45 + 0.25 * industrial);
                    fCol = mix(fCol, fCol * vec3(0.6, 0.64, 0.56), damp);
                    fRough = mix(fRough, max(0.45, fRough - 0.15), damp * 0.6);
                    fCol *= 1.0 + 0.1 * uWallAge.x * exp(-pow((y - tide - 0.04) / 0.035, 2.0)) * (1.0 - industrial * 0.5);
                }
                if (uWallAge.x > 0.0 && uWx.x > 0.01) {
                    // (round 19) rain on the walls: darker and glossier as they soak, in streaks where the water runs down
                    // (the streaks creep down slowly), the foot splashed from the pavement; glass and metal only glossier
                    float rsk = texture2D(uPN, vec2(x * 0.53 + seed * 3.0, y * 0.031 + uWx.z * 0.012)).r;
                    float wk = uWx.x * (0.5 + 0.5 * smoothstep(0.4, 0.72, rsk));
                    wk = clamp(max(wk, uWx.x * smoothstep(0.7, 0.0, y)), 0.0, 1.0);
                    if (fMetal < 0.5) fCol *= 1.0 - 0.3 * wk * smoothstep(0.3, 0.7, fRough);
                    fRough = mix(fRough, fRough * 0.42, wk);
                }
                diffuseColor.rgb *= fCol;
                pbrRough = fRough; pbrMetal = fMetal; pbrAO = mix(1.0, fAO, 0.8) * mix(0.72, 1.0, smoothstep(0.0, 1.2, y)); pbrEmis = fEmis;
                // (round 12) baked light: street canyon, corners, the ground's bounce, the nearest lamp, the night glow by type (world/bakelight.js)
                { vec4 bk = nhBake(x, y, W, Hh, diffuseColor.rgb, st, abs(vFaceId - (floor(flags / 4.0) - 1.0)) < 0.5, seed); pbrAO *= bk.x; pbrEmis += bk.yzw * (1.0 - fMetal * 0.8); }
                // (round 9) plaster and brick grain on the walls near the camera (not on glass or metal)
                { float detCav = 1.0; fNt = nhDetailN(fNt, vec2(x, y) / 0.9, 2.0, 0.9, nhDetW(vPW) * (1.0 - smoothstep(0.3, 0.6, fMetal)) * smoothstep(0.25, 0.45, fRough), vPW, detCav); pbrAO *= detCav; }
                pbrN = surfWorld(fNt, T, U, N, 1.0);
            }
            }`,
    });
}
