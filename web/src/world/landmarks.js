// The eight landmarks and the other special structures: Meridian Tower and its turning
// sign, the Old Quarter clock (it keeps the game's time), the big wheel and the roller
// coaster, the pier, the gantry cranes, the twin smokestacks, the hillside sign, the
// control tower and the drive-in screen, the fire lookout, the runway lights.

import * as THREE from 'three';
import { FAC } from './styles.js';
import { part, merge, box, cyl, hintedMaterial } from '../core/geom.js';
import { makeTextTexture, makeClockFace, makeBandTexture } from './textures.js';
import { RUNWAY } from './plan.js';
import { P as KP } from './kit/names.js';
import { KIT } from './kit/pieces.js';

const MET = [0, 0.4, 0.8, 0];
const _mm = new THREE.Matrix4(), _mq = new THREE.Quaternion(), _me = new THREE.Euler(), _mv = new THREE.Vector3(), _ms = new THREE.Vector3(1, 1, 1);
// Several geometries placed by (x, y, z, rx, ry, rz) as one, so that they are drawn with one call (position, normal, uv).
function mergePlaced(items) {
    const parts = items.map(([geo, x, y, z, rx = 0, ry = 0, rz = 0]) => {
        const g = (geo.index ? geo.toNonIndexed() : geo.clone());
        g.applyMatrix4(_mm.compose(_mv.set(x, y, z), _mq.setFromEuler(_me.set(rx, ry, rz)), _ms));
        return g;
    });
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of parts) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
        o += c;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
}
const PAINT = [0, 0.45, 0.2, 0];
const ROUGH = [0, 0.9, 0, 0];
const GLOW = [0, 0.3, 0, 1.2];

// Adds what can be drawn with the city's own instanced meshes (facade boxes, plain
// boxes, cylinders) and the platforms you can drive on. Call before City.build.
export function prepareLandmarks(C, plan) {
    C.platforms = C.platforms || [];
    const L = C.landmarks;
    const fbox = (x, z, w, d, y0, h, style, bury = 0.5) => C.boxes.push({ x, z, w, d, y0: y0 - bury, h: h + bury, bury, style, flags: 0, seed: Math.random(), tint: 1 });
    const pbox = (x, y, z, w, h, d, color) => C.plain.push({ x, y, z, w, h, d, color, rot: 0 });
    if (L.tower) {
        const t = L.tower, w = Math.min(t.w, 34);
        fbox(t.x, t.z, w + 6, w + 6, t.y, 13.8, FAC.CONCRETE, 3);
        C.boxes[C.boxes.length - 1].flags = 1;
        fbox(t.x, t.z, w, w, t.y + 13.8, 136, FAC.GLASS_BLUE);
        fbox(t.x, t.z, w * 0.78, w * 0.78, t.y + 149.8, 46, FAC.DARK_GOLD);
        fbox(t.x, t.z, w * 0.56, w * 0.56, t.y + 195.8, 24, FAC.GLASS_BLUE);
        pbox(t.x, t.y + 13.8, t.z, w + 7, 1.2, w + 7, 0x9aa0a8);
        pbox(t.x, t.y + 149.4, t.z, w + 1.4, 1.2, w + 1.4, 0xc0a060);
        pbox(t.x, t.y + 195.4, t.z, w * 0.78 + 1.2, 1.0, w * 0.78 + 1.2, 0xc0a060);
        pbox(t.x, t.y + 219.8, t.z, w * 0.56 + 1, 1.0, w * 0.56 + 1, 0xc0a060);
        C.cyl.push({ x: t.x, y: t.y + 220.8, z: t.z, r: 0.7, h: 15.2, color: 0xd8d8d8 });
        C.lights.push({ x: t.x, y: t.y + 236.3, z: t.z, kind: 'beacon' });
        C.cols.push({ t: 'box', x: t.x, z: t.z, hx: (w + 6) / 2, hz: (w + 6) / 2, y0: t.y - 3, y1: t.y + 236 });
        t.top = t.y + 220.8;
        t.signY = t.y + 207;
        t.wTop = w * 0.56;
        // the crown of fins round the mast, made in Blender (world/kit/: drawn at every distance, in the kit's mesh)
        if (C.kit) C.kit.push({ p: KP.towerCrown, x: t.x, y: t.top, z: t.z, yaw: 0, sx: t.wTop * 0.92, sy: 1, sz: t.wTop * 0.92, tint: null, w: 0, near: false, on: false, always: true });
    }
    if (L.clock) {
        const c = L.clock;
        fbox(c.x, c.z, 7, 7, c.y, 33, FAC.BRICK_BROWN, 2);
        fbox(c.x, c.z, 7.8, 7.8, c.y + 33, 7, FAC.CONCRETE);
        pbox(c.x, c.y + 32.6, c.z, 8.4, 0.6, 8.4, 0xd8d0c0);
        pbox(c.x, c.y + 40, c.z, 8.6, 0.6, 8.6, 0xd8d0c0);
        C.cyl.push({ x: c.x, y: c.y + 46.5, z: c.z, r: 0.15, h: 4, color: 0x8a7a40 });
        // the clock tower's top, made in Blender (world/kit/: drawn at every distance, in the kit's mesh)
        if (C.kit) C.kit.push({ p: KP.clockTop, x: c.x, y: c.y + 40.6, z: c.z, yaw: 0, sx: 1, sy: 1, sz: 1, tint: null, w: 0, near: false, on: false, always: true });
    }
    if (L.pier) {
        const p = L.pier;
        C.platforms.push({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z0, z1: p.z1, y0: p.y, y1: p.y });
        C.platforms.push({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z0 - 22, z1: p.z0, y0: Math.max(0.5, plan.heightAt(p.x, p.z0 - 22)) + 0.05, y1: p.y, ramp: true });
        for (let z = p.z0 + 4; z < p.z1; z += 10) for (const s of [-1, 1]) C.cyl.push({ x: p.x + s * (p.w / 2 - 0.6), y: -8, z, r: 0.35, h: p.y + 8 - 0.3, color: 0x5a4a3a });
        for (const s of [-1, 1]) {
            pbox(p.x + s * (p.w / 2 - 0.1), p.y, (p.z0 + p.z1) / 2, 0.15, 1.1, p.z1 - p.z0, 0xe8e2d4);
            C.cols.push({ t: 'box', x: p.x + s * (p.w / 2 + 0.1), z: (p.z0 + p.z1) / 2, hx: 0.3, hz: (p.z1 - p.z0) / 2, y0: p.y - 1, y1: p.y + 1.2 });
        }
        pbox(p.x, p.y, p.z1 - 0.1, p.w, 1.1, 0.15, 0xe8e2d4);
        // near the player: a balustrade of posts and rails in place of the two solid rails (world/kit/; one unit for the whole pier)
        if (C.kit) {
            const grp = { x: p.x, z: (p.z0 + p.z1) / 2, rad: (p.z1 - p.z0) / 2 + 4 };
            const n = C.plain.length;
            const hide = [C.plain[n - 3], C.plain[n - 2]].filter((it) => it && it.h === 1.1 && it.w === 0.15);
            for (const s of [-1, 1]) for (let z = p.z0; z < p.z1 - 0.5; z += 10) {
                const len = Math.min(10, p.z1 - z);
                C.kit.push({ p: KP.pierRail, x: p.x + s * (p.w / 2 - 0.1), y: p.y, z: z + len / 2, yaw: Math.PI / 2, sx: len, sy: 1.08, sz: 1, tint: null, w: 0, near: false, on: false, group: grp, hide: z === p.z0 && s === -1 ? hide : null });
            }
        }
        C.cols.push({ t: 'box', x: p.x, z: p.z1 + 0.2, hx: p.w / 2, hz: 0.3, y0: p.y - 1, y1: p.y + 1.2 });
        // a cafe at the end
        fbox(p.x, p.z1 - 10, 9, 8, p.y, 4.6, FAC.SHOP2);
        C.boxes[C.boxes.length - 1].flags = 1;
        C.cols.push({ t: 'box', x: p.x, z: p.z1 - 10, hx: 4.5, hz: 4, y0: p.y, y1: p.y + 4.6 });
        for (let z = p.z0 + 15; z < p.z1 - 15; z += 25) {
            for (const s of [-1, 1]) {
                C.props.push({ type: 0, x: p.x + s * (p.w / 2 - 0.5), z, y: p.y, rot: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
                C.lights.push({ x: p.x + s * (p.w / 2 - 2.5), y: p.y + 7.4, z, kind: 'lamp', gy: p.y });
            }
        }
    }
    for (const c of C.cranes) C.lights.push({ x: c.x, y: c.y + 48, z: c.z + 55, kind: 'beacon' });
    if (L.stacks) for (const dx of [-9, 9]) C.lights.push({ x: L.stacks.x + dx, y: L.stacks.y + 91.5, z: L.stacks.z, kind: 'beacon' });
    if (L.control) C.lights.push({ x: L.control.x, y: L.control.y + 40.5, z: L.control.z, kind: 'beacon' });
    if (L.runway) {
        const r = RUNWAY, y = L.runway.y + 0.3;
        for (let x = r.x0; x <= r.x1; x += 30) for (const s of [-1, 1]) C.lights.push({ x, y, z: r.z + s * (r.w / 2 + 1), kind: 'runway' });
    }
}

export class Landmarks {
    constructor(scene, C, plan) {
        this.scene = scene;
        this.C = C;
        this.group = new THREE.Group();
        scene.add(this.group);
        this.mat = hintedMaterial();
        this.anim = [];
        const L = C.landmarks;
        if (L.tower) this.tower(L.tower);
        if (L.clock) this.clock(L.clock);
        if (L.wheel) this.wheel(L.wheel);
        if (L.coaster) this.coaster(L.coaster, plan);
        for (const c of C.cranes) this.crane(c);
        if (L.stacks) this.stacks(L.stacks);
        if (L.sign) this.hillSign(L.sign, plan);
        if (L.control) this.control(L.control);
        if (L.screen) this.screen(L.screen);
        if (L.lookout) this.lookout(L.lookout);
        this.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    }

    add(geo, mat = this.mat) {
        const m = new THREE.Mesh(geo, mat);
        this.group.add(m);
        return m;
    }

    tower(t) {
        // the turning sign: four faces lettered PORT MERIDIAN
        const tex = makeTextTexture('PORT MERIDIAN', { w: 1024, h: 160, color: '#ffc837', bg: '#051a53', stroke: '#00abeb', strokeW: 6 });
        const signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.4 });
        this.signMat = signMat;
        const w = t.wTop + 3;
        const g = new THREE.Group();
        // (the four faces as one mesh: one draw call, not four)
        const face = new THREE.PlaneGeometry(w, w * 0.16);
        g.add(new THREE.Mesh(mergePlaced([0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2; return [face, Math.sin(a) * (w / 2 + 0.05), 0, Math.cos(a) * (w / 2 + 0.05), 0, a, 0]; })), signMat));
        face.dispose();
        const core = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.16, w), new THREE.MeshStandardMaterial({ color: 0x051a53 }));
        g.add(core);
        g.position.set(t.x, t.signY, t.z);
        this.group.add(g);
        this.anim.push((dt, time) => { g.rotation.y = time * 0.15; });
    }

    clock(c) {
        const face = makeClockFace(256);
        const fm = new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.6 });
        this.clockMat = fm;
        // the four faces as one mesh, and the eight hands as one mesh made again when the time on them changes (two draw
        // calls where there were twelve)
        const disc = new THREE.CircleGeometry(2.6, 32);
        this.group.add(new THREE.Mesh(mergePlaced([0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2; return [disc, c.x + Math.sin(a) * 3.95, c.y + 36.5, c.z + Math.cos(a) * 3.95, 0, a, 0]; })), fm));
        disc.dispose();
        const hourG = new THREE.BoxGeometry(0.18, 1.4, 0.06).translate(0, 0.5, 0), minG = new THREE.BoxGeometry(0.12, 2.2, 0.06).translate(0, 0.9, 0);
        const handsMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.5, roughness: 0.4 }));
        this.group.add(handsMesh);
        this.clockHands = { mesh: handsMesh, hourG, minG, c, key: -1 };
        // the top: with the building kit there, a balustrade, a lantern of arches with its bell, a copper roof and a finial, drawn in
        // the kit's own mesh with Meridian Tower's crown (prepareLandmarks adds them, world/kit/); without it, a pyramid roof
        if (KIT.pieces) return;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 6.5, 4, 1), new THREE.MeshStandardMaterial({ color: 0x3f5a52, roughness: 0.5, metalness: 0.4 }));
        roof.rotation.y = Math.PI / 4;
        roof.position.set(c.x, c.y + 40.6 + 3.25, c.z);
        this.group.add(roof);
    }

    setClock(hour) {
        const H = this.clockHands;
        if (!H) return;
        const h = hour % 12, m = (hour * 60) % 60;
        const key = Math.floor(hour * 60);         // (made again once a game minute)
        if (key === H.key) return;
        H.key = key;
        const items = [];
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2, fx = Math.sin(a), fz = Math.cos(a);
            // (a hand turned about the face's normal: the rotation z of the hand, then the face's turn about y)
            items.push([H.hourG, H.c.x + fx * 4.02, H.c.y + 36.5, H.c.z + fz * 4.02, 0, a, -(h / 12) * Math.PI * 2]);
            items.push([H.minG, H.c.x + fx * 4.02, H.c.y + 36.5, H.c.z + fz * 4.02, 0, a, -(m / 60) * Math.PI * 2]);
        }
        const old = H.mesh.geometry;
        H.mesh.geometry = mergePlaced(items);
        old.dispose();
    }

    wheel(wl) {
        const R = 26, hubY = wl.y + R + 6;
        const g = new THREE.Group();
        g.position.set(wl.x, hubY, wl.z);
        this.group.add(g);
        const rim = new THREE.Group();
        g.add(rim);
        const steel = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.35, metalness: 0.6 });
        // the two rims, the two inner rings and the hub as one mesh (one draw call, not five)
        const torO = new THREE.TorusGeometry(R, 0.35, 8, 96), torI = new THREE.TorusGeometry(R * 0.55, 0.22, 6, 64), hub = new THREE.CylinderGeometry(1.4, 1.4, 4.4, 16);
        rim.add(new THREE.Mesh(mergePlaced([[torO, 0, 0, -1.6], [torI, 0, 0, -1.6], [torO, 0, 0, 1.6], [torI, 0, 0, 1.6], [hub, 0, 0, 0, Math.PI / 2, 0, 0]]), steel));
        for (const gg of [torO, torI, hub]) gg.dispose();
        const spokes = [];
        const N = 16;
        for (let k = 0; k < N; k++) {
            const a = (k / N) * Math.PI * 2;
            for (const s of [-1.6, 1.6]) spokes.push(cyl(0.12, R, 0xeeeeee, Math.cos(a) * R / 2, Math.sin(a) * R / 2, s, MET, 5, 0, 0, a - Math.PI / 2));
            spokes.push(cyl(0.1, 3.2, 0xeeeeee, Math.cos(a) * R, Math.sin(a) * R, 0, MET, 5, Math.PI / 2, 0, 0));
        }
        // lights along the rim
        for (let k = 0; k < 96; k++) {
            const a = (k / 96) * Math.PI * 2;
            const col = [0xff3a6a, 0xffc837, 0x00abeb, 0x7dff9a][k % 4];
            for (const s of [-1.9, 1.9]) spokes.push(box(0.35, 0.35, 0.2, col, Math.cos(a) * R, Math.sin(a) * R, s, GLOW));
        }
        rim.add(new THREE.Mesh(merge(spokes), this.mat));
        // gondolas hang from the rim and stay level
        const gond = [];
        const gGeo = merge([
            box(2.6, 2.2, 2.0, 0xffffff, 0, -1.8, 0, [1, 0.4, 0.2, 0]),
            box(2.8, 0.2, 2.2, 0x333333, 0, -0.6, 0, MET),
            box(2.4, 1.0, 2.05, 0x88aacc, 0, -1.4, 0, [0, 0.1, 0.5, 0]),
            cyl(0.06, 0.8, 0x999999, 0, -0.3, 0, MET, 4),
        ]);
        const gMat = hintedMaterial();
        const gMesh = new THREE.InstancedMesh(gGeo, gMat, N);
        gMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
        const cols = [0xd8261f, 0x2a8fe0, 0xffc837, 0x31b36b];
        const cc = new THREE.Color();
        for (let k = 0; k < N; k++) { cc.setHex(cols[k % 4]); gMesh.setColorAt(k, cc); }
        g.add(gMesh);
        // A-frame legs
        const legs = [];
        for (const s of [-1, 1]) for (const lz of [-3.2, 3.2]) {
            const dx = s * 13, h = R + 6;
            const len = Math.hypot(dx, h);
            legs.push(cyl(0.6, len, 0xdcdcdc, dx / 2, -h / 2, lz, MET, 10, 0, 0, Math.atan2(dx, h)));
        }
        legs.push(box(2, 2, 7, 0xdcdcdc, 0, 0, 0, MET));
        g.add(new THREE.Mesh(merge(legs), this.mat));
        this.wheelMats = [gMat];
        const m4 = new THREE.Matrix4();
        this.anim.push((dt, time) => {
            const a = time * 0.045;
            rim.rotation.z = a;
            for (let k = 0; k < N; k++) {
                const b = a + (k / N) * Math.PI * 2;
                m4.makeTranslation(Math.cos(b) * R, Math.sin(b) * R, 0);
                gMesh.setMatrixAt(k, m4);
            }
            gMesh.instanceMatrix.needsUpdate = true;
        });
    }

    coaster(c, plan) {
        // A closed loop of track: two hills and a drop over the beach.
        const pts = [];
        const N = 24;
        for (let k = 0; k < N; k++) {
            const t = (k / N) * Math.PI * 2;
            const x = c.x + Math.cos(t) * 40 + Math.sin(2 * t) * 6;
            const z = c.z + Math.sin(t) * 16;
            const y = c.y + 4 + 9 * Math.max(0, Math.sin(t + 0.6)) ** 2 * 2 + 6 * Math.max(0, Math.sin(2 * t - 1.0)) + 1.5;
            pts.push(new THREE.Vector3(x, y, z));
        }
        const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
        const red = new THREE.MeshStandardMaterial({ color: 0xd8261f, roughness: 0.35, metalness: 0.6 });
        const frames = curve.computeFrenetFrames(400, true);
        const railGeo = [];
        for (const s of [-0.6, 0.6]) {
            const off = [];
            for (let i = 0; i <= 400; i++) {
                const p = curve.getPointAt(i / 400);
                const b = frames.binormals[i % 400];
                const side = new THREE.Vector3().crossVectors(frames.tangents[i % 400], new THREE.Vector3(0, 1, 0)).normalize();
                off.push(p.clone().addScaledVector(side, s).addScaledVector(b, 0));
            }
            railGeo.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(off, true), 400, 0.14, 6, true));
        }
        // (the two rails as one mesh)
        this.group.add(new THREE.Mesh(mergePlaced(railGeo.map((gg) => [gg, 0, 0, 0])), red));
        for (const gg of railGeo) gg.dispose();
        const spine = new THREE.TubeGeometry(curve, 300, 0.3, 6, true);
        const spineMesh = new THREE.Mesh(spine, new THREE.MeshStandardMaterial({ color: 0xffc837, roughness: 0.4, metalness: 0.5 }));
        spineMesh.position.y = -0.45;
        this.group.add(spineMesh);
        const sup = [];
        for (let i = 0; i < 48; i++) {
            const p = curve.getPointAt(i / 48);
            const gy = plan.heightAt(p.x, p.z);
            const h = p.y - gy - 0.5;
            if (h > 0.5) sup.push(cyl(0.22, h, 0xe8e8e8, p.x, gy + h / 2, p.z, MET, 6));
        }
        this.group.add(new THREE.Mesh(merge(sup), this.mat));
        // the train
        // (the four cars as one instanced mesh: one draw call)
        const carGeo = merge([box(1.8, 0.9, 2.4, 0x2a8fe0, 0, 0.45, 0, PAINT), box(1.6, 0.5, 0.3, 0x111111, 0, 1.0, -0.8, ROUGH), box(1.6, 0.5, 0.3, 0x111111, 0, 1.0, 0.4, ROUGH)]);
        const train = new THREE.InstancedMesh(carGeo, this.mat, 4);
        train.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // (its bounds: the whole track)
        train.boundingSphere = new THREE.Sphere().setFromPoints(curve.getSpacedPoints(64));
        train.boundingSphere.radius += 4;
        this.group.add(train);
        const car = new THREE.Object3D();
        const cars = [0, 1, 2, 3];
        let s = 0, v = 8;
        const len = curve.getLength();
        const maxY = Math.max(...pts.map((p) => p.y));
        const tmp = new THREE.Vector3(), tan = new THREE.Vector3();
        this.anim.push((dt) => {
            const p0 = curve.getPointAt(((s % len) + len) % len / len, tmp);
            v = Math.sqrt(Math.max(36, 2 * 9.81 * (maxY + 3 - p0.y)));
            s += v * dt;
            for (let k = 0; k < cars.length; k++) {
                const u = ((s - k * 2.7) % len + len) % len / len;
                // (the tangent from a second point: Curve.getTangentAt makes two vectors a call)
                curve.getPointAt(u, tmp);
                curve.getPointAt(Math.min(1, u + 0.0005), tan);
                if (u + 0.0005 > 1) { tan.copy(tmp); curve.getPointAt(u - 0.0005, tmp); tan.sub(tmp); curve.getPointAt(u, tmp); } else tan.sub(tmp);
                tan.normalize();
                car.position.copy(tmp);
                car.lookAt(tmp.x + tan.x, tmp.y + tan.y, tmp.z + tan.z);
                car.updateMatrix();
                train.setMatrixAt(k, car.matrix);
            }
            train.instanceMatrix.needsUpdate = true;
        });
    }

    crane(c) {
        const yel = 0xe0a020, red = 0xc8322a;
        const parts = [];
        const H = 42;
        for (const sx of [-9, 9]) for (const sz of [-10, 10]) parts.push(box(1.4, H, 1.4, sx < 0 ? yel : yel, sx, H / 2, sz, PAINT));
        for (const sx of [-9, 9]) parts.push(box(1.2, 1.4, 22, yel, sx, 6, 0, PAINT));
        parts.push(box(22, 2.8, 2.4, red, 0, H + 1.4, -10, PAINT));
        parts.push(box(22, 2.8, 2.4, red, 0, H + 1.4, 10, PAINT));
        // boom over the water
        parts.push(box(3.2, 3.0, 76, red, 0, H + 4.2, 18, PAINT));
        parts.push(box(2.4, 12, 2.4, yel, 0, H + 11, -6, PAINT));
        parts.push(box(5, 3.5, 4, 0xe8e8e8, 0, H + 1, 30, [0, 0.4, 0.1, 0]));
        parts.push(box(4.4, 1.4, 3.6, 0x3a5060, 0, H + 1.6, 31.2, [0, 0.1, 0.5, 0]));
        for (let k = 0; k < 2; k++) parts.push(cyl(0.05, 30, 0x222222, (k - 0.5) * 1.2, H - 12, 40, MET, 4));
        parts.push(box(6, 1.0, 2.6, 0xd8261f, 0, H - 27, 40, PAINT));
        parts.push(box(1.0, 1.0, 1.0, 0xff3020, 0, H + 6, 55, GLOW));
        const m = this.add(merge(parts));
        m.position.set(c.x, c.y, c.z);
        // face the water: the quay runs along x, water to +z
        m.rotation.y = c.yaw || 0;
    }

    stacks(s) {
        const band = makeBandTexture();
        band.wrapS = band.wrapT = THREE.RepeatWrapping;
        band.repeat.set(1, 3);
        const mat = new THREE.MeshStandardMaterial({ map: band, roughness: 0.7 });
        // the two stacks as one mesh and their two caps as another (two draw calls, not four)
        const g = new THREE.CylinderGeometry(3.0, 4.2, 90, 24, 1, true); g.translate(0, 45, 0);
        const cg = new THREE.CylinderGeometry(3.3, 3.3, 1.2, 24);
        this.group.add(new THREE.Mesh(mergePlaced([[g, s.x - 9, s.y, s.z], [g, s.x + 9, s.y, s.z]]), mat));
        this.group.add(new THREE.Mesh(mergePlaced([[cg, s.x - 9, s.y + 90, s.z], [cg, s.x + 9, s.y + 90, s.z]]), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9 })));
        g.dispose(); cg.dispose();
        // a factory hall at the foot
        const hall = merge([box(40, 14, 22, 0x7a4a3a, 0, 7, 0, ROUGH), box(41, 1, 23, 0x5a5a5a, 0, 14.5, 0, ROUGH)]);
        const h = this.add(hall);
        h.position.set(s.x, s.y, s.z + 20);
        this.smokeAt = [new THREE.Vector3(s.x - 9, s.y + 91, s.z), new THREE.Vector3(s.x + 9, s.y + 91, s.z)];
    }

    hillSign(s, plan) {
        const text = 'PORT MERIDIAN';
        const tex = makeTextTexture(text, { w: 2048, h: 256, color: '#ffffff' });
        const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
        this.hillMat = mat;
        // face the middle of town
        const dir = new THREE.Vector2(2 - s.x, 625 - s.z).normalize();
        const yaw = Math.atan2(dir.x, dir.y);
        const right = new THREE.Vector2(dir.y, -dir.x);
        const n = text.length, W = 9.5, Hh = 13;
        // the letters as one mesh and their posts as another (two draw calls; there were one a letter and one a post)
        const letters = [], posts = [];
        const post = new THREE.BoxGeometry(0.25, Hh, 0.25);
        for (let i = 0; i < n; i++) {
            if (text[i] === ' ') continue;
            const off = (i - (n - 1) / 2) * W;
            const x = s.x + right.x * off, z = s.z + right.y * off;
            const g = new THREE.PlaneGeometry(W * 0.98, Hh);
            const uv = g.attributes.uv;
            const u0 = 0.03 + (i / n) * 0.94, u1 = 0.03 + ((i + 1) / n) * 0.94;
            for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) < 0.5 ? u0 : u1);
            letters.push([g, x, plan.heightAt(x, z) + Hh / 2 + 0.5, z, 0, yaw, 0]);
            for (const px of [-2.5, 2.5]) posts.push([post, x + right.x * px - dir.x * 0.4, plan.heightAt(x, z) + Hh / 2, z + right.y * px - dir.y * 0.4]);
        }
        this.group.add(new THREE.Mesh(mergePlaced(letters), mat));
        this.group.add(new THREE.Mesh(mergePlaced(posts), new THREE.MeshStandardMaterial({ color: 0x777777 })));
        for (const l of letters) l[0].dispose();
        post.dispose();
    }

    control(c) {
        const parts = [];
        parts.push(cyl(3.2, 28, 0xd8d4cc, 0, 14, 0, ROUGH, 16));
        parts.push(cyl(5.2, 1.2, 0xbbbbbb, 0, 28.6, 0, MET, 8));
        parts.push(cyl(5.0, 4.4, 0x3a6a7a, 0, 31.4, 0, [0, 0.05, 0.6, 0.15], 8));
        parts.push(cyl(5.6, 0.9, 0x555555, 0, 34.0, 0, MET, 8));
        parts.push(cyl(0.12, 6, 0xcccccc, 0, 37.5, 0, MET, 4));
        const m = this.add(merge(parts));
        m.position.set(c.x, c.y, c.z);
    }

    screen(s) {
        const frame = merge([box(30, 2, 1.6, 0x4a4a4a, 0, 4, 0, MET), box(1.2, 18, 1.2, 0x4a4a4a, -14, 9, -0.6, MET), box(1.2, 18, 1.2, 0x4a4a4a, 14, 9, -0.6, MET), box(29, 15, 0.6, 0x3a3a3a, 0, 11, -0.5, ROUGH)]);
        const f = this.add(frame);
        f.position.set(s.x, s.y, s.z);
        const mat = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: /* glsl */`
                uniform float uTime; uniform float uNight; varying vec2 vUv;
                void main() {
                    vec3 day = vec3(0.92);
                    float t = uTime * 0.25;
                    vec2 p = vUv * vec2(2.0, 1.0);
                    vec3 a = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + t * 0.3 + p.x * 0.2));
                    float hor = smoothstep(0.42, 0.4, vUv.y + 0.05 * sin(p.x * 3.0 + t));
                    vec3 sky = mix(vec3(0.95, 0.5, 0.3), vec3(0.2, 0.3, 0.7), vUv.y);
                    vec3 film = mix(sky, a * 0.3, hor);
                    float car = smoothstep(0.03, 0.0, abs(vUv.y - 0.3)) * step(fract(p.x * 0.5 - t * 0.6), 0.15);
                    film += car * vec3(1.0, 0.8, 0.2);
                    gl_FragColor = vec4(mix(day, film * 1.5, uNight), 1.0);
                }`,
        });
        this.screenMat = mat;
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(28, 14), mat);
        scr.position.set(s.x, s.y + 11, s.z + 0.1);
        this.group.add(scr);
    }

    lookout(l) {
        const parts = [];
        const H = 18;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const dx = sx * 1.2, dz = sz * 1.2;
            const len = Math.hypot(1.2, H);
            parts.push(box(0.3, len, 0.3, 0x6a5a48, sx * 2.4 - dx / 2, H / 2, sz * 2.4 - dz / 2, ROUGH, -dz / H * 1.0 * sz * sz, 0, dx / H));
        }
        for (let y = 4; y < H; y += 4.5) parts.push(box(4.6 - y * 0.1, 0.2, 4.6 - y * 0.1, 0x6a5a48, 0, y, 0, ROUGH));
        parts.push(box(4.6, 3.0, 4.6, 0x8a6a4a, 0, H + 1.5, 0, ROUGH));
        parts.push(box(4.7, 1.2, 4.7, 0x3a5060, 0, H + 2.0, 0, [0, 0.1, 0.5, 0.1]));
        parts.push(part(new THREE.ConeGeometry(4.0, 2.2, 4), 0x5a3a2a, 0, H + 4.1, 0, 0, Math.PI / 4, 0, ROUGH));
        const m = this.add(merge(parts));
        m.position.set(l.x, l.y, l.z);
    }

    update(dt, time, hour, night) {
        for (const f of this.anim) f(dt, time);
        this.setClock(hour);
        this.mat.userData.uNight.value = night;
        if (this.wheelMats) for (const m of this.wheelMats) m.userData.uNight.value = night;
        if (this.signMat) this.signMat.emissiveIntensity = 0.15 + 1.6 * night;
        if (this.clockMat) this.clockMat.emissiveIntensity = 0.9 * night;
        if (this.hillMat) this.hillMat.emissiveIntensity = 0.5 * night;
        if (this.screenMat) { this.screenMat.uniforms.uTime.value = time; this.screenMat.uniforms.uNight.value = night; }
    }
}
