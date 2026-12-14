// The look of rooms: one cheap material for walls, floors, stairs and furniture. A room
// is lit by what comes through its windows by day (the shared uniform uAmb) and by its
// own lamps (uLamp for a storey's walls, the attribute aLamp for furniture), never by
// the sun directly, so it looks the same with shadows off as with them on. Parts marked
// as glowing (lamps, screens) shine when the lamps are on. Fog and tone mapping are
// three.js's own.

import * as THREE from 'three';
import { PBR } from '../pbr/pbr.js';
import { SURF_GLSL, surfUniforms } from '../pbr/inject.js';
import { brandTexture } from '../brands/atlas.js';

export const AMB = { value: 1 };        // daylight inside, 0.08 (night) to 1 (noon); set every frame

// (round 30, details) branded: the furniture that carries labels (stocked shelves, fridges, machines): the brand
// texture multiplies the colour (plain parts look at its white cell)
export function interiorMaterial(instanced, branded = false) {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    if (branded) mat.map = brandTexture();
    mat.userData.uLamp = { value: 0 };
    // with the photographed surfaces in the build, floors and walls take their grain from them
    // (a layer of the shared texture arrays, named per quad in aMat.z; no new textures are loaded)
    const tex = !instanced && PBR.ready && PBR.surf;
    mat.onBeforeCompile = (sh) => {
        if (tex) Object.assign(sh.uniforms, surfUniforms(PBR));
        sh.uniforms.uAmb = AMB;
        sh.uniforms.uLamp = mat.userData.uLamp;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aMat;
                ${instanced ? 'attribute float aLamp;' : ''}
                varying float vShade; varying float vEmis; varying float vLampI;
                ${tex ? 'varying vec3 vPW; varying vec3 vNW; varying float vLayer;' : ''}`)
            .replace('#include <color_vertex>', `
                {
                    vec3 nn = normal;
                    #ifdef USE_INSTANCING
                        nn = mat3(instanceMatrix) * nn;
                    #endif
                    nn = normalize(mat3(modelMatrix) * nn);
                    vShade = 0.66 + 0.3 * nn.y + 0.07 * nn.x - 0.05 * nn.z;
                    ${tex ? 'vNW = nn; vPW = (modelMatrix * vec4(position, 1.0)).xyz; vLayer = aMat.z;' : ''}
                    vEmis = aMat.w;
                    vLampI = ${instanced ? 'max(aLamp, 0.0)' : '0.0'};
                    #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
                        vColor = vec3(1.0);
                    #endif
                    #ifdef USE_COLOR
                        vColor *= color;
                    #endif
                    #ifdef USE_INSTANCING_COLOR
                        vColor *= mix(vec3(1.0), instanceColor, aMat.x);
                    #endif
                    ${instanced ? 'vColor *= 1.0 - 0.84 * step(aLamp, -0.5);      // burnt' : ''}
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uAmb; uniform float uLamp;
                varying float vShade; varying float vEmis; varying float vLampI;
                ${tex ? `#define NSETS ${PBR.surf.info.length}\n#define NHERO ${PBR.surf.heroCount}\n${PBR.hd ? `#define HD_SURF\n${PBR.hd.arrays.hero ? '#define HD_HERO\n' : ''}` : ''}${SURF_GLSL}\nvarying vec3 vPW; varying vec3 vNW; varying float vLayer;` : ''}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    ${tex ? `if (abs(vLayer) > 0.5) {
                        int sl = int(abs(vLayer) + 0.5) - 1;
                        vec4 si = uSI[sl];
                        vec2 suv = (abs(vNW.y) > 0.5 ? vPW.xz : vec2(vPW.x + vPW.z, vPW.y)) / si.x;
                        vec3 sc = surfCol(sl, suv, dFdx(suv), dFdy(suv));
                        // a set stored grey is tinted by the room's colour; wood, tiles and marble bring their own
                        if (vLayer > 0.0) diffuseColor.rgb *= mix(vec3(1.0), sc / max(si.z, 0.05), 0.9);
                        else diffuseColor.rgb = sc * clamp(lum(diffuseColor.rgb) / 0.2, 0.5, 1.25);
                    }` : ''}
                    float lamp = max(uLamp, vLampI);
                    float light = max(uAmb, lamp * 0.92);
                    vec3 warm = mix(vec3(1.0), vec3(1.0, 0.93, 0.82), clamp(lamp * 0.92 - uAmb, 0.0, 1.0));
                    float glow = min(vEmis, 1.0) * max(lamp, 0.25 * uAmb);
                    diffuseColor.rgb *= mix(vShade * light * warm, vec3(1.25), glow);
                }`);
    };
    mat.customProgramCacheKey = () => (instanced ? (branded ? 'nh-interior-ib' : 'nh-interior-i') : tex ? 'nh-interior-t' : 'nh-interior');
    return mat;
}

// Window panes: thin, see-through from both sides, with a little of the sky in them.
export function glassMaterial() {
    return new THREE.MeshStandardMaterial({ color: 0x9fb6c4, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
}

// Cracks and soot laid over a wall (drawn just in front of it).
export function overlayMaterial() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 128);
    // left half: cracks
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    x.strokeStyle = 'rgba(12,10,8,0.9)';
    for (let k = 0; k < 9; k++) {
        let px = 20 + rnd() * 88, py = 10 + rnd() * 108;
        x.lineWidth = 1 + rnd() * 2.2;
        x.beginPath(); x.moveTo(px, py);
        for (let i = 0; i < 9; i++) { px += (rnd() - 0.5) * 34; py += (rnd() - 0.5) * 34; x.lineTo(Math.max(2, Math.min(126, px)), Math.max(2, Math.min(126, py))); }
        x.stroke();
    }
    // right half: soot, thick in the middle
    const g = x.createRadialGradient(192, 64, 6, 192, 64, 62);
    g.addColorStop(0, 'rgba(8,7,6,0.92)'); g.addColorStop(0.6, 'rgba(10,9,8,0.7)'); g.addColorStop(1, 'rgba(10,9,8,0)');
    x.fillStyle = g; x.fillRect(128, 0, 128, 128);
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.25})`; x.beginPath(); x.arc(134 + rnd() * 116, 6 + rnd() * 116, 3 + rnd() * 10, 0, 7); x.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
}

// The layer of the shared surface arrays for a kind of floor or wall: 0 plain colour,
// positive a set that is tinted by the room's own colour (stored grey), negative a set
// that brings its own colour (wood, tiles, marble). The second name is used by a build
// that does not hold the first.
const SETS = {
    wood: ['floorWood', 'wood', true], plank: ['wood', 'wood', true], dark: ['floorParquet', 'wood', true], tile: ['floorTiles', 'pavers', true],
    marble: ['floorMarble', 'plazaStone', true], lino: ['floorRubber', null, false], carpet: ['carpet', null, false], concrete: ['concreteFloor', null, true], wall: ['wallPaint', 'plaster', false],
};
// Round 10 (the full build): more floors of each kind; a building chooses one by its seed.
const MORE = { wood: ['floorWoodOld'], dark: ['planksDark'], tile: ['floorTerrazzo', 'floorTilesLarge', 'floorMosaic'], marble: ['floorTerrazzo'], concrete: ['floorConcrete2'] };
export function surfaceLayer(kind, seed) {
    if (!PBR.ready || !PBR.surf || !PBR.surf.L || !SETS[kind]) return 0;
    const [a, b, own] = SETS[kind];
    let i = PBR.surf.L[a] ?? PBR.surf.L[b];
    if (seed !== undefined && MORE[kind]) {
        const have = MORE[kind].filter((n) => PBR.surf.L[n] !== undefined);
        const k = Math.floor(Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1 * (have.length + 1));
        if (k > 0) i = PBR.surf.L[have[k - 1]];
    }
    return i === undefined ? 0 : own ? -(i + 1) : i + 1;
}
