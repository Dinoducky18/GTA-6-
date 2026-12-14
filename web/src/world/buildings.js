// Buildings: every facade box on the island in one instanced mesh. The shader works out
// where each window is from the box's size, so windows always fit whole; shops line
// the ground floor of busy streets; glass reflects the sky by day and a share of the
// windows light up at night.

import { LIT_K } from './nightlit.js';
import { SHOPWIN_GLSL } from './shopwin.js';     // (round 28: what a shop window shows)
import * as THREE from 'three';
import { FAC_INFO, FAC_LAYERS, SHOP_H, FAC } from './styles.js';
import { BAKE_VERT_DECL, BAKE_VERT, BAKE_GLSL, bakeUniforms, addBakeAttributes } from './bakelight.js';     // (round 12: baked building light)
import { MINI } from '../core/edition.js';
import { PAINTED_WIN } from './kit/r30.js';

// (round 30, buildings: Light and Full only; the Mini edition's shader is compiled exactly as before, R30 false there)
// The glass set back in its opening: the ray from the camera goes 15 cm into the wall before it meets the glass, so the
// window's sides, head and sill (the reveal) show at an angle, and the painted window slides behind the opening.
// Weathering on the walls: drips under the sills, streaks run down from the roof's edge, a splashed and darker foot,
// chipped corners, every building its own age. At night a lit window shows a room (back wall, floor, ceiling, side
// walls, a lamp's falloff), and some have blinds half down, curtains drawn at the sides, or the blue of a television.
// Arithmetic only (no texture read more); the set-back glass fades out between 90 and 150 m.
const R30 = !MINI;
const R30_DECL = /* glsl */`
    uniform vec4 uWin30[${FAC_LAYERS}];
    float r30Rev = 0.0, r30Win = 0.0, r30K = 0.0; vec2 r30Q = vec2(0.0), r30Hs = vec2(0.0), r30Cs = vec2(1.0); vec3 r30Vd = vec3(0.0, 0.0, 1.0);`;
// in the wall's window branch: W, hgt, nb, nf, inf, st, winFrac, winId, tc are set
const R30_WIN = (bake) => /* glsl */`
    {
        vec4 pw = uWin30[st];
        if (pw.w > 0.5) {
            vec2 cs = vec2(W / nb, hgt / nf);
            r30Cs = cs;
            r30Hs = vec2(pw.x * cs.x, (pw.z - pw.y) * cs.y * 0.5);
            r30Q = vec2((winFrac.x - 0.5) * cs.x, winFrac.y * cs.y) - vec2(0.0, (pw.y + pw.z) * 0.5 * cs.y);
            vec3 V = normalize(vSwP - cameraPosition);
            r30Vd = vec3(dot(V, vSwT), V.y, max(0.08, -dot(V, vSwN)));
            ${bake ? 'r30K = 0.0;' : 'r30K = 1.0 - smoothstep(90.0, 150.0, distance(vSwP, cameraPosition));'}
            if (abs(r30Q.x) < r30Hs.x && abs(r30Q.y) < r30Hs.y) {
                r30Win = 1.0;
                if (r30K > 0.001) {
                    vec2 sh = r30Vd.xy / r30Vd.z * (0.15 * r30K);
                    vec2 q2 = r30Q + sh;
                    vec2 e2 = r30Hs - abs(q2);
                    if (pw.x > 0.45) e2.x = 1.0;      // (a ribbon of windows: no side to the opening between bays)
                    if (min(e2.x, e2.y) < 0.0) {
                        // the reveal: lit from above at the sill, in shade under the head and at the sides; the wall's paint
                        bool vert = e2.y < e2.x;
                        r30Rev = vert ? (q2.y < 0.0 ? 0.92 : 0.42) : 0.6;
                        sh = vert ? vec2(0.0, sign(q2.y) * (r30Hs.y + 0.24) - r30Q.y) : vec2(sign(q2.x) * (r30Hs.x + 0.24) - r30Q.x, 0.0);
                    } else if (e2.y < 0.16 && q2.y > 0.0) r30Rev = -(1.0 - smoothstep(0.0, 0.16, e2.y));      // (the head's shadow on the glass)
                    tc.xy += vec2(sh.x / cs.x / inf.x, -sh.y / cs.y / inf.y);
                }
            }
        }
    }`;
// after the wall's colour (col) is known: glassM, isShop, winId set
const R30_WEATHER = /* glsl */`
    if (vFac.z < 0.5 && isShop < 0.5) {
        float W = max(vFace.x, 0.5), Hh = max(vFace.y, 0.5), x = vFac.x, y = vFac.y;
        float bk = floor(vBox.y * 9973.0) + vFaceId * 17.0;
        float age = 0.45 + 1.1 * fract(vBox.y * 61.7);
        float wallK = 1.0 - smoothstep(0.3, 0.7, glassM);
        float g = 0.0;
        if (r30Hs.x > 0.0 && abs(r30Q.x) < r30Hs.x + 0.06 && r30Q.y < -r30Hs.y) {
            // under a sill: its shadow, and dirt washed down from it in drips of different lengths
            float dy = -r30Q.y - r30Hs.y;
            float cl = hh1(vec3(floor((r30Q.x + 4.0) / 0.13), winId.y + 50.0, bk + winId.x * 3.0));
            g += 0.2 * (1.0 - smoothstep(0.02, 0.16, dy));
            g += (0.08 + 0.2 * cl) * (1.0 - smoothstep(0.0, (0.3 + 1.5 * cl) * age, dy)) * step(0.3, cl);
        }
        // streaks run down from the roof's edge, some long, most short
        float sc = hh1(vec3(floor(x / 0.6), 77.0, bk));
        g += 0.1 * step(0.55, sc) * (1.0 - smoothstep(0.0, (0.3 + 3.5 * sc * sc) * age, Hh - y));
        // the foot: splashed from the pavement, higher here and there
        float fh = 0.45 + 0.7 * hh1(vec3(floor(x / 0.8), 91.0, bk));
        g += 0.22 * (1.0 - smoothstep(0.0, fh, y)) * min(age, 1.2);
        // worn corners: paint and stone chipped light near the edges (near the camera only)
        float ex = min(x, W - x);
        float chip = step(0.7, hh1(vec3(floor(y / 0.17), floor(ex / 0.07), bk + 5.0))) * (1.0 - smoothstep(0.05, 0.32, ex)) * step(y, Hh - 0.1) * r30K;
        col *= 1.0 - clamp(g, 0.0, 0.5) * wallK;
        col = mix(col, col * 1.2 + 0.03, chip * 0.55 * wallK);
        if (r30Rev > 0.0) col *= r30Rev;
        else if (r30Rev < 0.0) col *= 1.0 + r30Rev * 0.45;
    }`;
// at night, in a lit window: h is the pane's hash, wc its light's colour, prof its brightness
const R30_ROOM = /* glsl */`
    if (r30Win > 0.5) {
        vec3 d = r30Vd; vec2 o = r30Q;
        float tz = 3.6 / d.z;
        float tx = abs((sign(d.x) * r30Cs.x * 0.5 - o.x) / (abs(d.x) > 0.001 ? d.x : 0.001));
        float ty = d.y < 0.0 ? (-(r30Hs.y + 0.9) - o.y) / min(d.y, -0.001) : ((r30Hs.y + 0.45) - o.y) / max(d.y, 0.001);
        float t = min(tz, min(tx, ty));
        float depth = d.z * t;
        float surf = t == tz ? 1.0 : t == ty ? (d.y < 0.0 ? 0.5 : 1.2) : 0.75;
        prof = surf * (1.0 - 0.5 * smoothstep(0.5, 3.6, depth)) * (0.85 + 0.3 * fract(h * 3.3));
        float yy = clamp((o.y + r30Hs.y) / (2.0 * r30Hs.y), 0.0, 1.0);
        float hb = fract(h * 23.7);
        if (hb < 0.28) {
            // blinds part way down: the light through the slats
            float down = 0.25 + 0.7 * fract(h * 41.3);
            if (yy > 1.0 - down) { prof = 0.5 * (0.7 + 0.3 * step(0.45, fract(yy * r30Hs.y * 2.0 / 0.07))); wc = mix(wc, vec3(1.0, 0.88, 0.66), 0.5); }
        } else if (hb < 0.55) {
            // curtains drawn to the sides, in a colour
            float cw = 0.2 + 0.25 * fract(h * 53.1);
            if (abs(o.x) > r30Hs.x * (1.0 - cw)) {
                float ci = fract(h * 61.7);
                vec3 cc = ci < 0.25 ? vec3(0.9, 0.35, 0.25) : ci < 0.5 ? vec3(0.4, 0.55, 0.85) : ci < 0.75 ? vec3(0.95, 0.85, 0.55) : vec3(0.45, 0.7, 0.45);
                wc *= cc; prof = 0.55 * (0.85 + 0.15 * sin(o.x * 40.0));
            }
        } else if (hb > 0.93) { wc = mix(wc, vec3(0.45, 0.62, 1.0), 0.75); prof *= 0.75; }      // (the blue of a television)
        else if (hb > 0.6 && hb < 0.8 && t == tz) {
            // (density) someone in the room: a dark figure against the lit back wall
            vec2 bw = o + d.xy * tz;
            float fl = -(r30Hs.y + 0.9), px = (fract(h * 71.3) - 0.5) * r30Cs.x * 0.6;
            float body = step(abs(bw.x - px), 0.22 - 0.06 * smoothstep(fl + 0.9, fl + 1.4, bw.y)) * step(bw.y, fl + 1.45) * step(fl, bw.y);
            float head = step(length(vec2(bw.x - px, bw.y - fl - 1.62)), 0.12);
            prof *= 1.0 - 0.85 * max(body, head);
        }
        // (density) plants on the inside sill of some windows, black against the light
        if (fract(h * 89.1) < 0.22) {
            float px = (fract(h * 37.9) - 0.5) * r30Hs.x * 1.2, yy0 = o.y + r30Hs.y;
            float leaf = step(length(vec2((o.x - px) * 1.3, yy0 - 0.22)), 0.2) + step(abs(o.x - px), 0.1) * step(yy0, 0.14);
            prof *= 1.0 - 0.9 * min(leaf, 1.0);
        }
    }`;

export function unitBox() {
    // x,z in [-0.5,0.5], y in [0,1]; four sides and a roof, no floor.
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    // drop the bottom face (group 3 in BoxGeometry order px nx py ny pz nz)
    const idx = g.index.array;
    const keep = [];
    for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i];
        const ny = g.attributes.normal.getY(a);
        if (ny < -0.5) continue;
        keep.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    g.setIndex(keep);
    g.clearGroups();
    return g;
}

// opts.bake (round 16): for world/facadeplain.js bakeFacadeTiles, the colour and the glass written out unlit
export function facadeMaterial(facadeTex, opts = {}) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.0 });
    mat.userData.uNight = { value: 0 };
    mat.userData.uLit = { value: 0.5 };
    const info = [];
    for (let i = 0; i < FAC_LAYERS; i++) {
        const f = FAC_INFO[i];
        info.push(new THREE.Vector4(f.bays, f.floors, f.bayW, f.floorH));
    }
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFacade = { value: facadeTex };
        if (R30) sh.uniforms.uWin30 = { value: PAINTED_WIN.map((w) => new THREE.Vector4(...w)) };
        sh.uniforms.uInfo = { value: info };
        sh.uniforms.uNight = mat.userData.uNight;
        sh.uniforms.uLit = mat.userData.uLit; sh.uniforms.uLitK = LIT_K;
        Object.assign(sh.uniforms, bakeUniforms());
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aBox;
                attribute float aTint;
                varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId;
                varying vec3 vSwP; flat varying vec3 vSwT; flat varying vec3 vSwN;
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
                    // (round 28) the wall's own axes and the point in the world, for the shop windows' rooms (world/shopwin.js)
                    mat3 swM = mat3(modelMatrix * instanceMatrix);
                    vSwT = normalize(swM * (normal.y > 0.5 ? vec3(1.0, 0.0, 0.0) : abs(normal.x) > 0.5 ? vec3(0.0, 0.0, normal.x) : vec3(-normal.z, 0.0, 0.0)));
                    vSwN = normalize(swM * normal);
                    vSwP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
                }
                ${BAKE_VERT}`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uFacade;
                uniform vec4 uInfo[${FAC_LAYERS}];
                uniform float uNight; uniform float uLit; uniform vec3 uLitK;
                varying vec3 vFac; flat varying vec4 vBox; flat varying float vTint; varying vec2 vFace; flat varying float vFaceId;
                varying vec3 vSwP; flat varying vec3 vSwT; flat varying vec3 vSwN;
                float glassM; vec2 winId; vec2 winFrac; float isShop; vec4 bk;
                ${R30 ? R30_DECL : ''}
                ${BAKE_GLSL}
                // integer hash: the same answer for every pixel of a window
                float hh1(vec3 p) {
                    uvec3 q = uvec3(ivec3(floor(p + 0.5)) + 4096);
                    uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u;
                    h = (h ^ (h >> 16u)) * 2246822519u;
                    h ^= h >> 13u;
                    return float(h & 0xffffffu) / 16777216.0;
                }
                ${SHOPWIN_GLSL}`)
            .replace('#include <map_fragment>', `
                {
                    int st = int(vBox.x + 0.5);
                    float flags = vBox.z;
                    bool shop = mod(flags, 2.0) > 0.5;
                    vec3 tc; vec2 gs;
                    winId = vec2(-1.0);
                    winFrac = vec2(0.5);
                    isShop = 0.0;
                    if (vFac.z > 0.5) {
                        tc = vec3(vFac.xy / 12.0, ${FAC.ROOF}.0); gs = vec2(1.0 / 12.0, -1.0 / 12.0);
                    } else {
                        vec4 inf = uInfo[st];
                        float W = max(vFace.x, 0.5), Hh = max(vFace.y, 0.5), y = vFac.y;
                        if (shop && y < ${SHOP_H.toFixed(2)}) {
                            float nS = max(1.0, floor(W / 9.0 + 0.5));
                            float u = vFac.x / W * nS;
                            float layer = ${FAC.SHOP0}.0 + mod(floor(vBox.y * 37.0 + floor(u) + vFaceId), 4.0);
                            tc = vec3(u, -y / ${SHOP_H.toFixed(2)}, layer);
                            gs = vec2(nS / W, -1.0 / ${SHOP_H.toFixed(2)});
                            isShop = 1.0;
                            winId = vec2(floor(u), -7.0);
                            winFrac = vec2(fract(u), y / ${SHOP_H.toFixed(2)});
                        } else {
                            float y0 = shop ? ${SHOP_H.toFixed(2)} : 0.0;
                            float hgt = max(Hh - y0, 0.5);
                            float nb = max(1.0, floor(W / inf.z + 0.5));
                            float nf = max(1.0, floor(hgt / inf.w + 0.5));
                            float u = vFac.x / W * nb / inf.x;
                            float v = (y - y0) / hgt * nf / inf.y;
                            tc = vec3(u, -v, float(st));
                            gs = vec2(nb / inf.x / W, -nf / inf.y / hgt);
                            winId = vec2(floor(u * inf.x), floor(v * inf.y));
                            winFrac = fract(vec2(u * inf.x, v * inf.y));
                            ${R30 ? R30_WIN(!!opts.bake) : ''}
                        }
                    }
                    vec2 ddx = dFdx(vFac.xy) * gs, ddy = dFdy(vFac.xy) * gs;
                    vec4 fac = textureGrad(uFacade, tc, ddx, ddy);
                    glassM = fac.a;
                    vec3 tint = vec3(vTint, vTint * 0.985 + 0.015, vTint * 0.97 + 0.03);
                    // (round 28, world) painted walls in the colours of a Florida street: cream, terracotta, sage, sky,
                    // salmon, mint, ochre, lilac (two buildings in three; full strength on render and houses, softer on
                    // offices and concrete; brick, glass, sheds and the shop fronts keep their own)
                    if (vFac.z < 0.5 && isShop < 0.5 && (st == 2 || st == 6 || st == 7 || st == 10 || st == 11 || st == 18) && fract(vBox.y * 71.37) > 0.33) {
                        int pi = int(fract(vBox.y * 13.37) * 7.99);
                        vec3 pc = pi == 0 ? vec3(1.04, 0.97, 0.84) : pi == 1 ? vec3(1.06, 0.8, 0.64) : pi == 2 ? vec3(0.86, 0.97, 0.82) : pi == 3 ? vec3(0.82, 0.92, 1.05)
                            : pi == 4 ? vec3(1.07, 0.84, 0.78) : pi == 5 ? vec3(0.8, 1.0, 0.9) : pi == 6 ? vec3(1.07, 0.92, 0.66) : vec3(0.94, 0.87, 1.03);
                        tint *= mix(vec3(1.0), pc, (st == 6 || st == 7 || st == 10) ? 1.0 : 0.6);
                    }
                    vec3 col = fac.rgb * mix(tint, vec3(1.0), glassM);
                    if (vFac.z < 0.5) col *= mix(0.62, 1.0, smoothstep(-0.2, 2.2, vFac.y));
                    ${R30 ? R30_WEATHER : ''}
                    diffuseColor.rgb *= col;
                    if (isShop > 0.5) diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.2, 0.7, glassM);      // (round 28: the shop's room shows through: world/shopwin.js)
                    // (round 12) baked light (world/bakelight.js): occlusion for the ambient light, bounce and night glow given off
                    bk = vFac.z > 0.5 ? vec4(1.0, 0.0, 0.0, 0.0) : nhBake(vFac.x, vFac.y, max(vFace.x, 0.5), max(vFace.y, 0.5), diffuseColor.rgb, st, abs(vFaceId - (floor(flags / 4.0) - 1.0)) < 0.5, vBox.y);
                }`)
            .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= bk.x; reflectedLight.indirectSpecular *= mix(1.0, bk.x, 0.6);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.08, glassM);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.0, isShop > 0.5 ? 0.4 : 0.75, glassM);')
            .replace('#include <emissivemap_fragment>', `
                if (isShop > 0.5 && glassM > 0.2) {
                    // (round 28) a real shop behind the glass (world/shopwin.js), instead of one flat colour
                    float W = max(vFace.x, 0.5), nS = max(1.0, floor(W / 9.0 + 0.5)), bw = W / nS;
                    vec3 V = normalize(vSwP - cameraPosition);
                    vec3 vv = vec3(dot(V, vSwT), V.y, -dot(V, vSwN));
                    float hb = hh1(vec3(winId.x, -7.0, floor(vBox.y * 9973.0) + vFaceId * 17.0));
                    totalEmissiveRadiance += nhShopWin(vec2((winFrac.x - 0.5) * bw, vFac.y), vv, bw, hb, uNight, 1.0) * smoothstep(0.2, 0.7, glassM) * mix(0.15, 0.42, uNight);
                } else if (glassM > 0.4 && winId.x >= 0.0) {
                    float h = hh1(vec3(winId, floor(vBox.y * 9973.0) + vFaceId * 17.0));
                    float flags = vBox.z;
                    float industrial = step(1.5, mod(flags, 4.0));
                    float share = isShop > 0.5 ? 0.7 : uLit * (1.0 - 0.75 * industrial) * mix(uLitK.x, uLitK.y, smoothstep(5.0, 30.0, vFace.y));      // (more lit in the city's tall blocks, fewer in a farmhouse; round 22: by the city's night, world/nightlit.js)
                    share = max(share, step(15.5, mod(flags, 32.0)) * uLitK.z);      // (round 22: a nightlife building stays lit)
                    float lit = step(h, share);
                    vec3 wc = mix(vec3(1.0, 0.7, 0.38), vec3(0.75, 0.84, 1.0), step(0.75, fract(h * 13.7)));
                    wc = mix(wc, vec3(1.0, 0.82, 0.55), isShop);
                    // rooms are not evenly lit: brighter towards the top of a window, curtains in some
                    vec2 cell = fract(vFac.xy * 0.5);
                    float b = (0.25 + 0.55 * fract(h * 7.31)) * (isShop > 0.5 ? 0.55 : 0.75);
                    float curtain = step(0.6, fract(h * 5.13)) * (0.45 + 0.55 * step(0.5, winFrac.x));
                    float prof = (0.7 + 0.45 * winFrac.y) * (curtain > 0.0 ? curtain : 1.0);
                    ${R30 ? R30_ROOM : ''}
                    totalEmissiveRadiance += wc * lit * uNight * smoothstep(0.5, 0.95, glassM) * b * prof * 1.1;
                }
                totalEmissiveRadiance += bk.yzw * (1.0 - glassM * 0.8);`);
        if (opts.bake) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), glassM * 0.75);');
    };
    if (opts.bake) mat.customProgramCacheKey = () => 'nh-facade-lite-bake';
    return mat;
}

export function buildBuildings(content, facadeTex) {
    const list = content.boxes;
    const geo = unitBox();
    const mat = facadeMaterial(facadeTex);
    const n = list.length;
    geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    addBakeAttributes(geo, n);      // (round 12)
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    return { mesh, mat, items: list };
}
