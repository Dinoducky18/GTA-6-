// The service jobs, played with the game's own vehicles, people, fire and police:
//
//   tow        back the wrecker up to a broken-down car, E hooks it (jobkit.js Hitch: it is
//              lifted by one axle and follows the truck), bring it to the yard; damage to
//              it comes off the pay
//   paramedic  reach the patient (someone lying at the roadside), he is carried to the
//              back of the ambulance on a stretcher, then the nearest hospital against a
//              health bar that rough driving runs down
//   fire       a car, a building front or a field burns (crime/fire.js's flames and
//              smoke); hold the fire button to spray the engine's cannon along the
//              camera's line until it is out; left alone it spreads
//   taxi       the fare walks up and gets in (carseq.js), names a place, tips for a smooth
//              and quick ride, gets out and pays
//   rubbish    a round of sacks at the kerb in the refuse truck, then back to the depot
//   bus        a route of stops in the city bus: people get on and off, the timetable pays
//   police     from a patrol car: an offender's car is marked; stop it (ram it, box it in,
//              shoot its tyres)
//
// A shift starts in the service vehicle with the key the screen shows (E), or at the
// job's marker in that vehicle. The vehicles stand at their bases (tow yards, paramedic
// stations and hospitals, fire stations, taxi ranks, depots, police stations: chosen by
// rule from the places actsites.js and the world give), made when the player comes near
// and dropped again far away, as fleet.js does. Every call done is a level: pay rises and
// the clock tightens through a shift. Kept in game.progress.jobs, per job: lv (the
// highest level finished in one shift), n (levels finished in all), c (by county), best
// (most earned in a shift), r (the reward for ten levels in one shift was given).

import * as THREE from 'three';
import { ROAD_BY_ID, COUNTIES } from '../world/plan.js';
import { Rng, clamp, wrapAngle } from '../core/rng.js';
import { momentOf } from './dialogue_ctx.js';
import { PROFILES } from '../vehicles/carprofiles.js';
import { liveryOf } from '../vehicles/carinst.js';
import { prebuild } from '../vehicles/carprebuild.js';
import { isBuilt } from '../vehicles/carbody.js';
import { setPartOpen } from '../vehicles/carparts.js';
import { Hitch, WaterJet, Patrols, Hostiles, Marks, Pursuit } from './jobkit.js';
import { Encounters } from './encounters.js';
import { jobSelfTest } from './jobtests.js';
import { voiceKey } from '../audio/speech.js';
import { usd, rate, money } from './prices.js';

export const JOBS = {
    tow: { name: 'tow truck', title: 'TOW TRUCK', vehicle: 'wrecker', also: [], hint: 'start a tow shift', reward: 'damage to a towed car costs half as much' },
    ambulance: { name: 'ambulance', title: 'PARAMEDIC', vehicle: 'ambulance', also: ['ambovan'], hint: 'start a paramedic shift', reward: 'getting into an ambulance restores your health and gives 25 armour' },
    fire: { name: 'fire engine', title: 'FIREFIGHTER', vehicle: 'firetruck', also: [], hint: 'answer fire calls', reward: 'the water cannon puts fires out twice as fast' },
    taxi: { name: 'taxi', title: 'TAXI', vehicle: 'taxi', also: [], hint: 'start a taxi shift', reward: 'tips are doubled' },
    rubbish: { name: 'refuse truck', title: 'RUBBISH ROUND', vehicle: 'garbage', also: [], hint: 'start a rubbish round', reward: 'a fifth more pay on every round' },
    bus: { name: 'bus', title: 'BUS ROUTE', vehicle: 'bus', also: ['routemaster', 'coaster', 'schoolbus', 'coach'], hint: 'drive a bus route', reward: 'a fifth more pay on every route' },
    police: { name: 'patrol car', title: 'PATROL', vehicle: 'police', also: ['policecharger', 'policesuv', 'policetahoe'], hint: 'look for offenders', reward: 'half as much again for every offender stopped' },
};
// the kinds of place (actsites.js) that are a job's base
export const SITE_JOB = { tow: 'tow', ambulance: 'ambulance', fire: 'fire', taxi: 'taxi', rubbish: 'rubbish', bus: 'bus' };
// (metres from the player: a base's vehicle is a parked car within NEAR, a real car within CLOSE, gone beyond FAR)
const NEAR = 240, FAR = 300, CLOSE = 42;
const WANT_SOON = { whole: true, urgent: false }, WANT_NOW = { whole: true, urgent: true };
const BROKEN = ['saloon', 'hatch', 'suv', 'civic', 'corolla', 'accord', 'golf1', 'volvo240', 'pickup', 'prius', 'beetle', 'crownvic'];
const FAST = ['muscle', 'mustang', 'challenger', 'charger', 'wrx', 'evo', 'm3', 'supra'];
const PAINTS = [0x8a1c1c, 0x1c3a6a, 0xd8d8d2, 0x2a2a2e, 0x3a6a3a, 0xc8a020, 0x6a6e74, 0x7a3a1a];
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const bar = (k) => { const n = Math.round(clamp(k, 0, 1) * 12); return `<span style="font-family:monospace"><span style="color:${k > 0.5 ? '#7dff9a' : k > 0.25 ? '#ffc23a' : '#ff5a5a'}">${'='.repeat(n)}</span><span style="color:#557">${'-'.repeat(12 - n)}</span></span>`; };

export function installJobs(game) {
    if (!game.activities || !game.activities.map) return null;
    const J = new Jobs(game);
    game.jobs = J;
    game.systems.push(J);
    return J;
}

export class Jobs {
    constructor(game) {
        this.game = game;
        this.perfName = 'jobs';
        this.JOBS = JOBS; this.lines = 0;
        this.act = game.activities; this.map = this.act.map;
        this.world = game.world; this.plan = game.world.plan;
        this.rng = new Rng(90210);
        this.hitch = new Hitch(game);
        this.jet = new WaterJet(game);
        this.hostiles = new Hostiles(game);
        this.marks = new Marks(game);
        this.timer = 0; this.hintT = 0; this.fairAt = -1; this.inJob = null;
        this.slots = [];
        this.buildSlots();
        for (const k of new Set(this.slots.map((sl) => sl.kind))) { prebuild.want(k, 2); prebuild.want(k, 1); }
        // (a base's parked car is not one to break into: it turns into the real, free one as the player walks up)
        if (game.parked && game.parked.nearest) { const near = game.parked.nearest.bind(game.parked); game.parked.nearest = (p, r) => { const c = near(p, r); return c && c.jobSlot ? null : c; }; }
        this.buildMeshes();
        this.wrapLaw();
        this.encounters = new Encounters(game, this);
        game.encounters = this.encounters;
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('service', { name: 'Service vehicles', kind: 'a service vehicle to take for its job (free to use)', color: '#ffe08a', icon: 'car' });
        // getting into an ambulance, for one who has finished ten paramedic levels in a shift
        const on = game.onEnterVehicle;
        game.onEnterVehicle = (v) => { if (on) on(v); this.entered(v); };
        this.phone();
    }

    // ------------------------------------------------------------------ what is kept
    get all() { const p = this.game.progress; if (!p.jobs || typeof p.jobs !== 'object' || Array.isArray(p.jobs)) p.jobs = {}; return p.jobs; }
    rec(job) {
        const A = this.all;
        let r = A[job];
        if (!r || typeof r !== 'object') r = A[job] = { lv: 0, n: 0, c: [0, 0, 0], best: 0, r: 0 };
        if (!Array.isArray(r.c)) r.c = [0, 0, 0];
        // (whatever a save holds: numbers, or nought)
        for (const k of ['lv', 'n', 'best', 'r']) if (!Number.isFinite(r[k])) r[k] = 0;
        for (let i = 0; i < 3; i++) if (!Number.isFinite(r.c[i])) r.c[i] = 0;
        return r;
    }
    perk(job) { const A = this.game.progress.jobs; return !!(A && A[job] && A[job].r); }
    // (the clock tightens through a shift, down to three fifths)
    tight(level) { return Math.max(0.6, 1 - 0.035 * (level - 1)); }

    // ------------------------------------------------------------------ the law
    // Whoever a job marks as fair game (a robber, a bounty, a gang that attacks, the driver
    // of a car to stop) can be brought down without it being an assault on a bystander.
    wrapLaw() {
        const g = this.game, peds = g.peds, C = g.crimes;
        if (peds) {
            const shot = peds.shot;
            peds.shot = (p, ...a) => { if (p && p.fair) this.fairAt = g.realTime; return shot.call(peds, p, ...a); };
            const shoved = peds.shoved;
            if (shoved) peds.shoved = (p, ...a) => { if (p && p.fair) this.fairAt = g.realTime; return shoved.call(peds, p, ...a); };
        }
        const hit = g.onPedHit;
        g.onPedHit = (p, v) => { if (p && p.fair) { this.fairAt = g.realTime; return; } if (hit) hit(p, v); };
        if (g.police) {
            const crime = g.police.crime;
            g.police.crime = (type, pos, ...r) => { if ((type === 'shootped' || type === 'ped') && this.fairAt === g.realTime) return undefined; return crime.call(g.police, type, pos, ...r); };
        }
        if (C && C.report) {
            const report = C.report;
            C.report = (type, pos, o) => { if (o && o.victim && o.victim.fair) return null; return report.call(C, type, pos, o); };
        }
    }

    // ------------------------------------------------------------------ the bases
    // Where a job's vehicle stands beside a place at the kerb (x, z on edge e at t, on the
    // side the place is on): a little way along the road, clear of the marker's ring.
    bay(x, z, kind, e, t) {
        const plan = this.plan;
        if (!e) { const nr = plan.nearestRoad(x, z, 120); if (!nr) return null; e = nr.edge; t = nr.t; }
        const A = plan.nodes[e.a], B = plan.nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const side = (x - (A.x + (B.x - A.x) * t)) * -dz + (z - (A.z + (B.z - A.z) * t)) * dx >= 0 ? 1 : -1;
        const P = PROFILES[kind], L = P ? P.L : 5, W = P ? Math.max(P.W, P.box ? P.box.w : 0) : 2;
        const step = 6.5 + L / 2;
        // (on the side of the marker with more road before the junction: clear of its crossing
        // and the turning traffic where the road is long enough, and never in the marker's ring)
        const s0 = t * e.len, s1 = s0 + step, s2 = s0 - step;
        let s = Math.min(s1, e.len - s1) >= Math.min(s2, e.len - s2) ? s1 : s2;
        s = clamp(s, Math.min(L / 2 + 3, e.len / 2), Math.max(e.len - L / 2 - 3, e.len / 2));
        if (Math.abs(s - s0) < step - 1.5) return null;          // (the road is too short for it)
        // (in the parking lane; at the kerb of a street without one; on the verge of a country road)
        const off = (cls.park > 0 || cls.walk > 0 ? cls.width / 2 - (cls.park > 0 ? 0.1 : 0.3) - W / 2 : cls.width / 2 + W / 2 + 0.5) * side;
        const px = A.x + dx * s - dz * off, pz = A.z + dz * s + dx * off;
        if (!this.world.onLand(px, pz)) return null;
        return { x: px, z: pz, yaw: Math.atan2(dx * side, dz * side) };
    }
    buildSlots() {
        const plan = this.plan, spots = this.world.content.spots || {};
        const add = (job, kind, b, site, name, at) => { if (b) this.slots.push({ job, kind, x: b.x, z: b.z, yaw: b.yaw, site: site || null, at: at || site, name, vehicle: null, tried: 0, blip: { x: b.x, z: b.z, color: '#ffe08a', cat: 'service', icon: 'car', size: 3.5, label: name, kind: `${JOBS[job].name}: get in and press E` } }); };
        const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
        for (const s of this.map.sites) {
            const job = SITE_JOB[s.kind];
            if (!job) continue;
            const kind = JOBS[job].vehicle;
            add(job, kind, this.bay(s.x, s.z, kind, plan.edges[s.edge], s.t), s, `${up(JOBS[job].name)} (${s.name})`);
        }
        for (const s of spots.taxi || []) add('taxi', 'taxi', this.bay(s.x, s.z, 'taxi'), null, `Taxi (${s.name || 'taxi rank'})`, s);
        for (const s of spots.hospitals || []) add('ambulance', 'ambulance', this.bay(s.x, s.z, 'ambulance'), null, `Ambulance (${s.name || 'hospital'})`, s);
        for (const s of spots.police || []) add('police', 'police', this.bay(s.x, s.z, 'police'), null, `Patrol car (${s.name || 'police station'})`, s);
    }
    // A base's vehicle is drawn as a parked car (one of ai/parked.js's instances: a draw
    // call or two for all of a model, where a car of its own is about thirty-five) until
    // the player is close; then it is a real car to get into, and a parked one again when
    // he has gone. `park` puts the parked car there, `unpark` takes it away.
    park(sl) {
        const g = this.game, PK = g.parked, cols = this.world.colliders, S = PROFILES[sl.kind];
        if (!PK || !PK.buckets || !cols || !S) return false;
        // (no parked car in the bay, nor in the ring of the job's marker beside it)
        if (!sl.cleared) { sl.cleared = true; PK.clearAround(sl.x, sl.z, 7); if (sl.site) PK.clearAround(sl.site.x, sl.site.z, 6); }
        const liv = liveryOf(sl.kind);
        const c = sl.rec || (sl.rec = { kind: sl.kind, model: true, x: sl.x, y: 0, z: sl.z, rot: sl.yaw, color: liv !== null && liv !== undefined ? liv : sl.kind === 'police' ? 0x111111 : 0xd8d8d2, jobSlot: sl, taken: false, col: null });
        c.y = this.world.groundAt(sl.x, sl.z); c.taken = false;
        const key = PK.key(sl.x, sl.z);
        let b = PK.buckets.get(key);
        if (!b) PK.buckets.set(key, b = []);
        if (!b.includes(c)) b.push(c);
        c.col = cols.addOBB(c.x, c.z, S.L / 2 - 0.05, Math.max(S.W, S.box ? S.box.w : 0) / 2 - 0.05, Math.PI / 2 - c.rot, c.y, c.y + S.H, { parked: c });
        PK.dirty = true;
        sl.parked = true;
        return true;
    }
    unpark(sl) {
        const g = this.game, PK = g.parked, c = sl.rec;
        sl.parked = false;
        if (!PK || !c) return;
        const b = PK.buckets.get(PK.key(c.x, c.z));
        if (b) { const k = b.indexOf(c); if (k >= 0) { b[k] = b[b.length - 1]; b.pop(); } if (!b.length) PK.buckets.delete(PK.key(c.x, c.z)); }
        if (c.col) { this.world.colliders.removeList([c.col]); c.col = null; }
        PK.dirty = true;
    }
    // The real car in the bay (its body is there already: nothing is grown in this frame). False if the bay is not free.
    spawn(sl) {
        const g = this.game;
        // (a car nobody drives that stands in the bay is cleared away; anything else: later)
        for (let i = g.vehicles.length - 1; i >= 0; i--) {
            const v = g.vehicles[i];
            if (Math.hypot(v.group.position.x - sl.x, v.group.position.z - sl.z) > 7.5) continue;
            if (v !== g.vehicle && v !== g.ownCar && !v.owned && !v.rental && !v.mission && !v.policeCar && (v.npcBrake || v.npc) && !v.hasDriver) g.removeVehicle(v); else return false;
        }
        if (sl.parked) this.unpark(sl);
        else if (g.parked && !sl.cleared) { sl.cleared = true; g.parked.clearAround(sl.x, sl.z, 7); }
        const liv = liveryOf(sl.kind);
        const v = g.spawnCar(sl.kind, sl.x, sl.z, sl.yaw, { paint: liv !== null && liv !== undefined ? liv : sl.kind === 'police' ? 0x111111 : 0xd8d8d2, finish: 'gloss', tint: 0.4 });
        v.awake = true; v.rental = true; v.jobSlot = sl; v.locked = false;
        v.controls.handbrake = 1;
        v.syncVisual(1, 0);
        sl.vehicle = v; sl.tried = 0;
        return true;
    }
    updateSlots() {
        const g = this.game, P = g.range && g.range.active ? g.range.back : g.playerPos();
        // (round 29, the Mini edition: one job vehicle made a second at most; three bays coming into reach together made one
        // frame of 10 ms here, 30 to 40 on a Chromebook. The others stay parked until the next second.)
        let made = 0;
        const oneOnly = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
        for (const sl of this.slots) {
            const dx = P.x - sl.x, dz = P.z - sl.z;
            if ((Math.abs(dx) > 600 || Math.abs(dz) > 600) && !sl.vehicle && !sl.parked) continue;
            const away = Math.hypot(dx, dz), v = sl.vehicle;
            if (v && g.vehicles.includes(v)) {
                const vp = v.group.position, moved = Math.hypot(vp.x - sl.x, vp.z - sl.z) > 12;
                const busy = g.vehicle === v || (this.act.current && this.act.current.car === v) || v.towed;
                if (busy) continue;
                // left somewhere else: taken back when nobody is near; in its bay with the player gone: a parked car again
                if (moved) { if (away > 240 && vp.distanceTo(P) > 240) { g.removeVehicle(v); sl.vehicle = null; } }
                else if (away > CLOSE + 25) { g.removeVehicle(v); sl.vehicle = null; if (away < FAR) this.park(sl); }
                continue;
            }
            sl.vehicle = null;
            // (the parked one was driven into and woke as a car of its own: that car is the base's from now on;
            // if it is nowhere to be found the bay is empty for a while)
            if (sl.parked && sl.rec.taken) {
                sl.parked = false; sl.rec.col = null;
                let woke = null;
                for (const o of g.vehicles) if (o.kind === sl.kind && !o.jobSlot && !o.rental && !o.owned && !o.hasDriver && o !== g.vehicle && Math.hypot(o.group.position.x - sl.x, o.group.position.z - sl.z) < 12) { woke = o; break; }
                if (woke) { woke.rental = true; woke.jobSlot = sl; woke.npc = false; woke.npcBrake = false; woke.locked = false; woke.controls.handbrake = 1; sl.vehicle = woke; continue; }
                sl.gone = g.realTime + 120;
            }
            if (sl.gone && (g.realTime < sl.gone || away < 200)) { if (g.realTime > sl.gone + 600) sl.gone = 0; continue; }
            sl.gone = 0;
            if (away > FAR) { if (sl.parked) this.unpark(sl); continue; }
            // (the body for the real car is grown off the main thread before the player is close)
            if (away < CLOSE + 80) prebuild.want(sl.kind, 0, away < CLOSE + 20 ? WANT_NOW : WANT_SOON);
            // (if the worker has not delivered it after ten seconds beside the bay, it is grown here: one long frame, rarely)
            sl.tried = away < CLOSE ? (sl.tried || 0) + 1 : 0;
            if (away < CLOSE && (isBuilt(sl.kind, 0) || sl.tried > 10) && !(oneOnly && made)) { if (this.spawn(sl)) { made++; continue; } }
            if (!sl.parked && away < NEAR) this.park(sl);
        }
    }
    // The base of a job nearest a point (a place of actsites.js), or null.
    nearestSite(job, P) {
        let best = null, bd = 1e12;
        for (const s of this.map.sites) { if (SITE_JOB[s.kind] !== job) continue; const d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd) { bd = d; best = s; } }
        return best;
    }
    // Which job a vehicle is for, or null.
    jobOf(v) {
        if (!v || v.type !== 'car') return null;
        if (v.jobKind !== undefined) return v.jobKind;          // (worked out once for each vehicle)
        let job = null;
        for (const k in JOBS) { const j = JOBS[k]; if (j.vehicle === v.kind || j.also.includes(v.kind)) { job = k; break; } }
        if (!job && v.spec && v.spec.police) job = 'police';
        v.jobKind = job;
        return job;
    }
    fits(job, v) { return !!v && v.type === 'car' && (job === 'taxi' || this.jobOf(v) === job); }

    // ------------------------------------------------------------------ meshes
    buildMeshes() {
        const scene = this.game.scene, act = this.act;
        const steel = (act.rampMats && act.rampMats[0]) || new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.7, roughness: 0.4 });
        // the stretcher a patient is carried on
        // (an orange mattress on it: the same kind of material as the ramps' steel, so no new program)
        this.stretcher = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 1.95), new THREE.MeshStandardMaterial({ color: 0xe0541c, metalness: 0.1, roughness: 0.7 }));
        this.stretcher.visible = false; this.stretcher.name = 'jobs: stretcher';
        scene.add(this.stretcher);
        // rubbish sacks at the kerb (a rubbish round), and a robber's bag (encounters.js)
        this.sacks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.34, 0).scale(1, 0.8, 1), new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.55 }), 40);
        this.sacks.name = 'jobs: sacks';
        this.sacks.count = 0; this.sacks.visible = false; this.sacks.frustumCulled = false;
        this.sacks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(this.sacks);
    }
    // sacks: list of { x, y, z, n, gone }; three or four sacks at each that is not gone
    drawSacks(list) {
        let n = 0;
        if (list) for (const b of list) {
            if (b.gone) continue;
            for (let k = 0; k < (b.n || 3) && n < 40; k++) {
                const a = k * 2.2 + b.x;
                _e.set(0.3 * k, a, 0.2 * k); _q.setFromEuler(_e);
                const sc = b.s || 1;
                _m.compose(_p.set(b.x + Math.cos(a) * 0.36 * (k > 0 ? 1 : 0) * sc, b.y + 0.26 * sc + (k === 3 ? 0.4 : 0), b.z + Math.sin(a) * 0.36 * (k > 0 ? 1 : 0) * sc), _q, _s.set(sc, sc, sc));
                this.sacks.setMatrixAt(n++, _m);
            }
        }
        this.sacks.count = n; this.sacks.visible = n > 0;
        if (n) this.sacks.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------ the phone (another piece: used if it is there)
    phone() {
        const ph = this.game.phone;
        if (!ph || !ph.addContact) return;
        try {
            ph.addContact({ id: 'dispatch', name: 'Dispatch', role: 'Jobs: tow, paramedic, fire, taxi, bus, rubbish', call: () => {
                const g = this.game, P = g.playerPos();
                let best = null, bd = 1e12;
                for (const sl of this.slots) { const d = (sl.x - P.x) ** 2 + (sl.z - P.z) ** 2; if (d < bd) { bd = d; best = sl; } }
                if (!best) return;
                if (g.nav) g.nav.setWaypoint(best.x, best.z, best.name, { quiet: true });
                this.notify(`The nearest work is the ${JOBS[best.job].name} ${Math.round(Math.sqrt(bd))} m from you. It is on your map.`);
            } });
        } catch (e) { /* the phone is another piece's */ }
    }
    notify(text) {
        const ph = this.game.phone;
        if (ph && ph.notify) { try { ph.notify({ from: 'Dispatch', text }); return true; } catch (e) { /* not there */ } }
        return false;
    }
    // Someone says a line: heard (audio/speech.js) and shown (the subtitle lasts as long as the voice does).
    // o: { who, female, pitch, at, actor, emo, chat (chatter: gives way to a reaction), name, secs, show }
    say(text, o = {}) {
        const g = this.game, A = g.audio, sp = A && A.ok ? A.speech : null;
        this.lines++;
        let line = null;
        if (sp && sp.say) { try { line = sp.say(text, { kind: 'ped', who: o.who || 'job', female: !!o.female, pitch: o.pitch, at: o.at || null, actor: o.actor || null, delay: o.delay || 0.1, emo: o.emo, cls: o.chat ? 1 : undefined, age: o.age, name: o.name || '', sub: o.show !== false }); } catch (e) { /* no voice */ } }
        if (o.actor && g.people && g.people.speak) g.people.speak(o.actor, 2.2, o.mood || 'talk');
        if (!line && o.show !== false) { if (g.ui.subtitle) g.ui.subtitle(text, o.secs || 3.5, o.name || ''); else g.ui.message(`"${text}"`, o.secs || 3.5); }
    }
    // A line of a situation of the dialogue (game.dialogue: no line again soon, by weather, hour and place)
    sayDeck(deck, o = {}, vars) {
        const D = this.game.dialogue;
        if (!D) return;
        const at = o.at || this.game.playerPos();
        const text = D.line(deck, momentOf(this.game, { x: at.x, z: at.z, p: o.p }), o.who || deck, vars);
        if (text) this.say((o.prefix || '') + text, o);
    }

    // ------------------------------------------------------------------ starting
    entered(v) {
        const g = this.game;
        // (a car hanging on the hook has no mass: it is set down before it is driven)
        if (this.hitch.car === v) this.hitch.detach();
        this.hintT = 12;
        if (this.perk('ambulance') && this.jobOf(v) === 'ambulance') { const L = g.loadouts && g.loadouts[g.who]; if (L) { L.health = 100; L.armour = Math.max(L.armour || 0, 25); } }
    }
    // E at a job's marker (activities_map.js): in the right vehicle the shift starts.
    startAt(site) {
        const g = this.game, job = SITE_JOB[site.kind];
        if (!job) return false;
        if (this.fits(job, g.vehicle)) return this.begin(job, g.vehicle, site);
        g.ui.message(`Get into the ${JOBS[job].name} parked here (F), then press E`, 3.5);
        return false;
    }
    hintFor(site) {
        const job = SITE_JOB[site.kind], r = this.rec(job);
        return `E: ${JOBS[job].hint}${r.lv ? ` (best: level ${r.lv})` : ''}`;
    }
    canStart() {
        const g = this.game, M = g.missions, C = g.crimes;
        return g.state === 'playing' && !this.act.current && !(M && M.current) && !(g.range && g.range.active) && !(C && (C.busy() || C.freeze));
    }
    begin(job, v, site) {
        const g = this.game, act = this.act;
        if (!this.canStart() || !this.fits(job, v)) return false;
        if (job === 'police' && g.police && g.police.wanted > 0) { g.ui.message('Not while you are wanted yourself', 2.5); return false; }
        // (a car hooked outside a shift is set down first: the hook is for the calls now)
        if (this.hitch.car) { this.hitch.detach(); this.hitch.free = false; }
        const P = g.playerPos();
        const c = {
            kind: 'shift', job, car: v, site: site || this.nearestSite(job, P), level: 1, earned: 0, done: 0, calls: 0, time: 0, limit: 0, away: 0, hudT: 0, target: null, label: '', what: '',
            home: { x: P.x, z: P.z }, county: 0, blip: null, wantsE: false,
            update: (dt) => this.updateShift(c, dt), blips: (out) => this.shiftBlips(c, out), onEnd: () => this.endShift(c),
        };
        c.run = new RUNS[job](this, c);
        act.current = c;
        act.setMarkersVisible(false);
        this.shift = c;
        g.ui.big(JOBS[job].title, 2);
        c.run.next();
        return act.current === c;
    }
    over(c, msg) {
        const r = this.rec(c.job);
        this.act.endActivity(`${msg}: ${c.done} level${c.done === 1 ? '' : 's'}, $${c.earned}${r.lv ? ` (best: level ${r.lv})` : ''}`);
    }
    endShift(c) {
        try { c.run.end(); } catch (e) { console.warn('jobs', e); }
        if (this.shift === c) this.shift = null;
        this.stretcher.visible = false;
        this.drawSacks(null);
        if (c.car && c.job === 'police') c.car.siren = false;
    }
    shiftBlips(c, out) {
        const t = c.target;
        if (!t) return;
        const b = c.blip || (c.blip = { size: 6, edge: true, cat: 'objective', color: '#ffc23a' });
        b.x = t.x; b.z = t.z; b.label = c.label; b.kind = c.what || c.label;
        out.push(b);
        if (c.run.blips) c.run.blips(out);
    }
    // A call is done: paid, counted, and the next level begins.
    levelDone(c, pay, text) {
        const g = this.game, r = this.rec(c.job);
        let k = 1 + 0.12 * (c.level - 1);
        if ((c.job === 'rubbish' || c.job === 'bus') && r.r) k *= 1.2;
        if (c.job === 'police' && r.r) k *= 1.5;
        pay = this.map.pay(Math.max(usd('job', 10), pay * k), c.job);   // (round 31: 2026 dollars, prices.js: each call's pay below is rate('job', ...))
        c.earned += pay; c.done++; c.calls++;
        r.n++; r.lv = Math.max(r.lv, c.level); r.best = Math.max(r.best, c.earned);
        const P = g.playerPos(), county = clamp(this.world.countyAt ? this.world.countyAt(P.x, P.z) : 0, 0, 2) | 0;
        r.c[county] = (r.c[county] || 0) + 1;
        if (c.site) this.map.record(c.site, c.done);
        g.ui.message(`${text}: +$${pay}. Level ${c.level} done.`, 3.5);
        if (c.level >= 10 && !r.r) {
            r.r = 1;
            this.map.pay(usd('job', 2000), c.job);
            g.ui.big('TEN LEVELS', 3);
            g.ui.toast(`Ten ${JOBS[c.job].title.toLowerCase()} levels in one shift: *+${money(usd('job', 2000))}*, and from now on ${JOBS[c.job].reward}`, { kind: 'mission', icon: 'check', secs: 8 });
            if (c.job === 'ambulance') this.entered(c.car);
        }
        c.level++;
        return pay;
    }
    // What the pause menu or a test may show: per job, the best level, the levels done, by county.
    summary() {
        const out = {};
        for (const k in JOBS) { const r = this.rec(k); out[k] = { best: r.lv, levels: r.n, byCounty: r.c.map((n, i) => `${COUNTIES[i] ? COUNTIES[i].name : i}: ${n}`).join(', '), earned: r.best, reward: !!r.r }; }
        return out;
    }

    // ------------------------------------------------------------------ a shift's frame
    updateShift(c, dt) {
        const g = this.game, v = g.vehicle, J = JOBS[c.job];
        if (!g.vehicles.includes(c.car)) { this.over(c, `The ${J.name} is gone`); return; }
        if (c.job === 'police' && g.police && g.police.wanted > 0) { this.over(c, 'You are wanted yourself now'); return; }
        if (g.weapons && (g.weapons.down || g.weapons.health <= 0)) { this.over(c, 'Shift over'); return; }
        c.time += dt;
        if (v !== c.car) {
            c.away += dt;
            if (c.away > 40) { this.over(c, 'Shift over'); return; }
            g.ui.hint(`Get back into the ${J.name} (${Math.ceil(40 - c.away)} s)`);
        } else c.away = 0;
        c.wantsE = false;
        c.run.update(dt);
        if (this.act.current !== c) return;
        this.act.gpsTarget = c.noNav ? null : c.target; this.act.gpsLabel = c.label;
        c.hudT -= dt;
        if (c.hudT <= 0) {
            c.hudT = 0.2;
            const h = c.run.hud();
            g.ui.mission(`${J.title} &middot; level ${c.level} &middot; ${c.label}<br><span style="font-size:26px">${h[0]}</span>${h[1] ? ` &middot; ${h[1]}` : ''}<br><span style="font-size:14px">${h[2] ? `${h[2]} &middot; ` : ''}$${c.earned} &middot; ${c.wantsE ? '' : 'E ends the shift'}</span>`);
        }
        if (!c.wantsE && v === c.car && g.input.consume('start')) this.over(c, 'Shift over');
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        const g = game;
        this.timer -= dt;
        if (this.timer <= 0) { this.timer = 1; this.updateSlots(); }
        this.hitch.update(dt);
        this.jet.update(dt);
        this.hostiles.update(dt);
        const c = this.act.current;
        this.marks.begin();
        if (c) { if (c.run && c.run.mark) c.run.mark(this.marks); else if (c.mark && c.E) c.mark(this.marks); }
        this.marks.end();
        // a fire engine's cannon: the fire button (in a fire shift the horn key too) sprays along the camera's line
        this.sprayT = Math.max(0, (this.sprayT || 0) - dt);
        if (g.mode === 'drive' && g.state === 'playing' && this.jobOf(g.vehicle) === 'fire') {
            const st = g.input.state;
            if (st.fire > 0.5 || (c && c.job === 'fire' && st.horn > 0.5)) this.spray(g.vehicle, dt, this.perk('fire') ? 2 : 1);
        }
        // a tow truck outside a shift: any car nobody is driving can be hooked, and set down again
        let towing = false;
        if (g.mode === 'drive' && !c && g.state === 'playing' && this.jobOf(g.vehicle) === 'tow') towing = this.freeTow(dt, g.vehicle);
        else if (!c && this.hitch.car && this.hitch.free && g.vehicle !== this.hitch.truck && (this.freeAway = (this.freeAway || 0) + dt) > 20) this.hitch.detach();
        // the key that starts the job, shown in its vehicle
        this.hintT = Math.max(0, this.hintT - dt);
        if (towing) return;
        if (g.mode === 'drive' && !c && g.state === 'playing') {
            const v = g.vehicle, job = this.jobOf(v);
            if (job && job !== this.inJobKind) { this.inJobKind = job; this.inJobText = `E: ${JOBS[job].hint}${this.rec(job).lv ? ` (best: level ${this.rec(job).lv})` : ''}`; }
            if (!job) this.inJobKind = null;
            if (job && !this.act.inMarker && !(this.map && this.map.inSite) && (this.hintT > 0 || v.speed < 5) && this.canStart()) {
                g.ui.hint(this.inJobText);
                if (g.input.consume('start')) this.begin(job, v, null);
            }
        }
    }
    // In a tow truck with no shift on: E hooks the car it has backed up to (one that stands
    // with nobody in it), E again sets it down. True while there is a car to hook or one on the hook.
    freeTow(dt, truck) {
        const g = this.game, H = this.hitch;
        this.freeAway = 0;
        if (H.car) {
            if (!H.free) return false;
            if (truck.speed < 1.5) { g.ui.hint('E: set the car down'); if (g.input.consume('start')) { const car = H.car; H.detach(); car.wokeAt = g.realTime; H.free = false; } }
            return true;
        }
        this.towT = (this.towT || 0) - dt;
        if (this.towT <= 0) {
            this.towT = 0.2; this.towCar = null;
            if (truck.speed < 2.2) for (let i = 0; i < g.vehicles.length; i++) {
                const v = g.vehicles[i];
                if (v === truck || v.type !== 'car' || v.hasDriver || v.driver || v.policeCar || v.fire || v.mission || v.speed > 1) continue;
                const end = H.canHook(truck, v);
                if (end) { this.towCar = v; this.towEnd = end; break; }
            }
        }
        const car = this.towCar;
        if (!car || !g.vehicles.includes(car)) return false;
        g.ui.hint(`E: hook the ${car.name}`);
        if (g.input.consume('start')) { H.attach(truck, car, this.towEnd); H.free = true; this.towCar = null; }
        return true;
    }
    // Water from a fire engine's cannon for this frame: thrown from the roof along the
    // camera's line (a little above it: the camera looks down on the engine), and what
    // burns where it lands goes out.
    spray(v, dt, rate = 1) {
        const g = this.game, P = PROFILES[v.kind], b = P && P.box;
        _v.set(0, b ? b.y1 + 0.5 : (P ? P.H : 2) + 0.2, b ? P.fo + P.wb / 2 - b.x0 + 0.3 : 0.5);
        v.pointWorld(_v, _p);
        g.camera.getWorldDirection(_d);
        const h = Math.hypot(_d.x, _d.z) || 1, pitch = clamp(Math.atan2(_d.y, h) + 0.3, -0.6, 0.8);
        const dx = _d.x / h * Math.cos(pitch), dz = _d.z / h * Math.cos(pitch), dy = Math.sin(pitch);
        this.sprayT = 0.25;
        // (the camera stays where the mouse put it while the water is on: it is the aim)
        if (g.rig && g.rig.orbitTimer !== undefined) g.rig.orbitTimer = Math.max(g.rig.orbitTimer, 1.6);
        if (this.jet.spray(dt, _p.x, _p.y, _p.z, dx, dy, dz)) this.douse(this.jet.hit, dt, rate);
    }
    douse(hit, dt, rate) {
        const F = this.game.crimes && this.game.crimes.fire;
        if (!F) return;
        for (let i = 0; i < F.nodes.length; i++) {
            const n = F.nodes[i], r = n.r + 3.2, dx = n.x - hit.x, dz = n.z - hit.z, dy = hit.y - n.y;
            if (dx * dx + dz * dz > r * r || dy < -4 || dy > (n.tall || 3) + 4) continue;
            n.fuel = Math.min(n.fuel, 6) - 4.5 * rate * dt;
            this.doused = (this.doused || 0) + dt;
        }
    }
    blips(out) {
        const g = this.game;
        for (const sl of this.slots) {
            const v = sl.vehicle;
            if (v === g.vehicle && v) continue;
            sl.blip.x = v ? v.group.position.x : sl.x; sl.blip.z = v ? v.group.position.z : sl.z;
            out.push(sl.blip);
        }
    }
    selfTest(kind, T) { return jobSelfTest(this, kind, T); }
}

// ====================================================================================== the jobs
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const stoppedBy = (v, t, r, sp = 1.6) => !!v && dist2(v.group.position, t) < r && v.speed < sp;

class Run {
    constructor(J, c) { this.J = J; this.c = c; this.g = J.game; this.stage = 'go'; this.dist = 0; }
    call(rMin, rMax) {
        const P = this.g.playerPos();
        const sp = this.J.map.callSpot(P, rMin, rMax);
        if (!sp) this.J.act.endActivity('No calls right now');
        return sp;
    }
    where(p) { return this.J.world.districtName(p.x, p.z); }
    left() { return Math.max(0, this.c.limit - this.c.time); }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, '']; }
    end() {}
}

// ---------------------------------------------------------------------------------- tow
class TowRun extends Run {
    next() {
        const c = this.c, J = this.J, g = this.g;
        const sp = this.call(240, 520 + c.level * 30);
        if (!sp) return;
        this.spot = sp; this.stage = 'go'; this.bd = null; this.owner = null; this.smokeT = 0;
        c.time = 0; c.limit = Math.round((50 + sp.dist / 7) * J.tight(c.level));
        c.target = sp; c.label = 'Breakdown'; c.what = 'tow job: back up to the broken-down car and hook it';
        J.act.placeFare(sp);
        const text = `A breakdown in ${this.where(sp)}. Back the truck up to the car and hook it: ${c.limit} s.`;
        g.ui.message(text, 4); J.notify(text);
    }
    spawn() {
        const g = this.g, J = this.J, sp = this.spot, rng = J.rng;
        if (g.parked) g.parked.clearAround(sp.x, sp.z, 8);
        const car = g.spawnCar(BROKEN[Math.floor(rng.next() * BROKEN.length)], sp.x, sp.z, sp.yaw, { paint: PAINTS[Math.floor(rng.next() * PAINTS.length)], finish: 'metallic', tint: 0.3 });
        car.mission = true; car.npc = true; car.awake = true; car.controls.handbrake = 1; car.jobCar = true;
        setPartOpen(car, 'bonnet', 0.85);
        car.syncVisual(1, 0);
        this.bd = car; this.dmg0 = car.damage || 0;
        const p = J.map.person(sp.x, sp.z, 40);
        if (p) { p.mode = 'idle'; p.idle = 1e9; p.wave = 1; this.owner = p; }
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, truck = c.car, H = J.hitch;
        const tp = truck.group.position;
        if (this.stage === 'go') {
            this.dist = dist2(tp, this.spot);
            if (!this.bd && this.dist < 230) this.spawn();
            if (c.time > c.limit) { J.over(c, 'Too late: someone else got the tow'); return; }
            const bd = this.bd;
            if (!bd) return;
            if (!g.vehicles.includes(bd)) { J.over(c, 'The car is gone'); return; }
            // steam from under the bonnet
            this.smokeT -= dt;
            if (this.smokeT <= 0 && this.dist < 120 && g.carFx) { this.smokeT = 0.3; bd.pointWorld(_v.set(0, 1.0, bd.hl * 0.6), _d); g.carFx.puff(_d.x, _d.y, _d.z, (Math.random() - 0.5) * 0.4, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4, 0.25, 0.5); }
            if (g.vehicle !== truck) return;
            const end = H.canHook(truck, bd);
            if (end) {
                c.wantsE = true;
                g.ui.hint('E: hook it up');
                if (g.input.consume('start')) {
                    setPartOpen(bd, 'bonnet', 0);
                    H.attach(truck, bd, end);
                    if (this.owner) { this.owner.mission = false; this.owner.wave = 0; this.owner.idle = 2; J.sayDeck('job.strandedThanks', { actor: this.owner, at: this.owner, female: this.owner.look && this.owner.look.female, who: 'owner', name: 'Driver' }); this.owner = null; }
                    const yard = c.site || c.home;
                    this.stage = 'tow'; this.from = { x: tp.x, z: tp.z };
                    c.target = yard; c.label = c.site ? c.site.name : 'The yard'; c.what = 'tow job: bring the car to the yard';
                    c.time = 0; c.limit = Math.round((45 + dist2(tp, yard) / 8) * J.tight(c.level));
                    J.act.placeFare(yard);
                    g.ui.message(`Hooked by the ${end} wheels. To the yard, and mind the car: damage comes off your pay.`, 4);
                    if (g.audio && g.audio.thud) g.audio.thud();
                }
            } else if (this.dist < 28) g.ui.hint(J.jobOf(truck) === 'tow' ? 'Back the truck up to either end of the car' : 'This needs a tow truck');
        } else {
            const bd = this.bd;
            if (H.car !== bd) { J.over(c, 'The car came off the hook'); return; }
            this.dist = dist2(tp, c.target);
            if (stoppedBy(truck, c.target, 11) && g.vehicle === truck) {
                c.wantsE = true;
                g.ui.hint('E: set it down');
                if (g.input.consume('start')) {
                    const dmg = Math.max(0, (bd.damage || 0) - this.dmg0);
                    const cost = Math.round(rate('job', dmg * 600 * (J.perk('tow') ? 0.5 : 1)));
                    const base = rate('job', 150 + dist2(this.from, c.target) * 0.12 + this.left() * 2);
                    H.detach();
                    bd.mission = false; bd.jobCar = false; bd.npcBrake = true; bd.wokeAt = g.realTime - 60;
                    this.bd = null;
                    J.levelDone(c, Math.max(usd('job', 30), base - cost), cost ? `Delivered, with $${cost} of damage to it` : 'Delivered without a scratch');
                    this.next();
                }
            }
        }
    }
    hud() {
        const bd = this.bd;
        if (this.stage === 'tow' && bd) { const dmg = Math.max(0, (bd.damage || 0) - this.dmg0); return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s bonus`, `damage $${Math.round(rate('job', dmg * 600 * (this.J.perk('tow') ? 0.5 : 1)))}`]; }
        return super.hud();
    }
    mark(M) { const bd = this.bd; if (bd && this.stage === 'go') M.add(bd.group.position.x, bd.group.position.y + 1.6, bd.group.position.z, 0xffa94d); }
    end() {
        const H = this.J.hitch, bd = this.bd;
        if (bd && H.car === bd) H.detach();
        if (bd) { bd.mission = false; bd.jobCar = false; bd.npcBrake = true; }
        if (this.owner) { this.owner.mission = false; this.owner.idle = 1; this.owner.wave = 0; }
    }
}

// ---------------------------------------------------------------------------------- paramedic
class AmbulanceRun extends Run {
    next() {
        const c = this.c, J = this.J, g = this.g;
        const sp = this.call(220, 480 + c.level * 30);
        if (!sp) return;
        this.spot = sp; this.stage = 'go'; this.health = 100; this.actor = null;
        const p = J.map.person(sp.x, sp.z, 40);
        if (!p) { J.act.endActivity('No calls right now'); return; }
        p.mode = 'down'; p.timer = 1e6; p.vx = 0; p.vz = 0; p.wave = 0; p.patient = true;
        this.p = p;
        c.time = 0; c.limit = Math.round((45 + sp.dist / 8) * J.tight(c.level));
        c.target = p; c.label = 'Patient'; c.what = 'paramedic: stop by the patient';
        J.act.placeFare(p);
        const text = `Someone has collapsed in ${this.where(sp)}. ${c.limit} s.`;
        g.ui.message(text, 3.5); J.notify(text);
    }
    hospital(from) {
        let to = null, bd = 1e12;
        for (const h of this.J.world.content.spots.hospitals || []) { const d = dist2(h, from); if (d < bd) { bd = d; to = h; } }
        // (a paramedic station nearer than any hospital takes patients too)
        for (const s of this.J.map.sites) if (s.kind === 'ambulance') { const d = dist2(s, from); if (d < bd * 0.6) { bd = d; to = s; } }
        return to;
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, v = c.car, vp = v.group.position, peds = g.peds;
        if (this.stage === 'go') {
            const p = this.p;
            if (!peds.list.includes(p)) { g.ui.message('The patient was taken by someone else', 3); this.next(); return; }
            p.mode = 'down'; p.timer = 1e6;
            this.dist = dist2(vp, p);
            if (c.time > c.limit) { J.over(c, 'Too late for the patient'); return; }
            if (stoppedBy(v, p, 12) && g.vehicle === v) {
                // onto the stretcher: a figure of our own takes the person's place
                this.stage = 'load'; this.t = 0;
                const a = g.people && g.people.actor ? g.people.actor(p.look || {}) : null;
                this.from = new THREE.Vector3(p.x, p.y, p.z); this.yaw = p.yaw || 0;
                if (a) { a.fig.pos.copy(this.from); a.fig.yaw = this.yaw; a.anim.play('down', { k: 1, side: 0.4 }, 0); a.update = () => { a.anim.play('down', { k: 1, side: 0.4 }, 0.1); }; this.actor = a; }
                const i = peds.list.indexOf(p); if (i >= 0) peds.remove(i);
                this.p = null;
                setPartOpen(v, 'boot', 1);
                J.stretcher.visible = true;
                g.ui.message('Loading the patient: hold still', 2.5);
            }
        } else if (this.stage === 'load') {
            this.t += dt;
            const u = clamp(this.t / 3.4, 0, 1), a = this.actor, world = J.world;
            // (the ambulance is held where it stands while they load)
            if (v.speed < 3) { v.vel.multiplyScalar(0.7); v.angVel.multiplyScalar(0.7); }
            // lifted to carrying height, carried to the back doors, slid in on the ambulance's floor
            _d.set(0, 0, 1).applyQuaternion(v.group.quaternion);
            const fx = _d.x, fz = _d.z;
            const bx = vp.x - fx * (v.hl + 1.1), bz = vp.z - fz * (v.hl + 1.1), by = vp.y - (v.cg || 0.6) + 0.95;
            const lift = clamp(u / 0.22, 0, 1), carry = clamp((u - 0.22) / 0.5, 0, 1), slide = clamp((u - 0.72) / 0.28, 0, 1);
            const k = carry * carry * (3 - 2 * carry);
            let x = this.from.x + (bx - this.from.x) * k, z = this.from.z + (bz - this.from.z) * k;
            const carryY = world.groundAt(x, z, vp.y + 3) + 0.85;
            let y = this.from.y + 0.1 + (carryY - this.from.y) * lift;
            y += (by - y) * Math.max(slide, k * k * k);
            x += (vp.x - bx) * slide * 0.75; z += (vp.z - bz) * slide * 0.75;
            const yaw = this.yaw + wrapAngle(Math.atan2(fx, fz) - this.yaw) * k;
            if (a) { a.fig.pos.set(x, y + 0.06, z); a.fig.yaw = yaw; }
            J.stretcher.position.set(x, y, z); J.stretcher.rotation.set(0, yaw, 0);
            this.dist = 0;
            // the camera steps back behind the ambulance, up above the parked cars, to watch
            // (a little to the patient's side; not if a wall is in the way)
            if (this.camSide === undefined) {
                const sd = (this.from.x - vp.x) * fz - (this.from.z - vp.z) * fx >= 0 ? 1 : -1;
                const cx = bx - fx * 5 + fz * 2 * sd, cz = bz - fz * 5 - fx * 2 * sd, cols = world.colliders;
                this.camSide = !cols || cols.raycast(cx, by + 3.2, cz, bx, by + 0.6, bz, 0.3) >= 1 ? sd : 0;
            }
            if (this.camSide && !g.debugCam) this.cam = g.debugCam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
            if (this.cam && g.debugCam === this.cam) {
                const c = this.cam, cx = bx - fx * 5 + fz * 2 * this.camSide, cz = bz - fz * 5 - fx * 2 * this.camSide;
                const tx = (x + bx) / 2, tz = (z + bz) / 2;
                c.x = cx; c.z = cz; c.y = by + 3.2;
                c.yaw = Math.atan2(tx - cx, tz - cz); c.pitch = Math.atan2(by - 0.2 - c.y, Math.hypot(tx - cx, tz - cz));
            }
            if (u >= 1 || v.speed > 4) {
                if (this.cam && g.debugCam === this.cam) g.debugCam = null;
                this.cam = null; this.camSide = undefined;
                if (a) { g.people.release(a); this.actor = null; }
                J.stretcher.visible = false;
                setPartOpen(v, 'boot', 0);
                const to = this.hospital(vp);
                if (!to) { J.over(c, 'No hospital to take him to'); return; }
                this.stage = 'ride'; this.health = 100; this.dmg0 = v.damage || 0; this.pv = null; this.rough = 0;
                this.rideDist = dist2(vp, to);
                c.target = to; c.label = to.name || 'Hospital'; c.what = 'paramedic: to the hospital, gently';
                c.time = 0; c.limit = Math.round((40 + this.rideDist / 9) * J.tight(c.level));
                J.act.placeFare(to);
                v.siren = true;
                g.ui.message(`Patient aboard. To ${c.label}: drive fast but gently, every knock hurts him.`, 4);
                this.groanT = 6;
                J.sayDeck('job.patient', { who: 'patient', at: vp, name: 'Patient', emo: 'hurt', female: J.rng.next() < 0.5 });
            }
        } else {
            this.dist = dist2(vp, c.target);
            // he weakens with time, faster the higher the level; knocks and hard driving hurt
            this.health -= dt * (0.45 + 0.07 * c.level) * (c.time > c.limit ? 2 : 1);
            const dmg = v.damage || 0;
            if (dmg > this.dmg0) { this.health -= (dmg - this.dmg0) * 85; this.dmg0 = dmg; this.rough = 1; }
            if (dt > 0) {
                if (!this.pv) this.pv = new THREE.Vector3().copy(v.vel);
                const acc = Math.hypot(v.vel.x - this.pv.x, v.vel.z - this.pv.z) / Math.max(dt, 1 / 120);
                this.pv.copy(v.vel);
                this.jolt = (this.jolt || 0) * 0.8 + acc * 0.2;
                if (this.jolt > 11) { this.health -= (this.jolt - 11) * 0.5 * dt; this.rough = 1; }
            }
            // a knock: the patient cries out (not at every one)
            this.groanT = (this.groanT || 0) - dt;
            if (this.rough > 0.5 && this.groanT <= 0) { this.groanT = 9; J.sayDeck('job.patient', { who: 'patient', at: vp, name: 'Patient', emo: 'hurt' }); }
            this.rough = Math.max(0, this.rough - dt);
            if (this.health <= 0) { v.siren = false; J.over(c, 'The patient did not make it'); return; }
            if (stoppedBy(v, c.target, 12) && g.vehicle === v) {
                v.siren = false;
                const pay = rate('job', (130 + this.rideDist * 0.1) * (0.4 + this.health / 100 * 0.6) + this.left() * 1.5);
                J.sayDeck('job.patientThanks', { who: 'patient', at: vp, name: 'Patient', emo: 'tired' });
                J.levelDone(c, pay, `Patient delivered at ${Math.round(this.health)}% health`);
                this.next();
            }
        }
    }
    hud() {
        if (this.stage === 'load') return ['Loading the patient', '', 'hold still'];
        if (this.stage === 'ride') return [`${Math.round(this.dist)} m`, `patient ${bar(this.health / 100)} ${Math.round(this.health)}%`, this.rough > 0 ? 'easy! that hurt him' : 'drive gently'];
        return super.hud();
    }
    mark(M) { const p = this.p; if (p && this.stage === 'go') M.add(p.x, p.y + 1.5, p.z, 0xff6b6b); }
    end() {
        const g = this.g;
        if (this.actor) { g.people.release(this.actor); this.actor = null; }
        if (this.cam && g.debugCam === this.cam) g.debugCam = null;
        this.cam = null;
        if (this.p) { this.p.mission = false; this.p.timer = 2; this.p.patient = false; }
        this.c.car.siren = false;
        setPartOpen(this.c.car, 'boot', 0);
    }
}

// ---------------------------------------------------------------------------------- fire
const FIRE_KINDS = ['car', 'building', 'field'];
class FireRun extends Run {
    get fire() { const C = this.g.crimes; return C ? C.fire : null; }
    next() {
        const c = this.c, J = this.J, g = this.g;
        if (!this.fire) { J.act.endActivity('No fire calls today'); return; }
        // what burns: a car at the kerb, the front of a building, a field, in turn; a few calls
        // are looked at for one where there is such a thing (a car can burn anywhere)
        const want = FIRE_KINDS[c.done % 3], P = g.playerPos();
        let sp = null, A = null;
        for (let k = 0; k < 6; k++) {
            const s = J.map.callSpot(P, 240, 520 + c.level * 30);
            if (!s) continue;
            const a = this.plan(s, want);
            if (!sp || a.type === want) { sp = s; A = a; }
            if (a.type === want) break;
        }
        if (!sp) { J.act.endActivity('No calls right now'); return; }
        this.spot = sp; this.stage = 'go'; this.lit = false; this.n = 0; this.countT = 0; this.spreadT = 0; this.sprayed = false; this.car = null; this.litT = 0; this.dry = 0;
        this.at = A;
        c.time = 0; c.limit = Math.round((50 + sp.dist / 8) * J.tight(c.level));
        c.target = A; c.label = { car: 'Car fire', building: 'Building fire', field: 'Field fire' }[A.type]; c.what = 'fire: spray water on it until it is out';
        J.act.placeFare(sp);
        const text = `${c.label} in ${this.where(sp)}! ${c.limit} s.`;
        g.ui.message(text, 3.5); J.notify(text);
    }
    // What can burn at a call: the kind wanted if it is there, else another.
    plan(sp, want) {
        const g = this.g, F = this.fire, world = this.J.world;
        const e = sp.edge, A = world.plan.nodes[e.a], B = world.plan.nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const places = g.crimes && g.crimes.places;
        const y = (sp.y !== undefined ? sp.y : world.groundAt(sp.x, sp.z)) + 2.4;
        for (let k = 0; k < 3; k++) {
            const type = k === 0 ? want : FIRE_KINDS[(FIRE_KINDS.indexOf(want) + k) % 3];
            if (type === 'building' && places && places.wallNear) {
                // a front that faces the road, with nothing between it and the kerb (on either side of the road)
                for (const side of [1, -1]) {
                    let w = null;
                    try { w = places.wallNear(sp.x - dz * 6 * side, sp.z + dx * 6 * side, 15); } catch (err) { w = null; }
                    if (!w || !w.box || !Number.isFinite(w.px)) continue;
                    const face = (sp.x - w.px) * w.nx + (sp.z - w.pz) * w.nz;
                    if (face > 2 && face < 24 && world.colliders.raycast(sp.x + w.nx * -1, y, sp.z + w.nz * -1, w.px + w.nx * 0.6, y, w.pz + w.nz * 0.6, 0.2) >= 1) return { type, x: w.px + w.nx * 0.15, z: w.pz + w.nz * 0.15, nx: w.nx, nz: w.nz, h: Math.min(9, (w.box.h || 8) - (w.box.bury || 0)) };
                }
            }
            if (type === 'field') {
                for (const side of [1, -1]) for (let j = 0; j < 4; j++) {
                    const off = (9 + j * 4) * side, x = sp.x - dz * off, z = sp.z + dx * off;
                    if (F.burnable(x, z) > 0 && world.onLand(x, z)) return { type, x, z };
                }
            }
            if (type === 'car') break;
        }
        return { type: 'car', x: sp.x, z: sp.z };
    }
    light() {
        const g = this.g, F = this.fire, A = this.at, c = this.c, world = this.J.world, sp = this.spot;
        this.lit = true;
        const n0 = 2 + Math.min(3, Math.floor(c.level / 2));
        if (A.type === 'car') {
            if (g.parked) g.parked.clearAround(sp.x, sp.z, 8);
            const car = g.spawnCar(BROKEN[Math.floor(this.J.rng.next() * BROKEN.length)], sp.x, sp.z, sp.yaw, { paint: PAINTS[Math.floor(this.J.rng.next() * PAINTS.length)], finish: 'metallic', tint: 0.3 });
            car.mission = true; car.npc = true; car.awake = true; car.controls.handbrake = 1; car.jobCar = true;
            car.syncVisual(1, 0);
            this.car = car;
            if (F.igniteCar(car, 'job')) { car.fire.fuse = 1e9; for (const n of F.nodes) if (n.ref === car) { n.fuel = 900; n.life = 900; n.job = 1; } }
        } else if (A.type === 'building') {
            // (a wall of our own to burn on: nothing is told to the buildings, the front is only on fire)
            const box = { x: A.x, z: A.z, w: 1e6, d: 1e6, h: A.h, burn: { nodes: 99, t: 0, told: true } };
            this.box = box;
            for (let k = 0; k < n0; k++) { const o = (k - (n0 - 1) / 2) * 2.6; const n = F.add(A.x - A.nz * o, world.groundAt(A.x + A.nx * 0.5, A.z + A.nz * 0.5, 500), A.z + A.nx * o, { kind: 'wall', r: 1.5, fuel: 900, by: 'job', ref: box, nx: A.nx, nz: A.nz }); if (n) { n.tall = A.h; n.kids = 9; n.job = 1; } }
        } else {
            for (let k = 0; k < n0 + 1; k++) { const a = k * 2.4, r = k ? 1.8 + k * 0.5 : 0; const x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r; const n = F.add(x, world.groundAt(x, z, 500), z, { kind: 'ground', r: 1.2, fuel: 900, by: 'job' }); if (n) n.job = 1; }
        }
    }
    // the burning spots of this call (within 70 m of it)
    count() {
        const F = this.fire, A = this.at;
        let n = 0;
        for (let i = 0; i < F.nodes.length; i++) { const m = F.nodes[i]; if (m.by === 'job' && Math.abs(m.x - A.x) < 70 && Math.abs(m.z - A.z) < 70) n++; }
        return n;
    }
    // left alone it spreads: another spot beside one that burns
    spread() {
        const F = this.fire, A = this.at, world = this.J.world;
        let src = null, k = 0;
        for (const m of F.nodes) if (m.by === 'job' && Math.abs(m.x - A.x) < 70 && Math.abs(m.z - A.z) < 70 && Math.random() < 1 / ++k) src = m;
        if (!src) return;
        if (src.kind === 'wall' && this.box) {
            // along the wall, at the first free place beside one that burns
            for (const m0 of F.nodes) {
                if (m0.kind !== 'wall' || m0.ref !== this.box) continue;
                for (const s of [1, -1]) {
                    const x = m0.x - m0.nz * 2.6 * s, z = m0.z + m0.nx * 2.6 * s;
                    let taken = false;
                    for (const m of F.nodes) if (m.kind === 'wall' && (m.x - x) ** 2 + (m.z - z) ** 2 < 3) { taken = true; break; }
                    if (taken || Math.hypot(x - A.x, z - A.z) > 14) continue;
                    const n = F.add(x, m0.y, z, { kind: 'wall', r: 1.5, fuel: 900, by: 'job', ref: this.box, nx: m0.nx, nz: m0.nz });
                    if (n) { n.tall = A.h; n.kids = 9; n.job = 1; }
                    return;
                }
            }
        } else {
            const a = Math.random() * 6.28, d = src.r + 1.4 + Math.random(), x = src.x + Math.cos(a) * d, z = src.z + Math.sin(a) * d;
            for (const m of F.nodes) if ((m.x - x) ** 2 + (m.z - z) ** 2 < 2.2) return;
            const n = F.add(x, world.groundAt(x, z, src.y + 3), z, { kind: 'ground', r: 1 + Math.random() * 0.4, fuel: 900, by: 'job' });
            if (n) n.job = 1;
        }
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, v = c.car, vp = v.group.position, F = this.fire, A = this.at;
        this.dist = dist2(vp, A);
        if (!this.lit) {
            if (this.dist < 250) this.light();
            if (c.time > c.limit) { J.over(c, 'Too late: the fire took hold'); return; }
            return;
        }
        this.litT += dt;
        this.countT -= dt;
        if (this.countT <= 0) {
            this.countT = 0.3; this.n = this.count();
            if (this.n === 0) {
                const car = this.car;
                if (car) { car.mission = false; car.jobCar = false; car.npcBrake = true; car.wokeAt = g.realTime - 60; this.car = null; }
                J.levelDone(c, rate('job', 220 + this.left() * 3 + (this.spot.dist || 0) * 0.08), 'Fire out');
                this.next();
                return;
            }
            if (this.n > 15) { J.over(c, 'The fire took hold'); return; }
        }
        if (!this.sprayed && c.time > c.limit) { J.over(c, 'Too late: the fire took hold'); return; }
        // it spreads while nobody fights it (quicker at the higher levels)
        this.spreadT += dt;
        if (this.spreadT > Math.max(4, 9 - c.level * 0.5)) { this.spreadT = 0; if (this.n < 14) this.spread(); }
        // a burning car left for more than a minute goes up (not while water is kept on it)
        this.dry = (this.dry || 0) + dt;
        if (this.car && this.car.fire && !this.car.wreck && this.litT > 75 && this.dry > 12 && this.car.fire.fuse > 1e8) this.car.fire.fuse = this.car.fire.t + 3;
        // the cannon
        if (g.vehicle === v && J.jobOf(v) === 'fire') {
            if (this.dist < 60) g.ui.hint('Hold the left mouse button (or H) to spray water: aim with the camera');
            if (J.sprayT > 0) { this.sprayed = true; this.spreadT = 0; this.dry = 0; }          // (it does not spread while water is on it)
        } else if (this.dist < 40) g.ui.hint('Fight it from the fire engine: its cannon sprays water');
    }
    hud() {
        if (!this.lit) return super.hud();
        return [`${this.n} spot${this.n === 1 ? '' : 's'} burning`, `${Math.round(this.dist)} m`, this.sprayed ? 'keep the water on it' : `${Math.ceil(this.left())} s to get water on it`];
    }
    end() {
        const F = this.fire, A = this.at;
        // what was lit for the call goes out with the shift
        if (F && A && this.lit) for (const m of F.nodes) if (m.by === 'job' && Math.abs(m.x - A.x) < 70 && Math.abs(m.z - A.z) < 70) m.fuel = Math.min(m.fuel, 0.5);
        if (this.car) { this.car.mission = false; this.car.jobCar = false; this.car.npcBrake = true; }
    }
}

// ---------------------------------------------------------------------------------- taxi
// (what the fare says: the dialogue's 'job.taxi*' decks, dialogue_npc.js)
class TaxiRun extends Run {
    next() {
        const c = this.c, J = this.J, g = this.g;
        const sp = this.call(170, 400 + c.level * 20);
        if (!sp) return;
        this.stage = 'pickup'; this.spot = sp; this.fare = null;
        const p = J.map.person(sp.x, sp.z, 40);
        if (p) { p.mode = 'idle'; p.idle = 1e9; p.wave = 1; this.fare = p; this.female = !!(p.look && p.look.female); this.pitch = p.look && p.look.voice; this.fareKey = voiceKey(p, 'fare'); }
        c.time = 0; c.limit = Math.round((40 + sp.dist / 8) * J.tight(c.level));
        c.target = p || sp; c.label = 'Fare'; c.what = 'taxi: pick up the fare here';
        J.act.placeFare(c.target);
        if (c.done === 0) g.ui.message('A fare is waiting at the yellow ring. Stop beside them.', 4);
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, v = c.car, vp = v.group.position, sq = g.people && g.people.seq;
        this.dist = dist2(vp, c.target);
        if (this.stage === 'pickup') {
            const p = this.fare;
            if (p && !g.peds.list.includes(p)) { this.next(); return; }
            if (c.time > c.limit) { J.over(c, 'The fare took another cab'); return; }
            if (stoppedBy(v, c.target, 8, 2) && g.vehicle === v) {
                // walks to the door and gets in (carseq.js)
                if (sq && p) sq.fare(v, true, p, p.look);
                if (p) { const i = g.peds.list.indexOf(p); if (i >= 0) g.peds.remove(i); }
                this.fare = null;
                this.stage = 'board'; this.t = 0;
            }
        } else if (this.stage === 'board') {
            this.t += dt; this.dist = 0;
            const a = sq && sq.passenger;
            if (!a || !a.runner || a.runner.over || this.t > 14) {
                let to = null;
                for (let k = 0; k < 30 && !to; k++) {
                    const far = k < 12 && J.rng.chance(0.2);
                    to = J.map.callSpot(vp, far ? 1300 : 380, far ? 3200 : 900 + c.level * 40);
                }
                if (!to) { J.over(c, 'Nowhere to go'); return; }
                this.stage = 'ride'; this.rideDist = to.dist; this.smooth = 100; this.dmg0 = v.damage || 0; this.pv = null; this.jolt = 0;
                c.target = to; c.label = 'Drop-off'; c.what = 'taxi: drop the fare here';
                c.time = 0; c.limit = Math.round((30 + to.dist / 10) * J.tight(c.level));
                this.par = c.limit;
                J.act.placeFare(to);
                J.sayDeck('job.taxiAsk', { female: this.female, pitch: this.pitch, who: this.fareKey || 'fare', at: vp, name: 'Fare', prefix: `${this.where(to)}, ` }, { nocap: true });
                this.chatT = 12 + J.rng.next() * 10; this.chatN = 0;
            }
        } else {
            // a smooth ride: knocks and hard braking or cornering spoil it
            const dmg = v.damage || 0;
            if (dmg > this.dmg0) { this.smooth -= (dmg - this.dmg0) * 160; this.dmg0 = dmg; }
            if (dt > 0) {
                if (!this.pv) this.pv = new THREE.Vector3().copy(v.vel);
                const acc = Math.hypot(v.vel.x - this.pv.x, v.vel.z - this.pv.z) / Math.max(dt, 1 / 120);
                this.pv.copy(v.vel);
                this.jolt = this.jolt * 0.8 + acc * 0.2;
                if (this.jolt > 9) this.smooth -= (this.jolt - 9) * 1.6 * dt;
            }
            this.smooth = Math.max(0, this.smooth);
            if (this.smooth <= 0 && !this.fed) { this.fed = true; J.sayDeck('job.taxiRough', { female: this.female, pitch: this.pitch, who: this.fareKey || 'fare', at: vp, name: 'Fare', emo: 'angry' }); }
            // the fare talks on the way, now and then, when the ride is smooth enough to talk through
            this.chatT -= dt;
            if (this.chatT <= 0 && this.smooth > 40 && this.chatN < 2) { this.chatN++; this.chatT = 20 + J.rng.next() * 15; J.sayDeck('taxi.chat', { female: this.female, pitch: this.pitch, who: this.fareKey || 'fare', at: vp, name: 'Fare', chat: true }); }
            if (stoppedBy(v, c.target, 8, 2) && g.vehicle === v) {
                if (sq) sq.fare(v, false);
                const fare = rate('job', (25 + this.rideDist * 0.05) * (v.kind === 'taxi' ? 1.25 : 1));
                const quick = this.left() / Math.max(1, this.par);
                let tip = rate('job', Math.max(0, (this.smooth - 35) / 65) * (8 + this.rideDist * 0.02) + quick * 30);
                if (J.perk('taxi')) tip *= 2;
                tip = Math.round(tip);
                this.fed = false;
                J.sayDeck(this.smooth > 35 ? 'job.taxiThanks' : 'job.taxiNoTip', { female: this.female, pitch: this.pitch, who: this.fareKey || 'fare', at: vp, name: 'Fare', secs: 2.5 });
                J.levelDone(c, fare + tip, `Fare $${Math.round(fare)}${tip ? ` and a tip of $${tip}` : ', no tip'}`);
                this.next();
            }
        }
    }
    hud() {
        if (this.stage === 'board') return ['The fare is getting in', '', 'wait'];
        if (this.stage === 'ride') return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s for a tip`, `ride ${bar(this.smooth / 100)}`];
        return super.hud();
    }
    mark(M) { const p = this.fare; if (p) M.add(p.x, p.y + 2.1, p.z, 0xffc23a); }
    end() {
        const g = this.g, p = this.fare;
        if (p && g.peds.list.includes(p)) { p.mission = false; p.wave = 0; p.idle = 1; }
    }
}

// ---------------------------------------------------------------------------------- rubbish
class RubbishRun extends Run {
    next() {
        const c = this.c, J = this.J, g = this.g, map = J.map, world = J.world;
        const K = Math.min(9, 3 + c.level);
        this.stops = [];
        let from = g.playerPos(), len = 0;
        for (let k = 0; k < K; k++) {
            let sp = null;
            for (let j = 0; j < 6 && !sp; j++) { const s = map.callSpot(from, 70, 200); if (s && !this.stops.some((o) => dist2(o, s) < 40)) sp = s; }
            if (!sp) break;
            // the sacks stand on the pavement beside the kerb
            const e = sp.edge, A = world.plan.nodes[e.a], B = world.plan.nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
            const bx = sp.x - dz * 2.4, bz = sp.z + dx * 2.4;
            this.stops.push({ x: sp.x, z: sp.z, y: sp.y !== undefined ? sp.y : world.groundAt(sp.x, sp.z), bx, bz, n: 3 + (k % 2), gone: false, list: null });
            len += sp.dist; from = sp;
        }
        if (this.stops.length < 2) { J.act.endActivity('No round today'); return; }
        for (const s of this.stops) s.sack = { x: s.bx, y: world.groundAt(s.bx, s.bz, s.y + 2), z: s.bz, n: s.n, gone: false };
        this.sackList = this.stops.map((s) => s.sack);
        J.drawSacks(this.sackList);
        this.idx = 0; this.hold = 0; this.stage = 'round'; this.thudT = 0;
        c.time = 0; c.limit = Math.round((len / 6 + this.stops.length * 9 + 30) * J.tight(c.level));
        this.aim();
        g.ui.message(`${this.stops.length} lots of sacks to pick up. Stop beside each, then back to the depot.`, 4);
    }
    aim() {
        const c = this.c, s = this.stops[this.idx];
        if (s) { c.target = s; c.label = `Sacks ${this.idx + 1} of ${this.stops.length}`; c.what = 'rubbish round: stop beside the sacks'; }
        else { c.target = c.site || c.home; c.label = c.site ? c.site.name : 'The depot'; c.what = 'rubbish round: tip the load at the depot'; }
        this.J.act.placeFare(c.target);
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, v = c.car, vp = v.group.position;
        this.dist = dist2(vp, c.target);
        if (this.stage === 'round') {
            const s = this.stops[this.idx];
            if (stoppedBy(v, s, 8.5, 1.3) && g.vehicle === v) {
                this.hold += dt;
                // the sacks go into the hopper one after another
                this.thudT -= dt;
                if (this.thudT <= 0) { this.thudT = 0.55; if (s.sack.n > 0) { s.sack.n--; J.drawSacks(this.sackList); if (g.audio && g.audio.thud) g.audio.thud(); } }
                if (s.sack.n <= 0 || this.hold > 3) {
                    s.sack.gone = true; this.hold = 0; this.idx++;
                    J.drawSacks(this.sackList);
                    if (this.idx >= this.stops.length) this.stage = 'tip';
                    this.aim();
                }
            } else this.hold = 0;
        } else if (stoppedBy(v, c.target, 11) && g.vehicle === v) {
            J.levelDone(c, rate('job', 60 + this.stops.length * 24 + this.left() * 1.5), `Round done: ${this.stops.length} lots tipped`);
            this.next();
        }
    }
    hud() { return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s bonus`, this.hold > 0 ? 'loading...' : this.stage === 'tip' ? 'tip the load' : 'stop beside the sacks']; }
    blips(out) {
        for (let i = this.idx + 1; i < this.stops.length; i++) { const s = this.stops[i]; out.push(s.blip || (s.blip = { x: s.x, z: s.z, size: 3.5, cat: 'objective', color: '#b0ff6a', label: 'Sacks', kind: 'rubbish round: more sacks' })); }
    }
    end() { this.J.drawSacks(null); }
}

// ---------------------------------------------------------------------------------- bus
class BusRun extends Run {
    next() {
        const c = this.c, J = this.J, g = this.g, map = J.map;
        const K = Math.min(8, 2 + c.level);
        this.stops = [];
        let from = g.playerPos(), len = 0;
        for (let k = 0; k < K; k++) {
            let sp = null;
            for (let j = 0; j < 6 && !sp; j++) { const s = map.callSpot(from, 180, 340); if (s && !this.stops.some((o) => dist2(o, s) < 90)) sp = s; }
            if (!sp) break;
            len += sp.dist;
            this.stops.push({ x: sp.x, z: sp.z, edge: sp.edge, t: sp.t, due: Math.round((len / 8.5 + (k + 1) * 9 + 12) * J.tight(c.level)), wait: null, n: 1 + Math.floor(J.rng.next() * 3) });
            from = sp;
        }
        if (this.stops.length < 2) { J.act.endActivity('No route today'); return; }
        this.idx = 0; this.t = 0; this.fares = 0; this.onTime = 0; this.aboard = 0; this.boarding = null;
        c.time = 0; c.limit = this.stops[0].due;
        this.aim();
        g.ui.message(`A route of ${this.stops.length} stops. Pull up at each: people get on and off. The timetable pays a bonus.`, 4.5);
    }
    aim() {
        const c = this.c, s = this.stops[this.idx];
        c.target = s; c.label = `Stop ${this.idx + 1} of ${this.stops.length}`; c.what = 'bus route: pull up at the stop';
        c.limit = s.due;
        this.J.act.placeFare(s);
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g, v = c.car, vp = v.group.position, peds = g.peds, s = this.stops[this.idx];
        this.dist = dist2(vp, s);
        // the people waiting at the stop ahead (made as the bus comes near)
        if (!s.wait && this.dist < 150) {
            s.wait = [];
            for (let k = 0; k < s.n; k++) { const p = J.map.person(s.x, s.z, 40); if (p) { p.mode = 'idle'; p.idle = 1e9; p.wave = k === 0 ? 1 : 0; p.x += (k - 1) * 0.9 * Math.cos(k * 2.1); p.z += (k - 1) * 0.9 * Math.sin(k * 2.1); s.wait.push(p); } }
        }
        if (this.boarding) {
            // they walk to the front door and are aboard; one or two get off
            this.t += dt;
            v.pointWorld(_v.set(-(v.hw + 0.5), 0.2, v.hl * 0.55), _d);
            let leftOut = 0;
            for (const p of this.boarding) {
                if (!peds.list.includes(p)) continue;
                const dx = _d.x - p.x, dz = _d.z - p.z, d = Math.hypot(dx, dz);
                if (d < 1 || this.t > 6) { const i = peds.list.indexOf(p); if (i >= 0) peds.remove(i); this.fares++; this.aboard++; if (g.audio && g.audio.click) g.audio.click(); continue; }
                p.mode = 'idle'; p.idle = 1e9; p.wave = 0; p.yaw = Math.atan2(dx, dz);
                p.x += dx / d * 1.9 * dt; p.z += dz / d * 1.9 * dt; p.cur = 1.9; p.phase += dt * 7; peds.ground(p);
                leftOut++;
            }
            if (v.speed > 3 && leftOut > 0) { for (const p of this.boarding) if (peds.list.includes(p)) { p.mission = false; p.idle = 1; } leftOut = 0; this.t = 9; g.ui.message('You drove off without them', 2); }
            if (leftOut === 0 && this.t > 1.6) {
                this.boarding = null;
                setPartOpen(v, 'doorFR', 0);
                this.idx++;
                if (this.idx >= this.stops.length) {
                    const n = this.stops.length;
                    J.levelDone(c, rate('job', 40 + this.fares * 6 + this.onTime * 28), `Route done: ${this.fares} fares, on time at ${this.onTime} of ${n} stops`);
                    this.next();
                    return;
                }
                this.aim();
            }
            return;
        }
        if (stoppedBy(v, s, 9, 1.2) && g.vehicle === v) {
            if (c.time <= s.due) this.onTime++;
            this.boarding = s.wait || [];
            this.t = 0;
            setPartOpen(v, 'doorFR', 1);
            // some get off and walk away
            const off = Math.min(this.aboard, this.idx === this.stops.length - 1 ? 3 : Math.floor(J.rng.next() * 3));
            for (let k = 0; k < off; k++) { const p = peds.free.length ? peds.spawnAt(s.edge, 1, s.t * s.edge.len + (k - 1) * 1.5, k % 2 ? 1 : -1) : null; if (p) this.aboard--; }
            g.ui.message(c.time <= s.due ? 'On time. Doors open.' : 'Late. Doors open.', 2);
            if (this.boarding.length) J.sayDeck(c.time <= s.due ? 'job.busBoard' : 'job.busLate', { who: 'rider' + this.idx, at: s, name: 'Passenger', female: this.idx % 2 === 0, chat: true });
        }
    }
    hud() {
        const s = this.stops[this.idx], late = this.c.time - (s ? s.due : 0);
        return [this.boarding ? 'Doors open' : `${Math.round(this.dist)} m`, late <= 0 ? `due in ${Math.ceil(-late)} s` : `${Math.ceil(late)} s late`, `${this.fares} fares &middot; on time ${this.onTime}`];
    }
    blips(out) {
        for (let i = this.idx + 1; i < this.stops.length; i++) { const s = this.stops[i]; out.push(s.blip || (s.blip = { x: s.x, z: s.z, size: 3.5, cat: 'objective', color: '#6ad1ff', label: 'Bus stop', kind: 'bus route: a stop further on' })); }
    }
    mark(M) { const s = this.stops && this.stops[this.idx]; if (s && s.wait) for (const p of s.wait) if (this.g.peds.list.includes(p)) M.add(p.x, p.y + 2.1, p.z, 0x6ad1ff); }
    end() {
        const peds = this.g.peds;
        for (const s of this.stops || []) for (const p of s.wait || []) if (peds.list.includes(p)) { p.mission = false; p.idle = 1; p.wave = 0; }
        setPartOpen(this.c.car, 'doorFR', 0);
    }
}

// ---------------------------------------------------------------------------------- police
const OFFENCES = ['a stolen car', 'a hit and run', 'a driver who ran a road block', 'a getaway from a robbery', 'a car with no plates that will not stop'];
class PoliceRun extends Run {
    constructor(J, c) { super(J, c); this.patrols = new Patrols(J.game); }
    next() {
        const c = this.c;
        this.stage = 'wait'; this.t = 3; this.pur = null;
        c.target = null; c.noNav = false; c.label = 'Waiting for a call'; c.time = 0; c.limit = 0;
        this.J.act.fareMarker.hidden = true; this.J.act.fareMarker.ring.visible = false; this.J.act.fareMarker.beam.visible = false;
    }
    offender() {
        const c = this.c, J = this.J, g = this.g;
        const P = g.playerPos();
        let sp = null;
        for (let k = 0; k < 8 && !sp; k++) { const s = J.map.callSpot(P, 110, 240); if (s && !(g.traffic && g.traffic.blockedAt && g.traffic.blockedAt(s.x, s.z, 6))) sp = s; }
        if (!sp) return false;
        const s = g.laneSpot(sp.edge, sp.t);
        // facing away from the patrol car
        let yaw = s.yaw;
        if (Math.cos(yaw - Math.atan2(s.x - P.x, s.z - P.z)) < 0) yaw += Math.PI;
        const car = g.spawnCar(FAST[Math.floor(J.rng.next() * FAST.length)], s.x, s.z, yaw, { paint: PAINTS[Math.floor(J.rng.next() * PAINTS.length)], finish: 'metallic', tint: 0.5 });
        this.pur = new Pursuit(g, car, { vmax: Math.min(34, 19 + c.level * 1.4), lose: 520 });
        if (c.level >= 3) this.patrols.send(car, c.level >= 7 ? 2 : 1);
        this.stage = 'chase';
        c.target = car.group.position; c.noNav = true; c.label = 'Offender'; c.what = 'patrol: stop the marked car (ram it, box it in, or shoot its tyres)';
        c.time = 0; c.limit = Math.round(150 * J.tight(c.level));
        c.car.siren = true;
        const text = `All units: ${OFFENCES[Math.floor(J.rng.next() * OFFENCES.length)]} in ${this.where(s)}. The car is marked: stop it.`;
        g.ui.message(text, 4.5); J.notify(text);
        return true;
    }
    update(dt) {
        const c = this.c, J = this.J, g = this.g;
        if (this.stage === 'wait') {
            this.t -= dt; this.dist = 0;
            if (this.t <= 0) { if (!this.offender()) this.t = 2; }
            return;
        }
        if (this.stage === 'done') { this.t -= dt; if (this.t <= 0) this.next(); return; }
        const pur = this.pur, st = pur.update(dt);
        this.patrols.update(dt);
        this.dist = pur.dist || 0;
        if (st === 'stopped') {
            const p = pur.bail(false);
            if (p) J.sayDeck('job.surrender', { actor: p, at: p, female: p.look && p.look.female, who: 'offender', emo: 'scared' });
            this.patrols.release();
            c.car.siren = false;
            J.levelDone(c, rate('job', 300 + this.left() * 2), { rammed: 'Rammed off the road', boxed: 'Boxed in', tyres: 'Tyres shot out', wrecked: 'Wrecked' }[pur.how] || 'Stopped');
            this.stage = 'done'; this.t = 5; c.target = null; c.label = 'Offender in custody';
            return;
        }
        if (st === 'lost' || c.time > c.limit) { pur.release(); this.patrols.release(); c.car.siren = false; J.over(c, 'The offender got away'); }
    }
    hud() {
        if (this.stage !== 'chase') return [this.stage === 'done' ? 'Stopped' : 'Stand by', '', 'a call is coming'];
        const f = this.pur.flats();
        return [`${Math.round(this.dist)} m`, `${Math.ceil(this.left())} s`, f ? `${f} tyre${f > 1 ? 's' : ''} out` : 'ram it, box it in, or shoot its tyres'];
    }
    mark(M) { const p = this.pur; if (p && this.stage === 'chase') { const q = p.car.group.position; M.add(q.x, q.y + 1.7, q.z, 0xff3d3d); } }
    end() {
        if (this.pur && this.pur.state === 'run') this.pur.release();
        this.patrols.release(true);
        this.c.car.siren = false;
    }
}

const RUNS = { tow: TowRun, ambulance: AmbulanceRun, fire: FireRun, taxi: TaxiRun, rubbish: RubbishRun, bus: BusRun, police: PoliceRun };
export { Pursuit, Patrols, Hostiles };
