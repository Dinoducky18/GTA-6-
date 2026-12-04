// Las Vegas (round 21): the mesh pass of kit.js (browser only: this file needs three.js; kit.js and defs.js do not,
// so that node.js can make the city's static content for the tests).
import * as THREE from 'three';
import { part, merge, box as gbox, cyl as gcyl, SPHERE, hintedMaterial } from '../../../core/geom.js';
import { M } from './kit.js';

// ---------------------------------------------------------------- the mesh pass
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const UNIT_SPHERE = SPHERE(14, 10);
let sharedMat = null;
export const landmarkMaterial = () => sharedMat || (sharedMat = hintedMaterial());

export function meshBuilder(scene, site, anims) {
    const root = new THREE.Group();
    root.position.set(site.x, site.y, site.z); root.rotation.y = site.yaw;
    scene.add(root);
    const make = (group) => {
        const parts = [];
        const nop = () => B;
        const B = {
            static: false, mesh: true, site, y: site.y, group, root,
            col: nop, colc: nop, light: nop, pool: nop, tree: nop, prop: nop, ground: nop, spot: nop,
            world(lx, lz) { _v.set(lx, 0, lz).applyAxisAngle(_up, site.yaw); return [site.x + _v.x, site.z + _v.z]; },
            // a box: size w (x), h (y), d (z), its base centre at x, y, z; o: { ry, rx, rz, mat }
            box(w, h, d, color, x, y, z, o = {}) { parts.push(gbox(w, h, d, color, x, y + h / 2, z, o.mat || M.PLASTER, o.rx || 0, o.ry || 0, o.rz || 0)); return B; },
            // an upright cylinder (or a cone with rTop), its base centre at x, y, z
            cyl(r, h, color, x, y, z, o = {}) { parts.push(gcyl(r, h, color, x, y + h / 2, z, o.mat || M.PLASTER, o.seg || 14, o.rx || 0, o.ry || 0, o.rz || 0, o.rTop ?? null)); return B; },
            cone(r, h, color, x, y, z, o = {}) { return B.cyl(r, h, color, x, y, z, { ...o, rTop: o.rTop ?? 0.02 }); },
            ball(r, color, x, y, z, o = {}) { parts.push(part(UNIT_SPHERE, color, x, y, z, 0, 0, 0, o.mat || M.PLASTER, r, o.sy ?? r, r)); return B; },
            // a straight member from one point to another (a square or a round one)
            beam(p0, p1, t, color, o = {}) {
                const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], len = Math.hypot(dx, dy, dz); if (len < 1e-4) return B;
                _q.setFromUnitVectors(_up, _v.set(dx / len, dy / len, dz / len)); _e.setFromQuaternion(_q, 'XYZ');
                const cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2, cz = (p0[2] + p1[2]) / 2;
                if (o.round) parts.push(gcyl(t / 2, len, color, cx, cy, cz, o.mat || M.METAL, o.seg || 6, _e.x, _e.y, _e.z));
                else parts.push(gbox(t, len, o.t2 || t, color, cx, cy, cz, o.mat || M.METAL, _e.x, _e.y, _e.z));
                return B;
            },
            // flat triangles: pts is a list of [x, y, z], three per triangle; o.two: seen from both sides
            tris(pts, color, o = {}) {
                const n = pts.length, k = o.two ? 2 : 1, a = new Float32Array(n * 3 * k);
                for (let i = 0; i < n; i++) { a[i * 3] = pts[i][0]; a[i * 3 + 1] = pts[i][1]; a[i * 3 + 2] = pts[i][2]; }
                if (o.two) for (let i = 0; i < n; i += 3) for (let j = 0; j < 3; j++) { const s = pts[i + (j === 0 ? 0 : 3 - j)], q = (n + i + j) * 3; a[q] = s[0]; a[q + 1] = s[1]; a[q + 2] = s[2]; }
                const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals();
                parts.push(part(g, color, 0, 0, 0, 0, 0, 0, o.mat || M.PLASTER)); g.dispose();
                return B;
            },
            torus(R, tube, color, x, y, z, o = {}) { const g = new THREE.TorusGeometry(R, tube, o.seg || 6, o.arc || 64); parts.push(part(g, color, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.mat || M.METAL)); g.dispose(); return B; },
            board(lines, w, h, x, y, z, ry = 0, o = {}) { const mat = boardMaterial(lines, o); BOARDS.push(mat); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; group.add(m); return B; },
            // any three.js geometry, placed
            part(geo, color, x, y, z, o = {}) { parts.push(part(geo, color, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.mat || M.PLASTER, o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)); return B; },
            // a part of the landmark that moves: its own group (and mesh) under this one
            sub(x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); group.add(g); const S = make(g); subs.push(S); return S; },
            anim(fn) { anims.push(fn); return B; },
            // a mesh of its own material (signs, screens, beams of light), added as it is
            extra(obj) { group.add(obj); return B; },
            finish() {
                if (parts.length) { const m = new THREE.Mesh(merge(parts), landmarkMaterial()); m.castShadow = true; m.receiveShadow = true; group.add(m); for (const p of parts) p.dispose(); parts.length = 0; }
                for (const s of subs) s.finish();
            },
        };
        const subs = [];
        return B;
    };
    return make(root);
}

// ---------------------------------------------------------------- lettering (a canvas of this page: no picture from anywhere)
// lines: [{ t, size, color, font, y }] drawn centred on a canvas of w x h pixels; returns a material that is as
// bright by day as a painted board and glows at night (index.js sets .color from the hour)
export function boardMaterial(lines, o = {}) {
    const w = o.w || 512, h = o.h || 256;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h); }
    if (o.border) { ctx.strokeStyle = o.border; ctx.lineWidth = o.borderW || 10; ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((L, i) => {
        let fs = L.size || h / (lines.length + 0.6);
        const font = (s) => `${L.weight || 900} ${L.italic ? 'italic ' : ''}${s}px ${L.font || 'Arial, Helvetica, sans-serif'}`;
        ctx.font = font(fs);
        const tw = ctx.measureText(L.t).width; if (tw > w * 0.92) { fs *= (w * 0.92) / tw; ctx.font = font(fs); }
        const y = L.y !== undefined ? L.y * h : (i + 0.5) * h / lines.length;
        if (L.stroke) { ctx.lineWidth = L.strokeW || 6; ctx.strokeStyle = L.stroke; ctx.strokeText(L.t, w / 2, y); }
        ctx.fillStyle = L.color || '#fff'; ctx.fillText(L.t, w / 2, y);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: !o.bg, side: o.two ? THREE.DoubleSide : THREE.FrontSide, toneMapped: true });
    mat.userData.board = { day: o.day ?? 0.72, night: o.night ?? 1.25 };
    return mat;
}
export const BOARDS = [];      // every board material, for the day/night brightness
