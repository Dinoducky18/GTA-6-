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
// (round 22: the seasons of a city, world/season.js) x bare (the share of a deciduous tree's leaves that are down),
// y blossom, z 1 when only deciduous trees follow the season (a city) or 0 (Miami: every tree takes the autumn tint
// of the Season setting, as before), w unused. All zero in Miami: its trees are drawn exactly as they were.
export const LEAF_SEASON2 = { value: new THREE.Vector4(0, 0, 0, 0) };
// (round 22) a city's season: autumn colour, bare trees, blossom (world/weather/weather.js calls it each frame)
export function setCitySeason(st) {
    LEAF_SEASON.value.set(0.12 + 0.6 * st.winter * (st.leaves ? 1 : 0.35), st.autumn);
    LEAF_SEASON2.value.set(st.bare, st.blossom, 1, 0);
}
// (round 22) which tree types lose their leaves: a float per vertex of a crown's geometry (1 deciduous, 0 evergreen),
// read by the tint below. Call it on every geometry drawn with the leaves' or the far cards' material. `scale`: how
// many times finer the clumps of leaves are cut (a far card's picture is a small part of its texture).
export function markDeciduous(geo, on, scale = 1) {
    const n = geo.attributes.position.count, a = new Float32Array(n).fill(on ? Math.max(1, scale) : 0);
    // (a near crown is leaf cards of six vertices each, not indexed: each card gets a number of its own, 1 to 1.49, so that
    // a bare tree can drop whole cards in the vertex stage and their pixels are never drawn; a far card's value is its
    // clump scale, 2 and more)
    if (on && scale === 1 && !geo.index && n % 6 === 0) for (let i = 0; i < n; i++) { const c = Math.floor(i / 6), h = Math.sin(c * 127.1 + 3.7) * 43758.5453; a[i] = 1 + (h - Math.floor(h)) * 0.49; }
    geo.setAttribute('aDecid', new THREE.BufferAttribute(a, 1));
    return geo;
}
export const FOLIAGE_ON = !MINI;

// Miami's calendar: the dry season peaks in February (day ~45), the wet in August.
export function setLeafSeason(doy, season = 'auto') {
    const TAU = Math.PI * 2;
    const dry = Math.max(0, Math.cos(TAU * (doy - 45) / 365));
    const autumn = season === 'autumn' ? 1 : season === 'winter' ? 0.55 : season === 'auto' ? 0 : 0;
    LEAF_SEASON.value.set(season === 'auto' ? dry * 0.8 : (season === 'summer' ? 0.35 : 0.1), autumn);
}

// vertex: after the sway (inside a block that has ip, the tree's place, and s, the wind's strength)
export const TREE_TINT_DECL = /* glsl */`uniform vec2 uLeafSeason; uniform vec4 uLeafSeason2; attribute float aDecid; varying vec3 vTreeTint; varying vec3 vBare; varying vec4 vSeason;`;
export const TREE_TINT_VERT = /* glsl */`
    {
        float th = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453), th2 = fract(th * 7.13 + 0.17);
        // from a dark blue-green to a light yellow-green, an independent brightness, and one tree in eight an olive or bronze green
        vec3 tt = mix(vec3(0.72, 0.88, 0.7), vec3(1.22, 1.14, 0.8), th);
        tt *= 0.82 + 0.34 * th2;
        tt = mix(tt, vec3(1.18, 1.02, 0.66), step(0.875, fract(th * 13.7 + th2)) * 0.8);
        tt = mix(tt, tt * vec3(1.16, 1.02, 0.66), uLeafSeason.x * step(0.45, th2) * 0.55);
        vec3 au = th2 < 0.35 ? vec3(1.7, 1.15, 0.3) : th2 < 0.7 ? vec3(1.75, 0.78, 0.25) : vec3(1.6, 0.45, 0.25);
        // (Miami, with the Season setting on autumn: the round-19 tint of every tree; a city colours its leaves below)
        tt = mix(tt, au, uLeafSeason.y * step(0.3, th) * 0.85 * (1.0 - uLeafSeason2.z));
        vTreeTint = tt;
        // (round 22) a city's season on its deciduous trees (world/season.js): the leaf's own colour is replaced, by
        // how bright it is, with the season's (a green texture cannot be multiplied into red or white):
        // autumn yellow, orange or red, each tree at its own time; blossom white or pink on about half of them; the
        // last brown leaves of a bare tree. vBare: how much of the crown is down, a number of its own for the tree
        // and the card, and how fine the clumps are cut.
        float dcd = step(0.5, aDecid) * uLeafSeason2.z;
        vec3 auc = th2 < 0.35 ? vec3(0.98, 0.66, 0.1) : th2 < 0.7 ? vec3(0.95, 0.4, 0.07) : vec3(0.74, 0.15, 0.07);
        vec4 sc = vec4(auc, smoothstep(th * 0.55, th * 0.55 + 0.45, uLeafSeason.y) * step(0.12, th) * 0.92 * dcd);
        float blo = uLeafSeason2.y * step(0.45, fract(th2 * 3.7 + th)) * dcd;
        // (blossom is told from the other colours by an alpha above 1: it is laid on brighter, see the fragment's lines)
        if (blo > 0.0) sc = vec4(fract(th * 5.3) < 0.5 ? vec3(1.0, 0.6, 0.78) : vec3(1.0, 0.97, 0.94), 1.0 + blo * 0.9);
        float bare = uLeafSeason2.x * dcd;
        // (each tree drops its leaves at its own time: the early ones are bare when the late ones have just turned)
        float mine = smoothstep(th2 * 0.5, th2 * 0.5 + 0.5, bare);
        if (bare > 0.0) sc = mix(sc, vec4(0.46, 0.3, 0.15, 0.92), mine);
        vSeason = sc;
        // (a near crown drops whole cards: collapsed to a point here, they cost no pixel; the cards that stay lose a few
        // clumps. A far card, three quads a tree, is thinned by clumps alone)
        float near = step(aDecid, 1.5);
        if (near > 0.5 && dcd > 0.5 && (aDecid - 1.0) * 2.04 < mine * 0.88) transformed = vec3(0.0);
        vBare = vec3(mine * mix(0.9 + 0.06 * th, 0.3, near), th * 17.0, 4.0 * max(aDecid, 1.0));
    }`;
export const LEAF_FLUTTER_VERT = /* glsl */`
    {
        float fl = sin(uTime * 7.3 + dot(position, vec3(3.1, 2.7, 4.3)) + ip.x * 0.3) * (0.012 + 0.045 * min(s, 1.5)) * smoothstep(1.5, 4.0, position.y);
        transformed += objectNormal * fl;
    }`;
export const TREE_TINT_FRAG_DECL = /* glsl */`varying vec3 vTreeTint; varying vec3 vBare; varying vec4 vSeason;`;
// (round 22: the season's colour on the leafy texels, and a bare tree's leaves gone in clumps; a trunk painted on a far
// card is brown, not green, and is left as it is)
export const TREE_TINT_FRAG = /* glsl */`
    {
        float leafy = step(diffuseColor.r * 0.98, diffuseColor.g);
        if (vBare.x > 0.0 && leafy > 0.5) {
            if (fract(sin(dot(floor(vMapUv * vBare.z) + vBare.y, vec2(12.9898, 78.233))) * 43758.5453) < vBare.x) discard;
        }
        float lm = min(max(diffuseColor.g, diffuseColor.r) * 2.4, 1.25);
        float blo = step(1.0, vSeason.a);
        // (petals are light even in the crown's shade: blossom keeps a floor of brightness the leaves' colours do not)
        diffuseColor.rgb = mix(diffuseColor.rgb * vTreeTint, vSeason.rgb * mix(lm, 0.62 + 0.5 * lm, blo), (vSeason.a - blo) * leafy);
    }`;
