// The occlusion picture (world/visibility.js) never hides what can be seen: random blocks
// of buildings, random spheres; every sphere it calls hidden is checked by rays from eyes
// anywhere within EPS of where the picture was drawn, to points all over the sphere: each
// ray must meet a real (not shrunk) building before it reaches the sphere. Also: it does
// hide a good share of what is behind a row of buildings (it is not uselessly timid),
// and the view wedge for the streaming.
//
//   node --import ./web/test/lib/three-node.mjs web/test/occlusion.test.mjs

import { Occlusion, EPS, viewWedge, inWedge } from '../src/world/visibility.js';
import * as THREE from 'three';

let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } };

// a city of boxes
function makeCity(n, spread) {
    const items = [];
    for (let i = 0; i < n; i++) {
        const x = (rnd() - 0.5) * spread, z = (rnd() - 0.5) * spread;
        if (Math.hypot(x, z) < 15) continue;
        items.push({ x, z, w: 12 + rnd() * 40, d: 12 + rnd() * 40, h: 10 + rnd() * 120, y0: -2 + rnd() * 2, bury: 0.5, rot: rnd() < 0.5 ? 0 : rnd() * Math.PI });
    }
    const field = { mesh: { instanceMatrix: { version: 1 }, count: items.length, visible: true }, capacity: 1e6, radius: 5000, lastX: 0, lastZ: 0, chunks: new Map([[1, { cx: 0, cz: 0, rad: spread, items, mats: null }]]), dirty: false };
    return { F: { boxes: field }, items };
}

// ray from p in direction d (unit), does it meet a box before distance tmax?
function hits(items, px, py, pz, dx, dy, dz, tmax) {
    for (const b of items) {
        const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
        const wx = px - b.x, wz = pz - b.z;
        const lx = wx * c - wz * s, lz = wx * s + wz * c, ldx = dx * c - dz * s, ldz = dx * s + dz * c;
        let t0 = 0, t1 = tmax;
        const slab = (o, d, lo, hi) => {
            if (Math.abs(d) < 1e-12) return o >= lo && o <= hi;
            let a = (lo - o) / d, bb = (hi - o) / d; if (a > bb) { const t = a; a = bb; bb = t; }
            if (a > t0) t0 = a; if (bb < t1) t1 = bb; return t0 <= t1;
        };
        if (slab(lx, ldx, -b.w / 2, b.w / 2) && slab(lz, ldz, -b.d / 2, b.d / 2) && slab(py, dy, b.y0, b.y0 + b.h)) return true;
    }
    return false;
}

for (const [trial, eyeY] of [[0, 1.8], [1, 1.8], [2, 40], [3, 90], [4, 1.8]]) {
    const city = makeCity(trial === 4 ? 600 : 260, trial === 4 ? 900 : 700);
    const occ = new Occlusion(city);
    const eye = { x: 0, y: eyeY, z: 0 };
    occ.prepare(eye, true);
    let tested = 0, hidden = 0, checkedRays = 0, bad = 0;
    for (let k = 0; k < 4000; k++) {
        const a = rnd() * Math.PI * 2, d = 20 + rnd() * 450;
        const x = Math.cos(a) * d, z = Math.sin(a) * d, r = 0.3 + rnd() * (rnd() < 0.2 ? 15 : 3), y = rnd() * (rnd() < 0.2 ? 60 : 4);
        tested++;
        if (!occ.hidden(x, y, z, r)) continue;
        hidden++;
        // eyes within EPS (on its surface: the hardest), points on the sphere
        for (let e = 0; e < 10; e++) {
            let ux = rnd() - 0.5, uy = rnd() - 0.5, uz = rnd() - 0.5; const ul = Math.hypot(ux, uy, uz) || 1;
            const k2 = e === 0 ? 0 : EPS * 0.999 / ul;
            const px = eye.x + ux * k2, py = Math.max(0.3, eye.y + uy * k2), pz = eye.z + uz * k2;      // (the eye never goes into the ground)
            for (let q = 0; q < 24; q++) {
                let vx = rnd() - 0.5, vy = rnd() - 0.5, vz = rnd() - 0.5; const vl = Math.hypot(vx, vy, vz) || 1;
                const tx = x + vx / vl * r, ty = y + vy / vl * r, tz = z + vz / vl * r;
                if (ty < 0) continue;       // (under the ground: never seen)
                const dx = tx - px, dy = ty - py, dz = tz - pz, L = Math.hypot(dx, dy, dz);
                checkedRays++;
                if (!hits(city.items, px, py, pz, dx / L, dy / L, dz / L, L)) { bad++; break; }
            }
            if (bad) break;
        }
        if (bad) { check(false, `trial ${trial}: a sphere at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}) r ${r.toFixed(1)} called hidden is seen from an eye within ${EPS} m`); break; }
    }
    const share = hidden / tested;
    console.log(`trial ${trial} (eye ${eyeY} m, ${city.items.length} buildings, ${occ.stats.occluders} drawn as walls in ${occ.stats.lastDrawMs.toFixed(2)} ms): ${hidden}/${tested} test spheres hidden (${(share * 100).toFixed(0)} %), ${checkedRays} rays checked, ${bad ? 'A VISIBLE ONE HIDDEN' : 'none of them visible'}`);
    if (eyeY < 5 && trial !== 2) check(share > 0.15, `trial ${trial}: at street level among buildings it should hide a fair share (${(share * 100).toFixed(0)} %)`);
}

// a building taken out (its interior opened): no longer a wall once pruned
{
    const items = [{ x: 0, z: 40, w: 60, d: 20, h: 40, y0: 0, rot: 0, bury: 0.5 }];
    const city = { F: { boxes: { mesh: { instanceMatrix: { version: 1 }, count: 1, visible: true }, capacity: 10, radius: 5000, lastX: 0, lastZ: 0, chunks: new Map([[1, { cx: 0, cz: 0, rad: 100, items, mats: null }]]), dirty: false } } };
    const occ = new Occlusion(city);
    occ.prepare({ x: 0, y: 1.8, z: 0 }, true);
    check(occ.hidden(0, 1, 90, 1), 'a person straight behind a wide building is hidden');
    items[0]._hid = 1; city.F.boxes.dirty = true;
    const changed = occ.prepare({ x: 0, y: 1.8, z: 0 }, false);
    check(changed && !occ.hidden(0, 1, 90, 1), 'once the building is taken out, the person behind it is visible again at once');
    // a mesh cut off by its capacity: no walls at all
    items[0]._hid = 0; city.F.boxes.mesh.count = 10; city.F.boxes.mesh.instanceMatrix.version = 2;
    occ.prepare({ x: 0, y: 1.8, z: 0 }, false);
    check(!occ.hidden(0, 1, 90, 1), 'with the buildings mesh full (some not drawn) nothing is hidden');
}

// the view wedge
{
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
    cam.position.set(0, 2, 0); cam.lookAt(0, 2, 10); cam.updateMatrixWorld();
    const w = viewWedge(cam);
    check(!w.all && inWedge(w, 0, 300, 100) && !inWedge(w, 0, -300, 100), 'the wedge: ahead in, behind out');
    check(inWedge(w, 0, -50, 100), 'a chunk round the camera is in');
    cam.lookAt(0, -50, 0.01); cam.updateMatrixWorld();
    check(viewWedge(cam).all, 'looking straight down: every direction');
}

console.log(fails ? `${fails} failure(s)` : 'occlusion: all checks passed');
process.exit(fails ? 1 : 0);
