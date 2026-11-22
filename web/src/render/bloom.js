// Bloom on the HDR picture: what is brighter than a threshold spreads over a chain of
// ever smaller copies and comes back up.
//
//   prefilter   half-resolution scene -> level 1 (a quarter): 4 bilinear taps weighed by
//               1 / (1 + brightness) (a single very bright pixel cannot flicker the whole
//               glow), then the part above the threshold with a soft knee
//   down        level i -> level i + 1 with the dual-filter (Kawase) kernel: the centre
//               four times and the four diagonal half-texel taps, over eight
//   up          level i + 1 -> level i with the dual-filter tent (eight taps), mixed with
//               that level's own down copy: wide and narrow glow in one
// Every kernel's weights add up to one, and the final pass takes out of each pixel
// exactly the share of its bright part that it adds back blurred (grade.js), so the
// glow moves light about and does not make any: the picture's total stays the same.

import * as THREE from 'three';
import { Target } from './fsq.js';

const PREFILTER_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform vec2 uTexel; uniform vec2 uThreshold;
vec3 tap(vec2 uv) { return texture(tSrc, min(uv * uA.xy, uA.zw)).rgb; }
float luma(vec3 c) { return max(c.r, max(c.g, c.b)); }
void main() {
    vec3 a = tap(vUv + uTexel * vec2(-1.0, -1.0)), b = tap(vUv + uTexel * vec2(1.0, -1.0));
    vec3 c = tap(vUv + uTexel * vec2(-1.0, 1.0)), d = tap(vUv + uTexel * vec2(1.0, 1.0));
    float wa = 1.0 / (1.0 + luma(a)), wb = 1.0 / (1.0 + luma(b)), wc = 1.0 / (1.0 + luma(c)), wd = 1.0 / (1.0 + luma(d));
    vec3 s = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
    // soft knee: nothing below threshold - knee, all of the excess above threshold + knee
    float l = luma(s), knee = uThreshold.y;
    float soft = clamp(l - uThreshold.x + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float k = max(soft, l - uThreshold.x) / max(l, 1e-4);
    o = vec4(min(s * k, vec3(64.0)), 1.0);
}`;

const DOWN_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform vec2 uTexel;
vec3 tap(vec2 uv) { return texture(tSrc, min(uv * uA.xy, uA.zw)).rgb; }
void main() {
    vec3 s = tap(vUv) * 4.0;
    s += tap(vUv + uTexel * vec2(-1.0, -1.0)) + tap(vUv + uTexel * vec2(1.0, -1.0)) + tap(vUv + uTexel * vec2(-1.0, 1.0)) + tap(vUv + uTexel * vec2(1.0, 1.0));
    o = vec4(s * 0.125, 1.0);
}`;

const UP_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec4 uA; uniform sampler2D tOwn; uniform vec4 uB; uniform vec2 uTexel; uniform float uSpread;
vec3 tap(vec2 uv) { return texture(tSrc, min(uv * uA.xy, uA.zw)).rgb; }
void main() {
    vec3 s = tap(vUv + uTexel * vec2(-2.0, 0.0)) + tap(vUv + uTexel * vec2(2.0, 0.0)) + tap(vUv + uTexel * vec2(0.0, -2.0)) + tap(vUv + uTexel * vec2(0.0, 2.0));
    s += 2.0 * (tap(vUv + uTexel * vec2(-1.0, -1.0)) + tap(vUv + uTexel * vec2(1.0, -1.0)) + tap(vUv + uTexel * vec2(-1.0, 1.0)) + tap(vUv + uTexel * vec2(1.0, 1.0)));
    vec3 own = texture(tOwn, min(vUv * uB.xy, uB.zw)).rgb;
    o = vec4(mix(own, s / 12.0, uSpread), 1.0);
}`;

export class Bloom {
    constructor(fs) {
        this.fs = fs;
        this.levels = [];           // { down, up }
        this.count = 5;
        this.spread = 0.62;
        this.threshold = 4; this.knee = 2;
        const st = () => ({ value: null });
        this.mPre = fs.material('bloom prefilter', PREFILTER_FRAG, { tSrc: st(), uA: st(), uTexel: { value: new THREE.Vector2() }, uThreshold: { value: new THREE.Vector2(4, 2) } });
        this.mDown = fs.material('bloom down', DOWN_FRAG, { tSrc: st(), uA: st(), uTexel: { value: new THREE.Vector2() } });
        this.mUp = fs.material('bloom up', UP_FRAG, { tSrc: st(), uA: st(), tOwn: st(), uB: st(), uTexel: { value: new THREE.Vector2() }, uSpread: { value: this.spread } });
    }

    // Levels at a quarter, an eighth, ... of the scene's allocated size.
    allocate(W, H, count) {
        this.release();
        this.count = count;
        for (let i = 0, div = 4; i < count; i++, div *= 2) {
            const w = Math.ceil(W / div), h = Math.ceil(H / div);
            if (i > 1 && (w < 8 || h < 8)) break;
            const lv = { div, down: new Target(`bloom down ${i + 1}`, w, h), up: null };
            this.levels.push(lv);
        }
        // every level but the smallest has an "up" copy
        for (let i = 0; i < this.levels.length - 1; i++) { const d = this.levels[i].down; this.levels[i].up = new Target(`bloom up ${i + 1}`, d.width, d.height); }
    }
    release() {
        for (const l of this.levels) { l.down.dispose(); if (l.up) l.up.dispose(); }
        this.levels.length = 0;
    }
    get targets() { const out = []; for (const l of this.levels) { out.push(l.down); if (l.up) out.push(l.up); } return out; }

    // half: the half-resolution copy of the scene; w, h: the used size of the scene.
    // Returns the target that holds the glow.
    render(half, w, h) {
        const fs = this.fs, L = this.levels;
        for (const l of L) { l.down.use(Math.ceil(w / l.div), Math.ceil(h / l.div)); if (l.up) l.up.use(l.down.w, l.down.h); }
        let u = this.mPre.uniforms;
        u.tSrc.value = half.texture; u.uA.value = half.st; u.uTexel.value.set(1 / half.w, 1 / half.h);
        u.uThreshold.value.set(this.threshold, this.knee);
        fs.draw(this.mPre, L[0].down);
        u = this.mDown.uniforms;
        for (let i = 1; i < L.length; i++) {
            const src = L[i - 1].down;
            u.tSrc.value = src.texture; u.uA.value = src.st; u.uTexel.value.set(1 / src.w, 1 / src.h);
            fs.draw(this.mDown, L[i].down);
        }
        u = this.mUp.uniforms;
        u.uSpread.value = this.spread;
        let prev = L[L.length - 1].down;
        for (let i = L.length - 2; i >= 0; i--) {
            u.tSrc.value = prev.texture; u.uA.value = prev.st; u.uTexel.value.set(0.5 / prev.w, 0.5 / prev.h);
            u.tOwn.value = L[i].down.texture; u.uB.value = L[i].down.st;
            fs.draw(this.mUp, L[i].up);
            prev = L[i].up;
        }
        return prev;
    }
}
