// (round 19) The night's extra lights: neon signs that light the walls and pavement round them, and the headlights of
// the traffic lighting the road ahead, within a fixed budget.
//
// The street lamps nearest the camera are three.js point lights (nightlights.js), and their number is part of every
// shader program. These are not: the game's lighting chunk (render/pbr.glsl.js) loops over a fixed list of up to
// XLIGHTS_MAX lights held in one uniform array (position and reach, colour and cone, direction), and stops at the
// first one not in use. How many are in use is a number the level sets (PASSES xLights: Low 2, Medium 4, High 8,
// Ultra 12); nothing is compiled when it changes, and a pixel out of every light's reach skips each in one test.
//
// A few times a second the nearest candidates are chosen again (no allocation: the same arrays every time):
//   neon       the coloured spill of every sign of the chunks round the camera (render/neon.js puts them in the
//              chunk's lights as kind 'neon'), a point light of a few metres' reach, slightly flickering
//   headlights the traffic cars round the camera, a spot light from each car's nose along the road (night only)
// Every frame the chosen lights are moved into view space for the shader and faded in and out (nothing pops).

import * as THREE from 'three';
import { PBR_UNIFORMS, XLIGHTS_MAX } from './pbr.glsl.js';
import { MINI } from '../core/edition.js';

// (round 30, sbs-r30-graphics) light from the shop windows at night, Light and Full at High and up (the level's budget 8 or
// more): the shop signs over every shopfront (lots.js signs; the Miami quarter's names over the doors, miami/build.js
// msigns look 0) stand for a lit shop window below them, which throws a warm, wide pool onto the pavement in front.
// They take slots of the same fixed list (nothing is compiled), counted as a little further away than they are so the
// neon and the headlights keep first call.
const SHOP_MIN = 8, SHOP_R = 45, SHOP_K = 7;      // (second pass: 2.4 was hardly seen)

const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export class ExtraLights {
    constructor(game) {
        this.game = game;
        this.max = 0;                         // in use (the level's budget)
        this.n = 0;
        // the chosen lights, world space: x, y, z, reach, r, g, b, cone outer cos (-2: point), dx, dy, dz, inner cos, weight
        this.list = new Float32Array(XLIGHTS_MAX * 13);
        this.cand = new Float32Array(160 * 13);
        this.dist = new Float32Array(160);
        this.order = new Uint16Array(160);
        // (round 22) which of a city's screens each candidate and each chosen light is (-1: none): render/citynight.js
        this.csrc = new Int16Array(160).fill(-1); this.src = new Int16Array(XLIGHTS_MAX).fill(-1);
        this.city = null; this.rgb = new Float32Array(3);
        this.t = 0;
        this.fade = 0;
    }

    setQuality(fx) { this.max = Math.max(0, Math.min(XLIGHTS_MAX, fx.xLights | 0)); }

    // night 0..1 (the sky's dusk)
    update(camera, dt, night) {
        const U = PBR_UNIFORMS, look = U.nhLook.value;
        this.fade += ((night > 0.15 && this.max > 0 ? 1 : 0) - this.fade) * Math.min(1, dt * 1.5);
        if (this.fade < 0.01 || this.max === 0) { look.y = 0; this.n = 0; return; }
        this.t -= dt;
        if (this.t <= 0) { this.t = 0.25; this.choose(camera.position, night); }
        const L = this.list, out = U.nhXL.value, V = camera.matrixWorldInverse, time = this.game.world ? this.game.world.time : 0;
        let k = 0;
        for (let i = 0; i < this.n; i++) {
            const o = i * 13;
            _v.set(L[o], L[o + 1], L[o + 2]).applyMatrix4(V);
            // (neon flickers a little; headlights are steady)
            const fl = L[o + 7] < -1.5 ? 0.92 + 0.08 * Math.sin(time * 13.7 + o) : 1;
            const w = L[o + 12] * this.fade * fl;
            out[k * 3].set(_v.x, _v.y, _v.z, L[o + 3]);
            // (round 22: a city's screen moves through its colours every frame; the list holds its strength)
            const si = this.src[i];
            if (si >= 0 && this.city) { const c = this.rgb; this.city.colorOf(this.city.emitters[si], time, c, 0); out[k * 3 + 1].set(L[o + 4] * c[0] * w, L[o + 5] * c[1] * w, L[o + 6] * c[2] * w, L[o + 7]); }
            else out[k * 3 + 1].set(L[o + 4] * w, L[o + 5] * w, L[o + 6] * w, L[o + 7]);
            _d.set(L[o + 8], L[o + 9], L[o + 10]).transformDirection(V);
            out[k * 3 + 2].set(_d.x, _d.y, _d.z, L[o + 11]);
            k++;
        }
        look.y = k;
    }

    choose(cam, night) {
        const g = this.game, C = this.cand, D = this.dist;
        let n = 0;
        const R = 70, R2 = R * R;
        // neon: the chunks' coloured spills
        const city = g.world && g.world.city;
        if (city && city.sil) {
            for (const ch of city.sil.values()) {
                const Ls = ch.lights;
                if (!Ls || !Ls.length || (ch.cx - cam.x) ** 2 + (ch.cz - cam.z) ** 2 > (R + (ch.rad || 100)) ** 2) continue;
                for (let i = 0; i < Ls.length && n < 160; i++) {
                    const l = Ls[i];
                    if (l.kind !== 'neon' || !l.col) continue;
                    const d2 = (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2;
                    if (d2 > R2) continue;
                    // (round 22: in a city at High and Ultra a big sign, the Strip's sign towers, lights the street like a screen)
                    const big = this.city && this.city.on && (l.r || 0) >= 8;
                    const o = n * 13, c = l.col, I = (big ? 90.0 : 4.0) * night;
                    C[o] = l.x; C[o + 1] = l.y; C[o + 2] = l.z; C[o + 3] = big ? l.r * 3.4 : Math.max(5, (l.r || 5) * 1.6);
                    C[o + 4] = c[0] * I; C[o + 5] = c[1] * I; C[o + 6] = c[2] * I; C[o + 7] = -2;
                    C[o + 8] = 0; C[o + 9] = -1; C[o + 10] = 0; C[o + 11] = 1; C[o + 12] = 1;
                    D[n] = d2; n++;
                }
            }
        }
        // (round 30) shop windows: a wide warm spot from below each shop sign, out across the pavement
        if (!MINI && this.max >= SHOP_MIN && city && city.sil && night > 0.3) {
            const R2s = SHOP_R * SHOP_R, I = SHOP_K * night;
            for (const ch of city.sil.values()) {
                if ((ch.cx - cam.x) ** 2 + (ch.cz - cam.z) ** 2 > (SHOP_R + (ch.rad || 100)) ** 2) continue;
                for (let pass = 0; pass < 2; pass++) {
                    const Ss = pass ? ch.msigns : ch.signs;
                    if (!Ss) continue;
                    for (let i = 0; i < Ss.length && n < 160; i++) {
                        const s = Ss[i];
                        if (pass && s.look !== 0) continue;
                        const d2 = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2;
                        if (d2 > R2s) continue;
                        const ox = Math.sin(s.rot), oz = Math.cos(s.rot), o = n * 13;
                        C[o] = s.x + ox * 0.8; C[o + 1] = s.y - 1.4; C[o + 2] = s.z + oz * 0.8; C[o + 3] = 12;
                        C[o + 4] = 1.0 * I; C[o + 5] = 0.8 * I; C[o + 6] = 0.58 * I; C[o + 7] = Math.cos(1.3);
                        _d.set(ox, -0.75, oz).normalize();
                        C[o + 8] = _d.x; C[o + 9] = _d.y; C[o + 10] = _d.z; C[o + 11] = Math.cos(0.55); C[o + 12] = 1;
                        D[n] = d2 * 1.5; n++;
                    }
                }
            }
        }
        // headlights: the traffic round the camera
        const T = g.traffic;
        if (T && T.agents && night > 0.25) {
            for (const a of T.agents) {
                if (n >= 160 || !a || a.x === undefined) continue;
                const d2 = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
                if (d2 > R2 || d2 < 9) continue;
                const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), o = n * 13, I = 12 * night;
                C[o] = a.x + fx * 2.3; C[o + 1] = (a.y || 0) + 0.75; C[o + 2] = a.z + fz * 2.3; C[o + 3] = 28;
                C[o + 4] = 1.0 * I; C[o + 5] = 0.9 * I; C[o + 6] = 0.74 * I; C[o + 7] = Math.cos(0.62);
                _d.set(fx, -0.12, fz).normalize();
                C[o + 8] = _d.x; C[o + 9] = _d.y; C[o + 10] = _d.z; C[o + 11] = Math.cos(0.3); C[o + 12] = 1;
                // (a car's light counts as nearer: it lights the road the player is looking at)
                D[n] = d2 * 0.6; n++;
            }
        }
        // (round 22) a city's screens: big coloured lights that change (render/citynight.js)
        const S = this.csrc;
        for (let i = 0; i < n; i++) S[i] = -1;
        if (this.city) n = this.city.offer(C, D, S, n, cam, night, 160);
        // the nearest max of them (a partial selection; no allocation)
        const O = this.order;
        for (let i = 0; i < n; i++) O[i] = i;
        const m = Math.min(this.max, n);
        for (let i = 0; i < m; i++) {
            let b = i;
            for (let j = i + 1; j < n; j++) if (D[O[j]] < D[O[b]]) b = j;
            const t = O[i]; O[i] = O[b]; O[b] = t;
        }
        const L = this.list;
        for (let i = 0; i < m; i++) {
            const s = O[i] * 13, o = i * 13;
            for (let k = 0; k < 13; k++) L[o + k] = C[s + k];
            this.src[i] = S[O[i]];
            // the last few fade with their distance, so that a light leaving the set does not pop
            const d = Math.sqrt(D[O[i]]);
            L[o + 12] = this.src[i] >= 0 ? 1 - Math.max(0, Math.min(1, (d - 40) / 40)) : 1 - Math.max(0, Math.min(1, (d - R * 0.7) / (R * 0.3)));
        }
        this.n = m;
    }
}
