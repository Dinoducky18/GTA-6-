// Las Vegas (round 21): what the city draws and moves by itself, beyond the game's own batches.
//   - the landmark meshes (defs.js through kit.js meshBuilder), their moving parts
//   - the picture on the giant sphere and on the Strip's sign towers (vertex colours, changed a few times a
//     second: no texture, so no shader reads one more), the fountain's jets, the pyramid's beam, searchlights
//   - the desert: Joshua trees and scrub on the open land round the city, bare mountains on every horizon
// Every material here is the game's hinted material or a plain unlit one with at most one texture (a
// lettered board), so the Windows limit of 16 textures a shader is nowhere near.
import * as THREE from 'three';
import { part, merge, box as gbox, cyl as gcyl } from '../../../core/geom.js';
import { M, SITES } from './kit.js';
import { BOARDS, meshBuilder, landmarkMaterial } from './mesh.js';
import { LANDMARKS } from './defs.js';

const TAU = Math.PI * 2;
const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

// the moving picture: a colour for a point of a screen (u round or along, v up, both 0..1) at a time; `show`
// is which of the pictures is on
function picture(show, u, v, t, out) {
    switch (show) {
        case 0: { // a slow planet: bands of blue and white drifting round
            const n = Math.sin(u * TAU * 2 + t * 0.25 + Math.sin(v * 9 + t * 0.2) * 1.4) * 0.5 + 0.5, cl = Math.sin(u * TAU * 5 - t * 0.4 + v * 14) * Math.sin(v * 11 + t * 0.3);
            out.setRGB(0.05 + 0.25 * n + (cl > 0.55 ? 0.6 : 0), 0.25 + 0.4 * n + (cl > 0.55 ? 0.5 : 0), 0.7 + 0.25 * n); break; }
        case 1: { // a desert sunset: a red sun low on a banded sky
            const sun = Math.exp(-(((u - 0.5 + Math.sin(t * 0.05) * 0.2) * 4) ** 2 + ((v - 0.42) * 2.6) ** 2) * 3);
            out.setRGB(0.95 * (0.35 + v * 0.3) + sun, 0.25 + 0.35 * (1 - v) * (0.6 + 0.4 * Math.sin(v * 30 + t)) + sun * 0.7, 0.45 * v + 0.1 + sun * 0.2); break; }
        case 2: { // a turning rainbow
            out.setHSL(((u * 2 + v * 0.6 + t * 0.08) % 1 + 1) % 1, 1, 0.5); break; }
        case 3: { // stars over deep purple
            const k = hsh(Math.floor(u * 90), Math.floor(v * 46)), tw = k > 0.93 ? 0.5 + 0.5 * Math.sin(t * (2 + k * 5) + k * 40) : 0;
            out.setRGB(0.12 + 0.1 * v + tw, 0.03 + tw, 0.28 + 0.12 * (1 - v) + tw); break; }
        default: { // plasma
            const a = Math.sin(u * TAU * 3 + t * 0.7) + Math.sin(v * 12 - t * 0.9) + Math.sin((u * TAU + v * 6) * 2 + t * 0.5);
            out.setRGB(0.5 + 0.5 * Math.sin(a * 1.6), 0.5 + 0.5 * Math.sin(a * 1.6 + 2.1), 0.5 + 0.5 * Math.sin(a * 1.6 + 4.2)); }
    }
    return out;
}

export class VegasScene {
    constructor(game) {
        this.game = game; this.world = game.world; this.scene = game.world.scene;
        this.anims = []; this.time = 0; this.tick = 0; this.frame = 0;
        this.group = new THREE.Group(); this.group.name = 'lasvegas'; this.scene.add(this.group);
        this.beams = []; this.screens = [];
        this.perfName = 'lasvegas';
        for (const [id, site] of SITES) {
            const fn = LANDMARKS[site.build]; if (!fn) continue;
            try {
                const B = meshBuilder(this.group, site, this.anims);
                fn(B, site.def); B.finish();
                site.root = B.root;
                if (this[site.build + 'Extra']) this[site.build + 'Extra'](site, B);
            } catch (e) { console.warn(`Las Vegas landmark ${id}: ${e && e.message}`); }
        }
        const S = SITES.get('_strip'); if (S && S.pylons) this.pylons(S.pylons);
        const D = SITES.get('_desert'); if (D) this.desert(D);
        this.searchlights();
    }

    // ---- the pyramid's beam: a column of light from its tip, at night
    pyramidExtra(site, B) {
        const g = new THREE.CylinderGeometry(9, 2.2, 1500, 16, 1, true);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        m.position.set(0, 107 + 750, 0); m.frustumCulled = false; m.userData.nightBeam = 0.2;
        B.root.add(m); this.beams.push(m);
    }
    // ---- the sphere: a ball of little screens
    sphereExtra(site, B) {
        const R = 78, geo = new THREE.SphereGeometry(R, 56, 30);
        const n = geo.attributes.position.count, col = new Float32Array(n * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
        mesh.position.set(0, 36, 0); B.root.add(mesh);
        const uv = geo.attributes.uv.array;
        this.screens.push({ geo, col, n, uv: (i) => [uv[i * 2], uv[i * 2 + 1]], phase: 0, period: 26 });
    }
    // ---- the fountains: rows of jets on the lake behind the rail, rising and falling in turn
    fountainsExtra(site, B) {
        const N = 96, jet = new THREE.CylinderGeometry(0.16, 0.5, 1, 6); jet.translate(0, 0.5, 0);
        const mat = new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.62, depthWrite: false });
        const im = new THREE.InstancedMesh(jet, mat, N); im.frustumCulled = false;
        const P = [], y0 = -site.y + 0.05;
        for (let i = 0; i < 64; i++) { const u = i / 63 - 0.5; P.push([u * 236, -34 - 26 * Math.cos(u * Math.PI), 0]); }      // a long bow
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; P.push([Math.cos(a) * 26, -70 + Math.sin(a) * 14, 1]); }         // a ring
        for (let i = 0; i < 8; i++) P.push([(i - 3.5) * 9, -70, 2]);                                                           // the big ones in the middle
        B.root.add(im);
        this.fountain = { im, P, y0, mat };
        B.anim((dt, time) => {
            const F = this.fountain, show = Math.floor(time / 14) % 4;
            for (let i = 0; i < N; i++) {
                const [x, z, k] = F.P[i]; let h;
                if (k === 2) h = 46 * Math.max(0, Math.sin(time * 0.9 + i * 0.4)) ** 3 + 4;
                else if (show === 0) h = 14 + 12 * Math.sin(time * 1.6 + i * 0.3);
                else if (show === 1) h = 24 * Math.max(0, Math.sin(time * 1.1 - Math.abs(x) * 0.03)) + 3;
                else if (show === 2) h = (i % 2 ? 22 : 8) + 6 * Math.sin(time * 2.4 + (i % 2) * 3);
                else h = 28 * Math.abs(Math.sin(time * 0.7 + x * 0.02)) + 2;
                _p.set(x + (k === 0 ? Math.sin(time * 0.8 + i) * 0.6 : 0), F.y0, z); _s.set(1 + h * 0.012, h, 1 + h * 0.012);
                im.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
            }
            im.instanceMatrix.needsUpdate = true;
        });
    }
    // ---- the volcano: now and then it goes off (sparks thrown from the crater, the glow brighter)
    volcanoExtra(site, B) {
        const N = 40, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), N);
        im.frustumCulled = false; B.root.add(im);
        const seed = []; for (let i = 0; i < N; i++) seed.push([hsh(i, 1) * TAU, 4 + hsh(i, 2) * 9, 14 + hsh(i, 3) * 14, hsh(i, 4) * 2.2]);
        B.anim((dt, time) => {
            const cyc = time % 75, on = cyc < 16;      // sixteen seconds in every seventy-five
            im.visible = on; if (!on) return;
            for (let i = 0; i < N; i++) {
                const [a, vr, vy, ph] = seed[i], t = ((cyc + ph) % 2.6), y = 23 + vy * t - 9.8 * t * t * 0.5;
                _p.set(Math.cos(a) * vr * t, Math.max(1, y), -6 + Math.sin(a) * vr * t); const sc = y < 1 ? 0.01 : 1 - t / 3.2; _s.set(sc, sc, sc);
                im.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
            }
            im.instanceMatrix.needsUpdate = true;
        });
        this.volcano = im;
    }

    // ---- the sign towers of the Strip: a lettered head over a tall moving screen, seen from both ways along the street
    pylons(list) {
        const parts = [], scr = [];
        const n = list.length;
        list.forEach((p, k) => {
            const c = Math.cos(p.yaw), s = Math.sin(p.yaw), W = 7, Hh = p.h, T = 1.6;
            const place = (g) => { g.applyMatrix4(_m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(_s.set(0, 1, 0), p.yaw), _s.set(1, 1, 1))); return g; };
            parts.push(place(gbox(W, Hh, T, 0x20222a, 0, Hh / 2, 0, M.METAL)), place(gbox(W + 1.2, 4.2, T + 0.6, p.color, 0, Hh + 2.1, 0, M.LIT)), place(gbox(W + 1.8, 0.5, T + 1, 0xffe8a0, 0, Hh + 4.4, 0, M.NEON)));
            // the screens: two faces, a grid of 6 x 14 cells each
            for (const f of [1, -1]) { const g = new THREE.PlaneGeometry(W - 0.8, Hh - 5, 6, 14); if (f < 0) g.rotateY(Math.PI); g.translate(0, (Hh - 5) / 2 + 3.5, f * (T / 2 + 0.06)); place(g); scr.push({ g, k }); }
            void c; void s;
        });
        if (parts.length) { const m = new THREE.Mesh(merge(parts), landmarkMaterial()); m.castShadow = true; this.group.add(m); for (const g of parts) g.dispose(); }
        // one mesh for all the screens
        let total = 0; for (const o of scr) total += o.g.index.count;
        const pos = new Float32Array(total * 3), col = new Float32Array(total * 3), meta = new Float32Array(total * 3); let o = 0;
        for (const { g, k } of scr) { const ng = g.toNonIndexed(), a = ng.attributes.position.array, uv = ng.attributes.uv.array, cnt = ng.attributes.position.count; pos.set(a, o * 3); for (let i = 0; i < cnt; i++) { meta[(o + i) * 3] = Math.round(uv[i * 2] * 6) / 6; meta[(o + i) * 3 + 1] = Math.round(uv[i * 2 + 1] * 14) / 14; meta[(o + i) * 3 + 2] = k; } o += cnt; ng.dispose(); g.dispose(); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })); this.group.add(mesh);
        this.screens.push({ geo, col, n: total, uv: (i) => [meta[i * 3] * 0.3 + meta[i * 3 + 2] * 0.37, meta[i * 3 + 1]], showOf: (i) => meta[i * 3 + 2], phase: 1, period: 17 });
        // the names on their heads
        list.forEach((p) => {
            if (!p.text) return;
            for (const f of [0, Math.PI]) {
                const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d');
                x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 60; x.font = `900 ${fs}px Georgia, serif`; const tw = x.measureText(p.text).width; if (tw > 236) { fs *= 236 / tw; x.font = `900 ${fs}px Georgia, serif`; }
                x.fillStyle = '#fff6d8'; x.fillText(p.text, 128, 50);
                const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
                const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true }); mat.userData.board = { day: 0.8, night: 1.3 }; BOARDS.push(mat);
                const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.9), mat);
                m.position.set(p.x + Math.sin(p.yaw + f) * 1.12, p.y + p.h + 2.1, p.z + Math.cos(p.yaw + f) * 1.12); m.rotation.y = p.yaw + f; this.group.add(m);
            }
        });
    }

    // ---- searchlights over the resorts at night
    searchlights() {
        const at = ['pyramid', 'castle', 'palace', 'wheel', 'skyline', 'volcano'].map((id) => SITES.get('lv_' + id)).filter(Boolean);
        if (!at.length) return;
        const geo = new THREE.CylinderGeometry(7, 0.6, 520, 8, 1, true); geo.translate(0, 260, 0);
        const mat = new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        this.lightMat = mat; this.sweeps = [];
        at.forEach((s, k) => { for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(geo, mat); m.position.set(s.x + (j ? 22 : -22), s.y + 14, s.z); m.frustumCulled = false; m.visible = false; this.group.add(m); this.sweeps.push({ m, k: k * 2 + j }); } });
    }

    // ---- the desert round the city
    desert(D) {
        // Joshua trees: a forked trunk with tufts, one instanced mesh
        if (D.joshua && D.joshua.length) {
            const TR = 0x6a5a48, TU = 0x6a7a4a, ps = [];
            const limb = (p0, p1, t) => { const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], len = Math.hypot(dx, dy, dz); _q.setFromUnitVectors(_s.set(0, 1, 0), _p.set(dx / len, dy / len, dz / len)); const e = new THREE.Euler().setFromQuaternion(_q, 'XYZ'); ps.push(gcyl(t, len, TR, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, M.STONE, 5, e.x, e.y, e.z)); ps.push(part(new THREE.IcosahedronGeometry(1, 0), TU, p1[0], p1[1] + 0.1, p1[2], 0, 0, 0, M.STONE, 0.55, 0.6, 0.55)); };
            limb([0, 0, 0], [0, 2.2, 0], 0.22); limb([0, 2, 0], [0.9, 3.4, 0.2], 0.16); limb([0, 2, 0], [-0.8, 3.6, -0.3], 0.16); limb([0.9, 3.3, 0.2], [1.5, 4.3, -0.3], 0.12); limb([-0.8, 3.5, -0.3], [-0.6, 4.6, 0.5], 0.12); limb([0, 2.1, 0], [0.1, 3.9, -0.8], 0.14);
            const g = merge(ps); for (const p of ps) p.dispose();
            const im = new THREE.InstancedMesh(g, landmarkMaterial(), D.joshua.length); im.castShadow = true;
            D.joshua.forEach((t, i) => { _q.setFromAxisAngle(_s.set(0, 1, 0), t.r); im.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s, t.s))); });
            im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); this.group.add(im);
        }
        // scrub: low grey-green bushes, another instanced mesh
        if (D.scrub && D.scrub.length) {
            const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x7a7e58 }), D.scrub.length);
            D.scrub.forEach((t, i) => { im.setMatrixAt(i, _m.compose(_p.set(t.x, t.y + 0.2, t.z), _q.identity(), _s.set(t.s, t.s * 0.6, t.s))); });
            im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); this.group.add(im);
        }
        // the mountains: two jagged ridges all the way round, beyond the edge of the world, bare rock in the haze
        const W = D.world, cx = (W.x0 + W.x1) / 2, cz = (W.z0 + W.z1) / 2, rx = (W.x1 - W.x0) / 2, rz = (W.z1 - W.z0) / 2;
        const ridge = (out, hMax, col0, col1, seed) => {
            const n = 220, pos = [], col = [], c0 = new THREE.Color(col0), c1 = new THREE.Color(col1);
            const pt = (i) => {
                const a = i / n * TAU, u = Math.cos(a), v = Math.sin(a), sq = 1 / Math.pow(Math.pow(Math.abs(u), 6) + Math.pow(Math.abs(v), 6), 1 / 6);
                const h = hMax * (0.38 + 0.3 * Math.sin(a * 5 + seed) * Math.sin(a * 2.3 + seed * 2) + 0.2 * Math.sin(a * 13 + seed * 3) + 0.24 * hsh(i, seed) + 0.22 * Math.abs(Math.sin(a * 31 + seed)));
                return [cx + u * sq * (rx + out), Math.max(hMax * 0.16, h), cz + v * sq * (rz + out)];
            };
            for (let i = 0; i < n; i++) {
                const a = pt(i), b = pt(i + 1), base = D.y - 30;
                pos.push(a[0], base, a[2], b[0], base, b[2], b[0], D.y + b[1], b[2], a[0], base, a[2], b[0], D.y + b[1], b[2], a[0], D.y + a[1], a[2]);
                const sh = 0.82 + 0.18 * hsh(i, seed + 5);
                for (const top of [0, 0, 1, 0, 1, 1]) { const c = top ? c1 : c0; col.push(c.r * sh, c.g * sh, c.b * sh); }
            }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
            const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })); m.frustumCulled = false; m.renderOrder = -5;
            this.group.add(m); return m;
        };
        this.ridges = [ridge(900, 520, 0x8a6a58, 0xb08a70, 3), ridge(2600, 1150, 0x7a6a78, 0xa890a0, 11)];
        // beyond the edge of the world the desert floor goes on (four wide aprons of sand round the world's rectangle, a
        // little above the level the game keeps its sea at: no water is ever seen out there, from the ground or the air)
        {
            const far = 60000, y = D.y - 1.2, pos = [];
            const quad = (x0, z0, x1, z1) => pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
            quad(W.x0 - far, W.z0 - far, W.x1 + far, W.z0 + 30); quad(W.x0 - far, W.z1 - 30, W.x1 + far, W.z1 + far); quad(W.x0 - far, W.z0, W.x0 + 30, W.z1); quad(W.x1 - 30, W.z0, W.x1 + far, W.z1);
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xbfa67a, fog: true })); m.frustumCulled = false; m.renderOrder = -6; this.group.add(m);
        }
    }

    // ---------------------------------------------------------------- every frame
    update(dt) {
        const w = this.world, night = w.sky ? w.sky.night : 0;
        this.time += dt; this.frame++;
        for (const f of this.anims) f(dt, this.time);
        landmarkMaterial().userData.uNight.value = night;
        // the moving pictures: one of the screens' meshes is repainted each fourth frame
        if (this.screens.length && this.frame % 4 === 0) {
            const S = this.screens[(this.frame >> 2) % this.screens.length], t = this.time, lum = 0.5 + 0.5 * night;
            const base = Math.floor((t + S.phase * 7) / S.period);
            for (let i = 0; i < S.n; i++) {
                const [u, v] = S.uv(i), show = (base + (S.showOf ? S.showOf(i) : 0)) % 5;
                picture(show, u, v, t, _c);
                S.col[i * 3] = _c.r * lum; S.col[i * 3 + 1] = _c.g * lum; S.col[i * 3 + 2] = _c.b * lum;
            }
            S.geo.attributes.color.needsUpdate = true;
        }
        // lettered boards: painted by day, glowing at night
        if (this.frame % 30 === 1 || this._night === undefined) {
            this._night = night;
            for (const m of BOARDS) { const b = m.userData.board, k = b.day + (b.night - b.day) * night; m.color.setRGB(k, k, k); }
        }
        // the beam and the searchlights
        for (const b of this.beams) { b.material.opacity = b.userData.nightBeam * night; b.visible = night > 0.05; }
        if (this.sweeps) {
            this.lightMat.opacity = 0.07 * night;
            const on = night > 0.3;
            for (const s of this.sweeps) { s.m.visible = on; if (on) { s.m.rotation.z = 0.45 * Math.sin(this.time * 0.23 + s.k * 1.7); s.m.rotation.x = 0.45 * Math.cos(this.time * 0.19 + s.k * 2.3); } }
        }
        if (this.fountain) this.fountain.mat.opacity = 0.55 + 0.3 * night;
    }
}
