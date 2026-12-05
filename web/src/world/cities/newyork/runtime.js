// New York (round 23): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities).
//
//   the Liberty Island ferry   a double-ended harbour ferry on a timed loop between the Battery Ferry Terminal and the
//                              pier of Liberty Island (landmarks.js leaves each berth on its hook, def.berth). It lies at
//                              each pier for DOCK seconds and crosses in about three and a half minutes. Anyone on foot can
//                              walk aboard at a pier and ride it (the deck carries them, turning with it); pressing the
//                              enter key by the wheelhouse takes the wheel: the ferry is stolen (the police are told) and
//                              driven like any boat. Left alone far from the player, it goes back to its timetable. Its
//                              route, its berths and the next sailings are on the maps.
//   steam                      the steam stacks and vents of fabric.js let out the game's smoke puffs (game/carfx.js), from
//                              the few nearest the camera.
// Nothing here makes a new object in a frame: the vectors are made once and the map's labels are written once a second.
import * as THREE from 'three';
import { CITY } from '../../../core/city.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { Boat, BOAT_TYPES } from '../../../vehicles/boat.js';
import { merge, box, cyl } from '../../../core/geom.js';
import { waveHeight } from '../../water.js';
import { makeCrowd, setLook, lookDirty } from '../../../game/characters.js';
import { wrapAngle } from '../../../core/rng.js';
import { FERRY_HALF_BEAM, FERRY_HALF_LEN, FERRY_DECK } from './ferrydims.js';
import { STEAM } from './fabric.js';

const HERE = CITY === 'newyork';
export const DOCK = 50;                 // seconds at each pier
const VMAX = 7.2, ACC = 0.32;           // cruising speed (m/s) and how fast it gets there (m/s²)
const SINK = 0.45;                      // how far the hull's origin lies under the water
const DECK_REL = FERRY_DECK + SINK;     // the main deck above the hull's origin
const NAME = 'Liberty Island Ferry';
// the deck a person can stand on (local: x across, z along), and the cabin they walk round
const DECK_X = FERRY_HALF_BEAM - 0.45, DECK_Z = FERRY_HALF_LEN - 0.9, CAB_X = 4.35, CAB_Z = 11.35;

// ---------------------------------------------------------------- the boat
let TYPE = -1;
function ferryType() {
    if (TYPE >= 0) return TYPE;
    TYPE = BOAT_TYPES.length;
    BOAT_TYPES.push({ name: NAME, kind: 'boat', L: FERRY_HALF_LEN * 2, W: FERRY_HALF_BEAM * 2, power: 3200000, mass: 420000, top: 8, turn: 0.2, acc: 1.0, paint: 0xf2f2ee, sink: SINK, seat: [0, DECK_REL + 5.25, 1.2], cam: [64, 21], eye: [0, DECK_REL + 6.6, 2.2] });
    return TYPE;
}

// An original double-ended harbour ferry: a navy hull with a white band, a long cabin with a band of windows, an open
// upper deck, a wheelhouse and a funnel; it reads the same from either end (it never turns round at a pier).
function ferryGeometry() {
    const P = [], L = FERRY_HALF_LEN * 2, B = FERRY_HALF_BEAM * 2, D = DECK_REL;
    const HULL = [0, 0.55, 0.15, 0], WHITE = [0, 0.4, 0.1, 0], GLASS = [0, 0.05, 0.6, 0], STEEL = [0, 0.4, 0.7, 0], GLOW = [0, 0.2, 0, 5];
    // the hull: a middle body and two narrowing ends, dark below and white above
    const body = (len, w, z) => { P.push(box(w, 2.2, len, 0x1d3048, 0, -0.1, z, HULL)); P.push(box(w + 0.02, D - 1.0, len, 0xeeeeea, 0, 1.0 + (D - 1.0) / 2, z, WHITE)); };
    body(L - 8, B, 0);
    for (const e of [-1, 1]) { body(2.2, B - 1.6, e * (L / 2 - 2.9)); body(1.8, B - 4.2, e * (L / 2 - 0.9)); }
    P.push(box(B - 0.2, 0.12, L - 4.6, 0x56645a, 0, D - 0.05, 0, HULL));
    for (const e of [-1, 1]) P.push(box(B - 2.2, 0.12, 3.6, 0x56645a, 0, D - 0.05, e * (L / 2 - 2.6), HULL));
    // railings round the main deck
    for (const e of [-1, 1]) for (const yy of [0.55, 1.05]) P.push(box(0.06, 0.06, L - 3, 0xd8d8d0, e * (B / 2 - 0.08), D + yy, 0, STEEL));
    for (const e of [-1, 1]) for (const yy of [0.55, 1.05]) P.push(box(B - 3.2, 0.06, 0.06, 0xd8d8d0, 0, D + yy, e * (L / 2 - 0.1), STEEL));
    for (let k = -8; k <= 8; k++) for (const e of [-1, 1]) P.push(box(0.05, 1.1, 0.05, 0xd8d8d0, e * (B / 2 - 0.08), D + 0.55, k * 2.05, STEEL));
    // the cabin, its windows and the open deck on its roof
    P.push(box(CAB_X * 2 - 0.7, 2.7, CAB_Z * 2 - 0.7, 0xf4f4f0, 0, D + 1.35, 0, WHITE));
    P.push(box(CAB_X * 2 - 0.66, 1.05, CAB_Z * 2 - 1.2, 0x22384a, 0, D + 1.55, 0, GLASS));
    for (const e of [-1, 1]) P.push(box(CAB_X * 2 - 2.6, 1.0, 0.05, 0x22384a, 0, D + 1.55, e * (CAB_Z - 0.33), GLASS));
    P.push(box(B - 0.6, 0.22, CAB_Z * 2 + 3, 0xe8e8e2, 0, D + 2.8, 0, WHITE));
    for (const e of [-1, 1]) P.push(box(0.06, 0.06, CAB_Z * 2 + 2.6, 0x2a8a7a, e * (B / 2 - 0.4), D + 3.85, 0, STEEL));
    for (const e of [-1, 1]) P.push(box(B - 0.9, 0.06, 0.06, 0x2a8a7a, 0, D + 3.85, e * (CAB_Z + 1.3), STEEL));
    // the wheelhouse (windows all round) and the funnel
    P.push(box(6.2, 2.3, 5.2, 0xf4f4f0, 0, D + 4.05, 1.2, WHITE));
    P.push(box(6.25, 0.95, 5.25, 0x1a2c3a, 0, D + 4.5, 1.2, GLASS));
    P.push(box(6.8, 0.2, 5.8, 0x2a8a7a, 0, D + 5.3, 1.2, HULL));
    P.push(cyl(0.85, 3.0, 0x2a8a7a, 0, D + 4.4, -4.2, HULL, 12));
    P.push(cyl(0.9, 0.5, 0x15181c, 0, D + 6.1, -4.2, HULL, 12));
    // the lights: red to port and green to starboard at both ends, a white one on the mast
    for (const e of [-1, 1]) { P.push(box(0.2, 0.2, 0.2, 0xff2a2a, -(B / 2 - 0.5), D + 3.2, e * (CAB_Z + 0.6), GLOW)); P.push(box(0.2, 0.2, 0.2, 0x2aff4a, B / 2 - 0.5, D + 3.2, e * (CAB_Z + 0.6), GLOW)); }
    P.push(cyl(0.06, 2.4, 0xd0d0d0, 0, D + 6.6, 1.2, STEEL, 6));
    P.push(box(0.22, 0.22, 0.22, 0xfff4d8, 0, D + 7.85, 1.2, GLOW));
    return merge(P);
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Ferry extends Boat {
    constructor(world) {
        super(world, ferryType());
        this.group.remove(this.mesh);
        this.mesh = new THREE.Mesh(ferryGeometry(), this.material);
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        this.spec = { H: DECK_REL / 0.75 };     // (player.js pushFromVehicle: one stands on the deck near its middle)
        this.rental = false;                    // (taking its wheel is a theft)
        this.ferry = true;
        this.mode = 'service';                  // service (on its timetable) | driven | adrift (left by the player)
        // a few passengers standing at the rails (drawn with the boat, as the driver is)
        const crowd = makeCrowd(6);
        crowd.count = 6;
        const SHIRT = [0x2a4a7a, 0xc8202a, 0xe8e8e4, 0x3a3a40, 0xd8a020, 0x2a6a4a], SPOT = [[-4.4, 13], [4.3, 12.2], [-4.3, -13.5], [4.4, -14.2], [-2, 16], [1.6, -16.3]];
        for (let i = 0; i < 6; i++) {
            setLook(crowd, i, { skin: [0xc68c64, 0x8a5a3a, 0xe0b090, 0x5a3a28][i % 4], shirt: SHIRT[i], pants: [0x1d2a44, 0x2e3034, 0x4a4436][i % 3], hair: [0x1a1410, 0x3a2a1a, 0xd0b080][i % 3] });
            const [x, z] = SPOT[i];
            _m.compose(_p.set(x, DECK_REL, z), _q.setFromAxisAngle(_up, Math.atan2(-x, 0.3)), _s);
            crowd.setMatrixAt(i, _m);
        }
        lookDirty(crowd);
        crowd.instanceMatrix.needsUpdate = true;
        this.group.add(crowd);
        this.crowd = crowd;
    }
    // On its timetable the ferry is put where it should be by the timetable itself (Liberty.update); the physics run only
    // while someone drives it or after they have left it.
    step(dt) { if (this.mode === 'service') { this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); return; } super.step(dt); }
    syncVisual(alpha) { if (this.mode === 'service') { this.rider.visible = false; this.material.userData.uState.value.set(1, 0, 0, 0); this.material.userData.uNight.value = this.world.sky.dusk; return; } super.syncVisual(alpha); }
    deckY() { return this.group.position.y + DECK_REL; }
}

// ---------------------------------------------------------------- the route and the timetable
// A route between two berths: out along the first pier's line, a smooth curve across the bay, in along the second's.
// Sampled every 4 m: x, z and the distance along it.
function makeRoute(A, B) {
    const pts = [];
    const side = (b) => [b.x - b.pierEnd[0], b.z - b.pierEnd[1]];
    const sa = side(A), sb = side(B);
    // (the points 70 m off each pier's end, in the berth's lane)
    const a1 = [A.pierEnd[0] + A.out[0] * 70 + sa[0] - A.out[0] * (sa[0] * A.out[0] + sa[1] * A.out[1]), A.pierEnd[1] + A.out[1] * 70 + sa[1] - A.out[1] * (sa[0] * A.out[0] + sa[1] * A.out[1])];
    const b1 = [B.pierEnd[0] + B.out[0] * 70 + sb[0] - B.out[0] * (sb[0] * B.out[0] + sb[1] * B.out[1]), B.pierEnd[1] + B.out[1] * 70 + sb[1] - B.out[1] * (sb[0] * B.out[0] + sb[1] * B.out[1])];
    const line = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 4)); for (let k = pts.length ? 1 : 0; k <= n; k++) pts.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); };
    line([A.x, A.z], a1);
    // the crossing: a Hermite curve leaving along A's line and arriving along B's (inwards)
    const D = Math.hypot(b1[0] - a1[0], b1[1] - a1[1]), m = D * 0.9, n = Math.max(8, Math.ceil(D * 1.1 / 4));
    const t0 = [A.out[0] * m, A.out[1] * m], t1 = [-B.out[0] * m, -B.out[1] * m];
    for (let k = 1; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        pts.push([h00 * a1[0] + h10 * t0[0] + h01 * b1[0] + h11 * t1[0], h00 * a1[1] + h10 * t0[1] + h01 * b1[1] + h11 * t1[1]]);
    }
    line(b1, [B.x, B.z]);
    const s = new Float32Array(pts.length), xs = new Float32Array(pts.length), zs = new Float32Array(pts.length);
    for (let i = 0; i < pts.length; i++) { xs[i] = pts[i][0]; zs[i] = pts[i][1]; s[i] = i ? s[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]) : 0; }
    return { xs, zs, s, len: s[s.length - 1] };
}
// time to sail a route of length L (speed up, cruise, slow down) and the distance covered after t seconds
const legTime = (L) => (L > VMAX * VMAX / ACC ? L / VMAX + VMAX / ACC : 2 * Math.sqrt(L / ACC));
function legDist(L, t) {
    const T = legTime(L), ta = Math.min(VMAX / ACC, T / 2), vm = ACC * ta;
    if (t <= ta) return 0.5 * ACC * t * t;
    if (t >= T - ta) { const r = T - t; return L - 0.5 * ACC * r * r; }
    return 0.5 * ACC * ta * ta + vm * (t - ta);
}

export class Timetable {
    // a: the Battery's berth, b: Liberty Island's
    constructor(a, b, names = ['the Battery', 'Liberty Island']) {
        this.a = a; this.b = b; this.names = names;
        this.route = makeRoute(a, b);
        this.leg = legTime(this.route.len);
        this.period = 2 * (DOCK + this.leg);
    }
    // where the ferry is at time t of the timetable: { x, z, dir, s, phase: 0 at the Battery, 1 sailing out, 2 at the
    // island, 3 sailing back, left: seconds to the next change } written into `o`
    at(t, o) {
        const P = this.period, R = this.route; let u = ((t % P) + P) % P, s, phase;
        if (u < DOCK) { phase = 0; s = 0; o.left = DOCK - u; }
        else if ((u -= DOCK) < this.leg) { phase = 1; s = legDist(R.len, u); o.left = this.leg - u; }
        else if ((u -= this.leg) < DOCK) { phase = 2; s = R.len; o.left = DOCK - u; }
        else { u -= DOCK; phase = 3; s = R.len - legDist(R.len, u); o.left = this.leg - u; }
        // (the point at distance s along the route, and the way it runs there)
        let lo = 0, hi = R.s.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.s[m] <= s) lo = m; else hi = m; }
        const f = Math.max(0, Math.min(1, (s - R.s[lo]) / ((R.s[hi] - R.s[lo]) || 1)));
        o.x = R.xs[lo] + (R.xs[hi] - R.xs[lo]) * f; o.z = R.zs[lo] + (R.zs[hi] - R.zs[lo]) * f;
        o.dir = Math.atan2(R.xs[hi] - R.xs[lo], R.zs[hi] - R.zs[lo]);
        o.s = s; o.phase = phase;
        return o;
    }
    // seconds until the next sailing from the Battery (k 0) or from the island (k 1), from time t
    nextFrom(k, t) { const P = this.period, u = ((t % P) + P) % P, dep = k === 0 ? DOCK : 2 * DOCK + this.leg; return ((dep - u) % P + P) % P; }
}

// ---------------------------------------------------------------- the service: the boat on its timetable, the riders, the maps
const fmt = (sec) => { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${s < 10 ? '0' : ''}${s}`; };

class Liberty {
    constructor(game) {
        this.game = game;
        const L = (id) => (CITY_DEF.landmarks || []).find((l) => l.id === id);
        const A = L('batteryferry'), B = L('liberty');
        this.ok = !!(A && A.berth && B && B.berth);
        if (!this.ok) return;
        this.tt = new Timetable(A.berth, B.berth);
        this.t = 0;                        // the timetable's clock (seconds of play)
        this.boat = new Ferry(game.world);
        this.pose = { x: 0, z: 0, dir: 0, s: 0, phase: 0, left: 0 };
        this.yaw = A.berth.yaw;
        this.last = { x: 0, z: 0, y: 0, yaw: 0, ok: false };
        this.listed = false;
        this.adrift = 0;
        this.onBoard = false;
        this.rides = 0;                    // (for the tests: how many times the player has been carried from one pier to the other)
        this.boardedAt = -1;
        game.scene.add(this.boat.group);
        this.place(0);
        this.list(true);
        // the maps: the boat, the two terminals with their next sailings, the route as a dotted line
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('ferry', { name: 'Ferry', kind: 'ferry', color: '#3ad6c0', icon: 'boat' });
        this.bBoat = { x: 0, z: 0, cat: 'ferry', icon: 'boat', color: '#3ad6c0', size: 5, label: NAME, kind: '' };
        this.bA = { x: A.berth.pierEnd[0], z: A.berth.pierEnd[1], cat: 'ferry', icon: 'boat', color: '#3ad6c0', size: 4.4, label: 'Ferry: the Battery', kind: '' };
        this.bB = { x: B.berth.pierEnd[0], z: B.berth.pierEnd[1], cat: 'ferry', icon: 'boat', color: '#3ad6c0', size: 4.4, label: 'Ferry: Liberty Island', kind: '' };
        this.dots = [];
        const R = this.tt.route;
        for (let d = 40; d < R.len - 40; d += 70) { let i = 0; while (i < R.s.length - 1 && R.s[i] < d) i++; this.dots.push({ x: R.xs[i], z: R.zs[i], cat: 'ferry', icon: 'dot', color: '#3ad6c0', size: 1.4, label: 'Ferry route', kind: 'the Battery to Liberty Island' }); }
        this.labelT = -1;
        this.labels(0);
        // the pause map's line of figures: the ferry's next sailings
        const draw = game.drawPauseMap && game.drawPauseMap.bind(game);
        if (draw) game.drawPauseMap = () => { draw(); try { const el = document.getElementById('pausestats'); if (el) el.insertAdjacentHTML('beforeend', `<span class="chip">Liberty ferry <b>${this.schedule()}</b></span>`); } catch (e) { /* no page */ } };
    }
    // the next sailings, in words (the map's tooltips and the pause screen)
    schedule() {
        if (!this.ok) return '';
        if (this.boat.mode !== 'service') return 'out of service';
        const a = this.tt.nextFrom(0, this.t), b = this.tt.nextFrom(1, this.t);
        return `the Battery in ${fmt(a)}, Liberty Island in ${fmt(b)} (every ${Math.round(this.tt.period / 60)} min)`;
    }
    labels(now) {
        if (Math.floor(now) === this.labelT) return;
        this.labelT = Math.floor(now);
        const svc = this.boat.mode === 'service', ph = this.pose.phase;
        this.bBoat.kind = !svc ? 'out of service' : ph === 0 ? `at the Battery, leaves in ${fmt(this.pose.left)}` : ph === 2 ? `at Liberty Island, leaves in ${fmt(this.pose.left)}` : ph === 1 ? `to Liberty Island, arrives in ${fmt(this.pose.left)}` : `to the Battery, arrives in ${fmt(this.pose.left)}`;
        this.bA.kind = svc ? `to Liberty Island: next sailing in ${fmt(this.tt.nextFrom(0, this.t))}, every ${Math.round(this.tt.period / 60)} min` : 'no sailings: the ferry is out of service';
        this.bB.kind = svc ? `to the Battery: next sailing in ${fmt(this.tt.nextFrom(1, this.t))}, every ${Math.round(this.tt.period / 60)} min` : 'no sailings: the ferry is out of service';
    }
    blips(out) {
        if (!this.ok) return;
        this.bBoat.x = this.boat.group.position.x; this.bBoat.z = this.boat.group.position.z;
        out.push(this.bBoat, this.bA, this.bB);
        for (let i = 0; i < this.dots.length; i++) out.push(this.dots[i]);
    }
    // the boat in the game's list of vehicles only while the player is near (so the game neither steps it nor clears it away far off)
    list(force) {
        const g = this.game, b = this.boat, p = g.playerPos(), near = Math.hypot(b.group.position.x - p.x, b.group.position.z - p.z) < 280 || b.mode !== 'service';
        if (near && (!this.listed || force) && !g.vehicles.includes(b)) { g.vehicles.push(b); this.listed = true; }
        else if (!near && this.listed) { const i = g.vehicles.indexOf(b); if (i >= 0 && g.vehicle !== b) g.vehicles.splice(i, 1); this.listed = false; }
        b.wokeAt = g.realTime;
    }
    // the boat where the timetable has it at time t
    place(t) {
        const b = this.boat, o = this.tt.at(t, this.pose), w = this.game.world;
        // (it keeps the heading nearest the one it had: a double-ended ferry sails either way)
        const d = wrapAngle(o.dir - this.yaw), want = Math.abs(d) > Math.PI / 2 ? wrapAngle(o.dir + Math.PI) : o.dir;
        if (o.phase === 0 || o.phase === 2) this.yaw += wrapAngle((o.phase === 0 ? this.tt.a.yaw : this.tt.b.yaw) - this.yaw + (Math.abs(wrapAngle((o.phase === 0 ? this.tt.a.yaw : this.tt.b.yaw) - this.yaw)) > Math.PI / 2 ? Math.PI : 0)) * 0.05;
        else this.yaw += wrapAngle(want - this.yaw) * 0.08;
        this.yaw = wrapAngle(this.yaw);
        const amp = w.water ? w.water.uniforms.uAmp.value : 1, wt = w.time || 0;
        const bob = waveHeight(o.x, o.z, wt, amp * 0.85) * 0.35;
        b.prevPos.copy(b.pos);
        b.pos.set(o.x, (w.waterLevelAt ? w.waterLevelAt(o.x, o.z) : 0) - SINK + bob, o.z);
        b.yaw = this.yaw;
        b.pitch = Math.sin(wt * 0.7) * 0.006; b.roll = Math.sin(wt * 0.53 + 1) * 0.01;
        b.updateQuat(); b.prevQuat.copy(b.quat);
        b.group.position.copy(b.pos); b.group.quaternion.copy(b.quat);
        b.vel.set((b.pos.x - b.prevPos.x), 0, (b.pos.z - b.prevPos.z));
    }
    update(dt) {
        if (!this.ok) return;
        const g = this.game, b = this.boat, P = g.player;
        const L = this.last;
        // the pose before this frame's move, to carry whoever stands on deck
        if (!L.ok) { L.x = b.group.position.x; L.z = b.group.position.z; L.y = b.group.position.y; L.yaw = b.yaw; L.ok = true; }
        this.t += dt;
        // ---- who has it
        if (g.vehicle === b) { b.mode = 'driven'; this.adrift = 0; }
        else if (b.mode === 'driven') { b.mode = 'adrift'; this.adrift = 0; this.toDeck(); }
        if (b.mode === 'adrift') {
            this.adrift += dt;
            const p = g.playerPos();
            // back to its timetable once nobody is near to see it go (and never with the player on board)
            if (this.adrift > 20 && !this.onBoard && Math.hypot(b.group.position.x - p.x, b.group.position.z - p.z) > 260) { b.mode = 'service'; b.vel.set(0, 0, 0); b.yawRate = 0; this.yaw = b.yaw; }
        }
        // (its speed through the water, for the sound and the wake; a jump of the clock is no speed at all)
        if (b.mode === 'service') { this.place(this.t); b.vel.multiplyScalar(1 / Math.max(dt, 1e-3)); if (!(b.vel.lengthSq() < 144)) b.vel.set(0, 0, 0); }
        this.list(false);
        // ---- whoever stands on deck goes with it
        if (g.mode === 'foot' && P) {
            const c = Math.cos(L.yaw), s = Math.sin(L.yaw), dx = P.pos.x - L.x, dz = P.pos.z - L.z;
            const lx = dx * c - dz * s, lz = dx * s + dz * c, deckOld = L.y + DECK_REL;
            const on = Math.abs(lx) < DECK_X + 0.5 && Math.abs(lz) < DECK_Z + 0.5 && P.pos.y > deckOld - 0.9 && P.pos.y < deckOld + 2.5;
            if (on) {
                const moving = b.mode !== 'service' || this.pose.phase === 1 || this.pose.phase === 3;
                // (the rails while it sails; at a pier one walks off where one likes)
                let nx = lx, nz = lz;
                if (moving) { nx = Math.max(-DECK_X, Math.min(DECK_X, nx)); nz = Math.max(-DECK_Z, Math.min(DECK_Z, nz)); }
                // (round the cabin, not through it)
                if (Math.abs(nx) < CAB_X && Math.abs(nz) < CAB_Z && P.pos.y < deckOld + 2.6) { const ex = CAB_X - Math.abs(nx), ez = CAB_Z - Math.abs(nz); if (ex < ez) nx = Math.sign(nx || 1) * CAB_X; else nz = Math.sign(nz || 1) * CAB_Z; }
                const dyaw = wrapAngle(b.yaw - L.yaw), c2 = Math.cos(b.yaw), s2 = Math.sin(b.yaw), X = b.group.position.x, Z = b.group.position.z;
                P.pos.x = X + nx * c2 + nz * s2; P.pos.z = Z - nx * s2 + nz * c2;
                P.yaw += dyaw;
                if (g.rig && g.mode === 'foot') g.rig.yaw += dyaw;
                const deck = b.group.position.y + DECK_REL;
                if (P.pos.y < deck) { P.pos.y = deck; if (P.vel.y < 0) P.vel.y = 0; P.onGround = true; }
                P.groundOverride = deck;
                if (!this.onBoard) { this.onBoard = true; this.boardedAt = this.pose.phase; }
                // (a ride: on board from one pier until it lies at the other)
                if (this.boardedAt === 0 && this.pose.phase === 2) { this.rides++; this.boardedAt = 2; }
                else if (this.boardedAt === 2 && this.pose.phase === 0) { this.rides++; this.boardedAt = 0; }
            } else if (this.onBoard) { this.onBoard = false; this.boardedAt = -1; }
        } else this.onBoard = false;
        L.x = b.group.position.x; L.z = b.group.position.z; L.y = b.group.position.y; L.yaw = b.yaw;
        this.labels(this.t);
    }
    // the player has just let go of the wheel: they step out of the wheelhouse onto the deck (not ashore, not into the bay)
    toDeck() {
        const g = this.game, P = g.player, b = this.boat;
        if (!P || P.knock > 0) return;      // (thrown out: where the game threw them)
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = CAB_X + 0.4, lz = 2.0;
        P.place(b.group.position.x + lx * c + lz * s, b.group.position.y + DECK_REL, b.group.position.z - lx * s + lz * c, b.yaw);
    }
}

// ---------------------------------------------------------------- the steam
class Steam {
    constructor(game) { this.game = game; this.t = 0; this.list = []; this.listT = 0; }
    update(dt) {
        const g = this.game, fx = g.carFx;
        if (!fx) return;
        if ((this.t -= dt) > 0) return;
        this.t = 0.14;
        const cam = g.camera.position;
        // (the sources of the chunks about, gathered again every two seconds)
        if ((this.listT -= 0.14) <= 0) {
            this.listT = 2;
            this.list.length = 0;
            STEAM.forEach((arr) => { for (let i = 0; i < arr.length; i++) { const p = arr[i]; if (Math.abs(p.x - cam.x) < 90 && Math.abs(p.z - cam.z) < 90) this.list.push(p); } });
        }
        let n = 0;
        for (let i = 0; i < this.list.length && n < 6; i++) {
            const p = this.list[i], d = Math.hypot(p.x - cam.x, p.z - cam.z);
            if (d > 75) continue;
            n++;
            const r = Math.random;
            if (p.k) fx.puff(p.x + (r() - 0.5) * 0.2, p.y, p.z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, 1.6 + r() * 0.8, (r() - 0.5) * 0.3, 0, 0.75 + r() * 0.4);
            else fx.puff(p.x + (r() - 0.5) * 1.2, p.y, p.z + (r() - 0.5) * 0.8, (r() - 0.5) * 0.2, 0.9 + r() * 0.5, (r() - 0.5) * 0.2, 0, 0.6 + r() * 0.35);
        }
    }
}

export default {
    install(game) {
        if (!HERE) return null;
        let ferry = null, steam = null;
        try { ferry = new Liberty(game); } catch (e) { console.warn('New York ferry:', e && e.message); }
        try { steam = new Steam(game); } catch (e) { console.warn('New York steam:', e && e.message); }
        game.newyork = { ferry, steam };
        return { perfName: 'newyork', update(dt) { if (ferry) ferry.update(dt); if (steam) steam.update(dt); }, blips(out) { if (ferry) ferry.blips(out); } };
    },
};
