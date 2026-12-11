// One material for every car. Per vertex: colour, aMat (paint mask, roughness, metalness,
// code: carkit.js) and uv. Per car: the paint and its finish, the state of its lamps, how
// dirty, dusty, wet and rusty it is, where it has been hit, and which number plate it
// wears; as uniforms (a car of its own) or per instance (traffic and parked cars).
//
// The paint's inputs are gathered under plain names in the fragment shader (see CAR PAINT
// INPUTS below) before they are handed to three.js's lighting, so that the lighting can be
// exchanged for another (a shared clear-coat chunk) without touching what feeds it:
//
//   carBaseColor        the paint's colour after pearl, dirt, dust, rust and scratches
//   carBaseRoughness    roughness of the colour coat
//   carMetalness        how metallic the colour coat is
//   carFlake            strength of the metallic flake (it tilts the normal)
//   carClearcoat        strength of the lacquer (0 on matte paint, on dirt, on bare metal)
//   carClearcoatRoughness
//   carDamage           0..1: scratched to the primer or the bare metal here
//   carDirt, carWetness 0..1
//
// No shadows and no post-processing are done here. The lighting is the game's shared
// chunk (render/pbr.glsl.js): the inputs above become its coat and flake layers
// (physical: true; without it one layer, for the lightest quality level).

import * as THREE from 'three';
import { paintDecals, PLATE_STEP, PLATE_COLS, PLATE_ROWS } from './cardecals.js';
import { adoptPbr, pbrKey } from '../render/pbr.glsl.js';
import { MINI } from '../core/edition.js';     // (round 19: the Mini edition's cars as they were)
import { LOOK_UNI, LOOK_FUNCS, LOOK_PAINT, lookUniforms, setLookOn } from './carlook.js';      // body shop looks (all zero: factory)

// (round 19) flakeSize: flakes per metre of the body (finer is smoother sparkle), flakeTilt: how far each flake is
// turned (more: more glitter off the light's line), candy: a tinted lacquer that deepens the colour at grazing angles
export const FINISHES = {
    gloss: { rough: 0.3, metal: 0.0, clear: 1.0, flake: 0 },
    metallic: { rough: 0.38, metal: 0.55, clear: 1.0, flake: 1, flakeSize: 900, flakeTilt: 0.11 },
    pearl: { rough: 0.32, metal: 0.4, clear: 1.0, flake: 0.6, sheen: 0.5, flakeSize: 1600, flakeTilt: 0.07 },
    candy: { rough: 0.3, metal: 0.6, clear: 1.0, flake: 0.7, flakeSize: 1300, flakeTilt: 0.08, candy: 0.85 },
    metalflake: { rough: 0.36, metal: 0.7, clear: 1.0, flake: 1, flakeSize: 320, flakeTilt: 0.22 },
    matte: { rough: 0.8, metal: 0.05, clear: 0.0, flake: 0 },
    satin: { rough: 0.55, metal: 0.25, clear: 0.35, flake: 0.25 },
    chrome: { rough: 0.05, metal: 1.0, clear: 0.6, flake: 0 },
    carbon: { rough: 0.3, metal: 0.15, clear: 1.0, flake: 0, carbon: 1 },
};
export const MAX_HITS = 8;

let decalTex = null;
export function decalTexture() {
    if (decalTex) return decalTex;
    if (typeof document === 'undefined') return null;
    decalTex = new THREE.CanvasTexture(paintDecals(document.createElement('canvas')));
    decalTex.colorSpace = THREE.SRGBColorSpace;
    decalTex.anisotropy = 4;
    decalTex.generateMipmaps = true;
    decalTex.minFilter = THREE.LinearMipmapLinearFilter;
    return decalTex;
}

const NOISE = `
    float carHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float carNoise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(carHash(i), carHash(i + vec3(1, 0, 0)), f.x), mix(carHash(i + vec3(0, 1, 0)), carHash(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(carHash(i + vec3(0, 0, 1)), carHash(i + vec3(1, 0, 1)), f.x), mix(carHash(i + vec3(0, 1, 1)), carHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }`;

// opts: instanced (traffic, parked), physical (clear coat), wear (dirt, dust, rust, scratches: off at low quality)
// look: carries the body shop's paint code (CAR_LOOK, carlook.js); setLookOn() switches it on a car that gets a look
export function carMaterial({ instanced = false, physical = false, wear = true, look = false } = {}) {
    // (a standard material: the clear coat and the flake come from the shared lighting chunk)
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
    const lighting = physical ? { coat: true, flake: true } : {};
    mat.isInstancedCar = instanced;
    const hits = [];
    for (let i = 0; i < MAX_HITS; i++) hits.push(new THREE.Vector4(0, 0, 0, 0));
    const u = {
        uPaint: { value: new THREE.Color(0.8, 0.1, 0.1) },
        uPaintRough: { value: 0.38 },
        uPaintMetal: { value: 0.55 },
        uFlake: { value: 1 },
        uFlakeK: { value: new THREE.Vector3(900, 0.11, 0) },      // (round 19) flakes per metre, their tilt, candy depth
        uSheen: { value: 0 },
        uClear: { value: 1 },            // how much lacquer the finish has (0 matte .. 1)
        uTint: { value: 0.3 },
        uState: { value: new THREE.Vector4(0, 0, 0, 0) },   // lamps (0 off, 1 dipped, 2 main; +4 daytime lamps, +8 fog), brake (+2 reversing), siren, indicators
        uWear: { value: new THREE.Vector4(0, 0, 0, 0) },    // dirt, dust, rust, number plate
        uWet: { value: 0 },
        uTime: { value: 0 },
        uNight: { value: 0 },
        uHits: { value: hits }, uHitN: { value: 0 },                              // where the car was hit: xyz in its own frame, w the radius (0: unused)
        uDecal: { value: decalTexture() },
        ...lookUniforms(),
    };
    mat.userData = u;
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aMat;
                ${instanced ? 'attribute vec4 aState; attribute vec4 aWear;' : ''}
                varying vec4 vMat; varying vec4 vState; varying vec4 vWear; varying vec3 vPaint; varying vec3 vFlake; varying vec2 vCarUv; varying vec3 vObjN;
                uniform vec3 uPaint; uniform vec4 uState; uniform vec4 uWear;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vMat = aMat; vFlake = position; vCarUv = uv; vObjN = objectNormal;
                ${instanced ? 'vState = aState; vWear = aWear;' : 'vState = uState; vWear = uWear;'}`)
            .replace('#include <color_vertex>', `
                vColor = vec3(1.0);
                #ifdef USE_COLOR
                    vColor *= color;
                #endif
                #ifdef USE_INSTANCING_COLOR
                    vPaint = instanceColor.rgb;
                #else
                    vPaint = uPaint;
                #endif`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec4 vMat; varying vec4 vState; varying vec4 vWear; varying vec3 vPaint; varying vec3 vFlake; varying vec2 vCarUv;
                uniform float uPaintRough; uniform float uPaintMetal; uniform float uFlake; uniform vec3 uFlakeK; uniform float uTint; uniform float uTime; uniform float uNight; uniform float uSheen; uniform float uWet; uniform float uClear;
                uniform vec4 uHits[${MAX_HITS}]; uniform float uHitN;
                uniform sampler2D uDecal;
                ${NOISE}
                ${LOOK_UNI}${instanced ? '' : `
#ifdef CAR_LOOK
${LOOK_FUNCS}
#endif`}
                // ---- CAR PAINT INPUTS (named so that the lighting below can be exchanged)
                vec3 carBaseColor; float carBaseRoughness; float carMetalness; float carFlake; float carClearcoat; float carClearcoatRoughness; float carDamage; float carDirt; float carWetness;
                vec3 carEmissive; float carKind; float carDesign;`)
            .replace('#include <color_fragment>', `
                #include <color_fragment>
                ${instanced ? `{
                    // (round 9) the cross-fade between two levels of detail (carinst.js lodFade): the fraction of aWear.w
                    float lf = fract(vWear.w + 0.001) - 0.001;
                    if (lf > 0.02) {
                        float lp = lf < 0.5 ? (lf - 0.05) / 0.4 : (lf - 0.55) / 0.4;
                        float hd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                        if (lf < 0.5 ? hd < lp : hd >= lp) discard;
                    }
                }` : ''}
                {
                    float codeW = floor(vMat.w + 0.5);
                    carDesign = floor(codeW / 32.0); carKind = codeW - carDesign * 32.0;
                    float paintMask = vMat.x;
                    vec3 col = mix(diffuseColor.rgb, diffuseColor.rgb * vPaint, paintMask);
                    float rough = mix(vMat.y, uPaintRough, paintMask), metal = mix(vMat.z, uPaintMetal, paintMask);
                    float coat = paintMask;
                    carEmissive = vec3(0.0); carDamage = 0.0; carDirt = 0.0;
                    vec2 uv = vCarUv;
                    float lamps = mod(vState.x, 4.0), drlOn = step(3.5, mod(vState.x, 8.0)), fogOn = step(7.5, vState.x);
                    float brake = step(0.5, mod(vState.y, 2.0)), rev = step(1.5, vState.y), siren = vState.z;
                    float blink = step(0.5, fract(uTime * 1.6)) * 4.0;
                    float lit = 0.0; vec3 glow = vec3(1.0, 0.95, 0.86);
                    glow = mix(glow, glow * uHeadT.rgb, uHeadT.w);
                    if (carKind == 7.0) col *= 1.0 - 0.75 * uTint;
                    else if (carKind == 1.0 || carKind == 11.0 || carKind == 12.0 || carKind == 13.0) {
                        // front lamps: 1 dipped, 11 main, 12 daytime, 13 fog
                        lit = carKind == 1.0 ? step(0.5, lamps) : carKind == 11.0 ? step(1.5, lamps) : carKind == 12.0 ? drlOn * mix(1.0, 0.35, step(0.5, lamps)) : fogOn;
                        float power = carKind == 12.0 ? 3.2 : carKind == 13.0 ? 3.0 : 6.5;
                        if (carDesign == 1.0) {
                            // (round 28) a projector as it looks in a photograph: a dark glass lens with a soft highlight high on it,
                            // a dark shroud round it, a thin satin-chrome ring; it glows only from the lens (the bright ring and
                            // white centre it had read as a cartoon eye)
                            float r = length(uv - 0.5) * 2.0;
                            float hl = 1.0 - smoothstep(0.0, 0.32, length(uv - vec2(0.4, 0.62)));
                            vec3 lens = mix(vec3(0.05, 0.055, 0.065), vec3(0.55, 0.6, 0.66), hl * 0.6);
                            col = mix(lens, vec3(0.07, 0.075, 0.08), smoothstep(0.52, 0.58, r));
                            col = mix(col, vec3(0.42, 0.44, 0.47), smoothstep(0.82, 0.88, r) * (1.0 - smoothstep(0.95, 1.0, r)));
                            metal = mix(0.3, 0.8, smoothstep(0.52, 0.58, r)); rough = mix(0.03, 0.3, smoothstep(0.52, 0.58, r));
                            carEmissive = glow * lit * power * 1.4 * (1.0 - smoothstep(0.1, 0.56, r));
                        } else if (carDesign == 2.0) {
                            // a strip of diodes
                            float d = abs(fract(uv.x * 45.0) - 0.5);
                            col *= 0.75 + 0.25 * step(d, 0.32);
                            carEmissive = glow * lit * power * (0.45 + 0.55 * step(d, 0.32));
                        } else {
${MINI ? `// a fluted reflector behind a clear lens
                            float fl = 0.5 + 0.5 * sin(uv.x * 420.0), fv = 0.5 + 0.5 * sin(uv.y * 160.0);
                            col *= 0.7 + 0.2 * fl + 0.1 * fv;
                            carEmissive = glow * lit * power * (0.7 + 0.3 * fl);` : `// (round 20) a row of chrome reflector bowls behind a clear lens: by day bright silver
                            // rings round a dark bulb, a darker housing between them, fine flutes in the lens
                            // (round 28) one smooth chrome reflector behind a clear lens, darker towards the bottom of the housing,
                            // with fine flutes (the row of ringed bowls it had read as eyes in close-ups)
                            float fl = 0.5 + 0.5 * sin(uv.x * 420.0);
                            float h = smoothstep(-0.01, 0.09, uv.y), sweep = 0.5 + 0.5 * sin(uv.x * 9.0 + 1.3);
                            vec3 refl = mix(vec3(0.22, 0.23, 0.25), vec3(0.8, 0.82, 0.85), h * (0.75 + 0.25 * sweep));
                            col = refl * col * (0.94 + 0.06 * fl);
                            metal = 0.7; rough = mix(0.5, 0.32, h);      // satin: a mirror finish showed the sky in jagged pieces
                            carEmissive = glow * lit * power * (0.6 + 0.4 * h) * (0.85 + 0.15 * fl);`}
                        }
                        col *= mix(vec3(1.0), uHeadT.rgb, uHeadT.w * 0.6);
                        carEmissive += col * 0.05;
                        coat = 1.0;
                    } else if (carKind == 2.0 || carKind == 14.0) {
                        // rear lamps: 2 tail and brake, 14 brake only
                        float on = carKind == 2.0 ? 0.12 + step(0.5, lamps) * 1.3 + brake * 5.0 : brake * 6.0;
                        float pat = 1.0;
                        if (carDesign == 3.0) { vec2 g = abs(fract(uv * 70.0) - 0.5); pat = 0.35 + 0.65 * step(max(g.x, g.y), 0.3); }
                        else if (carDesign == 1.0) { float r = length(uv - 0.5) * 2.0; pat = 0.5 + 0.5 * step(fract(r * 3.0), 0.6); col = mix(col, vec3(0.7), smoothstep(0.88, 0.92, r)); }
                        else pat = 0.75 + 0.25 * sin(uv.y * 380.0);
                        col *= (0.55 + 0.45 * pat) * (1.0 - 0.75 * uTailT);
                        carEmissive = vec3(1.0, 0.04, 0.02) * on * pat * (1.0 - 0.4 * uTailT);
                        coat = 1.0;
                    }
                    else if (carKind == 3.0) carEmissive = vec3(1.0, 0.05, 0.05) * siren * 8.0 * step(0.5, fract(uTime * 2.6));
                    else if (carKind == 4.0) carEmissive = vec3(0.1, 0.25, 1.0) * siren * 8.0 * step(0.5, fract(uTime * 2.6 + 0.5));
                    else if (carKind == 5.0) carEmissive = col * (0.5 + 2.2 * uNight);
                    else if (carKind == 6.0 || carKind == 9.0 || carKind == 10.0) {
                        float on = carKind == 6.0 ? step(0.5, vState.w) : carKind == 9.0 ? step(0.5, mod(vState.w, 2.0)) : step(1.5, vState.w);
                        col *= 0.75 + 0.25 * sin(uv.x * 420.0);
                        carEmissive = vec3(1.0, 0.5, 0.08) * on * blink;
                        coat = 1.0;
                    }
                    else if (carKind == 8.0) { carEmissive = vec3(1.0) * rev * 3.0; coat = 1.0; }
                    else if (carKind == 15.0) carEmissive = vec3(1.0, 0.5, 0.08) * step(0.5, lamps) * 1.2;
                    else if (carKind == 16.0) {
                        // instrument faces and screens: lettered from the texture, lit with the lamps
                        vec4 t = texture2D(uDecal, uv);
                        if (uv.x + uv.y > 0.0) col = t.rgb * t.a;
                        carEmissive = col * (0.35 + 0.9 * step(0.5, lamps));
                    }
                    else if (carKind == 20.0) {
                        // grilles: bars, upright slats, mesh, honeycomb, egg crate, dots; the holes are dark
                        float m = 1.0;
                        if (uGrille.w > 0.5) { col = uGrille.w > 2.5 ? vec3(0.012) : uGrille.rgb; if (uGrille.w > 1.5 && uGrille.w < 2.5) carDesign = 2.0; }
                        if (carDesign == 0.0) m = step(abs(fract(uv.y * 34.0) - 0.5), 0.2);
                        else if (carDesign == 1.0) m = step(abs(fract(uv.x * 40.0) - 0.5), 0.2);
                        else if (carDesign == 2.0) { vec2 q = vec2(uv.x + uv.y, uv.x - uv.y) * 55.0; m = 1.0 - step(0.2, abs(fract(q.x) - 0.5)) * step(0.2, abs(fract(q.y) - 0.5)); }
                        else if (carDesign == 3.0) {
                            vec2 q = uv * 48.0; q.x += 0.5 * step(1.0, mod(q.y, 2.0));
                            vec2 f = abs(fract(q) - 0.5); m = step(0.33, max(f.x * 0.9 + f.y * 0.5, f.y * 0.95));
                        }
                        else if (carDesign == 4.0) m = 1.0 - step(0.16, abs(fract(uv.x * 26.0) - 0.5)) * step(0.16, abs(fract(uv.y * 26.0) - 0.5));
                        else { vec2 f = fract(uv * 110.0) - 0.5; m = step(0.3, length(f)); }
                        col = mix(vec3(0.004), col, m); rough = mix(0.9, rough, m); metal *= m;
                    }
                    else if (carKind == 21.0) {
                        // tyre tread: blocks either side of the grooves, staggered rib by rib
                        float rib = floor(uv.y * 28.0);
                        float s = abs(fract(uv.x * 26.0 + rib * 0.37 + uv.y * 6.0) - 0.5);
                        col *= 0.45 + 0.55 * step(0.12, s);
                    }
                    else if (carKind == 22.0) { vec2 q = floor(vFlake.xz * 220.0 + vFlake.y * 220.0); col *= 0.8 + 0.25 * mod(q.x + q.y, 2.0); }
                    else if (carKind == 30.0) {
                        vec2 st = uv + vec2(mod(floor(vWear.w + 0.001), ${PLATE_COLS}.0) * ${PLATE_STEP[0].toFixed(6)}, -floor(floor(vWear.w + 0.001) / ${PLATE_COLS}.0) * ${PLATE_STEP[1].toFixed(6)});
                        col = texture2D(uDecal, st).rgb;
                    }
                    else if (carKind == 31.0) {
                        if (texture2D(uDecal, uv).a < 0.5) discard;
                    }
                    ${instanced ? '' : `
#ifdef CAR_LOOK
${LOOK_PAINT}
#endif`}
                    #ifdef CAR_WEAR
                    {
                        // pearl: the colour drifts towards another as the surface turns away
                        float nv = abs(dot(normalize(vViewPosition), normalize(vNormal)));
                        if (uSheen > 0.0) col = mix(col, uPearl.w > 0.5 ? uPearl.rgb : col.brg * 0.7 + 0.3 * col, paintMask * uSheen * pow(1.0 - nv, 2.0));
                        // (round 19) candy: the tinted lacquer is deeper where the eye looks through more of it
                        if (uFlakeK.z > 0.0) col = mix(col, col * col * 1.8, paintMask * uFlakeK.z * (1.0 - nv * 0.7));
                        float y = vFlake.y;
                        float n1 = 0.5, n2 = 0.5;
                        if (vWear.x + vWear.y + vWear.z + uHitN > 0.0) { n1 = carNoise(vFlake * vec3(3.1, 2.3, 2.7)); n2 = carNoise(vFlake * 17.0); }
                        // scratches and chipped paint where the car has been hit: down to the primer, then the metal
                        if (uHitN > 0.0) for (int i = 0; i < ${MAX_HITS}; i++) {
                            vec4 h = uHits[i];
                            if (h.w <= 0.0) continue;
                            float d = length(vFlake - h.xyz) / h.w;
                            if (d >= 1.0) continue;
                            float streak = carNoise(vec3(vFlake.x * 9.0, vFlake.y * 90.0, vFlake.z * 9.0));
                            carDamage = max(carDamage, smoothstep(0.42, 0.62, streak * 0.55 + n2 * 0.35 + (1.0 - d) * 0.55));
                        }
                        carDamage *= paintMask;
                        vec3 bare = mix(vec3(0.42, 0.43, 0.44), vec3(0.6, 0.61, 0.62), step(0.75, carDamage));
                        col = mix(col, bare, carDamage); rough = mix(rough, 0.5, carDamage); metal = mix(metal, mix(0.1, 0.95, step(0.75, carDamage)), carDamage);
                        // rust: on old cars it creeps up from the sills and the arches
                        float rust = vWear.z <= 0.0 ? 0.0 : vWear.z * paintMask * smoothstep(0.5, 0.72, n1 * 0.6 + n2 * 0.4 + (0.55 - y) * 0.5 * vWear.z + vWear.z * 0.15);
                        col = mix(col, vec3(0.3, 0.12, 0.045) * (0.7 + 0.6 * n2), rust); rough = mix(rough, 0.92, rust); metal = mix(metal, 0.0, rust);
                        // road dirt: thrown up from below, thickest low down
                        float dirt = clamp(vWear.x * (1.7 - smoothstep(0.1, 1.5, y) * 1.25) - 0.35 + (n1 - 0.5) * 0.9 * vWear.x + (n2 - 0.5) * 0.3, 0.0, 1.0);
                        // (round 19) in the rain the dirt runs: streaks down the doors and the tailgate, washed clean between them
                        ${MINI ? '' : 'if (uWet > 0.05 && vWear.x > 0.1) { float rs = carNoise(vec3(vFlake.x * 38.0, vFlake.y * 1.6, vFlake.z * 38.0)); dirt *= mix(1.0, 0.25 + 1.3 * smoothstep(0.35, 0.75, rs), uWet); }'}
                        if (carKind == 7.0) dirt *= 0.35;
                        // dust: a film that lies on what faces the sky
                        float upw = max(0.0, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
                        float dust = clamp(vWear.y * (0.3 + 0.7 * upw) * (0.65 + 0.7 * n1), 0.0, 1.0) * (carKind == 7.0 ? 0.5 : 1.0);
                        carDirt = max(dirt, dust * 0.8);
                        col = mix(col, vec3(0.17, 0.14, 0.105), dirt * 0.92);
                        col = mix(col, vec3(0.5, 0.44, 0.35), dust * 0.6);
                        rough = mix(rough, 0.95, carDirt); metal = mix(metal, 0.0, carDirt);
                        carEmissive *= 1.0 - 0.6 * carDirt;
                        coat *= (1.0 - carDamage) * (1.0 - rust) * (1.0 - carDirt);
                    }
                    #endif
                    // rain: everything shines, and is a shade darker
                    carWetness = uWet;
                    rough = mix(rough, rough * 0.35, carWetness * (1.0 - 0.6 * carDirt));
                    col *= 1.0 - 0.12 * carWetness;
                    carBaseColor = col; carBaseRoughness = rough; carMetalness = metal;
                    carFlake = uFlake * paintMask * (1.0 - carDamage) * (1.0 - carDirt);
                    carClearcoat = coat; carClearcoatRoughness = mix(0.05, 0.02, carWetness);
                    diffuseColor.rgb = carBaseColor;
                }`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                vec3 carSmoothN = normal;
                if (carFlake > 0.0) {
                    // metallic flake: tiny mirrors under the lacquer, each tilted its own way
                    vec3 cell = floor(vFlake * uFlakeK.x);
                    vec3 h = fract(sin(vec3(dot(cell, vec3(12.99, 78.23, 37.72)), dot(cell, vec3(39.35, 11.14, 83.16)), dot(cell, vec3(73.16, 52.24, 9.15)))) * 43758.55) - 0.5;
                    float fade = clamp(1.0 - length(fwidth(vFlake)) * 220.0 * uFlakeK.x / 900.0, 0.0, 1.0);
                    normal = normalize(normal + h * uFlakeK.y * carFlake * fade);
                    ${physical ? 'nhFlake = carFlake * fade; nhFlakeN = normalize(carSmoothN + h * 0.5);' : ''}
                }
                ${physical ? '// the lacquer over the paint, smooth (render/pbr.glsl.js)\n                nhCoat = carClearcoat * uClear; nhCoatRough = carClearcoatRoughness; nhCoatN = carSmoothN;' : ''}`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = carBaseRoughness;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = carMetalness;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += carEmissive;');
        adoptPbr(sh, lighting);
    };
    if (wear) mat.defines = { ...(mat.defines || {}), CAR_WEAR: 1 };
    if (look && !instanced) mat.defines = { ...(mat.defines || {}), CAR_LOOK: 1 };
    mat.customProgramCacheKey = () => `car-${instanced ? 1 : 0}-${physical ? 1 : 0}-${wear ? 1 : 0}${mat.defines && mat.defines.CAR_LOOK ? '-L' : ''}${pbrKey(lighting)}`;
    return mat;
}

export function setFinish(mat, finishName, color) {
    const f = FINISHES[finishName] || FINISHES.metallic;
    mat.userData.uPaintRough.value = f.rough;
    mat.userData.uPaintMetal.value = f.metal;
    mat.userData.uSheen.value = f.sheen || 0;
    mat.userData.uFlake.value = f.flake || 0;
    if (mat.userData.uFlakeK) mat.userData.uFlakeK.value.set(f.flakeSize || 900, f.flakeTilt || 0.11, f.candy || 0);
    if (color !== undefined) mat.userData.uPaint.value.set(color);
    mat.userData.uClear.value = f.clear;
    mat.userData.finish = finishName;
    if (mat.userData.uLook) mat.userData.uLook.value.w = f.carbon ? 1 : 0;      // the carbon look (carlook.js)
    if (f.carbon) setLookOn(mat, true);
}

// Record where a car was hit (its own frame), so that the paint there is scratched and
// chipped. The oldest mark is overwritten when all are in use.
export function addHit(mat, x, y, z, radius) {
    const hits = mat.userData.uHits.value;
    let slot = hits.findIndex((h) => h.w <= 0);
    if (slot < 0) { slot = mat.userData.hitNext = ((mat.userData.hitNext || 0) + 1) % MAX_HITS; }
    hits[slot].set(x, y, z, radius);
    mat.userData.uHitN.value = hits.filter((h) => h.w > 0).length;
}
export function clearHits(mat) { for (const h of mat.userData.uHits.value) h.set(0, 0, 0, 0); mat.userData.uHitN.value = 0; }
export { setLookOn };
void PLATE_ROWS;
