// Seattle (round 30): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities).
//
//   the ferries   two big white car ferries with a green band sail all day and night between the slip by the Bay Ferry
//                 Terminal (landmarks.js leaves it in SEA_SITES.FERRY) and the open sound out past the west edge of the
//                 map: each lies in its slip a while, backs out and crosses the bay, turns round at the far end (they
//                 are double-ended: they never turn) and comes back. One is in when the other is out. Their way is
//                 the straight line west from the slip, as far as the water goes (checked once against the plan).
// Drawn with the game's hinted material (vertex colours and a glow at night: core/geom.js), as Chicago's train is: no
// new shader, no texture. One merged geometry shared by both; hidden, and not moved, when the camera is far from the
// line. Nothing is made per frame.
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { merge, box, cyl, hintedMaterial } from '../../../core/geom.js';
import { WORLD } from '../../plan.js';
import { SEA_SITES } from './sites.js';

const HERE = CITY === 'seattle';
const LEN = 120, BEAM = 24;                    // the ferry's length and beam, metres
const VMAX = 8.5, ACC = 0.09;                  // cruising speed (m/s) and how fast it gets there (m/s²)
const DOCK = 75;                               // seconds in the slip and at the far end
const LANE = 24;                               // metres either side of the line each ferry keeps to out in the bay
const FAR = 4500;                              // drawn when the camera is this near the line
const HULL = [0, 0.55, 0.15, 0], PAINT = [0, 0.45, 0.1, 0], LIT = [0, 0.6, 0, 0.6], GLOW = [0, 0.2, 0, 5], STEEL = [0, 0.4, 0.7, 0];
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

// An original double-ended car ferry, its origin at the waterline in the middle, long along x: a dark hull, white sides
// with a green band, the car deck's open ends, two decks of cabins with bands of windows, a wheelhouse at each end, two
// funnels side by side, the masts and the running lights
function ferryGeometry() {
    const P = [], L = LEN, B = BEAM, W = 0xf2f2ee, GR = 0x2a7a5a, WIN = 0x24343e;
    // the hull: a long middle and two narrowing ends, dark below the waterline, white above, the green band
    const body = (len, b, x) => { P.push(box(len, 3, b, 0x1c2a24, x, -1.0, 0, HULL)); P.push(box(len, 4.2, b + 0.1, W, x, 2.6, 0, PAINT)); P.push(box(len + 0.05, 0.8, b + 0.3, GR, x, 1.4, 0, PAINT)); };
    body(L - 14, B, 0);
    for (const e of [-1, 1]) { body(4, B - 4, e * (L / 2 - 5)); body(3, B - 10, e * (L / 2 - 1.5)); }
    // the car deck's open ends (dark) and the deck over them
    for (const e of [-1, 1]) P.push(box(0.3, 3.2, B - 12, 0x1a1c1e, e * (L / 2 + 0.05), 2.4, 0, HULL));
    P.push(box(L - 6, 0.3, B - 1, 0xd8d8d0, 0, 4.85, 0, PAINT));
    // the passenger cabins: two decks, each with its band of windows (lit at night)
    P.push(box(L - 30, 3.2, B - 2, W, 0, 6.6, 0, PAINT));
    P.push(box(L - 29.8, 1.3, B - 1.8, WIN, 0, 6.8, 0, LIT));
    P.push(box(L - 46, 2.8, B - 6, W, 0, 9.6, 0, PAINT));
    P.push(box(L - 45.8, 1.1, B - 5.8, WIN, 0, 9.8, 0, LIT));
    P.push(box(L - 44, 0.3, B - 4, 0xd8d8d0, 0, 11.15, 0, PAINT));
    // the wheelhouses, one at each end, their windows all round, a green roof
    for (const e of [-1, 1]) {
        P.push(box(5, 2.6, 12, W, e * (L / 2 - 26), 12.6, 0, PAINT));
        P.push(box(5.1, 1.0, 12.1, WIN, e * (L / 2 - 26), 12.9, 0, LIT));
        P.push(box(5.6, 0.3, 12.6, GR, e * (L / 2 - 26), 14.05, 0, PAINT));
    }
    // the funnels side by side amidships, white with green tops
    for (const s of [-1, 1]) { P.push(box(4, 5, 3, W, 0, 13.8, s * 3.2, PAINT)); P.push(box(4.2, 1.0, 3.2, GR, 0, 16.6, s * 3.2, PAINT)); P.push(box(3, 0.4, 2, 0x15171a, 0, 17.2, s * 3.2, HULL)); }
    // the masts and the lights: red to port and green to starboard at both ends, white on the masts
    for (const e of [-1, 1]) {
        P.push(cyl(0.12, 6, 0xd0d0d0, e * (L / 2 - 26), 17.3, 0, STEEL, 6));
        P.push(box(0.3, 0.3, 0.3, 0xfff4d8, e * (L / 2 - 26), 20.4, 0, GLOW));
        P.push(box(0.3, 0.3, 0.3, 0xff2a2a, e * (L / 2 - 26), 13.4, -6.3, GLOW));
        P.push(box(0.3, 0.3, 0.3, 0x2aff4a, e * (L / 2 - 26), 13.4, 6.3, GLOW));
    }
    // the railings along the sun deck
    for (const s of [-1, 1]) P.push(box(L - 46, 0.08, 0.08, 0xd8d8d0, 0, 12.3, s * (B / 2 - 3.1), STEEL));
    const g = merge(P);
    for (const p of P) p.dispose();
    return g;
}

class Ferries {
    constructor(game, site) {
        this.game = game;
        const plan = game.world.plan, wet = (x, z) => plan.heightAt(x, z) < -1.5;
        // the line: west from the slip as far as the water goes (beam and a margin clear on both sides)
        this.x0 = site.x; this.z = site.z;
        let x = site.x;
        const end = WORLD.x0 + 250;
        const side = LANE + BEAM / 2 + 6;
        while (x - 20 > end && wet(x - 20 - LEN / 2, this.z) && wet(x - 20 - LEN / 2, this.z - side) && wet(x - 20 - LEN / 2, this.z + side)) x -= 20;
        this.len = Math.max(0, site.x - x - 60);
        if (this.len < 600) throw new Error('no open water west of the slip');
        // the timetable: a crossing with a speed-up and a slow-down, a stand at each end; two ferries half a period apart
        this.ta = VMAX / ACC;
        const da = VMAX * VMAX / (2 * ACC);
        this.cruise = Math.max(0, this.len - 2 * da);
        this.vmax = this.cruise > 0 ? VMAX : Math.sqrt(this.len * ACC);
        if (this.cruise <= 0) this.ta = this.vmax / ACC;
        this.trip = 2 * this.ta + this.cruise / this.vmax;
        this.period = 2 * (DOCK + this.trip);
        this.t = DOCK * 0.6;
        this.cx = site.x - this.len / 2;
        this.mat = hintedMaterial();
        const geo = ferryGeometry();
        this.boats = [0, 1].map((k) => {
            const m = new THREE.Mesh(geo, this.mat);
            m.name = `seattle: ferry ${k + 1}`; m.castShadow = true;
            game.world.scene.add(m);
            return m;
        });
        // the map: where each ferry is (filled in place, never remade)
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('ferry', { name: 'Ferry', kind: 'ferry', color: '#3ad6c0', icon: 'boat' });
        this.blipList = this.boats.map((_, k) => ({ x: site.x, z: site.z, cat: 'ferry', icon: 'boat', color: '#3ad6c0', size: 5, label: `Bay ferry ${k + 1}`, kind: 'the terminal and the sound' }));
    }
    // how far out from the slip a ferry is at time t of the timetable (0 in the slip, len at the far end)
    out(t) {
        const P = this.period, D = DOCK, T = this.trip, a = ((t % P) + P) % P;
        if (a < D) return 0;
        if (a < D + T) return this.along(a - D);
        if (a < 2 * D + T) return this.len;
        return this.len - this.along(a - 2 * D - T);
    }
    along(tau) {
        const ta = this.ta, T = this.trip, A = ACC, V = this.vmax, da = 0.5 * A * ta * ta;
        if (tau < ta) return 0.5 * A * tau * tau;
        if (tau < T - ta) return da + V * (tau - ta);
        const r = T - tau; return this.len - 0.5 * A * r * r;
    }
    update(dt) {
        this.t += dt;
        const g = this.game, cam = g.camera ? g.camera.position : null;
        const near = !cam || (Math.abs(cam.x - this.cx) < this.len / 2 + FAR && Math.abs(cam.z - this.z) < FAR);
        for (let k = 0; k < 2; k++) this.boats[k].visible = near;
        const sky = g.world.sky; this.mat.userData.uNight.value = sky ? sky.night : 0;
        for (let k = 0; k < 2; k++) {
            // (each keeps to its own lane once clear of the piers, so the two pass each other in the middle of the bay)
            const s = this.out(this.t + k * this.period / 2), m = this.boats[k], u = Math.min(1, s / 400), z = this.z + (k ? -LANE : LANE) * u * u * (3 - 2 * u);
            const x = this.x0 - s;
            this.blipList[k].x = x; this.blipList[k].z = z;
            if (!near) continue;
            const bob = 0.12 * Math.sin(this.t * 0.55 + k * 2.1);
            m.position.set(x, bob - 0.2, z);
            _e.set(0.006 * Math.sin(this.t * 0.4 + k), 0, 0.004 * Math.sin(this.t * 0.31 + k * 1.7));
            m.quaternion.copy(_q.setFromEuler(_e));
        }
    }
    blips(out) { for (let k = 0; k < 2; k++) out.push(this.blipList[k]); }
}

// The needle tower's legs (round 30, from its builder's place, SEA_SITES.NEEDLE): three pairs of white legs, each a
// run of sloped pieces from a wide foot in to the waist at 58 m and out again under the saucer at 140 m; the two legs
// of a pair spread apart at the foot and under the saucer and touch at the waist. One mesh, made once, always drawn.
function needleGeometry(N) {
    const P = [], PAINT = [0, 0.5, 0.1, 0];
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    const c = Math.cos(N.yaw || 0), s = Math.sin(N.yaw || 0);
    const W = (lx, lz, y) => ({ x: N.x + lx * c + lz * s, y: N.y + y, z: N.z - lx * s + lz * c });
    const piece = (w, a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
        const g = box(w, w, l + w * 0.6, 0xf2f0e8, 0, 0, 0, PAINT);
        e.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
        m.compose(v.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q.setFromEuler(e), one);
        g.applyMatrix4(m); P.push(g);
    };
    // radius and spread of a pair (radians either side of the pair's middle) by height
    const H = [0, 15, 30, 45, 58, 75, 95, 118, 140];
    const R = (h) => (h <= 58 ? 15 - 10.5 * Math.sin((h / 58) * Math.PI / 2) : 4.5 + 6.5 * (1 - Math.cos(((h - 58) / 82) * Math.PI / 2)));
    const SP = (h) => (h <= 58 ? 0.17 * (1 - h / 58) + 0.05 : 0.05 + 0.1 * ((h - 58) / 82));
    for (let k = 0; k < 3; k++) for (const f of [-1, 1]) {
        let prev = null;
        for (const h of H) {
            const a = k * Math.PI * 2 / 3 + 0.5 + f * SP(h), r = R(h), p = W(Math.cos(a) * r, Math.sin(a) * r, h);
            if (prev) piece(2.1, prev, p);
            prev = p;
        }
    }
    // the cross-braces of each pair at the foot and under the saucer, and a ring of struts under the saucer
    for (let k = 0; k < 3; k++) for (const h of [22, 128]) {
        const ends = [-1, 1].map((f) => { const a = k * Math.PI * 2 / 3 + 0.5 + f * SP(h), r = R(h); return W(Math.cos(a) * r, Math.sin(a) * r, h); });
        piece(1.2, ends[0], ends[1]);
    }
    for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.5, a2 = a + 0.25;
        piece(1.0, W(Math.cos(a) * 10.5, Math.sin(a) * 10.5, 138), W(Math.cos(a2) * 17, Math.sin(a2) * 17, 143.5));
    }
    return merge(P);
}

function addNeedle(game, out) {
    const N = SEA_SITES.NEEDLE, w = game.world;
    if (out.needle || !N || !w || !w.scene) return;
    const mat = hintedMaterial(), mesh = new THREE.Mesh(needleGeometry(N), mat);
    mesh.name = 'needle tower legs'; mesh.matrixAutoUpdate = false; mesh.castShadow = true;
    w.scene.add(mesh);
    out.needle = mesh;
}

export default {
    install(game) {
        if (!HERE) return null;
        const out = { ferries: null, wait: 0, needle: null, nwait: 0 };
        game.seattle = out;
        const make = () => { try { if (SEA_SITES.FERRY) out.ferries = new Ferries(game, SEA_SITES.FERRY); } catch (e) { console.warn('Seattle ferries:', e && e.message); out.wait = 1e9; } };
        make();
        return {
            perfName: 'seattle',
            update(dt) {
                // (the needle's place is left by its builder: look for it once a second until it is there)
                if (!out.needle && (out.nwait -= dt) <= 0) { out.nwait = 1; try { addNeedle(game, out); } catch (e) { out.needle = true; console.warn('Seattle needle tower:', e && e.message); } }
                // (the slip is left by the world's builder: if it was not there yet, look again once a second)
                if (!out.ferries) { if ((out.wait -= dt) <= 0) { out.wait = 1; make(); } return; }
                out.ferries.update(dt);
            },
            blips(o) { if (out.ferries) out.ferries.blips(o); },
        };
    },
};
