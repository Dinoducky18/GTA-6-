// The material of the ground mesh (roads, pavements, kerbs, runway, pier deck) when
// the photographic textures are there. Which pavement and how worn the asphalt is
// follows the zone class of the place (world/pbr/zones.js), not a district.

import * as THREE from 'three';
import { RL, RL_LAYERS } from '../textures.js';
import { WORLD } from '../plan.js';
import { ZONE_GLSL } from './zones.js';
import { pbrInject, surfUniforms, surfDefines, lay as layOf, hasR10 } from './inject.js';
import { detailUniforms, DETAIL_GLSL, POM_GLSL } from './detail.js';     // (round 9: near detail)

// The tint that brings a "gray" texture set (average mid grey) to a colour.
export function grayTint(hex, k = 1) {
    const c = new THREE.Color(hex);     // linear
    return new THREE.Vector3(c.r / 0.214 * k, c.g / 0.214 * k, c.b / 0.214 * k);
}

export function pbrGroundMaterial(P, markTex) {
    const L = P.surf.L;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.userData.uWet = { value: 0 };
    mat.userData.uDetail = { value: null };   // kept: world/city.js sets it
    // per road layer: x texture set, y tile multiplier, z kind (0 plain, 1 asphalt, 2 pavement), w has markings
    const lay = [], tint = [];
    for (let i = 0; i < RL_LAYERS; i++) { lay.push(new THREE.Vector4(L.asphalt, 1, 1, 1)); tint.push(new THREE.Vector3(3.3, 3.3, 3.4)); }
    tint[RL.WALK].set(1, 1, 1); tint[RL.COBBLE].set(1, 1, 1);
    lay[RL.WALK].set(L.pavement, 1, 2, 0);
    lay[RL.KERB].set(L.kerb ?? L.concreteFloor, L.kerb !== undefined ? 0.6 : 0.5, 0, 0); tint[RL.KERB].set(1.1, 1.1, 1.08);
    lay[RL.RUNWAY].set(L.asphalt, 1.6, 1, 1); tint[RL.RUNWAY].set(4.2, 4.2, 4.2);
    lay[RL.COBBLE].set(L.cobble, 1, 0, 0);
    lay[RL.DECK].set(L.deck ?? L.wood, 1, 0, 0); tint[RL.DECK] = grayTint(0x8a6a4a);
    // farm tracks: packed earth with ruts
    lay[RL.DIRT].set(L.dirt, 1.5, 0, 1); tint[RL.DIRT].set(1.05, 1.0, 0.95);
    tint[RL.HIGHWAY].set(3.0, 3.0, 3.1);
    // pavement per zone class (open, centre, old town, residential, industrial, suburb,
    // farmland): x texture set, y brightness, z how worn the roads are, w tile multiplier
    const walk = [
        new THREE.Vector4(L.pavement, 1.0, 0.5, 1), new THREE.Vector4(L.pavers, 1.0, 0.3, 1), new THREE.Vector4(L.cobble, 1.0, 0.6, 1),
        new THREE.Vector4(L.brickPavers ?? L.paving, 1.0, 0.15, 1), new THREE.Vector4(L.pavementOld ?? L.pavement, 0.78, 1.0, 1.3),
        new THREE.Vector4(L.pavement, 1.08, 0.2, 1), new THREE.Vector4(L.pavementOld ?? L.pavement, 0.92, 0.75, 1.2),
    ];
    // (round 10, the full build: worn and broken tar as two more kinds of old road; cracks from the detail masks)
    const r10 = hasR10(P) ? { R10: true, L_WORN: layOf(P, 'asphaltWorn', 'asphaltOld'), L_DMG: layOf(P, 'roadDamaged', 'asphaltOld') } : {};
    return pbrInject(mat, {
        key: 'ground',
        // lit by the game's own chunk: a film of water as a second layer, the mirror image of the street in it
        lighting: { coat: true, wet: true, planar: 'vPW' },
        defines: { ...surfDefines(P), L_OLD: L.asphaltOld, R_COBBLE: RL.COBBLE, R_DIRT: RL.DIRT, R_HWY: RL.HIGHWAY, ...r10 },
        uniforms: {
            ...surfUniforms(P), ...detailUniforms(), uMark: { value: markTex }, uZone: { value: P.zones.zoneTex },
            uGL: { value: lay }, uGT: { value: tint }, uWalk: { value: walk }, uWet: mat.userData.uWet,
            uWorld: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0) },
        },
        vertDecl: 'attribute float aLayer; varying float vLayer; varying vec2 vRUv;',
        vertCode: 'vLayer = aLayer; vRUv = uv;',
        fragDecl: /* glsl */`
            uniform highp sampler2DArray uMark; uniform sampler2D uZone;
            uniform vec4 uGL[${RL_LAYERS}]; uniform vec3 uGT[${RL_LAYERS}]; uniform vec4 uWalk[7]; uniform float uWet; uniform vec4 uWorld;
            varying float vLayer; varying vec2 vRUv;
            ${DETAIL_GLSL}
            ${POM_GLSL}`,
        fragCode: /* glsl */`
            float Lr = floor(vLayer + 0.5);
            vec4 gq = uGL[int(Lr)];
            vec3 gtint = uGT[int(Lr)];
            bool vert = abs(vNW.y) < 0.5;
            float zc = floor(texture2D(uZone, (vPW.xz - uWorld.xy) / uWorld.zw).r * ${ZONE_GLSL} + 0.5);
            vec4 wk = uWalk[int(clamp(zc, 0.0, 6.0))];
            int layer = int(gq.x + 0.5);
            float tileK = gq.y;
            if (gq.z > 1.5) { layer = int(wk.x + 0.5); gtint = vec3(wk.y); tileK = wk.w; }
            float tile = uSI[layer].x * tileK;
            vec2 wuv = vert ? vec2(vPW.x + vPW.z, vPW.y) : vPW.xz;
            vec2 uv = wuv / tile;
            vec2 gdx = dFdx(uv), gdy = dFdy(uv);
            // (round 9) paving, pavers and cobbles near the camera: parallax occlusion (stones stand up from their joints)
            if (!vert && (gq.z > 1.5 || abs(Lr - float(R_COBBLE)) < 0.5)) uv = nhPom(layer, uv, gdx, gdy, tile, vPW);
            // (round 19) the asphalt and the farm tracks hex-tiled at Ultra (world/pbr/surfq.js): no repeat down a long road
            float arK = !vert && ((gq.z > 0.5 && gq.z < 1.5) || abs(Lr - float(R_DIRT)) < 0.5) ? uAntiRep.y : 0.0;
            Surf s = surfAR(layer, uv, gdx, gdy, arK);
            vec4 slow = texture2D(uPN, vPW.xz / 310.0);
            vec4 mid = texture2D(uPN, vPW.zx / 47.0 + 0.31);
            float asph = (gq.z > 0.5 && gq.z < 1.5) ? 1.0 : 0.0;
            if (asph > 0.5) {
                // old, cracked asphalt where the slow field is high; more of it where roads are worn
                float wear = wk.z;
                float wO = smoothstep(0.64 - 0.34 * wear, 0.78 - 0.34 * wear, slow.r * 0.7 + mid.g * 0.3);
                if (wO > 0.01) {
                    #ifdef R10
                        // which old road: patched tar, worn tar (more where roads are worn), broken tar (only the most worn)
                        int ol = mid.b > 0.55 - 0.15 * wear ? L_WORN : L_OLD;
                        if (wear > 0.7 && slow.g > 0.62) ol = L_DMG;
                        float k2 = tile / uSI[ol].x;
                        Surf o = surf(ol, uv * k2 + 0.37, gdx * k2, gdy * k2);
                        o.c *= 0.25 * uSI[L_OLD].z / max(uSI[ol].z, 0.02);
                        // (the worn and broken tar photos are browner than the grey asphalt: their detail, the old road's grey)
                        o.c = mix(vec3(lum(o.c)), o.c, 0.25);
                    #else
                    float k2 = tile / uSI[L_OLD].x;
                    Surf o = surf(L_OLD, uv * k2 + 0.37, gdx * k2, gdy * k2);
                    o.c *= 0.25;
                    #endif
                    s = surfMix(s, o, wO);
                }
                // the same asphalt once more, turned and much larger: no visible repeat
                vec3 far = surfCol(layer, uv.yx * 0.23 + 0.13, gdx.yx * 0.23, gdy.yx * 0.23);
                s.c *= mix(1.0, lum(far) / uSI[layer].z, 0.55);
                // squares of newer tar where the road was dug up
                vec2 pc = floor(vPW.xz / vec2(5.0, 3.0));
                float ph = fract(sin(dot(pc, vec2(12.9898, 78.233))) * 43758.5453);
                vec2 pf = fract(vPW.xz / vec2(5.0, 3.0));
                float tarK = step(0.985 - 0.05 * wear, ph) * step(0.08, pf.x) * step(pf.x, 0.92) * step(0.1, pf.y) * step(pf.y, 0.9);
                s.c *= 1.0 - 0.3 * tarK; s.r -= 0.12 * tarK;
                #ifdef HAS_DET
                    // (round 10) hairline cracks, more where roads are worn, and oily smudges in the lanes
                    vec3 dm = texture2D(uDet, vPW.xz / 6.1 + 0.27).rgb;
                    float crk = smoothstep(0.78, 0.97, dm.b) * (0.35 + 0.65 * wear);
                    s.c *= 1.0 - 0.45 * crk - 0.1 * smoothstep(0.6, 1.0, dm.g); s.r = min(1.0, s.r + 0.15 * crk);
                #endif
            } else {
                // stains and wear on paving
                s.c *= 1.0 - 0.22 * smoothstep(0.55, 0.85, mid.a) - 0.12 * smoothstep(0.6, 0.9, slow.g);
                #ifdef HAS_DET
                    vec3 dm = texture2D(uDet, wuv / 4.7).rgb;
                    s.c *= 1.0 - 0.3 * smoothstep(0.8, 0.97, dm.b) * wk.z - 0.14 * smoothstep(0.5, 1.0, dm.g);
                #endif
            }
            if (uAntiRep.z > 0.0 && asph > 0.5 && !vert && (Lr < 3.5 || abs(Lr - float(R_HWY)) < 0.5)) {
                // (round 19) the road's edges (u runs 0 to 1 across the street strips: world/roads.js): grime in the gutter
                // at the kerb, and the asphalt worn and ravelled just inside it, more where roads are worn
                float eu = min(vRUv.x, 1.0 - vRUv.x);
                float gut = (1.0 - smoothstep(0.0, 0.022 + 0.018 * mid.b, eu)) * uAntiRep.z;
                s.c *= 1.0 - 0.3 * gut; s.r = min(1.0, s.r + 0.06 * gut);
                float rav = smoothstep(0.08, 0.03, eu) * smoothstep(0.5, 0.75, mid.b * 0.7 + texture2D(uPN, vPW.xz / 2.3).g * 0.5) * uAntiRep.z * (0.35 + 0.65 * wk.z);
                s.c *= 1.0 + 0.2 * rav; s.ao *= 1.0 - 0.25 * rav;
            }
            vec3 c = s.c * gtint * (0.86 + 0.26 * slow.a + 0.08 * (mid.r - 0.5));
            // (round 20) country roads and highways (no kerb, the open roadside: zone farmland, suburb, open): the outer edge
            // of the tar dusty and broken towards the dirt shoulder, with the dark streaks of tyres that ran onto it
            if (asph > 0.5 && !vert && (abs(Lr - 3.0) < 0.5 || abs(Lr - float(R_HWY)) < 0.5) && (zc > 4.5 || zc < 0.5)) {
                float eu = min(vRUv.x, 1.0 - vRUv.x);
                float ed = smoothstep(0.075, 0.0, eu + (texture2D(uPN, vPW.xz / 3.1).g - 0.5) * 0.05);
                vec3 dust = vec3(0.42, 0.36, 0.28) * (0.85 + 0.3 * mid.r);
                c = mix(c, dust, ed * 0.75);
                float tyre = smoothstep(0.04, 0.0, abs(eu - 0.11 - 0.015 * sin(vPW.x * 0.07 + vPW.z * 0.05))) * smoothstep(0.35, 0.7, slow.g * 0.6 + mid.b * 0.6);
                c *= 1.0 - 0.28 * tyre;
                s.r = mix(s.r, 0.95, ed);
            }
            // paint
            if (gq.w > 0.5) {
                vec4 mk = texture(uMark, vec3(vRUv, Lr));
                float grain = texture2D(uPN, vPW.xz / 1.7).b;
                float worn = smoothstep(0.3, 0.7, s.ao) * (0.45 + 0.55 * smoothstep(0.1, 0.8, grain * 0.6 + mid.g * 0.7 - 0.15));
                float bright = step(0.35, lum(mk.rgb) / max(mk.a, 0.05));
                float k = mix(1.0, worn, bright);
                c = c * (1.0 - mk.a * k) + mk.rgb * k;
                s.r = mix(s.r, 0.55, mk.a * k * bright);
            }
            // rain
            float flatK = vert ? 0.0 : 1.0;
            float low = slow.r * 0.5 + mid.r * 0.5 + (1.0 - s.ao) * 0.3;
            float puddle = smoothstep(0.55, 0.65, low) * uWet * flatK * (asph > 0.5 ? 1.0 : 0.6);
            // (render/pbr.glsl.js: darker, smoother, a water film; standing water is a mirror)
            float rgh = s.r;
            nhWetSurface(c, rgh, uWet, puddle, asph > 0.5 ? 1.0 : 0.75);
            diffuseColor.rgb *= c;
            pbrRough = rgh;
            // (round 20) the farm tracks are dry, dusty earth: matte (render/pbr.glsl.js nhDust), less so as they get wet
            if (abs(Lr - float(R_DIRT)) < 0.5) nhDust = (1.0 - puddle) * (1.0 - uWet * 0.8);
            pbrAO = mix(1.0, s.ao, 0.8 * (1.0 - puddle));
            // (round 9) the fine grain of the aggregate or the paving's pores near the camera, faded out by 40-50 m
            if (!vert) { float detCav = 1.0; s.n = nhDetailN(s.n, wuv / 0.7, asph > 0.5 ? 0.0 : 1.0, 0.7, nhDetW(vPW) * (1.0 - puddle), vPW, detCav); pbrAO *= detCav; }
            vec3 N = normalize(vNW);
            pbrN = vert ? N : surfWorld(s.n, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -1.0), N, 1.0 - 0.7 * puddle);
            if (uWet > 0.0 && !vert) {
                // the water's own surface: level, with the rings of falling drops and a little of the road's grain where it is only damp
                vec2 rp = nhRainRipples(vPW.xz, nhWeather.z, nhWeather.y) * puddle;
                vec3 wn = normalize(mix(pbrN, N, 0.55 + 0.45 * puddle) + vec3(rp.x, 0.0, rp.y));
                nhCoatN = mat3(viewMatrix) * wn;
            }`,
    });
}
