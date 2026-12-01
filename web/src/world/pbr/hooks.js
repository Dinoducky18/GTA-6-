// The few places where the world code asks "is there a photographic version of this?".
// Every function returns null (or does nothing) in a lite build, and the caller keeps
// what it always had.

import { PBR, pbrForWorld } from './pbr.js';
import { paintSplat, pbrTerrainMaterial } from './terrain.js';
import { makeMarkArray } from './ground.js';
import { pbrGroundMaterial } from './roadmat.js';
import { pbrFacadeMaterial } from './facade.js';
import { swapField, scatterChunk, unscatterChunk, prewarmFields } from './props.js';
import { streamTick } from './stream.js';
import { hdTick } from '../../assets/hdstream.js';
import { buildMasks, chunkMasks, decalFields, chunkDecals, Grass } from './clutter.js';
import { pbrPlainMaterial, pbrCylinderMaterial, pbrContainerMaterial, pbrGableMaterial, pbrTrunkMaterial, pbrLeafTexture } from './misc.js';

const P = (city) => pbrForWorld(city.C);

// (opts.plain, round 16: the simpler ground of Low and Very low; the splat maps are painted once for both)
export function pbrTerrain(city, albedo, opts) {
    const p = P(city);
    if (!p) return null;
    if (!city.pbrSplat) city.pbrSplat = paintSplat(city.plan, city.C, p.zones, p.tier >= 2 ? 2048 : 1024);
    return pbrTerrainMaterial(p, albedo, city.pbrSplat, opts);
}

export function pbrGround(city) {
    const p = P(city);
    if (!p) return null;
    return pbrGroundMaterial(p, makeMarkArray(p.tier >= 1 ? 512 : 256, city.renderer));
}

// The buildings' material; the painted facade array is then not needed at all.
export function pbrFacade(city, opts) {
    const p = P(city);
    return p ? pbrFacadeMaterial(p, opts) : null;
}

export function pbrPlain(city) { const p = P(city); return p ? pbrPlainMaterial(p) : null; }
export function pbrCyl(city) { const p = P(city); return p ? pbrCylinderMaterial(p) : null; }
export function pbrContainer(city) { const p = P(city); return p ? pbrContainerMaterial(p) : null; }
export function pbrGable(city) { const p = P(city); return p ? pbrGableMaterial(p) : null; }
export function pbrTrunk(city) { const p = P(city); return p ? pbrTrunkMaterial(p) : null; }
export function pbrLeaf(kind) { return PBR.ready ? pbrLeafTexture(PBR, kind, PBR.tier >= 2 ? 512 : 256) : null; }

// Hydrants, bins and benches drawn with the models: { attach(key, items, cx, cz, rad),
// detach(key) }, or false when there is no model for that kind of prop.
export function pbrSwapField(city, type) { const p = P(city); return p ? swapField(city, p, type) : false; }

// Once, when the city's meshes stand: the masks the grass and the scatter rules read, the
// grass, the empty fields for decals. The scattering itself is done chunk by chunk.
export function pbrDress(city) {
    const p = P(city);
    if (!p) return;
    p.masks = buildMasks(city.plan, city.C, p.zones);
    city.pbrDecals = decalFields(city, p);
    city.pbrGrass = new Grass(city, p);
    prewarmFields(city, p);
}
// A chunk of the land comes into full detail: its scattered props and its decals, in
// three steps (part 0, 1, 2), each a frame's small piece of work.
export function pbrChunk(city, ch, part = -1) {
    const p = P(city);
    if (!p) return;
    if (part <= 0) chunkMasks(p.masks, city.plan, ch);
    if (part < 0 || part === 1) scatterChunk(city, p, ch);
    if (part < 0 || part === 2) chunkDecals(city, p, ch);
}
export function pbrUnchunk(city, ch) {
    const p = P(city);
    if (!p) return;
    unscatterChunk(city, ch);
    for (const f of Object.values(city.pbrDecals || {})) f.remove(ch.key);
}
export function pbrUpdate(city, dt, camPos, weather) {
    if (city.pbrGrass) city.pbrGrass.update(dt, camPos, weather.wind);
    // the props of round 10, a piece a frame (world/pbr/stream.js)
    if (PBR.ready && PBR.stream && !PBR.stream.redressed) { const p = P(city); if (p) streamTick(city, p); }
    // the HD edition's pack: what is needed near the camera, a piece a frame (assets/hdstream.js)
    if (PBR.hd) hdTick(city, camPos);
}

// The photographed sky in the reflection probe.
export function pbrSky(sky) {
    if (!PBR.ready || !PBR.pano || !sky.uniforms.uPano) return;
    sky.uniforms.uPano.value = PBR.pano;
    sky.uniforms.uPanoK.value = 0.85;
}

export { PBR };
