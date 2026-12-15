// Round 30 (nature, the owner's "more jam-packed with detail"): the painted and posted detail of a street, near the
// camera, in the Light and Full editions (not made in the Mini edition: world/city.js).
//
//   markings   lane arrows before each junction (a left-turn arrow in an avenue's inner lane, straight-or-right in
//              its outer one, straight in a single lane), bicycle symbols along some streets' kerb side, BUS ONLY
//              in the outer lane of some avenues, a white diamond, and clusters of fallen leaves under street trees.
//              Drawn from one atlas made here (original artwork), worn like the rest of the paint.
//   signs      a street-name sign on a post at many junctions (two blades, one along each street, the names the
//              map and the satnav use), and speed-limit signs at the start of most city blocks (mph from the
//              road class's limit). The names are drawn into a texture as they come into view.
//   cones      now and then a short line of traffic cones along the kerb (roadworks), never where a car is parked
//
// Placing: by rule per chunk (the same listeners as world/decals.js and world/nature.js), a fixed seed per chunk.
// Drawing: one instanced mesh each for the markings, the posts, the name blades, the speed panels and the cones (five
// draws at most), refilled when the camera has moved 4 m, only within the ring by quality. The posts and cones are
// breakable props (city.colliders, game.onProp, game/debris.js): a cone is knocked flying, a post stops a slow car
// and falls over when hit faster; the record comes back when its loose copy is cleared away.

import * as THREE from 'three';
import { ROAD_BY_ID, ROAD, DISTRICTS, HIGHWAYS } from './plan.js';
import { Rng, hash2 } from '../core/rng.js';
import { streetName } from '../data/miami.js';

// rings by quality, metres: [markings and cones, signs]
const RINGS = { verylow: [0, 0], low: [60, 110], medium: [80, 150], high: [95, 180], ultra: [110, 210] };
const M_CELL = { straight: 0, left: 1, sright: 2, bike: 3, bus: 4, only: 5, diamond: 6, leaves: 7 };
const UPY = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

// ------------------------------------------------------------------ the artwork (original, drawn at load)
function markingAtlas() {
    const S = 256, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2;
    const x = c.getContext('2d'), rng = new Rng(3131);
    const at = (i, fn) => { x.save(); x.translate((i % 4) * S, Math.floor(i / 4) * S); fn(); x.restore(); };
    x.fillStyle = '#fff'; x.strokeStyle = '#fff';
    // an arrow pointing up the cell (the cell's top is "ahead"); bend: 0 straight, -1 left, +1 also right
    const arrow = (bend) => {
        x.fillStyle = '#fff';
        x.fillRect(S * 0.45, S * 0.35, S * 0.1, S * 0.6);
        if (bend === 0 || bend === 1) { x.beginPath(); x.moveTo(S * 0.5, S * 0.04); x.lineTo(S * 0.66, S * 0.38); x.lineTo(S * 0.34, S * 0.38); x.closePath(); x.fill(); }
        if (bend !== 0) {
            const d = bend;
            x.beginPath(); x.moveTo(S * 0.5, S * 0.62); x.quadraticCurveTo(S * 0.5, S * 0.42, S * (0.5 + 0.2 * d), S * 0.42); x.lineWidth = S * 0.1; x.stroke();
            x.beginPath(); x.moveTo(S * (0.5 + 0.38 * d), S * 0.42); x.lineTo(S * (0.5 + 0.2 * d), S * 0.28); x.lineTo(S * (0.5 + 0.2 * d), S * 0.56); x.closePath(); x.fill();
        }
    };
    at(0, () => arrow(0)); at(1, () => arrow(-1)); at(2, () => arrow(1));
    at(3, () => {      // a rider on a bicycle, seen from above as painted: two wheels and a frame
        x.lineWidth = S * 0.035;
        for (const cy of [0.28, 0.72]) { x.beginPath(); x.ellipse(S * 0.5, S * cy, S * 0.09, S * 0.16, 0, 0, Math.PI * 2); x.stroke(); }
        x.beginPath(); x.moveTo(S * 0.5, S * 0.3); x.lineTo(S * 0.5, S * 0.7); x.moveTo(S * 0.38, S * 0.4); x.lineTo(S * 0.62, S * 0.4); x.stroke();
        x.beginPath(); x.arc(S * 0.5, S * 0.5, S * 0.06, 0, Math.PI * 2); x.fill();
    });
    const word = (i, t) => at(i, () => { x.font = `bold ${S * 0.62}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(S / 2, S / 2); x.scale(0.7, 1.35); x.fillText(t, 0, 0); x.restore(); });
    word(4, 'BUS'); word(5, 'ONLY');
    at(6, () => { x.lineWidth = S * 0.06; x.beginPath(); x.moveTo(S * 0.5, S * 0.05); x.lineTo(S * 0.75, S * 0.5); x.lineTo(S * 0.5, S * 0.95); x.lineTo(S * 0.25, S * 0.5); x.closePath(); x.stroke(); });
    at(7, () => {      // fallen leaves: small brown, ochre and dull green ovals, thicker in the middle
        for (let i = 0; i < 140; i++) {
            const a = rng.next() * Math.PI * 2, r = Math.sqrt(rng.next()) * S * 0.46;
            x.fillStyle = ['#7a5222', '#9a6a26', '#b98a34', '#6b4a1c', '#7d7a36', '#5a3d18'][rng.int(0, 5)];
            x.save(); x.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); x.rotate(rng.next() * Math.PI);
            x.beginPath(); x.ellipse(0, 0, S * 0.03, S * 0.016, 0, 0, Math.PI * 2); x.fill(); x.restore();
        }
    });
    // worn paint: holes knocked out of everything but the leaves (alpha only)
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) {
        const px = rng.next() * S * 3 + (rng.next() < 0.75 ? 0 : S), py = rng.next() * S * 2;
        if (px > S * 3 && py > S) continue;
        x.fillStyle = `rgba(0,0,0,${0.25 + rng.next() * 0.6})`; x.beginPath(); x.arc(px, py, 1 + rng.next() * 4, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}
function speedAtlas() {
    const c = document.createElement('canvas'); c.width = 128 * 6; c.height = 160;
    const x = c.getContext('2d');
    [15, 25, 30, 35, 45, 55].forEach((v, i) => {
        x.save(); x.translate(i * 128, 0);
        x.fillStyle = '#f4f4f0'; x.fillRect(4, 4, 120, 152); x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(10, 10, 108, 140);
        x.fillStyle = '#111'; x.textAlign = 'center'; x.font = 'bold 21px sans-serif'; x.fillText('SPEED', 64, 40); x.fillText('LIMIT', 64, 64);
        x.font = 'bold 68px sans-serif'; x.fillText(String(v), 64, 132); x.restore();
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}
const SPEEDS = [15, 25, 30, 35, 45, 55];
const mphCell = (ms) => { const mph = ms * 2.237; let b = 0; for (let i = 0; i < SPEEDS.length; i++) if (Math.abs(SPEEDS[i] - mph) < Math.abs(SPEEDS[b] - mph)) b = i; return b; };

// a material whose map is a horizontal or grid atlas: each instance picks its cell with aCell (x, y offset; z, w size)
function atlasMaterial(tex, opts) {
    const m = new THREE.MeshStandardMaterial({ map: tex, ...opts });
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCell.xy + vMapUv * aCell.zw;');
    };
    m.customProgramCacheKey = () => 'nh-street-atlas';
    return m;
}
function instanced(name, geo, mat, cap, withCell) {
    if (withCell) geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.name = name; m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
}

export class StreetDetail {
    constructor(city, plan, scene) {
        this.city = city; this.plan = plan;
        this.chunks = new Map();
        // the markings: flat quads 1 x 1 (scaled), lying on the road, drawn over it
        const mg = new THREE.PlaneGeometry(1, 1); mg.rotateX(-Math.PI / 2); mg.rotateY(Math.PI);      // (the cell's top is ahead: +z after the turn)
        this.markMat = atlasMaterial(markingAtlas(), { transparent: true, depthWrite: false, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, color: 0xe8e8e2 });
        this.marks = instanced('street markings', mg, this.markMat, 700, true);
        this.marks.renderOrder = 3;
        // the posts: a grey pole 2.9 m (with a cap), the name blades on top, the speed panel on its own post
        const pole = poleGeoShared();
        this.posts = instanced('street sign posts', pole, new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.5, metalness: 0.6 }), 300, false);
        this.posts.castShadow = true;
        const blade = backFace(new THREE.BoxGeometry(1.05, 0.2, 0.02), true);
        // (both faces carry the name: the box's front and back faces read the cell; its edges are a sliver of the cell)
        this.nameCanvas = document.createElement('canvas'); this.nameCanvas.width = 1024; this.nameCanvas.height = 1024;
        this.nameTex = new THREE.CanvasTexture(this.nameCanvas); this.nameTex.colorSpace = THREE.SRGBColorSpace; this.nameTex.anisotropy = 4;
        this.nameSlots = new Map(); this.nameNext = 0;
        this.blades = instanced('street name blades', blade, atlasMaterial(this.nameTex, { roughness: 0.45, metalness: 0.1 }), 400, true);
        const panel = backFace(new THREE.BoxGeometry(0.6, 0.75, 0.02), false);
        this.panels = instanced('speed signs', panel, atlasMaterial(speedAtlas(), { roughness: 0.45, metalness: 0.1 }), 200, true);
        // cones: a cone on a square foot, orange with a white band (vertex colours)
        this.cones = instanced('traffic cones', coneGeoShared(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }), 240, false);
        this.cones.castShadow = true;
        scene.add(this.marks, this.posts, this.blades, this.panels, this.cones);
        this.last = new THREE.Vector3(1e9, 0, 1e9); this.dirty = true; this.drawn = {};
        this.field = { mesh: null, hide: () => { this.dirty = true; }, show: () => { this.dirty = true; } };
        this.listener = { add: (ch) => this.addChunk(ch), remove: (ch) => this.removeChunk(ch) };
        if (city && city.listeners) city.listeners.push(this.listener);
        if (city && city.live) for (const ch of city.live.values()) this.addChunk(ch);
    }

    // A post or a cone as a prop record for the game's prop-break path (game.onProp, game/debris.js): its place, its
    // shape for the loose copy (geoFn), its material, its physics, and a "field" whose hide and show only ask for a
    // refill (the instanced meshes are refilled from the records, which skip a broken one). The record is the array the
    // meshes read too ([x, y, z, turn]).
    prop(kind, x, y, z, rot) {
        const a = [x, y, z, rot];
        return Object.assign(a, { x, y, z, rot, type: kind, geoFn: kind === 'cone' ? coneGeoShared : poleGeoShared, mat: kind === 'cone' ? this.cones.material : this.posts.material, phys: PHYS[kind], field: this.field, index: 0, broken: false, col: null });
    }

    nameOf(e) {
        if (e.miami) return e.name || '';
        try { return streetName(this.plan, e, DISTRICTS, HIGHWAYS, ROAD) || ''; } catch (err) { return ''; }
    }
    // the atlas cell of a name (4 columns x 32 rows of 256 x 32 px), drawn the first time it is asked for; when the
    // 128 cells are used up, the oldest are drawn over
    nameCell(name) {
        let k = this.nameSlots.get(name);
        if (k === undefined) {
            k = this.nameNext++ % 128;
            for (const [n, v] of this.nameSlots) if (v === k) { this.nameSlots.delete(n); break; }
            this.nameSlots.set(name, k);
            const x = this.nameCanvas.getContext('2d'), cx = (k % 4) * 256, cy = Math.floor(k / 4) * 32;
            x.fillStyle = '#1d6b3a'; x.fillRect(cx, cy, 256, 32);
            x.strokeStyle = '#f2f2ea'; x.lineWidth = 2; x.strokeRect(cx + 3, cy + 3, 250, 26);
            x.fillStyle = '#f6f6ee'; x.textAlign = 'center'; x.textBaseline = 'middle';
            let fs = 20; x.font = `bold ${fs}px sans-serif`;
            while (x.measureText(name).width > 236 && fs > 10) { fs--; x.font = `bold ${fs}px sans-serif`; }
            x.fillText(name, cx + 128, cy + 17);
            this.nameTex.needsUpdate = true;
        }
        // (the canvas's top row is the texture's v = 1)
        return [(k % 4) / 4, 1 - (Math.floor(k / 4) + 1) / 32, 0.25, 1 / 32];
    }

    // ------------------------------------------------------------ placing, per chunk
    addChunk(ch) {
        if (!ch || this.chunks.has(ch.key)) return;
        const plan = this.plan;
        const rng = new Rng((31313 + (typeof ch.key === 'number' ? ch.key * 613 : String(ch.key).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 11))) >>> 0);
        const rec = { mark: [], post: [], blade: [], panel: [], cone: [] };
        const parked = ch.parked || [];
        const carNear = (x, z, r) => { for (const p of parked) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true; return false; };
        // a marking: x, y, z, yaw, width, length, cell
        const mark = (x, y, z, yaw, w, l, cell) => rec.mark.push([x, y, z, yaw, w, l, cell]);
        const KO = plan.keepOff || null;
        for (const e of ch.edges || []) {
            const cls = ROAD_BY_ID[e.cls];
            if (!cls || !(e.len > 20) || e.bridge || e.fw || e.tube || e.cls === ROAD.DIRT.id) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, rx = -dz, rz = dx, half = cls.width / 2, yaw = Math.atan2(dx, dz);
            const at = (s, o, lift = 0.04) => { const t = Math.max(0, Math.min(1, s / e.len)); return [A.x + dx * s + rx * o, plan.edgeHeight(e, t) + lift, A.z + dz * s + rz * o]; };
            const city = cls.walk > 0;
            const lanes = cls.lanes, lw = cls.laneW;
            // lane arrows before each end (traffic keeps right: a->b on the +r side), only into a real junction
            const jB = B.edges && B.edges.length >= 3, jA = A.edges && A.edges.length >= 3;
            if (city && e.len > 40) for (const [toB, j] of [[true, jB], [false, jA]]) {
                if (!j) continue;
                const s = toB ? e.len - 14 : 14, sg = toB ? 1 : -1, ay = toB ? yaw : yaw + Math.PI;
                for (let k = 0; k < lanes; k++) {
                    const o = sg * (k + 0.5) * lw;
                    const cell = lanes > 1 ? (k === 0 ? M_CELL.left : M_CELL.sright) : M_CELL.straight;
                    const [x, y, z] = at(s, o); mark(x, y, z, ay, 1.25, 4.2, cell);
                    if (e.len > 70) { const [x2, y2, z2] = at(s - sg * 22, o); mark(x2, y2, z2, ay, 1.25, 4.2, cell); }
                }
            }
            // bicycle symbols on the kerb side of some streets, both ways
            if (city && cls.park > 0 && hash2(e.id | 0, 7, 3131) < 0.3) for (const sg of [1, -1]) for (let s = 18 + rng.float(0, 8); s < e.len - 18; s += 32) {
                const [x, y, z] = at(s, sg * (lanes * lw + 0.95)); mark(x, y, z, sg > 0 ? yaw : yaw + Math.PI, 1.0, 1.9, M_CELL.bike);
            }
            // BUS ONLY in the outer lane of some avenues
            if (e.cls === ROAD.AVENUE.id && hash2(e.id | 0, 8, 3132) < 0.25) for (const sg of [1, -1]) for (let s = 25; s < e.len - 30; s += 60) {
                const o = sg * (lanes - 0.5) * lw, ay = sg > 0 ? yaw : yaw + Math.PI;
                const p1 = at(s, o), p2 = at(s + sg * 3.4, o);
                mark(p1[0], p1[1], p1[2], ay, 2.4, 2.2, M_CELL.bus); mark(p2[0], p2[1], p2[2], ay, 2.4, 2.2, M_CELL.only);      // (read nearest first)
            }
            // a diamond (a reserved lane) now and then on a rural road's shoulder: no; on a highway's inner lane
            if (e.cls === ROAD.HIGHWAY.id && hash2(e.id | 0, 9, 3133) < 0.4) for (const sg of [1, -1]) { const [x, y, z] = at(e.len / 2, sg * 0.5 * lw); mark(x, y, z, sg > 0 ? yaw : yaw + Math.PI, 1.1, 4.5, M_CELL.diamond); }
            // speed limits at the start of most city blocks, facing the traffic that enters
            if (city && e.len > 45 && hash2(e.id | 0, 10, 3134) < 0.45) for (const sg of [1, -1]) {
                const s = sg > 0 ? 9 : e.len - 9, o = sg * (half + 0.55);
                const [x, y, z] = at(s, o, 0.15);
                if (KO && KO.test(x, z, y - 0.15, 0.1, 'road')) continue;      // (round 31: not on a junction's square)
                const post = this.prop('post', x, y, z, 0); rec.post.push(post);
                rec.panel.push([x, y + 2.35, z, (sg > 0 ? yaw : yaw + Math.PI) + Math.PI, mphCell(cls.limit), post]);
            }
            // roadworks: a line of cones along the kerb, now and then, not where a car is parked
            if (city && hash2(e.id | 0, 11, 3135) < 0.06) {
                const sg = rng.sign(), s0 = rng.float(10, Math.max(11, e.len - 25)), o = sg * (half - 0.6);
                const [x0, , z0] = at(s0 + 5, o);
                if (!carNear(x0, z0, 7)) for (let k = 0; k < 5; k++) { const [x, y, z] = at(s0 + k * 2.6, o - sg * (k === 0 || k === 4 ? 0 : 0.35), 0.03); rec.cone.push(this.prop('cone', x, y, z, rng.float(0, 6.28))); }
            }
        }
        // street-name signs at most junctions: one corner, a blade along each of the two streets
        for (const n of ch.nodes || []) {
            if (!n || !(n.edges && n.edges.length >= 3) || hash2(Math.round(n.x), Math.round(n.z), 3136) > 0.65) continue;
            const E = n.edges.map((id) => (typeof id === 'number' ? plan.edges[id] : id)).filter(Boolean);
            const c0 = ROAD_BY_ID[E[0].cls];
            if (!E.every((e) => ROAD_BY_ID[e.cls] && ROAD_BY_ID[e.cls].walk > 0)) continue;
            // the two directions: the first street's, and the first that is across it
            const dirOf = (e) => { const P = plan.nodes[e.a === n.id ? e.b : e.a]; const L = Math.hypot(P.x - n.x, P.z - n.z) || 1; return [(P.x - n.x) / L, (P.z - n.z) / L]; };
            const d0 = dirOf(E[0]); const e1 = E.find((e) => { const d = dirOf(e); return Math.abs(d[0] * d0[0] + d[1] * d0[1]) < 0.5; });
            if (!e1) continue;
            const d1 = dirOf(e1), hw = Math.max(...E.map((e) => ROAD_BY_ID[e.cls].width / 2)) + 0.5;
            const cx = n.x + (d0[0] + d1[0]) * hw, cz = n.z + (d0[1] + d1[1]) * hw;
            const y = (n.y ?? plan.heightAt(cx, cz)) + 0.18;
            const name0 = this.nameOf(E[0]), name1 = this.nameOf(e1);
            if (!name0 && !name1) continue;
            if (KO && KO.test(cx, cz, y - 0.18, 0.1, 'road')) continue;      // (round 31: never in a roadway)
            const post = this.prop('post', cx, y, cz, 0); rec.post.push(post);
            if (name0) rec.blade.push([cx, y + 2.98, cz, Math.atan2(d0[0], d0[1]) + Math.PI / 2, name0, post]);
            if (name1 && name1 !== name0) rec.blade.push([cx, y + 2.76, cz, Math.atan2(d1[0], d1[1]) + Math.PI / 2, name1, post]);
            void c0;
        }
        // leaves fallen under the street trees and the park's (not in a desert)
        for (const t of ch.trees || []) {
            if (t.type === 4 || t.type === 2 || t.type === 7 || t.y < 0.4 || rng.next() > 0.55) continue;      // (not under cactus and palms)
            const m = rng.int(1, 3);
            for (let k = 0; k < m; k++) { const a = rng.float(0, 6.28), r = rng.float(0.3, 2.4); mark(t.x + Math.cos(a) * r, plan.heightAt(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r) + 0.05, t.z + Math.sin(a) * r, rng.float(0, 6.28), rng.float(1.2, 2.4), rng.float(1.2, 2.4), M_CELL.leaves); }
        }
        // colliders: breakable, as the city's props are (world/city.js): a car below the break speed is stopped, above
        // it game.onProp hides the record and game/debris.js sends a loose copy tumbling (a cone flies, a post falls);
        // the debris puts the record back when it is cleared away. Removed again with the chunk.
        const cols = [], C = this.city && this.city.colliders;
        if (C) for (const p of rec.post.concat(rec.cone)) { p.col = C.addCircle(p.x, p.z, p.phys.r, p.y, p.y + p.phys.h, { breakable: true, prop: p, phys: p.phys }); cols.push(p.col); }
        const x0 = ch.x0, z0 = ch.z0;
        this.chunks.set(ch.key, { cx: ch.cx ?? (x0 + 100), cz: ch.cz ?? (z0 + 100), rad: ch.rad || 150, rec, cols });
        this.dirty = true;
    }
    removeChunk(ch) {
        const c = ch && this.chunks.get(ch.key);
        if (!c) return;
        if (c.cols && c.cols.length && this.city && this.city.colliders) this.city.colliders.removeList(c.cols);
        this.chunks.delete(ch.key); this.dirty = true;
    }

    // ------------------------------------------------------------ every frame
    update(cam) {
        const q = (this.city && this.city.quality) || {}, R = RINGS[q.name] || RINGS.medium;
        const dx = cam.x - this.last.x, dz = cam.z - this.last.z;
        if (!this.dirty && dx * dx + dz * dz < 16 && this.ringKey === R) return;
        this.last.copy(cam); this.dirty = false; this.ringKey = R;
        const fill = (mesh, kind, ring, write) => {
            const R2 = ring * ring, cap = mesh.instanceMatrix.count;
            let n = 0;
            if (ring > 0) for (const c of this.chunks.values()) {
                if ((c.cx - cam.x) ** 2 + (c.cz - cam.z) ** 2 > (ring + c.rad) ** 2) continue;
                for (const it of c.rec[kind]) {
                    if (n >= cap) break;
                    if (it.broken || (it[5] && it[5].broken)) continue;
                    if ((it[0] - cam.x) ** 2 + (it[2] - cam.z) ** 2 > R2) continue;
                    write(n, it); n++;
                }
            }
            mesh.count = n; mesh.visible = n > 0; this.drawn[kind] = n;
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.geometry.attributes.aCell) mesh.geometry.attributes.aCell.needsUpdate = true;
        };
        const mat = (mesh, n, x, y, z, yaw, sx = 1, sy = 1, sz = 1) => {
            const A = mesh.instanceMatrix.array, o = n * 16, co = Math.cos(yaw), si = Math.sin(yaw);
            A[o] = co * sx; A[o + 1] = 0; A[o + 2] = -si * sx; A[o + 3] = 0;
            A[o + 4] = 0; A[o + 5] = sy; A[o + 6] = 0; A[o + 7] = 0;
            A[o + 8] = si * sz; A[o + 9] = 0; A[o + 10] = co * sz; A[o + 11] = 0;
            A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1;
        };
        const cell = (mesh, n, a, b, w, h) => { const C = mesh.geometry.attributes.aCell.array; C[n * 4] = a; C[n * 4 + 1] = b; C[n * 4 + 2] = w; C[n * 4 + 3] = h; };
        fill(this.marks, 'mark', R[0], (n, it) => { mat(this.marks, n, it[0], it[1], it[2], it[3], it[4], 1, it[5]); cell(this.marks, n, (it[6] % 4) / 4, it[6] < 4 ? 0.5 : 0, 0.25, 0.5); });
        fill(this.posts, 'post', R[1], (n, it) => mat(this.posts, n, it[0], it[1], it[2], 0));      // (fill skips a broken record)
        fill(this.blades, 'blade', R[1], (n, it) => { mat(this.blades, n, it[0], it[1], it[2], it[3]); const c = this.nameCell(it[4]); cell(this.blades, n, c[0], c[1], c[2], c[3]); });
        fill(this.panels, 'panel', R[1], (n, it) => { mat(this.panels, n, it[0], it[1], it[2], it[3]); cell(this.panels, n, it[4] / 6, 0, 1 / 6, 1); });
        fill(this.cones, 'cone', R[0], (n, it) => mat(this.cones, n, it[0], it[1], it[2], it[3]));
    }

    stats() { let placed = 0; for (const c of this.chunks.values()) for (const k in c.rec) placed += c.rec[k].length; return { ...this.drawn, placed, chunks: this.chunks.size }; }
}

// the physics of a knocked post or cone (the same fields as world/props.js PROP_PHYS): a cone is light and flies off at
// any speed with little loss to the car; a post stops a slow car and gives way (falls over) above about 6 m/s head-on
// (vehicles/car.js breaks a prop when the speed into it is over 0.6 x breakSpeed or the car's speed over breakSpeed)
const PHYS = { cone: { r: 0.2, h: 0.7, breakSpeed: 0.2, mass: 3 }, post: { r: 0.08, h: 3, breakSpeed: 10, mass: 60 } };
// one geometry each, made once (game/debris.js caches the loose copies' geometry by these functions)
let _pole = null, _cone = null;
function poleGeoShared() { if (!_pole) { _pole = new THREE.CylinderGeometry(0.035, 0.04, 2.9, 6); _pole.translate(0, 1.45, 0); } return _pole; }
function coneGeoShared() { return _cone || (_cone = coneGeo()); }
// a traffic cone: an orange cone with a white band on a dark square foot, 0.7 m tall (non-indexed, vertex colours)
function coneGeo() {
    const parts = [];
    const add = (g, col) => { g = g.toNonIndexed(); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); parts.push(g); };
    const foot = new THREE.BoxGeometry(0.4, 0.04, 0.4); foot.translate(0, 0.02, 0); add(foot, [0.08, 0.08, 0.08]);
    const low = new THREE.CylinderGeometry(0.1, 0.16, 0.3, 10, 1, true); low.translate(0, 0.19, 0); add(low, [1.0, 0.32, 0.05]);
    const band = new THREE.CylinderGeometry(0.07, 0.1, 0.14, 10, 1, true); band.translate(0, 0.41, 0); add(band, [0.95, 0.95, 0.93]);
    const top = new THREE.CylinderGeometry(0.02, 0.07, 0.24, 10, 1); top.translate(0, 0.6, 0); add(top, [1.0, 0.32, 0.05]);
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) {
        const len = parts.reduce((a, p) => a + p.attributes[k].array.length, 0), arr = new Float32Array(len); let o = 0;
        for (const p of parts) { arr.set(p.attributes[k].array, o); o += p.attributes[k].array.length; }
        g.setAttribute(k, new THREE.BufferAttribute(arr, 3));
    }
    return g;
}

// a box's back face (-z): its picture mirrored so the name reads the right way round (mirror), or a blank corner of the
// cell (a sign's plain back); the four edges take a sliver of the cell's border
function backFace(g, mirror) {
    const uv = g.attributes.uv;
    for (let i = 20; i < 24; i++) { if (mirror) uv.setX(i, 1 - uv.getX(i)); else uv.setXY(i, 0.01, 0.01); }
    for (let i = 0; i < 16; i++) uv.setXY(i, 0.01, 0.5);
    return g;
}
