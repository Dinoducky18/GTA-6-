// The material of the far ring (world/farring.js): what is drawn beyond the land that is
// built in detail. A plain lit material with vertex or instance colours, with two things
// of its own:
//   - the haze never hides it completely (fog is capped), so that with a short draw
//     distance there is still a pale horizon with hills, a skyline and woods on it;
//   - it gives way, by the same dither the detailed materials fade out with, where the
//     detailed land stands (uniform uFarNear: start and end of the band, metres).
// Kept in this folder with the other material helpers so that a renderer upgrade finds it.

import * as THREE from 'three';

// night: how dark it is (0 to 1); win: 1 draws the skyline's windows (a grid of panes on every wall, a share of them lit at night), 0 plain boxes
export const FAR = { near: { value: [1e6, 1e6 + 1] }, cap: { value: 0.86 }, night: { value: 0 }, win: { value: 1 } };

// opts.canopy: vertices with aCanopy rise into a dark canopy beyond uFarNear (woods);
// opts.instanced: the dither band is measured to each instance, not each pixel;
// opts.windows: (instanced boxes) the walls carry a grid of window panes, a share lit at night, so a far tower is not a plain block.
export function farMaterial(opts = {}) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: !opts.instanced, color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFarNear = FAR.near;
        sh.uniforms.uFogCap = FAR.cap;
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
            .replace('#include <common>', `#include <common>\nuniform vec2 uFarNear; uniform float uFogCap; varying float vFarD;${opts.windows ? '\nuniform float uFarNight; uniform float uFarWin; varying vec3 vWF; varying float vWS; float farLit;\nfloat fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }' : ''}`)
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
            .replace('#include <fog_fragment>', `
                #ifdef USE_FOG
                    #ifdef FOG_EXP2
                        float farFog = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
                    #else
                        float farFog = smoothstep(fogNear, fogFar, vFogDepth);
                    #endif
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(farFog, uFogCap));
                #endif`);
    };
    mat.customProgramCacheKey = () => `nh-far-${opts.canopy ? 1 : 0}${opts.instanced ? 1 : 0}${opts.dither ? 1 : 0}${opts.windows ? 1 : 0}`;
    return mat;
}
