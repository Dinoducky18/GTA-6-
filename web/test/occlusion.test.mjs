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

// (round 20) a suburb: houses 8 to 14 m on a side and 5 to 9 m high, in rows
function makeHouses(n, spread) {
    const items = [];
    for (let i = 0; i < n; i++) {
        const x = (rnd() - 0.5) * spread, z = (rnd() - 0.5) * spread;
        if (Math.hypot(x, z) < 12) continue;
        items.push({ x, z, w: 8 + rnd() * 6, d: 8 + rnd() * 6, h: 5 + rnd() * 4, y0: -0.5, bury: 0.5, rot: rnd() < 0.6 ? 0 : rnd() * Math.PI });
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

// (round 20) trials 5 and 6: the margin a walking eye gets (2 m) among small houses, and a fast car's (6 m)
for (const [trial, eyeY] of [[0, 1.8], [1, 1.8], [2, 40], [3, 90], [4, 1.8], [5, 1.8], [6, 1.8]]) {
    const city = trial === 5 ? makeHouses(500, 500) : makeCity(trial === 4 ? 600 : 260, trial === 4 ? 900 : 700);
    const occ = new Occlusion(city);
    if (trial >= 5) { occ.adaptive = false; occ.eps = trial === 5 ? 2 : 6; }
    const EPS = occ.eps;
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
    if (trial === 5) check(share > 0.1, `trial 5: small houses hide something with the walking eye's 2 m margin (${(share * 100).toFixed(0)} %)`);
    else if (eyeY < 5 && trial !== 2) check(share > 0.15, `trial ${trial}: at street level among buildings it should hide a fair share (${(share * 100).toFixed(0)} %)`);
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

// (round 20) the terrain: hills hide what is behind them, never what can be seen. A height map of 4 m cells
// (hills, a ridge, a valley), drawn as the terrain draws it (two triangles a cell, split from (i + 1, j) to
// (i, j + 1)); every sphere called hidden is checked by rays from eyes within the margin, marched through
// the real ground in half-metre steps: each must go under the ground before it reaches the sphere.
{
    const NX = 241, NZ = 241, CELL = 4, X0 = -480, Z0 = -480, CH = 64;
    const hm = new Float32Array(NX * NZ);
    const hAt0 = (x, z) => 30 * Math.exp(-((x - 120) ** 2 + (z - 60) ** 2) / (2 * 90 * 90)) + 22 * Math.exp(-((x + 150) ** 2 + (z + 160) ** 2) / (2 * 70 * 70))
        + (z > 200 ? 18 * Math.sin(x / 40) ** 2 : 0) + 3 * Math.sin(x / 23) * Math.cos(z / 31);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) hm[j * NX + i] = hAt0(X0 + i * CELL, Z0 + j * CELL);
    const heightAt = (x, z) => {
        const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
        let i = Math.floor(fx), j = Math.floor(fz);
        if (i < 0 || j < 0 || i > NX - 2 || j > NZ - 2) return -40;
        const u = fx - i, w = fz - j, k = j * NX + i;
        const a = hm[k], b = hm[k + 1], c = hm[k + NX], d = hm[k + NX + 1];
        return u + w <= 1 ? a + (b - a) * u + (c - a) * w : d + (c - d) * (1 - u) + (b - d) * (1 - w);
    };
    const gcx = Math.ceil((NX - 1) / CH), gcz = Math.ceil((NZ - 1) / CH), grid = [];
    for (let cj = 0; cj < gcz; cj++) for (let ci = 0; ci < gcx; ci++) {
        const i0 = ci * CH, j0 = cj * CH;
        let maxH = -1e9; for (let j = j0; j <= Math.min(NZ - 1, j0 + CH); j++) for (let i = i0; i <= Math.min(NX - 1, i0 + CH); i++) maxH = Math.max(maxH, hm[j * NX + i]);
        grid.push({ i0, j0, maxH, far: { visible: true }, near: null });
    }
    const terrain = { grid, gcx, gcz, plan: { hm, heightAt }, wd: { x0: X0, z0: Z0, cell: CELL, chunk: CH, nx: NX, nz: NZ }, seenReach: 2000, group: { visible: true } };
    const empty = { mesh: { instanceMatrix: { version: 1 }, count: 0, visible: true }, capacity: 10, radius: 5000, lastX: 0, lastZ: 0, chunks: new Map(), dirty: false };
    const under = (px, py, pz, dx, dy, dz, L) => { for (let t = 0.5; t < L; t += 0.5) if (py + dy * t < heightAt(px + dx * t, pz + dz * t)) return true; return false; };
    for (const [trial, ex, ez, eps] of [[0, -40, -40, 2], [1, 250, -100, 4], [2, -30, 260, 6], [3, 60, -300, 2]]) {
        const occ = new Occlusion({ F: { boxes: empty }, terrain });
        occ.adaptive = false; occ.eps = eps;
        const eye = { x: ex, y: heightAt(ex, ez) + 1.8, z: ez };
        occ.prepare(eye, true);
        let tested = 0, hidden = 0, rays = 0, bad = 0;
        for (let k = 0; k < 3000 && !bad; k++) {
            const x = X0 + 30 + rnd() * (NX * CELL - 60), z = Z0 + 30 + rnd() * (NZ * CELL - 60), r = 0.3 + rnd() * (rnd() < 0.2 ? 10 : 2.5);
            const y = heightAt(x, z) + rnd() * 3;
            tested++;
            if (!occ.hidden(x, y, z, r)) continue;
            hidden++;
            for (let e = 0; e < 8 && !bad; e++) {
                let ux = rnd() - 0.5, uy = rnd() - 0.5, uz = rnd() - 0.5; const ul = Math.hypot(ux, uy, uz) || 1;
                const k2 = e === 0 ? 0 : eps * 0.999 / ul;
                const px = eye.x + ux * k2, pz = eye.z + uz * k2, py = Math.max(heightAt(px, pz) + 0.3, eye.y + uy * k2);
                for (let q = 0; q < 16; q++) {
                    let vx = rnd() - 0.5, vy = rnd() - 0.5, vz = rnd() - 0.5; const vl = Math.hypot(vx, vy, vz) || 1;
                    const tx = x + vx / vl * r, ty = y + vy / vl * r, tz = z + vz / vl * r;
                    if (ty < heightAt(tx, tz)) continue;        // (in the ground: never seen)
                    const dx = tx - px, dy = ty - py, dz = tz - pz, L = Math.hypot(dx, dy, dz);
                    rays++;
                    if (!under(px, py, pz, dx / L, dy / L, dz / L, L)) { bad++; check(false, `terrain trial ${trial}: a sphere at (${x.toFixed(0)}, ${y.toFixed(1)}, ${z.toFixed(0)}) r ${r.toFixed(1)} called hidden is seen from an eye within ${eps} m`); break; }
                }
            }
        }
        console.log(`terrain trial ${trial} (eye at ${ex}, ${ez}, margin ${eps} m, ${occ.stats.terrainCols} columns of horizon in ${occ.stats.terrainMs.toFixed(2)} ms): ${hidden}/${tested} hidden, ${rays} rays checked, ${bad ? 'A VISIBLE ONE HIDDEN' : 'none of them visible'}`);
        if (trial < 2) check(hidden > tested * 0.03, `terrain trial ${trial}: the hills hide something (${hidden}/${tested})`);
    }
    // the terrain not drawn (a chunk without a mesh, or the whole ground hidden): nothing
    const occ = new Occlusion({ F: { boxes: empty }, terrain });
    occ.adaptive = false; occ.eps = 2;
    const eye = { x: -40, y: heightAt(-40, -40) + 1.8, z: -40 };
    occ.prepare(eye, true);
    let some = null;
    for (let k = 0; k < 4000 && !some; k++) { const x = X0 + 30 + rnd() * 900, z = Z0 + 30 + rnd() * 900, y = heightAt(x, z) + 1; if (occ.hidden(x, y, z, 1)) some = [x, y, z]; }
    check(!!some, 'terrain: something is hidden behind the hills');
    terrain.group.visible = false;
    check(some && !occ.hidden(some[0], some[1], some[2], 1), 'terrain: the ground hidden: it hides nothing at once');
    terrain.group.visible = true;
    for (const c of grid) c.far.visible = false;
    occ.prepare({ x: eye.x + 5, y: eye.y, z: eye.z }, true);
    check(some && !occ.hidden(some[0], some[1], some[2], 1), 'terrain: chunks without a mesh hide nothing');
    for (const c of grid) c.far.visible = true;
    // under the ground: nothing
    occ.prepare({ x: eye.x, y: heightAt(eye.x, eye.z) - 2, z: eye.z }, true);
    check(!occ.tReady, 'terrain: an eye under the ground uses no horizon');
    // hiddenFrom: only for an eye inside the margin
    occ.prepare(eye, true);
    check(some && occ.hiddenFrom(eye, some[0], some[1], some[2], 1) && !occ.hiddenFrom({ x: eye.x + 3, y: eye.y, z: eye.z }, some[0], some[1], some[2], 1), 'hiddenFrom: only from an eye inside the margin');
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
