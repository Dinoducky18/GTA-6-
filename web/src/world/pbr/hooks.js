// The few places where the world code asks "is there a photographic version of this?".
// Every function returns null (or does nothing) in a lite build, and the caller keeps
// what it always had.

import { PBR, pbrForWorld } from './pbr.js';
import { paintSplat, pbrTerrainMaterial } from './terrain.js';
import { makeMarkArray } from './ground.js';
import { pbrGroundMaterial } from './roadmat.js';
import { pbrFacadeMaterial } from './facade.js';
import { swapProps, scatterProps } from './props.js';
import { buildMasks, buildDecals, Grass } from './clutter.js';
import { pbrPlainMaterial, pbrCylinderMaterial, pbrContainerMaterial, pbrGableMaterial, pbrTrunkMaterial, pbrLeafTexture } from './misc.js';

const P = (city) => pbrForWorld(city.C);

export function pbrTerrain(city, albedo) {
    const p = P(city);
    if (!p) return null;
    return pbrTerrainMaterial(p, albedo, paintSplat(city.plan, city.C, p.zones, p.tier >= 2 ? 2048 : 1024));
}

export function pbrGround(city) {
    const p = P(city);
    if (!p) return null;
    return pbrGroundMaterial(p, makeMarkArray(p.tier >= 1 ? 512 : 256, city.renderer));
}

// The buildings' material; the painted facade array is then not needed at all.
export function pbrFacade(city) {
    const p = P(city);
    return p ? pbrFacadeMaterial(p) : null;
}

export function pbrPlain(city) { const p = P(city); return p ? pbrPlainMaterial(p) : null; }
export function pbrCyl(city) { const p = P(city); return p ? pbrCylinderMaterial(p) : null; }
export function pbrContainer(city) { const p = P(city); return p ? pbrContainerMaterial(p) : null; }
export function pbrGable(city) { const p = P(city); return p ? pbrGableMaterial(p) : null; }
export function pbrTrunk(city) { const p = P(city); return p ? pbrTrunkMaterial(p) : null; }
export function pbrLeaf(kind) { return PBR.ready ? pbrLeafTexture(PBR, kind, PBR.tier >= 2 ? 512 : 256) : null; }

// Hydrants, bins and benches drawn with the models (true when taken over).
export function pbrSwapProps(city, type, items) { const p = P(city); return p ? swapProps(city, p, type, items) : false; }

// Scattered props, ground decals and grass, once the rest of the city stands.
export function pbrDress(city) {
    const p = P(city);
    if (!p) return;
    p.masks = buildMasks(city.plan, city.C, p.zones);
    city.pbrCounts = { props: scatterProps(city, p), decals: buildDecals(city, p) };
    city.pbrGrass = new Grass(city, p);
}
export function pbrUpdate(city, dt, camPos, weather) {
    if (city.pbrGrass) city.pbrGrass.update(dt, camPos, weather.wind);
}

// The photographed sky in the reflection probe.
export function pbrSky(sky) {
    if (!PBR.ready || !PBR.pano || !sky.uniforms.uPano) return;
    sky.uniforms.uPano.value = PBR.pano;
    sky.uniforms.uPanoK.value = 0.85;
}

export { PBR };
