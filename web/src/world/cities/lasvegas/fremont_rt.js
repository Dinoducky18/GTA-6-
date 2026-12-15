// Las Vegas (round 23): Fremont Street's running parts (browser only: three.js), on the layout fremont.js left on the
// site `lv_fremont`:
//   the canopy    the long curved screen over the street: one mesh, one small shader that reads NO texture and draws
//                 original shows by rule (colour waves, a starry sky with shooting stars, an underwater scene with fish,
//                 a desert sunset with cactus, a dance of diamonds, fireworks), one after another, crossing over; dim by
//                 day, bright at night. At night it lights the street, the people and the player through the city-night
//                 light path (render/citynight.js: its screens' lights), in the colours of the show that is on.
//   the zip line  "E: ride the Skyline Zip Line" at the foot of the launch tower: the player flies the length of the
//                 street under the canopy, from the tower's deck to the landing at the west end, and is set down there
//   the crowd     people out on the street by rule, more after dark (townsfolk of ai/peds.js asked to stand, watch,
//                 talk, film and cheer), and street performers (the street-life scenes of game/streetlife.js on sites
//                 of the street itself)
// Cost when far: beyond 1.5 km the canopy is not drawn and nothing here runs but a distance check; the crowd is
// made only within 170 m and sent away beyond 200 m. Nothing is made per frame.
import * as THREE from 'three';
import { usd, money } from '../../../game/prices.js';

const VERT = /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// the shows: u along the street (0 west .. 1 east, about 450 m), v across it (0 north .. 1 south); the canopy is seen
// from under it, so a "sky" picture is drawn as if looked up at
const FRAG = /* glsl */`
    uniform float uTime; uniform float uA; uniform float uB; uniform float uMix; uniform float uBright;
    varying vec2 vUv;
    float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
    vec3 show(float s, vec2 uv, float t) {
        vec2 p = vec2(uv.x * 16.0, uv.y);      // (about 28 m of street to one unit across)
        if (s < 0.5) {             // colour waves rolling down the street
            float w = sin(p.x * 1.3 - t * 1.6 + sin(uv.y * 6.0 + t) * 1.4);
            return hue(fract(uv.x * 2.5 - t * 0.05 + 0.15 * w)) * (0.65 + 0.35 * w);
        } else if (s < 1.5) {      // a night sky: stars that twinkle, and now and then a shooting star
            vec2 c = floor(vec2(p.x * 9.0, uv.y * 14.0)); float r = h1(c);
            float st = step(0.93, r) * (0.5 + 0.5 * sin(t * (2.0 + r * 6.0) + r * 40.0));
            float k = fract(t * 0.11); vec2 m = vec2(k * 18.0 - 1.0, 0.25 + 0.5 * h1(vec2(floor(t * 0.11), 3.0)));
            vec2 d = vec2(p.x - m.x, (uv.y - m.y) * 4.0); float trail = d.x < 0.0 && d.x > -1.2 ? exp(-abs(d.y) * 30.0) * (1.0 + d.x / 1.2) : 0.0;
            return vec3(0.02, 0.03, 0.12) + vec3(0.05, 0.02, 0.1) * uv.y + vec3(st) + vec3(1.0, 0.9, 0.7) * trail;
        } else if (s < 2.5) {      // under the sea: light from above, fish swimming along, bubbles rising
            vec3 c = mix(vec3(0.0, 0.25, 0.5), vec3(0.0, 0.08, 0.25), uv.y) + 0.08 * sin(p.x * 3.0 + t + sin(uv.y * 20.0 + t * 2.0));
            for (int i = 0; i < 5; i++) {
                float fi = float(i), sp = 0.6 + h1(vec2(fi, 1.0)) * 0.8, y = 0.15 + 0.7 * h1(vec2(fi, 2.0));
                float x = mod(t * sp + fi * 3.7, 20.0) - 2.0;
                vec2 q = vec2((p.x - x) * 1.6, (uv.y - y) * 7.0); float body = smoothstep(1.0, 0.8, length(q));
                float tail = smoothstep(0.5, 0.3, abs(q.y) - (q.x + 1.6) * 0.6) * step(q.x, -0.8) * step(-1.6, q.x);
                c = mix(c, hue(h1(vec2(fi, 5.0))) * 1.2, max(body, tail));
            }
            vec2 b = vec2(fract(p.x * 2.0), fract(uv.y * 3.0 + t * 0.3)); c += 0.4 * smoothstep(0.08, 0.04, length(b - 0.5)) * step(0.7, h1(floor(vec2(p.x * 2.0, uv.y * 3.0 + t * 0.3))));
            return c;
        } else if (s < 3.5) {      // a desert sunset: the sky banded from gold to purple, the sun low, cactus in silhouette
            float y = uv.y;
            vec3 c = mix(vec3(1.0, 0.55, 0.15), vec3(0.35, 0.1, 0.45), smoothstep(0.2, 0.9, y));
            float sun = smoothstep(0.08, 0.06, length(vec2((fract(uv.x * 2.0 - t * 0.01) - 0.5) * 3.0, y - 0.32)));
            c = mix(c, vec3(1.0, 0.85, 0.4), sun);
            float g = 0.18 + 0.03 * sin(p.x * 2.0) + 0.02 * sin(p.x * 5.3);
            float cx = fract(p.x * 0.7) - 0.5, cac = step(abs(cx), 0.035) * step(y, 0.34) + step(abs(cx + 0.06), 0.025) * step(0.22, y) * step(y, 0.28) * step(cx, -0.03);
            return y < g || cac > 0.5 ? vec3(0.08, 0.03, 0.06) : c;
        } else if (s < 4.5) {      // diamonds: a pattern of turning, pulsing diamonds in three colours
            vec2 q = vec2(p.x * 2.0, uv.y * 4.0); vec2 f = fract(q) - 0.5; vec2 id = floor(q);
            float a = t * 0.8 + h1(id) * 6.0; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
            float d = abs((R * f).x) + abs((R * f).y);
            float on = smoothstep(0.42, 0.38, d) * (0.6 + 0.4 * sin(t * 3.0 + id.x * 0.7 + id.y));
            return hue(fract(h1(id) * 0.3 + t * 0.03)) * on + vec3(0.03, 0.0, 0.06);
        }
        // fireworks: bursts at places by rule, a ring of sparks growing and fading
        vec3 c = vec3(0.01, 0.01, 0.04);
        for (int i = 0; i < 6; i++) {
            float fi = float(i), per = 3.0 + h1(vec2(fi, 9.0)) * 2.0, k = t / per + h1(vec2(fi, 7.0)), n = floor(k), f = fract(k);
            vec2 at = vec2(h1(vec2(fi, n)) * 16.0, 0.2 + 0.6 * h1(vec2(n, fi)));
            vec2 d = vec2(p.x - at.x, (uv.y - at.y) * 6.0); float r = length(d), ring = f * 1.6;
            float spark = smoothstep(0.12, 0.0, abs(r - ring)) * step(0.5, fract(atan(d.y, d.x) * 2.546 + n));
            c += hue(h1(vec2(fi, n * 3.0))) * spark * (1.0 - f) * 1.6;
        }
        return c;
    }
    void main() {
        vec3 a = show(uA, vUv, uTime), col = a;
        if (uMix > 0.001) col = mix(a, show(uB, vUv, uTime), uMix);
        // the screen's grid of lamps: a faint dark line between the modules, read only from close
        vec2 g = fract(vec2(vUv.x * 900.0, vUv.y * 56.0));
        float grid = 1.0 - 0.25 * (step(0.92, g.x) + step(0.9, g.y));
        // the edges of the canopy fade to its frame
        float edge = smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.97, vUv.y);
        gl_FragColor = vec4(col * grid * edge * uBright + vec3(0.05) * (1.0 - uBright), 1.0);
    }`;
// the colours each show throws on the street (the city-night light path)
const PAL = [
    [[1, 0.3, 0.6], [0.3, 0.6, 1], [1, 0.9, 0.3]], [[0.25, 0.3, 0.8], [0.5, 0.5, 1], [0.3, 0.3, 0.7]], [[0.1, 0.45, 1], [0.2, 0.8, 0.9], [0.1, 0.5, 0.9]],
    [[1, 0.55, 0.2], [0.9, 0.35, 0.5], [1, 0.7, 0.3]], [[1, 0.25, 0.5], [0.3, 1, 0.6], [0.45, 0.45, 1]], [[1, 0.8, 0.3], [1, 0.35, 0.35], [0.5, 0.6, 1]],
];
export const FREMONT_SHOWS = ['colour waves', 'shooting stars', 'under the sea', 'desert sunset', 'diamonds', 'fireworks'];
const SHOW_SECS = 36, CROSS = 2.5;
const RIDE_SECS = 26, FARE = usd('service', 20);      // (round 31: 2026 dollars, prices.js: a ride, a service)
const _v = new THREE.Vector3();

export class FremontScene {
    constructor(game, site) {
        this.game = game; this.site = site; this.layout = site.layout;
        this.time = 0; this.show = 0; this.emit = null; this.ride = null; this.crowd = []; this.ct = 0; this.perf = [];
        const L = this.layout, Cn = L.canopy;
        // ---- the canopy: a vault over the street, 180 x 10 quads, seen from under it
        const nx = 180, nz = 10, pos = [], uv = [], idx = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
            const u = i / nx, v = j / nz, x = Cn.x0 + (Cn.x1 - Cn.x0) * u, z = -Cn.w / 2 + Cn.w * v, y = Cn.y0 + (Cn.y1 - Cn.y0) * Math.sin(v * Math.PI);
            pos.push(site.x + x, site.y + y, site.z + z); uv.push(u, v);
        }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
        geo.computeBoundingSphere();
        this.mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uA: { value: 0 }, uB: { value: 1 }, uMix: { value: 0 }, uBright: { value: 0.3 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, fog: false, toneMapped: false });
        this.canopy = new THREE.Mesh(geo, this.mat); this.canopy.name = 'lasvegas: fremont canopy'; this.canopy.userData.motion = 'none';
        game.world.scene.add(this.canopy);
        // the ride's place and the performers' sites (in the world)
        const T = L.zip.tower;
        this.start = { x: site.x + T.x - 6.5, z: site.z + T.z };
        this.sites = [];
        for (const [x, side] of [[-120, -1], [40, 1], [150, -1]]) this.sites.push({ x: site.x + x, z: site.z + side * (L.HW - 3.5), ux: 1, uz: 0, nx: 0, nz: -side, walk: 12, half: 0, len: 30, zone: 'centre', seed: (x + 300) / 997, cool: 0, scene: null, y: 0, offStreet: true, side: 1, t: 0, e: null });
    }
    // the colours of the show that is on, into the emitters' palettes (no new arrays)
    paint(k) { if (!this.emit) return; const P = PAL[k]; for (const e of this.emit) for (let i = 0; i < 3; i++) { e.pal[i][0] = P[i][0]; e.pal[i][1] = P[i][1]; e.pal[i][2] = P[i][2]; } }
    attachLight() {
        const cn = this.game.cityNight;
        if (!cn || this.emit) return;
        const L = this.layout, s = this.site;
        this.emit = [];
        for (let x = -L.HL + 30; x <= L.HL - 30; x += 64) {
            const e = { x: s.x + x, y: s.y + L.canopy.y0 - 4, z: s.z, reach: 40, pal: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], pace: 3.2, phase: x * 0.01, k: 1.35 };
            cn.emitters.push(e); this.emit.push(e);
        }
        this.paint(this.show);
    }
    // ---------------------------------------------------------------- the zip line
    startRide() {
        const g = this.game;
        if (this.ride || g.mode !== 'foot') return false;
        if (g.money < FARE) { g.ui.message(`The zip line is ${money(FARE)}`, 3); return false; }
        g.money -= FARE; if (g.ui.setMoney) g.ui.setMoney(g.money);
        this.ride = { t: 0 };
        g.ui.message('Hold on: the Skyline Zip Line, the whole length of Fremont Street', 4);
        if (g.audio && g.audio.beep) g.audio.beep(1);
        this.rides = (this.rides || 0) + 1;
        return true;
    }
    // where the rider is at a share k of the ride (0 at the tower's deck, 1 at the landing): into out (world)
    riderAt(k, out) {
        const Z = this.layout.zip, s = this.site, e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);      // (a gentle start and a slow last stretch)
        const x = Z.x0 + (Z.x1 - Z.x0) * e, y = Z.y0 + (Z.y1 - Z.y0) * e - 1.8 * Math.sin(e * Math.PI);
        return out.set(s.x + x, s.y + y - 1.6, s.z + Z.z);
    }
    stepRide(dt) {
        const g = this.game, R = this.ride, P = g.player;
        R.t += dt;
        const k = Math.min(1, R.t / RIDE_SECS);
        this.riderAt(k, _v);
        if (P) { P.pos.set(_v.x, _v.y, _v.z); P.vel.set(0, 0, 0); P.groundOverride = _v.y; P.yaw = -Math.PI / 2; P.onGround = true; }
        if (k >= 1) {
            // set down on the landing deck, then the steps: the ground at its foot
            const LD = this.layout.zip.land, s = this.site, x = s.x + LD.x - 7, z = s.z + LD.z + 6;
            if (P) { P.groundOverride = undefined; P.place(x, g.world.groundAt(x, z), z, -Math.PI / 2); P.vel.set(0, 0, 0); }
            this.ride = null; this.done = (this.done || 0) + 1;
            g.ui.message('Down! The Skyline Zip Line', 3);
        }
    }
    // ---------------------------------------------------------------- the crowd
    crowdWant(hour) { const night = hour >= 19 || hour < 2, eve = hour >= 17 || hour < 3; return night ? 30 : eve ? 20 : hour > 9 ? 12 : 4; }
    addPerson(P) {
        const g = this.game, peds = g.peds, S = g.streetlife, L = this.layout, s = this.site;
        if (!peds || !peds.walkEdges || !peds.walkEdges.length) return false;
        if (!this.edge) { let best = null, bd = Infinity; for (const e of peds.walkEdges) { const a = g.world.plan.nodes[e.a], d = (a.x - s.x) ** 2 + (a.z - s.z) ** 2; if (d < bd) { bd = d; best = e; } } this.edge = best; }
        const p = peds.spawnAt(this.edge, 1, Math.min(4, this.edge.len / 2), 1);
        if (!p) return false;
        const n = this.crowd.length, h = (k) => { const x = Math.sin((n * 7.13 + k * 3.71 + this.ct) * 12.9898) * 43758.5453; return x - Math.floor(x); };
        // along the street where the player is (most people near them), across its width
        const ax = Math.max(-L.HL + 4, Math.min(L.HL - 4, (P.x - s.x) + (h(1) - 0.5) * 220)), az = (h(2) - 0.5) * (2 * L.HW - 5);
        p.x = s.x + ax; p.z = s.z + az; p.y = g.world.groundAt(p.x, p.z, s.y + 30);
        p.mode = 'idle'; p.idle = 1e7; p.cur = 0; p.dogChecked = true; p.gx = p.x; p.gz = p.z;
        // what they do: look up at the show, film it, talk in twos, cheer
        const r = h(3), up = r < 0.3 ? 'slPhoto' : r < 0.55 ? 'talk' : r < 0.75 ? 'listen' : r < 0.85 ? 'slCheer' : null;
        p.yaw = h(4) * Math.PI * 2;
        const rec = S && S.rec ? S.rec(up, { role: 'fremont' }) : { up, body: null, look: 0, fx: 0, fy: 0, fz: 0, held: null, hex: 0xffffff, wide: 0, deck: 0, role: 'fremont', a: 0, b: 0, yaw: 0, sc: null, until: 0, to: null, drop: 0, dv: 0, ups: null };
        if (up === 'slPhoto' || up === 'slCheer') { rec.look = 1; rec.fx = p.x + Math.sin(p.yaw) * 4; rec.fz = p.z + Math.cos(p.yaw) * 4; rec.fy = s.y + L.canopy.y0; }
        rec.yaw = p.yaw;
        p.scene = rec; p.fremont = true;
        this.crowd.push(p);
        return true;
    }
    clearCrowd() {
        const peds = this.game.peds;
        for (const p of this.crowd) { if (p.gone) continue; if (p.scene && p.scene.role === 'fremont') p.scene = undefined; const k = peds.list.indexOf(p); if (k >= 0) peds.remove(k); }
        this.crowd.length = 0;
    }
    tickCrowd(P, d) {
        const g = this.game, S = g.streetlife;
        // (gone: run off, knocked down, shot; the townsfolk's own rules have them now)
        for (let i = this.crowd.length - 1; i >= 0; i--) { const p = this.crowd[i]; if (p.gone || p.mode !== 'idle' || !p.scene || p.scene.role !== 'fremont') { if (p.scene && p.scene.role === 'fremont') p.scene = undefined; this.crowd.splice(i, 1); } }
        if (d > 200) { if (this.crowd.length) this.clearCrowd(); return; }
        if (d > 170) return;
        const busy = (g.missions && g.missions.active) || (g.police && g.police.wanted > 1);
        if (!busy && this.crowd.length < this.crowdWant(g.hour)) for (let k = 0; k < 3; k++) { this.ct++; if (!this.addPerson(P)) break; }
        // the performers: up to two scenes of street life on the street's own sites, near the player
        if (S && S.start && !busy) {
            let on = 0; for (const s of this.sites) if (s.scene) on++;
            const hour = g.hour;
            if (on < 2 && hour >= 10.5 && hour < 23.5 && (S.hold || 0) <= S.time) for (const s of this.sites) {
                if (s.scene || s.cool > S.time || (s.x - P.x) ** 2 + (s.z - P.z) ** 2 > 130 * 130) continue;
                if (!s.e) s.e = this.edge;
                if (!s.e) break;
                s.seed = (s.seed * 9301 + 49297) % 233280 / 233280;
                if (S.start(s, 'busk')) { S.hold = S.time + 3; this.perf.push(s); }
                break;
            }
        }
    }
    // ---------------------------------------------------------------- every frame
    update(dt, night) {
        const g = this.game, s = this.site, L = this.layout;
        const cam = g.camera ? g.camera.position : g.playerPos();
        const d = Math.hypot(cam.x - s.x, cam.z - s.z);
        this.canopy.visible = d < 1500;
        if (this.ride) this.stepRide(dt);
        if (d > 1500) return;
        this.time += dt;
        if (!this.emit) this.attachLight();
        // the show: one after another by the clock, crossing over
        const t = this.time, n = FREMONT_SHOWS.length, k = Math.floor(t / SHOW_SECS), f = t - k * SHOW_SECS;
        const a = k % n, b = (k + 1) % n, mix = f > SHOW_SECS - CROSS ? (f - (SHOW_SECS - CROSS)) / CROSS : 0;
        const u = this.mat.uniforms;
        u.uTime.value = t; u.uA.value = a; u.uB.value = b; u.uMix.value = mix; u.uBright.value = 0.32 + 0.9 * night;
        if (a !== this.show) { this.show = a; this.paint(a); }
        if (this.emit) for (const e of this.emit) e.k = 1.35 * Math.min(1, night * 1.4);
        // the crowd, once a second
        const P = g.playerPos(), dp = Math.hypot(Math.max(0, Math.abs(P.x - s.x) - L.HL), Math.max(0, Math.abs(P.z - s.z) - L.HW));
        this.ct += dt;
        if ((this._sec = (this._sec || 0) - dt) <= 0) { this._sec = 1; this.tickCrowd(P, dp); }
        // the zip line's start: on foot at the foot of the tower
        if (!this.ride && g.state === 'playing' && g.mode === 'foot' && (P.x - this.start.x) ** 2 + (P.z - this.start.z) ** 2 < 3.2 * 3.2 && Math.abs(P.y - g.world.groundAt(this.start.x, this.start.z)) < 2) {
            g.ui.hint(`E: ride the Skyline Zip Line (${money(FARE)})`);
            if (g.input.consume('start')) this.startRide();
        }
    }
}
