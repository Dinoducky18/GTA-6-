// More things to do: the beach, night life at the door, street life, odd jobs, the off-road
// park and the raceway. sidesites.js chooses the places by rule; they join the map's own
// list (activities_map.js: the same ring and beam, the same blip on the maps and the
// phone, the same best score per place in game.progress.acts), and are played here.
//
//   beach      surfing (catch a wave, carve, tricks), parasailing (a scenic ride behind a
//              boat, photos), beach volleyball, sunbathing (time passes), the lifeguard
//              tower (a shift of callouts: swim out, bring the swimmer back)
//   street     food trucks and hot dog stands (eat to heal), car washes (the dirt comes
//              off), buskers (tip, or take a turn), pick-up basketball, fishing (a better
//              game at every fishing spot: cast, the bite, the strike, the line's tension)
//   odd jobs   pizza delivery on a scooter, pool cleaning rounds, valet parking
//   motor      the off-road park (free riding over its jumps on a dirt bike or an ATV),
//              motocross, the mud pit (trucks), the speedway oval and the road course
//              (races and track days, your own car allowed)
//   car meets  at night the meets fill up (cars with their bonnets open, people round them):
//              show your car for respect, then challenge someone to a drag race
//   clubs      the doorman lets you in free when you are known (respect, or followers if
//              the social piece is in the game); the VIP room for a fee or more fame
//
// Skills (skills.js) rise with what is done here. Cost: see sidescene.js; the update is a few
// numbers a frame, the places near are found four times a second from a kept list.

import * as THREE from 'three';
import { planSide, SIDE_FOOT } from './sidesites.js';
import { SideScene, smoothLoop, frame, MX_LOOP, ROAD_LOOP, ovalLoop, PROP_R } from './sidescene.js';
import { MAPKIND } from './activities_map.js';
import { ICONS as MAP_ICONS } from '../ui/maps.js';
import { Bike } from '../vehicles/bike.js';
import { Atv, ATV_NAMES } from '../vehicles/atv.js';
import { Car } from '../vehicles/car.js';
import { setPartOpen } from '../vehicles/carparts.js';
import { waveHeight } from '../world/water.js';
import { usd, rate, money } from './prices.js';

// what side life costs and pays (round 31: 2026 dollars, prices.js): rides and the car wash are services, the food
// carts retail, the shifts (lifeguard, pizza, pools, valet) legal job pay, prizes, bets and takings the reward factor
const COST = { parasail: usd('service', 60), carwash: usd('service', 15), cart: usd('retail', 5), food: usd('retail', 8), tip: usd('service', 5), vip: usd('service', 150) };
const DRAG = usd('reward', 100);      // the stake a side; the winner takes both

function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// kind -> [legend category, icon, colour, name, what it is]
const KINDS = {
    surf: ['beach', 'wave', '#3ad6ff', 'Surfing', 'beach: catch a wave, carve and do tricks (on foot)'],
    parasail: ['beach', 'chute', '#ff7ab0', 'Parasailing', `beach: a ride in the sky behind a boat (${money(COST.parasail)})`],
    volley: ['beach', 'ball', '#ffe066', 'Beach volleyball', 'beach: first to seven'],
    sunbathe: ['beach', 'sun', '#ffcf4a', 'Sun loungers', 'beach: lie in the sun while the hours pass'],
    lifeguard: ['beach', 'cross', '#ff4a4a', 'Lifeguard tower', 'beach: a lifeguard shift: swim out and bring swimmers back'],
    food: ['street', 'food', '#ffa94d', 'Food', 'street: eat to heal'],
    carwash: ['street', 'drop', '#4ad8ff', 'Car wash', `street: the dirt comes off (${money(COST.carwash)}, drive in)`],
    busker: ['street', 'note', '#c8a2ff', 'Street performer', 'street: tip, or take a turn yourself'],
    pickup: ['street', 'ball', '#ff9f43', 'Pick-up basketball', 'street: first to seven against a local'],
    pizza: ['oddjob', 'pizza', '#ff6a3a', 'Pizza delivery', 'odd job: deliveries on the scooter'],
    poolclean: ['oddjob', 'drop', '#2ab8e8', 'Pool cleaning', 'odd job: a round of pools to clean'],
    valet: ['oddjob', 'car', '#c9a227', 'Valet parking', 'odd job: park the guests\' cars'],
    mxpark: ['motor', 'mountain', '#c98a4a', 'Off-road park', 'off-road: free ride over the jumps (dirt bikes and ATVs here)'],
    motocross: ['motor', 'flag', '#e0a060', 'Motocross', 'off-road: two laps of the dirt track (a dirt bike or an ATV)'],
    mudpit: ['motor', 'mountain', '#8a5a2a', 'Mud pit', 'off-road: through the mud gates in a truck'],
    speedway: ['motor', 'flag', '#ff5a5a', 'Speedway', 'raceway: three laps of the oval (your own car)'],
    roadcourse: ['motor', 'flag', '#ff8a5a', 'Road course', 'raceway: two laps of the road course, or a track day (G)'],
};
const CATS = {
    beach: { name: 'The beach', kind: 'surfing, parasailing, volleyball, sunbathing, lifeguards', color: '#3ad6ff', icon: 'wave' },
    street: { name: 'Street life', kind: 'food, car washes, buskers, pick-up games', color: '#ffa94d', icon: 'food' },
    oddjob: { name: 'Odd jobs', kind: 'pizza, pools, valet parking', color: '#ff6a3a', icon: 'pizza' },
    motor: { name: 'Off-road and raceway', kind: 'off-road park, motocross, mud pit, speedway, road course', color: '#c98a4a', icon: 'mountain' },
};
const ICONS = {
    wave(c) { c.beginPath(); c.moveTo(-0.95, 0.5); c.quadraticCurveTo(-0.5, -0.9, 0.2, -0.5); c.quadraticCurveTo(0.6, -0.2, 0.3, 0.1); c.quadraticCurveTo(0.9, -0.1, 0.95, 0.5); c.closePath(); c.fill(); },
    chute(c) { c.beginPath(); c.arc(0, 0, 0.9, Math.PI, 0); c.closePath(); c.fill(); c.fillRect(-0.1, 0, 0.2, 0.85); },
    sun(c) { c.beginPath(); c.arc(0, 0, 0.45, 0, 7); c.fill(); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; c.fillRect(Math.cos(a) * 0.7 - 0.08, Math.sin(a) * 0.7 - 0.08, 0.16, 0.16); } },
    food(c) { c.beginPath(); c.ellipse(0, 0.1, 0.9, 0.38, 0, 0, 7); c.fill(); c.fillRect(-0.75, -0.45, 1.5, 0.25); },
    drop(c) { c.beginPath(); c.moveTo(0, -0.95); c.quadraticCurveTo(0.8, 0.1, 0.55, 0.5); c.arc(0, 0.35, 0.58, 0.3, Math.PI - 0.3); c.quadraticCurveTo(-0.8, 0.1, 0, -0.95); c.fill(); },
    pizza(c) { c.beginPath(); c.moveTo(0, 0.9); c.lineTo(-0.85, -0.6); c.quadraticCurveTo(0, -1, 0.85, -0.6); c.closePath(); c.fill(); },
    cross(c) { c.fillRect(-0.25, -0.85, 0.5, 1.7); c.fillRect(-0.85, -0.25, 1.7, 0.5); },
};
const FOOD_COL = [0xff5a3a, 0x00abeb, 0xffc837, 0x2ad89a, 0xd84aff, 0xff8a2a];
const FISH = { sea: [['a red snapper', 2, 6], ['a mangrove snapper', 0.6, 3], ['a tarpon', 8, 40], ['a mahi-mahi', 4, 14], ['a grouper', 3, 20]], lake: [['a largemouth bass', 0.8, 5], ['a bluegill', 0.2, 0.8], ['a catfish', 1, 9], ['a crappie', 0.3, 1.5]], river: [['a catfish', 1, 9], ['a gar', 1.5, 8], ['a bass', 0.8, 4]] };
const TRICKS = ['cutback', 'floater', 'snap', 'aerial', 'roundhouse', 'tube ride'];
const MEET_CARS = ['supra', 'skyline', 'wrx', 'mustang', 'charger', 'gtr', 'rx7', 'evo', 'challenger', 'm3', 'z370', 'corvette'];
const VALET_CARS = ['sclass', 'p911', 'models', 'eclass', 'a6', 'lexusls', 'bmw5', 'contgt'];
const TRUCKS = new Set(['pickup', 'suv', 'wrangler', 'bronco', 'van']);
const NIGHT = (h) => h >= 20 || h < 5;

export class SideLife {
    constructor(game) {
        const g = this.game = game;
        this.perfName = 'side life';
        this.act = g.activities; this.map = g.activities.map; this.world = g.world;
        this.cur = null; this.washing = null;
        this.data = { respect: 0, vip: 0 };
        this.near = []; this.nearT = 0;
        this.statics = [];
        this.meet = { cars: [], crowd: [], site: null, t: 0 };
        this.buskers = new Map();
        const T0 = performance.now();
        this.sites = planSide(this.world.plan, this.world.content, this.map.sites);
        this.planMs = performance.now() - T0;
        for (const s of this.sites) {
            const k = KINDS[s.kind];
            s.side = true; s.foot = SIDE_FOOT.has(s.kind);
            s.r = s.foot ? 3 : 4.5;
            s.y = this.world.groundAt(s.x, s.z);
            s.color = k[2]; s.hex = s.kind === 'food' ? FOOD_COL[s.id % FOOD_COL.length] : parseInt(k[2].slice(1), 16);
            s.blip = { x: s.x, z: s.z, color: k[2], cat: k[0], icon: k[1], label: s.name, kind: k[4], size: 4.5 };
        }
        this.map.sites.push(...this.sites);
        for (const [k, v] of Object.entries(KINDS)) if (!MAPKIND[k]) MAPKIND[k] = v;
        for (const [n, f] of Object.entries(ICONS)) if (!MAP_ICONS[n]) MAP_ICONS[n] = f;
        if (g.ui && g.ui.mapCategory) for (const [k, c] of Object.entries(CATS)) g.ui.mapCategory(k, { ...c, draw: MAP_ICONS[c.icon] });
        this.scene = new SideScene(g, this);
        this.buildTracks();
        this.vehicles();
    }

    // ------------------------------------------------------------------ the tracks (made at the start)
    buildTracks() {
        const W = this.world, act = this.act, sc = this.scene;
        const parks = new Map(), rays = new Map();
        for (const s of this.sites) {
            if (s.park !== undefined) { if (!parks.has(s.park)) parks.set(s.park, []); parks.get(s.park).push(s); }
            if (s.kind === 'speedway' || s.kind === 'roadcourse') { const k = `${s.cx},${s.cz}`; if (!rays.has(k)) rays.set(k, []); rays.get(k).push(s); }
        }
        for (const list of parks.values()) {
            const s0 = list[0], f = frame(s0.cx, s0.cz, s0.yaw);
            const loop = smoothLoop(MX_LOOP.map(([a, b]) => f(a, b)), 4);
            sc.addTrack(loop, 8, 0x6a4a2a, 0, s0.cx, s0.cz);
            // jumps on the loop, facing the way round
            const jumps = [];
            for (const u of [0.07, 0.24, 0.42, 0.62, 0.84]) {
                const i = Math.floor(u * loop.length), a = loop[i], b = loop[(i + 3) % loop.length];
                const yaw = Math.atan2(b.x - a.x, b.z - a.z), j = { x: a.x, z: a.z, y: W.groundAt(a.x, a.z), yaw, fx: Math.sin(yaw), fz: Math.cos(yaw), L: 6, W: 4.2, H: 1.3 };
                jumps.push(j);
                if (act.gridRamp) act.gridRamp(j);
            }
            // tyre stacks on the corners, flags at the start
            for (let i = 0; i < loop.length; i += Math.max(1, Math.floor(loop.length / 14))) {
                const a = loop[i], b = loop[(i + 1) % loop.length], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
                const x = a.x - (b.z - a.z) / l * 6, z = a.z + (b.x - a.x) / l * 6;
                this.statics.push({ kind: 'tyres', x, z, y: W.groundAt(x, z), yaw: 0, hex: i % 2 ? 0xff3a2a : 0xffffff, park: s0.park });
            }
            const mud = f(0, 0), mudR = 20;
            this.statics.push({ kind: 'mud', x: mud.x, z: mud.z, y: W.groundAt(mud.x, mud.z), yaw: 0, hex: 0xffffff, s: mudR, park: s0.park });
            for (const s of list) {
                s.loop = loop; s.mud = { x: mud.x, z: mud.z, r: mudR };
                if (s.kind === 'mxpark') s.jumps = jumps;
            }
        }
        for (const list of rays.values()) {
            const s0 = list[0], f = frame(s0.cx, s0.cz, s0.yaw);
            const oval = smoothLoop(ovalLoop(s0.len, s0.wid).map(([a, b]) => f(b, a)), 6);
            const road = smoothLoop(ROAD_LOOP.map(([a, b]) => f(b * 0.68, a * 0.68)), 4);
            sc.addTrack(oval, 18, 0x3a3d42, 0xf2f2f2, s0.cx, s0.cz);
            sc.addTrack(road, 11, 0x45484e, 0xd83a2a, s0.cx, s0.cz);
            sc.addStands((a, b) => f(b, a), -130, 130, -s0.wid / 2 - 20, -1, s0.cx, s0.cz);
            sc.addStands((a, b) => f(b, a), -60, 60, s0.wid / 2 + 20, 1, s0.cx, s0.cz);
            for (const s of list) s.loop = s.kind === 'speedway' ? oval : road;
        }
    }
    // dirt bikes and ATVs at the off-road park, a truck by the mud pit, a scooter at each pizzeria
    // (the fleet keeps them: made when the player comes near, taken back when far)
    vehicles() {
        const F = this.game.fleet, W = this.world;
        if (!F) return;
        for (const s of this.sites) {
            const fx = Math.sin(s.yaw || 0), fz = Math.cos(s.yaw || 0);
            const at = (a, b) => ({ x: s.x + fz * a + fx * b, z: s.z - fx * a + fz * b });
            if (s.kind === 'mxpark') {
                ['KTM 450 EXC-F', 'Honda CRF450R', ATV_NAMES[0], ATV_NAMES[2]].forEach((name, i) => {
                    const p = at(-6 + i * 3, -14), quad = i >= 2;
                    F.slots.push({ kind: 'bike', name, x: p.x, z: p.z, yaw: s.yaw + Math.PI, side: s.id, make: () => (quad ? new Atv(W, name) : new Bike(W, name)) });
                });
            } else if (s.kind === 'mudpit') {
                const p = at(-5, -10);
                F.slots.push({ kind: 'car', name: 'Ford F-150', x: p.x, z: p.z, yaw: s.yaw + Math.PI, side: s.id, make: () => new Car(W, 'pickup', { paint: 0x2a4a2a, finish: 'satin', dirt: 0.5 }) });
            } else if (s.kind === 'pizza') {
                const p = at(0, 3);
                F.slots.push({ kind: 'bike', name: 'Vespa Primavera', x: p.x, z: p.z, yaw: s.yaw + Math.PI / 2, side: s.id, make: () => new Bike(W, 'Vespa Primavera') });
            }
        }
    }

    owns(kind) { return !!KINDS[kind]; }
    get prog() { return this.map.prog; }
    best(s) { return this.map.best(s); }
    fame() {
        const S = this.game.social;
        let f = this.data.respect || 0;
        if (S) { try { const n = typeof S.followers === 'function' ? S.followers() : S.followers; if (Number.isFinite(n)) f = Math.max(f, n / 100); } catch (e) { /* no number */ } }
        return f;
    }
    health(n) { const g = this.game, L = g.loadouts && g.loadouts[g.who]; if (L) L.health = Math.min(100, L.health + n); return L ? L.health : 100; }
    skill(name, n) { if (this.game.skills) this.game.skills.add(name, n); }

    // ------------------------------------------------------------------ at the marker
    // activities_map.js asks while the player stands in one of these places
    idle(s, foot) {
        const g = this.game, v = g.vehicle, H = (t) => { g.ui.hint(t); };
        const b = this.best(s), bs = (u = '') => (b !== undefined ? ` (best ${b}${u})` : '');
        const need = {
            carwash: () => (v && (v.type === 'car' || v.type === 'bike') ? null : 'Drive in to wash a car'),
            mxpark: () => (v && v.type === 'bike' ? null : 'Take a dirt bike or an ATV (they stand here), then E'),
            motocross: () => (v && v.type === 'bike' ? null : 'Take a dirt bike or an ATV (at the off-road park), then E'),
            mudpit: () => (v && v.type === 'car' ? null : 'Bring a truck (one stands here), then E'),
            speedway: () => (v && (v.type === 'car' || v.type === 'bike') ? null : 'Bring a car (your own is fine), then E'),
            roadcourse: () => (v && (v.type === 'car' || v.type === 'bike') ? null : 'Bring a car (your own is fine), then E'),
            pizza: () => (v && v.type === 'bike' ? null : foot ? 'Take the scooter parked here (F), then E' : 'Get on a scooter or a motorbike'),
        };
        if (need[s.kind]) { const n = need[s.kind](); if (n) { H(n); return true; } }
        else if (s.foot && !foot) { H(`${s.name}: get out first`); return true; }
        const C = g.crimes;
        if (foot && C && (C.busy() || C.freeze)) return true;
        let hint;
        switch (s.kind) {
            case 'surf': hint = `E: go surfing${bs(' points')}`; break;
            case 'parasail': hint = `E: parasailing (${money(COST.parasail)})${bs(' photos')}`; break;
            case 'volley': hint = `E: beach volleyball, first to 7${bs(' points')}`; break;
            case 'sunbathe': hint = 'E: lie in the sun (two hours pass, health back)'; break;
            case 'lifeguard': hint = `E: a lifeguard shift${bs(' saved')}`; break;
            case 'food': hint = `E: eat at ${s.name} (${money(s.cart ? COST.cart : COST.food)}, health)`; break;
            case 'carwash': hint = `E: wash the ${v ? v.name : 'car'} (${money(COST.carwash)})`; break;
            case 'busker': hint = `E: tip the performer (${money(COST.tip)})  G: take a turn yourself${bs(' tips')}`; break;
            case 'pickup': hint = `E: pick-up game, first to 7${bs(' points')}`; break;
            case 'pizza': hint = `E: a pizza delivery shift${bs(' delivered')}`; break;
            case 'poolclean': hint = `E: a round of pools to clean${bs(' pools')}`; break;
            case 'valet': hint = `E: a valet shift${bs(' cars')}`; break;
            case 'mxpark': hint = `E: free ride over the jumps (two minutes)${bs(' points')}`; break;
            case 'motocross': hint = `E: motocross, two laps${this.timeBest(s)}`; break;
            case 'mudpit': hint = `E: through the mud gates${this.timeBest(s)}`; break;
            case 'speedway': hint = `E: race three laps${this.timeBest(s)}  G: track day`; break;
            case 'roadcourse': hint = `E: race two laps${this.timeBest(s)}  G: track day`; break;
            default: hint = `E: ${s.name}`;
        }
        H(hint);
        if (g.input.consume('start')) this.start(s);
        else if ((s.kind === 'busker' || s.kind === 'speedway' || s.kind === 'roadcourse') && g.input.consume('act2')) this.start(s, true);
        return true;
    }
    timeBest(s) { const t = this.game.progress.races['m' + s.id]; return t ? ` (best ${fmt(t)})` : ''; }

    start(s, alt = false) {
        const g = this.game;
        if (this.act.current) return;
        switch (s.kind) {
            case 'surf': return this.surf(s);
            case 'parasail': return this.parasail(s);
            case 'volley': return this.meterGame(s, VOLLEY);
            case 'pickup': return this.meterGame(s, PICKUP);
            case 'sunbathe': return this.sunbathe(s);
            case 'lifeguard': return this.lifeguard(s);
            case 'food': return this.eat(s);
            case 'carwash': return this.carwash(s);
            case 'busker': return alt ? this.meterGame(s, BUSK) : this.tip(s);
            case 'pizza': return this.pizza(s);
            case 'poolclean': return this.pools(s);
            case 'valet': return this.valet(s);
            case 'mxpark': return this.freeRide(s);
            case 'motocross': case 'speedway': case 'roadcourse': return alt ? this.trackDay(s) : this.trackRace(s);
            case 'mudpit': return this.trackRace(s);
            default: g.ui.message(s.name, 2);
        }
    }
    begin(s, c, title) {
        const g = this.game, self = this;
        c.site = s; c.t = 0;
        c.kind = c.kind || 'side';
        const upd = c.update;
        c.update = (dt) => { c.t += dt; if (g.input.consume('cancel')) { self.end(c, 'You stopped'); return; } upd.call(c, dt); };
        const on = c.onEnd;
        c.onEnd = () => { if (on) try { on.call(c); } catch (e) { console.warn(e); } if (c.cleanup) try { c.cleanup(); } catch (e) { console.warn(e); } if (self.cur === c) self.cur = null; self.hold = null; if (self.game.skills) self.game.skills.hold = null; self.washing = null; };
        c.blips = c.blips || ((out) => { if (c.target) { const b = c.blip || (c.blip = { size: 6, edge: true, cat: 'objective', color: '#ffd23a', label: title, kind: title }); b.x = c.target.x; b.z = c.target.z; out.push(b); } });
        this.cur = c;
        this.act.current = c;
        this.act.setMarkersVisible(false);
        if (title) g.ui.big(title.toUpperCase(), 1.6);
        return c;
    }
    end(c, msg) {
        if (this.act.current === c) this.act.endActivity(msg);
        else if (msg) this.game.ui.message(msg, 3);
        if (this.cur === c) this.cur = null;
    }
    // the player stands where the activity says (the board, the harness): skills.js's wrapper of player.update asks
    holdPlayer(fn) { const S = this.game.skills; this.hold = fn; if (S) S.hold = fn; }
    putPlayer(x, y, z, yaw) {
        const P = this.game.player;
        P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.speed = 0; P.swimming = false; P.onGround = true; P.yaw = yaw;
        if (P.updateMesh) P.updateMesh(0);
    }
    record(s, score, higher = true) { return this.map.record(s, score, higher); }
    // the sea's surface as drawn: its level and the waves on it (as the boats float: world/water.js)
    sea(x, z) { const W = this.world, amp = W.water && W.water.uniforms && W.water.uniforms.uAmp ? W.water.uniforms.uAmp.value : 1; return W.waterLevelAt(x, z) + waveHeight(x, z, W.time || 0, amp); }
    pay(n, why) { return this.map.pay(n, why || 'side'); }

    // ------------------------------------------------------------------ surfing
    surf(s) {
        const g = this.game, W = this.world, self = this;
        const wx = s.wx, wz = s.wz, ax = -wz, az = wx;
        const wave = { d: 120, sp: 6.5 };
        const c = this.begin(s, { wave, score: 0, waves: 0, phase: 'wait', along: 0, carve: 0, cool: 0, trick: '', ride: 0, bob: 0, update(dt) {
            // the wave comes in; the board waits 60 m out, the rider catches it with E
            wave.d -= wave.sp * dt * (this.phase === 'ride' ? 1.25 : 1);
            const boardD = this.phase === 'ride' ? wave.d + 2 : 60;
            if (this.phase === 'wait') {
                this.along += (g.input.state.moveX || 0) * 4 * dt;
                const gap = wave.d - boardD;
                if (Math.abs(gap) < 6 && g.input.consume('start')) { this.phase = 'ride'; this.ride = 0; g.ui.big('UP!', 0.8); }
                else if (gap < -7) { this.waves++; this.trick = 'Missed that one'; wave.d = 120; }
                else if (gap > 6) g.input.consume('start');
            } else {
                this.ride += dt;
                const mx = g.input.state.moveX || 0;
                this.carve += (mx * 9 - this.carve) * Math.min(1, dt * 3);
                this.along += this.carve * dt;
                this.score += dt * (8 + Math.abs(this.carve) * 2);
                this.cool -= dt;
                if ((g.input.consume('space') || g.input.consume('start')) && this.cool <= 0) {
                    const n = TRICKS[(this.waves * 3 + Math.floor(this.ride * 7)) % TRICKS.length], pts = 80 + Math.round(Math.abs(this.carve) * 15) + (n === 'aerial' ? 90 : 0);
                    this.score += pts; this.cool = 1.4; this.trick = `${n} +${pts}`; g.ui.big(n.toUpperCase(), 0.9);
                }
                if (wave.d < 14) { this.waves++; this.phase = 'wait'; wave.d = 120; this.trick = 'Rode it in'; }
            }
            if (this.waves >= 3 || this.t > 150) { self.surfDone(this); return; }
            // the board and the wave where they are
            const bx = s.x + wx * boardD + ax * this.along, bz = s.z + wz * boardD + az * this.along;
            const wl = self.sea(bx, bz), lift = this.phase === 'ride' ? 1.3 : 0.15;
            const yaw = this.phase === 'ride' ? Math.atan2(-wx, -wz) + clamp(this.carve * 0.09, -1.1, 1.1) : Math.atan2(-wx, -wz);
            this.board = { x: bx, y: wl + lift, z: bz, yaw };
            const cx = s.x + wx * wave.d + ax * this.along, cz = s.z + wz * wave.d + az * this.along;
            self.scene.moving.push(['crest', cx, self.sea(cx, cz) - 0.5, cz, Math.atan2(-wx, -wz), 0xffffff, 1]);
            self.scene.moving.push(['board', bx, wl + lift - 0.02, bz, yaw, 0xffc837, 1, 0, this.phase === 'ride' ? -this.carve * 0.03 : 0]);
            const gap = Math.round(wave.d - boardD);
            g.ui.mission(`Surfing: wave ${Math.min(3, this.waves + 1)} of 3<br><span style="font-size:28px">${Math.round(this.score)} points</span><br><span style="font-size:14px">${this.phase === 'wait' ? (Math.abs(gap) < 6 ? '<b>E: catch it now!</b>' : `the wave is ${gap} m away &middot; A, D: move along`) : 'A, D: carve &middot; Space: a trick'} &middot; ${this.trick} &middot; X stops</span>`);
        } }, 'Surfing');
        c.board = { x: s.x + wx * 60, y: W.waterLevelAt(s.x, s.z), z: s.z + wz * 60, yaw: Math.atan2(-wx, -wz) };
        this.holdPlayer(() => { const b = c.board; if (b) self.putPlayer(b.x, b.y + 0.08, b.z, b.yaw); return true; });
        c.cleanup = () => { self.hold = null; if (g.skills) g.skills.hold = null; const P = g.player; P.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, s.yaw || 0); };
    }
    surfDone(c) {
        const s = c.site, sc = Math.round(c.score), rec = this.record(s, sc);
        const pay = this.pay(rate('reward', sc / 8), 'surf');
        this.skill('stamina', 0.02); this.skill('lung', 0.01);
        this.end(c, `Surfing: ${sc} points${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`);
    }

    // ------------------------------------------------------------------ parasailing
    parasail(s) {
        const g = this.game, W = this.world, self = this;
        if (g.money < COST.parasail) { g.ui.message(`Parasailing is ${money(COST.parasail)}`, 2); return; }
        g.money -= COST.parasail;
        const wx = s.wx, wz = s.wz, cx = s.x + wx * 280, cz = s.z + wz * 280, R = 170;
        const a0 = Math.atan2(s.z - cz, s.x - cx);
        const c = this.begin(s, { photos: 0, cool: 0, sway: 0, update(dt) {
            const T = this.t, a = a0 + T * 11 / R;
            const bx = cx + Math.cos(a) * R, bz = cz + Math.sin(a) * R, fx = -Math.sin(a), fz = Math.cos(a);
            const up = clamp(T / 7, 0, 1) * clamp((62 - T) / 8, 0, 1);
            this.sway += ((g.input.state.moveX || 0) * 8 - this.sway) * Math.min(1, dt * 2);
            const hx = bx - fx * 48 + fz * this.sway, hz = bz - fz * 48 - fx * this.sway;
            const px = s.x + (hx - s.x) * clamp(T / 7, 0, 1), pz = s.z + (hz - s.z) * clamp(T / 7, 0, 1);
            const land = T > 54 ? clamp((T - 54) / 8, 0, 1) : 0;
            const X = px + (s.x - px) * land, Z = pz + (s.z - pz) * land;
            const y = Math.max(W.groundAt(X, Z), self.sea(X, Z)) + 0.3 + 36 * up;
            this.hp = { x: X, y, z: Z, yaw: Math.atan2(fx, fz) };
            self.scene.moving.push(['boat', bx, self.sea(bx, bz) - 0.2, bz, Math.atan2(fx, fz), 0xff5a3a]);
            self.scene.moving.push(['chute', X, y + 1.9, Z, Math.atan2(fx, fz), 0xffffff, 1, 0, -this.sway * 0.02]);
            this.cool -= dt;
            if (g.input.consume('start') && this.cool <= 0 && up > 0.6 && this.photos < 6) { this.photos++; this.cool = 3; g.ui.big('PHOTO', 0.6); if (g.audio && g.audio.beep) g.audio.beep(2); }
            g.ui.mission(`Parasailing<br><span style="font-size:24px">${this.photos} of 6 photos</span><br><span style="font-size:14px">${up > 0.6 ? 'E: take a photo of the view' : T < 10 ? 'up you go...' : 'coming down to the beach'} &middot; A, D: swing &middot; ${Math.max(0, Math.ceil(62 - T))} s</span>`);
            if (T >= 62) self.sailDone(this);
        } }, 'Parasailing');
        c.hp = { x: s.x, y: s.y, z: s.z, yaw: 0 };
        this.holdPlayer(() => { const h = c.hp; self.putPlayer(h.x, h.y, h.z, h.yaw); return true; });
        c.cleanup = () => { self.hold = null; if (g.skills) g.skills.hold = null; g.player.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, s.yaw || 0); };
    }
    sailDone(c) {
        const s = c.site, rec = this.record(s, c.photos), pay = this.pay(c.photos * usd('reward', 15), 'parasail');
        this.end(c, `A ride over the bay: ${c.photos} photos${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`);
    }

    // ------------------------------------------------------------------ meter games (volleyball, pick-up, busking, pools)
    // A bar runs up and down; E stops it; where it stops against the green part counts.
    meterGame(s, cfg, ctx = {}) {
        const g = this.game, self = this;
        if (cfg.cost) { if (g.money < cfg.cost) { g.ui.message(`That costs $${cfg.cost}`, 2); return null; } g.money -= cfg.cost; }
        if (cfg.once && s.lastBusk && g.playTime - s.lastBusk < 60) { g.ui.message('The crowd has heard you already: come back in a while', 2.5); return null; }
        const c = this.begin(s, { ...ctx, n: 0, m: 0, mt: Math.random() * 2, me: 0, them: 0, last: '', cfg, update(dt) {
            const P = g.player.pos;
            if (!cfg.roam && Math.hypot(P.x - s.x, P.z - s.z) > 9) { self.end(this, 'You walked off'); return; }
            this.mt += dt;
            const sp = cfg.speed + (cfg.faster || 0) * this.n;
            const m = 0.5 - 0.5 * Math.cos(this.mt * sp), [lo, hi] = cfg.zone(this);
            let bar = '';
            for (let k = 0; k < 24; k++) { const x = (k + 0.5) / 24; bar += Math.abs(x - m) < 0.5 / 24 ? '<b style="color:#fff">|</b>' : x >= lo && x <= hi ? '<span style="color:#7dff9a">=</span>' : '<span style="color:#557">-</span>'; }
            g.ui.mission(`${cfg.title}<br><span style="font-family:monospace;font-size:20px">[${bar}]</span><br><span style="font-size:14px">${this.last} &middot; ${cfg.count(this)} &middot; E: now &middot; X stops</span>`);
            if (g.input.consume('start')) {
                const inZone = m >= lo && m <= hi, close = 1 - Math.min(1, Math.abs(m - (lo + hi) / 2) / Math.max(0.05, (hi - lo) / 2 + 0.25));
                this.last = cfg.hit(this, inZone, close);
                this.n++; this.mt = Math.random() * 2;
                if (cfg.over(this)) { const r = cfg.end(this, self); if (r) self.end(this, r); }
            }
        } }, cfg.title);
        return c;
    }

    sunbathe(s) {
        const g = this.game;
        g.ui.fade(true);
        g.hour = (g.hour + 2) % 24;
        const hp = this.health(30);
        this.record(s, (this.best(s) || 0) + 1);
        setTimeout(() => { g.ui.fade(false); g.ui.message(`Two lazy hours in the sun. Health ${Math.round(hp)}.`, 3.5); }, 900);
    }
    eat(s) {
        const g = this.game, cost = s.cart ? COST.cart : COST.food;
        if (g.money < cost) { g.ui.message(`$${cost}, please`, 2); return; }
        g.money -= cost; if (g.audio) g.audio.cash();
        const hp = this.health(s.cart ? 35 : 55);
        this.record(s, (this.best(s) || 0) + 1);
        const what = s.cart ? ['a hot dog with everything', 'a cafecito and a pastry', 'a coconut, cold', 'a hot dog and a soda'] : ['three tacos', 'a brisket sandwich', 'a frita and fries', 'arepas', 'a gyro'];
        g.ui.message(`${s.name}: ${what[(s.id + Math.floor(g.hour)) % what.length]}. Health ${Math.round(hp)}.`, 3);
    }
    tip(s) {
        const g = this.game;
        if (g.money < COST.tip) { g.ui.message('No change on you', 2); return; }
        g.money -= COST.tip;
        this.record(s, (this.best(s) || 0) + 1);
        this.data.respect += 0.2;
        const b = this.buskers.get(s.id);
        if (b) b.bow = 2.5;
        g.ui.message(['"Thank you kindly!"', '"Much obliged, friend."', '"That one is for you."'][s.id % 3] + `  -${money(COST.tip)}`, 2.5);
    }

    // ------------------------------------------------------------------ the lifeguard shift
    lifeguard(s) {
        const g = this.game, W = this.world, self = this;
        const wx = s.wx, wz = s.wz, ax = -wz, az = wx;
        const spot = (k) => { for (let i = 0; i < 12; i++) { const d = 55 + ((k * 37 + i * 13) % 45), a = ((k * 53 + i * 29) % 80) - 40, x = s.x + wx * d + ax * a, z = s.z + wz * d + az * a; if (W.waterLevelAt(x, z) > W.groundAt(x, z, 1e9) + 1.5) return { x, z }; } return { x: s.x + wx * 60, z: s.z + wz * 60 }; };
        const c = this.begin(s, { k: 0, saved: 0, stage: 'out', left: 75, sw: spot(0), actor: null, update(dt) {
            const P = g.player.pos, sw = this.sw;
            this.left -= dt;
            if (this.stage === 'out') {
                this.target = sw;
                if (Math.hypot(P.x - sw.x, P.z - sw.z) < 3.2) { this.stage = 'back'; g.ui.big('GOT THEM', 0.9); }
            } else {
                // the swimmer comes along behind
                const dx = P.x - sw.x, dz = P.z - sw.z, d = Math.hypot(dx, dz);
                if (d > 1.4) { sw.x += dx / d * (d - 1.4); sw.z += dz / d * (d - 1.4); }
                this.target = { x: s.x, z: s.z };
                const dry = !g.player.swimming && W.groundAt(P.x, P.z, 1e9) > W.waterLevelAt(P.x, P.z) - 0.2;
                if (dry && Math.hypot(P.x - s.x, P.z - s.z) < 60) {
                    this.saved++; const pay = self.pay(rate('job', 90 + Math.max(0, this.left)), 'lifeguard');
                    g.ui.big('SAVED', 1.2); g.ui.message(`Brought back safe  +$${pay}`, 2.5);
                    self.skill('stamina', 0.012); self.skill('lung', 0.01);
                    this.next();
                }
            }
            if (this.left <= 0 && this.stage !== 'done') { g.ui.message('Too slow: the other lifeguard got there first', 2.5); this.next(); }
            if (this.k >= 3) { self.lifeDone(this); return; }
            const y = self.sea(sw.x, sw.z);
            self.scene.moving.push(['buoy', sw.x, y - 0.1, sw.z, this.t, 0xff3a2a]);
            if (this.actor) { const f = this.actor.fig; f.pos.set(sw.x, y - 1.25, sw.z); f.yaw = Math.atan2(s.x - sw.x, s.z - sw.z); }
            g.ui.mission(`Lifeguard shift: call ${this.k + 1} of 3<br><span style="font-size:24px">${Math.max(0, Math.ceil(this.left))} s</span><br><span style="font-size:14px">${this.stage === 'out' ? 'A swimmer in trouble: swim out to them' : 'Bring them back to the beach'} &middot; ${this.saved} saved &middot; X stops</span>`);
        }, next() { this.k++; this.stage = 'out'; this.left = 75; this.sw = spot(this.k); } }, 'Lifeguard');
        if (g.people && g.people.actor) {
            const a = c.actor = g.people.actor({ shirt: 0xff8a3a, pants: 0x1a3a6a, sleeves: 0, shorts: true });
            a.update = (dt, act) => act.anim.play('swim', {}, 0.3);
        }
        c.cleanup = () => { if (c.actor) { g.people.release(c.actor); c.actor = null; } };
    }
    lifeDone(c) {
        const rec = this.record(c.site, c.saved);
        this.end(c, `Shift over: ${c.saved} of 3 swimmers brought back${rec ? '  (your best here)' : ''}`);
    }

    // ------------------------------------------------------------------ the car wash
    carwash(s) {
        const g = this.game, v = g.vehicle, self = this;
        if (g.money < COST.carwash) { g.ui.message(`A wash is ${money(COST.carwash)}`, 2); return; }
        g.money -= COST.carwash; if (g.audio) g.audio.cash();
        v.place(s.x, this.world.groundAt(s.x, s.z), s.z, s.yaw || 0); v.vel.set(0, 0, 0);
        this.washing = s;
        this.begin(s, { car: v, update(dt) {
            const cv = this.car;
            if (cv.controls) { cv.controls.throttle = 0; cv.controls.brake = 1; }
            if (cv.vel) cv.vel.set(0, 0, 0);
            const k = clamp(this.t / 6, 0, 1);
            if (cv.dirt !== undefined) cv.dirt = Math.min(cv.dirt, (1 - k) * (this.d0 ?? (this.d0 = cv.dirt)));
            if (cv.dust !== undefined) cv.dust = Math.min(cv.dust, (1 - k) * (this.u0 ?? (this.u0 = cv.dust)));
            g.ui.mission(`${s.name}<br><span style="font-size:22px">${k < 0.35 ? 'Soap' : k < 0.75 ? 'Brushes' : 'Rinse and dry'}</span><br><span style="font-size:14px">${Math.round(k * 100)} %</span>`);
            if (this.t >= 6) {
                if (cv.dirt !== undefined) cv.dirt = 0; if (cv.dust !== undefined) cv.dust = 0;
                self.record(s, (self.best(s) || 0) + 1);
                self.end(this, `The ${cv.name} is clean`);
            }
        } }, 'Car wash');
    }

    // ------------------------------------------------------------------ fishing (every fishing spot)
    fish(s) {
        const g = this.game, self = this, list = FISH[s.water] || FISH.sea;
        const c = this.begin(s, { kind: 'meter', stage: 'cast', mt: 0, cast: 0, wait: 0, early: 0, tension: 0.3, line: 0, pull: 0, msg: 'E: cast (when the bar is high)', update(dt) {
            const P = g.player.pos;
            if (Math.hypot(P.x - s.x, P.z - s.z) > 9 || g.mode !== 'foot') { self.fishDone(this, null, 'You walked off'); return; }
            const E = g.input.consume('start');
            if (this.stage === 'cast') {
                this.mt += dt; const m = 0.5 - 0.5 * Math.cos(this.mt * 2.6);
                this.msg = `power ${'|'.repeat(Math.round(m * 20))}`;
                if (E) { this.cast = m; this.line = 8 + m * 32; this.stage = 'wait'; this.wait = 1.5 + Math.random() * 3; this.msg = `cast ${Math.round(this.line)} m: wait for a bite...`; }
            } else if (this.stage === 'wait') {
                this.wait -= dt;
                if (E) { this.early++; this.msg = this.early >= 3 ? 'You scared them off' : 'Too soon: the float has not gone under'; this.wait = 1.5 + Math.random() * 2.5; if (this.early >= 3) { self.fishDone(this, null, 'Nothing biting: too much splashing'); return; } }
                if (this.wait <= 0) { this.stage = 'strike'; this.wait = 0.9; this.msg = '<b>A BITE! E now!</b>'; if (g.audio && g.audio.beep) g.audio.beep(1); }
            } else if (this.stage === 'strike') {
                this.wait -= dt;
                if (E) { this.stage = 'reel'; this.f = list[Math.floor(Math.random() * list.length)]; this.kg = this.f[1] + (this.f[2] - this.f[1]) * Math.random() * (0.4 + this.cast * 0.6); this.msg = 'Hooked! Tap E to reel; ease off when the line is tight'; }
                else if (this.wait <= 0) { this.stage = 'wait'; this.wait = 2 + Math.random() * 3; this.msg = 'Missed the strike. Wait again...'; }
            } else {
                // reeling: each tap brings the line in and pulls it tighter; the fish pulls back
                this.pull -= dt; if (this.pull <= 0) { this.pull = 0.6 + Math.random() * 1.2; this.surge = (0.05 + this.kg / 80) * (0.5 + Math.random()); }
                this.tension += (this.surge || 0) * dt * 2 - 0.32 * dt;
                if (E) { this.line -= 2.2; this.tension += 0.16; }
                this.tension = Math.max(0, this.tension);
                if (this.tension > 1) { self.fishDone(this, null, `The line snapped: ${this.f[0]} got away`); return; }
                if (this.line <= 0) { self.fishDone(this, this.kg, null); return; }
                this.msg = `line ${Math.max(0, Math.round(this.line))} m &middot; tension <span style="color:${this.tension > 0.75 ? '#ff5a5a' : '#7dff9a'}">${'|'.repeat(Math.round(this.tension * 20))}</span>`;
            }
            if (this.t > 120) { self.fishDone(this, null, 'The light is going: time to pack up'); return; }
            g.ui.mission(`Fishing (${s.water || 'sea'})<br><span style="font-size:15px">${this.msg}</span><br><span style="font-size:13px">X stops</span>`);
        } }, 'Fishing');
        return c;
    }
    fishDone(c, kg, why) {
        const s = c.site;
        if (kg) {
            kg = Math.round(kg * 10) / 10;
            const rec = this.record(s, kg), pay = this.pay(rate('reward', kg * 25), 'fish');
            this.end(c, `You caught ${c.f[0]}, ${kg} kg  +$${pay}${rec ? '  (your best here)' : ''}`);
        } else { this.record(s); this.end(c, why); }
    }

    // ------------------------------------------------------------------ car meets
    carMeet(s) {
        const g = this.game, before = this.best(s);
        const pts0 = g.money;
        this.map.carMeet(s);
        if (g.money > pts0) {
            const pts = this.best(s) !== before ? this.best(s) : Math.round((g.money - pts0) / rate('reward', 8));
            const stars = Math.max(1, Math.min(5, Math.round((pts || 20) / 20)));
            this.data.respect += stars * (NIGHT(g.hour) ? 2 : 1);
            this.skill('driving', 0.004);
            if (NIGHT(g.hour)) g.ui.toast(`Respect ${Math.round(this.data.respect)}. G: challenge someone to a drag race (${money(DRAG)})`, { kind: 'info', icon: 'car', secs: 5 });
        }
    }
    meetIdle(s) {
        const g = this.game;
        if (!NIGHT(g.hour) || this.act.current) return false;
        if (g.vehicle && (g.vehicle.type === 'car' || g.vehicle.type === 'bike') && this.dragLine(s) && g.input.consume('act2')) { this.drag(s); return true; }
        return false;
    }
    // the straight road from the meet: 400 m of it, along the road the meet is on
    dragLine(s) {
        if (s.dragLine === undefined) s.dragLine = this.findDragLine(s, 1) || this.findDragLine(s, -1) || this.openLine(s, 1) || this.openLine(s, -1);
        return s.dragLine;
    }
    findDragLine(s, dir) {
        const plan = this.world.plan, nodes = plan.nodes, edges = plan.edges, e0 = edges[s.edge];
        if (!e0) return null;
        let cur = dir > 0 ? e0.b : e0.a, from = dir > 0 ? e0.a : e0.b, pts = [{ x: s.x, z: s.z }], len = 0;
        let ux = Math.sin(s.yaw || 0) * dir, uz = Math.cos(s.yaw || 0) * dir;
        for (let k = 0; k < 30 && len < 420; k++) {
            const n = nodes[cur], p = pts[pts.length - 1], d = Math.hypot(n.x - p.x, n.z - p.z);
            pts.push({ x: n.x, z: n.z }); len += d;
            let best = -1, bd = 0.8;
            for (const ei of n.edges) { const f = edges[ei], o = f.a === cur ? f.b : f.a; if (o === from) continue; const O = nodes[o], l = Math.hypot(O.x - n.x, O.z - n.z) || 1, dot = ((O.x - n.x) * ux + (O.z - n.z) * uz) / l; if (dot > bd) { bd = dot; best = o; } }
            if (best < 0) break;
            const O = nodes[best], l = Math.hypot(O.x - n.x, O.z - n.z) || 1; ux = (O.x - n.x) / l; uz = (O.z - n.z) / l;
            from = cur; cur = best;
        }
        return len >= 220 ? { pts, len: Math.min(400, len) } : null;
    }
    // no long road: straight on from the meet along its road's line, where the ground is open and even
    openLine(s, dir) {
        const fx = Math.sin(s.yaw || 0) * dir, fz = Math.cos(s.yaw || 0) * dir, W = this.world, y0 = W.groundAt(s.x, s.z);
        for (let d = 20; d <= 320; d += 20) { const x = s.x + fx * d, z = s.z + fz * d; if (Math.abs(W.groundAt(x, z) - y0) > 6 || !W.onLand(x, z) || W.colliders.query(x, z, 3).some((c) => c.y1 > y0 + 0.5 && c.y0 < y0 + 2)) return null; }
        return { pts: [{ x: s.x, z: s.z }, { x: s.x + fx * 320, z: s.z + fz * 320 }], len: 300 };
    }
    drag(s) {
        const g = this.game, W = this.world, v = g.vehicle, self = this;
        if (g.money < DRAG) { g.ui.message(`The stake is ${money(DRAG)}`, 2); return; }
        const L = this.dragLine(s);
        if (!L) { g.ui.message('No straight road here for a drag race', 2.5); return; }
        const at = (d, side) => {
            let acc = 0;
            for (let i = 1; i < L.pts.length; i++) { const a = L.pts[i - 1], b = L.pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (acc + l >= d || i === L.pts.length - 1) { const t = clamp((d - acc) / (l || 1), 0, 1), ux = (b.x - a.x) / (l || 1), uz = (b.z - a.z) / (l || 1); return { x: a.x + (b.x - a.x) * t - uz * side, z: a.z + (b.z - a.z) * t + ux * side, yaw: Math.atan2(ux, uz) }; } acc += l; }
            return { x: s.x, z: s.z, yaw: 0 };
        };
        const kind = MEET_CARS[(s.id + Math.floor(g.playTime)) % MEET_CARS.length];
        const rival = g.spawnCar(kind, s.x, s.z, 0, { paint: [0xffd23a, 0x1a1a1a, 0xc8102e, 0x00abeb][s.id % 4], finish: 'metallic' });
        rival.mission = true; rival.awake = false;
        g.money -= DRAG;
        const p0 = at(5, 1.8), r0 = at(5, -1.8);
        v.place(p0.x, W.groundAt(p0.x, p0.z), p0.z, p0.yaw); v.vel.set(0, 0, 0);
        const skill = 0.9 + Math.min(0.15, this.data.respect / 400);
        const fin = at(L.len, 0);
        this.begin(s, { rival, d: 5, sp: 0, time: -3, update(dt) {
            const prev = this.time; this.time += dt;
            if (!g.vehicle) { self.end(this, 'Drag race abandoned'); return; }
            if (this.time < 0) {
                g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1;
                if (Math.ceil(prev) !== Math.ceil(this.time)) g.ui.big(String(Math.ceil(-this.time) || 'GO!'), 0.9);
            } else {
                if (prev < 0) g.ui.big('GO!', 0.8);
                this.sp = Math.min(62 * skill, this.sp + 7.2 * skill * (1 - this.sp / (64 * skill)) * dt);
                this.d += this.sp * dt;
            }
            const r = at(Math.min(L.len + 30, this.d), -1.8);
            rival.place(r.x, W.groundAt(r.x, r.z), r.z, r.yaw);
            const cm = self.act.checkpointMesh; cm.visible = true; cm.position.set(fin.x, W.groundAt(fin.x, fin.z), fin.z); cm.rotation.y = fin.yaw;
            this.target = fin;
            const p = g.vehicle.group.position, mine = Math.hypot(p.x - fin.x, p.z - fin.z) < 10, theirs = this.d >= L.len;
            g.ui.mission(`Drag race<br><span style="font-size:28px">${fmt(Math.max(0, this.time))}</span><br><span style="font-size:14px">${Math.round(L.len)} m &middot; ${money(DRAG)} a side &middot; X gives up</span>`);
            if (mine || theirs) {
                const won = mine && !(theirs && this.dWas >= L.len);
                if (won) { self.pay(DRAG * 2, 'drag'); self.data.respect += 3; self.skill('driving', 0.01); self.record(s, Math.round(this.time * 100) / 100, false); }
                else self.data.respect = Math.max(0, self.data.respect - 1);
                self.end(this, won ? `You won the drag race in ${fmt(this.time)}  +${money(DRAG * 2)}` : `They beat you to the line. -${money(DRAG)}`);
            }
            this.dWas = this.d;
        }, onEnd() { g.removeVehicle(rival); } }, 'Drag race');
    }

    // ------------------------------------------------------------------ busking
    // (meterGame with BUSK)

    // ------------------------------------------------------------------ odd jobs
    // A run of drop-offs: each a kerb some way off; arrive and stop. (pizza)
    pizza(s) {
        const g = this.game, self = this;
        const drops = [];
        let from = { x: s.x, z: s.z };
        for (let k = 0; k < 4; k++) { const sp = this.map.callSpot(from, 220, 650); if (sp) { drops.push(sp); from = sp; } }
        if (drops.length < 2) { g.ui.message('No orders right now', 2); return; }
        this.begin(s, { k: 0, done: 0, left: 75 + drops.length * 45, earned: 0, update(dt) {
            const v = g.vehicle, d = drops[this.k];
            this.left -= dt;
            if (!v) { self.end(this, `Shift over: ${this.done} pizzas delivered`); self.record(s, this.done); return; }
            this.target = d;
            const p = v.group.position;
            if (Math.hypot(p.x - d.x, p.z - d.z) < 8 && v.speed < 4) {
                const tip = Math.max(0, Math.round(rate('job', this.left / 6)));
                this.earned += self.pay(usd('job', 20) + tip, 'pizza'); this.done++; this.k++;
                g.ui.message(`Pizza delivered${tip ? `, a $${tip} tip` : ''}`, 2);
                self.skill('driving', 0.006);
            }
            if (this.k >= drops.length || this.left <= 0) { const rec = self.record(s, this.done); self.end(this, `${this.left <= 0 ? 'Out of time. ' : ''}${this.done} of ${drops.length} pizzas delivered  $${this.earned}${rec ? '  (your best here)' : ''}`); return; }
            g.ui.mission(`${s.name}: pizza ${this.k + 1} of ${drops.length}<br><span style="font-size:26px">${fmt(Math.max(0, this.left))}</span><br><span style="font-size:14px">${Math.round(Math.hypot(p.x - d.x, p.z - d.z))} m to the door &middot; stop there &middot; X stops</span>`);
        } }, 'Pizza delivery');
    }
    // pool cleaning: three houses, drive to each, walk to the pool, skim it (a meter game)
    pools(s) {
        const g = this.game, self = this;
        const stops = [];
        let from = { x: s.x, z: s.z };
        for (let k = 0; k < 3; k++) { const sp = this.map.callSpot(from, 250, 650); if (sp) { const fx = Math.sin(sp.yaw), fz = Math.cos(sp.yaw); stops.push({ x: sp.x + fz * 9, z: sp.z - fx * 9, yaw: sp.yaw }); from = sp; } }
        if (!stops.length) { g.ui.message('No pools on the list today', 2); return; }
        const c = this.begin(s, { k: 0, done: 0, skim: 0, miss: 0, mt: 0, update(dt) {
            const st = stops[this.k], P = g.playerPos();
            this.target = st;
            const W = self.world;
            self.scene.moving.push(['pool', st.x, W.groundAt(st.x, st.z), st.z, st.yaw, 0xffffff]);
            const d = Math.hypot(P.x - st.x, P.z - st.z);
            let line = `${Math.round(d)} m to the pool`;
            if (d < 5 && g.mode === 'foot') {
                this.mt += dt; const m = 0.5 - 0.5 * Math.cos(this.mt * 3.1), lo = 0.55, hi = 0.78;
                let bar = ''; for (let k = 0; k < 20; k++) { const x = (k + 0.5) / 20; bar += Math.abs(x - m) < 0.5 / 20 ? '|' : x >= lo && x <= hi ? '=' : '-'; }
                line = `skim the leaves: <span style="font-family:monospace">[${bar}]</span> ${this.skim} of 4 &middot; E: now`;
                if (g.input.consume('start')) { if (m >= lo && m <= hi) this.skim++; else this.miss++; this.mt = Math.random() * 2; }
                if (this.skim >= 4 || this.miss >= 4) {
                    const clean = this.skim >= 4;
                    if (clean) { this.done++; const pay = self.pay(usd('job', 70), 'pool'); g.ui.message(`Pool clean  +$${pay}`, 2); } else g.ui.message('A sloppy job: no pay for that one', 2);
                    this.k++; this.skim = 0; this.miss = 0;
                }
            }
            if (this.k >= stops.length) { const rec = self.record(s, this.done); self.end(this, `Round done: ${this.done} of ${stops.length} pools clean${rec ? '  (your best here)' : ''}`); return; }
            g.ui.mission(`${s.name}: pool ${this.k + 1} of ${stops.length}<br><span style="font-size:14px">${line} &middot; X stops</span>`);
        } }, 'Pool cleaning');
        return c;
    }
    // valet parking: a guest's car at the stand, a bay in the car park, back for the next
    valet(s) {
        const g = this.game, W = this.world, self = this;
        const fx = Math.sin(s.yaw || 0), fz = Math.cos(s.yaw || 0);
        const c = this.begin(s, { k: 0, parked: 0, earned: 0, stage: 'fetch', left: 60, car: null, bay: null, update(dt) {
            this.left -= dt;
            const P = g.playerPos();
            if (this.stage === 'fetch') {
                if (!this.car) {
                    const kind = VALET_CARS[(s.id + this.k) % VALET_CARS.length], x = s.x - fz * 3.5, z = s.z + fx * 3.5;
                    this.car = g.spawnCar(kind, x, z, s.yaw || 0, { paint: [0x111111, 0xf2f2f2, 0x6a6f76, 0x2a1a4a][this.k % 4], finish: 'metallic' });
                    this.car.mission = true; this.car.owned = false; this.car.rental = true; this.dmg0 = this.car.damage || 0;
                }
                this.target = this.car.group.position;
                if (g.vehicle === this.car) { this.stage = 'park'; this.bay = self.map.callSpot(s, 90, 220) || { x: s.x + fx * 120, z: s.z + fz * 120 }; this.left = 60; }
                if (this.left <= 0) { self.end(this, `The guest got tired of waiting. ${this.parked} cars parked`); return; }
                g.ui.mission(`Valet: guest ${this.k + 1} of 3<br><span style="font-size:24px">${Math.max(0, Math.ceil(this.left))} s</span><br><span style="font-size:14px">F: take the guest's ${this.car.name} &middot; X stops</span>`);
            } else if (this.stage === 'park') {
                const b = this.bay, v = this.car;
                this.target = b;
                self.scene.moving.push(['cone', b.x - 2, W.groundAt(b.x - 2, b.z), b.z, 0, 0xff6a10], ['cone', b.x + 2, W.groundAt(b.x + 2, b.z), b.z, 0, 0xff6a10]);
                const p = v.group.position, d = Math.hypot(p.x - b.x, p.z - b.z);
                if (d < 5 && v.speed < 1) {
                    const dmg = Math.max(0, (v.damage || 0) - this.dmg0), tip = Math.max(0, Math.round(rate('job', 30 - dmg * 60 + this.left / 4)));
                    this.earned += self.pay(usd('job', 20) + tip, 'valet'); this.parked++;
                    g.ui.message(`Parked${tip ? `: a $${tip} tip` : dmg > 0.2 ? ': no tip, and a look at the dent' : ''}`, 2.5);
                    if (g.vehicle === v) g.exitVehicle();
                    this.left_car = v; this.car = null; this.stage = 'back'; this.left = 60; this.k++;
                }
                if (this.left <= 0) { self.end(this, 'Too long: the manager parked it himself'); return; }
                g.ui.mission(`Valet: park the ${v.name}<br><span style="font-size:24px">${Math.max(0, Math.ceil(this.left))} s</span><br><span style="font-size:14px">${Math.round(d)} m to the bay &middot; stop in it &middot; X stops</span>`);
            } else {
                this.target = s;
                if (this.left_car && g.mode === 'foot' && Math.hypot(P.x - this.left_car.group.position.x, P.z - this.left_car.group.position.z) > 25) { g.removeVehicle(this.left_car); this.left_car = null; }
                if (this.k >= 3) { const rec = self.record(s, this.parked); self.end(this, `Shift over: ${this.parked} cars parked, $${this.earned}${rec ? '  (your best here)' : ''}`); return; }
                if (Math.hypot(P.x - s.x, P.z - s.z) < 6) { this.stage = 'fetch'; this.left = 45; }
                if (this.left <= 0) { self.end(this, `Shift over: ${this.parked} cars parked`); return; }
                g.ui.mission(`Valet<br><span style="font-size:24px">${Math.max(0, Math.ceil(this.left))} s</span><br><span style="font-size:14px">Back to the stand for the next guest &middot; X stops</span>`);
            }
        }, onEnd() { if (this.car && g.vehicle !== this.car) g.removeVehicle(this.car); else if (this.car) this.car.mission = false; if (this.left_car && g.vehicle !== this.left_car) g.removeVehicle(this.left_car); } }, 'Valet parking');
        return c;
    }

    // ------------------------------------------------------------------ the off-road park and the raceway
    loopRace(s) {
        const loop = s.loop;
        if (!loop) return null;
        const W = this.world, laps = s.kind === 'speedway' ? 3 : 2, step = s.kind === 'speedway' ? 70 : 45;
        let cps = [], acc = 0;
        for (let i = 1; i < loop.length; i++) { acc += Math.hypot(loop[i].x - loop[i - 1].x, loop[i].z - loop[i - 1].z); if (acc >= step) { cps.push({ x: loop[i].x, z: loop[i].z, y: W.groundAt(loop[i].x, loop[i].z) }); acc = 0; } }
        const one = cps.slice();
        for (let l = 1; l < laps; l++) cps = cps.concat(one);
        cps.push({ x: loop[0].x, z: loop[0].z, y: W.groundAt(loop[0].x, loop[0].z) });
        let len = 0; for (let k = 1; k < cps.length; k++) len += Math.hypot(cps[k].x - cps[k - 1].x, cps[k].z - cps[k - 1].z);
        const speed = s.kind === 'speedway' ? 38 : s.kind === 'roadcourse' ? 26 : 15;
        const start = { x: loop[0].x, z: loop[0].z, y: W.groundAt(loop[0].x, loop[0].z), yaw: Math.atan2(loop[2].x - loop[0].x, loop[2].z - loop[0].z) };
        return { id: 'm' + s.id, name: s.name, start, checkpoints: cps, length: len, par: Math.round(len / speed), site: s, laps };
    }
    mudRace(s) {
        const m = s.mud, W = this.world, cps = [];
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, r = k % 2 ? m.r * 0.75 : m.r * 0.35; cps.push({ x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, y: W.groundAt(m.x, m.z) }); }
        cps.push({ x: m.x + m.r + 8, z: m.z, y: W.groundAt(m.x + m.r + 8, m.z) });
        const start = { x: m.x - m.r - 10, z: m.z, y: W.groundAt(m.x - m.r - 10, m.z), yaw: Math.PI / 2 };
        let len = 0, p = start; for (const c of cps) { len += Math.hypot(c.x - p.x, c.z - p.z); p = c; }
        return { id: 'm' + s.id, name: s.name, start, checkpoints: cps, length: len, par: Math.round(len / 5) + 6, site: s };
    }
    trackRace(s) {
        const g = this.game, v = g.vehicle, a = this.act;
        const race = s.kind === 'mudpit' ? this.mudRace(s) : this.loopRace(s);
        if (!race || !v) return;
        v.place(race.start.x, this.world.groundAt(race.start.x, race.start.z), race.start.z, race.start.yaw);
        if (v.vel) v.vel.set(0, 0, 0);
        a.current = { kind: 'race', race, idx: 0, time: -3, started: false, best: g.progress.races[race.id] };
        g.ui.big('3', 0.9); a.setMarkersVisible(false); if (g.audio) g.audio.beep(0);
        this.skill('driving', 0.004);
    }
    // a track day: free laps, the best lap kept (the start line and the half-way line)
    trackDay(s) {
        const g = this.game, W = this.world, self = this, loop = s.loop;
        if (!loop) return;
        const v = g.vehicle, st = loop[0], half = loop[Math.floor(loop.length / 2)];
        v.place(st.x, W.groundAt(st.x, st.z), st.z, Math.atan2(loop[2].x - st.x, loop[2].z - st.z));
        this.begin(s, { lap: 0, lapT: 0, best: null, half: false, laps: 0, update(dt) {
            const cv = g.vehicle;
            if (!cv) { self.end(this, 'Track day over'); return; }
            this.lapT += dt;
            const p = cv.group.position;
            if (!this.half && Math.hypot(p.x - half.x, p.z - half.z) < 14) this.half = true;
            if (this.half && Math.hypot(p.x - st.x, p.z - st.z) < 12) {
                this.half = false; this.laps++;
                if (!this.best || this.lapT < this.best) { this.best = this.lapT; g.ui.big(`BEST LAP ${fmt(this.lapT)}`, 1.5); }
                this.lapT = 0;
            }
            this.target = this.half ? st : half;
            g.ui.mission(`Track day: ${s.name}<br><span style="font-size:26px">${fmt(this.lapT)}</span><br><span style="font-size:14px">lap ${this.laps + 1} &middot; best ${this.best ? fmt(this.best) : '-'} &middot; X ends</span>`);
            if (this.laps >= 8 || this.t > 480) self.end(this, `Track day over: best lap ${this.best ? fmt(this.best) : 'none'}`);
        }, onEnd() { if (this.best) { const A = self.prog.acts, r = A[s.id] || (A[s.id] = { n: 0 }); if (r.lap === undefined || this.best < r.lap) r.lap = Math.round(this.best * 100) / 100; self.skill('driving', 0.01 * Math.min(4, this.laps)); } } }, 'Track day');
    }
    // free ride: two minutes over the jumps; each landed jump scores its time in the air and length
    freeRide(s) {
        const g = this.game, self = this;
        this.begin(s, { score: 0, jumps: 0, air: false, airT: 0, from: null, last: '', update(dt) {
            const v = g.vehicle;
            if (!v || v.type !== 'bike') { self.end(this, `Free ride over: ${this.score} points`); return; }
            const p = v.group.position, P = { x: p.x, z: p.z };
            const air = v.groundedCount === 0 && (v.airTime || 0) > 0.12;
            if (air && !this.air) { this.from = { x: p.x, z: p.z }; this.airT = 0; }
            if (air) this.airT += dt;
            if (!air && this.air && this.airT > 0.4) {
                const d = Math.hypot(P.x - this.from.x, P.z - this.from.z), pts = Math.round(this.airT * 120 + d * 3);
                this.score += pts; this.jumps++; this.last = `${this.airT.toFixed(1)} s, ${Math.round(d)} m: +${pts}`;
                self.skill('driving', 0.003);
            }
            this.air = air;
            if (Math.hypot(P.x - s.cx, P.z - s.cz) > 260) { self.end(this, 'You rode out of the park'); return; }
            const left = 120 - this.t;
            g.ui.mission(`${s.name}: free ride<br><span style="font-size:26px">${this.score} points</span><br><span style="font-size:14px">${this.jumps} jumps &middot; ${this.last || 'hit the jumps'} &middot; ${Math.max(0, Math.ceil(left))} s &middot; X stops</span>`);
            if (left <= 0) { const rec = self.record(s, this.score), pay = self.pay(rate('reward', this.score / 10), 'freeride'); this.scored = true; self.end(this, `Free ride: ${this.score} points from ${this.jumps} jumps${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`); }
        }, onEnd() { if (!this.scored) { this.scored = true; self.record(s, this.score); if (this.score) self.pay(rate('reward', this.score / 10), 'freeride'); } } }, 'Free ride');
    }

    // ------------------------------------------------------------------ the club's door and VIP room (venues.js asks)
    clubFree() { return this.fame() >= 40; }
    vip(s) {
        const g = this.game, famous = this.fame() >= 120, cost = famous ? 0 : COST.vip;
        if (g.money < cost) { g.ui.message(`The VIP room is ${money(cost)} (or be better known)`, 2.5); return; }
        g.money -= cost;
        g.ui.fade(true);
        g.hour = (g.hour + 2) % 24;
        this.health(100);
        this.data.vip++; this.data.respect += 2;
        if (g.venues) g.venues.drunk = Math.max(g.venues.drunk || 0, 60);
        const A = this.prog.acts, r = A[s.id] || (A[s.id] = { n: 0 }); r.v = (r.v || 0) + 1;
        setTimeout(() => { g.ui.fade(false); g.ui.message(`${famous ? 'On the house: ' : ''}two hours in the VIP room at ${s.name}, a booth, a bottle and the best view of the floor.`, 4.5); }, 900);
    }

    // ------------------------------------------------------------------ the frame
    update(dt) {
        const g = this.game, P = g.playerPos();
        this.nearT -= dt;
        if (this.nearT <= 0) {
            this.nearT = 0.25;
            this.near.length = 0;
            for (const s of this.sites) if (Math.abs(s.x - P.x) < PROP_R && Math.abs(s.z - P.z) < PROP_R) this.near.push(s);
            this.nearStatics = this.statics.filter((t) => Math.abs(t.x - P.x) < PROP_R && Math.abs(t.z - P.z) < PROP_R);
            this.scene.refresh(P, this.near, this.nearStatics);
            this.updateMeet(P);
            this.updateBuskers(P);
        }
        // the mud: slows what drives in it (trucks less), and leaves the car dirty
        const v = g.vehicle;
        if (v && v.type !== 'plane' && v.type !== 'heli' && v.type !== 'boat' && this.nearStatics) for (const t of this.nearStatics) {
            if (t.kind !== 'mud') continue;
            const p = v.group.position;
            if ((p.x - t.x) ** 2 + (p.z - t.z) ** 2 < t.s * t.s) {
                const k = v.type === 'car' && TRUCKS.has(v.kind) ? 0.35 : 1.1;
                if (v.vel) v.vel.multiplyScalar(Math.max(0, 1 - k * dt));
                if (v.speedF !== undefined) v.speedF *= Math.max(0, 1 - k * dt);
                if (v.dirt !== undefined) v.dirt = Math.min(1, v.dirt + 0.15 * dt);
            }
        }
        // the meet's drag challenge
        if (this.meet.site && !this.act.current) { const s = this.meet.site; if (Math.hypot(P.x - s.x, P.z - s.z) < 8) this.meetIdle(s); }
        this.scene.draw(this.near, g.world.sky && g.world.sky.night > 0.5);
    }
    // At night the meet nearest the player fills up: four cars with their bonnets open, people round them.
    updateMeet(P) {
        const g = this.game, M = this.meet, night = NIGHT(g.hour);
        let site = null;
        if (night) { let bd = 220; for (const s of this.map.near) if (s.kind === 'meet') { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; site = s; } } }
        if (site !== M.site) { this.clearMeet(); M.site = site; M.k = 0; }
        if (!site || M.cars.length >= 4) return;
        // one a quarter second, so no frame makes them all
        const k = M.cars.length, fx = Math.sin(site.yaw || 0), fz = Math.cos(site.yaw || 0);
        const a = -9 + k * 4.2, b = -12;
        const x = site.x + fz * a + fx * b, z = site.z - fx * a + fz * b;
        const kind = MEET_CARS[(site.id * 3 + k) % MEET_CARS.length];
        const car = g.spawnCar(kind, x, z, (site.yaw || 0) + Math.PI, { paint: [0xff2a6a, 0x2ad8ff, 0xffd23a, 0x7a2aff, 0x1a1a1a, 0xf2f2f2][(site.id + k) % 6], finish: k % 2 ? 'pearl' : 'metallic' });
        car.mission = true; car.awake = false; car.meet = true;
        setPartOpen(car, 'bonnet', 1);
        M.cars.push(car);
        if (g.people && g.people.actor) for (let j = 0; j < 2; j++) {
            const a2 = g.people.actor(g.people.lookAt ? g.people.lookAt(x, z) : {});
            const px = x + fz * (j ? 1.3 : -1.3) - fx * 3.4, pz = z - fx * (j ? 1.3 : -1.3) - fz * 3.4;
            a2.fig.pos.set(px, this.world.groundAt(px, pz), pz); a2.fig.yaw = Math.atan2(x - px, z - pz);
            const talk = (k + j) % 3;
            a2.update = (dt, act) => { act.anim.play('stand', {}, 0.3); act.anim.playUpperBody(talk === 0 ? 'talk' : talk === 1 ? 'listen' : 'phone', 1); };
            M.crowd.push(a2);
        }
    }
    clearMeet() {
        const g = this.game, M = this.meet;
        for (const c of M.cars) g.removeVehicle(c);
        for (const a of M.crowd) if (g.people) g.people.release(a);
        M.cars.length = 0; M.crowd.length = 0;
    }
    // a performer at each busker's pitch within 70 m
    updateBuskers(P) {
        const g = this.game;
        if (!g.people || !g.people.actor) return;
        for (const s of this.near) {
            if (s.kind !== 'busker' || this.buskers.has(s.id) || Math.hypot(s.x - P.x, s.z - P.z) > 70) continue;
            const a = g.people.actor({ shirt: [0xd84a2a, 0x2a8ad8, 0xf2d24a, 0x2ad88a][s.id % 4], pants: 0x2a2a2a, sleeves: 0, hat: s.act === 5 ? 0xc8c8c8 : undefined });
            a.fig.pos.set(s.x, s.y, s.z); a.fig.yaw = (s.yaw || 0) + Math.PI / 2;
            const b = { a, bow: 0 }, moves = ['pour', 'wave', 'swing', 'wave', 'pour', 'hold'];
            a.update = (dt, act) => { b.bow -= dt; act.anim.play('stand', {}, 0.3); act.anim.playUpperBody(b.bow > 0 ? 'wave' : moves[s.act % moves.length], 1); };
            this.buskers.set(s.id, b);
        }
        for (const [id, b] of this.buskers) {
            const s = this.sites.find((q) => q.id === id);
            if (s && Math.hypot(s.x - P.x, s.z - P.z) < 110) continue;
            g.people.release(b.a); this.buskers.delete(id);
        }
    }

    serialize() { return { respect: Math.round((this.data.respect || 0) * 10) / 10, vip: this.data.vip || 0 }; }
    load(d) {
        this.data = { respect: 0, vip: 0 };
        if (d && typeof d === 'object') { if (Number.isFinite(d.respect)) this.data.respect = Math.max(0, d.respect); if (Number.isFinite(d.vip)) this.data.vip = Math.max(0, d.vip | 0); }
        this.clearMeet(); this.meet.site = null;
    }

    // ------------------------------------------------------------------ the test (web/test/activities7.mjs)
    kinds() { return Object.keys(KINDS).concat(['fishing', 'meet', 'clubdoor']); }
    async selfTest(kind, frames) {
        const g = this.game, a = this.act, W = this.world, O = this.testFrom || (this.testFrom = { x: g.playerPos().x, z: g.playerPos().z });
        const all = this.map.sites.filter((s) => s.kind === kind);
        let s = null, bd = 1e18; for (const q of all) { const d = (q.x - O.x) ** 2 + (q.z - O.z) ** 2; if (d < bd) { bd = d; s = q; } }
        if (!s && kind !== 'clubdoor') return { ok: false, note: 'none on the map' };
        const press = async (k = 'start', n = 2) => { g.input.edges.add(k); await frames(n); };
        const toFoot = async () => { if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(30); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); await frames(3); } };
        const goto = async (x, z, veh) => {
            if (!veh) { await toFoot(); g.player.place(x, W.groundAt(x, z, 1e9), z, 0); }
            else { if (g.vehicle !== veh) { await toFoot(); g.enterVehicle(veh, true); } veh.place(x, W.groundAt(x, z), z, 0); if (veh.vel) veh.vel.set(0, 0, 0); }
            this.map.nearT = 0; await frames(4);
        };
        const ride = (make) => { const v = make(); v.place(s.x, W.groundAt(s.x, s.z), s.z, 0); v.mission = true; g.scene.add(v.group); g.vehicles.push(v); return v; };
        const m0 = g.money, rec0 = this.prog.acts[s ? s.id : -1] ? this.prog.acts[s.id].n || 0 : 0;
        const done = (extra = '') => { const r = this.prog.acts[s.id]; return { ok: !a.current && !!r && (r.n || 0) > rec0, note: `${s.name}: played ${r ? r.n : 0}, best ${r ? r.b : '-'}, money ${Math.round(g.money - m0)}${extra}` }; };
        const sk0 = g.skills ? g.skills.rows().map((r) => r.v) : [];
        const skillUp = () => (g.skills ? g.skills.rows().some((r, i) => r.v > sk0[i] + 1e-6) : false);
        g.money += 5000;
        const P = g.player;
        if (kind === 'clubdoor') {
            const V = g.venues, club = this.map.sites.find((q) => q.kind === 'club');
            if (!V || !club) return { ok: true, note: 'no club' };
            const r0 = this.data.respect; this.data.respect = 50; const h0 = g.hour; g.hour = 22;
            // (round 23: "unknown" is nobody at all, whatever followers the game has given the player by now: the long scripted
            // play-through earns some before it gets here; and no place the player owns next door)
            const free = !V.feeDue(club); this.data.respect = 0;
            const fame = this.fame, own = V.owned, paid = club.paid; this.fame = () => 0; V.owned = () => false; club.paid = 0;      // (nor a fee paid there earlier in the run)
            const due = V.feeDue(club);
            this.fame = fame; V.owned = own; club.paid = paid;
            this.data.respect = r0; this.vip(club); await frames(4); g.hour = h0;
            return { ok: free && due && this.data.vip > 0, note: `known: in free ${free}; unknown: fee ${due}; VIP visits ${this.data.vip}` };
        }
        if (kind === 'meet') {
            { let bd2 = 1e18; for (const q of all) { const d = (q.x - O.x) ** 2 + (q.z - O.z) ** 2; if (d < bd2 && this.dragLine(q)) { bd2 = d; s = q; } } }
            const car = g.ownCar; await goto(s.x, s.z, car); const h0 = g.hour; g.hour = 22;
            for (let k = 0; k < 24 && this.meet.cars.length < 4; k++) await frames(4);
            const scene = this.meet.cars.length, crowd = this.meet.crowd.length;
            s.judged = 0; const r0 = this.data.respect; await press(); const resp = this.data.respect > r0;
            await frames(3); await press('act2', 3);
            const c = a.current; let won = false;
            if (c && c.rival) { c.time = 0.01; for (let k = 0; k < 40 && a.current === c; k++) { const fin = c.target; if (fin) { g.vehicle.place(fin.x, W.groundAt(fin.x, fin.z), fin.z, 0); } await frames(2); } won = g.money > m0 + 5000; }
            g.hour = h0;
            return { ok: scene >= 1 && resp && !!c, note: `${s.name}: ${scene} cars, ${crowd} people at night; respect ${Math.round(this.data.respect)}; drag race ${c ? (won ? 'won' : 'run') : 'not started'}` };
        }
        if (kind === 'fishing') {
            await goto(s.x, s.z); await press();
            if (!a.current) return { ok: false, note: `did not start: ${g.ui.hintText}` };
            const c = a.current;
            c.update(0); await press(); c.wait = 0; await frames(3); await press();
            if (c.stage === 'reel') { c.line = 1; await press(); }
            for (let k = 0; k < 40 && a.current; k++) await press();
            return done(` (${c.stage})`);
        }
        if (['volley', 'pickup', 'busker'].includes(kind)) {
            await goto(s.x, s.z); await press(kind === 'busker' ? 'act2' : 'start');
            const c = a.current;
            if (!c) return { ok: false, note: `did not start: ${g.ui.hintText}` };
            for (let k = 0; k < 80 && a.current; k++) { c.mt = Math.acos(1 - 2 * (c.cfg.zone(c)[0] + c.cfg.zone(c)[1]) / 2) / (c.cfg.speed + (c.cfg.faster || 0) * c.n); await press(); }
            return done(skillUp() ? ', a skill rose' : '');
        }
        if (['sunbathe', 'food'].includes(kind)) { await goto(s.x, s.z); const h0 = g.hour; await press(); await frames(60); return done(` (hour ${h0.toFixed(1)} -> ${g.hour.toFixed(1)}, health ${Math.round(g.loadouts[g.who].health)})`); }
        if (kind === 'surf') {
            await goto(s.x, s.z); await press();
            const c = a.current; if (!c) return { ok: false, note: `did not start: ${g.ui.hintText}` };
            let rode = 0;
            for (let k = 0; k < 300 && a.current === c; k++) { if (c.phase === 'wait') { c.wave.d = 61; g.input.edges.add('start'); } else { rode++; if (k % 3 === 0) g.input.edges.add('space'); } await frames(1); }
            if (a.current === c) { c.waves = 3; await frames(3); }
            return done(` (rode ${rode} frames)`);
        }
        if (kind === 'parasail') { await goto(s.x, s.z); await press(); const c = a.current; if (!c) return { ok: false, note: g.ui.hintText }; c.t = 20; for (let k = 0; k < 6; k++) { c.cool = 0; await press(); } c.t = 62; await frames(4); return done(` (in the air at ${Math.round(c.hp.y - W.waterLevelAt(c.hp.x, c.hp.z))} m)`); }
        if (kind === 'lifeguard') {
            await goto(s.x, s.z); await press(); const c = a.current; if (!c) return { ok: false, note: g.ui.hintText };
            for (let k = 0; k < 3 && a.current === c; k++) { const sw = c.sw; P.place(sw.x, W.waterLevelAt(sw.x, sw.z) - 1.25, sw.z, 0); await frames(4); P.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, 0); await frames(4); }
            return done(` (${c.saved} saved)`);
        }
        if (kind === 'carwash') {
            const car = g.ownCar; await goto(s.x, s.z, car); car.dirt = 0.8; await press();
            const c = a.current; if (!c) return { ok: false, note: g.ui.hintText }; c.t = 6; await frames(4);
            return { ...done(), ok: done().ok && car.dirt === 0, note: done().note + `, dirt ${car.dirt}` };
        }
        if (kind === 'pizza' || kind === 'poolclean' || kind === 'valet') {
            if (kind === 'pizza') { const bike = ride(() => new Bike(W, 'Vespa Primavera')); await goto(s.x, s.z, bike); } else await goto(s.x, s.z);
            await press(); const c = a.current; if (!c) return { ok: false, note: `did not start: ${g.ui.hintText}` };
            for (let k = 0; k < 60 && a.current === c; k++) {
                if (kind === 'valet' && c.stage === 'fetch' && c.car) { await toFoot(); g.enterVehicle(c.car, true); await frames(2); continue; }
                const t = c.target; if (!t) { await frames(2); continue; }
                if (kind === 'poolclean') { if (g.mode === 'drive') await toFoot(); P.place(t.x, W.groundAt(t.x, t.z, 1e9), t.z, 0); await frames(2); c.mt = Math.acos(1 - 2 * 0.665) / 3.1; await press(); continue; }
                if (g.vehicle) { g.vehicle.place(t.x, W.groundAt(t.x, t.z), t.z, 0); if (g.vehicle.vel) g.vehicle.vel.set(0, 0, 0); if (g.vehicle.speedF !== undefined) g.vehicle.speedF = 0; }
                else P.place(t.x, W.groundAt(t.x, t.z, 1e9), t.z, 0);
                await frames(3);
            }
            return done();
        }
        if (kind === 'mxpark' || kind === 'motocross' || kind === 'speedway' || kind === 'roadcourse' || kind === 'mudpit') {
            const veh = kind === 'mudpit' ? ride(() => new Car(W, 'pickup', {})) : kind === 'speedway' || kind === 'roadcourse' ? g.ownCar : ride(() => (kind === 'mxpark' ? new Atv(W) : new Bike(W, 'Honda CRF450R')));
            await goto(s.x, s.z, veh); await press();
            const c = a.current; if (!c) return { ok: false, note: `did not start: ${g.ui.hintText}` };
            if (c.kind === 'race') {
                c.time = 0.01;
                for (let k = 0; k < 120 && a.current; k++) { const cp = c.race.checkpoints[c.idx]; if (!cp) break; g.vehicle.place(cp.x, W.groundAt(cp.x, cp.z), cp.z, 0); c.time += 1; await frames(2); }
                const best = g.progress.races[c.race.id];
                return { ...done(), ok: !a.current && best > 0, note: `${s.name}: ${c.race.checkpoints.length} gates, ${Math.round(c.race.length)} m, best ${best}, par ${c.race.par}` };
            }
            // free ride: a jump by script (lifted into the air, then down), then the time runs out
            for (let k = 0; k < 2 && g.vehicle; k++) { const v = g.vehicle; v.pos.y += 1.2; if (v.prevPos) v.prevPos.copy(v.pos); v.vy = 4; v.speedF = 8; await frames(3); for (let i = 0; i < 400 && g.vehicle && g.vehicle.groundedCount === 0; i++) await frames(1); await frames(3); }
            c.t = 121; await frames(6);
            return done(` (${c.jumps} jumps, ${c.score} points)`);
        }
        return { ok: false, note: 'no test for this kind' };
    }
}

// meter game rules: zone(c) the green part; hit(c, inZone, close) what to say; over(c); end(c, self) the message
const VOLLEY = { title: 'Beach volleyball', speed: 3.1, faster: 0.04, zone: (c) => [0.62 + Math.min(0.1, c.n * 0.004), 0.86],
    count: (c) => `you ${c.me} : ${c.them} them, first to 7`,
    hit: (c, z, close) => { if (z && Math.random() < 0.8) { c.me++; return 'a kill at the net!'; } if (z || close > 0.6) { if (Math.random() < 0.5) { c.me++; return 'it drops in'; } c.them++; return 'dug out and put away'; } c.them++; return 'into the net'; },
    over: (c) => c.me >= 7 || c.them >= 7,
    end: (c, self) => { const won = c.me > c.them, rec = self.record(c.site, c.me), pay = won ? self.pay(usd('reward', 60), 'volley') : 0; self.skill('stamina', won ? 0.015 : 0.008); return `${won ? 'You won' : 'You lost'} ${c.me} : ${c.them}${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`; } };
const PICKUP = { title: 'Pick-up basketball', speed: 3.3, faster: 0.03, zone: (c) => (c.n % 2 ? [0.6, 0.82] : [0.66, 0.82]),
    count: (c) => `${c.n % 2 ? 'defend: E to block' : 'your ball: E to shoot'} · you ${c.me} : ${c.them}`,
    hit: (c, z, close) => { if (c.n % 2 === 0) { if (z || close > 0.85) { c.me++; return 'buckets'; } return 'off the rim'; } if (z) return 'blocked!'; if (Math.random() < 0.6) { c.them++; return 'he scores'; } return 'he misses'; },
    over: (c) => c.me >= 7 || c.them >= 7,
    end: (c, self) => { const won = c.me > c.them, rec = self.record(c.site, c.me), pay = won ? self.pay(usd('reward', 50), 'pickup') : 0; self.skill('stamina', 0.012); self.skill('strength', 0.004); return `${won ? 'You won' : 'He won'} ${c.me} : ${c.them}${pay ? `  +$${pay}` : ''}${rec ? '  (your best here)' : ''}`; } };
const BUSK = { title: 'Busking: play to the beat', once: true, speed: 3.6, faster: 0.08, zone: () => [0.78, 0.96],
    count: (c) => `note ${c.n + 1} of 10 · $${c.me} in the hat`,
    hit: (c, z, close) => { if (z) { c.me += usd('reward', 4); return 'the crowd claps'; } if (close > 0.6) { c.me += usd('reward', 1); return 'a bum note, but they stay'; } return 'someone walks off'; },
    over: (c) => c.n >= 10,
    end: (c, self) => { c.site.lastBusk = self.game.playTime; const rec = self.record(c.site, c.me), pay = self.pay(c.me, 'busk'); self.data.respect += c.me / rate('reward', 40); return `You played for ten minutes: $${pay} in the hat${rec ? '  (your best here)' : ''}`; } };

export function installSideLife(game) {
    if (!game.activities || !game.activities.map || game.sidelife) return game.sidelife || null;
    const S = game.sidelife = new SideLife(game);
    game.systems.push(S);
    return S;
}
