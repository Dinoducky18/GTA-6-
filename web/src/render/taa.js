// Temporal upscaling (round 9). The scene is drawn smaller than the canvas, each frame from a camera moved by
// a different fraction of a pixel (jitter), and a full-size picture is rebuilt from the last several frames:
//
//   jitter     a Halton (2, 3) sequence of sub-pixel offsets, more phases the smaller the scene is drawn
//              (8 / share^2: 14 at Quality, 18 at Balanced, 32 at Performance), put into the projection for
//              the scene pass (and the occlusion pass that reads its depth) and taken out again after
//   resolve    one pass at the canvas's size: for every canvas pixel
//                - the current frame's samples round it (3 x 3 of the small picture), each weighed by how near
//                  its jittered position falls to this pixel: the new colour and how much it is worth
//                - where this pixel was last frame, from the depth: the camera's motion (reprojection), and
//                  a second guess that it did not move on screen at all (what the camera follows: the player's
//                  car); the history's own depth says which guess is right, or that neither is (something that
//                  moves by itself, or was hidden last frame: then mostly the new frame is taken)
//                - the history there (a 5-tap Catmull-Rom filter: sharp, no blur building up over frames),
//                  clipped into the colour range of the current samples round it (neighbourhood clamping in
//                  YCoCg, mean +- a deviation: what was not there a moment ago cannot stay: no ghost trails)
//                - blended, 5 to 25 % new per frame by the sample's weight, less flicker on bright pixels
//              The result (colour, and the depth in alpha for the next frame's check) is the next history.
//   present    the history to the canvas with a light contrast-adaptive sharpen and the last dither
//              (grade.js, the edge-smoothing pass's sharpen branch: no new program)
// The picture enters after the composite (tone-mapped, graded): bloom, occlusion and the grade still run at the
// small size; the HUD and text are the page's, at full size. Two history targets of the canvas's size (16-bit
// float, 8 bytes a pixel each) are the memory it costs.

import * as THREE from 'three';
import { Target } from './fsq.js';

// Settings, Picture, Upscaling: the share of the canvas's width and height the scene is drawn at.
export const UPSCALE = { off: 0, quality: 0.77, balanced: 0.67, performance: 0.5, ultraperf: 0.33, hq: 0.67, native: 1 };
export const UPSCALE_NAMES = { off: 'Off', quality: 'Quality (about 77 %)', balanced: 'Balanced (about 67 %)', performance: 'Performance (50 %)', ultraperf: 'Ultra Performance (33 %)', hq: 'Temporal HQ, FSR 2 style (about 67 %)', native: 'Native, temporal anti-aliasing (100 %)' };
// (round 19) the tuning of the resolve, for every level (uQ):
//   velocity-weighted history   the faster a pixel moves on screen, the more of the new frame it takes and the tighter its
//                               history is clamped (no smear behind a turning car or a camera pan)
//   reactive pixels             a pixel whose history lay far outside what is there now (sparks, muzzle flashes, smoke,
//                               rain, a light switching) takes mostly the new frame: no ghost trails behind particles.
//                               Particles write no depth, so the "mask" is worked out from the colour, per pixel
// and the higher-quality mode (Settings, Upscaling: Temporal HQ or Native), FSR 2 style:
//   reconstruction              the current samples weighed by a Lanczos-2 lobe (sharper than the Gaussian), its
//                               overshoot clamped to the neighbours (no ringing)
//   lock                        thin, high-contrast detail that stays put (wires, railings, window frames, far edges)
//                               keeps its history longer and is clamped less: it no longer flickers or breaks up
//   disocclusion                what was hidden last frame (by depth) or came from off screen starts from the new
//                               frame at once
//   a stronger contrast-adaptive sharpen after it (the Sharpness slider sets both)

const RESOLVE_FRAG = /* glsl */`
uniform sampler2D tCur; uniform vec2 uCurSize;          // the composited small picture, its used size in texels
uniform highp sampler2D tDepth;                         // the scene's depth, same texels
uniform sampler2D tHist; uniform vec4 uH;               // the history (canvas size): st (used / allocated, last texel)
uniform vec2 uOut;                                      // the canvas size
uniform vec2 uJit;                                      // minus this frame's jitter, in small-picture texels
uniform mat4 uInvProj; uniform mat4 uToPrev;            // clip -> view (this frame), view -> last frame's clip
uniform vec4 uProj;                                     // near, far, reset (1: no history), clamp width
uniform vec4 uQ;                                        // (round 19) HQ mode (1), reactive strength, velocity weight, lock strength
uniform highp sampler2D tMot; uniform vec4 uMot;        // (round 20) motion vectors (render/motion.js; x: on), y: tolerance scale for them
uniform highp sampler2D tScn; uniform highp sampler2D tOpq; uniform vec4 uReact;      // (round 20) the scene and its copy before the late transparent things (x: on)
float linZ(float d) { float n = uProj.x, f = uProj.y; return (2.0 * n * f) / (f + n - (d * 2.0 - 1.0) * (f - n)); }
vec3 toYCoCg(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromYCoCg(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec4 hist(vec2 uv) { return texture(tHist, clamp(uv, vec2(0.0), vec2(1.0)) * uH.xy); }
// Catmull-Rom from 5 bilinear taps (the four corner taps of the 9 are left out: their weights are tiny)
vec3 histSharp(vec2 uv) {
    vec2 sz = uOut, p = uv * sz, c = floor(p - 0.5) + 0.5, f = p - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t12 = (c + w2 / w12) / sz, t0 = (c - 1.0) / sz, t3 = (c + 2.0) / sz;
    vec3 r = hist(vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + hist(vec2(t0.x, t12.y)).rgb * (w0.x * w12.y) + hist(t12).rgb * (w12.x * w12.y)
           + hist(vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + hist(vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
    float ws = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
    return max(r / ws, vec3(0.0));
}
// how far off the history's depth is from what a guess says it should be (relative; the best of the 2 x 2 texels round it)
float depthErr(vec2 uv, float want) {
    vec2 p = uv * uOut - 0.5; ivec2 i = ivec2(floor(p)), mx = ivec2(uOut) - 1;
    float e = 1e9;
    for (int k = 0; k < 4; k++) { float d = texelFetch(tHist, clamp(i + ivec2(k & 1, k >> 1), ivec2(0), mx), 0).a; e = min(e, abs(d - want)); }
    return e / max(want, 0.5);
}
void main() {
    ivec2 mxc = ivec2(uCurSize) - 1;
    // this canvas pixel in the small picture's texels, the jitter taken out
    vec2 q = vUv * uCurSize + uJit;
    ivec2 k0 = ivec2(floor(q));
    vec2 f = q - floor(q) - 0.5;
    // ---- the current samples round it: the new colour, its worth, the colour range
    vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), mn = vec3(1e5), mx = vec3(-1e5), rmn = vec3(1e5), rmx = vec3(0.0);
    float wsum = 0.0, wnear = 0.0, dmin = 1.0, dn = 1.0;
    ivec2 tn = clamp(k0, ivec2(0), mxc);
    float outPx = uOut.x / uCurSize.x;          // canvas pixels per small-picture texel
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        ivec2 t = clamp(k0 + ivec2(i, j), ivec2(0), mxc);
        vec3 c = texelFetch(tCur, t, 0).rgb;
        vec2 d = f - vec2(float(i), float(j));
        float w;
        if (uQ.x > 0.5) {
            // (HQ) Lanczos-2, the fitted polynomial FSR 2 uses: a sharper lobe with a small negative ring
            float x2 = min(dot(d, d), 4.0);
            float wa = 0.4 * x2 - 1.0, wb = 0.25 * x2 - 1.0;
            w = (1.5625 * wa * wa - 0.5625) * wb * wb;
        } else w = exp(-2.29 * dot(d, d));
        sum += c * w; wsum += w;
        rmn = min(rmn, c); rmx = max(rmx, c);
        // (the nearest sample's distance in canvas pixels: a sample right on this pixel is worth most)
        wnear = max(wnear, exp(-2.29 * dot(d * outPx, d * outPx)));
        vec3 y = toYCoCg(c);
        m1 += y; m2 += y * y; mn = min(mn, y); mx = max(mx, y);
        float dt = texelFetch(tDepth, t, 0).x;
        if ((i == 0 || j == 0)) dmin = min(dmin, dt);
        if (dt < dn) { dn = dt; tn = t; }        // (round 20: the nearest of the 3 x 3, for the motion vector: edges follow what is in front)
    }
    vec3 cur = sum / max(wsum, 1e-3);
    if (uQ.x > 0.5) cur = clamp(cur, rmn, rmx);
    ivec2 kc = clamp(k0, ivec2(0), mxc);
    float dc = texelFetch(tDepth, kc, 0).x;
    float zc = linZ(dc);
    // (round 20) the motion vector of a moving thing here (dilated), or none: then the camera's motion below
    vec4 mv = uMot.x > 0.5 ? texelFetch(tMot, tn, 0) : vec4(0.0);
    if (mv.a > 1.5) { o = vec4(cur, zc); return; }      // (do not accumulate: always the new frame)
    bool dyn = mv.a > 0.5;
    // (round 20) reactive: what the late transparent things (particles, smoke, fire, sparks, flashes, rain, glass) changed here
    float react = 0.0;
    if (uReact.x > 0.5) {
        vec3 ca = texelFetch(tScn, kc, 0).rgb, cb = texelFetch(tOpq, kc, 0).rgb;
        float la = dot(ca, vec3(0.2126, 0.7152, 0.0722)), lb = dot(cb, vec3(0.2126, 0.7152, 0.0722));
        // (a strong brightening: sparks, flashes, fire, rain streaks, flying glass catching the light; not a faint haze,
        // which keeps its history and its steadiness; the neon and the lamps' glows are drawn before the copy)
        react = max(smoothstep(0.2, 0.7, (la - lb) / (lb + 0.1)),
        // (and a strong darkening: smoke, the dust kicked up by cars on dirt, soot; a light veil keeps its history)
                    smoothstep(0.3, 0.75, (lb - la) / (lb + 0.1)));
    }
    // ---- where it was: the camera's motion, from the nearest depth round it (edges follow what is in front)
    vec4 ndc = vec4(vUv * 2.0 - 1.0, dmin * 2.0 - 1.0, 1.0);
    vec4 vh = uInvProj * ndc; vec3 vp = vh.xyz / vh.w;
    vec4 pc = uToPrev * vec4(vp, 1.0);
    vec2 uvA = pc.xy / pc.w * 0.5 + 0.5;
    float zA = pc.w, zN = -vp.z;
    if (dyn) { uvA = vUv - mv.xy; zA = mv.z; }      // (round 20: where this point of the moving thing really was)
    bool inA = all(greaterThan(uvA, vec2(0.0))) && all(lessThan(uvA, vec2(1.0))) && pc.w > 0.0;
    float eA = inA ? depthErr(uvA, zA) : 1e9;
    float eB = depthErr(vUv, zN);
    // the camera's motion first; staying put on screen (what the camera follows) when that does not fit
    float tol = 0.03 + 0.02 * smoothstep(200.0, 2000.0, zN);
    vec2 uvH = vUv; float valid = 0.0;
    if (dyn) { if (eA < tol * uMot.y) { uvH = uvA; valid = 1.0; } else if (inA) uvH = uvA; }      // (round 20: no 'stayed put' guess for a moving thing; what was hidden starts fresh)
    else if (eA < tol) { uvH = uvA; valid = 1.0; } else if (eB < tol * 0.7) { uvH = vUv; valid = 1.0; } else if (inA) { uvH = uvA; }
    if (uProj.z > 0.5) { o = vec4(cur, zc); return; }
    // ---- the history there, clipped into the range of what is here now
    vec3 h = toYCoCg(histSharp(uvH));
    vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, vec3(0.0)));
    float motion = length((uvH - vUv) * uOut);
    float g = uProj.w * mix(1.0, 0.75, smoothstep(2.0, 24.0, motion)) * mix(0.8, 1.0, valid);
    // (round 19) velocity-weighted: fast-moving pixels are clamped tighter
    g *= mix(1.0, 0.8, smoothstep(4.0, 20.0, motion) * uQ.z);
    // (round 19, HQ) lock: thin, high-contrast detail that did not move (its luma close to the history's) is clamped less
    float lock = 0.0;
    if (uQ.x > 0.5 && valid > 0.5) {
        float contrast = (mx.x - mn.x) / max(mean.x, 0.02);
        lock = smoothstep(0.25, 0.8, contrast) * (1.0 - smoothstep(0.02, 0.09, abs(h.x - toYCoCg(cur).x) / max(mean.x, 0.04))) * (1.0 - smoothstep(0.5, 3.0, motion)) * uQ.w;
        g *= 1.0 + 0.6 * lock;
    }
    vec3 bmn = max(mn, mean - g * sd), bmx = min(mx, mean + g * sd);
    vec3 cc = 0.5 * (bmx + bmn), ext = 0.5 * (bmx - bmn) + 1e-4, dv = h - cc;
    vec3 a3 = abs(dv / ext);
    float sc = max(a3.x, max(a3.y, a3.z));
    if (sc > 1.0) h = cc + dv / sc;
    vec3 hc = fromYCoCg(h);
    // ---- blend: the new sample's share by how near it fell; where the history did not fit, mostly new
    float a = mix(0.05, 0.25, wnear);
    a = mix(uQ.x > 0.5 && !inA ? 0.85 : 0.55, a, valid);
    // (round 19) velocity weight: a moving pixel's history is worth less (sharper in motion)
    a = mix(a, max(a, 0.3), smoothstep(2.0, 14.0, motion) * uQ.z);
    // (round 19) reactive: the history was far outside what is here now (particles, flashes, lights): take the new frame
    a = mix(a, max(a, 0.6), smoothstep(1.6, 4.0, sc) * uQ.y);
    // (HQ) locked detail keeps more history
    a *= 1.0 - 0.45 * lock * (1.0 - react);
    // (round 20) the mask of the late transparent things: mostly the new frame there
    a = mix(a, max(a, 0.6), react);
    // (round 20) luminance stability: a still, valid pixel whose history fits the colour box keeps more of it (small bright
    // lights and the low sun do not shimmer); not where it moves (pans stay tight) or where the mask says it changes
    if (valid > 0.5 && sc <= 1.0) a *= mix(1.0, 0.75, (1.0 - smoothstep(0.5, 2.0, motion)) * (1.0 - react));
    // (less flicker: bright pixels count less, Karis' weighting)
    float wc = a / (1.0 + max(cur.r, max(cur.g, cur.b))), wh = (1.0 - a) / (1.0 + max(hc.r, max(hc.g, hc.b)));
    vec3 res = (cur * wc + hc * wh) / (wc + wh);
    if (any(isnan(res)) || any(isinf(res))) res = cur;
    o = vec4(res, zc);
}`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Taa {
    constructor(fs) {
        this.fs = fs;
        this.hist = [null, null]; this.flip = 0;
        this.mResolve = fs.material('taa resolve', RESOLVE_FRAG, {
            tCur: { value: null }, uCurSize: { value: new THREE.Vector2(1, 1) }, tDepth: { value: null },
            tHist: { value: null }, uH: { value: new THREE.Vector4(1, 1, 1, 1) }, uOut: { value: new THREE.Vector2(1, 1) },
            uJit: { value: new THREE.Vector2() }, uInvProj: { value: new THREE.Matrix4() }, uToPrev: { value: new THREE.Matrix4() },
            uProj: { value: new THREE.Vector4(0.3, 16000, 1, 1.15) }, uQ: { value: new THREE.Vector4(0, 1, 1, 1) },
            tMot: { value: null }, uMot: { value: new THREE.Vector4(0, 1.6, 0, 0) }, tScn: { value: null }, tOpq: { value: null }, uReact: { value: new THREE.Vector4(0, 0, 0, 0) },
        });
        this.hq = false;                   // (round 19) the higher-quality mode (Settings, Upscaling: Temporal HQ or Native)
        this.tune = true;                  // (round 19) velocity weighting and reactive pixels
        this.share = 0;                    // the share of the canvas the scene is drawn at (0: off)
        this.index = 0;                    // the jitter phase
        this.jit = new THREE.Vector2();    // this frame's jitter, small-picture texels
        this.saved = new THREE.Matrix4();
        this.jittered = false;
        this.prevVP = new THREE.Matrix4();
        this.prevPos = new THREE.Vector3(); this.prevDir = new THREE.Vector3();
        this.reset = true;
        this.resets = 0;
        this.mot = null; this.scn = null; this.opq = null;     // (round 20) motion vectors, the scene and its copy (set by the pipeline each frame)
        this.ratio = 1;                                         // (round 20) the drawn width over the canvas's this frame
        this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._d = new THREE.Vector3();
    }

    allocate(W, H) {
        this.release();
        this.hist = [new Target('upscaling history a', W, H, { filter: THREE.LinearFilter }), new Target('upscaling history b', W, H, { filter: THREE.LinearFilter })];
        this.reset = true;
    }
    release() { for (const t of this.hist) if (t) t.dispose(); this.hist = [null, null]; }
    get targets() { return this.hist[0] ? [this.hist[0], this.hist[1]] : []; }
    get ready() { return !!this.hist[0]; }

    // Sub-pixel offset of the projection for the scene pass. w, h: the size the scene is drawn at.
    jitter(camera, w, h) {
        // (round 20) the phases follow the share drawn this frame (dynamic resolution moves it within the mode): 8 / share^2
        const W = this.hist[0] ? this.hist[0].width : w;
        this.ratio = Math.max(0.2, Math.min(1, w / Math.max(1, W)));
        const n = Math.max(8, Math.min(64, Math.round(8 / (this.ratio * this.ratio))));
        this.index = (this.index % n) + 1;
        this.jit.set(halton(this.index, 2) - 0.5, halton(this.index, 3) - 0.5);
        const e = camera.projectionMatrix.elements;
        this.saved.copy(camera.projectionMatrix);
        // (the picture moves by -jit texels: the rendered texel k then holds what is at k + 0.5 + jit unjittered)
        e[8] += this.jit.x * 2 / w; e[9] += this.jit.y * 2 / h;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        this.jittered = true;
    }
    unjitter(camera) {
        if (!this.jittered) return;
        camera.projectionMatrix.copy(this.saved);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        this.jittered = false;
    }

    // A camera cut (a teleport, a change of view): the history is dropped.
    cut(camera) {
        const p = camera.getWorldPosition(this._v), d = camera.getWorldDirection(this._d);
        const jump = p.distanceTo(this.prevPos) > 30 || d.dot(this.prevDir) < 0.5;
        this.prevPos.copy(p); this.prevDir.copy(d);
        return jump;
    }

    // cur: the composited picture (Target, used w x h), depth: the scene's depth texture. Returns the new history.
    resolve(cur, depth, camera) {
        const u = this.mResolve.uniforms, prev = this.hist[this.flip], next = this.hist[1 - this.flip];
        const reset = this.reset || this.cut(camera);
        if (reset) this.resets++;
        u.tCur.value = cur.texture; u.uCurSize.value.set(cur.w, cur.h); u.tDepth.value = depth;
        u.tHist.value = prev.texture; u.uH.value.copy(prev.st); u.uOut.value.set(next.w, next.h);
        u.uJit.value.copy(this.jit).negate();
        // (the projection without the jitter: the matrices are this frame's, worked out in double precision here)
        u.uInvProj.value.copy(camera.projectionMatrixInverse);
        u.uToPrev.value.multiplyMatrices(this.prevVP, camera.matrixWorld);
        // (round 20) the colour box a little wider the fewer pixels are drawn (each frame has fewer samples of a canvas pixel)
        const rt = Math.max(0.2, Math.min(1, cur.w / Math.max(1, next.w)));
        u.uProj.value.set(camera.near, camera.far, reset ? 1 : 0, 1.15 + 0.3 * (1 - rt));
        u.tMot.value = this.mot || cur.texture; u.uMot.value.x = this.mot ? 1 : 0;
        u.tScn.value = this.scn || cur.texture; u.tOpq.value = this.opq || cur.texture; u.uReact.value.x = this.scn && this.opq ? 1 : 0;
        u.uQ.value.set(this.hq ? 1 : 0, this.tune ? 1 : 0, this.tune ? 1 : 0, 1);
        this.fs.draw(this.mResolve, next);
        this.prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this.flip = 1 - this.flip;
        this.reset = false;
        return next;
    }

    // The program before play (behind the loading screen) when no history is allocated yet.
    warm(cur, depth, camera) {
        if (this.ready) return;
        const t = new Target('upscaling warm', 4, 4);
        const u = this.mResolve.uniforms;
        u.tCur.value = cur.texture; u.tDepth.value = depth; u.tHist.value = cur.texture;
        u.tMot.value = cur.texture; u.tScn.value = cur.texture; u.tOpq.value = cur.texture;
        this.fs.draw(this.mResolve, t);
        t.dispose();
    }
}
