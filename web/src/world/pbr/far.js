// The material of the far ring (world/farring.js): what is drawn beyond the land that is
// built in detail. A plain lit material with vertex or instance colours, with two things
// of its own:
//   - the haze never hides it completely (fog is capped), so that with a short draw
//     distance there is still a pale horizon with hills, a skyline and woods on it;
//   - it gives way, by the same dither the detailed materials fade out with, where the
//     detailed land stands (uniform uFarNear: start and end of the band, metres).
// Kept in this folder with the other material helpers so that a renderer upgrade finds it.

import * as THREE from 'three';

export const FAR = { near: { value: [1e6, 1e6 + 1] }, cap: { value: 0.86 } };

// opts.canopy: vertices with aCanopy rise into a dark canopy beyond uFarNear (woods);
// opts.instanced: the dither band is measured to each instance, not each pixel.
export function farMaterial(opts = {}) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: !opts.instanced, color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFarNear = FAR.near;
        sh.uniforms.uFogCap = FAR.cap;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\nuniform vec2 uFarNear; varying float vFarD;${opts.canopy ? '\nattribute float aCanopy;' : ''}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                {
                    ${opts.instanced ? 'vFarD = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz);' : 'vFarD = distance(cameraPosition.xz, (modelMatrix * vec4(position, 1.0)).xz);'}
                    ${opts.canopy ? `float lift = aCanopy * smoothstep(uFarNear.x, uFarNear.y + 200.0, vFarD);
                    transformed.y += 9.0 * lift;
                    #ifdef USE_COLOR
                        vColor.rgb = mix(vColor.rgb, vec3(0.10, 0.19, 0.09), 0.85 * lift);
                    #endif` : ''}
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec2 uFarNear; uniform float uFogCap; varying float vFarD;')
            .replace('#include <map_fragment>', `#include <map_fragment>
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
    mat.customProgramCacheKey = () => `nh-far-${opts.canopy ? 1 : 0}${opts.instanced ? 1 : 0}${opts.dither ? 1 : 0}`;
    return mat;
}
