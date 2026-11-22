// The smaller surfaces from the same few photographic sets, tinted by the colour each
// thing already has: roof clutter, cornices, hedges and fences (boxes), tanks and
// chimneys (cylinders), shipping containers, tiled gable roofs, tree trunks. The
// texture is laid on from the side the surface faces (no UVs needed), and the set is
// chosen from what the thing is: green boxes are hedges, brown ones timber, the rest
// concrete; cylinders are painted steel that rusts.

import * as THREE from 'three';
import { pbrInject, surfUniforms, surfDefines } from './inject.js';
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
            pbrN = surfWorld(s.n, T, U, N, bump);`,
    });
}

// Cylinders: tanks, silos, chimneys, columns, masts.
export function pbrCylinderMaterial(P) {
    return base(P, {
        key: 'cyl',
        mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 }),
        fragCode: /* glsl */`
            ${FACE_GLSL}
            float t = uSI[L_METAL].x;
            Surf s = surf(L_METAL, uvp / t, fdx / t, fdy / t);
            vec3 c = s.c / max(uSI[L_METAL].z, 0.05) * (0.9 + 0.2 * slow.a);
            // rust runs down from seams
            float rk = smoothstep(0.5, 0.8, texture2D(uPN, vec2(uvp.x * 0.23, uvp.y * 0.021) + 0.4).r) * (1.0 - an.y) * 0.75;
            vec3 rust = surfCol(L_RUST, uvp / 2.0, fdx / 2.0, fdy / 2.0);
            // welded rings every two metres and a bit
            float ring = (1.0 - an.y) * step(abs(fract(vPW.y / 2.4) - 0.5), 0.012);
            diffuseColor.rgb *= min(c, vec3(2.0)) * (1.0 - 0.3 * ring);
            diffuseColor.rgb = mix(diffuseColor.rgb, rust * 0.8 / max(vColor.rgb, vec3(0.05)), rk);
            pbrRough = mix(0.5, 0.9, rk); pbrMetal = mix(0.45, 0.05, rk);
            pbrAO = mix(1.0, s.ao, 0.5);
            pbrN = surfWorld(s.n, T, U, N, 0.6);`,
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
        vertDecl: 'varying vec2 vRoof; varying float vEnd; varying vec3 vRidge;',
        vertCode: /* glsl */`
            vec3 gsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vRoof = vec2(position.z * gsc.z, (1.0 - position.y) * length(vec2(0.5 * gsc.x, gsc.y)));
            vEnd = step(0.9, abs(normal.z));
            vRidge = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)));`,
        fragDecl: 'varying vec2 vRoof; varying float vEnd; varying vec3 vRidge;',
        fragCode: /* glsl */`
            vec3 N = normalize(vNW);
            vec4 slow = texture2D(uPN, vPW.xz / 37.0);
            if (vEnd > 0.5) {
                vec2 uvp = vec2(dot(vPW.xz, vec2(1.0)), -vPW.y);
                float t = uSI[L_PLASTER].x;
                Surf s = surf(L_PLASTER, uvp / t, dFdx(uvp) / t, dFdy(uvp) / t);
                diffuseColor.rgb = vec3(0.62, 0.59, 0.53) * s.c / max(uSI[L_PLASTER].z, 0.05) / max(vColor.rgb, vec3(0.05)) * (0.9 + 0.2 * slow.r);
                pbrRough = 0.85; pbrAO = mix(1.0, s.ao, 0.5);
            } else {
                // clay tiles on red roofs, old weathered tiles on brown ones, slates on grey ones
                int rl = vColor.r > vColor.b * 1.45 ? L_TILE : vColor.r > vColor.b * 1.1 ? L_ROOFOLD : L_SLATE;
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
