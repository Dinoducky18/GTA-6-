// The services a phone call brings (Contacts): a cab, the mechanic, an ambulance.
//
// Harbor Cabs: a taxi drives up to the nearest kerb (a real car on the roads, driven by
// the missions' driver: missions/actors.js MissionCars). E beside it gets in; the phone
// asks where to (a place from the list, the waypoint, home, or a click on the big map)
// and shows the fare by the distance along the roads; the cab drives there with the
// player in it, or, for half as much again, the ride is skipped. Space skips the rest of
// a ride under way, F gets out early (the fare is for the part driven).
// Kerbside Recovery: the character's own car is brought to the nearest kerb for a fee.
// Meridian Ambulance: patched up for a fee when hurt and not wanted.
//
// Nothing here runs while no service is under way (phone.js asks `active`).

import { POLICE_NAME, CITY_NAME } from '../../data/cities/index.js';
import { MissionCars } from '../missions/actors.js';
import { nearestPlaces } from './map.js';
import { row, line, dist, money, ICON } from './kit.js';
import { usd, PRICE } from '../prices.js';

const CAB = 'Harbor Cabs', MECH = 'Kerbside Recovery', AMB = CITY_NAME === 'Miami' ? 'Miami-Dade Fire Rescue' : `${CITY_NAME} Fire Rescue`;
// (round 31: 2026 dollars, prices.js) a cab: the 2026 meter (PRICE.taxi): a flag fare, so much a mile and so much a
// minute, never under the minimum fare; skipping the ride costs half as much again
const SKIP_K = 1.5, MILE = 1609.34;
const CAB_SPEED = 17;
export const FLAG = PRICE.taxi.min;
export function cabFare(m) { return Math.max(PRICE.taxi.min, Math.round(PRICE.taxi.base + m / MILE * PRICE.taxi.perMile + m / CAB_SPEED / 60 * PRICE.taxi.perMin)); }
export const MECH_FEE = usd('service', 90), AMB_FEE = usd('service', 150);
export const SERVICE_NAMES = { CAB, MECH, AMB };

export class Services {
    // a closing line for a receipt (the dialogue's 'receipt.*' decks)
    closer(deck, fallback) { const D = this.game && this.game.dialogue; return (D && D.line(deck, null, 'receipt')) || fallback; }
    constructor(game, phone) {
        this.game = game; this.phone = phone;
        this.cab = null;
        this.inCab = false;
        this.cars = null;
        this.jobs = [];            // things that happen after a moment: { t, fn }
        this.picking = false; this.picked = null;
        this.settle = 0;
        // in the cab the camera follows the cab
        const rig = game.rig;
        if (rig) { const foot = rig.foot.bind(rig); rig.foot = (p, dt, input, aim) => (this.inCab && this.cab && this.cab.car ? rig.vehicle(this.cab.car, dt, input) : foot(p, dt, input, aim)); }
    }
    get active() { return !!this.cab || this.jobs.length > 0 || this.picking || this.settle > 0; }
    get riding() { return this.inCab; }
    later(t, fn) { this.jobs.push({ t, fn }); }

    reset() {
        const g = this.game;
        if (this.cab && this.cab.car && this.cars) this.cars.remove(this.cab.car);
        if (this.cars) this.cars.clear();
        if (this.inCab) g.player.setVisible(g.mode === 'foot');
        this.release();
        if (this.unpick) this.unpick();
        this.hintText = null;
        this.cab = null; this.inCab = false; this.jobs.length = 0; this.picking = false; this.picked = null; this.settle = 0;
    }
    release() {
        const g = this.game;
        if (this.lock) { if (g.noSwitch === this.lock) g.noSwitch = null; this.lock = null; }
        if (this.routed) { this.routed = false; if (g.nav) g.nav.clear('objective'); }
    }

    // ------------------------------------------------------------------ the cab
    // Ring for a cab. Returns why not, or null when one is on its way.
    callCab() {
        const g = this.game, P = g.playerPos(), plan = g.world.plan;
        if (this.cab) return this.cab.stage === 'leave' ? 'The cab has only just left' : 'A cab is already on its way';
        if (g.mode !== 'foot') return 'Get out of the vehicle first: the cab picks you up on foot';
        if (g.police && g.police.wanted > 0) return 'No cab will stop for you with the police about';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (g.activities && g.activities.current) return 'Finish what you are doing first';
        const kerb = g.activities ? g.activities.kerbSpot(P.x, P.z, 0, 250) : null;
        if (!kerb) return 'There is no road near enough for a cab';
        // (not where a car already stands at that kerb, the player's own for one: a little along from it)
        const kx = kerb.x, kz = kerb.z;
        for (const along of [0, 9, -9, 18, -18]) {
            const x = kx + Math.sin(kerb.yaw) * along, z = kz + Math.cos(kerb.yaw) * along;
            let free = true;
            for (const v of g.vehicles) { const p = v.group.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < 49) { free = false; break; } }
            if (free) { kerb.x = x; kerb.z = z; break; }
        }
        // where it comes from: a lane 80 to 160 m away
        let from = null;
        for (let k = 0; k < 8 && !from; k++) {
            const a = (g.realTime * 0.7 + k * 0.785) % (Math.PI * 2), r = 120;
            const nr = plan.nearestRoad(kerb.x + Math.sin(a) * r, kerb.z + Math.cos(a) * r, 90);
            if (!nr) continue;
            const s = g.laneSpot(nr.edge, nr.t), d = Math.hypot(s.x - P.x, s.z - P.z);
            if (d > 70 && d < 190) from = s;
        }
        if (!from) from = { x: kerb.x - Math.sin(kerb.yaw) * 30, z: kerb.z - Math.cos(kerb.yaw) * 30, yaw: kerb.yaw };
        if (!this.cars) this.cars = new MissionCars(g);
        const cab = this.cab = { stage: 'call', t: 0, car: null, to: { x: kerb.x, z: kerb.z, yaw: kerb.yaw }, dest: null, fare: 0, total: 0, stuck: 0, wait: 0 };
        this.cars.spawn({ kind: 'taxi', mode: 'route', to: cab.to, speed: 13, paint: 0xf2c200, finish: 'gloss', tint: 0.3 }, from.x, from.z, from.yaw, (car) => { cab.car = car; car.cab = true; car.name = 'Harbor Cabs taxi'; });
        return null;
    }
    near(r) { const c = this.cab && this.cab.car, p = this.game.player.pos; return !!c && Math.hypot(c.group.position.x - p.x, c.group.position.z - p.z) < r; }
    park(car) { const a = car.ai; a.mode = 'park'; a.pts = null; }
    // A cab that stands: the brake while it still rolls forwards, then only the handbrake (at a
    // standstill the brake pedal is reverse: vehicles/car.js, and game.cleanupVehicles for the same reason)
    hold(car) {
        const c = car.controls, fwd = car.forwardSpeed ? car.forwardSpeed() : car.speed;
        c.throttle = 0; c.steer = 0; c.handbrake = 1; c.brake = fwd > 0.8 ? 1 : 0;
    }
    go(car, to, speed) {
        const a = car.ai;
        a.mode = 'route'; a.stopped = false; a.arrived = false; a.speed = speed;
        car.npcBrake = false; car.controls.handbrake = 0; car.controls.brake = 0;
        this.cars.route(car, to);
    }

    // The missions' driver follows its route and brakes for walls. A cab also minds what is on
    // the road in front of it: it holds back behind traffic and steers round a car that stands.
    mind(car) {
        const g = this.game, a = car.ai, ctl = car.controls;
        if (a.mode !== 'route' || a.rev > 0) return;
        const c = car.group.position, yaw = car.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), sp = car.speed, reach = 7 + sp * 0.7;
        let near = 1e9, lat = 0, moving = false;
        const V = g.vehicles;
        for (let i = 0; i < V.length; i++) {
            const v = V[i];
            if (v === car) continue;
            const p = v.group.position, dx = p.x - c.x, dz = p.z - c.z, ah = dx * fx + dz * fz;
            if (ah < 1.5 || ah > reach) continue;
            const l = dx * fz - dz * fx;                    // to the cab's left (+) or right (-)
            if (Math.abs(l) > 1.9 || ah >= near) continue;
            near = ah; lat = l; moving = v.speed > 2;
        }
        const A = g.traffic ? g.traffic.agents : null;
        if (A) for (let i = 0; i < A.length; i++) {
            const dx = A[i].x - c.x, dz = A[i].z - c.z, ah = dx * fx + dz * fz;
            if (ah < 1.5 || ah > reach) continue;
            const l = dx * fz - dz * fx;
            if (Math.abs(l) > 1.7 || ah >= near) continue;
            near = ah; lat = l; moving = true;
        }
        if (near === 1e9) return;
        if (moving) {
            // traffic ahead (moving, or waiting at a light): keep the gap, and do not take it for being stuck
            ctl.throttle = 0; ctl.brake = sp > 1.5 ? Math.min(1, 0.25 + (reach - near) / reach) : 0; ctl.handbrake = sp < 1.5 ? 1 : 0;
            a.stuck = 0;
        } else {
            // something standing in the lane: round it (to the left of what is dead ahead), slowly
            ctl.steer = Math.max(-1, Math.min(1, ctl.steer + (lat > 0.3 ? 0.8 : -0.8)));
            if (near < 5 && sp > 3) { ctl.throttle = 0; ctl.brake = 0.5; }
        }
    }

    // E beside the waiting cab: in, and the phone asks where to.
    board() {
        const g = this.game, cab = this.cab;
        cab.stage = 'choose';
        this.inCab = true;
        g.player.setVisible(false);
        if (g.weapons && g.weapons.wheel) g.weapons.wheel.hide(false);
        this.hintText = null;
        this.lock = 'Not during a cab ride';
        if (!g.noSwitch) g.noSwitch = this.lock; else this.lock = null;
        this.ask();
    }
    // The phone, on the "Where to?" screen.
    ask(dest) {
        const ph = this.phone;
        if (!ph.isOpen && !ph.show()) return;
        ph.push('Where to?', (s) => this.whereTo(s), { app: 'cab' });
        if (dest) this.fares(dest);
    }
    whereTo(s) {
        const g = this.game, P = g.playerPos();
        line(s, 'You are in the cab. Backspace: get out again.');
        row(s, { title: 'Pick a place on the big map', sub: 'Click where the cab should go', icon: ICON.map, pick: () => this.pickOnMap() });
        const wp = g.nav && g.nav.waypoint;
        if (wp) row(s, { title: 'Your waypoint', sub: wp.label || 'Waypoint', right: dist(Math.hypot(wp.x - P.x, wp.z - P.z)), pick: () => this.fares({ x: wp.x, z: wp.z, label: wp.label || 'your waypoint' }) });
        const home = g.roster && g.roster.cur.anchors.home;
        if (home) row(s, { title: 'Home', sub: `${g.roster.cur.def.short}'s place`, right: dist(Math.hypot(home.x - P.x, home.z - P.z)), pick: () => this.fares({ x: home.mx ?? home.x, z: home.mz ?? home.z, label: 'home' }) });
        let n = 0;
        for (const e of nearestPlaces(g)) {
            if (e.d < 80 || e.key.startsWith('mycar') || e.key.startsWith('property')) continue;
            row(s, { title: e.name, sub: e.place, right: dist(e.d), pick: () => this.fares({ x: e.x, z: e.z, label: e.place }) });
            if (++n >= 16) break;
        }
        // (Backspace here is "never mind": the phone goes away and the player gets out again)
        return { key: (code) => { if (code !== 'Backspace') return false; this.phone.hide(); return true; } };
    }
    // The fare to a place, and the two ways of getting there.
    fares(dest) {
        const g = this.game, ph = this.phone, plan = g.world.plan;
        const nr = plan.nearestRoad(dest.x, dest.z, 600);
        if (!nr) { g.ui.message('No road goes near there', 3); return; }
        const P = g.playerPos();
        let m = NaN;
        try { m = g.nav.routeTo(nr.x, nr.z); } catch (e) { m = NaN; }
        if (!(m > 0) || !Number.isFinite(m)) m = Math.hypot(nr.x - P.x, nr.z - P.z) * 1.3;
        const fare = cabFare(m), skip = Math.round(fare * SKIP_K), mins = Math.max(1, Math.round(m / CAB_SPEED / 60));
        const to = { x: nr.x, z: nr.z, label: dest.label, edge: nr.edge, t: nr.t };
        ph.push('Fare', (s) => {
            line(s, `To ${dest.label}: ${dist(m)} by road.`, 'ph-text');
            row(s, { title: `Ride there: ${money(fare)}`, sub: g.money >= fare ? `About ${mins} min. Pay on arrival` : 'Not enough money', off: g.money < fare, icon: ICON.taxi, pick: () => this.ride(to, fare, m, false) }).dataset.fare = 'ride';
            row(s, { title: `Skip the ride: ${money(skip)}`, sub: g.money >= skip ? 'Be there at once' : 'Not enough money', off: g.money < skip, pick: () => this.ride(to, skip, m, true) }).dataset.fare = 'skip';
            return null;
        }, { app: 'cab' });
    }
    // "Pick a place on the big map": the pause menu's map, where the next click is the destination.
    pickOnMap() {
        const g = this.game, ui = g.ui;
        this.picking = true; this.picked = null;
        // (paused first: putting the phone away in play captures the mouse again, and the map needs it free)
        g.pause();
        this.phone.hide();
        if (g.state !== 'paused') { this.picking = false; return; }
        const prev = ui.maps.onPick;
        this.unpick = () => { if (ui.maps.onPick === mine) ui.maps.onPick = prev; this.unpick = null; };
        const mine = (x, z, blip) => {
            const nr = g.world.plan.nearestRoad(x, z, 600);
            if (!nr) { ui.pauseNote('No road goes near there: click somewhere else', true); return; }
            this.picked = { x, z, label: blip && blip.label && blip.cat !== 'waypoint' ? blip.label : g.nav.streetAt(nr.x, nr.z) || g.world.districtName(x, z) || 'the place you chose' };
            this.unpick();
            g.resume();
        };
        ui.maps.onPick = mine;
        ui.pauseNote('Click the map where the cab should take you');
    }
    ride(to, fare, metres, skip) {
        const g = this.game, cab = this.cab;
        if (!cab || !cab.car) return;
        cab.dest = to; cab.fare = fare; cab.total = metres; cab.stuck = 0; cab.t = 0; cab.part = null; cab.turned = false;
        this.phone.hide();
        if (skip) { this.skip(true); return; }
        cab.stage = 'ride';
        this.go(cab.car, { x: to.x, z: to.z }, CAB_SPEED);
        if (g.nav && !g.nav.objective) { g.nav.setWaypoint(to.x, to.z, to.label, { objective: true, quiet: true, beam: false }); this.routed = true; }
        g.ui.toast(`Cab to *${to.label}*: ${money(fare)}`, { kind: 'nav', key: 'cab', secs: 4 });
    }
    // The rest of the ride in a blink. paid: the price is already in cab.fare.
    skip(paid) {
        const g = this.game, cab = this.cab;
        if (!cab || cab.stage === 'skip') return;
        if (!paid) {
            const extra = Math.round(cab.fare * (SKIP_K - 1));
            if (g.money < cab.fare + extra) { g.ui.message('Not enough money to skip the ride', 2.5); return; }
            cab.fare += extra;
        }
        cab.stage = 'skip'; cab.t = 0; cab.moved = false;
        g.ui.fade(true);
    }
    // F during the ride: out here, for the part of the way driven.
    stopHere() {
        const g = this.game, cab = this.cab, c = cab.car.group.position;
        const left = Math.hypot(cab.dest.x - c.x, cab.dest.z - c.z), k = Math.max(0, Math.min(1, 1 - left / Math.max(60, cab.total)));
        cab.fare = Math.max(FLAG, Math.round(cab.fare * k));
        cab.part = true;
        this.park(cab.car);
        cab.stage = 'stop'; cab.t = 0;
    }
    // Out of the cab, onto the kerb side.
    getOut(pay) {
        const g = this.game, cab = this.cab, car = cab.car, c = car.group.position, yaw = car.yaw;
        const side = (car.hw || 0.95) + 0.9;
        let x = c.x - Math.cos(yaw) * side, z = c.z + Math.sin(yaw) * side;
        // (not into a wall: the other side, then)
        const P = g.crimes && g.crimes.places;
        try { if (P && P.wallNear && P.wallNear(x, z, 0.5)) { x = c.x + Math.cos(yaw) * side; z = c.z - Math.sin(yaw) * side; } } catch (e) { /* the kerb side will do */ }
        this.inCab = false;
        g.player.place(x, g.world.groundAt(x, z, c.y + 2), z, yaw);
        g.player.setVisible(true);
        g.player.knock = 0;
        if (g.rig) { g.rig.yaw = yaw; g.rig.pitch = -0.12; }
        this.release();
        this.settle = 3;
        if (pay && cab.dest) {
            const sum = Math.min(cab.fare, Math.max(0, Math.round(g.money)));
            this.phone.pay(sum, CAB);
            this.phone.notify({ from: CAB, kind: 'receipt', text: `Receipt: ${cab.part ? 'part of the way to' : 'to'} ${cab.dest.label}, ${dist(cab.total)} by road. ${money(sum)} paid. ${this.closer('receipt.cab', 'Thank you for riding with us.')}` });
            if (g.autosaveSoon) g.autosaveSoon('cab');
        }
        cab.stage = 'leave'; cab.t = 0; cab.gone = false;
    }
    // Arrested or down while in the cab: out of it, wherever the game puts the player next.
    bail() {
        const g = this.game, cab = this.cab;
        if (!this.inCab) return;
        this.inCab = false;
        g.player.setVisible(g.mode === 'foot');
        this.release();
        if (cab && cab.stage === 'skip') g.ui.fade(false);
        if (cab) { cab.stage = 'leave'; cab.t = 0; cab.gone = false; }
    }
    drop() {
        if (this.cab && this.cab.car && this.cars) this.cars.remove(this.cab.car);
        this.cab = null;
    }

    // Keys beside and in the cab (game.frame, before the game reads the input; not while the phone is out).
    frame(dt, input) {
        const g = this.game, cab = this.cab;
        if (!cab) return;
        if (cab.stage === 'wait' && g.mode === 'foot' && this.near(6) && !(g.weapons && g.weapons.down) && input.consume('start')) {
            if (g.police && g.police.wanted > 0) g.ui.message('The driver will not take you with the police about', 3); else this.board();
            return;
        }
        if (!this.inCab) return;
        const e = input.edges, pause = e.has('pause'), map = e.has('map'), fps = e.has('fps');
        if (cab.stage === 'ride') { if (e.has('enter')) this.stopHere(); else if (e.has('space')) this.skip(false); }
        e.clear();
        if (pause) e.add('pause'); if (map) e.add('map'); if (fps) e.add('fps');
        const s = input.state;
        s.throttle = 0; s.brake = 0; s.steer = 0; s.handbrake = 0; s.moveX = 0; s.moveY = 0; s.run = 0; s.jump = 0; s.horn = 0; s.fire = 0; s.aim = 0; s.wheel = 0; s.charWheel = 0;
    }

    // ------------------------------------------------------------------ the mechanic, the ambulance
    callMechanic() {
        const g = this.game, car = g.ownCar, P = g.playerPos();
        if (!car || !g.vehicles.includes(car)) return 'There is no car in your name to bring';
        if (g.vehicle === car) return 'You are sitting in it';
        if (this.inCab) return 'Not from the back of a cab';
        if (g.police && g.police.wanted > 0) return 'Not with the police after you';
        if (g.missions && g.missions.current) return 'Not during a mission';
        if (this.jobs.some((j) => j.mech)) return 'The mechanic is already on the way';
        if (Math.hypot(car.group.position.x - P.x, car.group.position.z - P.z) < 30) return 'Your car is right here';
        if (g.money < MECH_FEE) return `That costs ${money(MECH_FEE)}: not enough money`;
        if (!g.activities || !g.activities.kerbSpot(P.x, P.z, 0, 250)) return 'There is no road near enough';
        this.jobs.push({ t: 7, mech: true, who: g.who, fn: () => this.bringCar() });
        return null;
    }
    bringCar() {
        const g = this.game, car = g.ownCar, P = g.playerPos();
        const k = g.activities && g.activities.kerbSpot(P.x, P.z, 0, 300);
        if (!car || !g.vehicles.includes(car) || g.vehicle === car || !k) { g.ui.toast(`${MECH}: could not bring the car. No charge`, { kind: 'bad', key: 'svc' }); return; }
        const x = k.x + Math.sin(k.yaw) * 7, z = k.z + Math.cos(k.yaw) * 7;
        if (g.parked) g.parked.clearAround(x, z, 6);
        car.place(x, g.world.groundAt(x, z), z, k.yaw);
        car.controls.throttle = 0; car.controls.brake = 0; car.controls.handbrake = 1;
        car.awake = true;
        this.phone.pay(Math.min(MECH_FEE, Math.max(0, Math.round(g.money))), MECH);
        this.phone.notify({ from: MECH, kind: 'receipt', text: `Your ${car.name || 'car'} is at the kerb near you. ${money(MECH_FEE)} paid. ${this.closer('receipt.mech', '')}` });
        this.brought = (this.brought || 0) + 1;
        if (g.autosaveSoon) g.autosaveSoon('mechanic');
    }
    callAmbulance() {
        const g = this.game, W = g.weapons;
        if (!W) return 'Nobody answers';
        if (W.health >= 99.5) return 'You are not hurt';
        if (g.police && g.police.wanted > 0) return 'Not with the police after you';
        if (this.jobs.some((j) => j.amb)) return 'The ambulance is already on its way';
        if (g.money < AMB_FEE) return `That costs ${money(AMB_FEE)}: not enough money`;
        this.jobs.push({ t: 5, amb: true, who: g.who, fn: () => {
            if (W.down || (g.police && g.police.wanted > 0)) { g.ui.toast(`${AMB}: the crew turned back. No charge`, { kind: 'bad', key: 'svc' }); return; }
            W.health = 100; W.vitKey = '';
            this.phone.pay(Math.min(AMB_FEE, Math.max(0, Math.round(g.money))), AMB);
            this.phone.notify({ from: AMB, kind: 'receipt', text: `Treated at the scene and good to go. ${money(AMB_FEE)} paid. ${this.closer('receipt.amb', '')}` });
            this.healed = (this.healed || 0) + 1;
        } });
        return null;
    }

    // ------------------------------------------------------------------ while something is under way
    update(dt) {
        const g = this.game;
        for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; j.t -= dt; if (j.t <= 0) { this.jobs.splice(i, 1); if (j.who !== undefined && j.who !== g.who) continue; try { j.fn(); } catch (e) { console.warn(e); } } }      // (called by someone who is no longer played: it does not come)
        // back from the big map: the fare to the place clicked, or the list again
        if (this.picking && g.state === 'playing') {
            this.picking = false;
            if (this.unpick) this.unpick();
            if (this.cab && this.cab.stage === 'choose') this.ask(this.picked);
            this.picked = null;
        }
        // just out of a cab that skipped the ride: the ground there may still be arriving
        if (this.settle > 0) {
            this.settle -= dt;
            if (g.mode === 'foot' && !this.inCab) { const p = g.player.pos, gy = g.world.groundAt(p.x, p.z, 500); if (p.y < gy - 0.2) { p.y = gy; g.player.vel.y = 0; } }
        }
        const cab = this.cab;
        this.hintText = null;
        if (!cab) return;
        this.cars.update(dt);
        cab.t += dt;
        const car = cab.car;
        if (cab.stage === 'call') {
            if (car) { cab.stage = 'come'; cab.t = 0; g.ui.toast(`${CAB}: a cab is on its way`, { kind: 'info', key: 'cab', secs: 3 }); }
            else if (cab.t > 15) { this.cars.clear(); this.cab = null; g.ui.toast(`${CAB}: no cab is free. Try again`, { kind: 'bad', key: 'cab' }); }
            return;
        }
        // stolen from under the driver, or gone: that is the end of the service
        if (!g.vehicles.includes(car) || g.vehicle === car) {
            if (this.inCab) { this.inCab = false; g.player.setVisible(g.mode === 'foot'); this.release(); }
            this.drop();
            return;
        }
        const c = car.group.position, P = g.player.pos;
        if (this.inCab && g.weapons && g.weapons.down) this.bail();
        if (this.inCab) { P.copy(c); g.player.vel.set(0, 0, 0); }
        if (car.ai.mode === 'park') this.hold(car); else this.mind(car);
        switch (cab.stage) {
            case 'come': {
                const d = Math.hypot(cab.to.x - c.x, cab.to.z - c.z);
                // (a cab that cannot get through is at the kerb all the same after a while)
                if (cab.t > 70 && d > 12) { car.place(cab.to.x, g.world.groundAt(cab.to.x, cab.to.z), cab.to.z, cab.to.yaw); }
                if (car.ai.arrived || d < 9 || cab.t > 70 || (car.speed < 3 && Math.hypot(P.x - c.x, P.z - c.z) < 7)) {
                    this.park(car);
                    cab.stage = 'wait'; cab.t = 0;
                    g.ui.toast(`${CAB}: your cab is here`, { kind: 'good', key: 'cab', secs: 4 });
                    if (g.audio && g.audio.at) g.audio.at(c).toot();
                }
                break;
            }
            case 'wait':
                if (g.mode === 'foot' && this.near(6)) this.hintText = 'E: ride in the cab';
                if (cab.t > 75 || Math.hypot(P.x - c.x, P.z - c.z) > 110) { g.ui.toast(`${CAB}: the cab did not wait`, { kind: 'info', key: 'cab' }); cab.stage = 'leave'; cab.t = 0; cab.gone = false; }
                break;
            case 'choose':
                // the phone was put away without a destination: out again
                if (!this.phone.isOpen && !this.picking && g.state === 'playing') this.getOut(false);
                break;
            case 'ride': {
                const d = Math.hypot(cab.dest.x - c.x, cab.dest.z - c.z);
                // the way leads back the way the cab came: it is turned round in its road at once (a cut),
                // rather than left to the route follower's three-point turn into the kerb
                if (!cab.turned && car.ai.pts) {
                    cab.turned = true;
                    // (the route's first long stretch, if it begins near by: which way does it go? A route
                    // that starts with a turn round goes a few metres on and then back)
                    const pts = car.ai.pts;
                    let want = car.yaw;
                    for (let k = 0; k < Math.min(3, pts.length - 1); k++) {
                        const a = pts[k], b = pts[k + 1];
                        if (Math.hypot(a.x - c.x, a.z - c.z) > 45) break;
                        if (Math.hypot(b.x - a.x, b.z - a.z) > 15) { want = Math.atan2(b.x - a.x, b.z - a.z); break; }
                    }
                    let err = want - car.yaw;
                    err = Math.atan2(Math.sin(err), Math.cos(err));
                    const nr = Math.abs(err) > 1.9 ? g.world.plan.nearestRoad(c.x, c.z, 40) : null;
                    if (nr) {
                        const sp = g.laneSpot(nr.edge, nr.t), A = g.world.plan.nodes[nr.edge.a], B = g.world.plan.nodes[nr.edge.b];
                        let x = sp.x, z = sp.z, yaw = sp.yaw, e2 = yaw - want;
                        e2 = Math.atan2(Math.sin(e2), Math.cos(e2));
                        // (the lane on the other side of the road, if that is the one that goes the right way)
                        if (Math.abs(e2) > Math.PI / 2) { x = 2 * (A.x + (B.x - A.x) * Math.max(0.25, Math.min(0.75, nr.t))) - sp.x; z = 2 * (A.z + (B.z - A.z) * Math.max(0.25, Math.min(0.75, nr.t))) - sp.z; yaw += Math.PI; }
                        if (g.parked) g.parked.clearAround(x, z, 6);
                        let free = true;
                        for (const v of g.vehicles) { if (v === car) continue; const p = v.group.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < 36) { free = false; break; } }
                        if (free) {
                            g.ui.fade(true);
                            this.later(0.3, () => g.ui.fade(false));
                            car.place(x, g.world.groundAt(x, z), z, yaw);
                            P.copy(car.group.position);
                            this.go(car, { x: cab.dest.x, z: cab.dest.z }, CAB_SPEED);
                        }
                    }
                }
                if (car.ai.arrived || d < 16) { this.park(car); cab.stage = 'stop'; cab.t = 0; break; }
                cab.stuck = car.speed < 1 ? cab.stuck + dt : Math.max(0, cab.stuck - dt * 2);
                if (cab.stuck > 25 || car.wreck || car.fire) { g.ui.toast(`${CAB}: the driver knows a short cut`, { kind: 'info', key: 'cab' }); this.skip(true); break; }
                this.hintText = `Space: skip the rest (${money(Math.round(cab.fare * (SKIP_K - 1)))} more)   F: get out here`;
                break;
            }
            case 'stop':
                if (car.speed < 1.2 || cab.t > 4) this.getOut(true);
                break;
            case 'skip':
                if (!cab.moved && cab.t > 0.45) {
                    cab.moved = true;
                    const to = cab.dest, s = to.edge ? g.laneSpot(to.edge, to.t) : { x: to.x, z: to.z, yaw: 0 };
                    if (g.parked) g.parked.clearAround(s.x, s.z, 7);
                    car.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
                    this.park(car);
                    P.copy(car.group.position);
                } else if (cab.moved && cab.t > 1.1) { g.ui.fade(false); this.getOut(true); }
                break;
            case 'leave': {
                if (!cab.gone && cab.t > 2.5) {
                    cab.gone = true;
                    const yaw = car.yaw, nr = g.world.plan.nearestRoad(c.x + Math.sin(yaw) * 420, c.z + Math.cos(yaw) * 420, 400);
                    if (nr) this.go(car, { x: nr.x, z: nr.z }, 14);
                }
                const d = Math.hypot(P.x - c.x, P.z - c.z);
                if (d > 150 || cab.t > 60) this.drop();
                break;
            }
            default: break;
        }
    }
}
