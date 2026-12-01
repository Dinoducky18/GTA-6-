// Round 19 (surfaces): the look of the trees' leaves beyond their textures, shared by the near trees
// (world/city.js leafMat), the far tree cards (world/impostor.js) and the grass (world/pbr/clutter.js).
//
//   per-tree tint   every tree its own shade of green from a hash of where it stands: lighter, darker,
//                   warmer, cooler. The near tree and its far card compute the same number, so a tree keeps
//                   its colour when it changes level of detail.
//   season          LEAF_SEASON.value: x dryness (Miami's dry season, November to April: some trees a little
//                   yellower and duller), y autumn (only when a temperate season is chosen in the weather
//                   settings: a share of the trees turns yellow, orange and red). Set by the weather each frame
//                   (world/weather/weather.js) from the calendar; a uniform, nothing is compiled.
//   flutter         a small, quick movement of every leaf card along its normal, above the trunk, stronger in a
//                   wind (the whole-tree sway of round 5 stays as it was).
// Not in the Mini edition (its leaves keep their round-15 look).

import * as THREE from 'three';
import { MINI } from '../core/edition.js';

export const LEAF_SEASON = { value: new THREE.Vector2(0, 0) };
export const FOLIAGE_ON = !MINI;

// Miami's calendar: the dry season peaks in February (day ~45), the wet in August.
export function setLeafSeason(doy, season = 'auto') {
    const TAU = Math.PI * 2;
    const dry = Math.max(0, Math.cos(TAU * (doy - 45) / 365));
    const autumn = season === 'autumn' ? 1 : season === 'winter' ? 0.55 : season === 'auto' ? 0 : 0;
    LEAF_SEASON.value.set(season === 'auto' ? dry * 0.8 : (season === 'summer' ? 0.35 : 0.1), autumn);
}

// vertex: after the sway (inside a block that has ip, the tree's place, and s, the wind's strength)
export const TREE_TINT_DECL = /* glsl */`uniform vec2 uLeafSeason; varying vec3 vTreeTint;`;
export const TREE_TINT_VERT = /* glsl */`
    {
        float th = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453), th2 = fract(th * 7.13 + 0.17);
        // from a dark blue-green to a light yellow-green, an independent brightness, and one tree in eight an olive or bronze green
        vec3 tt = mix(vec3(0.72, 0.88, 0.7), vec3(1.22, 1.14, 0.8), th);
        tt *= 0.82 + 0.34 * th2;
        tt = mix(tt, vec3(1.18, 1.02, 0.66), step(0.875, fract(th * 13.7 + th2)) * 0.8);
        tt = mix(tt, tt * vec3(1.16, 1.02, 0.66), uLeafSeason.x * step(0.45, th2) * 0.55);
        vec3 au = th2 < 0.35 ? vec3(1.7, 1.15, 0.3) : th2 < 0.7 ? vec3(1.75, 0.78, 0.25) : vec3(1.6, 0.45, 0.25);
        tt = mix(tt, au, uLeafSeason.y * step(0.3, th) * 0.85);
        vTreeTint = tt;
    }`;
export const LEAF_FLUTTER_VERT = /* glsl */`
    {
        float fl = sin(uTime * 7.3 + dot(position, vec3(3.1, 2.7, 4.3)) + ip.x * 0.3) * (0.012 + 0.045 * min(s, 1.5)) * smoothstep(1.5, 4.0, position.y);
        transformed += objectNormal * fl;
    }`;
export const TREE_TINT_FRAG_DECL = /* glsl */`varying vec3 vTreeTint;`;
export const TREE_TINT_FRAG = /* glsl */`diffuseColor.rgb *= vTreeTint;`;
