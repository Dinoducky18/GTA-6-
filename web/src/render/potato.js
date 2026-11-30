// "Potato" drawing for the Mini edition (round 15, for Intel UHD 6xx laptops and Chromebooks).
//
// The physically based materials (MeshStandardMaterial and MeshPhysicalMaterial) are the
// heaviest thing a weak graphics chip runs per pixel: image-based light, roughness and metal,
// several texture reads. Here every plain one of them (no shader changes of its own) is drawn
// with a simple lit material instead (MeshLambertMaterial: one diffuse light term, the same
// colour, texture, vertex colours, transparency and glow). Materials that change their shader
// (terrain, water, the instanced cars and people, the sky...) are left as they are: they carry
// their own cheap paths for Very low.
//
//   import { potatoTick } from '../render/potato.js';   potatoTick(scene, frames)

import * as THREE from 'three';

const swapped = new WeakMap();          // standard material -> its Lambert stand-in
const kept = new WeakSet();             // materials that must stay (they change their shader)
const DEFAULT_OBC = THREE.Material.prototype.onBeforeCompile;
const stats = { swapped: 0, kept: 0, passes: 0 };

function standIn(m) {
    let l = swapped.get(m);
    if (l) return l;
    l = new THREE.MeshLambertMaterial({
        color: m.color, map: m.map || null, vertexColors: !!m.vertexColors, transparent: !!m.transparent, opacity: m.opacity,
        side: m.side, alphaTest: m.alphaTest || 0, emissive: m.emissive || new THREE.Color(0), emissiveMap: m.emissiveMap || null,
        emissiveIntensity: m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity, depthWrite: m.depthWrite, depthTest: m.depthTest,
        alphaMap: m.alphaMap || null, fog: m.fog !== false, flatShading: !!m.flatShading,
    });
    l.name = (m.name || 'mat') + ' (potato)';
    l.polygonOffset = m.polygonOffset; l.polygonOffsetFactor = m.polygonOffsetFactor; l.polygonOffsetUnits = m.polygonOffsetUnits;
    l.toneMapped = m.toneMapped;
    // (the original keeps changing in play: a car's paint, a lit window, a fade; follow it)
    l.userData.src = m;
    l.color = m.color;                                  // (shared: a car's paint, a lit sign change at once)
    if (m.emissive) l.emissive = m.emissive;
    swapped.set(m, l);
    stats.swapped++;
    return l;
}

function plain(m) {
    if (!m || kept.has(m)) return false;
    if (m.type !== 'MeshStandardMaterial' && m.type !== 'MeshPhysicalMaterial') return false;
    if (m.onBeforeCompile !== DEFAULT_OBC || (m.customProgramCacheKey && m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) || m.userData.keepPbr) { kept.add(m); stats.kept++; return false; }
    return true;
}

function swapOn(o) {
    const mat = o.material;
    if (Array.isArray(mat)) {
        let changed = false;
        const out = mat.map((m) => { if (plain(m)) { changed = true; return standIn(m); } return m; });
        if (changed) o.material = out;
    } else if (plain(mat)) o.material = standIn(mat);
}

// Every 30 frames: new objects get their stand-ins.
export function potatoTick(scene, frames) {
    if (frames % 30 !== 0) return;
    stats.passes++;
    scene.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && o.material) swapOn(o); });
}

export function potatoStats() { return { ...stats }; }
