// Explosives and launchers (README "Explosives and launchers"): the M67 grenade (hold to
// cook, overhand or underhand), the pipe bomb, smoke, stun and tear gas grenades, C-4 and
// sticky bombs set off by a remote (I), proximity mines, the satchel charge with its
// timer, and the three launchers (RPG-7, the homing launcher, the M32). Everything that
// goes off goes through game.destruction.blast() (buildings, glass, people, cars, fire,
// the helicopter), scaled per item; this file adds what a blast does on top: cars blown
// up into burning wrecks, officers hurt, a scorch on the ground or the wall, the shock
// in the camera, the crime on the record.
//
// What it costs: every object in flight or lying armed comes from one pool of 24 meshes
// (the guns' own shared material: no new program), the smoke and gas clouds from one
// pool of camera-facing cards (the destruction smoke's own shader), the throw arc from
// one instanced mesh, blinking lights and trails from the gun effects' pools. No light
// of its own: a blast borrows the destruction's one lamp like every other blast.
//
//   game.ordnance.boom(x, y, z, kind, { byPlayer })    kind: an EX key below
//   game.ordnance.blocks(ax, ay, az, bx, by, bz)       true if smoke or gas is in the way
//   game.ordnance.cloudAt(x, z, pad)                   the cloud over (x, z), or null
//   game.ordnance.detonate(all)                        the remote: every charge, or the next sticky bomb
//   game.ordnance.placed(ex)                           how many of a kind are lying armed

import { MINI as MINI_ED } from '../core/edition.js';
import * as THREE from 'three';
import { gunParts, gunGeometry, gunMaterial, GUN_SCALE } from './gunmesh.js';
import { gunOf } from './weapondata.js';
import { CALIBRES } from '../data/guns.js';
import { box, cyl, merge } from '../core/geom.js';
import { Puffs } from './destructfx.js';
import { HOLE } from './gunfx.js';
import { prebuild } from '../vehicles/carprebuild.js';

// How each thing behaves. energy (kJ) and radius go to destruction.blast; fuse in seconds
// (a pair: a random fuse between them); max: how many can lie armed at once.
// (r15 polish) A traffic car is made a physics car by a blast only when its full body is grown already
// (vehicles/carprebuild.js; within 120 m of the camera it nearly always is). Otherwise its body was grown
// in that frame: 70-150 ms. It is asked for at once and the car is left as it is this time.
const URGENT = { whole: false, urgent: true };
function bodyReady(a) { return prebuild.want(a.kind, 0, URGENT); }      // (a traffic agent; a parked car is asked for the same way below)

export const EX = {
    frag: { gun: 'm67', cal: 'frag', name: 'M67 grenade', fuse: 4.0, cook: true, energy: 560, radius: 8 },
    pipe: { gun: 'pipebomb', cal: 'pipe', name: 'Pipe bomb', fuse: [1.6, 3.4], cook: true, energy: 380, radius: 6, shrapnel: 12 },
    smoke: { gun: 'm18', cal: 'smoke', name: 'Smoke grenade', fuse: 1.5, cloud: 'smoke' },
    flash: { gun: 'm84', cal: 'stun', name: 'Stun grenade', fuse: 1.5 },
    gas: { gun: 'teargas', cal: 'gas', name: 'Tear gas', fuse: 1.5, cloud: 'gas' },
    c4: { gun: 'c4', cal: 'c4', name: 'C-4', remote: true, stick: true, energy: 1900, radius: 11.5, max: 5 },
    sticky: { gun: 'sticky', cal: 'sticky', name: 'Sticky bomb', remote: true, stick: true, energy: 900, radius: 8, max: 5 },
    mine: { gun: 'proxmine', cal: 'mine', name: 'Proximity mine', place: true, energy: 1200, radius: 8.5, max: 6, arm: 2 },
    satchel: { gun: 'satchel', cal: 'satchel', name: 'Satchel charge', place: true, timer: 10, energy: 2700, radius: 13.5, max: 3 },
    rocket: { name: 'RPG-7 rocket', energy: 2500, radius: 9.5, speed: 72 },
    homing: { name: 'Homing rocket', energy: 2500, radius: 9.5, speed: 60 },
    gl: { name: '40 mm grenade', energy: 650, radius: 6.5, speed: 52 },
};
const POOL = 24, ARC_DOTS = 26, CLOUDS = { low: 3, medium: 4, high: 4, ultra: 4 }, CARDS = { low: 5, medium: 7, high: 9, ultra: 10 };
const CLOUD_LIFE = { smoke: 25, gas: 18 }, CLOUD_R = { smoke: 7.5, gas: 6.5 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const KEYS = Object.keys(EX);

export class Ordnance {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.hit = { t: 0, kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false };
        this.low = (game.quality && game.quality.name) === 'low';
        // meshes: the catalogue's own shapes, the launchers' rounds made here
        this.geos = {};
        for (const k of KEYS) if (EX[k].gun && gunOf(EX[k].gun)) this.geos[k] = gunGeometry(gunParts(gunOf(EX[k].gun), {}));      // (round 15: the Mini edition keeps one grenade)
        this.geos.remote = gunGeometry(gunParts({ id: '_remote', melee: true, mesh: { t: 'remote' } }, {}));
        const OL = 0x5a6248, H = [0, 0.7, 0.1, 0], HM = [0, 0.4, 0.6, 0];
        this.geos.rocket = merge([cyl(0.034, 0.5, OL, 0, 0, -0.15, H, 10, Math.PI / 2), cyl(0.05, 0.16, OL, 0, 0, 0.17, H, 10, Math.PI / 2), cyl(0.05, 0.16, OL, 0, 0, 0.33, H, 10, Math.PI / 2, 0, 0, 0.01), box(0.12, 0.004, 0.06, 0x30343a, 0, 0, -0.38, HM), box(0.004, 0.12, 0.06, 0x30343a, 0, 0, -0.38, HM)]);
        this.geos.homing = merge([cyl(0.045, 0.9, 0xd8dade, 0, 0, 0, H, 10, Math.PI / 2), cyl(0.045, 0.12, 0x30343a, 0, 0, 0.5, H, 10, Math.PI / 2, 0, 0, 0.012), box(0.16, 0.004, 0.08, 0x30343a, 0, 0, -0.38, HM), box(0.004, 0.16, 0.08, 0x30343a, 0, 0, -0.38, HM)]);
        this.geos.gl = merge([cyl(0.02, 0.05, 0xb8a040, 0, 0, 0, HM, 8, Math.PI / 2), cyl(0.02, 0.04, 0x3a4229, 0, 0, 0.04, H, 8, Math.PI / 2, 0, 0, 0.012)]);
        const mat = gunMaterial();
        this.pool = [];
        for (let i = 0; i < POOL; i++) {
            const m = new THREE.Mesh(this.geos.frag, mat);
            m.visible = false; m.frustumCulled = false; m.castShadow = false;
            m.name = 'ordnance:item';
            game.scene.add(m);
            this.pool.push({ i, mesh: m, live: false, pos: m.position, vel: new THREE.Vector3(), q: new THREE.Quaternion() });
        }
        this.remote = new THREE.Mesh(this.geos.remote, mat);
        this.remote.visible = false; this.remote.frustumCulled = false; this.remote.name = 'ordnance:remote';
        game.scene.add(this.remote);
        // the dotted arc while a throw is being aimed
        const dotMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, fog: false });
        this.arc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), dotMat, ARC_DOTS);
        this.arc.count = 0; this.arc.visible = false; this.arc.frustumCulled = false; this.arc.renderOrder = 4; this.arc.name = 'ordnance:arc';
        game.scene.add(this.arc);
        // clouds of smoke and gas: camera-facing cards (destruction's own smoke shader)
        const cap = CLOUDS.ultra * CARDS.ultra;
        this.cards = new Puffs(game.scene, cap, false);
        this.cards.mesh.name = 'ordnance:clouds';
        this.cards.mesh.renderOrder = 5;
        this.clouds = [];
        // the screen going white (a stun grenade seen) and yellow (in the gas)
        this.white = document.createElement('div');
        this.white.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;background:#fff;opacity:0;transition:none';
        this.white.id = 'flashwhite';
        document.body.appendChild(this.white);
        this.whiteT = 0; this.whiteLen = 1; this.gasK = 0; this.whiteKey = -1;
        this.flares = [];
        this.reset();
        game.ordnance = this;
    }

    setQuality(name) { this.low = name === 'low'; }

    reset() {
        for (const it of this.pool) { it.live = false; it.mesh.visible = false; }
        this.clouds.length = 0; this.flares.length = 0;
        this.cook = null; this.style = 'over'; this.seq = 0;
        this.lock = { t: 0, cand: null, kind: null, target: null, locked: false, tick: 0, beep: 0 };
        this.remoteT = 0; this.copT = 12; this.copLive = 0;
        this.arc.visible = false; this.whiteT = 0; this.gasK = 0; this.whiteKey = -1;
        if (this.white) this.white.style.opacity = '0';
        this.stats = { thrown: 0, placed: 0, booms: 0, inHand: 0, launched: 0, flares: 0, maxBoomMs: 0 };
        this.lastBoom = null;
    }

    // ------------------------------------------------------------------ what is carried
    get L() { return this.game.loadouts[this.game.who]; }
    count(ex) { const L = this.L; return L ? L.ammo[EX[ex].cal] || 0 : 0; }
    take(ex) { const L = this.L; if (!L || (L.ammo[EX[ex].cal] || 0) <= 0) return false; L.addAmmo(EX[ex].cal, -1); this.game.weapons.hudKey = ''; return true; }
    placed(ex) { let n = 0; for (const it of this.pool) if (it.live && it.ex === ex && it.state !== 'fly') n++; return n; }
    // (N on foot does not also zoom the minimap while a grenade is carried: game.js)
    canThrow() {
        const W = this.game.weapons;
        return (W.stats.ex && this.count(W.stats.ex) > 0) || this.count('frag') > 0;
    }
    // Hand grenades kept the old way (a save from before, a mission handing them out) join the pocket.
    migrate() {
        const g = this.game, n = g.progress && g.progress.grenades;
        if (!(n > 0)) return;
        const L = this.L;
        if (!L) return;
        if (!L.has('m67')) { L.give('m67', 0); }
        L.addAmmo('frag', n);
        g.progress.grenades = 0;
        g.weapons.hudKey = '';
    }

    // ------------------------------------------------------------------ in the hand
    // Called by weapons.js every frame an explosive is in hand and can be used.
    use(W, st, fire, pressed) {
        const ex = st.ex, d = EX[ex];
        if (!d) return;
        if (pressed) this.press(ex, 'mouse');
        if (!fire && this.cook && this.cook.src === 'mouse') this.release();
        void W;
    }
    press(ex, src) {
        const g = this.game, d = EX[ex];
        if (this.cook || this.coolT > 0) return;
        if (this.count(ex) <= 0) { g.ui.message(`No ${CALIBRES[d.cal].name} left: Harbor Arms sells them`, 2.5); g.weapons.routeToShop(); return; }
        if (d.remote || d.place) {
            const n = this.placed(ex) + this.flying(ex);
            if (n >= d.max) { g.ui.message(d.remote ? `${d.max} ${d.name} charges are out: I sets them off` : `${d.max} are down already`, 2.5); return; }
            this.putDown(ex);
            return;
        }
        // a grenade: the pin out, the fuse runs while it is held (cooked) for those that cook
        const fuse = Array.isArray(d.fuse) ? d.fuse[0] + Math.random() * (d.fuse[1] - d.fuse[0]) : d.fuse;
        this.cook = { ex, src, t: 0, fuse, beep: 0 };
        if (g.audio && g.audio.ok) g.audio.at(g.player.pos).burst(0.12, 3800, 0.04, 'bandpass', 3);      // the pin
    }
    flying(ex) { let n = 0; for (const it of this.pool) if (it.live && it.ex === ex && it.state === 'fly') n++; return n; }
    release() {
        const c = this.cook;
        if (!c) return;
        this.cook = null;
        if (!this.take(c.ex)) return;
        const d = EX[c.ex];
        this.throwOne(c.ex, d.cook ? Math.max(0.05, c.fuse - c.t) : c.fuse, this.style === 'under');
    }
    toggleStyle() {
        this.style = this.style === 'over' ? 'under' : 'over';
        this.game.ui.message(this.style === 'over' ? 'Throw: overhand (far)' : 'Throw: underhand (a short lob)', 1.5);
        this.game.weapons.hudKey = '';
    }

    // Where a throw starts and how fast it leaves the hand.
    throwStart(under, out, vel) {
        const g = this.game, p = g.player;
        g.camera.getWorldDirection(_f);
        const yaw = g.rig ? g.rig.yaw : p.yaw;
        out.set(p.pos.x + Math.sin(yaw) * 0.45 + Math.cos(yaw) * 0.2, p.pos.y + (under ? 1.0 : 1.7), p.pos.z + Math.cos(yaw) * 0.45 - Math.sin(yaw) * 0.2);
        const sp = under ? 8.5 : 17, lift = under ? 3.2 : 4.2;
        vel.set(_f.x * sp, Math.max(-0.4, _f.y) * sp + lift, _f.z * sp);
        if (p.vel) { vel.x += p.vel.x * 0.6; vel.z += p.vel.z * 0.6; }
        return vel;
    }

    throwOne(ex, fuse, under, from = null, vel = null, byPlayer = true) {
        const g = this.game, it = this.alloc();
        if (!it) return null;
        it.ex = ex; it.kind = ex; it.state = 'fly'; it.fuse = fuse; it.t = 0; it.byPlayer = byPlayer; it.seen = false; it.stuck = null; it.rest = 0;
        it.mesh.geometry = this.geos[ex];
        if (from) { it.pos.copy(from); it.vel.copy(vel); } else this.throwStart(under, it.pos, it.vel);
        it.spin = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 14);
        it.mesh.visible = true;
        if (byPlayer) {
            const W = g.weapons, p = g.player;
            W.swingSeq = (W.swingSeq || 0) + 1; W.swingClip = under ? 'give' : 'throw';
            p.yaw = g.rig.yaw;
            this.coolT = 0.45;
            this.stats.thrown++;
            if (g.audio && g.audio.ok) g.audio.at(it.pos).burst(0.1, 900, 0.18, 'bandpass', 0.8);
        }
        return it;
    }

    // C-4 and sticky bombs: on the surface looked at within reach, or tossed; mines and the
    // satchel charge on the ground in front.
    putDown(ex) {
        const g = this.game, W = g.weapons, d = EX[ex], p = g.player;
        g.camera.getWorldDirection(_f);
        W.rayStart(_o, _f);
        W.solidCast = true;
        const H = W.cast(_o.x, _o.y, _o.z, _f.x, _f.y, _f.z, 3.2, this.hit);
        W.solidCast = false;
        if (!this.take(ex)) return;
        this.coolT = 0.5;
        W.swingSeq = (W.swingSeq || 0) + 1; W.swingClip = 'give';
        p.yaw = g.rig.yaw;
        const reach = H.kind && H.kind !== 'water' && H.kind !== 'heli' && Math.hypot(H.x - p.pos.x, H.z - p.pos.z) < 2.6;
        if (d.stick && !reach) {
            // tossed: it sticks where it lands
            const it = this.throwOne(ex, 1e9, true);
            if (it) it.state = 'fly';
            return;
        }
        if (!(reach && (d.stick || Math.abs(H.ny) > 0.6))) {
            const yaw = g.rig.yaw, x = p.pos.x + Math.sin(yaw) * 0.8, z = p.pos.z + Math.cos(yaw) * 0.8;
            H.kind = 'ground'; H.ref = null; H.x = x; H.z = z; H.y = W.surfaceY(x, z, p.pos.y + 0.5); H.nx = 0; H.ny = 1; H.nz = 0;
        }
        const it = this.placeAt(ex, H);
        if (!it) return;
        const n = this.placed(ex);
        if (!g.ui) return;
        const msg = d.remote ? `${d.name} placed (${n} of ${d.max}): I sets ${n > 1 ? 'them' : 'it'} off${ex === 'sticky' ? ', Shift+I one at a time' : ''}` : ex === 'mine' ? 'Mine down: it arms in two seconds' : `Satchel charge down: ${d.timer} seconds. Run`;
        g.ui.message(msg, 2.5);
        if (g.audio && g.audio.ok) g.audio.at(it.pos).burst(0.15, 1200, 0.06, 'bandpass', 2);
    }

    // Put one down where a ray met something (H: what weapons.cast() returns).
    placeAt(ex, H, byPlayer = true) {
        if (!EX[ex] || !this.geos[ex]) return null;
        const it = this.alloc();
        if (!it) return null;
        it.ex = ex; it.kind = ex; it.t = 0; it.byPlayer = byPlayer; it.seen = false; it.stuck = null;
        it.mesh.geometry = this.geos[ex]; it.mesh.visible = true;
        it.vel.set(0, 0, 0);
        this.stick(it, H);
        this.settle(it);
        this.stats.placed++;
        return it;
    }

    // Fixed where it was put: on the ground, a wall, a car (it goes where the car goes), a person.
    stick(it, H) {
        const g = this.game;
        it.state = 'stuck';
        it.pos.set(H.x, H.y, H.z);
        let ref = H.ref, type = H.kind;
        if (type === 'agent' && g.traffic) { const car = g.traffic.toPhysics(ref, g); car.controls.brake = 0; ref = car; type = 'vehicle'; }
        const s = it.stuck = { type, ref, n: new THREE.Vector3(H.nx || 0, H.ny || 1, H.nz || 0), l: new THREE.Vector3(), ln: new THREE.Vector3() };
        it.pos.addScaledVector(s.n, 0.03);
        if (type === 'vehicle' && ref.group) {
            ref.group.updateMatrixWorld();
            s.l.copy(it.pos); ref.group.worldToLocal(s.l);
            _q.copy(ref.group.quaternion).invert();
            s.ln.copy(s.n).applyQuaternion(_q);
        } else if (type === 'ped' || type === 'officer') { s.l.set(it.pos.x - ref.x, it.pos.y - ref.y, it.pos.z - ref.z); }
        else s.type = 'static';
        it.vel.set(0, 0, 0);
        it.armT = 0; it.beepT = 0; it.blinkT = 0; it.seq = ++this.seq; it.left = false;
        if (it.ex === 'satchel') it.fuse = EX.satchel.timer;
        // (people who see it put down near them move away)
        if (!it.seen && g.peds) { it.seen = true; g.peds.scare(it.pos, it.ex === 'mine' ? 6 : 10); }
    }
    // A stuck thing's place and turn from what it is on.
    settle(it) {
        const s = it.stuck;
        if (!s) return;
        let n = s.n;
        if (s.type === 'vehicle') {
            const v = s.ref;
            if (!v.group || (this.game.vehicles.indexOf(v) < 0)) { s.type = 'static'; }
            else { it.pos.copy(s.l); v.group.localToWorld(it.pos); n = _w.copy(s.ln).applyQuaternion(v.group.quaternion); s.n.copy(n); }
        } else if (s.type === 'ped' || s.type === 'officer') {
            const p = s.ref, list = s.type === 'ped' ? this.game.peds && this.game.peds.list : this.game.officers && this.game.officers.list;
            if (!list || list.indexOf(p) < 0) s.type = 'static';
            else it.pos.set(p.x + s.l.x, p.y + s.l.y - (p.down || 0) * 1.0, p.z + s.l.z);
        }
        it.mesh.quaternion.setFromUnitVectors(_up, n);
        it.mesh.updateMatrix();
    }

    alloc() {
        let best = null;
        for (const it of this.pool) if (!it.live) { best = it; break; }
        if (!best) return null;
        best.live = true;
        return best;
    }
    free(it) { it.live = false; it.mesh.visible = false; it.stuck = null; it.target = null; it.armed = false; it.wet = false; if (it.cop) { it.cop = false; this.copLive = 0; } }

    // ------------------------------------------------------------------ launchers
    // From weapons.js fire(): the round leaves the muzzle along the view.
    launch(W, st, muz, dir) {
        const g = this.game, kind = st.launch === 'grenade' ? 'gl' : st.launch, d = EX[kind];
        const it = this.alloc();
        if (!it) return;
        it.ex = null; it.kind = kind; it.state = 'fly'; it.t = 0; it.byPlayer = true; it.stuck = null; it.smokeT = 0; it.flareSeen = false;
        it.mesh.geometry = this.geos[kind]; it.mesh.visible = true;
        it.pos.copy(muz).addScaledVector(dir, 0.3);
        it.vel.copy(dir).multiplyScalar(d.speed);
        it.target = kind === 'homing' && this.lock.locked ? this.lock.target : null;
        it.mesh.quaternion.setFromUnitVectors(_z, dir);
        this.stats.launched++;
        // the back blast: smoke and a flash behind the player
        const fx = W.fx;
        if (kind !== 'gl') {
            for (let k = 0; k < 5; k++) fx.puff(muz.x - dir.x * (1.2 + k * 0.5), muz.y - dir.y * (1.2 + k * 0.5), muz.z - dir.z * (1.2 + k * 0.5), 0xc8c4bc, 0.5 + k * 0.15, 1.6, 0.55, 3.2, 0.3);
            fx.flash(muz.x - dir.x * 1.0, muz.y - dir.y * 1.0, muz.z - dir.z * 1.0, -dir.x, -dir.y, -dir.z, 1.1, 0.08);
            g.rig.addShake(0.35);
        }
        if (g.audio && g.audio.ok) {
            const A = g.audio.at(muz);
            if (kind === 'gl') { A.burst(0.5, 260, 0.18, 'lowpass', 0.8); A.burst(0.25, 1400, 0.05, 'bandpass', 1.2); }
            else { A.burst(0.9, 180, 0.5, 'lowpass', 0.7); A.burst(0.6, 1200, 0.9, 'bandpass', 0.6); A.burst(0.35, 4200, 0.4, 'highpass', 0.6); }
        }
        if (kind === 'homing') { this.lock.locked = false; this.lock.t = 0; this.lock.cand = null; W.hudKey = ''; }
        if (g.peds) g.peds.scare(muz, 30);
    }
    // The line under the launcher's name: its round and, for the homing launcher, the lock.
    launcherLine(st) {
        const name = CALIBRES[st.cal].name;
        if (st.launch !== 'homing') return `${st.kind} · ${name}`;
        const L = this.lock;
        return L.locked ? `LOCKED on ${L.label} · fire` : L.cand ? `Locking on ${L.label}...` : `${name} · hold the sights on a vehicle for a second to lock on`;
    }

    // ------------------------------------------------------------------ the remote
    // I: every C-4 charge and sticky bomb at once; Shift+I: the next sticky bomb.
    detonate(all = true) {
        const g = this.game;
        const list = this.pool.filter((it) => it.live && EX[it.ex] && EX[it.ex].remote && it.state === 'stuck').sort((a, b) => a.seq - b.seq);
        if (!list.length) { if (this.count('c4') + this.count('sticky') > 0) g.ui.message('Nothing placed to set off', 1.5); return 0; }
        const go = all ? list : [list.find((it) => it.ex === 'sticky') || list[0]];
        // (a few hundredths of a second apart: five at once are five frames' work, not one)
        go.forEach((it, k) => { it.state = 'go'; it.fuse = 0.05 + k * 0.06; });
        this.remoteT = 0.9;
        if (g.audio && g.audio.ok) { g.audio.at(g.player.pos).tone(1800, 0.06, 0.08, 'square'); }
        return go.length;
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const W = game.weapons, input = game.input, P = game.player;
        this.migrate();
        this.coolT = Math.max(0, (this.coolT || 0) - dt);
        const t0 = performance.now();
        const playing = game.state === 'playing';
        if (playing) this.pumpWrecks(dt, game);
        const onFoot = playing && game.mode === 'foot' && W.armed();
        // keys: N throws (the explosive in hand, or a grenade from the pocket); I sets off
        if (playing && input.consume('detonate')) this.detonate(!(input.keys && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'))));
        if (onFoot && !(game.range && game.range.active) && input.consume('throw')) {
            const ex = W.stats.ex && this.count(W.stats.ex) > 0 ? W.stats.ex : this.count('frag') > 0 ? 'frag' : null;
            if (ex) this.press(ex, 'key');
            else game.ui.message('No grenades: Harbor Arms sells them', 2);
        }
        if (this.cook && this.cook.src === 'key' && !(input.down && input.down('KeyN'))) this.release();
        // (the button let go, or another weapon taken, while the explosive in hand was held: it is thrown)
        if (this.cook && this.cook.src === 'mouse' && (input.state.fire <= 0.5 || W.stats.ex !== this.cook.ex)) this.release();
        // the fuse in the hand
        if (this.cook) {
            const c = this.cook, d = EX[c.ex];
            if (!onFoot) { this.cook = null; }
            else if (d.cook) {
                c.t += dt;
                const left = c.fuse - c.t;
                c.beep -= dt;
                if (c.beep <= 0 && game.audio && game.audio.ok) { c.beep = left < 1.2 ? 0.25 : 1; game.audio.at(P.pos).tone(left < 1.2 ? 2200 : 1500, 0.05, 0.05, 'square'); }
                if ((game.realTime * 10 | 0) !== this.fuseTick) {
                    this.fuseTick = game.realTime * 10 | 0; W.hudKey = '';
                    // (a grenade from the pocket with a gun in hand: the fuse on the message line)
                    if (W.stats.ex !== c.ex && this.fuseTick % 3 === 0) game.ui.message(`${d.name}: ${Math.max(0, left).toFixed(1)} s`, 0.5);
                }
                if (left <= 0) {
                    // held too long
                    this.cook = null;
                    this.take(c.ex);
                    this.stats.inHand++;
                    game.ui.message('It went off in your hand', 3);
                    const yaw = game.rig.yaw;
                    this.boom(P.pos.x + Math.sin(yaw) * 0.4, P.pos.y + 1.2, P.pos.z + Math.cos(yaw) * 0.4, c.ex, { byPlayer: true });
                }
            }
        }
        this.drawArc(onFoot && W.stats.ex && !EX[W.stats.ex].place && (this.cook || (input.state.aim > 0.5 && !EX[W.stats.ex].remote)));
        this.updateLock(dt, game, onFoot);
        // things in flight, lying armed, stuck (at most one charge set off by the remote, a mine or a timer goes off a frame:
        // five at once are five frames' work, whatever the frame rate)
        this.frameBooms = 0;
        for (const it of this.pool) if (it.live) this.step(it, dt, game);
        this.updateFlares(dt, game);
        this.updateClouds(dt, game);
        this.copsThrow(dt, game);
        // the remote in the hand for a moment after it is pressed
        if (this.remoteT > 0) {
            this.remoteT -= dt;
            const yaw = P.yaw;
            this.remote.visible = this.remoteT > 0 && game.mode === 'foot' && game.rig.mode !== 1;
            this.remote.position.set(P.pos.x + Math.sin(yaw) * 0.32 - Math.cos(yaw) * 0.12, P.pos.y + 1.22, P.pos.z + Math.cos(yaw) * 0.32 + Math.sin(yaw) * 0.12);
            this.remote.rotation.set(-0.9, yaw, 0, 'YXZ');
        }
        // the screen: white after a stun grenade, a yellow haze in the gas
        if (this.whiteT > 0) this.whiteT = Math.max(0, this.whiteT - Math.min(0.1, game.frameDt || dt));
        const wv = Math.max(this.whiteT > 0 ? Math.min(1, this.whiteT / Math.max(0.5, this.whiteLen * 0.55)) : 0, this.gasK * 0.22);
        const wk = Math.round(wv * 40);
        if (wk !== this.whiteKey) { this.whiteKey = wk; this.white.style.opacity = String(wk / 40); this.white.style.background = this.whiteT > 0 ? '#fff' : '#e8e2a0'; }
        const ms = performance.now() - t0;
        if (ms > (this.stats.maxMs || 0)) this.stats.maxMs = ms;
    }

    // One object: in flight, rolling, lying armed, stuck to something.
    step(it, dt, game) {
        const W = game.weapons, d = EX[it.kind];
        it.t += dt;
        if (it.state === 'fly') {
            const v = it.vel, p = it.pos;
            const rocket = it.kind === 'rocket' || it.kind === 'homing';
            if (rocket) this.steer(it, dt, game);
            else v.y -= (it.kind === 'gl' ? 9.8 : 12) * dt;
            const sp = v.length();
            if (sp > 0.05) {
                const H = W.cast(p.x, p.y, p.z, v.x / sp, v.y / sp, v.z / sp, sp * dt + 0.06, this.hit);
                const hitIt = H.kind && !(H.kind === 'officer' && !it.byPlayer && it.t < 0.4);
                if (hitIt) {
                    if (rocket || it.kind === 'gl') {
                        // goes off on what it meets (a rocket straight into a car blows it up)
                        p.set(H.x - v.x / sp * 0.15, H.y - v.y / sp * 0.15, H.z - v.z / sp * 0.15);
                        if (H.kind === 'water') { W.sound.hit('water', 1); W.fx.burst(H.x, H.y, H.z, 0, 1, 0, 24, 0xdfefff, 8, 0.05, 9.8, 1.2, 0.5); this.free(it); return; }
                        this.boom(p.x, p.y, p.z, it.kind, { byPlayer: it.byPlayer, n: H, direct: H.kind === 'vehicle' || H.kind === 'agent' ? H.ref : null, directKind: H.kind });
                        this.free(it);
                        return;
                    }
                    if (d && d.stick && H.kind !== 'water' && H.kind !== 'heli') { this.stick(it, H); this.settle(it); return; }
                    if (H.kind === 'water') { W.sound.hit('water', 0.6); it.wet = true; }
                    // a bounce: off the surface, losing most of the speed into it
                    p.set(H.x - v.x / sp * 0.06, H.y - v.y / sp * 0.06, H.z - v.z / sp * 0.06);
                    const nx = H.nx || 0, ny = H.ny || 0, nz = H.nz || 0, vn = v.x * nx + v.y * ny + v.z * nz;
                    if (vn < 0) { v.x -= 1.45 * vn * nx; v.y -= 1.45 * vn * ny; v.z -= 1.45 * vn * nz; }
                    v.multiplyScalar(H.kind === 'ped' || H.kind === 'officer' ? 0.25 : 0.55);
                    if (sp > 3 && game.audio && game.audio.ok) game.audio.at(p).burst(Math.min(0.2, sp * 0.02), 1800, 0.04, 'bandpass', 2);
                    if (!it.seen) { it.seen = true; if (game.peds) game.peds.scare(p, d && d.cloud ? 8 : 14); }
                } else p.addScaledVector(v, dt);
            }
            if (rocket) {
                it.mesh.quaternion.setFromUnitVectors(_z, _v.copy(v).normalize());
                it.smokeT -= dt;
                if (it.smokeT <= 0) {
                    it.smokeT = this.low ? 0.05 : 0.03;
                    W.fx.puff(p.x - _v.x * 0.5, p.y - _v.y * 0.5, p.z - _v.z * 0.5, 0xd8d4cc, 0.18, this.low ? 1.4 : 2.2, 0.5, 4, 0.25);
                }
                W.fx.flash(p.x - _v.x * 0.45, p.y - _v.y * 0.45, p.z - _v.z * 0.45, -_v.x, -_v.y, -_v.z, 0.45, 0.03);
                // the whoosh as it passes
                it.whoosh = (it.whoosh || 0) - dt;
                if (it.whoosh <= 0 && game.audio && game.audio.ok) { it.whoosh = 0.12; game.audio.at(p).burst(0.35, 700 + Math.random() * 400, 0.2, 'bandpass', 0.7, 0, 'small'); }
                if (it.t > 7) { this.boom(p.x, p.y, p.z, it.kind, { byPlayer: it.byPlayer }); this.free(it); }
                return;
            }
            if (it.kind === 'gl') { it.mesh.quaternion.setFromUnitVectors(_z, _v.copy(v).normalize()); if (it.t > 8) this.free(it); return; }
            // on the ground: it rolls and stops
            const gy = W.surfaceY(p.x, p.z, p.y + 0.3) + 0.05;
            if (p.y < gy) {
                p.y = gy;
                if (v.y < 0) v.y = v.y < -2 ? -v.y * 0.3 : 0;
                const fr = Math.max(0, 1 - dt * 2.6);
                v.x *= fr; v.z *= fr;
                if (!it.seen) { it.seen = true; if (game.peds) game.peds.scare(p, d && d.cloud ? 8 : 14); }
            }
            const roll = Math.hypot(v.x, v.z);
            if (it.spin) { it.mesh.rotation.x += it.spin.x * dt * Math.min(1, roll / 3 + 0.2); it.mesh.rotation.z += it.spin.z * dt * Math.min(1, roll / 3 + 0.2); }
            if (it.t > 20 && it.fuse > 1e8) { this.free(it); return; }
            // the fuse
            if (it.fuse < 1e8) {
                it.fuse -= dt;
                if (it.fuse <= 0) this.goOff(it, game);
            }
            return;
        }
        // stuck or lying: follow what it is on
        this.settle(it);
        if (it.state === 'go') {
            it.fuse -= dt;
            if (it.fuse <= 0 && this.frameBooms < 1) { this.frameBooms++; this.goOff(it, game); }
            return;
        }
        if (it.ex === 'mine') {
            it.armT += dt;
            const P = game.playerPos();
            const dp = Math.hypot(P.x - it.pos.x, P.z - it.pos.z);
            if (dp > 4) it.left = true;
            if (it.armT >= EX.mine.arm) {
                if (!it.armed) { it.armed = true; this.stats.armed = (this.stats.armed || 0) + 1; this.beep(it.pos, 1900, 0.06); this.beep(it.pos, 2500, 0.05, 0.09); }
                it.blinkT -= dt;
                if (it.blinkT <= 0) { it.blinkT = 0.8; W.fx.glow(it.pos.x, it.pos.y + 0.04, it.pos.z, 0, 1, 0, 0xff2a1a, 0.22, 0.14, 1.0); }
                if (this.triggered(it, game, it.left && dp < 2.0)) { it.state = 'go'; it.fuse = 0.18; this.beep(it.pos, 2900, 0.08); }
            } else {
                it.blinkT -= dt;
                if (it.blinkT <= 0) { it.blinkT = 0.25; W.fx.glow(it.pos.x, it.pos.y + 0.04, it.pos.z, 0, 1, 0, 0xffa020, 0.16, 0.08, 0.8); }
            }
        } else if (it.ex === 'satchel') {
            it.fuse -= dt;
            it.beepT -= dt;
            if (it.beepT <= 0) { it.beepT = it.fuse < 3 ? 0.25 : 1; this.beep(it.pos, it.fuse < 3 ? 2400 : 1700, 0.07); W.fx.glow(it.pos.x, it.pos.y + 0.1, it.pos.z, it.stuck.n.x, it.stuck.n.y, it.stuck.n.z, 0xff2a1a, 0.3, 0.12, 1.0); }
            if (it.fuse <= 0) this.goOff(it, game);
        } else if (EX[it.ex] && EX[it.ex].remote) {
            it.blinkT -= dt;
            if (it.blinkT <= 0) { it.blinkT = 1.2; W.fx.glow(it.pos.x, it.pos.y, it.pos.z, it.stuck.n.x, it.stuck.n.y, it.stuck.n.z, it.ex === 'c4' ? 0xff2a1a : 0x40ff60, 0.18, 0.1, 0.9); }
        }
    }
    beep(pos, f, gain, delay = 0) { const a = this.game.audio; if (a && a.ok) a.at(pos).tone(f, gain, 0.07, 'square', 0, 'small'); void delay; }

    // Is something within 2 m of the mine? (cars by their body, people, the player once he has left it)
    triggered(it, game, player) {
        const x = it.pos.x, z = it.pos.z;
        if (player) return true;
        for (const v of game.vehicles) {
            const P = v.group.position, dx = x - P.x, dz = z - P.z;
            if (dx * dx + dz * dz > 49) continue;
            const fx = Math.sin(v.yaw || 0), fz = Math.cos(v.yaw || 0);
            const lf = dx * fx + dz * fz, ls = dx * fz - dz * fx;
            if (Math.abs(lf) < (v.hl || 2.2) + 1.2 && Math.abs(ls) < (v.hw || 0.95) + 1.2 && (v.speed > 0.3 || v === game.vehicle)) return true;
        }
        if (game.traffic) for (const a of game.traffic.agents) if ((a.x - x) ** 2 + (a.z - z) ** 2 < 3.2 * 3.2) return true;
        if (game.peds) for (const p of game.peds.list) if (p.mode !== 'dead' && (p.x - x) ** 2 + (p.z - z) ** 2 < 4) return true;
        if (game.officers) for (const o of game.officers.list) if (o.mode !== 'dead' && (o.x - x) ** 2 + (o.z - z) ** 2 < 4) return true;
        return false;
    }

    goOff(it, game) {
        const p = it.pos, d = EX[it.ex];
        const n = it.stuck ? it.stuck.n : null;
        const wet = it.wet && game.world.groundAt(p.x, p.z, p.y + 1) < game.world.waterLevelAt(p.x, p.z);
        this.free(it);
        if (d.cloud) { if (!wet) this.addCloud(d.cloud, p.x, p.y, p.z, it.byPlayer); return; }
        if (it.ex === 'flash') { this.stun(p.x, p.y, p.z, it.byPlayer); return; }
        this.boom(p.x, p.y + (n ? n.y * 0.25 : 0.25), p.z, it.ex, { byPlayer: it.byPlayer, n: n ? { nx: n.x, ny: n.y, nz: n.z } : null, onCar: it.stuck && it.stuck.type === 'vehicle' ? it.stuck.ref : null });
    }

    // ------------------------------------------------------------------ the blast
    boom(x, y, z, kind, opts = {}) {
        const g = this.game, d = EX[kind] || EX.frag, W = g.weapons, D = g.destruction;
        const t0 = performance.now();
        const E = d.energy, R = d.radius, by = !!opts.byPlayer;
        this.stats.booms++;
        this.lastBoom = { x, y, z, kind, t: g.realTime };
        if (D) D.blast(x, y, z, E, R, { byPlayer: by });
        const tBlast = performance.now();
        const cam = g.camera.position, dist = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
        // the light and the flash: the destruction's one lamp (no new light), bright sprites
        if (W) {
            if (dist < 300) {
                W.fx.blastFlash(x, y + 0.6, z, Math.min(6, R * 0.45), 0.09);      // (round 18: round, not a beam)
                if (MINI_ED) { /* (round 15: the Mini edition's explosion is the flash alone - no fireball, smoke or sparks) */ } else {
                // the fireball of its own (the destruction's flames are a small pool that burning cars may already fill):
                // a few hot orange puffs that swell and go dark, and black smoke rising after
                const nb = this.low ? 4 : 6;
                for (let k = 0; k < nb; k++) { const a = k / nb * 6.283, r = R * 0.12; W.fx.puff(x + Math.cos(a) * r, y + 0.4 + (k & 1) * R * 0.12, z + Math.sin(a) * r, k & 1 ? 0xffb347 : 0xff7a1e, R * 0.22, 0.45 + 0.1 * (k & 1), 0.95, 2.6, R * 0.3); }
                W.fx.puff(x, y + 0.6, z, 0xfff0c0, R * 0.25, 0.22, 1.0, 2.2, 0.5);
                for (let k = 0; k < 2; k++) W.fx.puff(x + (k - 0.5) * R * 0.2, y + R * 0.3, z, 0x26221e, R * 0.3, 2.4, 0.7, 2.4, 1.6);
                W.fx.glow(x, W.surfaceY(x, z, y + 1) + 0.05, z, 0, 1, 0, 0xffc070, R * 0.9, 0.16, 1.0);
                W.fx.glow(x, W.surfaceY(x, z, y + 1) + 0.05, z, 0, 1, 0, 0xfff0d0, R * 0.5, 0.35, 0.8, true, 3);      // the shock ring along the ground
                W.fx.spark(x, y + 0.3, z, 0, 1, 0, this.low ? 8 : 16, 16, 0.6);
                W.fx.burst(x, y + 0.2, z, 0, 1, 0, this.low ? 10 : 22, 0x2a2622, 9, 0.07, 9.8, 1.4, 1);
                }
            }
            // a scorch where it went off: the wall it was stuck to, or the ground
            const n = opts.n;
            const gy = W.surfaceY(x, z, y + 1);
            if (n && Math.abs(n.ny) < 0.6) W.fx.hole(x - n.nx * 0.05, y, z - n.nz * 0.05, n.nx, 0, n.nz, Math.min(5, R * 0.42), HOLE.concrete, 0.035, 0.032, 0.03);
            else if (y - gy < 2.5) W.fx.hole(x, gy, z, 0, 1, 0, Math.min(6, R * 0.55), HOLE.asphalt, 0.03, 0.028, 0.026);
        }
        // lumps and dust from the pools
        if (D && D.fx && dist < 200 && !MINI_ED) {
            const n = this.low ? 3 : 6 + Math.round(R * 0.4);
            for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, s = 4 + Math.random() * R; D.fx.chunk(x, y + 0.3, z, 0.08 + Math.random() * 0.14, 0.06 + Math.random() * 0.1, 0.08 + Math.random() * 0.14, 0x3a3632, Math.cos(a) * s, 3 + Math.random() * R * 0.8, Math.sin(a) * s, 6 + Math.random() * 6); }
            D.fx.dust(x, y + 0.8, z, R * 0.35, this.low ? 2 : 3, 0.95);      // (dark: the fireball's own flames stay orange in front of it)
        }
        // a big one shakes the camera more, by distance
        if (g.rig && dist < 140 && E > 900) g.rig.addShake(Math.min(1.2, (E / 1500) * 10 / Math.max(6, dist)));
        // officers on foot (destruction.blast leaves them to this)
        if (g.officers) for (const o of g.officers.list) {
            if (o.mode === 'dead') continue;
            const dd = Math.hypot(o.x - x, o.z - z);
            if (dd < R && Math.abs(o.y - y) < 4) { if (by) g.officers.shot(o, 200 * (1 - dd / R) + 10, o.x - x, o.z - z, false, dd > R * 0.6); else { o.mode = 'down'; o.timer = 3; } }
        }
        // cars close in blow up and burn; the traffic is made real first
        const F = g.crimes && g.crimes.fire;
        let wrecked = 0;
        const blowUp = (car) => { if (!car || car.type !== 'car' || car.wreck || wrecked >= 3) return; wrecked++; this.stats.cars = (this.stats.cars || 0) + 1; if (F) { if (!car.fire) F.igniteCar(car, by ? 'player' : null, true, 1); F.explode(car); } else { car.damage = 2; } };
        if (opts.direct && opts.directKind === 'agent' && g.traffic && g.traffic.agents.includes(opts.direct)) { if (bodyReady(opts.direct)) blowUp(g.traffic.toPhysics(opts.direct, g)); else { wrecked++; this.later(opts.direct, 'agent', by); } }
        else if (opts.direct && E >= 900) blowUp(opts.direct);
        if (opts.onCar && E >= 800) blowUp(opts.onCar);
        if (E >= 900) {
            const reach = R * 0.5;
            for (const v of g.vehicles.slice()) { const P = v.group.position; if (Math.hypot(P.x - x, P.y - y, P.z - z) < reach + (v.hl || 2) * 0.5) blowUp(v); }
            if (g.traffic) for (const a of g.traffic.agents.slice()) if (wrecked < 3 && Math.hypot(a.x - x, a.z - z) < reach + 1) { if (bodyReady(a)) blowUp(g.traffic.toPhysics(a, g)); else { wrecked++; this.later(a, 'agent', by); } }
            if (g.parked && wrecked < 3) { const pc = g.parked.nearest({ x, z }, reach); if (pc && !prebuild.want(pc.kind, 0, URGENT)) this.later(pc, 'parked', by); else if (pc) { const car = g.parked.takeOver(pc, g); car.npcBrake = true; car.controls.handbrake = 1; car.syncVisual(1, 0); blowUp(car); } }
        } else if (g.traffic) {
            // a small one: the traffic beside it stops (the cars become real and take the push next time)
            for (const a of g.traffic.agents.slice()) if (Math.hypot(a.x - x, a.z - z) < R * 0.4 && bodyReady(a)) { const car = g.traffic.toPhysics(a, g); car.controls.brake = 1; car.npcBrake = true; }
        }
        const tCars = performance.now();
        // shrapnel: a pipe bomb throws bits of its casing
        if (d.shrapnel && W) {
            for (let k = 0; k < d.shrapnel; k++) {
                const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 0.6;
                const dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e);
                const H = W.cast(x, y + 0.3, z, dx, dy, dz, 18, this.hit);
                if (H.kind && H.kind !== 'water') W.impact(H, dx, dy, dz, 30, by);
                if (k < 6) W.fx.tracer(x, y + 0.3, z, x + dx * (H.kind ? H.t : 12), y + 0.3 + dy * (H.kind ? H.t : 12), z + dz * (H.kind ? H.t : 12), 0.02, 0.06);
            }
        }
        // the crime: an explosion is three stars, heard for streets around
        if (by && g.crimes) g.crimes.loud({ x, y, z }, 170, 'explosion', true);
        // (once the police know, it is a three-star matter and an armed one, whoever told them)
        if (by && g.police && g.police.wanted > 0 && g.police.wanted < 3) g.police.raise(0, 3, g.playerPos(), true);
        const ms = performance.now() - t0;
        if (ms > this.stats.maxBoomMs) { this.stats.maxBoomMs = ms; this.stats.boomParts = { blast: +(tBlast - t0).toFixed(1), cars: +(tCars - tBlast).toFixed(1), kind }; }
    }

    // (r15 polish) A car a blast should wreck whose full body is not grown yet (vehicles/carprebuild.js):
    // it is wrecked as soon as the body arrives, normally a few frames later, instead of the body being
    // grown in the blast's frame (50-85 ms here). ref: a parked car or a traffic agent.
    later(ref, kind, by) {
        const L = this.pendingWrecks || (this.pendingWrecks = []);
        if (L.length < 6 && !L.some((w) => w.ref === ref)) L.push({ ref, kind, by, t: 0 });
    }
    pumpWrecks(dt, g) {
        const L = this.pendingWrecks;
        if (!L || !L.length) return;
        for (let i = L.length - 1; i >= 0; i--) {
            const w = L[i];
            w.t += dt;
            const gone = w.kind === 'parked' ? w.ref.taken : !(g.traffic && g.traffic.agents.includes(w.ref));
            if (gone || w.t > 4) { L.splice(i, 1); continue; }
            if (!prebuild.want(w.ref.kind, 0, URGENT)) continue;
            L.splice(i, 1);
            let car;
            if (w.kind === 'parked') { car = g.parked.takeOver(w.ref, g); car.npcBrake = true; car.controls.handbrake = 1; car.syncVisual(1, 0); }
            else car = g.traffic.toPhysics(w.ref, g);
            if (!car || car.type !== 'car' || car.wreck) continue;
            this.stats.cars = (this.stats.cars || 0) + 1;
            const F = g.crimes && g.crimes.fire;
            if (F) { if (!car.fire) F.igniteCar(car, w.by ? 'player' : null, true, 1); F.explode(car); } else car.damage = 2;
            break;          // (one a frame)
        }
    }

    // ------------------------------------------------------------------ stun grenade
    stun(x, y, z, by) {
        const g = this.game, W = g.weapons, cam = g.camera;
        W.fx.blastFlash(x, y + 0.5, z, 3.2, 0.12);
        W.fx.glow(x, W.surfaceY(x, z, y + 1) + 0.05, z, 0, 1, 0, 0xffffff, 6, 0.3, 1.0);
        W.fx.spark(x, y + 0.2, z, 0, 1, 0, 10, 10, 0.4, 0xffffff);
        if (g.destruction && g.destruction.fx) { const fx = g.destruction.fx; fx.flash = Math.max(fx.flash, 0.7); fx.lightPos.set(x, y + 1, z); fx.dust(x, y + 0.3, z, 1.6, 2, 0.1); }
        const A = g.audio;
        if (A && A.ok) { A.at(x, y, z).burst(1.2, 3200, 0.12, 'highpass', 0.7, 0, 'blast'); A.at(x, y, z).burst(1.0, 160, 0.5, 'lowpass', 0.7, 0, 'blast'); }
        // the player: blinded by how near and how straight he looked at it, deafened by how near
        const dist = cam.position.distanceTo(_v.set(x, y + 0.2, z));
        cam.getWorldDirection(_f);
        const look = _f.dot(_w.set(x - cam.position.x, y + 0.2 - cam.position.y, z - cam.position.z).normalize());
        const clear = this.world.colliders.raycast(cam.position.x, cam.position.y, cam.position.z, x, y + 0.3, z, 1.0) >= 1;
        const near = Math.max(0, 1 - dist / 20);
        let k = near * (look > 0.2 ? 0.4 + 0.6 * look : 0.15) * (clear ? 1 : 0.2);
        if (dist < 4) k = Math.max(k, 0.6);
        if (k > 0.05) {
            this.whiteLen = 1 + 4.5 * k; this.whiteT = Math.max(this.whiteT, this.whiteLen);
            this.whiteKey = -1;
            if (A && A.ok) {
                A.duck(Math.min(1, 0.6 + k * 0.4), 1 + 3 * k);
                // the ringing: a high thin tone that fades over seconds
                A.tone(3900 + Math.random() * 300, 0.05 * k, 2.5 + 3 * k, 'sine', 0.97);
            }
            this.stats.blinded = k;
        }
        // people and officers who saw it: stunned, hands over their eyes
        let n = 0;
        const seen = (px, py, pz) => Math.hypot(px - x, pz - z) < 14 && this.world.colliders.raycast(px, py + 1.5, pz, x, y + 0.3, z, 1.0) >= 1;
        if (g.peds) for (const p of g.peds.list) {
            if (p.mode === 'dead' || p.mode === 'down' || !seen(p.x, p.y, p.z)) continue;
            p.mode = 'stagger'; p.timer = 3 + Math.random() * 1.5; p.vx = 0; p.vz = 0; p.fx = x; p.fz = z; p.wave = 0; p.cross = null; p.stunned = true;
            n++;
        }
        if (g.officers) for (const o of g.officers.list) if (o.mode !== 'dead' && o.mode !== 'down' && seen(o.x, o.y, o.z)) { o.stun = 4 + Math.random(); n++; }
        this.stats.stunned = n;
        if (by && n && g.crimes) g.crimes.report('assault', { x, y, z }, { detail: 'threw a stun grenade at people', key: 'stun', gap: 12 });
    }

    // ------------------------------------------------------------------ smoke and gas
    addCloud(kind, x, y, z, by) {
        const g = this.game, max = CLOUDS[g.quality ? g.quality.name : 'high'] || 4;
        if (this.clouds.length >= max) this.clouds.shift();
        const nc = CARDS[g.quality ? g.quality.name : 'high'] || 8, gy = g.weapons.surfaceY(x, z, y + 1);
        const cards = [];
        for (let i = 0; i < nc; i++) {
            const a = i / nc * 6.283 + Math.random() * 0.6, r = i === 0 ? 0 : 0.35 + Math.random() * 0.55;
            cards.push({ ox: Math.cos(a) * r, oy: 0.15 + Math.random() * 0.55, oz: Math.sin(a) * r, s: 0.75 + Math.random() * 0.5, sh: 0.8 + Math.random() * 0.3, ph: Math.random() * 6.28 });
        }
        const c = { kind, x, y: gy, z, t: 0, life: CLOUD_LIFE[kind], R: CLOUD_R[kind], r: 0.5, cards, by, tick: 0, vx: 0, vz: 0 };
        this.clouds.push(c);
        if (g.audio && g.audio.ok) g.audio.at(x, gy, z).burst(0.4, 900, 2.5, 'bandpass', 0.5, 0, 'small');      // the hiss
        if (g.peds) g.peds.scare({ x, y: gy, z }, 10);
        return c;
    }
    // The cloud over (x, z) with pad metres more, or null.
    cloudAt(x, z, pad = 0, kind = null) {
        for (const c of this.clouds) if ((!kind || c.kind === kind) && c.t > 0.8 && (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + pad) ** 2) return c;
        return null;
    }
    // Is a cloud between a and b? (the police's and the witnesses' line of sight)
    blocks(ax, ay, az, bx, by, bz) {
        for (const c of this.clouds) {
            if (c.t < 0.8 || c.r < 1.5) continue;
            const cy = c.y + c.r * 0.45, rr = c.r * 0.8;
            const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz || 1;
            let k = ((c.x - ax) * dx + (cy - ay) * dy + (c.z - az) * dz) / L2;
            k = Math.max(0, Math.min(1, k));
            const px = ax + dx * k - c.x, py = (ay + dy * k - cy) * 1.6, pz = az + dz * k - c.z;
            if (px * px + py * py + pz * pz < rr * rr) return true;
        }
        return false;
    }
    updateClouds(dt, game) {
        const C = this.cards, P = C.aPos.array, Co = C.aCol.array;
        const wind = game.weather && game.weather.wind ? game.weather.wind : null;
        const wx = wind && Number.isFinite(wind.x) ? wind.x : 0.35, wz = wind && Number.isFinite(wind.z) ? wind.z : 0.2;
        let n = 0;
        this.gasK = Math.max(0, this.gasK - dt * 0.6);
        // (the cards are not lit: at night they are darkened, or the cloud would glow; the city's glow keeps a little)
        const sky = game.world && game.world.sky, dark = 1 - 0.78 * Math.max(0, Math.min(1, sky ? sky.night || 0 : 0));
        for (let i = this.clouds.length - 1; i >= 0; i--) {
            const c = this.clouds[i];
            c.t += dt;
            if (c.t >= c.life) { this.clouds.splice(i, 1); continue; }
            const grow = Math.min(1, c.t / 4);
            c.r = 0.6 + (c.R - 0.6) * Math.sqrt(grow);
            // it drifts with the wind, slowly
            const drift = Math.min(1, c.t / 6) * 0.12;
            c.x += wx * drift * dt; c.z += wz * drift * dt;
            if (c.t < 6 && Math.random() < dt * 6) game.weapons.fx.puff(c.x, c.y + 0.2, c.z, c.kind === 'gas' ? 0xe8e8c8 : 0xd0d0d0, 0.3, 1.8, 0.6, 4, 1.2);
            const fade = Math.min(1, c.t / 0.8) * Math.min(1, (c.life - c.t) / 4);
            const col = c.kind === 'gas' ? [0.8, 0.82, 0.66] : [0.68, 0.68, 0.7];
            for (const k of c.cards) {
                if (n >= C.cap) break;
                const sway = Math.sin(c.t * 0.3 + k.ph) * 0.3;
                P[n * 4] = c.x + k.ox * c.r + sway; P[n * 4 + 1] = c.y + k.oy * c.r * 1.1 + 0.3; P[n * 4 + 2] = c.z + k.oz * c.r + Math.cos(c.t * 0.27 + k.ph) * 0.3;
                P[n * 4 + 3] = c.r * 1.6 * k.s;
                Co[n * 4] = col[0] * k.sh * dark; Co[n * 4 + 1] = col[1] * k.sh * dark; Co[n * 4 + 2] = col[2] * k.sh * dark * (2 - dark);
                Co[n * 4 + 3] = (this.low ? 0.92 : 0.8) * fade;
                n++;
            }
            // what the cloud does (four times a second)
            c.tick -= dt;
            if (c.tick <= 0) { c.tick = 0.25; this.cloudTick(c, game); }
        }
        C.mesh.geometry.instanceCount = n;
        C.mesh.visible = n > 0;
        if (n) { C.aPos.needsUpdate = true; C.aCol.needsUpdate = true; }
    }
    cloudTick(c, game) {
        if (c.kind !== 'gas' || c.t < 0.8) return;
        const r2 = c.r * c.r;
        // people cough, stagger and run out of it
        if (game.peds) for (const p of game.peds.list) {
            if (p.mode === 'dead' || p.mode === 'down' || p.mode === 'stagger') continue;
            if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 > r2) continue;
            p.mode = 'stagger'; p.timer = 0.9 + Math.random() * 0.6; p.vx *= 0.3; p.vz *= 0.3; p.fx = c.x; p.fz = c.z; p.coughed = true;
            if (game.audio && game.audio.ok && Math.random() < 0.3) game.audio.at(p.x, p.y + 1.5, p.z).burst(0.12, 700, 0.12, 'bandpass', 1.5);
        }
        // officers: stopped coughing at its edge, then back out of it
        if (game.officers) for (const o of game.officers.list) {
            if (o.mode === 'dead' || o.mode === 'down') continue;
            const dx = o.x - c.x, dz = o.z - c.z, d2 = dx * dx + dz * dz;
            if (d2 > r2) continue;
            const d = Math.sqrt(d2) || 1;
            o.stun = Math.max(o.stun || 0, 0.6);
            o.x = c.x + dx / d * Math.min(c.r + 0.3, d + 0.5); o.z = c.z + dz / d * Math.min(c.r + 0.3, d + 0.5);
        }
        // the player: coughs, a yellow haze, a little hurt
        const P = game.playerPos();
        if ((P.x - c.x) ** 2 + (P.z - c.z) ** 2 < r2 && game.mode === 'foot') {
            this.gasK = Math.min(1, this.gasK + 0.5);
            game.weapons.damagePlayer(1.2);
            if (game.audio && game.audio.ok && Math.random() < 0.5) game.audio.at(P.x, P.y + 1.5, P.z).burst(0.15, 650, 0.14, 'bandpass', 1.5);
        }
        if (c.by && game.crimes) {
            let hit = false;
            if (game.peds) for (const p of game.peds.list) if (p.coughed && (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < r2) { hit = true; break; }
            if (hit) game.crimes.report('assault', { x: c.x, y: c.y, z: c.z }, { detail: 'gassed people in the street', key: 'gas', gap: 15 });
        }
    }

    // ------------------------------------------------------------------ homing
    updateLock(dt, game, onFoot) {
        const W = game.weapons, L = this.lock;
        const on = onFoot && W.stats.launch === 'homing' && W.aim > 0.5 && !W.wheelOpen;
        if (!on) { if (L.cand || L.locked) { L.cand = null; L.locked = false; L.t = 0; W.hudKey = ''; } return; }
        L.tick -= dt;
        if (L.tick <= 0) {
            L.tick = 0.1;
            game.camera.getWorldDirection(_f);
            W.rayStart(_o, _f);
            const H = W.cast(_o.x, _o.y, _o.z, _f.x, _f.y, _f.z, 450, this.hit);
            let cand = null, label = '';
            if (H.kind === 'vehicle') { cand = { kind: 'vehicle', ref: H.ref }; label = `the ${H.ref.name || 'vehicle'}`; }
            else if (H.kind === 'agent') { cand = { kind: 'agent', ref: H.ref }; label = 'the car'; }
            else if (H.kind === 'heli') { cand = { kind: 'heli', ref: H.ref }; label = 'the helicopter'; }
            else if (H.kind === 'static' && H.ref && H.ref.parked) { cand = { kind: 'static', ref: H.ref }; label = 'the parked car'; }
            // (a near miss keeps a lock that is already there: the sights wobble)
            if (!cand && L.locked && L.miss < 0.5) { L.miss += 0.1; }
            else if (!cand) { if (L.cand) W.hudKey = ''; L.cand = null; L.locked = false; L.t = 0; L.miss = 0; }
            else {
                L.miss = 0;
                if (L.cand && L.cand.ref === cand.ref) L.t += 0.1; else { L.cand = cand; L.t = 0; L.locked = false; L.label = label; W.hudKey = ''; }
                if (!L.locked && L.t >= 1) { L.locked = true; L.target = cand; W.hudKey = ''; }
            }
        }
        // the lock tone: ticks while it looks, one steady high note when it has it
        if (L.cand) {
            L.beep -= dt;
            if (L.beep <= 0 && game.audio && game.audio.ok) { L.beep = L.locked ? 0.09 : 0.3; game.audio.tone(L.locked ? 2600 : 1400, 0.035, L.locked ? 0.09 : 0.06, 'square'); }
        }
    }
    // Where the target is now (null: gone).
    targetPos(T, out) {
        if (!T) return null;
        const g = this.game;
        if (T.kind === 'vehicle') { if (g.vehicles.indexOf(T.ref) < 0) return null; return out.copy(T.ref.group.position).setY(T.ref.group.position.y + 0.7); }
        if (T.kind === 'agent') { if (!g.traffic || g.traffic.agents.indexOf(T.ref) < 0) return null; return out.set(T.ref.x, T.ref.y + 0.7, T.ref.z); }
        if (T.kind === 'heli') { const h = T.ref.heli; if (!h || h.dead) return null; return out.set(h.x, h.y, h.z); }
        if (T.kind === 'flare') { if (T.ref.t > T.ref.life) return null; return out.copy(T.ref.pos); }
        if (T.kind === 'static') return out.set(T.ref.x, (T.ref.y0 + T.ref.y1) / 2, T.ref.z);
        return null;
    }
    steer(it, dt, game) {
        if (it.kind !== 'homing' || !it.target) return;
        const tp = this.targetPos(it.target, _w);
        if (!tp) { it.target = null; return; }
        // the helicopter answers a rocket coming for it with flares (half the time they take it)
        if (it.target.kind === 'heli' && !it.flareSeen && tp.distanceTo(it.pos) < 140) {
            it.flareSeen = true;
            const fl = this.dropFlares(game);
            if (fl && Math.random() < (this.flareOdds ?? 0.5)) { it.target = { kind: 'flare', ref: fl }; this.stats.flares++; }
        }
        const sp = it.vel.length();
        _v.subVectors(tp, it.pos).normalize();
        _f.copy(it.vel).divideScalar(sp || 1);
        const ang = Math.acos(Math.max(-1, Math.min(1, _f.dot(_v))));
        const maxT = 2.6 * dt;
        if (ang > 1e-4) { const k = Math.min(1, maxT / ang); _f.lerp(_v, k).normalize(); }
        it.vel.copy(_f).multiplyScalar(Math.min(85, sp + 30 * dt));
    }
    dropFlares(game) {
        const R = game.crimes && game.crimes.response, h = R && R.heli;
        if (!h || h.dead) return null;
        let first = null;
        for (let k = 0; k < 4; k++) {
            if (this.flares.length >= 8) this.flares.shift();
            const a = Math.random() * 6.283;
            const f = { pos: new THREE.Vector3(h.x, h.y - 1.5, h.z), vel: new THREE.Vector3(Math.cos(a) * 9, -4 - Math.random() * 3, Math.sin(a) * 9), t: 0, life: 3.5 };
            this.flares.push(f);
            if (!first) first = f;
        }
        game.ui.message('The helicopter is dropping flares', 2);
        return first;
    }
    updateFlares(dt, game) {
        const fx = game.weapons.fx;
        for (let i = this.flares.length - 1; i >= 0; i--) {
            const f = this.flares[i];
            f.t += dt;
            if (f.t > f.life) { this.flares.splice(i, 1); continue; }
            f.vel.y -= 3 * dt; f.vel.multiplyScalar(1 - dt * 0.8);
            f.pos.addScaledVector(f.vel, dt);
            fx.flash(f.pos.x, f.pos.y, f.pos.z, 0, 1, 0, 0.9, 0.04);
            if (Math.random() < dt * 20) fx.puff(f.pos.x, f.pos.y, f.pos.z, 0xe8e8e8, 0.3, 1.2, 0.45, 3, 0.2);
        }
    }

    // ------------------------------------------------------------------ the police throw back
    // At five stars an officer on foot with a clear line now and then lobs a grenade (rarely).
    copsThrow(dt, game) {
        this.copT -= dt;
        if (this.copT > 0) return;
        this.copT = 1;
        const pol = game.police;
        if (!pol || pol.wanted < 5 || !game.officers || game.mode !== 'foot' || this.copLive > 0) return;
        const P = game.playerPos();
        for (const o of game.officers.list) {
            if (o.mode !== 'out' || o.stun > 0) continue;
            const d = Math.hypot(P.x - o.x, P.z - o.z);
            if (d < 9 || d > 28 || Math.random() > (this.copOdds ?? 0.03)) continue;
            if (this.world.colliders.raycast(o.x, o.y + 1.6, o.z, P.x, P.y + 1, P.z, 1.0) < 1) continue;
            // a lob that lands near the player: the time of flight from the distance
            const T = 0.55 + d * 0.045;
            _o.set(o.x, o.y + 1.7, o.z);
            _v.set((P.x - o.x) / T + (Math.random() - 0.5), ((P.y + 0.1) - _o.y + 6 * T * T) / T, (P.z - o.z) / T + (Math.random() - 0.5));
            const it = this.throwOne('frag', T + 1.4, false, _o, _v, false);
            if (it) { it.cop = true; this.copLive = 1; this.copT = 20; this.stats.copThrows = (this.stats.copThrows || 0) + 1; game.ui.message('Grenade!', 1.5); }
            break;
        }
    }

    // ------------------------------------------------------------------ the arc
    drawArc(show) {
        if (!show) { if (this.arc.visible) this.arc.visible = false; return; }
        const g = this.game, W = g.weapons;
        this.throwStart(this.style === 'under', _o, _v);
        let x = _o.x, y = _o.y, z = _o.z, vx = _v.x, vy = _v.y, vz = _v.z, n = 0;
        const step = 0.06;
        for (let i = 0; i < 90 && n < ARC_DOTS; i++) {
            vy -= 12 * step;
            const nx = x + vx * step, ny = y + vy * step, nz = z + vz * step;
            if (ny < this.world.groundAt(nx, nz, ny + 0.5)) break;
            x = nx; y = ny; z = nz;
            if (i % 2 === 0) { _m.makeTranslation(x, y, z); this.arc.setMatrixAt(n++, _m); }
        }
        this.arc.count = n;
        this.arc.instanceMatrix.needsUpdate = true;
        this.arc.visible = n > 0;
        void W;
    }

    // ------------------------------------------------------------------ the HUD
    // The line under the explosive's name.
    hint(st) {
        const ex = st.ex, d = EX[ex];
        if (!d) return '';
        if (d.remote) return `Left mouse or N: place or throw · I: set off (${this.placed(ex)} of ${d.max} out)${ex === 'sticky' ? ' · Shift+I: one' : ''}`;
        if (ex === 'mine') return `Left mouse or N: put one down (${this.placed('mine')} down) · arms in 2 s`;
        if (ex === 'satchel') return `Left mouse or N: put it down · goes off ${d.timer} s later`;
        const style = this.style === 'over' ? 'overhand' : 'underhand';
        if (this.cook && this.cook.ex === ex && d.cook) {
            const left = Math.max(0, this.cook.fuse - this.cook.t);
            return ex === 'pipe' ? `LIT: the fuse is short · let go to throw` : `FUSE ${left.toFixed(1)} s · let go to throw`;
        }
        return `Left mouse or N: throw${d.cook ? ' (hold to cook)' : ''} · right mouse: the arc · V: ${style}`;
    }
}

void GUN_SCALE; void _q2; void _s;
