// The end of the frame: everything that turns the HDR scene into the picture on screen.
//
//   meter + adapt   the scene's brightness (a 32 x 18 map of log luminance, weighed
//                   towards the middle) and an exposure that follows it over about a
//                   second, kept in a 1 x 1 target (nothing is read back to the page)
//   composite       ambient occlusion (a depth-aware upsample of the half-resolution
//                   result), bloom (energy conserving), exposure, ACES filmic tone
//                   mapping, the colour grade (lift / gamma / gain, saturation, contrast:
//                   day, sunset and night looks mixed by the sun's height), vignette and
//                   chromatic aberration that grow with speed, drops on the lens in
//                   heavy rain, film grain; writes sRGB with luma in alpha
//   fxaa            edge smoothing on that, and the upscale to the canvas when the
//                   scene was drawn smaller (dynamic resolution)
// With FXAA off the composite writes straight to the canvas. Every effect is a number
// (0 switches it off): no shader is built when something is switched in play.

import * as THREE from 'three';
import { Target } from './fsq.js';
import { MINI_RETRO } from '../core/mini26.js';      // (round 29: the Retro look's palette and dither, in the composite)
import { MINI } from '../core/edition.js';
import { CITY } from '../core/city.js';

export const ACES_GLSL = /* glsl */`
// ACES filmic (the RRT and ODT fit by Stephen Hill), the curve the game always used
vec3 nhRRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 nhAces(vec3 color) {
    const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    color = inM * (color / 0.6);
    color = nhRRTAndODTFit(color);
    return clamp(outM * color, 0.0, 1.0);
}
vec3 nhToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
`;

const METER_FRAG = /* glsl */`
uniform sampler2D tScene; uniform vec4 uS;
void main() {
    // four taps inside this cell of the 32 x 18 map
    vec2 e = vec2(1.0 / 128.0, 1.0 / 72.0);
    float l = 0.0;
    for (int i = 0; i < 4; i++) {
        vec2 uv = vUv + e * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0);
        vec3 c = texture(tScene, min(uv * uS.xy, uS.zw)).rgb;
        // (a pixel that is not a number or is infinite, from some shader somewhere, must not
        // take the whole picture's exposure with it: one such pixel made a frame black or white)
        float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
        y = isnan(y) ? 0.002 : isinf(y) ? 64.0 : clamp(y, 0.002, 64.0);
        l += log2(y);
    }
    o = vec4(l * 0.25, 0.0, 0.0, 1.0);
}`;

const ADAPT_FRAG = /* glsl */`
uniform sampler2D tMeter; uniform sampler2D tPrev; uniform vec4 uK;     // rate (0..1), key, min, max
uniform vec4 uK2;                                                        // (round 19) the rate into the dark (a share of uK.x), 0, 0, 0
void main() {
    float sum = 0.0, wsum = 0.0;
    for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) {
        vec2 q = (vec2(float(x), float(y)) + 0.5) / vec2(32.0, 18.0) - 0.5;
        float w = 1.0 - 0.7 * smoothstep(0.1, 0.6, length(q * vec2(1.0, 1.3)));
        sum += texelFetch(tMeter, ivec2(x, y), 0).r * w; wsum += w;
    }
    float avg = exp2(sum / wsum);
    // follow only part of the way: a night stays dark, a sunny street does not glare
    float target = clamp(pow(uK.y / avg, 0.4), uK.z, uK.w);
    float prev = texelFetch(tPrev, ivec2(0, 0), 0).r;
    bool bad = isnan(prev) || isinf(prev) || !(prev > 0.0);
    // (round 19) the eye adapts to brightness quickly and to the dark slowly: out of a tunnel into the sun in about half a
    // second, into the shade in two or three (uK2.x: the rate into the dark, a share of uK.x)
    float rate = target < prev ? min(1.0, uK.x * 2.2) : uK.x * uK2.x;
    float e = (uK.x >= 1.0 || bad) ? target : mix(prev, target, rate);
    if (isnan(e) || isinf(e)) e = 1.0;
    o = vec4(e, avg, 0.0, 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */`
uniform sampler2D tScene; uniform vec4 uS;
uniform highp sampler2D tDepth; uniform vec4 uProj;
uniform sampler2D tAO; uniform vec2 uAOSize; uniform float uAO;
uniform sampler2D tBloom; uniform vec4 uB; uniform float uBloom; uniform vec2 uThreshold;
uniform sampler2D tExposure; uniform float uExposure;
uniform vec3 uLift; uniform vec3 uGamma; uniform vec3 uGain; uniform vec4 uLook; uniform float uVib;    // saturation, contrast, night tint, highlight roll-off
uniform vec3 uSh; uniform vec3 uHi;                                    // split toning: added to the shadows, to the highlights
uniform vec4 uLens;         // vignette, chromatic aberration, drops, grain
uniform float uTime; uniform float uAspect;
uniform mat4 uMBInv; uniform mat4 uMBPrev; uniform vec2 uMB;      // (r15) motion blur: clip -> view, view -> last frame's clip; strength (0 off), longest trail (uv)
// ---- round 19 (each off with a zero: a branch on a uniform, nothing compiled when it changes)
uniform sampler2D tSsr; uniform vec4 uSsrSt; uniform float uSsr;          // screen-space reflections (render/ssr.js): premultiplied colour, weight
uniform sampler2D tShaft; uniform vec4 uShaftSt; uniform vec3 uShaftCol;   // light shafts and sunlit haze (render/shafts.js), the sun's colour
uniform float uContact;                                                    // contact shadows (the occlusion target's blue)
uniform highp sampler3D tLut; uniform float uLut;                          // the colour look (render/colorlut.js)
uniform vec4 uHeat;                                                        // heat haze: strength, time, the horizon's height on screen, 0
uniform vec4 uDof;                                                         // depth of field: focus (m), depth in focus (m), largest blur (uv), on
// ---- round 20 (the look): aerial perspective and the golden-hour grade (each off with a zero)
uniform vec4 uAerial;       // strength, density (1/m), the glow towards the sun, how much colour the distance takes away
uniform vec3 uAerialCol;    // the haze's colour (HDR, the scene's units)
uniform vec4 uRay;          // tan of half the field of view (x, y), where the haze begins (m), 0
uniform vec3 uSunV;         // the sun's direction in view space
uniform vec4 uGold;         // greens towards olive, warm lift of the shadows, sun-bleached highlights, 0
${ACES_GLSL}
vec3 sceneAt(vec2 uv) { return texture(tScene, min(uv * uS.xy, uS.zw)).rgb; }
float linZ(float d) { float n = uProj.z, f = uProj.w; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// interleaved gradient noise: a cheap pattern whose error is spread evenly (blue-noise-like) over the screen
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// Drops on the lens: a grid of cells, some with a drop that sits a while and runs down.
// Returns the offset to look through (xy) and how much of a drop there is (z).
vec3 lensDrops(vec2 uv, float amount) {
    vec3 acc = vec3(0.0);
    for (int layer = 0; layer < 2; layer++) {
        float sc = layer == 0 ? 7.0 : 13.0;
        vec2 g = uv * vec2(uAspect, 1.0) * sc;
        float col = floor(g.x);
        g.y += uTime * (0.05 + 0.1 * hash(vec2(col, float(layer)))) * (layer == 0 ? 1.0 : 0.6);
        vec2 id = floor(g), f = fract(g) - 0.5;
        vec2 rnd = hash2(id + float(layer) * 17.0);
        float life = fract(uTime * (0.08 + 0.1 * rnd.y) + rnd.x * 7.0);
        float on = step(1.0 - amount * 0.75, rnd.x) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.6, life);
        vec2 c = (rnd - 0.5) * 0.5;
        vec2 d = f - c; d.y *= 0.8;
        float r = (0.12 + 0.14 * rnd.y) * (layer == 0 ? 1.0 : 0.8);
        float m = smoothstep(r, r * 0.55, length(d)) * on;
        acc.xy += -d * m * 0.9 / sc; acc.z = max(acc.z, m);
    }
    return acc;
}
// (round 19) depth of field for cutscenes (photo mode has its own, game/photomode.js): a disc of taps round the pixel,
// each counted by its own blur so that what is sharp in front does not bleed into the blur behind it
vec3 dofAt(vec2 uv, vec3 c0) {
    float zc = linZ(texture(tDepth, min(uv * uS.xy, uS.zw)).x);
    float coc0 = clamp(abs(zc - uDof.x) / max(uDof.y, 0.1) - 1.0, 0.0, 1.0);
    float rad = coc0 * uDof.z;
    if (rad < 0.0007) return c0;
    vec3 acc = c0 * 0.5; float ws = 0.5;
    float j = ign(gl_FragCoord.xy) * 6.2831853;
    for (int i = 0; i < 16; i++) {
        float fi = float(i) + 0.5;
        float r = sqrt(fi / 16.0) * rad, a = fi * 2.399963 + j;
        vec2 suv = clamp(uv + vec2(cos(a), sin(a)) * r * vec2(1.0 / uAspect, 1.0), 0.0, 1.0);
        float zs = linZ(texture(tDepth, min(suv * uS.xy, uS.zw)).x);
        float cs = clamp(abs(zs - uDof.x) / max(uDof.y, 0.1) - 1.0, 0.0, 1.0) * uDof.z;
        float w = zs < zc ? smoothstep(r * 0.5, r, cs + 1e-4) : 1.0;
        acc += sceneAt(suv) * w; ws += w;
    }
    return acc / ws;
}
void main() {
    vec2 uv = vUv;
    vec3 dr = vec3(0.0);
    if (uLens.z > 0.001) { dr = lensDrops(uv, uLens.z); uv = clamp(uv + dr.xy, 0.0, 1.0); }
    // ---- (round 19) heat haze: the air shimmers just under the horizon over hot, dry ground at midday, far away
    if (uHeat.x > 0.0) {
        float band = smoothstep(uHeat.z - 0.16, uHeat.z - 0.02, uv.y) * (1.0 - smoothstep(uHeat.z - 0.005, uHeat.z + 0.02, uv.y));
        if (band > 0.0) {
            float zh = linZ(texture(tDepth, min(uv * uS.xy, uS.zw)).x);
            float k = band * uHeat.x * smoothstep(30.0, 140.0, zh);
            uv.x += sin(uv.y * 520.0 + uHeat.y * 9.0 + sin(uv.x * 90.0 + uHeat.y * 2.3) * 2.0) * 0.0011 * k;
            uv.y += sin(uv.x * 260.0 - uHeat.y * 6.0) * 0.0006 * k;
        }
    }
    vec2 q = uv - 0.5;
    float r2 = dot(q, q) * 2.0;
    vec3 c;
    if (uLens.y > 0.00005) {
        // red a little further out, blue a little further in, more towards the corners
        vec2 off = q * r2 * uLens.y;
        c = vec3(sceneAt(uv + off).r, sceneAt(uv).g, sceneAt(uv - off).b);
    } else c = sceneAt(uv);
    if (uDof.w > 0.5) c = dofAt(uv, c);
    // ---- (r15 polish) a light motion blur from the camera's own movement: where this pixel's point was on screen last
    // frame (from the depth), a short trail of four more taps towards it. Not on what is within a few metres (the car the
    // camera follows moves with it), never longer than uMB.y, off (a branch on a uniform) when uMB.x is 0
    if (uMB.x > 0.0) {
        float d = texture(tDepth, min(uv * uS.xy, uS.zw)).x;
        vec4 vh = uMBInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 vp = vh.xyz / vh.w;
        vec4 pc = uMBPrev * vec4(vp, 1.0);
        vec2 vel = (uv - (pc.xy / pc.w * 0.5 + 0.5)) * uMB.x * smoothstep(5.0, 12.0, -vp.z);
        float L = length(vel);
        if (L > uMB.y) vel *= uMB.y / L;
        if (pc.w > 0.0 && L > 0.0012) {
            float j = ign(gl_FragCoord.xy) - 0.5;
            vec3 acc = c;
            for (int i = 0; i < 4; i++) acc += sceneAt(clamp(uv - vel * ((float(i) + 0.5 + j) / 4.0 - 0.5), 0.0, 1.0));
            c = acc * 0.2;
        }
    }
    // ---- ambient occlusion: the four half-resolution pixels round this one, each weighed
    // by how close its depth is to this pixel's (no dark fringe round things in front)
    if (uAO > 0.0) {
        float zf = linZ(texture(tDepth, min(uv * uS.xy, uS.zw)).x) / uProj.w;
        vec2 p = uv * uAOSize - 0.5;
        vec2 f = fract(p);
        ivec2 i0 = ivec2(floor(p)), mx = ivec2(uAOSize) - 1;
        float tol = 1.0 / (zf * 0.03 + 0.00002);
        float sum = 0.0, wsum = 0.0;
        for (int k = 0; k < 4; k++) {
            ivec2 d = ivec2(k & 1, k >> 1);
            vec2 a = texelFetch(tAO, clamp(i0 + d, ivec2(0), mx), 0).rg;
            float w = (d.x == 1 ? f.x : 1.0 - f.x) * (d.y == 1 ? f.y : 1.0 - f.y) * (0.02 + exp(-pow((a.g - zf) * tol, 2.0)));
            sum += a.r * w; wsum += w;
        }
        float ao = sum / max(wsum, 1e-5);
        // occlusion takes ambient light away, not direct light: less of it on bright pixels
        // (round 19: a little stronger in corners and creases, where it is deepest; open surfaces untouched)
        float l0 = max(c.r, max(c.g, c.b));
        ao = ao * mix(1.0, ao, 0.35);
        c *= mix(1.0, ao, uAO * (1.0 - 0.6 * smoothstep(0.5, 2.5, l0)));
        // (round 19) contact shadows: where the short march towards the sun met something, the sunlit part darkens
        if (uContact > 0.0) {
            vec2 cp = uv * uAOSize - 0.5;
            float cs = texelFetch(tAO, clamp(ivec2(floor(cp + 0.5)), ivec2(0), ivec2(uAOSize) - 1), 0).b;
            c *= mix(1.0, cs, uContact * smoothstep(0.05, 0.6, l0));
        }
    }
    // ---- (round 19) screen-space reflections: the pixel keeps what it does not reflect and takes the reflection
    if (uSsr > 0.0) {
        vec4 rf = texture(tSsr, min(uv * uSsrSt.xy, uSsrSt.zw));
        float w = clamp(rf.a * uSsr, 0.0, 0.95);
        c = c * (1.0 - w) + rf.rgb * uSsr;
    }
    // ---- (round 19) light shafts and sunlit haze: light the air sends towards the eye
    // (round 20: the target holds coloured light, and in alpha what of the scene the volumetric fog lets through)
    if (uShaftCol.r > 0.0) { vec4 sv = texture(tShaft, min(uv * uShaftSt.xy, uShaftSt.zw)); c = c * sv.a + sv.rgb; }
    // ---- (round 20) aerial perspective: the far city fades into warm haze, brighter towards the sun (a forward glow);
    // the sky itself (depth 1) already has its own
    if (uAerial.x > 0.0) {
        float dz = texture(tDepth, min(uv * uS.xy, uS.zw)).x;
        if (dz < 0.99999) {
            vec3 rv = vec3((uv * 2.0 - 1.0) * uRay.xy, -1.0);
            float dist = linZ(dz) * length(rv);
            rv = normalize(rv);
            float k = (1.0 - exp(-max(0.0, dist - uRay.z) * uAerial.y)) * uAerial.x;
            float mu = max(dot(rv, uSunV), 0.0);
            vec3 hz = uAerialCol * (0.55 + 0.3 * mu * mu + uAerial.z * pow(mu, 8.0));
            float ly = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(c, mix(c, vec3(ly), uAerial.w), k);
            c = mix(c, hz, k);
        }
    }
    // ---- bloom: take the spread share of the bright part out, add the blurred one
    if (uBloom > 0.0) {
        float l = max(c.r, max(c.g, c.b)), knee = uThreshold.y;
        float soft = clamp(l - uThreshold.x + knee, 0.0, 2.0 * knee);
        soft = soft * soft / (4.0 * knee + 1e-4);
        vec3 bright = c * (max(soft, l - uThreshold.x) / max(l, 1e-4));
        c += (texture(tBloom, min(uv * uB.xy, uB.zw)).rgb - bright) * uBloom;
    }
    // drops catch the light
    c *= 1.0 + dr.z * 0.25;
    // ---- exposure and tone mapping
    c *= uExposure * texelFetch(tExposure, ivec2(0, 0), 0).r;
    c = nhAces(max(c, vec3(0.0)));
    c = nhToSrgb(c);
    // ---- grade, on the picture as the eye sees it
    c = c * uGain + uLift * (1.0 - c);
    c = pow(max(c, vec3(0.0)), 1.0 / uGamma);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // split toning: the shadows cool or violet, the highlights warm or pale, by time of day and weather;
    // mid grey is left alone. Then the colours of very bright things give way to white (a film's shoulder)
    c += uSh * (1.0 - smoothstep(0.0, 0.55, l)) + uHi * smoothstep(0.45, 1.0, l);
    c = mix(c, vec3(l), uLook.w * smoothstep(0.7, 1.0, l));
    c = mix(vec3(l), c, uLook.x);
    // (round 28, world) vibrance: dull colours gain more than bright ones, so painted walls, awnings and signs come up
    // while skin, skies and already strong colours stay natural
    { float cs = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = max(mix(vec3(l), c, 1.0 + uVib * (1.0 - smoothstep(0.0, 0.45, cs))), 0.0); }
    c = mix(c, c * c * (3.0 - 2.0 * c), uLook.y);
    c *= mix(vec3(1.0), vec3(0.93, 0.98, 1.09), uLook.z * (1.0 - smoothstep(0.0, 0.45, l)));
    // ---- (round 20) the golden-hour look: greens a little towards olive (less of the plastic green of lawns and
    // trees), the shadows lifted warm, the brightest parts bleached towards a warm white by the low sun
    if (uGold.x + uGold.y + uGold.z > 0.0) {
        float lg = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float gr = clamp((c.g - max(c.r, c.b)) * 5.0, 0.0, 1.0);
        c = mix(c, vec3(lg) * vec3(1.06, 1.0, 0.84) + (c - vec3(lg)) * 0.35, gr * uGold.x);
        c += uGold.y * vec3(0.05, 0.03, 0.008) * (1.0 - smoothstep(0.0, 0.5, lg));
        c = mix(c, vec3(1.0, 0.96, 0.88) * max(lg, max(c.r, c.g)), uGold.z * smoothstep(0.55, 1.0, lg));
    }
    // ---- (round 19) the colour look chosen in the settings: one read of its 3D table (Natural: not read)
    if (uLut > 0.0) {
        vec3 lc = clamp(c, 0.0, 1.0) * (31.0 / 32.0) + 0.5 / 32.0;
        c = mix(c, texture(tLut, lc).rgb, uLut);
    }
    // ---- vignette: round, soft in the middle, a little darker in the corners than before
    float vg = smoothstep(0.2, 1.05, r2);
    c *= 1.0 - uLens.x * (0.55 * vg + 0.45 * vg * vg);
    // ---- grain (off unless asked for: the noise is not computed then) and a triangular dither of one step
    // of the 8-bit picture, which keeps skies, fog and soft light from banding
    if (uLens.w > 0.0) c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uLens.w * (0.4 + 0.6 * (1.0 - l));
    c += (ign(gl_FragCoord.xy) + ign(gl_FragCoord.yx + vec2(41.0, 17.0)) - 1.0) / 255.0;
    c = clamp(c, 0.0, 1.0);
#ifdef NH_RETRO
    // (round 29, the Mini edition's Retro look) a limited palette: eight levels a channel (512 colours), the step between two
    // levels spread by a 4 x 4 ordered dither at the picture's own (large, square) pixels
    {
        const float B4[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
        ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
        float d = (B4[q.x + q.y * 4] + 0.5) / 16.0;
        c = floor(c * 7.0 + d) / 7.0;
    }
#endif
    o = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
}`;

// FXAA: find the edge through this pixel from the luma of its neighbours, walk along it
// to both ends, and blend across it by how near the closer end is.
const FXAA_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform vec2 uTexel;      // one source texel in vUv units
uniform float uSharp; uniform float uMode;      // uMode 1: no edge smoothing, one tap (Very low, or the filter switched off); 2: sharpen only (temporal upscaling's picture, render/taa.js)
// the last step of the picture before the canvas's 8 bits: a triangular dither of 0.6 of a step at the canvas's own pixels
// (the composite's dither is at the scene's size, which a larger canvas then stretches)
float ign2(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 fin(vec3 c) { return clamp(c + (ign2(gl_FragCoord.xy) + ign2(gl_FragCoord.yx + vec2(41.0, 17.0)) - 1.0) * (0.6 / 255.0), 0.0, 1.0); }
vec4 src(vec2 uv) { return texture(tSrc, min(uv * uA.xy, uA.zw)); }
vec3 at(vec2 t) { return texture(tSrc, min(t, uA.zw)).rgb; }
void main() {
    if (uMode > 2.5) {
        // (round 15, "Potato" - the Mini edition) the small picture up to the screen in one pass, FSR 1 style: an
        // edge-adaptive resample (two more taps along the edge, none across it, so edges come out smooth and not
        // stair-stepped or blurred) and a contrast-adaptive sharpen clamped to the neighbours (nothing rings). 7 taps.
        vec3 c = src(vUv).rgb, n = src(vUv + vec2(0.0, uTexel.y)).rgb, s = src(vUv - vec2(0.0, uTexel.y)).rgb;
        vec3 e = src(vUv + vec2(uTexel.x, 0.0)).rgb, w = src(vUv - vec2(uTexel.x, 0.0)).rgb;
        const vec3 Y = vec3(0.299, 0.587, 0.114);
        vec2 g = vec2(dot(e - w, Y), dot(n - s, Y));
        float gl = length(g);
        vec3 col = c;
        if (gl > 0.03) { vec2 d = vec2(-g.y, g.x) / gl * uTexel * 0.8; col = (c * 2.0 + src(vUv + d).rgb + src(vUv - d).rgb) * 0.25; }
        vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
        vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0));
        vec3 r = col + (c * 4.0 - n - s - e - w) * (uSharp * 1.6) * amp;
        o = vec4(fin(clamp(r, mn, mx)), 1.0); return;
    }
    if (uMode > 0.5) { o = vec4(fin(src(vUv).rgb), 1.0); return; }
    vec4 cm = src(vUv);
    float lM = cm.a;
    vec4 tN = src(vUv + vec2(0.0, uTexel.y)), tS = src(vUv - vec2(0.0, uTexel.y)), tE = src(vUv + vec2(uTexel.x, 0.0)), tW = src(vUv - vec2(uTexel.x, 0.0));
    float lN = tN.a, lS = tS.a, lE = tE.a, lW = tW.a;
    float lMin = min(lM, min(min(lN, lS), min(lE, lW))), lMax = max(lM, max(max(lN, lS), max(lE, lW)));
    float range = lMax - lMin;
    if (uMode > 1.5 || range < max(0.0312, lMax * 0.125)) {
        // no edge here: sharpen instead (the picture may have been drawn smaller than the screen);
        // the result stays between the darkest and the brightest neighbour, so nothing rings
        vec3 mn = min(cm.rgb, min(min(tN.rgb, tS.rgb), min(tE.rgb, tW.rgb))), mx = max(cm.rgb, max(max(tN.rgb, tS.rgb), max(tE.rgb, tW.rgb)));
        vec3 cc = cm.rgb;
        // contrast-adaptive: strongest where the local contrast is moderate, weaker where the pixel is
        // already near black or white (no halos on bright edges, no hardening of soft gradients)
        vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0));
        vec3 c = cc + (cm.rgb * 4.0 - tN.rgb - tS.rgb - tE.rgb - tW.rgb) * (uSharp * 1.8) * amp;
        o = vec4(fin(clamp(c, mn, mx)), 1.0); return;
    }
    float lNE = src(vUv + uTexel).a, lSW = src(vUv - uTexel).a;
    float lNW = src(vUv + vec2(-uTexel.x, uTexel.y)).a, lSE = src(vUv + vec2(uTexel.x, -uTexel.y)).a;
    float edgeH = abs(lNW + lSW - 2.0 * lW) + 2.0 * abs(lN + lS - 2.0 * lM) + abs(lNE + lSE - 2.0 * lE);
    float edgeV = abs(lNW + lNE - 2.0 * lN) + 2.0 * abs(lW + lE - 2.0 * lM) + abs(lSW + lSE - 2.0 * lS);
    bool horz = edgeV >= edgeH;      // the edge runs across: blend up or down
    float l1 = horz ? lS : lW, l2 = horz ? lN : lE;
    float g1 = abs(l1 - lM), g2 = abs(l2 - lM);
    bool first = g1 >= g2;
    float grad = 0.25 * max(g1, g2);
    float stepLen = horz ? uTexel.y : uTexel.x;
    float lAvg = 0.5 * ((first ? l1 : l2) + lM);
    if (first) stepLen = -stepLen;
    vec2 uvE = vUv;
    if (horz) uvE.y += stepLen * 0.5; else uvE.x += stepLen * 0.5;
    vec2 along = horz ? vec2(uTexel.x, 0.0) : vec2(0.0, uTexel.y);
    vec2 uv1 = uvE - along, uv2 = uvE + along;
    float e1 = src(uv1).a - lAvg, e2 = src(uv2).a - lAvg;
    bool r1 = abs(e1) >= grad, r2 = abs(e2) >= grad;
    for (int i = 0; i < 6 && !(r1 && r2); i++) {
        float st = i < 2 ? 1.5 : i < 4 ? 2.0 : 4.0;
        if (!r1) { uv1 -= along * st; e1 = src(uv1).a - lAvg; r1 = abs(e1) >= grad; }
        if (!r2) { uv2 += along * st; e2 = src(uv2).a - lAvg; r2 = abs(e2) >= grad; }
    }
    float d1 = horz ? vUv.x - uv1.x : vUv.y - uv1.y, d2 = horz ? uv2.x - vUv.x : uv2.y - vUv.y;
    bool near1 = d1 < d2;
    float dist = min(d1, d2), len = d1 + d2;
    bool smaller = lM < lAvg;
    bool good = ((near1 ? e1 : e2) < 0.0) != smaller;
    float off = good ? 0.5 - dist / len : 0.0;
    // single bright or dark pixels: blend by how far the centre is from its surroundings
    float lAll = (2.0 * (lN + lS + lE + lW) + lNE + lNW + lSE + lSW) / 12.0;
    float sub = smoothstep(0.0, 1.0, clamp(abs(lAll - lM) / range, 0.0, 1.0));
    off = max(off, sub * sub * 0.6);
    vec2 uvF = vUv;
    if (horz) uvF.y += off * stepLen; else uvF.x += off * stepLen;
    o = vec4(fin(src(uvF).rgb), 1.0);
}`;

// Looks: lift, gamma, gain, saturation, contrast. A warm coast by day, gold at sunset,
// cool and deep at night. Mixed by weights that follow the sun.
const LOOKS = {
    // sh / hi: added to the shadows / the highlights of the picture (split toning); roll: the shoulder's pull of bright colours to white
    // (round 25, toward photographs of the cities rather than a graded film: about half the saturation boost, a nearly neutral
    // white balance by day (the sky's blue in the shade and the sun's warmth come from the lighting itself), softer split
    // toning, a slightly longer shoulder on bright colours, and deeper, less blue blacks at night. Numbers only: no cost)
    day: { lift: [0.000, 0.002, 0.005], gamma: [1.0, 1.0, 0.992], gain: [1.02, 1.0, 0.975], sat: 1.07, con: 0.09, sh: [-0.003, 0.002, 0.008], hi: [0.008, 0.005, -0.006], roll: 0.22 },
    sunset: { lift: [0.008, 0.000, 0.010], gamma: [1.015, 0.995, 0.97], gain: [1.06, 0.99, 0.91], sat: 1.08, con: 0.13, sh: [0.003, -0.004, 0.014], hi: [0.022, 0.009, -0.018], roll: 0.24 },
    night: { lift: [0.000, 0.002, 0.008], gamma: [0.99, 1.0, 1.02], gain: [0.97, 0.99, 1.04], sat: 1.0, con: 0.12, sh: [-0.005, 0.001, 0.010], hi: [0.010, 0.004, -0.002], roll: 0.30 },
    neutral: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], sat: 1, con: 0, sh: [0, 0, 0], hi: [0, 0, 0], roll: 0 },
};

// (round 30, sbs-r30-graphics) each city's own tint over the looks above, in Light and Full: Miami warm and a little golden,
// New York cool and steely, Las Vegas the orange of sodium light and desert dust, Atlanta and Houston warm and hazy, Los
// Angeles bright and slightly golden. gain multiplies, sh / hi add to the split toning; at night half of it (the lamps'
// own colour carries the night). Numbers only: nothing is compiled. The Mini edition keeps the looks as they are.
const CITY_TINT = {
    miami: { gain: [1.03, 1.0, 0.95], sh: [0.004, 0.0, -0.004], hi: [0.010, 0.004, -0.008] },
    newyork: { gain: [0.96, 0.99, 1.05], sh: [-0.004, 0.0, 0.010], hi: [-0.004, 0.002, 0.010] },
    lasvegas: { gain: [1.06, 0.99, 0.90], sh: [0.008, 0.002, -0.006], hi: [0.016, 0.006, -0.014] },
    atlanta: { gain: [1.02, 1.0, 0.96], sh: [0.002, 0.002, -0.002], hi: [0.006, 0.004, -0.004] },
    houston: { gain: [1.03, 1.0, 0.95], sh: [0.004, 0.002, -0.004], hi: [0.008, 0.004, -0.006] },
    losangeles: { gain: [1.02, 1.0, 0.96], sh: [0.0, 0.002, 0.004], hi: [0.010, 0.006, -0.006] },
};
{
    const T = !MINI && CITY_TINT[CITY];
    if (T) for (const [name, k] of [['day', 1], ['sunset', 1], ['night', 0.5]]) {
        const L = LOOKS[name];
        L.gain = L.gain.map((v, i) => v * (1 + (T.gain[i] - 1) * k));
        L.sh = L.sh.map((v, i) => v + T.sh[i] * k);
        L.hi = L.hi.map((v, i) => v + T.hi[i] * k);
    }
}

export class Grade {
    constructor(fs, white) {
        this.fs = fs;
        this.white = white;                 // a 1 x 1 white texture for inputs that are switched off
        this.ldr = null;
        this.meter = null; this.adapt = [null, null]; this.flip = 0;
        this.exposureOn = true;
        this.fxaaOn = true;
        this.taaOn = false;                 // temporal upscaling takes the composite's picture (render/taa.js)
        this.gradeOn = true;
        this.key = 0.42;
        const v3 = () => ({ value: new THREE.Vector3(1, 1, 1) });
        this.mComposite = fs.material('composite', (MINI_RETRO ? '#define NH_RETRO\n' : '') + COMPOSITE_FRAG, {
            tScene: { value: null }, uS: { value: null }, tDepth: { value: null }, uProj: { value: new THREE.Vector4() },
            tAO: { value: white }, uAOSize: { value: new THREE.Vector2(1, 1) }, uAO: { value: 0 },
            tBloom: { value: white }, uB: { value: new THREE.Vector4(1, 1, 1, 1) }, uBloom: { value: 0 }, uThreshold: { value: new THREE.Vector2(4, 2) },
            tExposure: { value: white }, uExposure: { value: 1 },
            uLift: { value: new THREE.Vector3() }, uGamma: v3(), uGain: v3(), uLook: { value: new THREE.Vector4(1, 0, 0, 0) }, uVib: { value: 0 },
            uLens: { value: new THREE.Vector4(0.16, 0, 0, 0) }, uTime: { value: 0 }, uAspect: { value: 1.78 },
            uMBInv: { value: new THREE.Matrix4() }, uMBPrev: { value: new THREE.Matrix4() }, uMB: { value: new THREE.Vector2(0, 0.035) },
            tSsr: { value: white }, uSsrSt: { value: new THREE.Vector4(1, 1, 1, 1) }, uSsr: { value: 0 },
            tShaft: { value: white }, uShaftSt: { value: new THREE.Vector4(1, 1, 1, 1) }, uShaftCol: { value: new THREE.Vector3() },
            uContact: { value: 0 }, tLut: { value: null }, uLut: { value: 0 },
            uHeat: { value: new THREE.Vector4(0, 0, 0.5, 0) }, uDof: { value: new THREE.Vector4(10, 4, 0, 0) },
            uAerial: { value: new THREE.Vector4() }, uAerialCol: { value: new THREE.Vector3() }, uRay: { value: new THREE.Vector4(1, 0.6, 80, 0) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uGold: { value: new THREE.Vector4() },
        });
        this.mbPrev = new THREE.Matrix4(); this.mbAt = new THREE.Vector3(1e9, 0, 0);
        this.mFxaa = fs.material('fxaa', FXAA_FRAG, { tSrc: { value: null }, uA: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uMode: { value: 0 } });
        this.sharpen = 0;
        this.lut = null;                    // (round 19) render/colorlut.js, set by the pipeline
        this.plain = false;                 // the last pass is one tap, no edge smoothing (Very low: the grade runs at the scene's size, not the canvas's)

        this.mMeter = fs.material('exposure meter', METER_FRAG, { tScene: { value: null }, uS: { value: null } });
        this.mAdapt = fs.material('exposure adapt', ADAPT_FRAG, { tMeter: { value: null }, tPrev: { value: null }, uK: { value: new THREE.Vector4(1, 0.42, 0.7, 1.6) }, uK2: { value: new THREE.Vector4(0.6, 0, 0, 0) } });
        this.snap = true;
        this.lookSnap = true;               // the next look is taken as it is (the first frame, the warm-up); after that it eases
        this._lk = null;
        this.mComposite.uniforms.uSh = { value: new THREE.Vector3() }; this.mComposite.uniforms.uHi = { value: new THREE.Vector3() };
    }

    allocate(W, H, fxaa, exposure) {
        this.release();
        if (fxaa) this.ldr = new Target('picture (sRGB, luma in alpha)', W, H, { type: THREE.UnsignedByteType });
        if (exposure) {
            const o = { filter: THREE.NearestFilter };
            this.meter = new Target('exposure meter', 32, 18, o);
            this.adapt = [new Target('exposure a', 1, 1, o), new Target('exposure b', 1, 1, o)];
            this.snap = true;
        }
    }
    release() {
        if (this.ldr) { this.ldr.dispose(); this.ldr = null; }
        if (this.meter) { this.meter.dispose(); this.adapt[0].dispose(); this.adapt[1].dispose(); this.meter = null; this.adapt = [null, null]; }
    }
    get targets() { const t = []; if (this.ldr) t.push(this.ldr); if (this.meter) t.push(this.meter, this.adapt[0], this.adapt[1]); return t; }

    // Exposure: meter the scene, move the exposure towards what it asks for.
    // flash: lightning just now (0..1): the eye does not adapt to a flash, it is held
    expose(scene, dt, night, flash = 0) {
        if (!this.meter || !this.exposureOn) { this.mComposite.uniforms.tExposure.value = this.white; return; }
        const fs = this.fs;
        let u = this.mMeter.uniforms;
        u.tScene.value = scene.texture; u.uS.value = scene.st;
        fs.draw(this.mMeter, this.meter);
        const prev = this.adapt[this.flip], next = this.adapt[1 - this.flip];
        u = this.mAdapt.uniforms;
        u.tMeter.value = this.meter.texture; u.tPrev.value = prev.texture;
        // at night the picture may be lifted well above what it is by itself (an eye that
        // has got used to the dark): streets readable, the darkest corners still dark
        const rate = this.snap ? 1 : flash > 0.01 ? 0 : 1 - Math.exp(-Math.min(dt, 0.25) * 1.6);
        u.uK.value.set(rate, this.key, 0.72, 1.55 + 0.3 * night);       // (round 25: the night lifted less, 0.55 before: dark asphalt between the lamps' pools, as in night photographs of the cities)
        this.snap = false;
        fs.draw(this.mAdapt, next);
        this.flip = 1 - this.flip;
        this.mComposite.uniforms.tExposure.value = next.texture;
    }

    // The look for this moment. f: { day, sunset, night } weights (any sum), overcast 0..1; wet 0..1 (a wet,
    // grey day is cooler and paler); dt: the frame's length, s. The numbers ease towards what the weights ask
    // for (a time constant of about a second: a cloud, the sun's setting or a shower never steps the picture).
    setLook(f, dt = 0.016, wet = 0) {
        const u = this.mComposite.uniforms;
        const L = this.gradeOn ? LOOKS : { day: LOOKS.neutral, sunset: LOOKS.neutral, night: LOOKS.neutral };
        const wd = Math.max(0, f.day), ws = Math.max(0, f.sunset), wn = Math.max(0, f.night), sum = wd + ws + wn || 1;
        const T = this._lk || (this._lk = { lift: new THREE.Vector3(), gamma: new THREE.Vector3(1, 1, 1), gain: new THREE.Vector3(1, 1, 1), sh: new THREE.Vector3(), hi: new THREE.Vector3(), look: new THREE.Vector4(1, 0, 0, 0), tmp: new THREE.Vector3(), tl: new THREE.Vector4() });
        const mix3 = (k, out) => out.set(
            (L.day[k][0] * wd + L.sunset[k][0] * ws + L.night[k][0] * wn) / sum,
            (L.day[k][1] * wd + L.sunset[k][1] * ws + L.night[k][1] * wn) / sum,
            (L.day[k][2] * wd + L.sunset[k][2] * ws + L.night[k][2] * wn) / sum);
        const k = this.lookSnap ? 1 : 1 - Math.exp(-Math.min(dt, 0.25) / 0.9);
        const go = (key, dst) => { mix3(key, T.tmp); dst.lerp(T.tmp, k); };
        go('lift', u.uLift.value); go('gamma', u.uGamma.value); go('gain', u.uGain.value);
        // an overcast sky takes the colour out a little, and a wet one takes the warmth: the highlights go
        // cooler and the split toning less
        const oc = f.overcast || 0, gr = this.gradeOn ? 1 : 0, cool = Math.min(1, oc * 0.6 + wet * 0.5);
        go('sh', u.uSh.value); go('hi', u.uHi.value);
        T.tmp.set(-0.012 * cool, 0.0, 0.012 * cool).multiplyScalar(gr);
        // (the weather's cool shift goes on top of the eased split toning, itself eased by the overcast and wet it follows)
        const sat = (L.day.sat * wd + L.sunset.sat * ws + L.night.sat * wn) / sum, con = (L.day.con * wd + L.sunset.con * ws + L.night.con * wn) / sum, roll = (L.day.roll * wd + L.sunset.roll * ws + L.night.roll * wn) / sum;
        T.tl.set(1 + (sat - 1) * (1 - 0.6 * oc) - 0.06 * oc * gr - 0.05 * wet * gr, con, this.gradeOn ? wn / sum * 0.6 : 0, roll);
        u.uLook.value.lerp(T.tl, k);
        // (round 28) vibrance by the hour: most by day, less at sunset, a little at night; less under cloud and rain
        if (u.uVib) { const vib = gr * (0.2 * wd + 0.14 * ws + 0.1 * wn) / sum * (1 - 0.5 * oc) * (1 - 0.4 * wet); u.uVib.value += (vib - u.uVib.value) * k; }
        u.uHi.value.addScaledVector(T.tmp, k);
        this.lookSnap = false;
    }

    // scene: the HDR Target; ao, bloom: Targets or null; out: null for the canvas.
    // (round 19) ssr, shafts: Targets or null; set before composite() by the pipeline
    setExtras(ssr, shafts, f) {
        const u = this.mComposite.uniforms;
        if (ssr) { u.tSsr.value = ssr.texture; u.uSsrSt.value.copy(ssr.st); u.uSsr.value = 1; } else { u.tSsr.value = this.white; u.uSsr.value = 0; }
        if (shafts && f.shaft && (f.shaft.k > 0 || (f.vol && f.vol.on > 0))) { u.tShaft.value = shafts.texture; u.uShaftSt.value.copy(shafts.st); u.uShaftCol.value.set(1, 1, 1); } else { u.tShaft.value = this.white; u.uShaftCol.value.set(0, 0, 0); }
        u.uContact.value = f.contact || 0;
        const h = f.heat; if (h) u.uHeat.value.set(h.k, f.time % 1000, h.horizon, 0); else u.uHeat.value.x = 0;
        const d = f.dof; if (d && d.on) u.uDof.value.set(d.focus, d.range, d.blur, 1); else u.uDof.value.w = 0;
        if (this.lut) { u.tLut.value = this.lut.texture; u.uLut.value = this.lut.strength; }
        // (round 20) aerial perspective and the golden-hour grade (f.aerial, f.gold: world/pbr/post.js)
        const a = f.aerial;
        if (a && a.k > 0) { u.uAerial.value.set(a.k, a.density, a.glow, a.desat); u.uAerialCol.value.copy(a.color); u.uRay.value.z = a.start; } else u.uAerial.value.x = 0;
        const gd = f.gold; if (gd) u.uGold.value.set(gd.x, gd.y, gd.z, 0); else u.uGold.value.set(0, 0, 0, 0);
    }

    composite(scene, ao, bloom, camera, f) {
        const u = this.mComposite.uniforms;
        u.tScene.value = scene.texture; u.uS.value = scene.st; u.tDepth.value = scene.depth;
        u.uProj.value.set(0, 0, camera.near, camera.far);
        if (ao) { u.tAO.value = ao.texture; u.uAOSize.value.copy(ao.size); u.uAO.value = f.ao; } else { u.tAO.value = this.white; u.uAO.value = 0; u.uContact.value = 0; }
        if (bloom) { u.tBloom.value = bloom.texture; u.uB.value.copy(bloom.st); u.uBloom.value = f.bloom; u.uThreshold.value.set(f.threshold, f.knee); } else { u.tBloom.value = this.white; u.uBloom.value = 0; }
        u.uExposure.value = f.exposure;
        if (u.uAerial.value.x > 0) {
            const ty = Math.tan(camera.fov * Math.PI / 360);
            u.uRay.value.x = ty * camera.aspect; u.uRay.value.y = ty;
            if (f.sunDir) u.uSunV.value.copy(f.sunDir).transformDirection(camera.matrixWorldInverse);
        }
        u.uLens.value.set(f.vignette, f.aberration, f.drops, f.grain);
        u.uTime.value = f.time % 1000; u.uAspect.value = camera.aspect;
        // (r15 polish) motion blur: this frame's inverse projection, last frame's view-projection; none on a cut (the camera
        // jumped) or the first frame
        {
            const cut = camera.position.distanceToSquared(this.mbAt) > 400;
            u.uMB.value.x = cut ? 0 : (f.mblur || 0);
            if (u.uMB.value.x > 0) { u.uMBInv.value.copy(camera.projectionMatrixInverse); u.uMBPrev.value.multiplyMatrices(this.mbPrev, camera.matrixWorld); }
            this.mbPrev.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this.mbAt.copy(camera.position);
        }
        const out = this.fxaaOn || this.taaOn ? this.ldr : null;
        this.fs.draw(this.mComposite, out);
        // (temporal upscaling: the picture is rebuilt at the canvas's size first, then present() draws it)
        if (out && !this.taaOn) {
            const m = this.mFxaa.uniforms;
            m.tSrc.value = this.ldr.texture; m.uA.value = this.ldr.st; m.uTexel.value.set(1 / this.ldr.w, 1 / this.ldr.h); m.uSharp.value = this.potato ? Math.max(this.sharpen, 0.35) : this.sharpen; m.uMode.value = this.potato ? 3 : this.plain ? 1 : 0;
            this.fs.draw(this.mFxaa, null);
        }
    }

    // Temporal upscaling (render/taa.js): its full-size picture to the canvas, a light sharpen and the last dither.
    present(src, sharpen) {
        const m = this.mFxaa.uniforms;
        m.tSrc.value = src.texture; m.uA.value = src.st; m.uTexel.value.set(1 / src.width, 1 / src.height); m.uSharp.value = sharpen; m.uMode.value = 2;
        this.fs.draw(this.mFxaa, null);
    }
}
