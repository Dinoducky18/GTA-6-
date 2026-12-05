// "The Four": bank jobs with all four playable characters, the three the player is not
// playing driven by the AI crew. This file installs them on top of game.missions (as the
// crew heists of heists/ do) and holds what a job needs besides its steps:
//
//   data.js    the four jobs (three banks of rising size and an armoured truck)
//   voice.js   what the four say (the meeting, the briefings, the callouts, the answers)
//   steps.js   the job's kinds of objective, written for the four roles
//   squad.js   the AI crew            foes.js    guards, police on foot, SWAT
//   tactics.js sight, cover, walking   driver.js  the getaway driver and its routes
//   crowd.js   the hostages           orders.js  the orders menu (` or R3)
//   board.js   the planning board for four roles
//
// Hooks elsewhere (small): missions/data.js adds FOUR_HEISTS to HEISTS; game.js calls
// installFour; ai/officers.js asks game.copTarget(officer) for a crew member to shoot at.
//
//   game.four.squad / .foes / .getaway / .crowd / .orders
//   game.four.switchTo(i)       become character i on the job (the AI takes the one left)
//   game.four.lastSplit         the last job's take and four shares

import * as THREE from 'three';
import { STEPS } from '../missions/steps.js';
import { CAST, PLAYERS } from '../missions/cast.js';
import { FOUR_HEISTS, FOUR_IDS, FOUR_NEWS, applyFourSites } from './data.js';
import { FOUR_STEPS } from './steps.js';
import { Squad } from './squad.js';
import { Foes } from './foes.js';
import { Crowd } from './crowd.js';
import { Getaway } from './driver.js';
import { Orders } from './orders.js';
import { installFourBoard } from './board.js';
import { CrewSkills } from './skills.js';          // CREW AI (round 12): skills and loyalty
import { inside } from './tactics.js';
import { ROAD_BY_ID } from '../../world/plan.js';
import { miamify } from '../../data/miami.js';

const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DEFAULT_ROLES = { inside: 1, hacker: 3, gunman: 2, driver: 0 };

// GETAWAY FIX (round 9): the crew's getaway car is prepared for the job with the game's own
// garage upgrades (garage.js): engine stage 3, twin turbo, big brakes, semi-slick tyres,
// coilovers and medium armour (2.2 times the bodywork's strength). The patrol cars are stock,
// so the getaway car out-accelerates, outruns and out-lasts them. The switch car a little less.
function prepCar(car, light) {
    if (!car || !car.applyTune || !car.tune) return;
    Object.assign(car.tune, light ? { engine: 2, turbo: 1, brakes: 1, tyres: 1, suspension: 1, armour: 1 } : { engine: 3, turbo: 2, brakes: 2, tyres: 2, suspension: 2, armour: 2 });
    try { car.applyTune(); car.crewPrepped = true; } catch (e) { /* the car as it came */ }
}

// ---------------------------------------------------------------------- things put down for the job
// Concrete planters to fight from (the forecourt of the bank) and the vault door, made once
// while the game loads (their programs compiled then) and lent to a job.
class FourProps {
    constructor(game) {
        this.game = game;
        this.group = new THREE.Group(); this.group.name = 'four:props';
        game.scene.add(this.group);
        const conc = new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.95 });
        const leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b35, roughness: 0.9 });
        const box = new THREE.BoxGeometry(1.8, 1.0, 0.6).translate(0, 0.5, 0), top = new THREE.BoxGeometry(1.6, 0.25, 0.45).translate(0, 1.1, 0);
        this.blocks = [];
        for (let i = 0; i < 8; i++) {
            const g = new THREE.Group();
            const a = new THREE.Mesh(box, conc), b = new THREE.Mesh(top, leaf);
            a.castShadow = true; g.add(a, b); g.visible = false;
            this.group.add(g); this.blocks.push({ g, col: null });
        }
        const vmat = new THREE.MeshStandardMaterial({ color: 0x5c6168, metalness: 0.8, roughness: 0.35 });
        const vdoor = new THREE.CylinderGeometry(1.1, 1.1, 0.25, 20).rotateX(Math.PI / 2).translate(0, 1.2, 0);
        const wheel = new THREE.TorusGeometry(0.35, 0.05, 6, 16).translate(0, 1.2, 0.15);
        this.vault = new THREE.Group();
        this.vault.add(new THREE.Mesh(vdoor, vmat), new THREE.Mesh(wheel, vmat));
        this.vault.visible = false;
        this.group.add(this.vault);
        this.group.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        try { for (const b of this.blocks) b.g.visible = true; this.vault.visible = true; game.renderer.compile(this.group, game.camera); } catch (e) { /* compiled when first drawn */ }
        for (const b of this.blocks) b.g.visible = false;
        this.vault.visible = false;
    }
    // a planter at (x, z) along angle yaw, with its collider (the bullets and the sight lines meet it)
    block(x, z, yaw) {
        const b = this.blocks.find((q) => !q.g.visible);
        if (!b) return null;
        const g = this.game, y = g.world.groundAt(x, z, 500);
        b.g.position.set(x, y, z); b.g.rotation.y = yaw; b.g.visible = true;
        b.col = g.world.colliders.addOBB(x, z, 0.9, 0.3, -yaw, y, y + 1.15, { kind: 'planter', four: true });
        return b;
    }
    vaultAt(x, z, yaw, truck) { if (truck) return; const g = this.game; this.vault.position.set(x, g.world.groundAt(x, z, 500), z); this.vault.rotation.set(0, yaw, 0); this.vault.visible = true; }
    hide() {
        const cols = this.game.world.colliders;
        for (const b of this.blocks) { b.g.visible = false; if (b.col) { cols.remove(b.col); b.col = null; } }
        this.vault.visible = false;
    }
}

export class Four {
    constructor(game, M) {
        this.game = game; this.M = M;
        M.four = this;
        this.squad = new Squad(game);
        this.foes = new Foes(game, this.squad);
        this.squad.foes = this.foes;
        this.cover = this.squad.cover;
        this.crowd = new Crowd(game, this.squad);
        this.getaway = new Getaway(game, this.squad);
        this.squad.getaway = this.getaway;
        this.orders = new Orders(game, this.squad);
        this.propsK = new FourProps(game);
        this.skills = game.crewSkills = new CrewSkills(game);          // CREW AI (round 12)
        const self = this;
        this.props = { vault: (x, z, yaw, truck) => self.propsK.vaultAt(x, z, yaw, truck), vaultOpen: () => { self.propsK.vault.rotation.y += 1.4; } };
        this.waves = null;
        this.msgT = 4;
        CAST.four = { name: 'The Four', roster: 'office_05', role: 'the four of you, planning together', color: '#00abeb' };
        Object.assign(STEPS, FOUR_STEPS);
        this.wrap();
        installFourBoard(game, M, this);
        applyFourSites(game, M);
        M.on('done', (e) => this.onDone(e));
    }
    isFour(def) { if (!def) return false; if (def.track === 'four') return true; const h = def.heist && this.M.defs.get(def.heist); return !!(h && h.track === 'four'); }
    on() { const m = this.M.current; return !!(m && this.isFour(m.def) && m.def.kind === 'heist'); }
    def(m) { const d = m.def.kind === 'heist' ? m.def : this.M.defs.get(m.def.heist); return FOUR_HEISTS.find((h) => h.id === d.id) || d; }

    // A job's plan: the missions' own, with four different people in the four parts, who
    // the player plays, the overwatch choice, the car and the route.
    planOf(m) {
        const d = m.def.kind === 'setup' ? this.M.defs.get(m.def.heist) : m.def;
        const p = this.M.plan(d.id);
        const r = p.roles || (p.roles = {});
        const vals = ['inside', 'hacker', 'gunman', 'driver'].map((k) => r[k]);
        if (new Set(vals).size !== 4 || vals.some((v) => !(v >= 0 && v < 4))) Object.assign(r, DEFAULT_ROLES);
        if (!(p.play >= 0 && p.play < 4)) p.play = this.game.who;
        // GETAWAY FIX (round 9): the muscle car by default where the job offers it (the van was first and slow)
        if (!d.getaway.includes(p.getaway)) p.getaway = d.getaway.includes('muscle') ? 'muscle' : d.getaway[0];
        if (!d.paths.some((x) => x.id === p.path)) p.path = d.paths[0].id;
        if (typeof p.overwatch !== 'boolean') p.overwatch = !!d.sniper;
        return p;
    }
    playerDrives() { const S = this.squad; return !!(S.roles && S.roles.driver === this.game.who); }
    // CREW AI (round 12): the skill of whoever holds a part (a hired hand in a character's place too), grown with jobs
    skillOf(role, skill) {
        const S = this.squad, g = this.game, i = S.roles ? S.roles[role] : -1;
        const mt = S.mates && S.mates.find((m) => m.i === i);
        if (mt && mt.sk && Number.isFinite(mt.sk[skill])) return mt.sk[skill];
        if (g.crewSkills && i >= 0) return g.crewSkills.value(`c${i}`, skill);
        const R = g.roster; return R && R.chars[i] ? R.chars[i].def.skills[skill] || 0 : 0.5;
    }
    say(role, ev) { const h = this.squad.holder(role); if (h && h !== 'player') this.squad.say(h, ev, 1); }

    // ------------------------------------------------------------------ the crew
    ensureSquad(m) {
        const g = this.game, S = this.squad;
        if (S.active) return;
        const p = this.planOf(m), h = this.def(m);
        S.begin(p.roles, { quiet: m.approach === 'quiet', sniper: !!(h.sniper && p.overwatch) });
        S.wentLoud = m.approach === 'loud';
        S.bagKg = (h.bags || {}).kg || 15;
        // the others are with the player: their own routine is held while the job runs
        const R = g.roster;
        if (R) for (const mt of S.mates) {
            const c = R.chars[mt.i];
            if (c.actor && g.people) { g.people.release(c.actor); c.actor = null; }
            if (c.carObj && c.carObj !== g.vehicle && g.vehicles.includes(c.carObj)) { g.removeVehicle(c.carObj); c.carObj = null; }
            c.away = { x: mt.x, z: mt.z, yaw: 0, pose: 'inside', doing: 'on a job with you', onWay: false, drove: false, parked: true, veh: null, t: g.playTime, hold: true };
            c.shown = null; c.wanted = 0; c.desc = null;
        }
        // the player's bullets find the foes
        const W = g.weapons;
        if (W && W.targets !== this.foes.hitter) { this.foes.prevTargets = W.targets; W.targets = this.foes.hitter; }
    }
    // The job's getaway car at a kerb, the driver (the AI) aboard with the engine running.
    carAt(m, k, cb) {
        const M = this.M, G = this.getaway, p = this.planOf(m), S = this.squad;
        if (G.car && this.game.vehicles.includes(G.car)) { if (cb) cb(G.car); return; }
        M.cars.spawn({ kind: p.getaway, paint: 0x23262b, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => {
            const R = this.game.roster, i = p.roles.driver;
            G.attach(car, this.skillOf('driver', 'driving') || (R ? R.chars[i].def.skills.driving : 0.7));          // (CREW AI round 12: the driver's grown skill)
            prepCar(car, false);          // GETAWAY FIX: the crew's car is prepared for the job
            car.mission = 'four';
            const d = S.holder('driver');
            if (d && d !== 'player') { d.car = car; d.seat = 0; d.task = { kind: 'car' }; }
            if (cb) cb(car);
        });
    }
    ensureCar(m, near) {
        const G = this.getaway;
        if (G.car && this.game.vehicles.includes(G.car)) return true;
        if (this.carAsked && this.game.realTime - this.carAsked < 6) return false;
        this.carAsked = this.game.realTime;
        const P = near || this.game.playerPos();
        const k = this.M.where.kerb(P.x + 4, P.z + 4, 'kerb', 120) || { x: P.x + 4, z: P.z + 4, yaw: 0 };
        this.carAt(m, k);
        return false;
    }
    seatFor(car) { const used = new Set(this.squad.mates.filter((x) => x.car === car).map((x) => x.seat)); for (const s of [1, 2, 3, 0]) if (!used.has(s)) return s; return 3; }
    boardNear(car, r) {
        const c = car.group.position;
        for (const mt of this.squad.mates) {
            if (mt.car || mt.down || mt.out) continue;
            if (Math.hypot(mt.x - c.x, mt.z - c.z) < r) { mt.car = car; mt.seat = this.squad.holder('driver') === mt ? 0 : this.seatFor(car); mt.goal = null; if (mt.task && mt.task.kind === 'goto') mt.task = null; if (mt.coverPt) { mt.coverPt.by = null; mt.coverPt = null; } }
        }
    }
    allAboard(car) {
        const g = this.game, M = this.M;
        for (const mt of this.squad.mates) { if (mt.out) continue; mt.down = false; if (!mt.car) { mt.car = car; mt.seat = this.squad.holder('driver') === mt ? 0 : this.seatFor(car); } }
        if (g.vehicle !== car) { if (g.mode === 'drive') M.out(); const c = car.group.position; g.player.place(c.x + 2.5, g.world.groundAt(c.x + 2.5, c.z), c.z, 0); g.enterVehicle(car, true); }
    }
    // Out of the car at the target: everyone but the driver.
    unload(m) {
        const g = this.game, M = this.M, S = this.squad, car = this.getaway.car;
        let k = 0;
        for (const mt of S.mates) {
            if (!mt.car || S.holder('driver') === mt) continue;
            const c = mt.car.group.position, yaw = mt.car.yaw || 0;
            const side = k % 2 ? 1 : -1, x = c.x + Math.cos(yaw) * 2.2 * side - Math.sin(yaw) * (k - 1) * 1.2, z = c.z - Math.sin(yaw) * 2.2 * side - Math.cos(yaw) * (k - 1) * 1.2;
            mt.car = null; mt.x = x; mt.z = z; mt.y = g.world.groundAt(x, z, c.y + 2); mt.task = null; k++;
        }
        if (car && g.vehicle === car && !this.playerDrives()) { car.vel.set(0, 0, 0); g.exitVehicle(true); if (g.mode === 'drive') M.out(); }
        void m;
    }

    // ------------------------------------------------------------------ the place
    // The ground of the job round the target: the building's wall and door, the room in
    // front of it, the vault, the places to stack, the crowd-control spot, the cover, the
    // ways the police come in.
    siteOf(m) {
        const t = m.points.target;
        if (m.site && m.site.t === t) return m.site;
        const g = this.game, cols = g.world.colliders;
        const tt = t || g.playerPos();
        const ty = g.world.groundAt(tt.x, tt.z, 500);
        // the building's door and the way out of it: the crime place's own (a bank of
        // crime/places.js knows its door), else the nearer building wall across the road
        // (a wall: a collider of some size, not a lamp post, a tree or a parked car)
        let D, nx, nz;
        const pl = tt.place;
        if (pl && pl.out && Number.isFinite(pl.x)) {
            const ol = Math.hypot(pl.out.x, pl.out.z) || 1;
            nx = pl.out.x / ol; nz = pl.out.z / ol;
            D = { x: pl.x + nx * 0.7, z: pl.z + nz * 0.7 };
        } else {
            const yaw = tt.yaw || 0, px = Math.cos(yaw), pz = -Math.sin(yaw);
            const H = {};
            let best = null;
            for (const sg of [1, -1]) {
                let from = 0;
                for (let k = 0; k < 5; k++) {
                    const t2 = cols.rayHit(tt.x + px * sg * from, ty + 1.2, tt.z + pz * sg * from, px * sg, 0, pz * sg, 24 - from, H, false);
                    const c = H.col;
                    if (!c) break;
                    const big = (c.type === 0 || c.type === 2) && Math.min(c.hx, c.hz) > 1.2 && !c.parked && !c.prop && !c.four && c.y1 - c.y0 > 2.5;
                    if (big) { const d = from + t2; if (!best || d < best.d) best = { d, sg }; break; }
                    from += t2 + 0.6;
                    if (from > 23) break;
                }
            }
            const sg = best ? best.sg : 1, wd = best ? best.d : 9;
            nx = -px * sg; nz = -pz * sg;
            D = { x: tt.x - nx * (wd - 0.7), z: tt.z - nz * (wd - 0.7) };
        }
        D.y = g.world.groundAt(D.x, D.z, ty + 3);
        const tx = -nz, tz = nx;                             // along the wall
        const at = (a, b) => ({ x: D.x + tx * a + nx * b, z: D.z + tz * a + nz * b, y: D.y });
        // how deep the pavement is in front of the door (the road's own width: the planters stay
        // off the carriageway and its parking lane, where the getaway car pulls in)
        let depth = 6;
        const rn = g.world.plan.nearestRoad(D.x, D.z, 60);
        if (rn) { const cls = ROAD_BY_ID[rn.edge.cls] || ROAD_BY_ID[1]; const kd = rn.dist - cls.width / 2; if (kd > 0) depth = Math.max(2.6, Math.min(6.5, kd - 0.6)); }
        const kb = depth / 6.5;
        const L = at(0, 3.2 * kb);
        const site = {
            t: tt, D, L, nx, nz, tx, tz, at,
            V: at(1.4, 0.9), G: at(-3.3, 3.8 * kb), depth,
            inYaw: Math.atan2(-nx, -nz), outYaw: Math.atan2(nx, nz),
            slots: [at(-1.0, -0.25), at(1.0, -0.25), at(-1.8, -0.25)].map((q) => ({ ...q, yaw: Math.atan2(D.x - q.x, D.z - q.z) })),
        };
        // (a walk-in bank, world/interiors/banks.js: the room, the vault, the guards' posts and cover move inside)
        const bankSeeds = g.banks ? g.banks.adopt(site, m, this) : null;
        // cover in front of the door (planters), then the cover map round it all
        this.propsK.hide();
        // (a U of planters round the forecourt: two along each side, two across the front with
        // a gap to walk through in the middle, two closing the front corners; the bank's wall is
        // the fourth side). Each is [along the wall, out from it, its long way in those terms].
        // (a shallow pavement: only the sides, which never close the way along the wall)
        const sides = [[-4.4, 1.4, 0, 1], [-4.4, 3.4, 0, 1], [4.4, 1.4, 0, 1], [4.4, 3.4, 0, 1]];
        const front = [[-2.1, 5.7, 1, 0], [2.1, 5.7, 1, 0]], corners = [[-3.75, 5.0, 0.83, -0.56], [3.75, 5.0, 0.83, 0.56]];
        const row = [[-5.2, 0, 1, 0], [-2.4, 0, 1, 0], [2.4, 0, 1, 0], [5.2, 0, 1, 0]].map((q) => [q[0], Math.max(1.6, depth * 0.62), q[2], q[3]]);
        const spots = depth < 4.5 ? row : depth < 5.5 ? [...sides, ...front] : [...sides, ...front, ...corners];
        const seeds = [];
        for (const [a, b0, ua, ub] of spots) {
            const b = depth < 4.5 ? b0 : Math.max(0.9, b0 * kb);
            const q = at(a, b);
            const near = cols.query(q.x, q.z, 2);
            if (near.some((c) => inside(c, q.x, q.z, q.y, 1.0))) continue;
            // its long way in the world, and the way its faces look
            const ux = tx * ua + nx * ub, uz = tz * ua + nz * ub, ul = Math.hypot(ux, uz) || 1;
            const lx = ux / ul, lz = uz / ul, fx = -lz, fz = lx;
            if (!this.propsK.block(q.x, q.z, Math.atan2(-lz, lx))) continue;
            for (const [u, v] of [[0.72, 0], [-0.72, 0], [0.72, 0.6], [-0.72, 0.6], [0.72, -0.6], [-0.72, -0.6]]) seeds.push(q.x + fx * u + lx * v, q.z + fz * u + lz * v);
        }
        if (bankSeeds) seeds.push(...bankSeeds);          // (cover inside the bank: the counter, the ropes, the desks)
        this.cover.begin(site.L.x, site.L.z, 34, seeds);
        // the ways the police come in: roads 45 to 65 m off, not behind the building
        site.entries = [];
        for (let k = 0; k < 10; k++) {
            const a = k / 10 * Math.PI * 2, r = 45 + (k % 3) * 9;
            const ex = L.x + Math.sin(a) * r, ez = L.z + Math.cos(a) * r;
            if ((ex - D.x) * nx + (ez - D.z) * nz < -5) continue;
            const nr = g.world.plan.nearestRoad(ex, ez, 40);
            if (nr && !site.entries.some((e) => dist(e, nr) < 25)) site.entries.push({ x: nr.x, z: nr.z, yaw: Math.atan2(L.x - nr.x, L.z - nr.z) });
        }
        if (!site.entries.length) site.entries.push({ x: L.x + nx * 50, z: L.z + nz * 50, yaw: 0 });
        // a roof for the tactical team's marksmen: a building (a big collider) 20 to 45 m off whose
        // top is 5 to 40 m up, the marksman at its edge nearest the bank with a line to the door
        site.roofs = [];
        for (const c of cols.query(L.x, L.z, 45).slice()) {
            if (site.roofs.length >= 2) break;
            if (!c.alive || c.type !== 0 || c.hx < 4 || c.hz < 4 || c.parked || c.prop || c.four) continue;
            if (c.y1 < ty + 5 || c.y1 > ty + 40) continue;
            const ex = Math.max(c.x - c.hx + 1, Math.min(c.x + c.hx - 1, L.x)), ez = Math.max(c.z - c.hz + 1, Math.min(c.z + c.hz - 1, L.z));
            const d = Math.hypot(ex - L.x, ez - L.z);
            if (d < 18 || d > 48) continue;
            if (site.roofs.some((r) => Math.hypot(r.x - ex, r.z - ez) < 10)) continue;
            if (cols.raycast(ex + (L.x - ex) / d * 0.8, c.y1 + 1.5, ez + (L.z - ez) / d * 0.8, L.x, L.y + 1.2, L.z, 0.5) < 1) continue;
            site.roofs.push({ x: ex, z: ez, y: c.y1 });
        }
        m.site = site;
        return site;
    }
    // A point on a road `r` metres off, away from the police the crew knows about (their
    // patrol cars' middle), a little to the side so the route is not straight down a road they hold.
    awayFromPolice(c, r) {
        const g = this.game, pol = g.police;
        let x = 0, z = 0, n = 0;
        if (pol) for (const u of pol.units) { const p = u.car.group.position; x += p.x; z += p.z; n++; }
        let a = n ? Math.atan2(c.x - x / n, c.z - z / n) : Math.random() * 6.283;
        a += (Math.random() - 0.5) * 0.9;
        for (let k = 0; k < 6; k++) {
            const nr = g.world.plan.nearestRoad(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 120);
            if (nr) return { x: nr.x, z: nr.z };
            a += 0.6;
        }
        return { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r };
    }
    // The next leg of a zig-zag: a road point 150 to 220 m off to the left, the right or ahead
    // of the car (never back), the one furthest from the patrol cars.
    shakePoint(c, yaw, goal = null) {
        const g = this.game, pol = g.police;
        let best = null, bs = -1e9;
        for (const da of [Math.PI / 2, -Math.PI / 2, 0.35, -0.35]) {
            const a = yaw + da, r = 150 + Math.random() * 70;
            const nr = g.world.plan.nearestRoad(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 80);
            if (!nr) continue;
            let s = Math.abs(da) > 1 ? 40 : 0;
            if (pol) for (const u of pol.units) { const p = u.car.group.position; s += Math.min(250, Math.hypot(p.x - nr.x, p.z - nr.z)); }
            if (nr.edge.cls === 2) s += 60;          // an alley
            if (goal) s -= 0.2 * Math.hypot(goal.x - nr.x, goal.z - nr.z);          // (CREW AI round 12: not too far from the switch car)
            if (s > bs) { bs = s; best = { x: nr.x, z: nr.z }; }
        }
        return best || this.awayFromPolice(c, 200);
    }
    // CREW AI (round 12): the next leg of a weave towards `goal` while the police can see the car:
    // a road 70 to 130 m off to the side or ahead (a turn breaks their line of sight), scored by
    // the progress towards the goal, the distance from the chasing cars, a wall between them and
    // it, an alley; never back towards them
    weavePoint(c, yaw, goal) {
        const g = this.game, pol = g.police, cols = g.world.colliders;
        let best = null, bs = -1e9;
        const d0 = goal ? Math.hypot(goal.x - c.x, goal.z - c.z) : 0;
        for (const da of [Math.PI / 2, -Math.PI / 2, 0.6, -0.6, 0]) {
            const a = yaw + da, r = 70 + Math.random() * 60;
            const nr = g.world.plan.nearestRoad(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 45);
            if (!nr || Math.hypot(nr.x - c.x, nr.z - c.z) < 40) continue;
            let s = Math.abs(da) > 0.3 ? 35 : 0;
            if (goal) s += 0.8 * (d0 - Math.hypot(goal.x - nr.x, goal.z - nr.z));
            if (pol) for (const u of pol.units) {
                if (u.pursue === false) continue;
                const p = u.car.group.position;
                s += Math.min(180, Math.hypot(p.x - nr.x, p.z - nr.z)) * 0.5;
                if (cols.raycast(p.x, p.y + 1.2, p.z, nr.x, (p.y || 0) + 1.2, nr.z, 2.5) < 1) s += 40;
            }
            if (nr.edge.cls === 2) s += 30;
            if (s > bs) { bs = s; best = { x: nr.x, z: nr.z }; }
        }
        return best || this.shakePoint(c, yaw, goal);
    }
    truckRear(m) { return m.truckRear || this.siteOf(m).V; }
    // A place for the marksman: 35 to 55 m off with a line to the target, the cover there if any
    vantage(site) {
        const g = this.game;
        for (let k = 0; k < 12; k++) {
            const a = k / 12 * Math.PI * 2, r = 38 + (k % 2) * 12;
            const x = site.L.x + Math.sin(a) * r, z = site.L.z + Math.cos(a) * r;
            const y = g.world.groundAt(x, z, site.L.y + 3);
            if (Math.abs(y - site.L.y) > 3) continue;
            if (g.world.colliders.query(x, z, 1).some((c) => inside(c, x, z, y, 0.4))) continue;
            if (g.world.colliders.raycast(x, y + 1.5, z, site.L.x, site.L.y + 1.5, site.L.z, 0.5) >= 1) return { x, z };
        }
        return { x: site.L.x + site.nx * 30, z: site.L.z + site.nz * 30 };
    }

    // ------------------------------------------------------------------ the police waves
    startWaves(m, secs, n, o = {}) {
        const h = this.def(m), site = this.siteOf(m);
        const list = this.waves ? this.waves.list : [];
        const t0 = this.waves ? this.waves.t : 0;
        for (let k = 0; k < n; k++) {
            const tier = h.tier;
            const swat = (o.swat || tier >= 3) && (k > 0 || tier >= 4);
            const kind = swat ? 'swat' : 'police';
            const num = Math.min(5, (swat ? 3 : 3) + Math.floor(tier / 2));
            list.push({ t: t0 + 4 + secs * k / Math.max(1, n), kind, n: num, at: site.entries[(k + (this.waveN || 0)) % site.entries.length], roof: (o.roof || tier >= 3) && k === n - 1 });
        }
        this.waveN = (this.waveN || 0) + n;
        this.waves = { list, t: t0 };
        const g = this.game;
        if (g.crimes && m.approach === 'loud') g.crimes.setWanted(Math.max(Math.min(4, 2 + Math.floor(h.tier / 2)), g.police ? g.police.wanted : 0), `${h.bank} is being robbed`, { desc: true, gun: true });
    }
    wavesPending() { return !!(this.waves && this.waves.list.length); }
    waveTick(m, dt) {
        const W = this.waves;
        if (!W) return;
        W.t += dt;
        while (W.list.length && W.list[0].t <= W.t) {
            const w = W.list.shift();
            this.spawnWave(m, w);
        }
    }
    spawnWave(m, w) {
        const M = this.M, site = this.siteOf(m);
        // their car first: cover for them (cover points beside it)
        const at = w.at;
        M.cars.spawn({ kind: 'police', mode: 'park' }, at.x, at.z, at.yaw || 0, (car) => {
            if (car) { car.lightsOn = true; car.siren = true; }
        });
        for (const [a, b] of [[2.6, 0], [-2.6, 0], [0, 3], [0, -3]]) this.cover.add(at.x + a, at.z + b, 0xff);
        this.foes.wave(w.kind, at, w.n);
        if (w.roof && site.roofs.length) {
            const r = site.roofs[0];
            this.foes.add('swat', r.x, r.z, { roof: r.y, hold: true });
            if (site.roofs[1]) this.foes.add('swat', site.roofs[1].x, site.roofs[1].z, { roof: site.roofs[1].y, hold: true });
        }
        this.game.ui.toast(w.kind === 'swat' ? 'The tactical team is here' : 'Police at the doors', { kind: 'bad', key: 'four-wave', secs: 2.5 });
    }
    // A quiet job heard of: it goes loud
    alarmed(m, why) {
        const g = this.game, h = this.def(m);
        this.squad.wentLoud = true; this.squad.quiet = false;
        if (m.approach === 'quiet') { m.approach = 'loud'; m.wentLoud = true; g.ui.big('IT HAS GONE LOUD', 2.5); }
        g.ui.message(why, 3);
        if (g.crimes) g.crimes.setWanted(Math.max(2, (g.police ? g.police.wanted : 0) + 1), why, { desc: true });
        if (!this.waves || !this.waves.list.length) this.startWaves(m, 30, Math.max(1, (h.waves || {}).quiet || 1));
    }

    // ------------------------------------------------------------------ the switch car
    switchCars(m, at, done) {
        const g = this.game, M = this.M, G = this.getaway, S = this.squad, old = G.car;
        const p = this.planOf(m);
        const k = M.where.kerb(at.x + 3, at.z + 3, 'kerb', 60) || at;
        M.cars.spawn({ kind: at.kind || 'saloon', paint: at.paint ?? 0x7a7f86, mode: 'park' }, k.x, k.z, k.yaw || 0, (car) => {
            if (old) { old.setControls = undefined; delete old.setControls; }
            G.release();
            G.attach(car, G.driver.skill);
            prepCar(car, true);           // GETAWAY FIX: the switch car is prepared too (lighter)
            G.mode = 'escape';
            for (const mt of S.mates) if (mt.car === old) mt.car = car;
            if (g.vehicle === old) { if (g.mode === 'drive') M.out(); g.player.place(k.x + 2, g.world.groundAt(k.x + 2, k.z), k.z, 0); g.enterVehicle(car, true); }
            if (old && g.vehicles.includes(old)) { old.controls.throttle = 0; old.controls.brake = 1; old.controls.handbrake = 1; }
            const C = g.crimes, w = g.police ? g.police.wanted : 0;
            if (C && w > 0) { const n = Math.max(0, w - 2); if (n === 0) C.clearWanted('They are looking for the other car', {}); else C.setWanted(n, 'They are looking for the other car', {}); }
            m.swapped = { before: w, after: g.police ? g.police.wanted : 0 };
            void p;
            if (done) done();
        });
    }

    // ------------------------------------------------------------------ switching on the job
    // Become character j where they stand; the AI takes over the one the player leaves.
    switchTo(j) {
        const g = this.game, S = this.squad, R = g.roster, M = this.M;
        if (!S.active || j === g.who) return false;
        const mt = S.mateOf(j);
        if (!mt || mt.out) return false;
        const old = g.who, W = g.weapons, pb = this.playerBags || 0;
        const res = S.swap(j);
        if (!res) return false;
        const to = res.to, nm = res.mate, from = res.from;
        // where the new mate (the old character) is: the player's place, the player's car seat
        if (from.car) { nm.car = from.car; nm.seat = to.car === from.car ? to.seat : 0; if (S.roles.driver === old) nm.seat = 0; nm.task = to.car ? to.task : { kind: 'car' }; }
        // become j
        this.become(j);
        if (to.car) {
            if (g.vehicle !== to.car) { if (g.mode === 'drive') { const v = g.vehicle; v.vel.set(0, 0, 0); g.vehicle = null; g.mode = 'foot'; if (g.onExitVehicle) g.onExitVehicle(v); } const c = to.car.group.position; g.player.place(c.x + 2, g.world.groundAt(c.x + 2, c.z), c.z, 0); g.enterVehicle(to.car, true); }
        } else {
            if (g.mode === 'drive' && g.vehicle) {
                // out of the seat at once (the car stays, with the old character in it)
                const v = g.vehicle;
                v.controls.throttle = 0; v.controls.brake = 1;
                if (g.onExitVehicle) g.onExitVehicle(v);
                v.driver = null; g.vehicle = null; g.mode = 'foot';
                if (g.people && g.people.seq && g.people.seq.player) { try { g.people.seq.player.finish(true); } catch (e) { /* no sequence */ } }
            }
            g.player.place(to.x, g.world.groundAt(to.x, to.z, to.y + 2), to.z, to.yaw);
            g.player.setVisible(true); g.player.knock = 0;
            g.rig.yaw = to.yaw; g.rig.pitch = -0.1;
        }
        if (W) W.health = Math.max(20, to.hp);
        this.playerBags = to.bags || 0;
        nm.bags = pb;
        S.statOf(j);
        this.switches = (this.switches || 0) + 1;
        g.ui.big(PLAYERS[j].toUpperCase(), 1.6);
        g.ui.message(`${R ? R.chars[j].name : PLAYERS[j]}: ${Object.keys(S.roles).find((k) => S.roles[k] === j)}. ${PLAYERS[old]} is with the AI now.`, 3);
        if (M.current) M.current.who = j;
        return true;
    }
    // The player is character j from now on, here (no flight across the map).
    become(j) {
        const g = this.game, R = g.roster, old = g.who;
        if (R) R.stash();
        g.who = j;
        if (g.weapons && g.loadouts[j]) g.weapons.use(g.loadouts[j]);
        if (R) {
            g.money = R.chars[j].money;
            if (g.ui.setMoney) g.ui.setMoney(g.money, true);
            R.applyLook();
            const c = R.chars[j];
            if (c.actor && g.people) { g.people.release(c.actor); c.actor = null; }
            c.away = null; c.shown = null;
            const P = g.playerPos(), oc = R.chars[old];
            oc.away = { x: P.x, z: P.z, yaw: 0, pose: 'inside', doing: 'on a job with you', onWay: false, drove: false, parked: true, veh: null, t: g.playTime, hold: true };
            if (oc.actor && g.people) { g.people.release(oc.actor); oc.actor = null; }
        }
    }

    // ------------------------------------------------------------------ wrappers round the missions
    wrap() {
        const g = this.game, M = this.M;
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            const def = M.defs.get(id);
            if (!this.isFour(def)) return start(id, opts);
            // the character the player chose to play, before the crew forms round them
            if (def.kind === 'heist' && (opts.force || !M.why(def))) { const p0 = this.planOf({ def }); if (p0.play !== g.who && p0.play >= 0) this.become(p0.play); }
            const ok = start(id, opts);
            const m = M.current;
            if (!ok || !m) return ok;
            g.noSwitch = null;
            if (def.kind === 'setup') {
                const h = M.defs.get(def.heist);
                const t = M.where.resolve(h.target, { points: m.points }, `${h.id}:target`) || (h.target.or && M.where.resolve(h.target.or, { points: m.points }, `${h.id}:target:or`));
                if (t) m.points.target = t;
                return ok;
            }
            const p = this.planOf(m);
            m.roles = { ...p.roles };
            m.bags = 0;
            this.playerBags = 0;
            // the four have lain low: no stars carried in
            const R = g.roster;
            if (R) for (let i = 0; i < 4; i++) if (i !== g.who && R.chars[i]) { R.chars[i].wanted = 0; R.chars[i].desc = null; }
            if (p.stage && p.stage.approach === m.approach && p.stage.i > 0 && !opts.fresh) {
                const st = p.stage;
                if (m.o) M.endStep(m.o);
                m.o = null;
                m.bags = st.bags || 0; m.loot = st.loot || 0;
                if (!m.points.target) { const t = M.place(def.target, m, { i: 'target' }, true); if (t) m.points.target = t; }
                g.ui.toast('Picked up from the last checkpoint', { kind: 'mission', key: 'mission', secs: 3 });
                M.beginStep(Math.min(st.i, M.stepsOf(m).length - 1));
            }
            return ok;
        };
        const begin = M.beginStep.bind(M);
        M.beginStep = (i) => {
            const m0 = M.current;
            const four = m0 && this.isFour(m0.def) && m0.def.kind === 'heist';
            if (four) this.ensureSquad(m0);
            begin(i);
            const m = M.current;
            if (!m || !m.o || !four) return;
            g.noSwitch = null;               // (any of the four, at any time: roster.refusal below)
            const d = m.o.def;
            if (d.checkpoint) {
                const p = this.planOf(m);
                p.stage = { i, approach: m.quietOut ? 'quiet' : m.approach, bags: m.bags || 0, loot: Math.round(m.loot || 0) };
                g.autosaveSoon('heist');
            }
        };
        const payout = M.payout.bind(M);
        M.payout = (m) => (this.isFour(m.def) ? this.payout(m) : payout(m));
        const clearWorld = M.clearWorld.bind(M);
        M.clearWorld = (m) => { clearWorld(m); if (m && this.isFour(m.def)) this.endJob(m); };
        // switching on the job: any of the four, at once, where they are
        const R = g.roster;
        if (R) {
            const ref = R.refusal.bind(R);
            R.refusal = (i, phone) => {
                if (this.on() && this.squad.active) {
                    if (i === g.who) return `You are ${R.cur.name}`;
                    const mt = this.squad.mateOf(i);
                    if (!mt) return ref(i, phone);
                    if (mt.out) return `${PLAYERS[i]} is out of the job`;
                    if (this.sceneOn) return 'After the briefing';
                    if (this.squad.playerDown) return 'Not while you are down';
                    if (g.people && g.people.seq && g.people.seq.active) return 'Not while getting in or out of a car';
                    return null;
                }
                return ref(i, phone);
            };
            const request = R.request.bind(R);
            R.request = (i) => {
                if (this.on() && this.squad.active) {
                    const why = R.refusal(i);
                    if (why) { g.ui.message(why, 3); R.lastRefusal = why; return false; }
                    R.lastRefusal = null;
                    return this.switchTo(i);
                }
                return request(i);
            };
        }
        // the player down on a job: the crew comes (30 s), unless nobody is left to come
        const W = g.weapons;
        if (W) {
            const ko = W.knockOut.bind(W);
            this.squad.realKnockOut = () => ko();
            W.knockOut = () => { if (this.on() && this.squad.active && this.squad.downPlayer()) return; ko(); };
            const dmg = W.damagePlayer.bind(W);
            W.damagePlayer = (n, ...rest) => { if (this.squad.playerDown) return; dmg(n, ...rest); };
        }
        // a blast hurts the foes too
        const O = g.ordnance;
        if (O && O.boom) {
            const boom = O.boom.bind(O);
            O.boom = (x, y, z, kind, opts = {}) => { const r = boom(x, y, z, kind, opts); if (this.foes.list.length && (kind === 'frag' || !kind || kind === 'c4' || kind === 'rpg' || kind === 'sticky')) this.foes.blast(x, y, z, 8, 560); return r; };
        }
    }

    // What a job leaves behind (also before a retry from a checkpoint).
    endJob(m) {
        const g = this.game, S = this.squad, R = g.roster;
        // the others go back to their own day where they are
        if (R && S.active) for (const mt of S.mates) {
            const c = R.chars[mt.i];
            c.away = { x: mt.x, z: mt.z, yaw: mt.yaw || 0, pose: 'stand', doing: 'lying low after a job', onWay: false, drove: false, parked: true, veh: { x: mt.x + 5, z: mt.z, yaw: 0 }, t: g.playTime, hold: false };
            c.shown = null;
        }
        S.end();
        this.foes.clear();
        this.crowd.end();
        this.getaway.release();
        this.propsK.hide();
        this.waves = null; this.waveN = 0;
        this.playerBags = 0;
        const W = g.weapons;
        if (W && W.targets === this.foes.hitter) { W.targets = this.foes.prevTargets || null; this.foes.prevTargets = null; }
        if (this.slowed) { g.player.speedMul = 1; this.slowed = false; }
        if (g.police) g.police.pursuitCap = null;      // GETAWAY FIX: every patrol car may chase again
        void m;
    }

    // ------------------------------------------------------------------ the money: four ways
    payout(m) {
        const g = this.game, h = this.def(m), plan = this.planOf(m), S = this.squad, R = g.roster;
        const approach = m.quietOut ? 'quiet' : m.approach === 'escape' ? 'quiet' : m.approach;
        const base = (h.base[approach] || h.base.quiet) * (m.wentLoud ? 0.85 : 1);
        const total = m.bagsTotal || (h.bags ? h.bags.n : 1);
        const carried = Math.min(total, m.bags || 0);
        const take = base * (total ? 0.25 + 0.75 * carried / total : 1) + (m.loot || 0);
        const lines = [`Take: ${money(take)} (${carried} of ${total} bags${m.wentLoud ? ', it went loud' : ''})`];
        const share = Math.round(take / 4);
        const shares = {}, lost = [];
        for (let i = 0; i < 4; i++) {
            const mt = S.mateOf(i);
            if (mt && mt.out) { lost.push(i); shares[i] = 0; lines.push(`${PLAYERS[i]} did not make it out: the share is lost`); continue; }
            if (i === g.who) g.money += share;
            else if (R && R.chars[i]) R.chars[i].money += share;
            shares[i] = share;
            lines.push(`${PLAYERS[i]}'s share: ${money(share)}`);
        }
        const ai = S.report();
        plan.lastTake = Math.round(take);
        plan.stage = null;
        plan.split = { take: Math.round(take), shares, bags: carried, total };
        this.lastSplit = { id: h.id, take: Math.round(take), shares, bags: carried, total, lost, ai };
        return { lines, mine: share, take, lost: [] };
    }

    // ------------------------------------------------------------------ a job done: the news, the next job
    onDone(e) {
        const g = this.game, M = this.M, def = M.defs.get(e.id);
        if (!def || !this.isFour(def) || def.kind !== 'heist') return;
        const s = this.lastSplit && this.lastSplit.id === def.id ? this.lastSplit : null;
        const take = s ? s.take : 0;
        const head = FOUR_NEWS[def.id] || def.name;
        const text = `${head}. Police say the robbers, four of them, took ${take ? `about ${money(Math.round(take / 10000) * 10000)}` : 'an unknown sum'} and were gone before the road blocks closed.`;
        if (g.phone && g.phone.notify) g.phone.notify({ from: 'City Newsdesk', text, kind: 'news' });
        const S = g.social;
        if (S) {
            const post = { kind: 'news', from: 'City Newsdesk', headline: head, text, heist: def.id, take };
            try { if (typeof S.news === 'function') S.news(post); else if (typeof S.report === 'function') S.report(post); else if (typeof S.post === 'function') S.post({ user: 'citynewsdesk', kind: 'news', text: `BREAKING: ${head}. ${text}`, likes: 1200 }); } catch (err) { console.warn('four: social', err); }
        }
    }
    announce() {
        const g = this.game, M = this.M, st = M.state;
        if (M.current) return;
        for (const id of FOUR_IDS) {
            const k = `fourmsg:${id}`;
            if (st.flags[k] || M.isDone(id)) continue;
            const def = M.defs.get(id);
            if (!def || M.locked(def)) continue;
            st.flags[k] = 1;
            const p = M.startOf(def);
            const who = miamify(['Lena Sorokin', 'Tomas Reyes', 'Dez Okafor', 'Mara Vance'][FOUR_IDS.indexOf(id) % 4]);      // (round 23: in another city, its own four)
            const text = id === 'f4_branch' ? 'All four of us. The warehouse by the works, tonight. Bring nothing but yourself.' : `Next one: ${def.name.replace('The Four: ', '')}. The board is up at the warehouse.`;
            // (CREW HEIST LABELS, game/crewcall.js: the notification says what kind of job it is)
            if (g.phone && g.phone.notify) g.phone.notify({ from: who, text: `Crew heist · ${text}${g.crewCall ? ' Call the crew in from the phone (Crew).' : ''}`, wp: p ? { x: p.x, z: p.z, label: `Crew heist: ${def.name}` } : null });
            if (!st.offered[id]) st.offered[id] = who;
            break;
        }
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game;
        this.msgT -= dt;
        if (this.msgT <= 0) { this.msgT = 3; this.announce(); }
        if (!this.squad.active) return;
        if (!this.on()) { this.endJob(this.M.current); return; }
        // a loud job inside the bank: a masked crew with guns is not "busted" by a patrol car
        // (police.js arrests a slow player next to a car below three stars with guns)
        const m = this.M.current, ty = m && m.o ? m.o.def.type : '';
        if (m && m.approach === 'loud' && (ty === 'breach' || ty === 'vault4' || ty === 'bags4' || ty === 'hold4' || ty === 'ambush')) {
            const pol = g.police;
            if (pol && (pol.wanted < 3 || !pol.gunCrime) && g.crimes) { g.crimes.setWanted(3, 'An armed robbery', { desc: true, gun: true }); pol.gunCrime = true; }
        }
        const t0 = performance.now();
        this.orders.update(dt);
        this.getaway.update(dt);
        const t1 = performance.now();
        this.squad.update(dt);
        const t2 = performance.now();
        this.foes.update(dt);
        const t3 = performance.now();
        this.crowd.update(dt);
        const t4 = performance.now();
        // (each part's time this frame and its running maximum: the tests read them)
        const T = this.ms || (this.ms = { car: 0, squad: 0, foes: 0, crowd: 0, sum: {}, n: 0 });
        T.car = t1 - t0; T.squad = t2 - t1; T.foes = t3 - t2; T.crowd = t4 - t3; T.n++;
        for (const k of ['car', 'squad', 'foes', 'crowd']) T.sum[k] = (T.sum[k] || 0) + T[k];
        // the player's own bags
        const k = this.playerBags > 0 ? Math.max(0.45, 1 - this.playerBags * (this.squad.bagKg || 15) / 150) : 1;
        if (k < 1) { g.player.speedMul = Math.min(g.player.speedMul || 1, k); this.slowed = true; } else if (this.slowed) { g.player.speedMul = 1; this.slowed = false; }
    }
    blips(out) { if (!this.squad.active) return; this.squad.blips(out); this.foes.blips(out); }
}

export function installFour(game) {
    const M = game.missions;
    if (!M) return null;
    const F = new Four(game, M);
    game.four = F;
    game.systems.push(F);
    return F;
}
