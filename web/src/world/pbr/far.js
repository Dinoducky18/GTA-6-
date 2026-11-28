// The material of the far ring (world/farring.js): what is drawn beyond the land that is
// built in detail. A plain lit material with vertex or instance colours, with two things
// of its own:
//   - the haze never hides it completely (fog is capped), so that with a short draw
//     distance there is still a pale horizon with hills, a skyline and woods on it;
//   - it gives way, by the same dither the detailed materials fade out with, where the
//     detailed land stands (uniform uFarNear: start and end of the band, metres).
// Kept in this folder with the other material helpers so that a renderer upgrade finds it.

import * as THREE from 'three';
import { FAC_INFO, FAC_LAYERS, SHOP_H, FAC } from '../styles.js';

// night: how dark it is (0 to 1); win: 1 draws the skyline's windows (a grid of panes on every wall, a share of them lit at night), 0 plain boxes
// lit: the share of windows lit (as the near facade's uLit); haze: [start, end] metres of the extra aerial perspective (far colours
// lose saturation and drift to the haze colour, still under the cap)
export const FAR = { near: { value: [1e6, 1e6 + 1] }, cap: { value: 0.8 }, night: { value: 0 }, win: { value: 1 }, lit: { value: 0.3 }, haze: { value: [900, 7000] } };

// The aerial perspective of everything far (round 9): beyond haze.x the colour loses up to 40 % of its saturation and takes a
// little of the haze colour, so distance reads as distance; then the capped fog of the far ring (never more than uFogCap).
const FAR_FOG = `
                #ifdef USE_FOG
                    #ifdef FOG_EXP2
                        float farFog = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
                    #else
                        float farFog = smoothstep(fogNear, fogFar, vFogDepth);
                    #endif
                    {
                        float aer = smoothstep(uFarHaze.x, uFarHaze.y, vFarD);
                        float lum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(lum), fogColor * (0.55 + 0.45 * lum / max(dot(fogColor, vec3(0.2126, 0.7152, 0.0722)), 1e-3)), 0.3), 0.4 * aer);
                    }
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(farFog, uFogCap));
                #endif`;

// opts.canopy: vertices with aCanopy rise into a dark canopy beyond uFarNear (woods);
// opts.instanced: the dither band is measured to each instance, not each pixel;
// opts.windows: (instanced boxes) the walls carry a grid of window panes, a share lit at night, so a far tower is not a plain block.
export function farMaterial(opts = {}) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: !opts.instanced, color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFarNear = FAR.near;
        sh.uniforms.uFogCap = FAR.cap;
        sh.uniforms.uFarHaze = FAR.haze;
        if (opts.windows) { sh.uniforms.uFarNight = FAR.night; sh.uniforms.uFarWin = FAR.win; }
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\nuniform vec2 uFarNear; varying float vFarD;${opts.canopy ? '\nattribute float aCanopy;' : ''}${opts.windows ? '\nvarying vec3 vWF; varying float vWS;' : ''}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    ${opts.instanced ? 'vFarD = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz);' : 'vFarD = distance(cameraPosition.xz, (modelMatrix * vec4(position, 1.0)).xz);'}
                    ${opts.windows ? `vec3 wsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                    if (normal.y > 0.5) vWF = vec3(0.0, 0.0, 1.0);
                    else if (abs(normal.x) > 0.5) vWF = vec3((position.z * normal.x + 0.5) * wsc.z, position.y * wsc.y, 0.0);
                    else vWF = vec3((-position.x * normal.z + 0.5) * wsc.x, position.y * wsc.y, 0.0);
                    vWS = fract(instanceMatrix[3].x * 0.0137 + instanceMatrix[3].z * 0.0291) * 17.0 + normal.x * 3.0 + normal.z * 5.0;` : ''}
                    ${opts.canopy ? `float lift = aCanopy * smoothstep(uFarNear.x, uFarNear.y + 200.0, vFarD);
                    transformed.y += 9.0 * lift;
                    #ifdef USE_COLOR
                        vColor.rgb = mix(vColor.rgb, vec3(0.10, 0.19, 0.09), 0.85 * lift);
                    #endif` : ''}
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform vec2 uFarNear; uniform float uFogCap; uniform vec2 uFarHaze; varying float vFarD;${opts.windows ? '\nuniform float uFarNight; uniform float uFarWin; varying vec3 vWF; varying float vWS; float farLit;\nfloat fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }' : ''}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                ${opts.windows ? 'totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * farLit * uFarNight * 0.9;' : ''}`)
            .replace('#include <map_fragment>', `#include <map_fragment>
                ${opts.windows ? `farLit = 0.0;
                if (uFarWin > 0.5 && vWF.z < 0.5) {
                    // panes: 3.4 m by 3.7 m, the glass a little darker than the wall, a third of them lit in the evening
                    vec2 wc = vec2(vWF.x / 3.4, vWF.y / 3.7), wi = floor(wc), wf = fract(wc);
                    float inW = step(0.14, wf.x) * step(wf.x, 0.86) * step(0.2, wf.y) * step(wf.y, 0.82);
                    float wh = fh(wi + vWS);
                    diffuseColor.rgb *= 1.0 - 0.42 * inW * (0.6 + 0.4 * wh);
                    diffuseColor.rgb *= 0.9 + 0.1 * step(0.2, wf.y);
                    farLit = inW * step(wh, 0.34);
                }` : ''}
                ${opts.dither ? `{
                    float farK = smoothstep(uFarNear.x, uFarNear.y, vFarD);
                    if (farK < 0.001 || (farK < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < 1.0 - farK)) discard;
                }` : ''}`)
            .replace('#include <fog_fragment>', FAR_FOG);
    };
    mat.customProgramCacheKey = () => `nh-far2-${opts.canopy ? 1 : 0}${opts.instanced ? 1 : 0}${opts.dither ? 1 : 0}${opts.windows ? 1 : 0}`;
    return mat;
}

// The skyline's buildings with their real walls (round 9): the boxes of the far ring drawn with a small baked copy of the
// facade texture array (one 64 px layer per style, world/farring.js bakeFarFacade) and the very window maths of the near
// facade (world/buildings.js facadeMaterial): the same number of bays and storeys on every wall, the shop band on the
// ground floor of busy streets, the roof's colour, and at night the same share of windows lit, picked by the same hash of
// the window, so a tower 1.5 km off has its lit windows where the near tower has them. Instanced attributes as the near
// field's: aBox (style, seed, flags, bury), aTint.
// The hand-over is a cross-dissolve: the near facade keeps a pixel when its hash is under 1 - k, this one when it is not
// (k measured per pixel on both sides, over the band uFarNear), so no pixel is drawn twice or left empty.
// Copies nearer than the band are collapsed in the vertex shader (no pixels at all, not even discarded ones).
export function farFacadeMaterial(tex) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const info = [];
    for (let i = 0; i < FAC_LAYERS; i++) { const f = FAC_INFO[i]; info.push(new THREE.Vector4(f.bays, f.floors, f.bayW, f.floorH)); }
    mat.userData.uFarFac = { value: tex };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFarNear = FAR.near; sh.uniforms.uFogCap = FAR.cap; sh.uniforms.uFarHaze = FAR.haze;
        sh.uniforms.uFarNight = FAR.night; sh.uniforms.uFarWin = FAR.win; sh.uniforms.uFarLit = FAR.lit;
        sh.uniforms.uFarFac = mat.userData.uFarFac; sh.uniforms.uInfo = { value: info };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                uniform vec2 uFarNear; attribute vec4 aBox; attribute float aTint;
                varying vec3 vFac; varying vec2 vFarP; flat varying vec4 vBox; flat varying float vTint; flat varying vec2 vFace; flat varying float vFaceId; varying float vFarD;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                    vec3 lp = position; float bury = aBox.w;
                    if (normal.y > 0.5) { vFac = vec3(lp.x * sc.x, lp.z * sc.z, 1.0); vFace = sc.xz; vFaceId = 4.0; }
                    else if (abs(normal.x) > 0.5) { vFac = vec3((lp.z * normal.x + 0.5) * sc.z, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.z, sc.y - bury); vFaceId = normal.x > 0.0 ? 1.0 : 3.0; }
                    else { vFac = vec3((-lp.x * normal.z + 0.5) * sc.x, lp.y * sc.y - bury, 0.0); vFace = vec2(sc.x, sc.y - bury); vFaceId = normal.z > 0.0 ? 2.0 : 0.0; }
                    vBox = aBox; vTint = aTint;
                    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
                    vFarP = wp.xz;
                    // the copy's far edge: nearer than the band's start, it is wholly the near facade's
                    vFarD = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz) + 0.5 * max(sc.x, sc.z);
                }`)
            .replace('#include <fog_vertex>', `#include <fog_vertex>
                if (vFarD < uFarNear.x) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform vec2 uFarNear; uniform float uFogCap; uniform vec2 uFarHaze; uniform float uFarNight; uniform float uFarWin; uniform float uFarLit;
                uniform highp sampler2DArray uFarFac; uniform vec4 uInfo[${FAC_LAYERS}];
                varying vec3 vFac; varying vec2 vFarP; flat varying vec4 vBox; flat varying float vTint; flat varying vec2 vFace; flat varying float vFaceId; varying float vFarD;
                float glassM; vec2 winId; vec2 winFrac; float isShop;
                float hh1(vec3 p) {
                    uvec3 q = uvec3(ivec3(floor(p + 0.5)) + 4096);
                    uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u;
                    h = (h ^ (h >> 16u)) * 2246822519u;
                    h ^= h >> 13u;
                    return float(h & 0xffffffu) / 16777216.0;
                }`)
            .replace('#include <map_fragment>', `
                {
                    float pd = distance(cameraPosition.xz, vFarP);
                    float farK = smoothstep(uFarNear.x, uFarNear.y, pd);
                    if (farK < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < 1.0 - farK) discard;
                    int st = int(vBox.x + 0.5);
                    bool shop = mod(vBox.z, 2.0) > 0.5;
                    vec3 tc; vec2 gs;
                    winId = vec2(-1.0); winFrac = vec2(0.5); isShop = 0.0;
                    if (vFac.z > 0.5) { tc = vec3(vFac.xy / 12.0, ${FAC.ROOF}.0); gs = vec2(1.0 / 12.0, -1.0 / 12.0); }
                    else {
                        vec4 inf = uInfo[st];
                        float W = max(vFace.x, 0.5), Hh = max(vFace.y, 0.5), y = vFac.y;
                        if (shop && y < ${SHOP_H.toFixed(2)}) {
                            float nS = max(1.0, floor(W / 9.0 + 0.5)), u = vFac.x / W * nS;
                            tc = vec3(u, -y / ${SHOP_H.toFixed(2)}, ${FAC.SHOP0}.0 + mod(floor(vBox.y * 37.0 + floor(u) + vFaceId), 4.0));
                            gs = vec2(nS / W, -1.0 / ${SHOP_H.toFixed(2)});
                            isShop = 1.0; winId = vec2(floor(u), -7.0); winFrac = vec2(fract(u), y / ${SHOP_H.toFixed(2)});
                        } else {
                            float y0 = shop ? ${SHOP_H.toFixed(2)} : 0.0, hgt = max(Hh - y0, 0.5);
                            float nb = max(1.0, floor(W / inf.z + 0.5)), nf = max(1.0, floor(hgt / inf.w + 0.5));
                            float u = vFac.x / W * nb / inf.x, v = (y - y0) / hgt * nf / inf.y;
                            tc = vec3(u, -v, float(st));
                            gs = vec2(nb / inf.x / W, -nf / inf.y / hgt);
                            winId = vec2(floor(u * inf.x), floor(v * inf.y)); winFrac = fract(vec2(u * inf.x, v * inf.y));
                        }
                    }
                    vec4 fac = textureGrad(uFarFac, tc, dFdx(vFac.xy) * gs, dFdy(vFac.xy) * gs);
                    // (plainer walls when the frame floor has taken the walls' detail away: the mean colour of the layer)
                    if (uFarWin < 0.5) fac = textureLod(uFarFac, vec3(0.5, 0.5, tc.z), 8.0);
                    glassM = fac.a;
                    vec3 tint = vec3(vTint, vTint * 0.985 + 0.015, vTint * 0.97 + 0.03);
                    vec3 col = fac.rgb * mix(tint, vec3(1.0), glassM);
                    if (vFac.z < 0.5) col *= mix(0.62, 1.0, smoothstep(-0.2, 2.2, vFac.y));
                    // glass seen from afar mirrors the bright sky a little (the near facade's reflection, as a lift)
                    col = mix(col, col * 0.7 + vec3(0.1, 0.13, 0.17), glassM * 0.6);
                    diffuseColor.rgb *= col;
                }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                if (winId.x >= 0.0) {
                    float h = hh1(vec3(winId, floor(vBox.y * 9973.0) + vFaceId * 17.0));
                    // a window under a pixel: the mip has blurred its glass into the wall, so the lit share is drawn as its
                    // average over the wall (the glass share of the style, uInfo-free: the layer's mean alpha)
                    float sub = clamp(length(fwidth(winId + winFrac)) * 1.5 - 0.5, 0.0, 1.0);
                    float gl = mix(smoothstep(0.5, 0.95, glassM) * step(0.4, glassM), clamp(glassM * 1.8, 0.0, 1.0), sub);
                    float industrial = step(1.5, mod(vBox.z, 4.0));
                    float share = isShop > 0.5 ? 0.7 : uFarLit * (1.0 - 0.75 * industrial) * mix(0.55, 1.25, smoothstep(5.0, 30.0, vFace.y));
                    vec3 wc = mix(vec3(1.0, 0.7, 0.38), vec3(0.75, 0.84, 1.0), step(0.75, fract(h * 13.7)));
                    wc = mix(wc, vec3(1.0, 0.82, 0.55), isShop);
                    // (the room's light averaged over the window: a far window is a pixel or two)
                    float b = (0.25 + 0.55 * fract(h * 7.31)) * (isShop > 0.5 ? 0.55 : 0.75) * 0.85;
                    float on = mix(step(h, share), share * 1.15, sub);
                    totalEmissiveRadiance += mix(wc, vec3(1.0, 0.76, 0.48), sub) * on * uFarNight * gl * mix(b, 0.42, sub) * 1.5;
                }`)
            .replace('#include <fog_fragment>', FAR_FOG);
    };
    mat.customProgramCacheKey = () => 'nh-far-facade';
    return mat;
}
