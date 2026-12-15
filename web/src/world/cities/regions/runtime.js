// The Content pack regions' running pieces (round 31; world/cities/runtime.js lists this for each region): what the fixed
// scenery cannot hold up by itself.
//   chairlift   the haul cable of every chairlift landmark (builders.js `chairlift`: its towers and stations are fixed
//               scenery), sagging a little between the towers, and its chairs going round: up one side, down the other
//               (Seattle's bridge cables are drawn the same way, world/cities/seattle/runtime.js)
// Two instanced meshes per lift, the game's own hinted material (no new shader), the chairs moved only within 900 m.
import * as THREE from 'three';
import { merge, box, cyl, hintedMaterial } from '../../../core/geom.js';
import { CITY_DEF } from '../../../data/cities/index.js';

const SAG = 1.2, SEGS = 6, SPEED = 2.4, GAP = 18;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

function lift(game, L, mat) {
    const rec = game.world.content.cityLandmarks && game.world.content.cityLandmarks[L.id];
    if (!rec) return null;
    const yaw = L.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), w = game.world;
    const at = (lx, lz) => [rec.x + lx * c + lz * s, rec.z - lx * s + lz * c];
    const n = L.towers || 8, step = L.step || 70;
    // the cable's line on one side (lx): the base station, each tower's sheave, the top station
    const line = (lx) => {
        const pts = [];
        { const [x, z] = at(lx, 0); pts.push([x, rec.y + 6.6, z]); }
        for (let k = 1; k <= n; k++) { const [x, z] = at(lx, k * step); pts.push([x, w.groundAt(x, z, 2000) + 8.85, z]); }
        { const [x, z] = at(lx, n * step + 12); pts.push([x, w.groundAt(x, z, 2000) + 6.1, z]); }
        // (each span sags in the middle)
        const out = [];
        for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < SEGS; k++) { const t = k / SEGS, a = pts[i], b = pts[i + 1]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - SAG * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
        out.push(pts[pts.length - 1]);
        return out;
    };
    const up = line(-2.5), down = line(2.5).reverse(), loop = [...up, ...down];
    const cum = [0]; for (let i = 1; i < loop.length; i++) cum.push(cum[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1], loop[i][2] - loop[i - 1][2]));
    const total = cum[cum.length - 1] + 5;
    // the cable: one thin drum per piece
    const pieces = [];
    for (const l of [up, down]) for (let i = 0; i + 1 < l.length; i++) pieces.push([l[i], l[i + 1]]);
    const cable = new THREE.InstancedMesh(cyl(0.045, 1, 0x1e1e20, 0, 0, 0, undefined, 6), mat, pieces.length);
    pieces.forEach(([a, b], i) => {
        _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(); _d.normalize();
        _q.setFromUnitVectors(UP, _d); _p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); _s.set(1, len, 1);
        cable.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    cable.name = `lift:${L.id}:cable`;
    // the chairs: a hanger and a two-seat bench, hanging from the cable
    const chairGeo = merge([box(0.07, 2.3, 0.07, 0x2a2a2a, 0, -1.15, 0), box(1.5, 0.14, 0.62, 0x1c3a8a, 0, -2.3, 0.05), box(1.5, 0.62, 0.1, 0x1c3a8a, 0, -2.0, -0.26), box(1.6, 0.06, 0.06, 0x2a2a2a, 0, -1.55, 0.45)]);
    const N = Math.max(4, Math.floor(total / GAP)), chairs = new THREE.InstancedMesh(chairGeo, mat, N);
    chairs.name = `lift:${L.id}:chairs`;
    for (const m of [cable, chairs]) { m.frustumCulled = false; m.castShadow = false; game.scene.add(m); }
    const centre = at(0, n * step / 2);
    let t0 = 0, seg = 0;
    const place = (time) => {
        for (let k = 0; k < N; k++) {
            let d = (time * SPEED + k * total / N) % total; if (d > cum[cum.length - 1]) d = cum[cum.length - 1];
            while (seg > 0 && cum[seg] > d) seg--;
            while (seg < cum.length - 2 && cum[seg + 1] < d) seg++;
            const a = loop[seg], b = loop[seg + 1], f = (d - cum[seg]) / Math.max(1e-3, cum[seg + 1] - cum[seg]);
            _p.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
            _q.setFromAxisAngle(UP, yaw + (seg >= up.length ? Math.PI : 0));
            chairs.setMatrixAt(k, _m.compose(_p, _q, _s.set(1, 1, 1)));
        }
        chairs.instanceMatrix.needsUpdate = true;
    };
    place(0);
    return {
        update(dt) {
            const P = game.playerPos();
            if ((P.x - centre[0]) ** 2 + (P.z - centre[1]) ** 2 > 900 * 900) return;
            t0 += dt; place(t0);
        },
    };
}

export default {
    install(game) {
        const lifts = (CITY_DEF.landmarks || []).filter((L) => L.build === 'chairlift');
        if (!lifts.length) return null;
        const mat = hintedMaterial(), list = [];
        for (const L of lifts) { try { const r = lift(game, L, mat); if (r) list.push(r); } catch (e) { console.warn('chairlift:', e && e.message); } }
        return list.length ? { perfName: 'regionlifts', update(dt) { for (const r of list) r.update(dt); } } : null;
    },
};
