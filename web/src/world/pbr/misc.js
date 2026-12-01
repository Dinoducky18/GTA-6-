// The smaller surfaces from the same few photographic sets, tinted by the colour each
// thing already has: roof clutter, cornices, hedges and fences (boxes), tanks and
// chimneys (cylinders), shipping containers, tiled gable roofs, tree trunks. The
// texture is laid on from the side the surface faces (no UVs needed), and the set is
// chosen from what the thing is: green boxes are hedges, brown ones timber, the rest
// concrete; cylinders are painted steel that rusts.

import * as THREE from 'three';
import { pbrInject, surfUniforms, surfDefines, lay, hasR10 } from './inject.js';
import { bledTexture } from '../textures.js';
import { noteTexture } from '../../assets/textures.js';

// uvp, T, U from the side the surface faces; colour is normalised so that the thing's
// own colour (vertex or instance colour, applied by three.js afterwards) stays its
// average colour.
const FACE_GLSL = /* glsl */`
    vec3 N = normalize(vNW); vec3 an = abs(N);
    vec2 uvp; vec3 T; vec3 U;
    if (an.y > an.x && an.y > an.z) { uvp = vPW.xz; T = vec3(1.0, 0.0, 0.0); U = vec3(0.0, 0.0, -1.0); }
    else if (an.x > an.z) { uvp = vec2(vPW.z * sign(N.x), -vPW.y); T = vec3(0.0, 0.0, sign(N.x)); U = vec3(0.0, 1.0, 0.0); }
    else { uvp = vec2(-vPW.x * sign(N.z), -vPW.y); T = vec3(-sign(N.z), 0.0, 0.0); U = vec3(0.0, 1.0, 0.0); }
    vec2 fdx = dFdx(uvp), fdy = dFdy(uvp);
    vec4 slow = texture2D(uPN, uvp / 53.0 + N.xz * 0.3);
`;

function base(P, opts) {
    const L = P.surf.L;
    return pbrInject(opts.mat, {
        key: opts.key,
        defines: { ...surfDefines(P), L_GRASS: L.grass, L_WOOD: L.wood, L_CONC: L.concrete, L_CORR: L.corrugated, L_RUST: L.rust, L_TILE: L.rooftile, L_PLASTER: L.plaster, L_BARK: L.bark, L_METAL: L.metal, L_CONT: L.container, L_SLATE: L.slate, L_ROOFOLD: L.roofOld, ...(opts.defines || {}) },
        uniforms: { ...surfUniforms(P), ...(opts.uniforms || {}) },
        vertDecl: opts.vertDecl, vertCode: opts.vertCode, fragDecl: opts.fragDecl, fragCode: opts.fragCode,
    });
}

// Boxes: roof clutter, cornices and parapets, hedges, fences, kerbs of plazas.
export function pbrPlainMaterial(P) {
    return base(P, {
        key: 'plain',
        mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 }),
        fragCode: /* glsl */`
            ${FACE_GLSL}
            vec3 vc = vColor.rgb;
            float green = vc.g - max(vc.r, vc.b), brown = vc.r - vc.b;
            int layer = L_CONC; float k = 1.0; float bump = 1.0;
            if (green > 0.035) { layer = L_GRASS; k = 0.55; bump = 2.5; }
            else if (brown > 0.12 && vc.g < 0.5) { layer = L_WOOD; }
            float t = uSI[layer].x * k;
            Surf s = surf(layer, uvp / t, fdx / t, fdy / t);
            vec3 c = s.c / max(uSI[layer].z, 0.05);
            if (layer == L_GRASS) c = mix(vec3(lum(c)), c, 0.6) * (0.75 + 0.5 * slow.r);
            else c *= (0.88 + 0.24 * slow.a) * (1.0 - 0.25 * smoothstep(0.55, 0.9, texture2D(uPN, vec2(uvp.x * 0.3, uvp.y * 0.03)).g) * (1.0 - an.y));
            diffuseColor.rgb *= min(c, vec3(2.2));
            pbrRough = layer == L_CONC ? mix(s.r, 0.6, 0.3) : s.r;
            pbrAO = mix(1.0, s.ao, layer == L_GRASS ? 1.0 : 0.6);
            pbrN = surfWorld(s.n, T, U, N, bump);
            ${FENCE_GLSL}`,
        vertDecl: 'varying vec4 vFence;',
        vertCode: FENCE_VERT,
        fragDecl: 'varying vec4 vFence;',
    });
}

// Fences by type, drawn into the thin boxes the land already has (no new geometry, no new
// draw call, the same program): a thin upright box of one of the fence colours of
// world/lots.js and lots_county.js becomes chain-link (diamond mesh, posts and rails; the
// holes are cut out, finer than a pixel they thin out evenly), a wire fence (posts and
// three wires), a ranch fence (three rails on posts), a picket fence (boards with gaps
// and pointed tops) or a close-boarded fence (boards, their joints and a capping rail).
// The collision stays the box's. vFence: x the kind (0 none), y metres along the fence,
// z height above its foot, w its height.
const FENCE_VERT = /* glsl */`
    vFence = vec4(0.0);
    #ifdef USE_INSTANCING
    {
        float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz), sz = length(instanceMatrix[2].xyz);
        if (min(sx, sz) < 0.2 && max(sx, sz) > 1.2 && sy > 0.6 && sy < 2.8) {
            vec3 c = vec3(1.0);
            #ifdef USE_INSTANCING_COLOR
                c = instanceColor.rgb;
            #endif
            float kind = 0.0;
            if (distance(c, vec3(0.254, 0.279, 0.305)) < 0.03) kind = 1.0;                 // chain-link
            else if (distance(c, vec3(0.323, 0.254, 0.168)) < 0.03) kind = 2.0;            // wire on posts
            else if (distance(c, vec3(0.807, 0.776, 0.701)) < 0.03 || distance(c, vec3(0.693, 0.645, 0.539)) < 0.03) kind = sy < 1.45 ? 3.0 : 4.0;   // ranch rails / pickets
            else if (distance(c, vec3(0.254, 0.145, 0.069)) < 0.03 || distance(c, vec3(0.195, 0.102, 0.045)) < 0.03) kind = 5.0;   // close boards
            if (kind > 0.0) vFence = vec4(kind, sx > sz ? transformed.x * sx : transformed.z * sz, transformed.y * sy, sy);
        }
    }
    #endif
`;
const FENCE_GLSL = /* glsl */`
    if (vFence.x > 0.5) {
        float kind = floor(vFence.x + 0.5), u = vFence.y, h = vFence.z, Hh = vFence.w;
        float pw = fwidth(u) + fwidth(h);
        // a clean cut near the camera, an even thinning (dithered) where the bars get finer than a pixel
        float dither = mix(0.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), smoothstep(0.015, 0.06, pw));
        // a band of half-width w round the nearest multiple of p, antialiased to a coverage
        #define BAND(x, p, w) (1.0 - smoothstep((w) - pw, (w) + pw, abs(fract((x) / (p) + 0.5) - 0.5) * (p)))
        float top = Hh - 0.2;       // (the boxes stand 0.2 m in the ground)
        float hh = h - 0.2;
        if (kind == 1.0 || kind == 2.0) {
            float post = BAND(u, kind == 1.0 ? 3.0 : 3.5, kind == 1.0 ? 0.03 : 0.045);
            float cover;
            if (kind == 1.0) {
                float rail = max(1.0 - smoothstep(0.03 - pw, 0.03 + pw, abs(h - Hh + 0.04)), 1.0 - smoothstep(0.02 - pw, 0.02 + pw, abs(hh - 0.04)));
                vec2 q = vec2(u + h, u - h) / 0.065;
                vec2 fw = fwidth(q);
                vec2 d = abs(fract(q) - 0.5);
                vec2 l = 1.0 - smoothstep(vec2(0.42) - fw, vec2(0.42) + fw, vec2(0.5) - d);
                float mesh = mix(max(l.x, l.y), 0.3, smoothstep(0.25, 0.7, max(fw.x, fw.y)));
                cover = max(max(post, rail), mesh);
                diffuseColor.rgb *= mix(0.75, 1.15, mesh) * (1.0 - 0.25 * post);
                pbrRough = 0.45;
            } else {
                float wires = 0.0;
                for (int k = 0; k < 3; k++) wires = max(wires, 1.0 - smoothstep(0.01 - pw, 0.01 + pw, abs(hh - (0.25 + 0.3 * float(k)))));
                cover = max(post, wires * 0.9);
                diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, vec3(0.45, 0.45, 0.47), wires * (1.0 - post));
            }
            if (cover < 0.98 && dither >= cover) discard;
        } else if (kind == 3.0) {
            float post = BAND(u, 2.4, 0.06);
            float rails = 0.0;
            for (int k = 0; k < 3; k++) rails = max(rails, 1.0 - smoothstep(0.07 - pw, 0.07 + pw, abs(hh - (0.25 + 0.33 * float(k)))));
            float cover = max(post, rails);
            if (h > Hh - 0.04 && post < 0.5) cover = 0.0;
            if (cover < 0.98 && dither >= cover) discard;
            diffuseColor.rgb *= 0.92 + 0.08 * post;
        } else if (kind == 4.0) {
            float b = abs(fract(u / 0.11 + 0.5) - 0.5) * 0.11;      // distance to the middle of a board
            float gap = smoothstep(0.035 - pw, 0.035 + pw, b);
            float point = hh - (top - 0.1) + b * 2.2;              // the pointed tops
            if (point > 0.1 || gap > 0.5 && dither < gap) discard;
            float rail = max(1.0 - smoothstep(0.035, 0.045, abs(hh - 0.3)), 1.0 - smoothstep(0.035, 0.045, abs(hh - top + 0.35)));
            diffuseColor.rgb *= 1.0 - 0.12 * rail;
        } else {
            float b = abs(fract(u / 0.15 + 0.5) - 0.5) * 0.15;
            float joint = 1.0 - smoothstep(0.004, 0.004 + pw, b);
            float cap = smoothstep(top - 0.06, top - 0.05, hh);
            diffuseColor.rgb *= (1.0 - 0.45 * joint * (1.0 - cap)) * (0.94 + 0.12 * fract(sin(floor(u / 0.15) * 12.9898) * 43758.5));
            diffuseColor.rgb *= 1.0 + 0.1 * cap;
        }
        #undef BAND
    }`;

// Cylinders: tanks, silos, chimneys, columns, masts.
// Round 18: the owner saw round tanks wearing a stretched window façade: the layer was the
// glass towers' blue curtain-wall set, laid on from the side the surface faces (a box
// projection, with seams and a stretch of up to 1.4 times at every 45 degrees). Now the side
// has its own coordinates, round the cylinder in metres (the angle times the radius, from the
// instance's own size) and up in metres, so nothing is stretched, and its own material: a tank
// or a silo (radius 1.5 m and more) is painted steel plate with welded rings every 2.4 m,
// staggered vertical seams, rows of rivets, a caged ladder, a pipe and rust weeping from the
// seams; a chimney, a column or a mast is concrete with pour joints. The tops are a steel or
// concrete roof with its seams, seen from above.
const CYL_VERT = /* glsl */`
    vCyl = vec4(0.0, 0.0, 1.0, 1.0);
    {
        float r = 1.0, hgt = 1.0;
        #ifdef USE_INSTANCING
            r = length(instanceMatrix[0].xyz); hgt = length(instanceMatrix[1].xyz);
        #endif
        vCyl = vec4(atan(position.z, position.x), position.y + 0.5, r, hgt);
    }
`;
export function pbrCylinderMaterial(P) {
    return base(P, {
        key: 'cyl',
        mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 }),
        vertDecl: 'varying vec4 vCyl;',
        vertCode: CYL_VERT,
        fragDecl: 'varying vec4 vCyl;',
        fragCode: /* glsl */`
            vec3 N = normalize(vNW); vec3 an = abs(N);
            float r = max(vCyl.z, 0.05), hgt = vCyl.w;
            bool cap = an.y > 0.7;
            bool tank = r >= 1.5;
            // round the side in metres, and up in metres; the caps from above
            float ang = vCyl.x;
            vec2 uvp = cap ? vPW.xz : vec2(ang * r, vCyl.y * hgt);
            vec3 T = cap ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-sin(ang), 0.0, cos(ang)));
            vec3 U = cap ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
            // (the seam of the angle at -pi..pi: the derivatives of the unwrapped coordinate)
            vec2 fdx = dFdx(uvp), fdy = dFdy(uvp);
            if (!cap && abs(fdx.x) > r) fdx.x = 0.0; if (!cap && abs(fdy.x) > r) fdy.x = 0.0;
            vec4 slow = texture2D(uPN, uvp / 37.0 + 0.13);
            float hy = vCyl.y * hgt;          // metres above the foot
            float circ = 6.2831853 * r;
            if (tank) {
                // painted plate: the paint is the thing's own colour, a little uneven, dirtier low down
                Surf s = surf(L_CONC, uvp / 3.0, fdx / 3.0, fdy / 3.0);
                float grime = 0.06 * (lum(s.c) / max(uSI[L_CONC].z, 0.05) - 1.0);
                vec3 c = vec3(0.98 + grime) * (0.94 + 0.1 * slow.a) * (cap ? 0.92 : 1.0 - 0.12 * smoothstep(2.5, 0.0, hy));
                float seam = 0.0, rivet = 0.0, ao = 1.0;
                if (!cap) {
                    // welded rings every 2.4 m, vertical seams every quarter or sixth of the way round, staggered per ring
                    float ring = floor(hy / 2.4), fy = fract(hy / 2.4) * 2.4;
                    float dRing = min(fy, 2.4 - fy);
                    float nv = max(4.0, floor(circ / 3.2));
                    float fu = fract(uvp.x / (circ / nv) + 0.5 * mod(ring, 2.0)) * (circ / nv);
                    float dSeam = min(fu, circ / nv - fu);
                    float px = max(length(vec2(fdx.y, fdy.y)), 0.004);
                    seam = max(1.0 - smoothstep(0.0, 0.02 + px, dRing), 1.0 - smoothstep(0.0, 0.015 + px, dSeam));
                    // rivets along both, every 15 cm
                    vec2 rp = vec2(fract(uvp.x / 0.15) - 0.5, (dRing - 0.07) / 0.15);
                    float rv = 1.0 - smoothstep(0.012, 0.022 + px, length(rp * 0.15));
                    vec2 rq = vec2((dSeam - 0.06) / 0.15, fract(hy / 0.15) - 0.5);
                    rivet = max(rv, (1.0 - smoothstep(0.012, 0.022 + px, length(rq * 0.15))));
                    // a caged ladder up one side and a pipe down another
                    float la = mod(ang - 0.7 + 3.14159, 6.2831853) - 3.14159, lx = la * r;
                    float ladder = 1.0 - smoothstep(0.24, 0.26 + px, abs(lx));
                    float rails = ladder * (1.0 - smoothstep(0.03, 0.05 + px, abs(abs(lx) - 0.2)));
                    float rungs = ladder * (1.0 - smoothstep(0.015, 0.03 + px, abs(fract(hy / 0.3) - 0.5) * 0.3));
                    float cage = ladder * step(2.2, hy) * (1.0 - smoothstep(0.02, 0.04 + px, abs(fract(hy / 0.9) - 0.5) * 0.9));
                    float pa = mod(ang + 2.2 + 3.14159, 6.2831853) - 3.14159, pxl = pa * r;
                    float pipe = 1.0 - smoothstep(0.07, 0.09 + px, abs(pxl));
                    float pipeLit = pipe * (0.7 + 0.5 * (1.0 - abs(pxl) / 0.09));
                    c *= 1.0 - 0.35 * seam;
                    c *= 1.0 + 0.25 * rivet;
                    c = mix(c, vec3(0.35), max(rails, max(rungs, cage)) * 0.9);
                    c = mix(c, vec3(0.55) * pipeLit / max(vColor.rgb, vec3(0.08)), pipe);
                    ao = 1.0 - 0.3 * ladder * (1.0 - max(rails, rungs)) - 0.25 * seam;
                    // rust weeps down from the seams and the rivets (below each ring), more near the foot
                    float drip = smoothstep(0.55, 0.85, texture2D(uPN, vec2(uvp.x * 0.37, hy * 0.035) + 0.4).r);
                    float below = exp(-fy * 1.6) * drip + 0.25 * smoothstep(1.5, 0.0, hy) * drip;
                    vec3 rust = surfCol(L_RUST, uvp / 2.0, fdx / 2.0, fdy / 2.0);
                    diffuseColor.rgb *= min(c, vec3(1.6));
                    diffuseColor.rgb = mix(diffuseColor.rgb, rust * 0.75, clamp(below * 0.6, 0.0, 0.6));
                    pbrRough = mix(0.45, 0.85, below); pbrMetal = mix(0.35, 0.05, below);
                    pbrAO = ao;
                    pbrN = normalize(N + T * 0.25 * (rivet - seam) * 0.3);
                } else {
                    // the roof: plates in rings round the centre, a hatch
                    diffuseColor.rgb *= min(c, vec3(1.6)) * (1.0 - 0.25 * step(abs(fract(length(vPW.xz - floor(vPW.xz / 1e4) * 1e4) / 2.0) - 0.5), 0.01));
                    pbrRough = 0.6; pbrMetal = 0.3; pbrAO = 1.0; pbrN = N;
                }
            } else {
                // concrete or brick-faced: pour joints every 1.5 m, darker at the top (soot) for a chimney
                float t = uSI[L_CONC].x;
                Surf s = surf(L_CONC, uvp / t, fdx / t, fdy / t);
                vec3 c = s.c / max(uSI[L_CONC].z, 0.05) * (0.9 + 0.2 * slow.a);
                float joint = cap ? 0.0 : step(abs(fract(hy / 1.5) - 0.5), 0.008);
                float soot = cap ? 0.0 : smoothstep(hgt * 0.75, hgt, hy) * 0.45;
                diffuseColor.rgb *= min(c, vec3(2.0)) * (1.0 - 0.3 * joint) * (1.0 - soot);
                pbrRough = mix(s.r, 0.8, 0.3); pbrMetal = 0.02;
                pbrAO = mix(1.0, s.ao, 0.6);
                pbrN = surfWorld(s.n, T, U, N, 0.8);
            }`,
    });
}

// Shipping containers: corrugated steel in the box's own frame, door gear at one end,
// rust along the bottom rail and the roof edge.
export function pbrContainerMaterial(P) {
    return base(P, {
        key: 'container',
        mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.4 }),
        vertDecl: 'varying vec3 vLP; varying vec3 vCT;',
        vertCode: /* glsl */`
            vLP = position;
            vec3 tl = abs(normal.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            #ifdef USE_INSTANCING
                tl = mat3(instanceMatrix) * tl;
            #endif
            vCT = normalize(mat3(modelMatrix) * tl);`,
        fragDecl: 'varying vec3 vLP; varying vec3 vCT;',
        fragCode: /* glsl */`
            vec3 N = normalize(vNW);
            bool top = abs(N.y) > 0.5;
            bool endFace = abs(vLP.x) > 5.9 && !top;
            vec2 uvp = top ? vLP.xz : (endFace ? vec2(vLP.z, -vLP.y) : vec2(vLP.x, -vLP.y));
            float t = uSI[L_CONT].x * 0.6;
            vec2 fdx = dFdx(uvp), fdy = dFdy(uvp);
            // the corrugation of the texture runs along v: turn it for the roof
            vec2 cu = top ? uvp.yx : uvp;
            Surf s = surf(L_CONT, cu / t, (top ? fdx.yx : fdx) / t, (top ? fdy.yx : fdy) / t);
            vec3 c = s.c / max(uSI[L_CONT].z, 0.05);
            vec4 slow = texture2D(uPN, uvp / 7.0 + vPW.xz / 91.0);
            float frame = step(5.93, abs(vLP.x)) + step(2.52, vLP.y) + step(vLP.y, 0.08) + (endFace ? 0.0 : step(1.18, abs(vLP.z)) * (top ? 1.0 : 0.0));
            c *= mix(1.0, 0.6, clamp(frame, 0.0, 1.0));
            if (endFace && vLP.x > 0.0) {
                // doors: two leaves, four locking bars
                float bar = step(abs(abs(vLP.z) - 0.35), 0.025) + step(abs(abs(vLP.z) - 0.85), 0.025);
                c *= 1.0 - 0.45 * clamp(bar + step(abs(vLP.z), 0.012), 0.0, 1.0);
            }
            c *= 0.85 + 0.25 * slow.a;
            float rk = smoothstep(0.55, 0.8, slow.r + (1.0 - smoothstep(0.0, 0.5, vLP.y)) * 0.3 + smoothstep(2.3, 2.6, vLP.y) * 0.15) * 0.7;
            vec3 rust = surfCol(L_RUST, uvp / 2.0, fdx / 2.0, fdy / 2.0);
            diffuseColor.rgb *= min(c, vec3(2.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, rust * 0.8 / max(vColor.rgb, vec3(0.05)), rk);
            pbrRough = mix(mix(s.r, 0.5, 0.4), 0.9, rk); pbrMetal = mix(0.45, 0.05, rk);
            pbrAO = mix(1.0, s.ao, 0.7);
            vec3 T = normalize(vCT), U = top ? normalize(cross(T, N)) : vec3(0.0, 1.0, 0.0);
            pbrN = surfWorld(top ? s.n.yxz : s.n, T, U, N, 1.0);`,
    });
}

// Gable roofs: tiles down the slope, plaster on the gable ends. Uses the same
// per-instance box as world/city.js's roof material (ridge along the box's z).
export function pbrGableMaterial(P) {
    return base(P, {
        key: 'gable',
        mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.05 }),
        // (round 10, the full build: barrel tiles, profiled metal and a second slate on some roofs, weathered render on some gable ends)
        defines: hasR10(P) ? { R10: true, L_TILE2: lay(P, 'roofSpanish', 'rooftile'), L_METALR: lay(P, 'roofMetal', 'roofOld'), L_SLATE2: lay(P, 'roofSlate2', 'slate'), L_PLASTER2: lay(P, 'plasterWeathered', 'plaster') } : {},
        vertDecl: 'varying vec2 vRoof; varying float vEnd; varying vec3 vRidge; varying float vRoofH;',
        vertCode: /* glsl */`
            vRoofH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
            vec3 gsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vRoof = vec2(position.z * gsc.z, (1.0 - position.y) * length(vec2(0.5 * gsc.x, gsc.y)));
            vEnd = step(0.9, abs(normal.z));
            vRidge = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)));`,
        fragDecl: 'varying vec2 vRoof; varying float vEnd; varying vec3 vRidge; varying float vRoofH;',
        fragCode: /* glsl */`
            vec3 N = normalize(vNW);
            vec4 slow = texture2D(uPN, vPW.xz / 37.0);
            if (vEnd > 0.5) {
                vec2 uvp = vec2(dot(vPW.xz, vec2(1.0)), -vPW.y);
                int pl = L_PLASTER;
                #ifdef R10
                    if (vRoofH > 0.6) pl = L_PLASTER2;
                #endif
                float t = uSI[pl].x;
                Surf s = surf(pl, uvp / t, dFdx(uvp) / t, dFdy(uvp) / t);
                diffuseColor.rgb = vec3(0.62, 0.59, 0.53) * s.c / max(uSI[pl].z, 0.05) / max(vColor.rgb, vec3(0.05)) * (0.9 + 0.2 * slow.r);
                pbrRough = 0.85; pbrAO = mix(1.0, s.ao, 0.5);
            } else {
                // clay tiles on red roofs, old weathered tiles on brown ones, slates on grey ones
                int rl = vColor.r > vColor.b * 1.45 ? L_TILE : vColor.r > vColor.b * 1.1 ? L_ROOFOLD : L_SLATE;
                #ifdef R10
                    if (vRoofH < 0.38) rl = rl == L_TILE ? L_TILE2 : rl == L_ROOFOLD ? L_METALR : L_SLATE2;
                #endif
                float t = uSI[rl].x;
                vec2 uvp = vRoof;
                Surf s = surf(rl, uvp / t, dFdx(uvp) / t, dFdy(uvp) / t);
                vec3 c = s.c / max(uSI[rl].z, 0.05);
                // moss and weather: darker towards the eaves and in patches
                c *= (0.82 + 0.3 * slow.a) * (1.0 - 0.25 * smoothstep(0.5, 0.8, slow.g));
                diffuseColor.rgb *= min(c, vec3(2.2));
                pbrRough = s.r; pbrAO = mix(1.0, s.ao, 0.9);
                vec3 T = normalize(vRidge), U = cross(N, T);
                if (U.y < 0.0) U = -U;
                pbrN = surfWorld(s.n, T, U, N, 1.2);
            }`,
    });
}

// Tree trunks and branches: bark over the trunk's own colour.
export function pbrTrunkMaterial(P) {
    return base(P, {
        key: 'trunk',
        mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
        fragCode: /* glsl */`
            ${FACE_GLSL}
            float t = uSI[L_BARK].x;
            Surf s = surf(L_BARK, uvp / t, fdx / t, fdy / t);
            diffuseColor.rgb *= min(s.c / max(uSI[L_BARK].z, 0.05), vec3(2.0)) * 0.9;
            pbrRough = 0.92; pbrAO = s.ao;
            pbrN = surfWorld(s.n, T, U, N, 1.6);`,
    });
}

// Crown textures made of photographed leaves: the same kind of cluster card the game
// paints for itself, with real leaves stamped on it.
export function pbrLeafTexture(P, kind, size) {
    const use = kind === 'pine' ? 'needles' : 'leaves';
    const at = P.atlas[use];
    if (!at || kind === 'palm') return null;
    const src = document.createElement('canvas');
    src.width = src.height = at.size;
    const sctx = src.getContext('2d');
    const img = sctx.createImageData(at.size, at.size);
    const tint = kind === 'pine' ? [0.5, 0.78, 0.5] : [0.62, 0.78, 0.5];
    for (let i = 0; i < at.data.length; i += 4) {
        img.data[i] = at.data[i] * tint[0]; img.data[i + 1] = at.data[i + 1] * tint[1]; img.data[i + 2] = at.data[i + 2] * tint[2]; img.data[i + 3] = at.data[i + 3];
    }
    sctx.putImageData(img, 0, 0);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    let seed = kind === 'pine' ? 61 : 51;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const cols = 2, rows = kind === 'pine' ? 4 : 2;
    const n = kind === 'pine' ? 260 : 150;
    for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * size * 0.43;
        const x = size / 2 + Math.cos(a) * r, y = size / 2 + Math.sin(a) * r;
        const cw = at.size / cols, ch = at.size / rows;
        const ci = Math.floor(rnd() * cols), cj = Math.floor(rnd() * rows);
        const s = size * (kind === 'pine' ? 0.3 + rnd() * 0.16 : 0.15 + rnd() * 0.09);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(kind === 'pine' ? a + (rnd() - 0.5) * 1.2 : rnd() * Math.PI * 2);
        // darker towards the middle of the cluster, lighter at its rim
        ctx.globalAlpha = 1;
        ctx.filter = `brightness(${(0.62 + 0.55 * (r / (size * 0.43)) + (rnd() - 0.5) * 0.25).toFixed(2)})`;
        ctx.drawImage(src, ci * cw, cj * ch, cw, ch, -s / 2, -s * (ch / cw) / 2, s, s * (ch / cw));
        ctx.restore();
    }
    noteTexture(size, size);
    return bledTexture(c);
}
