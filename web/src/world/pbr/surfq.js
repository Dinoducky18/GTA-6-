// Round 19 (surfaces): the settings of the surface work that follow the quality preset, in one place.
//
//   uAntiRep   anti-repetition of the photographed ground (hex-tile sampling, NH_HEX_GLSL in inject.js):
//              x natural ground (lawn, dry grass, forest floor, sand, dirt, mud, gravel, rock),
//              y the asphalt of the roads and the farm tracks, z wear at the roads' edges (grime in the gutter,
//              ravelled asphalt along the kerb: no texture read more), w hex cells per texture tile.
//              The texture is read three times, each time shifted and turned by a random amount for its own
//              hexagonal cell, and the three are blended with sharp weights, so the eye finds no grid. Only
//              the cells that matter are read (a weight under 4 % is skipped), so most pixels pay one read, the
//              cells' borders two and only their corners three.
//   uWallAge   weathering of the walls (world/pbr/facade.js): x rising damp at the foot (a dark, slightly green
//              tide line), y how much each building's own age varies its grime, leaks and damp, z rust stains
//              under the painted air-conditioning units and the downpipe brackets, w large, slow patches of
//              lighter and darker wall (sun-bleached, re-painted) that break up long walls.
//
// Everything is a uniform: changing the level in play changes numbers, never a shader (nothing is compiled
// mid-play). Low and Very low keep their round-16 look (all 0). The desktop HD edition
// (window.__NH_EDITION === 'hd', branch sbs-hd-assets) is Full's code at Ultra and takes the 'hd' row there.

import * as THREE from 'three';

const ED = typeof window !== 'undefined' ? window.__NH_EDITION : '';
export const IS_HD = ED === 'hd';

// [anti-rep ground, anti-rep roads, road edges, hex cells per tile], [damp, age, rust, macro]
export const SURF_Q = {
    verylow: [[0, 0, 0, 0.55], [0, 0, 0, 0]],
    low: [[0, 0, 0, 0.55], [0, 0, 0, 0]],
    medium: [[0, 0, 1, 0.55], [1, 1, 1, 1]],
    high: [[1, 0, 1, 0.55], [1, 1, 1, 1]],
    ultra: [[1, 1, 1, 0.55], [1, 1, 1, 1]],
    hd: [[1, 1, 1, 0.6], [1, 1, 1, 1]],
};
// (round 30, sbs-r30-graphics) less visible tiling in Light and Full: the natural ground's anti-repetition from Medium up and
// the roads' asphalt from High up (they repeated in a grid along a long straight street). Numbers only: no shader is
// built. The Mini edition keeps the rows above (its Modern look draws Medium with painted textures).
if (ED !== 'mini') { SURF_Q.medium[0][0] = 1; SURF_Q.high[0][1] = 1; }

export const SURFQ = {
    uniforms: {
        uAntiRep: { value: new THREE.Vector4(0, 0, 0, 0.55) },
        uWallAge: { value: new THREE.Vector4(0, 0, 0, 0) },
    },
    level: 'medium',
};
// (for the tests: web/test/r19cost.mjs switches the features off one at a time)
if (typeof window !== 'undefined') window.__NH_SURFQ = SURFQ;

export function surfRow(level) {
    const L = level === 'ultra' && IS_HD ? 'hd' : level;
    return SURF_Q[L] || SURF_Q.medium;
}

// on: false when the frame floor has taken the walls' detail away (the same switch as the near detail)
export function setSurfaceQuality(level, on = true) {
    const [a, w] = surfRow(level);
    SURFQ.level = level;
    SURFQ.uniforms.uAntiRep.value.set(on ? a[0] : 0, on ? a[1] : 0, a[2], a[3]);
    SURFQ.uniforms.uWallAge.value.set(w[0], w[1], w[2], on ? w[3] : 0);
}

// (round 19) Sharper signs and shop boards at an angle: their atlases' anisotropic filtering by the quality the game
// was started at (set when the atlas is made: a change of level in play keeps it, as nothing is sent again).
const SIGN_ANISO = { verylow: 4, low: 4, medium: 8, high: 16, ultra: 16 };
export function signAniso(level, renderer) {
    const max = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 4;
    return Math.max(1, Math.min(max, SIGN_ANISO[level] || 4));
}
