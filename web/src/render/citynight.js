// Round 22 (graphics): a city at night.
//
// What makes each city itself after dark, on top of what every map already has (street lamps, lit windows, neon
// signs, the traffic's headlights):
//   screens   big coloured boards (Times Square, the Strip's sign towers) throw their changing colours on the street,
//             the cars and the people near them. They are entries of the night's extra lights (render/xlights.js: a
//             fixed list in one uniform array, part of every program from the start), chosen nearest the camera like
//             the neon signs, each with a palette it moves through. A light of the world with a `screen` field
//             ({ col, w, h, rot }: a board of that size facing `rot`) is one; so is a big neon sign of a city (r >= 8);
//             so are the points of a city's own table (below).
//   glows     lit landmarks seen from far (the Empire State's crown, the Hollywood Sign's floodlights, the pyramid's
//             tip), and the boards themselves, bright enough for the bloom and the reflection probe to pick up: ONE
//             instanced mesh of quads with one small shader (no texture), compiled with the game.
//   windows   which share of the windows is lit follows the hour, the kind of district the camera is in and the
//             height of the building (offices empty out in the evening, homes light up, a resort never sleeps): two
//             numbers in a uniform both facade shaders read (world/nightlit.js). No new texture, no new program.
// The city's table: data/cities/<id>.js `night` (all optional):
//   glows:   [{ at: <landmark id>, off: [right, up, front] (metres from the landmark's foot, in its own frame),
//               w, h (metres), color: '#rrggbb', k (brightness), mode: 'halo' | 'beam' | 'wash', until: <hour it goes dark> }]
//   screens: [{ at, off, reach (metres), colors: ['#..', ...], pace (seconds a colour), k }]
//   windows: { tall: [evening, late, small hours], low: [...] }   multipliers of the lit share by building height
// Miami has no table: nothing here runs there except the windows' two numbers at their old values.
// Cost: the screens use slots of the extra lights the level already has (High 8, Ultra 12; none are added); the glows
// are one draw call of at most MAX_GLOW quads. Off below High (the level's xLights under 8): no cost there.

import * as THREE from 'three';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { LIT_K } from '../world/nightlit.js';
import { DISTRICTS } from '../world/plan.js';

const MAX_GLOW = 192;
const _c = new THREE.Color();
const rgb = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };       // (linear, as the lights are)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// the kinds of district where the evening is lit late (bars, hotels, the beach front)
const LATE_KINDS = new Set(['deco', 'old', 'midtown', 'marina']);
const OFFICE_KINDS = new Set(['towers', 'civic']);
const HOME_KINDS = new Set(['villas', 'blocks', 'suburb', 'village']);

const VERT = /* glsl */`
    attribute vec4 aPos;      // xyz world, w mode (0 halo, 1 board, 2 beam, 3 wash)
    attribute vec4 aSize;     // w, h, rot (boards), phase
    attribute vec4 aCol;      // rgb, k
    uniform float uNight; uniform float uTime; uniform float uHour;
    varying vec2 vUv; varying vec4 vCol; varying vec3 vInfo;
    void main() {
        float mode = aPos.w;
        vec3 c = aPos.xyz;
        vec2 q = position.xy;          // -0.5 .. 0.5
        vec3 wp;
        if (mode > 0.5 && mode < 1.5) {
            // a board on a wall: fixed in the world, facing rot
            float cr = cos(aSize.z), sr = sin(aSize.z);
            wp = c + vec3(cr * q.x * aSize.x, q.y * aSize.y, -sr * q.x * aSize.x);
        } else if (mode > 1.5 && mode < 2.5) {
            // a beam: upright, turned to the camera round its own axis
            vec3 toC = cameraPosition - c; toC.y = 0.0;
            vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), toC) + vec3(1e-5, 0.0, 0.0));
            wp = c + r * q.x * aSize.x + vec3(0.0, q.y * aSize.y, 0.0);
        } else {
            // a halo or a wash: facing the camera
            vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            wp = c + r * q.x * aSize.x + u * q.y * aSize.y;
            // (it stands in front of what it lights, not through its middle: a lit crown is not a ring round a dark tower;
            // whatever is nearer the camera than the landmark still hides it)
            vec3 toC = cameraPosition - c; float dc = length(toC);
            wp += toC / max(dc, 1.0) * min(aSize.x * 0.5, dc * 0.5);
        }
        vUv = q + 0.5;
        float d = distance(cameraPosition, c);
        // far off a glow keeps a little more of its size than perspective gives it (a lit crown reads from across the city),
        // and the air between takes some of it
        float k = aCol.a * uNight * exp(-d * 0.00011);
        // (a glow is for the far view: within about twice its own size it is gone, so it never lies over the street as a fog)
        if (mode < 0.5 || mode > 1.5) k *= smoothstep(1.1, 3.0, d / max(aSize.x, mode > 1.5 && mode < 2.5 ? aSize.x * 6.0 : aSize.y));
        vCol = vec4(aCol.rgb, k);
        vInfo = vec3(mode, aSize.w, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }`;
const FRAG = /* glsl */`
    uniform float uTime;
    varying vec2 vUv; varying vec4 vCol; varying vec3 vInfo;
    float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
    void main() {
        float mode = vInfo.x, ph = vInfo.y;
        vec2 p = vUv * 2.0 - 1.0;
        float a;
        vec3 col = vCol.rgb;
        if (mode > 0.5 && mode < 1.5) {
            // a board: a moving picture of bands and blocks in its own colour, a bright frame; steady enough to read as a screen
            vec2 g = vUv * vec2(6.0, 4.0);
            float t = uTime * 0.35 + ph * 7.0;
            float band = 0.55 + 0.45 * sin(g.y * 1.7 + t * 2.3 + sin(g.x * 0.9 + t) * 1.3);
            float blk = h1(floor(g.x + t * 0.6) + floor(g.y) * 17.0 + floor(t * 0.5) * 3.0 + ph * 31.0);
            float edge = smoothstep(1.0, 0.9, max(abs(p.x), abs(p.y)));
            a = edge * (0.45 + 0.4 * band + 0.25 * step(0.72, blk));
            col = mix(col, vec3(1.0), 0.18 * step(0.86, blk));
        } else if (mode > 1.5 && mode < 2.5) {
            // a beam: bright along its axis, fading up
            a = pow(max(0.0, 1.0 - abs(p.x)), 2.2) * smoothstep(0.0, 0.06, vUv.y) * pow(1.0 - vUv.y, 1.3);
        } else if (mode > 2.5) {
            // a wash: a floodlit front, flat in the middle, soft at the rim
            a = smoothstep(1.0, 0.55, abs(p.x)) * smoothstep(1.0, 0.35, abs(p.y)) * 0.55;
        } else {
            // a halo: a soft round glow with a brighter heart
            float r = length(p);
            a = pow(max(0.0, 1.0 - r), 2.4) * 0.55 + pow(max(0.0, 1.0 - r * 2.6), 2.0) * 0.3;
        }
        gl_FragColor = vec4(col * a * vCol.a, 1.0);
    }`;

export class CityNight {
    constructor(game) {
        this.game = game;
        this.on = false;                // High and Ultra, in a city with something to show
        this.emitters = [];             // screens' lights: { x, y, z, reach, pal: [[r, g, b], ...], pace, phase, k }
        this.n = 0;                     // glows
        this.table = (CITYMAP && CITY_DEF.night) || null;
        this.kind = '';                 // the kind of district round the camera
        this.kindT = 0;
        this.lit = { v: -1 };
        // the glows' mesh is made with the game in every edition and city (one small program, compiled behind the
        // loading screen like the rest); it is only drawn where there is something to show
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GLOW * 4), 4);
        this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GLOW * 4), 4);
        this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GLOW * 4), 4);
        geo.setAttribute('aPos', this.aPos); geo.setAttribute('aSize', this.aSize); geo.setAttribute('aCol', this.aCol);
        geo.instanceCount = 0;
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
        this.mat = new THREE.ShaderMaterial({
            uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uHour: { value: 12 } },
            vertexShader: VERT, fragmentShader: FRAG,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.name = 'city night glows';
        this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
        this.mesh.userData.motion = 'none';        // (render/motion.js: light, not a thing that moves)
        game.scene.add(this.mesh);
        this.until = new Float32Array(MAX_GLOW).fill(-1);
        this.baseK = new Float32Array(MAX_GLOW);
        try { this.build(); } catch (e) { console.warn('city night:', e && e.message); }
    }

    // (one screen's light at High, two at Ultra: each is a wide light, and a pixel pays for every light that reaches it)
    setQuality(fx) { this.level = (fx.xLights | 0) >= 8; this.most = (fx.xLights | 0) >= 12 ? 2 : 1; }

    glow(x, y, z, w, h, col, k, mode, rot = 0, until = -1) {
        if (this.n >= MAX_GLOW) return;
        const i = this.n++, o = i * 4;
        this.aPos.array[o] = x; this.aPos.array[o + 1] = y; this.aPos.array[o + 2] = z; this.aPos.array[o + 3] = mode;
        this.aSize.array[o] = w; this.aSize.array[o + 1] = h; this.aSize.array[o + 2] = rot; this.aSize.array[o + 3] = (i * 0.618) % 1;
        this.aCol.array[o] = col[0]; this.aCol.array[o + 1] = col[1]; this.aCol.array[o + 2] = col[2]; this.aCol.array[o + 3] = k;
        this.until[i] = until; this.baseK[i] = k;
    }

    // The glows and the screens' lights, once: from the city's table (anchored to its landmarks) and from the lights
    // of the world that say they are a screen.
    build() {
        const g = this.game, world = g.world, C = world.content || {};
        const MODE = { halo: 0, board: 1, beam: 2, wash: 3 };
        const LM = C.cityLandmarks || {}, defs = (CITYMAP && CITY_DEF.landmarks) || [];
        const anchor = (id, off = [0, 0, 0]) => {
            const L = LM[id];
            if (!L) return null;
            const def = defs.find((d) => (d.id || d.build) === id), yaw = (def && def.yaw) || 0, c = Math.cos(yaw), s = Math.sin(yaw);
            return { x: L.x + off[0] * c + off[2] * s, y: L.y + off[1], z: L.z - off[0] * s + off[2] * c, yaw };
        };
        const T = this.table;
        if (T) {
            for (const q of T.glows || []) {
                const p = anchor(q.at, q.off);
                if (!p) continue;
                this.glow(p.x, p.y, p.z, q.w || 30, q.h || 30, rgb(q.color || '#fff4dc'), q.k ?? 1, MODE[q.mode] ?? 0, p.yaw + (q.rot || 0), q.until ?? -1);
            }
            for (const q of T.screens || []) {
                const p = anchor(q.at, q.off);
                if (!p) continue;
                this.emitters.push({ x: p.x, y: p.y, z: p.z, reach: q.reach || 40, pal: (q.colors || ['#ffffff']).map(rgb), pace: q.pace || 2.5, phase: this.emitters.length * 1.7, k: q.k ?? 1 });
            }
        }
        // the world's own lights that are screens (a board with its colour and size): its glow on the wall and its light
        // on the street in front of it
        for (const l of C.lights || []) {
            if (!l.screen) continue;
            const s = l.screen, col = rgb(s.col ?? 0xffffff), rot = s.rot || 0;
            const fo = s.off ?? 0;      // (metres along the board's facing from the light to the board's face)
            this.glow(l.x + Math.sin(rot) * fo, l.y - (s.h || 8) / 2, l.z + Math.cos(rot) * fo, s.w || 14, s.h || 8, col, s.k ?? 1.15, 1, rot);
            // (the low boards light the street; the ones far up only glow)
            const gy = world.groundAt ? world.groundAt(l.x, l.z) : 0;
            if (l.y - (s.h || 8) / 2 - gy < 34) {
                this.emitters.push({ x: l.x + Math.sin(rot) * 5, y: Math.max(gy + 5, l.y - (s.h || 8) / 2), z: l.z + Math.cos(rot) * 5, reach: clamp((s.w || 14) * 2.6, 26, 52), pal: [col, col.map((v, i) => clamp(v * 0.5 + (i === 2 ? 0.35 : 0.15), 0, 1)), [0.9, 0.9, 0.95]], pace: 2.2 + (this.emitters.length % 5) * 0.6, phase: this.emitters.length * 2.3, k: s.light ?? 1 });
            }
        }
        this.aPos.needsUpdate = true; this.aSize.needsUpdate = true; this.aCol.needsUpdate = true;
        this.mesh.geometry.instanceCount = this.n;
    }

    // The colour of emitter e now: it holds a colour of its palette, then crosses to the next (a screen changing picture).
    colorOf(e, time, out, o) {
        const pal = e.pal, t = time / e.pace + e.phase, i = Math.floor(t), f = t - i;
        const a = pal[i % pal.length], b = pal[(i + 1) % pal.length];
        const k = f < 0.72 ? 0 : (f - 0.72) / 0.28, s = k * k * (3 - 2 * k);
        // (a screen is never still: its brightness moves a little with the picture)
        const fl = 0.86 + 0.14 * Math.sin(time * 5.1 + e.phase * 3.0);
        out[o] = (a[0] + (b[0] - a[0]) * s) * fl; out[o + 1] = (a[1] + (b[1] - a[1]) * s) * fl; out[o + 2] = (a[2] + (b[2] - a[2]) * s) * fl;
    }

    // Offered to the extra lights (render/xlights.js choose()): candidates C (13 numbers each), their distances D and
    // which emitter each is (S, -1: none), from index n on. Returns the new count.
    offer(C, D, S, n, cam, night, cap) {
        if (!this.on) return n;
        const E = this.emitters, R = 110;
        // (at most `most` screens are offered, the nearest: the lamps' and the cars' lights keep the rest of the list)
        const most = this.most || 4;
        let cut = 1e18;
        if (E.length > most) {
            const near = this.near || (this.near = new Float64Array(8)).fill(1e18);      // (round 23: 64-bit: in a 32-bit array the nearest screen's distance was rounded, often down, and the screen itself then failed `d2 > cut` below and was never offered)
            for (let k = 0; k < most; k++) near[k] = 1e18;
            for (let i = 0; i < E.length; i++) {
                const d2 = (E[i].x - cam.x) ** 2 + (E[i].z - cam.z) ** 2;
                // (kept sorted: the largest of the `most` nearest is the cut)
                let j = most - 1;
                if (d2 >= near[j]) continue;
                while (j > 0 && near[j - 1] > d2) { near[j] = near[j - 1]; j--; }
                near[j] = d2;
            }
            cut = near[most - 1];
        }
        let offered = 0;
        for (let i = 0; i < E.length && n < cap && offered < most; i++) {      // (round 23: `most` and no more, also when screens stand side by side at one distance: three boards of one wall were three lights, three times as bright and three slots)
            const e = E[i], d2 = (e.x - cam.x) ** 2 + (e.z - cam.z) ** 2;
            if (d2 > (R + e.reach) ** 2 || d2 > cut) continue;
            offered++;
            const o = n * 13, I = 1500.0 * night * e.k;      // (the lights fall off with the square of the distance: about 6 at 15 m; a car's paint and a person take it clearly, a matt road less)
            C[o] = e.x; C[o + 1] = e.y; C[o + 2] = e.z; C[o + 3] = Math.min(e.reach, 36);
            C[o + 4] = I; C[o + 5] = I; C[o + 6] = I; C[o + 7] = -2;
            C[o + 8] = 0; C[o + 9] = -1; C[o + 10] = 0; C[o + 11] = 1; C[o + 12] = 1;
            // (a screen counts as nearer than a small sign at the same distance: it is the light of the place)
            D[n] = Math.max(0, Math.sqrt(d2) - e.reach * 0.6) ** 2; S[n] = i; n++;
        }
        return n;
    }

    // The share of the windows lit, by the hour, where the camera is and the city's own table.
    windows(hour, cam) {
        const g = this.game, world = g.world, city = world.city;
        if (!city || !city.facadeMat) return;
        if (!CITYMAP) return;          // (Miami: world/city.js keeps its own rule)
        this.kindT -= 1;
        if (this.kindT <= 0) {
            this.kindT = 30;
            try { const d = DISTRICTS[world.plan.districtNear(cam.x, cam.z)]; this.kind = (d && d.kind) || ''; } catch (e) { this.kind = ''; }
        }
        const h = hour, kind = this.kind;
        // the three parts of the night: evening (dusk to 22), late (22 to 1), the small hours (1 to dawn)
        const part = h >= 16 && h < 22 ? 0 : h >= 22 || h < 1 ? 1 : h < 6.5 ? 2 : 0;
        // the share by the district the camera is in: offices lit into the evening and nearly dark by the small hours,
        // homes lit all evening, the districts that live at night still lit after midnight
        const base = OFFICE_KINDS.has(kind) ? [0.44, 0.3, 0.13] : HOME_KINDS.has(kind) ? [0.46, 0.34, 0.08] : LATE_KINDS.has(kind) ? [0.48, 0.44, 0.24] : [0.42, 0.32, 0.14];
        const W = (this.table && this.table.windows) || {};
        const tall = W.tall || [1.3, 1.0, 0.75], low = W.low || [0.55, 0.6, 0.45];
        const target = base[part], lk = low[part], tk = tall[part];
        // (eased: the lights of a city do not all go out at the stroke of ten)
        const L = this.lit;
        if (L.v < 0) { L.v = target; L.lo = lk; L.hi = tk; } else { L.v += (target - L.v) * 0.02; L.lo += (lk - L.lo) * 0.02; L.hi += (tk - L.hi) * 0.02; }
        city.facadeMat.userData.uLit.value = L.v;
        LIT_K.value.set(L.lo, L.hi, W.nightlife ?? 0.6);
    }

    update(dt, camera, night, hour) {
        const world = this.game.world;
        // (for before and after pictures and the tests: everything of this file off, the windows at their old rule)
        if (this.disabled) { this.on = false; this.mesh.visible = false; LIT_K.value.set(0.55, 1.25, 0); this.lit.v = -1; return; }
        this.on = !!this.level && CITYMAP && (this.n > 0 || this.emitters.length > 0);
        this.windows(hour, camera.position);
        const show = this.on && night > 0.03 && this.n > 0;
        this.mesh.visible = show;
        if (!show) return;
        const u = this.mat.uniforms;
        u.uNight.value = night; u.uTime.value = world.time || 0; u.uHour.value = hour;
        // glows that go dark at an hour of the night (a crown's floodlights are switched off in the small hours)
        const slot = Math.floor(hour * 2);
        if (slot !== this.slot) {
            this.slot = slot;
            let changed = false;
            for (let i = 0; i < this.n; i++) {
                const un = this.until[i];
                if (un < 0) continue;
                const off = hour >= un && hour < 12;
                const k = off ? 0 : this.baseK[i];
                if (this.aCol.array[i * 4 + 3] !== k) { this.aCol.array[i * 4 + 3] = k; changed = true; }
            }
            if (changed) this.aCol.needsUpdate = true;
        }
    }
}
