// THE FIVE GRAND HEISTS (round 23f): all twenty-four playable characters, Miami's four and every other city's four,
// as one crew on the biggest jobs of the game. Each is in one of the cities (data.js says where and why):
//   The Founding Pages      the Declaration of Independence, on loan to the Hollister Hall          New York
//   The Mountain of Light   the Koh-i-Noor, the star of the Coral Crown Jewel Show                 Miami
//   The Smile on Tour       the Mona Lisa, touring, at the Marlowe Pavilion                        Los Angeles
//   The Money Machines      the government's new money-printing plant, the Peachline Printing Works Atlanta
//   The Desert Reserve      the federal gold reserve, the Sagebrush Federal Depository             Las Vegas
// They are heists of the missions system (kind 'heist', track 'grand'), started the new way (game/heistgo: go to the
// place; nobody plans anything). The city's own four are the roster's characters and lead the four teams; the twenty
// from the other cities are simply there: they came in from the airport and drive up in five cars as the job starts
// (crowd.js draws them by distance). The parts (steps.js): everyone arrives and the teams are shown; the tech team's
// hack; the inside team lifts the prize (the big moment, the camera round the case); the muscle hold the doors; the
// teams split up across the city (decoy cars, the air team's helicopter) while the wheels team's lead drives the prize
// out; the rendezvous, where everybody meets, a cheer, and the take shared out between all twenty-four. The player is
// each team's lead in turn (hold Z at the switches); a failure goes back to the last part (missions.js checkpoints).
//
//   game.grand.list()          [{ id, name, city, here, done, locked, why }]
//   game.grand.teams           the teams of the job under way: { tech, inside, muscle, wheel: [{ person, role }] }
//   game.grand.crowd           the crowd (crowd.js);  game.grand.halls[id]: the buildings (props.js)
//   game.grand.wallets         what each of the twenty from other cities has taken home (kept in the missions' save)
// Hooks: installGrand(game) in game.js (after heistgo); the grand heists join missions.defs and missions/data.js HEISTS.

import * as THREE from 'three';
import { HEISTS } from '../missions/data.js';
import { CAST } from '../missions/cast.js';
import { STEPS } from '../missions/steps.js';
import { CITY } from '../../core/city.js';
import { GRAND_HEISTS, GRAND_IDS, FIXER } from './data.js';
import { GRAND_STEPS } from './steps.js';
import { EVERYONE, visitorsHere, CITY_LABEL } from './visitors.js';
import { GrandCrowd } from './crowd.js';
import { Pavilion, AirTeam, clearSpot, HALL } from './props.js';
import { roadFrom } from '../heistgo/arrive.js';
import { row, line, head, dist as fmtDist } from '../phone/kit.js';

const HERE = CITY || 'miami';
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const TEAM_NAMES = { tech: 'Tech team', inside: 'Inside team', muscle: 'Muscle', wheel: 'Wheels and air' };
const TEAM_ROLES = { tech: ['hacker', 'hacker', 'lookout', 'lookout', 'camera loop'], inside: ['case lifter', 'safecracker', 'carrier', 'carrier', 'spotter'], muscle: ['door', 'door', 'crowd', 'crowd', 'street'], wheel: ['pilot', 'pilot', 'driver', 'driver', 'decoy driver'] };
const TEAM_SKILL = { tech: 'stealth', muscle: 'shooting', wheel: 'driving', inside: 'strength' };
const CAR_KINDS = ['van', 'saloon', 'suv', 'van', 'muscle'];
const ARRIVE = ['Flew in this morning. Your airport coffee is a crime of its own.', 'We came straight from the airport. Where do you want us?', 'Nice city. Shame we will be leaving in a hurry.', 'Twenty-four of us. This had better be worth the flight.', 'Point me at something heavy.', 'I brought my own gloves. I do not trust other cities\' gloves.'];

export class Grand {
    constructor(game) {
        this.game = game;
        const M = this.M = game.missions;
        M.grand = this;
        this.crowd = new GrandCrowd(game);
        this.air = new AirTeam(game);
        this.halls = {};
        for (const h of GRAND_HEISTS) if (h.city === HERE) this.halls[h.id] = new Pavilion(game, { id: h.id, prize: h.prize, ...h.hall });
        this.teams = null;
        this.said = [];
        this.msgT = 5;
        CAST.brisk = { ...FIXER };
        Object.assign(STEPS, GRAND_STEPS);
        // the five join the heists (missions.plan reads HEISTS) and the missions, with markers of their own
        for (const h of GRAND_HEISTS) { if (!HEISTS.includes(h)) HEISTS.push(h); M.defs.set(h.id, { ...h, kind: 'heist', who: null, group: 'heist' }); }
        this.markers();
        this.wrap();
        this.phone();
        if (game.ui && game.ui.mapCategory) game.ui.mapCategory('grandheist', { name: 'Grand heists', kind: 'grand heist: all twenty-four of you', color: '#ffc837', icon: 'crew' });
    }
    def(m) { const id = m && m.def ? m.def.id : m; return GRAND_HEISTS.find((h) => h.id === id) || null; }
    isGrand(def) { return !!(def && def.track === 'grand'); }
    hallOf(m) { return this.halls[this.def(m).id]; }
    get wallets() { const s = this.M.state; return s.grandWallets || (s.grandWallets = {}); }
    list() { const M = this.M; return GRAND_IDS.map((id) => { const d = M.defs.get(id), h = this.def(id); return { id, name: d.name, city: h.city, cityName: CITY_LABEL[h.city], here: h.city === HERE, done: M.isDone(id), locked: !!M.locked(d), why: M.locked(d) || null, object: h.object }; }); }

    // ------------------------------------------------------------------ markers and wrappers
    markers() {
        const M = this.M, ref = M.markers.find((m) => m.def.kind === 'heist') || M.markers[0];
        if (!ref) return;
        const mat = new THREE.MeshBasicMaterial({ color: 0xffc837, toneMapped: false, transparent: true, opacity: 0.95 });
        const beam = this.game.activities && this.game.activities.beamMaterial ? this.game.activities.beamMaterial(0xffc837) : mat;
        for (const id of GRAND_IDS) {
            const d = M.defs.get(id);
            if (M.markers.some((m) => m.def === d)) continue;
            const ring = new THREE.Mesh(ref.ring.geometry, mat); ring.scale.setScalar(3.2);
            const b = new THREE.Mesh(ref.beam.geometry, beam); b.scale.set(1.8, 1.4, 1.8);
            ring.visible = false; b.visible = false;
            M.group.add(ring); M.group.add(b);
            M.markers.push({ def: d, ring, beam: b, x: 0, z: 0, y: 0, shown: false, r: 3.4 });
        }
        M.refreshMarkers();
    }
    wrap() {
        const g = this.game, M = this.M;
        // a grand heist in another city: shown in the list, with the way there
        const locked = M.locked.bind(M);
        M.locked = (def) => {
            if (this.isGrand(def)) { const h = this.def(def.id); if (h && h.city !== HERE) return `In ${CITY_LABEL[h.city]}: fly there (phone: Flights)`; }
            return locked(def);
        };
        // the start: who leads which team (the city's four by their skills), the twenty in four teams
        const start = M.start.bind(M);
        M.start = (id, opts = {}) => {
            const def = M.defs.get(id);
            if (!this.isGrand(def)) return start(id, opts);
            if (this.def(id).city !== HERE) { g.ui.message(`${def.name} is in ${CITY_LABEL[this.def(id).city]}: fly there (phone: Flights)`, 3); return false; }
            this.assign(def);
            const ok = start(id, opts);
            if (ok && M.current) { M.current.approach = 'quiet'; M.current.grand = true; }
            return ok;
        };
        // the mission list holds this city's grand heist; the other four are on the phone's Grand Heists page (their texts
        // name their own cities, which another city's lists must not show)
        const list = M.list.bind(M);
        M.list = () => list().filter((d) => !(d.kind === 'heist' && GRAND_IDS.includes(d.id) && this.def(d.id).city !== HERE));
        // a grand heist of another city cannot be started here (not even by force: its hall stands in its own city)
        const payout = M.payout.bind(M);
        M.payout = (m) => (this.isGrand(m.def) ? this.payout(m) : payout(m));
        const cleanup = M.cleanup.bind(M);
        M.cleanup = (silent) => { const m = M.current; cleanup(silent); if (m && this.isGrand(m.def)) this.end(); };
        // the label in the menus, the maps and the phone
        const tag = M.heistTag;
        M.heistTag = (d) => (this.isGrand(d) ? { crew: true, setup: false, tag: 'Grand heist', kind: 'Grand heist', color: '#ffc837', cat: 'grandheist', icon: 'crew' } : tag ? tag(d) : null);
        // the start of a grand heist with no switching allowed but at its own switches
        const R = g.roster;
        if (R && R.refusal) {
            const ref = R.refusal.bind(R);
            R.refusal = (i, phone) => { const m = M.current; if (m && m.grand && !g.noSwitch && m.o && m.o.def.type !== 'switch' && i !== g.who) return 'Each lead takes their turn: wait for the next switch'; return ref(i, phone); };
        }
    }
    assign(def) {
        const g = this.game, M = this.M, R = g.roster, p = M.plan(def.id);
        const lost = new Set(M.state.lost || []);
        const sk = (i, k) => (R && R.chars[i] ? R.chars[i].def.skills[k] || 0 : 0);
        const free = [0, 1, 2, 3].filter((i) => !lost.has(i));
        const rest = free.slice(), roles = {};
        for (const role of ['wheel', 'tech', 'muscle', 'inside']) {
            const k = TEAM_SKILL[role];
            rest.sort((a, b) => sk(b, k) - sk(a, k));
            roles[role] = rest.length ? rest.shift() : free[0];
        }
        p.roles = roles; p.approach = 'quiet';
        // the twenty: the best of each skill to the team that needs it
        const left = visitorsHere().slice();
        const teams = { tech: [], inside: [], muscle: [], wheel: [] };
        for (const t of ['tech', 'muscle', 'wheel']) {
            left.sort((a, b) => b.skills[TEAM_SKILL[t]] - a.skills[TEAM_SKILL[t]]);
            for (let k = 0; k < 5 && left.length; k++) teams[t].push({ person: left.shift(), role: TEAM_ROLES[t][k] });
        }
        left.forEach((person, k) => teams.inside.push({ person, role: TEAM_ROLES.inside[k % 5] }));
        this.teams = teams;
        return roles;
    }

    // ------------------------------------------------------------------ the hall and the arrivals (gather)
    setUp(m) {
        const g = this.game, M = this.M, def = this.def(m), hall = this.hallOf(m);
        if (!this.teams) this.assign(m.def);
        const t = m.points.target || g.playerPos();
        let spot = m.points.hallSpot;
        if (!spot) {
            spot = clearSpot(g, t) || clearSpot(g, t, HALL.W, HALL.D);
            if (!spot) { const k = M.where.kerb(t.x, t.z, 'kerb', 80) || t; spot = { x: t.x, z: t.z, y: g.world.groundAt(t.x, t.z), yaw: k.yaw || 0, road: { x: k.x, z: k.z }, fallback: true }; }
            m.points.hallSpot = spot;
        }
        if (hall) {
            hall.show(spot);
            const W = HALL.W, D = HALL.D;
            const P = (lx, lz) => { const q = hall.at(lx, lz); return { x: q.x, z: q.z, y: g.world.groundAt(q.x, q.z, 500), yaw: q.yaw }; };
            m.points.hallDoor = P(0, D / 2 + 2.4);
            m.points.hallBox = P(W / 2 + 1.3, D / 2 - 2.5);
            m.points.hallCase = P(0, hall.casePos.z + 1.6);
            m.points.hallPrize = P(0, hall.casePos.z);
            m.points.hallFront = P(0, D / 2 + 8);
        } else {
            for (const k of ['hallDoor', 'hallBox', 'hallCase', 'hallPrize', 'hallFront']) m.points[k] = { x: t.x, z: t.z, y: g.world.groundAt(t.x, t.z), yaw: 0 };
        }
        const k = M.where.kerb(spot.road.x, spot.road.z, 'kerb', 80) || spot.road;
        m.points.carPt = { x: k.x, z: k.z, yaw: k.yaw || 0, y: g.world.groundAt(k.x, k.z, 500) };
        // the city's three others are already here, by the door
        const R = g.roster;
        if (R) [0, 1, 2, 3].filter((i) => i !== g.who && !(M.state.lost || []).includes(i)).forEach((i, n) => this.placeHome(m, i, this.spotNear(m.points.hallFront, n, 3, 3.5)));
        // the air team's helicopter on open ground near the hall
        if (def.air) {
            const AS = g.airsea, h = this.air.ensure();
            const o = AS && AS.findOpen ? AS.findOpen(spot.x, spot.z, 140, 9) : null;
            if (h && o && dist(o, spot) > 14) this.air.park({ x: o.x, y: o.y, z: o.z, yaw: Math.atan2(spot.x - o.x, spot.z - o.z) }), m.points.heli = { x: o.x, z: o.z };
            else m.points.heli = null;
        }
    }
    // one of this city's four waits right there (missions.js placeChar puts them at the nearest kerb, which can be far
    // from a hall that stands back from the road)
    placeHome(m, i, p) {
        const g = this.game, M = this.M, R = g.roster;
        M.placeChar(i, p);
        const c = R && R.chars[i];
        if (c && c.away) { c.away.x = p.x; c.away.z = p.z; c.away.yaw = Math.atan2(m.points.hallDoor.x - p.x, m.points.hallDoor.z - p.z); c.away.doing = 'on the grand heist with you'; c.shown = null; }
    }
    // a point among n round a centre (rings of 6)
    spotNear(c, n, r0 = 2, step = 1.6) { const ring = Math.floor(n / 6), k = n % 6, a = k / 6 * Math.PI * 2 + ring * 0.5, r = r0 + ring * step; return { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r }; }
    members() { return this.crowd.list; }
    // where each member stands in each part (team clusters round the hall)
    standFor(m, mb, phase, center) {
        const P = m.points, k = mb.k, team = mb.team;
        const at = (c, r0 = 2.2) => this.spotNear(c, mb.tk, r0, 1.7);
        if (phase === 'finale' && center) {
            // rows along the pavement, facing the road where the getaway car stops (off the carriageway)
            const rn = this.game.world.plan.nearestRoad(center.x, center.z, 60);
            let nx = 0, nz = 1;
            if (rn) { const dx = center.x - rn.x, dz = center.z - rn.z, l = Math.hypot(dx, dz); if (l > 0.3) { nx = dx / l; nz = dz / l; } else { const e = rn.edge, pl = this.game.world.plan, A = pl.nodes[e.a], B = pl.nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z) || 1; nx = -(B.z - A.z) / L; nz = (B.x - A.x) / L; } }
            const row = Math.floor(k / 7), col = (k % 7) - 3, base = rn ? Math.max(3, (rn.dist || 0)) : 3;
            return { x: center.x + nx * (base + 1.5 + row * 1.6) - nz * col * 1.5, z: center.z + nz * (base + 1.5 + row * 1.6) + nx * col * 1.5 };
        }
        if (phase === 'split') return at(P.carPt, 3);
        if (team === 'tech') return phase === 'hack' || phase === 'inside' || phase === 'hold' ? at(P.hallBox, 1.8) : at(P.hallBox, 3.5);
        if (team === 'inside') return phase === 'inside' || phase === 'hold' ? at(P.hallCase, 1.6) : at(P.hallDoor, 2.5);
        if (team === 'muscle') return phase === 'hold' ? at(P.hallDoor, 2.2) : at(P.hallFront, 4.5);
        if (team === 'wheel') {
            if (mb.role === 'pilot' && P.heli) return at(P.heli, 3.5);
            return phase === 'hold' ? at(P.carPt, 3) : at(P.hallFront, 7);
        }
        return at(P.hallFront, 5);
    }
    arrive(m) {
        const g = this.game, M = this.M, P = m.points, list = [];
        let n = 0;
        for (const team of ['tech', 'inside', 'muscle', 'wheel']) for (const [tk, it] of this.teams[team].entries()) list.push({ person: it.person, team, role: it.role, tk, k: n++, x: P.carPt.x, z: P.carPt.z, hidden: true });
        const mbs = this.crowd.put(list);
        mbs.forEach((mb, i) => { mb.tk = list[i].tk; mb.k = list[i].k; });
        // five cars from the roads round the hall, four people in each
        const arrivals = [];
        for (let c = 0; c < 5; c++) {
            const who = mbs.filter((mb) => mb.k % 5 === c);
            const to = M.where.kerb(P.carPt.x + Math.sin(P.carPt.yaw + Math.PI / 2) * (c - 2) * 9, P.carPt.z + Math.cos(P.carPt.yaw + Math.PI / 2) * (c - 2) * 9, 'kerb', 60) || P.carPt;
            const from = roadFrom(M, P.carPt, 100 + c * 12, `${m.def.id}:g${c}`, 55, to);
            const a = { car: null, to: { x: to.x, z: to.z }, who, done: false, k: c };
            if (from) M.cars.spawn({ kind: CAR_KINDS[c], paint: [0x1a1c22, 0x5a6068, 0x22324a, 0x2a2a2e, 0x7a1418][c], mode: 'route', to: { x: to.x, z: to.z }, speed: 14 + c }, from.x, from.z, from.yaw || 0, (car) => { a.car = car; car.mission = 'grand'; });
            arrivals.push(a);
        }
        this.arrivals = arrivals;
        return arrivals;
    }
    // a car is here: its four get out and walk to their teams, one says a line
    land(m, a) {
        const g = this.game;
        a.done = true;
        let c = a.to;
        if (a.car && g.vehicles.includes(a.car)) {
            const k = this.M.where.kerb(a.to.x, a.to.z, 'kerb', 40) || a.to;
            const p = a.car.group.position;
            if (dist(p, a.to) > 30) { a.car.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0); }
            a.car.vel.set(0, 0, 0);
            if (a.car.ai) { a.car.ai.mode = 'park'; a.car.ai.arrived = true; }
            c = a.car.group.position;
        }
        a.who.forEach((mb, i) => {
            this.crowd.place(mb, c.x + Math.cos(i * 1.6) * 2.2, c.z + Math.sin(i * 1.6) * 2.2);
            this.crowd.hide(mb, false);
            const s = this.standFor(m, mb, 'gather');
            this.crowd.goTo(mb, s.x, s.z, Math.atan2(m.points.hallDoor.x - s.x, m.points.hallDoor.z - s.z));
        });
        if (a.who.length) this.queue(m, [[a.who[0].person.name, ARRIVE[(a.k + m.def.id.length) % ARRIVE.length]]]);
    }
    hereCount() { return 4 + this.crowd.list.filter((mb) => !mb.hidden).length; }
    // the members to where this part needs them (a retry from a checkpoint puts them back too)
    stage(m, phase, center) {
        const P = m.points;
        if (!this.crowd.list.length) { this.arrive(m); for (const a of this.arrivals) this.land(m, a); this.crowd.settle(); }
        for (const mb of this.crowd.list) {
            if (phase === 'finale') { const s = this.standFor(m, mb, 'finale', center); this.crowd.place(mb, s.x, s.z, Math.atan2(center.x - s.x, center.z - s.z)); this.crowd.hide(mb, false); mb.act = 'listen'; continue; }
            if (phase !== 'split') this.crowd.hide(mb, false);
            const s = this.standFor(m, mb, phase);
            const face = mb.team === 'tech' && phase === 'hack' ? P.hallFront : mb.team === 'muscle' && phase === 'hold' ? P.hallFront : P.hallDoor;
            this.crowd.goTo(mb, s.x, s.z, Math.atan2(face.x - s.x, face.z - s.z), phase === 'hold' || phase === 'split');
            mb.act = mb.team === 'tech' && phase === 'hack' ? (mb.role === 'hacker' ? 'text' : 'listen') : mb.team === 'muscle' && phase === 'hold' ? 'hold' : 'listen';
        }
        if (phase === 'finale') { if (this.air.phase !== 'off') this.air.hide(); this.said.length = 0; }
    }

    // ------------------------------------------------------------------ the big moment, the split, the end
    prizeTaken(m) {
        const g = this.game, def = this.def(m), hall = this.hallOf(m), C = g.crimes, P = g.playerPos();
        if (hall) hall.take();
        m.approach = 'loud'; m.prizeTaken = true;
        if (C) { try { C.alarm(P.x, P.z, { secs: 40, call: 3, camera: true, text: 'The alarm is ringing' }); } catch (e) { /* older crime code */ } C.setWanted(Math.max(3, g.police ? g.police.wanted : 0), `${def.object} was taken`, { desc: false }); }
        g.ui.big(`${def.object.replace(/^the /, '').toUpperCase()}: GOT IT`, 3);
        if (g.slowmo && g.slowmo.event) { try { g.slowmo.event('vault', { x: P.x, y: P.y, z: P.z }, {}); } catch (e) { /* the moment without the slow motion */ } }
        if (g.audio && g.audio.cash) g.audio.cash();
        this.queue(m, this.lines(m, 'moment'));
    }
    scatter(m) {
        const g = this.game, M = this.M, P = m.points;
        // every team's car away in its own direction, its people aboard; the air team's helicopter up and away
        for (const mb of this.crowd.list) this.crowd.hide(mb, !(mb.role === 'pilot' && P.heli && this.air.phase === 'ground'));
        (this.arrivals || []).forEach((a, c) => {
            const ang = (c / 5) * Math.PI * 2 + 0.7;
            const far = M.where.kerb(P.carPt.x + Math.sin(ang) * 900, P.carPt.z + Math.cos(ang) * 900, 'lane', 400);
            if (!far) return;
            // (a retry from a later part took the team cars away: they come back for the split)
            if (!a.car || !g.vehicles.includes(a.car)) {
                const k = M.where.kerb(a.to.x, a.to.z, 'lane', 60) || a.to;
                M.cars.spawn({ kind: CAR_KINDS[c % 5], paint: [0x1a1c22, 0x5a6068, 0x22324a, 0x2a2a2e, 0x7a1418][c % 5], mode: 'route', to: { x: far.x, z: far.z }, speed: 22 }, k.x, k.z, k.yaw || 0, (car) => { a.car = car; car.mission = 'grand'; });
                return;
            }
            if (a.car.ai) { a.car.ai.mode = 'route'; a.car.ai.arrived = false; a.car.ai.speed = 22; M.cars.route(a.car, { x: far.x, z: far.z }); a.car.controls.handbrake = 0; a.car.npcBrake = false; }
        });
        if (P.heli && this.air.phase === 'ground') { for (const mb of this.crowd.list) if (mb.role === 'pilot') this.crowd.hide(mb, true); this.air.lift(Math.atan2(P.heli.x - P.carPt.x, P.heli.z - P.carPt.z) + 0.6); }
    }
    cheer(m) {
        for (const mb of this.crowd.list) { mb.act = 'wave'; mb.talking = 0; }
        const R = this.game.roster;
        void R; void m;
    }
    lines(m, k) { const d = this.def(m); return (d && d.lines && d.lines[k]) || []; }
    queue(m, list) { for (const l of list) this.said.push([m, l[0], l[1]]); }
    // a line said by a team's lead (this city's four) or by one of the twenty, by name
    sayAs(m, who, text) {
        const g = this.game, M = this.M;
        if (who in (m.roles || {})) { const i = m.roles[who]; M.say(i === g.who ? 'me' : i, text, 2.8); return; }
        const mb = this.crowd.list.find((x) => x.person.name === who);
        if (mb) { mb.talking = 2.8; }
        M.say(who, text, 2.8);
    }
    card(m) {
        const g = this.game, R = g.roster;
        const nm = (i) => (R && R.chars[i] ? R.chars[i].def.short || R.chars[i].name : `#${i}`);
        const cols = ['tech', 'inside', 'muscle', 'wheel'].map((t) => {
            const lead = m.roles ? m.roles[t] : -1;
            const rows = (this.teams ? this.teams[t] : []).map((x) => `<div style="opacity:.85">${x.person.short} <span style="opacity:.6">(${CITY_LABEL[x.person.city]}, ${x.role})</span></div>`).join('');
            return `<div style="flex:1;min-width:120px"><b style="color:#ffc837">${TEAM_NAMES[t]}</b><div>Lead: <b>${nm(lead)}</b>${lead === g.who ? ' (you)' : ''}</div>${rows}</div>`;
        }).join('');
        return `<div class="grandcard" style="display:flex;gap:10px;flex-wrap:wrap;font-size:11px;margin-top:6px">${cols}</div>`;
    }

    // ------------------------------------------------------------------ the take: shared by all twenty-four
    payout(m) {
        const g = this.game, M = this.M, def = this.def(m), R = g.roster;
        const retries = m.stats ? m.stats.retries || 0 : 0;
        const take = Math.round(def.take * Math.max(0.7, 1 - 0.03 * retries));
        const share = Math.round(take / 24);
        const lines = [`Take: ${money(take)} for ${def.object}${retries ? ` (${retries} retr${retries > 1 ? 'ies' : 'y'}: the fence knocked a little off)` : ''}`, `Shared out between all twenty-four: ${money(share)} each`];
        const home = [0, 1, 2, 3].filter((i) => !(M.state.lost || []).includes(i));
        let mine = 0;
        for (const i of home) {
            if (i === g.who) { g.money += share; mine = share; } else if (R && R.chars[i]) R.chars[i].money += share;
        }
        const W = this.wallets;
        const byCity = {};
        for (const p of visitorsHere()) { W[p.key] = (W[p.key] || 0) + share; byCity[p.city] = (byCity[p.city] || 0) + 1; }
        lines.push(`${home.map((i) => (R && R.chars[i] ? R.chars[i].def.short || R.chars[i].name : i)).join(', ')}: ${money(share)} each`);
        for (const c of Object.keys(byCity)) lines.push(`${CITY_LABEL[c]}'s four: ${money(share)} each, ${money(share * byCity[c])} between them`);
        // the news
        if (g.phone && g.phone.notify) g.phone.notify({ from: 'City Newsdesk', kind: 'news', text: `${def.object.replace(/^the /, 'The ')} has been stolen in ${CITY_LABEL[HERE]}. Witnesses describe "about two dozen people, all very polite", and cars leaving in every direction.` });
        M.plan(def.id).lastTake = take;
        return { lines, mine: mine || share, take, lost: [] };
    }
    end() {
        this.crowd.clear();
        for (const h of Object.values(this.halls)) h.hide();
        this.air.hide();
        this.teams = null; this.arrivals = null;
        this.said.length = 0;
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game, M = this.M;
        this.air.update(dt);
        for (const h of Object.values(this.halls)) h.update(g.realTime || 0);
        // the lines waiting to be said, one at a time
        this.sayT = (this.sayT || 0) - dt;
        if (this.said.length && this.sayT <= 0) {
            const [m, who, text] = this.said.shift();
            if (M.current === m) { this.sayAs(m, who, text); this.sayT = 2.3; }
        }
        this.msgT -= dt;
        if (this.msgT <= 0) { this.msgT = 4; this.announce(); }
    }
    // the invitations: one at a time, the one here first
    announce() {
        const g = this.game, M = this.M, st = M.state;
        if (M.current || !g.phone || !g.phone.notify) return;
        const order = GRAND_IDS.slice().sort((a, b) => (this.def(b).city === HERE) - (this.def(a).city === HERE));
        for (const id of order) {
            const k = `grandmsg:${id}`, h = this.def(id), d = M.defs.get(id);
            if (st.flags[k] || M.isDone(id)) continue;
            const why = M.locked(d);
            if (why && h.city === HERE) continue;           // (not open yet here)
            st.flags[k] = 1;
            const here = h.city === HERE, p = here ? M.startOf(d) : null;
            g.phone.notify({ from: FIXER.name, text: `Grand heist · ${d.name}: ${h.why} All twenty-four of you, from every city, as one crew. ${here ? 'Go there when you are ready: everyone will meet you there.' : `It is in ${CITY_LABEL[h.city]}: fly there when you are ready (phone: Flights).`}`, wp: p ? { x: p.x, z: p.z, label: `Grand heist: ${d.name}` } : null });
            if (!st.offered[id]) st.offered[id] = FIXER.name;
            break;
        }
    }
    // the phone's own page for them
    phone() {
        const g = this.game, ph = g.phone;
        if (!ph || !ph.addApp) return;
        const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 18M15 3l-3 18"/></svg>';
        ph.addApp({ id: 'grand', name: 'Grand Heists', icon: ICON, open: (s) => this.screen(s), badge: () => this.list().filter((x) => x.here && !x.done && !x.locked).length });
    }
    screen(s) {
        const g = this.game, M = this.M, P = g.playerPos();
        head(s, 'Grand heists');
        line(s, 'Five jobs too big for one city: all twenty-four of you, from every city, as one crew. Go to the place: everyone meets you there.', 'ph-text');
        for (const x of this.list()) {
            const d = M.defs.get(x.id), p = x.here ? M.startOf(d) : null;
            const sub = x.done ? `done · ${x.cityName}: choose to go again` : x.here ? (x.locked ? x.why : `${x.cityName}: ${x.object}`) : `in ${x.cityName}: fly there (Flights)`;
            const r = row(s, { title: x.name, sub, right: p && !x.done ? fmtDist(Math.hypot(p.x - P.x, p.z - P.z)) : x.done ? 'done' : '', icon: '>', off: !x.here, pick: () => { if (p) g.nav.setWaypoint(p.x, p.z, `Grand heist: ${x.name}`, { quiet: false }); else g.ui.message(`${x.name} is in ${x.cityName}: fly there (phone: Flights)`, 3); } });
            r.dataset.grand = x.id;
        }
        return null;
    }
}

export function installGrand(game) {
    if (!game.missions) return null;
    const G = new Grand(game);
    game.grand = G;
    game.systems.push(G);
    return G;
}
void EVERYONE;
