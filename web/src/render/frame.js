// What a frame shares with shaders that are not part of the pipeline: the sea reads the
// scene behind it (refraction) and the environment map; the pipeline fills these in.
// A module of its own so that world code can use them without knowing the pipeline.

import * as THREE from 'three';

export const FRAME = {
    uniforms: {
        nhSceneCopy: { value: null },                       // the opaque scene, copied just before the sea is drawn
        nhSceneSt: { value: new THREE.Vector4(0, 0, 1, 1) },  // 1 / its size in texels (xy), the last used texel centre (zw)
        nhRefract: { value: 0 },                            // 1 when the copy is there this frame
        nhEnv: { value: null },                             // the environment map (render/envprobe.js)
        nhEnvK: { value: 1 },                               // its brightness (scene.environmentIntensity)
    },
    // Set by the pipeline: copies the scene target as it is now. The sea calls it from
    // onBeforeRender, when everything opaque has been drawn.
    copyScene: null,
};
